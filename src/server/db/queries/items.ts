import type { InValue } from "@libsql/client";
import { database } from "../connection.js";
import { parseJsonValue, fetchJson } from "../helpers.js";
import { isOmittedItem } from "../../../data/dofusJobs.js";
import { DOFUS_BASE_RUNES, extractItemStats } from "../../../data/dofusRuneWeights.js";
import { CRAFTABLE_RUNES } from "../../../data/craftableRunesData.js";
import { ALL_DOFUS_RUNES } from "../../../data/dofusAllRunesDict.js";
import { buildItemsDictionary } from "../../../data/itemsDictionaryData.js";
import { DOFUS_EQUIPMENT_TYPE_IDS } from "../priceCalculator.js";
import type { DofusItem, DofusRecipe } from "../../../types.js";
import { invalidateServerBootstrapCache } from "./sync.js";
import {
  SERVER_KNOWN_ITEMS,
  normalizeSpanishItem,
  normalizeRecipe,
  getStaticItemById,
} from "./itemNormalization.js";

const DOFUS_API_BASE = "https://api.dofusdb.fr";

export {
  normalizeSpanishItem,
  normalizeRecipe,
  getStaticItemById,
} from "./itemNormalization.js";

export {
  seedStepInit,
  seedStepItems,
  seedStepRecipes,
  seedStepFinalize,
  importChunkInit,
  importChunkItems,
  importChunkRecipes,
  importChunkFinalize,
  seedDatabaseFromBundle,
} from "./itemSeeding.js";

export async function ensureRunesInDatabase(): Promise<void> {
  try {
    const allRuneItems: DofusItem[] = [];
    const allRuneRecipes: DofusRecipe[] = [];

    for (const baseRune of DOFUS_BASE_RUNES) {
      allRuneItems.push({
        id: baseRune.id,
        level: 1,
        typeId: 78,
        iconId: baseRune.iconId || 78000,
        name: {
          es: baseRune.name,
          fr: baseRune.nameFr || baseRune.name,
          en: baseRune.nameEn || baseRune.name,
        },
        type: { id: 78, superCategoryId: 0, name: { es: "Runa", fr: "Rune", en: "Rune" } },
        hasRecipe: false,
      });
    }

    for (const craftable of CRAFTABLE_RUNES) {
      allRuneItems.push({
        id: craftable.id,
        level: craftable.level || 1,
        typeId: 78,
        iconId: craftable.iconId || 78000,
        name: {
          es: craftable.name.es,
          fr: craftable.name.fr,
          en: craftable.name.en,
        },
        type: { id: 78, superCategoryId: 0, name: { es: "Runa", fr: "Rune", en: "Rune" } },
        hasRecipe: true,
      });
      if (craftable.recipeData) {
        allRuneRecipes.push(craftable.recipeData);
      }
    }

    for (const rune of ALL_DOFUS_RUNES) {
      if (!allRuneItems.some((i) => i.id === rune.id)) {
        allRuneItems.push({
          id: rune.id,
          level: rune.level || 1,
          typeId: 78,
          iconId: rune.iconId || 78000,
          name: {
            es: rune.name.es,
            fr: rune.name.fr,
            en: rune.name.en,
          },
          type: { id: 78, superCategoryId: 0, name: { es: "Runa", fr: "Rune", en: "Rune" } },
          hasRecipe: false,
        });
      }
    }

    const existingRuneIdsRes = await database.execute("SELECT id FROM items WHERE type_id = 78");
    const existingRuneIds = new Set<number>(
      existingRuneIdsRes.rows.map((r) => Number(r.id)).filter((id) => id > 0),
    );
    const missingRuneItems = allRuneItems.filter((item) => !existingRuneIds.has(item.id));

    const existingRecipeIdsRes = await database.execute("SELECT result_id FROM recipes");
    const existingRecipeIds = new Set<number>(
      existingRecipeIdsRes.rows.map((r) => Number(r.result_id)).filter((id) => id > 0),
    );
    const missingRuneRecipes = allRuneRecipes.filter((rec) => !existingRecipeIds.has(rec.resultId));

    if (missingRuneItems.length > 0) {
      await upsertItems(missingRuneItems);
    }
    if (missingRuneRecipes.length > 0) {
      await upsertRecipes(missingRuneRecipes);
    }
  } catch (err) {
    console.warn("[Database] Error ensuring runes in database:", err);
  }
}

export async function syncItemStats(items: DofusItem[]): Promise<void> {
  const statements: Array<{ sql: string; args: InValue[] }> = [];
  const now = Date.now();
  const crushableItems = items.filter(
    (item) =>
      item &&
      item.id &&
      (item.type?.superCategoryId === 1 ||
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 17, 81].includes(
          item.typeId || item.type?.id || 0,
        )),
  );
  if (crushableItems.length === 0) return;

  for (const item of crushableItems) {
    const stats = extractItemStats(item);
    if (!stats || stats.length === 0) continue;

    stats.forEach((st, idx) => {
      statements.push({
        sql: `INSERT OR REPLACE INTO item_stats (item_id, rune_id, stat_order, characteristic_id, effect_id, rune_name, rune_weight, stat_min, stat_max, stat_avg, formatted_text, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          item.id,
          st.rune.id,
          idx,
          Number(st.effect?.characteristic ?? st.rune.characteristicId ?? 0),
          Number(st.effect?.effectId ?? st.rune.effectIds[0] ?? 0),
          st.rune.name,
          st.rune.unitWeight,
          st.statMin,
          st.statMax,
          st.statAvg,
          st.formattedText,
          now,
        ],
      });
    });
  }

  for (let i = 0; i < statements.length; i += 250) {
    await database.batch(statements.slice(i, i + 250), "write");
  }
}

export async function upsertItems(items: DofusItem[]): Promise<void> {
  const filtered = items.filter((item) => item && item.id > 0);
  if (filtered.length === 0) return;
  const now = Date.now();
  const statements = filtered.map((item) => ({
    sql: `INSERT INTO items (id, level, type_id, super_category_id, icon_id, name_es, has_recipe, payload_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET level = excluded.level, type_id = excluded.type_id, super_category_id = excluded.super_category_id, icon_id = excluded.icon_id, name_es = excluded.name_es, has_recipe = excluded.has_recipe, payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
    args: [
      item.id,
      item.level || 1,
      item.typeId || item.type?.id || 0,
      item.type?.superCategoryId || 0,
      item.iconId || 0,
      item.name?.es || "",
      item.hasRecipe ? 1 : 0,
      JSON.stringify(item),
      now,
    ],
  }));
  for (let i = 0; i < statements.length; i += 250)
    await database.batch(statements.slice(i, i + 250), "write");

  await syncItemStats(filtered);
}

export async function replaceAllItems(items: DofusItem[]): Promise<void> {
  const filtered = items.filter((item) => item && item.id > 0 && !isOmittedItem(item));
  await database.execute("DELETE FROM items");
  await database.execute("DELETE FROM item_stats");
  await upsertItems(filtered);
}

export async function updateRecipeIngredients(recipes: DofusRecipe[]): Promise<void> {
  const statements = [];
  for (const recipe of recipes) {
    if (!recipe.ingredientIds || !recipe.quantities) continue;
    for (let i = 0; i < recipe.ingredientIds.length; i += 1) {
      const ingId = recipe.ingredientIds[i];
      const qty = recipe.quantities[i] || 1;
      if (!ingId) continue;
      statements.push({
        sql: `INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity) VALUES (?, ?, ?) ON CONFLICT(recipe_id, ingredient_id) DO UPDATE SET quantity = excluded.quantity`,
        args: [recipe.resultId, ingId, qty],
      });
    }
  }
  for (let i = 0; i < statements.length; i += 250) {
    await database.batch(statements.slice(i, i + 250), "write");
  }
}

export async function upsertRecipes(recipes: DofusRecipe[]): Promise<void> {
  const now = Date.now();
  const statements = recipes.map((recipe) => ({
    sql: `INSERT INTO recipes (result_id, job_id, payload_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(result_id) DO UPDATE SET job_id = excluded.job_id, payload_json = excluded.payload_json, updated_at = excluded.updated_at`,
    args: [recipe.resultId, recipe.jobId ?? null, JSON.stringify(recipe), now],
  }));
  for (let i = 0; i < statements.length; i += 250)
    await database.batch(statements.slice(i, i + 250), "write");

  await updateRecipeIngredients(recipes);

  const resultIds = recipes.map((r) => r.resultId).filter(Boolean);
  if (resultIds.length > 0) {
    for (let i = 0; i < resultIds.length; i += 250) {
      const chunk = resultIds.slice(i, i + 250);
      const placeholders = chunk.map(() => "?").join(",");
      await database.execute({
        sql: `UPDATE items SET has_recipe = 1 WHERE id IN (${placeholders})`,
        args: chunk,
      });
    }
  }
}

export async function replaceAllRecipes(recipes: DofusRecipe[]): Promise<void> {
  await database.execute("DELETE FROM recipes");
  await database.execute("DELETE FROM recipe_ingredients");
  await upsertRecipes(recipes);
  await database.execute("UPDATE items SET has_recipe = 0 WHERE id NOT IN (SELECT result_id FROM recipes)");
}

export async function getItemStatsFromDb(itemId: number) {
  const result = await database.execute({
    sql: "SELECT rune_id, stat_order, characteristic_id, effect_id, rune_name, rune_weight, stat_min, stat_max, stat_avg, formatted_text FROM item_stats WHERE item_id = ? ORDER BY stat_order ASC",
    args: [itemId],
  });
  return result.rows.map((row) => ({
    runeId: Number(row.rune_id),
    statOrder: Number(row.stat_order),
    characteristicId: Number(row.characteristic_id),
    effectId: Number(row.effect_id),
    runeName: String(row.rune_name),
    runeWeight: Number(row.rune_weight),
    statMin: Number(row.stat_min),
    statMax: Number(row.stat_max),
    statAvg: Number(row.stat_avg),
    formattedText: String(row.formatted_text),
  }));
}

export async function getStoredItemById(itemId: number) {
  const result = await database.execute({
    sql: "SELECT payload_json FROM items WHERE id = ?",
    args: [itemId],
  });
  return result.rows[0]
    ? parseJsonValue<DofusItem>(result.rows[0].payload_json as string)
    : null;
}

export async function getOrFetchItemById(itemId: number) {
  const stored = await getStoredItemById(itemId);
  if (stored && stored.name?.es && !stored.name.es.startsWith("Objeto #") && !stored.name.es.startsWith("Item #"))
    return stored;

  const staticItem = getStaticItemById(itemId);
  if (staticItem && staticItem.name?.es && !staticItem.name.es.startsWith("Objeto #")) {
    await upsertItems([staticItem]);
    return staticItem;
  }

  try {
    const queryRes = await fetchJson<{ data?: Record<string, unknown>[] }>(
      `${DOFUS_API_BASE}/items?id=${itemId}&lang=es`,
    );
    if (queryRes.data && queryRes.data.length > 0) {
      const normalized = normalizeSpanishItem(queryRes.data[0]);
      if (
        normalized.id === itemId &&
        normalized.name?.es &&
        !normalized.name.es.startsWith("Objeto #")
      ) {
        await upsertItems([normalized]);
        return normalized;
      }
    }
  } catch (e) {
    console.warn(`Error al consultar item remoto ${itemId}:`, e);
  }

  if (SERVER_KNOWN_ITEMS[itemId]) {
    const known = normalizeSpanishItem(SERVER_KNOWN_ITEMS[itemId] as unknown as Record<string, unknown>);
    await upsertItems([known]);
    return known;
  }

  return stored;
}

export async function getStoredRecipeByResultId(resultId: number) {
  const result = await database.execute({
    sql: "SELECT payload_json FROM recipes WHERE result_id = ?",
    args: [resultId],
  });
  return result.rows[0]
    ? parseJsonValue<DofusRecipe>(result.rows[0].payload_json as string)
    : null;
}

export async function getOrFetchRecipeByResultId(resultId: number) {
  const stored = await getStoredRecipeByResultId(resultId);
  if (stored) return stored;

  try {
    const itemCheck = await database.execute({
      sql: "SELECT has_recipe FROM items WHERE id = ?",
      args: [resultId],
    });
    if (itemCheck.rows.length > 0 && Number(itemCheck.rows[0].has_recipe) === 0) {
      return null;
    }
  } catch {
  }

  try {
    const res = await fetchJson<{ data?: Record<string, unknown>[] }>(
      `${DOFUS_API_BASE}/recipes?resultId=${resultId}`,
    );
    if (res.data && res.data.length > 0) {
      const normalized = normalizeRecipe(res.data[0]);
      if (normalized && normalized.resultId === resultId) {
        await upsertRecipes([normalized]);
        return normalized;
      }
    }
  } catch (e) {
    console.warn(`Error al consultar receta remota para objeto ${resultId}:`, e);
  }

  return stored;
}

export async function resolveMissingNames(itemIds: number[]) {
  if (!itemIds || itemIds.length === 0) return [];
  const uniqueIds = Array.from(new Set(itemIds)).filter((id) => Number(id) > 0);
  const resolved: DofusItem[] = [];
  const chunkSize = 15;

  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    const chunk = uniqueIds.slice(i, i + chunkSize);
    const results = await Promise.allSettled(
      chunk.map((id) => getOrFetchItemById(id)),
    );
    for (const res of results) {
      if (res.status === "fulfilled" && res.value && res.value.name?.es && !res.value.name.es.startsWith("Objeto #")) {
        resolved.push(res.value);
      }
    }
  }

  if (resolved.length > 0) {
    invalidateServerBootstrapCache();
  }

  return resolved;
}

export async function getAllItems(): Promise<DofusItem[]> {
  const result = await database.execute(
    "SELECT payload_json FROM items ORDER BY name_es COLLATE NOCASE ASC, id ASC",
  );
  return result.rows
    .map((row) => parseJsonValue<DofusItem>(row.payload_json as string))
    .filter((item) => item && item.id > 0 && !isOmittedItem(item));
}

export async function getAllRecipes(): Promise<Record<number, DofusRecipe>> {
  const result = await database.execute(
    "SELECT payload_json FROM recipes ORDER BY result_id ASC",
  );
  const recipes: Record<number, DofusRecipe> = {};
  for (const row of result.rows) {
    const recipe = parseJsonValue<DofusRecipe>(row.payload_json as string);
    recipes[recipe.resultId] = recipe;
  }
  return recipes;
}

export async function getItemsDictionary(): Promise<Record<string, string>> {
  const dict = { ...buildItemsDictionary() };
  try {
    const result = await database.execute("SELECT id, name_es FROM items WHERE name_es != '' LIMIT 30000");
    if (result && Array.isArray(result.rows)) {
      for (const row of result.rows) {
        const id = String(row.id);
        const name = String(row.name_es || "").trim();
        if (name && !name.startsWith("Objeto #") && !name.startsWith("Item #")) {
          dict[id] = name;
        }
      }
    }
  } catch {
  }
  return dict;
}

export async function getItemsCatalog(): Promise<{
  items: Record<string, string>;
  equipmentIds: number[];
}> {
  const dict = await getItemsDictionary();
  const eqIds: number[] = [];
  try {
    const result = await database.execute("SELECT id, type_id FROM items LIMIT 30000");
    if (result && Array.isArray(result.rows)) {
      for (const row of result.rows) {
        const id = Number(row.id);
        const typeId = Number(row.type_id);
        if (id > 0 && DOFUS_EQUIPMENT_TYPE_IDS.has(typeId)) {
          eqIds.push(id);
        }
      }
    }
  } catch {
  }
  return {
    items: dict,
    equipmentIds: eqIds,
  };
}

export async function searchAndStoreItems(searchTerm: string) {
  const term = searchTerm.trim();
  if (!term || term.length < 2) return await getAllItems();
  const numericId = Number(term);
  if (!Number.isNaN(numericId) && numericId > 0) {
    const res = await database.execute({
      sql: "SELECT payload_json FROM items WHERE id = ?",
      args: [numericId],
    });
    return res.rows
      .map((row) => parseJsonValue<DofusItem>(row.payload_json as string))
      .filter((i) => i && i.id > 0 && !isOmittedItem(i));
  }
  const res = await database.execute({
    sql: "SELECT payload_json FROM items WHERE LOWER(name_es) LIKE LOWER(?) ORDER BY name_es COLLATE NOCASE ASC LIMIT 40",
    args: [`%${term}%`],
  });
  return res.rows
    .map((row) => parseJsonValue<DofusItem>(row.payload_json as string))
    .filter((i) => i && i.id > 0 && !isOmittedItem(i));
}

export async function fetchAndStoreCategoryItems(typeIds: number[]) {
  if (typeIds.length === 0) return await getAllItems();
  const placeholders = typeIds.map(() => "?").join(",");
  const res = await database.execute({
    sql: `SELECT payload_json FROM items WHERE type_id IN (${placeholders}) ORDER BY name_es COLLATE NOCASE ASC LIMIT 500`,
    args: typeIds,
  });
  return res.rows
    .map((row) => parseJsonValue<DofusItem>(row.payload_json as string))
    .filter((i) => i && i.id > 0 && !isOmittedItem(i));
}
