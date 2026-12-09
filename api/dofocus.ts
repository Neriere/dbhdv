const FALLBACK_SERVERS = [
  { _id: "draconiros", name: "Draconiros" },
  { _id: "kourial", name: "Kourial" },
  { _id: "mikhal", name: "Mikhal" },
  { _id: "dakal", name: "Dakal" },
  { _id: "brial", name: "Brial" },
  { _id: "rafal", name: "Rafal" },
  { _id: "salar", name: "Salar" },
  { _id: "talkasha", name: "TalKasha" },
  { _id: "hellmina", name: "HellMina" },
  { _id: "imagiro", name: "Imagiro" },
  { _id: "orukam", name: "Orukam" },
  { _id: "tylezia", name: "Tylezia" },
  { _id: "ombre", name: "Ombre" },
];

const DEPRECATED_RESPONSE = {
  success: false,
  code: "DOFOCUS_API_DEPRECATED",
  mode: "manual",
  error:
    "La sincronización automática vía API de DoFocus fue retirada por cambios de política de DoFocus. Importa los coeficientes manualmente desde la extensión o archivo JSON.",
};

function extractPathSegments(req: any, basePath: string): string[] {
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

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Dofocus-Cookie"
    );
    return res.status(200).end();
  }

  res.setHeader("Access-Control-Allow-Origin", "*");

  const pathSegments = extractPathSegments(req, "dofocus");
  const route0 = pathSegments[0] || "";

  if (route0 === "servers") {
    res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate=1200");
    return res.status(200).json(FALLBACK_SERVERS);
  }

  if (route0 === "sync-all-status") {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    return res.status(200).json({
      isSyncRunning: false,
      disabled: true,
      mode: "manual",
      lastSyncTimestamp: null,
      nextSyncTimestamp: null,
      serverStatuses: {},
    });
  }

  if (
    route0 === "sync-all" ||
    route0 === "sync-server" ||
    route0 === "coefficients" ||
    route0 === "item"
  ) {
    return res.status(410).json(DEPRECATED_RESPONSE);
  }

  return res.status(404).json({ error: "DoFocus route not found" });
}
