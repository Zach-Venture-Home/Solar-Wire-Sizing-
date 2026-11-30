/**
 * Two-check conductor sizing for inverter output and PV source circuits.
 * Pure functions. No DOM.
 */
import {
  AMBIENT_BANDS,
  CCC_FACTORS,
  CONDUCTORS,
  CONDUITS,
  EGC_TABLE,
  ROOFTOP_2014,
  ROOFTOP_THRESHOLD_IN,
  SMALL_CONDUCTOR_MAX,
  STANDARD_OCPD,
  VD_K,
  citations,
  conductorById,
  fillPercent,
} from "./data/nec.js?v=12";

const EPS = 1e-6;

export function roundA(n, places = 2) {
  if (!Number.isFinite(n)) return n;
  const p = 10 ** places;
  return Math.round((n + Number.EPSILON) * p) / p;
}

export function formatAmps(n) {
  if (!Number.isFinite(n)) return "—";
  const r = roundA(n, 2);
  if (Number.isInteger(r)) return String(r);
  return r.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function nextStandardAtOrAbove(amps) {
  return STANDARD_OCPD.find((s) => s + EPS >= amps) ?? null;
}

export function nextStandardAbove(amps) {
  return STANDARD_OCPD.find((s) => s > amps + 0.05) ?? null;
}

export function isStandardRating(amps) {
  return STANDARD_OCPD.some((s) => Math.abs(s - amps) < 0.05);
}

export function ambientBand(tempC) {
  return AMBIENT_BANDS.find((b) => tempC <= b.max + EPS) || null;
}

export function ambientFactor(tempC, column) {
  const band = ambientBand(tempC);
  if (!band) {
    return { factor: null, band: null, reason: "above the correction table" };
  }
  const factor = band.f[column];
  if (factor == null) {
    return { factor: null, band, reason: `no ${column}°C factor in the ${band.label} row` };
  }
  return { factor, band, reason: null };
}

/**
 * Rooftop adder in °C.
 * distanceIn is the bottom of the raceway above the roof.
 * XHHW-2 is exempt.
 */
export function rooftopAdderC({ edition, onRoof, distanceIn, insulation }) {
  const cite = citations(edition).rooftop;
  if (!onRoof) {
    return { adder: 0, cite, reason: "Conduit is not on the roof, so no rooftop adder." };
  }
  if (insulation === "xhhw2") {
    return { adder: 0, cite, reason: "XHHW-2 is exempt from the rooftop temperature adder." };
  }
  if (edition === 2014) {
    const row = ROOFTOP_2014.find((r) => distanceIn <= r.maxIn + EPS) || ROOFTOP_2014[ROOFTOP_2014.length - 1];
    return {
      adder: row.adder,
      cite,
      distanceLabel: row.label,
      reason:
        row.adder > 0
          ? `2014 distance row “${row.label}” adds ${row.adder}°C.`
          : "More than 36 in. above the roof, so the 2014 table adds nothing.",
    };
  }
  const close = distanceIn + EPS < ROOFTOP_THRESHOLD_IN;
  return {
    adder: close ? 33 : 0,
    cite,
    distanceLabel: close ? "less than 7/8 in. above the roof" : "7/8 in. or more above the roof",
    reason: close
      ? "Raceway is less than 7/8 in. above the roof, so add 33°C before the ambient correction."
      : "Raceway is at least 7/8 in. above the roof, so the 33°C adder does not apply.",
  };
}

export function cccAdjustment(ccc) {
  const count = Math.max(0, ccc);
  const row = CCC_FACTORS.find((r) => count <= r.max);
  return {
    count,
    factor: row.factor,
    label: row.label,
    applies: count > 3,
  };
}

/**
 * Current-carrying conductor count.
 * Each 240 V branch or DC string pair contributes `conductorsPerCircuit` (normally 2).
 * The feeder neutral is counted when `neutralCarries` is set. EGCs never count.
 * Battery circuits in the raceway are 2-wire pairs unless `batteryConductorsPerCircuit` says otherwise.
 */
export function countCcc({
  circuits = 0,
  conductorsPerCircuit = 2,
  batteryCircuits = 0,
  batteryConductorsPerCircuit = 2,
  otherCircuits = 0,
  neutralCarries = false,
}) {
  const fromCircuits = circuits * conductorsPerCircuit;
  const fromBattery = batteryCircuits * batteryConductorsPerCircuit;
  const fromOther = otherCircuits * 2;
  const fromNeutral = neutralCarries ? 1 : 0;
  const total = fromCircuits + fromBattery + fromOther + fromNeutral;
  return {
    total,
    fromCircuits,
    fromBattery,
    fromOther,
    fromNeutral,
    circuits,
    conductorsPerCircuit,
    batteryCircuits,
    otherCircuits,
    neutralCarries,
    ...cccAdjustment(total),
  };
}

export function deviceProtects(ampacity, ocpd, conductorId, material) {
  const small = SMALL_CONDUCTOR_MAX[material]?.[conductorId];
  if (small != null && ocpd > small + EPS) {
    return {
      ok: false,
      rule: "240.4(D)",
      detail: `${conductorId} AWG ${material === "cu" ? "copper" : "aluminum"} is limited to a ${small} A device.`,
    };
  }
  if (ocpd <= ampacity + 0.05) {
    return { ok: true, rule: "ampacity", detail: `The ${formatAmps(ocpd)} A device does not exceed the ${formatAmps(ampacity)} A ampacity.` };
  }
  if (ocpd > 800) {
    return { ok: false, rule: "240.4(C)", detail: "Next-size-up is not allowed above 800 A." };
  }
  if (isStandardRating(ampacity)) {
    return {
      ok: false,
      rule: "240.4(B)",
      detail: `${formatAmps(ampacity)} A is already a standard size, so the device cannot be the next size up.`,
    };
  }
  const next = nextStandardAbove(ampacity);
  if (next != null && ocpd <= next + EPS) {
    return {
      ok: true,
      rule: "240.4(B)",
      detail: `${formatAmps(ampacity)} A falls between standard sizes, so a ${next} A device is the next size up.`,
    };
  }
  return {
    ok: false,
    rule: "240.4(B)",
    detail: `A ${formatAmps(ocpd)} A device is above the next standard size after ${formatAmps(ampacity)} A.`,
  };
}

function materialName(material) {
  return material === "al" ? "aluminum" : "copper";
}

export function describeConductor(conductor, material) {
  if (!conductor) return "—";
  return `${conductor.label} ${material === "al" ? "Al" : "Cu"}`;
}

/**
 * Size one run.
 *
 * imax is the 690.8(A) / nameplate continuous current BEFORE the extra 125%.
 * For an inverter output, imax is the sum of continuous output currents.
 * For a PV source circuit, imax is already 125% of Isc (690.8(A)); this
 * function applies 125% again for the terminal check and the OCPD (690.8(B)).
 */
export function sizeRun(spec) {
  const {
    imax,
    material = "cu",
    terminalC = 75,
    ambientC,
    edition,
    onRoof = false,
    distanceIn = 0.5,
    insulation = "thwn2",
    ccc = 2,
    fixedOcpd = null,
    minConductorId = null,
    supplySide = false,
    lengthFt = null,
    voltage = 240,
  } = spec;
  const nippleExempt = spec.nippleExempt === true || (lengthFt != null && lengthFt > 0 && lengthFt <= 2);

  const cite = citations(edition);
  const required = imax * 1.25;
  const codeOcpd = nextStandardAtOrAbove(required);
  const ocpdRequired = spec.ocpdRequired !== false;
  const ocpd = fixedOcpd ?? codeOcpd;

  const roof = rooftopAdderC({ edition, onRoof, distanceIn, insulation });
  const effectiveAmbient = ambientC + roof.adder;
  const amb = ambientFactor(effectiveAmbient, 90);
  const cccInfo = nippleExempt ? { ...cccAdjustment(ccc), factor: 1, applies: false, skipped: true } : cccAdjustment(ccc);

  const column = terminalC === 60 ? 60 : 75;
  const supplyFloor = supplySide && edition >= 2020 ? (material === "al" ? "4" : "6") : null;

  const evaluated = [];
  for (const conductor of CONDUCTORS) {
    const temps = conductor[material];
    if (!temps) {
      evaluated.push({ conductor, material, skipped: true, reason: "Not listed for this metal." });
      continue;
    }
    const termAmp = temps[column];
    const amp90 = temps[90];
    const check1 = termAmp + EPS >= required;
    let derated = null;
    let check2Load = false;
    let protection = { ok: false, rule: "", detail: "Derating factor is not available." };
    if (amb.factor != null && cccInfo.factor != null) {
      derated = amp90 * amb.factor * cccInfo.factor;
      check2Load = derated + EPS >= imax;
      protection = ocpdRequired
        ? deviceProtects(derated, ocpd, conductor.id, material)
        : {
            ok: true,
            rule: "690.9(A)",
            detail: "No overcurrent device is required. The derated conductor covers the maximum circuit current.",
          };
    }
    const check2 = check2Load && protection.ok;
    const belowSupply = supplyFloor != null && conductorIndex(conductor.id) < conductorIndex(supplyFloor);
    const belowCompany = minConductorId != null && conductorIndex(conductor.id) < conductorIndex(minConductorId);
    evaluated.push({
      conductor,
      material,
      termAmp,
      amp90,
      derated,
      check1,
      check2Load,
      protection,
      check2,
      passesCalc: check1 && check2,
      belowSupply,
      belowCompany,
    });
  }

  const passingCalc = evaluated.filter((row) => row.passesCalc);
  const smallestCalc = passingCalc[0] || null;
  let chosen = null;
  const bumpedFor = [];
  if (smallestCalc) {
    chosen = passingCalc.find((row) => {
      const underSupply = supplyFloor && conductorIndex(row.conductor.id) < conductorIndex(supplyFloor);
      const underCompany = minConductorId && conductorIndex(row.conductor.id) < conductorIndex(minConductorId);
      return !underSupply && !underCompany;
    }) || null;
    if (chosen && chosen !== smallestCalc) {
      if (supplyFloor && conductorIndex(smallestCalc.conductor.id) < conductorIndex(supplyFloor)) bumpedFor.push("supply");
      if (minConductorId && conductorIndex(smallestCalc.conductor.id) < conductorIndex(minConductorId)) bumpedFor.push("company");
    }
  }

  let smallerFail = null;
  if (chosen) {
    const idx = conductorIndex(chosen.conductor.id);
    smallerFail = [...evaluated].reverse().find((row) => !row.skipped && conductorIndex(row.conductor.id) < idx) || null;
  }

  const egc = chosen ? sizeEgc({ ocpd, material, chosen, smallestCalc: smallestCalc || chosen }) : null;
  const conduit = chosen
    ? buildConduitResult({
        hots: spec.hots ?? 2,
        neutrals: spec.neutralsInRaceway ?? 0,
        parallelCircuits: spec.parallelCircuits ?? 1,
        phaseArea: chosen.conductor.area,
        egcArea: egc?.conductor?.area || 0,
      })
    : null;

  let voltageDrop = null;
  if (chosen && lengthFt != null && lengthFt > 0 && voltage > 0) {
    voltageDrop = calcVoltageDrop({
      material,
      cm: chosen.conductor.cm,
      amps: imax,
      lengthFt,
      voltage,
    });
  }

  return {
    imax: roundA(imax, 3),
    required: roundA(required, 3),
    ocpd,
    codeOcpd,
    fixedOcpd,
    ocpdNone: !ocpdRequired,
    ocpdBelowRequired: fixedOcpd != null && codeOcpd != null && fixedOcpd + EPS < required,
    material,
    terminalC: column,
    edition,
    cite,
    ambientC,
    effectiveAmbient: roundA(effectiveAmbient, 2),
    ambient: amb,
    roof,
    ccc: cccInfo,
    nippleExempt,
    insulation,
    columnAmpacityNote: `${column}°C column, no derating`,
    chosen,
    smallestCalc,
    bumpedFor,
    smallerFail: smallerFail || null,
    evaluated,
    egc,
    conduit,
    voltageDrop,
    noSolution: !chosen,
  };
}

function conductorIndex(id) {
  const i = CONDUCTORS.findIndex((c) => c.id === id);
  return i < 0 ? 999 : i;
}

function sizeEgc({ ocpd, material, chosen, smallestCalc }) {
  const row = EGC_TABLE.find((r) => ocpd <= r.maxOcpd);
  if (!row) return null;
  let id = material === "al" ? row.al : row.cu;
  let proportional = false;
  const tableConductor = conductorById(id);
  const installed = chosen.conductor;
  const minimum = smallestCalc?.conductor || installed;
  if (tableConductor && installed.cm > minimum.cm + 1) {
    const scaled = tableConductor.cm * (installed.cm / minimum.cm);
    const bumped = CONDUCTORS.find((c) => c[material] && c.cm + EPS >= scaled);
    if (bumped && conductorIndex(bumped.id) > conductorIndex(id)) {
      id = bumped.id;
      proportional = true;
    }
  }
  if (conductorIndex(id) > conductorIndex(installed.id)) {
    id = installed.id;
  }
  const conductor = conductorById(id);
  return {
    conductor,
    id,
    label: describeConductor(conductor, material),
    proportional,
    tableId: material === "al" ? row.al : row.cu,
    basedOnOcpd: ocpd,
  };
}

/**
 * Fill for one or more identical circuits in a raceway.
 * parallelCircuits: how many circuits of this same conductor size share the pipe.
 * Each circuit contributes `hots` ungrounded conductors and `neutrals` neutrals.
 * One EGC is assumed for the raceway unless egcPerCircuit is set.
 */
export function buildConduitResult({
  hots = 2,
  neutrals = 0,
  parallelCircuits = 1,
  phaseArea,
  egcArea = 0,
  egcPerCircuit = false,
  extraWires = [],
}) {
  const phaseCount = (hots + neutrals) * parallelCircuits;
  const egcCount = egcArea > 0 ? (egcPerCircuit ? parallelCircuits : 1) : 0;
  const extraCount = extraWires.reduce((sum, wire) => sum + wire.count, 0);
  const extraArea = extraWires.reduce((sum, wire) => sum + wire.count * wire.area, 0);
  const wireCount = phaseCount + egcCount + extraCount;
  const totalArea = phaseCount * phaseArea + egcCount * egcArea + extraArea;
  const percent = fillPercent(wireCount);
  const types = {};
  for (const key of Object.keys(CONDUITS)) {
    types[key] = pickTradeSize(CONDUITS[key], totalArea, percent);
  }
  types.emt = applyEmtMinimum(types.emt, CONDUITS.emt, percent);
  return {
    phaseCount,
    egcCount,
    wireCount,
    totalArea: roundA(totalArea, 4),
    percent,
    emt: types.emt,
    types,
  };
}

const EMT_TRADE_ORDER = ["1/2", "3/4", "1", "1-1/4", "1-1/2", "2", "2-1/2", "3", "3-1/2", "4"];

/** Venture Home does not recommend EMT smaller than 1 in. Fill can still be smaller. */
function applyEmtMinimum(picked, conduit, percent) {
  if (!picked?.ok) return picked;
  const pickedAt = EMT_TRADE_ORDER.indexOf(picked.trade);
  const floorAt = EMT_TRADE_ORDER.indexOf("1");
  if (pickedAt < 0 || floorAt < 0 || pickedAt >= floorAt) return { ...picked, vhMinimum: false };
  const floor = conduit.sizes.find(([trade]) => trade === "1");
  return {
    trade: "1",
    label: "1 in. EMT",
    internal: floor[1],
    allowable: roundA(floor[1] * percent, 4),
    ok: true,
    vhMinimum: true,
    fillTrade: picked.trade,
  };
}

function pickTradeSize(conduit, totalArea, percent) {
  for (const [trade, area] of conduit.sizes) {
    const allowable = area * percent;
    if (allowable + 1e-9 >= totalArea) {
      return {
        trade,
        label: `${trade} in. ${conduit.label}`,
        internal: area,
        allowable: roundA(allowable, 4),
        ok: true,
      };
    }
  }
  const last = conduit.sizes[conduit.sizes.length - 1];
  return {
    trade: null,
    label: `Larger than ${last[0]} in. ${conduit.label}`,
    internal: last[1],
    allowable: roundA(last[1] * percent, 4),
    ok: false,
  };
}

export function calcVoltageDrop({ material, cm, amps, lengthFt, voltage }) {
  const k = VD_K[material] ?? VD_K.cu;
  const volts = (2 * k * amps * lengthFt) / cm;
  const percent = (volts / voltage) * 100;
  return {
    volts: roundA(volts, 2),
    percent: roundA(percent, 2),
    over3: percent > 3 + EPS,
    k,
    lengthFt,
    voltage,
  };
}

/** 120% busbar check. Returns the largest breaker the rule allows. */
export function loadSide120(bus, main) {
  const limit = 1.2 * bus;
  const allowedBreaker = limit - main;
  return {
    bus,
    main,
    limit: roundA(limit, 2),
    allowedBreaker: roundA(allowedBreaker, 2),
  };
}

export function supplySideNote(edition) {
  if (edition <= 2017) {
    return {
      minCu: null,
      minAl: null,
      length:
        "705.31: the overcurrent device for conductors connected on the supply side is within 10 ft of the connection. A cable-limiter exception exists. The 6 AWG copper / 4 AWG aluminum minimum is a later rule and is not applied for this edition.",
    };
  }
  if (edition === 2023) {
    return {
      minCu: "6",
      minAl: "4",
      length:
        "705.11 has no explicit in-building length limit in the 2023 edition. Keep the unspliced run as short as the service-entrance rules require, and treat anything inside the building as a design item for the AHJ.",
    };
  }
  return {
    minCu: "6",
    minAl: "4",
    length:
      "705.11(C): inside a dwelling, the conductors between the connection and the overcurrent device are limited to 10 ft. Non-dwellings are limited to 16.5 ft, with an engineered cable-limiter option out to 66 ft.",
  };
}

export function splitBranches(total, maxPerBranch) {
  const per = Math.max(1, maxPerBranch);
  const branches = Math.ceil(total / per);
  const remainder = total % per;
  return {
    total,
    maxPerBranch: per,
    branches,
    fullCount: remainder === 0 ? per : per,
    fullBranches: remainder === 0 ? branches : Math.floor(total / per),
    lastCount: remainder === 0 ? per : remainder,
    fullest: Math.min(per, total),
  };
}

export { CONDUCTORS, conductorById, materialName };
