import { DofusItem } from '../../types';

export interface RecipeCalculatorProps {
  initialSelectedItem?: DofusItem | null;
  onSelectForCrushing?: (item: DofusItem) => void;
}

export interface ItemMetrics {
  cost: number;
  salePrice: number;
  netProfit: number;
  roi: number;
  missingIngredientsCount: number;
  hasFullIngredientPrices: boolean;
  avgDailySales: number;
  hasSalesData: boolean;
  expectedDailyFlow: number;
  daysToSell: number | null;
  turnoverRating: 'alta' | 'media' | 'baja' | null;
  turnoverLabel: string | null;
}

export const getJobBadgeStyle = (_jobName: string): string => {
  return 'bg-slate-950 border-slate-800 text-slate-300';
};
