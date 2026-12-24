import { getLocalizedText, cleanEffects } from "../helpers.js";
import { DOFUS_BASE_RUNES } from "../../../data/dofusRuneWeights.js";
import { CRAFTABLE_RUNES } from "../../../data/craftableRunesData.js";
import { PRESET_CRAFTABLE_ITEMS } from "../../../data/presetCraftableItems.js";
import type { DofusItem, DofusRecipe } from "../../../types.js";

export const SERVER_KNOWN_ITEMS: Record<number, Partial<DofusItem>> = {
  17994: {
    id: 17994,
    level: 200,
    typeId: 41,
    iconId: 179940,
    name: { es: "Lapa", fr: "Bernique", en: "Limpet" },
    type: { id: 41, superCategoryId: 9, name: { es: "Pescado", fr: "Poisson", en: "Fish" } },
  },
};

export function normalizeSpanishItem(rawInput: Record<string, unknown>): DofusItem {
  if (!rawInput) {
    return {
      id: 0,
      level: 1,
      typeId: 0,
      iconId: 0,
      name: { es: "Desconocido", fr: "Inconnu", en: "Unknown" },
      type: { id: 0, superCategoryId: 0, name: { es: "Desconocido", fr: "Inconnu", en: "Unknown" } },
      hasRecipe: false,
    };
  }

  let rawItem = rawInput;
  if (Array.isArray(rawInput.data) && rawInput.data.length > 0) {
    rawItem = rawInput.data[0] as Record<string, unknown>;
  } else if (rawInput.item && typeof rawInput.item === "object") {
    rawItem = rawInput.item as Record<string, unknown>;
  }

  const extractedId = Number(
    rawItem.ankama_id ??
      rawItem.ankamaId ??
      rawItem.id ??
      rawItem.m_id ??
      rawItem._id ??
      0,
  );

  const known = SERVER_KNOWN_ITEMS[extractedId];

  const rawName = rawItem.name ?? rawItem.title;
  let spanishName = getLocalizedText(rawName, "");
  if (!spanishName || spanishName.startsWith("Objeto #")) {
    if (known && typeof known.name === "object" && known.name?.es) {
      spanishName = known.name.es;
    } else {
      spanishName = `Objeto #${extractedId}`;
    }
  }

  const rawType = (rawItem.type ?? {}) as Record<string, unknown>;
  const typeId = Number(
    rawItem.typeId ?? rawItem.type_id ?? rawType.id ?? rawType.ankamaId ?? known?.typeId ?? 0,
  );
  let typeName = getLocalizedText(
    rawType.name ?? rawItem.typeName ?? rawItem.type_name ?? "",
    "",
  );
  if (!typeName && known?.type?.name && typeof known.type.name === "object" && known.type.name.es) {
    typeName = known.type.name.es;
  }
  const superCategoryId = Number(
    rawType.superCategoryId ?? rawType.super_category_id ?? known?.type?.superCategoryId ?? 0,
  );

  const superTypeId = Number(
    rawItem.superTypeId ??
      rawItem.super_type_id ??
      rawType.superTypeId ??
      rawType.super_type_id ??
      (rawType.superType as Record<string, unknown> | undefined)?.id ??
      0,
  );

  const iconId = Number(rawItem.iconId ?? rawItem.icon_id ?? known?.iconId ?? 0);

  const possibleEffects = cleanEffects(rawItem.possibleEffects);
  const effects = cleanEffects(rawItem.effects);

  const rawCraftRatio =
    typeof rawItem.craftXpRatio === "number"
      ? rawItem.craftXpRatio
      : typeof rawItem.craft_xp_ratio === "number"
        ? rawItem.craft_xp_ratio
        : typeof rawType.craftXpRatio === "number"
          ? rawType.craftXpRatio
          : undefined;

  const normalizedCraftXpRatio =
    rawCraftRatio !== undefined && rawCraftRatio >= 0
      ? rawCraftRatio > 10
        ? rawCraftRatio / 100
        : rawCraftRatio
      : undefined;

  const cleanItem: DofusItem = {
    id: extractedId,
    level: Number(rawItem.level ?? known?.level ?? 1),
    typeId,
    iconId,
    superTypeId: superTypeId || undefined,
    exchangeable: rawItem.exchangeable !== false,
    usable: Boolean(rawItem.usable),
    name: {
      es: spanishName,
      fr: getLocalizedText(
        rawName && typeof rawName === "object"
          ? (rawName as Record<string, unknown>).fr
          : known?.name && typeof known.name === "object" ? known.name.fr : "",
        spanishName,
      ),
      en: getLocalizedText(
        rawName && typeof rawName === "object"
          ? (rawName as Record<string, unknown>).en
          : known?.name && typeof known.name === "object" ? known.name.en : "",
        spanishName,
      ),
    },
    type: {
      id: typeId,
      superCategoryId,
      superTypeId: superTypeId || undefined,
      name: { es: typeName, fr: typeName, en: typeName },
    },
    hasRecipe: Boolean(rawItem.hasRecipe || rawItem.recipe || rawItem.craft),
    isIngredient: Boolean(rawItem.isIngredient),
    price: typeof rawItem.price === "number" ? rawItem.price : undefined,
    ...(normalizedCraftXpRatio !== undefined ? { craftXpRatio: normalizedCraftXpRatio } : {}),
    ...(typeof rawItem.craftConditionalCriterion === "string" && rawItem.craftConditionalCriterion
      ? { craftConditionalCriterion: rawItem.craftConditionalCriterion }
      : typeof rawItem.craft_conditional_criterion === "string" && rawItem.craft_conditional_criterion
        ? { craftConditionalCriterion: rawItem.craft_conditional_criterion }
        : {}),
    ...(typeof rawItem.craftVisibleCriterion === "string" && rawItem.craftVisibleCriterion
      ? { craftVisibleCriterion: rawItem.craftVisibleCriterion }
      : {}),
    ...(typeof rawItem.craftFeasibleCriterion === "string" && rawItem.craftFeasibleCriterion
      ? { craftFeasibleCriterion: rawItem.craftFeasibleCriterion }
      : {}),
    ...(possibleEffects ? { possibleEffects } : {}),
    ...(effects ? { effects } : {}),
    ...(Number(rawItem.itemSetId) > 0 ? { itemSetId: Number(rawItem.itemSetId) } : {}),
    ...(typeof rawItem.recyclingNuggets === "number" && rawItem.recyclingNuggets > 0
      ? { recyclingNuggets: rawItem.recyclingNuggets }
      : {}),
    ...(typeof rawItem.realWeight === "number" && rawItem.realWeight > 0
      ? { realWeight: rawItem.realWeight }
      : {}),
    ...(Array.isArray(rawItem.dropMonsters) && rawItem.dropMonsters.length > 0
      ? { dropMonsters: rawItem.dropMonsters.map(String) }
      : {}),
    ...(typeof rawItem.dropMonstersCount === "number" && rawItem.dropMonstersCount > 0
      ? { dropMonstersCount: rawItem.dropMonstersCount }
      : {}),
  } as DofusItem;

  return cleanItem;
}

export function normalizeRecipe(
  rawRecipe: Record<string, unknown>,
): DofusRecipe | null {
  const resultId = Number(
    rawRecipe.resultId ?? rawRecipe.result_id ?? rawRecipe.id ?? 0,
  );
  if (!resultId) return null;
  const ingredientIds: number[] = [];
  const quantities: number[] = [];

  if (
    Array.isArray(rawRecipe.ingredientIds) &&
    Array.isArray(rawRecipe.quantities)
  ) {
    for (let index = 0; index < rawRecipe.ingredientIds.length; index += 1) {
      const ingredientId = Number(rawRecipe.ingredientIds[index]);
      if (!ingredientId) continue;
      ingredientIds.push(ingredientId);
      quantities.push(Number(rawRecipe.quantities[index]) || 1);
    }
  } else if (Array.isArray(rawRecipe.ingredients)) {
    for (const ingredient of rawRecipe.ingredients) {
      if (!ingredient || typeof ingredient !== "object") continue;
      const normalizedIngredient = ingredient as Record<string, unknown>;
      const ingredientId = Number(
        normalizedIngredient.id ??
          normalizedIngredient.item_id ??
          normalizedIngredient.itemId ??
          normalizedIngredient.ankama_id ??
          0,
      );
      if (!ingredientId) continue;
      ingredientIds.push(ingredientId);
      quantities.push(
        Number(
          normalizedIngredient.quantity ??
            normalizedIngredient.qty ??
            normalizedIngredient.amount ??
            1,
        ) || 1,
      );
    }
  }

  if (ingredientIds.length === 0) return null;
  const extractedJobId = Number(
    rawRecipe.jobId ??
      rawRecipe.job_id ??
      (rawRecipe.job as Record<string, unknown> | undefined)?.id ??
      0,
  );
  const rawResult = rawRecipe.result as Record<string, unknown> | undefined;
  const craftXpRatio = typeof rawRecipe.craftXpRatio === "number"
    ? rawRecipe.craftXpRatio
    : typeof rawResult?.craftXpRatio === "number"
      ? rawResult.craftXpRatio
      : undefined;
  const craftConditionalCriterion = typeof rawRecipe.craftConditionalCriterion === "string"
    ? rawRecipe.craftConditionalCriterion
    : typeof rawResult?.craftConditionalCriterion === "string"
      ? rawResult.craftConditionalCriterion
      : undefined;

  return {
    id: Number(rawRecipe.id) || resultId,
    resultId,
    ingredientIds,
    quantities,
    jobId: extractedJobId > 0 ? extractedJobId : undefined,
    ...(craftXpRatio !== undefined ? { craftXpRatio } : {}),
    ...(craftConditionalCriterion ? { craftConditionalCriterion } : {}),
  };
}

export function getStaticItemById(itemId: number): DofusItem | null {
  if (!itemId || itemId <= 0) return null;

  const baseRune = DOFUS_BASE_RUNES.find((r) => r.id === itemId);
  if (baseRune) {
    return {
      id: baseRune.id,
      level: 1,
      typeId: 78,
      iconId: baseRune.iconId || 78000,
      name: {
        es: baseRune.name,
        fr: baseRune.nameFr || baseRune.name,
        en: baseRune.nameEn || baseRune.name,
      },
      type: { id: 78, superCategoryId: 0, name: { es: "Runa", fr: "Rune", en: "Rune" } },
      hasRecipe: false,
    };
  }

  const craftable = CRAFTABLE_RUNES.find((r) => r.id === itemId);
  if (craftable) {
    return {
      id: craftable.id,
      level: craftable.level || 1,
      typeId: 78,
      iconId: craftable.iconId || 78000,
      name: {
        es: craftable.name.es,
        fr: craftable.name.fr,
        en: craftable.name.en,
      },
      type: { id: 78, superCategoryId: 0, name: { es: "Runa", fr: "Rune", en: "Rune" } },
      hasRecipe: true,
    };
  }

  const preset = PRESET_CRAFTABLE_ITEMS.find((p) => p.id === itemId);
  if (preset) {
    return preset as DofusItem;
  }

  const known = SERVER_KNOWN_ITEMS[itemId];
  if (known && known.name?.es) {
    return normalizeSpanishItem(known as unknown as Record<string, unknown>);
  }

  return null;
}
