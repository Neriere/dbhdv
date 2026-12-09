import type React from 'react';
import {
  Wrench,
  Coins,
  Vault,
  Map as MapIcon,
  Database,
} from 'lucide-react';

export type ActiveTab =
  | 'recipes'
  | 'daily_crafts'
  | 'job_optimizer'
  | 'bank'
  | 'treasure_maps'
  | 'dofusbook'
  | 'rompedora'
  | 'ranking'
  | 'shopping'
  | 'prices'
  | 'consumables'
  | 'importer';

export type P3rSectionId = 'oficios' | 'mercado' | 'inventario' | 'utilidades' | 'datos';

export interface P3rSubTab {
  id: ActiveTab;
  label: string;
}

export interface P3rSection {
  id: P3rSectionId;
  index: string;
  label: string;
  watermark: string;
  icon: React.ElementType;
  subTabs: P3rSubTab[];
}

export const P3R_SECTIONS: P3rSection[] = [
  {
    id: 'oficios',
    index: '01',
    label: 'OFICIOS',
    watermark: 'OFICIOS',
    icon: Wrench,
    subTabs: [
      { id: 'recipes', label: 'Recetas' },
      { id: 'rompedora', label: 'Runas y Rotura' },
      { id: 'job_optimizer', label: 'Nivel de Oficios' },
      { id: 'daily_crafts', label: 'Plan de Producción' },
    ],
  },
  {
    id: 'mercado',
    index: '02',
    label: 'MERCADO',
    watermark: 'MERCADO',
    icon: Coins,
    subTabs: [
      { id: 'prices', label: 'Mercadillo HDV' },
      { id: 'ranking', label: 'Rentabilidad' },
    ],
  },
  {
    id: 'inventario',
    index: '03',
    label: 'INVENTARIO',
    watermark: 'INVENTARIO',
    icon: Vault,
    subTabs: [
      { id: 'bank', label: 'Banco' },
      { id: 'shopping', label: 'Lista de Compras' },
    ],
  },
  {
    id: 'utilidades',
    index: '04',
    label: 'UTILIDADES',
    watermark: 'UTILIDADES',
    icon: MapIcon,
    subTabs: [
      { id: 'treasure_maps', label: 'Se Busca' },
      { id: 'consumables', label: 'Pergaminos' },
      { id: 'dofusbook', label: 'Sets Dofusbook' },
    ],
  },
  {
    id: 'datos',
    index: '05',
    label: 'DATOS',
    watermark: 'DATOS',
    icon: Database,
    subTabs: [
      { id: 'importer', label: 'Base de Datos' },
    ],
  },
];

export function getSectionByTab(tab: ActiveTab): P3rSection {
  return (
    P3R_SECTIONS.find((sec) => sec.subTabs.some((sub) => sub.id === tab)) ||
    P3R_SECTIONS[0]
  );
}
