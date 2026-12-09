import React from 'react';
import { SafeImage } from '../SafeImage';
import { RuneIcon } from '../RuneIcon';
import {
  CraftableItem,
  getItemName,
  getItemIconUrl,
  getItemFallbackIconUrl,
} from '../../services/dofusDbService';
import { ProcessedCatalogItem } from './types';
import {
  formatFullDate,
  formatTimeAgo,
} from './utils';
import { playP3rSfx } from '../../utils/p3rSfx';

interface CrushingCatalogCardProps {
  entry: ProcessedCatalogItem;
  onOpenDetail: (item: CraftableItem) => void;
}

export const CrushingCatalogCard: React.FC<CrushingCatalogCardProps> = ({
  entry,
  onOpenDetail,
}) => {
  const item = entry.item;
  const itemName = getItemName(item);
  const iconUrl = getItemIconUrl(item);
  const statYields = entry.sim?.statYields || [];
  const visibleRunes = statYields.slice(0, 6);
  const extraRunesCount = Math.max(0, statYields.length - visibleRunes.length);

  const statusClass =
    entry.singleCraftCost <= 0
      ? 'is-neutral'
      : entry.maxProfit >= 0
      ? 'is-profit'
      : 'is-loss';

  return (
    <div
      onClick={() => {
        playP3rSfx('open');
        onOpenDetail(item);
      }}
      className={`p3r-item-card ${statusClass} group`}
    >
      <div className="p3r-card-head">
        <span className="font-black text-[13px] tracking-tight truncate flex-1">
          {itemName}
        </span>
        <span className="p3r-level-tag">
          <span>NV. {entry.level}</span>
        </span>
      </div>

      <div className="p3r-card-body">
        <div className="flex items-center gap-3">
          <div className="dofus-slot dofus-slot-main w-11 h-11 p-1">
            <SafeImage
              src={iconUrl}
              fallbackSrc={getItemFallbackIconUrl(item)}
              alt={itemName}
              className="w-8 h-8 object-contain"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-0.5 text-[11px] text-slate-400">
            <div className="font-semibold text-slate-200 truncate">
              {entry.jobNameEs || 'Equipamiento'}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-mono shrink-0 ${
                  entry.hasCustomCoeff ? 'text-sky-400 font-bold' : 'text-slate-400'
                }`}
                title={
                  entry.hasCustomCoeff
                    ? `${entry.isManualEdit ? 'Editado manualmente' : 'Sincronizado'} (${formatFullDate(entry.coeffTimestamp)})`
                    : 'Coeficiente base 100%'
                }
              >
                Coef. {entry.savedCoeff}%
              </span>
            </div>
          </div>
        </div>

        {entry.targetRuneYield ? (
          <div className="dofus-strip">
            <div className="flex items-center gap-2 min-w-0">
              <div className="dofus-slot w-7 h-7">
                <RuneIcon rune={entry.targetRuneYield.rune} size="xs" />
              </div>
              <span className="text-xs font-mono text-slate-200 truncate">
                {entry.targetRuneYield.rune.name}: ~{entry.runeSpecificRunes.toFixed(1)}
              </span>
            </div>
            <span className="text-xs font-mono font-semibold text-amber-400 shrink-0">
              {entry.runeSpecificKamas.toLocaleString()} K
            </span>
          </div>
        ) : (
          <div className="dofus-strip">
            <div className="flex items-center gap-1.5 flex-wrap">
              {visibleRunes.map((sy) => (
                <div
                  key={sy.rune.id}
                  className="dofus-slot w-7 h-7"
                  title={`${sy.rune.name} (~${sy.normalRunesPerItem.toFixed(1)} runas)`}
                >
                  <RuneIcon rune={sy.rune} size="xs" />
                </div>
              ))}
              {extraRunesCount > 0 && (
                <span className="text-[10px] font-mono text-slate-400 pl-0.5">
                  +{extraRunesCount}
                </span>
              )}
            </div>

            <span className="text-[10px] font-mono text-slate-400 shrink-0 truncate max-w-[110px]">
              {entry.bestStratIsNormal
                ? 'Sin foco'
                : `Foco ${entry.bestFocusRune?.shortCode || entry.bestFocusRune?.name.replace('Runa ', '')}`}
            </span>
          </div>
        )}

        <div className="dofus-ledger">
          <div className="dofus-ledger-row">
            <span>Costo de fabricación</span>
            <span className="font-mono font-semibold text-slate-200">
              {entry.singleCraftCost > 0
                ? `${entry.singleCraftCost.toLocaleString()} K`
                : '---'}
            </span>
          </div>

          <div className="dofus-ledger-row">
            <span>Retorno en runas</span>
            <span className="font-mono font-semibold text-amber-400">
              {entry.maxKamasValue > 0
                ? `${entry.maxKamasValue.toLocaleString()} K`
                : '---'}
            </span>
          </div>

          <div className="dofus-ledger-total">
            <span className="font-bold text-slate-200 text-xs uppercase tracking-wide">
              Beneficio Neto
            </span>
            <div className="flex items-center gap-2 font-mono">
              <span
                className={`font-black text-[15px] ${
                  entry.maxProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {entry.maxProfit > 0 ? '+' : ''}
                {entry.maxProfit.toLocaleString()} K
              </span>
              {entry.singleCraftCost > 0 && (
                <span
                  className={`dofus-roi-badge ${
                    entry.maxRoi < 0 ? 'negative' : ''
                  }`}
                >
                  {entry.maxRoi >= 0 ? '+' : ''}
                  {entry.maxRoi.toFixed(0)}%
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
          <span className="truncate font-mono">
            {entry.hasCustomCoeff
              ? `${entry.isManualEdit ? 'Manual' : formatTimeAgo(entry.coeffTimestamp)}`
              : `Umbral: ${entry.breakEvenCoeff}%`}
          </span>

          <span className="p3r-cmd-btn">
            <span>Simular</span>
          </span>
        </div>
      </div>
    </div>
  );
};
