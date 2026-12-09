import React, { useState, useEffect } from 'react';
import { ActiveTab, Sidebar } from './Sidebar';
import { TopHeader } from './TopHeader';
import { getSectionByTab } from './p3rNavConfig';
import {
  getStoredBankInventory,
  getShoppingList,
} from '../../services/dofusDbService';
import { playP3rSfx } from '../../utils/p3rSfx';

const COLLAPSED_KEY = 'dofus_sidebar_collapsed_v1';

interface AppShellProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  setActiveTab,
  children,
  footer,
}) => {
  const [collapsed, setCollapsedState] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && localStorage.getItem(COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [mobileOpen, setMobileOpen] = useState(false);
  const [shoppingCount, setShoppingCount] = useState(getShoppingList().length);
  const [bankCount, setBankCount] = useState(getStoredBankInventory().length);

  const activeSection = getSectionByTab(activeTab);

  const setCollapsed = (v: boolean) => {
    setCollapsedState(v);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(COLLAPSED_KEY, String(v));
      }
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    const hydrate = () => {
      setShoppingCount(getShoppingList().length);
      setBankCount(getStoredBankInventory().length);
    };
    window.addEventListener('dofus_database_updated', hydrate);
    window.addEventListener('dofus_shopping_list_updated', hydrate);
    window.addEventListener('dofus_bank_inventory_updated', hydrate);
    return () => {
      window.removeEventListener('dofus_database_updated', hydrate);
      window.removeEventListener('dofus_shopping_list_updated', hydrate);
      window.removeEventListener('dofus_bank_inventory_updated', hydrate);
    };
  }, []);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 768) setMobileOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileOpen) setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const badgeBySubTab: Partial<Record<ActiveTab, number>> = {
    bank: bankCount,
    shopping: shoppingCount,
  };

  return (
    <div className="app-layout">
      <div className="p3r-backdrop" aria-hidden="true">
        <div className="p3r-plane-primary" />
        <div className="p3r-plane-secondary" />
        <div className="p3r-watermark">{activeSection.watermark}</div>
      </div>

      <div key={`wipe-a-${activeTab}`} className="p3r-wipe-a" aria-hidden="true" />
      <div key={`wipe-b-${activeTab}`} className="p3r-wipe-b" aria-hidden="true" />

      <TopHeader
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
      />

      {mobileOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="app-body">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          collapsed={collapsed}
          setCollapsed={setCollapsed}
          mobileOpen={mobileOpen}
          setMobileOpen={setMobileOpen}
        />

        <main
          className={`app-main${collapsed ? ' sidebar-collapsed' : ''}`}
          id="main-content"
        >
          {activeSection.subTabs.length > 1 && (
            <div className="p3r-subtab-bar" role="tablist" aria-label={`Subsecciones de ${activeSection.label}`}>
              {activeSection.subTabs.map((sub) => {
                const isSubActive = sub.id === activeTab;
                const badge = badgeBySubTab[sub.id] ?? 0;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    role="tab"
                    aria-selected={isSubActive}
                    onClick={() => {
                      if (!isSubActive) {
                        playP3rSfx('switch');
                        setActiveTab(sub.id);
                      }
                    }}
                    className={`p3r-subtab${isSubActive ? ' active' : ''}`}
                  >
                    <span>{sub.label}</span>
                    {badge > 0 && (
                      <span className="p3r-subtab-badge">{badge > 99 ? '99+' : badge}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {children}
        </main>
      </div>

      {footer && (
        <div className={`app-footer${collapsed ? ' sidebar-collapsed' : ''}`}>
          {footer}
        </div>
      )}
    </div>
  );
};
