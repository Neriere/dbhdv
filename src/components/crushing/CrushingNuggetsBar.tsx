import React, { useMemo } from "react";
import { getAllLocalItems, getStoredRecipes } from "../../services/dofusDbService";
import {
  calculateItemRecyclingNuggets,
  PEPITA_ITEM_ID,
} from "../../services/recyclingNuggetsService";
import { KamaDisplay } from "../common/KamaDisplay";
import type { DofusItem } from "../../types";

interface CrushingNuggetsBarProps {
  selectedItem: DofusItem;
  marketPrices: Record<number, number>;
  craftCost: number;
  bestRuneNetValue: number;
}

export const CrushingNuggetsBar: React.FC<CrushingNuggetsBarProps> = ({
  selectedItem,
  marketPrices,
  craftCost,
  bestRuneNetValue,
}) => {
  const analysis = useMemo(() => {
    const recipes = getStoredRecipes();
    const items = getAllLocalItems();
    const itemsById = new Map<number, DofusItem>();
    for (const it of items) {
      itemsById.set(it.id, it);
    }
    if (selectedItem && !itemsById.has(selectedItem.id)) {
      itemsById.set(selectedItem.id, selectedItem);
    }
    return calculateItemRecyclingNuggets(selectedItem, recipes, itemsById, marketPrices);
  }, [selectedItem, marketPrices]);

  if (analysis.baseNuggets <= 0) {
    return null;
  }

  let verdictLabel = "Solo referencia";
  let verdictClass = "border-slate-700 text-slate-300 bg-slate-950";
  if (analysis.pepitaPrice > 0) {
    const nuggetsNet100 = analysis.value100Pct - craftCost;
    if (nuggetsNet100 > bestRuneNetValue) {
      verdictLabel = "Pepitas 100% mejor";
      verdictClass = "border-emerald-500/60 text-emerald-300 bg-slate-950";
    } else if (bestRuneNetValue >= nuggetsNet100) {
      verdictLabel = "Runas mejor";
      verdictClass = "border-sky-500/60 text-sky-300 bg-slate-950";
    }
  }

  return (
    <div className="bg-slate-900 border border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
        <span className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
          Reciclaje a Pepitas
        </span>
        <span className="text-slate-200">
          Base 100%: <strong>{analysis.nuggets100Pct.toFixed(2)}</strong> u
        </span>
        {analysis.pepitaPrice > 0 ? (
          <>
            <span className="text-slate-400">
              50%: <KamaDisplay amount={analysis.value50Pct} className="text-slate-200 font-bold" />
            </span>
            <span className="text-slate-400">
              100%: <KamaDisplay amount={analysis.value100Pct} className="text-amber-300 font-bold" />
            </span>
            <span className="text-slate-400">
              150%: <KamaDisplay amount={analysis.value150Pct} className="text-emerald-300 font-bold" />
            </span>
          </>
        ) : (
          <span className="text-slate-400">
            Precio de Pepita (#{PEPITA_ITEM_ID}) sin registrar
          </span>
        )}
      </div>

      <span className={`px-2 py-0.5 border text-[10px] font-mono uppercase font-bold ${verdictClass}`}>
        {verdictLabel}
      </span>
    </div>
  );
};
