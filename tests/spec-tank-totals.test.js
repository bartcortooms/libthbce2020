// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { prepareDhDirectJouleTankHour } from '../dist/method/simulation/dh-direct-joule-tank-hour.js'
import { hotWaterLitres } from '../dist/method/core/thermal-model/dh-joule-storage.js'
import { celsius, celsiusToKelvin, wattHours, watts, wattsPerKelvin } from '../dist/method/utils/units.js'
import { UsageType } from '../dist/method/core/building/types.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/tank-totals.json', import.meta.url), 'utf8'))
const kelvin = value => celsiusToKelvin(celsius(value))
const GROUP = { groupId: 'group', generationId: 'generation' }

/** A house with one tank, without losses from the tank or the pipes. */
const house = ({ volume, controller, delivered }) => prepareDhDirectJouleTankHour({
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
    lossCoefficient: wattsPerKelvin(0)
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

/** An hour at noon with a night programme: the heater is off, and the tank ends the hour as it began. */
const evaluate = g => hour(house({
  volume: 200,
  // Water that must have 55 °C is not drawn from a tank that is cooler, so everything asked is left over.
  delivered: 55,
  controller: { sensorZone: 1, programming: 'NIGHT_ONLY', hysteresis: { status: 'SOURCE_DEFAULT_2K' } }
}), {
  endHour: 36,
  temperatures: Array(4).fill(g.theta_b4),
  asked: g.Q_w_sto_unit_report,
  state: { reportEventCount: g.nbh_report_e_1, belowSetpointHours: g.nbh_temp_sto_insuff_1 }
})

// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
// It has no tank for the heating and no other setpoint.
const done = cases.filter(({ expect, readings, given }) => expect !== 'refused' && !readings && given.id_fou_sto === 'hot-water' && given.theta_c_base === 55)
const possible = done.filter(({ given: g }) => g.Q_w_sto_unit_report === 0 || g.theta_b4 <= 55)
// The library stops the calculation where the page gives a message.
const stops = possible.filter(item => item.expect.alerte_insuff === 1)
const goesOn = possible.filter(item => item.expect.alerte_insuff !== 1)

describe('the hours in which an electric hot water tank falls short', () => {
  it.each(goesOn)('$id', ({ given, expect: wanted }) => {
    const { checkpoint, reportAlert, service } = evaluate(given)
    expect(service.drawCarry).toBe(given.Q_w_sto_unit_report)
    expect(checkpoint.reportEventCount).toBe(wanted.nbh_report_e)
    // A reader's case has the count and not the warning.
    if (wanted.alerte_report !== undefined) expect(reportAlert).toBe(wanted.alerte_report === 1)
    expect(checkpoint.belowSetpointHours).toBe(wanted.nbh_temp_sto_insuff)
  })

  it.each(stops)('stops: $id', ({ given }) => {
    expect(() => evaluate(given)).toThrow('more than168 consecutive hours')
  })

  it('compares enough cases of both kinds', () => {
    expect(goesOn.length).toBeGreaterThan(20)
    expect(stops.length).toBeGreaterThan(1)
  })
})
