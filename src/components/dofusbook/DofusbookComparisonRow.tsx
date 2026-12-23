import React from 'react';
import {
  Shield, Check, ChevronUp, ChevronDown, Tag, CheckCircle2, Trash2, Hammer,
  ShoppingCart, Wrench, Zap, RotateCcw,
} from 'lucide-react';
import { DofusItem } from '../../types';
import { getItemIconUrl, getItemFallbackIconUrl } from '../../services/dofusDbService';
import { SafeImage } from '../SafeImage';
import { formatKamas } from '../../utils/kamaFormatters';
import { ProcessedDofusbookItem } from './types';
import { DofusbookIngredientBreakdownRow } from './DofusbookIngredientBreakdownRow';

interface DofusbookComparisonRowProps {
  item: ProcessedDofusbookItem;
  itemKey: string;
  isExpanded: boolean;
  editingPriceItemId: number | null;
  setEditingPriceItemId: (id: number | null) => void;
  tempPriceInput: string;
  setTempPriceInput: (val: string) => void;
  obtainedMaterialIds: Record<number, boolean>;
  onToggleItemExpand: (key: string) => void;
  onToggleMaterialObtained: (itemId: number) => void;
  onToggleItemOwned: (key: string) => void;
  onToggleItemRemoved: (key: string) => void;
  onRestoreItem: (key: string) => void;
  onSavePrice: (itemId: number, price: number) => void;
  onSelectRecipeForCalculator?: (item: DofusItem) => void;
  onSelectForCrushing?: (item: DofusItem) => void;
}

export const DofusbookComparisonRow: React.FC<DofusbookComparisonRowProps> = ({
  item: it,
  itemKey,
  isExpanded,
  editingPriceItemId,
  setEditingPriceItemId,
  tempPriceInput,
  setTempPriceInput,
  obtainedMaterialIds,
  onToggleItemExpand,
  onToggleMaterialObtained,
  onToggleItemOwned,
  onToggleItemRemoved,
  onRestoreItem,
  onSavePrice,
  onSelectRecipeForCalculator,
  onSelectForCrushing,
}) => {
  const isEditingPrice = editingPriceItemId === it.id;
  const isOwned = it.isOwned;
  const isRemoved = it.isRemoved;

  return (
    <React.Fragment>
      <tr
        className={`transition-colors group ${
          isOwned
            ? 'bg-emerald-950/20 border-l-4 border-l-emerald-500 hover:bg-emerald-950/30'
            : isRemoved
              ? 'bg-rose-950/10 border-l-4 border-l-rose-500/50 opacity-60 hover:bg-rose-950/20'
              : 'hover:bg-slate-800/40'
        }`}
      >
        <td className="py-3 px-3 sm:px-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-slate-950 border border-slate-800 p-1 flex items-center justify-center shrink-0 shadow-inner relative">
              {it.item ? (
                <SafeImage
                  src={getItemIconUrl(it.item)}
                  fallbackSrc={getItemFallbackIconUrl(it.item)}
                  alt={it.item.name?.es || it.rawName}
                  className="w-8 h-8 object-contain"
                />
              ) : (
                <Shield className="w-4 h-4 text-slate-500" />
              )}
              {isOwned && (
                <div className="absolute -top-1 -right-1 bg-emerald-500 text-slate-950 rounded-full p-0.5 shadow">
                  <Check className="w-3 h-3 stroke-[3]" />
                </div>
              )}
            </div>
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700/60">
                  {it.slotName}
                </span>
                {it.isDofus && (
                  <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    DOFUS
                  </span>
                )}
                {it.isTrophy && (
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30">
                    TROFEO
                  </span>
                )}
              </div>
              <div
                className={`font-bold text-xs sm:text-sm transition-colors ${
                  isOwned
                    ? 'text-emerald-300'
                    : isRemoved
                      ? 'text-slate-400 line-through'
                      : 'text-white group-hover:text-amber-300'
                }`}
              >
                {it.item?.name?.es || it.rawName}
              </div>
              {it.item?.name?.fr && it.item.name.fr !== it.item.name.es && (
                <div className="text-[11px] text-slate-500 font-normal truncate">
                  FR: {it.item.name.fr}
                </div>
              )}
            </div>
          </div>
        </td>

        <td className="py-3 px-3 text-center">
          <div className="font-bold text-slate-200">{it.item?.level ? `Nv. ${it.item.level}` : '-'}</div>
          <div className="text-[11px] text-slate-400 truncate max-w-[110px] mx-auto">
            {it.item?.type?.name?.es || '-'}
          </div>
        </td>

        <td className="py-3 px-3 text-right font-mono">
          {isOwned ? (
            <div className="space-y-0.5">
              <span className="text-slate-500 line-through text-xs block">{formatKamas(it.craftCost)}</span>
              <span className="text-emerald-400 text-[11px] font-bold">0 K (Obtenido)</span>
            </div>
          ) : isRemoved ? (
            <span className="text-slate-600 text-xs italic">Descartado</span>
          ) : it.isCraftable && it.craftCost > 0 ? (
            <div className="space-y-0.5">
              <div className="font-black text-amber-300">{formatKamas(it.craftCost)}</div>
              <button
                type="button"
                onClick={() => onToggleItemExpand(itemKey)}
                className="text-[11px] text-slate-400 hover:text-amber-400 flex items-center gap-0.5 ml-auto font-sans font-semibold cursor-pointer"
              >
                <span>{it.ingredientsBreakdown.length} mats</span>
                {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>
          ) : it.isCraftable ? (
            <span className="text-slate-500 text-xs italic">Faltan precios</span>
          ) : (
            <span className="text-slate-600 text-xs">Sin receta</span>
          )}
        </td>

        <td className="py-3 px-3 text-right font-mono">
          {isOwned ? (
            <div className="space-y-0.5">
              <span className="text-slate-500 line-through text-xs block">{formatKamas(it.marketPrice)}</span>
              <span className="text-emerald-400 text-[11px] font-bold">0 K (Obtenido)</span>
            </div>
          ) : isRemoved ? (
            <span className="text-slate-600 text-xs italic">Descartado</span>
          ) : isEditingPrice ? (
            <div className="flex items-center justify-end gap-1">
              <input
                type="number"
                value={tempPriceInput}
                onChange={(e) => setTempPriceInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onSavePrice(it.id, Number(tempPriceInput) || 0);
                  else if (e.key === 'Escape') setEditingPriceItemId(null);
                }}
                autoFocus
                className="w-24 px-1.5 py-0.5 bg-slate-950 border border-amber-500 text-right text-xs rounded text-amber-300 font-mono outline-none"
              />
              <button
                onClick={() => onSavePrice(it.id, Number(tempPriceInput) || 0)}
                className="p-1 bg-amber-500 text-slate-950 rounded hover:bg-amber-400 cursor-pointer"
              >
                <Check className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <div
              onClick={() => {
                if (it.id > 0) {
                  setEditingPriceItemId(it.id);
                  setTempPriceInput(String(it.marketPrice || ''));
                }
              }}
              className="group/price cursor-pointer"
              title="Haz clic para modificar el precio de mercado"
            >
              {it.marketPrice > 0 ? (
                <div className="font-bold text-slate-200 group-hover/price:text-amber-400 transition-colors flex items-center justify-end gap-1">
                  <span>{formatKamas(it.marketPrice)}</span>
                  <Tag className="w-2.5 h-2.5 opacity-0 group-hover/price:opacity-100 text-slate-500" />
                </div>
              ) : (
                <span className="text-slate-500 text-xs italic group-hover/price:text-amber-400">+ Añadir precio</span>
              )}
            </div>
          )}
        </td>

        <td className="py-3 px-3 text-center">
          {isOwned ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-xs shadow-sm">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              YA OBTENIDO
            </span>
          ) : isRemoved ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 font-bold text-xs">
              <Trash2 className="w-3 h-3 text-rose-400" />
              DESCARTADO
            </span>
          ) : it.cheaperOption === 'craft' ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-black text-xs">
              <Hammer className="w-3 h-3" />
              Craftear
            </span>
          ) : it.cheaperOption === 'buy' ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 font-black text-xs">
              <ShoppingCart className="w-3 h-3" />
              Comprar HDV
            </span>
          ) : it.cheaperOption === 'equal' ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-bold text-xs">
              Mismo precio
            </span>
          ) : it.cheaperOption === 'dofus_excluded' ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 text-amber-300/80 font-semibold text-xs">
              Dofus (Excluido)
            </span>
          ) : (
            <span className="text-slate-500 text-xs">Comprar</span>
          )}
        </td>

        <td className="py-3 px-3 text-center font-mono">
          {isOwned || isRemoved ? (
            <span className="text-slate-600 text-xs">-</span>
          ) : it.savings > 0 ? (
            <span className="text-emerald-400 font-black text-xs">+{formatKamas(it.savings)}</span>
          ) : (
            <span className="text-slate-600 text-xs">-</span>
          )}
        </td>

        <td className="py-3 px-3 text-center">
          <div className="flex items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleItemOwned(itemKey)}
              className={`p-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                isOwned
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 shadow-sm shadow-emerald-500/20'
                  : 'bg-slate-800 text-slate-300 hover:bg-emerald-500/20 hover:text-emerald-300 hover:border-emerald-500/30 border border-slate-700'
              }`}
              title={isOwned ? 'Marcar como pendiente' : 'Marcar como ya obtenido'}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline text-[11px]">{isOwned ? 'Obtenido' : 'Tengo'}</span>
            </button>

            {isRemoved ? (
              <button
                type="button"
                onClick={() => onRestoreItem(itemKey)}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition-colors border border-slate-700 cursor-pointer flex items-center gap-1 text-[11px]"
                title="Restaurar objeto"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden xl:inline">Restaurar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleItemRemoved(itemKey)}
                className="p-1.5 bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 rounded-lg transition-colors border border-slate-700 cursor-pointer"
                title="Descartar objeto"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}

            {it.item && onSelectRecipeForCalculator && it.isCraftable && !isRemoved && (
              <button
                type="button"
                onClick={() => onSelectRecipeForCalculator(it.item!)}
                className="p-1.5 bg-slate-800 hover:bg-amber-500/20 text-slate-300 hover:text-amber-400 rounded-lg transition-colors border border-slate-700 cursor-pointer"
                title="Abrir en Recetas"
              >
                <Wrench className="w-3.5 h-3.5" />
              </button>
            )}

            {it.item && onSelectForCrushing && !isRemoved && (
              <button
                type="button"
                onClick={() => onSelectForCrushing(it.item!)}
                className="p-1.5 bg-slate-800 hover:bg-sky-500/20 text-slate-300 hover:text-sky-400 rounded-lg transition-colors border border-slate-700 cursor-pointer"
                title="Abrir en Runas y Rotura"
              >
                <Zap className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </td>
      </tr>

      {isExpanded && it.ingredientsBreakdown.length > 0 && !isRemoved && (
        <DofusbookIngredientBreakdownRow
          item={it}
          isOwned={isOwned}
          editingPriceItemId={editingPriceItemId}
          setEditingPriceItemId={setEditingPriceItemId}
          tempPriceInput={tempPriceInput}
          setTempPriceInput={setTempPriceInput}
          obtainedMaterialIds={obtainedMaterialIds}
          onToggleMaterialObtained={onToggleMaterialObtained}
          onSavePrice={onSavePrice}
        />
      )}
    </React.Fragment>
  );
};
