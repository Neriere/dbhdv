import { getStoredMarketPrices, getItemById } from "../dofusDbService";
import {
  getOptimizedIngredientCost,
  getBycHuntForResource,
  getStoredSebuscalinPrice,
} from "../bycCostService";
import type { ConsolidatedMaterial, JobPlanState, SelectedCraftEntry } from "./types";

export function consolidateMaterialsNeeded(
  crafts: SelectedCraftEntry[],
): ConsolidatedMaterial[] {
  const ingMap = new Map<
    number,
    {
      quantity: number;
      unitPrice: number;
      name: string;
      iconId: number;
      isByc: boolean;
      bycMethod?: "direct" | "fragments" | "map";
      sebuscalinesEarned?: number;
      sebuscalinesValue?: number;
    }
  >();
  const pricesMap = getStoredMarketPrices();
  const sebuscalinPrice = getStoredSebuscalinPrice();

  for (const c of crafts) {
    const recipe = c.recipe;
    if (!recipe || !recipe.ingredientIds) continue;

    for (let i = 0; i < recipe.ingredientIds.length; i++) {
      const ingId = recipe.ingredientIds[i];
      const qty = (recipe.quantities?.[i] || 1) * c.amount;
      const current = ingMap.get(ingId);

      if (current) {
        current.quantity += qty;
        if (current.isByc && (current.bycMethod === "fragments" || current.bycMethod === "map")) {
          const hunt = getBycHuntForResource(ingId);
          const chestSebus = hunt?.chestSebuscalines || hunt?.sebuscalines || 0;
          current.sebuscalinesEarned = (current.sebuscalinesEarned || 0) + chestSebus * qty;
          current.sebuscalinesValue = (current.sebuscalinesEarned || 0) * sebuscalinPrice;
        }
      } else {
        const item = getItemById(ingId);
        const name =
          typeof item?.name === "object"
            ? item.name.es
            : item?.name
            ? String(item.name)
            : `Objeto #${ingId}`;
        const iconId = item?.iconId || ingId;
        const costInfo = getOptimizedIngredientCost(ingId, pricesMap, "auto");

        let sebuscalinesEarned = 0;
        let sebuscalinesValue = 0;
        if (costInfo.isByc && (costInfo.method === "fragments" || costInfo.method === "map")) {
          const hunt = costInfo.bycAnalysis?.hunt || getBycHuntForResource(ingId);
          const chestSebus = hunt?.chestSebuscalines || hunt?.sebuscalines || 0;
          sebuscalinesEarned = chestSebus * qty;
          sebuscalinesValue = sebuscalinesEarned * sebuscalinPrice;
        }

        ingMap.set(ingId, {
          quantity: qty,
          unitPrice: costInfo.cost,
          name,
          iconId,
          isByc: costInfo.isByc,
          bycMethod: costInfo.method,
          sebuscalinesEarned,
          sebuscalinesValue,
        });
      }
    }
  }

  const result: ConsolidatedMaterial[] = [];
  for (const [itemId, data] of ingMap.entries()) {
    result.push({
      itemId,
      name: data.name,
      iconId: data.iconId,
      quantity: data.quantity,
      unitPrice: data.unitPrice,
      totalCost: data.quantity * data.unitPrice,
      isByc: data.isByc,
      bycMethod: data.bycMethod,
      sebuscalinesEarned: data.sebuscalinesEarned,
      sebuscalinesValue: data.sebuscalinesValue,
    });
  }

  result.sort((a, b) => b.totalCost - a.totalCost);
  return result;
}

export function calculateSummary(
  crafts: SelectedCraftEntry[],
  totalXpGained: number,
): JobPlanState["summary"] {
  let totalCrafts = 0;
  let totalInvestment = 0;
  let totalNetRevenue = 0;
  let totalSebuscalines = 0;
  let totalSebuscalinesValue = 0;
  let maxDaysToSell = 0;

  for (const c of crafts) {
    totalCrafts += c.amount;
    totalInvestment += c.totalCraftCost;
    const revenue = c.totalRevenue ?? (c.totalNetSale + (c.totalSebuscalinesValue || 0));
    totalNetRevenue += revenue;
    totalSebuscalines += c.totalSebuscalines || 0;
    totalSebuscalinesValue += c.totalSebuscalinesValue || 0;
    if (c.daysToSell && c.daysToSell > maxDaysToSell) {
      maxDaysToSell = c.daysToSell;
    }
  }

  const netProfitOrLoss = totalNetRevenue - totalInvestment;
  const globalKamasPerXp = totalXpGained > 0 ? (totalInvestment - totalNetRevenue) / totalXpGained : 0;

  return {
    totalCrafts,
    totalInvestment,
    totalNetRevenue,
    totalSebuscalines,
    totalSebuscalinesValue,
    netProfitOrLoss,
    globalKamasPerXp,
    estimatedDaysToSell: Math.ceil(maxDaysToSell),
  };
}
