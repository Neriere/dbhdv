import React from 'react';
import { Hammer, CheckCircle2, Check, Tag } from 'lucide-react';
import {
  getItemIconUrl,
  getItemFallbackIconUrl,
} from '../../services/dofusDbService';
import { SafeImage } from '../SafeImage';
import { formatKamas } from '../../utils/kamaFormatters';
import { ProcessedDofusbookItem } from './types';

interface DofusbookIngredientBreakdownRowProps {
  item: ProcessedDofusbookItem;
  isOwned: boolean;
  editingPriceItemId: number | null;
  setEditingPriceItemId: (id: number | null) => void;
  tempPriceInput: string;
  setTempPriceInput: (val: string) => void;
  obtainedMaterialIds: Record<number, boolean>;
  onToggleMaterialObtained: (itemId: number) => void;
  onSavePrice: (itemId: number, price: number) => void;
}

export const DofusbookIngredientBreakdownRow: React.FC<DofusbookIngredientBreakdownRowProps> = ({
  item: it,
  isOwned,
  editingPriceItemId,
  setEditingPriceItemId,
  tempPriceInput,
  setTempPriceInput,
  obtainedMaterialIds,
  onToggleMaterialObtained,
  onSavePrice,
}) => (
  <tr className="bg-slate-950/60 border-b border-slate-800/80">
    <td colSpan={7} className="py-3 px-4 sm:px-6">
      <div className="space-y-2">
        <div className="text-xs font-bold text-amber-400 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Hammer className="w-3.5 h-3.5" />
            <span>Materiales para {it.item?.name?.es || it.rawName}:</span>
          </div>
          {isOwned && (
            <span className="text-[11px] text-emerald-400 font-semibold">
              Objeto obtenido (no se requieren estos materiales)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {it.ingredientsBreakdown.map((ing) => {
            const isEditingThisIng = editingPriceItemId === ing.id;
            const isIngObtained = !!obtainedMaterialIds[ing.id];

            return (
              <div
                key={ing.id}
                className={`p-2 flex items-center justify-between gap-2 transition-colors border ${
                  isIngObtained
                    ? 'bg-emerald-950/30 border-emerald-500/30 hover:border-emerald-500/50'
                    : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-slate-950 border border-slate-800 p-0.5 flex items-center justify-center shrink-0">
                    <SafeImage
                      src={getItemIconUrl({ id: ing.id, iconId: ing.iconId })}
                      fallbackSrc={getItemFallbackIconUrl({ id: ing.id, iconId: ing.iconId })}
                      alt={ing.name}
                      className="w-6 h-6 object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-200 text-xs truncate flex items-center gap-1">
                      <span className="truncate">{ing.name}</span>
                      {isIngObtained && (
                        <span className="text-[9px] text-emerald-400 font-bold px-1 rounded bg-emerald-500/20 shrink-0">
                          Obtenido
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Cant: <strong className="text-amber-300 font-mono">x{ing.quantity}</strong>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleMaterialObtained(ing.id)}
                    className={`p-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors border ${
                      isIngObtained
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                        : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-emerald-500/20 hover:text-emerald-300 hover:border-emerald-500/30'
                    }`}
                    title={
                      isIngObtained
                        ? 'Material marcado como obtenido (Clic para desmarcar)'
                        : 'Marcar recurso como ya obtenido'
                    }
                  >
                    <CheckCircle2 className="w-3 h-3" />
                  </button>

                  <div className="text-right font-mono">
                    {isEditingThisIng ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={tempPriceInput}
                          onChange={(e) => setTempPriceInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onSavePrice(ing.id, Number(tempPriceInput) || 0);
                            } else if (e.key === 'Escape') {
                              setEditingPriceItemId(null);
                            }
                          }}
                          autoFocus
                          placeholder="Precio u."
                          className="w-16 px-1 py-0.5 bg-slate-950 border border-amber-500 text-right text-[11px] rounded text-amber-300 font-mono outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => onSavePrice(ing.id, Number(tempPriceInput) || 0)}
                          className="p-1 bg-amber-500 text-slate-950 rounded hover:bg-amber-400 cursor-pointer"
                          title="Guardar precio"
                        >
                          <Check className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPriceItemId(ing.id);
                          setTempPriceInput(String(ing.unitPrice || ''));
                        }}
                        className="group/ingprice text-right block cursor-pointer"
                        title="Haz clic para editar el precio de este recurso"
                      >
                        <div
                          className={`text-xs font-bold ${
                            isIngObtained
                              ? 'text-emerald-400/90 line-through group-hover/ingprice:text-emerald-300'
                              : 'text-slate-300 group-hover/ingprice:text-amber-300'
                          }`}
                        >
                          {ing.totalPrice > 0 ? formatKamas(ing.totalPrice) : '-'}
                        </div>
                        <div className="text-[10px] text-slate-500 group-hover/ingprice:text-amber-400 flex items-center justify-end gap-0.5">
                          <span>{ing.unitPrice > 0 ? `${formatKamas(ing.unitPrice)} u.` : 'Sin precio'}</span>
                          <Tag className="w-2 h-2 opacity-0 group-hover/ingprice:opacity-100" />
                        </div>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </td>
  </tr>
);
