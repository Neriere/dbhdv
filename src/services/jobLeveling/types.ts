import type { CraftableItem } from "../dofusDbService";
import { getItemById } from "../dofusDbService";
import { USER_JOBS_DEFINITIONS, type JobConfigDefinition } from "../userJobsService";
import type { DofusRecipe } from "../../types";

export type JobOptimizerStrategy =
  | "mixed_budget"
  | "mixed_profit"
  | "mixed"
  | "low_budget"
  | "profit"
  | "high_turnover"
  | "fastest"
  | "consumables_only"
  | "crush_runes";

export interface SelectedCraftEntry {
  recipe: DofusRecipe;
  item: CraftableItem;
  amount: number;
  destination?: "sell" | "crush";
  runesEstimateUnit?: number;
  totalRunesEstimate?: number;
  xpGained: number;
  craftCostUnit: number;
  totalCraftCost: number;
  marketPriceUnit: number;
  netSaleUnit: number;
  totalNetSale: number;
  sebuscalinesPerCraft: number;
  totalSebuscalines: number;
  sebuscalinesValueUnit: number;
  totalSebuscalinesValue: number;
  totalRevenueUnit: number;
  totalRevenue: number;
  profitUnit: number;
  totalProfit: number;
  avgDailySales: number;
  turnoverRating: "alta" | "media" | "baja" | null;
  daysToSell: number | null;
  requiresByc: boolean;
  requiresPebbles: boolean;
  phaseIndex?: number;
  isLevelInsufficient?: boolean;
  levelRequired?: number;
  levelAtCraft?: number;
}

export interface LevelTier {
  tierIndex: number;
  fromLevel: number;
  toLevel: number;
  requiredXp: number;
}

export interface JobPlanPhase {
  phaseIndex: number;
  fromLevel: number;
  toLevel: number;
  startXp: number;
  targetXp: number;
  requiredXp: number;
  xpGained: number;
  crafts: SelectedCraftEntry[];
  totalInvestment: number;
  totalNetRevenue: number;
  totalSebuscalines?: number;
  totalSebuscalinesValue?: number;
  netProfitOrLoss: number;
}

export interface ConsolidatedMaterial {
  itemId: number;
  name: string;
  iconId: number;
  quantity: number;
  unitPrice: number;
  totalCost: number;
  isByc: boolean;
  bycMethod?: "direct" | "fragments" | "map";
  sebuscalinesEarned?: number;
  sebuscalinesValue?: number;
}

export interface JobPlanState {
  jobId: number;
  jobNameEs: string;
  startingLevel: number;
  startingXp: number;
  targetLevel: number;
  targetXp: number;
  actualLevel: number;
  actualXp: number;
  totalXpGained: number;
  xpMultiplier: number;
  isBoostedServer: boolean;
  strategy: JobOptimizerStrategy;
  maxDailyAbsorptionRatio: number;
  excludeByc: boolean;
  excludePebbles: boolean;
  maxCostPerCraft: number;
  phases: JobPlanPhase[];
  selectedCrafts: SelectedCraftEntry[];
  materialsNeeded: ConsolidatedMaterial[];
  summary: {
    totalCrafts: number;
    totalInvestment: number;
    totalNetRevenue: number;
    totalSebuscalines?: number;
    totalSebuscalinesValue?: number;
    netProfitOrLoss: number;
    globalKamasPerXp: number;
    estimatedDaysToSell: number;
  };
  lastUpdated: number;
}

export interface AutoOptimizeOptions {
  jobId: number;
  startingLevel: number;
  targetLevel: number;
  strategy: JobOptimizerStrategy;
  startingXp?: number;
  xpMultiplier?: number;
  isBoostedServer?: boolean;
  maxDailyAbsorptionRatio?: number;
  excludeByc?: boolean;
  excludePebbles?: boolean;
  maxCostPerCraft?: number;
}

export const SUPPORTED_JOB_IDS: number[] = [
  26, 28, 41, 2, 24, 36,
  16, 27, 15, 11, 13, 60, 65, 101,
];

export const SUPPORTED_JOBS: JobConfigDefinition[] = USER_JOBS_DEFINITIONS.filter(
  (j) => SUPPORTED_JOB_IDS.includes(j.id),
);

export const PEBBLE_TYPE_ID = 152;
export const KNOWN_PEBBLE_IDS = new Set([
  12737, 12738, 12740, 13365, 13366, 13367, 18766, 23244, 23944, 29444,
]);

export function isPebbleResource(itemId: number): boolean {
  if (KNOWN_PEBBLE_IDS.has(itemId)) return true;
  const item = getItemById(itemId);
  return item?.typeId === PEBBLE_TYPE_ID || item?.type?.id === PEBBLE_TYPE_ID;
}
