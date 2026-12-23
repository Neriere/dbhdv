import React from 'react';
import { Vault } from 'lucide-react';
import { LegendaryHuntInfo } from '../../data/legendaryHuntsData';
import { getLocalItemIconUrl } from '../../utils/iconUrl';
import { SafeImage } from '../SafeImage';

interface BycFragmentsGridProps {
  hunt: LegendaryHuntInfo;
  priceDrafts: Record<number, string>;
  onPriceDraftChange: (itemId: number, rawVal: string) => void;
  onPriceCommit: (itemId: number, rawVal: string) => void;
  fragmentsTotalCost: number;
  formatKamas: (val: number) => string;
  getPrice: (itemId: number, defaultVal: number) => number;
  getBankQty: (itemId: number) => number;
}

export const BycFragmentsGrid: React.FC<BycFragmentsGridProps> = ({
  hunt,
  priceDrafts,
  onPriceDraftChange,
  onPriceCommit,
  fragmentsTotalCost,
  formatKamas,
  getPrice,
  getBankQty,
}) => (
  <div className="lg:col-span-7 space-y-2.5">
    <div className="grid gap-2 grid-cols-2 sm:grid-cols-4">
      {hunt.fragments.fragmentIds.map((fragId, idx) => {
        const price = getPrice(fragId, hunt.fragments.defaultUnitPrice);
        const inBank = getBankQty(fragId);
        const pieceNum = idx + 1;

        return (
          <div
            key={fragId}
            className={`flex flex-col justify-between p-2.5 border transition ${
              inBank > 0
                ? 'bg-emerald-950/20 border-emerald-600/40'
                : 'bg-slate-800/60 border-slate-700/80 hover:border-indigo-500/50'
            }`}
          >
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                {pieceNum}/{hunt.fragments.count}
              </span>
              {inBank > 0 ? (
                <span className="flex items-center gap-0.5 text-[10px] font-bold text-emerald-400 bg-emerald-500/20 px-1.5 py-0.5 rounded border border-emerald-500/30">
                  <Vault className="w-2.5 h-2.5" /> x{inBank}
                </span>
              ) : (
                <span className="text-[10px] text-slate-500 font-medium">
                  0 banco
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 my-1">
              <div className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                <SafeImage
                  src={getLocalItemIconUrl(77042)}
                  alt={`Fragmento ${pieceNum}`}
                  className="w-6 h-6 object-contain"
                />
              </div>
              <span className="text-xs font-bold text-slate-200 truncate">
                Pieza [{pieceNum}/{hunt.fragments.count}]
              </span>
            </div>

            <div className="mt-1 pt-1.5 border-t border-slate-700/60 flex items-center justify-between gap-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold">
                Mercadillo
              </span>
              <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-md px-1.5 py-0.5 focus-within:border-amber-400">
                <input
                  type="number"
                  min="0"
                  value={
                    priceDrafts[fragId] !== undefined
                      ? priceDrafts[fragId]
                      : price > 0
                        ? price
                        : ''
                  }
                  onChange={(e) => onPriceDraftChange(fragId, e.target.value)}
                  onBlur={(e) => onPriceCommit(fragId, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      onPriceCommit(fragId, (e.target as HTMLInputElement).value);
                    }
                  }}
                  placeholder="0"
                  className="w-16 bg-transparent text-right font-mono font-bold text-amber-300 text-xs focus:outline-none"
                />
                <span className="text-[10px] text-slate-400 font-mono">K</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>

    <div className="flex items-center justify-between p-2.5 px-3 bg-slate-950/70 border border-slate-800 text-xs sm:text-sm">
      <span className="text-slate-400">
        Inversión armar los {hunt.fragments.count} fragmentos:
      </span>
      <span className="font-mono font-bold text-amber-300">
        {formatKamas(fragmentsTotalCost)} Kamas
      </span>
    </div>
  </div>
);
