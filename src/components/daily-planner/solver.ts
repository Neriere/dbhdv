import { getItemName } from '../../services/dofusDbService';
import { MarketChannel, PlannedCraftItem } from './types';
import { calculateItemSlots, calculateBatchBreakdown } from './utils';
import { CandidateItem } from './candidatePool';

export { evaluateCandidatePool } from './candidatePool';
export type { CandidateItem, CandidatePoolParams } from './candidatePool';

export interface SolvePlannedCraftsParams {
  effectiveBudget: number;
  budget: number;
  candidatePool: CandidateItem[];
  marketChannel: MarketChannel;
  maxEquipSlots: number;
  maxConsumableSlots: number;
  maxResourceSlots: number;
  postedSummary: {
    equipSlots: number;
    consumableSlots: number;
    resourceSlots: number;
  };
  manualUnitsOverride: Record<number, number>;
  targetDays: number;
  maxBudgetShare: number;
  maxMarketShare: number;
}

export function solvePlannedCrafts(params: SolvePlannedCraftsParams): PlannedCraftItem[] {
  const {
    effectiveBudget,
    budget,
    candidatePool,
    marketChannel,
    maxEquipSlots,
    maxConsumableSlots,
    maxResourceSlots,
    postedSummary,
    manualUnitsOverride,
    targetDays,
    maxBudgetShare,
    maxMarketShare,
  } = params;

  if (effectiveBudget <= 0 || candidatePool.length === 0) return [];

  let remainingBudget = effectiveBudget;
  const isMulti = marketChannel === 'multichannel' || marketChannel === 'hybrid';
  let remainingEquipSlots =
    isMulti || marketChannel === 'equipment'
      ? Math.max(0, maxEquipSlots - postedSummary.equipSlots)
      : 0;
  let remainingConsumableSlots =
    isMulti || marketChannel === 'consumables'
      ? Math.max(0, maxConsumableSlots - postedSummary.consumableSlots)
      : 0;
  let remainingResourceSlots =
    isMulti || marketChannel === 'resources'
      ? Math.max(0, maxResourceSlots - postedSummary.resourceSlots)
      : 0;
  const plan: PlannedCraftItem[] = [];

  for (const cand of candidatePool) {
    if (remainingBudget < cand.craftCostUnit) continue;

    if (cand.category === 'equipment' && remainingEquipSlots <= 0) continue;
    if (cand.category === 'consumables' && remainingConsumableSlots <= 0) continue;
    if (cand.category === 'resources' && remainingResourceSlots <= 0) continue;

    const manualQty = manualUnitsOverride[cand.item.id];
    if (manualQty !== undefined) {
      let units = Math.max(0, manualQty);
      if (units * cand.craftCostUnit > remainingBudget) {
        units = Math.floor(remainingBudget / cand.craftCostUnit);
      }
      if (units > 0) {
        const cost = units * cand.craftCostUnit;
        const slots = calculateItemSlots(cand.isStackable, units);
        const maxAvail =
          cand.category === 'equipment'
            ? remainingEquipSlots
            : cand.category === 'consumables'
              ? remainingConsumableSlots
              : remainingResourceSlots;

        if (cost <= remainingBudget && slots <= maxAvail) {
          remainingBudget -= cost;
          if (cand.category === 'equipment') remainingEquipSlots -= slots;
          else if (cand.category === 'consumables') remainingConsumableSlots -= slots;
          else remainingResourceSlots -= slots;

          const dailyRev =
            cand.avgDailySales > 0
              ? Math.min(units, cand.avgDailySales) * (cand.salePriceUnit - cand.saleTaxUnit)
              : 0;
          const itemPaybackDays = cost > 0 && dailyRev > 0 ? cost / dailyRev : null;
          const itemPaybackHours =
            itemPaybackDays !== null ? Math.round(itemPaybackDays * 24) : null;

          plan.push({
            item: cand.item,
            jobName: cand.jobName,
            jobId: cand.jobId,
            userJobLevel: cand.userJobLevel,
            canCraft: cand.canCraftItem,
            marketCategory: cand.category,
            isStackable: cand.isStackable,
            craftCostUnit: cand.craftCostUnit,
            salePriceUnit: cand.salePriceUnit,
            saleTaxUnit: cand.saleTaxUnit,
            netProfitUnit: cand.netProfitUnit,
            roiPercent: cand.roiPercent,
            avgDailySales: cand.avgDailySales,
            sales24h: cand.sales24h,
            sales7d: cand.sales7d,
            sales30d: cand.sales30d,
            turnoverRating: cand.turnoverRating,
            turnoverLabel: cand.turnoverLabel,
            hasSalesData: cand.hasSalesData,
            recommendedUnits: units,
            totalCraftCost: cost,
            totalNetProfit: units * cand.netProfitUnit,
            estimatedSlots: slots,
            batchBreakdown: cand.isStackable ? calculateBatchBreakdown(units) : undefined,
            paybackDays: itemPaybackDays,
            paybackHours: itemPaybackHours,
            isOutlierPrice: cand.isOutlierPrice,
            outlierRatio: cand.outlierRatio,
            referenceMedian: cand.referenceMedian,
            originalSalePriceUnit: cand.rawSalePrice,
            canCrush: cand.canCrush,
          });
        }
      }
      continue;
    }

    let maxMarketUnits = 0;
    if (cand.avgDailySales > 0) {
      const totalHorizonAbsorption = cand.avgDailySales * targetDays;
      if (totalHorizonAbsorption < 0.5) continue;

      if (cand.avgDailySales <= 10) {
        maxMarketUnits = cand.avgDailySales >= 5 && targetDays >= 1.0 ? 2 : 1;
      } else {
        const marketShareUnits = Math.round(totalHorizonAbsorption * maxMarketShare);
        maxMarketUnits = Math.max(2, marketShareUnits);
      }

      maxMarketUnits = Math.min(maxMarketUnits, Math.max(1, Math.round(totalHorizonAbsorption)));
    } else {
      maxMarketUnits = cand.isStackable ? 50 : 1;
    }

    const maxBudgetCap = budget * maxBudgetShare;
    const maxBudgetUnits = Math.floor(
      Math.min(maxBudgetCap, remainingBudget) / cand.craftCostUnit,
    );
    if (maxBudgetUnits <= 0) continue;

    const maxAffordableUnits = Math.floor(remainingBudget / cand.craftCostUnit);
    if (maxAffordableUnits <= 0) continue;

    let targetUnits = Math.min(maxMarketUnits, maxBudgetUnits, maxAffordableUnits);

    if (cand.category === 'equipment') {
      targetUnits = Math.min(targetUnits, remainingEquipSlots);
    } else {
      const availableSlots =
        cand.category === 'consumables' ? remainingConsumableSlots : remainingResourceSlots;
      let slotsNeeded = calculateItemSlots(cand.isStackable, targetUnits);
      while (slotsNeeded > availableSlots && targetUnits > 0) {
        if (targetUnits > 100) targetUnits -= 100;
        else if (targetUnits > 10) targetUnits -= 10;
        else targetUnits -= 1;
        slotsNeeded = calculateItemSlots(cand.isStackable, targetUnits);
      }
    }

    if (targetUnits > 0) {
      const cost = targetUnits * cand.craftCostUnit;
      const slots = calculateItemSlots(cand.isStackable, targetUnits);
      const batchBreakdown = cand.isStackable ? calculateBatchBreakdown(targetUnits) : undefined;

      remainingBudget -= cost;
      if (cand.category === 'equipment') remainingEquipSlots -= slots;
      else if (cand.category === 'consumables') remainingConsumableSlots -= slots;
      else remainingResourceSlots -= slots;

      const dailyRev =
        cand.avgDailySales > 0
          ? Math.min(targetUnits, cand.avgDailySales) * (cand.salePriceUnit - cand.saleTaxUnit)
          : 0;
      const itemPaybackDays = cost > 0 && dailyRev > 0 ? cost / dailyRev : null;
      const itemPaybackHours =
        itemPaybackDays !== null ? Math.round(itemPaybackDays * 24) : null;

      plan.push({
        item: cand.item,
        jobName: cand.jobName,
        jobId: cand.jobId,
        userJobLevel: cand.userJobLevel,
        canCraft: cand.canCraftItem,
        marketCategory: cand.category,
        isStackable: cand.isStackable,
        craftCostUnit: cand.craftCostUnit,
        salePriceUnit: cand.salePriceUnit,
        saleTaxUnit: cand.saleTaxUnit,
        netProfitUnit: cand.netProfitUnit,
        roiPercent: cand.roiPercent,
        avgDailySales: cand.avgDailySales,
        sales24h: cand.sales24h,
        sales7d: cand.sales7d,
        sales30d: cand.sales30d,
        turnoverRating: cand.turnoverRating,
        turnoverLabel: cand.turnoverLabel,
        hasSalesData: cand.hasSalesData,
        recommendedUnits: targetUnits,
        totalCraftCost: cost,
        totalNetProfit: targetUnits * cand.netProfitUnit,
        estimatedSlots: slots,
        batchBreakdown,
        paybackDays: itemPaybackDays,
        paybackHours: itemPaybackHours,
        isOutlierPrice: cand.isOutlierPrice,
        outlierRatio: cand.outlierRatio,
        referenceMedian: cand.referenceMedian,
        originalSalePriceUnit: cand.rawSalePrice,
        canCrush: cand.canCrush,
      });
    }
  }

  return plan;
}

export interface MaterialDetail {
  id: number;
  name: string;
  totalQty: number;
  unitPrice: number;
  totalCost: number;
  recipesUsing: number;
  inBankQty: number;
  coveredByBankQty: number;
  neededToBuyQty: number;
  bankSavingsCost: number;
}

export interface MaterialsSummaryResult {
  list: MaterialDetail[];
  totalIngredientsCount: number;
  grandTotalCost: number;
  totalBankSavings: number;
  effectiveCostAfterBank: number;
  bottlenecks: MaterialDetail[];
}

export function calculateMaterialsSummary(
  plannedCrafts: PlannedCraftItem[],
  marketPrices: Record<number, number>,
  useBankResources: boolean,
  bankQtyMap: Record<number, number>,
): MaterialsSummaryResult | null {
  if (plannedCrafts.length === 0) return null;

  const map = new Map<number, MaterialDetail>();
  let grandTotalCost = 0;
  let totalBankSavings = 0;

  for (const craft of plannedCrafts) {
    if (!craft.item.recipeData?.ingredientIds) continue;
    const { ingredientIds, quantities } = craft.item.recipeData;

    ingredientIds.forEach((ingId, idx) => {
      const qtyPerCraft = quantities[idx] || 1;
      const totalQtyForCraft = qtyPerCraft * craft.recommendedUnits;
      const price = marketPrices[ingId] || 0;
      const cost = price * totalQtyForCraft;
      grandTotalCost += cost;

      const existing = map.get(ingId);
      if (existing) {
        existing.totalQty += totalQtyForCraft;
        existing.totalCost += cost;
        existing.recipesUsing += 1;
      } else {
        const name = getItemName({ id: ingId }) || `Recurso #${ingId}`;
        const inBankQty = useBankResources ? bankQtyMap[ingId] || 0 : 0;
        map.set(ingId, {
          id: ingId,
          name,
          totalQty: totalQtyForCraft,
          unitPrice: price,
          totalCost: cost,
          recipesUsing: 1,
          inBankQty,
          coveredByBankQty: 0,
          neededToBuyQty: totalQtyForCraft,
          bankSavingsCost: 0,
        });
      }
    });
  }

  map.forEach((item) => {
    if (useBankResources && item.inBankQty > 0) {
      item.coveredByBankQty = Math.min(item.inBankQty, item.totalQty);
      item.neededToBuyQty = Math.max(0, item.totalQty - item.coveredByBankQty);
      item.bankSavingsCost = item.coveredByBankQty * item.unitPrice;
      totalBankSavings += item.bankSavingsCost;
    } else {
      item.coveredByBankQty = 0;
      item.neededToBuyQty = item.totalQty;
      item.bankSavingsCost = 0;
    }
  });

  const list = Array.from(map.values()).sort((a, b) => b.totalCost - a.totalCost);
  const bottlenecks = list.filter(
    (m) => grandTotalCost > 0 && m.totalCost / grandTotalCost >= 0.2,
  );

  return {
    list,
    totalIngredientsCount: list.length,
    grandTotalCost,
    totalBankSavings,
    effectiveCostAfterBank: Math.max(0, grandTotalCost - totalBankSavings),
    bottlenecks,
  };
}
