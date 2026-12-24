import type { Request, Response } from "express";
import {
  initDB,
  getProfileIdByServerNameOrSlug,
  bulkSetItemSalesVolume,
  correctPricesAgainstSalesVolume,
  processAndIngestMarketPrice,
  processAndIngestMarketPricesBatch,
} from "../../src/server/localDataStore.js";
import { verifySnifferAuth } from "../../src/server/middleware/auth.js";
import type { ItemSalesVolume } from "../../src/types.js";

export default async function handler(req: Request, res: Response) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Api-Key");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido" });
  }

  try {
    if (!verifySnifferAuth(req)) {
      return res.status(401).json({
        error: "No autorizado",
        message: "Clave de API inválida o ausente en cabecera 'x-api-key'.",
      });
    }

    await initDB();

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    if (!body || typeof body !== "object") {
      return res.status(400).json({ error: "Cuerpo de solicitud JSON requerido" });
    }

    const batchItems = Array.isArray(body)
      ? body
      : Array.isArray(body.items)
        ? body.items
        : null;

    if (batchItems) {
      if (batchItems.length === 0) {
        return res.status(400).json({ error: "Se requiere un array de items" });
      }
      const result = await processAndIngestMarketPricesBatch(batchItems);
      return res.status(200).json(result);
    }

    const rawSalesVolume = body.salesVolume || body.sales_volume;
    if (
      rawSalesVolume &&
      typeof rawSalesVolume === "object" &&
      !body.item_id &&
      !body.itemId &&
      !body.prices &&
      !body.precios
    ) {
      const cleanServer = typeof body.server === "string" ? body.server.slice(0, 60) : "";
      const { profileId, profileName } = await getProfileIdByServerNameOrSlug(cleanServer);
      const volumesToSave: Record<number, Partial<ItemSalesVolume>> = {};
      for (const [idStr, sv] of Object.entries(rawSalesVolume)) {
        const sId = Number(idStr);
        if (sId > 0 && sv && typeof sv === "object") {
          volumesToSave[sId] = sv as Partial<ItemSalesVolume>;
        }
      }
      const bulkResult = await bulkSetItemSalesVolume(volumesToSave, profileId);
      const correctedPrices = await correctPricesAgainstSalesVolume(profileId, volumesToSave);
      return res.status(200).json({
        success: true,
        updated_sales_volume: bulkResult.count,
        profile_id: profileId,
        server: profileName,
        corrected_prices: correctedPrices,
      });
    }

    const result = await processAndIngestMarketPrice(body);
    return res.status(200).json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al procesar el precio del mercadillo";
    console.error("[API Market Update Error]:", err);
    return res.status(500).json({ error: message });
  }
}
