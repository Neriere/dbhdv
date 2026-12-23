import { ItemSalesVolume, SalesVolumeMap } from "../types";

export type { ItemSalesVolume, SalesVolumeMap };
export { analyzeSalesVolume } from "./salesVolumeAnalyzer";
export type { SalesAnalysisResult } from "./salesVolumeAnalyzer";

const SALES_VOLUME_STORAGE_KEY = "dofus_sales_volume_v1";

export function getStoredSalesVolumeMap(): SalesVolumeMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(SALES_VOLUME_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function handleRemoteVolumeUpdate(itemId: number, remoteVolume: ItemSalesVolume): boolean {
  if (typeof window === "undefined" || !itemId || !remoteVolume) return false;
  const current = getStoredSalesVolumeMap();
  const existing = current[itemId];

  const localTime = existing?.updatedAt || 0;
  const remoteTime = remoteVolume.updatedAt || 0;

  if (remoteTime >= localTime || !existing) {
    const isQuotation =
      remoteVolume.sales7d !== undefined ||
      remoteVolume.sales30d !== undefined ||
      remoteVolume.sales24h !== undefined ||
      remoteVolume.suggestedPrice !== undefined;
    let resolvedSales24h =
      remoteVolume.sales24h !== undefined
        ? remoteVolume.sales24h
        : isQuotation
          ? 0
          : existing?.sales24h;
    let resolvedSales7d =
      remoteVolume.sales7d !== undefined
        ? remoteVolume.sales7d
        : isQuotation
          ? 0
          : existing?.sales7d;
    let resolvedSales30d =
      remoteVolume.sales30d !== undefined
        ? remoteVolume.sales30d
        : isQuotation
          ? 0
          : existing?.sales30d;

    if (resolvedSales24h != null && resolvedSales7d != null && resolvedSales24h > resolvedSales7d) {
      resolvedSales7d = resolvedSales24h;
    }
    if (resolvedSales7d != null && resolvedSales30d != null && resolvedSales7d > resolvedSales30d) {
      resolvedSales30d = resolvedSales7d;
    }

    const resolvedAvgDaily =
      resolvedSales24h === 0 && resolvedSales7d === 0
        ? 0
        : remoteVolume.avgDailySales !== undefined
          ? remoteVolume.avgDailySales
          : existing?.avgDailySales;

    const p24 = resolvedSales24h === 0 ? 0 : remoteVolume.price24h ?? existing?.price24h;
    const m24 = resolvedSales24h === 0 ? 0 : remoteVolume.median24h ?? existing?.median24h;
    let p7 = resolvedSales7d === 0 ? 0 : remoteVolume.price7d ?? existing?.price7d;
    let m7 = resolvedSales7d === 0 ? 0 : remoteVolume.median7d ?? existing?.median7d;
    if (resolvedSales7d > 0 && !p7 && p24) {
      p7 = p24;
      m7 = m24;
    }

    const sales360d = remoteVolume.sales360d ?? existing?.sales360d;
    const price360d = remoteVolume.price360d ?? existing?.price360d;
    const median360d = remoteVolume.median360d ?? existing?.median360d;
    const quotation360dDaysObserved =
      remoteVolume.quotation360dDaysObserved ?? existing?.quotation360dDaysObserved;
    const has360d = sales360d !== undefined || price360d !== undefined;
    const is360dLowConfidence = has360d
      ? quotation360dDaysObserved == null || quotation360dDaysObserved < 180
      : undefined;

    current[itemId] = {
      ...existing,
      ...remoteVolume,
      sales24h: resolvedSales24h,
      sales7d: resolvedSales7d,
      sales30d: resolvedSales30d,
      sales360d,
      price24h: p24,
      median24h: m24,
      price7d: p7,
      median7d: m7,
      price360d,
      median360d,
      quotation360dDaysObserved,
      is360dLowConfidence,
      avgDailySales: resolvedAvgDaily,
      updatedAt: remoteTime || Date.now(),
    };
    try {
      localStorage.setItem(SALES_VOLUME_STORAGE_KEY, JSON.stringify(current));
      window.dispatchEvent(
        new CustomEvent("dofus_sales_volume_updated", {
          detail: { itemId, volume: current[itemId] },
        }),
      );
      return true;
    } catch (e) {
      console.warn("[handleRemoteVolumeUpdate] Storage write error:", e);
    }
  }
  return false;
}

export function syncRemoteSalesVolume(remoteMap: SalesVolumeMap): SalesVolumeMap {
  if (typeof window === "undefined") return remoteMap || {};
  const current = getStoredSalesVolumeMap();
  const localNewerToPush: Record<number, ItemSalesVolume> = {};
  let hasLocalUpdates = false;

  if (remoteMap && typeof remoteMap === "object") {
    for (const [idStr, remoteVol] of Object.entries(remoteMap)) {
      const itemId = Number(idStr);
      if (!itemId || !remoteVol) continue;

      const localVol = current[itemId];
      const localTime = localVol?.updatedAt || 0;
      const remoteTime = remoteVol.updatedAt || 0;

      if (!localVol || remoteTime >= localTime) {
        const isQuotation =
          remoteVol.sales7d !== undefined ||
          remoteVol.sales30d !== undefined ||
          remoteVol.sales24h !== undefined ||
          remoteVol.suggestedPrice !== undefined;
        let resolvedSales24h =
          remoteVol.sales24h !== undefined
            ? remoteVol.sales24h
            : isQuotation
              ? 0
              : localVol?.sales24h;
        let resolvedSales7d =
          remoteVol.sales7d !== undefined
            ? remoteVol.sales7d
            : isQuotation
              ? 0
              : localVol?.sales7d;
        let resolvedSales30d =
          remoteVol.sales30d !== undefined
            ? remoteVol.sales30d
            : isQuotation
              ? 0
              : localVol?.sales30d;

        if (resolvedSales24h != null && resolvedSales7d != null && resolvedSales24h > resolvedSales7d) {
          resolvedSales7d = resolvedSales24h;
        }
        if (resolvedSales7d != null && resolvedSales30d != null && resolvedSales7d > resolvedSales30d) {
          resolvedSales30d = resolvedSales7d;
        }

        const resolvedAvgDaily =
          resolvedSales24h === 0 && resolvedSales7d === 0
            ? 0
            : remoteVol.avgDailySales !== undefined
              ? remoteVol.avgDailySales
              : localVol?.avgDailySales;

        const p24 = resolvedSales24h === 0 ? 0 : remoteVol.price24h ?? localVol?.price24h;
        const m24 = resolvedSales24h === 0 ? 0 : remoteVol.median24h ?? localVol?.median24h;
        let p7 = resolvedSales7d === 0 ? 0 : remoteVol.price7d ?? localVol?.price7d;
        let m7 = resolvedSales7d === 0 ? 0 : remoteVol.median7d ?? localVol?.median7d;
        if (resolvedSales7d > 0 && !p7 && p24) {
          p7 = p24;
          m7 = m24;
        }

        const sales360d = remoteVol.sales360d ?? localVol?.sales360d;
        const price360d = remoteVol.price360d ?? localVol?.price360d;
        const median360d = remoteVol.median360d ?? localVol?.median360d;
        const quotation360dDaysObserved =
          remoteVol.quotation360dDaysObserved ?? localVol?.quotation360dDaysObserved;
        const has360d = sales360d !== undefined || price360d !== undefined;
        const is360dLowConfidence = has360d
          ? quotation360dDaysObserved == null || quotation360dDaysObserved < 180
          : undefined;

        current[itemId] = {
          ...localVol,
          ...remoteVol,
          sales24h: resolvedSales24h,
          sales7d: resolvedSales7d,
          sales30d: resolvedSales30d,
          sales360d,
          price24h: p24,
          median24h: m24,
          price7d: p7,
          median7d: m7,
          price360d,
          median360d,
          quotation360dDaysObserved,
          is360dLowConfidence,
          avgDailySales: resolvedAvgDaily,
        };
        hasLocalUpdates = true;
      } else {
        localNewerToPush[itemId] = localVol;
      }
    }
  }

  for (const [idStr, localVol] of Object.entries(current)) {
    const itemId = Number(idStr);
    if (!itemId || !localVol) continue;
    if (!remoteMap || !remoteMap[itemId]) {
      localNewerToPush[itemId] = localVol;
    }
  }

  if (hasLocalUpdates) {
    try {
      localStorage.setItem(SALES_VOLUME_STORAGE_KEY, JSON.stringify(current));
      window.dispatchEvent(
        new CustomEvent("dofus_sales_volume_updated", {
          detail: { count: Object.keys(current).length },
        }),
      );
    } catch (e) {
      console.warn("[syncRemoteSalesVolume] Storage write error:", e);
    }
  }

  if (
    Object.keys(localNewerToPush).length > 0 &&
    typeof window !== "undefined" &&
    window.location?.host
  ) {
    void fetch("/api/local-db/sales-volume/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ volumes: localNewerToPush }),
    }).catch((err) => {
      console.warn("[syncRemoteSalesVolume] Error sincronizando cambios locales a la nube:", err);
    });
  }

  return current;
}

export async function fetchAndSyncSalesVolume(): Promise<SalesVolumeMap> {
  if (typeof window === "undefined" || !window.location?.host) return getStoredSalesVolumeMap();
  try {
    const res = await fetch("/api/local-db/sales-volume");
    if (!res.ok) return getStoredSalesVolumeMap();
    const data = await res.json();
    if (data?.salesVolume) {
      return syncRemoteSalesVolume(data.salesVolume);
    }
  } catch (err) {
    console.warn("[fetchAndSyncSalesVolume] Error fetching sales volume:", err);
  }
  return getStoredSalesVolumeMap();
}

export function saveItemSalesVolume(
  itemId: number,
  volume: Partial<ItemSalesVolume>,
): SalesVolumeMap {
  const current = getStoredSalesVolumeMap();
  const existing = current[itemId] || {};
  const now = Date.now();

  const updated: ItemSalesVolume = {
    ...existing,
    ...volume,
    updatedAt: now,
  };

  current[itemId] = updated;

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(SALES_VOLUME_STORAGE_KEY, JSON.stringify(current));
      window.dispatchEvent(
        new CustomEvent("dofus_sales_volume_updated", {
          detail: { itemId, volume: updated },
        }),
      );
    } catch (e) {
      console.warn("Error guardando volumen de ventas localmente:", e);
    }

    if (window.location?.host) {
      void fetch(`/api/local-db/sales-volume/${itemId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ volume: updated, updatedAt: now }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data && data.volume && data.volume.updatedAt > now) {
            handleRemoteVolumeUpdate(itemId, data.volume);
          }
        })
        .catch((err) => {
          console.warn("[saveItemSalesVolume] Error enviando a la nube:", err);
        });
    }
  }

  return current;
}
