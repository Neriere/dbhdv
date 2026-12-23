import type { DofusItem, DofusRecipe, MarketPriceMap } from "../types";

export const PEPITA_ITEM_ID = 14635;

export interface RecyclingNuggetsAnalysis {
  baseNuggets: number;
  nuggets50Pct: number;
  nuggets100Pct: number;
  nuggets150Pct: number;
  pepitaPrice: number;
  value50Pct: number;
  value100Pct: number;
  value150Pct: number;
  hasDirectNuggets: boolean;
}

function computeBaseNuggets(
  itemId: number,
  recipesMap: Record<number, DofusRecipe>,
  itemsById: Map<number, DofusItem>,
  visited: Set<number>,
): number {
  if (!itemId || visited.has(itemId)) {
    return 0;
  }
  const item = itemsById.get(itemId);
  if (item && typeof item.recyclingNuggets === "number" && item.recyclingNuggets > 0) {
    return item.recyclingNuggets;
  }
  const recipe = recipesMap[itemId];
  if (!recipe || !Array.isArray(recipe.ingredientIds) || recipe.ingredientIds.length === 0) {
    return 0;
  }

  visited.add(itemId);
  let sum = 0;
  for (let i = 0; i < recipe.ingredientIds.length; i += 1) {
    const ingId = Number(recipe.ingredientIds[i] || 0);
    const qty = Number(recipe.quantities[i] || 1);
    if (ingId > 0 && qty > 0) {
      sum += qty * computeBaseNuggets(ingId, recipesMap, itemsById, visited);
    }
  }
  visited.delete(itemId);
  return sum;
}

export function calculateItemRecyclingNuggets(
  item: DofusItem | null | undefined,
  recipesMap: Record<number, DofusRecipe>,
  itemsById: Map<number, DofusItem>,
  marketPrices: MarketPriceMap,
): RecyclingNuggetsAnalysis {
  if (!item || !item.id) {
    return {
      baseNuggets: 0,
      nuggets50Pct: 0,
      nuggets100Pct: 0,
      nuggets150Pct: 0,
      pepitaPrice: 0,
      value50Pct: 0,
      value100Pct: 0,
      value150Pct: 0,
      hasDirectNuggets: false,
    };
  }

  const hasDirectNuggets =
    typeof item.recyclingNuggets === "number" && item.recyclingNuggets > 0;
  const rawBase = hasDirectNuggets
    ? (item.recyclingNuggets as number)
    : computeBaseNuggets(item.id, recipesMap, itemsById, new Set<number>());

  const baseNuggets = Math.max(0, rawBase);
  const nuggets50Pct = baseNuggets * 0.5;
  const nuggets100Pct = baseNuggets;
  const nuggets150Pct = baseNuggets * 1.5;

  const pepitaPrice = Math.max(0, Number(marketPrices[PEPITA_ITEM_ID] || 0));

  return {
    baseNuggets,
    nuggets50Pct,
    nuggets100Pct,
    nuggets150Pct,
    pepitaPrice,
    value50Pct: Math.round(nuggets50Pct * pepitaPrice),
    value100Pct: Math.round(nuggets100Pct * pepitaPrice),
    value150Pct: Math.round(nuggets150Pct * pepitaPrice),
    hasDirectNuggets,
  };
}
