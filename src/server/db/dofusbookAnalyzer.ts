import type {
  DofusRecipe,
  DofusbookEquipmentItem,
  DofusbookIngredientBreakdown,
  ConsolidatedIngredient,
} from "../../types.js";
import {
  database,
  getOrFetchItemById,
  getOrFetchRecipeByResultId,
  getActivePriceProfileId,
} from "../localDataStore.js";
import {
  fetchDofusbookPageAndExtractItems,
  findItemByNameOrId,
  getSlotNameByTypeId,
} from "./dofusbookScraper.js";

export async function analyzeDofusbookBuild(
  rawInput: string,
  options: {
    excludeDofus?: boolean;
    excludeTrophies?: boolean;
    profileId?: number;
  } = {},
) {
  const { excludeDofus = true, excludeTrophies = false, profileId } = options;
  const targetProfileId = profileId || (await getActivePriceProfileId());

  const { targetUrl, resolvedUrl, buildName, buildLevel, rawItems } =
    await fetchDofusbookPageAndExtractItems(rawInput);

  const pricesResult = await database.execute({
    sql: "SELECT item_id, price FROM profile_prices WHERE profile_id = ?",
    args: [targetProfileId],
  });
  const pricesMap: Record<number, number> = {};
  for (const row of pricesResult.rows) {
    pricesMap[Number(row.item_id)] = Number(row.price) || 0;
  }

  const slotCounts: Record<string, number> = {};
  const analyzedItems: DofusbookEquipmentItem[] = [];
  const consolidatedIngredientsMap = new Map<number, ConsolidatedIngredient>();

  let totalCraftCost = 0;
  let totalMarketPrice = 0;
  let totalOptimalCost = 0;
  let craftablePiecesCount = 0;
  let excludedDofusCount = 0;
  let excludedTrophiesCount = 0;

  for (const raw of rawItems) {
    const item = await findItemByNameOrId(raw.rawName);
    const itemId = item?.id || 0;
    const typeId = item?.typeId || item?.type?.id || 0;
    const typeName = (item?.type?.name?.es || "").toLowerCase();
    const itemNameEs = (item?.name?.es || "").toLowerCase();
    const itemNameFr = (item?.name?.fr || raw.rawName).toLowerCase();

    const isDofus =
      typeId === 23 ||
      typeName.includes("dofus") ||
      itemNameEs.includes("dofus") ||
      itemNameFr.includes("dofus");

    const isTrophy =
      typeId === 151 ||
      typeName.includes("trofeo") ||
      itemNameEs.includes("trofeo") ||
      itemNameFr.includes("trophée");

    const isPrysmaradite = typeId === 217;

    const slotName = item ? getSlotNameByTypeId(typeId, slotCounts) : "Equipamiento";

    let recipe: DofusRecipe | null = null;
    if (itemId > 0) {
      recipe = await getOrFetchRecipeByResultId(itemId);
    }

    const isCraftable = !!(recipe && recipe.ingredientIds && recipe.ingredientIds.length > 0);

    const ingredientsBreakdown: DofusbookIngredientBreakdown[] = [];
    let craftCost = 0;
    let missingIngredientsCount = 0;

    if (isCraftable && recipe) {
      for (let i = 0; i < recipe.ingredientIds.length; i++) {
        const ingId = recipe.ingredientIds[i];
        const ingQty = recipe.quantities[i] || 1;
        const ingItem = await getOrFetchItemById(ingId);
        const unitPrice = pricesMap[ingId] || 0;
        const ingTotalPrice = unitPrice * ingQty;

        if (unitPrice === 0) missingIngredientsCount++;
        craftCost += ingTotalPrice;

        ingredientsBreakdown.push({
          id: ingId,
          name: ingItem?.name?.es || ingItem?.name?.fr || `Ingrediente #${ingId}`,
          nameFr: ingItem?.name?.fr,
          quantity: ingQty,
          unitPrice,
          totalPrice: ingTotalPrice,
          iconId: ingItem?.iconId || ingId,
        });

        const isExcluded = (isDofus && excludeDofus) || (isTrophy && excludeTrophies);
        if (!isExcluded) {
          const existing = consolidatedIngredientsMap.get(ingId);
          if (existing) {
            existing.totalQuantityRequired += ingQty;
            existing.totalPrice = existing.totalQuantityRequired * existing.unitPrice;
          } else {
            consolidatedIngredientsMap.set(ingId, {
              itemId: ingId,
              item: ingItem || undefined,
              totalQuantityRequired: ingQty,
              unitPrice,
              totalPrice: ingTotalPrice,
              isChecked: false,
            });
          }
        }
      }
    }

    const marketPrice = itemId > 0 ? pricesMap[itemId] || 0 : 0;

    let cheaperOption: "craft" | "buy" | "equal" | "no_recipe" | "dofus_excluded" = "no_recipe";
    let savings = 0;

    if (isDofus && excludeDofus) {
      cheaperOption = "dofus_excluded";
      excludedDofusCount++;
    } else if (isTrophy && excludeTrophies) {
      cheaperOption = "no_recipe";
      excludedTrophiesCount++;
    } else {
      if (isCraftable) craftablePiecesCount++;

      if (isCraftable && craftCost > 0 && marketPrice > 0) {
        if (craftCost < marketPrice) {
          cheaperOption = "craft";
          savings = marketPrice - craftCost;
        } else if (marketPrice < craftCost) {
          cheaperOption = "buy";
          savings = craftCost - marketPrice;
        } else {
          cheaperOption = "equal";
        }
      } else if (isCraftable && craftCost > 0) {
        cheaperOption = "craft";
      } else if (marketPrice > 0) {
        cheaperOption = "buy";
      } else {
        cheaperOption = isCraftable ? "craft" : "no_recipe";
      }

      if (craftCost > 0) totalCraftCost += craftCost;
      else if (marketPrice > 0) totalCraftCost += marketPrice;

      if (marketPrice > 0) totalMarketPrice += marketPrice;
      else if (craftCost > 0) totalMarketPrice += craftCost;

      const optimalPieceCost =
        craftCost > 0 && marketPrice > 0
          ? Math.min(craftCost, marketPrice)
          : craftCost > 0
            ? craftCost
            : marketPrice;

      totalOptimalCost += optimalPieceCost;
    }

    analyzedItems.push({
      id: itemId,
      slotName,
      rawName: raw.rawName,
      item,
      recipe,
      craftCost,
      marketPrice,
      isDofus,
      isTrophy,
      isPrysmaradite,
      isCraftable,
      cheaperOption,
      savings,
      missingIngredientsCount,
      ingredientsBreakdown,
      userChoice: cheaperOption === "buy" ? "buy" : "craft",
    });
  }

  const totalSavings = Math.max(0, Math.max(totalCraftCost, totalMarketPrice) - totalOptimalCost);
  const consolidatedIngredients = Array.from(consolidatedIngredientsMap.values()).sort(
    (a, b) => (b.totalPrice || 0) - (a.totalPrice || 0),
  );

  return {
    url: targetUrl,
    resolvedUrl,
    buildName,
    buildLevel,
    items: analyzedItems,
    totals: {
      totalCraftCost,
      totalMarketPrice,
      totalOptimalCost,
      totalSavings,
      craftablePiecesCount,
      excludedDofusCount,
      excludedTrophiesCount,
      totalPieces: analyzedItems.length,
    },
    consolidatedIngredients,
  };
}
