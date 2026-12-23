import { ItemSalesVolume } from "../types";

export interface SalesAnalysisResult {
  hasData: boolean;
  sales24h: number;
  sales7d: number;
  sales30d: number;
  avgDailySales: number;
  hasRecentSales: boolean;
  daysToSell: number | null;
  turnoverRating: "alta" | "media" | "baja" | null;
  turnoverLabel: string | null;
  momentum: "acelerado" | "estable" | "desacelerado" | null;
  suggestedPrice: number | null;
}

function getRobustPeriodPrice(price?: number, median?: number, vol = 0): number {
  if (price && median && price > 0 && median > 0) {
    if (price > median * 1.8) return median;
    if (vol >= 2 && median < price) {
      return Math.round(median * 0.7 + price * 0.3);
    }
    if (price < median * 0.5) return median;
    return price;
  }
  return (median && median > 0 ? median : price) || 0;
}

export function analyzeSalesVolume(
  currentPrice: number,
  volume?: ItemSalesVolume | null,
): SalesAnalysisResult {
  const v24h = volume?.sales24h;
  const v7d = volume?.sales7d;
  const v30d = volume?.sales30d;
  const directDaily = volume?.avgDailySales;

  const hasPeriodData =
    (v24h !== undefined && v24h > 0) ||
    (v7d !== undefined && v7d > 0) ||
    (v30d !== undefined && v30d > 0);
  const hasDirectDaily = directDaily !== undefined && directDaily > 0;

  if (!hasPeriodData && !hasDirectDaily) {
    return {
      hasData: false,
      sales24h: v24h ?? 0,
      sales7d: v7d ?? 0,
      sales30d: v30d ?? 0,
      avgDailySales: 0,
      hasRecentSales: false,
      daysToSell: null,
      turnoverRating: null,
      turnoverLabel: null,
      momentum: null,
      suggestedPrice: null,
    };
  }

  const s24h = Math.max(0, v24h || 0);
  const s7d = Math.max(s24h, v7d || 0);
  const s30d = Math.max(s7d, v30d || 0);
  const hasRecentSales = s24h > 0 || s7d > 0 || (hasDirectDaily && directDaily! > 0);

  const dailyFrom7d = s7d / 7;
  const dailyFrom30d = s30d / 30;

  let weightedDaily = 0;
  let weightsSum = 0;

  if (v24h !== undefined && v24h >= 0) {
    weightedDaily += s24h * 0.5;
    weightsSum += 0.5;
  }
  if (v7d !== undefined && v7d >= 0) {
    weightedDaily += dailyFrom7d * 0.35;
    weightsSum += 0.35;
  }
  if (v30d !== undefined && v30d >= 0) {
    weightedDaily += dailyFrom30d * 0.15;
    weightsSum += 0.15;
  }

  let avgDaily = weightsSum > 0 ? weightedDaily / weightsSum : directDaily || 0;
  if (!hasPeriodData && hasDirectDaily) {
    avgDaily = directDaily!;
  }

  if (!hasRecentSales && (v24h !== undefined || v7d !== undefined)) {
    avgDaily = 0;
  }

  const daysToSell = avgDaily > 0 ? 1 / avgDaily : null;

  let turnoverRating: "alta" | "media" | "baja" | null = null;
  let turnoverLabel: string | null = null;

  if (avgDaily >= 3) {
    turnoverRating = "alta";
    turnoverLabel = "Alta rotación (< 8 horas)";
  } else if (avgDaily >= 1) {
    turnoverRating = "alta";
    turnoverLabel = "Alta rotación (~1 día)";
  } else if (avgDaily >= 0.25) {
    turnoverRating = "media";
    turnoverLabel = `Rotación media (~${Math.round(daysToSell || 3)} días)`;
  } else if (avgDaily > 0) {
    turnoverRating = "baja";
    turnoverLabel = `Rotación lenta (~${Math.round(daysToSell || 7)} días)`;
  }

  let momentum: "acelerado" | "estable" | "desacelerado" | null = null;
  if (s7d > 0 && v24h !== undefined) {
    const expected24h = s7d / 7;
    if (s24h > expected24h * 1.3) {
      momentum = "acelerado";
    } else if (s24h < expected24h * 0.7) {
      momentum = "desacelerado";
    } else {
      momentum = "estable";
    }
  }

  let suggestedPrice: number | null = null;
  const hasDowntrendOutlier = Boolean(
    volume?.suggestedPrice &&
      s24h >= 3 &&
      volume?.median24h &&
      volume.suggestedPrice > volume.median24h * 1.8,
  );
  const hasOutlierSuggestedPrice =
    Boolean(
      volume?.suggestedPrice &&
        volume?.median7d &&
        volume.suggestedPrice > volume.median7d * 1.8,
    ) || hasDowntrendOutlier;

  if (volume?.suggestedPrice && volume.suggestedPrice > 0 && !hasOutlierSuggestedPrice) {
    suggestedPrice = Math.round(volume.suggestedPrice);
  } else if (
    (volume?.price24h && volume.price24h > 0) ||
    (volume?.price7d && volume.price7d > 0) ||
    (volume?.price30d && volume.price30d > 0) ||
    (volume?.median24h && volume.median24h > 0) ||
    (volume?.median7d && volume.median7d > 0) ||
    (volume?.median30d && volume.median30d > 0)
  ) {
    const p24 =
      (volume?.price24h || volume?.median24h) && s24h > 0
        ? getRobustPeriodPrice(volume.price24h, volume.median24h, s24h)
        : 0;
    const p7 =
      (volume?.price7d || volume?.median7d) && s7d > 0
        ? getRobustPeriodPrice(volume.price7d, volume.median7d, s7d)
        : 0;
    const p30 =
      (volume?.price30d || volume?.median30d) && s30d > 0
        ? getRobustPeriodPrice(volume.price30d, volume.median30d, s30d)
        : 0;

    const isDowntrend = s24h >= 3 && p24 > 0 && p7 > 0 && p24 < p7 * 0.65;

    let wSum = 0;
    let wTot = 0;
    if (p24 > 0) {
      const w = isDowntrend ? 0.8 : 0.45;
      wSum += p24 * w;
      wTot += w;
    }
    if (p7 > 0) {
      const w = isDowntrend ? 0.15 : 0.35;
      wSum += p7 * w;
      wTot += w;
    }
    if (p30 > 0) {
      const w = isDowntrend ? 0.05 : 0.2;
      wSum += p30 * w;
      wTot += w;
    }
    if (wTot > 0) {
      suggestedPrice = Math.round(wSum / wTot);
      if (isDowntrend && suggestedPrice > p24 * 1.4) {
        suggestedPrice = Math.round(p24 * 1.4);
      }
    }
  }

  if (!suggestedPrice && volume?.suggestedPrice && volume.suggestedPrice > 0) {
    suggestedPrice = Math.round(volume.median7d || volume.median30d || volume.suggestedPrice);
  }

  if (!suggestedPrice && currentPrice > 0) {
    if (turnoverRating === "alta") {
      suggestedPrice = Math.round(currentPrice * 0.99);
    } else if (turnoverRating === "media") {
      suggestedPrice = Math.round(currentPrice * 0.98);
    } else if (turnoverRating === "baja") {
      suggestedPrice = Math.round(currentPrice * 0.95);
    } else {
      suggestedPrice = currentPrice;
    }
  }

  return {
    hasData: true,
    sales24h: s24h,
    sales7d: s7d,
    sales30d: s30d,
    avgDailySales: Number(avgDaily.toFixed(2)),
    hasRecentSales,
    daysToSell: daysToSell ? Number(daysToSell.toFixed(1)) : null,
    turnoverRating,
    turnoverLabel,
    momentum,
    suggestedPrice,
  };
}
