import { useState, useEffect, useMemo } from 'react';
import {
  SUPPORTED_JOBS,
  JobOptimizerStrategy,
  SelectedCraftEntry,
  JobPlanState,
  JobPlanPhase,
  generateOptimizedPhases,
  appendNextPhaseToPlan,
  levelToXp,
  xpToLevel,
  getNextMilestoneLevel,
  calculateLevelProgressionPercent,
  recalculateSelectedCraftsSequence,
  consolidateMaterialsNeeded,
  calculateSummary,
  simulateCraftsUntilLevel,
  getStoredJobPlanV2,
  saveStoredJobPlanV2,
  clearStoredJobPlanV2,
  isQuestOrZeroXpCraft,
  getItemCraftXpRatio,
} from '../../../services/jobLevelingService';
import { useUserJobs } from '../../../hooks/useUserJobs';
import { addToShoppingListById, CraftableItem } from '../../../services/dofusDbService';
import { DofusRecipe } from '../../../types';
import { JobLevelingOptimizerProps } from './types';
import {
  updatePhaseQuantity,
  createSingleCraftPhase,
  formatJobPlanClipboardText,
  buildJobCatalogRecipes,
} from './jobOptimizerHelpers';

export function useJobLevelingOptimizer({ initialJobId }: JobLevelingOptimizerProps = {}) {
  const { jobLevels } = useUserJobs();

  const [jobId, setJobId] = useState<number>(() => {
    if (initialJobId && SUPPORTED_JOBS.some((j) => j.id === initialJobId)) return initialJobId;
    const saved = getStoredJobPlanV2();
    if (saved?.jobId && SUPPORTED_JOBS.some((j) => j.id === saved.jobId)) return saved.jobId;
    return 16;
  });

  const selectedJob = useMemo(
    () => SUPPORTED_JOBS.find((j) => j.id === jobId) || SUPPORTED_JOBS[0],
    [jobId],
  );
  const userSavedLevel = jobLevels[jobId] || 1;

  const [startingLevel, setStartingLevel] = useState<number>(() => {
    const saved = getStoredJobPlanV2();
    return saved && saved.jobId === jobId ? saved.startingLevel : userSavedLevel;
  });
  const [targetLevel, setTargetLevel] = useState<number>(() => {
    const saved = getStoredJobPlanV2();
    if (saved?.targetLevel && saved.jobId === jobId) return saved.targetLevel;
    return userSavedLevel < 200 ? getNextMilestoneLevel(userSavedLevel) : 200;
  });
  const [startingXp, setStartingXp] = useState<number>(() => {
    const saved = getStoredJobPlanV2();
    return saved && saved.jobId === jobId ? saved.startingXp : levelToXp(userSavedLevel);
  });
  const [xpMultiplier, setXpMultiplier] = useState<number>(
    () => getStoredJobPlanV2()?.xpMultiplier ?? 1.0,
  );
  const [isBoostedServer, setIsBoostedServer] = useState<boolean>(
    () => getStoredJobPlanV2()?.isBoostedServer ?? false,
  );
  const [strategy, setStrategy] = useState<JobOptimizerStrategy>(() => {
    const saved = getStoredJobPlanV2();
    if (saved?.strategy === 'mixed') return 'mixed_budget';
    return saved?.strategy ?? 'mixed_budget';
  });
  const [maxDailyAbsorptionRatio, setMaxDailyAbsorptionRatio] = useState<number>(
    () => getStoredJobPlanV2()?.maxDailyAbsorptionRatio ?? 3.0,
  );
  const [excludeByc, setExcludeByc] = useState<boolean>(
    () => getStoredJobPlanV2()?.excludeByc ?? true,
  );
  const [excludePebbles, setExcludePebbles] = useState<boolean>(
    () => getStoredJobPlanV2()?.excludePebbles ?? false,
  );
  const [maxCostPerCraft, setMaxCostPerCraft] = useState<number>(
    () => getStoredJobPlanV2()?.maxCostPerCraft ?? 0,
  );
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  const [phases, setPhases] = useState<JobPlanPhase[]>(() => {
    const saved = getStoredJobPlanV2();
    if (saved?.phases && saved.jobId === jobId) {
      return saved.phases
        .map((p) => ({
          ...p,
          crafts: (p.crafts || []).filter((c) => !isQuestOrZeroXpCraft(c.item, c.recipe)),
        }))
        .filter((p) => p.crafts.length > 0);
    }
    return [];
  });
  const [selectedCrafts, setSelectedCrafts] = useState<SelectedCraftEntry[]>(() => {
    const saved = getStoredJobPlanV2();
    if (saved && saved.jobId === jobId) {
      return (saved.selectedCrafts || []).filter((c) => !isQuestOrZeroXpCraft(c.item, c.recipe));
    }
    return [];
  });

  const [viewMode, setViewMode] = useState<'phases' | 'unified'>('phases');
  const [expandedPhases, setExpandedPhases] = useState<Record<number, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [recipeCategoryFilter, setRecipeCategoryFilter] = useState<'all' | 'consumables' | 'equipment'>('all');
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [shoppingNotification, setShoppingNotification] = useState<string | null>(null);

  const { updatedSelectedCrafts, actualXp, actualLevel } = useMemo(() => {
    const result = recalculateSelectedCraftsSequence(
      startingXp,
      selectedCrafts.map((c) => ({ recipe: c.recipe, item: c.item, amount: c.amount })),
      xpMultiplier,
      isBoostedServer,
    );
    return {
      updatedSelectedCrafts: result.updatedEntries,
      actualXp: result.finalXp,
      actualLevel: result.finalLevel,
    };
  }, [startingXp, selectedCrafts, xpMultiplier, isBoostedServer]);

  const materialsNeeded = useMemo(
    () => consolidateMaterialsNeeded(updatedSelectedCrafts),
    [updatedSelectedCrafts],
  );
  const totalXpGained = Math.max(0, actualXp - startingXp);
  const planSummary = useMemo(
    () => calculateSummary(updatedSelectedCrafts, totalXpGained),
    [updatedSelectedCrafts, totalXpGained],
  );

  useEffect(() => {
    const state: JobPlanState = {
      jobId, jobNameEs: selectedJob.nameEs, startingLevel, startingXp,
      targetLevel, targetXp: levelToXp(targetLevel), actualLevel, actualXp,
      totalXpGained, xpMultiplier, isBoostedServer, strategy, maxDailyAbsorptionRatio,
      excludeByc, excludePebbles, maxCostPerCraft, phases,
      selectedCrafts: updatedSelectedCrafts, materialsNeeded, summary: planSummary,
      lastUpdated: Date.now(),
    };
    saveStoredJobPlanV2(state);
  }, [
    jobId, selectedJob.nameEs, startingLevel, startingXp, targetLevel,
    actualLevel, actualXp, totalXpGained, xpMultiplier, isBoostedServer,
    strategy, maxDailyAbsorptionRatio, excludeByc, excludePebbles, maxCostPerCraft,
    phases, updatedSelectedCrafts, materialsNeeded, planSummary,
  ]);

  const handleStartingLevelChange = (lvl: number) => {
    const cleanLvl = Math.max(1, Math.min(200, lvl));
    setStartingLevel(cleanLvl);
    setStartingXp(levelToXp(cleanLvl));
    if (cleanLvl >= targetLevel) setTargetLevel(cleanLvl < 200 ? getNextMilestoneLevel(cleanLvl) : 200);
  };

  const handleTargetLevelChange = (lvl: number) =>
    setTargetLevel(Math.max(startingLevel + 1, Math.min(200, lvl)));

  const handleStartingXpChange = (xp: number) => {
    const cleanXp = Math.max(0, xp);
    setStartingXp(cleanXp);
    const derivedLevel = xpToLevel(cleanXp);
    setStartingLevel(derivedLevel);
    if (derivedLevel >= targetLevel) {
      setTargetLevel(derivedLevel < 200 ? getNextMilestoneLevel(derivedLevel) : 200);
    }
  };

  const handleSelectJob = (newJobId: number) => {
    setJobId(newJobId);
    const userLvl = jobLevels[newJobId] || 1;
    const saved = getStoredJobPlanV2();
    if (saved && saved.jobId === newJobId) {
      setStartingLevel(saved.startingLevel);
      setStartingXp(saved.startingXp);
      setTargetLevel(saved.targetLevel || (userLvl < 200 ? getNextMilestoneLevel(userLvl) : 200));
      setXpMultiplier(saved.xpMultiplier);
      setIsBoostedServer(saved.isBoostedServer);
      setStrategy(saved.strategy);
      setPhases(saved.phases || []);
      setSelectedCrafts(saved.selectedCrafts || []);
    } else {
      setStartingLevel(userLvl);
      setStartingXp(levelToXp(userLvl));
      setTargetLevel(userLvl < 200 ? getNextMilestoneLevel(userLvl) : 200);
      setPhases([]);
      setSelectedCrafts([]);
    }
  };

  const handleAutoOptimize = (customTarget?: number) => {
    const goal = customTarget ?? targetLevel;
    if (startingLevel >= goal) return;
    const newPhases = generateOptimizedPhases({
      jobId, startingLevel, startingXp, targetLevel: goal, strategy,
      xpMultiplier, isBoostedServer, maxDailyAbsorptionRatio,
      excludeByc, excludePebbles, maxCostPerCraft,
    });
    setPhases(newPhases);
    setSelectedCrafts(newPhases.flatMap((p) => p.crafts));
  };

  const handleAppendNextPhase = () => {
    if (actualLevel >= 200) return;
    const res = appendNextPhaseToPlan(phases, {
      jobId, strategy, xpMultiplier, isBoostedServer,
      maxDailyAbsorptionRatio, excludeByc, excludePebbles, maxCostPerCraft,
    });
    setPhases(res.updatedPhases);
    setTargetLevel(res.nextTargetLevel);
    setSelectedCrafts(res.updatedPhases.flatMap((p) => p.crafts));
  };

  const handlePhaseQuantityChange = (
    phaseIndex: number,
    itemId: number,
    newAmount: number,
    destination?: 'sell' | 'crush',
    itemObj?: CraftableItem,
    recipeObj?: DofusRecipe,
  ) => {
    const cleanAmount = Math.max(0, Math.min(99999, Math.floor(newAmount)));
    setPhases((prevPhases) => {
      const nextPhases = updatePhaseQuantity(prevPhases, {
        phaseIndex, itemId, cleanAmount, destination, itemObj, recipeObj, xpMultiplier, isBoostedServer,
      });
      setSelectedCrafts(nextPhases.flatMap((p) => p.crafts));
      return nextPhases;
    });
  };

  const handlePhaseRemoveCraft = (phaseIndex: number, itemId: number, destination?: 'sell' | 'crush') =>
    handlePhaseQuantityChange(phaseIndex, itemId, 0, destination);

  const handleRemovePhase = (phaseIndex: number) => {
    setPhases((prevPhases) => {
      const filtered = prevPhases
        .filter((p) => p.phaseIndex !== phaseIndex)
        .map((p, idx) => ({
          ...p,
          phaseIndex: idx + 1,
          crafts: p.crafts.map((c) => ({ ...c, phaseIndex: idx + 1 })),
        }));
      setSelectedCrafts(filtered.flatMap((p) => p.crafts));
      return filtered;
    });
  };

  const togglePhaseAccordion = (phaseIndex: number) =>
    setExpandedPhases((prev) => ({ ...prev, [phaseIndex]: prev[phaseIndex] === false }));

  const handleAddOne = (recipe: DofusRecipe, item: CraftableItem) => {
    if (phases.length === 0) {
      const newPhase = createSingleCraftPhase({
        recipe, item, amount: 1, actualLevel,
        toLevel: getNextMilestoneLevel(actualLevel),
        actualXp, xpMultiplier, isBoostedServer,
      });
      setPhases([newPhase]);
      setSelectedCrafts(newPhase.crafts);
      return;
    }
    const lastPhase = phases[phases.length - 1];
    const existingEntry = lastPhase.crafts.find((c) => c.item.id === item.id);
    handlePhaseQuantityChange(
      lastPhase.phaseIndex, item.id, (existingEntry?.amount || 0) + 1,
      existingEntry?.destination || 'sell', item, recipe,
    );
  };

  const handleAddUntilLevel = (recipe: DofusRecipe, item: CraftableItem, targetLvl: number) => {
    if (actualLevel >= targetLvl) return;
    if (targetLvl === 200) {
      setTargetLevel(200);
      handleAutoOptimize(200);
      return;
    }
    const sim = simulateCraftsUntilLevel(
      actualXp, item.level || 1, targetLvl, xpMultiplier, isBoostedServer, getItemCraftXpRatio(item, recipe),
    );
    if (sim.amountNeeded <= 0) return;
    if (phases.length === 0) {
      const newPhase = createSingleCraftPhase({
        recipe, item, amount: sim.amountNeeded, actualLevel, toLevel: targetLvl,
        actualXp, xpMultiplier, isBoostedServer,
      });
      setPhases([newPhase]);
      setSelectedCrafts(newPhase.crafts);
      return;
    }
    const lastPhase = phases[phases.length - 1];
    const existingEntry = lastPhase.crafts.find((c) => c.item.id === item.id);
    handlePhaseQuantityChange(
      lastPhase.phaseIndex, item.id, (existingEntry?.amount || 0) + sim.amountNeeded,
      existingEntry?.destination || 'sell', item, recipe,
    );
  };

  const handleQuantityChange = (itemId: number, newAmount: number, destination?: 'sell' | 'crush') => {
    const cleanAmount = Math.max(0, Math.min(99999, Math.floor(newAmount)));
    if (cleanAmount === 0) {
      handleRemoveCraft(itemId, destination);
      return;
    }
    const targetDest = destination || 'sell';
    setSelectedCrafts((prev) =>
      prev.map((c) =>
        c.item.id === itemId && (c.destination || 'sell') === targetDest
          ? { ...c, amount: cleanAmount }
          : c,
      ),
    );
    const targetPhase = phases.find((p) =>
      p.crafts.some((c) => c.item.id === itemId && (c.destination || 'sell') === targetDest),
    );
    if (targetPhase) handlePhaseQuantityChange(targetPhase.phaseIndex, itemId, cleanAmount, destination);
  };

  const handleRemoveCraft = (itemId: number, destination?: 'sell' | 'crush') => {
    const targetDest = destination || 'sell';
    setSelectedCrafts((prev) =>
      prev.filter((c) => !(c.item.id === itemId && (c.destination || 'sell') === targetDest)),
    );
    setPhases((prevPhases) =>
      prevPhases.map((p) => ({
        ...p,
        crafts: p.crafts.filter((c) => !(c.item.id === itemId && (c.destination || 'sell') === targetDest)),
      })),
    );
  };

  const handleClearPlan = () => {
    setPhases([]);
    setSelectedCrafts([]);
    clearStoredJobPlanV2();
  };

  const handleSaveAsStarting = () => {
    setStartingXp(actualXp);
    setStartingLevel(actualLevel);
    setTargetLevel(actualLevel < 200 ? getNextMilestoneLevel(actualLevel) : 200);
    setPhases([]);
    setSelectedCrafts([]);
  };

  const handleExportToShoppingList = () => {
    if (materialsNeeded.length === 0) return;
    let addedCount = 0;
    for (const mat of materialsNeeded) {
      if (mat.quantity > 0) {
        addToShoppingListById(mat.itemId, mat.quantity);
        addedCount++;
      }
    }
    setShoppingNotification(`Se enviaron ${addedCount} ingredientes a la Lista de Compras.`);
    setTimeout(() => setShoppingNotification(null), 4000);
  };

  const handleCopySummary = () => {
    if (updatedSelectedCrafts.length === 0) return;
    const text = formatJobPlanClipboardText({
      jobNameEs: selectedJob.nameEs, startingLevel, actualLevel, targetLevel,
      planSummary, phases, updatedSelectedCrafts,
    });
    navigator.clipboard.writeText(text).then(() => {
      setCopiedNotification(true);
      setTimeout(() => setCopiedNotification(false), 2500);
    });
  };

  const allJobRecipes = useMemo(
    () => buildJobCatalogRecipes(jobId, actualLevel, xpMultiplier, isBoostedServer),
    [jobId, actualLevel, xpMultiplier, isBoostedServer],
  );

  const filteredRecipes = useMemo(() => {
    let list = allJobRecipes;
    if (recipeCategoryFilter === 'consumables') list = list.filter((r) => !r.isEquip);
    else if (recipeCategoryFilter === 'equipment') list = list.filter((r) => r.isEquip);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((r) => r.name.toLowerCase().includes(q) || String(r.level).includes(q));
    }
    return list;
  }, [allJobRecipes, recipeCategoryFilter, searchQuery]);

  return {
    jobId, jobLevels, selectedJob, userSavedLevel, startingLevel, targetLevel,
    startingXp, xpMultiplier, isBoostedServer, strategy, setStrategy,
    maxDailyAbsorptionRatio, setMaxDailyAbsorptionRatio, excludeByc, setExcludeByc,
    excludePebbles, setExcludePebbles, maxCostPerCraft, setMaxCostPerCraft,
    showAdvancedFilters, setShowAdvancedFilters, phases, selectedCrafts,
    viewMode, setViewMode, expandedPhases, searchQuery, setSearchQuery,
    recipeCategoryFilter, setRecipeCategoryFilter, copiedNotification, shoppingNotification,
    updatedSelectedCrafts, actualXp, actualLevel, materialsNeeded, totalXpGained,
    planSummary, allJobRecipes, filteredRecipes,
    nextMilestone: getNextMilestoneLevel(actualLevel),
    progressPercent: calculateLevelProgressionPercent(actualXp),
    handleStartingLevelChange, handleTargetLevelChange,
    handleSetTargetNextMilestone: () => setTargetLevel(getNextMilestoneLevel(startingLevel)),
    handleSetTargetPlusTen: () => setTargetLevel(Math.min(200, targetLevel + 10)),
    handleSetTarget100: () => setTargetLevel(100),
    handleSetTarget200: () => setTargetLevel(200),
    handleStartingXpChange, handleSelectJob, setXpMultiplier, setIsBoostedServer,
    handleAutoOptimize, handleAppendNextPhase, handlePhaseQuantityChange,
    handlePhaseRemoveCraft, handleRemovePhase, togglePhaseAccordion,
    handleAddOne, handleAddUntilLevel, handleQuantityChange, handleRemoveCraft,
    handleClearPlan, handleSaveAsStarting, handleExportToShoppingList, handleCopySummary,
  };
}
