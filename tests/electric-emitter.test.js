// AMB-089: radiators on a shared heat pump with one electric emitter in the other rooms.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { resolveRadiatorsWithElectricEmission, shareGroupHeating } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { advanceElectricEmitter, electricEmitterStart } from '../dist/method/simulation/electric-emitter-hour.js'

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
