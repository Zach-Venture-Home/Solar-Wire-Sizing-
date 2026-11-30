/**
 * Nameplate currents and limits taken from the manufacturer data sheets
 * supplied with this project. Every ampere value below is cited.
 * A value that is not in those documents is marked verified: false.
 */

const enphaseModuleNote =
  "Module Voc at the coldest temperature and Isc at the hottest temperature must stay inside the microinverter limits. Confirm the pair in the Enphase module compatibility calculator.";

function micro(partial) {
  return {
    kind: "inverter",
    family: "enphase",
    role: "micro",
    verified: true,
    voltage: 240,
    ...partial,
  };
}

export const INVERTERS = [
  micro({
    id: "iq8",
    name: "IQ8",
    sku: "IQ8-60-2-US",
    amps: 1.0,
    va: 240,
    peakVa: 245,
    maxPer20A: 16,
    doc: "DSH-00207-7.0",
    docDate: "July 2026",
    module: { watts: [235, 350], iscMax: 20, mppt: [27, 37], vdcMax: 50, operating: [16, 48] },
  }),
  micro({
    id: "iq8plus",
    name: "IQ8+",
    sku: "IQ8PLUS-72-2-US",
    amps: 1.23,
    va: 295,
    peakVa: 300,
    maxPer20A: 13,
    doc: "DSH-00207-7.0",
    docDate: "July 2026",
    module: { watts: [235, 440], iscMax: 20, mppt: [27, 45], vdcMax: 60, operating: [16, 58] },
    note: "Labels may read 290 VA. The data sheet certifies 295 VA continuous.",
  }),
  micro({
    id: "iq8m",
    name: "IQ8M",
    sku: "IQ8M-72-2-US",
    amps: 1.35,
    va: 325,
    peakVa: 330,
    maxPer20A: 11,
    doc: "DSH-00243-3.0",
    docDate: "December 2024",
    module: { watts: [260, 460], iscMax: 20, mppt: [30, 45], vdcMax: 60 },
  }),
  micro({
    id: "iq8a",
    name: "IQ8A",
    sku: "IQ8A-72-2-US",
    amps: 1.45,
    va: 349,
    peakVa: 366,
    maxPer20A: 11,
    doc: "DSH-00243-3.0",
    docDate: "December 2024",
    module: { watts: [295, 500], iscMax: 20, mppt: [32, 45], vdcMax: 60 },
  }),
  micro({
    id: "iq8ac",
    name: "IQ8AC",
    sku: "IQ8AC-72-M-US",
    amps: 1.45,
    amps208: 1.66,
    va: 349,
    va208: 345,
    peakVa: 366,
    maxPer20A: 11,
    maxPer20A208: 9,
    doc: "DSH-00046-6.0",
    docDate: "August 25, 2025",
    module: { watts: [295, 500], iscMax: 20, mppt: [28, 45], vdcMax: 60, operating: [18, 58] },
  }),
  micro({
    id: "iq8mc",
    name: "IQ8MC",
    sku: "IQ8MC-72-M-US",
    amps: 1.33,
    amps208: 1.49,
    va: 320,
    va208: 310,
    peakVa: 330,
    maxPer20A: 12,
    maxPer20A208: 10,
    doc: "DSH-00049-7.0",
    docDate: "July 20, 2026",
    module: { watts: [260, 460], iscMax: 20, mppt: [25, 45], vdcMax: 60, operating: [18, 58] },
  }),
  micro({
    id: "iq8h240",
    name: "IQ8H-240",
    sku: "IQ8H-240-72-2-US",
    amps: 1.58,
    va: 380,
    peakVa: 384,
    maxPer20A: 10,
    doc: "DSH-00241-4.0",
    docDate: "August 27, 2025",
    module: { watts: [320, 540], iscMax: 20, mppt: [36, 45], vdcMax: 60, operating: [16, 58] },
  }),
  micro({
    id: "iq8h208",
    name: "IQ8H-208",
    sku: "IQ8H-208-72-2-US",
    amps: 1.73,
    va: 360,
    peakVa: 366,
    maxPer20A: 9,
    voltage: 208,
    doc: "DSH-00242-4.0",
    docDate: "August 2025",
    module: { watts: [295, 500], iscMax: 20, mppt: [36, 45], vdcMax: 60 },
    note: "208 V only, and grid-tied only.",
  }),
  micro({
    id: "iq8hc",
    name: "IQ8HC",
    sku: "IQ8HC-72-M-US",
    amps: 1.6,
    amps208: 1.73,
    va: 384,
    va208: 360,
    peakVa: 384,
    maxPer20A: 10,
    maxPer20A208: 9,
    doc: "DSH-00047-10.0",
    docDate: "July 30, 2026",
    module: { watts: [320, 540], iscMax: 20, mppt: [29.5, 45], vdcMax: 60, operating: [18, 58] },
    note: "July 2026 data sheet raised the 240 V continuous current to 1.60 A. Older labels and the previous Venture Home sheet used 1.58 A.",
  }),
  micro({
    id: "iq8x",
    name: "IQ8X",
    sku: "IQ8X-80-M-US",
    amps: 1.6,
    amps208: 1.73,
    va: 384,
    va208: 360,
    peakVa: 384,
    maxPer20A: 10,
    maxPer20A208: 9,
    doc: "DSH-00185-8.0",
    docDate: "July 24, 2026",
    module: { watts: [320, 540], iscMax: 13, mppt: [43, 60], vdcMax: 79.5, operating: [25, 79.5] },
  }),
  micro({
    id: "iq8p",
    name: "IQ8P",
    sku: "IQ8P-72-2-US",
    amps: 1.98,
    va: 475,
    peakVa: 480,
    maxPer20A: 8,
    doc: "DSH-00058-4.0",
    docDate: "October 27, 2025",
    module: { watts: [430, 670], iscMax: 20, mppt: [36, 55], vdcMax: 65, operating: [16, 65] },
  }),
  micro({
    id: "iq9n",
    name: "IQ9N",
    sku: "IQ9N-A-US",
    amps: 1.78,
    amps208: 1.95,
    va: 427,
    va208: 405,
    peakVa: 427,
    maxPer20A: 9,
    maxPer20A208: 8,
    doc: "DSH-00799-1.0",
    docDate: "December 1, 2025",
    module: { watts: [340, 580], iscMax: 20, mppt: [28, 45], vdcMax: 60, operating: [18, 58] },
  }),
  micro({
    id: "iq9nhpb",
    name: "IQ9N-HPB",
    sku: "IQ9N-A-DOM-US-HPB",
    amps: 1.83,
    amps208: 2.0,
    va: 440,
    va208: 415,
    peakVa: 440,
    maxPer20A: 8,
    maxPer20A208: 8,
    doc: "DSH-00911-1.0",
    docDate: "January 12, 2026",
    module: { watts: [340, 600], iscMax: 20, mppt: [30, 45], vdcMax: 60, operating: [18, 58] },
  }),
  {
    id: "tsi",
    kind: "inverter",
    family: "tesla",
    role: "string",
    name: "Tesla Solar Inverter",
    sku: "1538000-xx-y",
    verified: true,
    voltage: 240,
    doc: "Tesla Solar Inverter and Solar Shutdown Device Datasheet",
    docDate: "October 25, 2024",
    outputs: [
      { id: "7.6", label: "7.6 kW", amps: 32, kw: 7.6, suggestedBreaker: 40 },
      { id: "5.7", label: "5.7 kW", amps: 24, kw: 5.7, suggestedBreaker: 30 },
      { id: "5.0", label: "5.0 kW", amps: 21, kw: 5.0, suggestedBreaker: 30 },
      { id: "3.8", label: "3.8 kW", amps: 16, kw: 3.8, suggestedBreaker: 20 },
    ],
    pv: {
      mppts: 4,
      connectors: "1-2-1-2",
      imp: 13,
      isc: 17,
      impJumper: 26,
      iscJumper: 34,
      vmppt: [60, 480],
      vInput: [60, 550],
      vMax: 600,
      dcAc: 1.7,
    },
  },
  {
    id: "pw3",
    kind: "inverter",
    family: "tesla",
    role: "pw3",
    name: "Powerwall 3",
    sku: "1707000-xx-y",
    verified: true,
    voltage: 240,
    doc: "Powerwall 3 Datasheet (North America)",
    docDate: "2024 issue in the project file",
    outputs: [
      {
        id: "48",
        label: "11.5 kW / 48 A",
        amps: 48,
        kw: 11.5,
        suggestedBreaker: 60,
        source: "Powerwall 3 datasheet, maximum continuous current 48 A, and System Design Guide Table 1 (60 A breaker).",
        verified: true,
      },
      {
        id: "41.7",
        label: "10 kW / 41.7 A",
        amps: 41.7,
        kw: 10,
        suggestedBreaker: 60,
        source: "Powerwall 3 System Design Guide, Table 1. Not printed as its own row on the attached 2024 datasheet page.",
        verified: true,
      },
      {
        id: "31.7",
        label: "7.6 kW / 31.7 A",
        amps: 31.7,
        kw: 7.6,
        suggestedBreaker: 40,
        source: "Powerwall 3 System Design Guide, Table 1.",
        verified: true,
      },
      {
        id: "24",
        label: "5.8 kW / 24 A",
        amps: 24,
        kw: 5.8,
        suggestedBreaker: 30,
        source: "Powerwall 3 System Design Guide, Table 1.",
        verified: true,
      },
      {
        id: "64",
        label: "15.4 kW off-grid / 64 A",
        amps: 64,
        kw: 15.4,
        suggestedBreaker: 80,
        offGrid: true,
        source: "Powerwall 3 System Design Guide. Off-grid only, and only when the on-grid setting is 11.5 kW. The guide requires an 80 A breaker and conductors sized for that current. On-grid output stays 11.5 kW.",
        verified: true,
      },
    ],
    pv: {
      mppts: 6,
      imp: 13,
      isc: 15,
      impJumper: 26,
      iscJumper: 30,
      vmppt: [150, 480],
      vMax: 600,
      stcKw: 20,
      designGuideVoltage: [60, 550],
      flag: "The attached 2024 Powerwall 3 datasheet lists MPPT voltage 150–480 V DC, 13 A Imp and 15 A Isc per MPPT (26 A / 30 A with a jumper). The November 2026 System Design Guide uses a 60–550 V string check and says some labels read 15 A Imp, which jumpers to 30 A. Those two documents do not match. This tool sizes from the attached datasheet limits and shows the design-guide difference.",
    },
  },
];

export const BATTERIES = [
  {
    id: "iq5p",
    family: "enphase",
    name: "IQ Battery 5P",
    sku: "IQBATTERY-5P-1P-NA",
    amps: 16,
    va: 3840,
    verified: true,
    doc: "DSH-00010-11.0",
    docDate: "May 6, 2025",
    maxPer20A: 1,
    maxConductor: "3",
    note: "Rated output current is 16 A. Continuous power is 3.84 kVA at 240 V and 3.33 kVA at 208 V. One unit per 20 A branch. Terminals accept up to 3 AWG.",
  },
  {
    id: "iq10c",
    family: "enphase",
    name: "IQ Battery 10C",
    sku: "IQBATTERY-10C-1P-NA",
    amps: 29.5,
    va: 7080,
    neutralAmps: 24,
    verified: true,
    doc: "DSH-00565-10.0",
    docDate: "July 22, 2026",
    maxConductor: "3",
    note: "29.5 A is the balanced 240 V line-to-line rating. The neutral rating is 24 A. Terminals accept up to 3 AWG.",
  },
  {
    id: "pw3ac",
    family: "enphase",
    name: "Tesla Powerwall 3 (AC-coupled)",
    sku: "1707000-xx-y",
    amps: 48,
    verified: true,
    configurable: true,
    acCoupled: true,
    doc: "Powerwall 3 Datasheet (North America); System Design Guide rev 1.16",
    docDate: "datasheet 2024; design guide November 16, 2026",
    note: "AC-coupled with Enphase PV. Default continuous current is 48 A at 240 V on the datasheet. The 24 A, 31.7 A, 41.7 A, and 64 A off-grid settings are in the System Design Guide. Expansion units add no AC current.",
  },
  {
    id: "pw3bat",
    family: "tesla",
    name: "Powerwall 3",
    sku: "1707000-xx-y",
    amps: 48,
    verified: true,
    doc: "Powerwall 3 Datasheet (North America)",
    docDate: "2024 issue in the project file",
    configurable: true,
    note: "Use this when the Powerwall is an AC battery next to a Tesla Solar Inverter. The continuous current is the configured AC output. The default on the datasheet is 48 A.",
  },
  {
    id: "pw3exp",
    family: "tesla",
    name: "Powerwall 3 Expansion",
    sku: "1807000-xx-y",
    amps: 0,
    verified: true,
    doc: "Powerwall 3 System Design Guide",
    docDate: "rev 1.16, November 16, 2026",
    note: "An Expansion unit has no inverter. It adds storage only and does not add AC output current. It connects only to a Powerwall 3.",
  },
];

export const MODULE_NOTE = enphaseModuleNote;

export function inverterById(id) {
  return INVERTERS.find((d) => d.id === id) || null;
}

export function batteryById(id) {
  return BATTERIES.find((d) => d.id === id) || null;
}

/** Current and branch limit for the selected voltage. */
export function inverterRating(inverter, voltage, outputId) {
  if (!inverter) return null;
  if (inverter.outputs) {
    const output = inverter.outputs.find((o) => o.id === outputId) || inverter.outputs[0];
    return {
      amps: output.amps,
      va: output.kw ? output.kw * 1000 : null,
      maxPer20A: null,
      output,
      voltage: 240,
      verified: output.verified !== false,
    };
  }
  const use208 = voltage === 208 && inverter.amps208 != null;
  if (voltage === 208 && inverter.voltage === 208) {
    return {
      amps: inverter.amps,
      va: inverter.va,
      maxPer20A: inverter.maxPer20A,
      output: null,
      voltage: 208,
      verified: true,
    };
  }
  if (voltage === 208 && inverter.amps208 == null && inverter.voltage !== 208) {
    return null;
  }
  return {
    amps: use208 ? inverter.amps208 : inverter.amps,
    va: use208 ? inverter.va208 : inverter.va,
    maxPer20A: use208 ? inverter.maxPer20A208 : inverter.maxPer20A,
    output: null,
    voltage: use208 ? 208 : inverter.voltage || 240,
    verified: true,
  };
}

export function invertersFor(family, voltage) {
  return INVERTERS.filter((inv) => {
    if (inv.family !== family) return false;
    if (family === "tesla") return true;
    if (voltage === 208) {
      return inv.voltage === 208 || inv.amps208 != null;
    }
    return inv.voltage !== 208;
  });
}

export function batteriesFor(family, inverterId) {
  return BATTERIES.filter((b) => {
    if (b.family !== family) return false;
    if (family === "tesla" && inverterId === "pw3" && b.id === "pw3bat") return false;
    if (family === "tesla" && inverterId === "tsi" && b.id === "pw3exp") return false;
    return true;
  });
}
