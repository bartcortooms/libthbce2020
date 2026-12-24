// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { prepareIndirectHpStorage } from '../dist/method/core/thermal-model/dh-indirect-hp-storage.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/tank-thermostat-of-a-backup.json', import.meta.url), 'utf8'))
const zones = (given, name) => [1, 2, 3, 4].map(zone => given[name.replace('#', zone)])
const before = given => zones(given, 'theta_b#_prev')
const kelvin = celsius => celsius + 273.15
const owner = { assemblyId: 'assembly', tankId: 'tank', groupId: 'group', generationId: 'generation', generatorId: 'generator' }

/** One hour of a tank that hardly loses heat, whose main heater gives nothing. A draw is a trace of water: only whether there is one matters here. */
const evaluate = given => {
  const volume = zones(given, 'V_#').reduce((sum, part) => sum + part)
  const tank = prepareIndirectHpStorage({
    ...owner, kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', productionType: 1, storageService: 'ECS_ONLY',
    connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER', volume, maximumTemperature: kelvin(100),
    standingLossStatus: 'CERTIFIED', standingLossCoefficient: 1e-12, position: { kind: 'HEATED_VOLUME' },
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 },
    controller: { baseSensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } },
    backup: {
      kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: 'element', nominalPowerW: 1e6, identicalGenerators: 1, zone: given.z_ap, sensorZone: given.z_reg_ap, relativeHeight: 0,
      programming: given.type_gest_ap === 'day' ? 'DAY_ONLY' : 'PERMANENT',
      hysteresis: given.Statut_dtheta === 'default' ? { status: 'SOURCE_DEFAULT_2K' } : { status: 'ENTERED', kelvin: given.dtheta_ap },
      heatedFraction: { status: 'ENTERED', fraction: (given.V_3 + given.V_4) / volume }, source: 'test', basis: 'ACTUAL_DECLARATION'
    }
  })
  const endHour = 24 + given.hleg
  const plan = tank.planHour({
    ...owner, endHour, ambient: kelvin(20), enteringWater: kelvin(1), downstreamTarget: kelvin(2), drawOccurred: given.V_p_h > 0,
    freshDrawRequest: given.V_p_h > 0 ? 1e-9 : 0,
    previous: { ...tank.initialCheckpoint(kelvin(20)), endHour: endHour - 1, temperatures: before(given).map(kelvin), olderBackupSensorTemperature: kelvin(given.theta_reg_1) }
  })
  return tank.finishHour(plan, 0, plan.currentControllerChargeRequest).integratedBackup
}

// The library has no night programme for the backup. It takes only a tank as an hour leaves it, with two equal lower and two equal upper zones.
const possible = cases.filter(item => {
  const { given } = item
  return !item.readings && item.expect !== 'refused' && given.type_prod_stockage === 'backup-inside' && given.theta_c_ap === 55 && given.type_gest_ap !== 'night' && given.V_1 === given.V_2 && given.V_3 === given.V_4
    && before(given).every((theta, zone, all) => zone === 0 || all[zone - 1] <= theta)
})
// It calculates the temperatures after the base itself, so the heat is compared where the base changes nothing.
const still = possible.filter(({ given }) => given.V_p_h === 0 && zones(given, 'theta_b#_base').every((theta, zone) => theta === before(given)[zone]))

describe('the thermostat of a backup heater inside a tank', () => {
  it.each(possible)('decides: $id', ({ given, expect: wanted }) => {
    const { controller } = evaluate(given)
    expect(controller.programmingEligible).toBe(wanted.f_p === 1)
    expect(controller.active).toBe(wanted.i_active_ap === 1)
  })

  it.each(still)('asks: $id', ({ given, expect: wanted }) => {
    expect(Math.abs(evaluate(given).requestedEnergy - wanted.Q_req_sto_ap)).toBeLessThanOrEqual(absolute * Math.max(1, wanted.Q_req_sto_ap))
  })

  it('compares enough cases of both kinds', () => {
    expect(possible.length).toBeGreaterThan(40)
    expect(still.filter(item => item.expect.Q_req_sto_ap > 0).length).toBeGreaterThan(4)
  })
})
