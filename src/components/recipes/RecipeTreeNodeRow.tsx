import React, { useState, useEffect } from "react";
import { ChevronRight, ChevronDown, CornerDownRight, GitBranch, History, Copy } from "lucide-react";
import { DofusItem, MarketPriceMap, RecipeTreeNode } from "../../types";
import {
  calculateTreeCraftCost,
  getItemFallbackIconUrl,
  getItemIconUrl,
  getItemName,
} from "../../services/dofusDbService";
import { useLivePriceFlash } from "../../hooks/useLivePriceFlash";
import { copyItemNameToClipboard } from "../../utils/clipboardUtils";
import { PriceFreshnessBadge } from "../common/PriceFreshnessBadge";
import { SafeImage } from "../SafeImage";

export { HorizontalIngredientCard } from "./HorizontalIngredientCard";
export type { HorizontalIngredientCardProps } from "./HorizontalIngredientCard";

export interface SubIngredientRowProps {
  sub: RecipeTreeNode;
  level?: number;
  parentName?: string;
  marketPrices: MarketPriceMap;
  priceUpdatedAt?: Record<number, number>;
  onPriceChange: (itemId: number, newPrice: number) => void;
  onOpenHistory?: (item: DofusItem) => void;
  forceExpandTrigger?: number;
  forceExpandValue?: boolean;
}

export const SubIngredientRow: React.FC<SubIngredientRowProps> = ({
  sub,
  level = 1,
  parentName,
  marketPrices,
  priceUpdatedAt = {},
  onPriceChange,
  onOpenHistory,
  forceExpandTrigger = 0,
  forceExpandValue = false,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const currentPrice = marketPrices[sub.itemId] || sub.marketPrice || 0;
  const [draftPrice, setDraftPrice] = useState<string | null>(null);
  const { flashClass: subFlashClass } = useLivePriceFlash(sub.itemId);

  useEffect(() => {
    if (forceExpandTrigger > 0) {
      setIsExpanded(forceExpandValue);
    }
  }, [forceExpandTrigger, forceExpandValue]);

  const displayPrice =
    draftPrice !== null ? draftPrice : currentPrice > 0 ? currentPrice : "";
  const subTotal = currentPrice * sub.quantity;
  const hasSubSubCraft =
    sub.isCraftable && sub.subIngredients && sub.subIngredients.length > 0;

  const subCraftCost = hasSubSubCraft
    ? calculateTreeCraftCost(sub, "full_subcraft", marketPrices)
    : subTotal;
  const directBuyCost = subTotal;
  const isSubCraftCheaper =
    hasSubSubCraft && currentPrice > 0 && subCraftCost < directBuyCost;
  const subSavings =
    hasSubSubCraft && currentPrice > 0 ? Math.abs(directBuyCost - subCraftCost) : 0;

  const subName = getItemName(sub.item);

  const levelThemes = [
    {
      bg: "bg-slate-900/95",
      border: "border-amber-500/40 hover:border-amber-500/60",
      accent: "text-amber-400",
      badgeBg: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    },
    {
      bg: "bg-slate-950/95",
      border: "border-indigo-500/40 hover:border-indigo-500/60",
      accent: "text-indigo-400",
      badgeBg: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    },
    {
      bg: "bg-slate-950/95",
      border: "border-sky-500/40 hover:border-sky-500/60",
      accent: "text-sky-400",
      badgeBg: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    },
  ];
  const theme = levelThemes[Math.min(level - 1, levelThemes.length - 1)];

  return (
    <div
      className={`p-3.5 space-y-2.5 shadow-lg transition-all border ${theme.bg} ${theme.border} ${subFlashClass}`}
    >
      {parentName && (
        <div className="flex items-center gap-1 text-[11px] text-slate-400 font-medium">
          <CornerDownRight className={`w-3 h-3 ${theme.accent}`} />
          <span>Ingrediente para fabricar</span>
          <strong className="text-slate-200">{parentName}</strong>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <SafeImage
            src={getItemIconUrl(sub.itemId)}
            fallbackSrc={getItemFallbackIconUrl(sub.item || { id: sub.itemId })}
            alt={subName}
            className="w-8 h-8 rounded-lg object-contain bg-slate-950 p-0.5 border border-slate-700 shrink-0"
          />

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-white text-xs block truncate">
                {subName}
              </span>
              <button
                type="button"
                onClick={() => copyItemNameToClipboard(subName)}
                className="p-1 rounded hover:bg-amber-500/20 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer shrink-0"
                title="Copiar nombre para buscar en Dofus (Ctrl+V)"
              >
                <Copy className="w-2.5 h-2.5" />
              </button>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              {hasSubSubCraft ? (
                <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded border ${theme.badgeBg}`}>
                  Sub-crafteo ({sub.subIngredients?.length})
                </span>
              ) : (
                <span className="px-1.5 py-0.5 text-[9px] font-semibold rounded bg-slate-800 text-slate-400 border border-slate-700">
                  Recurso base
                </span>
              )}
            </div>
          </div>
        </div>

        <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold font-mono text-xs shrink-0">
          x{sub.quantity}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
          <span>Precio unitario:</span>
          <PriceFreshnessBadge updatedAt={priceUpdatedAt[sub.itemId]} compact />
          {onOpenHistory && (
            <button
              type="button"
              onClick={() => onOpenHistory(sub.item)}
              className="p-1 rounded bg-slate-900 hover:bg-amber-500/20 text-slate-400 hover:text-amber-300 border border-slate-700 transition-colors cursor-pointer"
              title="Ver historial de precios"
            >
              <History className="w-3 h-3" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          <input
            type="number"
            value={displayPrice}
            onChange={(e) => setDraftPrice(e.target.value)}
            onBlur={() => {
              if (draftPrice !== null) {
                const num = Number(draftPrice);
                if (!Number.isNaN(num) && num >= 0) {
                  onPriceChange(sub.itemId, num);
                }
                setDraftPrice(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                if (draftPrice !== null) {
                  const num = Number(draftPrice);
                  if (!Number.isNaN(num) && num >= 0) {
                    onPriceChange(sub.itemId, num);
                  }
                  setDraftPrice(null);
                }
                (e.target as HTMLInputElement).blur();
              }
            }}
            placeholder="0"
            className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-right text-amber-300 font-mono font-bold text-xs focus:outline-none focus:border-amber-400"
          />
          <span className="text-[10px] text-slate-500 font-mono">K</span>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs font-mono pt-1">
        <span className="text-slate-400">Total ({sub.quantity}x):</span>
        <span className="text-emerald-400 font-bold">
          {(isSubCraftCheaper ? subCraftCost : directBuyCost).toLocaleString()} K
        </span>
      </div>

      {hasSubSubCraft && (
        <div className="pt-1.5 space-y-2">
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="w-full py-1.5 px-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-bold flex items-center justify-between hover:bg-slate-900 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5 text-slate-300">
              <GitBranch className="w-3 h-3 text-amber-400" />
              <span>
                {isExpanded
                  ? `Plegar sub-crafteo`
                  : `Desplegar sub-crafteo (${sub.subIngredients?.length})`}
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              {currentPrice > 0 && isSubCraftCheaper && !isExpanded && (
                <span className="text-[10px] text-emerald-300 font-bold font-mono">
                  Ahorras {subSavings.toLocaleString()} K
                </span>
              )}
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
            </div>
          </button>

          {isExpanded && sub.subIngredients && (
            <div className="space-y-2 pl-2 border-l-2 border-amber-500/40 ml-1 pt-1">
              {sub.subIngredients.map((nestedSub) => (
                <SubIngredientRow
                  key={nestedSub.itemId}
                  sub={nestedSub}
                  level={level + 1}
                  parentName={subName}
                  marketPrices={marketPrices}
                  priceUpdatedAt={priceUpdatedAt}
                  onPriceChange={onPriceChange}
                  onOpenHistory={onOpenHistory}
                  forceExpandTrigger={forceExpandTrigger}
                  forceExpandValue={forceExpandValue}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
