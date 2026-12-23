import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { execFileSync } from 'child_process';
import { createClient, type Client } from '@libsql/client';
import { isOmittedItem } from '../src/data/config/dofusJobs';
import { JOB_CATEGORY_DATABASE } from '../src/data/schemas/jobCategoryDatabase';
import { normalizeSpanishItem } from '../src/server/db/queries/items';
import { database as defaultDb } from '../src/server/db/connection';
import type { DofusItem, DofusItemSetSummary, DofusRecipe } from '../src/types';
import { EQUIPMENT_TYPE_IDS, syncDatabase, type PatchMetadata } from './sync_patch_db';

interface ExtractedPayload {
  metadata: PatchMetadata;
  coverageReport: Record<string, unknown>;
  items: Array<Record<string, unknown>>;
  recipes: DofusRecipe[];
  legendaryHunts: Array<{
    id: number;
    level: number;
    mapItemId: number;
    monsterId: number;
    monsterNameEs: string;
    monsterNameFr: string;
    chestId: number;
    xpRatio: number;
    hasRecipe: boolean;
  }>;
  itemSets?: DofusItemSetSummary[];
  jobs?: Array<{
    id: number;
    nameEs: string;
    nameFr: string;
    iconId: number;
    hasLegendaryCraft: boolean;
  }>;
}

const args = process.argv.slice(2);
const skipDb = args.includes('--skip-db');
const skipIcons = args.includes('--skip-icons');
const sqliteOnly = args.includes('--sqlite-only');
const sourceArg = args.find((a) => a.startsWith('--source='))?.split('=')[1] || 'local';
const dofusDirArg = args.find((a) => a.startsWith('--dofus-dir='))?.split('=')[1];
const extractedCachePath = path.join(process.cwd(), 'sniffer', '.cache', 'dofus_patch_extracted.json');
const iconsManifestPath = path.join(process.cwd(), 'local_assets', 'icons', 'manifest.json');

const RUNE_TYPE_IDS = new Set([78]);
const SOUL_TYPE_IDS = new Set([85, 83]);
const MAP_TYPE_IDS = new Set([174, 175]);

function classifySnifferCategory(item: DofusItem): string {
  const tid = Number(item.typeId || item.type?.id || 0);
  const superCat = Number(item.type?.superCategoryId || 0);
  const nameEs = (item.name?.es || '').toLowerCase();
  if (MAP_TYPE_IDS.has(tid)) return 'Mapas / BYC';
  if (RUNE_TYPE_IDS.has(tid)) return 'Runas';
  if (SOUL_TYPE_IDS.has(tid) || nameEs.includes('piedra de alma')) return 'Archimonstruos';
  if (superCat === 1 || EQUIPMENT_TYPE_IDS.has(tid)) return 'Equipamiento';
  if (superCat === 2) return 'Consumibles';
  if (superCat === 3) return 'Recursos';
  if (superCat === 4 || superCat === 5) return 'Misión';
  return 'Recursos';
}

async function fetchJsonWithRetry<T>(url: string, retries = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 1; i <= retries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'DBHDV-SyncPatch/3.8' } });
      if (res.ok) return (await res.json()) as T;
      lastErr = new Error(`HTTP ${res.status} en ${url}`);
    } catch (err) {
      lastErr = err;
    }
    if (i < retries) await new Promise((r) => setTimeout(r, 350 * i));
  }
  throw lastErr;
}

async function loadFromDofusDbFallback(): Promise<ExtractedPayload> {
  console.log('[Fallback] Descargando catalogo offline desde api.dofusdb.fr (concurrencia 4)...');
  const versionRaw = await fetch('https://api.dofusdb.fr/version').then((r) => r.text());
  const version = versionRaw.replace(/["\s]/g, '') || '3.8.4.9';

  const fetchAll = async (endpoint: string): Promise<Array<Record<string, unknown>>> => {
    const limit = 50;
    const first = await fetchJsonWithRetry<{ total: number; data: Array<Record<string, unknown>> }>(
      `https://api.dofusdb.fr/${endpoint}?$limit=${limit}&$skip=0&lang=es&$sort=id`,
    );
    const all = [...(first.data || [])];
    const skips: number[] = [];
    for (let s = limit; s < (first.total || 0); s += limit) skips.push(s);
    for (let i = 0; i < skips.length; i += 4) {
      const chunk = skips.slice(i, i + 4);
      const pages = await Promise.all(
        chunk.map((skip) =>
          fetchJsonWithRetry<{ data: Array<Record<string, unknown>> }>(
            `https://api.dofusdb.fr/${endpoint}?$limit=${limit}&$skip=${skip}&lang=es&$sort=id`,
          ),
        ),
      );
      for (const p of pages) all.push(...(p.data || []));
      await new Promise((r) => setTimeout(r, 120));
    }
    return all;
  };

  const rawRecipes = await fetchAll('recipes');
  const rawItems = await fetchAll('items');
  const recipes: DofusRecipe[] = rawRecipes
    .map((r) => {
      const resultId = Number(r.resultId || r.id || 0);
      const ingredientIds = Array.isArray(r.ingredientIds) ? r.ingredientIds.map(Number) : [];
      const quantities = Array.isArray(r.quantities) ? r.quantities.map(Number) : [];
      if (!resultId || ingredientIds.length === 0) return null;
      return {
        id: resultId,
        resultId,
        ingredientIds,
        quantities,
        ...(Number(r.jobId) > 0 ? { jobId: Number(r.jobId) } : {}),
      } as DofusRecipe;
    })
    .filter((x): x is DofusRecipe => x !== null);

  return {
    metadata: {
      version,
      buildDate: '',
      source: 'dofusdb_api_fallback',
      extractedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
    },
    coverageReport: { totalItemsLocal: 0, totalRecipesLocal: 0, dofusdbFallbackCount: rawItems.length },
    items: rawItems,
    recipes,
    legendaryHunts: [],
  };
}

async function loadPatchPayload(): Promise<ExtractedPayload> {
  if (sourceArg !== 'dofusdb') {
    try {
      const pyArgs = ['scripts/extract_dofus_local.py', '--out', extractedCachePath];
      if (dofusDirArg) pyArgs.push('--dofus-dir', dofusDirArg);
      execFileSync('python', pyArgs, { stdio: 'inherit', cwd: process.cwd() });
      return JSON.parse(fs.readFileSync(extractedCachePath, 'utf-8')) as ExtractedPayload;
    } catch (err) {
      console.warn('[sync:patch] Fallo la extraccion local, usando fallback api.dofusdb.fr:', err);
    }
  }
  return await loadFromDofusDbFallback();
}

function writeDictionariesAndBundles(
  payload: ExtractedPayload,
  allItemsMap: Map<number, DofusItem>,
  validItems: DofusItem[],
  recipes: DofusRecipe[],
) {
  const root = process.cwd();
  const namesDict: Record<string, string> = {};
  const snifferItems: Record<string, string> = {};
  const snifferCategories: Record<string, string> = {};
  const snifferTypes: Record<string, string> = {};
  const typeIdMap: Record<string, number> = {};
  const superTypeIdMap: Record<string, number> = {};
  const idBuckets = {
    equipmentIds: [] as number[],
    consumableIds: [] as number[],
    resourceIds: [] as number[],
    runeIds: [] as number[],
    soulIds: [] as number[],
    questIds: [] as number[],
    mapIds: [] as number[],
  };
  const counts: Record<string, number> = {};

  for (const it of [...allItemsMap.values()].sort((a, b) => a.id - b.id)) {
    const k = String(it.id);
    const nameEs = it.name?.es || `Objeto #${it.id}`;
    namesDict[k] = nameEs;
    snifferItems[k] = nameEs;
    const cat = classifySnifferCategory(it);
    snifferCategories[k] = cat;
    snifferTypes[k] = it.type?.name?.es || '';
    typeIdMap[k] = Number(it.typeId || 0);
    if (it.superTypeId) superTypeIdMap[k] = Number(it.superTypeId);
    counts[cat] = (counts[cat] || 0) + 1;
    if (cat === 'Equipamiento') idBuckets.equipmentIds.push(it.id);
    else if (cat === 'Consumibles') idBuckets.consumableIds.push(it.id);
    else if (cat === 'Runas') idBuckets.runeIds.push(it.id);
    else if (cat === 'Archimonstruos') idBuckets.soulIds.push(it.id);
    else if (cat === 'Misión') idBuckets.questIds.push(it.id);
    else if (cat === 'Mapas / BYC') idBuckets.mapIds.push(it.id);
    else idBuckets.resourceIds.push(it.id);
  }

  const snifferDb = {
    metadata: {
      version: payload.metadata.version,
      generatedAt: payload.metadata.extractedAt,
      totalItems: Object.keys(snifferItems).length,
      source: payload.metadata.source,
      counts,
    },
    items: snifferItems,
    categories: snifferCategories,
    types: snifferTypes,
    ...idBuckets,
  };

  fs.writeFileSync(path.join(root, 'src', 'data', 'staticItemsDictionary.json'), JSON.stringify(namesDict, null, 2), 'utf-8');
  fs.writeFileSync(
    path.join(root, 'src', 'data', 'generated', 'staticItemsDict.ts'),
    `export const STATIC_ITEMS_DICT: Record<number, string> = ${JSON.stringify(namesDict, null, 2)};\n\nexport default STATIC_ITEMS_DICT;\n`,
    'utf-8',
  );
  fs.writeFileSync(path.join(root, 'sniffer', 'config', 'items_db.json'), JSON.stringify(snifferDb, null, 2), 'utf-8');
  fs.writeFileSync(path.join(root, 'sniffer', 'config', 'items_type_db.json'), JSON.stringify(typeIdMap, null, 2), 'utf-8');
  fs.writeFileSync(path.join(root, 'sniffer', 'config', 'items_super_type_db.json'), JSON.stringify(superTypeIdMap, null, 2), 'utf-8');

  // Comprimir items_db.json en api/market/items-dictionary.ts
  const catalogFile = path.join(root, 'api', 'market', 'items-dictionary.ts');
  const compressedCatalog = zlib.gzipSync(Buffer.from(JSON.stringify(snifferDb), 'utf-8'), { level: 9 }).toString('base64');
  const catalogSrc = fs.readFileSync(catalogFile, 'utf-8');
  fs.writeFileSync(catalogFile, catalogSrc.replace(/const COMPRESSED_CATALOG = "[^"]+";/, `const COMPRESSED_CATALOG = "${compressedCatalog}";`), 'utf-8');

  // craftIngredientsIds.json (3 copias sincronizadas)
  const ingSet = new Set<number>();
  for (const r of recipes) for (const id of r.ingredientIds) if (id > 0) ingSet.add(id);
  const ingSorted = [...ingSet].sort((a, b) => a - b);
  const ingJson = JSON.stringify(ingSorted, null, 2);
  fs.writeFileSync(path.join(root, 'src', 'data', 'craftIngredientsIds.json'), ingJson, 'utf-8');
  fs.writeFileSync(path.join(root, 'src', 'data', 'generated', 'craftIngredientsIds.json'), ingJson, 'utf-8');
  fs.writeFileSync(path.join(root, 'sniffer', 'config', 'craft_ingredients_ids.json'), ingJson, 'utf-8');

  // Bundle semilla comprimido
  const seedFile = path.join(root, 'src', 'data', 'generated', 'dofusDbSeedData.ts');
  const seedBuf = Buffer.from(JSON.stringify({ items: validItems, recipes, exportedAt: Date.now() }), 'utf-8');
  const seedB64 = zlib.gzipSync(seedBuf, { level: 9 }).toString('base64');
  const seedSrc = fs.readFileSync(seedFile, 'utf-8');
  fs.writeFileSync(seedFile, seedSrc.replace(/const COMPRESSED_SEED = "[^"]+";/, `const COMPRESSED_SEED = "${seedB64}";`), 'utf-8');

  // Actualizar ByC (45 cacerias activas) y reportar nuevos mapas publicados
  const bycFile = path.join(root, 'src', 'data', 'generated', 'bycGeneratedDbData.ts');
  const bycSrc = fs.readFileSync(bycFile, 'utf-8');
  const match = bycSrc.match(/export const BYC_GENERATED_DB = (\[[\s\S]*\]);/);
  if (match) {
    const hunts = JSON.parse(match[1]) as Array<Record<string, any>>;
    const recipesByIng = new Map<number, DofusRecipe[]>();
    for (const r of recipes) {
      for (const ingId of r.ingredientIds) {
        if (!recipesByIng.has(ingId)) recipesByIng.set(ingId, []);
        recipesByIng.get(ingId)!.push(r);
      }
    }

    for (const hunt of hunts) {
      const mId = Number(hunt.mapItem?.id || 0);
      const mItem = allItemsMap.get(mId);
      if (mItem) {
        hunt.mapItem.name = mItem.name?.es || hunt.mapItem.name;
        hunt.mapItem.name_fr = mItem.name?.fr || hunt.mapItem.name_fr;
      }
      const rewriteIconUrl = (url: unknown, iconId: number): string => {
        if (typeof url === 'string' && url.includes('api.dofusdb.fr/img/items/')) {
          const m = url.match(/api\.dofusdb\.fr\/img\/items\/(\d+)\.png/i);
          if (m) return `/assets/icons/items/${m[1]}.webp`;
        }
        return `/assets/icons/items/${iconId}.webp`;
      };
      if (hunt.mapItem) {
        hunt.mapItem.img = rewriteIconUrl(hunt.mapItem.img, Number(hunt.mapItem.iconId || 77041));
      }
      if (Array.isArray(hunt.fragments)) {
        for (const f of hunt.fragments) {
          const fItem = allItemsMap.get(Number(f.id));
          if (fItem) {
            f.name = fItem.name?.es || f.name;
            f.name_fr = fItem.name?.fr || f.name_fr;
          }
          f.img = rewriteIconUrl(f.img, Number(f.iconId || 77042));
        }
      }
      const rId = Number(hunt.resource?.id || 0);
      const rItem = allItemsMap.get(rId);
      if (rItem) {
        hunt.resource.name = rItem.name?.es || hunt.resource.name;
        hunt.resource.name_fr = rItem.name?.fr || hunt.resource.name_fr;
        if (rItem.iconId) {
          hunt.resource.iconId = rItem.iconId;
          hunt.resource.img = `/assets/icons/items/${rItem.iconId}.webp`;
        }
      } else if (hunt.resource) {
        hunt.resource.img = rewriteIconUrl(hunt.resource.img, Number(hunt.resource.iconId || 0));
      }
      const prevEquipPrice = new Map<number, number>();
      const prevIngPrice = new Map<number, number>();
      for (const eq of hunt.equipments || []) {
        prevEquipPrice.set(Number(eq.id), Number(eq.defaultSalePrice || 0));
        if (eq.iconId) eq.img = `/assets/icons/items/${eq.iconId}.webp`;
        for (const ing of eq.recipeIngredients || []) {
          prevIngPrice.set(Number(ing.id), Number(ing.defaultPrice || 0));
          if (ing.iconId) ing.img = `/assets/icons/items/${ing.iconId}.webp`;
        }
      }
      const linked = (recipesByIng.get(rId) || [])
        .map((rec) => {
          const eqItem = allItemsMap.get(rec.resultId);
          if (!eqItem) return null;
          if (eqItem.type?.superCategoryId !== 1 && !EQUIPMENT_TYPE_IDS.has(Number(eqItem.typeId))) return null;
          const rIdx = rec.ingredientIds.indexOf(rId);
          const rQty = rIdx >= 0 ? (rec.quantities[rIdx] || 1) : 1;
          const ings = rec.ingredientIds
            .map((ingId, idx) => {
              const ingItem = allItemsMap.get(ingId);
              const iconId = ingItem?.iconId || 0;
              const fallbackPrice = ingId === rId ? Number(hunt.resource?.defaultPrice || 10000) : 10000;
              return {
                id: ingId,
                name: ingItem?.name?.es || `Objeto #${ingId}`,
                quantity: rec.quantities[idx] || 1,
                defaultPrice: prevIngPrice.get(ingId) ?? fallbackPrice,
                iconId,
                img: `/assets/icons/items/${iconId}.webp`,
              };
            });
          const iconId = eqItem.iconId || 0;
          return {
            id: eqItem.id,
            name: eqItem.name?.es || `Objeto #${eqItem.id}`,
            name_fr: eqItem.name?.fr || '',
            level: eqItem.level || 1,
            type: eqItem.type?.name?.es || 'Equipamiento',
            iconId,
            img: `/assets/icons/items/${iconId}.webp`,
            defaultSalePrice: prevEquipPrice.get(eqItem.id) || eqItem.level * 20000,
            resourceQuantityNeeded: rQty,
            recipeIngredients: ings,
          };
        })
        .filter(Boolean);
      if (linked.length > 0) hunt.equipments = linked;
    }

    const updatedBycSrc = bycSrc.replace(
      /export const BYC_GENERATED_DB = \[[\s\S]*\];/,
      `export const BYC_GENERATED_DB = ${JSON.stringify(hunts, null, 2)};`,
    );
    fs.writeFileSync(bycFile, updatedBycSrc, 'utf-8');

    const activeIds = new Set(hunts.map((h) => Number(h.mapItem?.id || 0)));
    const newPublished = (payload.legendaryHunts || []).filter((lh) => !activeIds.has(lh.mapItemId) && lh.hasRecipe);
    console.log(
      `[ByC] Actualizadas ${hunts.length} cacerias activas. Cacerias con receta fuera de las 45: ${newPublished.length}.`,
    );
  }

  // Sets no cosmeticos (Dofusbook offline)
  if (Array.isArray(payload.itemSets) && payload.itemSets.length > 0) {
    fs.writeFileSync(
      path.join(root, 'src', 'data', 'generated', 'itemSetsData.json'),
      JSON.stringify(payload.itemSets),
      'utf-8',
    );
  }

  // Validacion automatica de oficios contra JOB_CATEGORY_DATABASE
  const knownJobIds = new Set<number>();
  for (const entry of JOB_CATEGORY_DATABASE) {
    knownJobIds.add(entry.id);
    for (const jid of entry.ankamaJobIds || []) knownJobIds.add(jid);
  }
  const recipeJobIds = [...new Set(recipes.map((r) => Number(r.jobId || 0)).filter((j) => j > 0))].sort((a, b) => a - b);
  const unmappedRecipeJobs = recipeJobIds.filter((j) => !knownJobIds.has(j));
  const jobsById = new Map((payload.jobs || []).map((j) => [j.id, j.nameEs]));
  console.log(
    `[Jobs Check] Oficios con recetas=${recipeJobIds.length}, cubiertos=${recipeJobIds.length - unmappedRecipeJobs.length}, ` +
    `sin mapear=${unmappedRecipeJobs.map((j) => `${j}:${jobsById.get(j) || '?'}`).join(', ') || 'ninguno'}.`,
  );

  console.log(
    `[Bundles] Diccionarios=${Object.keys(namesDict).length}, validItems=${validItems.length}, recipes=${recipes.length}, craftIngs=${ingSorted.length}, sets=${payload.itemSets?.length || 0}.`,
  );
}

async function main() {
  const payload = await loadPatchPayload();
  const recipeIds = new Set<number>();
  for (const r of payload.recipes) {
    recipeIds.add(r.resultId);
    for (const ing of r.ingredientIds) recipeIds.add(ing);
  }

  const allItemsMap = new Map<number, DofusItem>();
  const validItemsMap = new Map<number, DofusItem>();
  for (const raw of payload.items) {
    const norm = normalizeSpanishItem(raw);
    if (norm.id <= 0) continue;
    allItemsMap.set(norm.id, norm);
    const keepAlways =
      recipeIds.has(norm.id) ||
      MAP_TYPE_IDS.has(Number(norm.typeId)) ||
      RUNE_TYPE_IDS.has(Number(norm.typeId));
    if (keepAlways || !isOmittedItem(norm)) {
      validItemsMap.set(norm.id, norm);
    }
  }

  const validItems = [...validItemsMap.values()].sort((a, b) => a.id - b.id);
  console.log(`[sync:patch] Version ${payload.metadata.version} (${payload.metadata.source}) | Total=${allItemsMap.size}, ValidosDB=${validItems.length}, Recetas=${payload.recipes.length}`);

  if (!skipIcons && payload.metadata.source === 'local_unity_client') {
    let needsIcons = true;
    if (fs.existsSync(iconsManifestPath)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(iconsManifestPath, 'utf-8')) as { version?: string; count?: number };
        if (manifest.version === payload.metadata.version && Number(manifest.count || 0) > 0) {
          console.log(`[Icons] Manifest al dia (${manifest.version}, ${manifest.count} iconos).`);
          needsIcons = false;
        }
      } catch {
        needsIcons = true;
      }
    }
    if (needsIcons) {
      const iconArgs = ['scripts/extract_icons_local.py'];
      if (dofusDirArg) iconArgs.push('--dofus-dir', dofusDirArg);
      execFileSync('python', iconArgs, { stdio: 'inherit', cwd: process.cwd() });
    }
  }

  writeDictionariesAndBundles(payload, allItemsMap, validItems, payload.recipes);

  if (!skipDb) {
    const db: Client = sqliteOnly ? createClient({ url: 'file:local.db' }) : defaultDb;
    await syncDatabase(db, payload.metadata, validItems, payload.recipes, allItemsMap.size);
  }
}

main().catch((err) => {
  console.error('[sync:patch] Error fatal:', err);
  process.exit(1);
});
