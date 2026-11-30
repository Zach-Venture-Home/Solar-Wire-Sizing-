/**
 * Turn wizard answers into the two sized runs (main AC and string/branch).
 */
import { batteryById, inverterById, inverterRating } from "./data/devices.js?v=12";
import { applyModule, catalogModule, moduleById, pairingWarnings, DEFAULT_MODULE_ID } from "./data/modules.js?v=12";
import { territoryById } from "./data/states.js?v=12";
import {
  buildConduitResult,
  countCcc,
  describeConductor,
  loadSide120,
  sizeRun,
  splitBranches,
  supplySideNote,
} from "./engine.js?v=12";
import { coldVoc, recommend, recommendAc } from "./layout.js?v=12";

export function buildDesign(state) {
  const inverter = inverterById(state.inverterId);
  let rating = inverterRating(inverter, state.voltage, state.outputId);
  const pvModule = catalogModule(state);
  const integrated = pvModule?.integratedMicro || null;
  if (integrated && inverter?.role === "micro") {
    rating = { ...rating, amps: integrated.amps, maxPer20A: integrated.maxPer20A, voltage: 240, verified: true };
  }
  const pw3System = inverter?.id === "pw3";
  const battery = pw3System || !state.wantsBattery ? null : batteryById(state.batteryId);
  const batteryRating = batteryCurrent(battery, state);
  const territory = territoryById(state.stateId);
  const edition = state.edition;
  const warnings = [];
  const flags = [];

  if (!inverter || !rating) {
    return { error: "Choose an inverter first." };
  }

  const fit = recommend(state);
  const inverterAmps = pw3System ? rating.amps : rating.amps * state.inverterCount;
  const batteryAmps = battery ? batteryRating.amps * state.batteryCount : 0;
  if (fit && state.inverterCount < fit.minimum) {
    warnings.push(`The count is ${state.inverterCount}, below the minimum of ${fit.minimum} that fits. ${fit.why}`);
  }

  if (battery && battery.amps === 0) {
    flags.push({
      level: "info",
      text: `${battery.name} does not add AC current. ${battery.note}`,
    });
  }
  if (rating.output && rating.output.verified === false) {
    flags.push({ level: "warn", text: "This output current was not verified from a manufacturer document." });
  }
  if (rating.output?.source && rating.output.id !== "48") {
    flags.push({ level: "info", text: rating.output.source });
  }
  if (inverter.pv?.flag) flags.push({ level: "warn", text: inverter.pv.flag });
  if (inverter.note) flags.push({ level: "info", text: inverter.note });
  if (territory?.note) flags.push({ level: "info", text: territory.note });

  const acCoupled = inverter.family === "enphase" && battery?.acCoupled === true;
  const pwInFeeder = acCoupled && state.batteryCircuitsMain > 0;
  const acShareCount = pw3System && state.acCouple === true ? Math.max(0, Number(state.acCircuitsInFeeder) || 0) : 0;
  const circuit = pw3System ? "pv" : state.circuit;
  let mainImax = 0;
  let mainLabel = "Inverter output";
  if (circuit === "pv" || circuit === "combined") mainImax += inverterAmps;
  if (circuit === "battery" || circuit === "combined") mainImax += batteryAmps;
  if (circuit === "battery") mainLabel = "Battery output";
  if (circuit === "combined") mainLabel = "Combined inverter and battery output";
  if (pw3System) mainLabel = "Powerwall 3 output";
  if (mainImax <= 0) {
    warnings.push("This run has no AC current to size. Check the circuit and the devices.");
  }

  const mainCcc = countCcc({
    circuits: 1,
    conductorsPerCircuit: 2,
    batteryCircuits: pw3System ? acShareCount : (circuit === "pv" ? state.batteryCircuitsMain : 0),
    batteryConductorsPerCircuit: pwInFeeder || acShareCount > 0 ? 3 : 2,
    otherCircuits: state.otherCircuitsMain,
    neutralCarries: true,
  });

  const gatewayJob = acCoupled || pw3System;
  const main = sizeRun({
    imax: mainImax,
    material: state.material,
    terminalC: state.terminal,
    ambientC: state.ambientC,
    edition,
    onRoof: state.mainOnRoof,
    distanceIn: state.mainRoofIn,
    insulation: state.insulation,
    ccc: mainCcc.total,
    supplySide: !gatewayJob && state.interconnection === "supply",
    lengthFt: state.lengthFt,
    voltage: rating.voltage || 240,
    hots: 2,
    neutralsInRaceway: 1,
    parallelCircuits: 1,
  });
  main.label = mainLabel;
  main.cccDetail = mainCcc;
  main.kind = "ac";

  let powerwall = null;
  if (acCoupled) {
    const shared = pwInFeeder;
    const pwCcc = shared ? mainCcc.total : 2;
    powerwall = sizeRun({
      imax: batteryRating.amps,
      material: "cu",
      terminalC: state.terminal,
      ambientC: state.ambientC,
      edition,
      onRoof: false,
      distanceIn: 0,
      insulation: state.insulation,
      ccc: pwCcc,
      supplySide: false,
      lengthFt: null,
      voltage: 240,
      hots: 2,
      neutralsInRaceway: 0,
      parallelCircuits: 1,
    });
    powerwall.label = "Powerwall 3 to Gateway";
    powerwall.kind = "powerwall";
    powerwall.sharedConduit = shared;
    powerwall.units = state.batteryCount;
    powerwall.cccDetail = shared
      ? mainCcc
      : {
        total: 2,
        fromCircuits: 2,
        fromBattery: 0,
        fromOther: 0,
        fromNeutral: 0,
        circuits: 1,
        batteryCircuits: 0,
        otherCircuits: 0,
        label: "1–3",
        factor: 1,
        applies: false,
      };
    if (shared && powerwall.chosen && main.chosen) {
      main.conduit = buildSharedFeederConduit(state, main, powerwall);
      powerwall.conduit = {
        ...powerwall.conduit,
        emt: { ...main.conduit.emt, label: "Same conduit as the feeder run", trade: main.conduit.emt.trade, ok: true },
        shared: true,
      };
    }
    const output = batteryRating.output;
    if (output?.id !== "48" && output?.source) {
      flags.push({ level: "warn", text: output.source });
    }
    flags.push({
      level: "info",
      text: "AC-coupled per Tesla third-party AC-coupling guidance. Enphase PV lands on the Gateway's backup side. Confirm frequency-shift compatibility at design.",
    });
  }

  const ac = pw3System ? sizeAcCoupled(state, edition, acShareCount > 0 ? mainCcc : null, warnings, flags) : emptyAc();
  if (ac.below) warnings.push(ac.below);
  if (acShareCount > 0 && ac.feeder?.chosen && main.chosen) {
    main.conduit = buildSharedAcConduit(state, main, ac.feeder);
    ac.feeder.conduit = {
      ...ac.feeder.conduit,
      emt: { ...main.conduit.emt, label: "Same conduit as the Powerwall run", trade: main.conduit.emt.trade, ok: true },
      shared: true,
    };
    ac.feeder.sharedConduit = true;
    ac.feeder.cccDetail = mainCcc;
  }

  const branchInverter = integrated && inverter.family !== "enphase"
    ? { ...inverter, family: "enphase", role: "micro", name: `${pvModule.name} (${integrated.model})`, doc: pvModule.doc, docDate: pvModule.docDate }
    : inverter;
  const branchRating = integrated && inverter.family !== "enphase"
    ? { amps: integrated.amps, maxPer20A: integrated.maxPer20A, voltage: 240, verified: true, output: null }
    : rating;
  const branchState = integrated && inverter.family !== "enphase"
    ? { ...state, inverterCount: Math.max(1, state.panelCount || 1) }
    : state;
  const branch = buildBranch(branchState, branchInverter, branchRating, edition, warnings, flags);

  let loadSide = null;
  if (state.interconnection === "load" && !gatewayJob) {
    loadSide = loadSide120(state.bus, state.mainBreaker);
    loadSide.passes = main.ocpd <= loadSide.allowedBreaker + 1e-6;
  }

  const supply = !gatewayJob && state.interconnection === "supply" ? supplySideNote(edition) : null;
  const voltageNote = coldVoltageNote(state, inverter, pvModule, integrated, territory, fit);
  if (voltageNote?.warn) warnings.push(voltageNote.warn);
  if (voltageNote?.info) flags.push({ level: "info", text: voltageNote.info });
  if (pvModule?.confirmZach) {
    flags.push({ level: "warn", text: `${pvModule.name} is on the JA Solar sheet used here. Confirm this model with Zach before it is treated as the job's module.` });
  }
  for (const text of pairingWarnings(inverter, pvModule || specFromState(state))) {
    flags.push({ level: "warn", text });
  }
  if (integrated) {
    flags.push({
      level: "info",
      text: `${pvModule.name} includes a ${integrated.model}: ${integrated.amps} A continuous, ${integrated.maxPer20A} per 20 A branch, ${integrated.va} VA. ${pvModule.doc}, ${pvModule.docDate}.`,
    });
  }

  if (pw3System) {
    const kits = Math.max(0, Number(state.expansionCount) || 0);
    flags.push({
      level: "info",
      text: `${state.inverterCount} Powerwall 3 unit(s), each ${rating.amps} A continuous. ${kits} expansion kit(s) add no AC current.`,
    });
    flags.push({
      level: "info",
      text: "Each Powerwall 3 lands in Gateway 3. A line-side tap is not used, and the 120% rule at the main panel does not govern.",
    });
  }

  if (main.ocpdBelowRequired) {
    warnings.push(
      `The device is fixed at ${main.ocpd} A, which is below 125% of the current (${main.required} A).`,
    );
  }
  if (main.noSolution) {
    warnings.push("No conductor in the table passes both checks for the main run.");
  }
  if (battery?.maxConductor && main.chosen && state.circuit !== "pv") {
    const tooBig = isLargerThan(main.chosen.conductor.id, battery.maxConductor);
    if (tooBig) {
      warnings.push(
        `${battery.name} terminals accept up to 3 AWG. The calculated conductor is larger than that lug.`,
      );
    }
  }

  return {
    inverter,
    rating,
    battery,
    batteryRating,
    acCoupled,
    pw3System,
    expansionCount: Math.max(0, Number(state.expansionCount) || 0),
    units: state.inverterCount,
    fit,
    pvModule,
    voltageNote: voltageNote?.info || null,
    powerwall,
    acFeeder: ac.feeder,
    acRoof: ac.roof,
    acFit: ac.fit,
    acFamily: pw3System && state.acCouple === true ? state.acFamily : null,
    acName: ac.name,
    territory,
    edition,
    main,
    branch,
    loadSide,
    supply,
    warnings,
    flags,
    mainCcc,
  };
}

function emptyAc() {
  return { feeder: null, roof: null, fit: null, name: "", below: "" };
}

function sizeAcCoupled(state, edition, sharedCcc, warnings, flags) {
  if (state.acCouple !== true) return emptyAc();
  const fit = recommendAc(state);
  const below = fit && state.acCount < fit.minimum
    ? `The AC-coupled count is ${state.acCount}, below the minimum of ${fit.minimum} that fits. ${fit.why}`
    : "";
  if (state.acFamily === "enphase") {
    const acInverter = inverterById(state.acInverterId);
    let acRating = inverterRating(acInverter, state.voltage, null);
    const acMod = catalogModule(state, true);
    if (acMod?.integratedMicro) {
      acRating = { ...acRating, amps: acMod.integratedMicro.amps, maxPer20A: acMod.integratedMicro.maxPer20A, voltage: 240 };
    }
    if (!acInverter || !acRating) return { ...emptyAc(), fit, below };
    const own = countCcc({ circuits: 1, conductorsPerCircuit: 2, neutralCarries: true });
    const ccc = sharedCcc || own;
    const feeder = sizeAcFeeder(acRating.amps * Math.max(1, state.acCount || 1), state, edition, ccc, acRating.voltage || 240);
    feeder.label = "AC-coupled combiner to Gateway";
    const roof = buildBranch({
      ...state,
      inverterCount: Math.max(1, state.acCount || 1),
      microsPerBranch: null,
      branchesInConduit: null,
      batteryCircuitsBranch: 0,
      otherCircuitsBranch: 0,
    }, acInverter, acRating, edition, warnings, flags);
    if (roof) roof.label = "AC-coupled branch circuit";
    if (state.acFamily === "enphase") {
      flags.push({
        level: "info",
        text: "AC-coupled per Tesla third-party AC-coupling guidance. The additional inverter lands on the Gateway backup side. Confirm frequency-shift compatibility at design.",
      });
    }
    return { feeder, roof, fit, name: acInverter.name, below };
  }
  if (state.acFamily === "tsi") {
    const acInverter = inverterById("tsi");
    const acRating = inverterRating(acInverter, 240, state.acOutputId || "7.6");
    const own = countCcc({ circuits: 1, conductorsPerCircuit: 2, neutralCarries: true });
    const ccc = sharedCcc || own;
    const feeder = sizeAcFeeder(acRating.amps * Math.max(1, state.acCount || 1), state, edition, ccc, 240);
    feeder.label = "AC-coupled Solar Inverter to Gateway";
    const roof = buildBranch({
      ...state,
      moduleIsc: state.acModuleIsc,
      stringsParallel: 1,
      stringsInConduit: Math.max(1, fit?.plan?.strings || state.acStringsInConduit || 1),
      batteryCircuitsBranch: 0,
      otherCircuitsBranch: 0,
      stringVoltage: null,
    }, acInverter, acRating, edition, warnings, flags);
    if (roof) roof.label = "AC-coupled PV string";
    return { feeder, roof, fit, name: acInverter.name, below };
  }
  return { ...emptyAc(), fit, below };
}

function sizeAcFeeder(imax, state, edition, ccc, voltage) {
  const run = sizeRun({
    imax,
    material: state.material,
    terminalC: state.terminal,
    ambientC: state.ambientC,
    edition,
    onRoof: false,
    distanceIn: 0,
    insulation: state.insulation,
    ccc: ccc.total,
    supplySide: false,
    lengthFt: state.lengthFt,
    voltage,
    hots: 2,
    neutralsInRaceway: 1,
    parallelCircuits: 1,
  });
  run.kind = "ac";
  run.cccDetail = ccc;
  return run;
}

function buildSharedAcConduit(state, main, acFeeder) {
  const circuits = Math.max(1, Number(state.acCircuitsInFeeder) || 1);
  return buildConduitResult({
    hots: 2,
    neutrals: 1,
    parallelCircuits: 1,
    phaseArea: main.chosen.conductor.area,
    egcArea: main.egc?.conductor?.area || 0,
    extraWires: [
      { count: circuits * 3, area: acFeeder.chosen.conductor.area },
      { count: 1, area: acFeeder.egc?.conductor?.area || 0 },
    ],
  });
}

function buildBranch(state, inverter, rating, edition, warnings, flags) {
  if (inverter.family === "enphase" && inverter.role === "micro") {
    const maxPer = rating.maxPer20A;
    if (!maxPer) {
      flags.push({
        level: "warn",
        text: "The data sheet in this project does not list a maximum unit count per 20 A branch for this model. The branch was not auto-split.",
      });
      return null;
    }
    const per = state.microsPerBranch || maxPer;
    const exceeded = per > maxPer;
    if (exceeded) {
      warnings.push(
        `${per} ${inverter.name} units on one branch exceeds the data sheet maximum of ${maxPer} per 20 A branch at ${rating.voltage} V.`,
      );
    }
    const layout = splitBranches(state.inverterCount, per);
    const inConduit = clamp(state.branchesInConduit || layout.branches, 1, layout.branches);
    const ccc = countCcc({
      circuits: inConduit,
      conductorsPerCircuit: 2,
      batteryCircuits: state.batteryCircuitsBranch,
      otherCircuits: state.otherCircuitsBranch,
      neutralCarries: false,
    });
    const imax = layout.fullest * rating.amps;
    const roof = roofRunConditions(state);
    const run = sizeRun({
      imax,
      material: "cu",
      terminalC: state.terminal,
      ambientC: roof.ambientC,
      edition,
      onRoof: roof.onRoof,
      distanceIn: roof.distanceIn,
      insulation: state.insulation,
      ccc: ccc.total,
      fixedOcpd: 20,
      minConductorId: "10",
      lengthFt: state.branchLengthFt,
      voltage: rating.voltage || 240,
      hots: 2,
      neutralsInRaceway: 0,
      parallelCircuits: inConduit,
    });
    run.label = "Enphase branch circuit";
    run.kind = "branch";
    run.cccDetail = ccc;
    run.layout = layout;
    run.inConduit = inConduit;
    run.exceeded = exceeded;
    run.maxPer = maxPer;
    run.companyMinimum = true;
    if (run.ocpdBelowRequired) {
      warnings.push(
        `125% of the fullest branch is ${run.required} A, which is above the 20 A Venture Home branch breaker.`,
      );
    }
    return run;
  }

  if (inverter.family === "tesla") {
    const isc = Number(state.moduleIsc);
    if (!Number.isFinite(isc) || isc <= 0) {
      flags.push({
        level: "warn",
        text: "Module Isc was not entered, so the DC string was not sized. The NEC sizes a PV source circuit from the module short-circuit current, and that number is not on the inverter data sheet.",
      });
      return null;
    }
    const inConduit = Math.max(1, state.stringsInConduit || 1);
    const pv = inverter.pv;
    if (pv && isc > pv.isc + 1e-6) {
      warnings.push(
        `${isc} A Isc is above the ${inverter.name} data sheet limit of ${pv.isc} A Isc per MPPT` +
          (pv.iscJumper ? ` (${pv.iscJumper} A if two MPPTs are jumpered).` : "."),
      );
    }
    const ccc = countCcc({
      circuits: inConduit,
      conductorsPerCircuit: 2,
      batteryCircuits: state.batteryCircuitsBranch,
      otherCircuits: state.otherCircuitsBranch,
      neutralCarries: false,
    });
    // One string: 690.8(A) is 125% of Isc. sizeRun applies 125% again for the terminals.
    // Strings are not added together. Each pair stays on its own MPPT.
    const imax = isc * 1.25;
    const roof = roofRunConditions(state);
    const run = sizeRun({
      imax,
      material: "cu",
      terminalC: state.terminal,
      ambientC: roof.ambientC,
      edition,
      onRoof: roof.onRoof,
      distanceIn: roof.distanceIn,
      insulation: state.insulation,
      ccc: ccc.total,
      ocpdRequired: false,
      minConductorId: "10",
      lengthFt: state.branchLengthFt,
      voltage: state.stringVoltage || null,
      hots: 2,
      neutralsInRaceway: 0,
      parallelCircuits: inConduit,
    });
    if (!state.stringVoltage) run.voltageDrop = null;
    run.label = "PV string (DC source circuit)";
    run.kind = "string";
    run.cccDetail = ccc;
    run.inConduit = inConduit;
    run.parallel = 1;
    run.isc = isc;
    run.companyMinimum = true;
    run.fuseNote = "None required (string direct to MPPT, 690.9(A)). Each string is its own pair. Other strings in the conduit count for derating and fill only.";
    return run;
  }
  return null;
}

function buildSharedFeederConduit(state, main, powerwall) {
  const pwCircuits = Math.max(1, state.batteryCircuitsMain);
  return buildConduitResult({
    hots: 2,
    neutrals: 1,
    parallelCircuits: 1,
    phaseArea: main.chosen.conductor.area,
    egcArea: main.egc?.conductor?.area || 0,
    extraWires: [
      { count: pwCircuits * 3, area: powerwall.chosen.conductor.area },
      { count: 1, area: powerwall.egc?.conductor?.area || 0 },
    ],
  });
}

function batteryCurrent(battery, state) {
  if (!battery) return { amps: 0 };
  if (battery.configurable) {
    const inverter = inverterById("pw3");
    const rating = inverterRating(inverter, 240, state.batteryOutputId || "48");
    return { amps: rating.amps, output: rating.output };
  }
  return { amps: battery.amps };
}

export const ATTIC_RISE_C = 20;

/** Roof-run temperature. Attic uses the outdoor design temperature plus 20°C and no rooftop adder. */
export function roofRunConditions(state) {
  if (state.branchRoute === "attic") {
    const outdoor = Number.isFinite(Number(state.ambientC)) ? Number(state.ambientC) : 33;
    const attic = state.branchAtticTouched && Number.isFinite(Number(state.branchAtticC))
      ? Number(state.branchAtticC)
      : outdoor + ATTIC_RISE_C;
    return { onRoof: false, distanceIn: 0, ambientC: attic, route: "attic" };
  }
  if (state.branchRoute === "surface") {
    const raised = state.branchRaised === true;
    return { onRoof: true, distanceIn: raised ? 2 : 0.5, ambientC: state.ambientC, route: "surface" };
  }
  return {
    onRoof: !!state.branchOnRoof,
    distanceIn: state.branchRoofIn ?? 0.5,
    ambientC: state.ambientC,
    route: state.branchOnRoof ? "surface" : "off",
  };
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function round(n) {
  return Math.round(n * 100) / 100;
}

const ORDER = ["14", "12", "10", "8", "6", "4", "3", "2", "1", "1/0", "2/0", "3/0", "4/0", "250"];
function isLargerThan(id, maxId) {
  return ORDER.indexOf(id) > ORDER.indexOf(maxId);
}

export function headline(run) {
  if (!run || run.noSolution || !run.chosen) {
    return { wire: "No size passes", ocpd: run ? `${run.ocpd} A` : "—", conduit: "—" };
  }
  return {
    wire: describeConductor(run.chosen.conductor, run.material),
    ocpd: run.ocpdNone ? "None required" : `${run.ocpd} A`,
    conduit: run.conduit?.emt?.label || "—",
  };
}

function specFromState(state) {
  if (!(Number(state.moduleWatts) > 0)) return null;
  return {
    name: "Custom module",
    watts: state.moduleWatts,
    voc: state.moduleVoc,
    isc: state.moduleIsc,
    vmp: state.moduleVmp,
    imp: state.moduleImp,
  };
}

function coldVoltageNote(state, inverter, pvModule, integrated, territory, fit) {
  if (!inverter || inverter.family !== "tesla" || integrated) return null;
  const voc = Number(state.moduleVoc);
  if (!(voc > 0)) return null;
  const tMin = territory?.ashraeMinC;
  const cold = coldVoc(voc, state.moduleVocCoeff, tMin);
  if (!cold) {
    if (!Number.isFinite(Number(state.moduleVocCoeff))) {
      return { warn: "No Voc temperature coefficient is entered, so the 690.7 cold-voltage check was not run." };
    }
    return null;
  }
  const per = fit?.plan?.perString || 1;
  const stringV = cold * per;
  const limit = inverter.pv?.vMax;
  const station = territory.ashraeStation || territory.station;
  const info = `Cold open-circuit voltage is ${round(cold)} V per module at ${tMin}°C (${station}, ASHRAE 99.6% heating dry-bulb). ${per} per string is ${round(stringV)} V, compared with the ${limit} V maximum input (690.7). Coefficient ${state.moduleVocCoeff} %/K${pvModule ? ` from ${pvModule.doc}` : ""}.`;
  const warn = limit && stringV > limit + 1e-6
    ? `Cold string voltage ${round(stringV)} V is above the ${limit} V maximum input (690.7).`
    : null;
  return { info, warn };
}

export function defaultState() {
  const state = {
    voltage: 240,
    inverterId: null,
    outputId: "48",
    inverterCount: 1,
    panelCount: 10,
    moduleWatts: null,
    moduleVoc: null,
    expansionCount: 0,
    fitTouched: false,
    stringsTouched: false,
    acCouple: null,
    acFamily: null,
    acInverterId: null,
    acOutputId: "7.6",
    acPanelCount: 10,
    acModuleWatts: null,
    acModuleVoc: null,
    acModuleIsc: null,
    acCount: 1,
    acFitTouched: false,
    acCircuitsInFeeder: 0,
    microsPerBranch: null,
    branchesInConduit: null,
    moduleIsc: null,
    stringsParallel: 1,
    stringsInConduit: 1,
    stringVoltage: null,
    system: null,
    wantsBattery: null,
    batteryId: null,
    batteryCount: 0,
    batteryOutputId: "48",
    stateId: null,
    edition: 2020,
    circuit: "pv",
    interconnection: null,
    bus: 200,
    mainBreaker: 200,
    material: "cu",
    terminal: 75,
    insulation: "thwn2",
    conduit: "emt",
    ambientC: 33,
    mainOnRoof: false,
    mainRoofIn: 0.5,
    branchOnRoof: true,
    branchRoofIn: 0.5,
    neutral: "none",
    batteryCircuitsMain: 0,
    otherCircuitsMain: 0,
    batteryCircuitsBranch: 0,
    otherCircuitsBranch: 0,
    lengthFt: null,
    branchLengthFt: null,
    moduleBrand: "Qcells",
    moduleId: null,
    moduleCustom: false,
    moduleVmp: null,
    moduleImp: null,
    moduleVocCoeff: null,
    acModuleBrand: "Qcells",
    acModuleId: null,
    acModuleCustom: false,
    acModuleVmp: null,
    acModuleImp: null,
    acModuleVocCoeff: null,
  };
  applyModule(state, moduleById(DEFAULT_MODULE_ID));
  applyModule(state, moduleById(DEFAULT_MODULE_ID), true);
  return state;
}
