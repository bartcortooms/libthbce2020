// AMB-220: two zones of flats on one gas boiler (Annexe III §§8.9, 8.10, 8.17 and 9.8.3.2).
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleCombi, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { demandShare, pipesOfTwoZonesHour } from '../dist/method/core/thermal-model/zones-on-one-plant.js'
import { flatsOf, resize } from './flats-fixture.js'

const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const casesOf = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8')).cases.filter(({ expect: wanted, readings }) => wanted !== 'refused' && !readings)
const climate = teachingClimate(siteOf(exampleCombi()))
const counts = [2, 3], homes = 5
const boilerOf = ({ installation }) => installation.components.find(({ kind }) => kind === 'NATURAL_GAS_CONDENSING_COMBI_BOILER')
const pipes = { kind: 'SHARED_PIPES', homes, heatedLengthM: 100, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 30, unheatedLinearUWattsPerMK: 0.25,
  bufferThermalCoefficient: 0.8, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 80 }
const loop = { kind: 'LOOP', homes, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 }

/** Two flats that air crosses and three that it does not, of one size, on a boiler with enough or little power. */
function zonesOf(change = () => {}, sizes = [1, 1]) {
  return counts.map((count, i) => {
    const own = flatsOf(declaration(compile(exampleCombi(), climate)), count), { id } = own.building.zones[0]
    const study = JSON.parse(JSON.stringify(own).replaceAll(`"${id}"`, `"zone-${i}"`)), boiler = boilerOf(study)
    boiler.installation.homes = homes
    const [zone] = study.building.zones
    zone.infiltrationGeometry.winterTraversant = i === 0
    if (sizes[i] !== 1) resize(study, sizes[i])
    change(boiler, i, study)
    return study
  })
}
const run = (studies, options) => simulateZones(studies.map(study => compileDeclaration(study, climate)), options)
describe('probe', () => { it('runs', async () => {
  const s = zonesOf()
  const t = Date.now()
  const r = await run(s)
  console.log(Date.now() - t, r.zones.map(z => [z.dh, z.cep, z.finalEnergy].map(x => x.value ?? JSON.stringify(x))))
}, 170000) })
