import React from 'react';
import {
  Sliders,
  Layers,
  Crosshair,
  Tag,
} from 'lucide-react';
import { PriceProfile } from '../../types';
import { CraftableItem } from '../../services/dofusDbService';
import { DOFUS_BASE_RUNES } from '../../data/dofusRuneWeights';
import { CrushingViewMode } from './types';
import { P3rSectionHeader } from '../layout/P3rSectionHeader';
import { playP3rSfx } from '../../utils/p3rSfx';

interface CrushingHeaderProps {
  crushableItemsCount: number;
  activeProfile?: PriceProfile;
  onOpenDofocusModal: () => void;
  viewMode: CrushingViewMode;
  setViewMode: (mode: CrushingViewMode) => void;
  selectedItem: CraftableItem | null;
}

export const CrushingHeader: React.FC<CrushingHeaderProps> = ({
  crushableItemsCount,
  activeProfile,
  onOpenDofocusModal,
  viewMode,
  setViewMode,
  selectedItem,
}) => {
  return (
    <div className="space-y-3">
      <P3rSectionHeader
        index="01.2"
        category="OFICIOS Y FORJAMAGIA"
        title="RUNAS Y ROTURA"
        subtitle="Forjamagia, coeficientes de rotura y rentabilidad de runas"
        rightSlot={
          <>
            <div className="p3r-stat-pill">
              <span className="p3r-stat-pill-label">Objetos</span>
              <span className="p3r-stat-pill-value">{crushableItemsCount}</span>
            </div>

            <button
              type="button"
              onClick={() => {
                playP3rSfx('open');
                onOpenDofocusModal();
              }}
              className="dofus-btn-subtle flex items-center gap-2 px-3 py-2"
              title={`Gestor de Coeficientes de Rotura (${activeProfile?.name || 'Servidor Activo'})`}
            >
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              <span>Coeficientes</span>
              <span className="px-1.5 py-0.5 bg-slate-950 border border-slate-700 text-amber-300 text-[10px] font-mono font-bold">
                {activeProfile?.name || 'Servidor'}
              </span>
            </button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="p3r-seg-group">
          <button
            type="button"
            onClick={() => {
              playP3rSfx('switch');
              setViewMode('catalog');
            }}
            className={`p3r-seg-btn flex items-center gap-1.5${viewMode === 'catalog' ? ' active' : ''}`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Catálogo</span>
          </button>

          {selectedItem && (
            <button
              type="button"
              onClick={() => {
                playP3rSfx('switch');
                setViewMode('detail');
              }}
              className={`p3r-seg-btn flex items-center gap-1.5${viewMode === 'detail' ? ' active' : ''}`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>Simulador</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              playP3rSfx('switch');
              setViewMode('rune_prices');
            }}
            className={`p3r-seg-btn flex items-center gap-1.5${viewMode === 'rune_prices' ? ' active' : ''}`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Precios de Runas ({DOFUS_BASE_RUNES.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
};
