import React, { useState, useEffect, useCallback } from "react";
import {
  RefreshCw,
  Database,
  Layers,
  Filter,
  Sparkles,
  Wrench,
  Server,
  FileJson,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { P3rSectionHeader } from "./layout/P3rSectionHeader";
import { playP3rSfx } from "../utils/p3rSfx";
import { isLocalRuntime } from "../utils/iconUrl";
import { SyncStatus } from "../types";
import {
  getSyncStatus,
  initializeDatabase,
  getImportedItems,
  getStoredRecipes,
  fetchLiveSyncStatus,
} from "../services/dofusDbService";

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "hace menos de 1 min";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `hace ${diffDays} ${diffDays === 1 ? "día" : "días"}`;
}

function formatPatchSource(source?: string): string {
  if (source === "local_unity_client") return "Cliente local Unity";
  if (source === "dofusdb_api_fallback") return "Respaldo CLI DofusDB";
  return source || "No registrado";
}

export const DofusImporter: React.FC = () => {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(getSyncStatus());
  const [itemsCount, setItemsCount] = useState<number>(0);
  const [recipesCount, setRecipesCount] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const syncLocalCounters = useCallback(() => {
    setSyncStatus(getSyncStatus());
    setItemsCount(getImportedItems().length);
    setRecipesCount(Object.keys(getStoredRecipes()).length);
  }, []);

  const handleRefreshStatus = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const live = await fetchLiveSyncStatus();
      if (live) {
        setSyncStatus((prev) => ({ ...prev, ...live }));
      }
      setItemsCount(getImportedItems().length);
      setRecipesCount(Object.keys(getStoredRecipes()).length);
    } catch (error) {
      console.error("No se pudo consultar el estado de Turso:", error);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void handleRefreshStatus();

    initializeDatabase()
      .then(() => {
        syncLocalCounters();
      })
      .catch((error) => {
        console.error("No se pudo inicializar la lectura local:", error);
      });
  }, [handleRefreshStatus, syncLocalCounters]);

  useEffect(() => {
    window.addEventListener("dofus_database_updated", syncLocalCounters);
    return () => {
      window.removeEventListener("dofus_database_updated", syncLocalCounters);
    };
  }, [syncLocalCounters]);

  const handleExportDatabase = () => {
    window.location.href = "/api/local-db/export-database";
  };

  const handleExportJson = () => {
    window.location.href = "/api/local-db/export-json";
  };

  const showLocalDbDownload = isLocalRuntime();
  const displayItems = syncStatus.totalImported > 0 ? syncStatus.totalImported : itemsCount;
  const displayRecipes = (syncStatus.recipesCount ?? 0) > 0 ? (syncStatus.recipesCount ?? 0) : recipesCount;
  const displayVersion = syncStatus.gameVersion
    ? `Dofus ${syncStatus.gameVersion}`
    : "Sin versión registrada";

  return (
    <div className="space-y-4">
      <P3rSectionHeader
        index="05"
        category="DATOS"
        title="BASE DE DATOS"
        subtitle="Estado de solo lectura del catálogo sincronizado en Turso"
        rightSlot={
          <>
            <button
              type="button"
              onClick={() => {
                playP3rSfx("open");
                void handleRefreshStatus();
              }}
              disabled={isRefreshing}
              title="Consultar nuevamente la fecha y conteos desde Turso"
              className="dofus-btn-subtle flex items-center gap-1.5 px-3 py-2 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-sky-400 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>Actualizar estado</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playP3rSfx("open");
                handleExportJson();
              }}
              title="Descargar respaldo de lectura en formato JSON"
              className="dofus-btn-subtle flex items-center gap-1.5 px-3 py-2"
            >
              <FileJson className="w-3.5 h-3.5 text-emerald-400" />
              <span>Exportar JSON</span>
            </button>
            {showLocalDbDownload && (
              <button
                type="button"
                onClick={() => {
                  playP3rSfx("open");
                  handleExportDatabase();
                }}
                title="Descargar archivo binario SQLite (.db)"
                className="dofus-btn-subtle flex items-center gap-1.5 px-3 py-2"
              >
                <Database className="w-3.5 h-3.5 text-amber-400" />
                <span>.db</span>
              </button>
            )}
          </>
        }
      />

      <div className="bg-slate-900 border-2 border-slate-800 p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 bg-slate-950 border border-slate-700 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 text-sky-400" />
            </div>
            <div className="space-y-0.5">
              <div className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                Última sincronización con Turso
              </div>
              <div className="text-base sm:text-lg font-mono tabular-nums font-bold text-white">
                {syncStatus.lastSyncTimestamp
                  ? new Date(syncStatus.lastSyncTimestamp).toLocaleString("es-ES")
                  : "Sin sincronizaciones registradas"}
              </div>
              {syncStatus.lastSyncTimestamp && (
                <div className="text-xs font-mono text-slate-400">
                  {formatRelativeTime(syncStatus.lastSyncTimestamp)}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 bg-slate-950 border border-slate-700 text-xs font-mono font-bold text-white">
              {displayVersion}
            </span>
            <span className="px-2.5 py-1 bg-slate-950 border border-slate-700 text-xs font-mono text-slate-300">
              {formatPatchSource(syncStatus.patchSource)}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
          <span className="font-mono">
            {syncStatus.progressMessage || "Catálogo disponible en modo lectura."}
          </span>
          {syncStatus.patchBuildDate && (
            <span className="font-mono text-slate-400 shrink-0">
              Build cliente: {new Date(syncStatus.patchBuildDate).toLocaleDateString("es-ES")}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-slate-900 border border-slate-800 p-3.5 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400 uppercase font-bold tracking-wider">
              Objetos en Turso
            </span>
            <Layers className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-white">
            {displayItems.toLocaleString("es-ES")}
          </div>
          <p className="text-[11px] text-slate-500">Catálogo indexado</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-3.5 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400 uppercase font-bold tracking-wider">
              Recetas
            </span>
            <Wrench className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-400">
            {displayRecipes.toLocaleString("es-ES")}
          </div>
          <p className="text-[11px] text-slate-500">Recetas activas</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-3.5 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400 uppercase font-bold tracking-wider">
              Equipamiento
            </span>
            <Filter className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-400">
            {(syncStatus.equipablesCount ?? 0).toLocaleString("es-ES")}
          </div>
          <p className="text-[11px] text-slate-500">Armas y equipamiento</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-3.5 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400 uppercase font-bold tracking-wider">
              Recursos y Consumibles
            </span>
            <Sparkles className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-sky-400">
            {((syncStatus.consumablesCount ?? 0) + (syncStatus.resourcesCount ?? 0)).toLocaleString("es-ES")}
          </div>
          <p className="text-[11px] text-slate-500">Ingredientes y consumibles</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-3.5 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400 uppercase font-bold tracking-wider">
              Omitidos
            </span>
            <ShieldCheck className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-400">
            {(syncStatus.cosmeticsOmittedCount ?? 0).toLocaleString("es-ES")}
          </div>
          <p className="text-[11px] text-slate-500">Cosméticos y misión</p>
        </div>
      </div>

      <div className="p-3.5 bg-slate-950 border border-slate-800 text-xs text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span>
          El catálogo en Turso es de solo lectura desde el navegador. Toda actualización de parche se aplica manualmente desde terminal local con{" "}
          <code className="font-mono text-slate-200">npm run sync:patch</code>.
        </span>
        <span className="text-[11px] font-mono font-bold text-emerald-400 bg-slate-900 px-2.5 py-1 border border-emerald-500/40 flex items-center gap-1.5 shrink-0">
          <Server className="w-3.5 h-3.5" />
          Solo lectura web · Turso SQL
        </span>
      </div>
    </div>
  );
};
