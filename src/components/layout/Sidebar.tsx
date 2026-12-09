import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  getStoredBankInventory,
  getShoppingList,
} from '../../services/dofusDbService';
import { playP3rSfx } from '../../utils/p3rSfx';
import {
  ActiveTab,
  P3R_SECTIONS,
  P3rSectionId,
  getSectionByTab,
} from './p3rNavConfig';

export type { ActiveTab };

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  collapsed: boolean;
  setCollapsed: (v: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  collapsed,
  setCollapsed,
  mobileOpen,
  setMobileOpen,
}) => {
  const [shoppingCount, setShoppingCount] = useState(getShoppingList().length);
  const [bankCount, setBankCount] = useState(getStoredBankInventory().length);
  const [hoveredSection, setHoveredSection] = useState<P3rSectionId | null>(null);
  const [lastTabBySection, setLastTabBySection] = useState<Partial<Record<P3rSectionId, ActiveTab>>>({});
  const [wedgeStyle, setWedgeStyle] = useState<{ top: number; height: number; opacity: number }>({
    top: 0,
    height: 44,
    opacity: 0,
  });

  const navRef = useRef<HTMLElement | null>(null);
  const sectionRefs = useRef<Partial<Record<P3rSectionId, HTMLButtonElement | null>>>({});

  const activeSection = getSectionByTab(activeTab);
  const targetSectionId = hoveredSection ?? activeSection.id;

  useEffect(() => {
    setLastTabBySection((prev) => ({
      ...prev,
      [activeSection.id]: activeTab,
    }));
  }, [activeSection.id, activeTab]);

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

  useLayoutEffect(() => {
    const updateWedge = () => {
      const btn = sectionRefs.current[targetSectionId];
      const nav = navRef.current;
      if (!btn || !nav) return;
      const btnRect = btn.getBoundingClientRect();
      const navRect = nav.getBoundingClientRect();
      setWedgeStyle({
        top: btnRect.top - navRect.top + nav.scrollTop,
        height: btnRect.height,
        opacity: 1,
      });
    };
    updateWedge();
    window.addEventListener('resize', updateWedge);
    return () => window.removeEventListener('resize', updateWedge);
  }, [targetSectionId, collapsed, mobileOpen]);

  const inventoryBadge = bankCount + shoppingCount;

  const handleSelectSection = (sectionId: P3rSectionId) => {
    const section = P3R_SECTIONS.find((s) => s.id === sectionId);
    if (!section) return;
    const nextTab = lastTabBySection[sectionId] || section.subTabs[0].id;
    if (nextTab !== activeTab) {
      playP3rSfx('switch');
    }
    setActiveTab(nextTab);
    setMobileOpen(false);
  };

  return (
    <aside
      className={`sidebar${collapsed ? ' collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`}
      aria-label="Navegación principal"
    >
      <nav
        ref={navRef}
        className="sidebar-scroll"
        onMouseLeave={() => setHoveredSection(null)}
        onScroll={() => {
          const btn = sectionRefs.current[targetSectionId];
          const nav = navRef.current;
          if (!btn || !nav) return;
          const btnRect = btn.getBoundingClientRect();
          const navRect = nav.getBoundingClientRect();
          setWedgeStyle({
            top: btnRect.top - navRect.top + nav.scrollTop,
            height: btnRect.height,
            opacity: 1,
          });
        }}
      >
        <div
          className="p3r-sidebar-wedge"
          style={{
            top: `${wedgeStyle.top}px`,
            height: `${wedgeStyle.height}px`,
            opacity: wedgeStyle.opacity,
          }}
          aria-hidden="true"
        />

        {P3R_SECTIONS.map((section) => {
          const Icon = section.icon;
          const isCurrentSection = activeSection.id === section.id;
          const isUnderWedge = targetSectionId === section.id;
          const badge = section.id === 'inventario' ? inventoryBadge : 0;

          return (
            <button
              key={section.id}
              ref={(el) => {
                sectionRefs.current[section.id] = el;
              }}
              id={`sidebar-sec-${section.id}`}
              type="button"
              onClick={() => handleSelectSection(section.id)}
              onMouseEnter={() => {
                if (hoveredSection !== section.id) {
                  setHoveredSection(section.id);
                  if (!isCurrentSection) playP3rSfx('hover');
                }
              }}
              title={collapsed ? section.label : undefined}
              aria-current={isCurrentSection ? 'page' : undefined}
              className={`p3r-nav-item${isUnderWedge ? ' under-wedge' : ''}`}
            >
              <span className="sidebar-item-index">{section.index}</span>
              <Icon className="sidebar-item-icon" />
              <span className="sidebar-item-label">{section.label}</span>
              {badge > 0 && (
                <span className="sidebar-badge">{badge > 99 ? '99+' : badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        className="sidebar-collapse-btn"
        onClick={() => {
          playP3rSfx(collapsed ? 'open' : 'close');
          setCollapsed(!collapsed);
        }}
        title={collapsed ? 'Expandir menú' : 'Colapsar menú'}
        aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
      >
        {collapsed ? (
          <ChevronRight className="w-4 h-4 shrink-0" />
        ) : (
          <>
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span className="sidebar-collapse-btn-text">Contraer menú</span>
          </>
        )}
      </button>
    </aside>
  );
};
