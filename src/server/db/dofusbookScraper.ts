import { DofusItem } from "../../types.js";
import { database } from "./connection.js";
import { getOrFetchItemById, upsertItems } from "./queries/items.js";

const DOFUS_API_BASE = "https://api.dofusdb.fr";

export interface DofusbookRawItem {
  rawName: string;
}

export const CATEGORY_NAMES_TO_IGNORE = new Set([
  "boucliers", "bouclier", "bottes", "botte", "prysmaradites", "prismaradites", "prysmaradite", "prismaradite",
  "anneaux", "anneau", "montiliers", "montilier", "chapeaux", "chapeau", "sombreros", "sombrero",
  "trophees", "trophee", "trophées", "trophée", "trofeos", "trofeo", "familiers", "familier", "mascotas", "mascota", "mascoturas",
  "ceintures", "ceinture", "cinturons", "cinturón", "cinturon",
  "volkornes", "volkorne", "vuelocerontes", "vueloceronte",
  "dragodindes", "dragodinde", "dragopavos", "dragopavo",
  "muldos", "muldo", "mulaguas", "mulagua",
  "amulettes", "amulette", "amuletos", "amuleto",
  "dofus", "capes", "cape", "capas",
  "haches", "hache", "hachas", "hacha",
  "faux", "guadañas", "guadaña",
  "pioches", "pioche", "picos", "pico",
  "marteaux", "marteau", "martillos", "martillo",
  "pelles", "pelle", "palas", "pala",
  "dagues", "dague", "dagas", "daga",
  "arcs", "arc", "arcos", "arco",
  "epees", "epee", "épées", "épée", "espadas", "espada",
  "batons", "baton", "bâtons", "bâton", "bastones", "baston",
  "baguettes", "baguette", "varitas", "varita",
  "lances", "lance", "lanzas", "lanza",
  "armes", "arme", "armas", "arma",
  "dofusbook", "logo", "nobody", "banner", "icon", "icone", "avatar", "profil", "dofus-stuffer", "equipement",
  "air", "feu", "eau", "terre", "neutre", "pv", "pa", "pm", "po", "cc", "so", "pu", "vi", "sa", "fo", "in", "ch", "ag",
]);

export function getSlotNameByTypeId(typeId: number, currentCounts: Record<string, number>): string {
  switch (typeId) {
    case 1:
      return "Amuleto";
    case 9: {
      const ringCount = (currentCounts["Anillo"] || 0) + 1;
      currentCounts["Anillo"] = ringCount;
      return `Anillo ${ringCount}`;
    }
    case 10:
      return "Cinturón";
    case 11:
      return "Botas";
    case 16:
      return "Sombrero";
    case 17:
      return "Capa";
    case 82:
      return "Escudo";
    case 2:
    case 3:
    case 4:
    case 5:
    case 6:
    case 7:
    case 8:
    case 19:
    case 21:
    case 22:
    case 114:
    case 183:
    case 271:
      return "Arma";
    case 18:
    case 121:
    case 122:
    case 123:
      return "Mascota / Montura";
    case 23: {
      const dofusCount = (currentCounts["Dofus"] || 0) + 1;
      currentCounts["Dofus"] = dofusCount;
      return `Dofus ${dofusCount}`;
    }
    case 151: {
      const trophyCount = (currentCounts["Trofeo"] || 0) + 1;
      currentCounts["Trofeo"] = trophyCount;
      return `Trofeo ${trophyCount}`;
    }
    case 217:
      return "Prismaradita";
    default:
      return "Equipamiento";
  }
}

export async function findItemByNameOrId(nameOrId: string | number): Promise<DofusItem | null> {
  if (typeof nameOrId === "number") {
    const item = await getOrFetchItemById(nameOrId);
    if (item) return item;
  }

  const queryName = String(nameOrId).replace(/^Image \d+:\s*/i, "").trim();
  if (!queryName || queryName.length < 2) return null;

  if (CATEGORY_NAMES_TO_IGNORE.has(queryName.toLowerCase()) || /^image \d+$/i.test(queryName)) {
    return null;
  }

  try {
    const escapedQuery = queryName.replace(/"/g, '\\"');
    const localMatch = await database.execute({
      sql: `SELECT payload_json FROM items 
            WHERE LOWER(name_es) = LOWER(?) 
               OR LOWER(payload_json) LIKE LOWER(?) 
               OR LOWER(payload_json) LIKE LOWER(?)
            ORDER BY has_recipe DESC, level DESC
            LIMIT 1`,
      args: [queryName, `%"fr":"${escapedQuery}"%`, `%"es":"${escapedQuery}"%`],
    });

    if (localMatch.rows.length > 0 && localMatch.rows[0].payload_json) {
      return JSON.parse(localMatch.rows[0].payload_json as string) as DofusItem;
    }

    const searchUrl = `${DOFUS_API_BASE}/items?name.fr=${encodeURIComponent(queryName)}&lang=es&$limit=5`;
    const res = await fetch(searchUrl);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.data) && data.data.length > 0) {
        const exact =
          (data.data as DofusItem[]).find(
            (it) =>
              it.name?.fr?.toLowerCase() === queryName.toLowerCase() ||
              it.name?.es?.toLowerCase() === queryName.toLowerCase(),
          ) || (data.data[0] as DofusItem);

        const remoteItem = exact as DofusItem;
        await upsertItems([remoteItem]);
        return remoteItem;
      }
    }

    const searchEsUrl = `${DOFUS_API_BASE}/items?name.es=${encodeURIComponent(queryName)}&lang=es&$limit=5`;
    const resEs = await fetch(searchEsUrl);
    if (resEs.ok) {
      const dataEs = await resEs.json();
      if (Array.isArray(dataEs.data) && dataEs.data.length > 0) {
        const exactEs =
          (dataEs.data as DofusItem[]).find(
            (it) =>
              it.name?.es?.toLowerCase() === queryName.toLowerCase() ||
              it.name?.fr?.toLowerCase() === queryName.toLowerCase(),
          ) || (dataEs.data[0] as DofusItem);

        const remoteItem = exactEs as DofusItem;
        await upsertItems([remoteItem]);
        return remoteItem;
      }
    }

    const fuzzyMatch = await database.execute({
      sql: `SELECT payload_json FROM items 
            WHERE name_es LIKE ? 
               OR payload_json LIKE ?
            LIMIT 1`,
      args: [`%${queryName}%`, `%${queryName}%`],
    });

    if (fuzzyMatch.rows.length > 0 && fuzzyMatch.rows[0].payload_json) {
      return JSON.parse(fuzzyMatch.rows[0].payload_json as string) as DofusItem;
    }
  } catch (err) {
    console.warn(`[findItemByNameOrId] Error searching for "${nameOrId}":`, err);
  }

  return null;
}

export async function fetchDofusbookPageAndExtractItems(rawInput: string): Promise<{
  targetUrl: string;
  resolvedUrl: string;
  buildName: string;
  buildLevel?: number;
  rawItems: DofusbookRawItem[];
}> {
  let targetUrl = rawInput.trim();
  if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
    if (targetUrl.includes("dofusbook.net") || targetUrl.includes("d-bk.net")) {
      targetUrl = "https://" + targetUrl;
    } else if (/^[a-zA-Z0-9_-]+$/.test(targetUrl)) {
      targetUrl = `https://d-bk.net/fr/d/${targetUrl}`;
    } else {
      targetUrl = "https://" + targetUrl;
    }
  }

  let resolvedUrl = targetUrl;
  try {
    const headRes = await fetch(targetUrl, {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      },
    });
    const loc = headRes.headers.get("location");
    if (loc) {
      resolvedUrl = loc.startsWith("http") ? loc : new URL(loc, targetUrl).toString();
    }
  } catch (e: unknown) {
    console.warn("Redirect check failed, using targetUrl:", e instanceof Error ? e.message : String(e));
  }

  if (resolvedUrl.includes("dofusbook.net/fr/equipement/") && !resolvedUrl.includes("/desktop/")) {
    resolvedUrl = resolvedUrl.replace(
      "dofusbook.net/fr/equipement/",
      "dofusbook.net/desktop/fr/equipement/",
    );
  }

  const jinaUrl = `https://r.jina.ai/${resolvedUrl}`;
  let markdown = "";
  try {
    const jinaRes = await fetch(jinaUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; DofusDBApp/1.0)",
        Accept: "text/plain, text/markdown",
      },
    });
    if (jinaRes.ok) {
      markdown = await jinaRes.text();
    }
  } catch (err: unknown) {
    console.warn("Jina fetch error:", err instanceof Error ? err.message : String(err));
  }

  if (!markdown || markdown.includes("Attention Required! | Cloudflare")) {
    try {
      const directRes = await fetch(resolvedUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        },
      });
      if (directRes.ok) {
        markdown = await directRes.text();
      }
    } catch (e: unknown) {
      console.warn("Direct fetch error:", e instanceof Error ? e.message : String(e));
    }
  }

  if (!markdown) {
    throw new Error(
      "No se pudo cargar la información del enlace de Dofusbook. Verifica que el enlace sea público y correcto.",
    );
  }

  const titleMatch =
    markdown.match(/Stuff de ([^\n!]+)/i) || markdown.match(/Title:\s*([^\n]+)/i);
  const buildName = titleMatch ? titleMatch[1].trim() : "Build Dofusbook";

  const lvlMatch =
    markdown.match(/Niveau\s+(\d+)/i) ||
    markdown.match(/Niv\.\s*Stuff.*?(\d+)/i) ||
    markdown.match(/Niv\.\s*(\d+)/i);
  const buildLevel = lvlMatch ? parseInt(lvlMatch[1], 10) : undefined;

  const slotMatches = [
    ...markdown.matchAll(
      /!\[(?:Image \d+:\s*)?([^\]]*)\]\(https:\/\/(?:www\.)?(?:dofusbook\.net|d-bk\.net)\/static\/dist\/items\/(\d+)-70\.webp\)/gi,
    ),
  ];

  const rawItems: DofusbookRawItem[] = [];

  for (const match of slotMatches) {
    const rawName = (match[1] || "").replace(/^Image \d+:\s*/i, "").trim();
    if (!rawName || /^Image \d+$/i.test(rawName)) continue;
    if (CATEGORY_NAMES_TO_IGNORE.has(rawName.toLowerCase())) continue;

    const lower = rawName.toLowerCase();
    const currentCount = rawItems.filter((i) => i.rawName.toLowerCase() === lower).length;
    if (currentCount < 2 && rawItems.length < 16) {
      rawItems.push({ rawName });
    }
  }

  if (rawItems.length === 0) {
    const stufferBlockMatch = markdown.match(
      /(?:Niv\.\s*Stuff|Niveau\s*\d+)[\s\S]*?(?:Do Neutre|Do Terre|Dommages|\* \* \*|$)/i,
    );
    const block = stufferBlockMatch ? stufferBlockMatch[0] : markdown;

    const altMatches = [
      ...block.matchAll(
        /!\[(?:Image \d+:\s*)?([^\]]+)\]\(https:\/\/(?:www\.)?(?:dofusbook\.net|d-bk\.net)\/static\/dist\/items\/(\d+)[^\)]*\)/gi,
      ),
    ];

    for (const m of altMatches) {
      if (m[0].includes("-50.webp")) continue;
      const name = (m[1] || "").replace(/^Image \d+:\s*/i, "").trim();
      if (!name || /^Image \d+$/i.test(name)) continue;
      if (CATEGORY_NAMES_TO_IGNORE.has(name.toLowerCase())) continue;

      const lower = name.toLowerCase();
      const currentCount = rawItems.filter((i) => i.rawName.toLowerCase() === lower).length;
      if (currentCount < 2 && rawItems.length < 16) {
        rawItems.push({ rawName: name });
      }
    }
  }

  return { targetUrl, resolvedUrl, buildName, buildLevel, rawItems };
}
