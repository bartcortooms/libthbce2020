// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { prepareIndirectHpStorage } from '../dist/method/core/thermal-model/dh-indirect-hp-storage.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/tank-temperature-at-the-exchanger.json', import.meta.url), 'utf8'))
const zones = [1, 2, 3, 4]
const before = given => zones.map(zone => given[`theta_b${zone}_prev`])
const after = given => zones.map(zone => given[`theta_b${zone}_drawn`])
const kelvin = celsius => celsius + 273.15
const owner = { assemblyId: 'assembly', tankId: 'tank', groupId: 'group', generationId: 'generation', generatorId: 'generator' }
const cold = 10

// The library calculates the draw itself. So only hours without a draw can be compared, and the draw of 45 litres that the named cases contain.
// Its exchanger starts in zone 1 of a tank with four equal zones, as in the run base.
const drawn = ({ given }) => before(given).every((theta, zone) => theta === after(given)[zone]) ? 0 : 45
const comparable = cases.filter(item => {
  const { given } = item
  return !item.readings && item.expect !== 'refused' && given.z_ech === 1 && zones.every(zone => given[`V_${zone}`] === given.V_1)
    && before(given).every((theta, zone, all) => zone === 0 || all[zone - 1] <= theta)
    && (drawn(item) === 0 || (given.V_1 === 75 && before(given).join() === '20,30,44,55' && after(given).join() === '14,24,35.6,48.4'))
})

const plan = item => {
  const { given } = item
  const tank = prepareIndirectHpStorage({
    ...owner, kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK', productionType: 0, storageService: 'ECS_ONLY', backup: 'NONE',
    connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER', volume: 4 * given.V_1, maximumTemperature: kelvin(90),
    standingLossStatus: 'CERTIFIED', standingLossCoefficient: 1.5, position: { kind: 'HEATED_VOLUME' },
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: given.hrel_ech },
    controller: { baseSensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } }
  })
  const litres = drawn(item)
  return tank.planHour({
    ...owner, endHour: 1, ambient: kelvin(20), enteringWater: kelvin(cold), downstreamTarget: kelvin(53), drawOccurred: litres > 0,
    freshDrawRequest: litres * 1.163 * (given.theta_b4_prev - cold),
    previous: { ...tank.initialCheckpoint(kelvin(20)), temperatures: before(given).map(kelvin) }
  })
}

describe('the temperature of the tank at the exchanger', () => {
  it('has cases with a draw and with a low exchanger to compare', () => {
    expect(comparable.filter(item => drawn(item) > 0).length).toBeGreaterThan(5)
    expect(comparable.filter(item => item.given.hrel_ech > 0 && item.given.hrel_ech < 0.25).length).toBeGreaterThan(1)
  })
  it.each(comparable)('agrees on $id', item => {
    const wanted = item.expect.theta_b_moy_ech
    expect(Math.abs(plan(item).exchangerViewC - wanted)).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))
  })
})
