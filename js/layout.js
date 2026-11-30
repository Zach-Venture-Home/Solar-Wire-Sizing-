/**
 * Minimum inverter or Powerwall count from the panel count and the
 * datasheet limits already stored on each device.
 */
import { inverterById, inverterRating } from "./data/devices.js?v=10";

export function defaultModule(inverter) {
  if (inverter?.module?.watts) {
    const [lo, hi] = inverter.module.watts;
    return { watts: Math.round((lo + hi) / 2), voc: null, isc: null, needsString: false };
  }
  if (inverter?.pv) {
    return { watts: 400, voc: 40, isc: 13, needsString: true };
  }
  return { watts: 400, voc: null, isc: null, needsString: false };
}

export function belowMinimum(count, minimum) {
  return Number(count) < Number(minimum);
}

export function enphaseFit(panelCount, maxPerBranch) {
  const panels = Math.max(0, Math.round(Number(panelCount) || 0));
  const max = Math.max(1, Math.round(Number(maxPerBranch) || 1));
  const branches = panels === 0 ? 0 : Math.ceil(panels / max);
  const why = `${panels} panels = ${panels} micros (1 per panel). ${panels} ÷ max ${max} per branch = ${branches} branch${branches === 1 ? "" : "es"}.`;
  return {
    count: Math.max(panels, 1),
    minimum: Math.max(panels, 1),
    branches,
    why,
    warnings: [],
    kind: "enphase",
  };
}

export function tsiFit({ panelCount, watts, voc, isc, acWatts, pv }) {
  return stringFit({
    panelCount,
    watts,
    voc,
    isc,
    pv,
    maxDc: (Number(acWatts) || 0) * (pv?.dcAc || 1.7),
    powerWhy: (panels, dcW, maxDc, units) =>
      `${panels} × ${num(watts)} W = ${num(dcW)} W. Max DC ${num(maxDc)} W per inverter (1.7 × ${num(acWatts)} W) = ${units} inverter${units === 1 ? "" : "s"}.`,
    unitWord: "inverter",
    kind: "tsi",
  });
}

export function pw3Fit({ panelCount, watts, voc, isc, pv }) {
  const stcW = (pv?.stcKw || 20) * 1000;
  return stringFit({
    panelCount,
    watts,
    voc,
    isc,
    pv,
    maxDc: stcW,
    powerWhy: (panels, dcW, maxDc, units) =>
      `${panels} × ${num(watts)} W = ${num(dcW)} W. Max ${num(maxDc / 1000)} kW STC per Powerwall 3 = ${units} unit${units === 1 ? "" : "s"}.`,
    unitWord: "unit",
    kind: "pw3",
    expansions: 0,
  });
}

export function recommend(state) {
  const inv = inverterById(state.inverterId);
  if (!inv) return null;
  const rating = inverterRating(inv, state.voltage, state.outputId);
  if (inv.role === "micro") return enphaseFit(state.panelCount, rating?.maxPer20A || inv.maxPer20A || 1);
  if (inv.id === "tsi") {
    return tsiFit({
      panelCount: state.panelCount,
      watts: state.moduleWatts,
      voc: state.moduleVoc,
      isc: state.moduleIsc,
      acWatts: (rating?.output?.kw || 7.6) * 1000,
      pv: inv.pv,
    });
  }
  if (inv.id === "pw3") {
    return pw3Fit({
      panelCount: state.panelCount,
      watts: state.moduleWatts,
      voc: state.moduleVoc,
      isc: state.moduleIsc,
      pv: inv.pv,
    });
  }
  return null;
}

export function recommendAc(state) {
  if (state.acCouple !== true) return null;
  if (state.acFamily === "enphase") {
    const inv = inverterById(state.acInverterId);
    if (!inv) return null;
    const rating = inverterRating(inv, state.voltage, null);
    return enphaseFit(state.acPanelCount, rating?.maxPer20A || inv.maxPer20A || 1);
  }
  if (state.acFamily === "tsi") {
    const inv = inverterById("tsi");
    const rating = inverterRating(inv, 240, state.acOutputId || "7.6");
    return tsiFit({
      panelCount: state.acPanelCount,
      watts: state.acModuleWatts,
      voc: state.acModuleVoc,
      isc: state.acModuleIsc,
      acWatts: (rating?.output?.kw || 7.6) * 1000,
      pv: inv.pv,
    });
  }
  return null;
}

function stringFit({ panelCount, watts, voc, isc, pv, maxDc, powerWhy, unitWord, kind, expansions }) {
  const panels = Math.max(0, Math.round(Number(panelCount) || 0));
  const plan = modulesPerString(panels, voc, pv?.vmppt?.[0] ?? 60, pv?.vmppt?.[1] ?? 480);
  const inputs = stringInputs(pv, isc);
  const unitsStrings = Math.max(1, Math.ceil(plan.strings / Math.max(1, inputs.maxStrings) - 1e-9));
  const dcW = panels * (Number(watts) || 0);
  const unitsPower = unitsFor(dcW, maxDc);
  const minimum = Math.max(unitsPower, unitsStrings, 1);
  const word = (n) => `${n} ${unitWord}${n === 1 ? "" : "s"}`;
  const why = unitsPower >= unitsStrings
    ? powerWhy(panels, dcW, maxDc, unitsPower)
    : `${panels} panels ÷ ${plan.perString} per string (Voc ${num(voc)} V in the ${plan.vMin}–${plan.vMax} V window) = ${plan.strings} strings. ${inputs.note}. ${plan.strings} ÷ ${inputs.maxStrings} MPPT inputs = ${word(unitsStrings)}.`;
  const warnings = [];
  if (Number(voc) > 0 && !plan.voltageOk) {
    warnings.push(`Module Voc ${num(voc)} V does not land in the ${plan.vMin}–${plan.vMax} V window for these panels.`);
  }
  if (inputs.over) warnings.push(inputs.note);
  return {
    count: minimum,
    minimum,
    why,
    warnings,
    plan,
    maxStrings: inputs.maxStrings,
    unitsPower,
    unitsStrings,
    kind,
    expansions: expansions ?? 0,
  };
}

function modulesPerString(panelCount, voc, vMin, vMax) {
  const panels = Math.max(1, Math.round(Number(panelCount) || 1));
  const v = Number(voc);
  if (!(v > 0)) {
    return { perString: panels, strings: 1, minMods: 1, maxMods: panels, voltageOk: false, vMin, vMax };
  }
  const rawMax = Math.floor(vMax / v);
  const maxMods = Math.max(1, rawMax);
  const minMods = Math.max(1, Math.ceil(vMin / v));
  let perString = Math.min(panels, maxMods);
  const voltageOk = rawMax >= 1 && perString >= minMods && perString * v <= vMax + 1e-9 && perString * v + 1e-9 >= vMin;
  if (!voltageOk && perString < minMods) perString = Math.min(panels, minMods);
  const strings = Math.max(1, Math.ceil(panels / Math.max(1, perString)));
  return { perString, strings, minMods, maxMods, voltageOk, vMin, vMax };
}

function stringInputs(pv, isc) {
  const slots = connectorList(pv);
  const per = pv?.isc || 15;
  const jumped = pv?.iscJumper || per;
  const i = Number(isc);
  if (!(i > 0)) {
    const maxStrings = slots.reduce((sum, n) => sum + n, 0);
    return { maxStrings, note: `${maxStrings} string inputs` };
  }
  if (i > jumped + 1e-9) {
    return {
      maxStrings: 1,
      over: true,
      note: `Isc ${num(i)} A is above the ${num(jumped)} A jumpered limit`,
    };
  }
  const direct = slots.reduce((sum, n) => sum + mpptCapacity(i, per, n), 0);
  if (direct > 0) {
    return { maxStrings: direct, note: `${direct} string inputs at ${num(per)} A Isc per MPPT` };
  }
  const pairs = Math.max(1, Math.floor(slots.length / 2));
  return {
    maxStrings: pairs,
    note: `Isc ${num(i)} A needs a jumper (≤ ${num(jumped)} A), ${pairs} jumpered inputs`,
  };
}

function connectorList(pv) {
  if (pv?.connectors && /^\d+(?:-\d+)*$/.test(pv.connectors)) {
    return pv.connectors.split("-").map((part) => Number(part));
  }
  return Array.from({ length: pv?.mppts || 1 }, () => 1);
}

function mpptCapacity(isc, limit, slots) {
  let n = 0;
  for (let k = 1; k <= slots; k += 1) {
    if (k * isc <= limit + 1e-9) n = k;
  }
  return n;
}

function unitsFor(dcW, maxDc) {
  if (!(dcW > 0) || !(maxDc > 0)) return 1;
  return Math.max(1, Math.ceil(dcW / maxDc - 1e-9));
}

function num(n) {
  if (!Number.isFinite(Number(n))) return "0";
  const r = Math.round(Number(n) * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}
