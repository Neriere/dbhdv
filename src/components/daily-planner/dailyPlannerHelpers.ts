import { getItemName } from '../../services/dofusDbService';
import { PlannedCraftItem, PostedCraftItem } from './types';
import { calculateItemSlots } from './utils';
import { MaterialsSummaryResult } from './solver';

export function computePostedSummary(postedCrafts: PostedCraftItem[]) {
  const totalCost = postedCrafts.reduce((acc, c) => acc + c.totalCraftCost, 0);
  const totalProfit = postedCrafts.reduce((acc, c) => acc + c.totalNetProfit, 0);
  const totalUnits = postedCrafts.reduce((acc, c) => acc + c.units, 0);
  const equipSlots = postedCrafts
    .filter((c) => c.marketCategory === 'equipment')
    .reduce((acc, c) => acc + c.estimatedSlots, 0);
  const consumableSlots = postedCrafts
    .filter((c) => c.marketCategory === 'consumables')
    .reduce((acc, c) => acc + c.estimatedSlots, 0);
  const resourceSlots = postedCrafts
    .filter((c) => c.marketCategory === 'resources')
    .reduce((acc, c) => acc + c.estimatedSlots, 0);
  const totalSlots = equipSlots + consumableSlots + resourceSlots;

  return {
    totalCost,
    totalProfit,
    totalUnits,
    equipSlots,
    consumableSlots,
    resourceSlots,
    totalSlots,
    count: postedCrafts.length,
  };
}

export function computePlannerSummary(
  plannedCrafts: PlannedCraftItem[],
  budget: number,
  postedSummary: ReturnType<typeof computePostedSummary>,
) {
  const totalCost = plannedCrafts.reduce((acc, curr) => acc + curr.totalCraftCost, 0);
  const totalProfit = plannedCrafts.reduce((acc, curr) => acc + curr.totalNetProfit, 0);
  const equipSlotsUsed = plannedCrafts
    .filter((c) => c.marketCategory === 'equipment')
    .reduce((acc, curr) => acc + curr.estimatedSlots, 0);
  const consumableSlotsUsed = plannedCrafts
    .filter((c) => c.marketCategory === 'consumables')
    .reduce((acc, curr) => acc + curr.estimatedSlots, 0);
  const resourceSlotsUsed = plannedCrafts
    .filter((c) => c.marketCategory === 'resources')
    .reduce((acc, curr) => acc + curr.estimatedSlots, 0);
  const totalSlots = equipSlotsUsed + consumableSlotsUsed + resourceSlotsUsed;
  const totalUnits = plannedCrafts.reduce((acc, curr) => acc + curr.recommendedUnits, 0);
  const grandTotalCost = totalCost + postedSummary.totalCost;
  const grandTotalProfit = totalProfit + postedSummary.totalProfit;
  const overallRoi = grandTotalCost > 0 ? (grandTotalProfit / grandTotalCost) * 100 : 0;
  const budgetUsedPercent = budget > 0 ? (grandTotalCost / budget) * 100 : 0;

  const dailyInflow = plannedCrafts.reduce((acc, c) => {
    if (c.avgDailySales > 0) {
      const unitsPerDay = Math.min(c.recommendedUnits, c.avgDailySales);
      return acc + unitsPerDay * (c.salePriceUnit - c.saleTaxUnit);
    }
    return acc;
  }, 0);

  const paybackDays = totalCost > 0 && dailyInflow > 0 ? totalCost / dailyInflow : null;
  const paybackHours = paybackDays !== null ? Math.round(paybackDays * 24) : null;

  return {
    totalCost,
    totalProfit,
    equipSlotsUsed,
    consumableSlotsUsed,
    resourceSlotsUsed,
    totalSlots,
    totalUnits,
    recipeCount: plannedCrafts.length,
    overallRoi,
    budgetUsedPercent,
    remainingBudget: Math.max(0, budget - grandTotalCost),
    dailyInflow,
    paybackDays,
    paybackHours,
  };
}

export function formatMaterialsClipboardText(
  plannedCrafts: PlannedCraftItem[],
  summary: ReturnType<typeof computePlannerSummary>,
  materialsSummary: MaterialsSummaryResult,
  useBankResources: boolean,
): string {
  const lines = [
    `LISTA DE COMPRAS - PLAN DE PRODUCCION DOFUS (${plannedCrafts.length} recetas, ${summary.totalUnits} unidades)`,
    `Presupuesto total: ${summary.totalCost.toLocaleString('es-ES')} K | Ganancia neta: +${summary.totalProfit.toLocaleString('es-ES')} K (+${summary.overallRoi.toFixed(0)}% ROI)`,
    ...(useBankResources && materialsSummary.totalBankSavings > 0
      ? [
          `Ahorro Banco: -${materialsSummary.totalBankSavings.toLocaleString('es-ES')} K | A comprar en HDV: ~${materialsSummary.effectiveCostAfterBank.toLocaleString('es-ES')} K`,
        ]
      : []),
    '',
    '--- MATERIALES NECESARIOS ---',
    ...materialsSummary.list.map((m) => {
      const share =
        materialsSummary.grandTotalCost > 0
          ? ((m.totalCost / materialsSummary.grandTotalCost) * 100).toFixed(0)
          : '0';
      const bankInfo =
        useBankResources && m.coveredByBankQty > 0
          ? ` [Faltan: ${m.neededToBuyQty.toLocaleString('es-ES')}u, Banco: ${m.coveredByBankQty.toLocaleString('es-ES')}u]`
          : '';
      return `• ${m.totalQty.toLocaleString('es-ES')}x ${m.name} (~${m.totalCost.toLocaleString('es-ES')} K, ${share}%)${bankInfo}`;
    }),
    '',
    'Copiado desde DBHDV',
  ];
  return lines.join('\n');
}

export function preparePostedCraftEntry(params: {
  craft: PlannedCraftItem;
  manualQty?: number;
  useBankResources: boolean;
  bankQtyMap: Record<number, number>;
  marketPrices: Record<number, number>;
}): {
  newPosted: PostedCraftItem;
  itemName: string;
  units: number;
  deductedBankMaterials: Record<number, number>;
  totalItemsDeducted: number;
  bankKamasSaved: number;
  kamasSpent: number;
} {
  const { craft, manualQty, useBankResources, bankQtyMap, marketPrices } = params;
  const units = manualQty !== undefined ? Math.max(1, manualQty) : craft.recommendedUnits;
  const cost = units * craft.craftCostUnit;
  const profit = units * craft.netProfitUnit;
  const slots = calculateItemSlots(craft.isStackable, units);
  const itemName = getItemName(craft.item);

  const deductedBankMaterials: Record<number, number> = {};
  let totalItemsDeducted = 0;
  let bankKamasSaved = 0;

  if (useBankResources && craft.item.recipeData?.ingredientIds) {
    craft.item.recipeData.ingredientIds.forEach((ingId, idx) => {
      const qtyPerCraft = craft.item.recipeData!.quantities[idx] || 1;
      const totalNeeded = qtyPerCraft * units;
      const availableInBank = bankQtyMap[ingId] || 0;
      const toDeduct = Math.min(availableInBank, totalNeeded);
      if (toDeduct > 0) {
        deductedBankMaterials[ingId] = toDeduct;
        totalItemsDeducted += toDeduct;
        bankKamasSaved += toDeduct * (marketPrices[ingId] || 0);
      }
    });
  }

  const kamasSpent = Math.max(0, cost - bankKamasSaved);

  const newPosted: PostedCraftItem = {
    itemId: craft.item.id,
    item: craft.item,
    jobName: craft.jobName,
    jobId: craft.jobId,
    userJobLevel: craft.userJobLevel,
    marketCategory: craft.marketCategory,
    isStackable: craft.isStackable,
    units,
    craftCostUnit: craft.craftCostUnit,
    totalCraftCost: cost,
    spentKamas: kamasSpent,
    salePriceUnit: craft.salePriceUnit,
    saleTaxUnit: craft.saleTaxUnit,
    netProfitUnit: craft.netProfitUnit,
    totalNetProfit: profit,
    roiPercent: craft.roiPercent,
    estimatedSlots: slots,
    postedAt: Date.now(),
    deductedBankMaterials:
      Object.keys(deductedBankMaterials).length > 0 ? deductedBankMaterials : undefined,
  };

  return {
    newPosted,
    itemName,
    units,
    deductedBankMaterials,
    totalItemsDeducted,
    bankKamasSaved,
    kamasSpent,
  };
}
