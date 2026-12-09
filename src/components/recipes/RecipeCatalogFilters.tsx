import React, { useState } from "react";
import {
  Wrench,
  FlaskConical,
  Sword,
  Wand2,
  Gem,
  Footprints,
  Scissors,
  Shield,
  Pickaxe,
  Axe,
  Wheat,
  Drumstick,
  Fish,
  Heart,
  Sparkles,
  Map as MapIcon,
  RotateCcw,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { DOFUS_JOBS } from "../../data/dofusJobs";

export const JOB_ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  FlaskConical,
  Sword,
  Wand2,
  Gem,
  Footprints,
  Scissors,
  Wrench,
  Shield,
  Pickaxe,
  Axe,
  Wheat,
  Drumstick,
  Fish,
  Heart,
  Sparkles,
  Map: MapIcon,
};

export type QuotationFilterType = "all" | "quoted" | "unquoted";

export interface RecipeCatalogFiltersProps {
  selectedJobId: number | "all";
  onSelectJobId: (id: number | "all") => void;
  searchTerm: string;
  onSearchTermChange: (term: string) => void;
  minLevel: number | "";
  maxLevel: number | "";
  onMinLevelChange: (val: number | "") => void;
  onMaxLevelChange: (val: number | "") => void;
  onLevelRangeChange: (min: number, max: number) => void;
  quotationFilter: QuotationFilterType;
  onQuotationFilterChange: (val: QuotationFilterType) => void;
  onlyProfitable: boolean;
  onOnlyProfitableChange: (val: boolean) => void;
  onlyFullyPricedIngredients: boolean;
  onOnlyFullyPricedIngredientsChange: (val: boolean) => void;
  minDailySales: number | "";
  onMinDailySalesChange: (val: number | "") => void;
  onlyWithSalesData: boolean;
  onOnlyWithSalesDataChange: (val: boolean) => void;
  minProfit: number | "";
  onMinProfitChange: (val: number | "") => void;
  minRoi: number | "";
  onMinRoiChange: (val: number | "") => void;
  maxCraftCost: number | "";
  onMaxCraftCostChange: (val: number | "") => void;
  sortBy: string;
  onSortByChange: (sort: string) => void;
  totalItemsCount: number;
  filteredItemsCount: number;
  quotedItemsCount: number;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export const RecipeCatalogFilters: React.FC<RecipeCatalogFiltersProps> = ({
  selectedJobId,
  onSelectJobId,
  searchTerm,
  onSearchTermChange,
  minLevel,
  maxLevel,
  onMinLevelChange,
  onMaxLevelChange,
  quotationFilter,
  onQuotationFilterChange,
  onlyProfitable,
  onOnlyProfitableChange,
  onlyFullyPricedIngredients,
  onOnlyFullyPricedIngredientsChange,
  minDailySales,
  onMinDailySalesChange,
  onlyWithSalesData,
  onOnlyWithSalesDataChange,
  minProfit,
  onMinProfitChange,
  minRoi,
  onMinRoiChange,
  maxCraftCost,
  onMaxCraftCostChange,
  sortBy,
  onSortByChange,
  totalItemsCount,
  filteredItemsCount,
  quotedItemsCount,
  onResetFilters,
  hasActiveFilters,
}) => {
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  return (
    <div className="p3r-command-bar space-y-3 w-full">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <input
            type="text"
            placeholder="Buscar receta o ingrediente..."
            value={searchTerm}
            onChange={(e) => onSearchTermChange(e.target.value)}
            className="p3r-input w-full sm:w-64 px-3 py-1.5 placeholder-slate-500 text-xs"
          />

          <div className="p3r-input flex items-center gap-1 px-2 py-1 text-xs font-mono">
            <span className="text-slate-400 text-[11px] font-sans">Niv:</span>
            <input
              type="number"
              min="1"
              max="200"
              placeholder="1"
              value={minLevel}
              onChange={(e) => {
                const val = e.target.value;
                onMinLevelChange(val === "" ? "" : Math.max(1, Math.min(200, Number(val))));
              }}
              className="w-11 bg-transparent text-center text-slate-200 focus:outline-none"
            />
            <span className="text-slate-500">-</span>
            <input
              type="number"
              min="1"
              max="200"
              placeholder="200"
              value={maxLevel}
              onChange={(e) => {
                const val = e.target.value;
                onMaxLevelChange(val === "" ? "" : Math.max(1, Math.min(200, Number(val))));
              }}
              className="w-11 bg-transparent text-center text-slate-200 focus:outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value)}
            className="p3r-input px-2.5 py-1.5 font-medium cursor-pointer text-xs"
          >
            <option value="daily_flow_desc">Orden: Mayor Flujo Diario (K/día)</option>
            <option value="profit_desc">Orden: Mayor Beneficio Neto</option>
            <option value="roi_desc">Orden: Mayor Rentabilidad (% ROI)</option>
            <option value="sales_velocity_desc">Orden: Mayor Liquidez (u/día)</option>
            <option value="cost_asc">Orden: Menor Costo de Fabricación</option>
            <option value="cost_desc">Orden: Mayor Costo de Fabricación</option>
            <option value="price_desc">Orden: Mayor Precio Venta HDV</option>
            <option value="level_desc">Orden: Nivel (200 a 1)</option>
            <option value="level_asc">Orden: Nivel (1 a 200)</option>
            <option value="name">Orden: Nombre (A-Z)</option>
          </select>

          <div className="p3r-seg-group">
            <button
              type="button"
              onClick={() => onQuotationFilterChange("all")}
              className={`p3r-seg-btn${quotationFilter === "all" ? " active" : ""}`}
            >
              Todas ({totalItemsCount})
            </button>
            <button
              type="button"
              onClick={() => onQuotationFilterChange("quoted")}
              className={`p3r-seg-btn${quotationFilter === "quoted" ? " active" : ""}`}
            >
              Cotizadas ({quotedItemsCount})
            </button>
            <button
              type="button"
              onClick={() => onQuotationFilterChange("unquoted")}
              className={`p3r-seg-btn${quotationFilter === "unquoted" ? " active" : ""}`}
            >
              Sin Cotizar
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <label className="p3r-chip select-none">
            <input
              type="checkbox"
              checked={onlyProfitable}
              onChange={(e) => onOnlyProfitableChange(e.target.checked)}
              className="cursor-pointer accent-current"
            />
            <span>Solo Rentables</span>
          </label>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="dofus-btn-subtle flex items-center gap-1.5 py-1.5 px-2.5"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filtros</span>
            {showAdvanced ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="dofus-btn-subtle flex items-center gap-1 py-1.5 px-2.5 text-rose-400"
              title="Restablecer filtros"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpiar</span>
            </button>
          )}

          <span className="text-xs font-mono text-slate-400 pl-1">
            {filteredItemsCount} resultados
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap text-xs">
        <button
          type="button"
          onClick={() => onSelectJobId("all")}
          className={`p3r-chip${selectedJobId === "all" ? " active" : ""}`}
        >
          Todos ({DOFUS_JOBS.length})
        </button>

        {DOFUS_JOBS.map((job) => {
          const isSelected = selectedJobId === job.id;
          const JobIcon = JOB_ICON_MAP[job.icon] || Wrench;
          return (
            <button
              type="button"
              key={job.id}
              onClick={() => onSelectJobId(job.id)}
              className={`p3r-chip${isSelected ? " active" : ""}`}
            >
              <JobIcon
                className={`w-3 h-3 shrink-0 ${
                  isSelected ? "text-[#050a18]" : "text-slate-400"
                }`}
              />
              <span>{job.nameEs}</span>
            </button>
          );
        })}
      </div>

      {showAdvanced && (
        <div className="bg-slate-950 border border-slate-800 p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block text-slate-400 font-medium mb-1">
              Mín. Ventas Diarias (u/día)
            </label>
            <input
              type="number"
              min="0"
              step="0.1"
              placeholder="Ej. 0.5"
              value={minDailySales}
              onChange={(e) => {
                const val = e.target.value;
                onMinDailySalesChange(val === "" ? "" : Math.max(0, parseFloat(val)));
              }}
              className="p3r-input w-full px-2.5 py-1.5 font-mono text-xs"
            />
          </div>

          <div>
            <label className="block text-slate-400 font-medium mb-1">
              Ganancia Mínima (Kamas)
            </label>
            <input
              type="number"
              min="0"
              step="1000"
              value={minProfit}
              onChange={(e) =>
                onMinProfitChange(e.target.value === "" ? "" : Number(e.target.value))
              }
              placeholder="0 K"
              className="p3r-input w-full px-2.5 py-1.5 font-mono text-xs"
            />
          </div>

          <div>
            <label className="block text-slate-400 font-medium mb-1">
              ROI Mínimo (%)
            </label>
            <input
              type="number"
              min="0"
              step="5"
              value={minRoi}
              onChange={(e) =>
                onMinRoiChange(e.target.value === "" ? "" : Number(e.target.value))
              }
              placeholder="Ej. 20%"
              className="p3r-input w-full px-2.5 py-1.5 font-mono text-xs"
            />
          </div>

          <div>
            <label className="block text-slate-400 font-medium mb-1">
              Costo Máx. Fabricación (K)
            </label>
            <input
              type="number"
              min="0"
              step="10000"
              value={maxCraftCost}
              onChange={(e) =>
                onMaxCraftCostChange(e.target.value === "" ? "" : Number(e.target.value))
              }
              placeholder="Sin límite"
              className="p3r-input w-full px-2.5 py-1.5 font-mono text-xs"
            />
          </div>

          <div className="space-y-1.5 flex flex-col justify-center">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300 select-none">
              <input
                type="checkbox"
                checked={onlyFullyPricedIngredients}
                onChange={(e) => onOnlyFullyPricedIngredientsChange(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 cursor-pointer"
              />
              <span className="text-[11px]">100% Ingredientes Cotizados</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300 select-none">
              <input
                type="checkbox"
                checked={onlyWithSalesData}
                onChange={(e) => onOnlyWithSalesDataChange(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900 cursor-pointer"
              />
              <span className="text-[11px]">Con Historial de Ventas</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
