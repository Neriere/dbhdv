import React from 'react';
import {
  Link as LinkIcon,
  Search,
  RefreshCw,
  EyeOff,
  Eye,
  AlertCircle,
} from 'lucide-react';
import { P3rSectionHeader } from '../layout/P3rSectionHeader';
import { playP3rSfx } from '../../utils/p3rSfx';

interface DofusbookHeaderProps {
  urlInput: string;
  setUrlInput: (val: string) => void;
  isLoading: boolean;
  error: string | null;
  excludeDofus: boolean;
  excludeTrophies: boolean;
  onAnalyze: (overrideUrl?: string) => void;
  onToggleExcludeDofus: () => void;
  onToggleExcludeTrophies: () => void;
}

export const DofusbookHeader: React.FC<DofusbookHeaderProps> = ({
  urlInput,
  setUrlInput,
  isLoading,
  error,
  excludeDofus,
  excludeTrophies,
  onAnalyze,
  onToggleExcludeDofus,
  onToggleExcludeTrophies,
}) => {
  return (
    <div className="space-y-4">
      <P3rSectionHeader
        index="04.3"
        category="UTILIDADES"
        title="SETS DOFUSBOOK"
        subtitle="Comparativa entre compra directa en Mercadillo HDV y fabricación pieza por pieza"
        rightSlot={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                playP3rSfx('switch');
                onToggleExcludeDofus();
              }}
              className={`p3r-chip${excludeDofus ? ' active' : ''}`}
              title="Excluir los Dofus del cálculo de precio del set"
            >
              {excludeDofus ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>Excluir Dofus: {excludeDofus ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playP3rSfx('switch');
                onToggleExcludeTrophies();
              }}
              className={`p3r-chip${excludeTrophies ? ' active' : ''}`}
              title="Excluir trofeos del cálculo"
            >
              <span>Excluir Trofeos: {excludeTrophies ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        }
      />

      <div className="p3r-command-bar space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch gap-2">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <LinkIcon className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && onAnalyze()}
              placeholder="Enlace o código de Dofusbook (ej. https://d-bk.net/fr/d/10s7V o 10s7V)..."
              className="p3r-input w-full pl-9 pr-24 py-2 text-xs sm:text-sm font-mono"
            />
            {urlInput && (
              <button
                type="button"
                onClick={() => setUrlInput('')}
                className="absolute inset-y-0 right-16 pr-2 flex items-center text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Limpiar
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                try {
                  const text = await navigator.clipboard.readText();
                  if (text) {
                    setUrlInput(text);
                    onAnalyze(text);
                  }
                } catch {}
              }}
              className="dofus-btn-subtle absolute inset-y-1 right-1 px-2.5 flex items-center"
              title="Pegar del portapapeles"
            >
              Pegar
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              playP3rSfx('open');
              onAnalyze();
            }}
            disabled={isLoading || !urlInput.trim()}
            className="p3r-cmd-btn gap-2 px-4 py-2 disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Analizando Set...</span>
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                <span>Analizar Set</span>
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5 text-rose-300 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-bold">No se pudo cargar el set:</span>
              <p>{error}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
