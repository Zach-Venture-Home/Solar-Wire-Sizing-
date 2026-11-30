import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fallbackStep, neighborStep, normalizeWizard, stepIds, wizardSteps } from "../js/flow.js";
import { buildDesign, defaultState } from "../js/job.js";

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
    assert.equal(neighborStep(state, "edition", 1), "interconnect");
    assert.equal(neighborStep(state, "interconnect", -1), "edition");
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
    assert.equal(neighborStep(state, "edition", 1), "circuit");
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
    assert.equal(stepIds(withPowerwall).includes("isc"), true);

    const expansion = enphase({
      system: "tesla",
      inverterId: "pw3",
      outputId: "48",
      wantsBattery: true,
      batteryCount: 1,
      batteryId: "pw3exp",
    });
    const expansionIds = stepIds(expansion);
    assert.equal(expansionIds.includes("output"), true);
    assert.equal(expansionIds.includes("batteryOutput"), false);
    assert.equal(expansionIds.includes("circuit"), true);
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
    assert.equal(fallbackStep(state, "circuit"), "edition");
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
    const state = enphase({ system: "tesla", inverterId: "tsi", wantsBattery: false });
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
      enphase({ system: "tesla", inverterId: "pw3", outputId: "48", wantsBattery: false, batteryCount: 0 }),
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
});
