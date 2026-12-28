// AMB-291: one machine that heats the air of the rooms and the water of a tank (Annexe III Tableau 148, line 5).
import { beforeAll, describe, expect, it } from 'vitest'
import { importRseeEnergy } from 'libthbce2020'
import { calculateAirToAirHeatPumpHour, prepareAirToAirHeatPump } from '../dist/method/core/generation/air-to-air-heat-pump.js'
import { hotWaterAtFullPower, inRemainingTime, sameMachineIssue } from '../dist/method/core/generation/air-heating-and-hot-water.js'
import { branchOf, codes, component, emitterOf, heatersOf, leaves, outdoor, replaced, run, study, table, waterOf } from './rsee-homes.js'

describe('an hour', () => {
  // 600 W at full power for hot water, 10 W at rest, and a quarter of the hour.
  it('gives hot water the full power for its time, and the rest outside the season', () => {
    const inSeason = hotWaterAtFullPower({ idlePowerW: 10, heatingAuthorized: true }, 0.25, 600)
    expect(inSeason.compressor + inSeason.cycling + inSeason.auxiliary).toBeCloseTo(150, 12)
    const outside = hotWaterAtFullPower({ idlePowerW: 10, heatingAuthorized: false }, 0.25, 600)
    expect(outside.compressor + outside.cycling + outside.auxiliary).toBeCloseTo(150 + 7.5, 12)
  })

  it('leaves the other part to the heating', () => {
    const hour = { suppliedPerMachine: 900, compressorPerMachine: 400, cyclingPerMachine: 8, auxiliaryPerMachine: 10 }
    expect(inRemainingTime(hour, 0.75)).toEqual({ ...hour, compressorPerMachine: 300, cyclingPerMachine: 6 })
    expect(inRemainingTime(hour, 1)).toBe(hour)
  })
})

describe('the link between the two declarations', () => {
  const idleRatio = { status: 'CERTIFIED', ratio: 0.01 }
  const heating = { kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING', generatorId: 'machine', identicalMachines: 1, idleRatio }, water = { generator: { alsoHeats: 'machine', idleRatio } }
  it('needs the same machine, with one power at rest and one tank for each home', () => {
    expect(sameMachineIssue(water, heating)).toBeUndefined()
    expect(sameMachineIssue({ generator: { idleRatio } }, undefined)).toBeUndefined()
    expect(sameMachineIssue(water, undefined)).toContain('alsoHeats')
    expect(sameMachineIssue(water, { ...heating, generatorId: 'another' })).toContain('alsoHeats')
    expect(sameMachineIssue({ generator: { alsoHeats: 'machine', idleRatio: { status: 'SOURCE_DEFAULT' } } }, heating)).toContain('power at rest')
    expect(sameMachineIssue({ ...water, tanksPerHome: 2 }, heating)).toContain('one tank')
  })
})

/** Heating at 7 and -7 °C outdoors, and hot water at 7 °C. */
const both = { Sys_Thermo_ds: 5, Statut_Donnee_Ch: 1, Theta_Aval_Air_Extrait_Air_Recycle_Ch: 1, Theta_Amont_Air_Extrait_Air_Recycle_Ch: 2,
  Performance_Ch: table(5, 5, [3, 3, 4], [3, 1, 2.4]), Pabs_Ch: table(5, 5, [3, 3, 1.5], [3, 1, 1.7]), COR_Ch: table(5, 5, [3, 3, 1], [3, 1, 1]), Lim_Theta_Ch: 0,
  Statut_Donnee_Ecs: 1, Theta_Aval_Air_Eau_Ecs: 1, Theta_Amont_Air_Eau_Ecs: 1, Performance_Ecs: table(7, 5, [4, 2, 2.9]), Pabs_Ecs: table(7, 5, [4, 2, 0.8]), COR_Ecs: table(7, 5, [4, 2, 1]), Lim_Theta_Ecs: 0,
  Statut_Fonct_Part_Ch: 1, Fonctionnement_Compresseur_Ch: 1, Statut_Fonctionnement_Continu_Ch: 2, Statut_Taux_Ch: 1, Taux_Ch: 0.01, Typo_Emetteur_Ch: 4 }
const unit = share => ['<Typologie_Emetteur_Chaud>2<', '<Classe_Variation_Spatiale_Chaud>4<', '<Delta_Temp_vt_ch>0.3<'].reduce((text, from, i) =>
  replaced(text, from, ['<Typologie_Emetteur_Chaud>1<', '<Classe_Variation_Spatiale_Chaud>3<', '<Delta_Temp_vt_ch>0.5<'][i]), emitterOf(1, share, 1))
/** `count` homes, each with units for 90 % of the floor and an electric heater for the rest. */
const homes = (count = 1, changes = {}) => {
  const water = replaced(replaced(waterOf(count, outdoor), /Source_Ballon_Base_Thermodynamique_Elec>/g, 'Source_Ballon_Base_Thermodynamique_Elec_DoubleService>'), '<Sys_Thermo_Ecs>1</Sys_Thermo_Ecs>', leaves({ ...both, ...changes }))
  return study(count, { water: false, equipment: { emitters: unit(0.9) + replaced(emitterOf(2, 0.1, 2), '<detection_presence>1<', '<detection_presence>0<'), generations: heatersOf(2, 1, 2 * count) + water, branches: branchOf(1, 20) + branchOf(2, 2) } })
}

describe('a study file with one machine for the air and the water', () => {
  const imported = importRseeEnergy(homes())

  it('is carried as one machine', () => {
    const { declaration, blockers, mapped } = imported
    expect(blockers).toEqual([])
    expect(codes(mapped)).toContain('AIR_AND_WATER')
    expect(codes(mapped)).not.toContain('AIR_HEATING')
    const { generator } = component(declaration, 'air-units'), { system } = component(declaration, 'hot-water')
    expect(generator).toMatchObject({ performance: { cop: [[2.4, 4]], absorbedPowerW: [[1700, 1500]] }, compressor: { kind: 'VARIABLE' }, idleRatio: { status: 'JUSTIFIED', ratio: 0.01 } })
    expect(system.generator).toMatchObject({ alsoHeats: generator.generatorId, idleRatio: generator.idleRatio, ecs: { performance: { copPivot: 2.9, absorbedPowerPivotW: 800 } } })
  })

  it('may be written once for two homes', () => {
    const { declaration, blockers } = importRseeEnergy(homes(2))
    expect(blockers).toEqual([])
    expect(component(declaration, 'hot-water').system.generator).toEqual(component(imported.declaration, 'hot-water').system.generator)
  })

  it('is refused with a missing value or another kind of machine', () => {
    expect(codes(importRseeEnergy(homes(1, { Statut_Donnee_Ecs: 9 })).blockers)).toContain('WATER_HEATER_VALUES')
    expect(codes(importRseeEnergy(homes(1, { Statut_Donnee_Ch: 9 })).blockers)).toContain('HEAT_PUMP_VALUES')
    expect(importRseeEnergy(homes(1, { Sys_Thermo_ds: 4 })).declaration).toBeUndefined()
  })

  describe('in a year', () => {
    const apartOf = declaration => {
      const other = globalThis.structuredClone(declaration)
      const { generator } = component(other, 'hot-water').system
      delete generator.alsoHeats
      generator.idleRatio = { status: 'SOURCE_DEFAULT' }
      return other
    }
    let one, two
    beforeAll(async () => { one = await run(imported.declaration); two = await run(apartOf(imported.declaration)) }, 120000)

    it('never uses more than a whole hour for both', () => {
      expect([one.dh.status, one.cep.status]).toEqual(['computed', 'computed'])
      let busy = 0
      for (const { airUnit, storage, outdoorC } of one.hours.energy) {
        if (!(storage.baseChargeWh > 0 && airUnit.suppliedWh > 0)) continue
        busy++
        // The heating gets less than the machine could give alone: between -7 and 7 °C, 1.7 kW × 2.4 = 4.08 kW to 1.5 kW × 4 = 6 kW.
        if (outdoorC >= -7 && outdoorC <= 7) expect(airUnit.suppliedWh).toBeLessThan(6000)
      }
      expect(busy).toBeGreaterThan(50)
    })

    it('differs from two machines in the hot water, by the losses at part load and the power at rest', () => {
      const water = ({ finalEnergy }) => finalEnergy.detail.annual.electricity.consumed.ecs
      expect(water(one)).toBeLessThan(water(two))
      expect(water(one)).toBeGreaterThan(0.7 * water(two))
    })
  })

  it('heats the rooms at full power for the time that is left', () => {
    const { generator } = component(imported.declaration, 'air-units'), { generatorId, generationId, groupId } = generator
    const hour = availableFraction => calculateAirToAirHeatPumpHour(prepareAirToAirHeatPump(generator), { generatorId, generationId, groupId, endHour: 1, requestedEnergyIncludingCarry: 10000,
      outdoorAirC: 7, meanIndoorAirC: 20, heatingAuthorized: true, availableFraction })
    // 1.5 kW × 4 at 7 °C. The certified COP has no margin. At rest it takes 1.1 × 0.01 × 1500 = 16.5 W (justified share, p. 808), which counts for the whole hour (AMB-167).
    expect(hour(1)).toMatchObject({ suppliedEnergy: 6000, consumedEnergy: 1500 })
    expect(hour(0.5).suppliedEnergy).toBeCloseTo(3000, 9)
    expect(hour(0.5).consumedEnergy).toBeCloseTo(0.5 * (1500 - 16.5) + 16.5, 9)
  })

  it('needs the heating to be the machine that it names', async () => {
    const other = globalThis.structuredClone(imported.declaration)
    component(other, 'hot-water').system.generator.alsoHeats = 'another'
    const refused = await Promise.resolve().then(() => run(other)).then(({ cep }) => cep.status, () => 'refused')
    expect(refused).not.toBe('computed')
  })
})
