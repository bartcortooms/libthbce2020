import { expect, it } from 'vitest'
import * as library from 'libthbce2020'
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'

const { compile, compileBioclimatic, exampleBbioParts, exampleCollective, exampleHouse, exampleShell, exampleSystems,
  indicators, simulate, simulateBbioParts, siteOf, teachingClimate, version } = library
const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8')

const houses = {
  ...Object.fromEntries(exampleSystems.map(system => [system, exampleHouse(system)])),
  pitched: library.examplePitched(), attic: library.exampleAttic(), drawing: library.exampleDrawing(),
  shutters: library.exampleShading(), 'floor-cooling': library.exampleFloorCooling(), 'floor-cet': library.exampleFloorCet(),
  'floor-pv': library.exampleFloorPv(), 'variable-flow': library.exampleVariableFlow(), logs: library.exampleLogs(), 'air-unit': library.exampleAirUnit(),
  combi: library.exampleCombi(), 'gas-water': library.exampleGasWater(), 'solar-water': library.exampleSolarWater(), 'extract-water': library.exampleExtractWater(), 'ground-source': library.exampleGroundSource(), 'extract-heat-pump': library.exampleExtractHeatPump(),
  'ground-cooling': library.exampleGroundCooling()
}
// Five decimals: finer than any use of a result, coarser than the last bits of another JavaScript engine.
const rounded = value => {
  if (!Number.isFinite(value)) throw new Error('An example has no result.')
  return Number(value.toFixed(5))
}

it('gives the package, its lock file and the changelog the version a report carries', () => {
  const lock = JSON.parse(read('package-lock.json'))
  expect(JSON.parse(read('package.json')).version).toBe(version)
  expect([lock.version, lock.packages[''].version]).toEqual([version, version])
  expect(/^## (.+)$/m.exec(read('CHANGELOG.md'))[1]).toBe(version)
})

// A difference here is a change in calculated results: it needs a new version. See docs/releases.md.
it('keeps the results recorded for this version', async () => {
  const results = {}
  for (const [name, house] of Object.entries(houses)) {
    const report = await simulate(compile(house, teachingClimate(siteOf(house))))
    expect(report.version).toBe(version)
    results[name] = Object.fromEntries(indicators.map(key => [key, rounded(report[key].value)]))
  }
  const shell = exampleShell(), collective = exampleCollective(), parts = exampleBbioParts()
  for (const [name, study] of [
    ['shell', compile(shell, teachingClimate(siteOf(shell)))],
    ['collective', compileBioclimatic(collective, teachingClimate(siteOf(collective)))]
  ]) results[name] = { bbio: rounded((await simulate(study)).bbio.value) }
  const building = await simulateBbioParts(parts, teachingClimate(siteOf(parts.parts[0].declaration)))
  results.parts = { bbio: rounded(building.totalBbio) }
  await expect(JSON.stringify({ version, results }, null, 2) + '\n').toMatchFileSnapshot('results.json')
}, 300000)
