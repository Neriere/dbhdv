import type { InValue } from "@libsql/client";
import { database, marketEvents } from "../connection.js";
import { getActivePriceProfileId } from "../serverProfiles.js";
import type { ItemSalesVolume, SalesVolumeMap } from "../../../types.js";
import { getOrFetchItemById } from "./items.js";
import { getPrice, upsertPrice } from "./marketPrices.js";
import { invalidateServerBootstrapCache } from "./sync.js";

function mapSalesVolumeRow(row: Record<string, unknown>, fallbackUpdatedAt: number): ItemSalesVolume {
  const sales360d = row.sales_360d != null ? Number(row.sales_360d) : undefined;
  const price360d = row.price_360d != null ? Number(row.price_360d) : undefined;
  const daysObserved =
    row.quotation_360d_days_observed != null ? Number(row.quotation_360d_days_observed) : undefined;
  const has360d = sales360d !== undefined || price360d !== undefined;
  return {
    sales24h: row.sales_24h != null ? Number(row.sales_24h) : undefined,
    sales7d: row.sales_7d != null ? Number(row.sales_7d) : undefined,
    sales30d: row.sales_30d != null ? Number(row.sales_30d) : undefined,
    sales360d,
    price24h: row.price_24h != null ? Number(row.price_24h) : undefined,
    price30d: row.price_30d != null ? Number(row.price_30d) : undefined,
    price360d,
    quotation360dDaysObserved: daysObserved,
    is360dLowConfidence: has360d ? daysObserved == null || daysObserved < 180 : undefined,
    avgDailySales: row.avg_daily_sales != null ? Number(row.avg_daily_sales) : undefined,
    suggestedPrice: row.suggested_price != null ? Number(row.suggested_price) : undefined,
    priceStrategy: (row.price_strategy as ItemSalesVolume["priceStrategy"]) || undefined,
    updatedAt: Number(row.updated_at) || fallbackUpdatedAt,
  };
}

export async function getProfileSalesVolume(profileId?: number): Promise<SalesVolumeMap> {
  const pid = profileId || (await getActivePriceProfileId());
  try {
    const result = await database.execute({
      sql: `SELECT item_id, sales_24h, sales_7d, sales_30d, sales_360d,
                   price_24h, price_30d, price_360d, quotation_360d_days_observed,
                   avg_daily_sales, suggested_price, price_strategy, updated_at
            FROM profile_sales_volume WHERE profile_id = ?`,
      args: [pid],
    });
    const map: SalesVolumeMap = {};
    for (const row of result.rows) {
      const id = row.item_id as number;
      map[id] = mapSalesVolumeRow(row as Record<string, unknown>, Date.now());
    }
    return map;
  } catch (err) {
    console.warn("[getProfileSalesVolume] Error querying profile_sales_volume:", err);
    return {};
  }
}

export async function getProfileSalesVolumeForItem(
  profileId: number,
  itemId: number,
): Promise<ItemSalesVolume | null> {
  try {
    const res = await database.execute({
      sql: `SELECT updated_at, sales_24h, sales_7d, sales_30d, sales_360d,
                   price_24h, price_30d, price_360d, quotation_360d_days_observed,
                   avg_daily_sales, suggested_price, price_strategy
            FROM profile_sales_volume WHERE profile_id = ? AND item_id = ?`,
      args: [profileId, itemId],
    });
    if (res.rows.length > 0) {
      return mapSalesVolumeRow(res.rows[0] as Record<string, unknown>, 0);
    }
  } catch (err) {
    console.warn(`[getProfileSalesVolumeForItem] Error:`, err);
  }
  return null;
}

export async function setItemSalesVolume(
  itemId: number,
  volume: Partial<ItemSalesVolume>,
  profileId?: number,
  updatedAt?: number,
): Promise<{ success: boolean; volume: ItemSalesVolume; updatedAt: number }> {
  invalidateServerBootstrapCache();
  const pid = profileId || (await getActivePriceProfileId());
  const now = updatedAt && updatedAt > 0 ? updatedAt : Date.now();

  try {
    const existing = await database.execute({
      sql: `SELECT updated_at, sales_24h, sales_7d, sales_30d, sales_360d,
                   price_24h, price_30d, price_360d, quotation_360d_days_observed,
                   avg_daily_sales, suggested_price, price_strategy
            FROM profile_sales_volume WHERE profile_id = ? AND item_id = ?`,
      args: [pid, itemId],
    });
    if (existing.rows.length > 0) {
      const existingTime = Number(existing.rows[0].updated_at) || 0;
      if (existingTime > now) {
        return {
          success: false,
          updatedAt: existingTime,
          volume: mapSalesVolumeRow(existing.rows[0] as Record<string, unknown>, existingTime),
        };
      }
    }
  } catch {
    // Ignore
  }

  const isQuotation =
    volume.sales7d != null ||
    volume.sales30d != null ||
    volume.sales24h != null ||
    volume.suggestedPrice != null;
  let s24 = volume.sales24h != null ? Math.max(0, Math.trunc(volume.sales24h)) : (isQuotation ? 0 : null);
  let s7 = volume.sales7d != null ? Math.max(0, Math.trunc(volume.sales7d)) : (isQuotation ? 0 : null);
  let s30 = volume.sales30d != null ? Math.max(0, Math.trunc(volume.sales30d)) : null;
  let s360 = volume.sales360d != null ? Math.max(0, Math.trunc(volume.sales360d)) : null;

  if (s24 != null && s7 != null && s24 > s7) {
    s7 = s24;
  }
  if (s7 != null && s30 != null && s7 > s30) {
    s30 = s7;
  }
  if (s30 != null && s360 != null && s30 > s360) {
    s360 = s30;
  }

  const p24 = volume.price24h != null ? Math.max(0, Math.trunc(volume.price24h)) : null;
  const p30 = volume.price30d != null ? Math.max(0, Math.trunc(volume.price30d)) : null;
  const p360 = volume.price360d != null ? Math.max(0, Math.trunc(volume.price360d)) : null;
  const days360 =
    volume.quotation360dDaysObserved != null ? Math.max(0, Math.trunc(volume.quotation360dDaysObserved)) : null;

  const avg = (s24 === 0 && s7 === 0)
    ? 0
    : (volume.avgDailySales != null ? Math.max(0, Number(volume.avgDailySales)) : null);
  const sug = volume.suggestedPrice != null ? Math.max(0, Math.trunc(volume.suggestedPrice)) : null;
  const strat = volume.priceStrategy || null;

  await database.execute({
    sql: `INSERT INTO profile_sales_volume (
      profile_id, item_id, sales_24h, sales_7d, sales_30d, sales_360d,
      price_24h, price_30d, price_360d, quotation_360d_days_observed,
      avg_daily_sales, suggested_price, price_strategy, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(profile_id, item_id) DO UPDATE SET
      sales_24h = excluded.sales_24h,
      sales_7d = excluded.sales_7d,
      sales_30d = excluded.sales_30d,
      sales_360d = excluded.sales_360d,
      price_24h = excluded.price_24h,
      price_30d = excluded.price_30d,
      price_360d = excluded.price_360d,
      quotation_360d_days_observed = excluded.quotation_360d_days_observed,
      avg_daily_sales = excluded.avg_daily_sales,
      suggested_price = excluded.suggested_price,
      price_strategy = excluded.price_strategy,
      updated_at = excluded.updated_at
    WHERE excluded.updated_at >= profile_sales_volume.updated_at`,
    args: [pid, itemId, s24, s7, s30, s360, p24, p30, p360, days360, avg, sug, strat, now],
  });

  const has360d = s360 !== null || p360 !== null;
  const fullVol: ItemSalesVolume = {
    sales24h: s24 ?? undefined,
    sales7d: s7 ?? undefined,
    sales30d: s30 ?? undefined,
    sales360d: s360 ?? undefined,
    price24h: p24 ?? undefined,
    price30d: p30 ?? undefined,
    price360d: p360 ?? undefined,
    quotation360dDaysObserved: days360 ?? undefined,
    is360dLowConfidence: has360d ? days360 == null || days360 < 180 : undefined,
    avgDailySales: avg ?? undefined,
    suggestedPrice: sug ?? undefined,
    priceStrategy: strat as ItemSalesVolume["priceStrategy"],
    updatedAt: now,
  };

  marketEvents.emit("volume_update", {
    profileId: pid,
    itemId,
    volume: fullVol,
    updatedAt: now,
  });

  await correctPricesAgainstSalesVolume(pid, { [itemId]: fullVol });

  return { success: true, volume: fullVol, updatedAt: now };
}

export async function bulkSetItemSalesVolume(
  volumes: Record<number, Partial<ItemSalesVolume>>,
  profileId?: number,
): Promise<{ success: boolean; count: number }> {
  invalidateServerBootstrapCache();
  const pid = profileId || (await getActivePriceProfileId());
  const statements: Array<{ sql: string; args: InValue[] }> = [];

  for (const [idStr, vol] of Object.entries(volumes)) {
    const itemId = Number(idStr);
    if (!itemId || !vol) continue;
    const now = vol.updatedAt && vol.updatedAt > 0 ? vol.updatedAt : Date.now();
    const isQuotation =
      vol.sales7d != null ||
      vol.sales30d != null ||
      vol.sales24h != null ||
      vol.suggestedPrice != null;
    let s24 = vol.sales24h != null ? Math.max(0, Math.trunc(vol.sales24h)) : (isQuotation ? 0 : null);
    let s7 = vol.sales7d != null ? Math.max(0, Math.trunc(vol.sales7d)) : (isQuotation ? 0 : null);
    let s30 = vol.sales30d != null ? Math.max(0, Math.trunc(vol.sales30d)) : null;
    let s360 = vol.sales360d != null ? Math.max(0, Math.trunc(vol.sales360d)) : null;

    if (s24 != null && s7 != null && s24 > s7) {
      s7 = s24;
    }
    if (s7 != null && s30 != null && s7 > s30) {
      s30 = s7;
    }
    if (s30 != null && s360 != null && s30 > s360) {
      s360 = s30;
    }

    const p24 = vol.price24h != null ? Math.max(0, Math.trunc(vol.price24h)) : null;
    const p30 = vol.price30d != null ? Math.max(0, Math.trunc(vol.price30d)) : null;
    const p360 = vol.price360d != null ? Math.max(0, Math.trunc(vol.price360d)) : null;
    const days360 =
      vol.quotation360dDaysObserved != null ? Math.max(0, Math.trunc(vol.quotation360dDaysObserved)) : null;

    const avg = (s24 === 0 && s7 === 0)
      ? 0
      : (vol.avgDailySales != null ? Math.max(0, Number(vol.avgDailySales)) : null);
    const sug = vol.suggestedPrice != null ? Math.max(0, Math.trunc(vol.suggestedPrice)) : null;
    const strat = vol.priceStrategy || null;

    statements.push({
      sql: `INSERT INTO profile_sales_volume (
        profile_id, item_id, sales_24h, sales_7d, sales_30d, sales_360d,
        price_24h, price_30d, price_360d, quotation_360d_days_observed,
        avg_daily_sales, suggested_price, price_strategy, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(profile_id, item_id) DO UPDATE SET
        sales_24h = excluded.sales_24h,
        sales_7d = excluded.sales_7d,
        sales_30d = excluded.sales_30d,
        sales_360d = excluded.sales_360d,
        price_24h = excluded.price_24h,
        price_30d = excluded.price_30d,
        price_360d = excluded.price_360d,
        quotation_360d_days_observed = excluded.quotation_360d_days_observed,
        avg_daily_sales = excluded.avg_daily_sales,
        suggested_price = excluded.suggested_price,
        price_strategy = excluded.price_strategy,
        updated_at = excluded.updated_at
      WHERE excluded.updated_at >= profile_sales_volume.updated_at`,
      args: [pid, itemId, s24, s7, s30, s360, p24, p30, p360, days360, avg, sug, strat, now],
    });
  }

  if (statements.length > 0) {
    await database.batch(statements, "write");
    marketEvents.emit("batch_volume_updated", {
      profileId: pid,
      count: statements.length,
      timestamp: Date.now(),
    });
  }

  return { success: true, count: statements.length };
}

export interface SalesVolumeInput extends Partial<ItemSalesVolume> {
  suggested_price?: number;
}

export async function correctPricesAgainstSalesVolume(
  profileId: number,
  volumes: Record<number, SalesVolumeInput>,
): Promise<Array<{ item_id: number; item_name: string; old_price: number; new_price: number }>> {
  const corrected: Array<{ item_id: number; item_name: string; old_price: number; new_price: number }> = [];
  const entries = Object.entries(volumes);

  for (const [idStr, sv] of entries) {
    const sItemId = Number(idStr);
    const sug = Number(sv?.suggestedPrice || sv?.suggested_price || 0);
    if (sItemId > 0 && sug >= 1) {
      const currentPrice = await getPrice(profileId, sItemId);
      if (currentPrice > 0) {
        const isExaggerated = currentPrice >= sug * 3.0;
        if (isExaggerated) {
          await upsertPrice(profileId, sItemId, sug, "cotizacion_safeguard");
          invalidateServerBootstrapCache();

          let itemName = "";
          try {
            const it = await getOrFetchItemById(sItemId);
            itemName = it?.name?.es || `Objeto #${sItemId}`;
          } catch {
            itemName = `Objeto #${sItemId}`;
          }

          marketEvents.emit("price_update", {
            profileId,
            itemId: sItemId,
            price: sug,
            updatedAt: Date.now(),
            name: itemName,
            source: "cotizacion_safeguard",
          });

          corrected.push({
            item_id: sItemId,
            item_name: itemName,
            old_price: currentPrice,
            new_price: sug,
          });
        }
      } else {
        await upsertPrice(profileId, sItemId, sug, "cotizacion_sin_stock");
        invalidateServerBootstrapCache();

        let itemName = "";
        try {
          const it = await getOrFetchItemById(sItemId);
          itemName = it?.name?.es || `Objeto #${sItemId}`;
        } catch {
          itemName = `Objeto #${sItemId}`;
        }

        marketEvents.emit("price_update", {
          profileId,
          itemId: sItemId,
          price: sug,
          updatedAt: Date.now(),
          name: itemName,
          source: "cotizacion_sin_stock",
        });

        corrected.push({
          item_id: sItemId,
          item_name: itemName,
          old_price: 0,
          new_price: sug,
        });
      }
    }
  }

  return corrected;
}
