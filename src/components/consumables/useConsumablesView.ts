import { useState, useEffect, useMemo } from 'react';
import { useUserJobs } from '../../hooks/useUserJobs';
import {
  CHARACTERISTIC_SCROLLS,
  CharacteristicScrollItem,
} from '../../data/characteristicConsumablesData';
import { getStoredMarketPrices, saveMarketPrice } from '../../services/dofusDbService';
import { getStoredSalesVolumeMap } from '../../services/salesVolumeService';
import { MarketPriceMap, SalesVolumeMap } from '../../types';
import {
  MainTab,
  StatFilter,
  JobFilter,
  SortFieldScroll,
  SimulationResult,
} from './types';
import {
  computeProcessedScrolls,
  computeProcessedConsumables,
  computeSebuscalinesSimulation,
} from './consumablesCalculations';

export function useConsumablesView() {
  const { isEnabled: isUserJobsEnabled, canCraft } = useUserJobs();
  const [activeTab, setActiveTab] = useState<MainTab>('scrolls');
  const [marketPrices, setMarketPrices] = useState<MarketPriceMap>({});
  const [salesVolumes, setSalesVolumes] = useState<SalesVolumeMap>({});
  const [statFilter, setStatFilter] = useState<StatFilter>('Todas');
  const [jobFilter, setJobFilter] = useState<JobFilter>('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [limitFilter, setLimitFilter] = useState<string>('todos');

  const [editingPriceId, setEditingPriceId] = useState<number | null>(null);
  const [tempPriceValue, setTempPriceValue] = useState<string>('');
  const [scrollForSalesVolume, setScrollForSalesVolume] =
    useState<CharacteristicScrollItem | null>(null);

  const [sortField, setSortField] = useState<SortFieldScroll>('profitDaily');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  const [isSimulatorOpen, setIsSimulatorOpen] = useState<boolean>(false);
  const [availableSebuscalines, setAvailableSebuscalines] = useState<number>(5000);
  const [simulationMode, setSimulationMode] = useState<'diversified' | 'max_profit'>('diversified');

  const [statToLevelUp, setStatToLevelUp] = useState<StatFilter>('Fuerza');

  const refreshData = () => {
    setMarketPrices(getStoredMarketPrices());
    setSalesVolumes(getStoredSalesVolumeMap());
  };

  useEffect(() => {
    refreshData();

    const handlePricesUpdate = () => setMarketPrices(getStoredMarketPrices());
    const handleVolumeUpdate = () => setSalesVolumes(getStoredSalesVolumeMap());

    window.addEventListener('dofus_database_updated', handlePricesUpdate);
    window.addEventListener('dofus_prices_updated', handlePricesUpdate);
    window.addEventListener('dofus_profile_changed', handlePricesUpdate);
    window.addEventListener('dofus_sales_volume_updated', handleVolumeUpdate);

    return () => {
      window.removeEventListener('dofus_database_updated', handlePricesUpdate);
      window.removeEventListener('dofus_prices_updated', handlePricesUpdate);
      window.removeEventListener('dofus_profile_changed', handlePricesUpdate);
      window.removeEventListener('dofus_sales_volume_updated', handleVolumeUpdate);
    };
  }, []);

  const handleSavePrice = async (itemId: number) => {
    const num = parseInt(tempPriceValue.replace(/\D/g, ''), 10);
    if (!isNaN(num) && num >= 0) {
      await saveMarketPrice(itemId, num);
      setMarketPrices((prev) => ({ ...prev, [itemId]: num }));
    }
    setEditingPriceId(null);
  };

  const tourmalineItem = CHARACTERISTIC_SCROLLS.find((s) => s.id === 15271);
  const tourmalinePrice = marketPrices[15271] || 25000;
  const tourmalineRatio = tourmalinePrice / 200;

  const processedScrolls = useMemo(
    () => computeProcessedScrolls(marketPrices, salesVolumes, tourmalineRatio),
    [marketPrices, salesVolumes, tourmalineRatio],
  );

  const filteredScrolls = useMemo(() => {
    const list = processedScrolls.filter((s) => {
      if (statFilter !== 'Todas' && s.stat !== statFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!s.name.toLowerCase().includes(q) && !s.stat.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    });

    list.sort((a, b) => {
      let diff = 0;
      if (sortField === 'profitDaily') diff = b.profitDaily - a.profitDaily;
      else if (sortField === 'ratio') diff = b.ratio - a.ratio;
      else if (sortField === 'sales24h') diff = b.sales24h - a.sales24h;
      else if (sortField === 'avgDailySales') diff = b.avgDailySales - a.avgDailySales;
      else if (sortField === 'price') diff = b.price - a.price;
      else if (sortField === 'sebuscalines') diff = a.sebuscalines - b.sebuscalines;
      else if (sortField === 'name') diff = a.name.localeCompare(b.name);
      return sortAsc ? -diff : diff;
    });

    return list;
  }, [processedScrolls, statFilter, searchQuery, sortField, sortAsc]);

  const topProfitScroll = useMemo(() => {
    const list = processedScrolls.filter((s) => !s.isSpecial && s.price > 0);
    return list.sort((a, b) => b.ratio - a.ratio)[0];
  }, [processedScrolls]);

  const topVolumeScroll = useMemo(() => {
    const list = processedScrolls.filter(
      (s) => !s.isSpecial && (s.sales24h > 0 || s.avgDailySales > 0),
    );
    return list.sort(
      (a, b) => (b.sales24h || b.avgDailySales) - (a.sales24h || a.avgDailySales),
    )[0];
  }, [processedScrolls]);

  const avgMarketRatio = useMemo(() => {
    const valid = processedScrolls.filter((s) => s.ratio > 0);
    if (valid.length === 0) return 0;
    const sum = valid.reduce((acc, curr) => acc + curr.ratio, 0);
    return Math.round(sum / valid.length);
  }, [processedScrolls]);

  const processedConsumables = useMemo(
    () => computeProcessedConsumables(marketPrices),
    [marketPrices],
  );

  const filteredConsumables = useMemo(() => {
    return processedConsumables
      .filter((c) => {
        if (isUserJobsEnabled && !canCraft(c)) return false;
        if (statFilter !== 'Todas' && c.stat !== statFilter) return false;
        if (jobFilter !== 'Todos' && c.job !== jobFilter) return false;
        if (limitFilter !== 'todos') {
          const lim = parseInt(limitFilter, 10);
          if (c.maxStatLimit > lim) return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchesName = c.name.toLowerCase().includes(q);
          const matchesIng = c.ingredients.some((i) => i.name.toLowerCase().includes(q));
          if (!matchesName && !matchesIng) return false;
        }
        return true;
      })
      .sort((a, b) => a.maxStatLimit - b.maxStatLimit || a.costPerPoint - b.costPerPoint);
  }, [processedConsumables, isUserJobsEnabled, canCraft, statFilter, jobFilter, limitFilter, searchQuery]);

  const statProgressionAnalysis = useMemo(() => {
    if (statToLevelUp === 'Todas') return null;

    const pPeq = processedScrolls.find((s) => s.stat === statToLevelUp && s.tier === 'pequeño');
    const pMed = processedScrolls.find((s) => s.stat === statToLevelUp && s.tier === 'mediano');
    const pGra = processedScrolls.find((s) => s.stat === statToLevelUp && s.tier === 'grande');
    const pPot = processedScrolls.find((s) => s.stat === statToLevelUp && s.tier === 'potente');

    const costScrollsOnly =
      (pPeq?.price || 0) * 25 +
      (pMed?.price || 0) * 25 +
      (pGra?.price || 0) * 30 +
      (pPot?.price || 0) * 10;

    const statConsumables = processedConsumables
      .filter((c) => c.stat === statToLevelUp)
      .sort((a, b) => a.maxStatLimit - b.maxStatLimit || a.costPerPoint - b.costPerPoint);

    return {
      stat: statToLevelUp,
      costScrollsOnly,
      pPeq,
      pMed,
      pGra,
      pPot,
      bestConsumable0to25: statConsumables.find((c) => c.maxStatLimit >= 20),
      bestConsumable25to50: statConsumables.find((c) => c.maxStatLimit >= 45),
      bestConsumable50to80: statConsumables.find((c) => c.maxStatLimit >= 75),
      bestConsumable80to100: statConsumables.find((c) => c.maxStatLimit >= 100),
    };
  }, [statToLevelUp, processedScrolls, processedConsumables]);

  const simulationResults = useMemo<SimulationResult | null>(() => {
    if (!isSimulatorOpen) return null;
    return computeSebuscalinesSimulation({
      availableSebuscalines,
      simulationMode,
      processedScrolls,
      tourmalineItem,
      tourmalinePrice,
      tourmalineRatio,
    });
  }, [
    isSimulatorOpen,
    availableSebuscalines,
    simulationMode,
    processedScrolls,
    tourmalineItem,
    tourmalinePrice,
    tourmalineRatio,
  ]);

  return {
    isUserJobsEnabled,
    activeTab,
    setActiveTab,
    marketPrices,
    salesVolumes,
    statFilter,
    setStatFilter,
    jobFilter,
    setJobFilter,
    searchQuery,
    setSearchQuery,
    limitFilter,
    setLimitFilter,
    editingPriceId,
    setEditingPriceId,
    tempPriceValue,
    setTempPriceValue,
    scrollForSalesVolume,
    setScrollForSalesVolume,
    sortField,
    setSortField,
    sortAsc,
    setSortAsc,
    isSimulatorOpen,
    setIsSimulatorOpen,
    availableSebuscalines,
    setAvailableSebuscalines,
    simulationMode,
    setSimulationMode,
    statToLevelUp,
    setStatToLevelUp,
    tourmalineItem,
    tourmalinePrice,
    tourmalineRatio,
    processedScrolls,
    filteredScrolls,
    topProfitScroll,
    topVolumeScroll,
    avgMarketRatio,
    processedConsumables,
    filteredConsumables,
    statProgressionAnalysis,
    simulationResults,
    handleSavePrice,
    refreshData,
  };
}
