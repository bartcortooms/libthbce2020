// Sixty variants of one house on one climate object, everything included. Usage: node test/speed.js
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { fastBbio } from '../index.js'
import { climateOf, T, wasm } from './compare.js'
import { randomHouse } from './random-house.js'
const example = T.exampleHouse('electric'), base = T.bioclimaticDeclaration(T.compile(example, T.teachingClimate(T.siteOf(example))))
const { house } = randomHouse(3, base), climate = await climateOf(house), bytes = readFileSync(wasm)
const variants = Array.from({ length: 60 }, (_, k) => {
  const variant = structuredClone(house)
  for (const wall of variant.building.envelope.walls) wall.uValue *= 0.7 + k / 100
  for (const window of variant.building.envelope.windows) window.orientation = (k % 12) * 30
  return variant
})
const time = work => { const start = performance.now(); const value = work(); return [performance.now() - start, value] }
const start = performance.now(), fast = await fastBbio(bytes), opened = performance.now() - start
const [compiled, studies] = time(() => variants.map(variant => T.withBbioProfile(T.compileBioclimatic(variant, climate), 'closest')))
const [first] = time(() => fast.bbio(studies[0]))
const [all] = time(() => studies.forEach(study => fast.bbio(study)))
const one = performance.now(); await T.simulate(studies[0], { indicators: ['bbio'] })
console.log({ fileBytes: bytes.length, gzipped: gzipSync(bytes, { level: 9 }).length, openMs: opened, prepareSixtyByLibraryMs: compiled, firstMs: first, sixtyMs: all, eachMs: all / 60, libraryOneMs: performance.now() - one })
