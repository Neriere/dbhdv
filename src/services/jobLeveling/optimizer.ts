import type { CraftableItem } from "../dofusDbService";
import type { DofusRecipe } from "../../types";
import type { AutoOptimizeOptions, JobPlanPhase, SelectedCraftEntry } from "./types";
import {
  calculateLevelTiers,
  getNextMilestoneLevel,
  levelToXp,
  recalculateSelectedCraftsSequence,
  simulateCraftBatch,
  xpToLevel,
} from "./xpAndSimulation";
import {
  prepareJobRecipes,
  scoreCandidatesForLevel,
  selectOptimalCombo,
  type ScoredCandidate,
} from "./optimizerHelpers";

export function generateOptimizedPhases(
  options: AutoOptimizeOptions,
): JobPlanPhase[] {
  const {
    startingLevel,
    targetLevel,
    strategy,
    startingXp,
    xpMultiplier = 1.0,
    isBoostedServer = false,
  } = options;

  const cleanStart = Math.max(1, Math.min(200, Math.floor(startingLevel)));
  const cleanTarget = Math.max(cleanStart, Math.min(200, Math.floor(targetLevel)));

  const initialStartingXp =
    startingXp !== undefined && startingXp > 0
      ? startingXp
      : levelToXp(cleanStart);

  const effectiveStartLevel = Math.max(cleanStart, xpToLevel(initialStartingXp));
  const effectiveTargetLevel = Math.max(effectiveStartLevel, cleanTarget);
  const tiers = calculateLevelTiers(effectiveStartLevel, effectiveTargetLevel);
  if (tiers.length === 0) return [];

  const jobRecipes = prepareJobRecipes(options);
  if (jobRecipes.length === 0) return [];

  const phases: JobPlanPhase[] = [];
  let runningXp = initialStartingXp;
  const cumulativeUsage = new Map<number, number>();
  const cumulativeSalesUsage = new Map<number, number>();
  const cumulativeCrushUsage = new Map<number, number>();

  for (const tier of tiers) {
    const tierStartLvl = Math.max(tier.fromLevel, xpToLevel(runningXp));
    const tierTargetLvl = tier.toLevel;
    const tierStartXp = runningXp;
    const tierTargetXp = levelToXp(tierTargetLvl);
    const requiredXp = Math.max(0, tierTargetXp - tierStartXp);

    if (tierStartXp >= tierTargetXp) continue;

    const tierSequence: Array<{
      recipe: DofusRecipe;
      item: CraftableItem;
      amount: number;
      destination?: "sell" | "crush";
    }> = [];
    let tierIteration = 0;
    const maxTierIterations = 1000;

    while (
      xpToLevel(runningXp) < tierTargetLvl &&
      runningXp < tierTargetXp &&
      tierIteration < maxTierIterations
    ) {
      tierIteration++;
      const currentJobLevel = xpToLevel(runningXp);

      const available = jobRecipes.filter(
        (r) => r.level <= currentJobLevel && currentJobLevel <= r.level + 100,
      );
      if (available.length === 0) break;

      const candidates = scoreCandidatesForLevel(
        available,
        currentJobLevel,
        strategy,
        xpMultiplier,
        isBoostedServer,
        cumulativeUsage,
        cumulativeSalesUsage,
        cumulativeCrushUsage,
      );
      if (candidates.length === 0) break;

      const nextLvlXp = levelToXp(currentJobLevel + 1);
      const xpToNextLevel = Math.min(tierTargetXp, nextLvlXp) - runningXp;

      const executeBatch = (cand: ScoredCandidate, count: number) => {
        const sim = simulateCraftBatch(
          runningXp,
          cand.level,
          count,
          xpMultiplier,
          isBoostedServer,
          cand.xpRatio,
        );
        runningXp = sim.finalXp;
        cumulativeUsage.set(cand.item.id, (cumulativeUsage.get(cand.item.id) || 0) + count);
        if (cand.destination === "crush") {
          cumulativeCrushUsage.set(cand.item.id, (cumulativeCrushUsage.get(cand.item.id) || 0) + count);
        } else {
          cumulativeSalesUsage.set(cand.item.id, (cumulativeSalesUsage.get(cand.item.id) || 0) + count);
        }

        const lastSeq = tierSequence.length > 0 ? tierSequence[tierSequence.length - 1] : null;
        if (
          lastSeq &&
          lastSeq.item.id === cand.item.id &&
          lastSeq.destination === cand.destination
        ) {
          lastSeq.amount += count;
        } else {
          tierSequence.push({
            recipe: cand.recipe,
            item: cand.item,
            amount: count,
            destination: cand.destination,
          });
        }
      };

      const steps = selectOptimalCombo(candidates, xpToNextLevel, strategy);
      for (const step of steps) {
        executeBatch(step.cand, step.amount);
      }
    }

    const firstSeenOrder = new Map<string, number>();
    const consolidatedMap = new Map<string, {
      recipe: DofusRecipe;
      item: CraftableItem;
      amount: number;
      destination?: "sell" | "crush";
    }>();

    for (let i = 0; i < tierSequence.length; i++) {
      const s = tierSequence[i];
      const key = `${s.item.id}-${s.destination || "sell"}`;
      if (!firstSeenOrder.has(key)) {
        firstSeenOrder.set(key, i);
      }
      const existing = consolidatedMap.get(key);
      if (existing) {
        existing.amount += s.amount;
      } else {
        consolidatedMap.set(key, { ...s });
      }
    }

    const consolidatedTierSequence = Array.from(consolidatedMap.values());

    consolidatedTierSequence.sort((a, b) => {
      const aReq = a.item.level || 1;
      const bReq = b.item.level || 1;
      const aNeedsLevelUp = aReq > tierStartLvl;
      const bNeedsLevelUp = bReq > tierStartLvl;

      if (aNeedsLevelUp && !bNeedsLevelUp) return 1;
      if (!aNeedsLevelUp && bNeedsLevelUp) return -1;
      if (aNeedsLevelUp && bNeedsLevelUp) return aReq - bReq;

      const orderA = firstSeenOrder.get(`${a.item.id}-${a.destination || "sell"}`) ?? 0;
      const orderB = firstSeenOrder.get(`${b.item.id}-${b.destination || "sell"}`) ?? 0;
      return orderA - orderB;
    });

    let { updatedEntries, finalXp: tierFinalXp } = recalculateSelectedCraftsSequence(
      tierStartXp,
      consolidatedTierSequence,
      xpMultiplier,
      isBoostedServer,
    );

    while (xpToLevel(tierFinalXp) < tierTargetLvl && tierFinalXp < tierTargetXp) {
      const currentJobLevel = xpToLevel(tierFinalXp);
      const available = jobRecipes.filter(
        (r) => r.level <= currentJobLevel && currentJobLevel <= r.level + 100,
      );
      if (available.length === 0) break;
      const best = available[0];
      const existing = consolidatedTierSequence.find(
        (c) => c.item.id === best.item.id && (c.destination || "sell") === "sell",
      );
      if (existing) {
        existing.amount += 1;
      } else {
        consolidatedTierSequence.push({
          recipe: best.recipe,
          item: best.item,
          amount: 1,
          destination: "sell",
        });
      }
      const recalc = recalculateSelectedCraftsSequence(
        tierStartXp,
        consolidatedTierSequence,
        xpMultiplier,
        isBoostedServer,
      );
      updatedEntries = recalc.updatedEntries;
      tierFinalXp = recalc.finalXp;
    }

    runningXp = tierFinalXp;

    const phaseCrafts = updatedEntries.map((c) => ({
      ...c,
      phaseIndex: tier.tierIndex,
    }));

    let phaseInvestment = 0;
    let phaseNetRevenue = 0;
    let phaseSebuscalines = 0;
    let phaseSebuscalinesValue = 0;
    let phaseXpGained = 0;

    for (const c of phaseCrafts) {
      phaseInvestment += c.totalCraftCost;
      phaseNetRevenue += c.totalRevenue ?? (c.totalNetSale + (c.totalSebuscalinesValue || 0));
      phaseSebuscalines += c.totalSebuscalines || 0;
      phaseSebuscalinesValue += c.totalSebuscalinesValue || 0;
      phaseXpGained += c.xpGained;
    }

    phases.push({
      phaseIndex: tier.tierIndex,
      fromLevel: tierStartLvl,
      toLevel: tierTargetLvl,
      startXp: tierStartXp,
      targetXp: tierTargetXp,
      requiredXp,
      xpGained: phaseXpGained,
      crafts: phaseCrafts,
      totalInvestment: phaseInvestment,
      totalNetRevenue: phaseNetRevenue,
      totalSebuscalines: phaseSebuscalines,
      totalSebuscalinesValue: phaseSebuscalinesValue,
      netProfitOrLoss: phaseNetRevenue - phaseInvestment,
    });
  }

  return phases;
}

export function generateAutoOptimizedCrafts(
  options: AutoOptimizeOptions,
): SelectedCraftEntry[] {
  const phases = generateOptimizedPhases(options);
  return phases.flatMap((p) => p.crafts);
}

export function appendNextPhaseToPlan(
  currentPhases: JobPlanPhase[],
  options: Omit<AutoOptimizeOptions, "startingLevel" | "targetLevel">,
): { updatedPhases: JobPlanPhase[]; nextTargetLevel: number } {
  const lastPhase = currentPhases[currentPhases.length - 1];
  const lastLevel = lastPhase ? lastPhase.toLevel : 1;
  if (lastLevel >= 200) {
    return { updatedPhases: currentPhases, nextTargetLevel: 200 };
  }

  const nextMilestone = getNextMilestoneLevel(lastLevel);
  const nextStartXp = lastPhase ? lastPhase.startXp + lastPhase.xpGained : levelToXp(lastLevel);
  const newPhases = generateOptimizedPhases({
    ...options,
    startingLevel: lastLevel,
    startingXp: nextStartXp,
    targetLevel: nextMilestone,
  });

  const offset = currentPhases.length;
  const reindexed = newPhases.map((p, idx) => ({
    ...p,
    phaseIndex: offset + idx + 1,
    crafts: p.crafts.map((c) => ({ ...c, phaseIndex: offset + idx + 1 })),
  }));

  return {
    updatedPhases: [...currentPhases, ...reindexed],
    nextTargetLevel: nextMilestone,
  };
}
