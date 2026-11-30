/**
 * Which wizard screens apply, in section order:
 * system setup, then the feeder, then branch circuits and strings, then results.
 */
import { batteryById, inverterById } from "./data/devices.js";

export const SECTION_LABELS = {
  setup: "System setup",
  feeder: "Feeder",
  branch: "Branch circuits & strings",
  results: "Results",
};

function step(id, title, section) {
  return { id, title, section, sectionLabel: SECTION_LABELS[section] };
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
    if (state.batteryId === "pw3bat") list.push(step("batteryOutput", "Which Powerwall output?", "setup"));
  }
  list.push(
    step("territory", "Where is the project?", "setup"),
    step("edition", "Which code edition should we use?", "setup"),
  );

  if (batteries) list.push(step("circuit", "Which AC run is this?", "feeder"));
  list.push(step("interconnect", "How does it land on the service?", "feeder"));
  if (state.interconnection === "load") list.push(step("panel", "What is the panel bus and main?", "feeder"));
  list.push(
    step("material", "Copper or aluminum on the main run?", "feeder"),
    step("terminal", "What are the breaker and lug terminals rated?", "feeder"),
    step("insulation", "Which insulation?", "feeder"),
    step("conduit", "What conduit will you pull?", "feeder"),
    step("ambient", "What design temperature should we use?", "feeder"),
    step("roofMain", "Is the main AC conduit on the roof?", "feeder"),
    step("neutral", "Is there a neutral in the main conduit?", "feeder"),
    step("shareMain", "What else shares the main conduit?", "feeder"),
    step("length", "How long is the feeder?", "feeder"),
  );

  if (enphaseMicro) list.push(step("branches", "How are the branch circuits grouped?", "branch"));
  if (tesla) {
    list.push(step("isc", "What is the module short-circuit current?", "branch"));
    list.push(step("parallel", "How many strings are in parallel?", "branch"));
  }
  list.push(step(
    "roofBranch",
    tesla ? "Are the DC string conduits on the roof?" : "Are the branch conduits on the roof?",
    "branch",
  ));
  if (enphaseMicro) list.push(step("branchesInConduit", "How many branch circuits share this conduit?", "branch"));
  if (tesla) list.push(step("stringsConduit", "How many strings share the conduit?", "branch"));
  list.push(
    step("shareBranch", "What else shares the branch or string conduit?", "branch"),
    step("branchLength", "How long is the branch or string?", "branch"),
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
  "territory", "edition", "circuit", "interconnect", "panel", "material", "terminal", "insulation",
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
