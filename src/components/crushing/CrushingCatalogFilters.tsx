import React from 'react';
import {
  Sparkles,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  X,
  Flame,
  Droplet,
  Wind,
  CircleDot,
  Zap,
  ArrowRight,
  Sword,
  Target,
  Footprints,
  Eye,
  Shield,
  Moon,
  Heart,
} from 'lucide-react';
import { BASE_RUNES_BY_ID } from '../../data/dofusRuneWeights';
import {
  DateFilterOption,
  SortOption,
  StatFilterDef,
} from './types';
import {
  EQUIPMENT_SLOTS,
  STAT_FILTERS_DAMAGES,
  STAT_FILTERS_RESISTANCES,
  STAT_FILTERS_CHARACTERISTICS,
  ALL_STAT_FILTERS,
} from './utils';

interface CrushingCatalogFiltersProps {
  selectedSlots: string[];
  onToggleSlot: (slotId: string) => void;
  minLevel: number | '';
  setMinLevel: (val: number | '') => void;
  maxLevel: number | '';
  setMaxLevel: (val: number | '') => void;
  minCoeff: number | '';
  setMinCoeff: (val: number | '') => void;
  maxCoeff: number | '';
  setMaxCoeff: (val: number | '') => void;
  dateFilter: DateFilterOption;
  setDateFilter: (df: DateFilterOption) => void;
  isStatsFilterOpen: boolean;
  setIsStatsFilterOpen: (open: boolean) => void;
  selectedStatFilterIds: string[];
  onToggleStatFilter: (stat: StatFilterDef) => void;
  onClearAllFilters: () => void;
  onClearStatsOnly: () => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  sortBy: SortOption;
  setSortBy: (sb: SortOption) => void;
  setCurrentPage: (page: number) => void;
}

const renderStatGlyph = (type: string, color: string) => {
  switch (type) {
    case 'plant':
    case 'crit':
    case 'star':
    case 'ini':
      return <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'fire':
      return <Flame className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'water':
      return <Droplet className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'air':
    case 'dodge':
      return <Wind className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'zap':
      return <Zap className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'arrow':
      return <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'sword':
    case 'fist':
    case 'caza':
      return <Sword className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'target':
      return <Target className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'pm':
      return <Footprints className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'eye':
      return <Eye className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'invo':
    case 'shield':
    case 'lock':
      return <Shield className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'moon':
      return <Moon className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    case 'heart':
    case 'heal':
      return <Heart className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
    default:
      return <CircleDot className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
  }
};

const renderStatButtonIcon = (stat: StatFilterDef) => {
  const rune = stat.runeId ? BASE_RUNES_BY_ID[stat.runeId] : null;
  const iconId = rune?.iconId || stat.iconId || stat.runeId;
  const primaryUrl = iconId ? `https://api.dofusdb.fr/img/items/${iconId}.png` : null;

  if (primaryUrl) {
    return (
      <img
        src={primaryUrl}
        alt={stat.name}
        className="w-4 h-4 object-contain shrink-0"
        loading="lazy"
        onError={(e) => {
          (e.currentTarget as HTMLElement).style.display = 'none';
        }}
      />
    );
  }
  return renderStatGlyph(stat.glyphType, stat.color);
};

const StatColumnGroup: React.FC<{
  title: string;
  stats: StatFilterDef[];
  colsClass: string;
  selectedStatFilterIds: string[];
  onToggleStatFilter: (stat: StatFilterDef) => void;
}> = ({ title, stats, colsClass, selectedStatFilterIds, onToggleStatFilter }) => (
  <div className="bg-slate-950 border border-slate-800 rounded p-2.5 space-y-2">
    <h4 className="text-slate-300 font-semibold text-[11px] uppercase tracking-wider pb-1 border-b border-slate-800">
      {title}
    </h4>
    <div className={`grid ${colsClass} gap-1`}>
      {stats.map((stat) => {
        const isSelected = selectedStatFilterIds.includes(stat.id);
        return (
          <button
            key={stat.id}
            onClick={() => onToggleStatFilter(stat)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-sm text-xs font-medium transition-colors text-left cursor-pointer border ${
              isSelected
                ? 'bg-amber-500 text-slate-950 border-amber-500 font-semibold'
                : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
            }`}
            title={stat.name}
          >
            {renderStatButtonIcon(stat)}
            <span className="truncate text-xs">{stat.name}</span>
          </button>
        );
      })}
    </div>
  </div>
);

export const CrushingCatalogFilters: React.FC<CrushingCatalogFiltersProps> = ({
  selectedSlots,
  onToggleSlot,
  minLevel,
  setMinLevel,
  maxLevel,
  setMaxLevel,
  minCoeff,
  setMinCoeff,
  maxCoeff,
  setMaxCoeff,
  dateFilter,
  setDateFilter,
  isStatsFilterOpen,
  setIsStatsFilterOpen,
  selectedStatFilterIds,
  onToggleStatFilter,
  onClearAllFilters,
  onClearStatsOnly,
  searchQuery,
  setSearchQuery,
  sortBy,
  setSortBy,
  setCurrentPage,
}) => {
  const hasFilters =
    selectedSlots.length > 0 ||
    minLevel !== '' ||
    maxLevel !== '' ||
    minCoeff !== '' ||
    maxCoeff !== '' ||
    selectedStatFilterIds.length > 0 ||
    dateFilter !== 'all' ||
    searchQuery !== '';

  return (
    <div className="dofus-card space-y-2.5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pb-2.5 border-b border-slate-800 text-xs">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative w-full sm:w-64">
            <input
              type="text"
              placeholder="Buscar equipable por nombre..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded px-2 py-1 font-mono">
            <span className="font-sans text-[11px] text-slate-400">Nv:</span>
            <input
              type="number"
              min="1"
              max="200"
              placeholder="1"
              value={minLevel}
              onChange={(e) => {
                setMinLevel(
                  e.target.value === ''
                    ? ''
                    : Math.max(1, Math.min(200, Number(e.target.value)))
                );
                setCurrentPage(1);
              }}
              className="w-11 bg-transparent text-center text-slate-200 focus:outline-none"
            />
            <span className="text-slate-500">-</span>
            <input
              type="number"
              min="1"
              max="200"
              placeholder="200"
              value={maxLevel}
              onChange={(e) => {
                setMaxLevel(
                  e.target.value === ''
                    ? ''
                    : Math.max(1, Math.min(200, Number(e.target.value)))
                );
                setCurrentPage(1);
              }}
              className="w-11 bg-transparent text-center text-slate-200 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded px-2 py-1 font-mono">
            <span className="font-sans text-[11px] text-slate-400">Coef%:</span>
            <input
              type="number"
              min="1"
              max="2000"
              placeholder="Mín"
              value={minCoeff}
              onChange={(e) => {
                setMinCoeff(
                  e.target.value === ''
                    ? ''
                    : Math.max(1, Math.min(2000, Number(e.target.value)))
                );
                setCurrentPage(1);
              }}
              className="w-12 bg-transparent text-center text-slate-200 focus:outline-none"
            />
            <span className="text-slate-500">-</span>
            <input
              type="number"
              min="1"
              max="2000"
              placeholder="Máx"
              value={maxCoeff}
              onChange={(e) => {
                setMaxCoeff(
                  e.target.value === ''
                    ? ''
                    : Math.max(1, Math.min(2000, Number(e.target.value)))
                );
                setCurrentPage(1);
              }}
              className="w-12 bg-transparent text-center text-slate-200 focus:outline-none"
            />
          </div>

          <select
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value as DateFilterOption);
              setCurrentPage(1);
            }}
            className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs font-medium text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="all">Fecha: Todo</option>
            <option value="today">Hoy (&lt;24h)</option>
            <option value="3days">Últimos 3 días</option>
            <option value="week">Última semana</option>
            <option value="month">Último mes</option>
            <option value="custom_only">Con Coef Guardado</option>
            <option value="default_only">Sin Registrar (100%)</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200 font-medium focus:outline-none cursor-pointer"
          >
            <option value="profit_desc">Orden: Mayor Beneficio Neto</option>
            <option value="coeff_desc">Orden: Mayor Coeficiente (%)</option>
            <option value="roi_desc">Orden: Mayor Rentabilidad (% ROI)</option>
            <option value="breakeven_asc">Orden: Menor Coef. Rentable</option>
            <option value="cost_asc">Orden: Menor Costo Fabricación</option>
            <option value="level_desc">Orden: Nivel (200 a 1)</option>
            <option value="date_desc">Orden: Más Reciente</option>
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsStatsFilterOpen(!isStatsFilterOpen)}
            className={`dofus-btn-subtle flex items-center gap-1.5 py-1.5 px-2.5 ${
              selectedStatFilterIds.length > 0 ? 'border-amber-500 text-amber-400' : ''
            }`}
          >
            <span>Estadísticas</span>
            {selectedStatFilterIds.length > 0 && (
              <span className="font-mono font-bold">({selectedStatFilterIds.length})</span>
            )}
            {isStatsFilterOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          {hasFilters && (
            <button
              onClick={onClearAllFilters}
              className="dofus-btn-subtle flex items-center gap-1 py-1.5 px-2.5 text-rose-400"
              title="Limpiar todos los filtros"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpiar</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 max-w-full text-xs">
        <button
          onClick={() => onToggleSlot('all')}
          className={`px-2.5 py-1 rounded-sm font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer border ${
            selectedSlots.length === 0
              ? 'bg-amber-500 text-slate-950 border-amber-500 font-semibold'
              : 'bg-slate-950 text-slate-300 hover:text-slate-200 border-slate-800'
          }`}
        >
          Todos
        </button>
        {EQUIPMENT_SLOTS.filter((s) => s.id !== 'all').map((slot) => {
          const Icon = slot.icon;
          const isSelected = selectedSlots.includes(slot.id);
          return (
            <button
              key={slot.id}
              onClick={() => onToggleSlot(slot.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-sm font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer border ${
                isSelected
                  ? 'bg-amber-500 text-slate-950 border-amber-500 font-semibold'
                  : 'bg-slate-950 text-slate-300 hover:text-slate-200 border-slate-800'
              }`}
            >
              <Icon className={`w-3 h-3 ${isSelected ? 'text-slate-950' : 'text-slate-400'}`} />
              <span>{slot.label}</span>
            </button>
          );
        })}
      </div>

      {isStatsFilterOpen && (
        <div className="pt-2 border-t border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-400">
              Filtrar por estadística o runa del objeto:
            </span>
            {selectedStatFilterIds.length > 0 && (
              <button
                onClick={onClearStatsOnly}
                className="text-xs font-medium text-rose-400 hover:underline cursor-pointer"
              >
                Limpiar estadísticas ({selectedStatFilterIds.length})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <StatColumnGroup
              title="Daños"
              stats={STAT_FILTERS_DAMAGES}
              colsClass="grid-cols-2"
              selectedStatFilterIds={selectedStatFilterIds}
              onToggleStatFilter={onToggleStatFilter}
            />
            <StatColumnGroup
              title="Resistencias"
              stats={STAT_FILTERS_RESISTANCES}
              colsClass="grid-cols-2"
              selectedStatFilterIds={selectedStatFilterIds}
              onToggleStatFilter={onToggleStatFilter}
            />
            <StatColumnGroup
              title="Características"
              stats={STAT_FILTERS_CHARACTERISTICS}
              colsClass="grid-cols-3"
              selectedStatFilterIds={selectedStatFilterIds}
              onToggleStatFilter={onToggleStatFilter}
            />
          </div>
        </div>
      )}

      {(selectedStatFilterIds.length > 0 || selectedSlots.length > 0) && (
        <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-slate-400 mr-1">Activos:</span>
            {selectedSlots.map((slotId) => {
              const slotDef = EQUIPMENT_SLOTS.find((s) => s.id === slotId);
              if (!slotDef) return null;
              return (
                <button
                  key={slotId}
                  onClick={() => onToggleSlot(slotId)}
                  className="inline-flex items-center gap-1 bg-slate-900 text-slate-200 px-2 py-0.5 rounded-sm text-xs border border-slate-800 cursor-pointer"
                >
                  <span>{slotDef.label}</span>
                  <X className="w-3 h-3 text-slate-400" />
                </button>
              );
            })}

            {selectedStatFilterIds.map((statId) => {
              const statDef = ALL_STAT_FILTERS.find((s) => s.id === statId);
              if (!statDef) return null;
              return (
                <button
                  key={statId}
                  onClick={() => onToggleStatFilter(statDef)}
                  className="inline-flex items-center gap-1 bg-slate-900 text-slate-200 px-2 py-0.5 rounded-sm text-xs border border-slate-800 cursor-pointer"
                >
                  {renderStatButtonIcon(statDef)}
                  <span>{statDef.name}</span>
                  <X className="w-3 h-3 text-slate-400" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
