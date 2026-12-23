import React, { useState, useEffect } from 'react';
import {
  Radio,
  X,
  Copy,
  Check,
  Download,
  Terminal,
  CheckCircle2,
  HelpCircle,
  Server,
  FileCode,
  ChevronDown,
} from 'lucide-react';
import { triggerLivePriceSync } from '../../services/dofusDbService';
import { ModalPortal } from '../common/ModalPortal';
import { MarketSnifferModalProps, PRESET_SERVERS } from './types';
import { generateBatScript } from './batScriptGenerator';
import { MarketSnifferInstructionsTab } from './MarketSnifferInstructionsTab';

export const MarketSnifferModal: React.FC<MarketSnifferModalProps> = ({
  isOpen,
  onClose,
  activeProfile,
}) => {
  const [selectedServer, setSelectedServer] = useState<string>(activeProfile?.name || 'Draconiros');
  const [isCustomServer, setIsCustomServer] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedBat, setCopiedBat] = useState(false);
  const [activeTab, setActiveTab] = useState<'instructions' | 'bat' | 'script'>('instructions');
  const [downloadSuccessToast, setDownloadSuccessToast] = useState<string | null>(null);
  const [communityTokens, setCommunityTokens] = useState<Record<string, string> | null>(null);
  const [tokensLastCalibrated, setTokensLastCalibrated] = useState<string | null>(null);
  const [isLoadingTokens, setIsLoadingTokens] = useState<boolean>(false);
  const [suiteScriptPreview, setSuiteScriptPreview] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      void triggerLivePriceSync(true);
      setIsLoadingTokens(true);
      fetch('/api/tokens')
        .then((res) => res.json())
        .then((data) => {
          if (data && data.success && data.tokens) {
            setCommunityTokens(data.tokens);
            setTokensLastCalibrated(data.last_calibrated || null);
          }
        })
        .catch((err) => {
          console.warn('[MarketSnifferModal] Error consultando tokens comunitarios:', err);
        })
        .finally(() => setIsLoadingTokens(false));
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && activeTab === 'script' && !suiteScriptPreview) {
      fetch('/api/market/suite-script')
        .then((resp) => (resp.ok ? resp.text() : ''))
        .then((text) => {
          if (text) setSuiteScriptPreview(text);
        })
        .catch(() => {});
    }
  }, [isOpen, activeTab, suiteScriptPreview]);

  if (!isOpen) return null;

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const updateApiUrl = `${currentOrigin}/api/market/update`;
  const activeServerTarget = (selectedServer || activeProfile?.name || 'Draconiros').trim();
  const suiteScriptUrl = `${currentOrigin}/api/market/suite-script`;
  const itemsDbDownloadUrl = `${currentOrigin}/api/market/download-items-db`;

  const batContent = generateBatScript({
    activeServerTarget,
    currentOrigin,
    suiteScriptUrl,
    itemsDbDownloadUrl,
  });

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(updateApiUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleCopyScript = async () => {
    try {
      const text =
        suiteScriptPreview ||
        (await fetch('/api/market/suite-script').then((r) => (r.ok ? r.text() : '')));
      if (text) {
        if (!suiteScriptPreview) setSuiteScriptPreview(text);
        await navigator.clipboard.writeText(text);
        setCopiedScript(true);
        setTimeout(() => setCopiedScript(false), 2000);
      }
    } catch (e) {
      console.error('Error al copiar dofus_suite.py:', e);
    }
  };

  const handleCopyBat = () => {
    navigator.clipboard.writeText(batContent.replace(/\r?\n/g, '\r\n'));
    setCopiedBat(true);
    setTimeout(() => setCopiedBat(false), 2000);
  };

  const handleDownloadScript = async () => {
    try {
      const resp = await fetch('/api/market/suite-script');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const text = await resp.text();
      const blob = new Blob([text], { type: 'text/x-python;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'dofus_suite.py';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDownloadSuccessToast('Descarga completada: dofus_suite.py');
      setTimeout(() => setDownloadSuccessToast(null), 4000);
    } catch (e) {
      console.error('Error al descargar dofus_suite.py:', e);
      setDownloadSuccessToast('Error descargando dofus_suite.py desde /api/market/suite-script');
      setTimeout(() => setDownloadSuccessToast(null), 4000);
    }
  };

  const handleDownloadItemsDb = async () => {
    try {
      const resp = await fetch('/api/market/download-items-db');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'items_db.json';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.warn('Items DB download error:', e);
    }
  };

  const handleDownloadBat = async () => {
    try {
      const filename = `dbhdv_suite_${activeServerTarget.toLowerCase().replace(/[^a-z0-9]/g, '_')}.bat`;
      let content = batContent;
      try {
        const resp = await fetch(
          `/api/market/download-bat?server=${encodeURIComponent(activeServerTarget)}`,
        );
        if (resp.ok) content = await resp.text();
      } catch {}
      const blob = new Blob([content.replace(/\r?\n/g, '\r\n')], {
        type: 'application/x-bat;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setDownloadSuccessToast(`Descarga completada: ${filename} (DBHDV Suite Dofus 3.8+).`);
      setTimeout(() => setDownloadSuccessToast(null), 5000);
    } catch (e) {
      console.error('Error al descargar BAT:', e);
    }
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-start justify-center py-8 px-3 sm:px-5 overflow-y-auto bg-slate-950/80 backdrop-blur-md">
        <div className="bg-slate-900 border border-slate-800 rounded-lg w-full max-w-4xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
          <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-slate-950/60">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Radio className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  DBHDV Suite Unificada (Sniffer y Calibrador)
                  <span className="text-[10px] px-2 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold uppercase tracking-wider">
                    Dofus 3.8+
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Captura pasiva de Mercadillo HDV, cotizaciones (24h/30d/360d) y almacén unificado (inventario, banco y merkasako).
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-5 py-3.5 bg-slate-950/90 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-xs font-bold text-slate-300">Servidor de sincronización:</span>
            </div>

            <div className="flex items-center gap-2 flex-1 max-w-md">
              {!isCustomServer ? (
                <div className="relative flex-1">
                  <select
                    value={selectedServer}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') setIsCustomServer(true);
                      else setSelectedServer(e.target.value);
                    }}
                    className="w-full bg-slate-900 border border-slate-700 hover:border-amber-500/50 px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-amber-500 appearance-none pr-8 cursor-pointer"
                  >
                    {PRESET_SERVERS.map((srv) => (
                      <option key={srv.name} value={srv.name}>
                        {srv.name} ({srv.category})
                      </option>
                    ))}
                    <option value="__custom__">+ Otro servidor (Escribir nombre)...</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              ) : (
                <div className="flex items-center gap-1.5 flex-1">
                  <input
                    type="text"
                    value={selectedServer}
                    onChange={(e) => setSelectedServer(e.target.value)}
                    placeholder="Nombre de servidor..."
                    className="flex-1 bg-slate-900 border border-amber-500 px-3 py-1.5 text-xs font-bold text-white focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setIsCustomServer(false)}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                  >
                    Lista
                  </button>
                </div>
              )}

              <span className="text-[11px] font-mono font-bold text-amber-400 bg-amber-500/10 px-2.5 py-1 border border-amber-500/20 shrink-0">
                {activeServerTarget}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 px-5 pt-3 border-b border-slate-800 bg-slate-950/30 text-xs font-bold overflow-x-auto">
            <button
              onClick={() => setActiveTab('instructions')}
              className={`pb-3 px-3 border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'instructions'
                  ? 'border-amber-500 text-amber-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              Guía y Requisitos
            </button>
            <button
              onClick={() => setActiveTab('bat')}
              className={`pb-3 px-3 border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'bat'
                  ? 'border-amber-500 text-amber-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileCode className="w-4 h-4 text-amber-400" />
              Lanzador Windows (.BAT)
            </button>
            <button
              onClick={() => setActiveTab('script')}
              className={`pb-3 px-3 border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === 'script'
                  ? 'border-amber-500 text-amber-400'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Terminal className="w-4 h-4" />
              Script Python (.PY)
            </button>
          </div>

          {downloadSuccessToast && (
            <div className="bg-amber-500/10 border-b border-amber-500/30 px-5 py-2.5 flex items-center justify-between text-xs text-amber-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{downloadSuccessToast}</span>
              </div>
              <button
                onClick={() => setDownloadSuccessToast(null)}
                className="text-slate-400 hover:text-white ml-3"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 text-slate-300 text-xs sm:text-sm">
            {activeTab === 'instructions' && (
              <MarketSnifferInstructionsTab
                activeServerTarget={activeServerTarget}
                updateApiUrl={updateApiUrl}
                copiedUrl={copiedUrl}
                communityTokens={communityTokens}
                tokensLastCalibrated={tokensLastCalibrated}
                isLoadingTokens={isLoadingTokens}
                onCopyUrl={handleCopyUrl}
                onDownloadItemsDb={handleDownloadItemsDb}
                onDownloadScript={handleDownloadScript}
                onDownloadBat={handleDownloadBat}
              />
            )}

            {activeTab === 'bat' && (
              <div className="space-y-4">
                <div className="bg-slate-950 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-white text-xs uppercase tracking-wider flex items-center gap-2">
                      <FileCode className="w-4 h-4 text-amber-400" /> Lanzador Windows (.BAT) — {activeServerTarget}
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Ejecución directa en Windows. Configurado para sincronizar con {activeServerTarget}.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleCopyBat}
                      className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-700"
                    >
                      {copiedBat ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedBat ? 'Copiado' : 'Copiar Código .BAT'}
                    </button>
                    <button
                      onClick={handleDownloadBat}
                      className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-lg shadow-amber-500/20"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Descargar .BAT
                    </button>
                  </div>
                </div>

                <pre className="bg-slate-950 border border-slate-800 p-4 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-[360px] select-all leading-relaxed">
                  {batContent}
                </pre>
              </div>
            )}

            {activeTab === 'script' && (
              <div className="space-y-4">
                <div className="bg-slate-950 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-white text-xs uppercase tracking-wider flex items-center gap-2">
                      <Terminal className="w-4 h-4 text-emerald-400" /> Código Fuente Python (dofus_suite.py) — {activeServerTarget}
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Suite Unificada de captura en vivo (Mercadillo, Cotizaciones y Almacén), visor visual offline y calibrador interactivo.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleCopyScript}
                      className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-700"
                    >
                      {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedScript ? 'Copiado' : 'Copiar Código .py'}
                    </button>
                    <button
                      onClick={handleDownloadScript}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-lg shadow-emerald-600/20"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Descargar dofus_suite.py
                    </button>
                  </div>
                </div>

                <pre className="bg-slate-950 border border-slate-800 p-4 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-[380px] select-all leading-relaxed">
                  {suiteScriptPreview || '# Cargando dofus_suite.py desde /api/market/suite-script...'}
                </pre>
              </div>
            )}
          </div>

          <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between text-xs text-slate-500">
            <span>
              Servidor seleccionado: <strong className="text-amber-400">{activeServerTarget}</strong>
            </span>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition-colors cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

export default MarketSnifferModal;
