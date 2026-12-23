import XLSX from "xlsx-js-style";
import { BYC_LEGENDARY_HUNTS } from "../data/bycDatabase";
import {
  type ExcelCellObject,
  BORDER_HEADER,
  BycExportOptions,
  COLOR_AMBER_BG,
  COLOR_AMBER_TXT,
  COLOR_DEEP_EMERALD,
  COLOR_EMERALD,
  COLOR_GOLD,
  COLOR_NAVY,
  COLOR_PURPLE_BG,
  COLOR_PURPLE_TXT,
  COLOR_SKY_BG,
  COLOR_SKY_TXT,
  COLOR_SLATE_100,
  COLOR_SLATE_400,
  COLOR_SLATE_500,
  COLOR_SLATE_800,
  COLOR_WHITE,
  ZONE_ORDER,
  cHeader,
  cKamas,
  cKamasF,
  cNum,
  cPercentF,
  cStatus,
  cStatusF,
  cStrategyF,
  cText,
  makeCell,
  normalizeZone,
} from "./bycExcelStyles";
import {
  HuntRowIndexEntry,
  buildMarketSheet,
  buildRankingSheet,
  buildRecipesDetailSheet,
} from "./bycExcelSummarySheets";

export type { BycExportOptions } from "./bycExcelStyles";

export function buildBycWorkbook(options: BycExportOptions = {}): XLSX.WorkBook {
  const playersCount = options.playersCount ?? 5;
  const sebuscalinPrice = options.sebuscalinPrice ?? 320;
  const marketTaxRate = options.marketTaxRate ?? 0.02;
  const marketPrices = options.marketPrices ?? {};
  const salesVolumeMap = options.salesVolumeMap ?? {};

  const getPrice = (itemId: number, defaultVal: number): number => {
    if (marketPrices[itemId] !== undefined && marketPrices[itemId] !== null) {
      return Number(marketPrices[itemId]) || 0;
    }
    return defaultVal || 0;
  };

  const getSales = (itemId: number): { s24: number; s7: number; s30: number } => {
    const vol = salesVolumeMap[itemId];
    return {
      s24: vol?.sales24h ?? 0,
      s7: vol?.sales7d ?? 0,
      s30: vol?.sales30d ?? 0,
    };
  };

  const sortedHunts = [...BYC_LEGENDARY_HUNTS].sort((a, b) => {
    const zA = ZONE_ORDER.indexOf(normalizeZone(a.category));
    const zB = ZONE_ORDER.indexOf(normalizeZone(b.category));
    if (zA !== zB) return zA - zB;
    return a.monsterLevel - b.monsterLevel;
  });

  const wb = XLSX.utils.book_new();
  const rankStartRow = 5;
  const rankEndRow = 4 + sortedHunts.length;
  const s2TotRow = rankEndRow + 2;

  const s1Rows: Array<Array<ExcelCellObject | string>> = [];

  s1Rows.push([
    makeCell("PLANIFICADOR FINANCIERO Y ESTRATÉGICO DE BÚSQUEDAS Y CAPTURAS (ByC) - DOFUS", {
      bgRgb: COLOR_NAVY,
      colorRgb: COLOR_GOLD,
      bold: true,
      fontSize: 12,
      align: "left",
      border: BORDER_HEADER,
    }),
  ]);

  s1Rows.push([
    makeCell(
      "Simulación cooperativa de inversión grupal (N integrantes), retorno de Sebuscalines y plusvalía de crafteo vs venta directa en HDV (-2% impuesto).",
      {
        bgRgb: COLOR_SLATE_800,
        colorRgb: COLOR_SLATE_400,
        italic: true,
        fontSize: 9,
        align: "left",
        border: BORDER_HEADER,
      },
    ),
  ]);

  s1Rows.push([]);

  s1Rows.push([
    makeCell("Jugadores en el Grupo (N):", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    makeCell(playersCount, { bgRgb: COLOR_AMBER_BG, colorRgb: COLOR_AMBER_TXT, bold: true, fontSize: 11, align: "center", numFmt: "#,##0" }),
    "",
    makeCell("Kamas por Sebuscalín:", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    makeCell(sebuscalinPrice, { bgRgb: COLOR_AMBER_BG, colorRgb: COLOR_AMBER_TXT, bold: true, fontSize: 11, align: "center", numFmt: '#,##0 "K"' }),
    "",
    makeCell("Impuesto Mercadillo HDV:", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    makeCell(marketTaxRate, { bgRgb: COLOR_AMBER_BG, colorRgb: COLOR_AMBER_TXT, bold: true, fontSize: 11, align: "center", numFmt: "0.0%" }),
  ]);

  s1Rows.push([
    makeCell("Inversión Total Grupo (Venta Directa):", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    cKamasF(`SUMIF(RESUMEN_EJECUTIVO_RANKING!A${rankStartRow}:A${rankEndRow}, "SÍ", RESUMEN_EJECUTIVO_RANKING!G${rankStartRow}:G${rankEndRow}) * $B$4`, false, true),
    "",
    makeCell("Inversión / Jugador:", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    cKamasF(`B5/$B$4`, false, true),
    "",
    makeCell("Ganancia Neta Grupo (Venta Directa):", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    cKamasF(`SUMIF(RESUMEN_EJECUTIVO_RANKING!A${rankStartRow}:A${rankEndRow}, "SÍ", RESUMEN_EJECUTIVO_RANKING!H${rankStartRow}:H${rankEndRow}) * $B$4`, false, true, COLOR_EMERALD),
    "",
    makeCell("ROI Global Venta:", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    cPercentF(`IF(B5>0, H5/B5, 0)`, false, true),
  ]);

  s1Rows.push([
    makeCell("Ganancia Neta / Jugador (Venta):", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    cKamasF(`H5/$B$4`, false, true, COLOR_EMERALD),
    "",
    makeCell("Inversión Grupo (Estrategia Óptima):", { bgRgb: COLOR_DEEP_EMERALD, colorRgb: COLOR_GOLD, bold: true, align: "left" }),
    cKamasF(`SUMIF(RESUMEN_EJECUTIVO_RANKING!A${rankStartRow}:A${rankEndRow}, "SÍ", RESUMEN_EJECUTIVO_RANKING!P${rankStartRow}:P${rankEndRow}) * $B$4`, false, true),
    "",
    makeCell("Ganancia Neta Grupo (Óptima):", { bgRgb: COLOR_DEEP_EMERALD, colorRgb: COLOR_GOLD, bold: true, align: "left" }),
    cKamasF(`SUMIF(RESUMEN_EJECUTIVO_RANKING!A${rankStartRow}:A${rankEndRow}, "SÍ", RESUMEN_EJECUTIVO_RANKING!Q${rankStartRow}:Q${rankEndRow}) * $B$4`, false, true, COLOR_EMERALD),
    "",
    makeCell("Ganancia Óptima / Jugador:", { bgRgb: COLOR_DEEP_EMERALD, colorRgb: COLOR_GOLD, bold: true, align: "left" }),
    cKamasF(`H6/$B$4`, false, true, COLOR_EMERALD),
  ]);

  s1Rows.push([
    makeCell("Plusvalía Crafteo vs Venta / Jug:", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    cKamasF(`K6 - B6`, false, true, COLOR_PURPLE_TXT),
    "",
    makeCell("Ganancia Total Grupo en Crafteo:", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    cKamasF(`SUMIF(RESUMEN_EJECUTIVO_RANKING!A${rankStartRow}:A${rankEndRow}, "SÍ", RESUMEN_EJECUTIVO_RANKING!L${rankStartRow}:L${rankEndRow}) * $B$4`, false, true, COLOR_EMERALD),
    "",
    makeCell("Ganancia Crafteo / Jugador:", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    cKamasF(`E7/$B$4`, false, true, COLOR_EMERALD),
    "",
    makeCell("ROI Global Estrategia Óptima:", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
    cPercentF(`IF(E6>0, H6/E6, 0)`, false, true),
  ]);

  s1Rows.push([
    makeCell(
      "* Guía interactiva: Edita las celdas B4 (Jugadores) o E4 (Precio Sebuscalín) para recalcular todo el libro al instante. En la hoja RESUMEN_EJECUTIVO_RANKING columna 'Incluir ByC', cambia 'SÍ' a 'NO' para excluir cualquier cacería.",
      { colorRgb: COLOR_SLATE_500, italic: true, fontSize: 8.5 },
    ),
  ]);

  s1Rows.push([]);

  const headerCols = [
    cHeader("Módulo / Opción", COLOR_NAVY, "left"),
    cHeader("Ítem / Recompensa", COLOR_NAVY, "left"),
    cHeader("Nivel / Tipo", COLOR_NAVY, "center"),
    cHeader("Costo / Inv. Grupo", COLOR_NAVY, "right"),
    cHeader("Inv. / Jugador", COLOR_NAVY, "right"),
    cHeader("Sebuscalines Grupo", COLOR_NAVY, "center"),
    cHeader("Valor Sebus (k)", COLOR_NAVY, "right"),
    cHeader("Precio Venta HDV", COLOR_NAVY, "right"),
    cHeader("Ingreso Neto HDV", COLOR_NAVY, "right"),
    cHeader("Costo Otros Ingred.", COLOR_NAVY, "right"),
    cHeader("Ingreso Total Pozo", COLOR_NAVY, "right"),
    cHeader("Beneficio Neto Grupo", COLOR_NAVY, "right"),
    cHeader("GANANCIA / JUGADOR", COLOR_EMERALD, "right"),
    cHeader("ROI %", COLOR_NAVY, "right"),
    cHeader("Plusvalía / Jug.", COLOR_NAVY, "right"),
    cHeader("Ventas 24h", COLOR_NAVY, "center"),
    cHeader("Ventas 7d", COLOR_NAVY, "center"),
    cHeader("Ventas 30d", COLOR_NAVY, "center"),
    cHeader("Estrategia Óptima", COLOR_NAVY, "center"),
    cHeader("Incluir ByC", COLOR_EMERALD, "center"),
  ];

  let currentZone = "";
  const huntRowIndexMap: Record<number, HuntRowIndexEntry> = {};

  sortedHunts.forEach((hunt) => {
    const zone = normalizeZone(hunt.category);
    if (zone !== currentZone) {
      currentZone = zone;
      s1Rows.push([]);
      s1Rows.push([
        makeCell(`=== ZONA: ${currentZone.toUpperCase()} ===`, {
          bgRgb: COLOR_DEEP_EMERALD,
          colorRgb: COLOR_GOLD,
          bold: true,
          fontSize: 11,
          align: "left",
          border: BORDER_HEADER,
        }),
      ]);
      s1Rows.push([]);
    }

    const startRowIdx = s1Rows.length + 1;
    const incCellRef = `T${startRowIdx}`;

    s1Rows.push([
      makeCell(`[ByC #${hunt.id}] ${hunt.monsterName} (Nv. ${hunt.monsterLevel}) - ${hunt.category}`, {
        bgRgb: COLOR_SLATE_800,
        colorRgb: "38BDF8",
        bold: true,
        fontSize: 10.5,
        align: "left",
        border: BORDER_HEADER,
      }),
      "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "",
      makeCell("Incluir en el Plan:", { bgRgb: COLOR_SLATE_800, colorRgb: COLOR_WHITE, bold: true, align: "right" }),
      cStatus("SÍ"),
    ]);

    s1Rows.push(headerCols);

    const fragsCount = hunt.fragments?.length || 4;
    const wholeMapPrice = getPrice(hunt.mapItem.id, hunt.mapItem.defaultPrice);

    const fragRowStart = s1Rows.length + 1;
    (hunt.fragments || []).forEach((f, fIdx) => {
      const isZ = fIdx % 2 === 1;
      s1Rows.push([
        cText(`Fragmento ${fIdx + 1}/${fragsCount}`, isZ),
        cText(f.name, isZ),
        cText("Fragmento", isZ, "center"),
        cKamas(getPrice(f.id, f.defaultPrice), isZ),
        cText("", isZ), cText("", isZ), cText("", isZ), cText("", isZ), cText("", isZ),
        cText("", isZ), cText("", isZ), cText("", isZ), cText("", isZ), cText("", isZ), cText("", isZ),
        cNum(getSales(f.id).s24, isZ),
        cNum(getSales(f.id).s7, isZ),
        cNum(getSales(f.id).s30, isZ),
        cText("", isZ),
        cStatusF(incCellRef),
      ]);
    });
    const fragRowEnd = s1Rows.length;

    const sumFragsRow = s1Rows.length + 1;
    s1Rows.push([
      cText("Subtotal Fragmentos", false, "left", true),
      cText(`${fragsCount} fragmentos`, false),
      cText("Cálculo", false, "center"),
      cKamasF(`SUM(D${fragRowStart}:D${fragRowEnd})`, false, true),
      cKamasF(`D${sumFragsRow}/$B$4`, false),
      cText(""), cText(""), cText(""), cText(""), cText(""), cText(""), cText(""), cText(""), cText(""), cText(""),
      cText(""), cText(""), cText(""), cText(""),
      cStatusF(incCellRef),
    ]);

    const wholeMapRow = s1Rows.length + 1;
    s1Rows.push([
      cText("Mapa Completo", false, "left", true),
      cText(hunt.mapItem.name, false),
      cText("Mapa ensamblado", false, "center"),
      cKamas(wholeMapPrice, false, true),
      cKamasF(`D${wholeMapRow}/$B$4`, false),
      cText(""), cText(""), cText(""), cText(""), cText(""), cText(""), cText(""), cText(""), cText(""), cText(""),
      cNum(getSales(hunt.mapItem.id).s24),
      cNum(getSales(hunt.mapItem.id).s7),
      cNum(getSales(hunt.mapItem.id).s30),
      cText(""),
      cStatusF(incCellRef),
    ]);

    const optMapRow = s1Rows.length + 1;
    s1Rows.push([
      makeCell("Costo Óptimo Mapa (Base)", { bgRgb: COLOR_SLATE_100, bold: true, align: "left" }),
      makeCell("Mejor adquisición", { bgRgb: COLOR_SLATE_100, italic: true }),
      makeCell("Mínimo", { bgRgb: COLOR_SLATE_100, align: "center" }),
      cKamasF(`MIN(D${sumFragsRow}, D${wholeMapRow})`, false, true),
      cKamasF(`D${optMapRow}/$B$4`, false, true),
      cText("", false), cText("", false), cText("", false), cText("", false), cText("", false), cText("", false), cText("", false), cText("", false), cText("", false), cText("", false),
      cText("", false), cText("", false), cText("", false),
      cStrategyF(`IF(D${sumFragsRow}<=D${wholeMapRow}, "COMPRAR FRAGMENTOS", "COMPRAR MAPA")`),
      cStatusF(incCellRef),
    ]);

    const chestSebus = hunt.chestSebuscalines || hunt.sebuscalines || 0;
    const missionSebus = hunt.missionSebuscalines || chestSebus * 2;
    const sebusRow = s1Rows.length + 1;
    s1Rows.push([
      makeCell("Recompensa Sebuscalines", { bgRgb: COLOR_AMBER_BG, colorRgb: COLOR_AMBER_TXT, bold: true }),
      makeCell(`Cofre (${chestSebus}) + Misión c/u (${missionSebus})`, { bgRgb: COLOR_AMBER_BG, italic: true }),
      makeCell("Sebuscalines", { bgRgb: COLOR_AMBER_BG, align: "center" }),
      cKamas(0, false),
      cKamas(0, false),
      makeCell(null, { formula: `${chestSebus} + ($B$4 * ${missionSebus})`, bgRgb: COLOR_AMBER_BG, bold: true, align: "center", numFmt: "#,##0" }),
      cKamasF(`F${sebusRow} * $E$4`, false, true),
      cText("", false), cText("", false), cText("", false),
      cKamasF(`G${sebusRow}`, false, true),
      cKamasF(`G${sebusRow}`, false, true),
      cKamasF(`L${sebusRow}/$B$4`, false, true, COLOR_EMERALD),
      cText("", false), cText("", false), cText("", false), cText("", false), cText("", false),
      makeCell("CANJE SEBUSCALINES", { bgRgb: COLOR_AMBER_BG, colorRgb: COLOR_AMBER_TXT, bold: true, align: "center" }),
      cStatusF(incCellRef),
    ]);

    const resId = hunt.resource.id;
    const resPrice = getPrice(resId, hunt.resource.defaultPrice);
    const resSales = getSales(resId);
    const rawRow = s1Rows.length + 1;

    s1Rows.push([
      makeCell("OPCIÓN A: Venta Recurso Bruto", { bgRgb: COLOR_SKY_BG, colorRgb: COLOR_SKY_TXT, bold: true }),
      cText(hunt.resource.name, false, "left", true),
      cText(hunt.resource.type || "Recurso ByC", false, "center"),
      cKamasF(`D${optMapRow}`, false, true),
      cKamasF(`D${rawRow}/$B$4`, false),
      makeCell(null, { formula: `F${sebusRow}`, align: "center", numFmt: "#,##0" }),
      cKamasF(`G${sebusRow}`),
      cKamas(resPrice, false, true),
      cKamasF(`H${rawRow} * (1 - $H$4)`),
      cKamas(0),
      cKamasF(`I${rawRow} + G${sebusRow}`),
      cKamasF(`K${rawRow} - D${rawRow}`, false, true),
      cKamasF(`L${rawRow}/$B$4`, false, true, COLOR_EMERALD),
      cPercentF(`IF(D${rawRow}>0, L${rawRow}/D${rawRow}, 0)`),
      cKamas(0),
      cNum(resSales.s24),
      cNum(resSales.s7),
      cNum(resSales.s30),
      makeCell("BASE (VENTA RECURSO)", { bgRgb: COLOR_SKY_BG, colorRgb: COLOR_SKY_TXT, bold: true, align: "center" }),
      cStatusF(incCellRef),
    ]);

    const crafts = hunt.equipments || [];
    const craftRows: number[] = [];
    let bestCraftRow = rawRow;
    let bestCraftIdx = -1;
    let maxProfit = -Infinity;

    crafts.forEach((eq, eqIdx) => {
      const eqRow = s1Rows.length + 1;
      craftRows.push(eqRow);

      const eqPrice = getPrice(eq.id, eq.defaultSalePrice || 0);
      const otherIngredients = (eq.recipeIngredients || []).filter(
        (ing) => ing.id !== hunt.resource.id,
      );
      const otherIngCost = otherIngredients.reduce(
        (acc, ing) => acc + ing.quantity * getPrice(ing.id, ing.defaultPrice),
        0,
      );
      const eqSales = getSales(eq.id);

      const netEquip = eqPrice * (1 - marketTaxRate);
      const profitCraft = netEquip - otherIngCost;
      if (profitCraft > maxProfit) {
        maxProfit = profitCraft;
        bestCraftRow = eqRow;
        bestCraftIdx = eqIdx;
      }

      s1Rows.push([
        makeCell(`OPCIÓN B.${eqIdx + 1}: Crafteo`, { bgRgb: COLOR_PURPLE_BG, colorRgb: COLOR_PURPLE_TXT, bold: true }),
        cText(eq.name, false, "left", true),
        cText(`Nv. ${eq.level} ${eq.type}`, false, "center"),
        cKamasF(`D${optMapRow} + J${eqRow}`, false, true),
        cKamasF(`D${eqRow}/$B$4`, false),
        makeCell(null, { formula: `F${sebusRow}`, align: "center", numFmt: "#,##0" }),
        cKamasF(`G${sebusRow}`),
        cKamas(eqPrice, false, true),
        cKamasF(`H${eqRow} * (1 - $H$4)`),
        cKamas(otherIngCost, false, false, COLOR_AMBER_TXT),
        cKamasF(`I${eqRow} + G${sebusRow}`),
        cKamasF(`K${eqRow} - D${eqRow}`, false, true),
        cKamasF(`L${eqRow}/$B$4`, false, true, COLOR_EMERALD),
        cPercentF(`IF(D${eqRow}>0, L${eqRow}/D${eqRow}, 0)`),
        cKamasF(`M${eqRow} - M${rawRow}`, false, true, COLOR_PURPLE_TXT),
        cNum(eqSales.s24),
        cNum(eqSales.s7),
        cNum(eqSales.s30),
        cStrategyF(`IF(M${eqRow}>M${rawRow}, "CRAFTEAR " & B${eqRow}, "VENDER RECURSO")`),
        cStatusF(incCellRef),
      ]);
    });

    if (craftRows.length === 0) bestCraftRow = rawRow;
    huntRowIndexMap[hunt.id] = { incRow: startRowIdx, rawRow, bestCraftRow, bestCraftIdx };
    s1Rows.push([]);
  });

  const ws1 = XLSX.utils.aoa_to_sheet(s1Rows);
  ws1["!cols"] = [
    { wch: 32 }, { wch: 34 }, { wch: 22 }, { wch: 18 }, { wch: 16 },
    { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 18 },
    { wch: 18 }, { wch: 18 }, { wch: 20 }, { wch: 12 }, { wch: 18 },
    { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 28 }, { wch: 14 },
  ];

  XLSX.utils.book_append_sheet(wb, ws1, "ANALISIS_POR_BYC");
  XLSX.utils.book_append_sheet(
    wb,
    buildRankingSheet(sortedHunts, huntRowIndexMap, getSales, rankStartRow, rankEndRow, s2TotRow),
    "RESUMEN_EJECUTIVO_RANKING",
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildRecipesDetailSheet(sortedHunts, getPrice),
    "DETALLE_RECETAS_MATERIALES",
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildMarketSheet(sortedHunts, getPrice, getSales),
    "COTIZACIONES_Y_MERCADO",
  );

  return wb;
}

export function downloadBycWorkbook(options: BycExportOptions = {}): string {
  const wb = buildBycWorkbook(options);
  const fileName = `DOFUS_BYC_INVERSION_GRUPO_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}
