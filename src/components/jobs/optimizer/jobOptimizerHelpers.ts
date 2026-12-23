import {
  JobPlanPhase,
  SelectedCraftEntry,
  levelToXp,
  getCraftXpByJobLevel,
  calculateOptimizedCraftCost,
  recalculateSelectedCraftsSequence,
  simulateCraftBatch,
  isQuestOrZeroXpCraft,
  getItemCraftXpRatio,
} from '../../../services/jobLevelingService';
import {
  getCraftableItemsSnapshot,
  getStoredMarketPrices,
  getStoredItemPrice,
  CraftableItem,
} from '../../../services/dofusDbService';
import {
  getStoredSalesVolumeMap,
  analyzeSalesVolume,
  ItemSalesVolume,
} from '../../../services/salesVolumeService';
import { DofusRecipe } from '../../../types';
import { CatalogRecipeItem } from './types';

export function updatePhaseQuantity(
  prevPhases: JobPlanPhase[],
  params: {
    phaseIndex: number;
    itemId: number;
    cleanAmount: number;
    destination?: 'sell' | 'crush';
    itemObj?: CraftableItem;
    recipeObj?: DofusRecipe;
    xpMultiplier: number;
    isBoostedServer: boolean;
  },
): JobPlanPhase[] {
  const { phaseIndex, itemId, cleanAmount, destination, itemObj, recipeObj, xpMultiplier, isBoostedServer } =
    params;

  return prevPhases.map((phase) => {
    if (phase.phaseIndex !== phaseIndex) return phase;

    const targetDest = destination || 'sell';
    const exists = phase.crafts.some(
      (c) => c.item.id === itemId && (c.destination || 'sell') === targetDest,
    );

    let rawCrafts: Array<{
      recipe: DofusRecipe;
      item: CraftableItem;
      amount: number;
      destination?: 'sell' | 'crush';
    }>;

    if (exists) {
      rawCrafts = phase.crafts
        .map((c) =>
          c.item.id === itemId && (c.destination || 'sell') === targetDest
            ? { recipe: c.recipe, item: c.item, amount: cleanAmount, destination: c.destination }
            : { recipe: c.recipe, item: c.item, amount: c.amount, destination: c.destination },
        )
        .filter((c) => c.amount > 0);
    } else if (cleanAmount > 0 && recipeObj && itemObj) {
      rawCrafts = [
        ...phase.crafts.map((c) => ({
          recipe: c.recipe,
          item: c.item,
          amount: c.amount,
          destination: c.destination,
        })),
        { recipe: recipeObj, item: itemObj, amount: cleanAmount, destination: targetDest },
      ];
    } else {
      return phase;
    }

    const recalculated = recalculateSelectedCraftsSequence(
      phase.startXp,
      rawCrafts,
      xpMultiplier,
      isBoostedServer,
    );

    const craftsWithPhase = recalculated.updatedEntries.map((c) => ({
      ...c,
      phaseIndex: phase.phaseIndex,
    }));

    let inv = 0;
    let rev = 0;
    let xpG = 0;
    let sebus = 0;
    let sebusVal = 0;
    for (const c of craftsWithPhase) {
      inv += c.totalCraftCost;
      rev += c.totalRevenue ?? c.totalNetSale + (c.totalSebuscalinesValue || 0);
      sebus += c.totalSebuscalines || 0;
      sebusVal += c.totalSebuscalinesValue || 0;
      xpG += c.xpGained;
    }

    return {
      ...phase,
      crafts: craftsWithPhase,
      totalInvestment: inv,
      totalNetRevenue: rev,
      totalSebuscalines: sebus,
      totalSebuscalinesValue: sebusVal,
      netProfitOrLoss: rev - inv,
      xpGained: xpG,
    };
  });
}

export function createSingleCraftPhase(params: {
  recipe: DofusRecipe;
  item: CraftableItem;
  amount: number;
  actualLevel: number;
  toLevel: number;
  actualXp: number;
  xpMultiplier: number;
  isBoostedServer: boolean;
}): JobPlanPhase {
  const { recipe, item, amount, actualLevel, toLevel, actualXp, xpMultiplier, isBoostedServer } = params;
  const phaseTargetXp = levelToXp(toLevel);
  const itemRatio = getItemCraftXpRatio(item, recipe);
  const sim = simulateCraftBatch(actualXp, item.level || 1, amount, xpMultiplier, isBoostedServer, itemRatio);
  const recalculated = recalculateSelectedCraftsSequence(
    actualXp,
    [{ recipe, item, amount }],
    xpMultiplier,
    isBoostedServer,
  );
  const entry = recalculated.updatedEntries[0];

  return {
    phaseIndex: 1,
    fromLevel: actualLevel,
    toLevel,
    startXp: actualXp,
    targetXp: phaseTargetXp,
    requiredXp: phaseTargetXp - actualXp,
    xpGained: entry?.xpGained || sim.totalXpEarned,
    crafts: recalculated.updatedEntries.map((c) => ({ ...c, phaseIndex: 1 })),
    totalInvestment: entry?.totalCraftCost || 0,
    totalNetRevenue: entry?.totalNetSale || 0,
    netProfitOrLoss: (entry?.totalNetSale || 0) - (entry?.totalCraftCost || 0),
  };
}

export function formatJobPlanClipboardText(params: {
  jobNameEs: string;
  startingLevel: number;
  actualLevel: number;
  targetLevel: number;
  planSummary: {
    totalInvestment: number;
    totalNetRevenue: number;
    totalSebuscalines?: number;
    totalSebuscalinesValue?: number;
    netProfitOrLoss: number;
    totalCrafts: number;
    globalKamasPerXp: number;
  };
  phases: JobPlanPhase[];
  updatedSelectedCrafts: SelectedCraftEntry[];
}): string {
  const { jobNameEs, startingLevel, actualLevel, targetLevel, planSummary, phases, updatedSelectedCrafts } =
    params;

  let text = `PLAN DE SUBIDA DE OFICIO: ${jobNameEs.toUpperCase()} (${startingLevel} -> ${actualLevel} [Meta: ${targetLevel}])\n`;
  text += `-----------------------------------------\n`;
  text += `- Inversión Total : ${planSummary.totalInvestment.toLocaleString()} k\n`;
  text += `- Retorno Total   : ${planSummary.totalNetRevenue.toLocaleString()} k${
    planSummary.totalSebuscalines && planSummary.totalSebuscalines > 0
      ? ` (HDV: ${(planSummary.totalNetRevenue - (planSummary.totalSebuscalinesValue || 0)).toLocaleString()} k + Sebuscalines: +${planSummary.totalSebuscalinesValue?.toLocaleString()} k [${planSummary.totalSebuscalines} Sebus])`
      : ''
  }\n`;
  text += `- Balance Neto    : ${planSummary.netProfitOrLoss >= 0 ? '+' : ''}${planSummary.netProfitOrLoss.toLocaleString()} k\n`;
  text += `- Total Crafteos  : ${planSummary.totalCrafts} objetos\n`;
  text += `- Eficiencia      : ${planSummary.globalKamasPerXp.toFixed(2)} k/xp\n\n`;

  const formatCraftLine = (c: SelectedCraftEntry) => {
    const sebusText = c.totalSebuscalines > 0 ? ` (+${c.totalSebuscalines} Sebus)` : '';
    const destTag = c.destination === 'crush' ? ' [Romper Runas]' : ' [Venta HDV]';
    return `  - ${c.amount}x ${c.item.name?.es || c.item.name} (Lvl ${c.item.level})${destTag} | +${c.xpGained.toLocaleString()} XP | ${c.totalCraftCost.toLocaleString()} k${sebusText}\n`;
  };

  if (phases.length > 0) {
    phases.forEach((p) => {
      text += `[Fase ${p.phaseIndex}: Niveles ${p.fromLevel} -> ${p.toLevel}] (+${p.xpGained.toLocaleString()} XP | Coste: ${p.totalInvestment.toLocaleString()} k)\n`;
      p.crafts.forEach((c) => {
        text += formatCraftLine(c);
      });
      text += '\n';
    });
  } else {
    updatedSelectedCrafts.forEach((c) => {
      text += formatCraftLine(c);
    });
  }

  return text;
}

export function buildJobCatalogRecipes(
  jobId: number,
  actualLevel: number,
  xpMultiplier: number,
  isBoostedServer: boolean,
): CatalogRecipeItem[] {
  const snapshot = getCraftableItemsSnapshot();
  const pricesMap = getStoredMarketPrices();
  const salesMap = getStoredSalesVolumeMap();

  return snapshot
    .filter((item) => {
      if (item.jobId !== jobId || !item.recipeData?.ingredientIds?.length) return false;
      return !isQuestOrZeroXpCraft(item, item.recipeData);
    })
    .map((item) => {
      const itemLevel = item.level || 1;
      const recipe = item.recipeData!;
      const costInfo = calculateOptimizedCraftCost(recipe, pricesMap);
      const marketPrice = pricesMap[item.id] || getStoredItemPrice(item.id) || 0;
      const netSale = Math.floor(marketPrice * 0.98);
      const totalRevenue = netSale + costInfo.sebuscalinesValue;
      const xpRatio = getItemCraftXpRatio(item, recipe);
      const xpAtCurrent = getCraftXpByJobLevel(itemLevel, actualLevel, xpMultiplier, xpRatio, isBoostedServer);
      const volumeData = salesMap[item.id] as ItemSalesVolume | undefined;
      const salesAnalysis = analyzeSalesVolume(marketPrice, volumeData);

      return {
        item,
        recipe,
        level: itemLevel,
        craftCost: costInfo.cost,
        marketPrice,
        netSale,
        totalRevenue,
        profit: totalRevenue - costInfo.cost,
        sebuscalinesEarned: costInfo.sebuscalinesEarned,
        sebuscalinesValue: costInfo.sebuscalinesValue,
        xpAtCurrent,
        avgDailySales: salesAnalysis.avgDailySales || 0,
        turnoverRating: salesAnalysis.turnoverRating,
        requiresByc: costInfo.requiresByc,
        requiresPebbles: costInfo.requiresPebbles,
        isEquip: item.type?.superCategoryId === 1 || item.type?.superCategoryId === 2,
        name: typeof item.name === 'object' ? item.name.es : String(item.name || `Objeto #${item.id}`),
      };
    })
    .sort((a, b) => b.level - a.level);
}
