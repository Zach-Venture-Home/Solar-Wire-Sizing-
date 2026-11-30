import { MODULE_NOTE, batteriesFor, inverterById, inverterRating, invertersFor } from "./data/devices.js?v=12";
import { applyModule, defaultModuleForBrand, moduleById, modulesForBrand, pairingWarnings } from "./data/modules.js?v=12";
import { ROOFTOP_2014 } from "./data/nec.js?v=12";
import { TERRITORIES, territoryById } from "./data/states.js?v=12";
import { describeConductor, formatAmps, splitBranches } from "./engine.js?v=12";
import { FEEDER_RESULT, ROOF_RESULT, fallbackStep, hasBatteries, isPw3System, normalizeWizard, showBatteryInConduit, wizardSteps } from "./flow.js?v=12";
import { ATTIC_RISE_C, buildDesign, defaultState, headline } from "./job.js?v=12";
import { belowMinimum, recommend, recommendAc } from "./layout.js?v=12";

const state = defaultState();
state.editionTouched = false;
state.ambientTouched = false;
let stepId = "system";

const app = document.querySelector("#app");

function formatNameplate(n) {
  const r = Math.round(Number(n) * 100) / 100;
  if (!Number.isFinite(r)) return "—";
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

function steps() {
  normalizeWizard(state);
  return wizardSteps(state);
}

function listNow() {
  const missing = stepId;
  const list = steps();
  if (!list.some((step) => step.id === stepId)) stepId = fallbackStep(state, missing);
  return list;
}

function valid(id) {
  const inv = inverterById(state.inverterId);
  switch (id) {
    case "system": return !!state.system;
    case "inverter": return !!inv && inv.family === state.system;
    case "output": return !!state.outputId;
    case "panels": return state.panelCount >= 1;
    case "moduleBrand": return !!state.moduleBrand;
    case "moduleModel": return moduleReady(false);
    case "fit": return state.inverterCount >= 1;
    case "acCouple": return state.acCouple === true || state.acCouple === false;
    case "acType": return state.acFamily === "enphase" || state.acFamily === "tsi";
    case "acModel": return !!state.acInverterId;
    case "acOutput": return !!state.acOutputId;
    case "acPanels": return state.acPanelCount >= 1;
    case "acModuleBrand": return !!state.acModuleBrand;
    case "acModuleModel": return moduleReady(true);
    case "acFit": return state.acCount >= 1;
    case "count": return state.inverterCount >= 1;
    case "branches": return (state.microsPerBranch || 1) >= 1;
    case "isc": return Number(state.moduleIsc) > 0;
    case "parallel": return state.stringsParallel >= 1;
    case "stringsConduit": return state.stringsInConduit >= 1;
    case "battery": return state.wantsBattery === true || state.wantsBattery === false;
    case "batteryModel": return !!state.batteryId;
    case "batteryCount": return state.batteryCount >= 1;
    case "batteryOutput": return !!state.batteryOutputId;
    case "territory": return !!state.stateId;
    case "edition": return !!state.edition;
    case "circuit": return !!state.circuit;
    case "interconnect": return state.interconnection === "supply" || state.interconnection === "load";
    case "panel": return state.bus > 0 && state.mainBreaker > 0;
    case "ambient": return Number.isFinite(state.ambientC) && state.ambientC >= -10 && state.ambientC <= 60;
    case "length": return state.lengthFt == null || state.lengthFt >= 0;
    case "branchLength": return (state.branchLengthFt == null || state.branchLengthFt >= 0) && (state.stringVoltage == null || state.stringVoltage > 0);
    default: return true;
  }
}

function moduleReady(ac) {
  const custom = ac ? state.acModuleCustom : state.moduleCustom;
  const id = ac ? state.acModuleId : state.moduleId;
  const brand = ac ? state.acModuleBrand : state.moduleBrand;
  const watts = Number(ac ? state.acModuleWatts : state.moduleWatts);
  const voc = Number(ac ? state.acModuleVoc : state.moduleVoc);
  const isc = Number(ac ? state.acModuleIsc : state.moduleIsc);
  const needsString = ac ? state.acFamily === "tsi" : inverterById(state.inverterId)?.family === "tesla";
  if (brand === "custom" || custom || id === "custom") {
    if (!(watts > 0)) return false;
    if (needsString && (!(voc > 0) || !(isc > 0))) return false;
    return true;
  }
  return !!moduleById(id);
}

function choice(id, title, sub, selected, meta = "") {
  return `<button type="button" class="choice${selected ? " is-selected" : ""}" data-pick="${esc(id)}">
    <span class="choice-title">${esc(title)}</span>
    ${sub ? `<span class="choice-sub">${esc(sub)}</span>` : ""}
    ${meta ? `<span class="choice-meta">${esc(meta)}</span>` : ""}
  </button>`;
}

function stepper(name, value, label) {
  return `<div class="stepper-row">
    <span class="lbl">${esc(label)}</span>
    <div class="stepper">
      <button type="button" data-delta="${esc(name)}" data-dir="-1" aria-label="Decrease">−</button>
      <input id="${esc(name)}" inputmode="decimal" value="${esc(value)}">
      <button type="button" data-delta="${esc(name)}" data-dir="1" aria-label="Increase">+</button>
    </div>
  </div>`;
}

function panelBody(ac) {
  const countName = ac ? "acPanelCount" : "panelCount";
  const count = ac ? state.acPanelCount : state.panelCount;
  return {
    help: "The next screens pick the module. The usual module is a Qcells Q.TRON 435 W.",
    html: stepper(countName, count || 1, "Number of panels"),
  };
}

function specCard(mod) {
  const micro = mod.integratedMicro
    ? `<p class="hint">Integrated ${esc(mod.integratedMicro.model)}: ${esc(mod.integratedMicro.amps)} A, ${esc(mod.integratedMicro.maxPer20A)} per 20 A branch. The datasheet lists this Qcells micro.</p>`
    : "";
  const confirm = mod.confirmZach ? `<p class="hint">Confirm this JA Solar model with Zach.</p>` : "";
  return `<div class="callout info"><strong>${esc(mod.name)}</strong>
    Pmax ${esc(mod.watts)} W · Voc ${esc(mod.voc)} V · Isc ${esc(mod.isc)} A · Vmp ${esc(mod.vmp)} V · Imp ${esc(mod.imp)} A · Voc coefficient ${esc(mod.vocCoeffPctPerK)} %/K.
    ${esc(mod.doc)}, ${esc(mod.docDate)}.
    ${micro}${confirm}</div>`;
}

function customFields(ac) {
  const prefix = ac ? "acModule" : "module";
  const watts = ac ? state.acModuleWatts : state.moduleWatts;
  const voc = ac ? state.acModuleVoc : state.moduleVoc;
  const isc = ac ? state.acModuleIsc : state.moduleIsc;
  const vmp = ac ? state.acModuleVmp : state.moduleVmp;
  const imp = ac ? state.acModuleImp : state.moduleImp;
  const coeff = ac ? state.acModuleVocCoeff : state.moduleVocCoeff;
  const field = (id, label, value) => `<div class="field"><label for="${prefix}${id}">${label}</label><input id="${prefix}${id}" inputmode="decimal" value="${esc(value ?? "")}"></div>`;
  return `${field("Watts", "Module wattage (W)", watts)}
    ${field("Voc", "Module Voc (V)", voc)}
    ${field("Isc", "Module Isc (A)", isc)}
    ${field("Vmp", "Module Vmp (V)", vmp)}
    ${field("Imp", "Module Imp (A)", imp)}
    ${field("VocCoeff", "Voc temperature coefficient (%/K)", coeff)}
    <p class="hint">Leave the coefficient blank only if the sheet does not print one. The cold-voltage check needs it.</p>`;
}

function moduleBrandBody(ac) {
  const brand = ac ? state.acModuleBrand : state.moduleBrand;
  const custom = (ac ? state.acModuleCustom : state.moduleCustom) || brand === "custom";
  return {
    help: "Qcells Q.TRON 435 W is the usual module. JA Solar 440 W is the usual JA module.",
    html: `<div class="choices">${choice("Qcells", "Qcells", "Q.TRON 435 W is the default", brand === "Qcells")}
      ${choice("JA Solar", "JA Solar", "440 W is the default in this brand. Confirm the model with Zach.", brand === "JA Solar")}
      ${choice("custom", "Other / custom", "Type the module sheet yourself", brand === "custom")}</div>
      ${custom ? customFields(ac) : ""}`,
  };
}

function moduleModelBody(ac) {
  const brand = ac ? state.acModuleBrand : state.moduleBrand;
  const selected = ac ? state.acModuleId : state.moduleId;
  const editing = ac ? state.acModuleCustom : state.moduleCustom;
  if (editing) {
    return { help: "These numbers are used for the count and the string check.", html: customFields(ac) };
  }
  const cards = modulesForBrand(brand).map((mod) => choice(
    mod.id,
    mod.name,
    mod.integratedMicro ? `Integrated ${mod.integratedMicro.model}` : `${mod.watts} W`,
    selected === mod.id,
    mod.confirmZach ? "Confirm model with Zach" : mod.doc,
  )).join("");
  const mod = moduleById(selected);
  const micro = ac
    ? (state.acFamily === "enphase" ? inverterById(state.acInverterId) : inverterById("tsi"))
    : inverterById(state.inverterId);
  const warnings = mod && micro?.role === "micro" ? pairingWarnings(micro, mod) : [];
  return {
    help: "Specs are filled from the datasheet. Edit only for a module that is not in the list.",
    html: `<div class="choices">${cards}</div>
      ${mod ? specCard(mod) : ""}
      ${warnings.map((text) => `<div class="callout warn">${esc(text)}</div>`).join("")}
      ${mod ? `<p class="hint"><button type="button" class="linkish" data-pick="edit-module">Edit</button> these numbers for a one-off module.</p>` : ""}`,
  };
}

function fitBody(ac) {
  const fit = ac ? recommendAc(state) : recommend(state);
  if (!fit) return { help: "Choose an inverter first.", html: "" };
  if (ac) {
    if (!state.acFitTouched) state.acCount = Math.max(1, fit.minimum);
  } else if (!state.fitTouched) {
    state.inverterCount = Math.max(1, fit.minimum);
    if (fit.plan && !state.stringsTouched) state.stringsInConduit = Math.max(1, fit.plan.strings);
  }
  const count = ac ? state.acCount : state.inverterCount;
  const below = belowMinimum(count, fit.minimum);
  const model = ac
    ? (state.acFamily === "tsi" ? inverterById("tsi") : inverterById(state.acInverterId))
    : inverterById(state.inverterId);
  const noun = model?.id === "pw3"
    ? "Powerwall 3 units"
    : model?.role === "micro"
      ? "Microinverters"
      : "Inverters";
  const expansion = !ac && model?.id === "pw3"
    ? `${stepper("expansionCount", state.expansionCount || 0, "Expansion kits")}<p class="hint">Expansion kits default to 0. They add storage only and no AC current.</p>`
    : "";
  return {
    help: "This is the fewest that fit the data sheet. Use + or − to override.",
    html: `<div class="callout info"><strong>Why this count.</strong> ${esc(fit.why)}</div>
      ${fit.warnings.map((warning) => `<div class="callout warn">${esc(warning)}</div>`).join("")}
      ${below ? `<div class="callout warn"><strong>Below the minimum.</strong> The data sheet needs at least ${esc(fit.minimum)}. The run will still size what you entered.</div>` : ""}
      ${stepper(ac ? "acCount" : "inverterCount", count, noun)}
      ${expansion}`,
  };
}

function bodyFor(id) {
  const inv = inverterById(state.inverterId);
  const rating = inv ? inverterRating(inv, state.voltage, state.outputId) : null;
  if (id === "system") {
    return {
      help: "Enphase is microinverters. Tesla is the Solar Inverter or Powerwall 3.",
      html: `<div class="choices">${choice("enphase", "Enphase", "IQ8 and IQ9 microinverters, IQ Battery 5P and 10C", state.system === "enphase")}
        ${choice("tesla", "Tesla", "Solar Inverter or Powerwall 3, plus Expansion", state.system === "tesla")}</div>`,
    };
  }
  if (id === "inverter") {
    const volts = state.system === "enphase"
      ? `<div class="choices two">${choice("240", "240 V", "Split-phase homes", state.voltage === 240)}
          ${choice("208", "208 V", "Single-phase 208 V", state.voltage === 208)}</div>`
      : "";
    const models = invertersFor(state.system, state.voltage).map((item) => {
      const r = inverterRating(item, state.voltage, item.outputs?.[0]?.id);
      const sub = item.outputs
        ? "Panel count comes next. The unit count is filled in from that."
        : `${formatNameplate(r.amps)} A continuous${r.maxPer20A ? ` · ${r.maxPer20A} per 20 A branch` : ""}`;
      return choice(item.id, item.name, sub, state.inverterId === item.id, `${item.doc} · ${item.docDate}`);
    }).join("");
    const guide = inv && inv.family === state.system ? moduleGuide(inv) : "";
    return { help: "Currents come from the manufacturer data sheet cited on each card.", html: volts + `<div class="choices">${models}</div>` + guide };
  }
  if (id === "output") {
    const cards = (inv.outputs || []).map((output) => choice(
      output.id,
      output.label,
      output.offGrid ? "Off-grid only. Conductors and the breaker are sized for 64 A." : `${formatNameplate(output.amps)} A continuous`,
      state.outputId === output.id,
      output.suggestedBreaker ? `Guide lists a ${output.suggestedBreaker} A breaker` : "",
    )).join("");
    const help = inv?.id === "tsi"
      ? "The kW setting sets the max DC input, 1.7 times that AC rating, used for the inverter count."
      : "The datasheet default for Powerwall 3 is 48 A. Lower settings are in the System Design Guide. The unit count comes from the PV limits, not this AC setting.";
    return { help, html: `<div class="choices">${cards}</div>` };
  }
  if (id === "panels" || id === "acPanels") return panelBody(id === "acPanels");
  if (id === "moduleBrand" || id === "acModuleBrand") return moduleBrandBody(id === "acModuleBrand");
  if (id === "moduleModel" || id === "acModuleModel") return moduleModelBody(id === "acModuleModel");
  if (id === "fit" || id === "acFit") return fitBody(id === "acFit");
  if (id === "acCouple") {
    return {
      help: "Powerwall 3 already includes a solar inverter. Answer yes only when another inverter is AC-coupled to it.",
      html: `<div class="choices">${choice("no", "No", "Only the Powerwall's own solar inputs", state.acCouple === false)}
        ${choice("yes", "Yes", "Enphase micros or a Tesla Solar Inverter, landed in the Gateway", state.acCouple === true)}</div>`,
    };
  }
  if (id === "acType") {
    return {
      help: "The next screens ask for that inverter's panels and fill in the minimum count.",
      html: `<div class="choices">${choice("enphase", "Enphase micros", "One micro per panel, split into 20 A branches", state.acFamily === "enphase")}
        ${choice("tsi", "Tesla Solar Inverter", "String inverter, sized from its DC limits", state.acFamily === "tsi")}</div>`,
    };
  }
  if (id === "acModel") {
    const cards = invertersFor("enphase", state.voltage).map((item) => {
      const r = inverterRating(item, state.voltage, null);
      return choice(item.id, item.name, `${formatNameplate(r.amps)} A · ${r.maxPer20A} per 20 A branch`, state.acInverterId === item.id, `${item.doc} · ${item.docDate}`);
    }).join("");
    return { help: "This is the AC-coupled microinverter, not the Powerwall.", html: `<div class="choices">${cards}</div>` };
  }
  if (id === "acOutput") {
    const model = inverterById("tsi");
    const cards = model.outputs.map((output) => choice(
      output.id,
      output.label,
      `${formatNameplate(output.amps)} A continuous`,
      state.acOutputId === output.id,
      output.suggestedBreaker ? `Guide lists a ${output.suggestedBreaker} A breaker` : "",
    )).join("");
    return { help: "Max DC for the count is 1.7 times this AC rating.", html: `<div class="choices">${cards}</div>` };
  }
  if (id === "count") {
    const noun = inv?.role === "micro" ? "microinverters" : "inverters";
    return {
      help: rating ? `Each one is ${formatNameplate(rating.amps)} A continuous at ${rating.voltage} V.` : "",
      html: stepper("inverterCount", state.inverterCount, `Number of ${noun}`),
    };
  }
  if (id === "branches") {
    const max = rating?.maxPer20A || 1;
    const per = state.microsPerBranch || Math.min(max, state.inverterCount);
    const layout = splitBranches(state.inverterCount, per);
    const warn = per > max
      ? `<div class="callout warn"><strong>Over the data sheet limit.</strong>${esc(per)} units is more than the ${esc(max)} allowed on a 20 A branch at ${esc(rating.voltage)} V (${esc(inv.doc)}).</div>`
      : "";
    return {
      help: `Roof run, array to the combiner. Every Enphase branch is a 20 A 2-pole breaker and at least 10 AWG copper. ${inv.name} allows ${max} per branch at ${rating.voltage} V. The count below is the fewest branches that stay at that limit.`,
      html: `${warn}
        <div class="callout info"><strong>${esc(layout.branches)} branch circuits.</strong>
        Full branches carry ${esc(layout.fullest)} micros. ${layout.lastCount === layout.fullest ? "Every branch is full." : `The last branch carries ${esc(layout.lastCount)}.`}</div>
        ${stepper("microsPerBranch", per, "Micros on the fullest branch")}`,
    };
  }
  if (id === "branchesInConduit") {
    const max = rating?.maxPer20A || 1;
    const per = state.microsPerBranch || Math.min(max, state.inverterCount);
    const layout = splitBranches(state.inverterCount, per);
    const inConduit = state.branchesInConduit || layout.branches;
    return {
      help: "Roof run only: array down to the combiner. Each branch in that conduit counts as 2 current-carrying conductors. Set this to 1 if each branch has its own conduit. The equipment ground is not counted.",
      html: stepper("branchesInConduit", Math.min(inConduit, layout.branches), `Branch circuits in the conduit from the roof down to the combiner (of ${layout.branches})`),
    };
  }
  if (id === "isc") {
    return {
      help: "From the module data sheet. The inverter sheet does not list it. This is the current in each string on the roof run.",
      html: `${pvLimits(inv)}<div class="field"><label for="moduleIsc">Module Isc (amps)</label><input id="moduleIsc" inputmode="decimal" value="${esc(state.moduleIsc ?? "")}" placeholder="for example 13.2"></div>`,
    };
  }
  if (id === "parallel") {
    return {
      help: "Each string is its own pair into an MPPT. The wire is sized for one string. Strings that share the conduit are counted for derating and fill, not added into one conductor.",
      html: `<div class="callout info"><strong>One string, one pair.</strong> A Powerwall or Solar Inverter string lands on its own MPPT. No strings are combined on one wire.</div>`,
    };
  }
  if (id === "stringsConduit") {
    return {
      help: "Roof run only: array down to the combiner or inverter. Each string in that conduit is 2 current-carrying conductors. If the strings are paralleled on the roof and only one pair continues down, enter 1.",
      html: stepper("stringsInConduit", state.stringsInConduit, "Strings in the conduit from the roof down to the combiner/inverter"),
    };
  }
  if (id === "battery") {
    return {
      help: "Battery current is added only to the run you choose later. A Powerwall 3 Expansion has no AC output.",
      html: `<div class="choices">${choice("no", "No batteries", "Inverters only", state.wantsBattery === false)}
        ${choice("yes", "Yes, add batteries", "On their own run, or combined with the inverters", state.wantsBattery === true)}</div>`,
    };
  }
  if (id === "batteryModel") {
    const cards = batteriesFor(state.system, state.inverterId).map((bat) => choice(
      bat.id,
      bat.name,
      bat.configurable ? "48 A default at 240 V. Other settings on the next screen." : bat.amps ? `${formatNameplate(bat.amps)} A continuous` : "No AC output",
      state.batteryId === bat.id,
      `${bat.doc}`,
    )).join("");
    return { help: "Only models with a current in the attached data sheets are listed.", html: `<div class="choices">${cards}</div>` };
  }
  if (id === "batteryCount") {
    const pw = state.batteryId === "pw3ac";
    return {
      help: pw
        ? "How many Powerwall 3 units. Each unit is its own circuit to the Gateway. Expansion units add no AC current."
        : "Each battery adds its own continuous current, except an Expansion.",
      html: stepper("batteryCount", state.batteryCount || 1, pw ? "Number of Powerwall 3 units" : "Number of batteries"),
    };
  }
  if (id === "batteryOutput") {
    const pw = inverterById("pw3");
    const cards = pw.outputs.map((output) => choice(output.id, output.label, `${formatAmps(output.amps)} A`, state.batteryOutputId === output.id)).join("");
    const coupled = state.batteryId === "pw3ac";
    return {
      help: coupled
        ? "48 A is the datasheet maximum continuous current at 240 V. The other settings are in the System Design Guide. Off-grid 64 A is flagged."
        : "This is the AC output of a Powerwall used as a battery next to a Tesla Solar Inverter.",
      html: `<div class="choices">${cards}</div>`,
    };
  }
  if (id === "territory") {
    const cards = TERRITORIES.map((t) => choice(
      t.id,
      t.name,
      `${t.edition} NEC default · ${t.ambientC}°C design (${t.station})`,
      state.stateId === t.id,
    )).join("");
    return { help: "The state sets the code edition and a starting design temperature. You can change both.", html: `<div class="choices">${cards}</div>` };
  }
  if (id === "edition") {
    const cards = [2014, 2017, 2020, 2023, 2026].map((year) => choice(String(year), `${year} NEC`, year === territoryById(state.stateId)?.edition ? "Suggested for this place" : "", state.edition === year)).join("");
    const note = territoryById(state.stateId)?.note || "";
    return { help: note, html: `<div class="choices">${cards}</div>` };
  }
  if (id === "gateway") {
    return {
      help: isPw3System(state)
        ? "Venture Home standard. Gateway 3 is the whole-home service equipment between the meter and the main panel. Each Powerwall lands in the Gateway. An AC-coupled inverter lands there too. A line-side tap is not used. The 120% rule at the main panel does not size these runs."
        : "Venture Home standard. Gateway 3 is the whole-home service equipment between the meter and the main panel. The combiner and each Powerwall land in the Gateway. A line-side tap on the Gateway is not used. The 120% rule at the main panel does not size these runs.",
      html: `<div class="choices">${choice("gateway", "Tesla Gateway 3", "Between the meter and the main panel. Combiner and Powerwall both land here.", true)}</div>`,
    };
  }
  if (id === "circuit") {
    return {
      help: "The feeder run is the conduit from the combiner or inverter to the AC disconnect and the interconnection. The roof run is sized either way.",
      html: `<div class="choices">
        ${choice("pv", "Inverter output", "Combiner or inverter output, through the disconnect, to the interconnection", state.circuit === "pv")}
        ${choice("battery", "Battery output only", "Battery to the disconnect and interconnection. Inverter current is not included.", state.circuit === "battery")}
        ${choice("combined", "Inverter and battery together", "One feeder run carrying both outputs to the interconnection", state.circuit === "combined")}
      </div>`,
    };
  }
  if (id === "interconnect") {
    return {
      help: "Where the feeder run lands at the main panel or meter.",
      html: `<div class="choices">
        ${choice("supply", "Supply-side connection", "Minimum wire size and an in-building length note, by code edition", state.interconnection === "supply")}
        ${choice("load", "Load-side breaker", "We will check the 120% rule against the bus and main you enter", state.interconnection === "load")}
      </div>`,
    };
  }
  if (id === "panel") {
    return {
      help: "For a load-side breaker at the interconnection. 125% of the source current plus the main cannot exceed 120% of the bus. The backfeed breaker sits opposite the main.",
      html: `${stepper("bus", state.bus, "Bus rating (amps)")}${stepper("mainBreaker", state.mainBreaker, "Main breaker (amps)")}`,
    };
  }
  if (id === "material") {
    return {
      help: "Feeder run only, combiner to interconnection. The roof run is always copper.",
      html: `<div class="choices">${choice("cu", "Copper", "Typical for residential solar", state.material === "cu")}
        ${choice("al", "Aluminum", "Allowed where the lugs are rated for it", state.material === "al")}</div>`,
    };
  }
  if (id === "terminal") {
    return {
      help: "Lugs and breakers on the feeder run. 75°C is typical. The roof run uses the same rating.",
      html: `<div class="choices">${choice("75", "75°C terminals", "Termination check uses the 75°C column, with no derating", state.terminal === 75)}
        ${choice("60", "60°C terminals", "Termination check uses the 60°C column", state.terminal === 60)}</div>`,
    };
  }
  if (id === "insulation") {
    return {
      help: "Feeder run and roof run use the same insulation. Both start in the 90°C column. XHHW-2 skips the rooftop temperature adder.",
      html: `<div class="choices">${choice("thwn2", "THWN-2", "The usual wet-location wire", state.insulation === "thwn2")}
        ${choice("xhhw2", "XHHW-2", "Exempt from the rooftop adder", state.insulation === "xhhw2")}</div>`,
    };
  }
  if (id === "conduit") {
    const advanced = ["pvc40", "pvc80", "rmc", "lfmc"].map((id) => {
      const labels = { pvc40: "PVC Schedule 40", pvc80: "PVC Schedule 80", rmc: "Rigid metal (RMC)", lfmc: "Liquidtight flexible metal (LFMC)" };
      return choice(id, labels[id], "Shown in addition to the EMT size", state.conduit === id);
    }).join("");
    return {
      help: "Conduit for the feeder run, from the combiner or inverter to the disconnect and interconnection. Results always show the EMT size too.",
      html: `<div class="choices">${choice("emt", "EMT", "Venture Home default. This is the size on the results headline.", state.conduit === "emt")}</div>
        <details class="advanced" ${state.conduit !== "emt" ? "open" : ""}><summary>Other conduit types</summary><div class="choices">${advanced}</div></details>
        ${isPw3System(state) && state.acCouple === true ? stepper("acInFeeder", state.acCircuitsInFeeder || 0, "AC-coupled inverter circuits sharing the Powerwall-to-Gateway conduit") : ""}
        ${hasBatteries(state) ? "" : stepper("mainOther", state.otherCircuitsMain, isPw3System(state) ? "Other circuits sharing the Powerwall-to-Gateway conduit" : "Other circuits sharing the feeder run conduit (combiner/inverter to interconnection)")}`,
    };
  }
  if (id === "ambient") {
    const place = territoryById(state.stateId);
    return {
      help: `Outdoor temperature for the feeder run and the roof run. Suggested ${place ? place.ambientC : 33}°C for ${place ? place.station : "this area"}. A roof adder, if any, is added on top for a run that is on the roof.`,
      html: `<div class="field"><label for="ambientC">Design temperature (°C)</label><input id="ambientC" inputmode="decimal" value="${esc(state.ambientC)}"></div>
        <p class="hint">This temperature is corrected with the ambient table, then the rooftop adder is stacked on top before the factor is chosen.</p>`,
    };
  }
  if (id === "roofMain") {
    return {
      help: "Feeder run, from the combiner or inverter to the disconnect and interconnection. " + roofHelp(state.edition),
      html: roofChoices(state.mainOnRoof, state.mainRoofIn, state.edition),
    };
  }
  if (id === "roofBranch") {
    const route = state.branchRoute || "surface";
    return {
      help: "Across the roof surface gets the rooftop temperature adder. Through the attic does not.",
      html: `<div class="choices">${choice("surface", "Across the roof surface (exterior)", "Rooftop adder applies unless the conduit is raised", route === "surface")}
        ${choice("attic", "Through the attic (interior)", "No rooftop adder. Uses the attic temperature.", route === "attic")}</div>`,
    };
  }
  if (id === "roofHeight") {
    const raised = state.branchRaised === true;
    const editionNote = state.edition === 2014
      ? "No is the usual support, under 7/8 in., and adds 33°C. Yes is at least 7/8 in. up, which the 2014 table still adds 22°C for, until the conduit is more than 3-1/2 in. above the roof. XHHW-2 is exempt."
      : "No is the usual support, under 7/8 in., and adds 33°C. Yes means the conduit is at least 7/8 in. above the roof and the adder does not apply. XHHW-2 is exempt.";
    return {
      help: editionNote,
      html: `<div class="choices">${choice("no", "No", "Under 7/8 in. The 33°C adder applies.", !raised)}
        ${choice("yes", "Yes", state.edition === 2014 ? "At least 7/8 in. The 2014 table adds 22°C." : "At least 7/8 in. No rooftop adder.", raised)}</div>`,
    };
  }
  if (id === "roofAttic") {
    if (!state.branchAtticTouched) state.branchAtticC = Number(state.ambientC) + ATTIC_RISE_C;
    return {
      help: `The conduit is inside, so there is no rooftop adder. This starts at the outdoor design temperature plus ${ATTIC_RISE_C}°C.`,
      html: `<div class="field"><label for="branchAtticC">Attic temperature (°C)</label><input id="branchAtticC" inputmode="decimal" value="${esc(state.branchAtticC)}"></div>`,
    };
  }
  if (id === "shareMain" || id === "shareBranch") {
    const battery = id === "shareMain" ? state.batteryCircuitsMain : state.batteryCircuitsBranch;
    const other = id === "shareMain" ? state.otherCircuitsMain : state.otherCircuitsBranch;
    const which = id === "shareMain" ? "main" : "branch";
    const askBattery = showBatteryInConduit(state, id);
    const place = id === "shareMain"
      ? (state.interconnection === "gateway"
        ? "the conduit from the combiner to the Gateway"
        : "the conduit from the combiner to the interconnection")
      : "the conduit from the roof down to the combiner/inverter";
    return {
      help: askBattery
        ? `Each extra 240 V circuit in ${place} adds 2 current-carrying conductors. Do not count the circuit you are already sizing. Leave these at 0 if nothing else is in that conduit.`
        : `Each extra 240 V circuit in ${place} adds 2 current-carrying conductors. Leave this at 0 if that conduit holds only this run.`,
      html: `${askBattery ? stepper(which + "Battery", battery, `Battery or Powerwall circuits in ${place}`) : ""}
        ${stepper(which + "Other", other, `Other circuits in ${place}`)}`,
    };
  }
  if (id === "length") {
    return {
      help: "Optional. One-way feet from the combiner or inverter to the interconnection. Blank skips voltage drop. The check uses operating current, not the 125% figure.",
      html: `<div class="field"><label for="lengthFt">Feeder run, one-way feet</label><input id="lengthFt" inputmode="decimal" placeholder="optional" value="${esc(state.lengthFt ?? "")}"></div>`,
    };
  }
  if (id === "branchLength") {
    return {
      help: "Optional. One-way feet from the array to the combiner or inverter. Blank skips voltage drop on the roof run.",
      html: `<div class="field"><label for="branchLengthFt">Roof run, one-way feet</label><input id="branchLengthFt" inputmode="decimal" placeholder="optional" value="${esc(state.branchLengthFt ?? "")}"></div>
        ${inv?.family === "tesla" ? `<div class="field"><label for="stringVoltage">String operating voltage</label><input id="stringVoltage" inputmode="decimal" placeholder="optional, needed for a DC drop" value="${esc(state.stringVoltage ?? "")}"></div>` : ""}`,
    };
  }
  return { help: "", html: renderResults() };
}

function roofHelp(edition) {
  if (edition === 2014) {
    return "The 2014 rooftop table adds 33, 22, 17, or 14°C based on the height above the roof. XHHW-2 is exempt. The adder is applied automatically from the height you pick.";
  }
  const section = edition <= 2017 ? "310.15(B)(3)(c)" : "310.15(B)(2)";
  return `If the conduit is on the roof and the bottom is less than 7/8 in. above it, ${section} adds 33°C before the ambient correction. At 7/8 in. or higher, it does not. XHHW-2 is exempt.`;
}

function roofChoices(on, dist, edition) {
  if (edition === 2014) {
    const off = choice("off", "Not on the roof", "No rooftop adder", !on);
    const rows = ROOFTOP_2014.map((row) => {
      const value = row.maxIn === Infinity ? 48 : row.maxIn;
      const selected = on && Math.abs(dist - value) < 0.01;
      return choice(`h-${value}`, row.label, row.adder ? `Adds ${row.adder}°C` : "No adder", selected);
    }).join("");
    return `<div class="choices">${off}${rows}</div>`;
  }
  return `<div class="choices">
    ${choice("off", "Not on the roof", "No rooftop adder", !on)}
    ${choice("h-0.5", "On the roof, less than 7/8 in. above it", "Adds 33°C", on && dist < 0.875)}
    ${choice("h-2", "On the roof, 7/8 in. or higher", "No adder", on && dist >= 0.875)}
  </div>`;
}

function moduleGuide(inv) {
  const m = inv.module;
  if (!m) return pvLimits(inv);
  const bits = [
    m.watts ? `Module power often paired: ${m.watts[0]}–${m.watts[1]} W` : "",
    m.iscMax ? `Maximum module Isc: ${m.iscMax} A` : "",
    m.mppt ? `MPPT window: ${m.mppt[0]}–${m.mppt[1]} V` : "",
    m.vdcMax ? `Maximum DC voltage: ${m.vdcMax} V` : "",
    m.operating ? `Operating range: ${m.operating[0]}–${m.operating[1]} V` : "",
  ].filter(Boolean);
  return `<div class="callout info"><strong>Module limits from ${esc(inv.doc)}</strong>${bits.map((b) => esc(b)).join(". ")}. ${esc(MODULE_NOTE)}</div>`;
}

function pvLimits(inv) {
  const pv = inv?.pv;
  if (!pv) return "";
  const lines = [
    pv.mppts ? `${pv.mppts} MPPTs` : "",
    pv.connectors ? `Connectors per MPPT: ${pv.connectors}` : "",
    pv.imp ? `Max current per MPPT ${pv.imp} A Imp` : "",
    pv.isc ? `Max Isc per MPPT ${pv.isc} A` : "",
    pv.iscJumper ? `Jumpered pair up to ${pv.impJumper} A Imp / ${pv.iscJumper} A Isc` : "",
    pv.vmppt ? `MPPT voltage ${pv.vmppt[0]}–${pv.vmppt[1]} V` : "",
    pv.vInput ? `Input voltage ${pv.vInput[0]}–${pv.vInput[1]} V` : "",
    pv.vMax ? `Maximum input ${pv.vMax} V` : "",
    pv.stcKw ? `Maximum solar ${pv.stcKw} kW STC` : "",
  ].filter(Boolean);
  const flag = pv.flag ? `<div class="callout warn">${esc(pv.flag)}</div>` : "";
  return `<div class="callout info"><strong>Inverter string limits</strong>${esc(lines.join(". "))}.</div>${flag}`;
}

function breadcrumb(section) {
  if (section !== "feeder" && section !== "branch") return "";
  const parts = state.interconnection === "gateway"
    ? [
      ["Array", false],
      ["Roof run", section === "branch"],
      [isPw3System(state) ? "Powerwall" : "Combiner", false],
      ["Feeder run", section === "feeder"],
      ["Gateway 3", false],
    ]
    : [
      ["Array", false],
      ["Roof run", section === "branch"],
      ["Combiner/Inverter", false],
      ["Feeder run", section === "feeder"],
      ["Disconnect", false],
      ["Interconnection", false],
    ];
  return `<p class="crumb">${parts.map(([label, on]) => `<span class="${on ? "is-on" : ""}">${esc(label)}</span>`).join('<span class="crumb-arrow" aria-hidden="true">→</span>')}</p>`;
}

function render() {
  const list = listNow();
  const index = Math.max(0, list.findIndex((step) => step.id === stepId));
  const step = list[index];
  const view = bodyFor(step.id);
  const last = index === list.length - 1;
  const inSection = list.filter((item) => item.section === step.section);
  const sectionIndex = inSection.findIndex((item) => item.id === step.id) + 1;
  app.innerHTML = `
    <div class="progress-wrap">
      <div class="progress-meta"><span>${esc(step.sectionLabel)}</span><span>${sectionIndex} of ${inSection.length} in this section · ${index + 1} of ${list.length}</span></div>
      <div class="bar"><span style="width:${Math.round(((index + 1) / list.length) * 100)}%"></span></div>
    </div>
    <section class="panel">
      <p class="section-kicker">${esc(step.sectionLabel)}</p>
      ${breadcrumb(step.section)}
      <h1>${esc(step.title)}</h1>
      ${view.help ? `<p class="help">${esc(view.help)}</p>` : ""}
      ${view.html}
      <div class="nav">
        <button type="button" class="back" data-nav="back" ${index === 0 ? "disabled" : ""}>Back</button>
        ${last ? `<button type="button" class="ghost" data-nav="restart">Start over</button>` : `<button type="button" class="next" data-nav="next" ${valid(step.id) ? "" : "disabled"}>Next</button>`}
      </div>
    </section>`;
}

function renderResults() {
  let design;
  try {
    design = buildDesign(state);
  } catch (error) {
    return `<div class="callout warn"><strong>The calculation could not finish.</strong>${esc(error.message)}</div>`;
  }
  if (design.error) return `<div class="callout warn">${esc(design.error)}</div>`;
  const mainH = headline(design.main);
  const branchH = design.branch ? headline(design.branch) : null;
  const titles = resultTitles(design);
  const pwTitle = "Powerwall circuit: Powerwall 3 to Gateway";
  const pwH = design.powerwall ? headline(design.powerwall) : null;
  const acH = design.acFeeder ? headline(design.acFeeder) : null;
  const acRoofH = design.acRoof ? headline(design.acRoof) : null;
  return `
    <div class="actions no-print">
      <button type="button" id="copy">Copy summary</button>
      <button type="button" id="print" onclick="window.print()">Print</button>
    </div>
    ${design.warnings.map((w) => `<div class="callout warn"><strong>Check this.</strong> ${esc(w)}</div>`).join("")}
    ${design.acCoupled ? `<div class="callout info"><strong>AC-coupled to Gateway 3.</strong> Enphase PV is on the Gateway backup side, per Tesla third-party AC-coupling guidance. Confirm frequency-shift compatibility at design. ${esc(design.powerwall?.units || 1)} Powerwall 3 unit(s), each on its own circuit. Expansion units add no AC current. 48 A is the datasheet default. Any other output setting is from the System Design Guide. A line-side tap is not used, and the 120% rule at the main panel does not govern these runs.</div>` : ""}
    ${design.pw3System ? `<div class="callout info"><strong>Powerwall 3 to Gateway 3.</strong> ${esc(design.units)} Powerwall 3 unit(s) at ${esc(formatNameplate(design.rating.amps))} A each. This sizes one of those circuits. ${esc(design.expansionCount)} expansion kit(s) add no AC current. ${esc(design.fit?.why || "")} A line-side tap is not used, and the 120% rule at the main panel does not govern.</div>` : ""}
    ${design.voltageNote ? `<div class="callout info"><strong>Cold open-circuit voltage.</strong> ${esc(design.voltageNote)}</div>` : ""}
    <div class="run-block">
      <h2>${esc(titles.feeder)}</h2>
      ${tiles(mainH, design.main)}
    </div>
    ${design.powerwall ? `<div class="run-block"><h2>${esc(pwTitle)}</h2>${tiles(pwH, design.powerwall)}<p class="hint">${design.powerwall.sharedConduit ? "This Powerwall circuit is in the same conduit as the combiner feeder, so both use that conduit's fill and current-carrying count." : "This Powerwall circuit is in its own conduit from the Powerwall to the Gateway."}</p></div>` : ""}
    ${design.acFeeder ? `<div class="run-block"><h2>${esc(titles.acFeeder)}</h2>${tiles(acH, design.acFeeder)}<p class="hint">${design.acFeeder.sharedConduit ? "This AC-coupled circuit is in the same conduit as the Powerwall, so both use that conduit's fill and current-carrying count." : "This AC-coupled circuit is in its own conduit to the Gateway."} ${esc(design.acFit?.why || "")}</p></div>` : ""}
    <div class="run-block">
      <h2>${esc(titles.roof)}</h2>
      ${design.branch ? tiles(branchH, design.branch) : `<div class="callout warn">The string or branch was not sized. Enter a module Isc, or pick a microinverter that lists a branch limit.</div>`}
      ${design.branch?.companyMinimum ? `<div class="callout"><strong>Venture Home #10 copper minimum.</strong> Branch and string wires are never smaller than 10 AWG copper, even when a smaller wire would pass the code math. That is a company standard, not an NEC rule.${design.branch.kind === "branch" ? " Enphase branches use a 20 A 2-pole breaker, also a Venture Home standard." : ""}</div>` : ""}
    </div>
    ${design.acRoof ? `<div class="run-block"><h2>${esc(titles.acRoof)}</h2>${tiles(acRoofH, design.acRoof)}<p class="hint">Uses the same roof height, temperature, and length as the Powerwall roof run.</p></div>` : ""}
    <h3 class="section-title">Derating</h3>
    ${story(design.main, titles.feeder)}
    ${design.powerwall ? story(design.powerwall, pwTitle) : ""}
    ${design.acFeeder ? story(design.acFeeder, titles.acFeeder) : ""}
    ${design.branch ? story(design.branch, titles.roof) : ""}
    ${design.acRoof ? story(design.acRoof, titles.acRoof) : ""}
    <h3 class="section-title">Checks</h3>
    ${checks(design.main, titles.feeder)}
    ${design.powerwall ? checks(design.powerwall, pwTitle) : ""}
    ${design.acFeeder ? checks(design.acFeeder, titles.acFeeder) : ""}
    ${design.branch ? checks(design.branch, titles.roof) : ""}
    ${design.acRoof ? checks(design.acRoof, titles.acRoof) : ""}
    ${extras(design)}
    <h3 class="section-title">Where the numbers come from</h3>
    ${sources(design)}
    <footer class="site-foot">Venture Home · for designers, electricians, and the engineering team.</footer>`;
}

function resultTitles(design) {
  if (design.pw3System) {
    const solar = design.acFamily === "tsi";
    return {
      feeder: "Powerwall circuit: Powerwall 3 to Gateway",
      roof: "Roof run: array to Powerwall",
      acFeeder: solar ? "Feeder run: Solar Inverter to Gateway" : "Feeder run: combiner to Gateway",
      acRoof: solar ? "Roof run: array to Solar Inverter" : "Roof run: array to combiner",
    };
  }
  return {
    feeder: design.acCoupled ? "Feeder run: combiner to Gateway" : FEEDER_RESULT,
    roof: ROOF_RESULT,
    acFeeder: "",
    acRoof: "",
  };
}

function tiles(head, run) {
  const ocpdNote = run.ocpdNone
    ? "String direct to MPPT, 690.9(A)"
    : run.fixedOcpd ? "2-pole, Venture Home standard" : "Next standard size at or above 125%";
  return `<div class="trio">
    <article class="tile"><p class="kicker">Wire</p><p class="big">${esc(head.wire)}</p><p class="small">${esc(run.material === "al" ? "Aluminum" : "Copper")}</p></article>
    <article class="tile"><p class="kicker">OCPD</p><p class="big">${esc(head.ocpd)}</p><p class="small">${esc(ocpdNote)}</p></article>
    <article class="tile"><p class="kicker">Conduit</p><p class="big">${esc(emtTrade(run))}</p><p class="small">${esc(emtNote(run))}</p></article>
  </div>`;
}

function emtTrade(run) {
  if (!run?.conduit?.emt) return "—";
  return run.conduit.emt.ok ? `${run.conduit.emt.trade} in. EMT` : run.conduit.emt.label;
}

function emtNote(run) {
  const emt = run?.conduit?.emt;
  if (emt?.vhMinimum) return `VH minimum 1 in. EMT (fill calc would allow ${emt.fillTrade} in.)`;
  return "EMT, Chapter 9 fill";
}

function story(run, title) {
  const ccc = run.cccDetail || { fromCircuits: run.ccc.count, fromBattery: 0, fromOther: 0, fromNeutral: 0, total: run.ccc.count };
  const lines = [
    `Design temperature ${formatAmps(run.ambientC)}°C. Rooftop adder ${run.roof.adder}°C (${run.roof.cite}). Effective temperature ${formatAmps(run.effectiveAmbient)}°C, which is the ${run.ambient.band ? run.ambient.band.label : "out of range"} row.`,
    run.ambient.factor == null
      ? "No correction factor is published for that temperature on the 90°C column."
      : `Ambient factor on the 90°C column: ${run.ambient.factor} (${run.cite.ambient}). ${run.roof.reason}`,
    `Current-carrying conductors: ${ccc.fromCircuits || 0} from the circuits being sized, ${ccc.fromBattery || 0} from battery or Powerwall circuits, ${ccc.fromOther || 0} from other circuits${ccc.fromNeutral ? ", plus the neutral" : ""}. Total ${run.ccc.count}. Adjustment ${Math.round(run.ccc.factor * 100)}% for ${run.ccc.label} conductors (${run.cite.adjustment}).${run.nippleExempt ? " The run is 24 in. or less, so the bundling adjustment is not applied." : ""} The equipment ground is not counted.`,
  ];
  if (run.chosen) {
    lines.push(`${describeConductor(run.chosen.conductor, run.material)} starts at ${run.chosen.amp90} A in the 90°C column. After correction: ${run.chosen.amp90} × ${run.ambient.factor} × ${run.ccc.factor} = ${formatAmps(run.chosen.derated)} A.`);
    lines.push(run.ocpdNone
      ? `That ${formatAmps(run.chosen.derated)} A has to cover ${formatAmps(run.imax)} A. No overcurrent device is installed. The ${run.terminalC}°C terminal column is ${run.chosen.termAmp} A with no derating, and it has to cover ${formatAmps(run.required)} A (690.8(B)).`
      : `That ${formatAmps(run.chosen.derated)} A has to cover ${formatAmps(run.imax)} A, and the ${run.ocpd} A device has to protect it. The ${run.terminalC}°C terminal column is ${run.chosen.termAmp} A with no derating, and it has to cover ${formatAmps(run.required)} A (125%).`);
  }
  return `<h3 class="section-title">${esc(title)}</h3><ul class="breakdown">${lines.map((line) => `<li>${esc(line)}</li>`).join("")}</ul>`;
}

function checks(run, title) {
  if (!run.chosen) return "";
  const rows = [
    [run.chosen.check1, "Termination", `${run.terminalC}°C column ${run.chosen.termAmp} A is ${run.chosen.check1 ? "at least" : "below"} ${formatAmps(run.required)} A. ${run.cite.termination}, ${run.cite.conductorAmpacity}.`],
    [run.chosen.check2Load, "Along the run", `Derated ampacity ${formatAmps(run.chosen.derated)} A is ${run.chosen.check2Load ? "at least" : "below"} the ${formatAmps(run.imax)} A maximum current.`],
    [run.chosen.protection.ok, "Overcurrent device", run.chosen.protection.detail + (String(run.chosen.protection.rule).startsWith("240") ? ` (${run.chosen.protection.rule})` : "")],
  ];
  let bump = "";
  if (run.bumpedFor?.includes("company") && run.smallestCalc) {
    bump = `<div class="callout">The code math allowed ${esc(describeConductor(run.smallestCalc.conductor, "cu"))}. The result is raised to ${esc(describeConductor(run.chosen.conductor, "cu"))} by the Venture Home #10 copper minimum.</div>`;
  }
  if (run.bumpedFor?.includes("supply") && run.smallestCalc) {
    bump += `<div class="callout">Ampacity allowed ${esc(describeConductor(run.smallestCalc.conductor, run.material))}. ${esc(run.cite.supplyMin)} raises a supply-side connection to at least 6 AWG copper or 4 AWG aluminum.</div>`;
  }
  if (run.smallerFail && !run.smallerFail.passesCalc) {
    const why = !run.smallerFail.check1
      ? `fails the ${run.terminalC}°C check (${run.smallerFail.termAmp} A is less than ${formatAmps(run.required)} A)`
      : !run.smallerFail.check2Load
        ? `fails after derating (${formatAmps(run.smallerFail.derated)} A is less than ${formatAmps(run.imax)} A)`
        : `is not protected by the ${run.ocpd} A device`;
    bump += `<p class="hint">${esc(describeConductor(run.smallerFail.conductor, run.material))} ${esc(why)}.</p>`;
  }
  return `<h3 class="section-title">${esc(title)}</h3><div class="checks">${rows.map(([ok, name, text]) => `<div class="check"><div><strong>${esc(name)}</strong><div>${esc(text)}</div></div><span class="pill ${ok ? "pass" : "fail"}">${ok ? "PASS" : "FAIL"}</span></div>`).join("")}</div>${bump}`;
}

function extras(design) {
  const blocks = [];
  blocks.push(egcLine(design.main, "Feeder run"));
  if (design.branch) blocks.push(egcLine(design.branch, "Roof run"));
  blocks.push(conduitLine(design.main, "Feeder run"));
  if (design.branch) blocks.push(conduitLine(design.branch, "Roof run"));
  if (design.loadSide) {
    const ok = design.loadSide.passes;
    blocks.push(`<div class="check"><div><strong>120% rule, ${esc(design.main.cite.loadSide)}</strong><div>A ${esc(design.loadSide.bus)} A bus with a ${esc(design.loadSide.main)} A main allows a backfeed breaker up to ${esc(formatAmps(design.loadSide.allowedBreaker))} A. This run needs ${esc(design.main.ocpd)} A. The breaker has to sit at the opposite end from the main.</div></div><span class="pill ${ok ? "pass" : "fail"}">${ok ? "PASS" : "FAIL"}</span></div>`);
  }
  if (design.supply) blocks.push(`<div class="callout info"><strong>Supply-side connection.</strong>${esc(design.supply.length)}</div>`);
  if (design.branch?.fuseNote) blocks.push(`<p class="hint">${esc(design.branch.fuseNote)}</p>`);
  if (design.branch?.layout) {
    const layout = design.branch.layout;
    blocks.push(`<p class="hint">${esc(layout.total)} micros split into ${esc(layout.branches)} roof-run branches. The fullest branch has ${esc(layout.fullest)}. ${esc(design.branch.inConduit)} of those share the conduit from the roof down to the combiner. Data sheet maximum is ${esc(design.branch.maxPer)} per 20 A branch.</p>`);
  }
  const vd = [design.main.voltageDrop, design.branch?.voltageDrop].filter(Boolean);
  if (vd.length) {
    blocks.push(`<h3 class="section-title">Voltage drop</h3><ul class="breakdown">${vd.map((drop) => `<li>${esc(drop.percent)}% (${esc(drop.volts)} V) on a ${esc(drop.lengthFt)} ft one-way run at ${esc(drop.voltage)} V. This is informational. Many designers try to stay near 3% on the branch.</li>`).join("")}</ul>`);
  }
  if (design.inverter?.module || design.inverter?.pv) {
    blocks.push(`<h3 class="section-title">Module and inverter limits</h3>${moduleGuide(design.inverter)}`);
  }
  const flags = design.flags.filter((flag) => flag.level !== "info" || /not match|not entered|does not list|county|NYC|Expansion/i.test(flag.text));
  if (flags.length) {
    blocks.push(`<h3 class="section-title">Source notes</h3>${flags.map((flag) => `<div class="callout ${flag.level === "warn" ? "warn" : "info"}">${esc(flag.text)}</div>`).join("")}`);
  }
  return blocks.join("");
}

function egcLine(run, label) {
  if (!run.egc) return "";
  const up = run.egc.proportional ? " It was increased with the ungrounded conductors." : "";
  const basis = run.ocpdNone
    ? `the ${esc(run.codeOcpd)} A current from 690.8(B), because no device is installed`
    : `the ${esc(run.ocpd)} A device`;
  return `<p><strong>${esc(label)} equipment ground:</strong> ${esc(run.egc.label)}, from ${esc(run.cite.egcTable)}, based on ${basis}.${esc(up)} It does not count as a current-carrying conductor.</p>`;
}

function conduitLine(run, label) {
  if (!run.conduit) return "";
  const other = state.conduit !== "emt" ? run.conduit.types[state.conduit] : null;
  const fill = `${run.conduit.wireCount} wires, ${formatAmps(run.conduit.totalArea)} in², at ${Math.round(run.conduit.percent * 100)}% fill (${run.cite.fill}).`;
  const alt = other ? ` ${other.label} is the other conduit you picked.` : "";
  const extra = (run.cccDetail?.batteryCircuits || 0) + (run.cccDetail?.otherCircuits || 0);
  const extraNote = extra
    ? " Other circuits in that conduit are included in the derating. Their wire size is not in this fill number."
    : "";
  return `<p><strong>${esc(label)} fill:</strong> ${esc(fill)}${esc(alt)} One equipment ground is counted for the pipe.${esc(extraNote)}</p>`;
}

function sources(design) {
  const rows = [];
  const inv = design.inverter;
  const rating = design.rating;
    rows.push([inv.name, `${formatNameplate(rating.amps)} A`, `${inv.doc}, ${inv.docDate}`]);
  if (design.battery) rows.push([design.battery.name, `${formatNameplate(design.batteryRating.amps)} A`, `${design.battery.doc}, ${design.battery.docDate}`]);
  rows.push(["Continuous current on this run", `${formatAmps(design.main.imax)} A`, `${design.main.cite.maxCurrent} / ${design.main.cite.interconnected}`]);
  rows.push(["125% for terminals and the device", `${formatAmps(design.main.required)} A`, design.main.cite.conductorAmpacity]);
  rows.push(["Overcurrent device", `${design.main.ocpd} A`, design.main.cite.ocpdRatings]);
  return `<table><thead><tr><th>Item</th><th>Value</th><th>Source</th></tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

function summaryText(design) {
  const main = headline(design.main);
  const branch = design.branch ? headline(design.branch) : null;
  const titles = resultTitles(design);
  const lines = [
    "Venture Home wire sizing",
    `${titles.feeder}: ${main.wire}, ${main.ocpd} OCPD, ${emtTrade(design.main)}`,
  ];
  if (design.pw3System) lines.push(`${design.units} Powerwall 3 unit(s). ${design.expansionCount} expansion kit(s), 0 A each. ${design.fit?.why || ""}`);
  if (design.powerwall) {
    const pw = headline(design.powerwall);
    lines.push(`Powerwall circuit: Powerwall 3 to Gateway: ${pw.wire}, ${pw.ocpd} OCPD, ${emtTrade(design.powerwall)}`);
  }
  if (design.acFeeder) {
    const ac = headline(design.acFeeder);
    lines.push(`${titles.acFeeder}: ${ac.wire}, ${ac.ocpd} OCPD, ${emtTrade(design.acFeeder)}`);
  }
  if (branch) lines.push(`${titles.roof}: ${branch.wire}, ${branch.ocpd} OCPD, ${emtTrade(design.branch)}`);
  if (design.acRoof) {
    const acRoof = headline(design.acRoof);
    lines.push(`${titles.acRoof}: ${acRoof.wire}, ${acRoof.ocpd} OCPD, ${emtTrade(design.acRoof)}`);
  }
  lines.push(`Current ${formatAmps(design.main.imax)} A × 1.25 = ${formatAmps(design.main.required)} A.`);
  lines.push(`Ambient ${formatAmps(design.main.ambientC)}°C, rooftop adder ${design.main.roof.adder}°C, factor ${design.main.ambient.factor}, ${design.main.ccc.count} current-carrying conductors at ${Math.round(design.main.ccc.factor * 100)}%.`);
  return lines.join("\n");
}

function readNumbers() {
  const map = {
    inverterCount: (v) => {
      const next = clampInt(v, 1, 500);
      if (next !== state.inverterCount) state.fitTouched = true;
      state.inverterCount = next;
      state.fitTouched = true;
    },
    panelCount: (v) => {
      const next = clampInt(v, 1, 500);
      if (next !== state.panelCount) {
        state.fitTouched = false;
        state.stringsTouched = false;
      }
      state.panelCount = next;
    },
    expansionCount: (v) => { state.expansionCount = clampInt(v, 0, 20); },
    acPanelCount: (v) => {
      const next = clampInt(v, 1, 500);
      if (next !== state.acPanelCount) state.acFitTouched = false;
      state.acPanelCount = next;
    },
    acCount: (v) => {
      state.acCount = clampInt(v, 1, 500);
      state.acFitTouched = true;
    },
    acInFeeder: (v) => { state.acCircuitsInFeeder = clampInt(v, 0, 20); },
    microsPerBranch: (v) => { state.microsPerBranch = clampInt(v, 1, 40); },
    branchesInConduit: (v) => { state.branchesInConduit = clampInt(v, 1, 80); },
    stringsParallel: (v) => { state.stringsParallel = clampInt(v, 1, 8); },
    stringsInConduit: (v) => {
      state.stringsInConduit = clampInt(v, 1, 24);
      state.stringsTouched = true;
    },
    batteryCount: (v) => { state.batteryCount = clampInt(v, 1, 20); },
    bus: (v) => { state.bus = clampInt(v, 1, 4000); },
    mainBreaker: (v) => { state.mainBreaker = clampInt(v, 1, 4000); },
    mainBattery: (v) => { state.batteryCircuitsMain = clampInt(v, 0, 20); },
    mainOther: (v) => { state.otherCircuitsMain = clampInt(v, 0, 20); },
    branchBattery: (v) => { state.batteryCircuitsBranch = clampInt(v, 0, 20); },
    branchOther: (v) => { state.otherCircuitsBranch = clampInt(v, 0, 20); },
  };
  for (const [id, apply] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (el) apply(el.value);
  }
  const ambient = document.getElementById("ambientC");
  if (ambient && ambient.value !== "") {
    state.ambientC = Number(ambient.value);
    state.ambientTouched = true;
  }
  readOptionalNumber("moduleIsc", "moduleIsc", () => { state.fitTouched = false; state.stringsTouched = false; });
  readOptionalNumber("moduleWatts", "moduleWatts", () => { state.fitTouched = false; state.stringsTouched = false; });
  readOptionalNumber("moduleVoc", "moduleVoc", () => { state.fitTouched = false; state.stringsTouched = false; });
  readOptionalNumber("moduleVmp", "moduleVmp", () => { state.fitTouched = false; state.stringsTouched = false; });
  readOptionalNumber("moduleImp", "moduleImp", () => { state.fitTouched = false; });
  readOptionalNumber("moduleVocCoeff", "moduleVocCoeff", () => { state.fitTouched = false; state.stringsTouched = false; });
  readOptionalNumber("acModuleWatts", "acModuleWatts", () => { state.acFitTouched = false; });
  readOptionalNumber("acModuleVoc", "acModuleVoc", () => { state.acFitTouched = false; });
  readOptionalNumber("acModuleIsc", "acModuleIsc", () => { state.acFitTouched = false; });
  readOptionalNumber("acModuleVmp", "acModuleVmp", () => { state.acFitTouched = false; });
  readOptionalNumber("acModuleImp", "acModuleImp", () => { state.acFitTouched = false; });
  readOptionalNumber("acModuleVocCoeff", "acModuleVocCoeff", () => { state.acFitTouched = false; });
  const attic = document.getElementById("branchAtticC");
  if (attic && attic.value !== "") {
    state.branchAtticC = Number(attic.value);
    state.branchAtticTouched = true;
  }
  const length = document.getElementById("lengthFt");
  if (length) state.lengthFt = length.value === "" ? null : Number(length.value);
  const branchLength = document.getElementById("branchLengthFt");
  if (branchLength) state.branchLengthFt = branchLength.value === "" ? null : Number(branchLength.value);
  const volts = document.getElementById("stringVoltage");
  if (volts) state.stringVoltage = volts.value === "" ? null : Number(volts.value);
}

function readOptionalNumber(id, key, onChange) {
  const el = document.getElementById(id);
  if (!el) return;
  const next = el.value === "" ? null : Number(el.value);
  if (next !== state[key] && onChange) onChange();
  state[key] = next;
}

function clampInt(value, min, max) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function pick(id) {
  const step = stepId;
  if (step === "system") {
    state.system = id;
    if (inverterById(state.inverterId)?.family !== id) state.inverterId = null;
  } else if (step === "inverter" && (id === "240" || id === "208")) {
    state.voltage = Number(id);
    if (inverterById(state.inverterId) && !invertersFor(state.system, state.voltage).some((item) => item.id === state.inverterId)) {
      state.inverterId = null;
    }
  } else if (step === "inverter") {
    state.inverterId = id;
    const inv = inverterById(id);
    state.outputId = inv.outputs ? (inv.id === "tsi" ? "7.6" : "48") : null;
    if (inv.voltage === 208) state.voltage = 208;
    state.microsPerBranch = null;
    state.branchesInConduit = null;
    state.expansionCount = 0;
    state.acCouple = null;
    if (!state.moduleId) applyModule(state, moduleById("qcells-qtron-435"));
    const fit = recommend(state);
    if (fit) state.inverterCount = Math.max(1, fit.minimum);
  } else if (step === "output") {
    state.outputId = id;
    if (inverterById(state.inverterId)?.id === "tsi") state.fitTouched = false;
  } else if (step === "moduleBrand" || step === "acModuleBrand") {
    const ac = step === "acModuleBrand";
    if (id === "custom") {
      if (ac) {
        state.acModuleBrand = "custom";
        state.acModuleCustom = true;
        state.acModuleId = "custom";
      } else {
        state.moduleBrand = "custom";
        state.moduleCustom = true;
        state.moduleId = "custom";
      }
    } else {
      applyModule(state, defaultModuleForBrand(id), ac);
    }
  } else if (step === "moduleModel" || step === "acModuleModel") {
    const ac = step === "acModuleModel";
    if (id === "edit-module") {
      if (ac) state.acModuleCustom = true;
      else state.moduleCustom = true;
    } else {
      applyModule(state, moduleById(id), ac);
    }
  } else if (step === "acCouple") {
    state.acCouple = id === "yes";
    if (!state.acCouple) {
      state.acFamily = null;
      state.acInverterId = null;
      state.acCount = 0;
      state.acCircuitsInFeeder = 0;
    }
  } else if (step === "acType") {
    state.acFamily = id;
    state.acFitTouched = false;
    state.acInverterId = id === "tsi" ? "tsi" : null;
    if (id === "tsi") state.acOutputId = state.acOutputId || "7.6";
    if (!state.acModuleId) applyModule(state, moduleById("qcells-qtron-435"), true);
  } else if (step === "acModel") {
    state.acInverterId = id;
    const fit = recommendAc(state);
    if (fit) state.acCount = Math.max(1, fit.minimum);
  } else if (step === "acOutput") {
    state.acOutputId = id;
    state.acFitTouched = false;
  } else if (step === "battery") {
    state.wantsBattery = id === "yes";
    if (!state.wantsBattery) {
      state.batteryId = null;
      state.batteryCount = 0;
      state.circuit = "pv";
      state.batteryCircuitsMain = 0;
      state.batteryCircuitsBranch = 0;
    } else if (!state.batteryCount) state.batteryCount = 1;
  } else if (step === "batteryModel") {
    state.batteryId = id;
    if (id === "pw3ac" || id === "pw3bat") state.batteryOutputId = state.batteryOutputId || "48";
  } else if (step === "batteryOutput") {
    state.batteryOutputId = id;
  } else if (step === "territory") {
    state.stateId = id;
    const place = territoryById(id);
    if (!state.editionTouched) state.edition = place.edition;
    if (!state.ambientTouched) state.ambientC = place.ambientC;
    const fit = recommend(state);
    if (fit && !state.fitTouched) state.inverterCount = Math.max(1, fit.minimum);
  } else if (step === "edition") {
    state.edition = Number(id);
    state.editionTouched = true;
  } else if (step === "circuit") state.circuit = id;
  else if (step === "interconnect") state.interconnection = id;
  else if (step === "material") state.material = id;
  else if (step === "terminal") state.terminal = Number(id);
  else if (step === "insulation") state.insulation = id;
  else if (step === "conduit") state.conduit = id;
  else if (step === "roofMain") applyRoof(step, id);
  else if (step === "roofBranch") {
    state.branchRoute = id;
    if (id === "attic") {
      state.branchOnRoof = false;
      if (!state.branchAtticTouched) state.branchAtticC = Number(state.ambientC) + ATTIC_RISE_C;
    } else {
      state.branchOnRoof = true;
      state.branchRaised = false;
      state.branchRoofIn = 0.5;
    }
  } else if (step === "roofHeight") {
    state.branchRoute = "surface";
    state.branchOnRoof = true;
    state.branchRaised = id === "yes";
    state.branchRoofIn = state.branchRaised ? 2 : 0.5;
  }
  render();
}

function applyRoof(step, id) {
  const onKey = step === "roofMain" ? "mainOnRoof" : "branchOnRoof";
  const distKey = step === "roofMain" ? "mainRoofIn" : "branchRoofIn";
  if (id === "off") {
    state[onKey] = false;
    return;
  }
  state[onKey] = true;
  state[distKey] = Number(id.slice(2));
}

app.addEventListener("click", (event) => {
  const pickBtn = event.target.closest("[data-pick]");
  if (pickBtn) {
    readNumbers();
    pick(pickBtn.dataset.pick);
    return;
  }
  const delta = event.target.closest("[data-delta]");
  if (delta) {
    const input = document.getElementById(delta.dataset.delta);
    const next = Number(input.value || 0) + Number(delta.dataset.dir);
    input.value = String(next);
    readNumbers();
    render();
    return;
  }
  const nav = event.target.closest("[data-nav]");
  if (!nav) return;
  readNumbers();
  if (nav.dataset.nav === "back") {
    const list = listNow();
    const index = list.findIndex((step) => step.id === stepId);
    if (index > 0) stepId = list[index - 1].id;
    render();
  } else if (nav.dataset.nav === "next") {
    const list = listNow();
    const index = list.findIndex((step) => step.id === stepId);
    if (!valid(list[index].id)) return;
    stepId = list[index + 1].id;
    render();
  } else if (nav.dataset.nav === "restart") {
    Object.assign(state, defaultState(), { editionTouched: false, ambientTouched: false });
    stepId = "system";
    render();
  }
});

app.addEventListener("input", (event) => {
  if (event.target.id) readNumbers();
  const next = app.querySelector(".next");
  if (next) next.disabled = !valid(stepId);
});

app.addEventListener("click", async (event) => {
  if (event.target.id !== "copy") return;
  readNumbers();
  const design = buildDesign(state);
  const text = summaryText(design);
  try {
    await navigator.clipboard.writeText(text);
    event.target.textContent = "Copied";
  } catch {
    event.target.textContent = "Copy failed";
  }
});

render();
