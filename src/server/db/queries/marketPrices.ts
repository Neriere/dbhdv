import type { InValue } from "@libsql/client";
import { database } from "../connection.js";
import {
  getPriceProfiles,
  getActivePriceProfileId,
  setActivePriceProfileId,
} from "../serverProfiles.js";
import type { MarketPriceMap, PriceUpdatedAtMap } from "../../../types.js";
import { getProfileCoefficients } from "./marketCoefficients.js";
import { invalidateServerBootstrapCache } from "./sync.js";

export async function getPrice(profileId: number, itemId: number): Promise<number> {
  try {
    const res = await database.execute({
      sql: "SELECT price FROM profile_prices WHERE profile_id = ? AND item_id = ?",
      args: [profileId, itemId],
    });
    if (res.rows.length > 0) {
      return Number(res.rows[0].price) || 0;
    }
  } catch (err) {
    console.warn(`[getPrice] Error:`, err);
  }
  return 0;
}

export async function upsertPrice(
  profileId: number,
  itemId: number,
  price: number,
  source: string = "manual",
  updatedAt?: number,
): Promise<boolean> {
  const cleanPrice = Math.max(0, Math.trunc(price));
  const now = updatedAt && updatedAt > 0 ? updatedAt : Date.now();

  let oldPrice = 0;
  let existingUpdatedAt = 0;
  try {
    const existing = await database.execute({
      sql: "SELECT price, updated_at FROM profile_prices WHERE profile_id = ? AND item_id = ?",
      args: [profileId, itemId],
    });
    if (existing.rows.length > 0) {
      oldPrice = Number(existing.rows[0].price) || 0;
      existingUpdatedAt = Number(existing.rows[0].updated_at) || 0;
      if (existingUpdatedAt > now) {
        return false;
      }
    }
  } catch {
    // Ignore
  }

  await database.execute({
    sql: `INSERT INTO profile_prices (profile_id, item_id, price, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(profile_id, item_id) DO UPDATE SET price = excluded.price, updated_at = excluded.updated_at WHERE excluded.updated_at >= profile_prices.updated_at`,
    args: [profileId, itemId, cleanPrice, now],
  });

  if (cleanPrice !== oldPrice) {
    const diff = cleanPrice - oldPrice;
    const pctChange =
      oldPrice > 0
        ? ((cleanPrice - oldPrice) / oldPrice) * 100
        : cleanPrice > 0
        ? 100
        : 0;
    try {
      await database.execute({
        sql: `INSERT INTO price_history (profile_id, item_id, price, old_price, difference, percentage_change, source, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          profileId,
          itemId,
          cleanPrice,
          oldPrice,
          diff,
          Number(pctChange.toFixed(2)),
          source,
          now,
        ],
      });
    } catch {
      // Ignore
    }
  }

  return true;
}

export async function replaceAllPrices(
  profileId: number,
  prices: MarketPriceMap,
  source: string = "batch",
): Promise<void> {
  const existingRes = await database.execute({
    sql: "SELECT item_id, price FROM profile_prices WHERE profile_id = ?",
    args: [profileId],
  });
  const oldPricesMap: Record<number, number> = {};
  for (const row of existingRes.rows) {
    oldPricesMap[Number(row.item_id)] = Number(row.price) || 0;
  }

  await database.execute({
    sql: "DELETE FROM profile_prices WHERE profile_id = ?",
    args: [profileId],
  });
  const now = Date.now();
  const statements = Object.entries(prices).map(([itemId, price]) => ({
    sql: `INSERT INTO profile_prices (profile_id, item_id, price, updated_at) VALUES (?, ?, ?, ?)`,
    args: [profileId, Number(itemId), Math.max(0, Math.trunc(Number(price) || 0)), now],
  }));
  for (let i = 0; i < statements.length; i += 250)
    await database.batch(statements.slice(i, i + 250), "write");

  const historyStatements: Array<{ sql: string; args: InValue[] }> = [];
  for (const [itemIdStr, price] of Object.entries(prices)) {
    const itemId = Number(itemIdStr);
    const cleanPrice = Math.max(0, Math.trunc(Number(price) || 0));
    const oldPrice = oldPricesMap[itemId] || 0;
    if (cleanPrice !== oldPrice) {
      const diff = cleanPrice - oldPrice;
      const pctChange =
        oldPrice > 0
          ? ((cleanPrice - oldPrice) / oldPrice) * 100
          : cleanPrice > 0
          ? 100
          : 0;
      historyStatements.push({
        sql: `INSERT INTO price_history (profile_id, item_id, price, old_price, difference, percentage_change, source, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          profileId,
          itemId,
          cleanPrice,
          oldPrice,
          diff,
          Number(pctChange.toFixed(2)),
          source,
          now,
        ],
      });
    }
  }
  for (let i = 0; i < historyStatements.length; i += 250) {
    await database.batch(historyStatements.slice(i, i + 250), "write");
  }
}

export async function clearAllPrices(profileId: number): Promise<void> {
  await database.execute({
    sql: "DELETE FROM profile_prices WHERE profile_id = ?",
    args: [profileId],
  });
}

export async function getPricesAndUpdatedAtMaps(
  profileId: number,
): Promise<{ prices: MarketPriceMap; priceUpdatedAt: PriceUpdatedAtMap }> {
  const result = await database.execute({
    sql: "SELECT item_id, price, updated_at FROM profile_prices WHERE profile_id = ?",
    args: [profileId],
  });
  const prices: MarketPriceMap = {};
  const priceUpdatedAt: PriceUpdatedAtMap = {};
  for (const row of result.rows) {
    const itemId = Number(row.item_id);
    prices[itemId] = Number(row.price);
    priceUpdatedAt[itemId] = Number(row.updated_at);
  }

  // Fallback para objetos sin stock / sin precio en mercadillo pero con cotización sugerida
  try {
    const volResult = await database.execute({
      sql: "SELECT item_id, suggested_price, updated_at FROM profile_sales_volume WHERE profile_id = ? AND suggested_price >= 1",
      args: [profileId],
    });
    for (const row of volResult.rows) {
      const itemId = Number(row.item_id);
      if ((prices[itemId] === undefined || prices[itemId] <= 0) && row.suggested_price) {
        prices[itemId] = Number(row.suggested_price);
        if (!priceUpdatedAt[itemId]) {
          priceUpdatedAt[itemId] = Number(row.updated_at) || Date.now();
        }
      }
    }
  } catch {
    // Si la consulta falla o no está disponible, continuar con los precios directos
  }

  return { prices, priceUpdatedAt };
}

export async function getPricesMap(profileId: number): Promise<MarketPriceMap> {
  const { prices } = await getPricesAndUpdatedAtMaps(profileId);
  return prices;
}

export async function getPriceUpdatedAtMap(profileId: number): Promise<PriceUpdatedAtMap> {
  const { priceUpdatedAt } = await getPricesAndUpdatedAtMaps(profileId);
  return priceUpdatedAt;
}

export async function setItemPrice(
  itemId: number,
  price: number,
  profileId?: number,
  source: string = "manual",
  updatedAt?: number,
): Promise<{
  prices: MarketPriceMap;
  priceUpdatedAt: PriceUpdatedAtMap;
  activePriceProfileId: number;
  applied: boolean;
}> {
  invalidateServerBootstrapCache();
  const pid = profileId || (await getActivePriceProfileId());
  const applied = await upsertPrice(pid, itemId, price, source, updatedAt);
  const { prices, priceUpdatedAt } = await getPricesAndUpdatedAtMaps(pid);
  return {
    prices,
    priceUpdatedAt,
    activePriceProfileId: pid,
    applied,
  };
}

export async function overwritePrices(prices: MarketPriceMap, profileId?: number) {
  invalidateServerBootstrapCache();
  const pid = profileId || (await getActivePriceProfileId());
  await replaceAllPrices(pid, prices);
  const { prices: updatedPrices, priceUpdatedAt } = await getPricesAndUpdatedAtMaps(pid);
  return {
    prices: updatedPrices,
    priceUpdatedAt,
    activePriceProfileId: pid,
  };
}

export async function deleteAllStoredPrices(profileId?: number) {
  invalidateServerBootstrapCache();
  const pid = profileId || (await getActivePriceProfileId());
  await clearAllPrices(pid);
  const { prices, priceUpdatedAt } = await getPricesAndUpdatedAtMaps(pid);
  return {
    prices,
    priceUpdatedAt,
    activePriceProfileId: pid,
  };
}

export async function changeActivePriceProfile(profileId: number) {
  invalidateServerBootstrapCache();
  const pid = await setActivePriceProfileId(profileId);
  const coeffData = await getProfileCoefficients(pid);
  const { prices, priceUpdatedAt } = await getPricesAndUpdatedAtMaps(pid);
  return {
    activePriceProfileId: pid,
    prices,
    priceUpdatedAt,
    coefficients: coeffData.coefficients,
    coefficientUpdatedAt: coeffData.coefficientUpdatedAt,
    manualEdits: coeffData.manualEdits,
    profiles: await getPriceProfiles(),
  };
}

export async function getPriceProfileState() {
  const pid = await getActivePriceProfileId();
  return {
    activePriceProfileId: pid,
    profiles: await getPriceProfiles(),
    prices: await getPricesMap(pid),
    priceUpdatedAt: await getPriceUpdatedAtMap(pid),
  };
}
