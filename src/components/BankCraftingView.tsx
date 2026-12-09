import React, { useMemo, useState } from "react";
import { Upload } from "lucide-react";
import { P3rSectionHeader } from "./layout/P3rSectionHeader";
import { DofusItem } from "../types";
import {
  getStoredItemPrice,
  getItemName,
  getItemById,
} from "../services/dofusDbService";
import { useMarketPrices } from "../hooks/useMarketPrices";
import { useBankInventory } from "../hooks/useBankInventory";
import { BankItemDrawer } from "./bank/BankItemDrawer";
import {
  importSalesHistoryJSON,
  importActiveListingsJSON,
} from "../services/salesHistoryService";
import { saveActiveListings } from "../services/activeListingsService";
import craftIngredientsIds from "../data/craftIngredientsIds.json";
import { isMountOrPet } from "../data/dofusJobs";

const craftIngredientsSet = new Set<number>(craftIngredientsIds);

const BANK_EXCLUDED_TYPE_IDS = new Set<number>([
  78,
  174, 175,
  79,
  18, 97, 121, 196, 207, 333,
]);

const BANK_EXCLUDED_SUPER_CATEGORY_IDS = new Set<number>([4, 5, 14, 15]);

const EQUIPMENT_TYPE_IDS = new Set<number>([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 16, 17, 19, 82, 112, 151, 217, 271,
]);

const CONSUMABLE_TYPE_IDS = new Set<number>([
  65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76,
  85, 86, 87, 88, 89, 90,
  100, 101, 102,
  115, 116,
  183, 184,
  219, 220, 221,
  230, 231,
]);

function shouldExcludeFromBank(id: number, rawItem?: unknown): boolean {
  const rawRecord = (rawItem && typeof rawItem === "object" ? rawItem : {}) as Record<string, unknown>;
  const resolved = getItemById(id) || rawRecord;
  const resolvedType = (resolved as Record<string, unknown>)?.type as Record<string, unknown> | undefined;
  const typeId = Number(
    (resolved as Record<string, unknown>)?.typeId || resolvedType?.id || rawRecord.typeId || 0
  );
  const superCatId = Number(
    resolvedType?.superCategoryId || rawRecord.superCategoryId || 0
  );

  if (BANK_EXCLUDED_TYPE_IDS.has(typeId)) return true;
  if (BANK_EXCLUDED_SUPER_CATEGORY_IDS.has(superCatId)) return true;
  if (isMountOrPet((resolved || rawRecord) as DofusItem)) return true;

  const resolvedName = (resolved as Record<string, unknown>)?.name;
  const nameEs = (
    typeof resolvedName === "object" && resolvedName !== null
      ? ((resolvedName as Record<string, string>).es || "")
      : typeof rawRecord.name === "string"
      ? rawRecord.name
      : ""
  ).toLowerCase();

  if (
    typeId === 79 ||
    (nameEs.includes("llave") && !craftIngredientsSet.has(id)) ||
    (nameEs.includes("clave") && nameEs.includes("mazmorr") && !craftIngredientsSet.has(id))
  ) return true;

  if (EQUIPMENT_TYPE_IDS.has(typeId) && !craftIngredientsSet.has(id)) return true;
  if (CONSUMABLE_TYPE_IDS.has(typeId) && !craftIngredientsSet.has(id)) return true;

  if (
    nameEs.includes("geneticha") ||
    nameEs.includes("gremicha") ||
    nameEs.includes("sebuscalin") ||
    nameEs.includes("vuloceront")
  ) return true;

  if (
    (nameEs.includes("mapa") && (nameEs.includes("tesoro") || nameEs.includes("búsqueda") || nameEs.includes("busqueda"))) ||
    (nameEs.includes("fragmento") && nameEs.includes("mapa")) ||
    nameEs.includes("trozo de mapa")
  ) return true;

  return false;
}

interface BankCraftingViewProps {
  onSelectRecipeForCalculator?: (item: DofusItem) => void;
  onSelectForCrushing?: (item: DofusItem) => void;
  onNavigateToShopping?: () => void;
}

export const BankCraftingView: React.FC<BankCraftingViewProps> = () => {
  const { marketPrices } = useMarketPrices();
  const {
    bankInventory: bankItems,
    updateBankItem,
    removeBankItem: deleteBankItem,
    saveInventory,
    clearInventory,
  } = useBankInventory();

  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "info" } | null>(null);

  const showToast = (text: string, type: "success" | "info" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  const bankStats = useMemo(() => {
    let totalUnits = 0;
    let totalKamasValue = 0;

    bankItems.forEach((b) => {
      totalUnits += b.quantity;
      const unitPrice = marketPrices[b.itemId] || getStoredItemPrice(b.itemId) || 0;
      totalKamasValue += b.quantity * unitPrice;
    });

    return {
      uniqueResources: bankItems.length,
      totalUnits,
      totalKamasValue,
    };
  }, [bankItems, marketPrices]);

  const handleAddToBank = (item: DofusItem, qty: number) => {
    updateBankItem(item.id, qty);
    showToast(`Se agregaron ${qty}x ${getItemName(item)} al banco`);
  };

  const handleUpdateQuantity = (itemId: number, newQty: number) => {
    updateBankItem(itemId, newQty);
  };

  const handleRemoveItem = (itemId: number, name: string) => {
    deleteBankItem(itemId);
    showToast(`Se eliminó ${name} del banco`, "info");
  };

  const handleClearBank = () => {
    if (window.confirm("¿Seguro que deseas vaciar todos los recursos de tu banco?")) {
      clearInventory();
      showToast("Banco vaciado correctamente", "info");
    }
  };

  const handleExportBank = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(bankItems, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `dofus_banco_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportBank = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    let bankImportCount = 0;
    let bankExcludedCount = 0;
    let salesImportCount = 0;
    let listingsImportCount = 0;
    const errors: string[] = [];

    for (const file of files) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);

        if (parsed && Array.isArray(parsed.sales)) {
          const res = importSalesHistoryJSON(parsed);
          salesImportCount += res.snapshot.totalSales;
          continue;
        }

        if (parsed && (Array.isArray(parsed.listings) || parsed.mercadillos)) {
          const res = importActiveListingsJSON(parsed);
          saveActiveListings(parsed);
          listingsImportCount += res.snapshot.totalLots;
          continue;
        }

        let rawList: Array<Record<string, unknown>> = [];
        if (Array.isArray(parsed)) {
          rawList = parsed;
        } else if (parsed && typeof parsed === "object") {
          if (Array.isArray(parsed.items)) {
            rawList = parsed.items;
          } else {
            rawList = Object.entries(parsed)
              .map(([key, val]) => {
                if (typeof val === "number") {
                  return { itemId: Number(key), quantity: val };
                }
                if (val && typeof val === "object") {
                  const v = val as Record<string, unknown>;
                  return {
                    itemId: Number(v.itemId || v.id || key),
                    quantity: Number(v.quantity || v.qty || 1),
                  };
                }
                return null;
              })
              .filter(Boolean) as Array<Record<string, unknown>>;
          }
        }

        if (rawList.length > 0) {
          const validItemsMap = new Map<number, number>();
          rawList.forEach((entry) => {
            const id = Number(entry?.itemId || entry?.id || entry?.item_id || 0);
            const qty = Number(entry?.quantity || entry?.qty || entry?.count || 0);

            if (id > 0 && qty > 0) {
              if (shouldExcludeFromBank(id, entry?.item || entry)) {
                bankExcludedCount++;
                return;
              }
              const current = validItemsMap.get(id) || 0;
              validItemsMap.set(id, current + qty);
            }
          });

          if (validItemsMap.size > 0) {
            const newBankItems = Array.from(validItemsMap.entries()).map(([itemId, quantity]) => {
              const item = getItemById(itemId);
              return {
                itemId,
                quantity,
                item: item || undefined,
                addedAt: Date.now(),
              };
            });
            saveInventory(newBankItems);
            bankImportCount = newBankItems.length;
          }
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Formato no compatible";
        console.error(`Error procesando archivo ${file.name}:`, err);
        errors.push(`${file.name}: ${message}`);
      }
    }

    event.target.value = "";

    const summaryParts: string[] = [];
    if (bankImportCount > 0) {
      const excludedMsg = bankExcludedCount > 0 ? ` (${bankExcludedCount} omitidos)` : "";
      summaryParts.push(`Banco: ${bankImportCount} recursos${excludedMsg}`);
    }
    if (salesImportCount > 0) {
      summaryParts.push(`Historial: ${salesImportCount} ventas`);
    }
    if (listingsImportCount > 0) {
      summaryParts.push(`En venta: ${listingsImportCount} lotes`);
    }

    if (summaryParts.length > 0) {
      showToast(`Importación completada: ${summaryParts.join(" | ")}`);
    } else if (errors.length > 0) {
      alert(`No se pudieron procesar los archivos:\n${errors.join("\n")}`);
    } else {
      alert("No se detectó un formato compatible en los archivos seleccionados.");
    }
  };

  return (
    <div className="space-y-4">
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-amber-500 text-slate-950 font-bold px-4 py-2 shadow-lg flex items-center gap-2 text-xs">
          <span>{toastMessage.text}</span>
        </div>
      )}

      <P3rSectionHeader
        index="03.1"
        category="INVENTARIO"
        title="BANCO"
        subtitle="Existencias de recursos de oficios y valoración a precios de mercadillo"
        rightSlot={
          <>
            <div className="p3r-stat-pill">
              <span className="p3r-stat-pill-label">Recursos</span>
              <span className="p3r-stat-pill-value">{bankStats.uniqueResources.toLocaleString()}</span>
            </div>
            <div className="p3r-stat-pill">
              <span className="p3r-stat-pill-label">Unidades</span>
              <span className="p3r-stat-pill-value text-amber-400">{bankStats.totalUnits.toLocaleString()}</span>
            </div>
            <div className="p3r-stat-pill">
              <span className="p3r-stat-pill-label">Valor Estimado</span>
              <span className="p3r-stat-pill-value text-emerald-400">{bankStats.totalKamasValue.toLocaleString()} K</span>
            </div>
            <label
              title="Importar archivos JSON de banco, historial de ventas o lotes en venta"
              className="p3r-cmd-btn gap-1.5 px-3 py-2 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importar JSON</span>
              <input type="file" accept=".json" multiple onChange={handleImportBank} className="hidden" />
            </label>
          </>
        }
      />

      <BankItemDrawer
        bankItems={bankItems}
        marketPrices={marketPrices}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onAddCustomItem={handleAddToBank}
        onExportBank={handleExportBank}
        onImportBank={handleImportBank}
        onClearBank={handleClearBank}
      />
    </div>
  );
};
