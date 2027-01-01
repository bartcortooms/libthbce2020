// AMB-089: radiators on a shared heat pump with one electric emitter in the other rooms.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { resolveRadiatorsWithElectricEmission, shareGroupHeating } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { advanceElectricEmitter, electricEmitterStart } from '../dist/method/simulation/electric-emitter-hour.js'
import { flatsOf, pumpIn, zonesOnOneHeatPump } from './flats-fixture.js'

const towelRail = {
  convectionCategory: 'CEILING_OR_INFRARED', spatialClass: 'B3', ceilingBand: 'BELOW_4',
  temporalControl: { status: 'CERTIFIED', variationK: 0.2 }, servedAreaRatio: 0.07, nominalPowerW: 1000,
  source: 'Synthetic towel rail in the bathroom', basis: 'REFERENCE_EQUIPMENT'
}
const pair = (power = 1000, servedAreaRatio = 0.07) => {
  const electric = { ...towelRail }
  delete electric.nominalPowerW
  delete electric.basis
  return {
    kind: 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER', groupId: 'home',
    radiators: { spatialClass: 'C', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.4 } },
    electric: { ...electric, servedAreaRatio, emitterId: 'rail',
      generator: { kind: 'DIRECT_JOULE', service: 'HEATING', groupId: 'home', generatorId: 'rail joule', generationId: 'rail generation', nominalPower: power } }
  }
}
function house (change) {
  const input = exampleHouse('air-water')
  if (change) input.installation.electricEmitter = { ...towelRail, ...change }
  return input
}
const run = async (input, indicators, hours) => simulate(compile(input, teachingClimate(siteOf(input))), { indicators, hours })
const energy = async change => {
  const report = await run(house(change), ['finalEnergy'], 'all')
  return { rows: report.hours.energy, annual: report.finalEnergy.detail.annual }
}
const total = (rows, of) => rows.reduce((sum, row) => sum + of(row), 0)

describe('one hour of the two emitters', () => {
  it('asks each emitter for its share of the floor area, whatever its power (Eq. 810)', () => {
    for (const power of [50, 5000]) {
      const { hydronic, electric } = shareGroupHeating(pair(power), 1000)
      expect(hydronic).toBeCloseTo(930, 9)
      expect(electric).toBeCloseTo(70, 9)
    }
  })

  it('weighs the emission of both by those shares (Eqs. 797 and 798)', () => {
    // Table 85: 0.70 for a hot-water radiator, 0.20 for electric infrared. Table 82 below 4 m: C 0.4 K, B3 0.2 K. Certified variations 0.4 and 0.2 K.
    const { equivalent } = resolveRadiatorsWithElectricEmission(pair())
    expect(equivalent.convectiveFraction).toBeCloseTo(0.93 * 0.7 + 0.07 * 0.2, 12)
    expect(equivalent.spatialVariation).toBeCloseTo(0.93 * 0.4 + 0.07 * 0.2, 12)
    expect(equivalent.temporalVariation).toBeCloseTo(0.93 * 0.4 + 0.07 * 0.2, 12)
    expect(equivalent.backLossFraction).toBe(0)
  })

  it('weighs electric emitters of several kinds by their own part of the floor (AMB-277)', () => {
    // Radiators on 90 %, infrared on 4 % and warm air on 6 %. Table 85: 0.70, 0.20 and 0.95. Table 82 below 4 m: C 0.4 K and B3 0.2 K.
    const input = pair(1000, 0.1)
    input.electric.otherHeaters = [{ convectionCategory: 'AIR_HEATING', spatialClass: 'C', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.3 }, servedAreaRatio: 0.06 }]
    const { equivalent } = resolveRadiatorsWithElectricEmission(input)
    expect(equivalent.convectiveFraction).toBeCloseTo(0.63 + 0.008 + 0.057, 12)
    expect(equivalent.spatialVariation).toBeCloseTo(0.36 + 0.008 + 0.024, 12)
    expect(equivalent.temporalVariation).toBeCloseTo(0.36 + 0.008 + 0.018, 12)
    expect(shareGroupHeating(input, 1000).electric).toBeCloseTo(100, 9)
    const refused = change => () => resolveRadiatorsWithElectricEmission({ ...input, electric: { ...input.electric, otherHeaters: change } })
    const [other] = input.electric.otherHeaters
    for (const wrong of [[], [{ ...other, servedAreaRatio: 0.1 }], [{ ...other, servedAreaRatio: 0 }], [{ ...other, presenceDetection: 'ROOM_BY_ROOM' }], null]) expect(refused(wrong), JSON.stringify(wrong)).toThrow()
  })

  it('carries a shortfall to its own next hour only (Eq. 1014)', () => {
    const emitter = pair(60)
    const hour = (endHour, freshRequest, previous, authorized = true) =>
      advanceElectricEmitter(emitter, { endHour, freshRequest, authorized, previous })
    const first = hour(1, 100, electricEmitterStart(emitter))
    expect(first).toMatchObject({ requested: 100, supplied: 60, consumed: 60, remaining: 40 })
    const second = hour(2, 10, first.next)
    expect(second).toMatchObject({ requested: 50, supplied: 50, consumed: 50, remaining: 0 })
    expect(hour(2, 0, first.next, false)).toMatchObject({ requested: 40, supplied: 0, consumed: 0, remaining: 40 })
    expect(() => hour(3, 10, first.next)).toThrow(/predecessor of the hour before/)
  })

  it('refuses a share of nothing or of everything, and a generator from elsewhere', () => {
    for (const share of [0, 1, -0.1, NaN]) expect(() => resolveRadiatorsWithElectricEmission(pair(1000, share))).toThrow(/strictly between 0 and 1/)
    const other = pair()
    other.electric.generator.groupId = 'neighbour'
    expect(() => resolveRadiatorsWithElectricEmission(other)).toThrow(/in this group/)
  })
})

describe('a year with the electric emitter', () => {
  let alone, both, weak
  beforeAll(async () => {
    alone = await energy()
    both = await energy({})
    weak = await energy({ nominalPowerW: 60 })
  }, 60000)

  it('gives it 7 % of the need of the rooms, without pipe losses', () => {
    let error = 0
    for (const row of both.rows) error = Math.max(error, Math.abs(row.electricEmitter.freshWh - 0.07 * row.heatingNeed.emitterRequestWh))
    expect(error).toBeLessThan(1e-9)
    expect(alone.rows.every(row => row.electricEmitter === undefined)).toBe(true)
  })

  it('counts every Wh once, between the heat pump and the electric emitter', () => {
    let error = 0
    for (const { services: { heating }, airWater, electricEmitter: electric, electricityWh } of both.rows) {
      error = Math.max(error, Math.abs(heating.suppliedWh - airWater.suppliedWh - electric.suppliedWh),
        Math.abs(heating.requestedWh - airWater.requestedWh - electric.requestedWh),
        Math.abs(electricityWh.heating - airWater.consumedWh - electric.consumedWh),
        Math.abs(electric.suppliedWh - electric.consumedWh))
    }
    expect(error).toBeLessThan(1e-8)
    expect(both.annual.electricity.consumed.heating).toBeCloseTo(total(both.rows, row => row.electricityWh.heating), 5)
  })

  it('leaves what a weak emitter cannot supply out of the heat pump', () => {
    const { annual: { services: { heating } }, rows } = weak
    expect(rows.every(row => row.electricEmitter.suppliedWh <= 60 + 1e-9)).toBe(true)
    expect(heating.closingRemainder).toBeGreaterThan(0)
    expect(heating.freshDemand - heating.suppliedEnergy).toBeCloseTo(heating.closingRemainder, 5)
    // The rooms are solved with ideal emission, so the heat pump sees the same request whatever the power beside it.
    expect(total(rows, row => row.airWater.requestedWh)).toBeCloseTo(total(both.rows, row => row.airWater.requestedWh), 5)
  })

  it('tends to the radiators alone when its share vanishes', async () => {
    const { annual } = await energy({ servedAreaRatio: 1e-9 })
    expect(annual.electricity.totalConsumed / alone.annual.electricity.totalConsumed).toBeCloseTo(1, 7)
  }, 60000)

  it('is part of summer comfort and Cep too', async () => {
    const { dh, cep } = await run(house({}), ['dh', 'cep'])
    expect(dh.status).toBe('computed')
    expect(cep.status).toBe('computed')
  }, 60000)
})

describe('flats with towel rails, on one heat pump (AMB-226)', () => {
  const climate = teachingClimate(siteOf(house({}))), base = declaration(compile(house({}), climate))
  const plant = (pump, count) => { pump.system.tanks = count; pump.system.heatPump.heating.identicalMachines = count }

  it('have the year of flats that each have the same heat pump', async () => {
    const [own, shared] = [flatsOf(base, 4), flatsOf(base, 4)]
    for (const study of [own, shared]) delete pumpIn(study).start.thc.connected.storage
    pumpIn(shared).system.homes = 4
    plant(pumpIn(shared), 4)
    const [apart, together] = await Promise.all([own, shared].map(study => simulate(compileDeclaration(study, climate), { indicators: ['dh', 'cep', 'finalEnergy'] })))
    for (const key of ['dh', 'cep', 'finalEnergy']) expect(together[key].value, key).toBeCloseTo(apart[key].value, 8)
  }, 60000)

  // 7 % of the floor of the first zone and 30 % of that of the second, whose flats are half as large again.
  it('can be two zones: the rails of each zone are its own, and the machine shares what the radiators ask', async () => {
    const counts = [2, 3], year = async power => {
      const studies = zonesOnOneHeatPump(base, { counts, sizes: [1, 1.5], change: (pump, i) => {
        plant(pump, 2)
        const { electric } = pump.emitter
        electric.servedAreaRatio = [0.07, 0.3][i]
        electric.generator.nominalPower = power
        for (const owner of [electric.generator, pump.start.thc.connected.electric]) owner.generationId = `rails of zone ${i}`
      } })
      const { zones } = await simulateZones(studies.map(study => compileDeclaration(study, climate)), { indicators: ['finalEnergy'], hours: 'all' })
      for (const { finalEnergy } of zones) expect(finalEnergy).toMatchObject({ status: 'computed' })
      return zones.map(({ hours }) => hours.energy)
    }
    const strong = await year(5000)
    let compared = 0, idle = 0
    strong[0].forEach((first, hour) => {
      const pair = [first, strong[1][hour]], asked = pair.map((row, i) => counts[i] * row.airWater.requestedWh), used = pair.map((row, i) => counts[i] * row.airWater.consumedWh)
      pair.forEach((row, i) => {
        expect(Math.abs(row.electricEmitter.freshWh - [0.07, 0.3][i] * row.heatingNeed.emitterRequestWh)).toBeLessThan(1e-9)
        expect(Math.abs(row.electricityWh.heating - row.airWater.consumedWh - row.electricEmitter.consumedWh)).toBeLessThan(1e-8)
      })
      if (asked[0] + asked[1] === 0 && used[0] + used[1] > 0) {
        // Nobody asks: 2 flats with 93 % of their floor on the heat pump, and 3 that are half as large again with 70 % (Eqs. 890 and 990).
        expect(Math.abs(used[0] - (used[0] + used[1]) * 1.86 / (1.86 + 3.15)), `idle hour ${hour}`).toBeLessThan(1e-9)
        idle++
      }
      if (asked[0] === 0 || asked[1] === 0) return
      compared++
      expect(Math.abs(used[0] - (used[0] + used[1]) * asked[0] / (asked[0] + asked[1])), `hour ${hour}`).toBeLessThan(1e-3)
    })
    expect(compared).toBeGreaterThan(1000)
    expect(idle).toBeGreaterThan(100)
    // What rails of 100 W cannot give in an hour waits for them, and is not asked of the heat pump.
    const weak = await year(100), most = rows => rows.reduce((peak, row) => Math.max(peak, row.electricEmitter.suppliedWh), 0)
    for (const i of [0, 1]) {
      expect(most(weak[i])).toBeCloseTo(100, 9)
      expect(most(strong[i])).toBeGreaterThan(150)
      expect(total(weak[i], row => row.airWater.requestedWh)).toBeCloseTo(total(strong[i], row => row.airWater.requestedWh), 4)
    }
  }, 120000)
})

describe('a declaration that cannot be calculated', () => {
  it.each([
    ['a share of the whole floor', { servedAreaRatio: 1 }],
    ['no power', { nominalPowerW: 0 }],
    ['a field nobody reads', { fan: true }],
    ['no source', { source: '' }]
  ])('is refused at its own path: %s', (_, change) => {
    expect(() => compile(house(change), teachingClimate(siteOf(house())))).toThrow(/^installation\.electricEmitter/)
  })
})
