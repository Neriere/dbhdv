import React from 'react';
import {
  Briefcase,
  SlidersHorizontal,
  Check,
  ShoppingCart,
} from 'lucide-react';
import { P3rSectionHeader } from '../layout/P3rSectionHeader';
import { playP3rSfx } from '../../utils/p3rSfx';

interface DailyPlannerHeaderProps {
  plannedCraftsCount: number;
  onOpenJobsModal: () => void;
  onAddAllToShoppingList: () => void;
  addedAllNotice: boolean;
}

export const DailyPlannerHeader: React.FC<DailyPlannerHeaderProps> = ({
  plannedCraftsCount,
  onOpenJobsModal,
  onAddAllToShoppingList,
  addedAllNotice,
}) => {
  return (
    <>
      <P3rSectionHeader
        index="01.4"
        category="OFICIOS Y FORJAMAGIA"
        title="PLAN DE PRODUCCIÓN"
        subtitle="Asignación de presupuesto, rotación de mercadillo y seguimiento de lotes"
        rightSlot={
          <>
            <button
              type="button"
              onClick={() => {
                playP3rSfx('open');
                onOpenJobsModal();
              }}
              className="dofus-btn-subtle flex items-center gap-1.5 px-3 py-2"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
              <span>Mis Oficios</span>
            </button>

            {plannedCraftsCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  playP3rSfx('switch');
                  onAddAllToShoppingList();
                }}
                className="p3r-cmd-btn gap-1.5 px-3.5 py-2"
              >
                {addedAllNotice ? <Check className="w-4 h-4" /> : <ShoppingCart className="w-4 h-4" />}
                <span>{addedAllNotice ? 'Añadido a Compras' : 'Añadir a Compras'}</span>
              </button>
            )}
          </>
        }
      />

      <div className="p3r-command-bar flex flex-wrap items-center justify-between gap-3">
        <div className="p3r-seg-group">
          <div className="p3r-seg-btn active flex items-center gap-1.5">
            <Briefcase className="w-3.5 h-3.5" />
            <span>Plan de Producción ({plannedCraftsCount})</span>
          </div>
        </div>
      </div>
    </>
  );
};
