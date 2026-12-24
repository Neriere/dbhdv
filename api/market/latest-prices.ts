import type { Request, Response } from "express";
import {
  initDB,
  getProfileIdByServerNameOrSlug,
  getLatestMarketPricesDelta,
} from "../../src/server/localDataStore.js";

const recentPollCache = new Map<string, { time: number; response: Record<string, unknown> }>();

export default async function handler(req: Request, res: Response) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    await initDB();

    const serverParam = typeof req.query?.server === "string" ? req.query.server : "";
    const profileIdParam = req.query?.profileId ? Number(req.query.profileId) : 0;
    const sinceParam = req.query?.since ? Number(req.query.since) : 0;

    let targetProfileId = profileIdParam;
    if (!targetProfileId) {
      const { profileId } = await getProfileIdByServerNameOrSlug(serverParam);
      targetProfileId = profileId;
    }

    const now = Date.now();
    const cacheKey = `${targetProfileId}:${sinceParam}`;
    const cached = recentPollCache.get(cacheKey);
    if (cached && now - cached.time < 1500) {
      res.setHeader("Cache-Control", "public, max-age=1, s-maxage=2, stale-while-revalidate=4");
      return res.status(200).json(cached.response);
    }

    const result = await getLatestMarketPricesDelta(targetProfileId, sinceParam);
    const payload = {
      success: true,
      profile_id: targetProfileId,
      ...result,
    };

    if (recentPollCache.size > 50) {
      recentPollCache.clear();
    }
    recentPollCache.set(cacheKey, { time: now, response: payload });

    res.setHeader("Cache-Control", "public, max-age=1, s-maxage=2, stale-while-revalidate=4");
    return res.status(200).json(payload);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al obtener precios recientes";
    console.error("[API Market Latest Prices Error]:", err);
    return res.status(500).json({ error: message });
  }
}
