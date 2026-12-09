import React from "react";
import {
  Wrench,
  RotateCcw,
} from "lucide-react";
import { DOFUS_JOBS } from "../../data/dofusJobs";
import { MarketCategory } from "../DailyCraftPlanner";
import {
  JOB_ICON_MAP,
  StrategyFilter,
  SalesLiquidityFilter,
  SortByOption,
} from "./types";

interface ProfitRankingFiltersProps {
  selectedJobId: number | "all";
  setSelectedJobId: (id: number | "all") => void;
  strategyFilter: StrategyFilter;
  setStrategyFilter: (f: StrategyFilter) => void;
  marketCategoryFilter: "all" | MarketCategory;
  setMarketCategoryFilter: (f: "all" | MarketCategory) => void;
  salesLiquidityFilter: SalesLiquidityFilter;
  setSalesLiquidityFilter: (f: SalesLiquidityFilter) => void;
  filterOutliers: boolean;
  setFilterOutliers: (v: boolean) => void;
  hasActiveFilters: boolean;
  handleResetFilters: () => void;
  minLevel: number | "";
  setMinLevel: (v: number | "") => void;
  maxLevel: number | "";
  setMaxLevel: (v: number | "") => void;
  searchTerm: string;
  setSearchTerm: (s: string) => void;
  sortBy: SortByOption;
  setSortBy: (s: SortByOption) => void;
  minRoi: number | "";
  setMinRoi: (v: number | "") => void;
  minProfit: number | "";
  setMinProfit: (v: number | "") => void;
  maxCraftCost: number | "";
  setMaxCraftCost: (v: number | "") => void;
  filteredCount: number;
  isUserJobsEnabled: boolean;
}

export const ProfitRankingFilters: React.FC<ProfitRankingFiltersProps> = ({
  selectedJobId,
  setSelectedJobId,
  strategyFilter,
  setStrategyFilter,
  marketCategoryFilter,
  setMarketCategoryFilter,
  salesLiquidityFilter,
  setSalesLiquidityFilter,
  filterOutliers,
  setFilterOutliers,
  hasActiveFilters,
  handleResetFilters,
  minLevel,
  setMinLevel,
  maxLevel,
  setMaxLevel,
  searchTerm,
  setSearchTerm,
  sortBy,
  setSortBy,
  minRoi,
  setMinRoi,
  minProfit,
  setMinProfit,
  maxCraftCost,
  setMaxCraftCost,
  filteredCount,
  isUserJobsEnabled,
}) => {
  return (
    <div className="dofus-card space-y-3">
      {isUserJobsEnabled && (
        <div className="flex items-center justify-between gap-3 px-3 py-1.5 rounded-sm bg-slate-950 border border-slate-800 text-slate-300 text-xs">
          <span className="truncate">
            <strong>Filtro de oficios activo:</strong> Solo recetas compatibles con tus niveles de oficio configurados.
          </span>
          <span className="text-[11px] font-mono text-amber-400 shrink-0 font-semibold">
            {filteredCount} recetas
          </span>
        </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder="Buscar objeto..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full sm:w-52 bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 placeholder-slate-500 focus:border-amber-500 focus:outline-none"
          />

          <select
            value={`${minLevel}-${maxLevel}`}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "all") {
                setMinLevel(1);
                setMaxLevel(200);
              } else {
                const [min, max] = val.split("-").map(Number);
                setMinLevel(min);
                setMaxLevel(max);
              }
            }}
            className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-medium focus:outline-none"
          >
            <option value="all">Nivel: 1-200</option>
            <option value="1-50">Nivel: 1-50</option>
            <option value="51-100">Nivel: 51-100</option>
            <option value="101-150">Nivel: 101-150</option>
            <option value="151-200">Nivel: 151-200</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortByOption)}
            className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-medium focus:outline-none"
          >
            <option value="best_profit_desc">Orden: Mayor Ganancia</option>
            <option value="sale_profit_desc">Orden: Mayor Ganancia HDV</option>
            <option value="crush_profit_desc">Orden: Mayor Ganancia Runas</option>
            <option value="best_roi_desc">Orden: Mayor ROI (%)</option>
            <option value="turnover_desc">Orden: Mayor Rotación (u/día)</option>
            <option value="fast_payback">Orden: Retorno Rápido</option>
            <option value="cost_asc">Orden: Menor Costo</option>
          </select>

          <div className="flex items-center bg-slate-950 p-0.5 rounded border border-slate-800">
            <button
              onClick={() => setStrategyFilter("all")}
              className={`px-2 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
                strategyFilter === "all"
                  ? "bg-slate-800 text-slate-200"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Todas
            </button>
            <button
              onClick={() => setStrategyFilter("profitable")}
              className={`px-2 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
                strategyFilter === "profitable"
                  ? "bg-slate-800 text-emerald-400"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Rentables
            </button>
            <button
              onClick={() => setStrategyFilter("hdv")}
              className={`px-2 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
                strategyFilter === "hdv"
                  ? "bg-slate-800 text-slate-200"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Venta HDV
            </button>
            <button
              onClick={() => setStrategyFilter("crush")}
              className={`px-2 py-1 rounded-sm font-medium transition-colors cursor-pointer ${
                strategyFilter === "crush"
                  ? "bg-slate-800 text-amber-400"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Runas
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setFilterOutliers(!filterOutliers)}
            className={`dofus-btn-subtle py-1.5 px-2.5 ${
              filterOutliers ? "text-emerald-400 border-slate-700" : ""
            }`}
            title="Ajusta precios inflados a la mediana histórica"
          >
            Atípicos: {filterOutliers ? "ON" : "OFF"}
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="dofus-btn-subtle flex items-center gap-1 py-1.5 px-2.5 text-rose-400"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpiar</span>
            </button>
          )}

          <span className="font-mono text-slate-400 pl-1">
            {filteredCount} resultados
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap text-xs">
        <button
          onClick={() => setSelectedJobId("all")}
          className={`px-2.5 py-1 rounded-sm font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer border ${
            selectedJobId === "all"
              ? "bg-amber-500 text-slate-950 border-amber-500 font-semibold"
              : "bg-slate-950 text-slate-300 hover:text-slate-200 border-slate-800"
          }`}
        >
          Todos ({DOFUS_JOBS.length})
        </button>

        {DOFUS_JOBS.map((job) => {
          const isSelected = selectedJobId === job.id;
          const JobIcon = JOB_ICON_MAP[job.icon] || Wrench;
          return (
            <button
              key={job.id}
              onClick={() => setSelectedJobId(job.id)}
              className={`px-2.5 py-1 rounded-sm font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer border ${
                isSelected
                  ? "bg-amber-500 text-slate-950 border-amber-500 font-semibold"
                  : "bg-slate-950 text-slate-300 hover:text-slate-200 border-slate-800"
              }`}
            >
              <JobIcon
                className={`w-3 h-3 ${
                  isSelected ? "text-slate-950" : "text-slate-400"
                }`}
              />
              <span>{job.nameEs}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 pt-2 border-t border-slate-800 text-xs">
        <div>
          <label className="block text-slate-400 font-medium mb-1">
            Mercadillo HDV
          </label>
          <select
            value={marketCategoryFilter}
            onChange={(e) => setMarketCategoryFilter(e.target.value as "all" | MarketCategory)}
            className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-medium focus:outline-none"
          >
            <option value="all">Todos los Mercadillos</option>
            <option value="equipment">Equipamiento</option>
            <option value="consumables">Consumibles</option>
            <option value="resources">Recursos</option>
          </select>
        </div>

        <div>
          <label className="block text-slate-400 font-medium mb-1">
            Liquidez / Rotación
          </label>
          <select
            value={salesLiquidityFilter}
            onChange={(e) => setSalesLiquidityFilter(e.target.value as SalesLiquidityFilter)}
            className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-medium focus:outline-none"
          >
            <option value="all">Todas las recetas</option>
            <option value="verified">Con ventas (&gt;0/d)</option>
            <option value="medium_high">Rotación Media/Alta (0.5+/d)</option>
            <option value="high">Alta Rotación (2+/d)</option>
          </select>
        </div>

        <div>
          <label className="block text-slate-400 font-medium mb-1">
            Ganancia Mínima (K)
          </label>
          <input
            type="number"
            value={minProfit}
            onChange={(e) => {
              const val = e.target.value;
              setMinProfit(val === "" ? "" : Number(val));
            }}
            step={5000}
            placeholder="0 K"
            className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-slate-400 font-medium mb-1">
            Presupuesto Máx. (K)
          </label>
          <input
            type="number"
            value={maxCraftCost}
            onChange={(e) => {
              const val = e.target.value;
              setMaxCraftCost(val === "" ? "" : Number(val));
            }}
            step={50000}
            placeholder="Sin límite"
            className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-slate-200 font-mono focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
};
