# Atelier Th-BCE

**[Français](README.fr.md)** · English

Understand how the French RE2020 regulation judges a house. The Atelier calculates a house hour by hour over a year with the Th-BCE 2020 method, then shows where each result comes from: which wall loses the heat, which July afternoon counts as too hot, and why a heat pump changes Cep but not Bbio.

**[Open the Atelier online](https://bartcortooms.github.io/libthbce2020/)**. It runs in your browser, in French or English, with nothing to install and no account. Your inputs and weather files stay on your device.

[![The Atelier on arrival: Bbio, DH and Cep under their ceilings, the year’s heat flowing through the drawn house, and the 8,760 hours of the year below](docs/images/atelier.png)](https://bartcortooms.github.io/libthbce2020/)

This is an independent study tool. It is unofficial, has [known differences](docs/validation.md) from the regulatory engine and cannot certify a project. The example house is a typical new house, not a real one, and its weather is an open typical year per climate zone rather than the regulatory file.

## What you can do with it

| You want to | In the Atelier |
| --- | --- |
| See where a house gains and loses its heat | **Bbio · Building need.** The year's heat flowing through the drawn house, with what heating and cooling must add or remove |
| Understand summer discomfort | **DH · Summer discomfort.** Which hours count towards DH, by how much, and what that adds to Cep |
| Compare heating systems | **Cep · Energy used.** Electric panels, heat pumps, gas, wood and PV on the same house, from what is bought to what becomes heat |
| Look closer | The same figure over the year, over three days and during one hour, with all 8,760 hours always in sight |
| Watch a figure build up | **Watch the year add up** adds the hours up to the figure and its ceiling |
| Find what matters most | The settings stand in one list, ordered by how far each can still lower the figure on screen |
| Test a design idea | Try a choice. The page shows the figure before and after, the steps between them and the cause, and the change is kept beside the house as a variant |
| See how a figure is calculated | Beside the picture: the formula, its terms, each line of the balance, the equations of the hour and the legal reference |
| Keep or show a result | Save the study or share it with a link |

Not sure where to start? Open the first setting of the list and try its best choice: the answer explains what it changed.

## Who it is for

Anyone who wants to understand the three figures of an RE2020 study: people building or buying a house, students, architects. The page starts from pictures and plain sentences. Each choice shows the value the calculation uses, such as the U-value behind “high insulation”. Thermal engineers find the equations, conductances, residuals and raw hourly records beside each picture.

The [Atelier guide](docs/studio.md) describes the pictures, the settings, your own house as JSON and your own weather files.

## Questions it can answer

Each guide works through one question with numbers you can reproduce. The guides are in English and several use the command line.

| Question | Worked guide |
| --- | --- |
| What can I calculate before choosing equipment? | [Start with the shell](docs/shell.md) |
| Can I open a study exported by an RE2020 tool, or write one? | [Import and export the envelope of a house](docs/rsee.md) |
| What changes when the heating system changes? | [Seven editable houses](docs/houses.md) |
| Can I compare an application's shortlist? | [Thermal limits and design choices](docs/choices.md) |
| Why do shutters improve comfort but increase imports? | [Solar protection](docs/shading.md) |
| How far did one window open? | [Hourly window controls](docs/bays.md) |
| Where did the heat go in January? | [Monthly heat budget](docs/budget.md) |
| Can heating pipes and cooling equipment coexist? | [A heating floor and a separate split](docs/floor-cooling.md) |
| What changes if the water heater has no backup element? | [Independent thermodynamic cylinder](docs/floor-cet.md) |
| What changes when the heat comes from the ground? | [The same house on air and on ground](docs/ground-heat-pump.md) |
| How does outdoor reset affect radiator demand? | [Variable flow and operating temperature](docs/variable-flow.md) |
| What if hot water takes priority over heating? | [Heat-pump dispatch](docs/air-water-hour.md) |
| Why does a log stove reduce Cep but increase total imports? | [Wood and electric panels](docs/logs.md) |
| How much gas goes to the taps? | [Combi and separate water heaters](docs/gas-water.md) |
| Can the water heater use the air that ventilation removes? | [Water heater on extracted air](docs/extract-water.md) |
| How much hot water can the sun heat? | [Solar water heater](docs/solar-water.md) |
| Why does the tank charge when the taps are closed? | [Four-layer cylinder balance](docs/storage.md) |
| Which uses receive roof generation? | [Two heat pumps and PV](docs/floor-pv.md) |
| Can I declare humidity-controlled ventilation? | [Extraction with assessed values](docs/ventilation.md) |
| My house has two extraction fans. How do I declare them? | [Two or more extraction systems](docs/ventilation.md#two-or-more-extraction-systems) |
| Can I declare ventilation that only blows air in (VMI)? | [Air that is only blown in](docs/ventilation.md#air-that-is-only-blown-in) |
| What does an extra corner cost in heat loss? | [Draw a plan and inspect its surfaces](docs/drawing.md) |
| Can I describe my own house, with its neighbours and trees? | [A house described by its shape](docs/any-shape.md) |
| What changes if the heated space ends at the ceiling? | [Two storeys under a pitched roof](docs/pitched.md) |
| Can three flats share a pressure zone? | [A collective housing example](docs/collective.md) |
| How are different building uses combined? | [Home and office Bbio](docs/parts.md) |
| How do materials and windows become conductances? | [Envelope](docs/envelope.md) |
| Can I reproduce an hour after saving the results? | [Replay all three thermal cases](docs/replay.md) |
| Why does a surface warm before the room air? | [Thermal equations and replay](docs/method.md) |
| How much power brings a room to its setpoint? | [Response matrix](docs/response.md) |
| Why is the heater off despite a cold room? | [Th-B control and energy ledger](docs/bbio.md) |
| When does a hot hour count? | [Th-D temperatures and comfort](docs/comfort.md) |
| How can I find the longest hot spell in a month? | [Monthly comfort and hourly replay](docs/comfort.md#find-a-spell-of-overheating) |
| Where do official results differ from the text? | [The list, and how to calculate with it](docs/official-results.md) |
| How much do a few assumptions weigh in a summer result? | [Compare Th-D assumptions](docs/comfort-comparison.md) and [read the limitations](docs/validation.md#summer-comfort) |
| How much heat does a floor need before pipe losses? | [Room and emitter heat](docs/heating-need.md) |
| Where does the purchased energy go? | [Th-C services and PV allocation](docs/energy.md) |
| Which ceilings are available? | [Permit dates and editions](docs/editions.md) |
| How can I calculate a hundred variants while somebody waits? | [A faster Bbio, DH and Cep](docs/fast.md), experimental |
| How should I interpret a warning? | [Runtime diagnostics](docs/runtime.md) |

## What it covers

The supported end-to-end route is an ordinary metropolitan French single-family house with an explicitly declared installation. [Equal flats](docs/collective.md#summer-comfort-and-energy-of-equal-flats) with their own equipment work the same way. Th-B can also run independently for houses, a declared collective zone and separate building parts. The office exercise uses the 2022–2025 lighting convention. Coverage depends on the envelope, installed products, control declarations and edition. The [validation notes](docs/validation.md) identify known discrepancies and the limits of the evidence. Lifecycle carbon and the preparation of a regulatory filing are outside this thermal library.

The method is published in [Annexe III · Méthode de calcul Th-BCE 2020 (ministry PDF, in French)](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf) of the [arrêté du 4 août 2021](https://www.legifrance.gouv.fr/eli/arrete/2021/8/4/LOGL2107359A/jo/texte). The [reading guide](docs/decisions.md) links individual equations to the calculation, and [sources](docs/sources.md) lists every official text with its edition.

## For developers

The Atelier is built on `libthbce2020`, a TypeScript library with no runtime dependencies that runs in Node.js or a browser. Use it to run the same calculations from your own code or from the command line.

### Build it locally

Use Node.js 26 or newer in a local checkout.

```sh
npm ci
npm run studio
```

This builds the pages, serves them only on 127.0.0.1 and prints the addresses. Press Ctrl+C to stop. The first build also calculates the years behind the list of settings, which takes a few minutes. Later builds reuse them. `npm run lab` builds without serving: open **dist/studio.html** from disk, or **dist/lab.html** for a first encounter with thermal mass over two days. `npm run choices` prints a [design shortlist](docs/choices.md) with a shared climate and illustrative quotes.

### Use the library

The package is not on npm. Each [release](https://github.com/bartcortooms/libthbce2020/releases) carries an archive with the compiled library, types, CLI and guides, ready to install without a build:

```sh
npm install https://github.com/bartcortooms/libthbce2020/releases/download/v0.14.0/libthbce2020-0.14.0.tgz
```

A report gives its `version`. The [changelog](CHANGELOG.md) says what each version changes in results and in declarations, and [releases](docs/releases.md) explains how to stay on one version and why a Git address does not work. In a checkout, run `npm run build` first. Build the offline studio from a checkout.

This runs as an ES module:

```js
import { compile, exampleHouse, siteOf, teachingClimate, simulate, explain } from 'libthbce2020'

const house = exampleHouse('electric')
const climate = teachingClimate(siteOf(house))
const model = compile(house, climate)
const report = await simulate(model, { hours: [0, 7, 4320], ledger: true })

if (report.bbio?.status === 'computed') {
  console.log(report.bbio.value, report.bbio.unit)
  console.log(explain(report, 'bbio').substitution)
  console.log(report.months[0].bbio.heatingKWh)
  console.log(report.hours.bbio[1].groups[0].flows)
} else {
  console.log(report.bbio)
}
```

The example has 76 m² of reference floor area. With the synthetic climate it produces approximately 109.66 Bbio points and 5,741 kWh/year of final energy imports. These figures are useful for checking the example. They are unsuited to estimating an actual household bill.

| Report key | What it measures | Unit |
| --- | --- | --- |
| `bbio` | Th-B heating, cooling and lighting needs with conventional equipment | points |
| `dh` | Th-D summer discomfort during eligible occupied hours | °C·h |
| `finalEnergy` | Physical Th-C regulated imports across electricity, natural gas and wood after local production allocation | kWh/year |
| `cep` | Primary energy with the applicable regulatory adjustments | kWhep/m²/year |
| `cepNr` | Non-renewable primary energy | kWhep/m²/year |

[Compile](docs/api.md) a house once and choose the indicators and hours for each run. Input documents are editable plain data. A result can be computed, unsupported with named input paths, or an execution error. An omitted measure was not requested. Ceiling values are available separately when their inputs are established.

### From the command line

```sh
node bin/study.js --example electric
node bin/study.js --example shell --format input > shell.json
node bin/study.js --input shell.json --teaching --format monthly
node bin/study.js --example drawing --format input > plan.json
node bin/study.js --input plan.json --teaching --format monthly > monthly.csv
node bin/study.js --example air-air --hours 0,7,4320 --format hourly
node bin/study.js --example pellet --only cep,cepNr --format json > primary.json
node bin/study.js --example floor-cooling
node bin/study.js --example ground-source
node bin/study.js --example floor-pv
node bin/study.js --example floor-cet
node bin/study.js --example logs
node bin/study.js --example variable-flow
node bin/study.js --example gas-water
node bin/study.js --example combi
node bin/study.js --example electric --hours 0,1,7 --only finalEnergy --format hourly > tank.csv
node bin/study.js --example pitched
node bin/study.js --example attic
node bin/study.js --example collective --hours 0,1 --format json
node bin/study.js --example parts --format monthly
node bin/study.js --example shutters --only bbio --heat-budget --format json > budget.json
node bin/study.js --example shutters --format input > shutters.json
node bin/study.js --example electric --compare shutters.json
node bin/study.js --help
```

Use `--th-bc FILE --th-d FILE` with uncorrected local CSVs for the declared site. For your own input JSON, synthetic weather requires an explicit `--teaching`. [Weather preparation](docs/climate.md) explains the columns, time conventions and altitude corrections. Keep private input files and reports in the ignored `.local/` directory.

### Develop

Run `npm run check` for lint, TypeScript, unit tests and annual checks with one test worker. `npm run benchmark` measures the isolated thermal step. `npm run fast` builds the [fast Bbio](docs/fast.md), and only a change in its Rust needs it. `npm run lab` builds both browser experiments. Run resource-intensive checks within a memory-limited process group on shared machines.

The [public API](src/index.ts) brings together the thermal model, study preparation, reports and hourly observations. See the [method notes](docs/method.md) for a worked heat balance.

External validation uses [35 public tender cases](docs/validation.md#public-tenders). The repository includes an anonymous inventory and an optional local check. It excludes project files and weather data.

## License

[MIT](LICENSE) © 2025–2026 Bart Cortooms. Bring your own weather files for conventional years. The MIT licence covers the software and its examples. The bundled Figtree, Bricolage Grotesque and Source Serif 4 fonts retain their [SIL Open Font Licences](examples/studio/fonts). Tender records and conventional weather are private inputs outside this licence.
