import { STATIC_ITEMS_DICT } from "../generated/staticItemsDict.js";
import { ALL_DOFUS_RUNES_DICT } from "../config/dofusAllRunesDict.js";
import { SUPPLEMENTARY_ITEMS_DICT } from "../config/supplementaryItemsDict.js";

export function buildItemsDictionary(): Record<string, string> {
  return {
    ...STATIC_ITEMS_DICT,
    ...ALL_DOFUS_RUNES_DICT,
    ...SUPPLEMENTARY_ITEMS_DICT,
  };
}
