/**
 * Which wizard screens apply, in section order:
 * system setup, then the feeder, then branch circuits and strings, then results.
 */
import { batteryById, inverterById } from "./data/devices.js?v=12";
import { catalogModule } from "./data/modules.js?v=12";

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

export function isPw3System(state) {
  return state.inverterId === "pw3";
}

export function isEnphaseAcCoupled(state) {
  return state.system === "enphase" && state.batteryId === "pw3ac" && hasBatteries(state);
}

export function landsInGateway(state) {
  return isEnphaseAcCoupled(state) || isPw3System(state);
}

export function hasBatteries(state) {
  if (isPw3System(state)) return false;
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
 * circuits are counted in a conduit. Powerwall 3 as the inverter lands in
 * Gateway 3 and does not ask the battery question again.
 */
export function normalizeWizard(state) {
  if (isPw3System(state)) {
    state.wantsBattery = false;
    state.batteryId = null;
    state.batteryCount = 0;
    state.batteryCircuitsMain = 0;
    state.batteryCircuitsBranch = 0;
    state.circuit = "pv";
    state.interconnection = "gateway";
    if (state.acCouple !== true) {
      state.acFamily = null;
      state.acInverterId = null;
      state.acCount = 0;
      state.acCircuitsInFeeder = 0;
    }
    return state;
  }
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
  const pw3 = isPw3System(state);
  const tsi = inv?.id === "tsi";
  const list = [
    step("system", "What system is this?", "setup"),
    step("inverter", "Which inverter?", "setup"),
  ];
  const acModule = Boolean(catalogModule(state)?.integratedMicro);
  if (enphaseMicro || tsi || pw3) {
    list.push(step("panels", "How many panels?", "setup"));
    list.push(step("moduleBrand", "Which module brand?", "setup"));
    if (state.moduleBrand && state.moduleBrand !== "custom") {
      list.push(step("moduleModel", "Which module?", "setup"));
    }
  }
  if (tsi && !acModule) list.push(step("output", "Which output setting?", "setup"));
  if (enphaseMicro || tsi || pw3) {
    list.push(
      step("territory", "Where is the project?", "setup"),
      step("edition", "Which code edition should we use?", "setup"),
    );
    const fitTitle = pw3 && !acModule
      ? "How many Powerwall 3 units?"
      : enphaseMicro || acModule
        ? "Microinverters for these panels"
        : "Inverters for these panels";
    list.push(step("fit", fitTitle, "setup"));
  }
  if (pw3) {
    list.push(step("output", "Which Powerwall output?", "setup"));
    list.push(step("acCouple", "Are you AC-coupling any additional inverters to the Powerwall 3?", "setup"));
    if (state.acCouple === true) {
      list.push(step("acType", "Which inverter is AC-coupled?", "setup"));
      if (state.acFamily === "enphase") list.push(step("acModel", "Which Enphase microinverter?", "setup"));
      if (state.acFamily === "tsi") list.push(step("acOutput", "Which Solar Inverter output?", "setup"));
      if (state.acFamily === "enphase" || state.acFamily === "tsi") {
        list.push(step("acPanels", "How many panels on the AC-coupled inverter?", "setup"));
        list.push(step("acModuleBrand", "Which brand are those panels?", "setup"));
        if (state.acModuleBrand && state.acModuleBrand !== "custom") {
          list.push(step("acModuleModel", "Which module is AC-coupled?", "setup"));
        }
        list.push(step(
          "acFit",
          state.acFamily === "enphase" || catalogModule(state, true)?.integratedMicro
            ? "Microinverters for the AC-coupled panels"
            : "Solar Inverters for the AC-coupled panels",
          "setup",
        ));
      }
    }
  } else {
    list.push(step("battery", "Are you adding batteries?", "setup"));
    if (batteries) {
      list.push(step("batteryModel", "Which battery?", "setup"));
      list.push(step("batteryCount", "How many batteries?", "setup"));
      if (state.batteryId === "pw3bat" || state.batteryId === "pw3ac") {
        list.push(step("batteryOutput", "Which Powerwall output?", "setup"));
      }
    }
  }
  if (!(enphaseMicro || tsi || pw3)) {
    list.push(
      step("territory", "Where is the project?", "setup"),
      step("edition", "Which code edition should we use?", "setup"),
    );
  }

  const coupled = isEnphaseAcCoupled(state);
  const gateway = landsInGateway(state);
  const roofMicro = enphaseMicro || acModule;
  const roofTesla = tesla && !acModule;
  const roofTo = pw3 && !acModule ? "the Powerwall" : roofMicro ? "the combiner" : "the combiner/inverter";
  if (batteries && !coupled) list.push(step("circuit", "What is on the feeder run?", "feeder"));
  if (gateway) {
    const gatewayTitle = pw3
      ? (state.acCouple === true
        ? "Where do the Powerwall and the AC-coupled inverter land?"
        : "Where does the Powerwall land?")
      : "Where do the combiner and the Powerwall land?";
    list.push(step("gateway", gatewayTitle, "feeder"));
  } else {
    list.push(step("interconnect", "How does the feeder run land at the interconnection?", "feeder"));
    if (state.interconnection === "load") list.push(step("panel", "What are the bus and main at the interconnection?", "feeder"));
  }
  list.push(
    step("material", pw3 ? "Copper or aluminum on the Powerwall-to-Gateway run?" : "Copper or aluminum on the feeder run?", "feeder"),
    step("terminal", pw3 ? "What are the terminals rated on the Powerwall-to-Gateway run?" : "What are the terminals rated on the feeder run?", "feeder"),
    step("insulation", pw3 ? "What insulation is on the Powerwall-to-Gateway run?" : "What insulation is on the feeder run?", "feeder"),
    step("conduit", pw3
      ? "What conduit is the Powerwall-to-Gateway run in?"
      : coupled
        ? "What conduit is the feeder run in, from the combiner to the Gateway?"
        : "What conduit is the feeder run in?", "feeder"),
    step("ambient", "What is the outdoor design temperature?", "feeder"),
    step("roofMain", pw3 ? "Is the Powerwall-to-Gateway run on the roof?" : "Is the feeder run on the roof?", "feeder"),
  );
  if (batteries) {
    const end = gateway ? "the Gateway" : "the interconnection";
    list.push(step("shareMain", `How many other circuits share the conduit from the combiner to ${end}?`, "feeder"));
  }
  list.push(
    step("length", pw3
      ? "How long is the Powerwall-to-Gateway run?"
      : coupled
        ? "How long is the feeder run, from the combiner to the Gateway?"
        : "How long is the feeder run?", "feeder"),
  );

  if (roofMicro) list.push(step("branches", "How are the roof-run branch circuits grouped?", "branch"));
  if (roofTesla && !(Number(state.moduleIsc) > 0)) {
    list.push(step("isc", "What is the module Isc on the roof run?", "branch"));
  }
  if (roofTesla) {
    list.push(step("parallel", "Each string is its own circuit", "branch"));
  }
  list.push(step("roofBranch", "How is the roof run conduit routed?", "branch"));
  if ((state.branchRoute || "surface") === "attic") {
    list.push(step("roofAttic", "What is the attic temperature?", "branch"));
  } else {
    list.push(step("roofHeight", "Conduit raised at least 7/8 in. above the roof?", "branch"));
  }
  if (roofMicro) {
    list.push(step("branchesInConduit", "How many branch circuits share the conduit from the roof down to the combiner?", "branch"));
  }
  if (roofTesla) {
    list.push(step("stringsConduit", `How many strings share the conduit from the roof down to ${roofTo}?`, "branch"));
  }
  list.push(
    step("shareBranch", `How many other circuits share the conduit from the roof down to ${roofTo}?`, "branch"),
    step("branchLength", pw3 ? "How long is the roof run to the Powerwall?" : "How long is the roof run?", "branch"),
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
  "system", "inverter", "panels", "moduleBrand", "moduleModel", "output", "territory", "edition", "fit",
  "acCouple", "acType", "acModel", "acOutput", "acPanels", "acModuleBrand", "acModuleModel", "acFit",
  "battery", "batteryModel", "batteryCount", "batteryOutput",
  "circuit", "gateway", "interconnect", "panel", "material", "terminal", "insulation",
  "conduit", "ambient", "roofMain", "shareMain", "length", "branches", "isc", "parallel",
  "roofBranch", "roofHeight", "roofAttic", "branchesInConduit", "stringsConduit", "shareBranch", "branchLength", "results",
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
