// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { hotWaterLitres, prepareDhDirectJouleStorage } from '../dist/method/core/thermal-model/dh-joule-storage.js'
import { celsius, celsiusToKelvin, wattHours, wattsPerKelvin } from '../dist/method/utils/units.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/tank-draw.json', import.meta.url), 'utf8'))
const kelvin = value => celsiusToKelvin(celsius(value))
const OWNER = { tankId: 'tank', groupId: 'group', generationId: 'generation' }

/** The passes of the library for one tank. It knows no set of tanks, so the demand is divided here, and it always starts an hour: a later pass is given as a first one. */
function passes (g) {
  const tank = prepareDhDirectJouleStorage({
    ...OWNER,
    kind: 'BASE_ONLY_DIRECT_JOULE_ECS_TANK',
    volume: hotWaterLitres(4 * g.V_z),
    maximumTemperature: kelvin(100),
    lossStatus: 'CERTIFIED',
    lossCoefficient: wattsPerKelvin(0)
  })
  const asked = g.passage === 'first' ? g.Q_req_ECS / g.Nb_assembl : g.Q_report_before
  const top = kelvin(g.theta_b4_before)
  const { drawIterations } = tank.planHour({
    ...OWNER,
    endHour: 1,
    previous: { ...OWNER, endHour: 0, temperatures: [top, top, top, top] },
    generationAmbient: kelvin(20),
    enteringWater: kelvin(g.theta_entrant),
    downstreamTarget: kelvin(g.theta_depart_aval_ECS),
    requestedDrawEnergyIncludingCarry: wattHours(asked)
  })
  // Without a draw the library lists no pass.
  return drawIterations[0] ?? { hotWaterDraw: 0, remainingDemand: asked }
}

// The library follows the chosen reading of every ambiguity, so it is not compared with the others. It has no tank for the heating.
const done = cases.filter(item => item.expect !== 'refused' && !item.readings && item.given.service === 'hot-water' && item.given.theta_c_base === 55)

describe('one pass of the hot water drawn from a tank', () => {
  it.each(done)('$id', ({ given, expect: wanted }) => {
    const pass = passes(given)
    const near = (found, value, name) => expect(Math.abs(found - value), name).toBeLessThanOrEqual(absolute * Math.max(1, given.Q_req_ECS, given.Q_report_before))
    near(pass.hotWaterDraw, wanted.V_p, 'V_p')
    near(pass.remainingDemand, wanted.Q_w_sto_unit_report, 'Q_w_sto_unit_report')
  })

  it('compares enough cases with and without a draw', () => {
    expect(done.filter(item => item.expect.V_p > 0).length).toBeGreaterThan(20)
    expect(done.filter(item => item.expect.V_p === 0).length).toBeGreaterThan(9)
  })
})
