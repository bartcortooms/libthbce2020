# The command line

`bin/study.js` runs the calculations of the [library](api.md) without writing code. An installed package has it as `npx libthbce2020`. In a checkout, run `npm ci` and `npm run build` first.

```sh
node bin/study.js --example electric
node bin/study.js --help
```

`--help` lists every example, option and format.

## Your own house

Write an example to a file, change it, and calculate it. `--compare` sets a second house beside the first on the same weather.

```sh
node bin/study.js --example shell --format input > shell.json
node bin/study.js --input shell.json --teaching --format monthly
node bin/study.js --example drawing --format input > plan.json
node bin/study.js --input plan.json --teaching --format monthly > monthly.csv
node bin/study.js --example shutters --format input > shutters.json
node bin/study.js --example electric --compare shutters.json
```

## Weather

The examples use invented weather. For your own input JSON, this synthetic weather requires an explicit `--teaching`. Use `--th-bc FILE --th-d FILE` with uncorrected local CSVs for the declared site. [Weather preparation](climate.md) explains the columns, time conventions and altitude corrections.

Keep private input files and reports in the ignored `.local/` directory.

## Hours, months and single figures

```sh
node bin/study.js --example air-air --hours 0,7,4320 --format hourly
node bin/study.js --example electric --hours 0,1,7 --only finalEnergy --format hourly > tank.csv
node bin/study.js --example pellet --only cep,cepNr --format json > primary.json
node bin/study.js --example shutters --only bbio --heat-budget --format json > budget.json
node bin/study.js --example collective --hours 0,1 --format json
node bin/study.js --example parts --format monthly
```

## More examples

```sh
node bin/study.js --example floor-cooling
node bin/study.js --example ground-source
node bin/study.js --example floor-pv
node bin/study.js --example floor-cet
node bin/study.js --example logs
node bin/study.js --example variable-flow
node bin/study.js --example gas-water
node bin/study.js --example combi
node bin/study.js --example pitched
node bin/study.js --example attic
```

The [guides](README.md#heating-hot-water-and-solar-panels) explain most of these houses.
