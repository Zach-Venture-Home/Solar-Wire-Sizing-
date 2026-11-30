/**
 * Minimum inverter or Powerwall count from the panel count and the
 * datasheet limits already stored on each device.
 */
import { inverterById, inverterRating } from "./data/devices.js?v=11";
import { catalogModule } from "./data/modules.js?v=11";
import { territoryById } from "./data/states.js?v=11";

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

/** 690.7 cold open-circuit voltage. coeffPctPerK is the datasheet βVoc in %/K. */
export function coldVoc(voc, coeffPctPerK, tMinC) {
  const v = Number(voc);
  const coeff = Number(coeffPctPerK);
  const tMin = Number(tMinC);
  if (!(v > 0) || !Number.isFinite(coeff) || !Number.isFinite(tMin)) return null;
  return v * (1 + (coeff / 100) * (tMin - 25));
}

function designTemp(state) {
  const place = territoryById(state.stateId);
  if (!place || !Number.isFinite(place.ashraeMinC)) return null;
  return { tMin: place.ashraeMinC, station: place.ashraeStation || place.station };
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

export function tsiFit({ panelCount, watts, voc, isc, acWatts, pv, vmp, vocCoeff, tMin, vAbsMax }) {
  return stringFit({
    panelCount,
    watts,
    voc,
    isc,
    pv,
    vmp,
    vocCoeff,
    tMin,
    vAbsMax: vAbsMax ?? pv?.vMax,
    maxDc: (Number(acWatts) || 0) * (pv?.dcAc || 1.7),
    powerWhy: (panels, dcW, maxDc, units) =>
      `${panels} × ${num(watts)} W = ${num(dcW)} W. Max DC ${num(maxDc)} W per inverter (1.7 × ${num(acWatts)} W) = ${units} inverter${units === 1 ? "" : "s"}.`,
    unitWord: "inverter",
    kind: "tsi",
  });
}

export function pw3Fit({ panelCount, watts, voc, isc, pv, vmp, vocCoeff, tMin, vAbsMax }) {
  const stcW = (pv?.stcKw || 20) * 1000;
  return stringFit({
    panelCount,
    watts,
    voc,
    isc,
    pv,
    vmp,
    vocCoeff,
    tMin,
    vAbsMax: vAbsMax ?? pv?.vMax,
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
  const mod = catalogModule(state);
  const micro = mod?.integratedMicro;
  if (micro && inv.role === "micro") {
    const fit = enphaseFit(state.panelCount, micro.maxPer20A);
    fit.why = `${state.panelCount} ${mod.name} modules, each with a ${micro.model}. ${fit.why}`;
    if (rating && Math.abs(rating.amps - micro.amps) > 0.01) {
      fit.warnings.push(`${mod.name} includes the ${micro.model} (${micro.amps} A, ${micro.maxPer20A} per 20 A branch). That micro sizes the branches, not the ${inv.name} selected earlier.`);
    }
    return fit;
  }
  if (micro && (inv.id === "tsi" || inv.id === "pw3")) {
    const branches = Math.max(1, Math.ceil((Number(state.panelCount) || 0) / micro.maxPer20A));
    return {
      count: Math.max(1, state.inverterCount || 1),
      minimum: 1,
      branches,
      why: `${mod.name} includes a ${micro.model}. These panels are AC modules, so they do not add ${inv.name} units. ${state.panelCount} ÷ max ${micro.maxPer20A} per branch = ${branches} branches.`,
      warnings: [`${mod.name} is an AC module. The roof run is sized from the ${micro.model}, not as a DC string.`],
      kind: inv.id,
      plan: null,
    };
  }
  const temp = designTemp(state);
  const stringArgs = {
    panelCount: state.panelCount,
    watts: state.moduleWatts,
    voc: state.moduleVoc,
    isc: state.moduleIsc,
    vmp: state.moduleVmp,
    vocCoeff: state.moduleVocCoeff,
    tMin: temp?.tMin,
  };
  if (inv.role === "micro") return enphaseFit(state.panelCount, rating?.maxPer20A || inv.maxPer20A || 1);
  if (inv.id === "tsi") {
    return tsiFit({ ...stringArgs, acWatts: (rating?.output?.kw || 7.6) * 1000, pv: inv.pv });
  }
  if (inv.id === "pw3") return pw3Fit({ ...stringArgs, pv: inv.pv });
  return null;
}

export function recommendAc(state) {
  if (state.acCouple !== true) return null;
  const mod = catalogModule(state, true);
  const temp = designTemp(state);
  if (state.acFamily === "enphase") {
    const inv = inverterById(state.acInverterId);
    if (!inv) return null;
    const rating = inverterRating(inv, state.voltage, null);
    const per = mod?.integratedMicro?.maxPer20A || rating?.maxPer20A || inv.maxPer20A || 1;
    const fit = enphaseFit(state.acPanelCount, per);
    if (mod?.integratedMicro) {
      fit.why = `${state.acPanelCount} ${mod.name} modules, each with a ${mod.integratedMicro.model}. ${fit.why}`;
    }
    return fit;
  }
  if (state.acFamily === "tsi") {
    const inv = inverterById("tsi");
    const rating = inverterRating(inv, 240, state.acOutputId || "7.6");
    if (mod?.integratedMicro) {
      const branches = Math.max(1, Math.ceil((Number(state.acPanelCount) || 0) / mod.integratedMicro.maxPer20A));
      return {
        count: 1,
        minimum: 1,
        branches,
        why: `${mod.name} includes a ${mod.integratedMicro.model}. ${state.acPanelCount} ÷ max ${mod.integratedMicro.maxPer20A} per branch = ${branches} branches.`,
        warnings: [`${mod.name} is an AC module, so it is not a DC string on the Solar Inverter.`],
        kind: "tsi",
      };
    }
    return tsiFit({
      panelCount: state.acPanelCount,
      watts: state.acModuleWatts,
      voc: state.acModuleVoc,
      isc: state.acModuleIsc,
      vmp: state.acModuleVmp,
      vocCoeff: state.acModuleVocCoeff,
      tMin: temp?.tMin,
      acWatts: (rating?.output?.kw || 7.6) * 1000,
      pv: inv.pv,
    });
  }
  return null;
}

function stringFit({ panelCount, watts, voc, isc, pv, vmp, vocCoeff, tMin, vAbsMax, maxDc, powerWhy, unitWord, kind, expansions }) {
  const panels = Math.max(0, Math.round(Number(panelCount) || 0));
  const vocCold = coldVoc(voc, vocCoeff, tMin);
  const plan = modulesPerString(panels, voc, pv?.vmppt?.[0] ?? 60, pv?.vmppt?.[1] ?? 480, {
    vmp,
    vocCold,
    vAbsMax,
  });
  const inputs = stringInputs(pv, isc);
  const unitsStrings = Math.max(1, Math.ceil(plan.strings / Math.max(1, inputs.maxStrings) - 1e-9));
  const dcW = panels * (Number(watts) || 0);
  const unitsPower = unitsFor(dcW, maxDc);
  const minimum = Math.max(unitsPower, unitsStrings, 1);
  const word = (n) => `${n} ${unitWord}${n === 1 ? "" : "s"}`;
  const coldNote = vocCold
    ? ` Cold Voc ${num(vocCold)} V at ${num(tMin)}°C (690.7).`
    : "";
  const why = (unitsPower >= unitsStrings
    ? powerWhy(panels, dcW, maxDc, unitsPower)
    : `${panels} panels ÷ ${plan.perString} per string (Voc ${num(voc)} V in the ${plan.vMin}–${plan.vMax} V window) = ${plan.strings} strings. ${inputs.note}. ${plan.strings} ÷ ${inputs.maxStrings} MPPT inputs = ${word(unitsStrings)}.`) + coldNote;
  const warnings = [];
  if (Number(voc) > 0 && !plan.voltageOk) {
    warnings.push(`Module voltage does not land in the ${plan.vMin}–${plan.vMax} V window for these panels.`);
  }
  if (plan.coldOver) {
    warnings.push(`Cold Voc of a full string is above the ${num(vAbsMax)} V maximum input (690.7).`);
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

function modulesPerString(panelCount, voc, vMin, vMax, extra = {}) {
  const panels = Math.max(1, Math.round(Number(panelCount) || 1));
  const v = Number(voc);
  const operating = Number(extra.vmp) > 0 ? Number(extra.vmp) : v;
  if (!(operating > 0)) {
    return { perString: panels, strings: 1, minMods: 1, maxMods: panels, voltageOk: false, vMin, vMax, vocCold: extra.vocCold || null };
  }
  const windowMax = Math.floor(vMax / operating);
  const coldMax = Number(extra.vocCold) > 0 && Number(extra.vAbsMax) > 0
    ? Math.floor(extra.vAbsMax / extra.vocCold)
    : Infinity;
  const rawMax = Math.min(windowMax, coldMax);
  const maxMods = Math.max(1, Number.isFinite(rawMax) ? rawMax : 1);
  const minMods = Math.max(1, Math.ceil(vMin / operating));
  let perString = Math.min(panels, maxMods);
  const inWindow = windowMax >= 1 && perString >= minMods && perString * operating <= vMax + 1e-9 && perString * operating + 1e-9 >= vMin;
  const coldOver = Number(extra.vocCold) > 0 && Number(extra.vAbsMax) > 0 && perString * extra.vocCold > extra.vAbsMax + 1e-6;
  const voltageOk = inWindow && !coldOver;
  if (!inWindow && perString < minMods) perString = Math.min(panels, minMods);
  const strings = Math.max(1, Math.ceil(panels / Math.max(1, perString)));
  return { perString, strings, minMods, maxMods, voltageOk, coldOver, vMin, vMax, vocCold: extra.vocCold || null };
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
