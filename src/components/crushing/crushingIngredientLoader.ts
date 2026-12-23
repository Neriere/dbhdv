import { DofusItem, MarketPriceMap } from '../../types';
import {
  CraftableItem,
  getItemName,
  getStoredRecipes,
  calculateSubCraftCost,
  fetchRecipeByResultId,
  fetchItemDetailsById,
  getImportedItems,
} from '../../services/dofusDbService';
import { isBycResource, analyzeBycResourceCost } from '../../services/bycCostService';
import { RecipeIngredientDetail } from './RecipeSidebar';

export async function loadCrushingRecipeIngredients(
  selectedItem: CraftableItem,
  marketPrices: MarketPriceMap,
  selectedBycMethods: Record<number, 'direct' | 'fragments' | 'map'>,
): Promise<{ ingDetails: RecipeIngredientDetail[]; drafts: Record<number, string> }> {
  let recipe = selectedItem.recipeData;
  if (!recipe || !recipe.ingredientIds || recipe.ingredientIds.length === 0) {
    recipe = (await fetchRecipeByResultId(selectedItem.id)) || undefined;
  }
  if (!recipe || !recipe.ingredientIds || recipe.ingredientIds.length === 0) {
    return { ingDetails: [], drafts: {} };
  }

  const recipesMap = getStoredRecipes();
  const importedMap = new Map<number, DofusItem>();
  getImportedItems().forEach((i) => importedMap.set(i.id, i));

  const ingDetails: RecipeIngredientDetail[] = [];
  const drafts: Record<number, string> = {};

  for (let i = 0; i < recipe.ingredientIds.length; i++) {
    const ingId = recipe.ingredientIds[i];
    const qty = recipe.quantities?.[i] || 1;
    let ingItem = importedMap.get(ingId);
    if (!ingItem) {
      ingItem = (await fetchItemDetailsById(ingId)) || undefined;
    }

    const isByc = isBycResource(ingId);
    const bycAnalysis = isByc ? analyzeBycResourceCost(ingId, marketPrices) || undefined : undefined;
    const selectedBycMethod = selectedBycMethods[ingId] || (bycAnalysis?.bestMethod ?? 'direct');

    const directBuyPrice = marketPrices[ingId] || 0;
    const subCraftCost = calculateSubCraftCost(ingId, marketPrices, recipesMap);
    const isCraftable = subCraftCost > 0;

    let unitPrice = directBuyPrice;
    let isCraftCheaper = false;

    if (isByc && bycAnalysis) {
      unitPrice =
        selectedBycMethod === 'fragments'
          ? bycAnalysis.fragmentsPrice
          : selectedBycMethod === 'map'
            ? bycAnalysis.mapPrice
            : bycAnalysis.directPrice;
    } else if (isCraftable && directBuyPrice > 0) {
      if (subCraftCost < directBuyPrice) {
        unitPrice = subCraftCost;
        isCraftCheaper = true;
      }
    } else if (isCraftable && directBuyPrice === 0) {
      unitPrice = subCraftCost;
      isCraftCheaper = true;
    }

    drafts[ingId] = String(marketPrices[ingId] || 0);
    ingDetails.push({
      id: ingId,
      name: ingItem ? getItemName(ingItem) : `Ingrediente #${ingId}`,
      iconId: ingItem?.iconId || (ingItem as (typeof ingItem & { icon_id?: number }) | undefined)?.icon_id || ingId,
      quantity: qty,
      unitPrice,
      marketBuyPrice: directBuyPrice,
      subCraftCost,
      isCraftable,
      isCraftCheaper,
      totalCost: unitPrice * qty,
      isByc,
      bycAnalysis,
      selectedBycMethod,
    });
  }

  return { ingDetails, drafts };
}
