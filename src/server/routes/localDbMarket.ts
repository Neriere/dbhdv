import { Router } from "express";
import {
  deleteAllStoredPrices,
  getPriceProfileState,
  overwritePrices,
  setItemPrice,
  getPriceHistory,
  getItemPriceHistory,
  getLatestPriceChanges,
  revertPriceHistoryEntry,
  clearPriceHistory,
  getProfileCoefficients,
  setItemCoefficient,
  bulkSaveProfileCoefficients,
  getProfileSalesVolume,
  setItemSalesVolume,
  bulkSetItemSalesVolume,
  correctPricesAgainstSalesVolume,
  getProfileIdByServerNameOrSlug,
  getActivePriceProfileId,
  marketEvents,
} from "../localDataStore.js";

const router = Router();

function parseFlexibleTimestamp(val: unknown, fallbackToNow = true): number {
  const fallback = fallbackToNow ? Date.now() : 0;
  if (!val) return fallback;
  if (typeof val === "number" && !Number.isNaN(val)) return val > 0 ? val : fallback;
  const str = String(val).trim();
  if (!str) return fallback;
  if (/^\d{10,13}$/.test(str)) {
    const num = Number(str);
    return num < 1e11 ? num * 1000 : num;
  }
  const dmyMatch = str.match(
    /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[,\sT]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/,
  );
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const hours = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : 12;
    const minutes = dmyMatch[5] ? parseInt(dmyMatch[5], 10) : 0;
    const seconds = dmyMatch[6] ? parseInt(dmyMatch[6], 10) : 0;
    const parsed = new Date(year, month, day, hours, minutes, seconds).getTime();
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }

  const now = Date.now();
  if (/< 1 (?:d|día|dia|day)/i.test(str)) return now - 12 * 60 * 60 * 1000;
  if (/< 3 (?:d|día|dia|day)/i.test(str)) return now - 2 * 24 * 60 * 60 * 1000;
  if (/< 1 (?:sem|semaine|week|w)/i.test(str)) return now - 5 * 24 * 60 * 60 * 1000;
  if (/< 1 (?:mes|mois|month|m)/i.test(str)) return now - 15 * 24 * 60 * 60 * 1000;
  if (/> 1 (?:mes|mois|month|m)/i.test(str)) return now - 45 * 24 * 60 * 60 * 1000;
  if (/^(?:hoy|today)$/i.test(str)) return now - 4 * 60 * 60 * 1000;
  if (/^(?:ayer|yesterday)$/i.test(str)) return now - 24 * 60 * 60 * 1000;

  const standard = Date.parse(str);
  if (!Number.isNaN(standard) && standard > 0) return standard;
  return fallback;
}

router.put("/local-db/prices/:itemId", async (req, res) => {
  try {
    const itemId = Number(req.params.itemId);
    const price = Number(req.body?.price);
    const profileId = Number(req.body?.profileId) || undefined;
    const updatedAt = req.body?.updatedAt ? Number(req.body.updatedAt) : Date.now();
    if (!itemId || Number.isNaN(price)) {
      return res.status(400).json({ error: "Valid itemId and price are required" });
    }

    const prices = await setItemPrice(itemId, price, profileId, "manual", updatedAt);
    const profileState = await getPriceProfileState();
    const effectivePid = profileId || profileState.activePriceProfileId;

    marketEvents.emit("price_update", {
      profileId: effectivePid,
      itemId,
      price,
      updatedAt: prices.priceUpdatedAt[itemId] || updatedAt,
    });

    res.json({
      prices: prices.prices,
      priceUpdatedAt: prices.priceUpdatedAt,
      activePriceProfileId: profileState.activePriceProfileId,
      applied: prices.applied,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Price update failed";
    res.status(500).json({ error: message });
  }
});

router.put("/local-db/prices", async (req, res) => {
  try {
    const prices = req.body?.prices;
    const profileId = Number(req.body?.profileId) || undefined;
    if (!prices || typeof prices !== "object" || Array.isArray(prices)) {
      return res.status(400).json({ error: "prices object is required" });
    }

    const updatedPrices = await overwritePrices(
      Object.fromEntries(
        Object.entries(prices).map(([itemId, price]) => [Number(itemId), Number(price)]),
      ),
      profileId,
    );
    const profileState = await getPriceProfileState();
    res.json({
      prices: updatedPrices.prices,
      priceUpdatedAt: updatedPrices.priceUpdatedAt,
      activePriceProfileId: profileState.activePriceProfileId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Bulk price update failed";
    res.status(500).json({ error: message });
  }
});

router.delete("/local-db/prices", async (req, res) => {
  try {
    const profileId = Number(req.body?.profileId) || undefined;
    const prices = await deleteAllStoredPrices(profileId);
    const profileState = await getPriceProfileState();
    res.json({
      prices: prices.prices,
      priceUpdatedAt: prices.priceUpdatedAt,
      activePriceProfileId: profileState.activePriceProfileId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to clear prices";
    res.status(500).json({ error: message });
  }
});

router.get("/local-db/price-history", async (req, res) => {
  try {
    const profileId = req.query.profileId ? Number(req.query.profileId) : undefined;
    const itemId = req.query.itemId ? Number(req.query.itemId) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const offset = req.query.offset ? Number(req.query.offset) : 0;
    const search = req.query.search ? String(req.query.search) : undefined;
    const filter = req.query.filter as "all" | "increased" | "decreased" | undefined;

    const result = await getPriceHistory({ profileId, itemId, limit, offset, search, filter });
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch price history";
    res.status(500).json({ error: message });
  }
});

router.get("/local-db/price-history/item/:id", async (req, res) => {
  try {
    const itemId = Number(req.params.id);
    if (!itemId) return res.status(400).json({ error: "Invalid item ID" });
    const profileId = req.query.profileId ? Number(req.query.profileId) : undefined;
    const result = await getItemPriceHistory(itemId, profileId);
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch item price history";
    res.status(500).json({ error: message });
  }
});

router.get("/local-db/price-history/latest-changes", async (req, res) => {
  try {
    const profileId = req.query.profileId ? Number(req.query.profileId) : undefined;
    const result = await getLatestPriceChanges(profileId);
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch latest price changes";
    res.status(500).json({ error: message });
  }
});

router.post("/local-db/price-history/revert", async (req, res) => {
  try {
    const historyId = Number(req.body?.historyId);
    if (!historyId) return res.status(400).json({ error: "historyId is required" });
    const result = await revertPriceHistoryEntry(historyId);
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to revert price";
    res.status(500).json({ error: message });
  }
});

router.delete("/local-db/price-history", async (req, res) => {
  try {
    const profileId = req.body?.profileId ? Number(req.body?.profileId) : undefined;
    const itemId = req.body?.itemId ? Number(req.body?.itemId) : undefined;
    const result = await clearPriceHistory(profileId, itemId);
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to clear price history";
    res.status(500).json({ error: message });
  }
});

router.get("/local-db/coefficients", async (req, res) => {
  try {
    const profileId = req.query.profileId ? Number(req.query.profileId) : undefined;
    const result = await getProfileCoefficients(profileId);
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch coefficients";
    res.status(500).json({ error: message });
  }
});

router.put("/local-db/coefficients/:itemId", async (req, res) => {
  try {
    const itemId = Number(req.params.itemId);
    const coefficient = Number(req.body?.coefficient);
    let profileId = req.body?.profileId ? Number(req.body?.profileId) : undefined;
    const updatedAt = req.body?.updatedAt ? Number(req.body?.updatedAt) : undefined;
    const isManual = req.body?.isManual !== false;

    if (!profileId && (req.body?.serverSlug || req.body?.server)) {
      const slugOrName = req.body.serverSlug || req.body.server;
      const match = await getProfileIdByServerNameOrSlug(slugOrName);
      if (match) profileId = match.profileId;
    }

    if (!itemId || Number.isNaN(coefficient)) {
      return res.status(400).json({ error: "Valid itemId and coefficient are required" });
    }
    const result = await setItemCoefficient(itemId, coefficient, profileId, updatedAt, isManual);
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save coefficient";
    res.status(500).json({ error: message });
  }
});

router.post("/local-db/coefficients/bulk", async (req, res) => {
  try {
    const rawList = Array.isArray(req.body)
      ? req.body
      : Array.isArray(req.body?.entries)
        ? req.body.entries
        : Array.isArray(req.body?.coefficients)
          ? req.body.coefficients
          : [];

    const entries = (rawList as unknown[])
      .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === "object" && ("itemId" in e || "id" in e)))
      .map((e) => {
        const sourceUpdatedAt = parseFlexibleTimestamp(
          e.exactDate || e.sourceUpdatedAt || e.dateUpdated || e.updatedAt,
          false,
        );
        return {
          itemId: Number(e.itemId || e.id),
          coefficient: Number(e.coefficient ?? e.coeff ?? 100),
          updatedAt: sourceUpdatedAt,
          sourceUpdatedAt,
          isManual: Boolean(e.isManual),
        };
      });

    let profileId = req.body?.profileId ? Number(req.body?.profileId) : undefined;
    if (!profileId && (req.body?.serverSlug || req.body?.server)) {
      const slugOrName = req.body.serverSlug || req.body.server;
      const match = await getProfileIdByServerNameOrSlug(slugOrName);
      if (match) profileId = match.profileId;
    }
    const isManualBatch = Boolean(req.body?.isManual);
    const forceOverwriteManual = Boolean(req.body?.forceOverwriteManual);
    const result = await bulkSaveProfileCoefficients(
      entries,
      profileId,
      isManualBatch,
      forceOverwriteManual,
    );
    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to bulk save coefficients";
    res.status(500).json({ error: message });
  }
});

router.get("/local-db/sales-volume", async (req, res) => {
  try {
    const profileId = req.query.profileId ? Number(req.query.profileId) : undefined;
    const salesVolume = await getProfileSalesVolume(profileId);
    res.json({ salesVolume });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch sales volume";
    res.status(500).json({ error: message });
  }
});

router.put("/local-db/sales-volume/:itemId", async (req, res) => {
  try {
    const itemId = Number(req.params.itemId);
    const volume = req.body?.volume;
    const profileId = req.body?.profileId ? Number(req.body?.profileId) : undefined;
    const updatedAt = req.body?.updatedAt ? Number(req.body?.updatedAt) : Date.now();

    if (!itemId || !volume || typeof volume !== "object") {
      return res.status(400).json({ error: "Valid itemId and volume object are required" });
    }

    const result = await setItemSalesVolume(itemId, volume, profileId, updatedAt);
    const pid = profileId || (await getActivePriceProfileId());
    const corrected = await correctPricesAgainstSalesVolume(pid, { [itemId]: volume });
    res.json({ ...result, corrected_prices: corrected });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save sales volume";
    res.status(500).json({ error: message });
  }
});

router.post("/local-db/sales-volume/bulk", async (req, res) => {
  try {
    const volumes = req.body?.volumes;
    const profileId = req.body?.profileId ? Number(req.body?.profileId) : undefined;

    if (!volumes || typeof volumes !== "object") {
      return res.status(400).json({ error: "volumes dictionary is required" });
    }

    const result = await bulkSetItemSalesVolume(volumes, profileId);
    const pid = profileId || (await getActivePriceProfileId());
    const corrected = await correctPricesAgainstSalesVolume(pid, volumes);
    res.json({ ...result, corrected_prices: corrected });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to bulk save sales volume";
    res.status(500).json({ error: message });
  }
});

export default router;
