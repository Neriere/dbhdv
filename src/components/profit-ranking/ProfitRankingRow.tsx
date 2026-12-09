import React from "react";
import {
  Copy,
  Check,
  ShoppingCart,
} from "lucide-react";
import {
  getItemName,
  getItemIconUrl,
  getItemFallbackIconUrl,
} from "../../services/dofusDbService";
import { copyItemNameToClipboard } from "../../utils/clipboardUtils";
import { PriceFreshnessBadge } from "../common/PriceFreshnessBadge";
import { PresetCraftableItem } from "../../data/presetCraftableItems";
import { CalculatedRecipeRanking } from "./types";

interface ProfitRankingRowProps {
  entry: CalculatedRecipeRanking;
  rank: number;
  priceDraft: string | undefined;
  onPriceDraftChange: (itemId: number, val: string) => void;
  onPriceSave: (itemId: number, price: number) => void;
  priceUpdatedAt?: number | null;
  isSaved: boolean;
  isAddedCart: boolean;
  filterOutliers: boolean;
  onSelectRecipeForCalculator: (item: PresetCraftableItem) => void;
  onSelectForCrushing?: (item: PresetCraftableItem) => void;
  onAddToCart: (item: PresetCraftableItem) => void;
}

export const ProfitRankingRow: React.FC<ProfitRankingRowProps> = ({
  entry,
  rank,
  priceDraft,
  onPriceDraftChange,
  onPriceSave,
  priceUpdatedAt,
  isSaved,
  isAddedCart,
  filterOutliers,
  onSelectRecipeForCalculator,
  onSelectForCrushing,
  onAddToCart,
}) => {
  const item = entry.item;
  const itemName = getItemName(item);
  const iconUrl = getItemIconUrl(item);
  const fallbackIcon = getItemFallbackIconUrl(item);

  const handleCommitPrice = () => {
    if (priceDraft === undefined) return;
    if (priceDraft === "") {
      onPriceSave(item.id, 0);
    } else {
      const parsed = Number(priceDraft);
      if (!isNaN(parsed) && parsed >= 0) {
        onPriceSave(item.id, parsed);
      }
    }
  };

  return (
    <tr className="hover:bg-slate-800/40 transition-colors group">
      <td className="py-3 px-3 text-center font-mono text-xs font-semibold text-slate-400">
        #{rank}
      </td>

      <td className="py-3 px-4">
        <div className="flex items-center gap-3">
          <div className="dofus-slot w-10 h-10 p-1">
            <img
              src={iconUrl}
              alt={itemName}
              className="w-8 h-8 object-contain"
              onError={(e) => {
                (e.target as HTMLImageElement).src = fallbackIcon;
              }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-semibold text-slate-200 text-sm group-hover:text-amber-400 transition-colors leading-snug">
                {itemName}
              </span>
              <button
                type="button"
                onClick={() => copyItemNameToClipboard(itemName)}
                className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer shrink-0"
                title="Copiar nombre para buscar en Dofus"
              >
                <Copy className="w-3 h-3" />
              </button>
              <span className="text-[11px] font-mono text-amber-400 shrink-0">
                Nv. {item.level}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5 flex-wrap">
              <span>{entry.jobName}</span>
              {entry.marketCategory && (
                <span>
                  ·{" "}
                  {entry.marketCategory === "equipment"
                    ? "HDV Equipos"
                    : entry.marketCategory === "consumables"
                    ? "HDV Consumibles"
                    : "HDV Recursos"}
                </span>
              )}
              {entry.hasSalesData && entry.avgDailySales > 0 ? (
                <span className="font-mono text-slate-300">
                  · ~
                  {entry.avgDailySales < 1
                    ? entry.avgDailySales.toFixed(2)
                    : entry.avgDailySales.toFixed(1)}{" "}
                  u/día
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </td>

      <td className="py-3 px-4 text-right font-mono font-semibold text-xs text-slate-200">
        {entry.craftCost.toLocaleString()} K
      </td>

      <td className="py-3 px-4 text-right font-mono">
        <div className="inline-flex items-center justify-end gap-1.5">
          <input
            type="number"
            value={
              priceDraft !== undefined
                ? priceDraft
                : entry.rawSalePrice > 0
                ? entry.rawSalePrice
                : ""
            }
            onChange={(e) => onPriceDraftChange(item.id, e.target.value)}
            onBlur={handleCommitPrice}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleCommitPrice();
              }
            }}
            placeholder="0"
            className="w-28 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-right font-mono text-xs font-semibold text-amber-400 focus:border-amber-500 focus:outline-none"
          />
          {isSaved && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
        </div>
        <div className="flex items-center justify-end gap-1.5 mt-1 flex-wrap text-xs">
          {entry.salePrice > 0 ? (
            <span
              className={
                entry.saleNetProfit >= 0
                  ? "text-emerald-400 font-semibold"
                  : "text-rose-400 font-semibold"
              }
            >
              {entry.saleNetProfit >= 0 ? "+" : ""}
              {entry.saleNetProfit.toLocaleString()} K
            </span>
          ) : (
            <span className="text-slate-500 font-mono text-[11px]">Sin precio</span>
          )}
          <PriceFreshnessBadge updatedAt={priceUpdatedAt} compact />
        </div>

        {(entry.isOutlierPrice || entry.paybackHours !== null) && (
          <div className="flex items-center justify-end gap-1.5 mt-0.5 flex-wrap text-[10px] font-mono text-slate-400">
            {entry.isOutlierPrice && (
              <span
                className="text-amber-400"
                title={`Precio en HDV: ${entry.rawSalePrice.toLocaleString()} K. Mediana de referencia: ${entry.referenceMedian?.toLocaleString()} K.`}
              >
                {filterOutliers
                  ? "Mediana protegida"
                  : `+${Math.round((entry.outlierRatio - 1) * 100)}% s/mediana`}
              </span>
            )}
            {entry.paybackHours !== null && entry.saleNetProfit > 0 && (
              <span>
                {entry.paybackHours < 48
                  ? `~${entry.paybackHours}h retorno`
                  : `~${Math.round(entry.paybackDays!)}d retorno`}
              </span>
            )}
          </div>
        )}
      </td>

      <td className="py-3 px-4 text-right font-mono text-xs">
        {entry.canCrush ? (
          <>
            <span className="text-slate-200 font-semibold block">
              {entry.runicEstimatedValue.toLocaleString()} K
            </span>
            <span
              className={
                entry.crushNetProfit >= 0
                  ? "text-emerald-400 font-medium"
                  : "text-rose-400 font-medium"
              }
            >
              {entry.crushNetProfit >= 0 ? "+" : ""}
              {entry.crushNetProfit.toLocaleString()} K
            </span>
          </>
        ) : (
          <span className="text-slate-500 text-[11px]">—</span>
        )}
      </td>

      <td className="py-3 px-4 text-center font-mono">
        <div
          className={`font-bold text-sm ${
            entry.bestNetProfit > 0 ? "text-emerald-400" : "text-rose-400"
          }`}
        >
          {entry.bestNetProfit > 0 ? "+" : ""}
          {entry.bestNetProfit.toLocaleString()} K
        </div>
        {entry.bestStrategy !== "none" && (
          <span className="inline-block text-[11px] text-slate-400 mt-0.5">
            {entry.bestStrategy === "hdv" ? "Venta HDV" : "Rotura"} (
            {entry.bestRoiPercent > 0 ? "+" : ""}
            {entry.bestRoiPercent.toFixed(0)}%)
          </span>
        )}
      </td>

      <td className="py-3 px-4 text-center">
        <div className="flex items-center justify-center gap-1.5">
          <button
            onClick={() => onSelectRecipeForCalculator(item)}
            className="dofus-btn-subtle"
            title="Abrir en Recetas"
          >
            Receta
          </button>

          {entry.canCrush && onSelectForCrushing && (
            <button
              onClick={() => onSelectForCrushing(item)}
              className="dofus-btn-action"
              title="Simular rotura de runas"
            >
              Runas
            </button>
          )}

          <button
            onClick={() => onAddToCart(item)}
            className="dofus-btn-subtle p-1.5"
            title="Añadir ingredientes a lista de compras"
          >
            {isAddedCart ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <ShoppingCart className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </td>
    </tr>
  );
};
