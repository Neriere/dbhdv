import React from 'react';
import {
  Copy,
  Check,
  Download,
  ShieldCheck,
  Server,
  ExternalLink,
} from 'lucide-react';

interface MarketSnifferInstructionsTabProps {
  activeServerTarget: string;
  updateApiUrl: string;
  copiedUrl: boolean;
  communityTokens: Record<string, string> | null;
  tokensLastCalibrated: string | null;
  isLoadingTokens: boolean;
  onCopyUrl: () => void;
  onDownloadItemsDb: () => void;
  onDownloadScript: () => void;
  onDownloadBat: () => void;
}

export const MarketSnifferInstructionsTab: React.FC<MarketSnifferInstructionsTabProps> = ({
  activeServerTarget,
  updateApiUrl,
  copiedUrl,
  communityTokens,
  tokensLastCalibrated,
  isLoadingTokens,
  onCopyUrl,
  onDownloadItemsDb,
  onDownloadScript,
  onDownloadBat,
}) => (
  <div className="space-y-5">
    <div className="bg-slate-950 border border-slate-800 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <Server className="w-3.5 h-3.5 text-amber-400" /> Endpoint de Ingestión de Precios
        </span>
        <span className="text-xs font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 border border-amber-500/20">
          Servidor: {activeServerTarget}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="text"
          readOnly
          value={updateApiUrl}
          className="flex-1 bg-slate-900 border border-slate-800 px-3 py-2 text-xs font-mono text-white focus:outline-none select-all"
        />
        <button
          onClick={onCopyUrl}
          className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copiedUrl ? 'Copiado' : 'Copiar URL'}
        </button>
        <button
          onClick={onDownloadItemsDb}
          className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border border-amber-500/20"
          title="Descargar base de nombres de objetos (items_db.json)"
        >
          <Download className="w-3.5 h-3.5 text-amber-400" />
          items_db.json
        </button>
      </div>
    </div>

    <div className="bg-slate-950 border border-amber-500/20 p-4 space-y-3">
      <h4 className="font-bold text-xs uppercase tracking-wider flex items-center gap-2 text-amber-400">
        <ShieldCheck className="w-4 h-4" /> Requisitos iniciales (Solo 1 vez)
      </h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="bg-slate-900 p-3 border border-slate-800 space-y-1.5">
          <span className="font-bold text-white block">1. Python en tu PC</span>
          <p className="text-slate-400 text-[11px]">
            Descarga Python desde{' '}
            <a
              href="https://www.python.org/downloads/"
              target="_blank"
              rel="noreferrer"
              className="text-amber-400 underline inline-flex items-center gap-0.5"
            >
              python.org <ExternalLink className="w-2.5 h-2.5" />
            </a>{' '}
            marcando la casilla <em>"Add Python to PATH"</em> en el instalador.
          </p>
          <p className="text-emerald-400 text-[11px] font-semibold">
            Las dependencias (scapy, requests) se instalan automáticamente.
          </p>
        </div>
        <div className="bg-slate-900 p-3 border border-slate-800 space-y-1.5">
          <span className="font-bold text-white block">2. Controlador Npcap (Requerido en Windows)</span>
          <p className="text-slate-400 text-[11px]">
            Permite capturar los paquetes de red de Dofus Unity en tiempo real.
          </p>
          <a
            href="https://npcap.com/#download"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-amber-400 font-bold text-xs hover:underline mt-1"
          >
            Descargar Npcap (npcap.com) <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>

    <div className="bg-slate-950 border border-emerald-500/20 p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 bg-emerald-400 animate-pulse" />
          <span className="text-xs font-bold text-white uppercase tracking-wider">
            Tokens Comunitarios Activos (DBHDV Cloud)
          </span>
          {isLoadingTokens && (
            <span className="text-[10px] text-slate-400 font-mono animate-pulse">
              (Consultando nube...)
            </span>
          )}
        </div>
        {tokensLastCalibrated && (
          <span className="text-[11px] text-slate-400 font-mono">
            Última calibración: <strong className="text-slate-200">{tokensLastCalibrated}</strong>
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        <div className="bg-slate-900 border border-slate-800 p-2.5">
          <span className="text-[10px] text-slate-400 block font-semibold uppercase">Mercadillo</span>
          <span className="font-mono font-bold text-amber-400 text-sm">
            {communityTokens?.price_list ? `'${communityTokens.price_list}'` : "'kjo'"}
          </span>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-2.5">
          <span className="text-[10px] text-slate-400 block font-semibold uppercase">Cotizaciones</span>
          <span className="font-mono font-bold text-emerald-400 text-sm">
            {communityTokens?.quotations ? `'${communityTokens.quotations}'` : "'ivo'"}
          </span>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-2.5">
          <span className="text-[10px] text-slate-400 block font-semibold uppercase">
            Almacén (Inventario / Banco)
          </span>
          <span className="font-mono font-bold text-cyan-400 text-sm">
            {communityTokens?.storage || communityTokens?.inventory
              ? `'${communityTokens.storage || communityTokens.inventory}'`
              : "'iuf'"}
          </span>
        </div>
      </div>
      <p className="text-[11px] text-slate-400">
        Al iniciar el script .bat, se sincronizan estos tokens comunitarios en tu keymap local para evitar calibración manual tras cada parche.
      </p>
    </div>

    <div className="bg-slate-950 border border-slate-800 p-4 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h4 className="font-bold text-white text-xs uppercase tracking-wider">
          Descargar Suite para servidor: <span className="text-amber-400">{activeServerTarget}</span>
        </h4>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={onDownloadScript}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors border border-amber-500/20"
          >
            <Download className="w-3.5 h-3.5" /> dofus_suite.py
          </button>
          <button
            onClick={onDownloadBat}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors shadow-lg shadow-amber-500/20"
          >
            <Download className="w-4 h-4" /> Descargar .BAT (Suite Dofus 3.8+)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <div className="bg-slate-900/90 border border-amber-500/20 p-3 space-y-2">
          <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider block">
            Suite Unificada Dofus 3.8+
          </span>
          <ul className="space-y-1 text-xs text-slate-300">
            <li>
              <strong>Sniffers en Vivo:</strong> Mercadillo HDV, cotizaciones (24h/30d/360d) y almacén unificado (inventario, banco y merkasako).
            </li>
            <li>
              <strong>Visor Web Local:</strong> Visualización offline de almacén y exportación CSV Metamob.
            </li>
            <li>
              <strong>Calibradores Automáticos:</strong> Auto-detección de tokens para Mercadillo, Cotizaciones y Almacén.
            </li>
            <li>
              <strong>Sincronización Cloud:</strong> Descarga de tokens verificados con DBHDV Cloud.
            </li>
          </ul>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 p-3 space-y-2">
          <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
            Tras cada mantenimiento semanal
          </span>
          <p className="text-xs text-slate-400">
            La suite intenta descargar los tokens actualizados desde DBHDV Cloud. Si eres el primero en conectarte tras un parche, puedes calibrar los tokens en el menú del .bat y compartirlos para actualizar la nube.
          </p>
        </div>
      </div>
    </div>
  </div>
);
