import {
  bulkSaveItemCoefficients,
  getAllSavedItemCoefficients,
} from "../data/dofusRuneWeights";

export const SERVER_NAME_TO_SLUG: Record<string, string> = {
  draconiros: "draconiros",
  kourial: "kourial",
  mikhal: "mikhal",
  dakal: "dakal",
  brial: "brial",
  rafal: "rafal",
  salar: "salar",
  talkasha: "tal-kasha",
  "tal kasha": "tal-kasha",
  "tal-kasha": "tal-kasha",
  hellmina: "hellmina",
  "hell mina": "hellmina",
  "hell-mina": "hellmina",
  imagiro: "imagiro",
  orukam: "orukam",
  oruka: "orukam",
  tylezia: "tylezia",
  ombre: "ombre",
  shadow: "ombre",
  sombra: "ombre",
};

export const SERVER_SLUG_TO_DOFOCUS_NAME: Record<string, string> = {
  draconiros: "Draconiros",
  kourial: "Kourial",
  mikhal: "Mikhal",
  dakal: "Dakal",
  brial: "Brial",
  rafal: "Rafal",
  salar: "Salar",
  "tal-kasha": "TalKasha",
  talkasha: "TalKasha",
  hellmina: "HellMina",
  imagiro: "Imagiro",
  orukam: "Orukam",
  tylezia: "Tylezia",
  ombre: "Ombre",
};

export function normalizeServerToSlug(serverNameOrSlug: string): string {
  if (!serverNameOrSlug) return "draconiros";
  const clean = serverNameOrSlug.trim().toLowerCase();
  if (SERVER_NAME_TO_SLUG[clean]) return SERVER_NAME_TO_SLUG[clean];
  if (clean.startsWith("draconiros")) return "draconiros";
  if (clean.startsWith("dakal")) return "dakal";
  if (clean.startsWith("mikhal")) return "mikhal";
  if (clean.startsWith("brial")) return "brial";
  if (clean.startsWith("rafal")) return "rafal";
  if (clean.startsWith("kourial")) return "kourial";
  if (clean.startsWith("salar")) return "salar";
  if (clean.startsWith("tal")) return "tal-kasha";
  if (clean.startsWith("hell")) return "hellmina";
  if (clean.startsWith("imagiro")) return "imagiro";
  if (clean.startsWith("oruk")) return "orukam";
  if (clean.startsWith("tyle")) return "tylezia";
  if (clean.startsWith("ombr") || clean.startsWith("sombr") || clean.startsWith("shadow")) return "ombre";
  return clean.replace(/[\s_]+/g, "-");
}

export function normalizeServerToDoFocusName(serverNameOrSlug: string): string {
  if (!serverNameOrSlug) return "Draconiros";
  const slug = normalizeServerToSlug(serverNameOrSlug);
  return SERVER_SLUG_TO_DOFOCUS_NAME[slug] || "Draconiros";
}

export interface DofocusServer {
  _id: string;
  name: string;
  category?: string;
  categoryLabel?: string;
}

export interface DofocusCoefficientEntry {
  itemId: number;
  coefficient: number;
  dateUpdated?: string;
}

export interface DofocusServerCoefficientsResponse {
  server: string;
  total: number;
  coefficients: DofocusCoefficientEntry[];
  cached?: boolean;
  timestamp: number;
}

export interface DofocusSyncResult {
  server: string;
  serverSlug: string;
  totalAvailable: number;
  updatedCount: number;
  skippedCount: number;
  averageCoefficient: number;
  topProfitableItemsCount: number;
  timestamp: number;
}

export async function getDofocusServers(): Promise<DofocusServer[]> {
  try {
    const res = await fetch("/api/dofocus/servers");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) ? data : [{ _id: "draconiros", name: "Draconiros" }];
  } catch (err) {
    console.error("Failed to fetch DoFocus servers:", err);
    return [
      { _id: "draconiros", name: "Draconiros" },
      { _id: "dakal", name: "Dakal" },
      { _id: "mikhal", name: "Mikhal" },
      { _id: "kourial", name: "Kourial" },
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
  }
}

export interface DofocusSyncOptions {
  serverSlug?: string;
}

/**
 * Importa coeficientes desde JSON crudo (exportado manualmente o desde extensión).
 * Protege ediciones manuales más recientes y compara timestamps.
 */
export function importCoefficientsFromJson(
  rawInput: string | any[],
  serverNameOrSlug = "Draconiros"
): DofocusSyncResult {
  const dofocusName = normalizeServerToDoFocusName(serverNameOrSlug);
  const serverSlug = normalizeServerToSlug(serverNameOrSlug);

  let parsedData: any = rawInput;
  if (typeof rawInput === "string") {
    try {
      parsedData = JSON.parse(rawInput);
    } catch {
      throw new Error("El texto introducido no tiene un formato JSON válido.");
    }
  }

  let itemsList: any[] = [];
  if (Array.isArray(parsedData)) {
    itemsList = parsedData;
  } else if (parsedData && typeof parsedData === "object") {
    if (Array.isArray(parsedData.coefficients)) {
      itemsList = parsedData.coefficients;
    } else if (Array.isArray(parsedData.data)) {
      itemsList = parsedData.data;
    } else if (Array.isArray(parsedData.items)) {
      itemsList = parsedData.items;
    } else {
      itemsList = Object.entries(parsedData)
        .map(([k, v]) => {
          const itemId = Number(k);
          if (isNaN(itemId) || itemId <= 0) return null;
          if (typeof v === "number") return { itemId, coefficient: v };
          if (v && typeof v === "object") {
            return {
              itemId,
              coefficient: Number((v as any).coefficient ?? (v as any).coeff ?? 0),
              dateUpdated: (v as any).dateUpdated ?? (v as any).updatedAt,
            };
          }
          return null;
        })
        .filter(Boolean);
    }
  }

  const validEntries: Array<{ itemId: number; coefficient: number; dateUpdated?: string | number }> = [];
  for (const row of itemsList) {
    if (!row || typeof row !== "object") continue;
    const itemId = Number(row.itemId ?? row.item_id ?? row.id);
    const coeff = Number(row.coefficient ?? row.coeff ?? row.value);
    const dateUpdated = row.dateUpdated ?? row.updatedAt ?? row.date ?? row.timestamp;
    if (!isNaN(itemId) && itemId > 0 && !isNaN(coeff) && coeff >= 0) {
      validEntries.push({ itemId, coefficient: coeff, dateUpdated });
    }
  }

  if (validEntries.length === 0) {
    throw new Error("No se encontraron coeficientes válidos en los datos proporcionados.");
  }

  const bulkResult = bulkSaveItemCoefficients(validEntries, {
    serverSlug,
    protectNewerLocalEdits: true,
  });

  const allCoeffs = getAllSavedItemCoefficients(serverSlug);
  const vals = Object.values(allCoeffs).map(Number).filter((n) => !isNaN(n));
  const avgCoeff = vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 100;
  const topCount = vals.filter((n) => n >= 150).length;

  return {
    server: dofocusName,
    serverSlug,
    totalAvailable: validEntries.length,
    updatedCount: bulkResult.updatedCount,
    skippedCount: bulkResult.skippedCount,
    averageCoefficient: avgCoeff,
    topProfitableItemsCount: topCount,
    timestamp: Date.now(),
  };
}
