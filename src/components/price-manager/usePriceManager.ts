import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  DofusItem,
  MarketPriceMap,
  PriceUpdatedAtMap,
  SalesVolumeMap,
  PriceChangeInfo,
} from '../../types';
import {
  getActivePriceProfileId,
  getImportedItems,
  getPriceProfiles,
  getStoredMarketPrices,
  getStoredPriceUpdatedAt,
  getStoredRecipes,
  saveMarketPrice,
  setActiveLocalPriceProfile,
  getItemName,
  initializeDatabase,
  addToShoppingList,
  fetchLatestPriceChanges,
} from '../../services/dofusDbService';
import { getStoredSalesVolumeMap } from '../../services/salesVolumeService';
import { ALL_DOFUS_RUNES } from '../../data/dofusAllRunesDict';
import { isOmittedItem } from '../../data/dofusJobs';
import { PriceFilterCategory, ItemScopeFilter, SortByField } from './types';
import {
  filterAndSortPriceItems,
  computeCategoryCounts,
  computeScopeCounts,
} from './priceFilterHelpers';

export const ITEMS_PER_PAGE = 50;

export function usePriceManager() {
  const [items, setItems] = useState<DofusItem[]>([]);
  const [marketPrices, setMarketPrices] = useState<MarketPriceMap>({});
  const [priceUpdatedAt, setPriceUpdatedAt] = useState<Record<number, number>>({});
  const [databaseVersion, setDatabaseVersion] = useState<number>(0);
  const [priceProfiles, setPriceProfiles] = useState(() => getPriceProfiles());
  const [activePriceProfileId, setActivePriceProfileId] = useState<number>(() =>
    getActivePriceProfileId(),
  );
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<PriceFilterCategory>('all');
  const [activeScope, setActiveScope] = useState<ItemScopeFilter>('all_scope');
  const [sortByField, setSortByField] = useState<SortByField>('default');
  const [salesVolumes, setSalesVolumes] = useState<SalesVolumeMap>({});
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [savedFeedbackItemId, setSavedFeedbackItemId] = useState<number | null>(null);
  const [isGlobalHistoryOpen, setIsGlobalHistoryOpen] = useState<boolean>(false);
  const [isSnifferModalOpen, setIsSnifferModalOpen] = useState<boolean>(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState<boolean>(false);
  const [itemForHistory, setItemForHistory] = useState<DofusItem | null>(null);
  const [itemForSalesVolume, setItemForSalesVolume] = useState<DofusItem | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [priceChanges, setPriceChanges] = useState<Record<number, PriceChangeInfo>>({});
  const [addedCartItemIds, setAddedCartItemIds] = useState<Record<number, boolean>>({});
  const [copiedItemId, setCopiedItemId] = useState<number | null>(null);

  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({});
  const debounceTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, activeCategory, activeScope, sortByField]);

  useEffect(() => {
    return () => {
      Object.values(debounceTimersRef.current).forEach((timer) => clearTimeout(timer));
    };
  }, []);

  const hydrateState = useCallback(() => {
    const storedPrices = getStoredMarketPrices();
    const baseRuneItems: DofusItem[] = ALL_DOFUS_RUNES.map((r) => ({
      id: r.id,
      name: { es: r.name.es, fr: r.name.fr, en: r.name.en },
      level: r.level || 1,
      typeId: 78,
      type: { id: 78, name: { es: 'Runa', fr: 'Rune', en: 'Rune' } },
      iconId: r.iconId || 78000,
      description: { es: 'Runa oficial de forjamagia y triturado.' },
    }));

    const imported = getImportedItems().filter((i) => !isOmittedItem(i));
    const existingIds = new Set<number>();
    const combined: DofusItem[] = [];

    for (const item of imported) {
      if (!existingIds.has(item.id)) {
        existingIds.add(item.id);
        combined.push(item);
      }
    }
    for (const runeItem of baseRuneItems) {
      if (!existingIds.has(runeItem.id)) {
        existingIds.add(runeItem.id);
        combined.push(runeItem);
      }
    }

    setItems(combined);
    setMarketPrices(storedPrices);
    setPriceUpdatedAt(getStoredPriceUpdatedAt());
    setPriceProfiles(getPriceProfiles());
    setActivePriceProfileId(getActivePriceProfileId());
    setSalesVolumes(getStoredSalesVolumeMap());
    setDatabaseVersion((prev) => prev + 1);

    const initialDrafts: Record<number, string> = {};
    for (const [id, price] of Object.entries(storedPrices)) {
      if (Number(price) > 0) initialDrafts[Number(id)] = String(price);
    }
    setPriceDrafts(initialDrafts);

    fetchLatestPriceChanges()
      .then((changes) => {
        if (changes) setPriceChanges(changes);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    initializeDatabase()
      .then(() => hydrateState())
      .catch((error) => console.error('No se pudo inicializar la base local:', error));

    const handlePricesUpdated = (event?: Event) => {
      fetchLatestPriceChanges()
        .then((changes) => {
          if (changes) setPriceChanges(changes);
        })
        .catch(() => {});

      const customEvent = event as CustomEvent<{
        updatedPrices?: MarketPriceMap;
        priceUpdatedAt?: PriceUpdatedAtMap;
        replacePrices?: boolean;
      }>;
      if (customEvent?.detail?.replacePrices) {
        const freshPrices = customEvent.detail.updatedPrices || getStoredMarketPrices();
        setMarketPrices({ ...freshPrices });
        const nextDrafts: Record<number, string> = {};
        for (const [id, p] of Object.entries(freshPrices)) {
          if (Number(p) > 0) nextDrafts[Number(id)] = String(p);
        }
        setPriceDrafts(nextDrafts);
      } else if (customEvent?.detail?.updatedPrices) {
        setMarketPrices((prev) => ({ ...prev, ...customEvent.detail.updatedPrices }));
        setPriceDrafts((prev) => {
          const next = { ...prev };
          for (const [id, p] of Object.entries(customEvent.detail.updatedPrices!)) {
            next[Number(id)] = p > 0 ? String(p) : '';
          }
          return next;
        });
      }
      if (customEvent?.detail?.priceUpdatedAt) {
        if (customEvent.detail.replacePrices) {
          setPriceUpdatedAt({ ...customEvent.detail.priceUpdatedAt });
        } else {
          setPriceUpdatedAt((prev) => ({ ...prev, ...customEvent.detail.priceUpdatedAt }));
        }
      }
    };

    const handleDbUpdate = () => hydrateState();
    const handleSalesVolumeUpdate = () => setSalesVolumes(getStoredSalesVolumeMap());
    const handleProfileChange = () => hydrateState();

    window.addEventListener('dofus_prices_updated', handlePricesUpdated);
    window.addEventListener('dofus_database_updated', handleDbUpdate);
    window.addEventListener('dofus_sales_volume_updated', handleSalesVolumeUpdate);
    window.addEventListener('dofus_profile_changed', handleProfileChange);

    return () => {
      window.removeEventListener('dofus_prices_updated', handlePricesUpdated);
      window.removeEventListener('dofus_database_updated', handleDbUpdate);
      window.removeEventListener('dofus_sales_volume_updated', handleSalesVolumeUpdate);
      window.removeEventListener('dofus_profile_changed', handleProfileChange);
    };
  }, [hydrateState]);

  const recipeIngredientIds = useMemo(() => {
    const recipes = getStoredRecipes();
    const set = new Set<number>();
    for (const recipe of Object.values(recipes)) {
      if (recipe.ingredientIds) {
        for (const id of recipe.ingredientIds) set.add(Number(id));
      }
      if (recipe.ingredients) {
        for (const ing of recipe.ingredients) {
          const id = Number(ing.id ?? ing.itemId ?? (ing as { item_id?: number }).item_id);
          if (id) set.add(id);
        }
      }
    }
    return set;
  }, [databaseVersion]);

  const craftableItemIds = useMemo(() => {
    const recipes = getStoredRecipes();
    return new Set<number>(Object.keys(recipes).map(Number));
  }, [databaseVersion]);

  const handlePriceUpdate = useCallback(
    (itemId: number, rawValue: string) => {
      if (debounceTimersRef.current[itemId]) {
        clearTimeout(debounceTimersRef.current[itemId]);
        delete debounceTimersRef.current[itemId];
      }

      const numericPrice = Math.max(0, parseInt(rawValue, 10) || 0);
      const oldPrice = Number(marketPrices[itemId]) || 0;

      if (numericPrice !== oldPrice && (numericPrice > 0 || oldPrice > 0)) {
        const diff = numericPrice - oldPrice;
        const pct = oldPrice > 0 ? (diff / oldPrice) * 100 : numericPrice > 0 ? 100 : 0;
        setPriceChanges((prev) => ({
          ...prev,
          [itemId]: {
            itemId,
            price: numericPrice,
            oldPrice,
            difference: diff,
            percentageChange: Number(pct.toFixed(1)),
            timestamp: Date.now(),
          },
        }));
      }

      saveMarketPrice(itemId, numericPrice)
        .then((updated) => {
          setMarketPrices(updated);
          setPriceDrafts((prev) => ({
            ...prev,
            [itemId]: numericPrice > 0 ? String(numericPrice) : '',
          }));
          setSavedFeedbackItemId(itemId);
          setTimeout(
            () => setSavedFeedbackItemId((curr) => (curr === itemId ? null : curr)),
            1200,
          );
        })
        .catch((error) => {
          console.error(`No se pudo guardar el precio del item ${itemId}:`, error);
        });
    },
    [marketPrices],
  );

  const handlePriceDraftChange = useCallback(
    (itemId: number, value: string) => {
      setPriceDrafts((prev) => ({ ...prev, [itemId]: value }));
      if (debounceTimersRef.current[itemId]) clearTimeout(debounceTimersRef.current[itemId]);
      debounceTimersRef.current[itemId] = setTimeout(() => {
        handlePriceUpdate(itemId, value);
      }, 450);
    },
    [handlePriceUpdate],
  );

  const handleQuickAddPrice = (itemId: number, addAmount: number) => {
    const newPrice = (Number(marketPrices[itemId]) || 0) + addAmount;
    handlePriceUpdate(itemId, String(newPrice));
  };

  const handleAddToShoppingList = useCallback((item: DofusItem, quantity = 1) => {
    addToShoppingList(item, quantity);
    setAddedCartItemIds((prev) => ({ ...prev, [item.id]: true }));
    setTimeout(() => {
      setAddedCartItemIds((prev) => {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      });
    }, 1600);
  }, []);

  const handleCopyItemName = useCallback((item: DofusItem) => {
    navigator.clipboard.writeText(getItemName(item));
    setCopiedItemId(item.id);
    setTimeout(() => setCopiedItemId((curr) => (curr === item.id ? null : curr)), 1200);
  }, []);

  const handleChangeProfile = async (profileId: number) => {
    try {
      await setActiveLocalPriceProfile(profileId);
      setActivePriceProfileId(profileId);
      const changes = await fetchLatestPriceChanges(profileId);
      if (changes) setPriceChanges(changes);
    } catch (error) {
      console.error('No se pudo cambiar el perfil:', error);
    }
  };

  const filteredItems = useMemo(
    () =>
      filterAndSortPriceItems({
        items,
        activeScope,
        searchTerm,
        activeCategory,
        sortByField,
        marketPrices,
        recipeIngredientIds,
        craftableItemIds,
        salesVolumes,
      }),
    [items, activeScope, searchTerm, activeCategory, sortByField, marketPrices, recipeIngredientIds, craftableItemIds, salesVolumes],
  );

  const totalPages = Math.ceil(filteredItems.length / ITEMS_PER_PAGE) || 1;
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedItems = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredItems.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredItems, safeCurrentPage]);

  const categoryCounts = useMemo(
    () =>
      computeCategoryCounts({
        items,
        marketPrices,
        recipeIngredientIds,
        activeScope,
        craftableItemIds,
      }),
    [items, marketPrices, recipeIngredientIds, activeScope, craftableItemIds],
  );

  const scopeCounts = useMemo(
    () => computeScopeCounts(items, craftableItemIds),
    [items, craftableItemIds],
  );

  const refreshPrices = useCallback(() => {
    const updatedPrices = getStoredMarketPrices();
    setMarketPrices(updatedPrices);
    setPriceUpdatedAt(getStoredPriceUpdatedAt());
    void fetchLatestPriceChanges().then((changes) => {
      if (changes) setPriceChanges(changes);
    });
    const newDrafts: Record<number, string> = {};
    for (const [id, price] of Object.entries(updatedPrices)) {
      if (Number(price) > 0) newDrafts[Number(id)] = String(price);
    }
    setPriceDrafts(newDrafts);
  }, []);

  const refreshSalesVolumes = useCallback(() => {
    setSalesVolumes(getStoredSalesVolumeMap());
  }, []);

  return {
    items,
    marketPrices,
    setMarketPrices,
    priceUpdatedAt,
    setPriceUpdatedAt,
    priceProfiles,
    setPriceProfiles,
    activePriceProfileId,
    setActivePriceProfileId,
    searchTerm,
    setSearchTerm,
    activeCategory,
    setActiveCategory,
    activeScope,
    setActiveScope,
    sortByField,
    setSortByField,
    salesVolumes,
    setSalesVolumes,
    currentPage,
    setCurrentPage,
    savedFeedbackItemId,
    isGlobalHistoryOpen,
    setIsGlobalHistoryOpen,
    isSnifferModalOpen,
    setIsSnifferModalOpen,
    isBackupModalOpen,
    setIsBackupModalOpen,
    itemForHistory,
    setItemForHistory,
    itemForSalesVolume,
    setItemForSalesVolume,
    viewMode,
    setViewMode,
    priceChanges,
    addedCartItemIds,
    copiedItemId,
    priceDrafts,
    setPriceDrafts,
    recipeIngredientIds,
    craftableItemIds,
    filteredItems,
    totalPages,
    safeCurrentPage,
    paginatedItems,
    categoryCounts,
    scopeCounts,
    handlePriceUpdate,
    handlePriceDraftChange,
    handleQuickAddPrice,
    handleAddToShoppingList,
    handleCopyItemName,
    handleChangeProfile,
    refreshPrices,
    refreshSalesVolumes,
  };
}
