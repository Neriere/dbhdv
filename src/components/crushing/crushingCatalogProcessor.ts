import { MarketPriceMap } from '../../types';
import { isPetItem } from '../../data/dofusJobs';
import { calculateItemCrushing } from '../../data/dofusRuneWeights';
import {
  CraftableItem,
  getItemName,
  getItemTypeName,
  getStoredRecipes,
  getLowestDetectedPrice,
} from '../../services/dofusDbService';
import { matchesSearchQuery } from '../../utils/searchUtils';
import { isBycResource, getOptimizedIngredientCost } from '../../services/bycCostService';
import { DateFilterOption, SortOption, ProcessedCatalogItem } from './types';
import { EQUIPMENT_SLOTS, ALL_STAT_FILTERS } from './utils';

export function computeItemCraftCost(
  item: CraftableItem,
  marketPrices: MarketPriceMap,
  selectedBycMethods: Record<number, 'direct' | 'fragments' | 'map'>,
): number {
  if (!item.recipeData?.ingredientIds || item.recipeData.ingredientIds.length === 0) {
    return item.defaultCraftCost || 0;
  }
  let total = 0;
  const { ingredientIds, quantities } = item.recipeData;
  const recipesMap = getStoredRecipes();
  for (let i = 0; i < ingredientIds.length; i += 1) {
    const ingId = ingredientIds[i];
    const qty = quantities?.[i] || 1;
    if (isBycResource(ingId)) {
      total += getOptimizedIngredientCost(ingId, marketPrices, selectedBycMethods[ingId]).cost * qty;
    } else {
      total += getLowestDetectedPrice(ingId, marketPrices, recipesMap) * qty;
    }
  }
  return total;
}

export function buildProcessedCatalogItems(params: {
  crushableItems: CraftableItem[];
  marketPrices: MarketPriceMap;
  savedCoefficients: Record<number, number>;
  savedTimestamps: Record<number, number>;
  savedManualEdits: Record<number, number>;
  searchQuery: string;
  selectedSlots: string[];
  minLevel: number | '';
  maxLevel: number | '';
  minCoeff: number | '';
  maxCoeff: number | '';
  selectedStatFilterIds: string[];
  dateFilter: DateFilterOption;
  sortBy: SortOption;
  isUserJobsEnabled: boolean;
  canCraftOrMage: (item: CraftableItem) => boolean;
  selectedBycMethods: Record<number, 'direct' | 'fragments' | 'map'>;
}): ProcessedCatalogItem[] {
  const {
    crushableItems, marketPrices, savedCoefficients, savedTimestamps, savedManualEdits,
    searchQuery, selectedSlots, minLevel, maxLevel, minCoeff, maxCoeff,
    selectedStatFilterIds, dateFilter, sortBy, isUserJobsEnabled, canCraftOrMage, selectedBycMethods,
  } = params;

  const now = Date.now();
  const allStatMap = new Map(ALL_STAT_FILTERS.map((s) => [s.id, s]));
  const targetFilterRuneId =
    selectedStatFilterIds.length === 1 ? allStatMap.get(selectedStatFilterIds[0])?.runeId : null;

  const candidates = crushableItems.filter((item) => {
    if (isPetItem(item)) return false;
    if (isUserJobsEnabled && !canCraftOrMage(item)) return false;

    const level = item.level || 1;
    const typeId = item.typeId || item.type?.id || 0;

    if (typeof minLevel === 'number' && level < minLevel) return false;
    if (typeof maxLevel === 'number' && level > maxLevel) return false;

    const savedCoeff = savedCoefficients[item.id] ?? 100;
    if (typeof minCoeff === 'number' && savedCoeff < minCoeff) return false;
    if (typeof maxCoeff === 'number' && savedCoeff > maxCoeff) return false;

    const hasCustomCoeff = savedCoefficients[item.id] !== undefined;
    const coeffTimestamp = savedTimestamps[item.id] ?? null;

    if (dateFilter === 'custom_only' && !hasCustomCoeff) return false;
    if (dateFilter === 'default_only' && hasCustomCoeff) return false;
    if (dateFilter === 'today' && (!coeffTimestamp || now - coeffTimestamp > 24 * 60 * 60 * 1000)) return false;
    if (dateFilter === '3days' && (!coeffTimestamp || now - coeffTimestamp > 3 * 24 * 60 * 60 * 1000)) return false;
    if (dateFilter === 'week' && (!coeffTimestamp || now - coeffTimestamp > 7 * 24 * 60 * 60 * 1000)) return false;
    if (dateFilter === 'month' && (!coeffTimestamp || now - coeffTimestamp > 30 * 24 * 60 * 60 * 1000)) return false;

    if (selectedSlots.length > 0) {
      let matchesSlot = false;
      for (const slotId of selectedSlots) {
        if (slotId === 'arma') {
          if (
            item.jobId === 11 ||
            item.jobId === 13 ||
            [2, 3, 4, 5, 6, 7, 8, 19, 20, 21, 22, 212, 271].includes(typeId)
          ) {
            matchesSlot = true;
            break;
          }
        }
        const slotDef = EQUIPMENT_SLOTS.find((s) => s.id === slotId);
        if (slotDef) {
          if (slotDef.jobId && item.jobId === slotDef.jobId) {
            matchesSlot = true;
            break;
          }
          if (slotDef.typeIds.includes(typeId)) {
            matchesSlot = true;
            break;
          }
        }
      }
      if (!matchesSlot) return false;
    }

    if (searchQuery.trim().length > 0) {
      if (!matchesSearchQuery([getItemName(item), getItemTypeName(item), item.jobNameEs, item.id], searchQuery)) {
        return false;
      }
    }

    if (selectedStatFilterIds.length > 0) {
      const effs = item.possibleEffects || item.effects || [];
      for (const statId of selectedStatFilterIds) {
        const statDef = allStatMap.get(statId);
        if (!statDef?.textKey) continue;
        const matchesText = effs.some((eff) => {
          const formatted = (eff.formatted || eff.characteristicName || '').toLowerCase();
          if (statDef.textKey === 'trampa') return formatted.includes('trampa');
          if (statDef.textKey === 'pot_trampa') {
            return formatted.includes('trampa') && (formatted.includes('potencia') || formatted.includes('%'));
          }
          if (statDef.textKey === 'reenvio') {
            return formatted.includes('reenvío') || formatted.includes('reenvio') || formatted.includes('renvoi');
          }
          return false;
        });
        if (!matchesText) return false;
      }
    }

    return true;
  });

  const results: ProcessedCatalogItem[] = candidates.map((item) => {
    const singleCraftCost = computeItemCraftCost(item, marketPrices, selectedBycMethods);
    const savedCoeff = savedCoefficients[item.id] ?? 100;
    const coeffTimestamp = savedTimestamps[item.id] ?? null;

    const sim = calculateItemCrushing(item, savedCoeff, null, marketPrices, singleCraftCost, 'avg', {});
    const bestStrat = sim.bestFocusOption;
    const bestStratProfit = bestStrat ? bestStrat.netProfit : sim.normalNetProfit;
    const bestStratValue = bestStrat ? bestStrat.totalKamasValue : sim.normalTotalKamasValue;
    const bestStratRoi = bestStrat ? bestStrat.roiPercent : sim.normalRoiPercent;
    const bestStratIsNormal = bestStrat ? Boolean(bestStrat.isNormal) : true;
    const bestStratRune = bestStrat && !bestStrat.isNormal ? bestStrat.rune : null;

    const targetRuneYield = targetFilterRuneId
      ? sim.statYields.find((st) => st.rune.id === targetFilterRuneId) || null
      : null;

    return {
      item,
      level: item.level || 1,
      typeId: item.typeId || item.type?.id || 0,
      jobId: item.jobId,
      jobNameEs: item.jobNameEs,
      singleCraftCost,
      savedCoeff,
      coeffTimestamp,
      isManualEdit: Boolean(savedManualEdits[item.id]),
      hasCustomCoeff: savedCoefficients[item.id] !== undefined,
      sim,
      normalProfit: sim.normalNetProfit,
      normalValue: sim.normalTotalKamasValue,
      normalRoi: sim.normalRoiPercent,
      bestFocusProfit: bestStratProfit,
      bestFocusValue: bestStratValue,
      bestFocusRoi: bestStratRoi,
      bestFocusRune: bestStratRune,
      bestStratIsNormal,
      maxProfit: bestStratProfit,
      maxKamasValue: bestStratValue,
      maxRoi: bestStratRoi,
      breakEvenCoeff: sim.breakEvenCoefficient,
      targetRuneYield,
      runeSpecificRunes: targetRuneYield ? targetRuneYield.normalRunesPerItem : 0,
      runeSpecificKamas: targetRuneYield ? targetRuneYield.normalKamasValue : 0,
    };
  });

  const filtered =
    selectedStatFilterIds.length > 0
      ? results.filter((entry) => {
          for (const statId of selectedStatFilterIds) {
            const statDef = allStatMap.get(statId);
            if (!statDef?.runeId) continue;
            if (!entry.sim.statYields.some((st) => st.rune.id === statDef.runeId)) return false;
          }
          return true;
        })
      : results;

  return filtered.sort((a, b) => {
    if (sortBy === 'profit_desc') return b.maxProfit - a.maxProfit;
    if (sortBy === 'coeff_desc') return b.savedCoeff - a.savedCoeff;
    if (sortBy === 'roi_desc') return b.maxRoi - a.maxRoi;
    if (sortBy === 'breakeven_asc') return a.breakEvenCoeff - b.breakEvenCoeff;
    if (sortBy === 'cost_asc') return a.singleCraftCost - b.singleCraftCost;
    if (sortBy === 'level_desc') return b.level - a.level;
    if (sortBy === 'date_desc') return (b.coeffTimestamp || 0) - (a.coeffTimestamp || 0);
    return 0;
  });
}
