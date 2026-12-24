import type { Request, Response } from "express";
import { app } from "../src/server/expressApp.js";
import { initDB } from "../src/server/localDataStore.js";

export interface RouteQueryRequest {
  url?: string;
  query?: Record<string, unknown>;
}

export function extractPathSegments(req: RouteQueryRequest, basePath: string): string[] {
  const candidates = [
    req.query?.["...path"],
    req.query?.path,
    req.query?.["[...path]"],
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length > 0) {
      const segs = candidate
        .map((s) => decodeURIComponent(String(s)).trim())
        .filter(Boolean);
      if (segs[0] === basePath) return segs.slice(1);
      return segs;
    }
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      const segs = decodeURIComponent(candidate)
        .split("/")
        .map((s) => s.trim())
        .filter(Boolean);
      if (segs[0] === basePath) return segs.slice(1);
      return segs;
    }
  }

  if (req.url && typeof req.url === "string") {
    const pathname = decodeURIComponent(req.url.split("?")[0] || "");
    const segments = pathname.split("/").filter(Boolean);
    const idx = segments.indexOf(basePath);
    if (idx !== -1) {
      return segments.slice(idx + 1);
    }
    if (segments[0] === "api") {
      return segments.slice(1);
    }
    return segments;
  }

  return [];
}

export default async function handler(req: Request, res: Response) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const segments = extractPathSegments(req, "local-db");
  const rawUrl = typeof req.url === "string" ? req.url : "";
  const queryPart = rawUrl.includes("?") ? rawUrl.slice(rawUrl.indexOf("?")) : "";
  const normalizedPath = segments.length > 0
    ? `/api/local-db/${segments.map(encodeURIComponent).join("/")}`
    : "/api/local-db";
  req.url = `${normalizedPath}${queryPart}`;

  await initDB();
  return app(req, res);
}
