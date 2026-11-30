/**
 * Territory → NEC edition default, and a design ambient.
 * Edition defaults follow Venture Home's territory review (late 2026).
 * NYC uses the 2025 NYC Electrical Code, which is based on the 2020 NEC
 * with local amendments. Maryland is county-by-county; 2020 is only a
 * starting point. Ambient values are rounded ASHRAE 2% cooling dry-bulb
 * figures for a representative station, in °C, so the correction table
 * can be applied without a separate lookup. Override them for the site.
 * ashraeMinC is the 99.6% annual heating design dry-bulb (°C) from the
 * ASHRAE Handbook selected-locations table. It is the lowest expected
 * ambient used for the 690.7 cold open-circuit voltage.
 */

export const TERRITORIES = [
  {
    id: "PA",
    name: "Pennsylvania",
    edition: 2020,
    ambientC: 33,
    ashraeMinC: -10.1,
    station: "Philadelphia",
    note: "Statewide electrical rules track the 2020 NEC.",
  },
  {
    id: "NY",
    name: "New York (outside NYC)",
    edition: 2023,
    ambientC: 32,
    ashraeMinC: -18.1,
    station: "Albany",
    note: "New York State outside New York City is on the 2023 NEC.",
  },
  {
    id: "NYC",
    name: "New York City",
    edition: 2020,
    ambientC: 33,
    ashraeMinC: -10.2,
    ashraeStation: "LaGuardia",
    station: "New York City",
    note: "The 2025 NYC Electrical Code is based on the 2020 NEC, with NYC amendments. Confirm the local amendment before you rely on a section number.",
  },
  {
    id: "MA",
    name: "Massachusetts",
    edition: 2026,
    ambientC: 32,
    ashraeMinC: -13.5,
    station: "Boston",
    note: "527 CMR 12 adopts the 2026 NEC.",
  },
  {
    id: "OH",
    name: "Ohio",
    edition: 2023,
    ambientC: 33,
    ashraeMinC: -15.3,
    ashraeStation: "Columbus Glenn",
    station: "Columbus",
    note: "Ohio is on the 2023 NEC for commercial and residential electrical work.",
  },
  {
    id: "CT",
    name: "Connecticut",
    edition: 2020,
    ambientC: 32,
    ashraeMinC: -15.6,
    ashraeStation: "Hartford Bradley",
    station: "Hartford",
    note: "Connecticut is still on the 2020 NEC.",
  },
  {
    id: "RI",
    name: "Rhode Island",
    edition: 2023,
    ambientC: 31,
    ashraeMinC: -13.3,
    station: "Providence",
    note: "Rhode Island is on the 2023 NEC.",
  },
  {
    id: "ME",
    name: "Maine",
    edition: 2026,
    ambientC: 29,
    ashraeMinC: -17.7,
    ashraeStation: "Portland Jetport",
    station: "Portland",
    note: "Maine is on the 2026 NEC. Enforcement is not uniform in the smallest towns.",
  },
  {
    id: "NH",
    name: "New Hampshire",
    edition: 2023,
    ambientC: 31,
    ashraeMinC: -19.5,
    station: "Concord",
    note: "New Hampshire is on the 2023 NEC, with state amendments.",
  },
  {
    id: "NJ",
    name: "New Jersey",
    edition: 2023,
    ambientC: 33,
    ashraeMinC: -11.0,
    station: "Newark",
    note: "New Jersey is on the 2023 NEC.",
  },
  {
    id: "DE",
    name: "Delaware",
    edition: 2023,
    ambientC: 33,
    ashraeMinC: -10.6,
    ashraeStation: "New Castle",
    station: "Wilmington",
    note: "Delaware is on the 2023 NEC.",
  },
  {
    id: "MD",
    name: "Maryland",
    edition: 2020,
    ambientC: 34,
    ashraeMinC: -10.3,
    station: "Baltimore",
    note: "Maryland adopts the NEC county by county, from the 2017 edition through the 2026 edition. This tool starts at 2020. Change the edition to match the county before you size the job.",
  },
  {
    id: "DC",
    name: "District of Columbia",
    edition: 2014,
    ambientC: 34,
    ashraeMinC: -8.3,
    ashraeStation: "Reagan",
    station: "Washington",
    note: "The District of Columbia is on the 2014 NEC.",
  },
];

export function territoryById(id) {
  return TERRITORIES.find((t) => t.id === id) || null;
}
