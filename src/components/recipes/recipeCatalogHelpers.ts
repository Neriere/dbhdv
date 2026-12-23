import { MarketPriceMap } from '../../types';
import { DEFAULT_INGREDIENT_PRICES, PresetCraftableItem } from '../../data/presetCraftableItems';
import { getItemName, getItemTypeName } from '../../services/dofusDbService';
import { analyzeSalesVolume, ItemSalesVolume } from '../../services/salesVolumeService';
import { matchesSearchQuery } from '../../utils/searchUtils';
import { isBycResource, getOptimizedIngredientCost } from '../../services/bycCostService';
import { ItemMetrics } from './types';

export function mergeMarketPricesWithQuotations(
  basePrices: MarketPriceMap,
  salesVolumeMap: Record<number, ItemSalesVolume>,
): MarketPriceMap {
  const merged = { ...DEFAULT_INGREDIENT_PRICES, ...basePrices };
  if (salesVolumeMap) {
    for (const [idStr, vol] of Object.entries(salesVolumeMap)) {
      const id = Number(idStr);
      if (id > 0 && (!merged[id] || merged[id] <= 0) && vol?.suggestedPrice && vol.suggestedPrice >= 1) {
        merged[id] = Math.round(vol.suggestedPrice);
      }
    }
  }
  return merged;
}

export function mergePriceUpdatedAtWithQuotations(
  priceUpdatedAt: Record<number, number>,
  basePrices: MarketPriceMap,
  salesVolumeMap: Record<number, ItemSalesVolume>,
): Record<number, number> {
  const merged = { ...priceUpdatedAt };
  if (salesVolumeMap) {
    for (const [idStr, vol] of Object.entries(salesVolumeMap)) {
      const id = Number(idStr);
      if (id > 0 && (!basePrices[id] || basePrices[id] <= 0) && vol?.suggestedPrice && vol.suggestedPrice >= 1) {
        merged[id] = vol.updatedAt || Date.now();
      }
    }
  }
  return merged;
}

export function computeRecipeMetricsMap(
  allCraftableItems: PresetCraftableItem[],
  marketPrices: MarketPriceMap,
  selectedBycMethods: Record<number, 'direct' | 'fragments' | 'map'>,
  salesVolumeMap: Record<number, ItemSalesVolume>,
): Map<number, ItemMetrics> {
  const map = new Map<number, ItemMetrics>();

  allCraftableItems.forEach((item) => {
    let directCost = 0;
    let missingIngredientsCount = 0;
    const ingIds = item.recipeData?.ingredientIds || [];
    const quantities = item.recipeData?.quantities || [];

    ingIds.forEach((ingId, idx) => {
      const qty = quantities[idx] || 1;
      let p = marketPrices[ingId] || 0;
      if (isBycResource(ingId)) {
        p = getOptimizedIngredientCost(ingId, marketPrices, selectedBycMethods[ingId]).cost;
      }
      if (p <= 0) missingIngredientsCount++;
      directCost += p * qty;
    });

    const sale = marketPrices[item.id] || 0;
    const tax = sale > 0 ? Math.ceil(sale * 0.02) : 0;
    const net = sale > 0 ? sale - tax - directCost : -directCost;
    const roi = directCost > 0 && sale > 0 ? (net / directCost) * 100 : 0;

    const vol = salesVolumeMap[item.id];
    const salesAnalysis = analyzeSalesVolume(sale, vol);
    const avgDaily = salesAnalysis.hasData ? salesAnalysis.avgDailySales : vol?.avgDailySales || 0;
    const expectedDailyFlow = net > 0 && avgDaily > 0 ? Math.round(net * avgDaily) : 0;

    map.set(item.id, {
      cost: directCost,
      salePrice: sale,
      netProfit: net,
      roi,
      missingIngredientsCount,
      hasFullIngredientPrices: missingIngredientsCount === 0 && ingIds.length > 0,
      avgDailySales: avgDaily,
      hasSalesData: salesAnalysis.hasData,
      expectedDailyFlow,
      daysToSell: salesAnalysis.daysToSell,
      turnoverRating: salesAnalysis.turnoverRating,
      turnoverLabel: salesAnalysis.turnoverLabel,
    });
  });

  return map;
}

export function filterAndSortRecipes(params: {
  allCraftableItems: PresetCraftableItem[];
  selectedJobId: number | 'all';
  isUserJobsEnabled: boolean;
  canUserCraft: (item: PresetCraftableItem) => boolean;
  minLevel: number | '';
  maxLevel: number | '';
  searchTerm: string;
  itemMetricsMap: Map<number, ItemMetrics>;
  quotationFilter: 'all' | 'quoted' | 'unquoted';
  onlyProfitable: boolean;
  minProfitKamas: number | '';
  minRoi: number | '';
  maxCraftCost: number | '';
  onlyFullyPricedIngredients: boolean;
  onlyWithSalesData: boolean;
  minDailySales: number | '';
  sortBy: string;
}): PresetCraftableItem[] {
  const {
    allCraftableItems, selectedJobId, isUserJobsEnabled, canUserCraft,
    minLevel, maxLevel, searchTerm, itemMetricsMap, quotationFilter,
    onlyProfitable, minProfitKamas, minRoi, maxCraftCost,
    onlyFullyPricedIngredients, onlyWithSalesData, minDailySales, sortBy,
  } = params;

  const emptyMetric = {
    cost: 0, salePrice: 0, netProfit: 0, roi: 0, avgDailySales: 0, expectedDailyFlow: 0,
  };

  return allCraftableItems
    .filter((item) => {
      if (selectedJobId !== 'all' && item.jobId !== selectedJobId) return false;
      if (isUserJobsEnabled && !canUserCraft(item)) return false;

      const minL = minLevel !== '' ? minLevel : 1;
      const maxL = maxLevel !== '' ? maxLevel : 200;
      if (item.level < minL || item.level > maxL) return false;

      if (searchTerm.trim() !== '') {
        if (!matchesSearchQuery([getItemName(item), getItemTypeName(item)], searchTerm)) return false;
      }

      const metrics = itemMetricsMap.get(item.id);
      const hasSalePrice = Boolean(metrics && metrics.salePrice > 0);
      if (quotationFilter === 'quoted' && !hasSalePrice) return false;
      if (quotationFilter === 'unquoted' && hasSalePrice) return false;
      if (onlyProfitable && (!hasSalePrice || (metrics && metrics.netProfit <= 0))) return false;
      if (minProfitKamas !== '' && minProfitKamas > 0 && (!metrics || metrics.netProfit < minProfitKamas)) return false;
      if (minRoi !== '' && minRoi > 0 && (!metrics || metrics.roi < minRoi)) return false;
      if (maxCraftCost !== '' && maxCraftCost > 0 && (!metrics || metrics.cost > maxCraftCost)) return false;
      if (onlyFullyPricedIngredients && (!metrics || !metrics.hasFullIngredientPrices)) return false;
      if (onlyWithSalesData && (!metrics || !metrics.hasSalesData)) return false;
      if (
        minDailySales !== '' &&
        minDailySales > 0 &&
        (!metrics || !metrics.hasSalesData || metrics.avgDailySales < minDailySales)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const metA = itemMetricsMap.get(a.id) || emptyMetric;
      const metB = itemMetricsMap.get(b.id) || emptyMetric;

      if (sortBy === 'daily_flow_desc') {
        return metB.expectedDailyFlow !== metA.expectedDailyFlow
          ? metB.expectedDailyFlow - metA.expectedDailyFlow
          : metB.netProfit - metA.netProfit;
      }
      if (sortBy === 'sales_velocity_desc') {
        return metB.avgDailySales !== metA.avgDailySales
          ? metB.avgDailySales - metA.avgDailySales
          : metB.netProfit - metA.netProfit;
      }
      if (sortBy === 'profit_desc') return metB.netProfit - metA.netProfit;
      if (sortBy === 'roi_desc') return metB.roi - metA.roi;
      if (sortBy === 'cost_asc') return metA.cost - metB.cost;
      if (sortBy === 'cost_desc') return metB.cost - metA.cost;
      if (sortBy === 'price_desc') return metB.salePrice - metA.salePrice;
      if (sortBy === 'level_asc') return a.level - b.level;
      if (sortBy === 'level_desc') return b.level - a.level;
      if (sortBy === 'name') return getItemName(a).localeCompare(getItemName(b));
      return 0;
    });
}
