import React from 'react';
import {
  Briefcase,
  SlidersHorizontal,
  Check,
  ShoppingCart,
  TrendingUp,
  Store,
} from 'lucide-react';
import { P3rSectionHeader } from '../layout/P3rSectionHeader';
import { playP3rSfx } from '../../utils/p3rSfx';

interface DailyPlannerHeaderProps {
  plannedCraftsCount: number;
  onOpenJobsModal: () => void;
  onAddAllToShoppingList: () => void;
  addedAllNotice: boolean;
  plannerMainTab: 'craft_planner' | 'sales_analytics';
  setPlannerMainTab: (tab: 'craft_planner' | 'sales_analytics') => void;
  soldStatsCount: number;
  activeTotalLots: number;
}

export const DailyPlannerHeader: React.FC<DailyPlannerHeaderProps> = ({
  plannedCraftsCount,
  onOpenJobsModal,
  onAddAllToShoppingList,
  addedAllNotice,
  plannerMainTab,
  setPlannerMainTab,
  soldStatsCount,
  activeTotalLots,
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
          <button
            type="button"
            onClick={() => {
              playP3rSfx('switch');
              setPlannerMainTab('craft_planner');
            }}
            className={`p3r-seg-btn flex items-center gap-1.5${plannerMainTab === 'craft_planner' ? ' active' : ''}`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Plan de Producción ({plannedCraftsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playP3rSfx('switch');
              setPlannerMainTab('sales_analytics');
            }}
            className={`p3r-seg-btn flex items-center gap-1.5${plannerMainTab === 'sales_analytics' ? ' active' : ''}`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Historial y Ventas HDV</span>
            {(soldStatsCount > 0 || activeTotalLots > 0) && (
              <span className="px-1.5 py-0.5 bg-slate-900 text-amber-300 text-[10px] font-mono font-bold border border-slate-700">
                {activeTotalLots > 0 ? `${activeTotalLots} en HDV` : `${soldStatsCount} vendidos`}
              </span>
            )}
          </button>
        </div>

        {plannerMainTab === 'craft_planner' && (
          <div className="text-xs text-slate-400 px-2 flex items-center gap-3">
            {activeTotalLots > 0 && (
              <span className="text-sky-400 flex items-center gap-1 font-mono">
                <Store className="w-3.5 h-3.5" />
                <strong>{activeTotalLots}</strong> lotes en HDV
              </span>
            )}
            {soldStatsCount > 0 && (
              <span className="text-emerald-400 flex items-center gap-1 font-mono">
                <TrendingUp className="w-3.5 h-3.5" />
                <strong>{soldStatsCount}</strong> recetas en historial
              </span>
            )}
          </div>
        )}
      </div>
    </>
  );
};
