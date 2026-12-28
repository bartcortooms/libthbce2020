// Sixty variants of one house on one climate object, everything included. Usage: node test/speed.js
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { fastBbio } from '../index.js'
import { T, wasm } from './compare.js'
import { yearsAt } from './compare-dh.js'
import { randomEnergy } from './compare-cep.js'

/** The same house with walls and windows that differ. */
const variantsOf = house => Array.from({ length: 60 }, (_, k) => {
  const variant = structuredClone(house)
  for (const wall of variant.building.envelope.walls) wall.uValue *= 0.7 + k / 100
  for (const window of variant.building.envelope.windows) window.orientation = (k % 12) * 30
  return variant
})
const round = ms => Math.round(ms * 10) / 10
const time = work => { const start = performance.now(), value = work(); return [round(performance.now() - start), value] }

const bytes = readFileSync(wasm)
console.log({ fileBytes: bytes.length, gzipped: gzipSync(bytes, { level: 9 }).length })
// Electric heaters with an electric tank and panels, a heat pump on radiators, and a gas boiler.
for (const seed of [2, 14, 13]) {
  const house = randomEnergy(seed, 'extract'), variants = variantsOf(house), { compileDeclaration } = T
  const report = { equipment: house.installation.components.map(({ kind }) => kind).join(' ') }
  for (const [indicator, of] of [['bbio', T.withBbioProfile], ['dh', T.withComfortProfile], ['cep', (study, name) => T.withEnergyProfile(T.withComfortProfile(study, name), name)]]) {
    const climate = await yearsAt(house, true), fast = await fastBbio(bytes)
    const [prepareMs, studies] = time(() => variants.map(variant => of(compileDeclaration(variant, climate), 'closest')))
    const [firstMs] = time(() => fast[indicator](studies[0]))
    const [othersMs] = time(() => { for (const study of studies.slice(1)) fast[indicator](study) })
    const start = performance.now()
    await T.simulate(studies[0], { indicators: indicator === 'cep' ? ['cep', 'cepNr'] : [indicator] })
    report[indicator] = { allSixtyMs: round(prepareMs + firstMs + othersMs), prepareMs, firstMs, eachOfTheOthersMs: round(othersMs / 59), libraryOneMs: round(performance.now() - start) }
  }
  console.log(report)
}
