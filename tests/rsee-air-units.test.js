// AMB-186: a reversible air-to-air machine in each home of a study file, with electric heaters in the bathrooms or without.
import { beforeAll, describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeSummer, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { codes, component, cooled, replaced, run, study } from './rsee-homes.js'

const sum = values => values.reduce((total, value) => total + value, 0)

describe('a reversible air-to-air machine of a study file', () => {
  const imported = importRseeEnergy(cooled())

  it('is carried as written, with the heaters of the bathrooms', () => {
    const { declaration, blockers, mapped, approximated } = imported
    expect(blockers).toEqual([])
    expect(codes(mapped)).toEqual(expect.arrayContaining(['AIR_UNITS', 'WATER_HEATER']))
    expect(codes(approximated)).toContain('AIR_UNIT_ROOMS')
    expect(codes(approximated)).not.toContain('COOLING_REPRESENTED')
    const { generator, emitter, cooling } = component(declaration, 'air-units')
    expect(generator).toMatchObject({ kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', identicalMachines: 1, idleRatio: { status: 'SOURCE_DEFAULT' },
      heating: { limits: { selector: 'EITHER', minimumOutdoorAirC: -15, maximumIndoorAirC: 32 }, compressor: { kind: 'VARIABLE', emitterTypology: 4, continuous: { status: 'SOURCE_DEFAULT' } },
        performance: { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [-7, 7], indoorAirTemperaturesC: [20], cop: [[2.4, 4]], absorbedPowerW: [[1700, 1500]], nominalHeatingPowerAt7W: 6000 } },
      cooling: { limits: { selector: 'BOTH', maximumOutdoorAirC: 46, minimumIndoorAirC: 16 }, compressor: { continuous: { status: 'JUSTIFIED', minimumLoadingRatio: 0.3, copRatioAtMinimum: 1.2 } },
        performance: { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [35], indoorAirTemperaturesC: [27], eer: [[3.5]], absorbedPowerW: [[1400]], performanceStatus: [['JUSTIFIED']] } } })
    expect(emitter).toMatchObject({ kind: 'NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS', unit: { spatialClass: 'B2', temporalControl: { status: 'CERTIFIED', variationK: 0.5 } },
      heaters: { bathrooms: { spatialClass: 'B3', generator: { nominalPower: 1000 } } } })
    expect(sum(emitter.servedAreasM2)).toBeCloseTo(92, 9)
    expect(emitter.bathroomsM2).toBeCloseTo(8, 9)
    expect(cooling).toMatchObject({ programming: { kind: 'NO_CLOCK' }, emitter: { temporalControl: { status: 'JUSTIFIED', measuredVariationK: -0.6 } } })
    expect(declaration.actualEquipment).toMatchObject({ heating: 'HEAT_PUMP', cooling: 'REVERSIBLE_AIR_TO_AIR_HP_COOLING', domesticHotWater: 'HEAT_PUMP_STORAGE' })
    expect(JSON.stringify(declaration)).not.toContain('MARKER')
  })

  it('gives all the heat of the home where a room has no emitter (AMB-258)', () => {
    const { declaration, blockers, approximated } = importRseeEnergy(replaced(cooled(), '<Rat_s_ch>0.55<', '<Rat_s_ch>0.05<'))
    expect(blockers).toEqual([])
    expect(codes(approximated)).toContain('ROOMS_WITHOUT_EMITTER')
    // Eq. 797 on 100 m²: (0.05 + 0.37) / 0.5 for the units and 0.08 / 0.5 for the heaters.
    const { emitter } = component(declaration, 'air-units')
    expect(sum(emitter.servedAreasM2)).toBeCloseTo(84, 9)
    expect(emitter.bathroomsM2).toBeCloseTo(16, 9)
  })

  it('may serve every room', () => {
    const { declaration, blockers } = importRseeEnergy(cooled(1, { bathrooms: false }))
    expect(blockers).toEqual([])
    expect(component(declaration, 'air-units').emitter).toMatchObject({ kind: 'SINGLE_NON_DUCTED_AIR', servedAreaRatio: 1, servedAreasM2: [100] })
  })

  it('may be written once for all homes or once for each, for houses and flats', () => {
    const parts = value => { const { generator, emitter } = component(importRseeEnergy(value).declaration, 'air-units'); return { generator, emitter } }
    const one = parts(cooled())
    for (const other of [parts(cooled(3)), parts(cooled(3, { apart: true })), parts(cooled(3, { usage: 2 }))]) {
      expect(other.generator).toEqual(one.generator)
      expect(other.emitter.heaters).toEqual(one.emitter.heaters)
      expect(sum(other.emitter.servedAreasM2)).toBeCloseTo(92, 9)
    }
  })

  it('keeps a justified variation of a heater, to which the method adds 0.5 K', () => {
    const { declaration } = importRseeEnergy(replaced(cooled(), '<Statut_Variation_Temporelle_Chaud>0</Statut_Variation_Temporelle_Chaud><Delta_Temp_vt_ch>0.3<', '<Statut_Variation_Temporelle_Chaud>1</Statut_Variation_Temporelle_Chaud><Delta_Temp_vt_ch>0.3<'))
    expect(component(declaration, 'air-units').emitter.heaters.bathrooms.temporalControl).toEqual({ status: 'JUSTIFIED', measuredVariationK: 0.3 })
  })

  describe('in a year', () => {
    let result
    beforeAll(async () => { result = await run(imported.declaration) }, 60000)

    it('gives the bathrooms their part of the heat, and cools the whole home', () => {
      const { finalEnergy: { detail: { annual } }, cep } = result, { consumed } = annual.electricity, { bathrooms } = annual.electricHeaters
      expect(annual.heatingNeed.emitterRequestWh).toBeGreaterThan(0)
      expect(bathrooms.supplied / annual.heatingNeed.emitterRequestWh).toBeCloseTo(0.08, 9)
      expect(bathrooms.consumed).toBe(bathrooms.supplied)
      expect(consumed.heating).toBeCloseTo(annual.airToAirHeatPump.consumed + bathrooms.consumed, 3)
      expect(consumed.cooling).toBeGreaterThan(0)
      // 2.3 per kWh of electricity over 100 m². A cooled home gets no allowance for its DH (§13.3.3).
      expect(cep.value).toBeCloseTo(2.3 * annual.electricity.totalConsumed / 1000 / 100, 6)
    })

    it('gives a row the figures of its homes', async () => {
      const row = await run(importRseeEnergy(cooled(3)).declaration)
      expect(row.cep.value).toBeCloseTo(result.cep.value, 9)
      expect(row.dh.value).toBeCloseTo(result.dh.value, 6)
    }, 60000)
  })

  describe('switched off for DH', () => {
    it('leaves the DH of the same home without air conditioning', async () => {
      const summer = async value => {
        const { declaration, blockers, approximated } = importRseeSummer(value)
        expect(blockers).toEqual([])
        return { notes: codes(approximated), dh: (await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh'] })).dh.value }
      }
      const without = await summer(study()), beside = await summer(cooled())
      expect(beside.notes).toContain('COOLING_REPRESENTED')
      expect(without.notes).not.toContain('COOLING_REPRESENTED')
      expect(without.dh).toBeGreaterThan(0)
      expect(beside.dh).toBe(without.dh)
    }, 60000)
  })

  it('is refused where the text or the library leaves something open', () => {
    const blockedBy = (from, to, base = cooled()) => { const { declaration, blockers } = importRseeEnergy(replaced(base, from, to)); expect(declaration).toBeUndefined(); return codes(blockers) }
    // Two emitters that share a room, ducted units, and units of different kinds.
    expect(blockedBy('<Rat_t_ch>1<', '<Rat_t_ch>0.4<')).toEqual(['AIR_CONDITIONED'])
    expect(blockedBy(/<Gest_vcv>0</g, '<Gest_vcv>3<')).toEqual(['AIR_CONDITIONED'])
    expect(blockedBy(/<P_VCV_gv>0</g, '<P_VCV_gv>90<')).toEqual(['AIR_CONDITIONED'])
    expect(blockedBy('<Delta_Temp_vt_ch>0.5<', '<Delta_Temp_vt_ch>0.7<')).toEqual(['AIR_CONDITIONED'])
    expect(blockedBy(/<Classe_Variation_Spatiale_Froid>2</g, '<Classe_Variation_Spatiale_Froid>3<')).toEqual(['AIR_CONDITIONED'])
    expect(blockedBy('<Rat_s_ch>0.08<', '<Rat_s_ch>0.09<')).toEqual(['HEATING_EMITTERS'])
    // A machine for several homes, on another air, or beside another one for the cooling.
    expect(blockedBy('<Rdim>1</Rdim><Cat_Gen>', '<Rdim>2</Rdim><Cat_Gen>')).toEqual(['HEATING_SYSTEM'])
    expect(blockedBy('<Rdim>3</Rdim><Cat_Gen>', '<Rdim>1</Rdim><Cat_Gen>', cooled(3))).toEqual(['HEATING_SYSTEM'])
    expect(blockedBy('<Sys_Thermo>2<', '<Sys_Thermo>3<')).toEqual(['HEATING_SYSTEM'])
    expect(blockedBy('<Pcirc_Prim_Fr>0<', '<Pcirc_Prim_Fr>40<')).toEqual(['HEATING_SYSTEM'])
    // Values that are missing or contradict each other.
    expect(blockedBy('<Theta_Amont_Air_Exterieur_Air_Recycle>2<', '<Theta_Amont_Air_Exterieur_Air_Recycle>3<')).toEqual(['HEAT_PUMP_VALUES'])
    expect(blockedBy('<Fonctionnement_Compresseur_Fr>1<', '<Fonctionnement_Compresseur_Fr>2<')).toEqual(['HEAT_PUMP_VALUES'])
    expect(blockedBy('<Typo_Emetteur_Fr>4<', '<Typo_Emetteur_Fr>3<')).toEqual(['EMITTER_CLASS'])
    expect(blockedBy('<Type_Pgrm_Fr>3<', '<Type_Pgrm_Fr>0<')).toEqual(['HEATING_PROGRAMME'])
  })
})
