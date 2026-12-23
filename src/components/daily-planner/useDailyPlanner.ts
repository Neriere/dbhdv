import { useState, useMemo, useEffect } from 'react';
import { useUserJobs } from '../../hooks/useUserJobs';
import { useMarketPrices } from '../../hooks/useMarketPrices';
import { useBankInventory } from '../../hooks/useBankInventory';
import { PresetCraftableItem, DEFAULT_INGREDIENT_PRICES } from '../../data/presetCraftableItems';
import { getCraftableItemsSnapshot, addToShoppingList } from '../../services/dofusDbService';
import { isOmittedItem, isClassItem } from '../../data/dofusJobs';
import {
  getStoredSalesVolumeMap,
  fetchAndSyncSalesVolume,
  SalesVolumeMap,
} from '../../services/salesVolumeService';
import { copyItemNameToClipboard } from '../../utils/clipboardUtils';
import {
  DailyCraftPlannerProps,
  OptimizationMode,
  MarketChannel,
  PlannedCraftItem,
  PostedCraftItem,
  StoredPlannerConfig,
  CONFIG_STORAGE_KEY,
  POSTED_STORAGE_KEY,
} from './types';
import { getStoredPlannerConfig } from './utils';
import {
  evaluateCandidatePool,
  solvePlannedCrafts,
  calculateMaterialsSummary,
} from './solver';
import {
  computePostedSummary,
  computePlannerSummary,
  formatMaterialsClipboardText,
  preparePostedCraftEntry,
} from './dailyPlannerHelpers';

export function useDailyPlanner({
  onSelectRecipeForCalculator,
  onNavigateToShopping,
}: DailyCraftPlannerProps) {
  const initialSaved = useMemo(() => getStoredPlannerConfig(), []);

  const [budget, setBudget] = useState<number>(() =>
    typeof initialSaved.budget === 'number' && initialSaved.budget > 0 ? initialSaved.budget : 10_000_000,
  );
  const [budgetInput, setBudgetInput] = useState<string>(
    () => initialSaved.budgetInput || (initialSaved.budget ? String(initialSaved.budget) : '10000000'),
  );
  const [optimizationMode, setOptimizationMode] = useState<OptimizationMode>(
    () => initialSaved.optimizationMode || 'balanced',
  );
  const [marketChannel, setMarketChannel] = useState<MarketChannel>(
    () => initialSaved.marketChannel || 'multichannel',
  );
  const [targetDays, setTargetDays] = useState<number>(() =>
    typeof initialSaved.targetDays === 'number' ? initialSaved.targetDays : 1.0,
  );
  const [maxEquipSlots, setMaxEquipSlots] = useState<number>(() =>
    typeof initialSaved.maxEquipSlots === 'number' ? initialSaved.maxEquipSlots : 150,
  );
  const [maxConsumableSlots, setMaxConsumableSlots] = useState<number>(() =>
    typeof initialSaved.maxConsumableSlots === 'number' ? initialSaved.maxConsumableSlots : 100,
  );
  const [maxResourceSlots, setMaxResourceSlots] = useState<number>(() =>
    typeof initialSaved.maxResourceSlots === 'number' ? initialSaved.maxResourceSlots : 100,
  );
  const [maxBudgetShare, setMaxBudgetShare] = useState<number>(() =>
    typeof initialSaved.maxBudgetShare === 'number' && initialSaved.maxBudgetShare > 0
      ? initialSaved.maxBudgetShare
      : 0.2,
  );
  const [maxMarketShare, setMaxMarketShare] = useState<number>(() =>
    typeof initialSaved.maxMarketShare === 'number' ? initialSaved.maxMarketShare : 0.1,
  );
  const [onlyMyJobs, setOnlyMyJobs] = useState<boolean>(() =>
    typeof initialSaved.onlyMyJobs === 'boolean' ? initialSaved.onlyMyJobs : true,
  );
  const [requireSalesHistory, setRequireSalesHistory] = useState<boolean>(() =>
    typeof initialSaved.requireSalesHistory === 'boolean' ? initialSaved.requireSalesHistory : true,
  );
  const [filterOutliers, setFilterOutliers] = useState<boolean>(() =>
    typeof initialSaved.filterOutliers === 'boolean' ? initialSaved.filterOutliers : true,
  );
  const [selectedJobFilter, setSelectedJobFilter] = useState<number | 'all'>(() =>
    initialSaved.selectedJobFilter !== undefined ? initialSaved.selectedJobFilter : 'all',
  );
  const [minRoiFilter, setMinRoiFilter] = useState<number>(() =>
    typeof initialSaved.minRoiFilter === 'number' ? initialSaved.minRoiFilter : 15,
  );
  const [minDailySales, setMinDailySales] = useState<number>(() =>
    typeof initialSaved.minDailySales === 'number' ? initialSaved.minDailySales : 0,
  );
  const [excludedItemIds, setExcludedItemIds] = useState<Set<number>>(() =>
    Array.isArray(initialSaved.excludedItemIds) ? new Set(initialSaved.excludedItemIds) : new Set(),
  );
  const [manualUnitsOverride, setManualUnitsOverride] = useState<Record<number, number>>(() =>
    initialSaved.manualUnitsOverride && typeof initialSaved.manualUnitsOverride === 'object'
      ? initialSaved.manualUnitsOverride
      : {},
  );
  const [isJobsModalOpen, setIsJobsModalOpen] = useState(false);
  const [copiedItemNameId, setCopiedItemNameId] = useState<number | null>(null);
  const [addedAllNotice, setAddedAllNotice] = useState(false);
  const [showMaterialsDrawer, setShowMaterialsDrawer] = useState<boolean>(() =>
    typeof initialSaved.showMaterialsDrawer === 'boolean' ? initialSaved.showMaterialsDrawer : false,
  );
  const [copiedMaterialsNotice, setCopiedMaterialsNotice] = useState<boolean>(false);
  const [recentSalesOnly, setRecentSalesOnly] = useState<boolean>(() =>
    typeof initialSaved.recentSalesOnly === 'boolean' ? initialSaved.recentSalesOnly : true,
  );
  const [useBankResources, setUseBankResources] = useState<boolean>(() =>
    typeof initialSaved.useBankResources === 'boolean' ? initialSaved.useBankResources : true,
  );

  const { bankQtyMap, updateBankItem } = useBankInventory();
  const [postedCrafts, setPostedCrafts] = useState<PostedCraftItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(POSTED_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [showPostedDrawer, setShowPostedDrawer] = useState<boolean>(() =>
    typeof initialSaved.showPostedDrawer === 'boolean' ? initialSaved.showPostedDrawer : true,
  );
  const [justPostedNotice, setJustPostedNotice] = useState<string | null>(null);

  const handleSelectRecipeById = (itemId: number) => {
    const found = (getCraftableItemsSnapshot() as PresetCraftableItem[]).find((i) => i.id === itemId);
    if (found) onSelectRecipeForCalculator(found);
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const cfg: StoredPlannerConfig = {
        budget, budgetInput, maxBudgetShare, optimizationMode, marketChannel,
        targetDays, maxEquipSlots, maxConsumableSlots, maxResourceSlots, maxMarketShare,
        onlyMyJobs, requireSalesHistory, recentSalesOnly, filterOutliers, selectedJobFilter,
        minRoiFilter, minDailySales, excludedItemIds: Array.from(excludedItemIds),
        manualUnitsOverride, showPostedDrawer, showMaterialsDrawer, useBankResources,
      };
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(cfg));
    } catch (e) {
      console.warn('[DailyCraftPlanner] Error guardando configuración:', e);
    }
  }, [
    budget, budgetInput, maxBudgetShare, optimizationMode, marketChannel,
    targetDays, maxEquipSlots, maxConsumableSlots, maxResourceSlots, maxMarketShare,
    onlyMyJobs, requireSalesHistory, recentSalesOnly, filterOutliers, selectedJobFilter,
    minRoiFilter, minDailySales, excludedItemIds, manualUnitsOverride,
    showPostedDrawer, showMaterialsDrawer, useBankResources,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(POSTED_STORAGE_KEY, JSON.stringify(postedCrafts));
    } catch (e) {
      console.warn('[DailyCraftPlanner] Error guardando postedCrafts:', e);
    }
  }, [postedCrafts]);

  const postedSummary = useMemo(() => computePostedSummary(postedCrafts), [postedCrafts]);
  const postedItemIds = useMemo(() => new Set(postedCrafts.map((c) => c.itemId)), [postedCrafts]);
  const effectiveBudget = Math.max(0, budget);

  const { settings: userJobSettings, canCraft } = useUserJobs();
  const { marketPrices: basePrices } = useMarketPrices();
  const [salesVolumeMap, setSalesVolumeMap] = useState<SalesVolumeMap>(() =>
    getStoredSalesVolumeMap(),
  );

  useEffect(() => {
    fetchAndSyncSalesVolume()
      .then((remoteMap) => {
        if (remoteMap && Object.keys(remoteMap).length > 0) setSalesVolumeMap(remoteMap);
      })
      .catch((err) => console.warn('[DailyCraftPlanner] Error sincronizando volúmenes:', err));

    const handleSalesVolumeUpdate = () => setSalesVolumeMap(getStoredSalesVolumeMap());
    window.addEventListener('dofus_sales_volume_updated', handleSalesVolumeUpdate);
    window.addEventListener('dofus_database_updated', handleSalesVolumeUpdate);
    return () => {
      window.removeEventListener('dofus_sales_volume_updated', handleSalesVolumeUpdate);
      window.removeEventListener('dofus_database_updated', handleSalesVolumeUpdate);
    };
  }, []);

  const marketPrices = useMemo(() => ({ ...DEFAULT_INGREDIENT_PRICES, ...basePrices }), [basePrices]);
  const allCraftableItems = useMemo(() => {
    const raw = getCraftableItemsSnapshot() as PresetCraftableItem[];
    return raw.filter((item) => !isOmittedItem(item) && !isClassItem(item));
  }, []);

  const handleBudgetChange = (raw: string) => {
    const clean = raw.replace(/[^0-9]/g, '');
    setBudgetInput(clean);
    const num = parseInt(clean, 10);
    if (!Number.isNaN(num) && num >= 0) setBudget(num);
  };

  const handleApplyPresetBudget = (val: number) => {
    setBudget(val);
    setBudgetInput(String(val));
  };

  const candidatePool = useMemo(
    () =>
      evaluateCandidatePool({
        allCraftableItems, excludedItemIds, postedItemIds, marketChannel, selectedJobFilter,
        userJobSettings, canCraft, onlyMyJobs, marketPrices, budget, maxBudgetShare,
        salesVolumeMap, requireSalesHistory, recentSalesOnly, minDailySales,
        filterOutliers, minRoiFilter, optimizationMode,
      }),
    [
      allCraftableItems, excludedItemIds, postedItemIds, selectedJobFilter, onlyMyJobs,
      userJobSettings, canCraft, marketPrices, budget, maxBudgetShare, minRoiFilter,
      minDailySales, requireSalesHistory, recentSalesOnly, filterOutliers, marketChannel,
      salesVolumeMap, optimizationMode,
    ],
  );

  const plannedCrafts = useMemo(
    () =>
      solvePlannedCrafts({
        effectiveBudget, budget, candidatePool, marketChannel, maxEquipSlots,
        maxConsumableSlots, maxResourceSlots, postedSummary, manualUnitsOverride,
        targetDays, maxBudgetShare, maxMarketShare,
      }),
    [
      budget, effectiveBudget, postedSummary, maxEquipSlots, maxConsumableSlots,
      maxResourceSlots, marketChannel, candidatePool, targetDays, maxBudgetShare,
      maxMarketShare, manualUnitsOverride,
    ],
  );

  const summary = useMemo(
    () => computePlannerSummary(plannedCrafts, budget, postedSummary),
    [plannedCrafts, budget, postedSummary],
  );

  const materialsSummary = useMemo(
    () => calculateMaterialsSummary(plannedCrafts, marketPrices, useBankResources, bankQtyMap),
    [plannedCrafts, marketPrices, useBankResources, bankQtyMap],
  );

  const handleCopyMaterialsList = () => {
    if (!materialsSummary) return;
    copyItemNameToClipboard(
      formatMaterialsClipboardText(plannedCrafts, summary, materialsSummary, useBankResources),
    );
    setCopiedMaterialsNotice(true);
    setTimeout(() => setCopiedMaterialsNotice(false), 2000);
  };

  const handleAddAllToShoppingList = () => {
    if (plannedCrafts.length === 0) return;
    plannedCrafts.forEach((craft) => addToShoppingList(craft.item, craft.recommendedUnits));
    setAddedAllNotice(true);
    setTimeout(() => setAddedAllNotice(false), 2500);
    if (onNavigateToShopping) setTimeout(() => onNavigateToShopping(), 700);
  };

  const handleDiscardItem = (itemId: number) => {
    setExcludedItemIds((prev) => new Set(prev).add(itemId));
    setManualUnitsOverride((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  const handleAdjustUnits = (itemId: number, delta: number) => {
    const existing = plannedCrafts.find((c) => c.item.id === itemId);
    const current = manualUnitsOverride[itemId] ?? existing?.recommendedUnits ?? 1;
    setManualUnitsOverride((prev) => ({ ...prev, [itemId]: Math.max(1, current + delta) }));
  };

  const handleCopyName = (id: number, name: string) => {
    void copyItemNameToClipboard(name);
    setCopiedItemNameId(id);
    setTimeout(() => setCopiedItemNameId(null), 1500);
  };

  const handleMarkAsPosted = (craft: PlannedCraftItem) => {
    const prepared = preparePostedCraftEntry({
      craft,
      manualQty: manualUnitsOverride[craft.item.id],
      useBankResources,
      bankQtyMap,
      marketPrices,
    });
    Object.entries(prepared.deductedBankMaterials).forEach(([idStr, qty]) => {
      const ingId = Number(idStr);
      updateBankItem(ingId, Math.max(0, (bankQtyMap[ingId] || 0) - qty));
    });

    setPostedCrafts((prev) => [...prev.filter((p) => p.itemId !== craft.item.id), prepared.newPosted]);
    setManualUnitsOverride((prev) => {
      const next = { ...prev };
      delete next[craft.item.id];
      return next;
    });
    setBudget((prev) => {
      const next = Math.max(0, prev - prepared.kamasSpent);
      setBudgetInput(String(next));
      return next;
    });

    const bankMsg =
      prepared.totalItemsDeducted > 0
        ? ` | -${prepared.totalItemsDeducted} recursos de Banco (ahorro: ~${prepared.bankKamasSaved.toLocaleString('es-ES')} K)`
        : '';
    setJustPostedNotice(
      `"${prepared.itemName}" puesto en HDV (${prepared.units}x, -${prepared.kamasSpent.toLocaleString('es-ES')} K)${bankMsg}`,
    );
    setTimeout(() => setJustPostedNotice(null), 4000);
  };

  const handleUndoPosted = (itemId: number) => {
    const craftToUndo = postedCrafts.find((c) => c.itemId === itemId);
    if (!craftToUndo) return;
    if (craftToUndo.deductedBankMaterials) {
      Object.entries(craftToUndo.deductedBankMaterials).forEach(([idStr, qty]) => {
        const ingId = Number(idStr);
        updateBankItem(ingId, (bankQtyMap[ingId] || 0) + qty);
      });
    }
    const restoredKamas =
      typeof craftToUndo.spentKamas === 'number'
        ? craftToUndo.spentKamas
        : craftToUndo.totalCraftCost;
    setBudget((prev) => {
      const next = prev + restoredKamas;
      setBudgetInput(String(next));
      return next;
    });
    setPostedCrafts((prev) => prev.filter((c) => c.itemId !== itemId));
  };

  const handleClearAllPosted = () => {
    if (postedCrafts.length === 0) return;
    if (
      window.confirm(
        '¿Deseas reiniciar la lista de objetos puestos en HDV, restaurar los recursos descontados y recuperar las kamas gastadas?',
      )
    ) {
      let totalRestoredKamas = 0;
      for (const craft of postedCrafts) {
        if (craft.deductedBankMaterials) {
          Object.entries(craft.deductedBankMaterials).forEach(([idStr, qty]) => {
            const ingId = Number(idStr);
            updateBankItem(ingId, (bankQtyMap[ingId] || 0) + qty);
          });
        }
        totalRestoredKamas +=
          typeof craft.spentKamas === 'number' ? craft.spentKamas : craft.totalCraftCost;
      }
      setBudget((prev) => {
        const next = prev + totalRestoredKamas;
        setBudgetInput(String(next));
        return next;
      });
      setPostedCrafts([]);
    }
  };

  const handleResetAllFilters = () => {
    if (window.confirm('¿Deseas restablecer todos los filtros y presupuesto a los valores por defecto?')) {
      setBudget(10_000_000);
      setBudgetInput('10000000');
      setMaxBudgetShare(0.2);
      setOptimizationMode('balanced');
      setMarketChannel('multichannel');
      setTargetDays(1.0);
      setMaxEquipSlots(150);
      setMaxConsumableSlots(100);
      setMaxResourceSlots(100);
      setMaxMarketShare(0.1);
      setOnlyMyJobs(true);
      setRequireSalesHistory(true);
      setRecentSalesOnly(true);
      setFilterOutliers(true);
      setSelectedJobFilter('all');
      setMinRoiFilter(15);
      setMinDailySales(0);
      setExcludedItemIds(new Set());
      setManualUnitsOverride({});
      try {
        localStorage.removeItem(CONFIG_STORAGE_KEY);
      } catch (e) {
        console.warn('[DailyCraftPlanner] Error borrando configuración:', e);
      }
    }
  };

  return {
    budget, budgetInput, handleBudgetChange, handleApplyPresetBudget,
    optimizationMode, setOptimizationMode, marketChannel, setMarketChannel,
    targetDays, setTargetDays, maxEquipSlots, setMaxEquipSlots,
    maxConsumableSlots, setMaxConsumableSlots, maxResourceSlots, setMaxResourceSlots,
    maxBudgetShare, setMaxBudgetShare, maxMarketShare, setMaxMarketShare,
    onlyMyJobs, setOnlyMyJobs, requireSalesHistory, setRequireSalesHistory,
    recentSalesOnly, setRecentSalesOnly, filterOutliers, setFilterOutliers,
    selectedJobFilter, setSelectedJobFilter, minRoiFilter, setMinRoiFilter,
    minDailySales, setMinDailySales, excludedItemIds, setExcludedItemIds,
    manualUnitsOverride, handleAdjustUnits, isJobsModalOpen, setIsJobsModalOpen,
    copiedItemNameId, handleCopyName, addedAllNotice, handleAddAllToShoppingList,
    showMaterialsDrawer, setShowMaterialsDrawer, copiedMaterialsNotice, handleCopyMaterialsList,
    useBankResources, setUseBankResources, bankQtyMap, postedCrafts, postedSummary,
    showPostedDrawer, setShowPostedDrawer, justPostedNotice, plannedCrafts,
    summary, materialsSummary, handleDiscardItem, handleMarkAsPosted,
    handleUndoPosted, handleClearAllPosted, handleResetAllFilters,
    handleSelectRecipeById, marketPrices,
  };
}
