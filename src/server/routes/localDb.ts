import fs from "fs";
import { Router, type Response } from "express";
import {
  changeActivePriceProfile,
  fetchAndStoreCategoryItems,
  getAutomaticSyncState,
  getBootstrapData,
  getDatabaseFilePath,
  getOrFetchItemById,
  getPriceProfileState,
  getOrFetchRecipeByResultId,
  resolveMissingNames,
  searchAndStoreItems,
  updateAutomaticSyncSettings,
  getItemStatsFromDb,
  getSyncStatus,
  resetSyncStatus,
  exportFullDatabaseJSON,
  importFullDatabaseJSON,
} from "../localDataStore.js";
import localDbMarketRouter from "./localDbMarket.js";

const router = Router();

router.get("/local-db/bootstrap", async (req, res) => {
  try {
    res.setHeader(
      "Cache-Control",
      "public, max-age=5, s-maxage=30, stale-while-revalidate=300",
    );
    const profileIdParam = Number(req.query.profileId);
    if (profileIdParam && !Number.isNaN(profileIdParam) && profileIdParam > 0) {
      await changeActivePriceProfile(profileIdParam);
    }
    const data = await getBootstrapData();
    res.json(data);
  } catch {
    res.status(500).json({ error: "Failed to load bootstrap data" });
  }
});

router.get("/local-db/meta", async (_req, res) => {
  try {
    const bootstrap = await getBootstrapData();
    res.json({
      databasePath: getDatabaseFilePath(),
      totalItems: bootstrap.items.length,
      totalRecipes: Object.keys(bootstrap.recipes).length,
      totalPricedItems: Object.keys(bootstrap.prices).length,
      syncStatus: bootstrap.syncStatus,
      syncSettings: bootstrap.syncSettings,
      priceProfiles: bootstrap.priceProfiles,
      activePriceProfileId: bootstrap.activePriceProfileId,
    });
  } catch {
    res.status(500).json({ error: "Failed to load meta data" });
  }
});

router.get("/local-db/sync-status", async (_req, res) => {
  try {
    const status = await getSyncStatus();
    res.json(status);
  } catch {
    res.status(500).json({ error: "Failed to load sync status" });
  }
});

router.post("/local-db/reset-sync-status", async (_req, res) => {
  try {
    const status = await resetSyncStatus();
    res.json(status);
  } catch {
    res.status(500).json({ error: "Failed to reset sync status" });
  }
});

router.get("/local-db/sync-settings", async (_req, res) => {
  try {
    const state = await getAutomaticSyncState();
    res.json(state);
  } catch {
    res.status(500).json({ error: "Failed to fetch sync settings" });
  }
});

router.put("/local-db/sync-settings", async (req, res) => {
  try {
    const enabled = req.body?.enabled !== false;
    const intervalDays = Number(req.body?.intervalDays) || 30;
    const state = await updateAutomaticSyncSettings({ enabled, intervalDays });
    res.json(state);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Sync settings update failed";
    res.status(500).json({ error: message });
  }
});

const CATALOG_WRITE_DISABLED_MSG =
  "Actualización de catálogo deshabilitada en web. Ejecuta npm run sync:patch desde CLI local hacia Turso.";

const disabledCatalogWrite = (_req: unknown, res: Response) => {
  res.status(403).json({ error: CATALOG_WRITE_DISABLED_MSG });
};

router.post("/local-db/seed-step/init", disabledCatalogWrite);
router.post("/local-db/seed-step/items", disabledCatalogWrite);
router.post("/local-db/seed-step/recipes", disabledCatalogWrite);
router.post("/local-db/seed-step/finalize", disabledCatalogWrite);
router.post("/local-db/import-chunk/init", disabledCatalogWrite);
router.post("/local-db/import-chunk/items", disabledCatalogWrite);
router.post("/local-db/import-chunk/recipes", disabledCatalogWrite);
router.post("/local-db/import-chunk/finalize", disabledCatalogWrite);
router.post("/local-db/fast-seed", disabledCatalogWrite);
router.post("/local-db/import", disabledCatalogWrite);

router.post(["/local-db/items/resolve-names", "/local-db/items/batch-resolve"], async (req, res) => {
  try {
    const itemIds = Array.isArray(req.body?.itemIds)
      ? req.body.itemIds.map((v: unknown) => Number(v)).filter(Boolean)
      : [];
    if (itemIds.length === 0) return res.status(400).json({ error: "itemIds is required" });

    const updatedItems = await resolveMissingNames(itemIds);
    res.json({ updatedItems });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to resolve item names";
    res.status(500).json({ error: message });
  }
});

router.get("/local-db/items/:id", async (req, res) => {
  try {
    const itemId = Number(req.params.id);
    if (!itemId) return res.status(400).json({ error: "Invalid item id" });

    res.setHeader(
      "Cache-Control",
      "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    );
    const item = await getOrFetchItemById(itemId);
    if (!item) return res.status(404).json({ error: "Item not found" });

    res.json(item);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch item";
    res.status(500).json({ error: message });
  }
});

router.get("/local-db/item-stats/:id", async (req, res) => {
  try {
    const itemId = Number(req.params.id);
    if (!itemId) return res.status(400).json({ error: "Invalid item id" });

    res.setHeader(
      "Cache-Control",
      "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    );
    const stats = await getItemStatsFromDb(itemId);
    res.json({ itemId, stats });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch item stats";
    res.status(500).json({ error: message });
  }
});

router.get("/local-db/recipes/:resultId", async (req, res) => {
  try {
    const resultId = Number(req.params.resultId);
    if (!resultId) return res.status(400).json({ error: "Invalid result id" });

    res.setHeader(
      "Cache-Control",
      "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    );
    const recipe = await getOrFetchRecipeByResultId(resultId);
    if (!recipe) return res.status(404).json({ error: "Recipe not found" });

    res.json(recipe);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch recipe";
    res.status(500).json({ error: message });
  }
});

router.get("/local-db/search-items", async (req, res) => {
  try {
    const searchTerm = String(req.query.term || "");
    const items = await searchAndStoreItems(searchTerm);
    res.json({ items });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Item search failed";
    res.status(500).json({ error: message });
  }
});

router.post("/local-db/category-items", async (req, res) => {
  try {
    const typeIds = Array.isArray(req.body?.typeIds)
      ? req.body.typeIds.map((v: unknown) => Number(v)).filter(Boolean)
      : [];
    if (typeIds.length === 0) return res.status(400).json({ error: "typeIds is required" });

    const items = await fetchAndStoreCategoryItems(typeIds);
    res.json({ items });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Category fetch failed";
    res.status(500).json({ error: message });
  }
});

router.get("/local-db/price-profiles", async (_req, res) => {
  try {
    const state = await getPriceProfileState();
    res.json(state);
  } catch {
    res.status(500).json({ error: "Failed to fetch price profiles" });
  }
});

router.put("/local-db/price-profiles/active", async (req, res) => {
  try {
    const profileId = Number(req.body?.profileId);
    if (!profileId) return res.status(400).json({ error: "profileId is required" });

    const state = await changeActivePriceProfile(profileId);
    res.json(state);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Active profile update failed";
    res.status(500).json({ error: message });
  }
});

router.get("/local-db/export-database", (_req, res) => {
  const dbPath = getDatabaseFilePath();
  if (!dbPath || dbPath.startsWith("libsql:") || dbPath.startsWith("http") || !fs.existsSync(dbPath)) {
    return res.status(400).json({
      error: "Descarga directa .db disponible únicamente en modo SQLite local. Usa /api/local-db/export-json para respaldar Turso.",
    });
  }
  res.download(dbPath, "dofus-local.db");
});

router.get("/local-db/export-json", async (_req, res) => {
  try {
    const data = await exportFullDatabaseJSON();
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=dofus_database_backup_${new Date().toISOString().slice(0, 10)}.json`,
    );
    res.setHeader("Content-Type", "application/json");
    res.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to export JSON database";
    res.status(500).json({ error: message });
  }
});

router.post("/local-db/import-json", async (req, res) => {
  try {
    const imported = await importFullDatabaseJSON(req.body);
    res.json(imported);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to import JSON database";
    res.status(500).json({ error: message });
  }
});

router.use(localDbMarketRouter);

export default router;
