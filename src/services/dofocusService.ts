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
  exactDate?: string | number;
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

export interface DofocusSyncOptions {
  serverSlug?: string;
}

/**
 * Importa coeficientes desde JSON crudo (exportado manualmente o desde extensión).
 * Protege ediciones manuales más recientes y compara timestamps.
 */
export function importCoefficientsFromJson(
  rawInput: string | unknown[] | Record<string, unknown>,
  serverNameOrSlug = "Draconiros"
): DofocusSyncResult {
  const dofocusName = normalizeServerToDoFocusName(serverNameOrSlug);
  const serverSlug = normalizeServerToSlug(serverNameOrSlug);

  let parsedData: unknown = rawInput;
  if (typeof rawInput === "string") {
    try {
      parsedData = JSON.parse(rawInput);
    } catch {
      throw new Error("El texto introducido no tiene un formato JSON válido.");
    }
  }

  let itemsList: unknown[] = [];
  if (Array.isArray(parsedData)) {
    itemsList = parsedData;
  } else if (parsedData && typeof parsedData === "object") {
    const parsedObj = parsedData as Record<string, unknown>;
    if (Array.isArray(parsedObj.coefficients)) {
      itemsList = parsedObj.coefficients;
    } else if (Array.isArray(parsedObj.data)) {
      itemsList = parsedObj.data;
    } else if (Array.isArray(parsedObj.items)) {
      itemsList = parsedObj.items;
    } else {
      itemsList = Object.entries(parsedObj)
        .map(([k, v]) => {
          const itemId = Number(k);
          if (isNaN(itemId) || itemId <= 0) return null;
          if (typeof v === "number") return { itemId, coefficient: v };
          if (v && typeof v === "object") {
            const obj = v as Record<string, unknown>;
            return {
              itemId,
              coefficient: Number(obj.coefficient ?? obj.coeff ?? 0),
              exactDate: obj.exactDate ?? obj.sourceUpdatedAt,
              dateUpdated: obj.dateUpdated ?? obj.updatedAt,
            };
          }
          return null;
        })
        .filter(Boolean);
    }
  }

  const validEntries: Array<{
    itemId: number;
    coefficient: number;
    dateUpdated?: string | number;
    exactDate?: string | number;
  }> = [];
  for (const rawRow of itemsList) {
    if (!rawRow || typeof rawRow !== "object") continue;
    const row = rawRow as Record<string, unknown>;
    const itemId = Number(row.itemId ?? row.item_id ?? row.id);
    const coeff = Number(row.coefficient ?? row.coeff ?? row.value);
    const rawExact = row.exactDate ?? row.sourceUpdatedAt;
    const exactDate = typeof rawExact === "string" || typeof rawExact === "number" ? rawExact : undefined;
    const rawDate = exactDate ?? row.dateUpdated ?? row.updatedAt ?? row.date ?? row.timestamp;
    const dateUpdated = typeof rawDate === "string" || typeof rawDate === "number" ? rawDate : undefined;
    if (!isNaN(itemId) && itemId > 0 && !isNaN(coeff) && coeff >= 0) {
      validEntries.push({ itemId, coefficient: coeff, dateUpdated, exactDate });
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
