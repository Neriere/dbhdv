import React from 'react';
import { getItemIconUrl } from '../../services/dofusDbService';
import { CalculatedHunt, CalculatedBycEquipment, formatKamas } from './types';
import { playP3rSfx } from '../../utils/p3rSfx';

interface TreasureHuntCardProps {
  hunt: CalculatedHunt;
  priceDrafts: Record<number, string>;
  onPriceDraftChange: (itemId: number, rawVal: string) => void;
  onPriceCommit: (itemId: number, rawVal: string) => void;
  onSelectHuntForDetail: (hunt: CalculatedHunt) => void;
  selectedEquipmentTab: number | undefined;
  onSelectEquipmentTab: (eqId: number) => void;
  onAddFragmentsToShopping: (hunt: CalculatedHunt) => void;
  onAddWholeMapToShopping: (hunt: CalculatedHunt) => void;
  onAddEquipmentRecipeToShopping: (eq: CalculatedBycEquipment) => void;
}

export const TreasureHuntCard: React.FC<TreasureHuntCardProps> = ({
  hunt,
  priceDrafts,
  onPriceDraftChange,
  onPriceCommit,
  onSelectHuntForDetail,
  selectedEquipmentTab,
  onSelectEquipmentTab,
  onAddFragmentsToShopping,
  onAddWholeMapToShopping,
  onAddEquipmentRecipeToShopping,
}) => {
  const isProfitable = hunt.netProfit > 0;
  const statusClass = isProfitable ? 'is-profit' : 'is-loss';

  return (
    <div className={`p3r-item-card ${statusClass} cursor-default`}>
      <div
        className="p3r-card-head cursor-pointer"
        onClick={() => {
          playP3rSfx('open');
          onSelectHuntForDetail(hunt);
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-black text-[13.5px] tracking-tight truncate">
            {hunt.monsterName}
          </span>
          <span className="text-[11px] opacity-75 truncate hidden sm:inline">
            · {hunt.zone}
          </span>
        </div>
        <span className="p3r-level-tag">
          <span>NV. {hunt.monsterLevel} · {hunt.levelRequirement}</span>
        </span>
      </div>

      <div className="p3r-card-body">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div
            className="flex items-center gap-3 cursor-pointer min-w-0"
            onClick={() => {
              playP3rSfx('open');
              onSelectHuntForDetail(hunt);
            }}
          >
            <div className="dofus-slot dofus-slot-main w-11 h-11 p-1">
              <img
                src={
                  hunt.resource.iconId
                    ? `https://api.dofusdb.fr/img/items/${hunt.resource.iconId}.png`
                    : getItemIconUrl(hunt.resource.id)
                }
                alt={hunt.resource.name}
                className="w-8 h-8 object-contain"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
              <span className="dofus-slot-qty">{hunt.monsterLevel}</span>
            </div>

            <div className="min-w-0 space-y-0.5 text-xs text-slate-400">
              <div className="font-semibold text-slate-200 truncate">
                {hunt.resource.name}
              </div>
              <div className="truncate">
                <span>{hunt.zone}</span>
                {hunt.subArea && <span> · {hunt.subArea}</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 shrink-0">
            <div className="text-right px-3 py-1.5 bg-slate-950 border border-slate-800">
              <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">
                Cacería Pura
              </span>
              <div className="flex items-baseline justify-end gap-1.5 font-mono">
                <span
                  className={`text-sm font-black ${
                    isProfitable ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {hunt.netProfit >= 0
                    ? `+${hunt.netProfit.toLocaleString()}`
                    : hunt.netProfit.toLocaleString()}{' '}
                  K
                </span>
                <span className="text-[11px] text-slate-400">
                  ({Math.round(hunt.roiPercent)}%)
                </span>
              </div>
            </div>

            {hunt.bestCraftEquipment && (
              <div className="text-right px-3 py-1.5 bg-slate-950 border border-slate-800">
                <span
                  className="text-[10px] text-amber-400 block font-semibold uppercase tracking-wider truncate max-w-[150px]"
                  title={hunt.bestCraftEquipment.name}
                >
                  Fabricación ({hunt.bestCraftEquipment.name})
                </span>
                <div className="flex items-baseline justify-end gap-1.5 font-mono">
                  <span
                    className={`text-sm font-black ${
                      hunt.bestCraftEquipment.optimalNetProfit >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {hunt.bestCraftEquipment.optimalNetProfit >= 0
                      ? `+${hunt.bestCraftEquipment.optimalNetProfit.toLocaleString()}`
                      : hunt.bestCraftEquipment.optimalNetProfit.toLocaleString()}{' '}
                    K
                  </span>
                  <span className="text-[11px] text-slate-400">
                    ({hunt.bestCraftEquipment.optimalRoi.toFixed(0)}%)
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3 rounded-sm bg-slate-950 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs border-b border-slate-800 pb-1.5">
            <span className="font-semibold text-slate-300 uppercase tracking-wider text-[11px]">
              Costo de Entrada
            </span>
            <span className="text-slate-400">
              Óptimo:{' '}
              <strong className="text-amber-400">
                {hunt.isFragmentsCheaper ? 'Fragmentos' : 'Mapa Entero'}
              </strong>
            </span>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-300">Mapa Entero:</span>
              <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-sm px-2 py-0.5 focus-within:border-amber-500">
                <input
                  type="number"
                  min="0"
                  value={
                    priceDrafts[hunt.mapItem.id] !== undefined
                      ? priceDrafts[hunt.mapItem.id]
                      : hunt.wholeMapPrice > 0
                      ? hunt.wholeMapPrice
                      : ''
                  }
                  onChange={(e) =>
                    onPriceDraftChange(hunt.mapItem.id, e.target.value)
                  }
                  onBlur={(e) =>
                    onPriceCommit(hunt.mapItem.id, e.target.value)
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter')
                      onPriceCommit(
                        hunt.mapItem.id,
                        (e.target as HTMLInputElement).value
                      );
                  }}
                  placeholder="0"
                  className="w-24 bg-transparent text-right font-mono font-semibold text-amber-400 text-xs focus:outline-none"
                />
                <span className="text-[11px] text-slate-400 font-mono">K</span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-slate-300">
                  {hunt.fragments.count}x Fragmentos:
                </span>
                <button
                  type="button"
                  onClick={() => onSelectHuntForDetail(hunt)}
                  className="text-amber-400 hover:underline text-[11px] cursor-pointer"
                >
                  Ver piezas
                </button>
              </div>
              <span className="font-mono font-semibold text-slate-200">
                {hunt.fragmentsTotal.toLocaleString()} K
              </span>
            </div>

            <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-800">
              <span>Ahorro entre vías:</span>
              <span className="text-emerald-400 font-mono font-semibold">
                +{hunt.entryMethodSavings.toLocaleString()} K
              </span>
            </div>
          </div>
        </div>

        <div className="p-3 rounded-sm bg-slate-950 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs border-b border-slate-800 pb-1.5">
            <span className="font-semibold text-slate-300 uppercase tracking-wider text-[11px]">
              Recompensas del Cofre
            </span>
            <span className="text-emerald-400 font-mono font-semibold">
              {hunt.totalRewardValue.toLocaleString()} K
            </span>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-300 truncate">{hunt.resource.name}:</span>
              <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-sm px-2 py-0.5 focus-within:border-amber-500 shrink-0">
                <input
                  type="number"
                  min="0"
                  value={
                    priceDrafts[hunt.resource.id] !== undefined
                      ? priceDrafts[hunt.resource.id]
                      : hunt.resourcePrice > 0
                      ? hunt.resourcePrice
                      : ''
                  }
                  onChange={(e) =>
                    onPriceDraftChange(hunt.resource.id, e.target.value)
                  }
                  onBlur={(e) =>
                    onPriceCommit(hunt.resource.id, e.target.value)
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter')
                      onPriceCommit(
                        hunt.resource.id,
                        (e.target as HTMLInputElement).value
                      );
                  }}
                  placeholder="0"
                  className="w-24 bg-transparent text-right font-mono font-semibold text-slate-200 text-xs focus:outline-none"
                />
                <span className="text-[11px] text-slate-400 font-mono">K</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-slate-400 pt-1 border-t border-slate-800">
              <span>+{hunt.sebuscalines} Sebuscalines:</span>
              <span className="font-mono text-amber-400 font-semibold">
                +{hunt.sebuscalinesValue.toLocaleString()} K
              </span>
            </div>

            {hunt.bankFragmentsCount > 0 && (
              <div className="flex items-center justify-between text-slate-400 pt-1">
                <span>En tu Banco:</span>
                <span className="font-mono text-emerald-400 font-semibold">
                  {hunt.bankFragmentsCount}/{hunt.fragments.count} piezas
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {hunt.calculatedEquipments.length > 0 && (() => {
        const activeEqId =
          selectedEquipmentTab ||
          hunt.bestCraftEquipment?.id ||
          hunt.calculatedEquipments[0].id;
        const activeEq =
          hunt.calculatedEquipments.find((e) => e.id === activeEqId) ||
          hunt.calculatedEquipments[0];

        return (
          <div className="p-3 rounded-sm bg-slate-950 border border-slate-800 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Equipable Asociado
              </span>

              {hunt.calculatedEquipments.length > 1 && (
                <div className="flex items-center gap-1 overflow-x-auto">
                  {hunt.calculatedEquipments.map((eq) => {
                    const isSelected = eq.id === activeEq.id;
                    return (
                      <button
                        key={eq.id}
                        type="button"
                        onClick={() => onSelectEquipmentTab(eq.id)}
                        className={`px-2.5 py-1 rounded-sm text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-1.5 border cursor-pointer ${
                          isSelected
                            ? 'bg-slate-800 border-amber-500 text-slate-200'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span>{eq.name}</span>
                        <span
                          className={`font-mono font-semibold ${
                            eq.optimalNetProfit >= 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          ({eq.optimalNetProfit >= 0 ? '+' : ''}
                          {formatKamas(eq.optimalNetProfit)})
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="dofus-slot w-10 h-10 p-1">
                  <img
                    src={getItemIconUrl({
                      iconId: activeEq.iconId,
                      id: activeEq.id,
                    })}
                    alt={activeEq.name}
                    className="w-8 h-8 object-contain"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-200 truncate">
                    {activeEq.name}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    Nv. {activeEq.level} · {activeEq.type}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-sm p-2">
                <div>
                  <span className="text-[11px] text-slate-400 block">Venta HDV:</span>
                  <span className="text-[11px] text-slate-300 font-mono">
                    Neto: {activeEq.salePriceNet.toLocaleString()} K
                  </span>
                </div>
                <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-sm px-2 py-0.5">
                  <input
                    type="number"
                    min="0"
                    value={
                      priceDrafts[activeEq.id] !== undefined
                        ? priceDrafts[activeEq.id]
                        : activeEq.salePriceGross > 0
                        ? activeEq.salePriceGross
                        : ''
                    }
                    onChange={(e) =>
                      onPriceDraftChange(activeEq.id, e.target.value)
                    }
                    onBlur={(e) =>
                      onPriceCommit(activeEq.id, e.target.value)
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter')
                        onPriceCommit(
                          activeEq.id,
                          (e.target as HTMLInputElement).value
                        );
                    }}
                    placeholder="0"
                    className="w-24 bg-transparent text-right font-mono font-semibold text-amber-400 text-xs focus:outline-none"
                  />
                  <span className="text-[11px] text-slate-400 font-mono">K</span>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-sm p-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Vía Mercadillo:</span>
                  <span
                    className={`font-mono font-semibold ${
                      activeEq.netProfitHdv >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {activeEq.netProfitHdv >= 0
                      ? `+${activeEq.netProfitHdv.toLocaleString()}`
                      : activeEq.netProfitHdv.toLocaleString()}{' '}
                    K
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Vía Cacería:</span>
                  <span
                    className={`font-mono font-semibold ${
                      activeEq.netProfitHunt >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {activeEq.netProfitHunt >= 0
                      ? `+${activeEq.netProfitHunt.toLocaleString()}`
                      : activeEq.netProfitHunt.toLocaleString()}{' '}
                    K
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2 border-t border-slate-800">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => onAddFragmentsToShopping(hunt)}
            className="dofus-btn-subtle"
          >
            + {hunt.fragments.count}x Fragmentos
          </button>
          <button
            type="button"
            onClick={() => onAddWholeMapToShopping(hunt)}
            className="dofus-btn-subtle"
          >
            + Mapa Entero
          </button>
          {hunt.calculatedEquipments.length > 0 && (() => {
            const activeEqId =
              selectedEquipmentTab ||
              hunt.bestCraftEquipment?.id ||
              hunt.calculatedEquipments[0].id;
            const activeEq =
              hunt.calculatedEquipments.find((e) => e.id === activeEqId) ||
              hunt.calculatedEquipments[0];
            return (
              <button
                type="button"
                onClick={() => onAddEquipmentRecipeToShopping(activeEq)}
                className="dofus-btn-subtle"
              >
                + Materiales {activeEq.name}
              </button>
            );
          })()}
        </div>

        <button
          type="button"
          onClick={() => {
            playP3rSfx('open');
            onSelectHuntForDetail(hunt);
          }}
          className="p3r-cmd-btn"
        >
          <span>Desglose de Fragmentos</span>
        </button>
      </div>
      </div>
    </div>
  );
};
