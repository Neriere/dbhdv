import React, { useState, useEffect, useRef } from 'react';
import { Coins, Briefcase, Menu, X, Volume2, VolumeX, SlidersHorizontal } from 'lucide-react';
import {
  getActivePriceProfileId,
  getPriceProfiles,
  setActiveLocalPriceProfile,
  getStoredTheme,
  setStoredTheme,
} from '../../services/dofusDbService';
import { DofusTheme } from '../../types';
import { groupPriceProfilesByCategory } from '../../utils/serverUtils';
import { useUserJobs } from '../../hooks/useUserJobs';
import { UserJobsModal } from '../common/UserJobsModal';
import { ActiveTab } from './Sidebar';
import {
  P3R_THEME_PRESETS,
  applyP3rThemeToRoot,
  getStoredCustomThemeColor,
  setStoredCustomThemeColor,
} from '../../utils/p3rTheme';
import {
  isP3rSfxEnabled,
  playP3rSfx,
  setP3rSfxEnabled,
} from '../../utils/p3rSfx';

function useSnifferStatus() {
  const [lastSync, setLastSync] = useState<number | null>(null);
  useEffect(() => {
    const handler = () => setLastSync(Date.now());
    window.addEventListener('dofus_database_updated', handler);
    return () => window.removeEventListener('dofus_database_updated', handler);
  }, []);
  const isActive = lastSync !== null && Date.now() - lastSync < 5 * 60 * 1000;
  const relativeTime = lastSync
    ? (() => {
        const mins = Math.round((Date.now() - lastSync) / 60000);
        if (mins < 1) return 'ahora';
        if (mins === 1) return 'hace 1m';
        return `hace ${mins}m`;
      })()
    : null;
  return { isActive, relativeTime };
}

interface TopHeaderProps {
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  mobileOpen,
  setMobileOpen,
  setActiveTab,
}) => {
  const [profiles, setProfiles] = useState(getPriceProfiles());
  const [activeProfileId, setActiveProfileId] = useState(getActivePriceProfileId());
  const [currentTheme, setCurrentTheme] = useState<DofusTheme>(getStoredTheme());
  const [customHex, setCustomHex] = useState<string>(getStoredCustomThemeColor());
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(isP3rSfxEnabled());
  const [isJobsModalOpen, setIsJobsModalOpen] = useState(false);
  const [isSystemOpen, setIsSystemOpen] = useState(false);
  const systemPopoverRef = useRef<HTMLDivElement | null>(null);
  const systemBtnRef = useRef<HTMLButtonElement | null>(null);

  const { isActive: snifferActive, relativeTime: snifferTime } = useSnifferStatus();
  const { isEnabled: isJobsEnabled } = useUserJobs();

  useEffect(() => {
    const hydrate = () => {
      setProfiles(getPriceProfiles());
      setActiveProfileId(getActivePriceProfileId());
    };
    const handleThemeChange = (e: CustomEvent<DofusTheme>) => {
      if (e.detail) {
        setCurrentTheme(e.detail);
        applyP3rThemeToRoot(e.detail, getStoredCustomThemeColor());
      }
    };
    const handleSfxChange = (e: CustomEvent<boolean>) => {
      if (typeof e.detail === 'boolean') {
        setSfxEnabled(e.detail);
      }
    };

    applyP3rThemeToRoot(currentTheme, customHex);
    window.addEventListener('dofus_database_updated', hydrate);
    window.addEventListener('dofus_theme_updated', handleThemeChange as EventListener);
    window.addEventListener('dofus_sfx_updated', handleSfxChange as EventListener);
    return () => {
      window.removeEventListener('dofus_database_updated', hydrate);
      window.removeEventListener('dofus_theme_updated', handleThemeChange as EventListener);
      window.removeEventListener('dofus_sfx_updated', handleSfxChange as EventListener);
    };
  }, [currentTheme, customHex]);

  useEffect(() => {
    if (!isSystemOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        systemPopoverRef.current &&
        !systemPopoverRef.current.contains(target) &&
        systemBtnRef.current &&
        !systemBtnRef.current.contains(target)
      ) {
        setIsSystemOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSystemOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isSystemOpen]);

  const handleProfileChange = async (id: number) => {
    playP3rSfx('switch');
    try {
      await setActiveLocalPriceProfile(id);
    } catch (e) {
      console.error('Error cambiando perfil:', e);
    }
  };

  const handleThemeSelect = (theme: DofusTheme) => {
    playP3rSfx('switch');
    setCurrentTheme(theme);
    setStoredTheme(theme);
    applyP3rThemeToRoot(theme, customHex);
  };

  const handleCustomColorChange = (hex: string) => {
    const normalized = setStoredCustomThemeColor(hex);
    setCustomHex(normalized);
    setCurrentTheme('p3r_custom');
    setStoredTheme('p3r_custom');
    applyP3rThemeToRoot('p3r_custom', normalized);
  };

  const handleToggleSfx = () => {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    setP3rSfxEnabled(next);
    if (next) playP3rSfx('switch');
  };

  const activeSwatchColor =
    currentTheme === 'p3r_custom'
      ? customHex
      : P3R_THEME_PRESETS.find((t) => t.value === currentTheme)?.hex || '#00bbff';

  return (
    <>
      <header className="top-header">
        <div className="p3r-brand-block">
          <button
            type="button"
            className="hamburger-btn"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <button
            type="button"
            className="top-header-brand"
            onClick={() => setActiveTab('recipes')}
            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
            aria-label="Ir a Recetas"
          >
            <div className="top-header-logo">
              <Coins className="w-4 h-4" style={{ color: 'var(--c-ink-on-accent)' }} />
            </div>
            <div className="flex items-center gap-2">
              <h1 className="top-header-title">
                DB<span>HDV</span>
              </h1>
              <span className="p3r-version-tag hidden sm:inline-block">3.8</span>
            </div>
          </button>
        </div>

        <div className="top-header-spacer" />

        <div className="top-header-controls">
          <div
            className={`sniffer-pill ${snifferActive ? 'active' : 'inactive'}`}
            title={snifferActive ? `Última sincronización: ${snifferTime}` : 'Captura de red inactiva'}
          >
            <span className="sniffer-pill-dot" />
            <span className="hidden md:inline">
              {snifferActive ? `Captura: ${snifferTime}` : 'Captura inactiva'}
            </span>
          </div>

          <div className="top-header-divider" />

          <button
            type="button"
            id="btn-mis-oficios"
            onClick={() => {
              playP3rSfx('open');
              setIsJobsModalOpen(true);
            }}
            title="Configurar niveles de oficio y filtro global"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
              isJobsEnabled
                ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300'
                : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
            }`}
          >
            <Briefcase className={`w-3.5 h-3.5 shrink-0 ${isJobsEnabled ? 'text-emerald-400' : 'text-amber-400'}`} />
            <span className="hidden sm:inline">Mis Oficios</span>
            <span
              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 leading-none ${
                isJobsEnabled ? 'bg-emerald-700 text-white' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {isJobsEnabled ? 'ACTIVO' : 'OFF'}
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            <select
              value={activeProfileId}
              onChange={(e) => {
                const id = Number(e.target.value);
                setActiveProfileId(id);
                void handleProfileChange(id);
              }}
              className="p3r-input w-[115px] sm:w-[140px] px-2.5 py-1.5 text-xs font-bold cursor-pointer"
              title="Seleccionar servidor de Dofus"
              aria-label="Servidor de Dofus"
            >
              {groupPriceProfilesByCategory(profiles).map((group) => (
                <optgroup
                  key={group.category}
                  label={group.label}
                  className="bg-slate-950 text-amber-400 font-semibold"
                >
                  {group.profiles.map((profile) => (
                    <option
                      key={profile.id}
                      value={profile.id}
                      className="bg-slate-900 text-slate-100 font-normal"
                    >
                      {profile.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="top-header-divider" />

          <button
            ref={systemBtnRef}
            type="button"
            onClick={() => {
              playP3rSfx(isSystemOpen ? 'close' : 'open');
              setIsSystemOpen((v) => !v);
            }}
            className={`p3r-system-btn${isSystemOpen ? ' open' : ''}`}
            aria-expanded={isSystemOpen}
            title="Configuración visual y sonido"
          >
            <span
              className="theme-swatch-dot"
              style={{ backgroundColor: activeSwatchColor }}
            />
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sistema</span>
          </button>
        </div>
      </header>

      {isSystemOpen && (
        <div ref={systemPopoverRef} className="p3r-system-popover" role="dialog" aria-label="Configuración de sistema">
          <div className="p3r-system-popover-head">
            <span>SISTEMA // TEMA Y AUDIO</span>
            <button
              type="button"
              onClick={() => {
                playP3rSfx('close');
                setIsSystemOpen(false);
              }}
              className="cursor-pointer hover:opacity-70"
              aria-label="Cerrar configuración"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 space-y-3">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 mb-2">
                Paleta de interfaz
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {P3R_THEME_PRESETS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => handleThemeSelect(t.value)}
                    className={`theme-swatch-btn${currentTheme === t.value ? ' active' : ''}`}
                  >
                    <span className="theme-swatch-dot" style={{ backgroundColor: t.hex }} />
                    <span>{t.label}</span>
                  </button>
                ))}
                <label className={`theme-swatch-btn${currentTheme === 'p3r_custom' ? ' active' : ''}`}>
                  <input
                    type="color"
                    value={customHex}
                    onChange={(e) => handleCustomColorChange(e.target.value)}
                    className="w-4 h-4 border-0 bg-transparent p-0 cursor-pointer"
                    aria-label="Color personalizado"
                  />
                  <span>Personal</span>
                </label>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">Efectos de sonido UI</span>
              <button
                type="button"
                onClick={handleToggleSfx}
                className={`p3r-seg-btn border border-slate-700 flex items-center gap-1.5${sfxEnabled ? ' active' : ''}`}
              >
                {sfxEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{sfxEnabled ? 'ON' : 'OFF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <UserJobsModal
        isOpen={isJobsModalOpen}
        onClose={() => {
          playP3rSfx('close');
          setIsJobsModalOpen(false);
        }}
        onSelectJobForOptimizer={(jobId) => {
          try {
            if (typeof window !== 'undefined') {
              const raw = localStorage.getItem('dofus_job_leveling_plan_v1');
              const plan = raw ? JSON.parse(raw) : {};
              localStorage.setItem('dofus_job_leveling_plan_v1', JSON.stringify({ ...plan, jobId }));
            }
          } catch {
            // ignore storage errors
          }
          setActiveTab('job_optimizer');
        }}
      />
    </>
  );
};
