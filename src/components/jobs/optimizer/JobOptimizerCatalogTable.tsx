import React from 'react';
import { CatalogRecipeItem } from './types';
import {
  CraftableItem,
  getItemIconUrl,
  getItemFallbackIconUrl,
} from '../../../services/dofusDbService';
import { DofusRecipe } from '../../../types';

interface JobOptimizerCatalogTableProps {
  filteredRecipes: CatalogRecipeItem[];
  recipeCategoryFilter: 'all' | 'consumables' | 'equipment';
  setRecipeCategoryFilter: (filter: 'all' | 'consumables' | 'equipment') => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  actualLevel: number;
  nextMilestone: number;
  onAddOne: (recipe: DofusRecipe, item: CraftableItem) => void;
  onAddUntilLevel: (recipe: DofusRecipe, item: CraftableItem, targetLvl: number) => void;
}

export const JobOptimizerCatalogTable: React.FC<JobOptimizerCatalogTableProps> = ({
  filteredRecipes,
  recipeCategoryFilter,
  setRecipeCategoryFilter,
  searchQuery,
  setSearchQuery,
  actualLevel,
  nextMilestone,
  onAddOne,
  onAddUntilLevel,
}) => {
  return (
    <div className="dofus-card overflow-hidden space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
            <span>Recetas del Oficio</span>
            <span className="font-mono text-xs text-slate-400">
              ({filteredRecipes.length})
            </span>
          </h2>

          <div className="flex items-center gap-0.5 bg-slate-950 p-0.5 rounded border border-slate-800 text-xs">
            <button
              onClick={() => setRecipeCategoryFilter('all')}
              className={`px-2.5 py-1 rounded-sm font-medium transition cursor-pointer ${
                recipeCategoryFilter === 'all'
                  ? 'bg-slate-800 text-slate-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Todas
            </button>
            <button
              onClick={() => setRecipeCategoryFilter('consumables')}
              className={`px-2.5 py-1 rounded-sm font-medium transition cursor-pointer ${
                recipeCategoryFilter === 'consumables'
                  ? 'bg-slate-800 text-slate-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Consumibles y Recursos
            </button>
            <button
              onClick={() => setRecipeCategoryFilter('equipment')}
              className={`px-2.5 py-1 rounded-sm font-medium transition cursor-pointer ${
                recipeCategoryFilter === 'equipment'
                  ? 'bg-slate-800 text-slate-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Equipamiento
            </button>
          </div>
        </div>

        <div className="w-full sm:w-64">
          <input
            type="text"
            placeholder="Buscar receta..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 uppercase text-[11px] tracking-wider">
              <th className="py-2 font-semibold">Receta</th>
              <th className="py-2 font-semibold text-center">Nivel</th>
              <th className="py-2 font-semibold text-center">XP</th>
              <th className="py-2 font-semibold">Ingredientes</th>
              <th className="py-2 font-semibold text-right">Costo</th>
              <th className="py-2 font-semibold text-right">Balance</th>
              <th className="py-2 font-semibold text-center">Liquidez</th>
              <th className="py-2 font-semibold text-right pr-2">Añadir a Ruta</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60 font-mono">
            {filteredRecipes.slice(0, 100).map((r) => {
              const canCraftForLevel =
                actualLevel >= r.level && actualLevel <= r.level + 100;

              return (
                <tr
                  key={r.item.id}
                  className={`hover:bg-slate-800/40 transition ${
                    !canCraftForLevel ? 'opacity-35' : ''
                  }`}
                >
                  <td className="py-2 font-sans">
                    <div className="flex items-center gap-2.5">
                      <div className="dofus-slot w-8 h-8 p-0.5">
                        <img
                          src={getItemIconUrl({ id: r.item.id, iconId: r.item.iconId })}
                          alt={r.name}
                          className="w-6 h-6 object-contain"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = getItemFallbackIconUrl(r.item);
                          }}
                        />
                      </div>
                      <div>
                        <div className="font-semibold text-slate-200">{r.name}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[10px] text-slate-500 font-mono">
                            #{r.item.id}
                          </span>
                          {r.sebuscalinesEarned > 0 && (
                            <span
                              className="px-1.5 py-0.2 rounded-sm bg-slate-950 border border-slate-800 text-[10px] text-amber-400 font-mono"
                              title={`Genera +${r.sebuscalinesEarned} Sebuscalines (+${r.sebuscalinesValue.toLocaleString()} K de retorno por unidad)`}
                            >
                              +{r.sebuscalinesEarned} Sebus
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-2 text-center text-slate-300 font-semibold">{r.level}</td>

                  <td className="py-2 text-center text-slate-200 font-semibold">
                    {r.xpAtCurrent > 0 ? r.xpAtCurrent.toLocaleString() : '0'}
                  </td>

                  <td className="py-2 font-sans">
                    <div className="flex flex-wrap items-center gap-1 max-w-sm">
                      {r.recipe.ingredientIds?.map((ingId, idx) => {
                        const qty = r.recipe.quantities?.[idx] || 1;
                        return (
                          <div
                            key={ingId}
                            className="dofus-slot w-7 h-7"
                            title={`Ingrediente #${ingId} x${qty}`}
                          >
                            <img
                              src={getItemIconUrl(ingId)}
                              alt={`Ing #${ingId}`}
                              className="w-5 h-5 object-contain"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = getItemFallbackIconUrl({
                                  id: ingId,
                                });
                              }}
                            />
                            <span className="dofus-slot-qty">{qty}</span>
                          </div>
                        );
                      })}
                    </div>
                  </td>

                  <td className="py-2 text-right text-slate-300">
                    {r.craftCost.toLocaleString()} K
                  </td>

                  <td
                    className={`py-2 text-right font-semibold ${
                      r.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    <div>
                      {r.profit >= 0 ? '+' : ''}
                      {r.profit.toLocaleString()} K
                    </div>
                    {r.sebuscalinesEarned > 0 && (
                      <div
                        className="text-[10px] font-normal text-slate-400 font-mono"
                        title="HDV + Sebuscalines"
                      >
                        HDV: {r.netSale.toLocaleString()} K | Sebus: +{r.sebuscalinesValue.toLocaleString()} K
                      </div>
                    )}
                  </td>

                  <td className="py-2 text-center font-sans">
                    {r.avgDailySales > 0 ? (
                      <span className="text-slate-300 font-mono text-[11px]">
                        {r.avgDailySales.toFixed(1)}/d
                      </span>
                    ) : (
                      <span className="text-slate-500 text-[10px]">—</span>
                    )}
                  </td>

                  <td className="py-2 text-right pr-2 font-sans">
                    <div className="inline-flex items-center gap-1">
                      <button
                        disabled={!canCraftForLevel}
                        onClick={() => onAddOne(r.recipe, r.item)}
                        className={`dofus-btn-subtle ${
                          !canCraftForLevel ? 'opacity-40 cursor-not-allowed' : ''
                        }`}
                        title={
                          canCraftForLevel
                            ? 'Añadir 1 fabricación'
                            : `Requiere Nivel ${r.level}`
                        }
                      >
                        +1
                      </button>

                      {actualLevel < nextMilestone &&
                        canCraftForLevel &&
                        r.xpAtCurrent > 0 && (
                          <button
                            onClick={() =>
                              onAddUntilLevel(r.recipe, r.item, nextMilestone)
                            }
                            className="dofus-btn-action"
                            title={`Añadir hasta alcanzar el nivel ${nextMilestone}`}
                          >
                            Niv. {nextMilestone}
                          </button>
                        )}

                      {actualLevel < 200 &&
                        canCraftForLevel &&
                        r.xpAtCurrent > 0 && (
                          <button
                            onClick={() => onAddUntilLevel(r.recipe, r.item, 200)}
                            className="dofus-btn-subtle"
                            title="Añadir hasta alcanzar el nivel 200"
                          >
                            Niv. 200
                          </button>
                        )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
