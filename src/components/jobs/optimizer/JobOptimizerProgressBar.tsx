import React from 'react';
import {
  Coins,
  CheckCircle2,
} from 'lucide-react';
import { levelToXp } from '../../../services/jobLevelingService';

interface JobOptimizerProgressBarProps {
  startingLevel: number;
  actualLevel: number;
  targetLevel: number;
  actualXp: number;
  totalXpGained: number;
  progressPercent: number;
  updatedSelectedCraftsCount: number;
  planSummary: {
    totalInvestment: number;
    totalNetRevenue: number;
    netProfitOrLoss: number;
    globalKamasPerXp: number;
    totalSebuscalines?: number;
    totalSebuscalinesValue?: number;
  };
  copiedNotification: boolean;
  shoppingNotification: string | null;
  onNavigateToShopping?: () => void;
  onSaveAsStarting: () => void;
  onClearPlan: () => void;
  onCopySummary: () => void;
}

export const JobOptimizerProgressBar: React.FC<JobOptimizerProgressBarProps> = ({
  startingLevel,
  actualLevel,
  targetLevel,
  actualXp,
  totalXpGained,
  progressPercent,
  updatedSelectedCraftsCount,
  planSummary,
  copiedNotification,
  shoppingNotification,
  onNavigateToShopping,
  onSaveAsStarting,
  onClearPlan,
  onCopySummary,
}) => {
  return (
    <div className="p-4 bg-slate-900 border border-slate-800 rounded-lg space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-center sm:text-left">
        <div className="text-sm sm:text-base font-bold text-white flex flex-wrap items-center justify-center sm:justify-start gap-2">
          <span>Nivel: {startingLevel}</span>
          {startingLevel !== actualLevel && (
            <>
              <span className="text-amber-400 font-bold">&rarr; {actualLevel}</span>
              <span className="text-xs font-normal text-slate-400 font-mono">
                (+{totalXpGained.toLocaleString()} XP)
              </span>
            </>
          )}
          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-amber-300 font-mono">
            Meta: Nv. {targetLevel}
          </span>
        </div>

        <div className="flex items-center justify-center gap-1.5">
          <button
            onClick={onSaveAsStarting}
            className="px-2.5 py-1 text-xs font-semibold text-amber-400 hover:text-amber-300 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded transition cursor-pointer"
            title="Guardar nivel alcanzado como nuevo punto de inicio"
          >
            Guardar Nivel
          </button>
          <button
            onClick={onClearPlan}
            className="px-2.5 py-1 text-xs font-semibold text-rose-400 hover:text-rose-300 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded transition cursor-pointer"
            title="Limpiar fabricaciones seleccionadas y fases"
          >
            Limpiar Plan
          </button>
          <button
            onClick={onCopySummary}
            className="px-2.5 py-1 text-xs font-semibold text-slate-300 hover:text-white bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded transition cursor-pointer"
            title="Copiar plan al portapapeles"
          >
            {copiedNotification ? 'Copiado' : 'Copiar Plan'}
          </button>
        </div>
      </div>

      <div className="w-full bg-slate-950 rounded h-2 overflow-hidden border border-slate-800">
        <div
          className="bg-amber-500 h-full transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
          title={`${progressPercent}% (${actualXp.toLocaleString()} / ${levelToXp(actualLevel + 1).toLocaleString()} XP)`}
        />
      </div>

      {updatedSelectedCraftsCount > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-800">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
            <div className="p-2 bg-slate-950 border border-slate-800 rounded">
              <span className="text-slate-400 block text-[10px]">INVERSIÓN TOTAL</span>
              <span className="text-slate-200 font-bold">{planSummary.totalInvestment.toLocaleString()} K</span>
            </div>
            <div className="p-2 bg-slate-950 border border-slate-800 rounded">
              <span className="text-slate-400 block text-[10px]">
                RETORNO {planSummary.totalSebuscalines && planSummary.totalSebuscalines > 0 ? 'TOTAL (HDV + SE BUSCA)' : 'HDV (-2%)'}
              </span>
              <span className="text-slate-200 font-bold">{planSummary.totalNetRevenue.toLocaleString()} K</span>
            </div>
            <div className="p-2 bg-slate-950 border border-slate-800 rounded">
              <span className="text-slate-400 block text-[10px]">BALANCE NETO</span>
              <span className={`font-bold ${planSummary.netProfitOrLoss >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                {planSummary.netProfitOrLoss >= 0 ? '+' : ''}{planSummary.netProfitOrLoss.toLocaleString()} K
              </span>
            </div>
            <div className="p-2 bg-slate-950 border border-slate-800 rounded">
              <span className="text-slate-400 block text-[10px]">EFICIENCIA GLOBAL</span>
              <span className="text-slate-300 font-bold">{planSummary.globalKamasPerXp.toFixed(2)} K/XP</span>
            </div>
          </div>

          {planSummary.totalSebuscalines !== undefined && planSummary.totalSebuscalines > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 px-3 py-2 bg-amber-500/10 border border-amber-500/30 rounded text-xs">
              <div className="flex items-center gap-2 text-amber-300">
                <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  <strong>Sebuscalines incluidos:</strong> +{planSummary.totalSebuscalines.toLocaleString()} Sebuscalines de cofres Se Busca
                </span>
              </div>
              <span className="font-mono font-bold text-amber-400">
                +{planSummary.totalSebuscalinesValue?.toLocaleString()} K de retorno
              </span>
            </div>
          )}
        </div>
      )}

      {shoppingNotification && (
        <div className="flex items-center justify-between p-3 bg-emerald-950/60 border border-emerald-500/40 rounded-md text-emerald-300 text-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{shoppingNotification}</span>
          </div>
          {onNavigateToShopping && (
            <button
              onClick={onNavigateToShopping}
              className="text-xs font-semibold underline hover:text-emerald-200 cursor-pointer"
            >
              Ir a Lista de Compras &rarr;
            </button>
          )}
        </div>
      )}
    </div>
  );
};
