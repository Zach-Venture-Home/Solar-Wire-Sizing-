import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inverterById, inverterRating } from "../js/data/devices.js";
import {
  ambientFactor,
  buildConduitResult,
  cccAdjustment,
  countCcc,
  deviceProtects,
  loadSide120,
  rooftopAdderC,
  sizeRun,
  splitBranches,
} from "../js/engine.js";
import { buildDesign, defaultState } from "../js/job.js";

describe("worked examples", () => {
  it("51 x IQ8HC at 1.60 A rejects 3 AWG copper and accepts 2 AWG on a 110 A device", () => {
    const hc = inverterRating(inverterById("iq8hc"), 240);
    assert.equal(hc.amps, 1.6);
    assert.equal(hc.maxPer20A, 10);
    const imax = 51 * 1.6;
    assert.ok(Math.abs(imax - 81.6) < 1e-9);
    const run = sizeRun({
      imax,
      material: "cu",
      terminalC: 75,
      ambientC: 30,
      edition: 2023,
      ccc: 2,
      onRoof: false,
    });
    assert.equal(run.required, 102);
    assert.equal(run.ocpd, 110);
    assert.equal(run.chosen.conductor.id, "2");
    assert.equal(run.chosen.termAmp, 115);
    const three = run.evaluated.find((row) => row.conductor.id === "3");
    assert.equal(three.check1, false);
    assert.equal(three.termAmp, 100);
    assert.equal(run.smallerFail.conductor.id, "3");
  });

  it("48 x IQ8HC on 3 AWG copper, 2 CCC, 31–35°C passes a 100 A device", () => {
    const imax = 48 * 1.6;
    assert.ok(Math.abs(imax - 76.8) < 1e-9);
    const run = sizeRun({
      imax,
      material: "cu",
      terminalC: 75,
      ambientC: 33,
      edition: 2023,
      ccc: 2,
      onRoof: false,
    });
    assert.equal(run.required, 96);
    assert.equal(run.ocpd, 100);
    assert.equal(run.ambient.band.id, "35");
    assert.equal(run.ambient.factor, 0.96);
    assert.equal(run.chosen.conductor.id, "3");
    assert.equal(run.chosen.check1, true);
    assert.equal(run.chosen.check2, true);
    assert.ok(Math.abs(run.chosen.derated - 110.4) < 0.01);
    assert.equal(run.egc.conductor.id, "8");
  });

  it("the 51-unit job at a 33°C design temperature still lands on 2 AWG and 110 A", () => {
    const run = sizeRun({
      imax: 51 * 1.6,
      material: "cu",
      terminalC: 75,
      ambientC: 33,
      edition: 2020,
      ccc: 2,
    });
    assert.equal(run.chosen.conductor.id, "2");
    assert.equal(run.ocpd, 110);
    assert.equal(run.egc.conductor.id, "6");
  });
});

describe("derating", () => {
  it("4 and 6 current-carrying conductors both use 80%, and 4 CCC at 40°C upsizes 48 IQ8HC", () => {
    assert.equal(cccAdjustment(4).factor, 0.8);
    assert.equal(cccAdjustment(6).factor, 0.8);
    assert.equal(cccAdjustment(2).factor, 1);
    assert.equal(cccAdjustment(7).factor, 0.7);
    assert.equal(cccAdjustment(12).factor, 0.5);

    const hot = sizeRun({
      imax: 48 * 1.6,
      material: "cu",
      terminalC: 75,
      ambientC: 40,
      edition: 2023,
      ccc: 4,
    });
    assert.equal(hot.ocpd, 100);
    const three = hot.evaluated.find((row) => row.conductor.id === "3");
    assert.equal(three.check1, true);
    assert.equal(three.check2, false);
    assert.ok(Math.abs(three.derated - 83.72) < 0.02);
    assert.equal(three.protection.ok, false);
    assert.equal(hot.chosen.conductor.id, "2");
    const two = hot.evaluated.find((row) => row.conductor.id === "2");
    assert.ok(two.derated > 90 && two.derated < 100);
    assert.equal(two.protection.rule, "240.4(B)");

    const six = sizeRun({
      imax: 48 * 1.6,
      material: "cu",
      terminalC: 75,
      ambientC: 40,
      edition: 2023,
      ccc: 6,
    });
    assert.equal(six.ccc.factor, 0.8);
    assert.equal(six.chosen.conductor.id, "2");
  });

  it("a rooftop adder of 33°C is applied under 7/8 in. and stacked on the design ambient", () => {
    for (const edition of [2017, 2020, 2023, 2026]) {
      const close = rooftopAdderC({ edition, onRoof: true, distanceIn: 0.5, insulation: "thwn2" });
      const clear = rooftopAdderC({ edition, onRoof: true, distanceIn: 0.875, insulation: "thwn2" });
      assert.equal(close.adder, 33, String(edition));
      assert.equal(clear.adder, 0, String(edition));
    }
    const exempt = rooftopAdderC({ edition: 2023, onRoof: true, distanceIn: 0.25, insulation: "xhhw2" });
    assert.equal(exempt.adder, 0);

    const run = sizeRun({
      imax: 16,
      material: "cu",
      terminalC: 75,
      ambientC: 35,
      edition: 2023,
      onRoof: true,
      distanceIn: 0.5,
      insulation: "thwn2",
      ccc: 12,
      fixedOcpd: 20,
      minConductorId: "10",
    });
    assert.equal(run.effectiveAmbient, 68);
    assert.equal(run.ambient.band.id, "70");
    assert.equal(run.ambient.factor, 0.58);
    assert.equal(run.ccc.factor, 0.5);
    const ten = run.evaluated.find((row) => row.conductor.id === "10");
    assert.ok(ten.derated < 16);
    assert.equal(ten.check2Load, false);
    assert.notEqual(run.chosen.conductor.id, "10");
    assert.ok(["8", "6", "4"].includes(run.chosen.conductor.id) || conductorRank(run.chosen.conductor.id) > conductorRank("10"));
  });

  it("2014 uses the distance table, not a single 7/8 in. test", () => {
    const near = rooftopAdderC({ edition: 2014, onRoof: true, distanceIn: 0.5, insulation: "thwn2" });
    const mid = rooftopAdderC({ edition: 2014, onRoof: true, distanceIn: 2, insulation: "thwn2" });
    const high = rooftopAdderC({ edition: 2014, onRoof: true, distanceIn: 48, insulation: "thwn2" });
    assert.equal(near.adder, 33);
    assert.equal(mid.adder, 22);
    assert.equal(high.adder, 0);
  });

  it("counts every branch, battery circuit, and other circuit in the conduit", () => {
    const ccc = countCcc({
      circuits: 6,
      conductorsPerCircuit: 2,
      batteryCircuits: 1,
      otherCircuits: 1,
      neutralCarries: false,
    });
    assert.equal(ccc.fromCircuits, 12);
    assert.equal(ccc.fromBattery, 2);
    assert.equal(ccc.fromOther, 2);
    assert.equal(ccc.total, 16);
    assert.equal(ccc.factor, 0.5);

    const withNeutral = countCcc({ circuits: 1, conductorsPerCircuit: 2, neutralCarries: true });
    assert.equal(withNeutral.total, 3);
    assert.equal(withNeutral.factor, 1);
  });

  it("a raceway of 24 in. or less does not apply the bundling factor", () => {
    const run = sizeRun({
      imax: 48 * 1.6,
      material: "cu",
      terminalC: 75,
      ambientC: 40,
      edition: 2023,
      ccc: 6,
      lengthFt: 1.5,
    });
    assert.equal(run.nippleExempt, true);
    assert.equal(run.ccc.factor, 1);
    assert.equal(run.chosen.conductor.id, "3");
  });

  it("hot ambient uses the 46–50°C factor on the 90°C column", () => {
    const factor = ambientFactor(47, 90);
    assert.equal(factor.factor, 0.82);
    const run = sizeRun({
      imax: 48 * 1.6,
      material: "cu",
      terminalC: 75,
      ambientC: 47,
      edition: 2023,
      ccc: 2,
    });
    assert.equal(run.ambient.factor, 0.82);
    const three = run.evaluated.find((row) => row.conductor.id === "3");
    assert.ok(Math.abs(three.derated - 115 * 0.82) < 0.01);
  });
});

describe("Enphase branches and Tesla strings", () => {
  it("fixes the branch device at 20 A and will not go below 10 AWG copper", () => {
    const state = defaultState();
    state.inverterId = "iq8hc";
    state.inverterCount = 10;
    state.stateId = "PA";
    state.edition = 2023;
    state.ambientC = 30;
    state.branchOnRoof = false;
    state.branchesInConduit = 1;
    state.interconnection = "supply";
    const design = buildDesign(state);
    assert.equal(design.branch.ocpd, 20);
    assert.equal(design.branch.fixedOcpd, 20);
    assert.equal(design.branch.layout.branches, 1);
    assert.equal(design.branch.layout.fullest, 10);
    assert.equal(design.branch.imax, 16);
    assert.equal(design.branch.required, 20);
    assert.equal(design.branch.chosen.conductor.id, "10");
    assert.equal(design.branch.bumpedFor.includes("company"), true);
    assert.equal(design.branch.smallestCalc.conductor.id, "12");
  });

  it("splits 51 IQ8HC into the minimum number of 20 A branches and warns above the data sheet max", () => {
    const layout = splitBranches(51, 10);
    assert.equal(layout.branches, 6);
    assert.equal(layout.fullest, 10);
    assert.equal(layout.lastCount, 1);

    const state = defaultState();
    state.inverterId = "iq8hc";
    state.inverterCount = 51;
    state.voltage = 240;
    state.stateId = "NJ";
    state.edition = 2023;
    state.ambientC = 33;
    state.branchOnRoof = false;
    state.branchesInConduit = 1;
    state.microsPerBranch = 11;
    const design = buildDesign(state);
    assert.equal(design.branch.exceeded, true);
    assert.ok(design.warnings.some((w) => w.includes("exceeds")));
    assert.equal(design.main.imax, 81.6);
    assert.equal(design.main.chosen.conductor.id, "2");
    assert.equal(design.main.ocpd, 110);
  });

  it("auto-counts 2 conductors per Enphase branch sharing the conduit", () => {
    const state = defaultState();
    state.inverterId = "iq8hc";
    state.inverterCount = 30;
    state.edition = 2023;
    state.ambientC = 33;
    state.branchOnRoof = false;
    state.branchesInConduit = 3;
    state.otherCircuitsBranch = 0;
    const design = buildDesign(state);
    assert.equal(design.branch.layout.branches, 3);
    assert.equal(design.branch.cccDetail.total, 6);
    assert.equal(design.branch.ccc.factor, 0.8);
  });

  it("sizes a Tesla string at 125% of Isc and then 125% again, with a 10 AWG copper floor", () => {
    const state = defaultState();
    state.inverterId = "tsi";
    state.outputId = "7.6";
    state.inverterCount = 1;
    state.moduleIsc = 12;
    state.stringsParallel = 1;
    state.stringsInConduit = 1;
    state.edition = 2023;
    state.ambientC = 30;
    state.branchOnRoof = false;
    const design = buildDesign(state);
    assert.equal(design.rating.amps, 32);
    assert.equal(design.main.imax, 32);
    assert.equal(design.main.required, 40);
    assert.equal(design.main.ocpd, 40);
    // 690.8(A) = 12 * 1.25 = 15; 690.8(B) = 18.75. No device: the string lands on its MPPT. #10 floor.
    assert.equal(design.branch.imax, 15);
    assert.equal(design.branch.required, 18.75);
    assert.equal(design.branch.ocpdNone, true);
    assert.equal(design.branch.codeOcpd, 20);
    assert.equal(design.branch.chosen.conductor.id, "10");
  });

  it("sizes each Powerwall string alone, in the attic and on the roof", () => {
    const cases = [
      { strings: 2, route: "attic", wire: "10" },
      { strings: 4, route: "attic", wire: "10" },
      { strings: 6, route: "attic", wire: "8" },
      { strings: 2, route: "surface", wire: "10" },
      { strings: 4, route: "surface", wire: "8" },
      { strings: 6, route: "surface", wire: "6" },
    ];
    for (const item of cases) {
      const state = defaultState();
      state.inverterId = "pw3";
      state.outputId = "48";
      state.inverterCount = 1;
      state.moduleIsc = 13.82;
      state.stringsParallel = 2;
      state.stringsInConduit = item.strings;
      state.edition = 2023;
      state.ambientC = 33;
      state.branchRoute = item.route;
      state.branchRaised = false;
      state.branchAtticTouched = true;
      state.branchAtticC = 53;
      const design = buildDesign(state);
      const label = `${item.strings} ${item.route}`;
      assert.equal(design.branch.imax, 17.275, label);
      assert.equal(design.branch.required, 21.594, label);
      assert.equal(design.branch.ocpdNone, true, label);
      assert.equal(design.branch.cccDetail.total, item.strings * 2, label);
      assert.equal(design.branch.chosen.conductor.id, item.wire, label);
      assert.ok(design.branch.fuseNote.includes("690.9(A)"), label);
      if (item.route === "attic") {
        assert.equal(design.branch.roof.adder, 0, label);
        assert.equal(design.branch.ambientC, 53, label);
      } else {
        assert.equal(design.branch.roof.adder, 33, label);
      }
    }
  });
});

describe("supply side, load side, conduit, and protection", () => {
  it("a supply-side run cannot be smaller than 6 AWG copper on 2020 and later", () => {
    const run = sizeRun({
      imax: 16,
      material: "cu",
      terminalC: 75,
      ambientC: 30,
      edition: 2020,
      ccc: 2,
      supplySide: true,
    });
    assert.equal(run.smallestCalc.conductor.id, "12");
    assert.equal(run.chosen.conductor.id, "6");
    assert.deepEqual(run.bumpedFor, ["supply"]);

    const old = sizeRun({
      imax: 16,
      material: "cu",
      terminalC: 75,
      ambientC: 30,
      edition: 2017,
      ccc: 2,
      supplySide: true,
    });
    assert.equal(old.chosen.conductor.id, "12");
  });

  it("the 120% rule reports the allowed backfeed breaker", () => {
    const rule = loadSide120(200, 200);
    assert.equal(rule.allowedBreaker, 40);
    const rule175 = loadSide120(200, 175);
    assert.equal(rule175.allowedBreaker, 65);
  });

  it("does not allow next-size-up when the ampacity is already a standard rating", () => {
    const exact = deviceProtects(100, 110, "3", "cu");
    assert.equal(exact.ok, false);
    const between = deviceProtects(94.6, 100, "2", "cu");
    assert.equal(between.ok, true);
    assert.equal(between.rule, "240.4(B)");
    const small = deviceProtects(40, 40, "10", "cu");
    assert.equal(small.ok, false);
    assert.equal(small.rule, "240.4(D)");
  });

  it("sizes EMT from Chapter 9 fill, counting the equipment ground", () => {
    const fill = buildConduitResult({
      hots: 3,
      neutrals: 0,
      parallelCircuits: 1,
      phaseArea: 0.1158,
      egcArea: 0.0507,
    });
    assert.ok(Math.abs(fill.totalArea - 0.3981) < 0.001);
    assert.equal(fill.emt.trade, "1-1/4");
    assert.equal(fill.emt.vhMinimum, false);
  });

  it("does not recommend EMT smaller than 1 in. even when fill allows it", () => {
    const fill = buildConduitResult({
      hots: 2,
      neutrals: 0,
      parallelCircuits: 1,
      phaseArea: 0.0211,
      egcArea: 0.0211,
    });
    assert.equal(fill.emt.fillTrade, "1/2");
    assert.equal(fill.emt.trade, "1");
    assert.equal(fill.emt.vhMinimum, true);
  });
});

function conductorRank(id) {
  return ["14", "12", "10", "8", "6", "4", "3", "2", "1"].indexOf(id);
}
