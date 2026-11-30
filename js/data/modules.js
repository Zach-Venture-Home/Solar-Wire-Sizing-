/**
 * Modules Venture Home actually installs.
 * Electrical values are copied from the manufacturer datasheet named on each row.
 * A model is omitted when any of Pmax, Voc, Isc, Vmp, Imp, or the Voc
 * temperature coefficient could not be read from that sheet.
 */

const QTRON_DOC = "Q.TRON_BLK_M-G2+_series_DCA_420-440_2026-04_Rev02_NA";
const QTRON_DATE = "April 2026, Rev 02";
const QTRON_AC_DOC = "Q.TRON_AC_MODULE_series_DCA_420-440_2026-08_Rev03_NA";
const QTRON_AC_DATE = "August 2026, Rev 03";
const JA_DOC = "JAM54D40 GB, Global-EN-20240314A";
const JA_DATE = "14 March 2024";

const QTRON_MICRO = {
  model: "Q.MI.349B-G1",
  amps: 1.45,
  va: 349,
  peakVa: 366,
  maxPer20A: 11,
  voltage: 240,
};

function qtron(watts, isc, voc, imp, vmp, rank) {
  return {
    id: `qcells-qtron-${watts}`,
    brand: "Qcells",
    series: "Q.TRON BLK M-G2+",
    name: `Q.TRON BLK M-G2+ ${watts} W`,
    watts,
    isc,
    voc,
    imp,
    vmp,
    vocCoeffPctPerK: -0.24,
    rank,
    doc: QTRON_DOC,
    docDate: QTRON_DATE,
    source: "https://us.qcells.com/q-tron-blk-m-g2/",
    integratedMicro: null,
    confirmZach: false,
  };
}

function qtronAc(watts, isc, voc, imp, vmp, rank) {
  return {
    id: `qcells-qtron-ac-${watts}`,
    brand: "Qcells",
    series: "Q.TRON BLK M-G2+/AC",
    name: `Q.TRON AC ${watts} W`,
    watts,
    isc,
    voc,
    imp,
    vmp,
    vocCoeffPctPerK: -0.24,
    rank,
    doc: QTRON_AC_DOC,
    docDate: QTRON_AC_DATE,
    source: "https://us.qcells.com/q-tron-blk-m-g2-ac/",
    integratedMicro: { ...QTRON_MICRO },
    confirmZach: false,
  };
}

function ja(watts, isc, voc, imp, vmp, rank) {
  return {
    id: `ja-jam54d40-${watts}`,
    brand: "JA Solar",
    series: "JAM54D40 GB",
    name: `JAM54D40 ${watts}/GB`,
    watts,
    isc,
    voc,
    imp,
    vmp,
    vocCoeffPctPerK: -0.26,
    rank,
    doc: JA_DOC,
    docDate: JA_DATE,
    source: "https://www.jasolar.com/uploadfile/fujian/2024/0328/18240062617b58.pdf",
    integratedMicro: null,
    confirmZach: true,
  };
}

export const MODULES = [
  qtron(435, 13.82, 39.60, 13.13, 33.14, 0),
  qtron(430, 13.74, 39.32, 13.05, 32.94, 1),
  qtron(440, 13.90, 39.88, 13.20, 33.33, 2),
  qtron(425, 13.66, 39.03, 12.98, 32.74, 3),
  qtronAc(435, 13.82, 39.60, 13.13, 33.14, 4),
  qtronAc(430, 13.74, 39.32, 13.05, 32.94, 5),
  qtronAc(440, 13.90, 39.88, 13.20, 33.33, 6),
  qtronAc(425, 13.66, 39.03, 12.98, 32.74, 7),
  ja(440, 13.85, 39.38, 13.18, 33.37, 0),
  ja(435, 13.80, 39.11, 13.13, 33.13, 1),
  ja(430, 13.75, 38.84, 13.08, 32.88, 2),
  ja(425, 13.70, 38.56, 13.02, 32.64, 3),
  ja(445, 13.90, 39.65, 13.23, 33.64, 4),
  ja(420, 13.65, 38.28, 12.97, 32.38, 5),
];

export const DEFAULT_MODULE_ID = "qcells-qtron-435";

export function moduleById(id) {
  return MODULES.find((item) => item.id === id) || null;
}

export function modulesForBrand(brand) {
  return MODULES.filter((item) => item.brand === brand).sort((a, b) => a.rank - b.rank);
}

export function defaultModuleForBrand(brand) {
  return modulesForBrand(brand)[0] || null;
}

export function catalogModule(state, ac = false) {
  const custom = ac ? state.acModuleCustom : state.moduleCustom;
  const id = ac ? state.acModuleId : state.moduleId;
  if (custom || !id || id === "custom") return null;
  return moduleById(id);
}

export function applyModule(state, mod, ac = false) {
  if (!mod) return state;
  if (ac) {
    state.acModuleId = mod.id;
    state.acModuleBrand = mod.brand;
    state.acModuleCustom = false;
    state.acModuleWatts = mod.watts;
    state.acModuleVoc = mod.voc;
    state.acModuleIsc = mod.isc;
    state.acModuleVmp = mod.vmp;
    state.acModuleImp = mod.imp;
    state.acModuleVocCoeff = mod.vocCoeffPctPerK;
    state.acFitTouched = false;
    return state;
  }
  state.moduleId = mod.id;
  state.moduleBrand = mod.brand;
  state.moduleCustom = false;
  state.moduleWatts = mod.watts;
  state.moduleVoc = mod.voc;
  state.moduleIsc = mod.isc;
  state.moduleVmp = mod.vmp;
  state.moduleImp = mod.imp;
  state.moduleVocCoeff = mod.vocCoeffPctPerK;
  state.fitTouched = false;
  state.stringsTouched = false;
  return state;
}

export function pairingWarnings(micro, mod) {
  const limits = micro?.module;
  if (!limits || !mod || mod.integratedMicro) return [];
  const name = mod.name || "This module";
  const warnings = [];
  if (limits.watts && (mod.watts < limits.watts[0] || mod.watts > limits.watts[1])) {
    warnings.push(`${name} is ${mod.watts} W. ${micro.name} is paired with ${limits.watts[0]}–${limits.watts[1]} W modules (${micro.doc}).`);
  }
  if (limits.iscMax && mod.isc > limits.iscMax) {
    warnings.push(`Module Isc ${mod.isc} A is above the ${limits.iscMax} A maximum for ${micro.name}.`);
  }
  if (limits.vdcMax && mod.voc > limits.vdcMax) {
    warnings.push(`Module Voc ${mod.voc} V is above the ${limits.vdcMax} V DC maximum for ${micro.name}.`);
  }
  if (limits.mppt && mod.vmp && (mod.vmp < limits.mppt[0] || mod.vmp > limits.mppt[1])) {
    warnings.push(`Module Vmp ${mod.vmp} V is outside the ${limits.mppt[0]}–${limits.mppt[1]} V MPPT window for ${micro.name}.`);
  }
  return warnings;
}
