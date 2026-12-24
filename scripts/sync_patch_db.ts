import type { Client, InValue } from '@libsql/client';
import { extractItemStats } from '../src/data/config/dofusRuneWeights';
import { runPendingMigrations } from '../src/server/db/migrations/runner';
import type { DofusItem, DofusRecipe } from '../src/types';

export const EQUIPMENT_TYPE_IDS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 16, 17, 19, 82, 112, 151, 217, 271]);

export interface PatchMetadata {
  version: string;
  buildDate: string;
  source: string;
  extractedAt: string;
}

export async function syncDatabase(
  db: Client,
  metadata: PatchMetadata,
  validItems: DofusItem[],
  recipes: DofusRecipe[],
  totalExtractedItems: number,
): Promise<void> {
  await runPendingMigrations(db);
  const now = Date.now();

  const existingItemsRes = await db.execute('SELECT id, payload_json FROM items');
  const existingItems = new Map<number, string>();
  for (const row of existingItemsRes.rows) {
    existingItems.set(Number(row.id), String(row.payload_json || ''));
  }

  const existingRecipesRes = await db.execute('SELECT result_id, payload_json FROM recipes');
  const existingRecipes = new Map<number, string>();
  for (const row of existingRecipesRes.rows) {
    existingRecipes.set(Number(row.result_id), String(row.payload_json || ''));
  }

  console.log(`[DB] Estado previo: ${existingItems.size} items, ${existingRecipes.size} recetas.`);

  const itemsToUpsert: DofusItem[] = [];
  for (const item of validItems) {
    const serialized = JSON.stringify(item);
    if (existingItems.get(item.id) !== serialized) {
      itemsToUpsert.push(item);
    }
  }

  const recipesToUpsert: DofusRecipe[] = [];
  const activeRecipeIds = new Set<number>();
  for (const recipe of recipes) {
    activeRecipeIds.add(recipe.resultId);
    const serialized = JSON.stringify(recipe);
    if (existingRecipes.get(recipe.resultId) !== serialized) {
      recipesToUpsert.push(recipe);
    }
  }

  const activeItemIds = new Set<number>(validItems.map((item) => item.id));
  const removedItemIds = [...existingItems.keys()].filter((id) => !activeItemIds.has(id));

  const removedRecipeIds = [...existingRecipes.keys()].filter((id) => !activeRecipeIds.has(id));
  console.log(
    `[DB] Delta: ${itemsToUpsert.length} items a escribir, ${removedItemIds.length} items obsoletos, ` +
    `${recipesToUpsert.length} recetas a escribir, ${removedRecipeIds.length} recetas obsoletas.`,
  );

  const CHUNK = 150;
  for (let i = 0; i < itemsToUpsert.length; i += CHUNK) {
    const batch = itemsToUpsert.slice(i, i + CHUNK).map((item) => ({
      sql: `INSERT INTO items (id, level, type_id, super_category_id, icon_id, name_es, has_recipe, payload_json, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              level = excluded.level,
              type_id = excluded.type_id,
              super_category_id = excluded.super_category_id,
              icon_id = excluded.icon_id,
              name_es = excluded.name_es,
              has_recipe = excluded.has_recipe,
              payload_json = excluded.payload_json,
              updated_at = excluded.updated_at`,
      args: [
        item.id,
        item.level || 1,
        item.typeId || item.type?.id || 0,
        item.type?.superCategoryId || 0,
        item.iconId || 0,
        item.name?.es || '',
        item.hasRecipe ? 1 : 0,
        JSON.stringify(item),
        now,
      ] as InValue[],
    }));
    await db.batch(batch, 'write');
  }

  const crushable = itemsToUpsert.filter(
    (item) => item.type?.superCategoryId === 1 || EQUIPMENT_TYPE_IDS.has(Number(item.typeId || 0)),
  );
  if (crushable.length > 0) {
    const statStatements: Array<{ sql: string; args: InValue[] }> = [];
    for (let i = 0; i < crushable.length; i += CHUNK) {
      const ids = crushable.slice(i, i + CHUNK).map((c) => c.id);
      await db.execute({
        sql: `DELETE FROM item_stats WHERE item_id IN (${ids.map(() => '?').join(',')})`,
        args: ids,
      });
    }
    for (const item of crushable) {
      const stats = extractItemStats(item) || [];
      stats.forEach((st, idx) => {
        statStatements.push({
          sql: `INSERT OR REPLACE INTO item_stats (item_id, rune_id, stat_order, characteristic_id, effect_id, rune_name, rune_weight, stat_min, stat_max, stat_avg, formatted_text, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            item.id,
            st.rune.id,
            idx,
            Number((st.effect as Record<string, unknown>)?.characteristic ?? st.rune.characteristicId ?? 0),
            Number((st.effect as Record<string, unknown>)?.effectId ?? st.rune.effectIds[0] ?? 0),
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
    for (let i = 0; i < statStatements.length; i += CHUNK) {
      await db.batch(statStatements.slice(i, i + CHUNK), 'write');
    }
  }

  for (let i = 0; i < recipesToUpsert.length; i += CHUNK) {
    const chunk = recipesToUpsert.slice(i, i + CHUNK);
    await db.batch(
      chunk.map((r) => ({
        sql: `INSERT INTO recipes (result_id, job_id, payload_json, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(result_id) DO UPDATE SET
                job_id = excluded.job_id,
                payload_json = excluded.payload_json,
                updated_at = excluded.updated_at`,
        args: [r.resultId, r.jobId ?? null, JSON.stringify(r), now] as InValue[],
      })),
      'write',
    );
    const ids = chunk.map((r) => r.resultId);
    await db.execute({
      sql: `DELETE FROM recipe_ingredients WHERE recipe_id IN (${ids.map(() => '?').join(',')})`,
      args: ids,
    });
    const ingStmts: Array<{ sql: string; args: InValue[] }> = [];
    for (const r of chunk) {
      for (let idx = 0; idx < r.ingredientIds.length; idx++) {
        if (r.ingredientIds[idx] > 0) {
          ingStmts.push({
            sql: 'INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity) VALUES (?, ?, ?)',
            args: [r.resultId, r.ingredientIds[idx], r.quantities[idx] || 1],
          });
        }
      }
    }
    for (let j = 0; j < ingStmts.length; j += CHUNK) {
      await db.batch(ingStmts.slice(j, j + CHUNK), 'write');
    }
  }

  for (let i = 0; i < removedRecipeIds.length; i += CHUNK) {
    const ids = removedRecipeIds.slice(i, i + CHUNK);
    const ph = ids.map(() => '?').join(',');
    await db.execute({ sql: `DELETE FROM recipe_ingredients WHERE recipe_id IN (${ph})`, args: ids });
    await db.execute({ sql: `DELETE FROM recipes WHERE result_id IN (${ph})`, args: ids });
  }

  for (let i = 0; i < removedItemIds.length; i += CHUNK) {
    const ids = removedItemIds.slice(i, i + CHUNK);
    const ph = ids.map(() => '?').join(',');
    await db.execute({ sql: `DELETE FROM item_stats WHERE item_id IN (${ph})`, args: ids });
    await db.execute({ sql: `DELETE FROM items WHERE id IN (${ph})`, args: ids });
  }

  if (recipesToUpsert.length > 0 || removedRecipeIds.length > 0 || itemsToUpsert.length > 0 || removedItemIds.length > 0) {
    await db.execute('UPDATE items SET has_recipe = 1 WHERE id IN (SELECT result_id FROM recipes)');
    await db.execute('UPDATE items SET has_recipe = 0 WHERE id NOT IN (SELECT result_id FROM recipes)');
  }

  const finalItems = Number((await db.execute('SELECT COUNT(*) as c FROM items')).rows[0]?.c ?? 0);
  const finalRecipes = Number((await db.execute('SELECT COUNT(*) as c FROM recipes')).rows[0]?.c ?? 0);

  let equipablesCount = 0;
  let consumablesCount = 0;
  let resourcesCount = 0;
  for (const item of validItems) {
    const superCat = Number(item.type?.superCategoryId || 0);
    const tid = Number(item.typeId || item.type?.id || 0);
    if (superCat === 1 || EQUIPMENT_TYPE_IDS.has(tid)) {
      equipablesCount += 1;
    } else if (superCat === 2) {
      consumablesCount += 1;
    } else {
      resourcesCount += 1;
    }
  }
  const cosmeticsOmittedCount = Math.max(0, totalExtractedItems - validItems.length);

  const syncStatus = {
    lastSyncTimestamp: now,
    totalImported: finalItems,
    recipesCount: finalRecipes,
    equipablesCount,
    consumablesCount,
    resourcesCount,
    cosmeticsOmittedCount,
    isLoading: false,
    progressMessage: `Base actualizada para Dofus ${metadata.version} (${finalItems} objetos, ${finalRecipes} recetas).`,
    progressPercent: 100,
    currentStep: 'Completado',
    gameVersion: metadata.version,
    patchBuildDate: metadata.buildDate,
    patchSource: metadata.source,
  };
  const patchMeta = {
    version: metadata.version,
    buildDate: metadata.buildDate,
    source: metadata.source,
    syncedAt: now,
  };

  await db.batch([
    {
      sql: `INSERT INTO meta (key, value_json, updated_at) VALUES ('sync_status', ?, ?)
            ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
      args: [JSON.stringify(syncStatus), now],
    },
    {
      sql: `INSERT INTO meta (key, value_json, updated_at) VALUES ('game_patch_version', ?, ?)
            ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
      args: [JSON.stringify(patchMeta), now],
    },
  ], 'write');

  console.log(
    `[DB] Sincronizado: ${finalItems} items, ${finalRecipes} recetas ` +
    `(eq=${equipablesCount}, cons=${consumablesCount}, rec=${resourcesCount}, omit=${cosmeticsOmittedCount}).`,
  );
}
