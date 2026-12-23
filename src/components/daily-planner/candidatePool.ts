import { PresetCraftableItem } from '../../data/presetCraftableItems';
import { DOFUS_JOBS, isCrushableJob } from '../../data/dofusJobs';
import { USER_JOBS_DEFINITIONS } from '../../services/userJobsService';
import { analyzeSalesVolume, SalesVolumeMap } from '../../services/salesVolumeService';
import { OptimizationMode, MarketChannel, MarketCategory } from './types';
import { getItemMarketCategory } from './utils';

export interface CandidateItem {
  item: PresetCraftableItem;
  jobName: string;
  jobId: number;
  userJobLevel: number;
  canCraftItem: boolean;
  category: MarketCategory;
  isStackable: boolean;
  craftCostUnit: number;
  rawSalePrice: number;
  salePriceUnit: number;
  saleTaxUnit: number;
  netProfitUnit: number;
  roiPercent: number;
  avgDailySales: number;
  sales24h?: number;
  sales7d?: number;
  sales30d?: number;
  turnoverRating: 'alta' | 'media' | 'baja' | null;
  turnoverLabel: string | null;
  hasSalesData: boolean;
  score: number;
  canCrush: boolean;
  paybackDays: number | null;
  paybackHours: number | null;
  isOutlierPrice: boolean;
  outlierRatio: number;
  referenceMedian: number | null;
}

export interface CandidatePoolParams {
  allCraftableItems: PresetCraftableItem[];
  excludedItemIds: Set<number>;
  postedItemIds: Set<number>;
  marketChannel: MarketChannel;
  selectedJobFilter: number | 'all';
  userJobSettings: { jobs: Record<number, number> };
  canCraft: (item: PresetCraftableItem) => boolean;
  onlyMyJobs: boolean;
  marketPrices: Record<number, number>;
  budget: number;
  maxBudgetShare: number;
  salesVolumeMap: SalesVolumeMap;
  requireSalesHistory: boolean;
  recentSalesOnly: boolean;
  minDailySales: number;
  filterOutliers: boolean;
  minRoiFilter: number;
  optimizationMode: OptimizationMode;
}

export function evaluateCandidatePool(params: CandidatePoolParams): CandidateItem[] {
  const {
    allCraftableItems,
    excludedItemIds,
    postedItemIds,
    marketChannel,
    selectedJobFilter,
    userJobSettings,
    canCraft,
    onlyMyJobs,
    marketPrices,
    budget,
    maxBudgetShare,
    salesVolumeMap,
    requireSalesHistory,
    recentSalesOnly,
    minDailySales,
    filterOutliers,
    minRoiFilter,
    optimizationMode,
  } = params;

  const candidates: CandidateItem[] = [];

  for (const item of allCraftableItems) {
    if (excludedItemIds.has(item.id)) continue;
    if (postedItemIds.has(item.id)) continue;
    if (!item.recipeData?.ingredientIds || item.recipeData.ingredientIds.length === 0) continue;

    const category = getItemMarketCategory(item);
    if (!category) continue;
    const isStackable = category !== 'equipment';

    if (marketChannel === 'equipment' && category !== 'equipment') continue;
    if (marketChannel === 'consumables' && category !== 'consumables') continue;
    if (marketChannel === 'resources' && category !== 'resources') continue;

    if (selectedJobFilter !== 'all' && item.jobId !== selectedJobFilter) continue;

    const userJobDef = USER_JOBS_DEFINITIONS.find((j) => j.id === item.jobId);
    const userLevel = item.jobId ? (userJobSettings.jobs[item.jobId] ?? 1) : 200;
    const canCraftItem = canCraft(item);

    if (onlyMyJobs && !canCraftItem) continue;

    const allPriced = item.recipeData.ingredientIds.every(
      (ingId) => (marketPrices[ingId] || 0) > 0,
    );
    if (!allPriced) continue;

    let craftCostUnit = 0;
    item.recipeData.ingredientIds.forEach((ingId, idx) => {
      const qty = item.recipeData.quantities[idx] || 1;
      const ingPrice = marketPrices[ingId] || 0;
      craftCostUnit += ingPrice * qty;
    });

    if (craftCostUnit <= 0 || craftCostUnit > budget) continue;

    if (maxBudgetShare < 1.0 && craftCostUnit > budget * maxBudgetShare) {
      continue;
    }

    const rawSalePrice = marketPrices[item.id] || 0;
    if (rawSalePrice <= 0) continue;

    const vol = salesVolumeMap[item.id];
    const salesAnalysis = analyzeSalesVolume(rawSalePrice, vol);

    if (requireSalesHistory) {
      if (!salesAnalysis.hasData || salesAnalysis.avgDailySales <= 0) {
        continue;
      }
      if (recentSalesOnly && !salesAnalysis.hasRecentSales) {
        continue;
      }
    }

    if (minDailySales > 0 && salesAnalysis.avgDailySales < minDailySales) {
      continue;
    }

    const median7d = vol?.median7d;
    const median30d = vol?.median30d;
    const suggestedPrice = vol?.suggestedPrice;
    const referenceMedian =
      median7d && median7d > 0
        ? median7d
        : median30d && median30d > 0
          ? median30d
          : suggestedPrice && suggestedPrice > 0
            ? suggestedPrice
            : null;

    let isOutlierPrice = false;
    let outlierRatio = 1;
    let effectiveSalePrice = rawSalePrice;

    if (referenceMedian && referenceMedian > 0) {
      outlierRatio = rawSalePrice / referenceMedian;
      if (outlierRatio > 1.45) {
        isOutlierPrice = true;
        if (filterOutliers) {
          effectiveSalePrice = Math.round(referenceMedian);
        }
      }
    }

    const saleTaxUnit = Math.ceil(effectiveSalePrice * 0.02);
    const netProfitUnit = effectiveSalePrice - saleTaxUnit - craftCostUnit;
    if (netProfitUnit <= 0) continue;

    const roiPercent = (netProfitUnit / craftCostUnit) * 100;
    if (roiPercent < minRoiFilter) continue;

    const jobMeta = DOFUS_JOBS.find((j) => j.id === item.jobId);
    const jobName = jobMeta?.nameEs || userJobDef?.nameEs || 'Oficio';
    const canCrush =
      isCrushableJob(item.jobId) &&
      Array.isArray(item.possibleEffects) &&
      item.possibleEffects.length > 0;

    const hasVerifiedSales = salesAnalysis.hasData && salesAnalysis.avgDailySales > 0;
    const dailySpeed = hasVerifiedSales ? salesAnalysis.avgDailySales : 0.05;
    const dailyRevenue = dailySpeed * (effectiveSalePrice - saleTaxUnit);
    const paybackDays =
      dailyRevenue > 0 && craftCostUnit > 0 ? craftCostUnit / dailyRevenue : null;
    const paybackHours = paybackDays !== null ? Math.round(paybackDays * 24) : null;

    let score = 0;

    if (optimizationMode === 'balanced') {
      score = netProfitUnit * Math.log10(dailySpeed * 10 + 1) * (1 + roiPercent / 200);
    } else if (optimizationMode === 'fast_cashflow') {
      const dailyRecoveryRate = paybackDays ? 1 / Math.max(0.1, paybackDays) : 0.1;
      score = netProfitUnit * dailyRecoveryRate * (1 + roiPercent / 100);
    } else if (optimizationMode === 'max_profit') {
      score = netProfitUnit;
    } else {
      score = roiPercent;
    }

    if (!hasVerifiedSales) {
      score *= 0.15;
    }

    candidates.push({
      item,
      jobName,
      jobId: item.jobId || 0,
      userJobLevel: userLevel,
      canCraftItem,
      category,
      isStackable,
      craftCostUnit,
      rawSalePrice,
      salePriceUnit: effectiveSalePrice,
      saleTaxUnit,
      netProfitUnit,
      roiPercent,
      avgDailySales: salesAnalysis.avgDailySales,
      sales24h: salesAnalysis.sales24h,
      sales7d: salesAnalysis.sales7d,
      sales30d: salesAnalysis.sales30d,
      turnoverRating: salesAnalysis.turnoverRating,
      turnoverLabel: salesAnalysis.turnoverLabel,
      hasSalesData: salesAnalysis.hasData,
      score,
      canCrush,
      paybackDays,
      paybackHours,
      isOutlierPrice,
      outlierRatio,
      referenceMedian,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}
