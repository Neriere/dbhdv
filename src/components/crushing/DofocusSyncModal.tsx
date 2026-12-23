import React, { useState, useEffect, useMemo } from "react";
import { CheckCircle2, AlertCircle, X, Upload, Download, Sliders, Terminal } from "lucide-react";
import {
  DofocusSyncResult,
  normalizeServerToSlug,
  normalizeServerToDoFocusName,
  importCoefficientsFromJson,
} from "../../services/dofocusService";
import {
  getAllSavedItemCoefficients,
  getAllSavedItemCoefficientTimestamps,
  hasCoefficientSyncBackup,
  restoreLastCoefficientSyncBackup,
} from "../../data/dofusRuneWeights";
import { PriceProfile } from "../../types";
import { getPriceProfiles, getActivePriceProfile } from "../../services/dofusDbService";
import { getProfileCategoryInfo } from "../../utils/serverUtils";
import { ModalPortal } from "../common/ModalPortal";
import { DofocusImportTab, DofocusCollectorTab, DofocusExportTab } from "./DofocusSyncTabs";

interface DofocusSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSyncCompleted?: (result: DofocusSyncResult) => void;
  activeProfile?: PriceProfile;
}

const DOFUS_DOFOCUS_SERVERS = [
  "Draconiros",
  "Dakal",
  "Mikhal",
  "Kourial",
  "Brial",
  "Rafal",
  "Salar",
  "TalKasha",
  "HellMina",
  "Imagiro",
  "Orukam",
  "Tylezia",
  "Ombre",
];

export const DofocusSyncModal: React.FC<DofocusSyncModalProps> = ({
  isOpen,
  onClose,
  onSyncCompleted,
  activeProfile: propActiveProfile,
}) => {
  const [profiles, setProfiles] = useState<PriceProfile[]>(() => getPriceProfiles());
  const currentActiveProfile = propActiveProfile || getActivePriceProfile() || profiles[0];

  const [selectedServer, setSelectedServer] = useState<string>(
    normalizeServerToDoFocusName(currentActiveProfile?.name || "Draconiros"),
  );
  const [syncMode, setSyncMode] = useState<"import" | "collector" | "export">("import");
  const [jsonInput, setJsonInput] = useState<string>("");
  const [isProcessingJson, setIsProcessingJson] = useState<boolean>(false);
  const [syncResult, setSyncResult] = useState<DofocusSyncResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [restoreFeedback, setRestoreFeedback] = useState<string | null>(null);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSyncResult(null);
    setRestoreFeedback(null);
    setExportFeedback(null);

    const latestProfiles = getPriceProfiles();
    setProfiles(latestProfiles);
    const active = propActiveProfile || getActivePriceProfile() || latestProfiles[0];
    if (active) {
      setSelectedServer(normalizeServerToDoFocusName(active.name || active.slug));
    }
  }, [isOpen, propActiveProfile]);

  const selectedServerSlug = useMemo(
    () => normalizeServerToSlug(selectedServer),
    [selectedServer],
  );

  const matchedProfile = useMemo(() => {
    return (
      profiles.find((p) => normalizeServerToSlug(p.slug || p.name) === selectedServerSlug) ||
      profiles.find((p) => normalizeServerToSlug(p.name) === selectedServerSlug)
    );
  }, [profiles, selectedServerSlug]);

  const categoryInfo = useMemo(
    () => getProfileCategoryInfo(matchedProfile),
    [matchedProfile],
  );

  const localStats = useMemo(() => {
    const coeffs = getAllSavedItemCoefficients(selectedServerSlug);
    const timestamps = getAllSavedItemCoefficientTimestamps(selectedServerSlug);
    const ids = Object.keys(coeffs).map(Number);
    const totalCount = ids.length;

    let avg = 100;
    let profitable = 0;
    let lastTs = 0;

    if (totalCount > 0) {
      const vals = ids.map((id) => coeffs[id]).filter((n) => !Number.isNaN(n));
      if (vals.length > 0) {
        avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
        profitable = vals.filter((n) => n >= 150).length;
      }
      for (const id of ids) {
        const ts = Number(timestamps[id]) || 0;
        if (ts > lastTs) lastTs = ts;
      }
    }

    return {
      totalCount,
      averageCoeff: avg,
      profitableCount: profitable,
      lastUpdated: lastTs > 0 ? lastTs : null,
      hasBackup: hasCoefficientSyncBackup(selectedServerSlug),
    };
  }, [selectedServerSlug, syncResult, restoreFeedback]);

  const handleRestoreBackup = () => {
    const res = restoreLastCoefficientSyncBackup(selectedServerSlug);
    if (res.success) {
      setRestoreFeedback(res.message);
      setSyncResult(null);
      setErrorMsg(null);
      setTimeout(() => setRestoreFeedback(null), 5000);
      if (onSyncCompleted) {
        onSyncCompleted({
          server: selectedServer,
          serverSlug: selectedServerSlug,
          totalAvailable: localStats.totalCount,
          updatedCount: 0,
          skippedCount: 0,
          averageCoefficient: localStats.averageCoeff,
          topProfitableItemsCount: localStats.profitableCount,
          timestamp: Date.now(),
        });
      }
    } else {
      setErrorMsg(res.message);
    }
  };

  const handleClearManualEdits = () => {
    if (
      confirm(
        `¿Deseas desmarcar las etiquetas 'Manual' en ${selectedServer}? Los coeficientes seguirán guardados y pasarán a actualizarse con fechas reales.`,
      )
    ) {
      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem(`dofus_user_item_coeff_manual_edits_${selectedServerSlug}`);
        } catch {}
        window.dispatchEvent(
          new CustomEvent("dofus_coefficients_updated", {
            detail: { server: selectedServerSlug, timestamp: Date.now() },
          }),
        );
      }
      setRestoreFeedback(`Se limpiaron las marcas manuales de ${selectedServer}.`);
      setTimeout(() => setRestoreFeedback(null), 4000);
    }
  };

  const handleExportCoefficients = () => {
    const coeffs = getAllSavedItemCoefficients(selectedServerSlug);
    const timestamps = getAllSavedItemCoefficientTimestamps(selectedServerSlug);
    const entries = Object.entries(coeffs).map(([idStr, val]) => ({
      itemId: Number(idStr),
      coefficient: val,
      updatedAt: timestamps[Number(idStr)] || Date.now(),
    }));

    if (entries.length === 0) {
      setErrorMsg(`No hay coeficientes guardados en ${selectedServer} para exportar.`);
      return;
    }

    const payload = {
      server: selectedServer,
      serverSlug: selectedServerSlug,
      timestamp: Date.now(),
      total: entries.length,
      coefficients: entries,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dofocus_coeficientes_${selectedServer}_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setExportFeedback(
      `Archivo descargado con ${entries.length.toLocaleString()} coeficientes de ${selectedServer}.`,
    );
    setTimeout(() => setExportFeedback(null), 4000);
  };

  const processImportContent = (content: string) => {
    setIsProcessingJson(true);
    setErrorMsg(null);
    setRestoreFeedback(null);
    setSyncResult(null);

    try {
      let targetServer = selectedServer;
      try {
        const parsed = JSON.parse(content) as { server?: unknown };
        if (typeof parsed?.server === "string") {
          const norm = normalizeServerToDoFocusName(parsed.server);
          if (norm) {
            targetServer = norm;
            setSelectedServer(norm);
          }
        }
      } catch {}

      const res = importCoefficientsFromJson(content, targetServer);
      setSyncResult(res);
      setJsonInput("");
      if (onSyncCompleted) onSyncCompleted(res);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Error al procesar el archivo JSON");
    } finally {
      setIsProcessingJson(false);
    }
  };

  const handleImportJson = () => {
    if (!jsonInput.trim()) {
      setErrorMsg("Pega el texto JSON de coeficientes antes de continuar.");
      return;
    }
    processImportContent(jsonInput);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === "string") {
        processImportContent(event.target.result);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-start justify-center py-8 px-4 overflow-y-auto bg-slate-950/80">
        <div
          className="p3r-panel max-w-xl w-full p-5 sm:p-6 space-y-4 text-slate-200 relative max-h-[92vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-black text-white uppercase tracking-wide">
                  Coeficientes de Rotura
                </h3>
                <p className="text-xs text-slate-400">
                  Importación JSON y gestión por servidor preservando fecha real de origen
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 border border-slate-700 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="bg-slate-950 border border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 font-bold uppercase">Servidor:</span>
                <select
                  value={selectedServer}
                  onChange={(e) => setSelectedServer(e.target.value)}
                  className="p3r-input px-2.5 py-1 text-xs font-bold cursor-pointer"
                >
                  {DOFUS_DOFOCUS_SERVERS.map((srv) => (
                    <option key={srv} value={srv}>{srv}</option>
                  ))}
                </select>
                <span className={`text-[10px] px-2 py-0.5 border uppercase tracking-wider font-bold ${categoryInfo.badgeClass}`}>
                  {categoryInfo.label}
                </span>
              </div>
              {localStats.lastUpdated && (
                <span className="text-[11px] text-slate-400 font-mono">
                  Actualizado: {new Date(localStats.lastUpdated).toLocaleDateString()}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800">
              <div className="bg-slate-900 p-2 text-center border border-slate-800">
                <span className="text-[10px] text-slate-400 block font-medium uppercase">Objetos Guardados</span>
                <span className="text-sm font-black text-white font-mono">{localStats.totalCount.toLocaleString()}</span>
              </div>
              <div className="bg-slate-900 p-2 text-center border border-slate-800">
                <span className="text-[10px] text-slate-400 block font-medium uppercase">Coeficiente Medio</span>
                <span className="text-sm font-black text-amber-300 font-mono">{localStats.averageCoeff}%</span>
              </div>
              <div className="bg-slate-900 p-2 text-center border border-slate-800">
                <span className="text-[10px] text-slate-400 block font-medium uppercase">Mayores a 150%</span>
                <span className="text-sm font-black text-emerald-400 font-mono">{localStats.profitableCount.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 p-1 bg-slate-950 border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setSyncMode("import")}
              className={`flex-1 py-1.5 px-3 font-bold uppercase flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                syncMode === "import" ? "bg-white text-slate-950 border border-sky-400 font-black" : "text-slate-400 hover:text-white"
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importar JSON</span>
            </button>
            <button
              type="button"
              onClick={() => setSyncMode("collector")}
              className={`flex-1 py-1.5 px-3 font-bold uppercase flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                syncMode === "collector" ? "bg-white text-slate-950 border border-amber-400 font-black" : "text-slate-400 hover:text-white"
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Extensión y CLI</span>
            </button>
            <button
              type="button"
              onClick={() => setSyncMode("export")}
              className={`flex-1 py-1.5 px-3 font-bold uppercase flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                syncMode === "export" ? "bg-white text-slate-950 border border-emerald-400 font-black" : "text-slate-400 hover:text-white"
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar y Respaldo</span>
            </button>
          </div>

          {syncResult && (
            <div className="bg-slate-900 border border-emerald-500/50 border-l-4 border-l-emerald-400 p-3 space-y-1 text-xs text-emerald-200">
              <div className="flex items-center gap-2 font-bold text-white">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Coeficientes cargados para {syncResult.server}.</span>
              </div>
              <p className="text-slate-300 text-[11px]">
                Se actualizaron <strong>{syncResult.updatedCount.toLocaleString()}</strong> de{" "}
                <strong>{syncResult.totalAvailable.toLocaleString()}</strong> objetos respetando fechas de origen.
              </p>
            </div>
          )}

          {restoreFeedback && (
            <div className="bg-slate-900 border border-sky-500/50 border-l-4 border-l-sky-400 p-3 text-xs text-sky-200 flex items-center gap-2 font-bold">
              <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{restoreFeedback}</span>
            </div>
          )}

          {exportFeedback && (
            <div className="bg-slate-900 border border-emerald-500/50 border-l-4 border-l-emerald-400 p-3 text-xs text-emerald-200 flex items-center gap-2 font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{exportFeedback}</span>
            </div>
          )}

          {errorMsg && (
            <div className="bg-slate-900 border border-rose-500/50 border-l-4 border-l-rose-400 p-3 text-xs text-rose-200 flex items-center gap-2 font-bold">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {syncMode === "import" && (
            <DofocusImportTab
              selectedServer={selectedServer}
              jsonInput={jsonInput}
              setJsonInput={setJsonInput}
              isProcessingJson={isProcessingJson}
              onImportJson={handleImportJson}
              onFileUpload={handleFileUpload}
            />
          )}

          {syncMode === "collector" && <DofocusCollectorTab />}

          {syncMode === "export" && (
            <DofocusExportTab
              selectedServer={selectedServer}
              totalCount={localStats.totalCount}
              hasBackup={localStats.hasBackup}
              onExport={handleExportCoefficients}
              onRestore={handleRestoreBackup}
              onClearManual={handleClearManualEdits}
            />
          )}

          <div className="pt-1 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white font-bold text-xs uppercase transition-colors cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
