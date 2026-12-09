import React from 'react';
import { Coins, Sparkles } from 'lucide-react';
import { MainTab } from './types';
import { P3rSectionHeader } from '../layout/P3rSectionHeader';
import { playP3rSfx } from '../../utils/p3rSfx';

interface ConsumablesHeaderProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
}

export const ConsumablesHeader: React.FC<ConsumablesHeaderProps> = ({
  activeTab,
  onTabChange,
}) => {
  return (
    <div className="space-y-3">
      <P3rSectionHeader
        index="04.2"
        category="UTILIDADES"
        title="PERGAMINOS Y CONSUMIBLES"
        subtitle="Conversión de Sebuscalines en pergaminos de característica y consumibles de recolección"
        rightSlot={
          <div className="p3r-seg-group">
            <button
              type="button"
              onClick={() => {
                playP3rSfx('switch');
                onTabChange('scrolls');
              }}
              className={`p3r-seg-btn flex items-center gap-2${activeTab === 'scrolls' ? ' active' : ''}`}
            >
              <Coins className="w-3.5 h-3.5" />
              <span>Pergaminos y Sebuscalines (25)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playP3rSfx('switch');
                onTabChange('consumables');
              }}
              className={`p3r-seg-btn flex items-center gap-2${activeTab === 'consumables' ? ' active' : ''}`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Consumibles de Oficios (83)</span>
            </button>
          </div>
        }
      />
    </div>
  );
};
