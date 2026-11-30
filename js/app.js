import { MODULE_NOTE, batteriesFor, inverterById, inverterRating, invertersFor } from "./data/devices.js";
import { ROOFTOP_2014 } from "./data/nec.js";
import { TERRITORIES, territoryById } from "./data/states.js";
import { describeConductor, formatAmps, splitBranches } from "./engine.js";
import { buildDesign, defaultState, headline } from "./job.js";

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
  const inv = inverterById(state.inverterId);
  const list = [
    { id: "system", title: "What system is this?" },
    { id: "inverter", title: "Which inverter?" },
  ];
  if (inv?.outputs) list.push({ id: "output", title: "Which output setting?" });
  list.push({
    id: "count",
    title: inv?.role === "micro" ? "How many microinverters?" : "How many of these inverters?",
  });
  if (inv?.family === "enphase" && inv?.role === "micro") {
    list.push({ id: "branches", title: "How are the branch circuits grouped?" });
  }
  if (inv?.family === "tesla") {
    list.push({ id: "isc", title: "What is the module short-circuit current?" });
    list.push({ id: "parallel", title: "How many strings are in parallel?" });
    list.push({ id: "stringsConduit", title: "How many strings share the conduit?" });
  }
  list.push({ id: "battery", title: "Are you adding batteries?" });
  if (state.wantsBattery) {
    list.push({ id: "batteryModel", title: "Which battery?" });
    list.push({ id: "batteryCount", title: "How many batteries?" });
    if (state.batteryId === "pw3bat") list.push({ id: "batteryOutput", title: "Which Powerwall output?" });
  }
  list.push(
    { id: "territory", title: "Where is the project?" },
    { id: "edition", title: "Which code edition should we use?" },
    { id: "circuit", title: "Which AC run is this?" },
    { id: "interconnect", title: "How does it land on the service?" },
  );
  if (state.interconnection === "load") list.push({ id: "panel", title: "What is the panel bus and main?" });
  list.push(
    { id: "material", title: "Copper or aluminum on the main run?" },
    { id: "terminal", title: "What are the breaker and lug terminals rated?" },
    { id: "insulation", title: "Which insulation?" },
    { id: "conduit", title: "What conduit will you pull?" },
    { id: "ambient", title: "What design temperature should we use?" },
    { id: "roofMain", title: "Is the main AC conduit on the roof?" },
    { id: "roofBranch", title: inv?.family === "tesla" ? "Are the DC string conduits on the roof?" : "Are the branch conduits on the roof?" },
    { id: "neutral", title: "Is there a neutral in the main conduit?" },
    { id: "shareMain", title: "What else shares the main conduit?" },
    { id: "shareBranch", title: "What else shares the branch or string conduit?" },
    { id: "length", title: "Want a voltage-drop check?" },
    { id: "results", title: "Results" },
  );
  return list;
}

function listNow() {
  const list = steps();
  if (!list.some((step) => step.id === stepId)) stepId = list[0].id;
  return list;
}

function valid(id) {
  const inv = inverterById(state.inverterId);
  switch (id) {
    case "system": return !!state.system;
    case "inverter": return !!inv && inv.family === state.system;
    case "output": return !!state.outputId;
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
    default: return true;
  }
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
        ? "Pick the output setting on the next screen."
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
    return { help: "The datasheet default for Powerwall 3 is 48 A. Lower settings are in the System Design Guide.", html: `<div class="choices">${cards}</div>` };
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
    const inConduit = state.branchesInConduit || layout.branches;
    const warn = per > max
      ? `<div class="callout warn"><strong>Over the data sheet limit.</strong>${esc(per)} units is more than the ${esc(max)} allowed on a 20 A branch at ${esc(rating.voltage)} V (${esc(inv.doc)}).</div>`
      : "";
    return {
      help: `Venture Home puts every Enphase branch on a 20 A 2-pole breaker, and the wire is at least 10 AWG copper. ${inv.name} allows ${max} per branch at ${rating.voltage} V. We split ${state.inverterCount} units into the fewest branches that stay at that count.`,
      html: `${warn}
        <div class="callout info"><strong>${esc(layout.branches)} branch circuits.</strong>
        Full branches carry ${esc(layout.fullest)} micros. ${layout.lastCount === layout.fullest ? "Every branch is full." : `The last branch carries ${esc(layout.lastCount)}.`}</div>
        ${stepper("microsPerBranch", per, "Micros on the fullest branch")}
        ${stepper("branchesInConduit", Math.min(inConduit, layout.branches), "Branch circuits in this one conduit")}
        <p class="hint">Each 240 V branch in the conduit counts as 2 current-carrying conductors. If each branch has its own conduit, set this to 1. The equipment ground is not counted.</p>`,
    };
  }
  if (id === "isc") {
    return {
      help: "Use Isc from the module data sheet. The inverter sheet does not list your module's Isc, so this number is required before the string can be sized.",
      html: `${pvLimits(inv)}<div class="field"><label for="moduleIsc">Module Isc (amps)</label><input id="moduleIsc" inputmode="decimal" value="${esc(state.moduleIsc ?? "")}" placeholder="for example 13.2"></div>`,
    };
  }
  if (id === "parallel") {
    return {
      help: "Most MPPT inputs are one string. Enter how many strings are paralleled on the circuit you are sizing. That raises the current.",
      html: stepper("stringsParallel", state.stringsParallel, "Strings in parallel on this circuit"),
    };
  }
  if (id === "stringsConduit") {
    return {
      help: "Each string in the conduit is two current-carrying conductors. If the strings are paralleled on the roof and only one pair continues in the pipe, enter 1.",
      html: stepper("stringsInConduit", state.stringsInConduit, "String circuits in this conduit"),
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
      bat.amps ? `${formatNameplate(bat.amps)} A continuous` : "No AC output",
      state.batteryId === bat.id,
      `${bat.doc}`,
    )).join("");
    return { help: "Only models with a current in the attached data sheets are listed.", html: `<div class="choices">${cards}</div>` };
  }
  if (id === "batteryCount") {
    return { help: "Each battery adds its own continuous current, except an Expansion.", html: stepper("batteryCount", state.batteryCount || 1, "Number of batteries") };
  }
  if (id === "batteryOutput") {
    const pw = inverterById("pw3");
    const cards = pw.outputs.map((output) => choice(output.id, output.label, `${formatAmps(output.amps)} A`, state.batteryOutputId === output.id)).join("");
    return { help: "This is the AC output of a Powerwall used as a battery next to a Solar Inverter.", html: `<div class="choices">${cards}</div>` };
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
  if (id === "circuit") {
    return {
      help: "Size the conductors for the run you are actually pulling. Branch and string wires are sized either way.",
      html: `<div class="choices">
        ${choice("pv", "Inverter output", "Combiner or inverter to the disconnect and the point of connection", state.circuit === "pv")}
        ${choice("battery", "Battery output only", "Battery to the disconnect. Inverter current is not included.", state.circuit === "battery")}
        ${choice("combined", "Inverter and battery together", "One run that carries both outputs", state.circuit === "combined")}
      </div>`,
    };
  }
  if (id === "interconnect") {
    return {
      help: "Supply-side is a tap ahead of the main breaker. Load-side is a breaker in a panel.",
      html: `<div class="choices">
        ${choice("supply", "Supply-side connection", "Minimum wire size and an in-building length note, by code edition", state.interconnection === "supply")}
        ${choice("load", "Load-side breaker", "We will check the 120% rule against the bus and main you enter", state.interconnection === "load")}
      </div>`,
    };
  }
  if (id === "panel") {
    return {
      help: "The 120% rule is 125% of the inverter current plus the main breaker, not more than 120% of the bus. The backfeed breaker sits at the opposite end from the main.",
      html: `${stepper("bus", state.bus, "Bus rating (amps)")}${stepper("mainBreaker", state.mainBreaker, "Main breaker (amps)")}`,
    };
  }
  if (id === "material") {
    return {
      help: "Branch and string wires stay copper. This choice is only the main AC run.",
      html: `<div class="choices">${choice("cu", "Copper", "Typical for residential solar", state.material === "cu")}
        ${choice("al", "Aluminum", "Allowed where the lugs are rated for it", state.material === "al")}</div>`,
    };
  }
  if (id === "terminal") {
    return {
      help: "Most modern breakers are marked 75°C. Use 60°C only when the equipment is not marked 75°C.",
      html: `<div class="choices">${choice("75", "75°C terminals", "Termination check uses the 75°C column, with no derating", state.terminal === 75)}
        ${choice("60", "60°C terminals", "Termination check uses the 60°C column", state.terminal === 60)}</div>`,
    };
  }
  if (id === "insulation") {
    return {
      help: "Both start in the 90°C column. XHHW-2 does not take the rooftop temperature adder.",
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
      help: "The results always lead with the EMT size. Another conduit is optional.",
      html: `<div class="choices">${choice("emt", "EMT", "Venture Home default. This is the size on the results headline.", state.conduit === "emt")}</div>
        <details class="advanced" ${state.conduit !== "emt" ? "open" : ""}><summary>Other conduit types</summary><div class="choices">${advanced}</div></details>`,
    };
  }
  if (id === "ambient") {
    const place = territoryById(state.stateId);
    return {
      help: `Starting point is the rounded ASHRAE 2% cooling temperature for ${place ? place.station : "this region"} (${place ? place.ambientC : 33}°C). Use the site design temperature if you have it. Derating is applied on every run.`,
      html: `<div class="field"><label for="ambientC">Design temperature (°C)</label><input id="ambientC" inputmode="decimal" value="${esc(state.ambientC)}"></div>
        <p class="hint">This temperature is corrected with the ambient table, then the rooftop adder is stacked on top before the factor is chosen.</p>`,
    };
  }
  if (id === "roofMain" || id === "roofBranch") {
    const on = id === "roofMain" ? state.mainOnRoof : state.branchOnRoof;
    const dist = id === "roofMain" ? state.mainRoofIn : state.branchRoofIn;
    return { help: roofHelp(state.edition), html: roofChoices(on, dist, state.edition) };
  }
  if (id === "neutral") {
    return {
      help: "A neutral counts toward conduit fill if you pull it. It counts as a current-carrying conductor only if it carries current. The equipment ground never counts as current-carrying.",
      html: `<div class="choices">
        ${choice("none", "No neutral", "Two hots only. Typical Enphase combiner output and Tesla Solar Inverter output.", state.neutral === "none")}
        ${choice("pulled", "Neutral is pulled, but carries no current", "It is in the pipe for fill, and it is not in the derating count.", state.neutral === "pulled")}
        ${choice("carries", "Neutral carries current", "Adds one current-carrying conductor.", state.neutral === "carries")}
      </div>`,
    };
  }
  if (id === "shareMain" || id === "shareBranch") {
    const battery = id === "shareMain" ? state.batteryCircuitsMain : state.batteryCircuitsBranch;
    const other = id === "shareMain" ? state.otherCircuitsMain : state.otherCircuitsBranch;
    const which = id === "shareMain" ? "main" : "branch";
    return {
      help: "Every extra 240 V circuit in this pipe adds 2 current-carrying conductors. Leave these at 0 if nothing else is in the conduit. Do not count a circuit that is already the run you are sizing.",
      html: `${stepper(which + "Battery", battery, "Battery or Powerwall circuits in this conduit")}
        ${stepper(which + "Other", other, "Any other circuits in this conduit")}`,
    };
  }
  if (id === "length") {
    return {
      help: "Leave these blank to skip voltage drop. A one-way length is enough. We use the operating current, not the 125% figure. For a DC string, also enter the string voltage or the drop is skipped.",
      html: `<div class="field"><label for="lengthFt">Main run, one-way feet</label><input id="lengthFt" inputmode="decimal" placeholder="optional" value="${esc(state.lengthFt ?? "")}"></div>
        <div class="field"><label for="branchLengthFt">Branch or string, one-way feet</label><input id="branchLengthFt" inputmode="decimal" placeholder="optional" value="${esc(state.branchLengthFt ?? "")}"></div>
        ${inv?.family === "tesla" ? `<div class="field"><label for="stringVoltage">String operating voltage</label><input id="stringVoltage" inputmode="decimal" placeholder="optional" value="${esc(state.stringVoltage ?? "")}"></div>` : ""}`,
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

function render() {
  const list = listNow();
  const index = Math.max(0, list.findIndex((step) => step.id === stepId));
  const step = list[index];
  const view = bodyFor(step.id);
  const last = index === list.length - 1;
  app.innerHTML = `
    <div class="progress-wrap">
      <div class="progress-meta"><span>Step ${index + 1} of ${list.length}</span><span>${esc(step.id === "results" ? "Done" : "Wire sizing")}</span></div>
      <div class="bar"><span style="width:${Math.round(((index + 1) / list.length) * 100)}%"></span></div>
    </div>
    <section class="panel">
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
  const branchTitle = design.branch?.kind === "string" ? "PV strings" : "Branch circuits";
  return `
    <div class="actions no-print">
      <button type="button" id="copy">Copy summary</button>
      <button type="button" id="print" onclick="window.print()">Print</button>
    </div>
    ${design.warnings.map((w) => `<div class="callout warn"><strong>Check this.</strong>${esc(w)}</div>`).join("")}
    <div class="run-block">
      <h2>Main AC run</h2>
      ${tiles(mainH, design.main)}
    </div>
    <div class="run-block">
      <h2>${esc(branchTitle)}</h2>
      ${design.branch ? tiles(branchH, design.branch) : `<div class="callout warn">The string or branch was not sized. Enter a module Isc, or pick a microinverter that lists a branch limit.</div>`}
      ${design.branch?.companyMinimum ? `<div class="callout"><strong>Venture Home #10 copper minimum.</strong> Branch and string wires are never smaller than 10 AWG copper, even when a smaller wire would pass the code math. That is a company standard, not an NEC rule.${design.branch.kind === "branch" ? " Enphase branches use a 20 A 2-pole breaker, also a Venture Home standard." : ""}</div>` : ""}
    </div>
    <h3 class="section-title">Derating</h3>
    ${story(design.main, "Main AC run")}
    ${design.branch ? story(design.branch, branchTitle) : ""}
    <h3 class="section-title">Checks</h3>
    ${checks(design.main, "Main AC run")}
    ${design.branch ? checks(design.branch, branchTitle) : ""}
    ${extras(design)}
    <h3 class="section-title">Where the numbers come from</h3>
    ${sources(design)}
    <div class="disclaimer"><strong>Design aid only.</strong> Verify this result with the authority having jurisdiction and the plan set. This tool does not replace the National Electrical Code, the manufacturer instructions, or the engineered drawings.</div>
    <footer class="site-foot">Venture Home · for designers, electricians, and the engineering team.</footer>`;
}

function tiles(head, run) {
  const ocpdNote = run.fixedOcpd ? "2-pole, Venture Home standard" : "Next standard size at or above 125%";
  return `<div class="trio">
    <article class="tile"><p class="kicker">Wire</p><p class="big">${esc(head.wire)}</p><p class="small">${esc(run.material === "al" ? "Aluminum" : "Copper")}</p></article>
    <article class="tile"><p class="kicker">OCPD</p><p class="big">${esc(head.ocpd)}</p><p class="small">${esc(ocpdNote)}</p></article>
    <article class="tile"><p class="kicker">Conduit</p><p class="big">${esc(emtTrade(run))}</p><p class="small">EMT, Chapter 9 fill</p></article>
  </div>`;
}

function emtTrade(run) {
  if (!run?.conduit?.emt) return "—";
  return run.conduit.emt.ok ? `${run.conduit.emt.trade} in. EMT` : run.conduit.emt.label;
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
    lines.push(`That ${formatAmps(run.chosen.derated)} A has to cover ${formatAmps(run.imax)} A, and the ${run.ocpd} A device has to protect it. The ${run.terminalC}°C terminal column is ${run.chosen.termAmp} A with no derating, and it has to cover ${formatAmps(run.required)} A (125%).`);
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
  blocks.push(egcLine(design.main, "Main"));
  if (design.branch) blocks.push(egcLine(design.branch, design.branch.kind === "string" ? "String" : "Branch"));
  blocks.push(conduitLine(design.main, "Main"));
  if (design.branch) blocks.push(conduitLine(design.branch, design.branch.kind === "string" ? "String" : "Branch"));
  if (design.loadSide) {
    const ok = design.loadSide.passes;
    blocks.push(`<div class="check"><div><strong>120% rule, ${esc(design.main.cite.loadSide)}</strong><div>A ${esc(design.loadSide.bus)} A bus with a ${esc(design.loadSide.main)} A main allows a backfeed breaker up to ${esc(formatAmps(design.loadSide.allowedBreaker))} A. This run needs ${esc(design.main.ocpd)} A. The breaker has to sit at the opposite end from the main.</div></div><span class="pill ${ok ? "pass" : "fail"}">${ok ? "PASS" : "FAIL"}</span></div>`);
  }
  if (design.supply) blocks.push(`<div class="callout info"><strong>Supply-side connection.</strong>${esc(design.supply.length)}</div>`);
  if (design.branch?.fuseNote) blocks.push(`<p class="hint">${esc(design.branch.fuseNote)}</p>`);
  if (design.branch?.layout) {
    const layout = design.branch.layout;
    blocks.push(`<p class="hint">${esc(layout.total)} micros split into ${esc(layout.branches)} branches. The fullest branch has ${esc(layout.fullest)}. ${esc(design.branch.inConduit)} of those branches are in the conduit that was sized. Data sheet maximum is ${esc(design.branch.maxPer)} per 20 A branch.</p>`);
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
  return `<p><strong>${esc(label)} equipment ground:</strong> ${esc(run.egc.label)}, from ${esc(run.cite.egcTable)}, based on the ${esc(run.ocpd)} A device.${esc(up)} It does not count as a current-carrying conductor.</p>`;
}

function conduitLine(run, label) {
  if (!run.conduit) return "";
  const other = state.conduit !== "emt" ? run.conduit.types[state.conduit] : null;
  const fill = `${run.conduit.wireCount} wires, ${formatAmps(run.conduit.totalArea)} in², at ${Math.round(run.conduit.percent * 100)}% fill (${run.cite.fill}).`;
  const alt = other ? ` ${other.label} is the other conduit you picked.` : "";
  const extra = (run.cccDetail?.batteryCircuits || 0) + (run.cccDetail?.otherCircuits || 0);
  const extraNote = extra
    ? " Other circuits in this pipe are included in the derating. Their wire size is not in this fill number."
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
  const lines = [
    "Venture Home wire sizing",
    `Main AC run: ${main.wire}, ${main.ocpd} OCPD, ${emtTrade(design.main)}`,
  ];
  if (branch) lines.push(`${design.branch.kind === "string" ? "PV string" : "Branch"}: ${branch.wire}, ${branch.ocpd} OCPD, ${emtTrade(design.branch)}`);
  lines.push(`Current ${formatAmps(design.main.imax)} A × 1.25 = ${formatAmps(design.main.required)} A.`);
  lines.push(`Ambient ${formatAmps(design.main.ambientC)}°C, rooftop adder ${design.main.roof.adder}°C, factor ${design.main.ambient.factor}, ${design.main.ccc.count} current-carrying conductors at ${Math.round(design.main.ccc.factor * 100)}%.`);
  lines.push("Design aid only. Verify with the AHJ and the plan set.");
  return lines.join("\n");
}

function readNumbers() {
  const map = {
    inverterCount: (v) => { state.inverterCount = clampInt(v, 1, 500); },
    microsPerBranch: (v) => { state.microsPerBranch = clampInt(v, 1, 40); },
    branchesInConduit: (v) => { state.branchesInConduit = clampInt(v, 1, 80); },
    stringsParallel: (v) => { state.stringsParallel = clampInt(v, 1, 8); },
    stringsInConduit: (v) => { state.stringsInConduit = clampInt(v, 1, 24); },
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
  const isc = document.getElementById("moduleIsc");
  if (isc) state.moduleIsc = isc.value === "" ? null : Number(isc.value);
  const length = document.getElementById("lengthFt");
  if (length) state.lengthFt = length.value === "" ? null : Number(length.value);
  const branchLength = document.getElementById("branchLengthFt");
  if (branchLength) state.branchLengthFt = branchLength.value === "" ? null : Number(branchLength.value);
  const volts = document.getElementById("stringVoltage");
  if (volts) state.stringVoltage = volts.value === "" ? null : Number(volts.value);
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
  } else if (step === "output") {
    state.outputId = id;
  } else if (step === "battery") {
    state.wantsBattery = id === "yes";
    if (!state.wantsBattery) {
      state.batteryId = null;
      state.batteryCount = 0;
    } else if (!state.batteryCount) state.batteryCount = 1;
  } else if (step === "batteryModel") {
    state.batteryId = id;
  } else if (step === "batteryOutput") {
    state.batteryOutputId = id;
  } else if (step === "territory") {
    state.stateId = id;
    const place = territoryById(id);
    if (!state.editionTouched) state.edition = place.edition;
    if (!state.ambientTouched) state.ambientC = place.ambientC;
  } else if (step === "edition") {
    state.edition = Number(id);
    state.editionTouched = true;
  } else if (step === "circuit") state.circuit = id;
  else if (step === "interconnect") state.interconnection = id;
  else if (step === "material") state.material = id;
  else if (step === "terminal") state.terminal = Number(id);
  else if (step === "insulation") state.insulation = id;
  else if (step === "conduit") state.conduit = id;
  else if (step === "neutral") state.neutral = id;
  else if (step === "roofMain" || step === "roofBranch") applyRoof(step, id);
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
