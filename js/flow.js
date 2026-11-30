/**
 * Which wizard screens apply, in section order:
 * system setup, then the feeder, then branch circuits and strings, then results.
 */
import { batteryById, inverterById } from "./data/devices.js?v=7";

export const SECTION_LABELS = {
  setup: "System setup",
  feeder: "Feeder run",
  branch: "Roof run",
  results: "Results",
};

export const FEEDER_RESULT = "Feeder run: combiner to interconnection";
export const ROOF_RESULT = "Roof run: array to combiner";

function step(id, title, section) {
  return { id, title, section, sectionLabel: SECTION_LABELS[section] };
}

export function isEnphaseAcCoupled(state) {
  return state.system === "enphase" && state.batteryId === "pw3ac" && hasBatteries(state);
}

export function hasBatteries(state) {
  return state.wantsBattery === true && Number(state.batteryCount) > 0;
}

/** A battery that adds an AC circuit. An Expansion unit does not. */
export function hasAcBattery(state) {
  if (!hasBatteries(state)) return false;
  const battery = batteryById(state.batteryId);
  if (!battery) return false;
  if (battery.configurable) return true;
  return battery.amps > 0;
}

/**
 * No batteries means the main run is the inverter output, and no battery
 * circuits are counted in a conduit.
 */
export function normalizeWizard(state) {
  if (!hasBatteries(state)) {
    state.circuit = "pv";
    state.batteryCircuitsMain = 0;
    state.batteryCircuitsBranch = 0;
    if (state.wantsBattery !== true) {
      state.batteryId = null;
      state.batteryCount = 0;
    }
    return state;
  }
  if (!hasAcBattery(state) || state.circuit === "battery" || state.circuit === "combined") {
    state.batteryCircuitsMain = 0;
  }
  if (!hasAcBattery(state)) state.batteryCircuitsBranch = 0;
  if (isEnphaseAcCoupled(state)) {
    state.circuit = "pv";
    state.interconnection = "gateway";
  }
  return state;
}

export function wizardSteps(state) {
  const inv = inverterById(state.inverterId);
  const batteries = hasBatteries(state);
  const enphaseMicro = inv?.family === "enphase" && inv?.role === "micro";
  const tesla = inv?.family === "tesla";
  const list = [
    step("system", "What system is this?", "setup"),
    step("inverter", "Which inverter?", "setup"),
  ];
  if (inv?.outputs) list.push(step("output", "Which output setting?", "setup"));
  list.push(step(
    "count",
    inv?.role === "micro" ? "How many microinverters?" : "How many of these inverters?",
    "setup",
  ));
  list.push(step("battery", "Are you adding batteries?", "setup"));
  if (batteries) {
    list.push(step("batteryModel", "Which battery?", "setup"));
    list.push(step("batteryCount", "How many batteries?", "setup"));
    if (state.batteryId === "pw3bat" || state.batteryId === "pw3ac") {
      list.push(step("batteryOutput", "Which Powerwall output?", "setup"));
    }
  }
  list.push(
    step("territory", "Where is the project?", "setup"),
    step("edition", "Which code edition should we use?", "setup"),
  );

  const coupled = isEnphaseAcCoupled(state);
  const end = coupled ? "the Gateway" : "the interconnection";
  if (batteries && !coupled) list.push(step("circuit", "What is on the feeder run?", "feeder"));
  if (coupled) {
    list.push(step("gateway", "Where do the combiner and the Powerwall land?", "feeder"));
  } else {
    list.push(step("interconnect", "How does the feeder run land at the interconnection?", "feeder"));
    if (state.interconnection === "load") list.push(step("panel", "What are the bus and main at the interconnection?", "feeder"));
  }
  list.push(
    step("material", "Copper or aluminum on the feeder run?", "feeder"),
    step("terminal", "What are the terminals rated on the feeder run?", "feeder"),
    step("insulation", "What insulation is on the feeder run?", "feeder"),
    step("conduit", coupled ? "What conduit is the feeder run in, from the combiner to the Gateway?" : "What conduit is the feeder run in?", "feeder"),
    step("ambient", "What is the outdoor design temperature?", "feeder"),
    step("roofMain", "Is the feeder run on the roof?", "feeder"),
    step("neutral", "Is a neutral pulled in the feeder run?", "feeder"),
  );
  if (batteries) {
    list.push(step("shareMain", `How many other circuits share the conduit from the combiner to ${end}?`, "feeder"));
  }
  list.push(
    step("length", coupled ? "How long is the feeder run, from the combiner to the Gateway?" : "How long is the feeder run?", "feeder"),
  );

  if (enphaseMicro) list.push(step("branches", "How are the roof-run branch circuits grouped?", "branch"));
  if (tesla) {
    list.push(step("isc", "What is the module Isc on the roof run?", "branch"));
    list.push(step("parallel", "How many strings are paralleled on the roof run?", "branch"));
  }
  list.push(step("roofBranch", "Is the roof run on the roof?", "branch"));
  if (enphaseMicro) {
    list.push(step("branchesInConduit", "How many branch circuits share the conduit from the roof down to the combiner?", "branch"));
  }
  if (tesla) {
    list.push(step("stringsConduit", "How many strings share the conduit from the roof down to the combiner/inverter?", "branch"));
  }
  list.push(
    step("shareBranch", "How many other circuits share the conduit from the roof down to the combiner/inverter?", "branch"),
    step("branchLength", "How long is the roof run?", "branch"),
    step("results", "Results", "results"),
  );
  return list;
}

export function stepIds(state) {
  return wizardSteps(state).map((item) => item.id);
}

export function neighborStep(state, stepId, delta) {
  const ids = stepIds(state);
  const index = ids.indexOf(stepId);
  if (index < 0) return null;
  return ids[index + delta] ?? null;
}

const CANONICAL = [
  "system", "inverter", "output", "count", "battery", "batteryModel", "batteryCount", "batteryOutput",
  "territory", "edition", "circuit", "gateway", "interconnect", "panel", "material", "terminal", "insulation",
  "conduit", "ambient", "roofMain", "neutral", "shareMain", "length", "branches", "isc", "parallel",
  "roofBranch", "branchesInConduit", "stringsConduit", "shareBranch", "branchLength", "results",
];

/** When the screen we were on was just removed, land on the previous one that remains. */
export function fallbackStep(state, missingId) {
  const ids = stepIds(state);
  const pos = CANONICAL.indexOf(missingId);
  for (let i = pos - 1; i >= 0; i -= 1) {
    if (ids.includes(CANONICAL[i])) return CANONICAL[i];
  }
  return ids[0];
}

/** Battery circuits are a separate question only when they are not already the run being sized. */
export function showBatteryInConduit(state, which) {
  if (!hasAcBattery(state)) return false;
  if (which === "shareMain" && (state.circuit === "battery" || state.circuit === "combined")) return false;
  return true;
}
