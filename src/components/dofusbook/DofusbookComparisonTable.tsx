import React from 'react';
import {
  Layers, FolderOpen, FolderClosed, PackageCheck, RotateCcw, Trash2,
} from 'lucide-react';
import { DofusItem } from '../../types';
import { ProcessedDofusbookItem, DofusbookComputedData, DofusbookFilterStatus } from './types';
import { DofusbookComparisonRow } from './DofusbookComparisonRow';

interface DofusbookComparisonTableProps {
  filteredItems: ProcessedDofusbookItem[];
  computedData: DofusbookComputedData;
  filterStatus: DofusbookFilterStatus;
  setFilterStatus: (st: DofusbookFilterStatus) => void;
  showOnlyCraftable: boolean;
  setShowOnlyCraftable: (val: boolean) => void;
  expandedItems: Record<string, boolean>;
  onToggleItemExpand: (key: string) => void;
  onExpandAllRecipes: () => void;
  onCollapseAllRecipes: () => void;
  editingPriceItemId: number | null;
  setEditingPriceItemId: (id: number | null) => void;
  tempPriceInput: string;
  setTempPriceInput: (val: string) => void;
  obtainedMaterialIds: Record<number, boolean>;
  onToggleMaterialObtained: (itemId: number) => void;
  onToggleItemOwned: (key: string) => void;
  onToggleItemRemoved: (key: string) => void;
  onRestoreItem: (key: string) => void;
  onRestoreAllRemoved: () => void;
  onSavePrice: (itemId: number, price: number) => void;
  onSelectRecipeForCalculator?: (item: DofusItem) => void;
  onSelectForCrushing?: (item: DofusItem) => void;
}

export const DofusbookComparisonTable: React.FC<DofusbookComparisonTableProps> = ({
  filteredItems,
  computedData,
  filterStatus,
  setFilterStatus,
  showOnlyCraftable,
  setShowOnlyCraftable,
  expandedItems,
  onToggleItemExpand,
  onExpandAllRecipes,
  onCollapseAllRecipes,
  editingPriceItemId,
  setEditingPriceItemId,
  tempPriceInput,
  setTempPriceInput,
  obtainedMaterialIds,
  onToggleMaterialObtained,
  onToggleItemOwned,
  onToggleItemRemoved,
  onRestoreItem,
  onRestoreAllRemoved,
  onSavePrice,
  onSelectRecipeForCalculator,
  onSelectForCrushing,
}) => (
  <div className="space-y-3">
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <div className="bg-slate-950 border border-slate-800 p-0.5 flex items-center text-xs">
        <button
          type="button"
          onClick={() => setFilterStatus('all')}
          className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
            filterStatus === 'all' ? 'bg-slate-800 text-white font-bold' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Todos ({computedData.activePiecesCount})
        </button>
        <button
          type="button"
          onClick={() => setFilterStatus('needed')}
          className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer flex items-center gap-1 ${
            filterStatus === 'needed'
              ? 'bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30'
              : 'text-slate-400 hover:text-amber-400'
          }`}
        >
          <span>Pendientes</span>
          <span className="text-[10px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 font-mono">
            {computedData.neededCount}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setFilterStatus('owned')}
          className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer flex items-center gap-1 ${
            filterStatus === 'owned'
              ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30'
              : 'text-slate-400 hover:text-emerald-400'
          }`}
        >
          <span>Obtenidos</span>
          <span className="text-[10px] px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono">
            {computedData.ownedCount}
          </span>
        </button>
        {computedData.removedCount > 0 && (
          <button
            type="button"
            onClick={() => setFilterStatus('removed')}
            className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer flex items-center gap-1 ${
              filterStatus === 'removed'
                ? 'bg-rose-500/20 text-rose-300 font-bold border border-rose-500/30'
                : 'text-slate-400 hover:text-rose-400'
            }`}
          >
            <span>Descartados</span>
            <span className="text-[10px] px-1 py-0.2 rounded bg-rose-500/20 text-rose-300 font-mono">
              {computedData.removedCount}
            </span>
          </button>
        )}
      </div>

      <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer ml-1">
        <input
          type="checkbox"
          checked={showOnlyCraftable}
          onChange={(e) => setShowOnlyCraftable(e.target.checked)}
          className="rounded bg-slate-950 border-slate-700 text-amber-500 focus:ring-0 cursor-pointer"
        />
        <span>Solo con receta</span>
      </label>
    </div>

    {computedData.removedCount > 0 && filterStatus !== 'removed' && (
      <div className="bg-slate-950 border border-slate-800/80 px-4 py-2.5 flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Trash2 className="w-3.5 h-3.5 text-slate-500" />
          <span>
            Hay <strong>{computedData.removedCount} pieza(s)</strong> eliminadas/descartadas de la sección.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setFilterStatus('removed')} className="text-amber-400 hover:underline font-semibold cursor-pointer">
            Ver descartadas
          </button>
          <span>•</span>
          <button type="button" onClick={onRestoreAllRemoved} className="text-slate-300 hover:text-white font-semibold flex items-center gap-1 cursor-pointer">
            <RotateCcw className="w-3 h-3" />
            <span>Restaurar todas</span>
          </button>
        </div>
      </div>
    )}

    <div className="bg-slate-900 border border-slate-800 overflow-hidden shadow-xl">
      {filteredItems.some((it) => it.ingredientsBreakdown.length > 0) && (
        <div className="bg-slate-950/90 border-b border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-slate-400 flex items-center gap-1.5 font-medium">
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>Recetas de fabricación del set:</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExpandAllRecipes}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-amber-500/20 text-slate-300 hover:text-amber-300 border border-slate-800 hover:border-amber-500/40 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
              <span>Desplegar todas las recetas</span>
            </button>
            <button
              type="button"
              onClick={onCollapseAllRecipes}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FolderClosed className="w-3.5 h-3.5" />
              <span>Plegar todas</span>
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm border-collapse">
          <thead>
            <tr className="bg-slate-950/80 text-slate-400 border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider">
              <th className="py-3 px-3 sm:px-4">Ranura / Objeto</th>
              <th className="py-3 px-3 text-center">Nivel / Tipo</th>
              <th className="py-3 px-3 text-right">Coste Crafteo</th>
              <th className="py-3 px-3 text-right">Precio HDV</th>
              <th className="py-3 px-3 text-center">Estado / Veredicto</th>
              <th className="py-3 px-3 text-center">Ahorro</th>
              <th className="py-3 px-3 text-center">Gestión y Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                  <div className="flex flex-col items-center justify-center gap-2 max-w-md mx-auto py-2">
                    <PackageCheck className="w-8 h-8 text-slate-600" />
                    <p className="font-semibold text-slate-300 text-sm">
                      {computedData.activePiecesCount === 0
                        ? 'Has eliminado o descartado todas las piezas de este set.'
                        : filterStatus === 'needed' && computedData.neededCount === 0
                          ? 'Ya has obtenido todas las piezas activas del set.'
                          : 'No hay piezas que coincidan con el filtro seleccionado.'}
                    </p>
                    {computedData.removedCount > 0 && (
                      <button
                        type="button"
                        onClick={onRestoreAllRemoved}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-400 hover:text-amber-300 text-xs font-semibold flex items-center gap-1.5 mt-2 cursor-pointer border border-slate-700"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restaurar {computedData.removedCount} piezas descartadas</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              filteredItems.map((it, idx) => {
                const itemKey = it.key || `${it.slotName}-${it.id || idx}`;
                return (
                  <DofusbookComparisonRow
                    key={itemKey}
                    item={it}
                    itemKey={itemKey}
                    isExpanded={!!expandedItems[itemKey]}
                    editingPriceItemId={editingPriceItemId}
                    setEditingPriceItemId={setEditingPriceItemId}
                    tempPriceInput={tempPriceInput}
                    setTempPriceInput={setTempPriceInput}
                    obtainedMaterialIds={obtainedMaterialIds}
                    onToggleItemExpand={onToggleItemExpand}
                    onToggleMaterialObtained={onToggleMaterialObtained}
                    onToggleItemOwned={onToggleItemOwned}
                    onToggleItemRemoved={onToggleItemRemoved}
                    onRestoreItem={onRestoreItem}
                    onSavePrice={onSavePrice}
                    onSelectRecipeForCalculator={onSelectRecipeForCalculator}
                    onSelectForCrushing={onSelectForCrushing}
                  />
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  </div>
);
