import React from 'react';
import { ChevronDown, ChevronUp, BarChart2 } from 'lucide-react';
import { LegendaryHuntInfo } from '../../data/legendaryHuntsData';
import { BycRelatedEquipment } from '../../data/bycEquipmentData';
import { getItemIconUrl } from '../../services/dofusDbService';
import { analyzeSalesVolume, ItemSalesVolume } from '../../services/salesVolumeService';
import { BycAcquisitionMethod, MARKET_TAX_RATE } from './types';
import {
  BycEquipmentVolumeDrawer,
  BycEquipmentFinancialDetails,
} from './BycEquipmentCardDetails';

interface BycEquipmentCardProps {
  eq: BycRelatedEquipment;
  hunt: LegendaryHuntInfo;
  fragmentsTotalCost: number;
  wholeMapPrice: number;
  resourcePriceGross: number;
  resourceNetIncome: number;
  sebuscalinesValue: number;
  chestSebuscalines: number;
  optimalAcquisitionMethod: BycAcquisitionMethod;
  isExpanded: boolean;
  onToggleExpand: () => void;
  activeMethod: BycAcquisitionMethod;
  onSelectMethod: (method: BycAcquisitionMethod) => void;
  priceDrafts: Record<number, string>;
  onPriceDraftChange: (itemId: number, rawVal: string) => void;
  onPriceCommit: (itemId: number, rawVal: string) => void;
  salesVolume?: ItemSalesVolume;
  isVolumeModalOpen: boolean;
  onToggleVolumeModal: () => void;
  onUpdateVolume: (itemId: number, field: 'sales24h' | 'sales7d' | 'sales30d', val: string) => void;
  getPrice: (itemId: number, defaultVal: number) => number;
  getBankQty: (itemId: number) => number;
  formatKamas: (val: number) => string;
}

export const BycEquipmentCard: React.FC<BycEquipmentCardProps> = ({
  eq,
  hunt,
  fragmentsTotalCost,
  wholeMapPrice,
  resourcePriceGross,
  resourceNetIncome,
  sebuscalinesValue,
  chestSebuscalines,
  optimalAcquisitionMethod,
  isExpanded,
  onToggleExpand,
  activeMethod,
  onSelectMethod,
  priceDrafts,
  onPriceDraftChange,
  onPriceCommit,
  salesVolume,
  isVolumeModalOpen,
  onToggleVolumeModal,
  onUpdateVolume,
  getPrice,
  getBankQty,
  formatKamas,
}) => {
  const salePriceGross = getPrice(eq.id, eq.defaultSalePrice);
  const saleIncomeNet = Math.round(salePriceGross * (1 - MARKET_TAX_RATE));

  const otherIngredients = eq.recipeIngredients.filter((ing) => ing.id !== hunt.resource.id);
  const otherIngredientsCost = otherIngredients.reduce(
    (acc, ing) => acc + getPrice(ing.id, ing.defaultPrice) * ing.quantity,
    0,
  );
  const resourceQtyNeeded = eq.resourceQuantityNeeded || 1;

  const fragsBycCost = fragmentsTotalCost * resourceQtyNeeded;
  const fragsInvestment = otherIngredientsCost + fragsBycCost;
  const fragsSebuscalines = sebuscalinesValue * resourceQtyNeeded;
  const fragsRevenue = saleIncomeNet + fragsSebuscalines;
  const fragsProfitNet = fragsRevenue - fragsInvestment;
  const fragsRoi = fragsInvestment > 0 ? (fragsProfitNet / fragsInvestment) * 100 : 0;

  const mapBycCost = wholeMapPrice * resourceQtyNeeded;
  const mapInvestment = otherIngredientsCost + mapBycCost;
  const mapSebuscalines = sebuscalinesValue * resourceQtyNeeded;
  const mapRevenue = saleIncomeNet + mapSebuscalines;
  const mapProfitNet = mapRevenue - mapInvestment;
  const mapRoi = mapInvestment > 0 ? (mapProfitNet / mapInvestment) * 100 : 0;

  const hdvBycCost = resourcePriceGross * resourceQtyNeeded;
  const hdvInvestment = otherIngredientsCost + hdvBycCost;
  const hdvProfitNet = saleIncomeNet - hdvInvestment;
  const hdvRoi = hdvInvestment > 0 ? (hdvProfitNet / hdvInvestment) * 100 : 0;

  const activeMetrics =
    activeMethod === 'fragments'
      ? {
          unit: fragmentsTotalCost,
          total: fragsBycCost,
          inv: fragsInvestment,
          sebus: fragsSebuscalines,
          rev: fragsRevenue,
          profit: fragsProfitNet,
          roi: fragsRoi,
          label: 'Fragmentos',
        }
      : activeMethod === 'map'
        ? {
            unit: wholeMapPrice,
            total: mapBycCost,
            inv: mapInvestment,
            sebus: mapSebuscalines,
            rev: mapRevenue,
            profit: mapProfitNet,
            roi: mapRoi,
            label: 'Mapa Entero',
          }
        : {
            unit: resourcePriceGross,
            total: hdvBycCost,
            inv: hdvInvestment,
            sebus: 0,
            rev: saleIncomeNet,
            profit: hdvProfitNet,
            roi: hdvRoi,
            label: 'Recurso HDV',
          };

  const addedValueVsRawSale =
    saleIncomeNet - otherIngredientsCost - resourceNetIncome * resourceQtyNeeded;
  const eqSalesAnalysis = analyzeSalesVolume(salePriceGross, salesVolume);

  return (
    <div className="bg-slate-800/75 border border-slate-700 p-4 sm:p-5 shadow-lg space-y-4 transition hover:border-slate-600">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-14 h-14 bg-slate-900 border border-slate-700 flex items-center justify-center overflow-hidden shrink-0 shadow-md">
            <img
              src={getItemIconUrl(eq.id)}
              alt={eq.name}
              className="w-11 h-11 object-contain"
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                {eq.type}
              </span>
              <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-slate-700 text-slate-200">
                Nv. {eq.level}
              </span>
              <h3 className="text-base sm:text-lg font-bold text-white">{eq.name}</h3>
              {eqSalesAnalysis.hasData && eqSalesAnalysis.turnoverRating && (
                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-bold border flex items-center gap-1 ${
                    eqSalesAnalysis.turnoverRating === 'alta'
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                      : eqSalesAnalysis.turnoverRating === 'media'
                        ? 'bg-amber-950/60 text-amber-300 border-amber-500/40'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  <span>{eqSalesAnalysis.turnoverLabel}</span>
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 flex items-center gap-2 flex-wrap">
              <span>
                Requiere {resourceQtyNeeded}x{' '}
                <strong className="text-amber-300">{hunt.resource.name}</strong>
              </span>
              <span className="text-slate-500">•</span>
              {addedValueVsRawSale > 0 ? (
                <span className="text-emerald-400 font-bold bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-500/30">
                  Craftear añade +{formatKamas(addedValueVsRawSale)} K frente a solo vender el recurso crudo
                </span>
              ) : (
                <span className="text-amber-400 font-semibold bg-amber-950/40 px-2 py-0.5 rounded-md border border-amber-500/30">
                  Craftear rinde {formatKamas(Math.abs(addedValueVsRawSale))} K menos que vender el recurso directo
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap justify-start xl:justify-end">
          <div className="bg-slate-900 border border-slate-700 px-3.5 py-2 flex items-center gap-2.5 shadow-sm">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wide">
                Venta Mercadillo:
              </span>
              <span className="text-xs text-emerald-400 font-mono font-bold">
                Neto (-2%): {formatKamas(saleIncomeNet)} K
              </span>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 focus-within:border-amber-400">
              <input
                type="number"
                min="0"
                value={
                  priceDrafts[eq.id] !== undefined
                    ? priceDrafts[eq.id]
                    : salePriceGross > 0
                      ? salePriceGross
                      : ''
                }
                onChange={(e) => onPriceDraftChange(eq.id, e.target.value)}
                onBlur={(e) => onPriceCommit(eq.id, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onPriceCommit(eq.id, (e.target as HTMLInputElement).value);
                }}
                placeholder="0"
                className="w-28 bg-transparent text-right font-mono font-bold text-amber-300 text-sm sm:text-base focus:outline-none"
              />
              <span className="text-xs font-mono font-bold text-slate-400">K</span>
            </div>
          </div>

          <div className="bg-slate-900/90 border border-slate-700 px-3.5 py-2 flex flex-col justify-center shadow-sm">
            <span className="text-xs text-slate-400 uppercase font-bold tracking-wide">
              Inversión Materiales
            </span>
            <span className="text-sm sm:text-base font-mono font-black text-slate-100">
              {formatKamas(activeMetrics.inv)} K
            </span>
          </div>

          <div
            className={`px-3.5 py-2 flex flex-col justify-center border shadow-sm ${
              activeMetrics.profit >= 0
                ? 'bg-emerald-950/50 border-emerald-500/50'
                : 'bg-rose-950/50 border-rose-500/50'
            }`}
          >
            <span
              className={`text-xs font-bold uppercase tracking-wide ${
                activeMetrics.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {activeMetrics.profit >= 0 ? 'Ganancia Total Ciclo' : 'Margen Pérdida'}
            </span>
            <span
              className={`text-sm sm:text-base font-black font-mono ${
                activeMetrics.profit >= 0 ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              {activeMetrics.profit >= 0
                ? `+${formatKamas(activeMetrics.profit)}`
                : `-${formatKamas(Math.abs(activeMetrics.profit))}`}{' '}
              K{' '}
              <span className="text-xs font-bold">
                ({activeMetrics.roi >= 0 ? `+${activeMetrics.roi.toFixed(0)}%` : `${activeMetrics.roi.toFixed(0)}%`} ROI)
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleVolumeModal}
            className={`p-2.5 border transition ${
              isVolumeModalOpen || eqSalesAnalysis.hasData
                ? 'bg-indigo-950/50 border-indigo-500/60 text-indigo-300'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
            title="Registrar o ver volumen de ventas (24h, 7d, 30d)"
          >
            <BarChart2 className="w-5 h-5" />
          </button>

          <button
            onClick={onToggleExpand}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 transition border border-slate-700"
            title={isExpanded ? 'Ocultar detalles' : 'Ver detalles'}
          >
            {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {isVolumeModalOpen && (
        <BycEquipmentVolumeDrawer
          eqId={eq.id}
          salesVolume={salesVolume}
          eqSalesAnalysis={eqSalesAnalysis}
          onUpdateVolume={onUpdateVolume}
          formatKamas={formatKamas}
        />
      )}

      <div className="bg-slate-900/90 border border-slate-750 p-3 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
            Seleccionar método de obtención de {hunt.resource.name}:
          </span>
          <span className="text-xs text-slate-400">
            Haz clic para alternar y recalcular el ciclo completo
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onSelectMethod('fragments')}
            className={`flex flex-col p-2.5 border text-left transition ${
              activeMethod === 'fragments'
                ? 'bg-emerald-950/40 border-emerald-500 ring-2 ring-emerald-500/30'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <span>Fragmentos</span>
                {optimalAcquisitionMethod === 'fragments' && (
                  <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.2 rounded font-bold border border-amber-500/30">
                    Óptimo
                  </span>
                )}
              </span>
              <span className={`text-xs font-mono font-bold ${fragsProfitNet >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {fragsProfitNet >= 0 ? `+${formatKamas(fragsProfitNet)}` : `-${formatKamas(Math.abs(fragsProfitNet))}`} K
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between">
              <span>Inv: {formatKamas(fragsInvestment)} K</span>
              <span className="text-emerald-300">+{formatKamas(fragsSebuscalines)} K Sebuscalines</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectMethod('map')}
            className={`flex flex-col p-2.5 border text-left transition ${
              activeMethod === 'map'
                ? 'bg-emerald-950/40 border-emerald-500 ring-2 ring-emerald-500/30'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <span>Mapa Entero</span>
                {optimalAcquisitionMethod === 'map' && (
                  <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.2 rounded font-bold border border-amber-500/30">
                    Óptimo
                  </span>
                )}
              </span>
              <span className={`text-xs font-mono font-bold ${mapProfitNet >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {mapProfitNet >= 0 ? `+${formatKamas(mapProfitNet)}` : `-${formatKamas(Math.abs(mapProfitNet))}`} K
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between">
              <span>Inv: {formatKamas(mapInvestment)} K</span>
              <span className="text-emerald-300">+{formatKamas(mapSebuscalines)} K Sebuscalines</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectMethod('hdv')}
            className={`flex flex-col p-2.5 border text-left transition ${
              activeMethod === 'hdv'
                ? 'bg-emerald-950/40 border-emerald-500 ring-2 ring-emerald-500/30'
                : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <span>Compra en mercadillo</span>
                {optimalAcquisitionMethod === 'hdv' && (
                  <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.2 rounded font-bold border border-amber-500/30">
                    Óptimo
                  </span>
                )}
              </span>
              <span className={`text-xs font-mono font-bold ${hdvProfitNet >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {hdvProfitNet >= 0 ? `+${formatKamas(hdvProfitNet)}` : `-${formatKamas(Math.abs(hdvProfitNet))}`} K
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between">
              <span>Inv: {formatKamas(hdvInvestment)} K</span>
              <span className="text-slate-500 font-semibold">(0 Sebuscalines)</span>
            </div>
          </button>
        </div>
      </div>

      {isExpanded && (
        <BycEquipmentFinancialDetails
          eq={eq}
          hunt={hunt}
          activeMethod={activeMethod}
          currentMethodLabel={activeMetrics.label}
          currentInvestment={activeMetrics.inv}
          currentBycUnitCost={activeMetrics.unit}
          currentBycTotalCost={activeMetrics.total}
          currentSebuscalines={activeMetrics.sebus}
          currentRevenue={activeMetrics.rev}
          currentProfitNet={activeMetrics.profit}
          currentRoi={activeMetrics.roi}
          otherIngredientsCost={otherIngredientsCost}
          saleIncomeNet={saleIncomeNet}
          chestSebuscalines={chestSebuscalines}
          resourceQtyNeeded={resourceQtyNeeded}
          priceDrafts={priceDrafts}
          onPriceDraftChange={onPriceDraftChange}
          onPriceCommit={onPriceCommit}
          getPrice={getPrice}
          getBankQty={getBankQty}
          formatKamas={formatKamas}
        />
      )}
    </div>
  );
};
