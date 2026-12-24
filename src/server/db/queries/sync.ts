import { database } from "../connection.js";
import { parseJsonValue } from "../helpers.js";
import { isOmittedItem } from "../../../data/dofusJobs.js";
import {
  UNITY_SERVER_PROFILES,
  ensureDefaultPriceProfile,
  getActivePriceProfileId,
} from "../serverProfiles.js";
import type {
  DofusItem,
  DofusRecipe,
  MarketPriceMap,
  PriceProfile,
  PriceUpdatedAtMap,
  SalesVolumeMap,
  ServerCategory,
  SyncSettings,
  SyncStatus,
  ItemSalesVolume,
} from "../../../types.js";
import type { BootstrapData } from "../types.js";
import {
  upsertItems,
  upsertRecipes,
  normalizeSpanishItem,
  normalizeRecipe,
  seedDatabaseFromBundle,
} from "./items.js";
import {
  overwritePrices,
} from "./market.js";

const DEFAULT_SYNC_SETTINGS: SyncSettings = {
  enabled: true,
  intervalDays: 30,
};

export function getDefaultSyncStatus(): SyncStatus {
  return {
    lastSyncTimestamp: null,
    totalImported: 0,
    recipesCount: 0,
    equipablesCount: 0,
    consumablesCount: 0,
    resourcesCount: 0,
    cosmeticsOmittedCount: 0,
    isLoading: false,
    progressMessage: "",
    progressPercent: 0,
    currentStep: "",
    totalSteps: 3,
    currentStepIndex: 0,
  };
}

export async function setMetaValue(key: string, value: unknown): Promise<void> {
  await database.execute({
    sql: `INSERT INTO meta (key, value_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    args: [key, JSON.stringify(value), Date.now()],
  });
}

export async function getMetaValue<T>(key: string): Promise<T | null> {
  const result = await database.execute({
    sql: "SELECT value_json FROM meta WHERE key = ?",
    args: [key],
  });
  const row = result.rows[0];
  return row ? parseJsonValue<T>(row.value_json as string) : null;
}

let serverBootstrapCache: { data: BootstrapData; expiresAt: number } | null = null;
const SERVER_CACHE_TTL_MS = 60 * 1000;

export function invalidateServerBootstrapCache(): void {
  serverBootstrapCache = null;
}

let runningImportPromise: Promise<BootstrapData> | null = null;

export async function getSyncStatus(): Promise<SyncStatus> {
  const status = await getMetaValue<SyncStatus>("sync_status");
  const patchMeta = await getMetaValue<{
    version?: string;
    buildDate?: string;
    source?: string;
  }>("game_patch_version");
  const current = status ?? getDefaultSyncStatus();
  if (current.isLoading && !runningImportPromise) {
    current.isLoading = false;
    current.progressPercent = 100;
  }
  if (!current.gameVersion && patchMeta?.version) {
    current.gameVersion = patchMeta.version;
  }
  if (!current.patchBuildDate && patchMeta?.buildDate) {
    current.patchBuildDate = patchMeta.buildDate;
  }
  if (!current.patchSource && patchMeta?.source) {
    current.patchSource = patchMeta.source;
  }
  return current;
}

export async function setSyncStatus(status: SyncStatus): Promise<void> {
  await setMetaValue("sync_status", status);
}

export async function resetSyncStatus(): Promise<SyncStatus> {
  runningImportPromise = null;
  const current = await getSyncStatus();
  const reset: SyncStatus = {
    ...current,
    isLoading: false,
    progressMessage: "Listo.",
    progressPercent: 100,
    currentStep: "Listo",
  };
  await setMetaValue("sync_status", reset);
  return reset;
}

export async function getSyncSettings(): Promise<SyncSettings> {
  const stored = await getMetaValue<SyncSettings>("sync_settings");
  return stored ?? DEFAULT_SYNC_SETTINGS;
}

export async function setSyncSettings(settings: SyncSettings): Promise<SyncSettings> {
  const normalizedSettings = {
    enabled: settings.enabled !== false,
    intervalDays: Math.min(
      30,
      Math.max(1, Number(settings.intervalDays) || 30),
    ),
  };
  await setMetaValue("sync_settings", normalizedSettings);
  return normalizedSettings;
}

export async function buildBootstrapData(): Promise<BootstrapData> {
  if (serverBootstrapCache && Date.now() < serverBootstrapCache.expiresAt) {
    return serverBootstrapCache.data;
  }

  const activeProfileId = await getActivePriceProfileId();

  const batchResults = await database.batch([
    { sql: "SELECT payload_json FROM items ORDER BY name_es COLLATE NOCASE ASC, id ASC", args: [] },
    { sql: "SELECT payload_json FROM recipes ORDER BY result_id ASC", args: [] },
    { sql: "SELECT item_id, price, updated_at FROM profile_prices WHERE profile_id = ?", args: [activeProfileId] },
    { sql: "SELECT value_json FROM meta WHERE key = 'sync_status'", args: [] },
    { sql: "SELECT value_json FROM meta WHERE key = 'sync_settings'", args: [] },
    { sql: "SELECT id, name, slug, category, category_label, is_default FROM price_profiles ORDER BY id ASC", args: [] },
    { sql: "SELECT item_id, coefficient, updated_at, source_updated_at, is_manual, manual_updated_at FROM profile_coefficients WHERE profile_id = ?", args: [activeProfileId] },
    { sql: "SELECT item_id, sales_24h, sales_7d, sales_30d, sales_360d, price_24h, price_30d, price_360d, quotation_360d_days_observed, avg_daily_sales, suggested_price, price_strategy, updated_at FROM profile_sales_volume WHERE profile_id = ?", args: [activeProfileId] },
    { sql: "SELECT value_json FROM meta WHERE key = 'game_patch_version'", args: [] },
  ], "read");

  const items: DofusItem[] = batchResults[0].rows
    .map((row) => parseJsonValue<DofusItem>(row.payload_json as string))
    .filter((item) => item && item.id > 0 && !isOmittedItem(item));

  const recipes: Record<number, DofusRecipe> = {};
  for (const row of batchResults[1].rows) {
    const recipe = parseJsonValue<DofusRecipe>(row.payload_json as string);
    recipes[recipe.resultId] = recipe;
  }

  const prices: MarketPriceMap = {};
  const priceUpdatedAt: PriceUpdatedAtMap = {};
  for (const row of batchResults[2].rows) {
    const id = row.item_id as number;
    prices[id] = row.price as number;
    priceUpdatedAt[id] = row.updated_at as number;
  }

  const syncStatusRow = batchResults[3].rows[0];
  const syncStatus: SyncStatus = syncStatusRow
    ? parseJsonValue<SyncStatus>(syncStatusRow.value_json as string)
    : getDefaultSyncStatus();

  const patchMetaRow = batchResults[8]?.rows?.[0];
  const patchMeta = patchMetaRow
    ? parseJsonValue<{ version?: string; buildDate?: string; source?: string }>(patchMetaRow.value_json as string)
    : null;
  if (!syncStatus.gameVersion && patchMeta?.version) {
    syncStatus.gameVersion = patchMeta.version;
  }
  if (!syncStatus.patchBuildDate && patchMeta?.buildDate) {
    syncStatus.patchBuildDate = patchMeta.buildDate;
  }
  if (!syncStatus.patchSource && patchMeta?.source) {
    syncStatus.patchSource = patchMeta.source;
  }

  const syncSettingsRow = batchResults[4].rows[0];
  const syncSettings: SyncSettings = syncSettingsRow
    ? parseJsonValue<SyncSettings>(syncSettingsRow.value_json as string)
    : DEFAULT_SYNC_SETTINGS;

  const bySlug = new Map(
    batchResults[5].rows.map((row) => [
      row.slug as string,
      {
        id: row.id as number,
        name: row.name as string,
        slug: row.slug as string,
        category:
          (row.category as ServerCategory) ||
          UNITY_SERVER_PROFILES.find((p) => p.slug === row.slug)?.category ||
          "monocuenta_clasico",
        categoryLabel:
          (row.category_label as string) ||
          UNITY_SERVER_PROFILES.find((p) => p.slug === row.slug)?.categoryLabel ||
          "Monocuenta Clásico",
        isDefault: (row.is_default as number) === 1,
      } as PriceProfile,
    ]),
  );
  const priceProfiles: PriceProfile[] = [];
  for (const profile of UNITY_SERVER_PROFILES) {
    const existing = bySlug.get(profile.slug);
    if (existing) {
      priceProfiles.push({
        ...existing,
        name: profile.name,
        category: profile.category,
        categoryLabel: profile.categoryLabel,
      });
    }
  }

  const coefficients: Record<number, number> = {};
  const coefficientUpdatedAt: Record<number, number> = {};
  const manualEdits: Record<number, number> = {};
  if (batchResults[6]?.rows) {
    for (const row of batchResults[6].rows) {
      const id = row.item_id as number;
      coefficients[id] = row.coefficient as number;
      const srcTs = Number(row.source_updated_at) || 0;
      coefficientUpdatedAt[id] = srcTs > 0 ? srcTs : Number(row.updated_at);
      if (Number(row.is_manual) === 1 && row.manual_updated_at) {
        manualEdits[id] = Number(row.manual_updated_at);
      }
    }
  }

  const salesVolume: SalesVolumeMap = {};
  if (batchResults[7]?.rows) {
    for (const row of batchResults[7].rows) {
      const id = row.item_id as number;
      const sales360d = row.sales_360d != null ? Number(row.sales_360d) : undefined;
      const price360d = row.price_360d != null ? Number(row.price_360d) : undefined;
      const daysObserved =
        row.quotation_360d_days_observed != null ? Number(row.quotation_360d_days_observed) : undefined;
      const has360d = sales360d !== undefined || price360d !== undefined;
      salesVolume[id] = {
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

  for (const [idStr, vol] of Object.entries(salesVolume)) {
    const id = Number(idStr);
    const itemVol = vol as ItemSalesVolume | undefined;
    if (id > 0 && (prices[id] === undefined || prices[id] <= 0) && itemVol?.suggestedPrice && itemVol.suggestedPrice >= 1) {
      prices[id] = Math.round(itemVol.suggestedPrice);
      if (!priceUpdatedAt[id]) {
        priceUpdatedAt[id] = itemVol.updatedAt || Date.now();
      }
    }
  }

  const resultData: BootstrapData = {
    items,
    recipes,
    prices,
    priceUpdatedAt,
    salesVolume,
    coefficients,
    coefficientUpdatedAt,
    manualEdits,
    syncStatus,
    syncSettings,
    priceProfiles,
    activePriceProfileId: activeProfileId,
  };

  serverBootstrapCache = {
    data: resultData,
    expiresAt: Date.now() + SERVER_CACHE_TTL_MS,
  };

  return resultData;
}

export function getDatabaseFilePath(): string {
  return process.env.DATABASE_URL || "turso-cloud-db";
}

export async function getBootstrapData() {
  await ensureDefaultPriceProfile();
  let data = await buildBootstrapData();
  if (data.items.length === 0) {
    console.log("[Database] Empty database detected, auto-seeding bundled dataset...");
    data = await seedDatabaseFromBundle(false);
  }
  return {
    ...data,
    databasePath: getDatabaseFilePath(),
  };
}

export async function getAutomaticSyncState() {
  return {
    syncSettings: await getSyncSettings(),
    syncStatus: await getSyncStatus(),
  };
}

export async function updateAutomaticSyncSettings(settings: SyncSettings) {
  const s = await setSyncSettings(settings);
  if (s.enabled) await maybeStartAutomaticSync();
  return { syncSettings: s, syncStatus: await getSyncStatus() };
}

export async function maybeStartAutomaticSync(): Promise<void> {
  // Sincronizacion automatica contra api.dofusdb.fr desactivada:
  // los parches se actualizan desde el cliente local con `npm run sync:patch`.
}

export async function importAllDofusData(): Promise<BootstrapData> {
  if (!runningImportPromise) {
    runningImportPromise = seedDatabaseFromBundle(true).finally(() => {
      runningImportPromise = null;
    });
  }
  return runningImportPromise;
}

export async function exportFullDatabaseJSON() {
  const bootstrap = await getBootstrapData();
  return {
    version: 2,
    exportedAt: Date.now(),
    itemsCount: bootstrap.items.length,
    recipesCount: Object.keys(bootstrap.recipes).length,
    pricesCount: Object.keys(bootstrap.prices).length,
    items: bootstrap.items,
    recipes: bootstrap.recipes,
    prices: bootstrap.prices,
    priceUpdatedAt: bootstrap.priceUpdatedAt,
    priceProfiles: bootstrap.priceProfiles,
    activePriceProfileId: bootstrap.activePriceProfileId,
  };
}

export async function importFullDatabaseJSON(data: unknown) {
  invalidateServerBootstrapCache();
  if (!data || typeof data !== "object") {
    throw new Error("Datos de importación inválidos");
  }
  const payload = data as Record<string, unknown>;

  if (Array.isArray(payload.items) && payload.items.length > 0) {
    const validItems = payload.items
      .map((i) => normalizeSpanishItem(i as Record<string, unknown>))
      .filter((i) => i.id > 0);
    if (validItems.length > 0) {
      await upsertItems(validItems);
    }
  }

  if (payload.recipes) {
    const recipesToUpsert: DofusRecipe[] = [];
    if (Array.isArray(payload.recipes)) {
      for (const r of payload.recipes) {
        const norm = normalizeRecipe(r as Record<string, unknown>);
        if (norm) recipesToUpsert.push(norm);
      }
    } else if (typeof payload.recipes === "object") {
      for (const r of Object.values(payload.recipes as Record<string, unknown>)) {
        const norm = normalizeRecipe(r as Record<string, unknown>);
        if (norm) recipesToUpsert.push(norm);
      }
    }
    if (recipesToUpsert.length > 0) {
      await upsertRecipes(recipesToUpsert);
    }
  }

  const pricesMap =
    payload.prices && typeof payload.prices === "object" && !Array.isArray(payload.prices)
      ? (payload.prices as Record<string, unknown>)
      : typeof data === "object" && !Array.isArray(data) && !payload.version && !payload.items
        ? payload
        : null;

  if (pricesMap) {
    const activeProfileId = await getActivePriceProfileId();
    const cleanPrices: MarketPriceMap = {};
    for (const [key, val] of Object.entries(pricesMap)) {
      const numericId = Number(key);
      const numericPrice = Number(val);
      if (numericId > 0 && !Number.isNaN(numericPrice)) {
        cleanPrices[numericId] = Math.max(0, numericPrice);
      }
    }
    if (Object.keys(cleanPrices).length > 0) {
      await overwritePrices(cleanPrices, activeProfileId);
    }
  }

  return await getBootstrapData();
}

export async function ensureLegacyPriceMigration(
  defaultProfileId: number,
): Promise<void> {
  try {
    const legacyCountResult = await database.execute(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type='table' AND name='prices'",
    );
    if ((legacyCountResult.rows[0]?.count as number) === 0) return;

    const legacyRowsResult = await database.execute(
      "SELECT item_id, price, updated_at FROM prices",
    );
    if (legacyRowsResult.rows.length === 0) {
      await database.execute("DROP TABLE IF EXISTS prices");
      return;
    }

    const statements = legacyRowsResult.rows.map((row) => ({
      sql: `INSERT INTO profile_prices (profile_id, item_id, price, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(profile_id, item_id) DO UPDATE SET price = excluded.price, updated_at = excluded.updated_at`,
      args: [
        defaultProfileId,
        row.item_id as number,
        row.price as number,
        (row.updated_at as number) || Date.now(),
      ],
    }));
    if (statements.length > 0) await database.batch(statements, "write");
    await database.execute("DROP TABLE IF EXISTS prices");
  } catch {
    // Migration already completed or prices table already dropped
  }
}
