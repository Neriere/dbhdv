import React from 'react';
import { Wrench } from 'lucide-react';
import { DofusItem } from '../../types';
import { PresetCraftableItem } from '../../data/presetCraftableItems';
import {
  getItemIconUrl,
  getItemFallbackIconUrl,
  getItemName,
  getItemById,
  formatRelativeTime,
} from '../../services/dofusDbService';
import { ItemMetrics } from './types';
import { playP3rSfx } from '../../utils/p3rSfx';

interface RecipeCatalogCardProps {
  item: PresetCraftableItem;
  metrics: ItemMetrics;
  priceUpdatedAt?: number;
  onSelectItem: (item: PresetCraftableItem) => void;
  onOpenHistory: (item: DofusItem) => void;
  onQuickQuote: (item: PresetCraftableItem) => void;
}

export const RecipeCatalogCard: React.FC<RecipeCatalogCardProps> = ({
  item,
  metrics,
  priceUpdatedAt,
  onSelectItem,
  onOpenHistory,
  onQuickQuote,
}) => {
  const iconUrl = getItemIconUrl(item);
  const itemName = getItemName(item);
  const ingredientIds = item.recipeData?.ingredientIds || [];
  const quantities = item.recipeData?.quantities || [];
  const visibleIngredients = ingredientIds.slice(0, 6);
  const extraIngredientsCount = Math.max(0, ingredientIds.length - visibleIngredients.length);

  const statusClass =
    metrics.salePrice <= 0
      ? 'is-neutral'
      : metrics.netProfit >= 0
      ? 'is-profit'
      : 'is-loss';

  return (
    <div
      onClick={() => {
        playP3rSfx('open');
        onSelectItem(item);
      }}
      className={`p3r-item-card ${statusClass} group`}
    >
      {/* Zona superior invertida estilo Persona */}
      <div className="p3r-card-head">
        <span className="font-black text-[13px] tracking-tight truncate flex-1">
          {itemName}
        </span>
        <span className="p3r-level-tag">
          <span>NV. {item.level}</span>
        </span>
      </div>

      {/* Zona inferior de lectura cómoda */}
      <div className="p3r-card-body">
        <div className="flex items-center gap-3">
          <div className="dofus-slot dofus-slot-main w-11 h-11 p-1">
            {iconUrl ? (
              <img
                src={iconUrl}
                alt={itemName}
                className="w-8 h-8 object-contain"
                onError={(e) => {
                  const fallback = getItemFallbackIconUrl(item);
                  if (
                    fallback &&
                    (e.target as HTMLImageElement).src !== fallback
                  ) {
                    (e.target as HTMLImageElement).src = fallback;
                  } else {
                    (e.target as HTMLElement).style.display = 'none';
                  }
                }}
              />
            ) : (
              <Wrench className="w-5 h-5 text-slate-400" />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-0.5 text-[11px] text-slate-400">
            <div className="font-semibold text-slate-200 truncate">
              {item.jobNameEs}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>
                {ingredientIds.length} {ingredientIds.length === 1 ? 'casilla' : 'casillas'}
              </span>
              {metrics.avgDailySales > 0 ? (
                <span className="font-mono text-slate-200 font-semibold shrink-0" title="Ventas estimadas por día">
                  ~{metrics.avgDailySales} u/día
                </span>
              ) : (
                <span className="font-mono text-slate-400 shrink-0">
                  {metrics.salePrice > 0 ? 'Cotizado' : 'Sin cotizar'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="dofus-strip">
          <div className="flex items-center gap-1.5 flex-wrap">
            {visibleIngredients.map((ingId, idx) => {
              const qty = quantities[idx] ?? 1;
              const ingItem = getItemById(ingId);
              const ingName = ingItem ? getItemName(ingItem) : getItemName({ id: ingId });
              const ingIcon = getItemIconUrl(ingItem || ingId);
              return (
                <div
                  key={`${ingId}-${idx}`}
                  className="dofus-slot w-7 h-7"
                  title={`${ingName} x${qty}`}
                >
                  <img
                    src={ingIcon}
                    alt={ingName}
                    className="w-5 h-5 object-contain"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                  <span className="dofus-slot-qty">{qty}</span>
                </div>
              );
            })}
            {extraIngredientsCount > 0 && (
              <span className="text-[10px] font-mono text-slate-400 pl-0.5">
                +{extraIngredientsCount}
              </span>
            )}
          </div>

          {metrics.missingIngredientsCount > 0 ? (
            <span
              className="text-[10px] font-mono text-amber-400 shrink-0"
              title={`${metrics.missingIngredientsCount} ingredientes sin precio`}
            >
              {metrics.missingIngredientsCount} sin precio
            </span>
          ) : (
            <span className="text-[10px] font-mono text-slate-400 shrink-0">
              Completa
            </span>
          )}
        </div>

        <div className="dofus-ledger">
          <div className="dofus-ledger-row">
            <span>Costo de fabricación</span>
            <span className="font-mono font-semibold text-slate-200">
              {metrics.cost > 0 ? `${metrics.cost.toLocaleString()} K` : '---'}
            </span>
          </div>

          <div className="dofus-ledger-row">
            <span>Precio venta HDV</span>
            <span className="font-mono font-semibold text-amber-400">
              {metrics.salePrice > 0 ? `${metrics.salePrice.toLocaleString()} K` : '---'}
            </span>
          </div>

          <div className="dofus-ledger-total">
            <span className="font-bold text-slate-200 text-xs uppercase tracking-wide">
              Beneficio Neto
            </span>
            <div className="flex items-center gap-2 font-mono">
              <span
                className={`font-black text-[15px] ${
                  metrics.salePrice <= 0
                    ? 'text-slate-400'
                    : metrics.netProfit >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {metrics.salePrice > 0
                  ? `${metrics.netProfit >= 0 ? '+' : ''}${metrics.netProfit.toLocaleString()} K`
                  : '---'}
              </span>
              {metrics.salePrice > 0 && metrics.cost > 0 && (
                <span
                  className={`dofus-roi-badge ${
                    metrics.roi < 0 ? 'negative' : ''
                  }`}
                >
                  {metrics.roi >= 0 ? '+' : ''}
                  {metrics.roi.toFixed(0)}%
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
          <span className="truncate">
            {priceUpdatedAt
              ? `Act. ${formatRelativeTime(priceUpdatedAt)}`
              : metrics.expectedDailyFlow > 0
              ? `~${metrics.expectedDailyFlow.toLocaleString()} K/día`
              : 'Sin registro'}
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                playP3rSfx('open');
                onOpenHistory(item);
              }}
              className="dofus-btn-subtle"
              title="Ver historial de precios de este objeto"
            >
              Historial
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                playP3rSfx('open');
                onQuickQuote(item);
              }}
              className="p3r-cmd-btn"
              title="Cotizar precio de venta en mercadillo y volumen diario"
            >
              <span>Cotizar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
