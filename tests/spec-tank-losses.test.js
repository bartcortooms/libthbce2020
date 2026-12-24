// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { hotWaterLitres, prepareDhDirectJouleStorage } from '../dist/method/core/thermal-model/dh-joule-storage.js'
import { celsius, celsiusToKelvin, wattHours, wattsPerKelvin } from '../dist/method/utils/units.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/tank-losses.json', import.meta.url), 'utf8'))
const kelvin = value => celsiusToKelvin(celsius(value))
const near = (got, wanted, name) => expect(Math.abs(got - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const OWNER = { tankId: 'tank', groupId: 'group', generationId: 'generation' }
const OTHER_TANKS = ['solar-tank', 'other-tank']
const STATUS = { certified: 'CERTIFIED', justified: 'JUSTIFIED' }

function lossesOf (g) {
  const entered = g.Statut_UA !== 'default'
  const tank = prepareDhDirectJouleStorage({
    ...OWNER,
    kind: 'BASE_ONLY_DIRECT_JOULE_ECS_TANK',
    volume: hotWaterLitres(g.V_tot),
    maximumTemperature: kelvin(100),
    ...(entered ? { lossStatus: STATUS[g.Statut_UA], lossCoefficient: wattsPerKelvin(g.UA_S) }
      : { lossStatus: 'SOURCE_DEFAULT_TABLE_283_JOULE', orientation: g.position.toUpperCase() })
  })
  // Nothing is drawn, so only the losses are left.
  const plan = tank.planHour({
    ...OWNER,
    endHour: 1,
    previous: { ...OWNER, endHour: 0, temperatures: [g.theta_b1_prev, g.theta_b2_prev, g.theta_b3_prev, g.theta_b4_prev].map(kelvin) },
    generationAmbient: kelvin(g.theta_amb),
    enteringWater: kelvin(10),
    downstreamTarget: kelvin(53),
    requestedDrawEnergyIncludingCarry: wattHours(0)
  })
  return { tank, plan }
}

describe('the losses of an electric hot water tank', () => {
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  // This part of it is for electric tanks. It has no default for a tank that the sun warms or for another tank without an electric element.
  it.each(cases.filter(item => item.expect !== 'refused' && !item.readings && (!OTHER_TANKS.includes(item.given.position) || item.given.Statut_UA !== 'default')))('$id', ({ given, expect: wanted }) => {
    const { tank, plan } = lossesOf(given)
    const found = {
      V_z: tank.zoneVolume, UA_S_util: tank.effectiveLossCoefficient, phi_pertes: plan.standingLoss,
      ...Object.fromEntries(plan.standingLossByZone.map((loss, i) => [`phi_pertes_${i + 1}`, loss]))
    }
    // The library keeps U_z to itself. The losses of the zones show it.
    for (const [name, value] of Object.entries(found)) if (name in wanted) near(value, wanted[name], name)
  })

  it.each(cases.filter(item => item.expect === 'refused' && !OTHER_TANKS.includes(item.given.position)))('$id', ({ given }) => {
    expect(() => lossesOf(given)).toThrow()
  })
})
