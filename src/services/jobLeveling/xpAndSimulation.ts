import {
  CraftableItem,
  getStoredMarketPrices,
  getStoredItemPrice,
  calculateEstimatedRunesValue,
} from "../dofusDbService";
import {
  getStoredSalesVolumeMap,
  analyzeSalesVolume,
  type ItemSalesVolume,
} from "../salesVolumeService";
import {
  isBycResource,
  getOptimizedIngredientCost,
  getBycHuntForResource,
  getStoredSebuscalinPrice,
} from "../bycCostService";
import type { DofusRecipe } from "../../types";
import { isQuestOrZeroXpCraft, getItemCraftXpRatio } from "../../data/dofusJobs";
import { isPebbleResource, type LevelTier, type SelectedCraftEntry } from "./types";

export function levelToXp(level: number): number {
  const lvl = Math.max(1, Math.min(200, Math.floor(level)));
  return lvl * (lvl - 1) * 10;
}

export function xpToLevel(xp: number): number {
  if (xp <= 0) return 1;
  const computed = Math.floor((Math.sqrt(1 + 0.4 * xp) + 1) / 2);
  return Math.max(1, Math.min(200, computed));
}

export function getNextMilestoneLevel(currentLevel: number, step = 10, offset = 0): number {
  const lvl = Math.max(1, Math.min(200, Math.floor(currentLevel)));
  if (lvl >= 200) return 200;

  let s = lvl;
  let e = offset || 0;
  while (e >= 0) {
    if (s % step !== 0) {
      s -= s % step;
    }
    s += step;
    e -= 1;
  }
  return Math.min(200, Math.max(lvl + 1, s));
}

export function calculateLevelTiers(fromLevel: number, toLevel: number): LevelTier[] {
  const start = Math.max(1, Math.min(200, Math.floor(fromLevel)));
  const end = Math.max(start, Math.min(200, Math.floor(toLevel)));
  if (start >= end) return [];

  const tiers: LevelTier[] = [];
  let curr = start;
  let idx = 1;

  while (curr < end) {
    let nextMilestone = Math.ceil((curr + 1) / 10) * 10;
    if (nextMilestone <= curr) nextMilestone = curr + 10;
    const tierEnd = Math.min(end, nextMilestone);

    const startXp = levelToXp(curr);
    const endXp = levelToXp(tierEnd);
    tiers.push({
      tierIndex: idx++,
      fromLevel: curr,
      toLevel: tierEnd,
      requiredXp: endXp - startXp,
    });

    curr = tierEnd;
  }

  return tiers;
}

export function calculateLevelProgressionPercent(currentXp: number): number {
  const currentLvl = xpToLevel(currentXp);
  if (currentLvl >= 200) return 100;

  const currentLevelXp = levelToXp(currentLvl);
  const nextLevelXp = levelToXp(currentLvl + 1);
  const neededForLevel = nextLevelXp - currentLevelXp;
  const progressInLevel = currentXp - currentLevelXp;

  if (neededForLevel <= 0) return 100;
  const pct = Math.floor((progressInLevel / neededForLevel) * 100);
  return Math.max(0, Math.min(100, pct));
}

export function getCraftXpByJobLevel(
  recipeLevel: number,
  jobLevel: number,
  xpMultiplier = 1.0,
  craftXpRatio = 1.0,
  isBoostedServer = false,
): number {
  if (recipeLevel > jobLevel) return 0;
  if (jobLevel - 100 > recipeLevel) return 0;
  const delta = Math.max(0, jobLevel - recipeLevel);
  const base = (20 * recipeLevel * (isBoostedServer ? 3 : 1)) / (Math.pow(delta, 1.1) / 10 + 1);
  const xp = Math.floor(Math.floor(base * craftXpRatio) * xpMultiplier);
  return isNaN(xp) || xp < 0 ? 0 : xp;
}

export function calculateOptimizedCraftCost(
  recipe: DofusRecipe,
  marketPrices = getStoredMarketPrices(),
): {
  cost: number;
  requiresByc: boolean;
  requiresPebbles: boolean;
  sebuscalinesEarned: number;
  sebuscalinesValue: number;
  sebuscalinUnitPrice: number;
} {
  const sebuscalinUnitPrice = getStoredSebuscalinPrice();
  if (!recipe || !recipe.ingredientIds || recipe.ingredientIds.length === 0) {
    return {
      cost: 0,
      requiresByc: false,
      requiresPebbles: false,
      sebuscalinesEarned: 0,
      sebuscalinesValue: 0,
      sebuscalinUnitPrice,
    };
  }

  let totalCost = 0;
  let requiresByc = false;
  let requiresPebbles = false;
  let sebuscalinesEarned = 0;

  for (let i = 0; i < recipe.ingredientIds.length; i++) {
    const ingId = recipe.ingredientIds[i];
    const qty = recipe.quantities?.[i] || 1;

    if (isBycResource(ingId)) {
      requiresByc = true;
    }
    if (isPebbleResource(ingId)) {
      requiresPebbles = true;
    }

    const costInfo = getOptimizedIngredientCost(ingId, marketPrices, "auto");
    totalCost += costInfo.cost * qty;

    if (costInfo.isByc && (costInfo.method === "fragments" || costInfo.method === "map")) {
      const hunt = costInfo.bycAnalysis?.hunt || getBycHuntForResource(ingId);
      const chestSebus = hunt?.chestSebuscalines || hunt?.sebuscalines || 0;
      sebuscalinesEarned += chestSebus * qty;
    }
  }

  const sebuscalinesValue = sebuscalinesEarned * sebuscalinUnitPrice;

  return {
    cost: totalCost,
    requiresByc,
    requiresPebbles,
    sebuscalinesEarned,
    sebuscalinesValue,
    sebuscalinUnitPrice,
  };
}

export function simulateCraftBatch(
  startingXp: number,
  recipeLevel: number,
  amount: number,
  xpMultiplier = 1.0,
  isBoostedServer = false,
  craftXpRatio = 1.0,
): { totalXpEarned: number; finalXp: number; finalLevel: number } {
  let runningXp = startingXp;
  let totalXpEarned = 0;

  if (craftXpRatio === 0) {
    return {
      totalXpEarned: 0,
      finalXp: startingXp,
      finalLevel: xpToLevel(startingXp),
    };
  }

  for (let i = 0; i < amount; i++) {
    const currentLevel = xpToLevel(runningXp);
    if (currentLevel < recipeLevel) break;
    const xp = getCraftXpByJobLevel(recipeLevel, currentLevel, xpMultiplier, craftXpRatio, isBoostedServer);
    if (xp <= 0) break;

    totalXpEarned += xp;
    runningXp += xp;
  }

  return {
    totalXpEarned,
    finalXp: runningXp,
    finalLevel: xpToLevel(runningXp),
  };
}

export function simulateCraftsUntilLevel(
  startingXp: number,
  recipeLevel: number,
  targetLevel: number,
  xpMultiplier = 1.0,
  isBoostedServer = false,
  craftXpRatio = 1.0,
  maxIterations = 50000,
): { amountNeeded: number; totalXpEarned: number; finalXp: number; finalLevel: number } {
  let runningXp = startingXp;
  let totalXpEarned = 0;
  let amount = 0;

  if (craftXpRatio === 0) {
    return {
      amountNeeded: 0,
      totalXpEarned: 0,
      finalXp: startingXp,
      finalLevel: xpToLevel(startingXp),
    };
  }

  while (xpToLevel(runningXp) < targetLevel && amount < maxIterations) {
    const currentLevel = xpToLevel(runningXp);
    if (currentLevel < recipeLevel) break;
    const xp = getCraftXpByJobLevel(recipeLevel, currentLevel, xpMultiplier, craftXpRatio, isBoostedServer);
    if (xp <= 0) break;

    totalXpEarned += xp;
    runningXp += xp;
    amount++;
  }

  return {
    amountNeeded: amount,
    totalXpEarned,
    finalXp: runningXp,
    finalLevel: xpToLevel(runningXp),
  };
}

export function recalculateSelectedCraftsSequence(
  baseStartingXp: number,
  crafts: Array<{ recipe: DofusRecipe; item: CraftableItem; amount: number; destination?: "sell" | "crush" }>,
  xpMultiplier = 1.0,
  isBoostedServer = false,
  customPricesMap?: Record<number, number>,
): { updatedEntries: SelectedCraftEntry[]; finalXp: number; finalLevel: number } {
  const pricesMap = customPricesMap ?? getStoredMarketPrices();
  const salesMap = getStoredSalesVolumeMap();

  let runningXp = baseStartingXp;
  const updatedEntries: SelectedCraftEntry[] = [];

  for (const c of crafts) {
    if (c.amount <= 0) continue;

    const startXpForThisItem = runningXp;
    const currentLevelAtCraft = xpToLevel(startXpForThisItem);
    const requiredItemLevel = c.item.level || 1;
    const isLevelInsufficient = currentLevelAtCraft < requiredItemLevel;
    void isQuestOrZeroXpCraft(c.item, c.recipe);
    const itemCraftRatio = getItemCraftXpRatio(c.item, c.recipe);

    const sim = simulateCraftBatch(
      startXpForThisItem,
      requiredItemLevel,
      c.amount,
      xpMultiplier,
      isBoostedServer,
      itemCraftRatio,
    );

    runningXp = sim.finalXp;

    const costInfo = calculateOptimizedCraftCost(c.recipe, pricesMap);
    const craftCostUnit = costInfo.cost;
    const marketPriceUnit = pricesMap[c.item.id] || getStoredItemPrice(c.item.id) || 0;
    const isCrush = c.destination === "crush";
    const runesEstimateUnit = calculateEstimatedRunesValue(c.item);
    const totalRunesEstimate = isCrush ? runesEstimateUnit * c.amount : 0;

    const netSaleUnit = Math.floor(marketPriceUnit * 0.98);
    const totalNetSale = isCrush ? 0 : netSaleUnit * c.amount;

    const sebuscalinesPerCraft = costInfo.sebuscalinesEarned;
    const sebuscalinesValueUnit = costInfo.sebuscalinesValue;
    const totalSebuscalines = sebuscalinesPerCraft * c.amount;
    const totalSebuscalinesValue = sebuscalinesValueUnit * c.amount;

    const totalRevenueUnit = isCrush
      ? runesEstimateUnit + sebuscalinesValueUnit
      : netSaleUnit + sebuscalinesValueUnit;

    const totalRevenue = isCrush
      ? totalRunesEstimate + totalSebuscalinesValue
      : totalNetSale + totalSebuscalinesValue;

    const profitUnit = totalRevenueUnit - craftCostUnit;
    const totalProfit = profitUnit * c.amount;
    const totalCraftCost = craftCostUnit * c.amount;

    const volumeData = salesMap[c.item.id] as ItemSalesVolume | undefined;
    const salesAnalysis = analyzeSalesVolume(marketPriceUnit, volumeData);

    updatedEntries.push({
      recipe: c.recipe,
      item: c.item,
      amount: c.amount,
      destination: c.destination || "sell",
      runesEstimateUnit,
      totalRunesEstimate,
      xpGained: sim.totalXpEarned,
      craftCostUnit,
      totalCraftCost,
      marketPriceUnit,
      netSaleUnit: isCrush ? 0 : netSaleUnit,
      totalNetSale,
      sebuscalinesPerCraft,
      totalSebuscalines,
      sebuscalinesValueUnit,
      totalSebuscalinesValue,
      totalRevenueUnit,
      totalRevenue,
      profitUnit,
      totalProfit,
      avgDailySales: isCrush ? 0 : (salesAnalysis.avgDailySales || 0),
      turnoverRating: isCrush ? "alta" : salesAnalysis.turnoverRating,
      daysToSell: isCrush ? 0 : salesAnalysis.daysToSell,
      requiresByc: costInfo.requiresByc,
      requiresPebbles: costInfo.requiresPebbles,
      isLevelInsufficient,
      levelRequired: requiredItemLevel,
      levelAtCraft: currentLevelAtCraft,
    });
  }

  return {
    updatedEntries,
    finalXp: runningXp,
    finalLevel: xpToLevel(runningXp),
  };
}
