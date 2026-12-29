// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { prepareDhDirectJouleTankHour } from '../dist/method/simulation/dh-direct-joule-tank-hour.js'
import { prepareIndirectHpStorage } from '../dist/method/core/thermal-model/dh-indirect-hp-storage.js'
import { hotWaterLitres } from '../dist/method/core/thermal-model/dh-joule-storage.js'
import { celsius, celsiusToKelvin, wattHours, watts, wattsPerKelvin } from '../dist/method/utils/units.js'
import { UsageType } from '../dist/method/core/building/types.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/tank-thermostat.json', import.meta.url), 'utf8'))
const kelvin = value => celsiusToKelvin(celsius(value))
const GROUP = { groupId: 'group', generationId: 'generation' }

/** A house with one tank, without losses from the pipes, and from the tank only if they are given. */
const house = ({ volume, controller, delivered, loss = 0 }) => prepareDhDirectJouleTankHour({
  kind: 'SINGLE_HOUSE_ECS_ONLY_DIRECT_JOULE_TANK',
  assemblyId: 'assembly',
  location: 'HEATED_VOLUME',
  backup: 'NONE',
  emitter: {
    ...GROUP,
    kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER',
    emitterId: 'taps',
    secondaryNetworkId: 'pipes',
    usage: UsageType.SINGLE_FAMILY_HOUSE,
    groupArea: 100,
    servedAreaShare: 1,
    servedDwellingCount: 1,
    mixingShares: { ordinary: 1, economic: 0, timed: 0 },
    applianceClass: 'STANDARD_OR_OTHER',
    greywaterRecovery: 'NONE'
  },
  secondary: {
    kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS',
    groupId: 'group',
    networkId: 'pipes',
    storageAssemblyId: 'assembly',
    heatedPipeLength: 0,
    pipeInternalDiameter: 0.01,
    identicalNetworks: 1,
    distributionTemperature: delivered,
    outsidePipe: 'NONE',
    primaryNetwork: 'NONE',
    greywaterRecovery: 'NONE',
    drawSchedule: 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND'
  },
  tank: {
    ...GROUP,
    tankId: 'tank',
    kind: 'BASE_ONLY_DIRECT_JOULE_ECS_TANK',
    volume: hotWaterLitres(volume),
    maximumTemperature: kelvin(100),
    lossStatus: 'CERTIFIED',
    lossCoefficient: wattsPerKelvin(loss)
  },
  generator: { ...GROUP, kind: 'DIRECT_JOULE', generatorId: 'heater', service: 'ECS', nominalPower: watts(1000) },
  controller
})

/** One hour. At 40 °C the entering water needs no heating, so the taps ask nothing and all the energy to draw is `asked`, left from the hour before. */
function hour (tank, { endHour, temperatures, asked, state }) {
  const previous = tank.initialCheckpoint()
  return tank.evaluate({
    endHour,
    previous: {
      ...previous,
      ...state,
      endHour: endHour - 1,
      tank: { ...previous.tank, endHour: endHour - 1, temperatures: temperatures.map(kelvin) },
      unservedDrawCarry: wattHours(asked)
    },
    coldWaterBasis: 'SITE_CORRECTED',
    coldWater: { endHour, temperature: celsius(40) },
    meanAirTemperature: kelvin(20)
  })
}

const PROGRAMMING = { permanent: 'PERMANENT', night: 'NIGHT_ONLY', day: 'DAY_ONLY' }
const zones = (g, name) => [1, 2, 3, 4].map(z => g[name.replace('#', z)])
const before = g => zones(g, 'theta_b#_prev')

/** The hour that starts at the legal time of the case, on the second day of January, one hour ahead of UTC. */
const evaluate = g => hour(house({
  volume: 4 * g.V_z,
  delivered: 40,
  controller: {
    sensorZone: g.z_reg_base,
    programming: PROGRAMMING[g.type_gest_base],
    hysteresis: g.Statut_dtheta === 'default' ? { status: 'SOURCE_DEFAULT_2K' } : { status: 'DECLARED', kelvin: g.dtheta_base }
  }
}), {
  endHour: 24 + g.hleg,
  temperatures: before(g),
  // The library finds the water to draw from an energy. Only whether there is any matters here.
  asked: g.V_p_h,
  state: { olderSensorTemperature: kelvin(g.theta_reg_1), previousSensorLoss: watts(g.phi_pertes_reg_1) }
})

// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
// Its setpoint is always 55 °C, and it has one use for the water, so it draws at most the whole tank.
const done = cases.filter(({ expect, readings, given }) => expect !== 'refused' && !readings && given.theta_c_base === 55 && given.type_prod_stockage === 'base-only' && given.V_p_h <= 4 * given.V_z)
// The library accepts only a tank as an hour leaves it, and can draw only if the top is warmer than what it delivers.
const possible = done.filter(({ given: g }) => before(g).every((t, i, all) => i === 0 || t >= all[i - 1]) && (g.V_p_h === 0 || g.theta_b4_prev > 40))
// The library calculates the temperatures after a draw itself, so the heat is compared without a draw.
const still = possible.filter(({ given: g }) => g.V_p_h === 0 && zones(g, 'theta_b#_drawn').every((t, i) => t === before(g)[i]))

describe('the thermostat of an electric hot water tank', () => {
  it.each(possible)('decides: $id', ({ given, expect: wanted }) => {
    const { controller } = evaluate(given)
    expect(controller.programmingEligible).toBe(wanted.f_p === 1)
    expect(controller.active).toBe(wanted.i_active_base === 1)
  })

  it.each(still.filter(item => item.expect.Q_req_sto_base > 0))('asks: $id', ({ given, expect: wanted }) => {
    // This tank has no losses, so they are taken off the result of the case.
    const lacking = Math.max(0, wanted.Q_req_sto_base - zones(given, 'phi_pertes_#').reduce((sum, loss) => sum + loss))
    expect(Math.abs(evaluate(given).controller.chargeRequest - lacking)).toBeLessThanOrEqual(absolute * Math.max(1, lacking))
  })

  it('compares enough cases of both kinds', () => {
    expect(possible.length).toBeGreaterThan(50)
    expect(still.filter(item => item.expect.Q_req_sto_base > 0).length).toBeGreaterThan(9)
  })
})

describe('an electric tank that has been heated in full', () => {
  // A full charge puts in what lacks and what is lost (Eqs. 1815 and 1786), so it ends at 55 °C, where Eq. 1813 does not start the heater.
  const year = hysteresis => {
    const tank = house({ volume: 120, delivered: 40, loss: 1.7, controller: { sensorZone: 4, programming: 'PERMANENT', hysteresis } }), hours = []
    for (let endHour = 1, state = {}; endHour <= 400; endHour++) {
      const result = hour(tank, { endHour, temperatures: state.temperatures?.map(t => t - 273.15) ?? [50, 50, 50, 50], asked: 0, state: state.rest ?? {} })
      state = { temperatures: result.checkpoint.tank.temperatures, rest: { olderSensorTemperature: result.checkpoint.olderSensorTemperature, previousSensorLoss: result.checkpoint.previousSensorLoss, belowSetpointHours: result.checkpoint.belowSetpointHours } }
      hours.push({ active: result.controller.active, end: result.checkpoint.tank.temperatures[3] })
    }
    return hours
  }

  it('starts every second hour without hysteresis, and is never cold for a week', () => {
    const hours = year({ status: 'DECLARED', kelvin: 0 }).slice(10)
    for (const [i, { active, end }] of hours.entries()) {
      expect(active).toBe(i % 2 === 0 ? hours[0].active : !hours[0].active)
      expect(end === kelvin(55)).toBe(active)
    }
  })

  it('cools through the hysteresis before it starts again', () => {
    // The room of a machine for hot water only is at 23 °C (AMB-062). The tank holds 120 × 1.163 = 139.56 Wh/K.
    // After 5 hours it is at 23 + 32 × (1 − 1.7/139.56)^5 = 53.10 °C, after 6 at 52.73 °C, so it starts in the seventh.
    const starts = year({ status: 'SOURCE_DEFAULT_2K' }).flatMap(({ active }, i) => active ? [i] : []).slice(1)
    for (const [i, start] of starts.entries()) if (i) expect(start - starts[i - 1]).toBe(7)
  })
})

// AMB-312: with an element inside the same tank, Eq. 1814 does not hold for the main heater (p. 1110).
const OWNER = { assemblyId: 'assembly', tankId: 'tank', groupId: 'group', generationId: 'generation', generatorId: 'heater' }
const besideAnElement = g => {
  const tank = prepareIndirectHpStorage({
    ...OWNER, kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', productionType: 1, storageService: 'ECS_ONLY', connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER',
    volume: 4 * g.V_z, maximumTemperature: kelvin(100), standingLossStatus: 'CERTIFIED', standingLossCoefficient: 1e-12, position: { kind: 'HEATED_VOLUME' },
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 },
    controller: { baseSensorZone: g.z_reg_base, programming: PROGRAMMING[g.type_gest_base], hysteresis: g.Statut_dtheta === 'default' ? { status: 'SOURCE_DEFAULT_2K' } : { status: 'ENTERED', kelvin: g.dtheta_base } },
    backup: { kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: 'element', nominalPowerW: 1000, identicalGenerators: 1, relativeHeight: 0, zone: 3, sensorZone: 3, programming: 'PERMANENT',
      hysteresis: { status: 'SOURCE_DEFAULT_2K' }, heatedFraction: { status: 'ENTERED', fraction: 0.5 }, source: 'test', basis: 'ACTUAL_DECLARATION' }
  })
  const endHour = 24 + g.hleg
  return tank.planHour({
    ...OWNER, endHour, ambient: kelvin(20), enteringWater: kelvin(1), downstreamTarget: kelvin(2), drawOccurred: g.V_p_h > 0, freshDrawRequest: g.V_p_h > 0 ? 1e-9 : 0,
    previous: { ...tank.initialCheckpoint(kelvin(20)), endHour: endHour - 1, temperatures: before(g).map(kelvin), olderSensorTemperature: kelvin(g.theta_reg_1), previousSensorLoss: watts(g.phi_pertes_reg_1) }
  }).controller
}
const withBackup = cases.filter(({ expect, readings, given: g }) => expect !== 'refused' && !readings && g.theta_c_base === 55 && g.type_prod_stockage === 'backup-inside' &&
  before(g).every((t, i, all) => i === 0 || t >= all[i - 1]) && (g.V_p_h === 0 || g.theta_b4_prev > 2))

describe('the thermostat of a heat pump beside an element in the same tank', () => {
  it.each(withBackup)('decides: $id', ({ given, expect: wanted }) => {
    const controller = besideAnElement(given)
    expect(controller.programmingEligible).toBe(wanted.f_p === 1)
    expect(controller.active).toBe(wanted.i_active_base === 1)
  })

  it('has a case that Eq. 1814 would stop', () => {
    expect(withBackup.filter(({ given: g }) => besideAnElement(g).active && !besideAnElement(g).eq1814).length).toBeGreaterThan(0)
  })
})
