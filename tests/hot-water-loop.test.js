// AMB-195: a hot water loop with a pump between shared tanks and the homes (Annexe III §9.8.3.2).
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { compileDeclaration, simulate } from 'libthbce2020'
import { prepareHotWaterLoop } from '../dist/method/core/thermal-model/hot-water-loop.js'
import { component, run } from './rsee-homes.js'
import { climate, clone, declaration, energies, group, heater, hoursOf, outletsOf, studyWith, tapsOf, total } from './water-heater-groups.js'

const vectors = JSON.parse(readFileSync(new URL('../spec/vectors/hot-water-pipes-between-groups.json', import.meta.url), 'utf8'))
/** 60 m in the rooms and 10 m through a space with b = 0.5, for 4 homes. */
const loop = { kind: 'LOOP', homes: 4, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, bufferThermalCoefficient: 0.5, pumpPowerW: 40 }
const homes = tapsOf(outletsOf(4, 1))
/** Four homes on this number of tanks of 300 L. */
const shared = (network, tanks = 2, fields = {}) => {
  const own = heater('a', { litres: 300, tanksPerHome: tanks / 4, ...fields })
  return group(homes, { ...own, secondary: { ...own.secondary, primaryNetwork: network } })
}

describe('a hot water loop', () => {
  // The library has no wire along the pipes, no heater in the loop, no days without hot water and no central solar tank, and takes b from 0 to 1.
  const known = vectors.cases.filter(({ given, expect: wanted, readings }) => wanted !== 'refused' && !readings && given.Type_reseau === 'loop' && given.Is_rechauf_bcl_e === 0 &&
    given.depart_ballon === 0 && given.i_ecs.includes(1) && given.b_therm >= 0 && given.b_therm <= 1 && Math.max(...given.theta_2nd_e) >= 50)
  it.each(known)('follows the specification: $id', ({ given, expect: wanted, intermediate }) => {
    const departure = Math.max(...given.theta_2nd_e), drawn = given.Q_w_2nd_e.reduce((sum, value) => sum + value, 0)
    const prepared = prepareHotWaterLoop({ kind: 'LOOP', homes: 1, heatedLength: given.L_vc_prim_bcl_e, outsideLength: given.L_hvc_prim_bcl_e, linearLossWPerMK: given.U_prim_e,
      bufferThermalCoefficient: given.b_therm, pumpPowerW: given.P_circ_e }, departure)
    const none = { pipeLoss: 0, unrecoveredLoss: 0, recoveredForNextHour: { convective: 0, radiative: 0 } }
    const { secondary, enteringC } = prepared.withLoop(none, drawn, given.theta_cw, given.theta_ext)
    const near = (found, value, name) => expect(Math.abs(found - value), name).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(value)))
    near(secondary.loop.insideLossWh, wanted.phi_pertes_vc_prim_e, 'loss in the rooms')
    near(secondary.loop.outsideLossWh, wanted.phi_pertes_hvc_prim_e, 'loss outside')
    near(drawn + secondary.pipeLoss, wanted.Q_w_prim_e, 'demand on the tank')
    near(secondary.loop.pumpWh, wanted.W_aux_dp_e, 'pump')
    const entering = wanted.theta_entrant_prim_e ?? intermediate?.theta_entrant_prim_e
    if (entering !== undefined) near(enteringC, entering, 'water that enters')
  })
  it('is compared in enough cases', () => {
    expect(known.length).toBeGreaterThan(5)
    expect(known.filter(({ expect: wanted }) => wanted.theta_entrant_prim_e !== undefined).length).toBeGreaterThan(0)
  })

  it('loses heat in every hour, at night too, and the tanks make up for it', () => {
    const hours = hoursOf(shared(loop), 600), without = hoursOf(shared('NONE'), 600)
    // Water leaves at 53 °C and returns at 48 °C, 50.5 °C on average (Eqs. 1740, 1742 and 1743). Inside: 0.2 · 60 · 30.5 = 366 W for four homes.
    // Outdoors 7 °C gives 13.5 °C around the other part: 0.2 · 10 · 37 = 74 W (Eqs. 1744 and 1745). The outdoor air swings around 7 °C by whole days.
    expect(hours[11].secondary.loop.insideLossWh).toBeCloseTo(366 / 4, 9)
    expect(total(hours, hour => hour.secondary.loop.outsideLossWh) / 600).toBeCloseTo(74 / 4, 9)
    expect(total(hours, energies.pipes) - total(without, energies.pipes)).toBeCloseTo(600 * (366 + 74) / 4, 6)
    expect(hours[11].secondary.loop.pumpWh).toBe(10)
    for (const [i, hour] of hours.entries()) {
      expect(hour.recoveredForNextHour.convective - hour.tank.standingLossEnergy * 0.3 - without[i].secondary.recoveredForNextHour.convective).toBeCloseTo(0.3 * 366 / 4, 9)
      expect(hour.demand.energyDemand).toBe(without[i].demand.energyDemand)
    }
    // What leaves the tanks is the hot water, the pipes and the loop, and the machines give more.
    expect(total(hours, energies.delivered)).toBeCloseTo(total(hours, energies.demand) + total(hours, energies.pipes) - hours.at(-1).service.drawCarry, 6)
    expect(total(hours, energies.heat) + total(hours, energies.element)).toBeGreaterThan(total(without, energies.heat) + total(without, energies.element) + 0.9 * 600 * 110)
  })

  it('sends water of 48 °C back into the tank when nobody draws', () => {
    // One home with a loop of its own. The first hours of the year have no draw. The tank starts at 50 °C, too cold for the taps, and is heated to 55 °C first.
    const own = heater('a', { litres: 300, element: false }), small = { ...loop, homes: 1, heatedLength: 15, outsideLength: 0 }
    const hours = hoursOf(group(tapsOf(outletsOf(1, 1)), { ...own, secondary: { ...own.secondary, primaryNetwork: small } }), 8)
    const isFull = ({ service, checkpoint }) => service.drawCarry === 0 && checkpoint.temperatures.every(value => Math.abs(value - 328.15) < 1e-9)
    const rest = hours.findIndex((hour, i) => i > 0 && hour.demand.energyDemand === 0 && isFull(hours[i - 1]))
    expect(rest).toBeGreaterThan(0)
    const hour = hours[rest], lost = 0.2 * 15 * 30.5
    expect(hour.secondary.pipeLoss).toBeCloseTo(lost, 9)
    // Each litre leaves at 55 °C and comes back at 48 °C, so it carries 7 K (Eqs. 1742 and 1951).
    expect(hour.plan.hotWaterDraw).toBeCloseTo(lost / (1.163 * 7), 6)
    // The machine brings the tank back to 55 °C: it gives the losses of the loop and those of the tank.
    expect(hour.tank.suppliedBaseHeat).toBeCloseTo(lost + hour.tank.standingLossEnergy, 6)
    expect(isFull(hour)).toBe(true)
  })

  it('without length or pump changes nothing', async () => {
    const [none, empty] = [await run(studyWith(shared('NONE'))), await run(studyWith(shared({ ...loop, heatedLength: 0, outsideLength: 0, pumpPowerW: 0 })))]
    expect(empty.dh.value).toBe(none.dh.value)
    expect(empty.cep.value).toBe(none.cep.value)
  }, 60000)

  it('counts in DH and Cep, with its pump as an auxiliary of the distribution', async () => {
    const [none, looped] = [await run(studyWith(shared('NONE'))), await run(studyWith(shared(loop)))]
    expect([looped.dh.status, looped.cep.status]).toEqual(['computed', 'computed'])
    expect(looped.dh.value).toBeGreaterThan(none.dh.value)
    const { electricity, hotWaterLoop, ecsPipeLoss } = looped.finalEnergy.detail.annual, before = none.finalEnergy.detail.annual
    expect(before).not.toHaveProperty('hotWaterLoop')
    expect(before.electricity.consumed.distributionAuxiliary).toBe(0)
    // 40 W for four homes in 8,760 hours, and 366 W.
    expect(electricity.consumed.distributionAuxiliary).toBeCloseTo(87600, 6)
    expect(hotWaterLoop.pumpWh).toBeCloseTo(87600, 6)
    expect(hotWaterLoop.insideLossWh).toBeCloseTo(8760 * 366 / 4, 4)
    // The pipes in the homes lose slightly less, because the rooms are warmer.
    const rest = ecsPipeLoss - hotWaterLoop.insideLossWh - hotWaterLoop.outsideLossWh
    expect(rest).toBeLessThan(before.ecsPipeLoss)
    expect(rest).toBeGreaterThan(0.99 * before.ecsPipeLoss)
    expect(electricity.consumed.ecs).toBeGreaterThan(before.electricity.consumed.ecs)
    expect(looped.hours.energy[100].hotWaterLoop.insideLossWh).toBeCloseTo(91.5, 9)
    // The rooms have the heat of the loop before the first hour too.
    const { convectiveW } = looped.hours.comfort[0].hotWaterRecovery
    expect(convectiveW - none.hours.comfort[0].hotWaterRecovery.convectiveW).toBeCloseTo(0.3 * 91.5, 9)
    expect(looped.assumptions.map(({ source }) => source)).toContain('AMB-195')
  }, 60000)

  it('is refused where the text has no answer or the numbers disagree', async () => {
    const refused = async change => {
      const own = clone(declaration), system = shared({ ...loop })
      change(system, system.secondary.primaryNetwork)
      component(own, 'hot-water').system = system
      const { dh } = await simulate(compileDeclaration(own, climate), { indicators: ['dh'] })
      expect(dh.status).toBe('unsupported')
      return dh.reasons.flatMap(({ inputPaths }) => inputPaths).join()
    }
    const at = 'secondary.primaryNetwork'
    expect(await refused((_, network) => { network.kind = 'TRACED' })).toContain(at)
    expect(await refused((_, network) => { network.homes = 5 })).toContain(at + '.homes')
    expect(await refused((_, network) => { delete network.pumpPowerW })).toContain(at + '.pumpPowerW')
    expect(await refused((_, network) => { network.bufferThermalCoefficient = 1.2 })).toContain(at + '.bufferThermalCoefficient')
    expect(await refused((_, network) => { network.flow = 1 })).toContain(at + '.flow')
    expect(await refused(system => { system.secondary.distributionTemperature = 45 })).toContain(at)
    expect(await refused(system => { system.tanksPerHome = 0.3 })).toContain('tanksPerHome')
  })
})
