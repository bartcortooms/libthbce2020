// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { prepareIndirectHpStorage } from '../dist/method/core/thermal-model/dh-indirect-hp-storage.js'
import { hotWaterLitres, prepareDhDirectJouleStorage } from '../dist/method/core/thermal-model/dh-joule-storage.js'
import { celsius, celsiusToKelvin, kelvinToCelsius, wattHours, wattsPerKelvin } from '../dist/method/utils/units.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/tank-zones.json', import.meta.url), 'utf8'))
const kelvin = value => celsiusToKelvin(celsius(value))
const zones = (given, name) => [1, 2, 3, 4].map(i => given[name.replace('#', i)])
const before = given => zones(given, 'theta_b#_before')

const OWNER = { tankId: 'tank', groupId: 'group', generationId: 'generation' }
const HEAT_OF_A_LITRE = 1.163

/** One hour of the library, with the energy `asked` at the top and the loss coefficient and air of the room given. */
function hour (g, { asked = 0, coefficient = 0, air = 20 }) {
  const tank = prepareDhDirectJouleStorage({
    ...OWNER,
    kind: 'BASE_ONLY_DIRECT_JOULE_ECS_TANK',
    volume: hotWaterLitres(4 * g.V_z),
    maximumTemperature: kelvin(g.theta_max),
    lossStatus: 'CERTIFIED',
    lossCoefficient: wattsPerKelvin(coefficient)
  })
  const plan = tank.planHour({
    ...OWNER,
    endHour: 1,
    previous: { ...OWNER, endHour: 0, temperatures: before(g).map(kelvin) },
    generationAmbient: kelvin(air),
    enteringWater: kelvin(g.theta_entrant),
    downstreamTarget: kelvin(-50),
    requestedDrawEnergyIncludingCarry: wattHours(asked)
  })
  return { plan, end: () => tank.finishHour(plan, wattHours(g.Q_inj_1)).checkpoint.temperatures }
}

/** The library takes an energy, not a volume: this is the energy of the water drawn. */
const draw = g => hour(g, { asked: g.V_p * HEAT_OF_A_LITRE * (g.theta_b4_before - g.theta_entrant) }).plan.drawIterations[0].temperatures

/** The library calculates the losses itself. This finds the coefficient and the air that give those of the case, if there are any. */
function room (g) {
  const [water, losses] = [before(g), zones(g, 'phi_pertes_#')]
  if (losses.every(loss => loss === 0)) return {}
  const perZone = (losses[3] - losses[0]) / (water[3] - water[0])
  const air = water[3] - losses[3] / perZone
  const fits = perZone > 0 && air < 60 && losses.every((loss, i) => Math.abs(perZone * (water[i] - air) - loss) < 1e-9)
  return fits ? { coefficient: 4 * perZone, air } : undefined
}

/** The library gives a backup its heat only if the thermostat asks for it. The power of the element then sets the heat. */
const sensorOfBackup = ({ given: g }) => 1 + before(g).findIndex(theta => theta < 53)
const missing = ({ given: g }) => before(g).reduce((sum, theta, i) => sum + (i + 1 < g.z_ap ? 0 : HEAT_OF_A_LITRE * g.V_z * (55 - theta)), 0)

/** One hour of a tank that hardly loses heat, in which only the backup gives heat. */
function backup (item) {
  const { given: g } = item
  const owner = { ...OWNER, assemblyId: 'assembly', generatorId: 'generator' }
  const hysteresis = { status: 'SOURCE_DEFAULT_2K' }
  const tank = prepareIndirectHpStorage({
    ...owner, kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', productionType: 1, storageService: 'ECS_ONLY',
    connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER', volume: 4 * g.V_z, maximumTemperature: kelvin(g.theta_max),
    standingLossStatus: 'CERTIFIED', standingLossCoefficient: 1e-12, position: { kind: 'HEATED_VOLUME' },
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 }, controller: { baseSensorZone: 1, programming: 'PERMANENT', hysteresis },
    backup: {
      kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: 'element', nominalPowerW: g.Q_inj_ap, identicalGenerators: 1, zone: g.z_ap, sensorZone: sensorOfBackup(item),
      relativeHeight: 0, programming: 'PERMANENT', hysteresis, heatedFraction: { status: 'ENTERED', fraction: 0.5 }, source: 'test', basis: 'ACTUAL_DECLARATION'
    }
  })
  const plan = tank.planHour({
    ...owner, endHour: 1, ambient: kelvin(20), enteringWater: kelvin(1), downstreamTarget: kelvin(2), drawOccurred: false, freshDrawRequest: 0,
    previous: { ...tank.initialCheckpoint(kelvin(20)), temperatures: before(g).map(kelvin) }
  })
  return tank.finishHour(plan, 0, plan.currentControllerChargeRequest).checkpoint.temperatures
}

// The library follows the chosen reading of every ambiguity, so it is not compared with the others.
// Nor does it have draws for the heating. Without a draw the service has no effect.
// The heat of a heater connected by pipes is not compared: these heats only exist in the specification.
const pipes = given => given.Q_inj_2 !== 0 || given.Q_inj_3 !== 0 || given.Q_inj_4 !== 0
const done = cases.filter(item => item.expect !== 'refused' && !item.readings && !pipes(item.given) && (item.given.service === 'hot-water' || item.given.V_p === 0))
// The library accepts only a tank as an hour leaves it: ordered, and not above its maximum.
const ordered = ({ given }) => before(given).every((value, i, all) => value <= given.theta_max && (i === 0 || value >= all[i - 1]))
// The library goes on with the next draw, and does not accept a tank that is then cooler than the water that enters.
const draws = done.filter(item => ordered(item) && item.given.V_p > 0 && item.given.theta_b4_before > item.given.theta_entrant && item.expect.theta_b4 > item.given.theta_entrant)
const heatings = done.filter(item => ordered(item) && item.given.V_p === 0 && item.given.Q_inj_ap === 0 && room(item.given))
const backups = done.filter(item => ordered(item) && item.given.Q_inj_ap > 0 && sensorOfBackup(item) > 0 && missing(item) >= item.given.Q_inj_ap)

function agree (found, wanted) {
  for (const [i, value] of found.entries()) {
    const name = `theta_b${i + 1}`
    expect(Math.abs(kelvinToCelsius(value) - wanted[name]), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted[name])))
  }
}

describe('the four zones of an electric hot water tank', () => {
  it.each(draws)('draw: $id', ({ given, expect: wanted }) => agree(draw(given), wanted))
  it.each(heatings)('heating: $id', ({ given, expect: wanted }) => agree(hour(given, room(given)).end(), wanted))

  it.each(backups)('backup: $id', item => agree(backup(item), item.expect))

  it('compares enough cases of all three kinds', () => {
    expect(draws.length).toBeGreaterThan(9)
    expect(heatings.length).toBeGreaterThan(14)
    expect(backups.length).toBeGreaterThan(5)
  })
})
