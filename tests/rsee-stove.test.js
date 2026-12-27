// AMB-201: a wood stove of a study file, with electric heaters in the other rooms and a heat pump water heater.
import { beforeAll, describe, expect, it } from 'vitest'
import { importRseeEnergy, importRseeSummer } from 'libthbce2020'
import { codes, component, extracted, replaced, run, study, withStove } from './rsee-homes.js'

describe('a wood stove of a study file', () => {
  const imported = importRseeEnergy(withStove())

  it('is carried with the electric heaters and the powers as written', () => {
    const { declaration, blockers, mapped, approximated } = imported
    expect(blockers).toEqual([])
    expect(codes(mapped)).toEqual(expect.arrayContaining(['WOOD_STOVE', 'WATER_HEATER']))
    expect(codes(approximated)).not.toContain('STOVE_LEVELS')
    const { emitter, generators } = component(declaration, 'heating').installation
    expect(emitter.rooms.map(({ part, areaM2, complementaryEmitter }) => [part, areaM2, complementaryEmitter])).toEqual([['A', 50, 'NONE'], ['B', 40, 'B_ELECTRIC'], ['BATH', 10, 'BATH_ELECTRIC']])
    expect(emitter.roomCoverage).toBe('COMPLETE_SINGLE_LEVEL_ACTUAL_ROOMS')
    expect(generators).toMatchObject({ stove: { nominalPowerKW: 6, efficiencyPercent: 80, auxiliaryPower: 60, temperatureRegulation: 'ROOM_THERMOSTAT' }, electricB: { nominalPower: 4000 }, electricBath: { nominalPower: 1000 } })
    expect(declaration.actualEquipment).toMatchObject({ heating: 'PELLET_COMPLEMENTARY_ELECTRIC', domesticHotWater: 'HEAT_PUMP_STORAGE' })
    expect(JSON.stringify(declaration)).not.toContain('MARKER')
  })

  describe('in a year', () => {
    let annual, result, two
    beforeAll(async () => {
      result = await run(imported.declaration)
      two = await run(importRseeEnergy(withStove({ levels: [2, 2] })).declaration)
      annual = result.finalEnergy.detail.annual
    }, 60000)

    it('shares the heat by page 533: all of part A, half of part B and none of the bathrooms for the stove', () => {
      const { stove, electricB, electricBath } = annual.pelletHeating, asked = annual.heatingNeed.emitterRequestWh
      expect(asked).toBeGreaterThan(0)
      // 0.5 x 1 + 0.4 x 0.5 = 0.7, then 0.4 x 0.5 = 0.2 and 0.1 x 1.
      expect(stove.freshDemand / asked).toBeCloseTo(0.7, 9)
      expect(electricB.freshDemand / asked).toBeCloseTo(0.2, 9)
      expect(electricBath.freshDemand / asked).toBeCloseTo(0.1, 9)
    })

    it('burns the heat over the efficiency, and runs its fan for the part of the hour that it works', () => {
      const { stove, electricB, electricBath } = annual.pelletHeating
      expect(annual.wood.totalConsumed).toBeCloseTo(stove.suppliedEnergy / 0.8, 3)
      // 60 W of 6 kW: 1 % of the heat supplied.
      expect(annual.electricity.consumed.heating).toBeCloseTo(0.01 * stove.suppliedEnergy + electricB.suppliedEnergy + electricBath.suppliedEnergy, 3)
    })

    it('counts wood in Cep and not in Cep,nr', () => expect(result.cep.value - result.cepNr.value).toBeGreaterThan(0))

    it('needs more heat when the stove serves two levels, because the rooms vary by 1.4 K and not 0.9 K', () => {
      expect(two.finalEnergy.detail.annual.heatingNeed.emitterRequestWh).toBeGreaterThan(annual.heatingNeed.emitterRequestWh)
    })

    it('takes one stove as serving two levels when the file writes one and two', async () => {
      const { declaration, approximated } = importRseeEnergy(withStove({ levels: [2, 1] }))
      expect(codes(approximated)).toContain('STOVE_LEVELS')
      expect((await run(declaration)).cep.value).toBe(two.cep.value)
    }, 60000)
  })

  it('leaves the DH import as it is with electric heaters', () => {
    const summer = value => importRseeSummer(value).declaration.installation
    expect(summer(withStove())).toEqual(summer(study()))
  })

  it('may stand beside a water heater on extracted air', () => {
    const { blockers, declaration } = importRseeEnergy(withStove({ water: extracted }))
    expect(blockers).toEqual([])
    expect(component(declaration, 'hot-water').kind).toBe('THERMODYNAMIC_WATER_HEATER')
  })

  it('is refused where the text has another rule or the file contradicts itself', () => {
    const refused = value => { const { declaration, blockers } = importRseeEnergy(value); expect(declaration).toBeUndefined(); return codes(blockers) }
    const changed = (from, to) => refused(replaced(withStove(), from, to))
    // A stove regulated by hand, other shares, rooms that do not add up, a variation that does not fit the level, a stove that stores heat.
    for (const [from, to] of [['<Regulation_Poele_Ou_Insert>0<', '<Regulation_Poele_Ou_Insert>1<'], [/<Rat_t_ch>0.5</g, '<Rat_t_ch>0.4<'], ['<Rat_s_ch>0.1<', '<Rat_s_ch>0.2<'],
      ['<Delta_Temp_vs_ch>0.9<', '<Delta_Temp_vs_ch>1.4<'], [/<Pem_conv_ch>0.5</g, '<Pem_conv_ch>0.35<'], ['<SHAB>100<', '<SHAB>120<']]) expect(changed(from, to)).toEqual(['HEATING_EMITTERS'])
    // No efficiency, two stoves, and a row of houses.
    expect(refused(withStove({ machine: { Eta_H_sys_N: 0 } }))).toEqual(['HEATING_SYSTEM'])
    expect(refused(withStove({ machine: { Rdim: 2 } }))).toEqual(['HEATING_SYSTEM'])
    expect(refused(withStove({ homes: 2 }))).toContain('HEATING_EMITTERS')
  })
})
