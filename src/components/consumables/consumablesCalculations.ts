import {
  CHARACTERISTIC_SCROLLS,
  CHARACTERISTIC_CONSUMABLES,
  CharacteristicScrollItem,
} from '../../data/characteristicConsumablesData';
import { analyzeSalesVolume } from '../../services/salesVolumeService';
import { MarketPriceMap, SalesVolumeMap } from '../../types';
import {
  ProcessedScrollItem,
  ProcessedConsumableItem,
  SimulationResult,
} from './types';

export function computeProcessedScrolls(
  marketPrices: MarketPriceMap,
  salesVolumes: SalesVolumeMap,
  tourmalineRatio: number,
): ProcessedScrollItem[] {
  return CHARACTERISTIC_SCROLLS.map((scroll) => {
    const price = marketPrices[scroll.id] || 0;
    const vol = salesVolumes[scroll.id];
    const analysis = analyzeSalesVolume(price, vol);
    const sales24h = analysis.sales24h;
    const sales7d = analysis.sales7d;
    const sales30d = analysis.sales30d;
    const avgDailySales = analysis.avgDailySales;

    const ratio =
      scroll.sebuscalines > 0 && price > 0 ? Math.round(price / scroll.sebuscalines) : 0;

    const vsTourmalinePct =
      tourmalineRatio > 0 && ratio > 0
        ? Math.round(((ratio - tourmalineRatio) / tourmalineRatio) * 100)
        : 0;

    const profitDaily = avgDailySales > 0 ? Math.round(price * avgDailySales) : 0;
    const effectiveVelocity =
      avgDailySales > 0 ? avgDailySales : sales24h > 0 ? sales24h : 0.1;
    let priorityScore = ratio * (1 + Math.log10(Math.max(1, effectiveVelocity)));
    if (scroll.isSpecial) {
      priorityScore *= 1.15;
    }

    return {
      ...scroll,
      price,
      sales24h,
      sales7d,
      sales30d,
      avgDailySales,
      ratio,
      vsTourmalinePct,
      profitDaily,
      priorityScore,
    };
  });
}

export function computeProcessedConsumables(
  marketPrices: MarketPriceMap,
): ProcessedConsumableItem[] {
  return CHARACTERISTIC_CONSUMABLES.map((c) => {
    const marketPrice = marketPrices[c.id] || 0;
    let craftCost = 0;
    let missingPrices = false;
    const ingredientsWithPrice = c.ingredients.map((ing) => {
      const ingPrice = marketPrices[ing.id] || 0;
      if (ingPrice === 0) missingPrices = true;
      const totalCost = ingPrice * ing.quantity;
      craftCost += totalCost;
      return { ...ing, unitPrice: ingPrice, totalCost };
    });

    const effectiveCost =
      craftCost > 0 && (marketPrice === 0 || craftCost < marketPrice)
        ? craftCost
        : marketPrice > 0
          ? marketPrice
          : craftCost;

    const costPerPoint = c.points > 0 ? Math.round(effectiveCost / c.points) : effectiveCost;

    let equivalentScrollTier: 'pequeño' | 'mediano' | 'grande' | 'potente' = 'pequeño';
    if (c.maxStatLimit <= 25) equivalentScrollTier = 'pequeño';
    else if (c.maxStatLimit <= 50) equivalentScrollTier = 'mediano';
    else if (c.maxStatLimit <= 80) equivalentScrollTier = 'grande';
    else equivalentScrollTier = 'potente';

    const equivScroll = CHARACTERISTIC_SCROLLS.find(
      (s) => s.stat === c.stat && s.tier === equivalentScrollTier,
    );
    const equivScrollPrice = equivScroll ? marketPrices[equivScroll.id] || 0 : 0;
    const equivScrollCostPerPoint = equivScroll
      ? equivScroll.points > 0
        ? Math.round(equivScrollPrice / equivScroll.points)
        : equivScrollPrice
      : 0;

    const savingsVsScrollPct =
      equivScrollCostPerPoint > 0 && costPerPoint > 0
        ? Math.round(
            ((equivScrollCostPerPoint - costPerPoint) / equivScrollCostPerPoint) * 100,
          )
        : 0;

    return {
      ...c,
      marketPrice,
      craftCost,
      missingPrices,
      effectiveCost,
      costPerPoint,
      ingredientsWithPrice,
      equivalentScrollTier,
      equivScroll,
      equivScrollPrice,
      equivScrollCostPerPoint,
      savingsVsScrollPct,
    };
  });
}

export function computeSebuscalinesSimulation(params: {
  availableSebuscalines: number;
  simulationMode: 'diversified' | 'max_profit';
  processedScrolls: ProcessedScrollItem[];
  tourmalineItem?: CharacteristicScrollItem;
  tourmalinePrice: number;
  tourmalineRatio: number;
}): SimulationResult | null {
  const {
    availableSebuscalines,
    simulationMode,
    processedScrolls,
    tourmalineItem,
    tourmalinePrice,
    tourmalineRatio,
  } = params;

  if (availableSebuscalines <= 0) return null;

  let remainingSeb = availableSebuscalines;
  const plan: SimulationResult['plan'] = [];
  const candidates = [...processedScrolls].filter((s) => s.price > 0);

  if (simulationMode === 'diversified') {
    if (tourmalineItem && tourmalinePrice > 0 && remainingSeb >= 200) {
      const tourmalineSebTarget = Math.floor(availableSebuscalines * 0.25);
      const count = Math.max(1, Math.floor(tourmalineSebTarget / 200));
      const cost = count * 200;
      const tourmalineProcessed = processedScrolls.find((s) => s.id === 15271);
      if (cost <= remainingSeb && tourmalineProcessed) {
        plan.push({
          scroll: tourmalineProcessed,
          count,
          costSeb: cost,
          estKamas: count * tourmalinePrice,
        });
        remainingSeb -= cost;
      }
    }

    const topScrolls = candidates
      .filter((s) => !s.isSpecial && s.ratio >= tourmalineRatio * 0.95)
      .sort((a, b) => b.ratio - a.ratio);

    for (const s of topScrolls) {
      if (remainingSeb < s.sebuscalines) continue;
      const maxUnits = s.tier === 'potente' ? 4 : s.tier === 'grande' ? 8 : 15;
      const affordable = Math.floor(remainingSeb / s.sebuscalines);
      const count = Math.min(maxUnits, affordable);
      if (count > 0) {
        const cost = count * s.sebuscalines;
        plan.push({ scroll: s, count, costSeb: cost, estKamas: count * s.price });
        remainingSeb -= cost;
      }
    }

    if (remainingSeb > 0) {
      for (const s of candidates.sort((a, b) => b.ratio - a.ratio)) {
        if (remainingSeb >= s.sebuscalines) {
          const count = Math.floor(remainingSeb / s.sebuscalines);
          const cost = count * s.sebuscalines;
          const existing = plan.find((p) => p.scroll.id === s.id);
          if (existing) {
            existing.count += count;
            existing.costSeb += cost;
            existing.estKamas += count * s.price;
          } else {
            plan.push({ scroll: s, count, costSeb: cost, estKamas: count * s.price });
          }
          remainingSeb -= cost;
        }
      }
    }
  } else {
    const sortedByRatio = candidates.sort((a, b) => b.ratio - a.ratio);
    for (const s of sortedByRatio) {
      if (remainingSeb >= s.sebuscalines) {
        const count = Math.floor(remainingSeb / s.sebuscalines);
        const cost = count * s.sebuscalines;
        plan.push({ scroll: s, count, costSeb: cost, estKamas: count * s.price });
        remainingSeb -= cost;
      }
    }
  }

  const totalKamas = plan.reduce((acc, item) => acc + item.estKamas, 0);
  const spentSeb = availableSebuscalines - remainingSeb;
  const globalRatio = spentSeb > 0 ? Math.round(totalKamas / spentSeb) : 0;

  return { plan, spentSeb, remainingSeb, totalKamas, globalRatio };
}
