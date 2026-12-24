import type { InValue } from "@libsql/client";
import { database, marketEvents } from "../connection.js";
import { getPriceProfiles, getActivePriceProfileId } from "../serverProfiles.js";
import {
  calculateItemMarketPrice,
  type IngestMarketPricePayload,
  type IngestMarketPriceResult,
} from "../priceCalculator.js";
import { ALL_DOFUS_RUNES_DICT } from "../../../data/dofusAllRunesDict.js";
import { SUPPLEMENTARY_ITEMS_DICT } from "../../../data/supplementaryItemsDict.js";
import { STATIC_ITEMS_DICT } from "../../../data/staticItemsDict.js";
import type {
  DofusItem,
  ItemSalesVolume,
  MarketPriceMap,
  PriceUpdatedAtMap,
  SalesVolumeMap,
} from "../../../types.js";
import { getOrFetchItemById } from "./items.js";
import { upsertPrice } from "./marketPrices.js";
import { getProfileSalesVolumeForItem } from "./marketSalesVolume.js";
import { invalidateServerBootstrapCache } from "./sync.js";

export async function getProfileIdByServerNameOrSlug(
  serverNameOrSlug?: string,
): Promise<{ profileId: number; profileName: string }> {
  const profiles = await getPriceProfiles();
  const activePid = await getActivePriceProfileId();
  const activeProfile = profiles.find((p) => p.id === activePid) || profiles[0];

  if (!serverNameOrSlug || typeof serverNameOrSlug !== "string" || !serverNameOrSlug.trim()) {
    return { profileId: activeProfile?.id || 1, profileName: activeProfile?.name || "Draconiros" };
  }

  const clean = serverNameOrSlug.trim().toLowerCase().replace(/[\s\-_]/g, "");
  const match = profiles.find((p) => {
    const pSlug = p.slug.toLowerCase().replace(/[\s\-_]/g, "");
    const pName = p.name.toLowerCase().replace(/[\s\-_]/g, "");
    return pSlug === clean || pName === clean || pSlug.includes(clean) || clean.includes(pSlug);
  });

  if (match) {
    return { profileId: match.id, profileName: match.name };
  }

  return { profileId: activeProfile?.id || 1, profileName: activeProfile?.name || "Draconiros" };
}

function resolveIngestItemMetadata(
  itemId: number,
  itemRecord: DofusItem | null,
  fallbackName?: string,
): { resolvedName: string; isKnownValidItem: boolean } {
  let resolvedName = (fallbackName || "").trim();
  if (itemRecord?.name?.es && !itemRecord.name.es.startsWith("Objeto #") && !itemRecord.name.es.startsWith("Item #")) {
    resolvedName = itemRecord.name.es;
  } else if (ALL_DOFUS_RUNES_DICT[String(itemId)]) {
    resolvedName = ALL_DOFUS_RUNES_DICT[String(itemId)];
  } else if (SUPPLEMENTARY_ITEMS_DICT[String(itemId)]) {
    resolvedName = SUPPLEMENTARY_ITEMS_DICT[String(itemId)];
  }

  const isKnownValidItem = !!(
    (itemRecord && itemRecord.name?.es && !itemRecord.name.es.startsWith("Objeto #") && !itemRecord.name.es.startsWith("Item #")) ||
    ALL_DOFUS_RUNES_DICT[String(itemId)] ||
    SUPPLEMENTARY_ITEMS_DICT[String(itemId)] ||
    STATIC_ITEMS_DICT[String(itemId)]
  );

  const valid =
    isKnownValidItem &&
    !!resolvedName &&
    !resolvedName.startsWith("Objeto #") &&
    !resolvedName.startsWith("Item #") &&
    !(resolvedName.toLowerCase() === "puré pic-feil" && itemId !== 35089);

  return { resolvedName, isKnownValidItem: valid };
}

export async function processAndIngestMarketPrice(
  payload: IngestMarketPricePayload,
): Promise<IngestMarketPriceResult> {
  const itemId = Number(payload.item_id);
  if (!itemId || Number.isNaN(itemId) || itemId <= 0 || itemId > 1_000_000_000) {
    throw new Error("El campo 'item_id' es obligatorio y debe ser un número entero positivo válido.");
  }

  let itemRecord: DofusItem | null = null;
  try {
    itemRecord = await getOrFetchItemById(itemId);
  } catch {
    // ignore
  }

  const { resolvedName, isKnownValidItem } = resolveIngestItemMetadata(
    itemId,
    itemRecord,
    payload.item_name,
  );

  if (!isKnownValidItem) {
    console.warn(`[Market Ingest] ID descartado por no existir en Dofus o colisión inválida: #${itemId} (${resolvedName})`);
    return {
      success: false,
      item_id: itemId,
      name: `Objeto Inválido #${itemId}`,
      type: "desconocido",
      calculated_price: 0,
      min_price: 0,
      max_price: 0,
      raw_average: 0,
      offers_count: 0,
      filtered_outliers: 0,
      anti_troll_triggered: false,
      server: payload.server || "Draconiros",
      profile_id: 1,
      updated_at: Date.now(),
    };
  }

  const cleanServer = typeof payload.server === "string" ? payload.server.slice(0, 60) : "";
  const { profileId, profileName } = await getProfileIdByServerNameOrSlug(cleanServer);

  let refSuggestedPrice = Number(payload.suggested_price || payload.suggestedPrice || 0);
  if (!refSuggestedPrice) {
    const vol = await getProfileSalesVolumeForItem(profileId, itemId);
    refSuggestedPrice = vol?.suggestedPrice || 0;
  }

  const calc = calculateItemMarketPrice(itemRecord, payload.precios, (payload.type || "").toLowerCase(), refSuggestedPrice);

  const now = Date.now();
  if (calc.finalPrice > 0) {
    await upsertPrice(profileId, itemId, calc.finalPrice, payload.source || "sniffer");
    invalidateServerBootstrapCache();
    marketEvents.emit("price_update", {
      profileId,
      itemId,
      price: calc.finalPrice,
      updatedAt: now,
      name: resolvedName,
      source: payload.source || "sniffer",
    });
  }

  return {
    success: true,
    item_id: itemId,
    name: resolvedName,
    type: calc.resolvedType,
    calculated_price: calc.finalPrice,
    min_price: calc.minPrice,
    max_price: calc.maxPrice,
    raw_average: calc.rawAvg,
    offers_count: calc.offersCount,
    filtered_outliers: calc.filteredOutliers,
    anti_troll_triggered: calc.antiTrollTriggered,
    server: profileName,
    profile_id: profileId,
    updated_at: now,
  };
}

export async function processAndIngestMarketPricesBatch(
  items: IngestMarketPricePayload[],
): Promise<{ success: boolean; total_processed: number; results: IngestMarketPriceResult[] }> {
  if (!Array.isArray(items) || items.length === 0) {
    return { success: true, total_processed: 0, results: [] };
  }

  const results: IngestMarketPriceResult[] = [];
  const profileMap = new Map<string, { profileId: number; profileName: string }>();
  const suggestedPriceMap = new Map<string, number>();

  const idsNeedingSuggested = items
    .filter((p) => !p.suggested_price && !p.suggestedPrice)
    .map((p) => Number(p.item_id))
    .filter((id) => id > 0);

  if (idsNeedingSuggested.length > 0) {
    const CHUNK_SIZE = 50;
    for (let i = 0; i < idsNeedingSuggested.length; i += CHUNK_SIZE) {
      const chunk = idsNeedingSuggested.slice(i, i + CHUNK_SIZE);
      const placeholders = chunk.map(() => "?").join(",");
      try {
        const queryRes = await database.execute({
          sql: `SELECT profile_id, item_id, suggested_price FROM profile_sales_volume WHERE item_id IN (${placeholders})`,
          args: chunk,
        });
        for (const row of queryRes.rows) {
          const pid = Number(row.profile_id);
          const iid = Number(row.item_id);
          const sug = Number(row.suggested_price) || 0;
          if (sug > 0) {
            suggestedPriceMap.set(`${pid}:${iid}`, sug);
          }
        }
      } catch (err) {
        console.warn("[processAndIngestMarketPricesBatch] Error querying suggested prices:", err);
      }
    }
  }

  const parsedItems: Array<{
    payload: IngestMarketPricePayload;
    itemId: number;
    profileId: number;
    profileName: string;
    resolvedType: string;
    finalPrice: number;
    minPrice: number;
    maxPrice: number;
    rawAvg: number;
    offersCount: number;
    filteredOutliers: number;
    antiTrollTriggered: boolean;
    resolvedName: string;
  }> = [];

  for (const payload of items) {
    const itemId = Number(payload.item_id);
    if (!itemId || Number.isNaN(itemId) || itemId <= 0) continue;

    const serverKey = (payload.server || "").trim().toLowerCase();
    let profileInfo = profileMap.get(serverKey);
    if (!profileInfo) {
      profileInfo = await getProfileIdByServerNameOrSlug(payload.server);
      profileMap.set(serverKey, profileInfo);
    }

    const { profileId, profileName } = profileInfo;

    let itemRecord: DofusItem | null = null;
    try {
      itemRecord = await getOrFetchItemById(itemId);
    } catch {}

    const { resolvedName, isKnownValidItem } = resolveIngestItemMetadata(
      itemId,
      itemRecord,
      payload.item_name,
    );
    if (!isKnownValidItem) continue;

    const refSuggestedPrice = Number(
      payload.suggested_price || payload.suggestedPrice || suggestedPriceMap.get(`${profileId}:${itemId}`) || 0,
    );
    const calc = calculateItemMarketPrice(itemRecord, payload.precios, (payload.type || "").toLowerCase(), refSuggestedPrice);

    parsedItems.push({
      payload,
      itemId,
      profileId,
      profileName,
      resolvedType: calc.resolvedType,
      finalPrice: calc.finalPrice,
      minPrice: calc.minPrice,
      maxPrice: calc.maxPrice,
      rawAvg: calc.rawAvg,
      offersCount: calc.offersCount,
      filteredOutliers: calc.filteredOutliers,
      antiTrollTriggered: calc.antiTrollTriggered,
      resolvedName,
    });
  }

  if (parsedItems.length === 0) {
    return { success: true, total_processed: 0, results: [] };
  }

  const now = Date.now();
  const uniqueProfileIds = Array.from(new Set(parsedItems.map((p) => p.profileId)));
  const oldPricesMap = new Map<string, number>();

  for (const pid of uniqueProfileIds) {
    const itemIdsForProfile = Array.from(new Set(parsedItems.filter((p) => p.profileId === pid).map((p) => p.itemId)));
    if (itemIdsForProfile.length > 0) {
      const CHUNK_SIZE = 50;
      for (let i = 0; i < itemIdsForProfile.length; i += CHUNK_SIZE) {
        const chunk = itemIdsForProfile.slice(i, i + CHUNK_SIZE);
        try {
          const placeholders = chunk.map(() => "?").join(",");
          const queryRes = await database.execute({
            sql: `SELECT item_id, price FROM profile_prices WHERE profile_id = ? AND item_id IN (${placeholders})`,
            args: [pid, ...chunk],
          });
          for (const row of queryRes.rows) {
            oldPricesMap.set(`${pid}:${row.item_id}`, Number(row.price) || 0);
          }
        } catch (err) {
          console.warn(`[processAndIngestMarketPricesBatch] Error querying old prices chunk for profile ${pid}:`, err);
        }
      }
    }
  }

  const statements: Array<{ sql: string; args: InValue[] }> = [];

  for (const item of parsedItems) {
    const {
      profileId,
      profileName,
      itemId,
      finalPrice,
      minPrice,
      maxPrice,
      rawAvg,
      offersCount,
      filteredOutliers,
      antiTrollTriggered,
      resolvedName,
      resolvedType,
      payload,
    } = item;
    const key = `${profileId}:${itemId}`;
    const oldPrice = oldPricesMap.get(key) || 0;

    if (finalPrice > 0) {
      statements.push({
        sql: `INSERT INTO profile_prices (profile_id, item_id, price, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(profile_id, item_id) DO UPDATE SET price = excluded.price, updated_at = excluded.updated_at`,
        args: [profileId, itemId, finalPrice, now],
      });

      if (finalPrice !== oldPrice) {
        const diff = finalPrice - oldPrice;
        const pctChange =
          oldPrice > 0
            ? ((finalPrice - oldPrice) / oldPrice) * 100
            : finalPrice > 0
            ? 100
            : 0;
        statements.push({
          sql: `INSERT INTO price_history (profile_id, item_id, price, old_price, difference, percentage_change, source, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            profileId,
            itemId,
            finalPrice,
            oldPrice,
            diff,
            Number(pctChange.toFixed(2)),
            payload.source || "sniffer",
            now,
          ],
        });
      }
    }

    results.push({
      success: true,
      item_id: itemId,
      name: resolvedName,
      type: resolvedType,
      calculated_price: finalPrice,
      min_price: minPrice,
      max_price: maxPrice,
      raw_average: rawAvg,
      offers_count: offersCount,
      filtered_outliers: filteredOutliers,
      anti_troll_triggered: antiTrollTriggered,
      server: profileName,
      profile_id: profileId,
      updated_at: now,
    });
  }

  if (statements.length > 0) {
    for (let i = 0; i < statements.length; i += 250) {
      await database.batch(statements.slice(i, i + 250), "write");
    }
  }

  invalidateServerBootstrapCache();

  if (results.length > 0) {
    const batchPrices: MarketPriceMap = {};
    const batchUpdatedAt: PriceUpdatedAtMap = {};
    for (const r of results) {
      if (r.calculated_price > 0) {
        batchPrices[r.item_id] = r.calculated_price;
        batchUpdatedAt[r.item_id] = r.updated_at;
      }
    }
    marketEvents.emit("batch_updated", {
      profileId: results[0]?.profile_id || 1,
      prices: batchPrices,
      priceUpdatedAt: batchUpdatedAt,
      count: Object.keys(batchPrices).length,
      timestamp: Date.now(),
    });
  }

  return {
    success: true,
    total_processed: results.length,
    results,
  };
}

export async function getLatestMarketPricesDelta(
  profileId: number,
  sinceTimestamp: number = 0,
): Promise<{
  prices: MarketPriceMap;
  priceUpdatedAt: PriceUpdatedAtMap;
  salesVolume: SalesVolumeMap;
  serverTime: number;
  totalUpdated: number;
}> {
  const serverTime = Date.now();
  const safeSince = Number(sinceTimestamp) || 0;

  try {
    const [priceResult, volumeResult] = await Promise.all([
      database.execute({
        sql: "SELECT item_id, price, updated_at FROM profile_prices WHERE profile_id = ? AND updated_at >= ? ORDER BY updated_at ASC",
        args: [profileId, safeSince],
      }),
      database
        .execute({
          sql: `SELECT item_id, sales_24h, sales_7d, sales_30d, sales_360d,
                       price_24h, price_30d, price_360d, quotation_360d_days_observed,
                       avg_daily_sales, suggested_price, price_strategy, updated_at
                FROM profile_sales_volume WHERE profile_id = ? AND updated_at >= ? ORDER BY updated_at ASC`,
          args: [profileId, safeSince],
        })
        .catch(() => ({ rows: [] as Array<Record<string, unknown>> })),
    ]);

    const prices: MarketPriceMap = {};
    const priceUpdatedAt: PriceUpdatedAtMap = {};
    const salesVolume: SalesVolumeMap = {};

    for (const row of priceResult.rows) {
      const itemId = Number(row.item_id);
      prices[itemId] = Number(row.price);
      priceUpdatedAt[itemId] = Number(row.updated_at);
    }

    for (const row of volumeResult.rows) {
      const itemId = Number(row.item_id);
      if (itemId > 0) {
        const sales360d = row.sales_360d != null ? Number(row.sales_360d) : undefined;
        const price360d = row.price_360d != null ? Number(row.price_360d) : undefined;
        const daysObserved =
          row.quotation_360d_days_observed != null ? Number(row.quotation_360d_days_observed) : undefined;
        const has360d = sales360d !== undefined || price360d !== undefined;
        salesVolume[itemId] = {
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
          updatedAt: Number(row.updated_at) || Date.now(),
        };
      }
    }

    return {
      prices,
      priceUpdatedAt,
      salesVolume,
      serverTime,
      totalUpdated: Object.keys(prices).length + Object.keys(salesVolume).length,
    };
  } catch (err) {
    console.error("[getLatestMarketPricesDelta Error]:", err);
    return {
      prices: {},
      priceUpdatedAt: {},
      salesVolume: {},
      serverTime,
      totalUpdated: 0,
    };
  }
}
