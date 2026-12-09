import {
  CraftableItem,
  getCraftableItemsSnapshot,
  getStoredMarketPrices,
  getStoredItemPrice,
  calculateEstimatedRunesValue,
} from "../dofusDbService";
import {
  getStoredSalesVolumeMap,
  analyzeSalesVolume,
  type ItemSalesVolume,
} from "../salesVolumeService";
import type { DofusRecipe } from "../../types";
import { isQuestOrZeroXpCraft, getItemCraftXpRatio } from "../../data/dofusJobs";
import type { AutoOptimizeOptions, JobOptimizerStrategy } from "./types";
import { calculateOptimizedCraftCost, getCraftXpByJobLevel } from "./xpAndSimulation";

export interface PreparedJobRecipe {
  item: CraftableItem;
  recipe: DofusRecipe;
  level: number;
  craftCost: number;
  marketPrice: number;
  netSale: number;
  sebuscalinesValue: number;
  profit: number;
  netCost: number;
  avgDailySales: number;
  turnoverRating: "alta" | "media" | "baja" | null;
  daysToSell: number | null;
  maxAllowed: number;
  requiresByc: boolean;
  requiresPebbles: boolean;
  runesEstimate: number;
}

export interface ScoredCandidate {
  item: CraftableItem;
  recipe: DofusRecipe;
  level: number;
  craftCost: number;
  profit: number;
  xpRatio: number;
  xpPerCraft: number;
  score: number;
  capacity: number;
  destination: "sell" | "crush";
  runesEstimate: number;
}

export function prepareJobRecipes(options: AutoOptimizeOptions): PreparedJobRecipe[] {
  const {
    jobId,
    strategy,
    maxDailyAbsorptionRatio = 3.0,
    excludeByc = false,
    excludePebbles = false,
    maxCostPerCraft = 0,
  } = options;

  const snapshot = getCraftableItemsSnapshot();
  const pricesMap = getStoredMarketPrices();
  const salesMap = getStoredSalesVolumeMap();

  return snapshot
    .filter((item) => {
      if (item.jobId !== jobId) return false;
      if (!item.recipeData || !item.recipeData.ingredientIds?.length) return false;
      if (isQuestOrZeroXpCraft(item, item.recipeData)) return false;

      if (strategy === "consumables_only") {
        const isEquip =
          item.type?.superCategoryId === 1 || item.type?.superCategoryId === 2;
        if (isEquip) return false;
      }

      return true;
    })
    .map((item) => {
      const recipe = item.recipeData!;
      const costInfo = calculateOptimizedCraftCost(recipe, pricesMap);
      const marketPrice = pricesMap[item.id] || getStoredItemPrice(item.id) || 0;
      const netSale = Math.floor(marketPrice * 0.98);
      const sebuscalinesValue = costInfo.sebuscalinesValue || 0;
      const totalRevenue = netSale + sebuscalinesValue;
      const profit = totalRevenue - costInfo.cost;
      const netCost = costInfo.cost - totalRevenue;

      const volumeData = salesMap[item.id] as ItemSalesVolume | undefined;
      const salesAnalysis = analyzeSalesVolume(marketPrice, volumeData);
      const avgDailySales = salesAnalysis.avgDailySales || 0;

      const maxAllowed = avgDailySales > 0
        ? Math.max(1, Math.round(avgDailySales * maxDailyAbsorptionRatio))
        : Math.max(1, Math.round(2 * maxDailyAbsorptionRatio));

      const runesEstimate =
        strategy === "crush_runes" ||
        strategy === "mixed" ||
        strategy === "mixed_budget" ||
        strategy === "mixed_profit"
          ? calculateEstimatedRunesValue(item)
          : 0;

      return {
        item,
        recipe,
        level: item.level || 1,
        craftCost: costInfo.cost,
        marketPrice,
        netSale,
        sebuscalinesValue,
        profit,
        netCost,
        avgDailySales,
        turnoverRating: salesAnalysis.turnoverRating,
        daysToSell: salesAnalysis.daysToSell,
        maxAllowed,
        requiresByc: costInfo.requiresByc,
        requiresPebbles: costInfo.requiresPebbles,
        runesEstimate,
      };
    })
    .filter((r) => {
      if (excludeByc && r.requiresByc) return false;
      if (excludePebbles && r.requiresPebbles) return false;
      if (maxCostPerCraft > 0 && r.craftCost > maxCostPerCraft) return false;
      return true;
    });
}

export function scoreCandidatesForLevel(
  available: PreparedJobRecipe[],
  currentJobLevel: number,
  strategy: JobOptimizerStrategy,
  xpMultiplier: number,
  isBoostedServer: boolean,
  cumulativeUsage: Map<number, number>,
  cumulativeSalesUsage: Map<number, number>,
  cumulativeCrushUsage: Map<number, number>,
): ScoredCandidate[] {
  const scored: ScoredCandidate[] = [];
  const isMixedStrategy =
    strategy === "mixed" ||
    strategy === "mixed_budget" ||
    strategy === "mixed_profit";

  for (const r of available) {
    const xpRatio = getItemCraftXpRatio(r.item, r.recipe);
    const xp = getCraftXpByJobLevel(r.level, currentJobLevel, xpMultiplier, xpRatio, isBoostedServer);
    if (xp <= 0) continue;

    if (isMixedStrategy) {
      const isProfitMode = strategy === "mixed_profit";

      const usedSales = cumulativeSalesUsage.get(r.item.id) || 0;
      const capacitySales = Math.max(0, r.maxAllowed - usedSales);
      const saleRevenue = r.netSale + r.sebuscalinesValue;
      const saleProfit = saleRevenue - r.craftCost;

      let scoreSale: number;
      if (isProfitMode) {
        scoreSale = -(saleProfit / xp);
      } else {
        const turnoverWeight =
          r.turnoverRating === "alta" ? 0.9 : r.turnoverRating === "media" ? 0.6 : 0.3;
        const effectiveSaleRecovery = Math.min(r.craftCost, saleRevenue * turnoverWeight);
        const netOutlaySale = Math.max(0, r.craftCost - effectiveSaleRecovery);
        const outlayRatio = Math.max(0.05, netOutlaySale / Math.max(1, r.craftCost));
        scoreSale = (r.craftCost / xp) * outlayRatio;
        if (saleProfit > 0) {
          scoreSale -= (saleProfit / xp) * 0.1;
        }
      }

      scored.push({
        item: r.item,
        recipe: r.recipe,
        level: r.level,
        craftCost: r.craftCost,
        profit: saleProfit,
        xpRatio,
        xpPerCraft: xp,
        score: scoreSale,
        capacity: capacitySales,
        destination: "sell",
        runesEstimate: r.runesEstimate,
      });

      if (r.runesEstimate > 0) {
        const usedCrush = cumulativeCrushUsage.get(r.item.id) || 0;
        const capacityCrush = Math.max(0, 3 - usedCrush);
        const crushRevenue = r.runesEstimate + r.sebuscalinesValue;
        const crushProfit = crushRevenue - r.craftCost;

        let scoreCrush: number;
        if (isProfitMode) {
          scoreCrush = -(crushProfit / xp);
        } else {
          const netOutlayCrush = Math.max(0, r.craftCost - crushRevenue);
          const outlayRatioCrush = Math.max(0.02, netOutlayCrush / Math.max(1, r.craftCost));
          scoreCrush = (r.craftCost / xp) * outlayRatioCrush;
          if (crushProfit > 0) {
            scoreCrush = -(crushProfit / xp) - 100;
          }
        }

        scored.push({
          item: r.item,
          recipe: r.recipe,
          level: r.level,
          craftCost: r.craftCost,
          profit: crushProfit,
          xpRatio,
          xpPerCraft: xp,
          score: scoreCrush,
          capacity: capacityCrush,
          destination: "crush",
          runesEstimate: r.runesEstimate,
        });
      }
    } else {
      const used = cumulativeUsage.get(r.item.id) || 0;
      const capacity = Math.max(0, r.maxAllowed - used);
      let score = 0;
      let dest: "sell" | "crush" = "sell";

      switch (strategy) {
        case "low_budget":
          score = r.craftCost / xp;
          break;
        case "profit":
          score = -(r.profit / xp);
          break;
        case "high_turnover": {
          const turnoverWeight =
            r.turnoverRating === "alta" ? 0.3 : r.turnoverRating === "media" ? 0.7 : 2.0;
          score = (r.craftCost / xp) * turnoverWeight;
          break;
        }
        case "fastest":
          score = -xp;
          break;
        case "consumables_only":
          score = r.craftCost / xp;
          break;
        case "crush_runes": {
          dest = "crush";
          const netRunesBenefit = r.runesEstimate - r.craftCost;
          score = netRunesBenefit >= 0 ? -netRunesBenefit * 100 : r.craftCost / xp;
          break;
        }
      }

      scored.push({
        item: r.item,
        recipe: r.recipe,
        level: r.level,
        craftCost: r.craftCost,
        profit: dest === "crush" ? r.runesEstimate + r.sebuscalinesValue - r.craftCost : r.profit,
        xpRatio,
        xpPerCraft: xp,
        score,
        capacity,
        destination: dest,
        runesEstimate: r.runesEstimate,
      });
    }
  }

  let candidates = scored.filter((s) => s.capacity > 0);
  if (candidates.length === 0) {
    if (isMixedStrategy) {
      candidates = scored.filter((s) => s.destination !== "crush");
    }
    if (candidates.length === 0) {
      candidates = scored;
    }
  }

  candidates.sort((a, b) => {
    if (Math.abs(a.score - b.score) > 1e-9) {
      return a.score - b.score;
    }
    if (strategy === "low_budget" || strategy === "mixed_budget" || strategy === "mixed") {
      if (a.craftCost !== b.craftCost) return a.craftCost - b.craftCost;
      if (b.profit !== a.profit) return b.profit - a.profit;
      return b.xpPerCraft - a.xpPerCraft;
    }
    if (strategy === "profit" || strategy === "mixed_profit") {
      if (b.profit !== a.profit) return b.profit - a.profit;
      return b.xpPerCraft - a.xpPerCraft;
    }
    return a.craftCost - b.craftCost;
  });

  return candidates;
}

export function selectOptimalCombo(
  candidates: ScoredCandidate[],
  xpToNextLevel: number,
  strategy: JobOptimizerStrategy,
): Array<{ cand: ScoredCandidate; amount: number }> {
  const bestCand = candidates[0];
  const craftsNeededBest = Math.max(1, Math.ceil(xpToNextLevel / bestCand.xpPerCraft));

  if (bestCand.capacity >= craftsNeededBest || candidates.length === 1) {
    const batchLimit = bestCand.capacity > 0 ? bestCand.capacity : craftsNeededBest;
    const batchSize = Math.max(1, Math.min(craftsNeededBest, batchLimit));
    return [{ cand: bestCand, amount: batchSize }];
  }

  const top = candidates.slice(0, 4);
  let bestCombo: Array<{ cand: ScoredCandidate; amount: number }> | null = null;
  let bestMetric = Infinity;

  function search(
    idx: number,
    combo: Array<{ cand: ScoredCandidate; amount: number }>,
    accXp: number,
    accCost: number,
    accProfit: number,
  ) {
    if (accXp >= xpToNextLevel) {
      const isProfitFocused = strategy === "profit" || strategy === "mixed_profit";
      const metric = isProfitFocused ? -accProfit : accCost;
      if (metric < bestMetric) {
        bestMetric = metric;
        bestCombo = combo.map((c) => ({ ...c }));
      }
      return;
    }
    if (idx >= top.length) return;

    const cand = top[idx];
    const maxNeeded = Math.ceil((xpToNextLevel - accXp) / cand.xpPerCraft);
    const maxUse = Math.min(cand.capacity > 0 ? cand.capacity : maxNeeded, maxNeeded);

    for (let count = maxUse; count >= 0; count--) {
      if (count > 0) {
        combo.push({ cand, amount: count });
        search(
          idx + 1,
          combo,
          accXp + count * cand.xpPerCraft,
          accCost + count * cand.craftCost,
          accProfit + count * cand.profit,
        );
        combo.pop();
      } else {
        search(idx + 1, combo, accXp, accCost, accProfit);
      }
    }
  }

  search(0, [], 0, 0, 0);

  if (bestCombo && (bestCombo as Array<{ cand: ScoredCandidate; amount: number }>).length > 0) {
    return bestCombo;
  }

  const batchLimit = bestCand.capacity > 0 ? bestCand.capacity : craftsNeededBest;
  const batchSize = Math.max(1, Math.min(craftsNeededBest, batchLimit));
  return [{ cand: bestCand, amount: batchSize }];
}
