import { useState, useEffect, useMemo } from 'react';
import { DofusItem, RecipeTreeNode } from '../../types';
import { isOmittedItem, isClassItem } from '../../data/dofusJobs';
import { PRESET_CRAFTABLE_ITEMS, PresetCraftableItem } from '../../data/presetCraftableItems';
import {
  getCraftableItemsSnapshot,
  buildRecipeTree,
  calculateTreeCraftCost,
  getItemName,
  resolveMissingItemNamesInBatch,
  triggerLivePriceSync,
  clearRecipeTreeCache,
} from '../../services/dofusDbService';
import { getStoredSalesVolumeMap, ItemSalesVolume } from '../../services/salesVolumeService';
import { useMarketPrices } from '../../hooks/useMarketPrices';
import { useUserJobs } from '../../hooks/useUserJobs';
import { getStoredBycMethods, saveStoredBycMethod } from '../../services/bycCostService';
import {
  mergeMarketPricesWithQuotations,
  mergePriceUpdatedAtWithQuotations,
  computeRecipeMetricsMap,
  filterAndSortRecipes,
} from './recipeCatalogHelpers';

export function useRecipeCalculator(initialSelectedItem?: DofusItem | null) {
  const [isDetailView, setIsDetailView] = useState<boolean>(Boolean(initialSelectedItem));
  const [selectedJobId, setSelectedJobId] = useState<number | 'all'>('all');
  const [minLevel, setMinLevel] = useState<number | ''>(1);
  const [maxLevel, setMaxLevel] = useState<number | ''>(200);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('daily_flow_desc');
  const [onlyProfitable, setOnlyProfitable] = useState<boolean>(false);
  const [minProfitKamas, setMinProfitKamas] = useState<number | ''>('');
  const [quotationFilter, setQuotationFilter] = useState<'all' | 'quoted' | 'unquoted'>('all');
  const [minDailySales, setMinDailySales] = useState<number | ''>('');
  const [onlyWithSalesData, setOnlyWithSalesData] = useState<boolean>(false);
  const [onlyFullyPricedIngredients, setOnlyFullyPricedIngredients] = useState<boolean>(false);
  const [minRoi, setMinRoi] = useState<number | ''>('');
  const [maxCraftCost, setMaxCraftCost] = useState<number | ''>('');
  const [itemForQuickQuote, setItemForQuickQuote] = useState<PresetCraftableItem | null>(null);

  const { marketPrices: basePrices, priceUpdatedAt, updatePrice, refreshPrices, activeProfileId } =
    useMarketPrices();
  const { isEnabled: isUserJobsEnabled, canCraft: canUserCraft } = useUserJobs();

  const [activePresetItem, setActivePresetItem] = useState<PresetCraftableItem | null>(
    PRESET_CRAFTABLE_ITEMS[0],
  );
  const [recipeTree, setRecipeTree] = useState<RecipeTreeNode | null>(null);
  const [loadingTree, setLoadingTree] = useState<boolean>(false);
  const [itemForHistory, setItemForHistory] = useState<DofusItem | null>(null);
  const [activeSalePrice, setActiveSalePrice] = useState<number | ''>('');
  const [salePriceDraft, setSalePriceDraft] = useState<string>('');
  const [treeExpandTrigger, setTreeExpandTrigger] = useState<{ trigger: number; expand: boolean }>({
    trigger: 0,
    expand: false,
  });
  const [salesVolumeMap, setSalesVolumeMap] = useState<Record<number, ItemSalesVolume>>(() =>
    getStoredSalesVolumeMap(),
  );

  const marketPrices = useMemo(
    () => mergeMarketPricesWithQuotations(basePrices, salesVolumeMap),
    [basePrices, salesVolumeMap],
  );

  const effectivePriceUpdatedAt = useMemo(
    () => mergePriceUpdatedAtWithQuotations(priceUpdatedAt, basePrices, salesVolumeMap),
    [priceUpdatedAt, basePrices, salesVolumeMap],
  );

  const [selectedBycMethods, setSelectedBycMethods] = useState<
    Record<number, 'direct' | 'fragments' | 'map'>
  >(() => getStoredBycMethods());

  useEffect(() => {
    const handleVolumeUpdated = () => setSalesVolumeMap(getStoredSalesVolumeMap());
    const handleBycChange = () => setSelectedBycMethods(getStoredBycMethods());
    window.addEventListener('dofus_sales_volume_updated', handleVolumeUpdated);
    window.addEventListener('dofus_byc_method_changed', handleBycChange);
    window.addEventListener('dofus_profile_changed', handleBycChange);
    return () => {
      window.removeEventListener('dofus_sales_volume_updated', handleVolumeUpdated);
      window.removeEventListener('dofus_byc_method_changed', handleBycChange);
      window.removeEventListener('dofus_profile_changed', handleBycChange);
    };
  }, []);

  const handleSelectBycMethod = (itemId: number, method: 'direct' | 'fragments' | 'map') => {
    saveStoredBycMethod(itemId, method);
    setSelectedBycMethods((prev) => ({ ...prev, [itemId]: method }));
  };

  const handlePriceChange = (itemId: number, newPrice: number) => {
    void updatePrice(itemId, newPrice);
  };

  const handleCommitSalePrice = (val: string) => {
    const parsed = Number(val);
    if (!Number.isNaN(parsed) && parsed >= 0 && activePresetItem) {
      setActiveSalePrice(parsed);
      void updatePrice(activePresetItem.id, parsed);
    }
  };

  useEffect(() => {
    if (!initialSelectedItem) return;
    const snap = getCraftableItemsSnapshot() as PresetCraftableItem[];
    const found = snap.find((i) => i.id === initialSelectedItem.id);
    if (found) {
      setActivePresetItem(found);
      setIsDetailView(true);
    } else {
      const tempPreset: PresetCraftableItem = {
        ...initialSelectedItem,
        jobId: 0,
        jobNameEs: initialSelectedItem.type?.name?.es || 'Receta',
        defaultMarketSalePrice: 0,
        recipeData: (initialSelectedItem as typeof initialSelectedItem & { recipeData?: PresetCraftableItem['recipeData'] }).recipeData || {
          id: 0,
          resultId: initialSelectedItem.id,
          ingredientIds: [],
          quantities: [],
        },
      };
      setActivePresetItem(tempPreset);
      setIsDetailView(true);
    }
  }, [initialSelectedItem]);

  useEffect(() => {
    if (!activePresetItem) return;
    const currentStored = marketPrices[activePresetItem.id];
    if (typeof currentStored === 'number' && currentStored > 0) {
      setActiveSalePrice(currentStored);
      setSalePriceDraft(String(currentStored));
    } else {
      setActiveSalePrice('');
      setSalePriceDraft('');
    }
  }, [activePresetItem?.id, marketPrices]);

  const [recipeTreeVersion, setRecipeTreeVersion] = useState<number>(0);
  const [isSyncingLive, setIsSyncingLive] = useState<boolean>(false);
  const [lastSyncNotice, setLastSyncNotice] = useState<string | null>(null);

  useEffect(() => {
    let noticeTimeout: ReturnType<typeof setTimeout> | null = null;
    let lastPriceEventTime = 0;

    const handlePriceUpdate = (e?: Event) => {
      lastPriceEventTime = Date.now();
      clearRecipeTreeCache();
      setRecipeTreeVersion((v) => v + 1);
      const customEvent = e as CustomEvent<{ count?: number }>;
      if (customEvent?.detail?.count && customEvent.detail.count > 0) {
        setLastSyncNotice(`${customEvent.detail.count} precio(s) actualizados.`);
        if (noticeTimeout) clearTimeout(noticeTimeout);
        noticeTimeout = setTimeout(() => setLastSyncNotice(null), 4000);
      }
    };

    const handleDatabaseUpdate = () => {
      if (Date.now() - lastPriceEventTime < 100) return;
      clearRecipeTreeCache();
      setRecipeTreeVersion((v) => v + 1);
    };

    window.addEventListener('dofus_prices_updated', handlePriceUpdate);
    window.addEventListener('dofus_database_updated', handleDatabaseUpdate);
    return () => {
      if (noticeTimeout) clearTimeout(noticeTimeout);
      window.removeEventListener('dofus_prices_updated', handlePriceUpdate);
      window.removeEventListener('dofus_database_updated', handleDatabaseUpdate);
    };
  }, []);

  const handleManualSync = async () => {
    if (isSyncingLive) return;
    setIsSyncingLive(true);
    try {
      clearRecipeTreeCache();
      const updatedCount = await triggerLivePriceSync(true);
      setLastSyncNotice(
        updatedCount > 0
          ? `${updatedCount} precios actualizados del mercadillo.`
          : 'Precios al día con el servidor',
      );
      setTimeout(() => setLastSyncNotice(null), 3500);
    } catch {
      setLastSyncNotice('Error de conexión');
      setTimeout(() => setLastSyncNotice(null), 3000);
    } finally {
      setIsSyncingLive(false);
    }
  };

  useEffect(() => {
    let isCancelled = false;
    if (activePresetItem) {
      setLoadingTree(true);
      clearRecipeTreeCache();
      buildRecipeTree(activePresetItem.id, 1, 0, 5, new Set(), marketPrices)
        .then((tree) => {
          if (!isCancelled) {
            setRecipeTree(tree);
            setLoadingTree(false);
          }
        })
        .catch((error) => {
          console.error('Error cargando el árbol de receta:', error);
          if (!isCancelled) setLoadingTree(false);
        });
    } else {
      setRecipeTree(null);
    }
    return () => {
      isCancelled = true;
    };
  }, [activePresetItem?.id, recipeTreeVersion, marketPrices]);

  const allCraftableItems: PresetCraftableItem[] = useMemo(() => {
    const raw = getCraftableItemsSnapshot() as PresetCraftableItem[];
    return raw.filter((item) => !isOmittedItem(item) && !isClassItem(item));
  }, []);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(24);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    selectedJobId, minLevel, maxLevel, searchTerm, sortBy, onlyProfitable,
    minProfitKamas, quotationFilter, minDailySales, onlyWithSalesData,
    onlyFullyPricedIngredients, minRoi, maxCraftCost, itemsPerPage, isUserJobsEnabled,
  ]);

  const quotedCount = useMemo(
    () => allCraftableItems.filter((item) => (marketPrices[item.id] || 0) > 0).length,
    [allCraftableItems, marketPrices],
  );

  const handleResetFilters = () => {
    setSelectedJobId('all');
    setMinLevel(1);
    setMaxLevel(200);
    setSearchTerm('');
    setSortBy('daily_flow_desc');
    setOnlyProfitable(false);
    setMinProfitKamas('');
    setQuotationFilter('all');
    setMinDailySales('');
    setOnlyWithSalesData(false);
    setOnlyFullyPricedIngredients(false);
    setMinRoi('');
    setMaxCraftCost('');
  };

  const hasActiveFilters = useMemo(
    () =>
      selectedJobId !== 'all' ||
      (minLevel !== 1 && minLevel !== '') ||
      (maxLevel !== 200 && maxLevel !== '') ||
      searchTerm.trim() !== '' ||
      onlyProfitable ||
      (minProfitKamas !== '' && minProfitKamas > 0) ||
      quotationFilter !== 'all' ||
      minDailySales !== '' ||
      onlyWithSalesData ||
      onlyFullyPricedIngredients ||
      minRoi !== '' ||
      maxCraftCost !== '',
    [
      selectedJobId, minLevel, maxLevel, searchTerm, onlyProfitable,
      minProfitKamas, quotationFilter, minDailySales, onlyWithSalesData,
      onlyFullyPricedIngredients, minRoi, maxCraftCost,
    ],
  );

  const itemMetricsMap = useMemo(
    () => computeRecipeMetricsMap(allCraftableItems, marketPrices, selectedBycMethods, salesVolumeMap),
    [allCraftableItems, marketPrices, selectedBycMethods, salesVolumeMap],
  );

  const filteredItems = useMemo(
    () =>
      filterAndSortRecipes({
        allCraftableItems, selectedJobId, isUserJobsEnabled, canUserCraft,
        minLevel, maxLevel, searchTerm, itemMetricsMap, quotationFilter,
        onlyProfitable, minProfitKamas, minRoi, maxCraftCost,
        onlyFullyPricedIngredients, onlyWithSalesData, minDailySales, sortBy,
      }),
    [
      allCraftableItems, selectedJobId, minLevel, maxLevel, searchTerm,
      quotationFilter, onlyProfitable, minProfitKamas, minRoi, maxCraftCost,
      onlyFullyPricedIngredients, onlyWithSalesData, minDailySales, sortBy,
      itemMetricsMap, isUserJobsEnabled, canUserCraft,
    ],
  );

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedItems = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * itemsPerPage;
    return filteredItems.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredItems, safeCurrentPage, itemsPerPage]);

  const paginatedIdsString = useMemo(
    () => paginatedItems.map((item) => item.id).join(','),
    [paginatedItems],
  );

  useEffect(() => {
    if (!paginatedIdsString) return;
    const visibleIds = paginatedIdsString.split(',').map(Number).filter(Boolean);
    const missingIds = visibleIds.filter((id) => {
      const item = paginatedItems.find((i) => i.id === id);
      const name = item ? getItemName(item) : '';
      return !name || name.startsWith('Objeto #');
    });
    if (missingIds.length > 0) void resolveMissingItemNamesInBatch(missingIds);
  }, [paginatedIdsString]);

  const directCraftCost = recipeTree
    ? calculateTreeCraftCost(recipeTree, 'direct_buy', marketPrices, selectedBycMethods)
    : 0;
  const autoOptimalCost = recipeTree
    ? calculateTreeCraftCost(recipeTree, 'auto_optimal', marketPrices, selectedBycMethods)
    : 0;

  const handleSelectItemForDetail = (item: PresetCraftableItem) => {
    setActivePresetItem(item);
    setIsDetailView(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return {
    isDetailView, setIsDetailView, selectedJobId, setSelectedJobId,
    minLevel, setMinLevel, maxLevel, setMaxLevel, searchTerm, setSearchTerm,
    sortBy, setSortBy, onlyProfitable, setOnlyProfitable, minProfitKamas, setMinProfitKamas,
    quotationFilter, setQuotationFilter, minDailySales, setMinDailySales,
    onlyWithSalesData, setOnlyWithSalesData, onlyFullyPricedIngredients, setOnlyFullyPricedIngredients,
    minRoi, setMinRoi, maxCraftCost, setMaxCraftCost, itemForQuickQuote, setItemForQuickQuote,
    activePresetItem, setActivePresetItem, recipeTree, loadingTree,
    itemForHistory, setItemForHistory, activeSalePrice, salePriceDraft, setSalePriceDraft,
    treeExpandTrigger, setTreeExpandTrigger, salesVolumeMap, setSalesVolumeMap,
    marketPrices, effectivePriceUpdatedAt, selectedBycMethods, isSyncingLive, lastSyncNotice,
    currentPage, setCurrentPage, itemsPerPage, setItemsPerPage, allCraftableItems, quotedCount,
    hasActiveFilters, itemMetricsMap, filteredItems, totalPages, safeCurrentPage, paginatedItems,
    directCraftCost, autoOptimalCost, activeProfileId, isUserJobsEnabled,
    handleSelectBycMethod, handlePriceChange, handleCommitSalePrice,
    handleManualSync, handleResetFilters, handleSelectItemForDetail,
    refreshPrices, setRecipeTreeVersion,
  };
}
