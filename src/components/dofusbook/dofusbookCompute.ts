import { DofusbookBuildAnalysis, ConsolidatedIngredient } from '../../types';
import { getItemById } from '../../services/dofusDbService';
import { DofusbookComputedData, ProcessedDofusbookItem } from './types';

export function applyItemPriceUpdateToAnalysis(
  prev: DofusbookBuildAnalysis,
  itemId: number,
  price: number,
): DofusbookBuildAnalysis {
  const updatedItems = prev.items.map((it) => {
    if (it.id === itemId) {
      const marketPrice = price;
      let cheaperOption = it.cheaperOption;
      let savings = 0;
      if (it.isCraftable && it.craftCost > 0 && marketPrice > 0) {
        if (it.craftCost < marketPrice) {
          cheaperOption = 'craft';
          savings = marketPrice - it.craftCost;
        } else if (marketPrice < it.craftCost) {
          cheaperOption = 'buy';
          savings = it.craftCost - marketPrice;
        } else {
          cheaperOption = 'equal';
        }
      }
      return { ...it, marketPrice, cheaperOption, savings };
    }

    const ingIdx = it.ingredientsBreakdown.findIndex((ing) => ing.id === itemId);
    if (ingIdx >= 0) {
      const updatedIngredients = it.ingredientsBreakdown.map((ing) =>
        ing.id === itemId
          ? { ...ing, unitPrice: price, totalPrice: ing.quantity * price }
          : ing,
      );
      const craftCost = updatedIngredients.reduce((sum, ing) => sum + ing.totalPrice, 0);
      let cheaperOption = it.cheaperOption;
      let savings = 0;
      if (it.isCraftable && craftCost > 0 && it.marketPrice > 0) {
        if (craftCost < it.marketPrice) {
          cheaperOption = 'craft';
          savings = it.marketPrice - craftCost;
        } else if (it.marketPrice < craftCost) {
          cheaperOption = 'buy';
          savings = craftCost - it.marketPrice;
        } else {
          cheaperOption = 'equal';
        }
      }
      return {
        ...it,
        ingredientsBreakdown: updatedIngredients,
        craftCost,
        cheaperOption,
        savings,
      };
    }

    return it;
  });

  return { ...prev, items: updatedItems };
}

export function computeDofusbookData(params: {
  analysis: DofusbookBuildAnalysis | null;
  ownedItemKeys: Record<string, boolean>;
  removedItemKeys: Record<string, boolean>;
  obtainedMaterialIds: Record<number, boolean>;
  excludeDofus: boolean;
  excludeTrophies: boolean;
}): DofusbookComputedData {
  const {
    analysis,
    ownedItemKeys,
    removedItemKeys,
    obtainedMaterialIds,
    excludeDofus,
    excludeTrophies,
  } = params;

  if (!analysis) {
    return {
      items: [],
      totals: {
        totalCraftCost: 0,
        totalMarketPrice: 0,
        totalOptimalCost: 0,
        totalSavings: 0,
        craftablePiecesCount: 0,
        excludedDofusCount: 0,
        excludedTrophiesCount: 0,
        totalPieces: 0,
      },
      consolidatedIngredients: [],
      neededIngredients: [],
      obtainedIngredients: [],
      totalAllMaterialsCost: 0,
      totalNeededMaterialsCost: 0,
      totalObtainedMaterialsCost: 0,
      materialsProgressPercent: 0,
      ownedCount: 0,
      removedCount: 0,
      neededCount: 0,
      activePiecesCount: 0,
      progressPercent: 0,
    };
  }

  let totalCraftCost = 0;
  let totalMarketPrice = 0;
  let totalOptimalCost = 0;
  let craftablePiecesCount = 0;
  let excludedDofusCount = 0;
  let excludedTrophiesCount = 0;
  let ownedCount = 0;
  let removedCount = 0;
  let neededCount = 0;

  const activeConsolidatedMap = new Map<number, ConsolidatedIngredient>();

  const processedItems: ProcessedDofusbookItem[] = analysis.items.map((it, idx) => {
    const key = `${it.slotName}-${it.id || idx}`;
    const isOwned = !!ownedItemKeys[key];
    const isRemoved = !!removedItemKeys[key];
    const isDofusExcluded = it.isDofus && excludeDofus;
    const isTrophyExcluded = it.isTrophy && excludeTrophies;

    if (it.isDofus && excludeDofus) excludedDofusCount++;
    if (it.isTrophy && excludeTrophies) excludedTrophiesCount++;

    if (isRemoved) removedCount++;
    else if (isOwned) ownedCount++;
    else neededCount++;

    const isPayable = !isRemoved && !isOwned && !isDofusExcluded && !isTrophyExcluded;

    if (isPayable) {
      if (it.isCraftable) craftablePiecesCount++;
      if (it.craftCost > 0) totalCraftCost += it.craftCost;
      else if (it.marketPrice > 0) totalCraftCost += it.marketPrice;
      if (it.marketPrice > 0) totalMarketPrice += it.marketPrice;
      else if (it.craftCost > 0) totalMarketPrice += it.craftCost;

      const opt =
        it.craftCost > 0 && it.marketPrice > 0
          ? Math.min(it.craftCost, it.marketPrice)
          : it.craftCost > 0
            ? it.craftCost
            : it.marketPrice;
      totalOptimalCost += opt;

      if (it.isCraftable && it.ingredientsBreakdown.length > 0) {
        for (const ing of it.ingredientsBreakdown) {
          const existing = activeConsolidatedMap.get(ing.id);
          if (existing) {
            existing.totalQuantityRequired += ing.quantity;
            existing.totalPrice += ing.totalPrice;
          } else {
            activeConsolidatedMap.set(ing.id, {
              itemId: ing.id,
              totalQuantityRequired: ing.quantity,
              unitPrice: ing.unitPrice,
              totalPrice: ing.totalPrice,
              item: getItemById(ing.id),
            });
          }
        }
      }
    }

    return { ...it, key, isOwned, isRemoved, isPayable };
  });

  const totalSavings = Math.max(0, Math.max(totalCraftCost, totalMarketPrice) - totalOptimalCost);
  const activePiecesCount = analysis.items.length - removedCount;
  const progressPercent =
    activePiecesCount > 0 ? Math.round((ownedCount / activePiecesCount) * 100) : 0;

  const consolidatedIngredients = Array.from(activeConsolidatedMap.values())
    .map((mat) => ({ ...mat, isObtained: !!obtainedMaterialIds[mat.itemId] }))
    .sort((a, b) => b.totalPrice - a.totalPrice);

  const neededIngredients = consolidatedIngredients.filter((mat) => !mat.isObtained);
  const obtainedIngredients = consolidatedIngredients.filter((mat) => mat.isObtained);

  const totalAllMaterialsCost = consolidatedIngredients.reduce((sum, m) => sum + m.totalPrice, 0);
  const totalNeededMaterialsCost = neededIngredients.reduce((sum, m) => sum + m.totalPrice, 0);
  const totalObtainedMaterialsCost = obtainedIngredients.reduce((sum, m) => sum + m.totalPrice, 0);
  const materialsProgressPercent =
    consolidatedIngredients.length > 0
      ? Math.round((obtainedIngredients.length / consolidatedIngredients.length) * 100)
      : 0;

  return {
    items: processedItems,
    totals: {
      totalCraftCost,
      totalMarketPrice,
      totalOptimalCost,
      totalSavings,
      craftablePiecesCount,
      excludedDofusCount,
      excludedTrophiesCount,
      totalPieces: analysis.items.length,
    },
    consolidatedIngredients,
    neededIngredients,
    obtainedIngredients,
    totalAllMaterialsCost,
    totalNeededMaterialsCost,
    totalObtainedMaterialsCost,
    materialsProgressPercent,
    ownedCount,
    removedCount,
    neededCount,
    activePiecesCount,
    progressPercent,
  };
}
