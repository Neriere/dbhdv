import React from "react";
import { Plus, Copy, Check, Trash2 } from "lucide-react";
import { P3rSectionHeader } from "../layout/P3rSectionHeader";
import { playP3rSfx } from "../../utils/p3rSfx";

interface ShoppingListHeaderProps {
  itemsCount: number;
  onOpenSearch: () => void;
  onCopyChatFormat: () => void;
  copied: boolean;
  onClearList: () => void;
}

export const ShoppingListHeader: React.FC<ShoppingListHeaderProps> = ({
  itemsCount,
  onOpenSearch,
  onCopyChatFormat,
  copied,
  onClearList,
}) => {
  return (
    <P3rSectionHeader
      index="03.2"
      category="INVENTARIO"
      title="LISTA DE COMPRAS"
      subtitle="Desglose de materiales, subfabricación rentable y descuento de banco"
      rightSlot={
        <>
          <div className="p3r-stat-pill">
            <span className="p3r-stat-pill-label">Recetas</span>
            <span className="p3r-stat-pill-value">{itemsCount}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              playP3rSfx('open');
              onOpenSearch();
            }}
            className="p3r-cmd-btn gap-1.5 px-3.5 py-2"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Añadir Receta</span>
          </button>

          {itemsCount > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  playP3rSfx('switch');
                  onCopyChatFormat();
                }}
                className="dofus-btn-subtle flex items-center gap-1.5 px-3 py-2"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? "Copiado" : "Copiar Lista"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playP3rSfx('close');
                  onClearList();
                }}
                className="dofus-btn-subtle flex items-center justify-center p-2 text-rose-400"
                title="Vaciar lista"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </>
      }
    />
  );
};
