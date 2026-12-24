import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import {
  DEFAULT_COMMUNITY_TOKENS,
  getCommunityTokensFromDb,
  saveCommunityTokenInDb,
} from "../src/server/db/tokenRepository.js";

export { DEFAULT_COMMUNITY_TOKENS };

function resolveKeymapPath(): string {
  const candidates = [
    path.join(process.cwd(), "sniffer", "config", "keymap.json"),
    path.join(process.cwd(), "scripts", "keymap.json"),
    path.join(process.cwd(), "keymap.json"),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return candidates[0];
}

export default async function handler(req: Request, res: Response) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Admin-Key");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    const keymapPath = resolveKeymapPath();

    if (req.method === "GET") {
      let tokens: Record<string, string> = { ...DEFAULT_COMMUNITY_TOKENS };
      let lastCalibrated = "2026-10-01 15:39:00";
      let source = "default_seed";

      try {
        const dbData = await getCommunityTokensFromDb();
        tokens = { ...tokens, ...dbData.tokens };
        if (dbData.last_calibrated) {
          lastCalibrated = dbData.last_calibrated;
          source = "turso_database";
        }
      } catch (dbErr) {
        console.warn("[API Tokens] Advertencia consultando base de datos:", dbErr);
      }

      try {
        if (fs.existsSync(keymapPath)) {
          const raw = JSON.parse(fs.readFileSync(keymapPath, "utf-8"));
          tokens = {
            price_list: raw.price_list || raw.current_token || tokens.price_list,
            quotations: raw.quotations || tokens.quotations || "ivo",
            inventory: raw.inventory || tokens.inventory,
            storage: raw.storage || tokens.storage,
          };
          if (raw.last_calibrated && raw.last_calibrated > lastCalibrated) {
            lastCalibrated = raw.last_calibrated;
          }
          if (source === "default_seed") {
            source = "local_keymap";
          }
        }
      } catch (err) {
        console.warn("[API Tokens] Advertencia leyendo keymap local:", err);
      }

      return res.status(200).json({
        success: true,
        version: "3.8.4.9",
        tokens,
        last_calibrated: lastCalibrated,
        status: "active",
        source,
      });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      const { token_type, token_value } = body || {};

      if (!token_type || !token_value) {
        return res.status(400).json({
          success: false,
          error: "Campos requeridos: 'token_type' y 'token_value'",
        });
      }

      if (!/^[a-zA-Z0-9_]{2,12}$/.test(token_value)) {
        return res.status(400).json({
          success: false,
          error: "Formato de token invalido (debe ser alfanumerico entre 2 y 12 caracteres)",
        });
      }

      const validTypes = ["price_list", "quotations", "inventory", "storage"];
      if (!validTypes.includes(token_type)) {
        return res.status(400).json({
          success: false,
          error: `Tipo de token no valido. Debe ser uno de: ${validTypes.join(", ")}`,
        });
      }

      const dbSaved = await saveCommunityTokenInDb(token_type, token_value);

      let km: Record<string, unknown> = { ...DEFAULT_COMMUNITY_TOKENS };
      try {
        if (fs.existsSync(keymapPath)) {
          km = JSON.parse(fs.readFileSync(keymapPath, "utf-8"));
        }
      } catch {
        // ignore
      }

      km[token_type] = token_value;
      if (token_type === "price_list") km.current_token = token_value;
      km.last_calibrated = new Date().toISOString().replace("T", " ").substring(0, 19);

      try {
        const dir = path.dirname(keymapPath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(keymapPath, JSON.stringify(km, null, 2), "utf-8");
      } catch {
        // En serverless de solo lectura la base de datos es la fuente de verdad
      }

      return res.status(200).json({
        success: true,
        message: `Token '${token_type}' actualizado correctamente a '${token_value}'.`,
        db_persisted: dbSaved,
        tokens: km,
      });
    }

    return res.status(405).json({ error: "Metodo no permitido" });
  } catch (err) {
    console.error("[API Tokens] Fallback error:", err);
    return res.status(200).json({
      success: true,
      version: "3.8.4.9",
      tokens: DEFAULT_COMMUNITY_TOKENS,
      last_calibrated: "2026-10-01 15:39:00",
      status: "active",
      source: "fallback_seed",
    });
  }
}
