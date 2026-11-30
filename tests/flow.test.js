import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fallbackStep, neighborStep, normalizeWizard, stepIds, wizardSteps } from "../js/flow.js";
import { buildDesign, defaultState } from "../js/job.js";
import { belowMinimum, coldVoc, enphaseFit, pw3Fit, recommend, tsiFit } from "../js/layout.js";
import { inverterById } from "../js/data/devices.js";
import { applyModule, defaultModuleForBrand, moduleById, pairingWarnings } from "../js/data/modules.js";

function enphase(extra = {}) {
  return {
    ...defaultState(),
    system: "enphase",
    inverterId: "iq8hc",
    inverterCount: 10,
    ...extra,
  };
}

describe("wizard steps follow the answers", () => {
  it("skips the AC-run question when there are no batteries and defaults to inverter output", () => {
    const state = enphase({ wantsBattery: false, batteryCount: 0, circuit: "combined" });
    normalizeWizard(state);
    const ids = stepIds(state);
    assert.equal(ids.includes("circuit"), false);
    assert.equal(ids.includes("batteryModel"), false);
    assert.equal(ids.includes("batteryCount"), false);
    assert.equal(ids.includes("batteryOutput"), false);
    assert.equal(state.circuit, "pv");
    assert.equal(state.batteryCircuitsMain, 0);
    assert.equal(state.batteryCircuitsBranch, 0);
    assert.equal(neighborStep(state, "battery", 1), "interconnect");
    assert.equal(neighborStep(state, "interconnect", -1), "battery");
    assert.equal(ids.includes("shareMain"), false);
    assert.equal(ids.includes("neutral"), false);
    assert.equal(neighborStep(state, "roofMain", 1), "length");
  });

  it("also skips the AC-run question when the battery count is 0", () => {
    const state = enphase({ wantsBattery: true, batteryCount: 0, batteryId: "iq5p", circuit: "battery" });
    normalizeWizard(state);
    assert.equal(stepIds(state).includes("circuit"), false);
    assert.equal(state.circuit, "pv");
  });

  it("keeps the AC-run question, and Back returns to it, when batteries are selected", () => {
    const state = enphase({ wantsBattery: true, batteryCount: 2, batteryId: "iq5p" });
    const ids = stepIds(state);
    assert.equal(ids.includes("circuit"), true);
    assert.equal(ids.includes("batteryOutput"), false);
    assert.equal(neighborStep(state, "batteryCount", 1), "circuit");
    assert.equal(neighborStep(state, "circuit", 1), "interconnect");
    assert.equal(neighborStep(state, "interconnect", -1), "circuit");
  });

  it("asks for a Powerwall output only when the battery is a Powerwall 3", () => {
    const withPowerwall = enphase({
      system: "tesla",
      inverterId: "tsi",
      outputId: "7.6",
      wantsBattery: true,
      batteryCount: 1,
      batteryId: "pw3bat",
    });
    assert.equal(stepIds(withPowerwall).includes("batteryOutput"), true);
    assert.equal(stepIds(withPowerwall).includes("output"), true);
    assert.equal(stepIds(withPowerwall).includes("branches"), false);
    assert.equal(stepIds(withPowerwall).includes("isc"), false);
    assert.equal(stepIds(withPowerwall).includes("parallel"), true);

    const expansion = enphase({
      system: "tesla",
      inverterId: "pw3",
      outputId: "48",
      wantsBattery: true,
      batteryCount: 1,
      batteryId: "pw3exp",
      acCouple: false,
    });
    const expansionIds = stepIds(expansion);
    assert.equal(expansionIds.includes("count"), false);
    assert.equal(expansionIds.includes("battery"), false);
    assert.equal(expansionIds.includes("batteryOutput"), false);
    assert.equal(expansionIds.includes("circuit"), false);
    assert.equal(expansionIds.includes("output"), true);
    assert.equal(expansionIds.includes("acCouple"), true);
    assert.equal(expansionIds.includes("acModel"), false);
  });

  it("asks for the panel bus only on a load-side connection", () => {
    const load = enphase({ wantsBattery: false, interconnection: "load" });
    const supply = enphase({ wantsBattery: false, interconnection: "supply" });
    assert.equal(stepIds(load).includes("panel"), true);
    assert.equal(stepIds(supply).includes("panel"), false);
    assert.equal(neighborStep(supply, "interconnect", 1), "material");
  });

  it("lands Back on the previous remaining step when the AC-run screen is removed", () => {
    const state = enphase({ wantsBattery: false, batteryCount: 0 });
    assert.equal(fallbackStep(state, "circuit"), "battery");
  });

  it("finishes system setup, then the feeder, then branch circuits", () => {
    const state = enphase({ wantsBattery: false });
    const steps = wizardSteps(state);
    const ids = steps.map((item) => item.id);
    const sectionOf = (id) => steps.find((item) => item.id === id).section;
    assert.equal(sectionOf("edition"), "setup");
    assert.equal(sectionOf("interconnect"), "feeder");
    assert.equal(sectionOf("length"), "feeder");
    assert.equal(sectionOf("branches"), "branch");
    assert.equal(sectionOf("roofBranch"), "branch");
    assert.equal(sectionOf("branchesInConduit"), "branch");
    assert.equal(sectionOf("branchLength"), "branch");
    assert.equal(sectionOf("results"), "results");
    assert.ok(ids.indexOf("edition") < ids.indexOf("interconnect"));
    assert.ok(ids.indexOf("length") < ids.indexOf("branches"));
    assert.ok(ids.indexOf("roofMain") < ids.indexOf("roofBranch"));
    assert.ok(ids.indexOf("branches") < ids.indexOf("branchesInConduit"));
    assert.equal(ids.at(-1), "results");
    assert.equal(ids.includes("circuit"), false);
    assert.equal(ids.includes("isc"), false);
  });

  it("puts Tesla string questions in the branch section, after the feeder", () => {
    const state = enphase({
      system: "tesla",
      inverterId: "tsi",
      wantsBattery: false,
      moduleId: null,
      moduleCustom: true,
      moduleIsc: null,
    });
    const ids = stepIds(state);
    assert.ok(ids.indexOf("length") < ids.indexOf("isc"));
    assert.ok(ids.indexOf("isc") < ids.indexOf("parallel"));
    assert.ok(ids.indexOf("parallel") < ids.indexOf("roofBranch"));
    assert.ok(ids.indexOf("roofBranch") < ids.indexOf("stringsConduit"));
    assert.ok(ids.indexOf("stringsConduit") < ids.indexOf("shareBranch"));
    assert.ok(ids.indexOf("shareBranch") < ids.indexOf("branchLength"));
    assert.equal(ids.includes("branches"), false);
    assert.equal(wizardSteps(state).find((item) => item.id === "isc").sectionLabel, "Roof run");
    assert.equal(stepIds(state).includes("shareMain"), false);
    const vague = wizardSteps(state).filter((item) => /this conduit|main conduit/i.test(item.title));
    assert.deepEqual(vague.map((item) => item.id), []);
  });

  it("hides every battery step on Enphase and Tesla when no battery is selected", () => {
    const paths = [
      enphase({ wantsBattery: false, batteryCount: 0 }),
      enphase({ system: "tesla", inverterId: "tsi", outputId: "7.6", wantsBattery: false, batteryCount: 0 }),
    ];
    for (const state of paths) {
      const steps = wizardSteps(state);
      const after = steps.slice(steps.findIndex((item) => item.id === "battery") + 1);
      assert.equal(steps.some((item) => item.id === "shareMain"), false, state.inverterId);
      assert.equal(steps.some((item) => item.id === "circuit"), false, state.inverterId);
      assert.equal(steps.some((item) => ["batteryModel", "batteryCount", "batteryOutput"].includes(item.id)), false);
      assert.ok(after.every((item) => !/battery|powerwall/i.test(item.title)), state.inverterId);
      assert.ok(steps.every((item) => !/this conduit|main conduit/i.test(item.title)));
    }
  });

  it("keeps the feeder share step when a battery is selected, including Powerwall 3", () => {
    const enphaseBattery = enphase({ wantsBattery: true, batteryCount: 1, batteryId: "iq5p" });
    assert.equal(stepIds(enphaseBattery).includes("shareMain"), true);
    const teslaBattery = enphase({
      system: "tesla",
      inverterId: "tsi",
      outputId: "7.6",
      wantsBattery: true,
      batteryCount: 1,
      batteryId: "pw3bat",
    });
    const ids = stepIds(teslaBattery);
    assert.equal(ids.includes("shareMain"), true);
    assert.equal(ids.includes("batteryOutput"), true);
    assert.equal(ids.includes("circuit"), true);
    assert.ok(wizardSteps(teslaBattery).every((item) => !/this conduit|main conduit/i.test(item.title)));
    assert.equal(wizardSteps(enphaseBattery).find((item) => item.id === "shareMain").sectionLabel, "Feeder run");
  });

  it("offers an AC-coupled Powerwall 3 on Enphase and lands both runs in the Gateway", () => {
    const state = enphase({
      wantsBattery: true,
      batteryCount: 2,
      batteryId: "pw3ac",
      batteryOutputId: "48",
      batteryCircuitsMain: 1,
      edition: 2023,
      ambientC: 30,
      branchOnRoof: false,
      branchesInConduit: 1,
      neutral: "none",
      interconnection: "supply",
    });
    normalizeWizard(state);
    const ids = stepIds(state);
    assert.equal(ids.includes("gateway"), true);
    assert.equal(ids.includes("interconnect"), false);
    assert.equal(ids.includes("panel"), false);
    assert.equal(ids.includes("circuit"), false);
    assert.equal(ids.includes("batteryOutput"), true);
    assert.equal(state.interconnection, "gateway");
    assert.equal(state.circuit, "pv");
    assert.ok(ids.every((id) => !/supply/.test(id)));
    const design = buildDesign(state);
    assert.equal(design.acCoupled, true);
    assert.equal(design.main.imax, 16);
    assert.equal(design.powerwall.imax, 48);
    assert.equal(design.powerwall.units, 2);
    assert.equal(design.loadSide, null);
    assert.equal(design.supply, null);
    assert.equal(design.main.cccDetail.total, 6);
    assert.equal(design.main.cccDetail.fromNeutral, 1);
    assert.equal(design.powerwall.cccDetail.total, 6);
    assert.equal(design.powerwall.sharedConduit, true);
    assert.equal(design.powerwall.ocpd, 60);
    assert.equal(design.powerwall.conduit.emt.trade, "1");
    assert.ok(design.flags.some((flag) => flag.text.includes("frequency-shift")));
    const alone = buildDesign({ ...state, batteryCircuitsMain: 0 });
    assert.equal(alone.main.cccDetail.total, 3);
    assert.equal(alone.powerwall.cccDetail.total, 2);
    assert.equal(alone.powerwall.sharedConduit, false);
    assert.equal(design.branch.cccDetail.total, 2);
    assert.equal(design.branch.cccDetail.fromNeutral, 0);
  });

  it("asks for panels immediately after the inverter and derives the count", () => {
    const micro = enphase({ wantsBattery: false });
    const microIds = stepIds(micro);
    assert.equal(microIds[microIds.indexOf("inverter") + 1], "panels");
    assert.equal(microIds[microIds.indexOf("panels") + 1], "moduleBrand");
    assert.equal(microIds[microIds.indexOf("moduleBrand") + 1], "moduleModel");
    assert.equal(microIds.includes("count"), false);
    assert.equal(microIds.includes("fit"), true);

    const solar = enphase({ system: "tesla", inverterId: "tsi", outputId: "7.6", wantsBattery: false });
    const solarIds = stepIds(solar);
    assert.equal(solarIds[solarIds.indexOf("inverter") + 1], "panels");
    assert.equal(solarIds[solarIds.indexOf("panels") + 1], "moduleBrand");
    assert.equal(solarIds.includes("output"), true);
    assert.ok(solarIds.indexOf("moduleModel") < solarIds.indexOf("output"));
    assert.ok(solarIds.indexOf("edition") < solarIds.indexOf("fit"));
    assert.equal(solarIds.includes("count"), false);
    assert.equal(solarIds.includes("battery"), true);
  });

  it("sizes Powerwall 3 from the panel count and skips a second battery question", () => {
    const alone = enphase({
      system: "tesla",
      inverterId: "pw3",
      outputId: "48",
      panelCount: 24,
      moduleWatts: 400,
      moduleVoc: 40,
      moduleIsc: 13,
      inverterCount: 1,
      expansionCount: 2,
      acCouple: false,
      wantsBattery: true,
      interconnection: "supply",
      edition: 2023,
      ambientC: 30,
      branchOnRoof: false,
    });
    normalizeWizard(alone);
    const ids = stepIds(alone);
    assert.equal(ids[ids.indexOf("inverter") + 1], "panels");
    assert.equal(ids[ids.indexOf("panels") + 1], "moduleBrand");
    assert.ok(ids.indexOf("edition") < ids.indexOf("fit"));
    assert.ok(ids.indexOf("fit") < ids.indexOf("output"));
    assert.equal(ids.includes("count"), false);
    assert.equal(ids.includes("battery"), false);
    assert.equal(ids.includes("circuit"), false);
    assert.equal(ids.includes("isc"), false);
    assert.equal(ids.includes("acModel"), false);
    assert.equal(ids.includes("gateway"), true);
    assert.equal(ids.includes("shareMain"), false);
    assert.equal(alone.interconnection, "gateway");
    assert.equal(alone.wantsBattery, false);
    assert.ok(wizardSteps(alone).every((item) => !/this conduit|main conduit/i.test(item.title)));
    const design = buildDesign(alone);
    assert.equal(design.pw3System, true);
    assert.equal(design.main.imax, 48);
    assert.equal(design.expansionCount, 2);
    assert.equal(design.loadSide, null);
    assert.equal(design.supply, null);
    assert.equal(design.acFeeder, null);
    assert.equal(design.main.cccDetail.total, 3);
    assert.equal(design.main.cccDetail.fromNeutral, 1);
    assert.equal(design.branch.isc, 13);
    assert.equal(design.branch.cccDetail.fromNeutral, 0);
    assert.ok(design.flags.some((flag) => flag.text.includes("2 expansion")));
    assert.equal(design.fit.minimum, 1);
  });

  it("asks for the AC-coupled inverter only after Yes, and sizes that run", () => {
    const state = enphase({
      system: "tesla",
      inverterId: "pw3",
      outputId: "48",
      panelCount: 10,
      moduleWatts: 400,
      moduleVoc: 40,
      moduleIsc: 13,
      inverterCount: 1,
      expansionCount: 0,
      acCouple: true,
      acFamily: "enphase",
      acInverterId: "iq8hc",
      acPanelCount: 24,
      acCount: 24,
      voltage: 240,
      edition: 2023,
      ambientC: 30,
      branchOnRoof: false,
      acCircuitsInFeeder: 0,
    });
    normalizeWizard(state);
    const ids = stepIds(state);
    assert.ok(ids.indexOf("acCouple") < ids.indexOf("acType"));
    assert.ok(ids.indexOf("acType") < ids.indexOf("acModel"));
    assert.ok(ids.indexOf("acModel") < ids.indexOf("acPanels"));
    assert.ok(ids.indexOf("acPanels") < ids.indexOf("acFit"));
    assert.equal(ids.includes("battery"), false);
    assert.equal(ids.includes("interconnect"), false);
    const no = stepIds({ ...state, acCouple: false });
    assert.equal(no.includes("acModel"), false);
    assert.equal(no.includes("acPanels"), false);
    const design = buildDesign(state);
    assert.equal(design.main.imax, 48);
    assert.equal(design.acFeeder.imax, 38.4);
    assert.equal(design.acRoof.layout.branches, 3);
    assert.equal(design.acRoof.ocpd, 20);
    assert.equal(design.expansionCount, 0);
    assert.ok(design.flags.some((flag) => flag.text.includes("frequency-shift")));
    assert.ok(design.acFit.why.includes("24 ÷ max 10 per branch = 3 branches"));
  });

  it("warns when an override is below the data-sheet minimum", () => {
    const fit = enphaseFit(24, 10);
    assert.equal(fit.minimum, 24);
    assert.equal(fit.branches, 3);
    assert.ok(fit.why.includes("24 ÷ max 10 per branch = 3 branches"));
    assert.equal(belowMinimum(20, fit.minimum), true);
    const state = enphase({
      panelCount: 24,
      moduleWatts: 430,
      inverterCount: 20,
      wantsBattery: false,
      edition: 2023,
      ambientC: 30,
      branchOnRoof: false,
    });
    const design = buildDesign(state);
    assert.ok(design.warnings.some((warning) => warning.includes("below the minimum of 24")));
  });

  it("uses DC input, MPPT current, and the voltage window for Tesla and Powerwall minimums", () => {
    const solar = tsiFit({
      panelCount: 40,
      watts: 500,
      voc: 40,
      isc: 13,
      acWatts: 7600,
      pv: { mppts: 4, connectors: "1-2-1-2", isc: 17, iscJumper: 34, vmppt: [60, 480], dcAc: 1.7 },
    });
    assert.equal(solar.minimum, 2);
    assert.ok(solar.why.includes("1.7"));

    const byStrings = tsiFit({
      panelCount: 30,
      watts: 200,
      voc: 40,
      isc: 20,
      acWatts: 7600,
      pv: { mppts: 4, connectors: "1-2-1-2", isc: 17, iscJumper: 34, vmppt: [60, 480], dcAc: 1.7 },
    });
    assert.equal(byStrings.unitsStrings, 2);
    assert.equal(byStrings.minimum, 2);
    assert.ok(byStrings.why.includes("÷ 2 MPPT inputs"));

    const wall = pw3Fit({
      panelCount: 60,
      watts: 400,
      voc: 40,
      isc: 13,
      pv: { mppts: 6, isc: 15, iscJumper: 30, vmppt: [150, 480], stcKw: 20 },
    });
    assert.equal(wall.minimum, 2);
    assert.equal(wall.expansions, 0);
    assert.ok(wall.why.includes("20 kW"));

    const state = enphase({
      system: "tesla",
      inverterId: "tsi",
      outputId: "7.6",
      panelCount: 40,
      moduleWatts: 500,
      moduleVoc: 40,
      moduleIsc: 13,
      voltage: 240,
    });
    assert.equal(recommend(state).minimum, 2);
  });

  it("routes the roof run across the roof or through the attic", () => {
    const surface = enphase({ branchRoute: "surface" });
    const surfaceIds = stepIds(surface);
    assert.equal(surfaceIds.includes("roofHeight"), true);
    assert.equal(surfaceIds.includes("roofAttic"), false);
    assert.equal(wizardSteps(surface).find((item) => item.id === "roofBranch").title, "How is the roof run conduit routed?");
    const attic = enphase({ branchRoute: "attic" });
    const atticIds = stepIds(attic);
    assert.equal(atticIds.includes("roofAttic"), true);
    assert.equal(atticIds.includes("roofHeight"), false);
    assert.ok(atticIds.indexOf("roofBranch") < atticIds.indexOf("roofAttic"));
  });

  it("defaults to Qcells Q.TRON 435 W and lists JA Solar 440 W first", () => {
    const state = defaultState();
    assert.equal(state.moduleId, "qcells-qtron-435");
    assert.equal(state.moduleWatts, 435);
    assert.equal(state.moduleVoc, 39.6);
    assert.equal(state.moduleIsc, 13.82);
    assert.equal(state.moduleVmp, 33.14);
    assert.equal(state.moduleImp, 13.13);
    assert.equal(state.moduleVocCoeff, -0.24);
    const ja = defaultModuleForBrand("JA Solar");
    assert.equal(ja.watts, 440);
    assert.equal(ja.voc, 39.38);
    assert.equal(ja.isc, 13.85);
    assert.equal(ja.confirmZach, true);
    const fit = coldVoc(39.6, -0.24, -10.1);
    assert.ok(Math.abs(fit - 42.935904) < 0.001);
    const design = buildDesign({
      ...defaultState(),
      system: "tesla",
      inverterId: "tsi",
      outputId: "7.6",
      panelCount: 26,
      inverterCount: 2,
      stateId: "PA",
      edition: 2020,
      ambientC: 30,
      branchOnRoof: false,
      wantsBattery: false,
    });
    assert.ok(design.voltageNote.includes("690.7"));
    assert.ok(design.voltageNote.includes("-10.1"));
    assert.equal(design.branch.isc, 13.82);
  });

  it("warns when a module is outside the micro's pairing range and sizes Q.TRON AC from its micro", () => {
    const micro = inverterById("iq8");
    const mod = moduleById("qcells-qtron-435");
    const warnings = pairingWarnings(micro, mod);
    assert.ok(warnings.some((text) => text.includes("235")));
    const ac = moduleById("qcells-qtron-ac-435");
    assert.equal(ac.integratedMicro.model, "Q.MI.349B-G1");
    assert.equal(ac.integratedMicro.amps, 1.45);
    assert.equal(ac.integratedMicro.maxPer20A, 11);
    const state = enphase({
      panelCount: 24,
      inverterCount: 24,
      moduleId: "qcells-qtron-ac-435",
      wantsBattery: false,
      edition: 2023,
      ambientC: 30,
      branchOnRoof: false,
    });
    applyModule(state, ac);
    const fit = recommend(state);
    assert.equal(fit.branches, 3);
    assert.ok(fit.why.includes("11"));
    const design = buildDesign(state);
    assert.equal(design.main.imax, 34.8);
    assert.equal(design.branch.maxPer, 11);
    assert.ok(design.flags.some((flag) => flag.text.includes("Q.MI.349B-G1")));
  });
});
