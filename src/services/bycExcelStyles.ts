import { SalesVolumeMap } from "./salesVolumeService";

export interface BycExportOptions {
  playersCount?: number;
  sebuscalinPrice?: number;
  marketTaxRate?: number;
  marketPrices?: Record<number, number>;
  salesVolumeMap?: SalesVolumeMap;
}

export const ZONE_ORDER = [
  "Astrub",
  "Castillo de Amakna",
  "Frigost I",
  "Frigost II",
  "Frigost III",
  "Dimensiones Divinas y Especiales",
];

export function normalizeZone(cat: string): string {
  if (cat === "Astrub") return "Astrub";
  if (cat === "Castillo de Amakna") return "Castillo de Amakna";
  if (cat === "Frigost I") return "Frigost I";
  if (cat === "Frigost II") return "Frigost II";
  if (cat === "Frigost III") return "Frigost III";
  return "Dimensiones Divinas y Especiales";
}

export const COLOR_NAVY = "0F172A";
export const COLOR_EMERALD = "059669";
export const COLOR_DEEP_EMERALD = "064E3B";
export const COLOR_SLATE_800 = "1E293B";
export const COLOR_SLATE_500 = "64748B";
export const COLOR_SLATE_400 = "94A3B8";
export const COLOR_SLATE_200 = "E2E8F0";
export const COLOR_SLATE_100 = "F1F5F9";
export const COLOR_SLATE_50 = "F8FAFC";
export const COLOR_WHITE = "FFFFFF";
export const COLOR_BORDER = "CBD5E1";
export const COLOR_BORDER_DARK = "334155";
export const COLOR_GOLD = "FDE047";
export const COLOR_GREEN_BG = "DCFCE7";
export const COLOR_GREEN_TXT = "15803D";
export const COLOR_RED_BG = "FEE2E2";
export const COLOR_RED_TXT = "B91C1C";
export const COLOR_PURPLE_BG = "F3E8FF";
export const COLOR_PURPLE_TXT = "7E22CE";
export const COLOR_SKY_BG = "E0F2FE";
export const COLOR_SKY_TXT = "0369A1";
export const COLOR_AMBER_BG = "FEF3C7";
export const COLOR_AMBER_TXT = "B45309";

export const BORDER_THIN = {
  top: { style: "thin", color: { rgb: COLOR_BORDER } },
  bottom: { style: "thin", color: { rgb: COLOR_BORDER } },
  left: { style: "thin", color: { rgb: COLOR_BORDER } },
  right: { style: "thin", color: { rgb: COLOR_BORDER } },
};

export const BORDER_HEADER = {
  top: { style: "thin", color: { rgb: COLOR_BORDER_DARK } },
  bottom: { style: "medium", color: { rgb: COLOR_EMERALD } },
  left: { style: "thin", color: { rgb: COLOR_BORDER_DARK } },
  right: { style: "thin", color: { rgb: COLOR_BORDER_DARK } },
};

export const BORDER_TOTAL = {
  top: { style: "thin", color: { rgb: COLOR_NAVY } },
  bottom: { style: "double", color: { rgb: COLOR_NAVY } },
  left: { style: "thin", color: { rgb: COLOR_BORDER } },
  right: { style: "thin", color: { rgb: COLOR_BORDER } },
};

export type ExcelCellValue = string | number | boolean | null | undefined;

export interface ExcelBorderSide {
  style: string;
  color: { rgb: string };
}

export interface ExcelBorderStyle {
  top?: ExcelBorderSide;
  bottom?: ExcelBorderSide;
  left?: ExcelBorderSide;
  right?: ExcelBorderSide;
}

export interface ExcelCellObject {
  v?: ExcelCellValue;
  f?: string;
  t: "s" | "n" | "b";
  z?: string;
  s: {
    fill?: { fgColor: { rgb: string } };
    font: {
      name: string;
      sz: number;
      bold: boolean;
      italic: boolean;
      color: { rgb: string };
    };
    alignment: {
      vertical: string;
      horizontal: string;
      wrapText: boolean;
    };
    border: ExcelBorderStyle;
  };
}

export interface CellOptions {
  formula?: string;
  numFmt?: string;
  type?: "s" | "n" | "b";
  bgRgb?: string;
  colorRgb?: string;
  bold?: boolean;
  italic?: boolean;
  fontSize?: number;
  align?: "left" | "center" | "right";
  border?: ExcelBorderStyle;
  wrap?: boolean;
}

export function makeCell(val: ExcelCellValue, opts: CellOptions = {}): ExcelCellObject {
  const cell: ExcelCellObject = {
    t: opts.type ?? (typeof val === "number" ? "n" : typeof val === "boolean" ? "b" : "s"),
    s: {
      fill: opts.bgRgb ? { fgColor: { rgb: opts.bgRgb } } : undefined,
      font: {
        name: "Segoe UI",
        sz: opts.fontSize || 9.5,
        bold: Boolean(opts.bold),
        italic: Boolean(opts.italic),
        color: opts.colorRgb ? { rgb: opts.colorRgb } : { rgb: "1E293B" },
      },
      alignment: {
        vertical: "center",
        horizontal: opts.align || (typeof val === "number" || opts.formula ? "right" : "left"),
        wrapText: Boolean(opts.wrap),
      },
      border: opts.border !== undefined ? opts.border : BORDER_THIN,
    },
  };
  if (opts.formula) {
    cell.f = opts.formula;
  } else {
    cell.v = val;
  }
  if (opts.numFmt) {
    cell.z = opts.numFmt;
  }

  return cell;
}

export const cHeader = (
  text: string,
  bgRgb = COLOR_NAVY,
  align: "left" | "center" | "right" = "center",
) =>
  makeCell(text, {
    bgRgb,
    colorRgb: COLOR_WHITE,
    bold: true,
    fontSize: 10,
    align,
    border: BORDER_HEADER,
    wrap: true,
  });

export const cText = (
  text: string,
  isZebra = false,
  align: "left" | "center" | "right" = "left",
  bold = false,
  colorRgb?: string,
) => makeCell(text, { bgRgb: isZebra ? COLOR_SLATE_50 : COLOR_WHITE, align, bold, colorRgb });

export const cKamas = (val: number, isZebra = false, bold = false, colorRgb?: string) =>
  makeCell(val, {
    numFmt: '#,##0 "K"',
    bgRgb: isZebra ? COLOR_SLATE_50 : COLOR_WHITE,
    bold,
    colorRgb: colorRgb || (val > 0 ? COLOR_NAVY : COLOR_SLATE_500),
    align: "right",
  });

export const cKamasF = (formula: string, isZebra = false, bold = false, colorRgb?: string) =>
  makeCell(null, {
    formula,
    numFmt: '#,##0 "K"',
    bgRgb: isZebra ? COLOR_SLATE_50 : COLOR_WHITE,
    bold,
    colorRgb,
    align: "right",
  });

export const cPercentF = (formula: string, isZebra = false, bold = false) =>
  makeCell(null, {
    formula,
    numFmt: "0.0%",
    bgRgb: isZebra ? COLOR_SLATE_50 : COLOR_WHITE,
    bold,
    align: "right",
  });

export const cNum = (num: number, isZebra = false, bold = false) =>
  makeCell(num, {
    numFmt: "#,##0",
    bgRgb: isZebra ? COLOR_SLATE_50 : COLOR_WHITE,
    bold,
    align: "center",
  });

export const cStatus = (val: string) =>
  makeCell(val, {
    bgRgb: val === "SÍ" ? COLOR_GREEN_BG : COLOR_RED_BG,
    colorRgb: val === "SÍ" ? COLOR_GREEN_TXT : COLOR_RED_TXT,
    bold: true,
    align: "center",
    border: BORDER_THIN,
  });

export const cStatusF = (formula: string) =>
  makeCell(null, {
    formula,
    bgRgb: COLOR_GREEN_BG,
    colorRgb: COLOR_GREEN_TXT,
    bold: true,
    align: "center",
    border: BORDER_THIN,
  });

export const cStrategyF = (formula: string, isZebra = false) =>
  makeCell(null, {
    formula,
    bgRgb: isZebra ? COLOR_SLATE_50 : COLOR_WHITE,
    colorRgb: COLOR_PURPLE_TXT,
    bold: true,
    align: "center",
    border: BORDER_THIN,
  });

export const cTotal = (
  val: ExcelCellValue,
  formula?: string,
  numFmt?: string,
  align: "left" | "center" | "right" = "right",
) =>
  makeCell(val, {
    formula,
    numFmt,
    bgRgb: COLOR_SLATE_200,
    colorRgb: COLOR_NAVY,
    bold: true,
    fontSize: 10,
    align,
    border: BORDER_TOTAL,
  });
