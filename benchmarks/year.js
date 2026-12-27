// How long a year takes in the example houses, for each figure on its own and for all that the Atelier asks for at once.
// node benchmarks/year.js [rounds]. The build of `npm run build` is timed.
import { readFileSync } from 'node:fs'
import { compile, compileDeclaration, compileShape, declaration, exampleHouse, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { flatsOf } from '../tests/flats-fixture.js'

const rounds = Number(process.argv[2] ?? 7)
const climateOf = house => teachingClimate(siteOf(house))
const compiled = house => compile(house, climateOf(house))
const electric = compiled(exampleHouse('electric'))
const flats = flatsOf(declaration(electric), 3)
const combined = JSON.parse(readFileSync(new URL('../examples/combined-house.json', import.meta.url), 'utf8'))
const studies = {
  electric,
  'heat pump': compiled(exampleHouse('air-water')),
  'three flats': compileDeclaration(flats, climateOf(flats)),
  'combined house': compileShape(combined, climateOf(combined))
}
const days = Array.from({ length: 8760 }, (_, hour) => Math.floor(hour / 24))
const requests = {
  Bbio: { indicators: ['bbio'] },
  DH: { indicators: ['dh'] },
  'Cep, with its DH': { indicators: ['cep'] },
  'all, every hour': { hours: 'all', heatBudget: true, heatBudgetDays: days }
}

async function elapsed(study, request) {
  const start = performance.now()
  await simulate(study, request)
  return performance.now() - start
}

const table = {}
for (const [name, study] of Object.entries(studies)) {
  table[name] = {}
  for (const [figure, request] of Object.entries(requests)) {
    for (let warm = 0; warm < 2; warm++) await elapsed(study, request)
    const times = []
    for (let round = 0; round < rounds; round++) times.push(await elapsed(study, request))
    table[name][figure] = Math.round(times.sort((a, b) => a - b)[Math.floor(rounds / 2)])
  }
}
console.log(process.version, `median of ${rounds}, in ms`)
console.table(table)
