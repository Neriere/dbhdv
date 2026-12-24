import type { Request, Response } from "express";
import { initDB, analyzeDofusbookBuild } from "../../src/server/localDataStore.js";

export const config = {
  maxDuration: 60,
};

export default async function handler(req: Request, res: Response) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    await initDB();

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
      const { url, excludeDofus = true, excludeTrophies = false, profileId } = body;
      if (!url || typeof url !== "string" || !url.trim()) {
        return res.status(400).json({
          error: "Debes ingresar un enlace o código de Dofusbook válido.",
        });
      }
      const analysis = await analyzeDofusbookBuild(url.trim(), {
        excludeDofus: Boolean(excludeDofus),
        excludeTrophies: Boolean(excludeTrophies),
        profileId: profileId ? Number(profileId) : undefined,
      });
      return res.status(200).json(analysis);
    }

    if (req.method === "GET") {
      const url = typeof req.query?.url === "string" ? req.query.url : "";
      if (!url.trim()) {
        return res.status(400).json({ error: "Parámetro url es requerido." });
      }
      const excludeDofus = req.query?.excludeDofus !== "false";
      const excludeTrophies = req.query?.excludeTrophies === "true";
      const profileId = req.query?.profileId ? Number(req.query.profileId) : undefined;
      const analysis = await analyzeDofusbookBuild(url.trim(), {
        excludeDofus,
        excludeTrophies,
        profileId,
      });
      return res.status(200).json(analysis);
    }

    return res.status(405).json({ error: "Método no permitido" });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error analizando el build de Dofusbook.";
    console.error("[API Dofusbook Analyze Error]:", err);
    return res.status(500).json({ error: message });
  }
}
