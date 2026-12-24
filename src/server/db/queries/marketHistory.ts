import type { InValue } from "@libsql/client";
import { database } from "../connection.js";
import { getActivePriceProfileId } from "../serverProfiles.js";
import { STATIC_ITEMS_DICT } from "../../../data/staticItemsDict.js";
import bycGeneratedDb from "../../../data/bycGeneratedDbData.js";
import type {
  PriceChangeInfo,
  PriceHistoryEntry,
  ItemPriceHistorySummary,
} from "../../../types.js";
import { upsertPrice, getPricesMap, getPriceUpdatedAtMap } from "./marketPrices.js";
import { invalidateServerBootstrapCache } from "./sync.js";

export async function getPriceHistory(options: {
  profileId?: number;
  itemId?: number;
  limit?: number;
  offset?: number;
  search?: string;
  filter?: "all" | "increased" | "decreased";
}) {
  const profileId = options.profileId || (await getActivePriceProfileId());
  const limit = Math.min(200, Math.max(1, options.limit || 50));
  const offset = Math.max(0, options.offset || 0);

  const whereClauses: string[] = [`h.profile_id = ${profileId}`];
  const args: InValue[] = [];

  if (options.itemId) {
    whereClauses.push(`h.item_id = ?`);
    args.push(options.itemId);
  }

  if (options.filter === "increased") {
    whereClauses.push(`h.difference > 0`);
  } else if (options.filter === "decreased") {
    whereClauses.push(`h.difference < 0`);
  }

  if (options.search && options.search.trim().length > 0) {
    const term = `%${options.search.trim()}%`;
    whereClauses.push(`(i.name_es LIKE ? OR CAST(h.item_id AS TEXT) LIKE ?)`);
    args.push(term, term);
  }

  const whereSql = `WHERE ${whereClauses.join(" AND ")}`;

  const totalCountRes = await database.execute({
    sql: `SELECT COUNT(*) as count FROM price_history h LEFT JOIN items i ON h.item_id = i.id ${whereSql}`,
    args,
  });
  const total = Number(totalCountRes.rows[0]?.count || 0);

  const querySql = `
    SELECT 
      h.id,
      h.profile_id,
      h.item_id,
      h.price,
      h.old_price,
      h.difference,
      h.percentage_change,
      h.source,
      h.timestamp,
      i.name_es as item_name,
      i.icon_id as item_icon_id,
      i.level as item_level,
      i.type_id as item_type_id,
      i.payload_json
    FROM price_history h
    LEFT JOIN items i ON h.item_id = i.id
    ${whereSql}
    ORDER BY h.timestamp DESC, h.id DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  const rowsRes = await database.execute({
    sql: querySql,
    args,
  });

  const entries: PriceHistoryEntry[] = rowsRes.rows.map((row) => {
    let typeName = "";
    if (row.payload_json) {
      try {
        const itemObj = JSON.parse(row.payload_json as string);
        typeName = itemObj.type?.name?.es || itemObj.type?.name?.fr || "";
      } catch {}
    }

    return {
      id: Number(row.id),
      profileId: Number(row.profile_id),
      itemId: Number(row.item_id),
      itemName: String(row.item_name || `Objeto #${row.item_id}`),
      itemIconId: Number(row.item_icon_id) || Number(row.item_id),
      itemLevel: Number(row.item_level) || 1,
      itemTypeId: Number(row.item_type_id) || 0,
      itemTypeName: typeName,
      price: Number(row.price),
      oldPrice: Number(row.old_price),
      difference: Number(row.difference),
      percentageChange: Number(row.percentage_change),
      source: String(row.source || "manual"),
      timestamp: Number(row.timestamp),
    };
  });

  return {
    total,
    limit,
    offset,
    entries,
  };
}

export async function getItemPriceHistory(
  itemId: number,
  profileId?: number,
): Promise<ItemPriceHistorySummary> {
  const pid = profileId || (await getActivePriceProfileId());
  const rowsRes = await database.execute({
    sql: `
      SELECT 
        h.id,
        h.profile_id,
        h.item_id,
        h.price,
        h.old_price,
        h.difference,
        h.percentage_change,
        h.source,
        h.timestamp,
        i.name_es as item_name,
        i.icon_id as item_icon_id,
        i.level as item_level,
        i.type_id as item_type_id
      FROM price_history h
      LEFT JOIN items i ON h.item_id = i.id
      WHERE h.profile_id = ? AND h.item_id = ?
      ORDER BY h.timestamp ASC, h.id ASC
    `,
    args: [pid, itemId],
  });

  const history: PriceHistoryEntry[] = rowsRes.rows.map((row) => ({
    id: Number(row.id),
    profileId: Number(row.profile_id),
    itemId: Number(row.item_id),
    itemName: String(row.item_name || `Objeto #${row.item_id}`),
    itemIconId: Number(row.item_icon_id) || Number(row.item_id),
    itemLevel: Number(row.item_level) || 1,
    itemTypeId: Number(row.item_type_id) || 0,
    price: Number(row.price),
    oldPrice: Number(row.old_price),
    difference: Number(row.difference),
    percentageChange: Number(row.percentage_change),
    source: String(row.source || "manual"),
    timestamp: Number(row.timestamp),
  }));

  const currentRes = await database.execute({
    sql: `SELECT price, updated_at FROM profile_prices WHERE profile_id = ? AND item_id = ?`,
    args: [pid, itemId],
  });
  const currentPrice =
    currentRes.rows.length > 0 ? Number(currentRes.rows[0].price) || 0 : 0;
  const lastUpdatedAt =
    currentRes.rows.length > 0
      ? Number(currentRes.rows[0].updated_at) || Date.now()
      : Date.now();

  const pricesList = history.map((h) => h.price).filter((p) => p > 0);
  if (currentPrice > 0 && !pricesList.includes(currentPrice)) {
    pricesList.push(currentPrice);
  }

  if (history.length === 0 && currentPrice > 0) {
    type FallbackItemRec = { name?: { es?: string }; iconId?: number; level?: number; type?: { id?: number } };
    const staticDict = STATIC_ITEMS_DICT as unknown as Record<number, FallbackItemRec | undefined>;
    const bycDict = bycGeneratedDb as unknown as Record<number, FallbackItemRec | undefined>;
    const itemRec = staticDict[itemId] || bycDict[itemId];
    history.push({
      id: 0,
      profileId: pid,
      itemId,
      itemName: itemRec?.name?.es || `Objeto #${itemId}`,
      itemIconId: itemRec?.iconId || itemId,
      itemLevel: itemRec?.level || 1,
      itemTypeId: itemRec?.type?.id || 0,
      price: currentPrice,
      oldPrice: 0,
      difference: 0,
      percentageChange: 0,
      source: "actual",
      timestamp: lastUpdatedAt,
    });
  }

  const minPrice =
    pricesList.length > 0 ? Math.min(...pricesList) : currentPrice;
  const maxPrice =
    pricesList.length > 0 ? Math.max(...pricesList) : currentPrice;
  const avgPrice =
    pricesList.length > 0
      ? Math.round(pricesList.reduce((a, b) => a + b, 0) / pricesList.length)
      : currentPrice;
  const firstRecordedAt =
    history.length > 0 ? history[0].timestamp : lastUpdatedAt;

  return {
    itemId,
    history,
    minPrice,
    maxPrice,
    avgPrice,
    currentPrice,
    firstRecordedAt,
    lastUpdatedAt,
    totalChanges: history.length === 1 && history[0].id === 0 ? 0 : history.length,
  };
}

export async function revertPriceHistoryEntry(historyId: number) {
  invalidateServerBootstrapCache();
  const entryRes = await database.execute({
    sql: `SELECT profile_id, item_id, old_price, price FROM price_history WHERE id = ?`,
    args: [historyId],
  });
  if (entryRes.rows.length === 0) {
    throw new Error("Entrada de historial no encontrada.");
  }
  const row = entryRes.rows[0];
  const profileId = Number(row.profile_id);
  const itemId = Number(row.item_id);
  const targetPrice = Number(row.old_price);

  await upsertPrice(profileId, itemId, targetPrice, "revert");

  return {
    success: true,
    itemId,
    revertedPrice: targetPrice,
    prices: await getPricesMap(profileId),
    priceUpdatedAt: await getPriceUpdatedAtMap(profileId),
  };
}

export async function clearPriceHistory(profileId?: number, itemId?: number) {
  const pid = profileId || (await getActivePriceProfileId());
  if (itemId) {
    await database.execute({
      sql: "DELETE FROM price_history WHERE profile_id = ? AND item_id = ?",
      args: [pid, itemId],
    });
  } else {
    await database.execute({
      sql: "DELETE FROM price_history WHERE profile_id = ?",
      args: [pid],
    });
  }
  return { success: true };
}

export async function getLatestPriceChanges(
  profileId?: number,
): Promise<Record<number, PriceChangeInfo>> {
  const pid = profileId || (await getActivePriceProfileId());
  try {
    const res = await database.execute({
      sql: `
        SELECT h.item_id, h.price, h.old_price, h.difference, h.percentage_change, h.timestamp
        FROM price_history h
        INNER JOIN (
          SELECT item_id, MAX(id) as max_id
          FROM price_history
          WHERE profile_id = ?
          GROUP BY item_id
        ) latest ON h.id = latest.max_id
      `,
      args: [pid],
    });
    const map: Record<number, PriceChangeInfo> = {};
    for (const row of res.rows) {
      map[Number(row.item_id)] = {
        itemId: Number(row.item_id),
        price: Number(row.price),
        oldPrice: Number(row.old_price),
        difference: Number(row.difference),
        percentageChange: Number(row.percentage_change),
        timestamp: Number(row.timestamp),
      };
    }
    return map;
  } catch (err) {
    console.warn("[getLatestPriceChanges] Error querying latest price changes:", err);
    return {};
  }
}
