import React from "react";
import {
  ExternalLink,
  FileText,
  Upload,
  Download,
  RotateCcw,
  Trash2,
  ShieldCheck,
} from "lucide-react";

interface ImportTabProps {
  selectedServer: string;
  jsonInput: string;
  setJsonInput: (v: string) => void;
  isProcessingJson: boolean;
  onImportJson: () => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export const DofocusImportTab: React.FC<ImportTabProps> = ({
  selectedServer,
  jsonInput,
  setJsonInput,
  isProcessingJson,
  onImportJson,
  onFileUpload,
}) => (
  <div className="bg-slate-950 border border-slate-800 p-4 space-y-3 text-xs">
    <div className="space-y-0.5">
      <span className="font-bold text-white text-sm flex items-center gap-2">
        <Upload className="w-4 h-4 text-sky-400" />
        <span>Importar Coeficientes para {selectedServer}</span>
      </span>
      <p className="text-slate-400 text-[11px]">
        Carga el archivo JSON generado por la extensión pasiva o pega su contenido.
      </p>
    </div>

    <div className="space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <label className="px-3.5 py-2 bg-sky-500 hover:bg-sky-400 border border-sky-300 text-slate-950 font-black text-xs uppercase flex items-center gap-1.5 transition-colors cursor-pointer">
          <FileText className="w-4 h-4 text-slate-950" />
          <span>Seleccionar archivo .json</span>
          <input
            type="file"
            accept=".json,application/json"
            onChange={onFileUpload}
            className="hidden"
          />
        </label>
        <span className="text-[11px] text-slate-500">o pega el texto JSON abajo:</span>
      </div>

      <textarea
        value={jsonInput}
        onChange={(e) => setJsonInput(e.target.value)}
        placeholder={`{\n  "server": "${selectedServer}",\n  "coefficients": [\n    { "itemId": 17573, "coefficient": 716, "exactDate": "14/12/2026, 15:29:41" }\n  ]\n}`}
        rows={5}
        className="p3r-input w-full p-3 text-xs font-mono resize-none placeholder-slate-600"
      />
    </div>

    <button
      type="button"
      onClick={onImportJson}
      disabled={isProcessingJson || !jsonInput.trim()}
      className="w-full py-2.5 px-4 bg-sky-500 hover:bg-sky-400 border border-sky-300 text-slate-950 font-black text-xs uppercase flex items-center justify-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
    >
      <Upload className="w-4 h-4" />
      <span>
        {isProcessingJson
          ? "Procesando coeficientes..."
          : `Importar Coeficientes para ${selectedServer}`}
      </span>
    </button>
  </div>
);

export const DofocusCollectorTab: React.FC = () => (
  <div className="bg-slate-950 border border-slate-800 p-4 space-y-3 text-xs">
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-0.5">
        <span className="font-bold text-white text-sm flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Captura Pasiva e Importación Local</span>
        </span>
        <p className="text-slate-400 text-[11px] leading-relaxed">
          Sin automatización ni proxy de API. Los coeficientes se capturan al navegar manualmente en DoFocus.
        </p>
      </div>
      <a
        href="https://dofocus.fr/hdv?categories=equipment"
        target="_blank"
        rel="noreferrer"
        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-amber-500/50 text-amber-300 font-bold text-xs flex items-center gap-1.5 transition-colors shrink-0"
      >
        <ExternalLink className="w-3.5 h-3.5" />
        <span>Abrir DoFocus</span>
      </a>
    </div>

    <div className="bg-slate-900 border border-emerald-500/40 border-l-4 border-l-emerald-400 p-3 space-y-1.5 text-[11px]">
      <div className="font-bold text-emerald-400 uppercase tracking-wide">
        Método 1: Extensión pasiva de navegador
      </div>
      <ol className="list-decimal list-inside text-slate-300 space-y-1">
        <li>
          Abre <code className="text-sky-300 font-mono">vivaldi://extensions</code> o{" "}
          <code className="text-sky-300 font-mono">chrome://extensions</code> y activa Modo desarrollador.
        </li>
        <li>
          Pulsa <strong>Cargar descomprimida</strong> y elige:{" "}
          <code className="text-amber-300 font-mono select-all">d:\dbhdv\extension_dofocus</code>
        </li>
        <li>
          Navega manualmente <code className="text-slate-200 font-mono">https://dofocus.fr/hdv?categories=equipment</code>; el panel acumula los valores y permite enviarlos a DBHDV local o descargar el JSON.
        </li>
      </ol>
    </div>

    <div className="bg-slate-900 border border-slate-700 border-l-4 border-l-sky-400 p-3 space-y-1.5 text-[11px]">
      <div className="font-bold text-sky-400 uppercase tracking-wide">
        Método 2: Script CLI local (Turso y local.db)
      </div>
      <p className="text-slate-300">
        Guarda el JSON en <code className="text-amber-300 font-mono">local_imports/coefficients/</code> y ejecuta:
      </p>
      <div className="bg-slate-950 border border-slate-800 p-2 font-mono text-[10px] text-slate-200 space-y-1 select-all">
        <div>npm run sync:coefficients -- --dry-run</div>
        <div>npm run sync:coefficients</div>
      </div>
      <p className="text-slate-400 text-[10px]">
        Valida IDs contra el catálogo, evita retrocesos de fecha y protege ediciones manuales (<code className="font-mono">is_manual = 1</code>).
      </p>
    </div>
  </div>
);

interface ExportTabProps {
  selectedServer: string;
  totalCount: number;
  hasBackup: boolean;
  onExport: () => void;
  onRestore: () => void;
  onClearManual: () => void;
}

export const DofocusExportTab: React.FC<ExportTabProps> = ({
  selectedServer,
  totalCount,
  hasBackup,
  onExport,
  onRestore,
  onClearManual,
}) => (
  <div className="bg-slate-950 border border-slate-800 p-4 space-y-3 text-xs">
    <div className="space-y-0.5">
      <span className="font-bold text-white text-sm flex items-center gap-2">
        <Download className="w-4 h-4 text-emerald-400" />
        <span>Exportar y Respaldo de {selectedServer}</span>
      </span>
      <p className="text-slate-400 text-[11px]">
        Descarga los coeficientes almacenados o restaura la copia previa antes de una importación.
      </p>
    </div>

    <div className="bg-slate-900 border border-slate-800 p-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">Coeficientes listos para exportar:</span>
        <span className="font-bold text-white font-mono">
          {totalCount.toLocaleString()} ítems
        </span>
      </div>
      <button
        type="button"
        onClick={onExport}
        disabled={totalCount === 0}
        className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/60 text-white font-bold text-xs uppercase flex items-center justify-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
      >
        <Download className="w-4 h-4" />
        <span>Descargar Coeficientes de {selectedServer} (.json)</span>
      </button>
    </div>

    <div className="bg-slate-900 border border-slate-800 p-3 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">Copia de seguridad previa:</span>
        <span className="font-bold text-slate-300 font-mono">
          {hasBackup ? "Disponible" : "Sin copia"}
        </span>
      </div>
      <button
        type="button"
        onClick={onRestore}
        disabled={!hasBackup}
        className="w-full py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs uppercase flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 cursor-pointer"
      >
        <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
        <span>Restaurar Copia Anterior</span>
      </button>
      <button
        type="button"
        onClick={onClearManual}
        className="w-full py-2 px-3 bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 font-bold text-xs uppercase flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
      >
        <Trash2 className="w-3.5 h-3.5 text-rose-400" />
        <span>Limpiar marcas 'Manual' en este servidor</span>
      </button>
    </div>
  </div>
);
