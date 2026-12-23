import React from 'react';
import { BarChart2 } from 'lucide-react';
import { LegendaryHuntInfo } from '../../data/legendaryHuntsData';
import { BycRelatedEquipment } from '../../data/bycEquipmentData';
import { getItemIconUrl } from '../../services/dofusDbService';
import { ItemSalesVolume, SalesAnalysisResult } from '../../services/salesVolumeService';
import { BycAcquisitionMethod } from './types';

interface BycEquipmentVolumeDrawerProps {
  eqId: number;
  salesVolume?: ItemSalesVolume;
  eqSalesAnalysis: SalesAnalysisResult;
  onUpdateVolume: (itemId: number, field: 'sales24h' | 'sales7d' | 'sales30d', val: string) => void;
  formatKamas: (val: number) => string;
}

export const BycEquipmentVolumeDrawer: React.FC<BycEquipmentVolumeDrawerProps> = ({
  eqId,
  salesVolume,
  eqSalesAnalysis,
  onUpdateVolume,
  formatKamas,
}) => (
  <div className="bg-slate-950/90 border border-indigo-500/30 p-3.5 sm:p-4 space-y-3">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <BarChart2 className="w-4 h-4 text-indigo-400" />
        <span className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider">
          Registro de Ventas en Mercadillo (HDV)
        </span>
      </div>
      <span className="text-xs text-slate-400">
        Ingresa las ventas registradas para estimar velocidad y precio
      </span>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      <div className="bg-slate-900 border border-slate-800 p-2.5 flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-xs font-bold text-slate-300">Últimas 24h</span>
          <span className="text-[11px] text-slate-500">Unidades vendidas</span>
        </div>
        <input
          type="number"
          min="0"
          value={salesVolume?.sales24h !== undefined ? salesVolume.sales24h : ''}
          onChange={(e) => onUpdateVolume(eqId, 'sales24h', e.target.value)}
          placeholder="—"
          className="w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-right font-mono font-bold text-indigo-300 text-sm focus:outline-none focus:border-indigo-400"
        />
      </div>

      <div className="bg-slate-900 border border-slate-800 p-2.5 flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-xs font-bold text-slate-300">Últimos 7 días</span>
          <span className="text-[11px] text-slate-500">Total semana</span>
        </div>
        <input
          type="number"
          min="0"
          value={salesVolume?.sales7d !== undefined ? salesVolume.sales7d : ''}
          onChange={(e) => onUpdateVolume(eqId, 'sales7d', e.target.value)}
          placeholder="—"
          className="w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-right font-mono font-bold text-indigo-300 text-sm focus:outline-none focus:border-indigo-400"
        />
      </div>

      <div className="bg-slate-900 border border-slate-800 p-2.5 flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-xs font-bold text-slate-300">Últimos 30 días</span>
          <span className="text-[11px] text-slate-500">Total mes</span>
        </div>
        <input
          type="number"
          min="0"
          value={salesVolume?.sales30d !== undefined ? salesVolume.sales30d : ''}
          onChange={(e) => onUpdateVolume(eqId, 'sales30d', e.target.value)}
          placeholder="—"
          className="w-16 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-right font-mono font-bold text-indigo-300 text-sm focus:outline-none focus:border-indigo-400"
        />
      </div>
    </div>

    {eqSalesAnalysis.hasData ? (
      <div className="pt-2 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="flex flex-col">
          <span className="text-slate-400">Ritmo diario estimado:</span>
          <span className="text-slate-200 font-bold font-mono text-sm mt-0.5">
            ~{eqSalesAnalysis.avgDailySales} u/día
          </span>
        </div>

        <div className="flex flex-col">
          <span className="text-slate-400">Tiempo de venta estimado:</span>
          <span className="text-slate-200 font-bold font-mono text-sm mt-0.5">
            {eqSalesAnalysis.daysToSell !== null
              ? eqSalesAnalysis.daysToSell < 1
                ? '< 24 horas'
                : `~${Math.round(eqSalesAnalysis.daysToSell)} días`
              : '—'}
          </span>
        </div>

        <div className="flex flex-col">
          <span className="text-slate-400">Precio sugerido de venta:</span>
          <span className="text-amber-300 font-bold font-mono text-sm mt-0.5">
            {eqSalesAnalysis.suggestedPrice !== null
              ? `${formatKamas(eqSalesAnalysis.suggestedPrice)} K`
              : '—'}
          </span>
        </div>
      </div>
    ) : (
      <p className="text-xs text-slate-500 italic pt-1">
        Sin datos de ventas ingresados aún. Los cálculos se actualizarán automáticamente al ingresar valores.
      </p>
    )}
  </div>
);

interface BycEquipmentFinancialDetailsProps {
  eq: BycRelatedEquipment;
  hunt: LegendaryHuntInfo;
  activeMethod: BycAcquisitionMethod;
  currentMethodLabel: string;
  currentInvestment: number;
  currentBycUnitCost: number;
  currentBycTotalCost: number;
  currentSebuscalines: number;
  currentRevenue: number;
  currentProfitNet: number;
  currentRoi: number;
  otherIngredientsCost: number;
  saleIncomeNet: number;
  chestSebuscalines: number;
  resourceQtyNeeded: number;
  priceDrafts: Record<number, string>;
  onPriceDraftChange: (itemId: number, rawVal: string) => void;
  onPriceCommit: (itemId: number, rawVal: string) => void;
  getPrice: (itemId: number, defaultVal: number) => number;
  getBankQty: (itemId: number) => number;
  formatKamas: (val: number) => string;
}

export const BycEquipmentFinancialDetails: React.FC<BycEquipmentFinancialDetailsProps> = ({
  eq,
  hunt,
  activeMethod,
  currentMethodLabel,
  currentInvestment,
  currentBycUnitCost,
  currentBycTotalCost,
  currentSebuscalines,
  currentRevenue,
  currentProfitNet,
  currentRoi,
  otherIngredientsCost,
  saleIncomeNet,
  chestSebuscalines,
  resourceQtyNeeded,
  priceDrafts,
  onPriceDraftChange,
  onPriceCommit,
  getPrice,
  getBankQty,
  formatKamas,
}) => (
  <div className="pt-2 border-t border-slate-700/80 space-y-4">
    <div className="bg-slate-950/80 border border-slate-800 p-3.5 sm:p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <span className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
          <span>Resumen Financiero del Ciclo ({currentMethodLabel})</span>
        </span>
        <span className="text-xs text-slate-400">
          {activeMethod === 'hdv'
            ? 'Comprando el recurso directo en mercadillo (sin cazar, sin Sebuscalines)'
            : `Haciendo la cacería de ${hunt.monsterName} con ${currentMethodLabel} + crafteo`}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-slate-900 border border-slate-800 p-3 space-y-1">
          <span className="text-xs text-slate-400 uppercase font-bold">1. Inversión Total</span>
          <div className="text-base sm:text-lg font-black font-mono text-slate-100">
            {formatKamas(currentInvestment)} K
          </div>
          <div className="text-xs text-slate-400 space-y-0.5 pt-1 border-t border-slate-800">
            <div className="flex justify-between">
              <span>Otros ingredientes:</span>
              <span className="font-mono text-slate-300">{formatKamas(otherIngredientsCost)} K</span>
            </div>
            <div className="flex justify-between">
              <span>
                {hunt.resource.name} ({currentMethodLabel}):
              </span>
              <span className="font-mono text-amber-300">{formatKamas(currentBycTotalCost)} K</span>
            </div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-3 space-y-1">
          <span className="text-xs text-slate-400 uppercase font-bold">2. Ingresos Netos</span>
          <div className="text-base sm:text-lg font-black font-mono text-emerald-400">
            {formatKamas(currentRevenue)} K
          </div>
          <div className="text-xs text-slate-400 space-y-0.5 pt-1 border-t border-slate-800">
            <div className="flex justify-between">
              <span>Venta Equipo (Mercadillo -2%):</span>
              <span className="font-mono text-slate-300">{formatKamas(saleIncomeNet)} K</span>
            </div>
            <div className="flex justify-between">
              <span>Sebuscalines ({chestSebuscalines * resourceQtyNeeded} u):</span>
              <span className={`font-mono ${currentSebuscalines > 0 ? 'text-emerald-300 font-bold' : 'text-slate-500'}`}>
                +{formatKamas(currentSebuscalines)} K
              </span>
            </div>
          </div>
        </div>

        <div
          className={`border p-3 space-y-1 ${
            currentProfitNet >= 0
              ? 'bg-emerald-950/40 border-emerald-500/40'
              : 'bg-rose-950/40 border-rose-500/40'
          }`}
        >
          <span
            className={`text-xs uppercase font-bold ${
              currentProfitNet >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            3. Ganancia Limpia (Beneficio)
          </span>
          <div
            className={`text-base sm:text-lg font-black font-mono ${
              currentProfitNet >= 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {currentProfitNet >= 0
              ? `+${formatKamas(currentProfitNet)}`
              : `-${formatKamas(Math.abs(currentProfitNet))}`}{' '}
            K
          </div>
          <div className="text-xs text-slate-300 pt-1 border-t border-slate-800/80 flex items-center justify-between">
            <span>Retorno inversión (ROI):</span>
            <span className={`font-bold font-mono ${currentRoi >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {currentRoi >= 0 ? `+${currentRoi.toFixed(0)}%` : `${currentRoi.toFixed(0)}%`}
            </span>
          </div>
        </div>
      </div>
    </div>

    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs sm:text-sm text-slate-300 flex-wrap gap-2">
        <span className="font-bold uppercase tracking-wider text-slate-200">
          Ingredientes de la Receta
        </span>
        <span className="text-xs sm:text-sm text-slate-400">
          Otros ingredientes:{' '}
          <strong className="text-slate-200 font-mono">{formatKamas(otherIngredientsCost)} K</strong> +{' '}
          {hunt.resource.name} ({currentMethodLabel} x{resourceQtyNeeded}):{' '}
          <strong className="text-amber-300 font-mono">{formatKamas(currentBycTotalCost)} K</strong>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {eq.recipeIngredients.map((ing) => {
          const isBycResource = ing.id === hunt.resource.id;
          const ingUnitPrice = isBycResource
            ? currentBycUnitCost
            : getPrice(ing.id, ing.defaultPrice);
          const inBank = getBankQty(ing.id);

          return (
            <div
              key={ing.id}
              className={`flex items-center justify-between p-3 border transition ${
                isBycResource
                  ? 'bg-emerald-950/30 border-emerald-500/60 ring-1 ring-emerald-500/30'
                  : inBank >= ing.quantity
                    ? 'bg-emerald-950/20 border-emerald-600/40'
                    : 'bg-slate-900/80 border-slate-700/80'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                  <img
                    src={getItemIconUrl(ing.id)}
                    alt={ing.name}
                    className="w-7 h-7 object-contain"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-slate-100 truncate flex items-center gap-1.5 text-xs sm:text-sm">
                    <span>
                      {ing.quantity}x {ing.name}
                    </span>
                    {isBycResource && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/30 text-emerald-300 border border-emerald-500/40">
                        {currentMethodLabel}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                    {isBycResource ? (
                      <span className="text-emerald-400 font-mono font-bold">
                        {formatKamas(ingUnitPrice)} K/u ({currentMethodLabel})
                      </span>
                    ) : (
                      <span className="font-mono text-slate-300">{formatKamas(ingUnitPrice)} K/u</span>
                    )}
                    {inBank > 0 && <span className="text-emerald-400 font-bold">({inBank} banco)</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-2">
                {isBycResource ? (
                  <div className="px-2.5 py-1.5 bg-emerald-950/50 border border-emerald-500/40 rounded-lg text-right">
                    <span className="font-bold text-xs sm:text-sm font-mono text-emerald-300">
                      = {formatKamas(ingUnitPrice * ing.quantity)} K
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 focus-within:border-amber-400">
                      <input
                        type="number"
                        min="0"
                        value={
                          priceDrafts[ing.id] !== undefined
                            ? priceDrafts[ing.id]
                            : ingUnitPrice > 0
                              ? ingUnitPrice
                              : ''
                        }
                        onChange={(e) => onPriceDraftChange(ing.id, e.target.value)}
                        onBlur={(e) => onPriceCommit(ing.id, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            onPriceCommit(ing.id, (e.target as HTMLInputElement).value);
                          }
                        }}
                        placeholder="0"
                        className="w-18 bg-transparent text-right font-mono font-bold text-amber-300 text-xs sm:text-sm focus:outline-none"
                      />
                      <span className="text-xs text-slate-400 font-mono">K</span>
                    </div>
                    <span className="font-black text-slate-200 text-xs sm:text-sm font-mono min-w-[65px] text-right">
                      = {formatKamas(ingUnitPrice * ing.quantity)} K
                    </span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);
