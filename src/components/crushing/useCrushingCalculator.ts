import { useState, useEffect, useMemo, useRef } from 'react';
import { MarketPriceMap, PriceProfile } from '../../types';
import { isPetItem } from '../../data/dofusJobs';
import { useUserJobs } from '../../hooks/useUserJobs';
import {
  calculateItemCrushing,
  CrushingResult,
  DOFUS_BASE_RUNES,
  saveItemCoefficient,
  getAllSavedItemCoefficients,
  getAllSavedItemCoefficientTimestamps,
  getAllSavedItemManualEdits,
} from '../../data/dofusRuneWeights';
import {
  CraftableItem,
  getCrushableItemsSnapshot,
  getItemName,
  getItemTypeName,
  getStoredMarketPrices,
  getStoredPriceUpdatedAt,
  initializeDatabase,
  saveMarketPrice,
  getActivePriceProfile,
  saveProfileCoefficient,
} from '../../services/dofusDbService';
import { getStoredBycMethods, saveStoredBycMethod } from '../../services/bycCostService';
import { RecipeIngredientDetail } from './RecipeSidebar';
import {
  CrushingCalculatorProps,
  CrushingViewMode,
  DateFilterOption,
  SortOption,
  ProcessedCatalogItem,
  CRUSHING_STATE_KEY,
  FILTER_PERSISTENCE_KEY,
} from './types';
import { getInitialSavedViewState, getInitialSavedFilters } from './utils';
import { computeItemCraftCost, buildProcessedCatalogItems } from './crushingCatalogProcessor';
import { loadCrushingRecipeIngredients } from './crushingIngredientLoader';

const PAGE_SIZE = 24;

export function useCrushingCalculator({ initialSelectedItem }: CrushingCalculatorProps) {
  const savedViewState = useMemo(() => getInitialSavedViewState(), []);
  const savedFilters = useMemo(() => getInitialSavedFilters(), []);

  const [viewMode, setViewMode] = useState<CrushingViewMode>(savedViewState.viewMode ?? 'catalog');
  const { isEnabled: isUserJobsEnabled, canCraftOrMage } = useUserJobs();
  const [activeProfile, setActiveProfile] = useState<PriceProfile | undefined>(() =>
    getActivePriceProfile(),
  );
  const [marketPrices, setMarketPrices] = useState<MarketPriceMap>({});
  const [, setPriceUpdatedAt] = useState<Record<number, number>>({});
  const [crushableItems, setCrushableItems] = useState<CraftableItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<CraftableItem | null>(null);
  const selectedItemRef = useRef<CraftableItem | null>(null);
  useEffect(() => {
    selectedItemRef.current = selectedItem;
  }, [selectedItem]);

  const [savedCoefficients, setSavedCoefficients] = useState<Record<number, number>>({});
  const [savedTimestamps, setSavedTimestamps] = useState<Record<number, number>>({});
  const [savedManualEdits, setSavedManualEdits] = useState<Record<number, number>>({});
  const [isDofocusModalOpen, setIsDofocusModalOpen] = useState<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        CRUSHING_STATE_KEY,
        JSON.stringify({ viewMode, selectedItemId: selectedItem?.id ?? null }),
      );
    } catch (e) {
      console.error('Error saving crushing view state:', e);
    }
  }, [viewMode, selectedItem]);

  const [searchQuery, setSearchQuery] = useState<string>(savedFilters.searchQuery ?? '');
  const [selectedSlots, setSelectedSlots] = useState<string[]>(savedFilters.selectedSlots ?? []);
  const [minLevel, setMinLevel] = useState<number | ''>(savedFilters.minLevel ?? '');
  const [maxLevel, setMaxLevel] = useState<number | ''>(savedFilters.maxLevel ?? '');
  const [minCoeff, setMinCoeff] = useState<number | ''>(savedFilters.minCoeff ?? '');
  const [maxCoeff, setMaxCoeff] = useState<number | ''>(savedFilters.maxCoeff ?? '');
  const [selectedStatFilterIds, setSelectedStatFilterIds] = useState<string[]>(
    savedFilters.selectedStatFilterIds ?? [],
  );
  const [dateFilter, setDateFilter] = useState<DateFilterOption>(savedFilters.dateFilter ?? 'all');
  const [sortBy, setSortBy] = useState<SortOption>(savedFilters.sortBy ?? 'profit_desc');
  const [currentPage, setCurrentPage] = useState<number>(savedFilters.currentPage ?? 1);
  const [isStatsFilterOpen, setIsStatsFilterOpen] = useState<boolean>(
    savedFilters.isStatsFilterOpen ?? false,
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        FILTER_PERSISTENCE_KEY,
        JSON.stringify({
          searchQuery, selectedSlots, minLevel, maxLevel, minCoeff, maxCoeff,
          selectedStatFilterIds, dateFilter, sortBy, currentPage, isStatsFilterOpen,
        }),
      );
    } catch (e) {
      console.error('Error saving filters:', e);
    }
  }, [
    searchQuery, selectedSlots, minLevel, maxLevel, minCoeff, maxCoeff,
    selectedStatFilterIds, dateFilter, sortBy, currentPage, isStatsFilterOpen,
  ]);

  const [coefficientPercent, setCoefficientPercent] = useState<number>(100);
  const [customStatValues, setCustomStatValues] = useState<Record<number, number>>({});
  const [focusedRuneId, setFocusedRuneId] = useState<number | null>(null);
  const [savedCoeffFeedback, setSavedCoeffFeedback] = useState<boolean>(false);
  const [detailSearchQuery, setDetailSearchQuery] = useState<string>('');
  const [isDetailSearchOpen, setIsDetailSearchOpen] = useState<boolean>(false);
  const detailSearchContainerRef = useRef<HTMLDivElement>(null);

  const [recipeIngredients, setRecipeIngredients] = useState<RecipeIngredientDetail[]>([]);
  const [ingredientDrafts, setIngredientDrafts] = useState<Record<number, string>>({});
  const [itemHdvPriceDraft, setItemHdvPriceDraft] = useState<string>('');
  const [savedIngFeedback, setSavedIngFeedback] = useState<number | null>(null);
  const [savedHdvFeedback, setSavedHdvFeedback] = useState<boolean>(false);
  const [runePriceDrafts, setRunePriceDrafts] = useState<Record<number, string>>({});
  const [savedRuneIdFeedback, setSavedRuneIdFeedback] = useState<number | null>(null);
  const [runeCategoryFilter, setRuneCategoryFilter] = useState<
    'all' | 'especial' | 'primaria' | 'dano' | 'resistencia' | 'secundaria'
  >('all');
  const [runeSearchTerm, setRuneSearchTerm] = useState<string>('');
  const [selectedBycMethods, setSelectedBycMethods] = useState<
    Record<number, 'direct' | 'fragments' | 'map'>
  >(() => getStoredBycMethods());

  const handleSaveSelectedBycMethod = (
    resourceId: number,
    method: 'direct' | 'fragments' | 'map',
  ) => {
    saveStoredBycMethod(resourceId, method);
    setSelectedBycMethods((prev) => ({ ...prev, [resourceId]: method }));
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        detailSearchContainerRef.current &&
        !detailSearchContainerRef.current.contains(e.target as Node)
      ) {
        setIsDetailSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const hydrate = () => {
    const currentProfile = getActivePriceProfile();
    setActiveProfile(currentProfile);
    const storedPrices = getStoredMarketPrices();
    setMarketPrices(storedPrices);
    setPriceUpdatedAt(getStoredPriceUpdatedAt());
    const snapshot = getCrushableItemsSnapshot().filter((item) => !isPetItem(item));
    setCrushableItems(snapshot);
    setSavedCoefficients(getAllSavedItemCoefficients(currentProfile?.slug));
    setSavedTimestamps(getAllSavedItemCoefficientTimestamps(currentProfile?.slug));
    setSavedManualEdits(getAllSavedItemManualEdits(currentProfile?.slug));

    const initialRuneDrafts: Record<number, string> = {};
    for (const rune of DOFUS_BASE_RUNES) {
      initialRuneDrafts[rune.id] = String(storedPrices[rune.id] ?? rune.defaultPrice);
    }
    setRunePriceDrafts(initialRuneDrafts);

    setSelectedItem((prev) => {
      if (prev) return snapshot.find((i) => i.id === prev.id) || prev;
      if (initialSelectedItem) {
        return snapshot.find((i) => i.id === initialSelectedItem.id) || (initialSelectedItem as CraftableItem);
      }
      if (savedViewState.selectedItemId) {
        return snapshot.find((i) => i.id === savedViewState.selectedItemId) || null;
      }
      return null;
    });
  };

  useEffect(() => {
    initializeDatabase()
      .then(() => hydrate())
      .catch((e) => console.error('Error inicializando base en CrushingCalculator:', e));

    let lastPriceEventTime = 0;
    const handlePricesUpdate = (e: Event) => {
      lastPriceEventTime = Date.now();
      const customEvent = e as CustomEvent<{
        updatedPrices?: MarketPriceMap;
        priceUpdatedAt?: Record<number, number>;
      }>;
      if (customEvent?.detail?.updatedPrices) {
        setMarketPrices((prev) => ({ ...prev, ...customEvent.detail.updatedPrices }));
        setRunePriceDrafts((prev) => {
          const next = { ...prev };
          let changed = false;
          for (const [idStr, p] of Object.entries(customEvent.detail.updatedPrices!)) {
            const id = Number(idStr);
            if (next[id] !== undefined && next[id] !== String(p)) {
              next[id] = String(p);
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
      if (customEvent?.detail?.priceUpdatedAt) {
        setPriceUpdatedAt((prev) => ({ ...prev, ...customEvent.detail.priceUpdatedAt }));
      }
    };
    const handleDbUpdate = () => {
      if (Date.now() - lastPriceEventTime < 100) return;
      hydrate();
    };
    const handleProfileChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ profile?: PriceProfile }>;
      setActiveProfile(customEvent.detail?.profile || getActivePriceProfile());
      hydrate();
    };
    const handleCoeffUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<{ itemId?: number }>;
      const currentProfile = getActivePriceProfile();
      const updatedCoeffs = getAllSavedItemCoefficients(currentProfile?.slug);
      setSavedCoefficients(updatedCoeffs);
      setSavedTimestamps(getAllSavedItemCoefficientTimestamps(currentProfile?.slug));
      setSavedManualEdits(getAllSavedItemManualEdits(currentProfile?.slug));
      if (selectedItemRef.current) {
        const currentId = selectedItemRef.current.id;
        const targetItemId = customEvent?.detail?.itemId;
        if ((!targetItemId || targetItemId === currentId) && updatedCoeffs[currentId]) {
          setCoefficientPercent(updatedCoeffs[currentId]);
        }
      }
    };

    window.addEventListener('dofus_prices_updated', handlePricesUpdate);
    window.addEventListener('dofus_database_updated', handleDbUpdate);
    window.addEventListener('dofus_profile_changed', handleProfileChange);
    window.addEventListener('dofus_coefficients_updated', handleCoeffUpdate);
    return () => {
      window.removeEventListener('dofus_prices_updated', handlePricesUpdate);
      window.removeEventListener('dofus_database_updated', handleDbUpdate);
      window.removeEventListener('dofus_profile_changed', handleProfileChange);
      window.removeEventListener('dofus_coefficients_updated', handleCoeffUpdate);
    };
  }, []);

  useEffect(() => {
    if (!selectedItem) return;
    setCoefficientPercent(savedCoefficients[selectedItem.id] ?? 100);
    setCustomStatValues({});
    setFocusedRuneId(null);
  }, [selectedItem?.id, activeProfile]);

  useEffect(() => {
    if (!selectedItem) {
      setRecipeIngredients([]);
      return;
    }
    setItemHdvPriceDraft(String(marketPrices[selectedItem.id] ?? selectedItem.defaultMarketSalePrice ?? 0));
    void loadCrushingRecipeIngredients(selectedItem, marketPrices, selectedBycMethods).then(
      ({ ingDetails, drafts }) => {
        setRecipeIngredients(ingDetails);
        setIngredientDrafts((prev) => ({ ...drafts, ...prev }));
      },
    );
  }, [selectedItem?.id, marketPrices, selectedBycMethods]);

  const crushingSimulation = useMemo<CrushingResult | null>(() => {
    if (!selectedItem) return null;
    const detailCraftCost =
      recipeIngredients.length > 0
        ? recipeIngredients.reduce((sum, ing) => sum + (ing.totalCost || 0), 0)
        : computeItemCraftCost(selectedItem, marketPrices, selectedBycMethods);
    return calculateItemCrushing(
      selectedItem, coefficientPercent, focusedRuneId, marketPrices, detailCraftCost, 'avg', customStatValues,
    );
  }, [selectedItem, coefficientPercent, focusedRuneId, marketPrices, customStatValues, recipeIngredients, selectedBycMethods]);

  const handleResetStatsToPreset = (mode: 'min' | 'avg' | 'max') => {
    if (!crushingSimulation) return;
    const newValues: Record<number, number> = {};
    for (const st of crushingSimulation.statYields) {
      newValues[st.rune.id] =
        mode === 'min' ? st.statMin : mode === 'max' ? st.statMax : Math.floor((st.statMin + st.statMax) / 2);
    }
    setCustomStatValues(newValues);
  };

  const handleStatChange = (runeId: number, value: string) =>
    setCustomStatValues((prev) => ({ ...prev, [runeId]: Math.max(0, Number(value) || 0) }));

  const handleSaveItemCoefficient = (
    explicitCoeff?: number,
    options?: { timestamp?: number; isManual?: boolean },
  ) => {
    if (!selectedItem) return;
    const currentProfile = activeProfile || getActivePriceProfile();
    const coeffToSave = typeof explicitCoeff === 'number' ? explicitCoeff : coefficientPercent;
    saveItemCoefficient(selectedItem.id, coeffToSave, currentProfile?.slug, options);
    void saveProfileCoefficient(selectedItem.id, coeffToSave, currentProfile?.id, options);
    setSavedCoefficients(getAllSavedItemCoefficients(currentProfile?.slug));
    setSavedTimestamps(getAllSavedItemCoefficientTimestamps(currentProfile?.slug));
    setSavedManualEdits(getAllSavedItemManualEdits(currentProfile?.slug));
    setSavedCoeffFeedback(true);
    setTimeout(() => setSavedCoeffFeedback(false), 2000);
  };

  const ingDebounceTimersRef = useRef<Record<number, NodeJS.Timeout>>({});
  const runeDebounceTimersRef = useRef<Record<number, NodeJS.Timeout>>({});
  const hdvDebounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleUpdateIngredientPrice = async (ingId: number, rawValue: string) => {
    if (ingDebounceTimersRef.current[ingId]) clearTimeout(ingDebounceTimersRef.current[ingId]);
    const numeric = Math.max(0, Math.trunc(Number(rawValue) || 0));
    setIngredientDrafts((prev) => ({ ...prev, [ingId]: String(numeric) }));
    setMarketPrices((prev) => ({ ...prev, [ingId]: numeric }));
    await saveMarketPrice(ingId, numeric);
    setSavedIngFeedback(ingId);
    setTimeout(() => setSavedIngFeedback(null), 1500);
  };

  const handleIngredientPriceDraftChange = (ingId: number, rawValue: string) => {
    setIngredientDrafts((prev) => ({ ...prev, [ingId]: rawValue }));
    if (ingDebounceTimersRef.current[ingId]) clearTimeout(ingDebounceTimersRef.current[ingId]);
    ingDebounceTimersRef.current[ingId] = setTimeout(() => void handleUpdateIngredientPrice(ingId, rawValue), 450);
  };

  const handleUpdateItemHdvPrice = async (rawValue: string) => {
    if (!selectedItem) return;
    if (hdvDebounceTimerRef.current) clearTimeout(hdvDebounceTimerRef.current);
    const numeric = Math.max(0, Math.trunc(Number(rawValue) || 0));
    setItemHdvPriceDraft(String(numeric));
    setMarketPrices((prev) => ({ ...prev, [selectedItem.id]: numeric }));
    await saveMarketPrice(selectedItem.id, numeric);
    setSavedHdvFeedback(true);
    setTimeout(() => setSavedHdvFeedback(false), 1500);
  };

  const handleItemHdvPriceDraftChange = (rawValue: string) => {
    setItemHdvPriceDraft(rawValue);
    if (hdvDebounceTimerRef.current) clearTimeout(hdvDebounceTimerRef.current);
    hdvDebounceTimerRef.current = setTimeout(() => void handleUpdateItemHdvPrice(rawValue), 450);
  };

  const handleUpdateRunePrice = async (runeId: number, rawValue: string) => {
    if (runeDebounceTimersRef.current[runeId]) clearTimeout(runeDebounceTimersRef.current[runeId]);
    const numeric = Math.max(0, Math.trunc(Number(rawValue) || 0));
    setRunePriceDrafts((prev) => ({ ...prev, [runeId]: String(numeric) }));
    setMarketPrices((prev) => ({ ...prev, [runeId]: numeric }));
    await saveMarketPrice(runeId, numeric);
    setSavedRuneIdFeedback(runeId);
    setTimeout(() => setSavedRuneIdFeedback(null), 1500);
  };

  const handleRunePriceDraftChange = (runeId: number, rawValue: string) => {
    setRunePriceDrafts((prev) => ({ ...prev, [runeId]: rawValue }));
    if (runeDebounceTimersRef.current[runeId]) clearTimeout(runeDebounceTimersRef.current[runeId]);
    runeDebounceTimersRef.current[runeId] = setTimeout(() => void handleUpdateRunePrice(runeId, rawValue), 450);
  };

  const handleOpenDetail = (item: CraftableItem) => {
    setSelectedItem(item);
    setViewMode('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleSlot = (slotId: string) => {
    if (slotId === 'all') {
      setSelectedSlots([]);
      return;
    }
    setSelectedSlots((prev) => (prev.includes(slotId) ? prev.filter((s) => s !== slotId) : [...prev, slotId]));
    setCurrentPage(1);
  };

  const handleToggleStatFilter = (statDef: { id: string }) => {
    setSelectedStatFilterIds((prev) =>
      prev.includes(statDef.id) ? prev.filter((id) => id !== statDef.id) : [...prev, statDef.id],
    );
    setCurrentPage(1);
  };

  const handleClearAllFilters = () => {
    setSearchQuery('');
    setSelectedSlots([]);
    setMinLevel('');
    setMaxLevel('');
    setMinCoeff('');
    setMaxCoeff('');
    setSelectedStatFilterIds([]);
    setDateFilter('all');
    setSortBy('profit_desc');
    setCurrentPage(1);
  };

  const handleClearStatsOnly = () => {
    setSelectedStatFilterIds([]);
    setCurrentPage(1);
  };

  const processedCatalogItems = useMemo<ProcessedCatalogItem[]>(
    () =>
      buildProcessedCatalogItems({
        crushableItems, marketPrices, savedCoefficients, savedTimestamps, savedManualEdits,
        searchQuery, selectedSlots, minLevel, maxLevel, minCoeff, maxCoeff,
        selectedStatFilterIds, dateFilter, sortBy, isUserJobsEnabled, canCraftOrMage, selectedBycMethods,
      }),
    [
      crushableItems, marketPrices, savedCoefficients, savedTimestamps, savedManualEdits,
      searchQuery, selectedSlots, minLevel, maxLevel, minCoeff, maxCoeff,
      selectedStatFilterIds, dateFilter, sortBy, isUserJobsEnabled, canCraftOrMage, selectedBycMethods,
    ],
  );

  const totalPages = Math.max(1, Math.ceil(processedCatalogItems.length / PAGE_SIZE));
  const paginatedCatalogItems = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return processedCatalogItems.slice(start, start + PAGE_SIZE);
  }, [processedCatalogItems, currentPage]);

  const detailSearchResults = useMemo(() => {
    if (!detailSearchQuery.trim()) return crushableItems.slice(0, 20);
    const q = detailSearchQuery.toLowerCase().trim();
    return crushableItems
      .filter((i) => getItemName(i).toLowerCase().includes(q) || getItemTypeName(i).toLowerCase().includes(q) || String(i.id).includes(q))
      .slice(0, 20);
  }, [crushableItems, detailSearchQuery]);

  const filteredBaseRunes = useMemo(() => {
    return DOFUS_BASE_RUNES.filter((rune) => {
      if (runeCategoryFilter !== 'all' && rune.category !== runeCategoryFilter) return false;
      if (runeSearchTerm.trim().length > 0) {
        const q = runeSearchTerm.toLowerCase().trim();
        return (
          rune.name.toLowerCase().includes(q) ||
          rune.shortCode.toLowerCase().includes(q) ||
          rune.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [runeCategoryFilter, runeSearchTerm]);

  const handleDofocusSyncCompleted = () => {
    const updatedCoeffs = getAllSavedItemCoefficients(activeProfile?.slug);
    setSavedCoefficients(updatedCoeffs);
    setSavedTimestamps(getAllSavedItemCoefficientTimestamps(activeProfile?.slug));
    setSavedManualEdits(getAllSavedItemManualEdits(activeProfile?.slug));
    if (selectedItem && updatedCoeffs[selectedItem.id]) setCoefficientPercent(updatedCoeffs[selectedItem.id]);
  };

  return {
    viewMode, setViewMode, activeProfile, marketPrices, crushableItems, selectedItem, setSelectedItem,
    savedCoefficients, savedTimestamps, savedManualEdits, isDofocusModalOpen, setIsDofocusModalOpen,
    searchQuery, setSearchQuery, selectedSlots, minLevel, setMinLevel, maxLevel, setMaxLevel,
    minCoeff, setMinCoeff, maxCoeff, setMaxCoeff, selectedStatFilterIds, dateFilter, setDateFilter,
    sortBy, setSortBy, currentPage, setCurrentPage, isStatsFilterOpen, setIsStatsFilterOpen,
    coefficientPercent, setCoefficientPercent, focusedRuneId, setFocusedRuneId, savedCoeffFeedback,
    detailSearchQuery, setDetailSearchQuery, isDetailSearchOpen, setIsDetailSearchOpen,
    detailSearchContainerRef, recipeIngredients, ingredientDrafts, itemHdvPriceDraft,
    savedIngFeedback, savedHdvFeedback, runePriceDrafts, setRunePriceDrafts, savedRuneIdFeedback,
    runeCategoryFilter, setRuneCategoryFilter, runeSearchTerm, setRuneSearchTerm,
    selectedBycMethods, handleSaveSelectedBycMethod, crushingSimulation, handleResetStatsToPreset,
    handleStatChange, handleSaveItemCoefficient, handleIngredientPriceDraftChange,
    handleUpdateIngredientPrice, handleItemHdvPriceDraftChange, handleRunePriceDraftChange,
    handleUpdateRunePrice, handleDofocusSyncCompleted, handleOpenDetail, handleToggleSlot,
    handleToggleStatFilter, handleClearAllFilters, handleClearStatsOnly, processedCatalogItems,
    totalPages, paginatedCatalogItems, detailSearchResults, filteredBaseRunes, isUserJobsEnabled,
  };
}
