import React from 'react';
import { Coins, FileSpreadsheet } from 'lucide-react';
import { CalculatedHunt } from './types';
import { P3rSectionHeader } from '../layout/P3rSectionHeader';
import { playP3rSfx } from '../../utils/p3rSfx';

interface TreasureHuntHeroBannerProps {
  sebuscalinPrice: number;
  onOpenRatesModal: () => void;
  onOpenExcelModal: () => void;
  totalHuntsCount: number;
  profitableHuntsCount: number;
  highestProfitHunt: CalculatedHunt | undefined;
}

export const TreasureHuntHeroBanner: React.FC<
  TreasureHuntHeroBannerProps
> = ({
  sebuscalinPrice,
  onOpenRatesModal,
  onOpenExcelModal,
  totalHuntsCount,
  profitableHuntsCount,
  highestProfitHunt,
}) => {
  return (
    <div className="space-y-3">
      <P3rSectionHeader
        index="04.1"
        category="UTILIDADES"
        title="SE BUSCA"
        subtitle="Rentabilidad de cofres de archimonstruos, fragmentos y cotización de Sebuscalines"
        rightSlot={
          <>
            <div className="p3r-stat-pill">
              <span className="p3r-stat-pill-label">Sebuscalín</span>
              <span className="p3r-stat-pill-value text-amber-400">{sebuscalinPrice} K</span>
            </div>
            <div className="p3r-stat-pill">
              <span className="p3r-stat-pill-label">Rentables</span>
              <span className="p3r-stat-pill-value text-emerald-400">
                {profitableHuntsCount}/{totalHuntsCount}
              </span>
            </div>
            {highestProfitHunt && (
              <div className="p3r-stat-pill max-w-[220px]">
                <span className="p3r-stat-pill-label truncate">{highestProfitHunt.monsterName}</span>
                <span className="p3r-stat-pill-value text-emerald-400">
                  +{highestProfitHunt.netProfit.toLocaleString()} K
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                playP3rSfx('open');
                onOpenRatesModal();
              }}
              className="dofus-btn-subtle flex items-center gap-1.5 px-3 py-2"
            >
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span>Editar Cotización</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playP3rSfx('open');
                onOpenExcelModal();
              }}
              className="p3r-cmd-btn gap-1.5 px-3.5 py-2"
              title="Exportar Plan de Inversión Grupal (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
          </>
        }
      />
    </div>
  );
};
