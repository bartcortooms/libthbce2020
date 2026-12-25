// AMB-116 to AMB-119. A separate hot water tank outside the heated rooms.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, simulate, siteOf, teachingClimate, tryCompile, withComfortProfile } from '../dist/index.js'
import { prepareTankPlace } from '../dist/method/core/thermal-model/tank-place.js'
import { calculateDhStorageSecondaryDistributionHour } from '../dist/method/core/thermal-model/dh-domestic-hot-water.js'

const vectors = name => JSON.parse(readFileSync(new URL('../spec/vectors/' + name + '.json', import.meta.url), 'utf8'))
const climate = teachingClimate(siteOf(exampleHouse('electric')))
const space = b => ({ kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: b, source: 'test' })
const water = {
  electric: () => exampleHouse('electric').installation.domesticHotWater,
  'heat pump': () => exampleHouse('air-air').installation.domesticHotWater
}
/** The same electric house with either tank. `inside` and `outside` are lengths of pipe in metres. */
function house(kind, location, { inside, outside } = {}) {
  const result = exampleHouse('electric'), hotWater = globalThis.structuredClone(water[kind]())
  Object.assign(hotWater, { location })
  if (inside !== undefined) hotWater.secondary.heatedPipeLength = inside
  if (outside !== undefined) hotWater.secondary.outsidePipe = { length: outside }
  result.installation.domesticHotWater = hotWater
  if (kind === 'heat pump') result.scenario.actualEquipment.domesticHotWater = 'HEAT_PUMP_STORAGE'
  return result
}
const run = (declared, options = { hours: 'all' }) => simulate(compile(declared, climate), options)
const kinds = Object.keys(water)
const secondary = (given, i, length) => ({ kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', groupId: 'g', networkId: 'n', storageAssemblyId: 'a',
  heatedPipeLength: length, pipeInternalDiameter: given.D_int_2nd_e[i], identicalNetworks: given.nb_dist_2nd_e[i], distributionTemperature: given.theta_2nd_e[i],
  outsidePipe: { length: given.L_hvc_2nd_e[i] }, primaryNetwork: 'NONE', greywaterRecovery: 'NONE', drawSchedule: 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND' })

describe('the surroundings of a separate tank against the specification', () => {
  // A generation for hot water only is in neither season of its own (Eq. 839). The library has no shared solar collectors.
  const around = vectors('air-around-the-generation').cases.filter(({ given: g, readings, expect: wanted }) => !readings && wanted !== 'refused' &&
    g.Aut_ch === 0 && g.Aut_fr === 0 && g.collecteurs_partages === 'no' && g.b_therm >= 0)
  it.each(around)('$id', ({ given, expect: wanted }) => {
    const inside = given.position === 'inside', pipes = { outsidePipe: inside ? 'NONE' : { length: 1 } }
    const place = prepareTankPlace(inside ? 'HEATED_VOLUME' : space(given.b_therm), pipes, 23)
    expect(place.ambient(given.theta_ext) - 273.15).toBeCloseTo(wanted.theta_amb, 9)
  })
  it('compares tanks on both sides', () => {
    expect(new Set(around.map(({ given }) => given.position)).size).toBe(2)
    expect(around.length).toBeGreaterThan(12)
  })

  const pipes = vectors('hot-water-pipes-of-a-group').cases.filter(item => item.expect !== 'refused' && !item.readings && item.given.Usage_number === '1')
    .flatMap(({ id, given, expect: wanted }) => given.Q_w_em.map((_, i) => ({ id: `${id}, emitter ${i + 1}`, given, wanted, i })))
    .filter(({ given, wanted, i }) => given.nb_dist_2nd_e[i] === 1 && given.D_int_2nd_e[i] > 0 && given.theta_2nd_e[i] >= 40 && given.b_therm[i] >= 0 &&
      given.b_therm[i] <= 1 && wanted.phi_pertes_hvc_2nd_e && wanted.L_vc_2nd_e)
  it.each(pipes)('pipes: $id', ({ given, wanted, i }) => {
    const declared = secondary(given, i, wanted.L_vc_2nd_e[i]), place = prepareTankPlace(space(given.b_therm[i]), declared, 23), air = given.theta_i + 273.15
    const found = place.withOutsidePipe(calculateDhStorageSecondaryDistributionHour(place.insidePipes, { hour: 2, groupId: 'g', meanAirTemperature: air,
      drawOccurred: given.Q_w_em[i] !== 0, previousDraw: { endHour: 1, occurred: given.Q_w_em_1[i] !== 0 } }), air, given.theta_ext)
    const inside = wanted.phi_pertes_vc_2nd_e[i], outside = wanted.phi_pertes_hvc_2nd_e[i]
    expect(found.outsidePipeLoss).toBeCloseTo(outside, 6)
    expect(found.pipeLoss).toBeCloseTo(inside + outside, 6)
    // Only 60 % of what is lost in the rooms comes back.
    expect(found.recoveredForNextHour.convective + found.recoveredForNextHour.radiative).toBeCloseTo(0.6 * inside, 6)
    expect(found.unrecoveredLoss).toBeCloseTo(0.4 * inside + outside, 6)
  })
  it('compares enough pipes', () => expect(pipes.filter(({ wanted, i }) => wanted.phi_pertes_hvc_2nd_e[i] > 0).length).toBeGreaterThan(5))
})

describe.each(kinds)('a year with the %s tank in an unheated space', kind => {
  it('follows the air of the space, closes its balance and gives the rooms nothing', async () => {
    // Without pipes in the rooms, any heat that reaches them would come from the tank or from the pipe outside.
    const [mild, cold] = await Promise.all([0, 1].map(b => run(house(kind, b ? 'OUTDOORS' : space(0), { inside: 0, outside: 3 }))))
    for (const [report, b] of [[mild, 0], [cold, 1]]) {
      const { energy, comfort } = report.hours
      expect(energy).toHaveLength(8760)
      let residual = 0, around = 0, recovered = 0
      for (const row of energy) {
        residual = Math.max(residual, Math.abs(row.storage.conservationResidualWh))
        around = Math.max(around, Math.abs(row.storage.ambientC - (b * row.outdoorC + (1 - b) * 23)))
      }
      for (const row of comfort) recovered = Math.max(recovered, Math.abs(row.hotWaterRecovery.convectiveW), Math.abs(row.hotWaterRecovery.radiativeW))
      expect(residual).toBeLessThan(1e-6)
      expect(around).toBeLessThan(1e-9)
      expect(recovered).toBe(0)
    }
    // So the rooms are the same to the last bit, whatever the tank loses.
    expect(cold.hours.energy.map(row => row.usefulHeatingWh)).toEqual(mild.hours.energy.map(row => row.usefulHeatingWh))
    expect(cold.hours.comfort.map(row => row.operativeC)).toEqual(mild.hours.comfort.map(row => row.operativeC))
    expect(cold.bbio.value).toBe(mild.bbio.value)
    expect(cold.dh.value).toBe(mild.dh.value)
    expect(cold.cep.value).toBeGreaterThan(mild.cep.value)
  }, 180_000)

  it('loses more than inside, where a part of it warms the rooms', async () => {
    const inside = await run(house(kind, 'HEATED_VOLUME', { inside: 0 })), outside = await run(house(kind, space(0), { inside: 0, outside: 0 }))
    const total = (report, value) => report.hours.energy.reduce((sum, row) => sum + value(row), 0)
    // With b = 0 the air around the tank is that of a tank inside, and a pipe of 0 m loses nothing: the tank itself lives the same year.
    expect(outside.hours.energy.map(row => row.storage)).toEqual(inside.hours.energy.map(row => row.storage))
    expect(outside.bbio.value).toBe(inside.bbio.value)
    expect(total(outside, row => row.usefulHeatingWh)).toBeGreaterThan(total(inside, row => row.usefulHeatingWh))
    expect(inside.hours.comfort.some(row => row.hotWaterRecovery.convectiveW > 0)).toBe(true)
    expect(inside.assumptions.some(({ source }) => source === 'AMB-116')).toBe(false)
  }, 180_000)
})

describe('a tank outside, by hand', () => {
  it('loses UA times the difference with the air of the space', async () => {
    const { energy } = (await run(house('electric', space(0.7), { outside: 3 }), { indicators: ['finalEnergy'], hours: 'all' })).hours
    // Table 282: 200 L standing. Qpr = 0.224 + 0.0663 · 200^(2/3) kWh a day, over 45 K and 24 h (Eq. 1768).
    const ua = (0.224 + 0.0663 * 200 ** (2 / 3)) * 1000 / (24 * 45)
    for (const i of [1, 24, 700, 4000, 8759]) {
      const before = energy[i - 1].storage.zoneTemperaturesC.reduce((sum, value) => sum + value, 0) / 4
      expect(energy[i].storage.signedStandingLossWh).toBeCloseTo(ua * (before - 0.7 * energy[i].outdoorC - 0.3 * 23), 6)
    }
  }, 60_000)

  it('adds the loss of the pipe to the hot water asked of the tank', async () => {
    const rows = async outside => (await run(house('electric', space(1), { inside: 0, outside }), { indicators: ['finalEnergy'], hours: 'all' })).hours.energy
    const [none, three] = [await rows(0), await rows(3)]
    // 3 m of 12 mm: 0.339 L. Three cold plugs in the first hour of draws, two thirds of that in the next (Eqs. 1730, 1731 and 1733).
    const litres = 3 * Math.PI * 0.006 ** 2 * 1000
    let compared = 0
    for (const [i, row] of three.entries()) {
      const drawn = none[i].ecsWaterWh > 0, factor = !drawn ? 0 : none[i - 1]?.ecsWaterWh > 0 ? 2 / 3 : 1
      if (i === 0) continue
      expect(row.ecsPipeLossWh - none[i].ecsPipeLossWh).toBeCloseTo(1.163 * litres * Math.max(0, 53 - row.outdoorC) * 3 * factor, 6)
      compared += Number(drawn)
    }
    expect(compared).toBeGreaterThan(1000)
  }, 60_000)
})

describe('what a report says', () => {
  it('names what is not counted', async () => {
    const said = async (kind, location) => (await run(house(kind, location, { outside: 2 }), { indicators: ['dh'] })).assumptions.filter(({ source }) => /AMB-11[6-9]/.test(source))
    const [electric, pump, outdoors] = [await said('electric', space(0.9)), await said('heat pump', space(0.9)), await said('heat pump', 'OUTDOORS')]
    expect(electric.map(({ source }) => source)).toEqual(['AMB-116'])
    expect(electric[0].description).toContain('b = 0.9 (test)')
    expect(pump.map(({ source }) => source)).toEqual(['AMB-116', 'AMB-118', 'AMB-119'])
    expect(pump[2].inputPath).toMatch(/\.system\.generator\.ducting$/)
    expect(pump[2].description).toContain('extra electricity of its fan')
    expect(pump[1].description).toContain('cold air')
    expect(outdoors.map(({ source }) => source)).toEqual(['AMB-116'])
  }, 60_000)

  it('keeps the place in the expanded declaration', async () => {
    for (const kind of kinds) {
      const study = compile(house(kind, space(0.8), { outside: 2 }), climate), expanded = declaration(study)
      expect((await simulate(compileDeclaration(expanded, climate))).cep.value).toBe((await simulate(study)).cep.value)
      const other = globalThis.structuredClone(expanded), { system } = other.installation.components.find(component => component.system?.location)
      system.location.bufferThermalCoefficient = 2
      const refusal = () => compileDeclaration(other, climate).preflight.dh.issues[0]
      expect(refusal().path).toMatch(/\.system\.location\.bufferThermalCoefficient$/)
      if (kind !== 'heat pump') continue
      system.location.bufferThermalCoefficient = 0.5
      expect(refusal().message).toContain('same place')
    }
  }, 120_000)

  it('mixes 20 °C instead of 23 °C under the comfort hypothesis of that name', async () => {
    const study = compile(house('heat pump', space(0.5), { outside: 2 }), climate)
    const { comfort } = (await simulate(withComfortProfile(study, 'hypotheses:opaque-sun+bridge-sun+vent-air+tank-room'), { indicators: ['dh'], hours: [0, 5000] })).hours
    for (const row of comfort) expect(row.heatPumpWaterHeater.ambientC).toBeCloseTo(0.5 * row.outdoorC + 10, 9)
  }, 60_000)
})

describe.each(kinds)('refusals for the %s tank', kind => {
  const at = 'installation.domesticHotWater.'
  it.each([
    ['a tank outside without its pipe', space(0.9), 'NONE', 'secondary.outsidePipe', 'no default'],
    ['a tank outdoors without its pipe', 'OUTDOORS', undefined, 'secondary.outsidePipe', 'no default'],
    ['a pipe without a length', space(0.9), {}, 'secondary.outsidePipe.length', 'length'],
    ['a pipe of negative length', space(0.9), { length: -1 }, 'secondary.outsidePipe.length', 'length'],
    ['a pipe outside for a tank inside', 'HEATED_VOLUME', { length: 2 }, 'secondary.outsidePipe', 'NONE'],
    ['a coefficient above 1', space(1.2), { length: 2 }, 'location.bufferThermalCoefficient', 'from 0 to 1'],
    ['no coefficient', { kind: 'OUTSIDE_HEATED_VOLUME', source: 'x' }, { length: 2 }, 'location.bufferThermalCoefficient', 'from 0 to 1'],
    ['a coefficient without a source', { ...space(0.9), source: ' ' }, { length: 2 }, 'location.source', 'comes from'],
    ['a garage that is not described', 'GARAGE', { length: 2 }, 'location', 'described shape'],
    ['an unknown place', 'CELLAR', { length: 2 }, 'location', 'where the tank stands']
  ])('refuses %s', (_, location, outsidePipe, path, message) => {
    const declared = house(kind, location)
    declared.installation.domesticHotWater.secondary.outsidePipe = outsidePipe
    if (outsidePipe === undefined) delete declared.installation.domesticHotWater.secondary.outsidePipe
    const result = tryCompile(declared, climate)
    expect(result.status).toBe('invalid')
    expect(result.issues.find(issue => issue.path === at + path)?.message).toContain(message)
  })
})

it('refuses the air of the garage as the source of a heat pump water heater, with the reason', () => {
  const declared = house('heat pump', space(0.9), { outside: 2 })
  declared.installation.domesticHotWater.generator.upstreamSource = 'AMBIENT_AIR'
  const { status, issues } = tryCompile(declared, climate)
  expect(status).toBe('invalid')
  expect(issues.find(({ path }) => path.endsWith('.upstreamSource')).message).toContain('makes that space colder')
})
