# libthbce2020

An independent TypeScript implementation of the residential Th-BCE 2020 calculations. Study a house over 8,760 hours, change one input, then trace the difference from an annual result down to a single heat balance.

The library runs locally in Node.js or a browser, with no runtime dependencies. It is unofficial. It has known differences from the regulatory engine and cannot certify a project.

The method is published in [Annexe III · Méthode de calcul Th-BCE 2020 (ministry PDF, in French)](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf) of the [arrêté du 4 août 2021](https://www.legifrance.gouv.fr/eli/arrete/2021/8/4/LOGL2107359A/jo/texte). The [reading guide](docs/decisions.md) links individual equations to the calculations and explains the interpretation choices.

## Run an experiment

Use Node.js 22.13 or newer in a local checkout.

```sh
npm ci
npm run lab
```

For a local web address, run `npm run studio` in place of `npm run lab`. It builds the pages, serves them only on 127.0.0.1 and prints both addresses. Press Ctrl+C to stop.

Open [Atelier online](https://bartcortooms.github.io/libthbce2020/) or open **dist/studio.html** offline. Choose French or English, select a teaching house, and change a wall or window. Try predicting what happens when you double the south window area. Compare both runs, select an indicator to inspect its calculation and share the experiment with a link. See the [Atelier guide](docs/studio.md).

For a first encounter with thermal mass, open **[dist/lab.html](dist/lab.html)**. It isolates one group over two days. Vary heat capacity and heating, watch the temperatures diverge and save an hour for replay.

Run `npm run choices` for a [design shortlist](docs/choices.md) with a shared climate and illustrative quotes. Inspect why changing window opening can lower primary energy while increasing physical imports.

Both examples use invented inputs. The studio also accepts your own local weather files. No licensed years or private case data are distributed.

## Use the library

After `npm run build`, run this as an ES module in the checkout. The package is private and unpublished. To install in a second local project, run `mkdir -p .local && npm pack --pack-destination .local` here. In the other project run `npm install /path/to/libthbce2020/.local/libthbce2020-0.2.0.tgz`. The archive contains the compiled library, types, CLI, guides and license. Build the offline studio from a checkout.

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

The example has 76 m² of reference floor area. With the synthetic climate it produces approximately 109.20 Bbio points and 5,744 kWh/year of final energy imports. These figures are useful for checking the example. They are unsuited to estimating an actual household bill.

| Report key | What it measures | Unit |
| --- | --- | --- |
| `bbio` | Th-B heating, cooling and lighting needs with conventional equipment | points |
| `dh` | Th-D summer discomfort during eligible occupied hours | °C·h |
| `finalEnergy` | Physical Th-C regulated imports across electricity, natural gas and wood after local production allocation | kWh/year |
| `cep` | Primary energy with the applicable regulatory adjustments | kWhep/m²/year |
| `cepNr` | Non-renewable primary energy | kWhep/m²/year |

[Compile](docs/api.md) a house once and choose the indicators and hours for each run. Input documents are editable plain data. A result can be computed, unsupported with named input paths, or an execution error. An omitted measure was not requested. Ceiling values are available separately when their inputs are established.

## From the command line

```sh
node bin/study.js --example electric
node bin/study.js --example shell --format input > shell.json
node bin/study.js --input shell.json --teaching --format monthly
node bin/study.js --example drawing --format input > plan.json
node bin/study.js --input plan.json --teaching --format monthly > monthly.csv
node bin/study.js --example air-air --hours 0,7,4320 --format hourly
node bin/study.js --example pellet --only cep,cepNr --format json > primary.json
node bin/study.js --example floor-cooling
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

## Explore the method

| Question | Worked guide |
| --- | --- |
| What can I calculate before choosing equipment? | [Start with the shell](docs/shell.md) |
| What changes when the heating system changes? | [Seven editable houses](docs/houses.md) |
| Can I compare an application's shortlist? | [Thermal limits and design choices](docs/choices.md) |
| Why do shutters improve comfort but increase imports? | [Solar protection](docs/shading.md) |
| How far did one window open? | [Hourly window controls](docs/bays.md) |
| Where did the heat go in January? | [Monthly heat budget](docs/budget.md) |
| Can heating pipes and cooling equipment coexist? | [A heating floor and a separate split](docs/floor-cooling.md) |
| What changes if the water heater has no backup element? | [Independent thermodynamic cylinder](docs/floor-cet.md) |
| How does outdoor reset affect radiator demand? | [Variable flow and operating temperature](docs/variable-flow.md) |
| What if hot water takes priority over heating? | [Heat-pump dispatch](docs/air-water-hour.md) |
| Why does a log stove reduce Cep but increase total imports? | [Wood and electric panels](docs/logs.md) |
| How much gas goes to the taps? | [Combi and separate water heaters](docs/gas-water.md) |
| Why does the tank charge when the taps are closed? | [Four-layer cylinder balance](docs/storage.md) |
| Which uses receive roof generation? | [Two heat pumps and PV](docs/floor-pv.md) |
| What does an extra corner cost in heat loss? | [Draw a plan and inspect its surfaces](docs/drawing.md) |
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
| Why does a summer result differ from another calculation? | [Compare Th-D assumptions](docs/comfort-comparison.md) and [read the limitations](docs/validation.md#summer-comfort) |
| How much heat does a floor need before pipe losses? | [Room and emitter heat](docs/heating-need.md) |
| Where does the purchased energy go? | [Th-C services and PV allocation](docs/energy.md) |
| Which ceilings are available? | [Permit dates and editions](docs/editions.md) |
| How should I interpret a warning? | [Runtime diagnostics](docs/runtime.md) |

## Scope and development

The supported end-to-end route is an ordinary metropolitan French single-family house with an explicitly declared installation. Th-B can also run independently for houses, a declared collective zone and separate building parts. The office exercise uses the 2022–2025 lighting convention. Coverage depends on the envelope, installed products, control declarations and edition. The [validation notes](docs/validation.md) identify known discrepancies and the limits of the evidence. Lifecycle carbon and the preparation of a regulatory filing are outside this thermal library.

Run `npm run check` for lint, TypeScript, unit tests and annual checks with one test worker. `npm run benchmark` measures the isolated thermal step. `npm run lab` builds both browser experiments. Run resource-intensive checks within a memory-limited process group on shared machines.

The [public API](src/index.ts) brings together the thermal model, study preparation, reports and hourly observations. See the [method notes](docs/method.md) for a worked heat balance.

External validation uses [27 public tender cases](docs/validation.md#public-tenders). The repository includes an anonymous inventory and an optional local check. It excludes project files and weather data.

## License

[MIT](LICENSE) © 2025–2026 Bart Cortooms. Bring your own weather files for conventional years. The MIT licence covers the software and its examples. The bundled IBM Plex Sans and Source Serif 4 fonts retain their [SIL Open Font Licences](examples/studio/fonts). Tender records and conventional weather are private inputs outside this licence.
