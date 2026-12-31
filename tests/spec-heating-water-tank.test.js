// The library against the test cases of the implementation-neutral specification in spec/ (AMB-251): a tank of heating water with an exchanger for hot water beside it.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LONGEST_OWED_HOURS, flowOfDraws, passForLoop, passThroughExchanger, plateExchangerHour, preparePlateExchanger } from '../dist/method/core/thermal-model/heating-water-tank.js'

const read = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const { cases: ofExchanger, absolute } = read('exchanger-for-hot-water')
/** A case that an independent reader wrote may give only some of the results. */
const near = (found, wanted, name) => wanted === undefined || expect(Math.abs(found - wanted), `${name}: ${found} for ${wanted}`).toBeLessThanOrEqual(Math.max(absolute, 1e-9) * Math.max(1, Math.abs(wanted)))
/** The library follows the choices of the specification, so not the cases of another reading. */
const chosen = (name, also = () => true) => read(name).cases.filter(({ readings, expect: wanted, given }) => !readings && wanted !== 'refused' && also(given))
const pumpOf = ({ Type_Circulateur: speed, Mod_min: minimumFlow }) => speed === 'constant' ? { speed: 'CONSTANT' } : { speed: 'VARIABLE', minimumFlow }

describe('a tank of heating water that makes hot water', () => {
  const exchangers = ofExchanger.filter(({ readings, expect: wanted }) => !readings && wanted !== 'refused')
  it.each(exchangers)('has the exchanger of the specification: $id', ({ given, expect: wanted }) => {
    const found = preparePlateExchanger({ kind: 'PLATE_EXCHANGER_BESIDE_TANK', nominalPowerW: given.P_ech_ecs * 1000, nominalFlowM3PerHour: given.qv_prim_nom, pump: { speed: 'CONSTANT' }, pumpPowerW: 0, loopPumpPowerW: 0 },
      given.Type_Application === 'one-home' ? 'ONE_HOME' : 'SEVERAL_HOMES')
    near(found.setpointC, wanted.theta_cons, 'setpoint')
    near(found.waterFlowM3PerHour, wanted.qv_ecs_nom, 'flow in the test')
    near(found.transferWPerK, wanted.UA_ech, 'heat for each degree')
  })

  const draws = chosen('flow-of-hot-water-draws')
  it.each(draws)('has the flow of the specification: $id', ({ given, expect: wanted }) => {
    const found = flowOfDraws(given.V_uw, given.theta_ef, given.theta_depart, { litres: given.V_ef_ecs_1 * 1000, coldC: given.theta_retour_aval_1, departureC: given.theta_depart_aval_1 })
    near(found.flowM3PerHour, wanted.qv_aval, 'flow')
    near(found.hours, wanted.t_puis, 'time')
    near(found.last.litres, wanted.V_ef_ecs && wanted.V_ef_ecs * 1000, 'hot water')
    near(found.last.coldC, wanted.theta_retour_aval, 'cold water')
    near(found.last.departureC, wanted.theta_depart_aval, 'departure')
  })

  const hours = chosen('exchanger-for-hot-water-in-an-hour')
  it.each(hours)('needs the temperature of the specification: $id', ({ given, expect: wanted }) => {
    const found = plateExchangerHour({ pump: pumpOf(given), nominalFlowM3PerHour: given.qv_prim_nom, waterFlowM3PerHour: given.qv_ecs_nom, transferWPerK: given.UA_ech, pumpPowerW: given.Pw_circ_prim },
      { last: { litres: 0, coldC: given.theta_retour_aval, departureC: given.theta_depart_aval }, flowM3PerHour: given.qv_aval, hours: given.t_puis }, given.Q_req_ECS)
    near(found.tankFlow, wanted.qv_prim, 'flow of the tank side')
    near(found.neededC, wanted.theta_entree_ech, 'temperature')
    near(found.pumpWh, wanted.W_circ_prim, 'pump')
  })

  const passes = chosen('tank-draw-through-an-exchanger')
  it.each(passes)('draws what the specification draws: $id', ({ given, expect: wanted }) => {
    const asked = given.passage === 'first' ? (given.Q_req_ECS - given.Q_rechauf_boucle) / given.Nb_assembl : given.Q_report_before
    const found = passThroughExchanger({ coldC: given.theta_retour_aval, tankFlow: given.qv_prim, givesPerK: given.eps_eff * Math.min(given.qv_aval, given.qv_prim), neededC: given.theta_entree_ech, constantSpeed: given.Type_Circulateur === 'constant' },
      given.theta_b4_before, asked, given.V_z)
    near(found.litres, wanted.V_p, 'water')
    near(found.returnC, wanted.theta_retour_ballon, 'return')
    near(found.missingWh, wanted.Q_w_sto_unit_report, 'left over')
  })

  /** The library returns the water of the loop to the bottom of the tank. A connection of its own is refused. */
  const loops = chosen('tank-that-keeps-a-loop-warm', given => given.Is_retour_boucle_separe === 0)
  it.each(loops)('warms the loop as the specification does: $id', ({ given, expect: wanted }) => {
    const found = passForLoop({ loopWh: given.Q_rechauf_boucle / given.Nb_assembl, returnC: given.theta_retour_boucle, topC: given.theta_b4_before, zoneLitres: given.V_z, drawHours: given.t_puis, loopPumpPowerW: given.Pw_circ_prim_RB })
    near(found.litres, wanted.V_p, 'water')
    near(found.missingWh + given.Q_report_puisage, wanted.Q_w_sto_unit_report, 'left over')
    near(found.pumpWh, wanted.W_circ_prim_RB, 'pump')
  })

  it('is compared in enough cases', () => {
    expect([exchangers, draws, hours, passes, loops].map(list => list.length >= 20)).toEqual([true, true, true, true, true])
    expect(LONGEST_OWED_HOURS).toBe(12)
  })
})
