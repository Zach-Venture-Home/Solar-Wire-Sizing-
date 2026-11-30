/**
 * Numeric values used by the sizing engine.
 * Section numbers only. Ampacity and fill figures are the table values
 * needed to calculate; they are the same copper/aluminum ratings published
 * in Table 310.16 (2020–2026) and Table 310.15(B)(16) (2014/2017).
 * Ambient factors are the 30°C-base correction factors.
 * Conduit areas are Chapter 9, Table 4 (100% internal area, in²).
 * Conductor areas are Chapter 9, Table 5 for THHN/THWN/THWN-2 (in²).
 */

export const EDITIONS = [2014, 2017, 2020, 2023, 2026];

/** 240.6(A) standard ampere ratings. */
export const STANDARD_OCPD = [
  15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175,
  200, 225, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1200, 1600,
  2000, 2500, 3000, 4000, 5000, 6000,
];

/**
 * Conductor order, small to large.
 * amp is Table 310.16 / 310.15(B)(16): {60, 75, 90}.
 * cm is circular mils (Chapter 9, Table 8).
 * area is THHN/THWN-2 approximate area, Chapter 9 Table 5.
 */
export const CONDUCTORS = [
  { id: "14", label: "14 AWG", cm: 4110, area: 0.0097, cu: { 60: 15, 75: 20, 90: 25 }, al: null },
  { id: "12", label: "12 AWG", cm: 6530, area: 0.0133, cu: { 60: 20, 75: 25, 90: 30 }, al: { 60: 15, 75: 20, 90: 25 } },
  { id: "10", label: "10 AWG", cm: 10380, area: 0.0211, cu: { 60: 30, 75: 35, 90: 40 }, al: { 60: 25, 75: 30, 90: 35 } },
  { id: "8", label: "8 AWG", cm: 16510, area: 0.0366, cu: { 60: 40, 75: 50, 90: 55 }, al: { 60: 35, 75: 40, 90: 45 } },
  { id: "6", label: "6 AWG", cm: 26240, area: 0.0507, cu: { 60: 55, 75: 65, 90: 75 }, al: { 60: 40, 75: 50, 90: 55 } },
  { id: "4", label: "4 AWG", cm: 41740, area: 0.0824, cu: { 60: 70, 75: 85, 90: 95 }, al: { 60: 55, 75: 65, 90: 75 } },
  { id: "3", label: "3 AWG", cm: 52620, area: 0.0973, cu: { 60: 85, 75: 100, 90: 115 }, al: { 60: 65, 75: 75, 90: 85 } },
  { id: "2", label: "2 AWG", cm: 66360, area: 0.1158, cu: { 60: 95, 75: 115, 90: 130 }, al: { 60: 75, 75: 90, 90: 100 } },
  { id: "1", label: "1 AWG", cm: 83690, area: 0.1562, cu: { 60: 110, 75: 130, 90: 145 }, al: { 60: 85, 75: 100, 90: 115 } },
  { id: "1/0", label: "1/0 AWG", cm: 105600, area: 0.1855, cu: { 60: 125, 75: 150, 90: 170 }, al: { 60: 100, 75: 120, 90: 135 } },
  { id: "2/0", label: "2/0 AWG", cm: 133100, area: 0.2223, cu: { 60: 145, 75: 175, 90: 195 }, al: { 60: 115, 75: 135, 90: 150 } },
  { id: "3/0", label: "3/0 AWG", cm: 167800, area: 0.2679, cu: { 60: 165, 75: 200, 90: 225 }, al: { 60: 130, 75: 155, 90: 175 } },
  { id: "4/0", label: "4/0 AWG", cm: 211600, area: 0.3237, cu: { 60: 195, 75: 230, 90: 260 }, al: { 60: 150, 75: 180, 90: 205 } },
  { id: "250", label: "250 kcmil", cm: 250000, area: 0.397, cu: { 60: 215, 75: 255, 90: 290 }, al: { 60: 170, 75: 205, 90: 230 } },
  { id: "300", label: "300 kcmil", cm: 300000, area: 0.4608, cu: { 60: 240, 75: 285, 90: 320 }, al: { 60: 195, 75: 230, 90: 255 } },
  { id: "350", label: "350 kcmil", cm: 350000, area: 0.5242, cu: { 60: 260, 75: 310, 90: 350 }, al: { 60: 210, 75: 250, 90: 280 } },
  { id: "400", label: "400 kcmil", cm: 400000, area: 0.5863, cu: { 60: 280, 75: 335, 90: 380 }, al: { 60: 225, 75: 270, 90: 305 } },
  { id: "500", label: "500 kcmil", cm: 500000, area: 0.7163, cu: { 60: 320, 75: 380, 90: 430 }, al: { 60: 260, 75: 310, 90: 350 } },
  { id: "600", label: "600 kcmil", cm: 600000, area: 0.8676, cu: { 60: 350, 75: 420, 90: 475 }, al: { 60: 285, 75: 340, 90: 385 } },
  { id: "700", label: "700 kcmil", cm: 700000, area: 1.0496, cu: { 60: 385, 75: 460, 90: 520 }, al: { 60: 315, 75: 375, 90: 425 } },
  { id: "750", label: "750 kcmil", cm: 750000, area: 1.1381, cu: { 60: 400, 75: 475, 90: 535 }, al: { 60: 320, 75: 385, 90: 435 } },
  { id: "800", label: "800 kcmil", cm: 800000, area: 1.2272, cu: { 60: 410, 75: 490, 90: 555 }, al: { 60: 330, 75: 395, 90: 445 } },
  { id: "900", label: "900 kcmil", cm: 900000, area: 1.4138, cu: { 60: 435, 75: 520, 90: 585 }, al: { 60: 355, 75: 425, 90: 480 } },
  { id: "1000", label: "1000 kcmil", cm: 1000000, area: 1.6118, cu: { 60: 455, 75: 545, 90: 615 }, al: { 60: 375, 75: 445, 90: 500 } },
];

/** 240.4(D) small-conductor overcurrent caps. */
export const SMALL_CONDUCTOR_MAX = {
  cu: { 14: 15, 12: 20, 10: 30 },
  al: { 12: 15, 10: 25 },
};

/**
 * Table 250.122. Rows are "not exceeding" the OCPD rating.
 * 2026 changes aluminum only at 5000 A and 6000 A (1250 kcmil); residential
 * sizes below that are unchanged, and those two rows are not used here.
 */
export const EGC_TABLE = [
  { maxOcpd: 15, cu: "14", al: "12" },
  { maxOcpd: 20, cu: "12", al: "10" },
  { maxOcpd: 60, cu: "10", al: "8" },
  { maxOcpd: 100, cu: "8", al: "6" },
  { maxOcpd: 200, cu: "6", al: "4" },
  { maxOcpd: 300, cu: "4", al: "2" },
  { maxOcpd: 400, cu: "3", al: "1" },
  { maxOcpd: 500, cu: "2", al: "1/0" },
  { maxOcpd: 600, cu: "1", al: "2/0" },
  { maxOcpd: 800, cu: "1/0", al: "3/0" },
  { maxOcpd: 1000, cu: "2/0", al: "4/0" },
  { maxOcpd: 1200, cu: "3/0", al: "250" },
  { maxOcpd: 1600, cu: "4/0", al: "350" },
  { maxOcpd: 2000, cu: "250", al: "400" },
  { maxOcpd: 2500, cu: "350", al: "600" },
  { maxOcpd: 3000, cu: "400", al: "600" },
  { maxOcpd: 4000, cu: "500", al: "750" },
  { maxOcpd: 5000, cu: "700", al: "1200" },
  { maxOcpd: 6000, cu: "800", al: "1200" },
];

/**
 * Ambient correction, 30°C base.
 * `max` is the top of the band in °C. A temperature uses the first band whose max >= temp.
 * null means that insulation column has no factor (do not use).
 */
export const AMBIENT_BANDS = [
  { id: "10", label: "10°C or less", min: -40, max: 10, f: { 60: 1.29, 75: 1.2, 90: 1.15 } },
  { id: "15", label: "11–15°C", min: 11, max: 15, f: { 60: 1.22, 75: 1.15, 90: 1.12 } },
  { id: "20", label: "16–20°C", min: 16, max: 20, f: { 60: 1.15, 75: 1.11, 90: 1.08 } },
  { id: "25", label: "21–25°C", min: 21, max: 25, f: { 60: 1.08, 75: 1.05, 90: 1.04 } },
  { id: "30", label: "26–30°C", min: 26, max: 30, f: { 60: 1.0, 75: 1.0, 90: 1.0 } },
  { id: "35", label: "31–35°C", min: 31, max: 35, f: { 60: 0.91, 75: 0.94, 90: 0.96 } },
  { id: "40", label: "36–40°C", min: 36, max: 40, f: { 60: 0.82, 75: 0.88, 90: 0.91 } },
  { id: "45", label: "41–45°C", min: 41, max: 45, f: { 60: 0.71, 75: 0.82, 90: 0.87 } },
  { id: "50", label: "46–50°C", min: 46, max: 50, f: { 60: 0.58, 75: 0.75, 90: 0.82 } },
  { id: "55", label: "51–55°C", min: 51, max: 55, f: { 60: 0.41, 75: 0.67, 90: 0.76 } },
  { id: "60", label: "56–60°C", min: 56, max: 60, f: { 60: null, 75: 0.58, 90: 0.71 } },
  { id: "65", label: "61–65°C", min: 61, max: 65, f: { 60: null, 75: 0.47, 90: 0.65 } },
  { id: "70", label: "66–70°C", min: 66, max: 70, f: { 60: null, 75: 0.33, 90: 0.58 } },
  { id: "75", label: "71–75°C", min: 71, max: 75, f: { 60: null, 75: null, 90: 0.5 } },
  { id: "80", label: "76–80°C", min: 76, max: 80, f: { 60: null, 75: null, 90: 0.41 } },
  { id: "85", label: "81–85°C", min: 81, max: 85, f: { 60: null, 75: null, 90: 0.29 } },
];

/** More than three current-carrying conductors. */
export const CCC_FACTORS = [
  { max: 3, factor: 1, label: "1–3" },
  { max: 6, factor: 0.8, label: "4–6" },
  { max: 9, factor: 0.7, label: "7–9" },
  { max: 20, factor: 0.5, label: "10–20" },
  { max: 30, factor: 0.45, label: "21–30" },
  { max: 40, factor: 0.4, label: "31–40" },
  { max: Infinity, factor: 0.35, label: "41 or more" },
];

/**
 * Rooftop temperature adder.
 * 2014: distance table, 310.15(B)(3)(c).
 * 2017: 310.15(B)(3)(c), +33°C when within 7/8 in. of the roof.
 * 2020, 2023, 2026: 310.15(B)(2), +33°C when the bottom of the raceway is
 * less than 7/8 in. above the roof. XHHW-2 is exempt in each of these editions.
 */
export const ROOFTOP_THRESHOLD_IN = 0.875;

export const ROOFTOP_2014 = [
  { id: "0.5", label: "0 to 1/2 in. above the roof", maxIn: 0.5, adder: 33 },
  { id: "3.5", label: "Above 1/2 in. to 3-1/2 in.", maxIn: 3.5, adder: 22 },
  { id: "12", label: "Above 3-1/2 in. to 12 in.", maxIn: 12, adder: 17 },
  { id: "36", label: "Above 12 in. to 36 in.", maxIn: 36, adder: 14 },
  { id: "above", label: "More than 36 in. above the roof", maxIn: Infinity, adder: 0 },
];

/** Chapter 9 Table 1 fill limits. */
export function fillPercent(conductorCount) {
  if (conductorCount <= 1) return 0.53;
  if (conductorCount === 2) return 0.31;
  return 0.4;
}

/** Chapter 9 Table 4, 100% area in square inches. */
export const CONDUITS = {
  emt: {
    id: "emt",
    label: "EMT",
    sizes: [
      ["1/2", 0.304],
      ["3/4", 0.533],
      ["1", 0.864],
      ["1-1/4", 1.496],
      ["1-1/2", 2.036],
      ["2", 3.356],
      ["2-1/2", 5.858],
      ["3", 8.846],
      ["3-1/2", 11.545],
      ["4", 14.753],
    ],
  },
  pvc40: {
    id: "pvc40",
    label: "PVC Schedule 40",
    sizes: [
      ["1/2", 0.285],
      ["3/4", 0.508],
      ["1", 0.832],
      ["1-1/4", 1.453],
      ["1-1/2", 1.986],
      ["2", 3.291],
      ["2-1/2", 4.695],
      ["3", 7.268],
      ["3-1/2", 9.737],
      ["4", 12.554],
    ],
  },
  pvc80: {
    id: "pvc80",
    label: "PVC Schedule 80",
    sizes: [
      ["1/2", 0.217],
      ["3/4", 0.409],
      ["1", 0.688],
      ["1-1/4", 1.237],
      ["1-1/2", 1.711],
      ["2", 2.874],
      ["2-1/2", 4.119],
      ["3", 6.442],
      ["3-1/2", 8.688],
      ["4", 11.258],
    ],
  },
  rmc: {
    id: "rmc",
    label: "RMC",
    sizes: [
      ["1/2", 0.314],
      ["3/4", 0.549],
      ["1", 0.887],
      ["1-1/4", 1.526],
      ["1-1/2", 2.071],
      ["2", 3.408],
      ["2-1/2", 4.866],
      ["3", 7.499],
      ["3-1/2", 10.01],
      ["4", 12.882],
    ],
  },
  lfmc: {
    id: "lfmc",
    label: "LFMC",
    sizes: [
      ["1/2", 0.317],
      ["3/4", 0.533],
      ["1", 0.864],
      ["1-1/4", 1.497],
      ["1-1/2", 2.036],
      ["2", 3.356],
    ],
  },
};

/** Resistivity constant for the approximate voltage-drop formula, 75°C. */
export const VD_K = { cu: 12.9, al: 21.2 };

export function conductorById(id) {
  return CONDUCTORS.find((c) => c.id === id) || null;
}

export function citations(edition) {
  const modern = edition >= 2020;
  return {
    ampacityTable: modern ? "310.16" : "310.15(B)(16)",
    ambient: modern ? "310.15(B)(1)" : "310.15(B)(2)(a)",
    adjustment: modern ? "310.15(C)(1)" : "310.15(B)(3)(a)",
    rooftop: edition <= 2017 ? "310.15(B)(3)(c)" : "310.15(B)(2)",
    termination: "110.14(C)",
    conductorAmpacity: "690.8(B)",
    maxCurrent: "690.8(A)",
    interconnected: modern ? "705.28" : "705.60",
    ocpdRatings: "240.6(A)",
    nextSize: "240.4(B)",
    smallConductor: "240.4(D)",
    egc: edition >= 2026 ? "250.122(D)" : "250.122(B)",
    egcTable: "250.122",
    fill: "Chapter 9, Tables 1, 4, and 5",
    supplyMin: modern ? "705.11(B)" : null,
    supplyLength: edition <= 2017 ? "705.31" : edition === 2023 ? "705.11" : "705.11(C)",
    loadSide: edition === 2014 ? "705.12(D)" : "705.12(B)",
    nipple: modern ? "310.15(C)(1)" : "310.15(B)(3)(a)",
  };
}
