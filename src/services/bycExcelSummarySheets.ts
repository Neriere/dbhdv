import XLSX from "xlsx-js-style";
import { BycHuntData } from "../data/bycDatabase";
import {
  type ExcelCellObject,
  BORDER_HEADER,
  COLOR_DEEP_EMERALD,
  COLOR_EMERALD,
  COLOR_GOLD,
  COLOR_NAVY,
  COLOR_PURPLE_TXT,
  COLOR_SLATE_400,
  COLOR_SLATE_800,
  cHeader,
  cKamas,
  cKamasF,
  cNum,
  cPercentF,
  cStatusF,
  cStrategyF,
  cText,
  cTotal,
  makeCell,
  normalizeZone,
} from "./bycExcelStyles";

export interface HuntRowIndexEntry {
  incRow: number;
  rawRow: number;
  bestCraftRow: number;
  bestCraftIdx?: number;
}

export function buildRankingSheet(
  sortedHunts: BycHuntData[],
  huntRowIndexMap: Record<number, HuntRowIndexEntry>,
  getSales: (id: number) => { s24: number; s7: number; s30: number },
  rankStartRow: number,
  rankEndRow: number,
  s2TotRow: number,
): XLSX.WorkSheet {
  const s2Rows: ExcelCellObject[][] = [];

  s2Rows.push([
    makeCell("RESUMEN EJECUTIVO Y RANKING COMPARATIVO (45 BÚSQUEDAS Y CAPTURAS)", {
      bgRgb: COLOR_NAVY,
      colorRgb: COLOR_GOLD,
      bold: true,
      fontSize: 12,
      border: BORDER_HEADER,
    }),
  ]);

  s2Rows.push([
    makeCell(
      "* Usa la columna 'Incluir' para activar o desactivar cacerías del cálculo global. Todo el libro se actualiza automáticamente.",
      {
        bgRgb: COLOR_SLATE_800,
        colorRgb: COLOR_SLATE_400,
        italic: true,
        fontSize: 9,
        border: BORDER_HEADER,
      },
    ),
  ]);

  s2Rows.push([]);

  s2Rows.push([
    cHeader("Incluir", COLOR_EMERALD, "center"),
    cHeader("Zona", COLOR_NAVY, "left"),
    cHeader("Monstruo ByC", COLOR_NAVY, "left"),
    cHeader("Nivel", COLOR_NAVY, "center"),
    cHeader("N° Frags", COLOR_NAVY, "center"),
    cHeader("Recurso ByC", COLOR_NAVY, "left"),
    cHeader("Inv. / Jug. (Venta)", COLOR_NAVY, "right"),
    cHeader("Ganancia / Jug. (Venta)", COLOR_NAVY, "right"),
    cHeader("ROI % (Venta)", COLOR_NAVY, "right"),
    cHeader("Mejor Equipable", COLOR_NAVY, "left"),
    cHeader("Inv. / Jug. (Crafteo)", COLOR_NAVY, "right"),
    cHeader("Ganancia / Jug. (Crafteo)", COLOR_NAVY, "right"),
    cHeader("ROI % (Crafteo)", COLOR_NAVY, "right"),
    cHeader("Plusvalía / Jug.", COLOR_EMERALD, "right"),
    cHeader("Estrategia Recomendada", COLOR_NAVY, "center"),
    cHeader("Inv. Estrat. Óptima", COLOR_DEEP_EMERALD, "right"),
    cHeader("Ganancia Estrat. Óptima", COLOR_DEEP_EMERALD, "right"),
    cHeader("ROI Estrat. Óptima", COLOR_DEEP_EMERALD, "right"),
    cHeader("Ventas Recurso (24h/7d/30d)", COLOR_NAVY, "center"),
    cHeader("Ventas Equipo (24h/7d/30d)", COLOR_NAVY, "center"),
  ]);

  sortedHunts.forEach((hunt, hIdx) => {
    const isZ = hIdx % 2 === 1;
    const rIdx = s2Rows.length + 1;
    const mapInfo = huntRowIndexMap[hunt.id];
    const rawR = mapInfo ? mapInfo.rawRow : 10;
    const craftR = mapInfo ? mapInfo.bestCraftRow : 11;
    const incR = mapInfo ? mapInfo.incRow : 10;
    const resSales = getSales(hunt.resource.id);
    const bestEq =
      mapInfo && mapInfo.bestCraftIdx !== undefined && mapInfo.bestCraftIdx >= 0 && hunt.equipments
        ? hunt.equipments[mapInfo.bestCraftIdx]
        : hunt.equipments && hunt.equipments.length > 0
          ? hunt.equipments[0]
          : null;
    const eqSales = bestEq ? getSales(bestEq.id) : { s24: 0, s7: 0, s30: 0 };

    s2Rows.push([
      cStatusF(`ANALISIS_POR_BYC!T${incR}`),
      cText(normalizeZone(hunt.category), isZ),
      cText(hunt.monsterName, isZ, "left", true),
      cNum(hunt.monsterLevel, isZ),
      cNum(hunt.fragments?.length || 4, isZ),
      cText(hunt.resource.name, isZ),
      cKamasF(`ANALISIS_POR_BYC!E${rawR}`, isZ),
      cKamasF(`ANALISIS_POR_BYC!M${rawR}`, isZ, true, COLOR_NAVY),
      cPercentF(`ANALISIS_POR_BYC!N${rawR}`, isZ),
      cText(bestEq ? bestEq.name : "N/A", isZ, "left", true),
      cKamasF(`ANALISIS_POR_BYC!E${craftR}`, isZ),
      cKamasF(`ANALISIS_POR_BYC!M${craftR}`, isZ, true, COLOR_EMERALD),
      cPercentF(`ANALISIS_POR_BYC!N${craftR}`, isZ),
      cKamasF(`ANALISIS_POR_BYC!O${craftR}`, isZ, true, COLOR_PURPLE_TXT),
      cStrategyF(`ANALISIS_POR_BYC!S${craftR}`, isZ),
      cKamasF(`IF(A${rIdx}="SÍ", IF(L${rIdx}>H${rIdx}, K${rIdx}, G${rIdx}), 0)`, isZ),
      cKamasF(`IF(A${rIdx}="SÍ", IF(L${rIdx}>H${rIdx}, L${rIdx}, H${rIdx}), 0)`, isZ, true, COLOR_EMERALD),
      cPercentF(`IF(P${rIdx}>0, Q${rIdx}/P${rIdx}, 0)`, isZ, true),
      cText(`${resSales.s24} / ${resSales.s7} / ${resSales.s30}`, isZ, "center"),
      cText(`${eqSales.s24} / ${eqSales.s7} / ${eqSales.s30}`, isZ, "center"),
    ]);
  });

  s2Rows.push([]);
  s2Rows.push([
    cTotal("TOTALES ACTIVOS", undefined, undefined, "center"),
    cTotal(""),
    cTotal("Suma de ítems con SÍ", undefined, undefined, "left"),
    cTotal(""),
    cTotal(""),
    cTotal(""),
    cTotal(null, `SUMIF(A${rankStartRow}:A${rankEndRow}, "SÍ", G${rankStartRow}:G${rankEndRow})`, '#,##0 "K"'),
    cTotal(null, `SUMIF(A${rankStartRow}:A${rankEndRow}, "SÍ", H${rankStartRow}:H${rankEndRow})`, '#,##0 "K"'),
    cTotal(null, `IF(G${s2TotRow}>0, H${s2TotRow}/G${s2TotRow}, 0)`, "0.0%"),
    cTotal(""),
    cTotal(null, `SUMIF(A${rankStartRow}:A${rankEndRow}, "SÍ", K${rankStartRow}:K${rankEndRow})`, '#,##0 "K"'),
    cTotal(null, `SUMIF(A${rankStartRow}:A${rankEndRow}, "SÍ", L${rankStartRow}:L${rankEndRow})`, '#,##0 "K"'),
    cTotal(null, `IF(K${s2TotRow}>0, L${s2TotRow}/K${s2TotRow}, 0)`, "0.0%"),
    cTotal(null, `SUMIF(A${rankStartRow}:A${rankEndRow}, "SÍ", N${rankStartRow}:N${rankEndRow})`, '#,##0 "K"'),
    cTotal("ESTRATEGIA ÓPTIMA", undefined, undefined, "center"),
    cTotal(null, `SUM(P${rankStartRow}:P${rankEndRow})`, '#,##0 "K"'),
    cTotal(null, `SUM(Q${rankStartRow}:Q${rankEndRow})`, '#,##0 "K"'),
    cTotal(null, `IF(P${s2TotRow}>0, Q${s2TotRow}/P${s2TotRow}, 0)`, "0.0%"),
    cTotal(""),
    cTotal(""),
  ]);

  const ws2 = XLSX.utils.aoa_to_sheet(s2Rows);
  ws2["!autofilter"] = { ref: `A4:T${rankEndRow}` };
  ws2["!cols"] = [
    { wch: 10 }, { wch: 22 }, { wch: 26 }, { wch: 8 }, { wch: 10 },
    { wch: 26 }, { wch: 18 }, { wch: 20 }, { wch: 12 }, { wch: 26 },
    { wch: 18 }, { wch: 20 }, { wch: 12 }, { wch: 18 }, { wch: 28 },
    { wch: 20 }, { wch: 22 }, { wch: 14 }, { wch: 22 }, { wch: 22 },
  ];
  return ws2;
}

export function buildRecipesDetailSheet(
  sortedHunts: BycHuntData[],
  getPrice: (id: number, defaultVal: number) => number,
): XLSX.WorkSheet {
  const s3Rows: ExcelCellObject[][] = [];

  s3Rows.push([
    cHeader("Monstruo ByC", COLOR_NAVY, "left"),
    cHeader("Zona", COLOR_NAVY, "left"),
    cHeader("Nivel ByC", COLOR_NAVY, "center"),
    cHeader("Equipable Vinculado", COLOR_NAVY, "left"),
    cHeader("Nivel Equipo", COLOR_NAVY, "center"),
    cHeader("Tipo Equipo", COLOR_NAVY, "center"),
    cHeader("Precio Venta HDV", COLOR_NAVY, "right"),
    cHeader("Ingrediente Secundario", COLOR_NAVY, "left"),
    cHeader("Cantidad", COLOR_NAVY, "center"),
    cHeader("Precio Unitario HDV", COLOR_NAVY, "right"),
    cHeader("Subtotal Material", COLOR_EMERALD, "right"),
  ]);

  let s3DataRowCount = 0;
  sortedHunts.forEach((hunt) => {
    (hunt.equipments || []).forEach((eq) => {
      const eqPrice = getPrice(eq.id, eq.defaultSalePrice || 0);
      const ingredients = (eq.recipeIngredients || []).filter(
        (ing) => ing.id !== hunt.resource.id,
      );

      ingredients.forEach((ing, iIdx) => {
        s3DataRowCount++;
        const isZ = s3DataRowCount % 2 === 1;
        const uPrice = getPrice(ing.id, ing.defaultPrice || 0);
        const startR = s3Rows.length + 1;

        s3Rows.push([
          cText(iIdx === 0 ? hunt.monsterName : "", isZ, "left", iIdx === 0),
          cText(iIdx === 0 ? normalizeZone(hunt.category) : "", isZ),
          iIdx === 0 ? cNum(hunt.monsterLevel, isZ) : cText("", isZ),
          cText(iIdx === 0 ? eq.name : "", isZ, "left", iIdx === 0),
          iIdx === 0 ? cNum(eq.level, isZ) : cText("", isZ),
          cText(iIdx === 0 ? eq.type : "", isZ, "center"),
          iIdx === 0 ? cKamas(eqPrice, isZ, true) : cText("", isZ),
          cText(ing.name, isZ, "left", true),
          cNum(ing.quantity, isZ),
          cKamas(uPrice, isZ),
          cKamasF(`I${startR} * J${startR}`, isZ, true, COLOR_EMERALD),
        ]);
      });
    });
  });

  const ws3 = XLSX.utils.aoa_to_sheet(s3Rows);
  ws3["!autofilter"] = { ref: `A1:K${s3Rows.length}` };
  ws3["!cols"] = [
    { wch: 24 }, { wch: 20 }, { wch: 10 }, { wch: 28 }, { wch: 12 },
    { wch: 16 }, { wch: 18 }, { wch: 30 }, { wch: 10 }, { wch: 18 }, { wch: 18 },
  ];
  return ws3;
}

export function buildMarketSheet(
  sortedHunts: BycHuntData[],
  getPrice: (id: number, defaultVal: number) => number,
  getSales: (id: number) => { s24: number; s7: number; s30: number },
): XLSX.WorkSheet {
  const s4Rows: ExcelCellObject[][] = [];

  s4Rows.push([
    makeCell("BASE MAESTRA DE COTIZACIONES Y ROTACIÓN DE MERCADO", {
      bgRgb: COLOR_NAVY,
      colorRgb: COLOR_GOLD,
      bold: true,
      fontSize: 12,
      border: BORDER_HEADER,
    }),
  ]);
  s4Rows.push([
    makeCell(
      "* Lista maestra de ítems involucrados con precios actualizados y velocidades de venta (24h, 7d, 30d).",
      {
        bgRgb: COLOR_SLATE_800,
        colorRgb: COLOR_SLATE_400,
        italic: true,
        fontSize: 9,
        border: BORDER_HEADER,
      },
    ),
  ]);
  s4Rows.push([]);

  s4Rows.push([
    cHeader("ID", COLOR_NAVY, "center"),
    cHeader("Nombre del Ítem", COLOR_NAVY, "left"),
    cHeader("Categoría", COLOR_NAVY, "left"),
    cHeader("Precio HDV (kamas)", COLOR_NAVY, "right"),
    cHeader("Ventas 24 Horas", COLOR_NAVY, "center"),
    cHeader("Ventas 7 Días", COLOR_NAVY, "center"),
    cHeader("Ventas 30 Días", COLOR_NAVY, "center"),
  ]);

  const seenItems = new Set<number>();
  let s4DataRowCount = 0;

  const addItemToMarket = (id: number, name: string, cat: string, defPrice: number) => {
    if (seenItems.has(id)) return;
    seenItems.add(id);
    s4DataRowCount++;
    const isZ = s4DataRowCount % 2 === 1;
    const p = getPrice(id, defPrice);
    const s = getSales(id);
    s4Rows.push([
      cNum(id, isZ),
      cText(name, isZ, "left", true),
      cText(cat, isZ),
      cKamas(p, isZ, true),
      cNum(s.s24, isZ),
      cNum(s.s7, isZ),
      cNum(s.s30, isZ),
    ]);
  };

  sortedHunts.forEach((h) => {
    addItemToMarket(h.mapItem.id, h.mapItem.name, "Mapa Completo", h.mapItem.defaultPrice);
    (h.fragments || []).forEach((f) => addItemToMarket(f.id, f.name, "Fragmento", f.defaultPrice));
    addItemToMarket(h.resource.id, h.resource.name, "Recurso ByC", h.resource.defaultPrice);
    (h.equipments || []).forEach((eq) => {
      addItemToMarket(eq.id, eq.name, "Equipable ByC", eq.defaultSalePrice || 0);
      (eq.recipeIngredients || []).forEach((ing) => {
        addItemToMarket(ing.id, ing.name, "Ingrediente Receta", ing.defaultPrice || 0);
      });
    });
  });

  const ws4 = XLSX.utils.aoa_to_sheet(s4Rows);
  ws4["!autofilter"] = { ref: `A4:G${s4Rows.length}` };
  ws4["!cols"] = [
    { wch: 10 }, { wch: 34 }, { wch: 22 }, { wch: 20 }, { wch: 16 }, { wch: 16 }, { wch: 16 },
  ];
  return ws4;
}
