import rawItemSets from "../data/generated/itemSetsData.json";
import type { DofusItemSetSummary } from "../types";

export interface DetectedBuildSet {
  setId: number;
  nameEs: string;
  nameFr: string;
  equippedCount: number;
  totalPieces: number;
  equippedItemIds: number[];
  hasActiveBonus: boolean;
}

const ITEM_SETS = rawItemSets as unknown as DofusItemSetSummary[];

const SETS_BY_ID = new Map<number, DofusItemSetSummary>();
const ITEM_TO_SET_ID = new Map<number, number>();

for (const setEntry of ITEM_SETS) {
  if (!setEntry || !setEntry.id) continue;
  SETS_BY_ID.set(setEntry.id, setEntry);
  for (const itemId of setEntry.itemIds || []) {
    if (itemId > 0 && !ITEM_TO_SET_ID.has(itemId)) {
      ITEM_TO_SET_ID.set(itemId, setEntry.id);
    }
  }
}

export function getItemSetById(setId: number): DofusItemSetSummary | undefined {
  return SETS_BY_ID.get(setId);
}

export function getItemSetForItem(itemId: number): DofusItemSetSummary | undefined {
  const setId = ITEM_TO_SET_ID.get(itemId);
  return setId !== undefined ? SETS_BY_ID.get(setId) : undefined;
}

export function detectSetsInBuild(itemIds: number[]): DetectedBuildSet[] {
  const grouped = new Map<number, Set<number>>();
  for (const itemId of itemIds) {
    if (!itemId || itemId <= 0) continue;
    const setId = ITEM_TO_SET_ID.get(itemId);
    if (setId === undefined) continue;
    if (!grouped.has(setId)) {
      grouped.set(setId, new Set<number>());
    }
    grouped.get(setId)!.add(itemId);
  }

  const detected: DetectedBuildSet[] = [];
  for (const [setId, eqSet] of grouped.entries()) {
    const def = SETS_BY_ID.get(setId);
    if (!def) continue;
    const equippedItemIds = Array.from(eqSet);
    const equippedCount = equippedItemIds.length;
    detected.push({
      setId,
      nameEs: def.nameEs,
      nameFr: def.nameFr,
      equippedCount,
      totalPieces: def.itemIds.length,
      equippedItemIds,
      hasActiveBonus: equippedCount >= 2,
    });
  }

  return detected.sort((a, b) => {
    if (b.equippedCount !== a.equippedCount) {
      return b.equippedCount - a.equippedCount;
    }
    return a.nameEs.localeCompare(b.nameEs, "es");
  });
}

export function formatDropMonstersSummary(
  item?: { dropMonsters?: string[]; dropMonstersCount?: number } | null,
): { label: string; title: string } | null {
  const monsters = item?.dropMonsters;
  if (!Array.isArray(monsters) || monsters.length === 0) {
    return null;
  }
  const totalCount =
    typeof item?.dropMonstersCount === "number" && item.dropMonstersCount > 0
      ? item.dropMonstersCount
      : monsters.length;
  const title = monsters.join(", ");

  if (totalCount > 50) {
    return {
      label: `Drop global (${totalCount.toLocaleString("es-ES")} monstruos)`,
      title,
    };
  }

  const preview = monsters.slice(0, 2).join(", ");
  const extra = totalCount - Math.min(2, monsters.length);
  return {
    label: extra > 0 ? `Drop: ${preview} (+${extra})` : `Drop: ${preview}`,
    title,
  };
}
