# Venture Home wire sizing

A static, phone-friendly wizard that sizes the AC run and the string or branch conductors for a Venture Home residential solar job. It runs in the browser. There is no server.

It is a design aid for Venture Home designers, electricians, and the engineering team. It is not a substitute for the National Electrical Code, the manufacturer instructions, the authority having jurisdiction, or the plan set.

## Run it locally

The page is an ES module, so open it from a local web server rather than as a file on disk.

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

## Tests

The sizing math is in `js/engine.js` and `js/job.js`. Tests use the Node test runner. No packages are installed.

```bash
node --import ./tests/register-hook.js --test tests/*.test.js
```

Covered cases include:

- 51 × IQ8HC at 1.60 A = 81.6 A, × 1.25 = 102 A. 3 AWG copper fails the 75°C check (100 A). 2 AWG copper (115 A at 75°C) on a 110 A device passes.
- 48 × IQ8HC, 3 AWG copper, 100 A device, 2 current-carrying conductors, 31–35°C, passes.
- 4 and 6 current-carrying conductors (both 80%), a hotter ambient, and the rooftop adder.
- Enphase branches fixed at a 20 A 2-pole breaker, with a 10 AWG copper floor.
- A Tesla PV string at 125% of Isc, then 125% again.

## What the wizard asks

One question per screen, with Back and Next. The progress bar names the section.

1. **System setup.** Enphase or Tesla, then the inverter, then how many panels. The next screens are the module brand and model. Qcells Q.TRON 435 W is selected by default. Inside JA Solar, the 440 W model is first. Specs fill in from the datasheet and stay read-only, with an Edit link and an Other / custom choice for a module that is not listed. The app then fills in the minimum number of micros, Solar Inverters, or Powerwall 3 units, with a one-line reason, and you can override it with + or −. A count below that minimum shows a warning. Enphase is one micro per panel, split into 20 A branches. A Q.TRON AC module uses the integrated micro printed on its datasheet. Tesla string length uses the module Vmp inside the MPPT window, and the cold open-circuit voltage from the Voc temperature coefficient and the state's ASHRAE 99.6% heating dry-bulb (690.7). Powerwall expansion kits default to 0. On Powerwall 3, AC coupling is a Yes/No; only Yes asks for that inverter's panels and module. Batteries are asked only for Enphase and for a Tesla Solar Inverter. The state suggests the edition and a design temperature. Both can be changed.
2. **Feeder run** (combiner or inverter to the disconnect and interconnection). Which output is on that run, only if there are batteries. Then how it lands, conductor, terminals, insulation, conduit, outdoor temperature, whether that run is on the roof, other circuits in the conduit from the combiner to the interconnection, and an optional length. The feeder always includes a neutral, counted as a current-carrying conductor and in the fill, the same size as the ungrounded conductors.
3. **Roof run** (array down to the combiner or inverter). Enphase branch grouping, or one Tesla or Powerwall string at a time (each string is its own pair into an MPPT, with no overcurrent device). Then how that conduit is routed: across the roof surface, or through the attic. A roof-surface run asks whether the conduit is at least 7/8 in. above the roof; the usual answer is no, and the 33°C adder applies. An attic run has no rooftop adder and starts at the outdoor design temperature plus 20°C, which you can change. Then how many of those circuits share the conduit, anything else in that conduit, and an optional length. Roof-run, branch, and string conduits do not include a neutral. A Powerwall circuit includes a neutral only when that circuit is in the feeder conduit; on its own it is L1, L2, and the equipment ground.
4. **Results.**

EMT is the default conduit. The results headline always shows the EMT size, and Venture Home does not recommend smaller than 1 in. EMT on any run. If Chapter 9 fill allows 1/2 or 3/4 in., the result is still 1 in., with a note that fill would have allowed the smaller size. A larger fill result is used as calculated. PVC Schedule 40, PVC Schedule 80, RMC, and LFMC are optional.

## Results

The top of the results screen is the three answers for the feeder run (combiner to interconnection), then the same three for the roof run (array to combiner):

- wire size
- overcurrent device
- EMT trade size

Under that is the derating breakdown (ambient factor, rooftop adder, current-carrying conductor count, adjustment factor, and the resulting ampacity), both checks, the equipment ground, fill, the 120% rule or the supply-side note, and the data-sheet citation for each current. Copy and print are on the results screen.

## How a conductor is chosen

For an inverter or battery output, the maximum current is the sum of the continuous AC output currents.

For a Tesla PV string, the maximum current is 125% of module Isc times the number of strings in parallel (690.8(A)). The terminal check and the overcurrent device use 125% of that current again (690.8(B)).

Then, for every run:

1. Required ampacity for the terminals is 125% of the maximum current (690.8(B), 705.28 on 2020 and later, 705.60 on 2014 and 2017). The overcurrent device is the next standard size at or above that value (240.6(A)), unless the run is an Enphase branch.
2. Termination check (110.14(C)): the 75°C column, or the 60°C column if you chose 60°C terminals, with no derating, must be at least the 125% current.
3. Along the run, start in the 90°C column for THWN-2 or XHHW-2.
   - Ambient correction from the 30°C table: 310.15(B)(1) on 2020 and later, 310.15(B)(2)(a) on 2014 and 2017. The temperature starts at the state design value (a rounded ASHRAE 2% cooling temperature) and can be overridden.
   - Rooftop adder, applied before the correction factor is chosen. 2014 uses the distance table in 310.15(B)(3)(c). 2017 uses 310.15(B)(3)(c), and 2020, 2023, and 2026 use 310.15(B)(2): add 33°C when the bottom of the raceway is less than 7/8 in. above the roof. XHHW-2 is exempt.
   - More than three current-carrying conductors: 310.15(C)(1) on 2020 and later, 310.15(B)(3)(a) on 2014 and 2017. The count is automatic: 2 per Enphase branch or DC string in the conduit, 2 per battery or Powerwall circuit in the conduit (3 when that Powerwall circuit is in the feeder conduit, because its neutral counts), 2 per other circuit you enter, plus the feeder neutral. Roof runs have no neutral. The equipment ground does not count. A raceway of 24 in. or less does not take this adjustment.
4. The derated ampacity must cover the maximum current, and the overcurrent device must protect it. Next-size-up (240.4(B)) is allowed only when the ampacity falls between two standard sizes and the device is 800 A or less. 240.4(D) still caps 14, 12, and 10 AWG.
5. The smallest conductor that passes both checks is used. A supply-side connection on 2020 and later is then raised to at least 6 AWG copper or 4 AWG aluminum (705.11(B)) if the math allowed something smaller.

Enphase branch circuits are fixed at a 20 A 2-pole breaker. That is a Venture Home standard. The branch is still checked against the data sheet maximum for a 20 A circuit (for example, IQ8HC is 10 at 240 V and 9 at 208 V). Going past that maximum shows a warning. Branch and string copper is never smaller than 10 AWG, even when the code math would allow 12 or 14 AWG. That floor is a company standard, not an NEC rule. The wire is raised above 10 AWG only when the checks require it.

The equipment ground is Table 250.122 from the overcurrent device, increased when the ungrounded conductors are increased in size, and not larger than those conductors. Conduit fill is Chapter 9, Tables 1, 4, and 5, with one equipment ground in the pipe. Load-side connections show the backfeed breaker allowed by the 120% rule (705.12). Supply-side length notes follow the edition: 705.31 within 10 ft on 2014 and 2017; no explicit length limit on 2023; 10 ft inside a dwelling on 2020 and 2026.

Voltage drop is informational. It uses the operating current, K = 12.9 for copper and 21.2 for aluminum, and the one-way length you enter.

## Device currents

Currents are the maximum continuous output current from the data sheets in the project notes. They are stored in `js/data/devices.js` with the document id and date.

| Device | 240 V current | Per 20 A branch | Document |
|---|---|---|---|
| IQ8 | 1.0 A | 16 | DSH-00207-7.0, July 2026 |
| IQ8+ | 1.23 A | 13 | DSH-00207-7.0, July 2026 |
| IQ8M | 1.35 A | 11 | DSH-00243-3.0, December 2024 |
| IQ8A | 1.45 A | 11 | DSH-00243-3.0, December 2024 |
| IQ8AC | 1.45 A (1.66 A at 208 V) | 11 (9 at 208 V) | DSH-00046-6.0, August 25, 2025 |
| IQ8MC | 1.33 A (1.49 A at 208 V) | 12 (10 at 208 V) | DSH-00049-7.0, July 20, 2026 |
| IQ8H-240 | 1.58 A | 10 | DSH-00241-4.0, August 27, 2025 |
| IQ8H-208 | 1.73 A at 208 V | 9 | DSH-00242-4.0, August 2025 |
| IQ8HC | 1.60 A (1.73 A at 208 V) | 10 (9 at 208 V) | DSH-00047-10.0, July 30, 2026 |
| IQ8X | 1.60 A (1.73 A at 208 V) | 10 (9 at 208 V) | DSH-00185-8.0, July 24, 2026 |
| IQ8P | 1.98 A | 8 | DSH-00058-4.0, October 27, 2025 |
| IQ9N | 1.78 A (1.95 A at 208 V) | 9 (8 at 208 V) | DSH-00799-1.0, December 1, 2025 |
| IQ9N-HPB | 1.83 A (2.0 A at 208 V) | 8 | DSH-00911-1.0, January 12, 2026 |
| IQ Battery 5P | 16 A | 1 | DSH-00010-11.0, May 6, 2025 |
| IQ Battery 10C | 29.5 A | — | DSH-00565-10.0, July 22, 2026 |
| Tesla Solar Inverter | 32 / 24 / 21 / 16 A | — | Datasheet, October 25, 2024 |
| Powerwall 3 | 48 A default | — | Datasheet, 2024 issue in the project file |

The older Venture Home cheat sheet used 1.58 A for the IQ8HC. The July 2026 IQ8HC sheet is 1.60 A. This tool uses 1.60 A. 1.58 A is the IQ8H-240.

Module power, Isc, and voltage windows shown for the microinverters are the limits printed on those same sheets.

## Modules

The module list is the panels Venture Home installs. The default is Qcells Q.TRON BLK M-G2+ 435 W. Inside JA Solar, JAM54D40 440/GB is first. JA Solar models should be confirmed with Zach before a job relies on them: the electrical values are from the global JAM54D40 GB sheet on jasolar.com, which is UL-marked, and not from a separate US all-black datasheet.

| Module | Pmax | Voc | Isc | Vmp | Imp | βVoc | Source |
|---|---|---|---|---|---|---|---|
| Q.TRON BLK M-G2+ 425/430/435/440 W | 425–440 W | 39.03–39.88 V | 13.66–13.90 A | 32.74–33.33 V | 12.98–13.20 A | −0.24 %/K | Q.TRON_BLK_M-G2+_series_DCA_420-440_2026-04_Rev02_NA |
| Q.TRON AC 425/430/435/440 W | same DC row as the BLK M-G2+ bin | same | same | same | same | −0.24 %/K | Q.TRON_AC_MODULE_series_DCA_420-440_2026-08_Rev03_NA. Integrated micro Q.MI.349B-G1, 1.45 A, 349 VA, 11 per 20 A branch |
| JAM54D40 420/425/430/435/440/445 GB | 420–445 W | 38.28–39.65 V | 13.65–13.90 A | 32.38–33.64 V | 12.97–13.23 A | −0.260 %/°C | JAM54D40 GB, Global-EN-20240314A, jasolar.com |

Q.TRON 435 W STC is 435 W, 39.60 V Voc, 13.82 A Isc, 33.14 V Vmp, 13.13 A Imp. JAM54D40 440/GB STC is 440 W, 39.38 V Voc, 13.85 A Isc, 33.37 V Vmp, 13.18 A Imp. The August 2026 Q.TRON AC sheet names the micro Q.MI.349B-G1. It does not name an Enphase IQ8. Branch sizing uses the micro on that sheet.

## Values to treat carefully

These are called out in the results when they apply.

- Powerwall 3 configurable outputs of 24 A, 31.7 A, 41.7 A, and the 64 A off-grid setting are in the Powerwall 3 System Design Guide (rev 1.16, November 16, 2026), Table 1. The attached datasheet page lists a single maximum continuous current of 48 A. The 64 A setting is off-grid only and still requires an 80 A breaker and conductors sized for 64 A.
- The attached 2024 Powerwall 3 datasheet lists MPPT voltage 150–480 V DC, 13 A Imp, and 15 A Isc per MPPT (26 A / 30 A jumpered). The design guide uses a 60–550 V string check and mentions units labeled 15 A Imp. Those two documents do not match. String limits in the tool follow the attached datasheet, and the screen says so.
- A Powerwall 3 Expansion has no inverter and adds no AC current. That is from the System Design Guide. The attached 2024 datasheet extract does not include the Expansion.
- IQ Battery 3, 10, 3T, 10T, 10CS, and G5 are not in the attached data sheets, so they are not in the picker.
- Module Isc for a Tesla string is whatever you type. It is not invented from the inverter sheet.
- Design temperatures are rounded ASHRAE 2% cooling values for one station in each territory (about 33–35°C for the New Jersey, Pennsylvania, Maryland, and similar offices, cooler in Maine and New Hampshire). Change the number for the site.
- Maryland does not have one statewide NEC edition. The tool starts at the 2020 NEC and tells you to match the county. New York City is the 2025 NYC Electrical Code, based on the 2020 NEC with local amendments.
- LFMC fill is only tabulated here through 2 in. A larger LFMC size has to be taken from Chapter 9, Table 4.
- Territory editions are a late-2026 snapshot: PA 2020, NY 2023, NYC 2020, MA 2026 (527 CMR 12), OH 2023, CT 2020, RI 2023, ME 2026, NH 2023, NJ 2023, DE 2023, MD default 2020, DC 2014.

## Deploy to GitHub Pages

`.github/workflows/pages.yml` publishes the repository root with GitHub Actions when `main` is pushed.

One-time setup in the repository settings: Pages → Build and deployment → Source: GitHub Actions.

The site URL will look like `https://<user>.github.io/Solar-Wire-Sizing-/`. Paths in the page are relative, so the project-site prefix works.

`.github/workflows/test.yml` runs the unit tests on every push and pull request.

## Layout

```
index.html          wizard page
css/styles.css      Venture Home colors and type
js/app.js           screens
js/engine.js        two-check sizing
js/job.js           turns answers into the two runs
js/data/devices.js  nameplate currents and limits
js/data/nec.js      ampacity, correction, fill numbers
js/data/states.js   territory edition and design temperature
assets/             wordmark
tests/engine.test.js
```

Code sections are cited by number. The data files hold the numeric table values the math needs, not the code text.
