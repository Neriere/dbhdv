import {
  DofusItem,
  DofusRecipe,
  SyncStatus,
} from "../../types";
import { getDofusDbSeedDataAsync } from "../../data/dofusDbSeedData";
import { syncRemoteSalesVolume } from "../salesVolumeService";
import { isOmittedItem } from "../../data/dofusJobs";
import { CACHE_KEY, CACHE_TIMESTAMP_KEY, setIdbVal } from "./cache";
import { DEFAULT_PRICE_PROFILES } from "./constants";
import {
  emitDatabaseUpdated,
  getSyncStatusCache,
  LOCAL_DB_API_BASE,
  requestJson,
  setSyncStatusCache,
  updateMemoryCache,
} from "./store";
import { BootstrapResponse } from "./types";
import { getImportedItems } from "./items";

export async function importFullDatabaseJSON(data: unknown): Promise<void> {
  const response = await requestJson<BootstrapResponse>(
    `${LOCAL_DB_API_BASE}/import-json`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
  );

  updateMemoryCache({
    items: response.items,
    recipes: response.recipes,
    prices: response.prices,
    priceUpdatedAt: response.priceUpdatedAt,
    syncStatus: response.syncStatus,
    syncSettings: response.syncSettings,
    priceProfiles: response.priceProfiles,
    activePriceProfileId: response.activePriceProfileId,
  });
}

export async function performFullItemImport(
  onProgress?: (status: SyncStatus) => void,
): Promise<{ items: DofusItem[]; status: SyncStatus }> {
  return await triggerFastSeedDatabase(true, onProgress);
}

export async function triggerFastSeedDatabase(
  force = true,
  onProgress?: (status: SyncStatus) => void,
): Promise<{ items: DofusItem[]; status: SyncStatus }> {
  if (typeof window !== "undefined") {
    localStorage.removeItem(CACHE_KEY);
    localStorage.removeItem(CACHE_TIMESTAMP_KEY);
  }

  const updateProgress = (pct: number, step: string, msg: string) => {
    const updated: SyncStatus = {
      ...getSyncStatusCache(),
      isLoading: true,
      progressPercent: pct,
      currentStep: step,
      progressMessage: msg,
    };
    setSyncStatusCache(updated);
    if (onProgress) onProgress(updated);
    emitDatabaseUpdated();
  };

  try {
    updateProgress(5, "Iniciando base de datos", "Preparando y verificando tablas en la base de datos...");

    let response: BootstrapResponse | null = null;

    try {
      const initRes = await requestJson<{
        totalItems: number;
        totalRecipes: number;
        itemChunks: number;
        recipeChunks: number;
      }>(`${LOCAL_DB_API_BASE}/seed-step/init`, { method: "POST" });

      const { totalItems, totalRecipes, itemChunks, recipeChunks } = initRes;

      if (itemChunks > 0 || recipeChunks > 0) {
        for (let i = 0; i < itemChunks; i++) {
          const chunkPct = Math.round(5 + ((i + 1) / itemChunks) * 50);
          const count = Math.min((i + 1) * 400, totalItems);
          updateProgress(
            chunkPct,
            `Paso 1/2: Guardando objetos (${i + 1}/${itemChunks})`,
            `Guardando objetos y estadísticas: ${count.toLocaleString()} / ${totalItems.toLocaleString()}...`
          );
          await requestJson(`${LOCAL_DB_API_BASE}/seed-step/items`, {
            method: "POST",
            body: JSON.stringify({ chunkIndex: i, chunkSize: 400 }),
          });
        }

        for (let i = 0; i < recipeChunks; i++) {
          const chunkPct = Math.round(55 + ((i + 1) / recipeChunks) * 40);
          const count = Math.min((i + 1) * 400, totalRecipes);
          updateProgress(
            chunkPct,
            `Paso 2/2: Guardando recetas (${i + 1}/${recipeChunks})`,
            `Guardando recetas de crafteo: ${count.toLocaleString()} / ${totalRecipes.toLocaleString()}...`
          );
          await requestJson(`${LOCAL_DB_API_BASE}/seed-step/recipes`, {
            method: "POST",
            body: JSON.stringify({ chunkIndex: i, chunkSize: 400 }),
          });
        }
      }

      response = await requestJson<BootstrapResponse>(
        `${LOCAL_DB_API_BASE}/seed-step/finalize`,
        { method: "POST" }
      );
    } catch (serverErr) {
      console.warn("[FastSeed] El servidor remoto o serverless no soporta siembra manual, hidratando localmente:", serverErr);
    }

    if (!response || !response.items || response.items.length < 100) {
      updateProgress(40, "Cargando catálogo local Dofus 3.8+", "Descomprimiendo objetos y recetas del catálogo local...");
      const seed = await getDofusDbSeedDataAsync();
      const finalRecipes: Record<number, DofusRecipe> = {};
      for (const r of seed.recipes || []) {
        if (r.resultId) finalRecipes[r.resultId] = r;
      }

      updateProgress(80, "Sincronizando cotizaciones", "Consultando precios de mercadillo y servidores en vivo...");
      let liveBootstrap: BootstrapResponse | null = null;
      try {
        const savedProfileId = typeof window !== "undefined" ? localStorage.getItem("selected_dofus_price_profile_id") : null;
        const profileQuery = savedProfileId && Number(savedProfileId) > 0 ? `?profileId=${savedProfileId}` : "";
        liveBootstrap = await requestJson<BootstrapResponse>(`${LOCAL_DB_API_BASE}/bootstrap${profileQuery}`);
      } catch (err) {
        console.warn("[FastSeed] No se pudo conectar con el endpoint de bootstrap en vivo:", err);
      }

      response = {
        items: seed.items || [],
        recipes: finalRecipes,
        prices: liveBootstrap?.prices || {},
        priceUpdatedAt: liveBootstrap?.priceUpdatedAt || {},
        salesVolume: liveBootstrap?.salesVolume || {},
        syncStatus: liveBootstrap?.syncStatus || {
          lastSyncTimestamp: seed.exportedAt || Date.now(),
          totalImported: seed.items.length,
          recipesCount: Object.keys(finalRecipes).length,
          equipablesCount: 3918,
          consumablesCount: 2096,
          resourcesCount: 4713,
          cosmeticsOmittedCount: 9206,
          isLoading: false,
          progressMessage: `Base de datos sincronizada (${seed.items.length.toLocaleString()} objetos y ${Object.keys(finalRecipes).length.toLocaleString()} recetas).`,
          progressPercent: 100,
          currentStep: "Completado",
        },
        syncSettings: liveBootstrap?.syncSettings || { enabled: true, intervalDays: 30 },
        priceProfiles: liveBootstrap?.priceProfiles || DEFAULT_PRICE_PROFILES,
        activePriceProfileId: liveBootstrap?.activePriceProfileId || 1,
        databasePath: liveBootstrap?.databasePath || "local.db",
      };
    }

    updateMemoryCache({
      items: response.items,
      recipes: response.recipes,
      prices: response.prices,
      priceUpdatedAt: response.priceUpdatedAt,
      syncStatus: response.syncStatus,
      syncSettings: response.syncSettings,
      priceProfiles: response.priceProfiles,
      activePriceProfileId: response.activePriceProfileId,
    });

    if (response.salesVolume) {
      syncRemoteSalesVolume(response.salesVolume);
    }
    if (typeof window !== "undefined") {
      void setIdbVal(CACHE_KEY, response);
    }

    updateProgress(100, "Completado", `¡Base de datos sincronizada con éxito (${response.items.length.toLocaleString()} objetos y ${Object.keys(response.recipes).length.toLocaleString()} recetas)!`);
    return { items: getImportedItems(), status: getSyncStatusCache() };
  } catch (err) {
    const errorStatus: SyncStatus = {
      ...getSyncStatusCache(),
      isLoading: false,
      progressMessage: `Error al sembrar base de datos: ${err instanceof Error ? err.message : String(err)}`,
    };
    setSyncStatusCache(errorStatus);
    if (onProgress) onProgress(errorStatus);
    emitDatabaseUpdated();
    throw err;
  }
}
