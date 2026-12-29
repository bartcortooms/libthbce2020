// AMB-332 to AMB-335: radiators that heat with computers (Annexe III §16.14), one hour by hand and in a study file.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeSummer, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { numbersOfCep, preparedCep } from '../fast/bridge/index.js'
import { calculateRoomHeatersHour } from '../dist/method/core/generation/radiators-with-computers.js'
import { annual as flowsOf } from '../examples/studio/energy.ts'
import { curvesOf } from '../examples/studio/curves.ts'
import { branchOf, codes, component, cooled, emitterOf, heatersOf, leaves, replaced, run, study } from './rsee-homes.js'

describe('an hour of electric heaters of which some have computers', () => {
  // Two sorts of 1000 W on 90 % of the floor, and 500 W of ordinary heaters on the rest.
  const radiators = [{ count: 1, fullPower: 1000, computerPower: 400, standbyPower: 10, supplyEfficiency: 0.8 },
    { count: 2, fullPower: 500, computerPower: 200, standbyPower: 5, supplyEfficiency: 1 }]
  const heaters = { kind: 'DIRECT_JOULE', generatorId: 'r', generationId: 'g', groupId: 'home', service: 'HEATING', nominalPower: 2500, computers: { servedShare: 0.9, radiators } }
  const hour = (fresh, changes, own = heaters) => calculateRoomHeatersHour(own, { endHour: 1, fresh, previous: { remainingEnergy: 100, withComputers: 60 }, authorized: true, ...changes })

  it('follows the equations by hand', () => {
    const found = hour(1000)
    // 900 Wh and the 60 Wh that these radiators owe, half for each sort. Then 100 and 40 Wh for the others.
    // First sort: 480 - 10 of standby = 470 Wh into the supply, of which 0.8 reaches the computers: 376 Wh.
    const loss = (1 / 0.8 - 1 / 0.95) * 376
    // Second sort: 10 of standby and 400 of computers leave 70 Wh to the element.
    expect(found.withComputers.requested).toBeCloseTo(960, 9)
    expect(found.withComputers.standby).toBe(20)
    expect(found.withComputers.supplyLoss).toBeCloseTo(loss, 9)
    expect(found.withComputers.element).toBeCloseTo(70, 9)
    expect(found.withComputers.interruption).toBeCloseTo(0.776, 9)
    expect(found.withComputers.consumed).toBeCloseTo(164.9865263158, 9)
    expect(found.withComputers.uncounted).toBeCloseTo(960 - 164.9865263158, 9)
    expect(found.suppliedEnergy).toBeCloseTo(1100, 9)
    expect(found.consumedEnergy).toBeCloseTo(140 + 164.9865263158, 9)
    expect(found.electricity.energy).toBe(found.consumedEnergy)
    expect(found.remainingEnergy).toBeCloseTo(0, 9)
  })

  it('leaves to each generation what it could not give', () => {
    // 2700 + 60 of 2000 Wh. The others could give more than their 300 + 40 Wh, but are not asked.
    const found = hour(3000)
    expect(found.suppliedEnergy).toBeCloseTo(2340, 9)
    expect(found.remainingEnergy).toBeCloseTo(760, 9)
    expect(found.withComputers.remaining).toBeCloseTo(760, 9)
  })

  it('takes the standby in the season without heat, and nothing outside it', () => {
    const nothing = { remainingEnergy: 0, withComputers: 0 }
    expect(hour(0, { previous: nothing })).toMatchObject({ suppliedEnergy: 0, consumedEnergy: 20, remainingEnergy: 0 })
    const outside = hour(0, { authorized: false })
    expect(outside).toMatchObject({ suppliedEnergy: 0, consumedEnergy: 0, remainingEnergy: 100, withComputers: { requested: 60, remaining: 60, consumed: 0 } })
  })

  it('is that of ordinary heaters without computers, except the shares', () => {
    expect(hour(1000, {}, { ...heaters, computers: undefined })).toMatchObject({ suppliedEnergy: 1100, consumedEnergy: 1100 })
  })

  it('refuses powers and shares that do not fit', () => {
    const own = (computers, more) => () => hour(1000, {}, { ...heaters, ...more, computers: { ...heaters.computers, ...computers } })
    expect(own({ servedShare: 1 })).toThrow('nominalPower')
    expect(own({}, { nominalPower: 2000 })).toThrow('nominalPower')
    expect(own({ servedShare: 0 })).toThrow('servedShare')
    expect(own({ radiators: [] })).toThrow('radiators')
    expect(own({ radiators: [{ ...radiators[0], power: 1 }] })).toThrow('unknown field')
    expect(own({ servedShare: 1 }, { nominalPower: 2000 })).not.toThrow()
  })
})

const qrad = (index, changes) => `<T5_QARNOT_QRAD>${leaves({ Index: index, Name: 'MARKER-radiator', Rdim: 1, Idpriorite_Ch: 1, Pw_abs_Qrad_pc: 1000, Pw_abs_CM_pc: 400, Pw_abs_veille: 10, Eta_alimentation: 0.9, ...changes })}</T5_QARNOT_QRAD>`
/** Radiators with computers on 90 % of the floor, two sorts in one generation, and an electric heater in the bathrooms. */
function file(count = 1, { priority = 1, second = {} } = {}) {
  const digital = replaced(replaced(heatersOf(1, 1, 1), /<Generateur_Effet_Joule>.*<\/Generateur_Effet_Joule>/s, qrad(1, { Rdim: count }) + qrad(2, { Rdim: 6 * count, Pw_abs_Qrad_pc: 500, Pw_abs_CM_pc: 150, ...second })),
    '<Type_Priorite>1<', `<Type_Priorite>${priority}<`)
  return study(count, { usage: count > 1 ? 2 : 1, equipment: { emitters: emitterOf(1, 0.9, 1) + emitterOf(2, 0.1, 2), generations: digital + heatersOf(2, 1, 2 * count), branches: branchOf(1, 1) + branchOf(2, 2) } })
}

describe('radiators with computers in a study file', () => {
  const { declaration, blockers, approximated } = importRseeEnergy(file())

  it('are carried as written', () => {
    expect(blockers).toEqual([])
    expect(codes(approximated)).toContain('RADIATORS_WITH_COMPUTERS')
    // Each generation keeps its own part of the demand.
    expect(codes(approximated)).not.toContain('HEATERS_JOINED')
    expect(component(declaration, 'heating').generator).toMatchObject({ nominalPower: 6000, computers: { servedShare: expect.closeTo(0.9, 12), radiators: [
      { count: 1, fullPower: 1000, computerPower: 400, standbyPower: 10, supplyEfficiency: 0.9 },
      { count: 6, fullPower: 500, computerPower: 150, standbyPower: 10, supplyEfficiency: 0.9 }] } })
    expect(JSON.stringify(declaration)).not.toContain('MARKER')
  })

  it('count their electricity in every hour of the year', async () => {
    const [report, plain] = [await run(declaration), await run(withoutComputers(declaration))], { hours, finalEnergy: { detail: { annual } } } = report
    let none = 0, warm = 0, free = 0, owed = 0
    for (const { radiatorsWithComputers: own, services: { heating }, electricityWh, heatingAuthorized } of hours.energy) {
      const other = heating.suppliedWh - own.suppliedWh
      // Their part of the floor, and what they themselves could not give before.
      expect(Math.abs(own.requestedWh - 0.9 * heating.freshWh - owed)).toBeLessThan(1e-6)
      owed = own.remainingWh
      expect(Math.abs(electricityWh.heating - other - own.consumedWh)).toBeLessThan(1e-6)
      if (!heatingAuthorized) { expect(own.consumedWh).toBe(0); continue }
      expect(own.standbyWh).toBeCloseTo(70, 9)
      free += own.uncountedWh
      // The first sort works above 10 Wh of its quarter of the demand, and the second above 60 Wh of the rest.
      if (own.suppliedWh <= 40) { none++; expect(own.consumedWh).toBeCloseTo(70, 9) }
      // In service all electricity becomes heat (p. 1669).
      else if (own.suppliedWh > 80) { warm++; expect(Math.abs(own.consumedWh + own.uncountedWh - own.suppliedWh)).toBeLessThan(1e-6) }
    }
    expect(none).toBeGreaterThan(100)
    expect(warm).toBeGreaterThan(1000)
    expect(annual.radiatorsWithComputers.uncounted).toBeCloseTo(free, 3)
    // The heat, the comfort and the hot water stay the same. Only the electricity of the heating is less.
    expect(report.dh.value).toBe(plain.dh.value)
    const { heating, ...rest } = annual.electricity.consumed, { heating: whole, ...same } = plain.finalEnergy.detail.annual.electricity.consumed
    expect(rest).toEqual(same)
    expect(whole - heating).toBeCloseTo(hours.energy.reduce((sum, { radiatorsWithComputers: own }) => sum + own.suppliedWh - own.consumedWh, 0), 3)
    expect(report.cep.value).toBeLessThan(plain.cep.value)
    // The picture of the Atelier does not say that this heat comes from the air.
    const flows = flowsOf({ report, curves: curvesOf({ bbio: [], comfort: [], energy: hours.energy }) })
    expect(flows.computers).toBeCloseTo(hours.energy.reduce((sum, { radiatorsWithComputers: own }) => sum + own.suppliedWh - own.consumedWh, 0), 0)
    expect(flows.fumes).toBe(0)
    expect(flows.air).toBeCloseTo(flows.houseAir + Math.max(0, flows.water - flows.used.water), 3)
  }, 60000)

  it('are those of one home in a building of equal flats', () => {
    const many = importRseeEnergy(file(3))
    expect(many.blockers).toEqual([])
    expect(component(many.declaration, 'heating').generator.nominalPower).toBeCloseTo(6000, 9)
    expect(component(many.declaration, 'heating').generator.computers.radiators.map(({ count }) => count)).toEqual([1, 6])
  })

  it('are refused in a cascade, with other values, or as another kind of emitter', () => {
    const blocked = xml => codes(importRseeEnergy(xml).blockers)
    expect(blocked(file(1, { priority: 2 }))).toEqual(['HEATING_SYSTEM'])
    for (const second of [{ Eta_alimentation: 0 }, { Eta_alimentation: 1.1 }, { Pw_abs_veille: 501 }, { Rdim: 1.5 }]) expect(blocked(file(1, { second })), JSON.stringify(second)).toEqual(['HEATING_SYSTEM'])
    for (const [from, to] of [['<Typologie_Emetteur_Chaud>2<', '<Typologie_Emetteur_Chaud>1<'], ['<Classe_Variation_Spatiale_Chaud>4<', '<Classe_Variation_Spatiale_Chaud>5<']]) {
      expect(blocked(replaced(file(), from, to)), to).toEqual(['HEATING_EMITTERS'])
    }
  })

  it('need wall heaters for their part of the floor in a declaration', () => {
    const changed = globalThis.structuredClone(declaration)
    component(changed, 'heating').emitter.spatialClass = 'C'
    const { preflight } = compileDeclaration(changed, teachingClimate(siteOf(changed)))
    for (const mode of ['dh', 'thc']) expect(preflight[mode].issues.map(({ message }) => message).join(), mode).toMatch(/class B3/)
  })
})

describe('beside other equipment, radiators with computers', () => {
  const declared = importRseeEnergy(file()).declaration

  it('are refused in a house that is cooled (p. 1663)', () => {
    const house = importRseeSummer(cooled()).declaration, ready = own => compileDeclaration(own, teachingClimate(siteOf(own))).preflight.dh
    expect(ready(house).status).toBe('ready')
    component(house, 'heating').generator.computers = { servedShare: 1, radiators: [{ count: 10, fullPower: 1000, computerPower: 400, standbyPower: 10, supplyEfficiency: 0.9 }] }
    expect(ready(house).issues.map(({ message }) => message).join()).toMatch(/without cooling/)
  })

  it('are refused by the fast calculation, which gives the DH of the house', async () => {
    const study = compileDeclaration(declared, teachingClimate(siteOf(declared))), plain = compileDeclaration(withoutComputers(declared), study.climate)
    const numbers = own => numbersOfCep(preparedCep(own), own.climate), fast = await loadFast()
    expect(numbers(plain).length).toBeGreaterThan(0)
    expect(() => numbers(study)).toThrow(expect.objectContaining({ name: 'Refused', code: 'EQUIPMENT', where: 'radiators that heat with computers' }))
    expect(fast.cep(study)).toMatchObject({ refused: 'EQUIPMENT', reason: expect.stringContaining('computers') })
    // Nothing of a heater without water counts for the DH.
    expect(fast.dh(study)).toEqual(fast.dh(plain))
  })
})

/** The same heaters as ordinary ones. */
function withoutComputers(declaration) {
  const copy = globalThis.structuredClone(declaration)
  delete component(copy, 'heating').generator.computers
  return copy
}
