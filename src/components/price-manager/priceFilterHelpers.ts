import { DofusItem, MarketPriceMap, SalesVolumeMap } from '../../types';
import { getItemName, getItemTypeName } from '../../services/dofusDbService';
import {
  DOFUS_DB_TYPE_TO_JOB_MAP,
  DOFUS_DU_TYPE_TO_JOB_MAP,
} from '../../data/jobCategoryDatabase';
import { ALL_DOFUS_RUNES } from '../../data/dofusAllRunesDict';
import { isDofusItem } from '../../data/dofusJobs';
import { matchesSearchQuery } from '../../utils/searchUtils';
import {
  PriceFilterCategory,
  ItemScopeFilter,
  SortByField,
  GATHERING_CATEGORIES,
  MONSTER_DROP_TYPE_IDS,
  ALL_RESOURCE_TYPES_SET,
  EQUIPMENT_TYPE_IDS_SET,
} from './types';

const RUNE_IDS_SET = new Set(ALL_DOFUS_RUNES.map((r) => r.id));
const CAMPESINO_TYPES = new Set([34, 33, 37, 58, 60, 68, 46, 28, 128, 129]);
const LENADOR_TYPES = new Set([38, 95, 96, 98, 183, 185, 242, 12, 170]);
const ALQUIMISTA_TYPES = new Set([12, 26, 35, 36, 70, 71, 79, 179, 183, 206, 228, 167, 62]);
const MINERO_TYPES = new Set([39, 40, 50, 51, 83, 85, 307, 308, 167, 153, 66, 91]);
const PESCADOR_TYPES = new Set([41, 49, 134, 135, 64]);
const CAZADOR_TYPES = new Set([63, 69, 187, 56, 59, 150]);
const GANADERO_TYPES = new Set([99, 323, 326, 327]);

export function matchPriceCategory(
  item: DofusItem,
  cat: PriceFilterCategory,
  marketPrices: MarketPriceMap,
  recipeIngredientIds: Set<number>,
): boolean {
  const typeId = Number(item.typeId || item.type?.id || 0);

  if (cat === 'all') return true;
  if (cat === 'dofus') return typeId === 23 || isDofusItem(item);
  if (cat === 'runes') return typeId === 78 || typeId === 18 || RUNE_IDS_SET.has(item.id);
  if (cat === 'has_price') return (Number(marketPrices[item.id]) || 0) > 0;
  if (cat === 'without_price') {
    return !marketPrices[item.id] || Number(marketPrices[item.id]) === 0;
  }
  if (cat === 'craft_ingredients') {
    return recipeIngredientIds.has(item.id) || ALL_RESOURCE_TYPES_SET.has(typeId);
  }
  if (cat === 'monsters') return MONSTER_DROP_TYPE_IDS.has(typeId);
  if (cat === 'equipment') return EQUIPMENT_TYPE_IDS_SET.has(typeId);

  const targetCat = GATHERING_CATEGORIES.find((c) => c.id === cat);
  if (targetCat) {
    const jobInfo = DOFUS_DB_TYPE_TO_JOB_MAP[typeId] || DOFUS_DU_TYPE_TO_JOB_MAP[typeId];
    if (jobInfo && jobInfo.jobId === targetCat.jobId) return true;

    if (targetCat.jobId === 28) return CAMPESINO_TYPES.has(typeId);
    if (targetCat.jobId === 2) return LENADOR_TYPES.has(typeId);
    if (targetCat.jobId === 26) return ALQUIMISTA_TYPES.has(typeId);
    if (targetCat.jobId === 24) return MINERO_TYPES.has(typeId);
    if (targetCat.jobId === 36) return PESCADOR_TYPES.has(typeId);
    if (targetCat.jobId === 41) return CAZADOR_TYPES.has(typeId);
    if (targetCat.jobId === 101) return GANADERO_TYPES.has(typeId);
  }

  return false;
}

export function filterAndSortPriceItems(params: {
  items: DofusItem[];
  activeScope: ItemScopeFilter;
  searchTerm: string;
  activeCategory: PriceFilterCategory;
  sortByField: SortByField;
  marketPrices: MarketPriceMap;
  recipeIngredientIds: Set<number>;
  craftableItemIds: Set<number>;
  salesVolumes: SalesVolumeMap;
}): DofusItem[] {
  const {
    items,
    activeScope,
    searchTerm,
    activeCategory,
    sortByField,
    marketPrices,
    recipeIngredientIds,
    craftableItemIds,
    salesVolumes,
  } = params;

  let result = items;

  if (activeScope === 'resources_only') {
    result = result.filter((item) => {
      const typeId = Number(item.typeId || item.type?.id || 0);
      const isRune = typeId === 78 || typeId === 18 || RUNE_IDS_SET.has(item.id);
      return !craftableItemIds.has(item.id) && !isRune;
    });
  } else if (activeScope === 'craftable_only') {
    result = result.filter((item) => craftableItemIds.has(item.id));
  }

  if (searchTerm.trim()) {
    result = result.filter((item) =>
      matchesSearchQuery([getItemName(item), getItemTypeName(item), item.id], searchTerm),
    );
  }

  if (activeCategory !== 'all') {
    result = result.filter((item) =>
      matchPriceCategory(item, activeCategory, marketPrices, recipeIngredientIds),
    );
  }

  if (sortByField !== 'default') {
    result = [...result].sort((a, b) => {
      const volA = salesVolumes[a.id];
      const volB = salesVolumes[b.id];
      let valA = 0;
      let valB = 0;
      if (sortByField === 'sales24h') {
        valA = volA?.sales24h ?? 0;
        valB = volB?.sales24h ?? 0;
      } else if (sortByField === 'sales7d') {
        valA = volA?.sales7d ?? 0;
        valB = volB?.sales7d ?? 0;
      } else if (sortByField === 'sales30d') {
        valA = volA?.sales30d ?? 0;
        valB = volB?.sales30d ?? 0;
      } else if (sortByField === 'avgDaily') {
        valA = volA?.avgDailySales ?? 0;
        valB = volB?.avgDailySales ?? 0;
      }
      return valB - valA;
    });
  }

  return result;
}

export function computeCategoryCounts(params: {
  items: DofusItem[];
  marketPrices: MarketPriceMap;
  recipeIngredientIds: Set<number>;
  activeScope: ItemScopeFilter;
  craftableItemIds: Set<number>;
}): Record<string, number> {
  const { items, marketPrices, recipeIngredientIds, activeScope, craftableItemIds } = params;
  const counts: Record<string, number> = {
    all: 0,
    dofus: 0,
    runes: 0,
    craft_ingredients: 0,
    campesino: 0,
    lenador: 0,
    alquimista: 0,
    minero: 0,
    pescador: 0,
    cazador: 0,
    ganadero: 0,
    monsters: 0,
    equipment: 0,
    has_price: 0,
    without_price: 0,
  };

  let scopedItems = items;
  if (activeScope === 'resources_only') {
    scopedItems = items.filter((item) => {
      const typeId = Number(item.typeId || item.type?.id || 0);
      const isRune = typeId === 78 || typeId === 18 || RUNE_IDS_SET.has(item.id);
      return !craftableItemIds.has(item.id) && !isRune;
    });
  } else if (activeScope === 'craftable_only') {
    scopedItems = items.filter((item) => craftableItemIds.has(item.id));
  }

  counts.all = scopedItems.length;

  for (const item of scopedItems) {
    const typeId = Number(item.typeId || item.type?.id || 0);
    if (typeId === 23 || isDofusItem(item)) counts.dofus++;
    if (typeId === 78 || typeId === 18 || RUNE_IDS_SET.has(item.id)) counts.runes++;
    if (recipeIngredientIds.has(item.id) || ALL_RESOURCE_TYPES_SET.has(typeId)) {
      counts.craft_ingredients++;
    }
    if (CAMPESINO_TYPES.has(typeId)) counts.campesino++;
    if (LENADOR_TYPES.has(typeId)) counts.lenador++;
    if (ALQUIMISTA_TYPES.has(typeId)) counts.alquimista++;
    if (MINERO_TYPES.has(typeId)) counts.minero++;
    if (PESCADOR_TYPES.has(typeId)) counts.pescador++;
    if (CAZADOR_TYPES.has(typeId)) counts.cazador++;
    if (GANADERO_TYPES.has(typeId)) counts.ganadero++;
    if (MONSTER_DROP_TYPE_IDS.has(typeId)) counts.monsters++;
    if (EQUIPMENT_TYPE_IDS_SET.has(typeId)) counts.equipment++;

    if (Number(marketPrices[item.id]) > 0) counts.has_price++;
    else counts.without_price++;
  }

  return counts;
}

export function computeScopeCounts(items: DofusItem[], craftableItemIds: Set<number>) {
  let resources = 0;
  let craftable = 0;
  for (const item of items) {
    const typeId = Number(item.typeId || item.type?.id || 0);
    const isRune = typeId === 78 || typeId === 18 || RUNE_IDS_SET.has(item.id);
    if (craftableItemIds.has(item.id)) craftable++;
    else if (!isRune) resources++;
  }
  return { all: items.length, resources, craftable };
}
