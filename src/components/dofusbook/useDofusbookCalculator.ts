import { useState, useEffect, useMemo } from 'react';
import { DofusbookBuildAnalysis } from '../../types';
import {
  fetchDofusbookAnalysis,
  getActivePriceProfileId,
  saveMarketPrice,
  addDofusbookItemsToShoppingList,
} from '../../services/dofusDbService';
import {
  DofusbookSetCalculatorProps,
  DofusbookFilterStatus,
  MaterialsFilter,
  ActiveTabSection,
  DofusbookComputedData,
  ProcessedDofusbookItem,
} from './types';
import {
  loadSavedDofusbookSession,
  saveDofusbookSession,
  buildSummaryClipboardText,
} from './utils';
import { applyItemPriceUpdateToAnalysis, computeDofusbookData } from './dofusbookCompute';

export function useDofusbookCalculator({
  onNavigateToShopping,
}: DofusbookSetCalculatorProps = {}) {
  const savedSession = useMemo(() => loadSavedDofusbookSession(), []);

  const [urlInput, setUrlInput] = useState(() => savedSession?.urlInput || '');
  const [excludeDofus, setExcludeDofus] = useState(() => savedSession?.excludeDofus ?? true);
  const [excludeTrophies, setExcludeTrophies] = useState(
    () => savedSession?.excludeTrophies ?? false,
  );
  const [activeProfileId, setActiveProfileId] = useState<number>(1);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<DofusbookBuildAnalysis | null>(
    () => savedSession?.analysis ?? null,
  );
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [shoppingAddedToast, setShoppingAddedToast] = useState(false);
  const [activeTabSection, setActiveTabSection] = useState<ActiveTabSection>(
    () => savedSession?.activeTabSection ?? 'comparison',
  );
  const [showOnlyCraftable, setShowOnlyCraftable] = useState(
    () => savedSession?.showOnlyCraftable ?? false,
  );
  const [filterStatus, setFilterStatus] = useState<DofusbookFilterStatus>(
    () => savedSession?.filterStatus ?? 'all',
  );
  const [editingPriceItemId, setEditingPriceItemId] = useState<number | null>(null);
  const [tempPriceInput, setTempPriceInput] = useState<string>('');
  const [ownedItemKeys, setOwnedItemKeys] = useState<Record<string, boolean>>(
    () => savedSession?.ownedItemKeys ?? {},
  );
  const [removedItemKeys, setRemovedItemKeys] = useState<Record<string, boolean>>(
    () => savedSession?.removedItemKeys ?? {},
  );
  const [obtainedMaterialIds, setObtainedMaterialIds] = useState<Record<number, boolean>>(
    () => savedSession?.obtainedMaterialIds ?? {},
  );
  const [materialsFilter, setMaterialsFilter] = useState<MaterialsFilter>(
    () => savedSession?.materialsFilter ?? 'needed',
  );

  useEffect(() => {
    if (analysis || urlInput) {
      saveDofusbookSession({
        urlInput,
        excludeDofus,
        excludeTrophies,
        analysis,
        ownedItemKeys,
        removedItemKeys,
        activeTabSection,
        showOnlyCraftable,
        filterStatus,
        obtainedMaterialIds,
        materialsFilter,
      });
    } else {
      saveDofusbookSession(null);
    }
  }, [
    urlInput,
    excludeDofus,
    excludeTrophies,
    analysis,
    ownedItemKeys,
    removedItemKeys,
    activeTabSection,
    showOnlyCraftable,
    filterStatus,
    obtainedMaterialIds,
    materialsFilter,
  ]);

  useEffect(() => {
    const handleDatabaseUpdated = () => {
      const newActiveProfileId = getActivePriceProfileId();
      setActiveProfileId((prevProfileId) => {
        if (prevProfileId !== newActiveProfileId) {
          if (analysis && (urlInput || analysis.url)) {
            fetchDofusbookAnalysis(urlInput || analysis.url, {
              excludeDofus,
              excludeTrophies,
              profileId: newActiveProfileId,
            })
              .then((data) => setAnalysis(data))
              .catch((err) => console.warn('Error re-fetching for updated profile:', err));
          }
          return newActiveProfileId;
        }
        return prevProfileId;
      });
    };

    setActiveProfileId(getActivePriceProfileId());
    window.addEventListener('dofus_database_updated', handleDatabaseUpdated);
    return () => window.removeEventListener('dofus_database_updated', handleDatabaseUpdated);
  }, [analysis, urlInput, excludeDofus, excludeTrophies]);

  const handleAnalyze = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl || urlInput).trim();
    if (!targetUrl) {
      setError('Por favor ingresa un enlace de Dofusbook o código de build.');
      return;
    }

    setError(null);
    setIsLoading(true);
    try {
      const data = await fetchDofusbookAnalysis(targetUrl, {
        excludeDofus,
        excludeTrophies,
        profileId: activeProfileId,
      });
      setAnalysis(data);
      setOwnedItemKeys({});
      setRemovedItemKeys({});
      setObtainedMaterialIds({});
      if (overrideUrl) setUrlInput(overrideUrl);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Error al analizar el enlace de Dofusbook. Asegúrate de que el set sea público.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const toggleExcludeDofus = async () => {
    const nextVal = !excludeDofus;
    setExcludeDofus(nextVal);
    if (analysis && (urlInput || analysis.url)) {
      try {
        setIsLoading(true);
        const data = await fetchDofusbookAnalysis(urlInput || analysis.url, {
          excludeDofus: nextVal,
          excludeTrophies,
          profileId: activeProfileId,
        });
        setAnalysis(data);
      } catch (err) {
        console.warn(err);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const toggleExcludeTrophies = async () => {
    const nextVal = !excludeTrophies;
    setExcludeTrophies(nextVal);
    if (analysis && (urlInput || analysis.url)) {
      try {
        setIsLoading(true);
        const data = await fetchDofusbookAnalysis(urlInput || analysis.url, {
          excludeDofus,
          excludeTrophies: nextVal,
          profileId: activeProfileId,
        });
        setAnalysis(data);
      } catch (err) {
        console.warn(err);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const toggleItemExpand = (key: string) =>
    setExpandedItems((prev) => ({ ...prev, [key]: !prev[key] }));

  const expandAllRecipes = (itemsToExpand: ProcessedDofusbookItem[]) => {
    const next: Record<string, boolean> = {};
    itemsToExpand.forEach((it, idx) => {
      const itemKey = it.key || `${it.slotName}-${it.id || idx}`;
      if (it.ingredientsBreakdown.length > 0) next[itemKey] = true;
    });
    setExpandedItems(next);
  };

  const collapseAllRecipes = () => setExpandedItems({});

  const toggleItemOwned = (key: string) => {
    setOwnedItemKeys((prev) => {
      const next = { ...prev };
      if (prev[key]) delete next[key];
      else next[key] = true;
      return next;
    });
    if (removedItemKeys[key]) {
      setRemovedItemKeys((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const toggleItemRemoved = (key: string) => {
    setRemovedItemKeys((prev) => {
      const next = { ...prev };
      if (prev[key]) delete next[key];
      else next[key] = true;
      return next;
    });
    if (ownedItemKeys[key]) {
      setOwnedItemKeys((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const restoreItem = (key: string) =>
    setRemovedItemKeys((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });

  const restoreAllRemoved = () => setRemovedItemKeys({});

  const removeOwnedItems = () => {
    if (!analysis) return;
    const newRemoved = { ...removedItemKeys };
    const newOwned = { ...ownedItemKeys };
    analysis.items.forEach((it, idx) => {
      const key = `${it.slotName}-${it.id || idx}`;
      if (ownedItemKeys[key]) {
        newRemoved[key] = true;
        delete newOwned[key];
      }
    });
    setRemovedItemKeys(newRemoved);
    setOwnedItemKeys(newOwned);
  };

  const markAllAsOwned = () => {
    if (!analysis) return;
    const newOwned: Record<string, boolean> = {};
    analysis.items.forEach((it, idx) => {
      const key = `${it.slotName}-${it.id || idx}`;
      if (!removedItemKeys[key]) newOwned[key] = true;
    });
    setOwnedItemKeys(newOwned);
  };

  const resetAllStatuses = () => {
    setOwnedItemKeys({});
    setRemovedItemKeys({});
    setObtainedMaterialIds({});
  };

  const toggleMaterialObtained = (itemId: number) =>
    setObtainedMaterialIds((prev) => {
      const next = { ...prev };
      if (next[itemId]) delete next[itemId];
      else next[itemId] = true;
      return next;
    });

  const computedData = useMemo<DofusbookComputedData>(
    () =>
      computeDofusbookData({
        analysis,
        ownedItemKeys,
        removedItemKeys,
        obtainedMaterialIds,
        excludeDofus,
        excludeTrophies,
      }),
    [analysis, ownedItemKeys, removedItemKeys, obtainedMaterialIds, excludeDofus, excludeTrophies],
  );

  const markAllMaterialsAsObtained = () => {
    if (!analysis) return;
    const next: Record<number, boolean> = {};
    computedData.consolidatedIngredients.forEach((mat) => {
      next[mat.itemId] = true;
    });
    setObtainedMaterialIds(next);
  };

  const resetObtainedMaterials = () => setObtainedMaterialIds({});

  const handleClearSet = () => {
    setAnalysis(null);
    setUrlInput('');
    setOwnedItemKeys({});
    setRemovedItemKeys({});
    setObtainedMaterialIds({});
    setMaterialsFilter('needed');
    setError(null);
    saveDofusbookSession(null);
  };

  const handleSavePrice = async (itemId: number, price: number) => {
    try {
      await saveMarketPrice(itemId, price);
      if (analysis) {
        setAnalysis((prev) => (prev ? applyItemPriceUpdateToAnalysis(prev, itemId, price) : prev));
      }
    } catch (err) {
      console.error('Error saving price:', err);
    } finally {
      setEditingPriceItemId(null);
    }
  };

  const handleSendToShoppingList = () => {
    if (!analysis) return;
    const itemsToAdd = computedData.items
      .filter((it) => {
        if (!it.item || it.isOwned || it.isRemoved) return false;
        if (it.isDofus && excludeDofus) return false;
        if (it.isTrophy && excludeTrophies) return false;
        return it.isCraftable && it.cheaperOption === 'craft';
      })
      .map((it) => ({ item: it.item!, recipe: it.recipe, quantity: 1 }));

    if (itemsToAdd.length === 0) {
      const fallbackToAdd = computedData.items
        .filter((it) => it.item && it.isCraftable && !it.isOwned && !it.isRemoved)
        .map((it) => ({ item: it.item!, recipe: it.recipe, quantity: 1 }));
      if (fallbackToAdd.length > 0) addDofusbookItemsToShoppingList(fallbackToAdd);
    } else {
      addDofusbookItemsToShoppingList(itemsToAdd);
    }
    setShoppingAddedToast(true);
    setTimeout(() => setShoppingAddedToast(false), 3500);
  };

  const handleCopySummary = () => {
    if (!analysis) return;
    navigator.clipboard.writeText(buildSummaryClipboardText(analysis, computedData));
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  const filteredItems = useMemo(() => {
    return computedData.items.filter((it) => {
      if (showOnlyCraftable && !it.isCraftable) return false;
      if (filterStatus === 'needed') return !it.isOwned && !it.isRemoved;
      if (filterStatus === 'owned') return it.isOwned;
      if (filterStatus === 'removed') return it.isRemoved;
      return !it.isRemoved;
    });
  }, [computedData.items, showOnlyCraftable, filterStatus]);

  return {
    urlInput,
    setUrlInput,
    excludeDofus,
    excludeTrophies,
    isLoading,
    error,
    analysis,
    expandedItems,
    copiedSummary,
    shoppingAddedToast,
    activeTabSection,
    setActiveTabSection,
    showOnlyCraftable,
    setShowOnlyCraftable,
    filterStatus,
    setFilterStatus,
    editingPriceItemId,
    setEditingPriceItemId,
    tempPriceInput,
    setTempPriceInput,
    ownedItemKeys,
    removedItemKeys,
    obtainedMaterialIds,
    materialsFilter,
    setMaterialsFilter,
    computedData,
    filteredItems,
    handleAnalyze,
    toggleExcludeDofus,
    toggleExcludeTrophies,
    toggleItemExpand,
    expandAllRecipes: () => expandAllRecipes(filteredItems),
    collapseAllRecipes,
    toggleItemOwned,
    toggleItemRemoved,
    restoreItem,
    restoreAllRemoved,
    removeOwnedItems,
    markAllAsOwned,
    resetAllStatuses,
    toggleMaterialObtained,
    markAllMaterialsAsObtained,
    resetObtainedMaterials,
    handleClearSet,
    handleSavePrice,
    handleSendToShoppingList,
    handleCopySummary,
    onNavigateToShopping,
  };
}
