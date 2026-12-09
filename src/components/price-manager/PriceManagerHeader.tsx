import React from 'react';
import {
  HardDriveDownload,
  Radio,
  History,
} from 'lucide-react';
import { P3rSectionHeader } from '../layout/P3rSectionHeader';
import { playP3rSfx } from '../../utils/p3rSfx';

interface PriceManagerHeaderProps {
  activeProfileName: string;
  hasPriceCount: number;
  onOpenBackupModal: () => void;
  onOpenSnifferModal: () => void;
  onOpenGlobalHistoryModal: () => void;
}

export const PriceManagerHeader: React.FC<PriceManagerHeaderProps> = ({
  activeProfileName,
  hasPriceCount,
  onOpenBackupModal,
  onOpenSnifferModal,
  onOpenGlobalHistoryModal,
}) => {
  return (
    <P3rSectionHeader
      index="02.1"
      category="MERCADO"
      title="MERCADILLO HDV"
      subtitle={`Servidor activo: ${activeProfileName}`}
      rightSlot={
        <>
          <div className="p3r-stat-pill">
            <span className="p3r-stat-pill-label">Cotizados</span>
            <span className="p3r-stat-pill-value text-amber-400">{hasPriceCount}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              playP3rSfx('open');
              onOpenBackupModal();
            }}
            className="dofus-btn-subtle flex items-center gap-1.5 px-3 py-2"
            title="Descargar copia de seguridad o restaurar datos desde un archivo JSON"
          >
            <HardDriveDownload className="w-3.5 h-3.5 text-sky-400" />
            <span>Respaldo JSON</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playP3rSfx('open');
              onOpenSnifferModal();
            }}
            className="dofus-btn-subtle flex items-center gap-1.5 px-3 py-2"
            title="Configurar captura de paquetes de red de Mercadillo (TCP 5555)"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            <span>Captura de Red</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playP3rSfx('open');
              onOpenGlobalHistoryModal();
            }}
            className="p3r-cmd-btn gap-1.5 px-3.5 py-2"
          >
            <History className="w-3.5 h-3.5" />
            <span>Historial de Precios</span>
          </button>
        </>
      }
    />
  );
};
