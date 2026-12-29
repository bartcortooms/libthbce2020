// AMB-278 and AMB-279: an air-to-air machine that only heats in a study file, beside electric heaters of two kinds.
import { beforeAll, describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, siteOf, teachingClimate } from 'libthbce2020'
import { resolveAirUnitWithHeaters } from '../dist/method/core/thermal-model/air-unit-with-heaters.js'
import { resolveDhSingleJouleEmitter } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { AIR_AIR_EMITTER_TYPOLOGY, prepareAirToAirHeatPump } from '../dist/method/core/generation/air-to-air-heat-pump.js'
import { branchOf, codes, component, emitterOf, heatersOf, leaves, replaced, run, study, table } from './rsee-homes.js'

/** 7 and -7 °C outdoors at 20 °C indoors, both certified. */
const machine = `<Generation>${leaves({ Index: 1, Id_Bat: 1, Pos_Gen: 0, Type_Priorite: 1, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2 })}` +
  `<Generateur_Collection><Generateur_Thermodynamique_Elec_NonReversible>${leaves({ Index: 1, Name: 'MARKER-machine', Rdim: 1, Id_FouGen_Mod: 1, Sys_Thermo_Ch: 2, Id_Source_Amont: 1, Idpriorite_Ch: 1,
    Statut_Donnee: 1, Theta_Aval_Air_Exterieur_Air_Recycle: 1, Theta_Amont_Air_Exterieur_Air_Recycle: 2,
    Performance: table(5, 5, [3, 3, 4], [3, 1, 2.4]), Pabs: table(5, 5, [3, 3, 1.5], [3, 1, 1.7]), COR: table(5, 5, [3, 3, 1], [3, 1, 1]),
    Lim_Theta: 0, Valeur_Declaree_Defaut: 1, Fonctionnement_Compresseur: 1, Statut_Fonctionnement_Continu: 2, Statut_Taux: 2, Taux: 0, Typo_Emetteur: 3 })}</Generateur_Thermodynamique_Elec_NonReversible></Generateur_Collection>` +
  `<Source_Amont_Collection><Source_Amont>${leaves({ Index: 1, Id_Fl_Amont: 2, Source_Amont_Air: 1, Pvent_Gaine: 0 })}</Source_Amont></Source_Amont_Collection></Generation>`
const without = text => replaced(text, '<detection_presence>1<', '<detection_presence>0<')
/** A certified variation of an air unit is at least 0.4 K (§8.1.3.1.6). */
const unit = share => replaced(replaced(replaced(emitterOf(1, share, 1), '<Delta_Temp_vt_ch>0.3<', '<Delta_Temp_vt_ch>0.5<'), '<Typologie_Emetteur_Chaud>2<', '<Typologie_Emetteur_Chaud>1<'), '<Classe_Variation_Spatiale_Chaud>4<', '<Classe_Variation_Spatiale_Chaud>3<')
const entered = share => replaced(emitterOf(3, share, 2), '<Typologie_Emetteur_Chaud>2<', '<Pem_conv_ch>0.8</Pem_conv_ch><Typologie_Emetteur_Chaud>6<')
/** 100 m²: 60 with indoor units that detect people, 30 with radiant heaters and 10 with a heater whose share of convection is entered. */
const home = (shares = [0.6, 0.3, 0.1]) => study(1, { equipment: { emitters: unit(shares[0]) + (shares[1] ? without(emitterOf(2, shares[1], 2)) + without(entered(shares[2])) : ''),
  generations: machine + (shares[1] ? heatersOf(2, 1, 3) : ''), branches: branchOf(1, 1) + (shares[1] ? branchOf(2, 2) : '') } })

describe('a study file with an air-to-air machine that only heats', () => {
  const imported = importRseeEnergy(home())

  it('is carried as written', () => {
    const { declaration, blockers, mapped, approximated } = imported
    expect(blockers).toEqual([])
    expect(codes(mapped)).toEqual(expect.arrayContaining(['AIR_HEATING', 'PRESENCE_DETECTION', 'WATER_HEATER']))
    expect(codes(approximated)).toEqual(expect.arrayContaining(['AIR_UNIT_CLASS', 'AIR_UNIT_ROOMS']))
    const { kind, generator, emitter } = component(declaration, 'air-units')
    expect(kind).toBe('AIR_TO_AIR_HEAT_PUMP')
    expect(generator).toMatchObject({ kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING', category: 'NON_REVERSIBLE_HEATING', limits: { selector: 'NONE' }, compressor: { kind: 'VARIABLE', emitterTypology: 3 },
      performance: { outdoorAirTemperaturesC: [-7, 7], cop: [[2.4, 4]], absorbedPowerW: [[1700, 1500]], nominalHeatingPowerAt7W: 6000 } })
    expect(emitter).toMatchObject({ unit: { spatialClass: 'B2', presenceDetection: 'ROOM_BY_ROOM' },
      heaters: { bathrooms: { convectionCategory: 'WALL_RADIANT', generator: { nominalPower: 3000 }, otherHeaters: [{ convectiveShare: 0.8 }] } } })
    expect(emitter.heaters.bathrooms.otherHeaters[0].servedAreaRatio).toBeCloseTo(0.25, 12)
    expect(emitter.bathroomsM2).toBeCloseTo(40, 9)
    expect(JSON.stringify(declaration)).not.toContain('MARKER')
  })

  it('weighs the emission by floor area (Eqs. 797 to 800)', () => {
    const { shares, equivalent } = resolveAirUnitWithHeaters(component(imported.declaration, 'air-units').emitter)
    expect(shares.unit).toBeCloseTo(0.6, 12)
    // Tableau 85: 0.95 for air and 0.70 for a radiant panel. The third value is entered.
    expect(equivalent.convectiveFraction).toBeCloseTo(0.6 * 0.95 + 0.3 * 0.7 + 0.1 * 0.8, 12)
    expect(Math.abs(equivalent.presenceCorrection)).toBeCloseTo(0.6 * 0.15, 12)
  })

  it('may heat every room', () => {
    const { declaration, blockers } = importRseeEnergy(home([1]))
    expect(blockers).toEqual([])
    expect(component(declaration, 'air-units').emitter).toMatchObject({ kind: 'SINGLE_NON_DUCTED_AIR', presenceDetection: 'ROOM_BY_ROOM', servedAreaRatio: 1 })
  })

  it('is refused where a value is missing or has no meaning here', () => {
    const blocked = (from, to) => { const { declaration, blockers } = importRseeEnergy(replaced(home(), from, to)); expect(declaration).toBeUndefined(); return codes(blockers) }
    expect(blocked('<Typo_Emetteur>3<', '<Typo_Emetteur>2<')).toContain('EMITTER_CLASS')
    expect(blocked('<Statut_Donnee>1</Statut_Donnee><Theta_Aval_Air_Exterieur', '<Statut_Donnee>9</Statut_Donnee><Theta_Aval_Air_Exterieur')).toContain('HEAT_PUMP_VALUES')
    expect(blocked('<Pem_conv_ch>0.8<', '<Pem_conv_ch>1.2<')).toContain('HEATING_EMITTERS')
  })

  describe('in a year', () => {
    let result
    beforeAll(async () => { result = await run(imported.declaration) }, 60000)

    it('gives the heaters their part of the heat, with a machine that never cools', () => {
      const { finalEnergy: { detail: { annual } }, cep } = result
      expect(cep.status).toBe('computed')
      expect(annual.heatingNeed.emitterRequestWh).toBeGreaterThan(0)
      expect(annual.electricHeaters.bathrooms.supplied / annual.heatingNeed.emitterRequestWh).toBeCloseTo(0.4, 9)
      expect(annual.electricity.consumed.cooling).toBe(0)
    })
  })
})

describe('the values that a declaration may enter', () => {
  const other = { convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.2 }, presenceDetection: 'NONE' }
  const heater = { ...other, kind: 'CONVENTIONAL_SINGLE_JOULE', servedAreaRatio: 1, servedEnergyRatio: 1, localFans: 'NONE', backLoss: 'NONE' }

  it('uses an entered convective share, for its own kind of heater only', () => {
    expect(resolveDhSingleJouleEmitter({ ...heater, convectiveShare: 0.4 }).convectiveFraction).toBe(0.4)
    expect(resolveDhSingleJouleEmitter({ ...heater, convectiveShare: 0 }).convectiveFraction).toBe(0)
    // The other kind has none of its own, so it keeps the 0.70 of Tableau 85.
    expect(resolveDhSingleJouleEmitter({ ...heater, convectiveShare: 0.4, otherHeaters: [{ ...other, servedAreaRatio: 0.25 }] }).convectiveFraction).toBeCloseTo(0.75 * 0.4 + 0.25 * 0.7, 12)
    for (const convectiveShare of [-0.1, 1.1, Number.NaN, '0.5']) expect(() => resolveDhSingleJouleEmitter({ ...heater, convectiveShare })).toThrow('from 0 to 1')
  })

  it('takes class 3 or 4 for the machine, and no other', () => {
    const { generator } = component(importRseeEnergy(home()).declaration, 'air-units')
    const of = emitterTypology => () => prepareAirToAirHeatPump({ ...generator, compressor: { ...generator.compressor, emitterTypology } })
    expect(of(3)).not.toThrow()
    expect(of(AIR_AIR_EMITTER_TYPOLOGY)).not.toThrow()
    expect(of(2)).toThrow()
  })

  it('compiles', () => {
    const { declaration } = importRseeEnergy(home())
    expect(() => compileDeclaration(declaration, teachingClimate(siteOf(declaration)))).not.toThrow()
  })
})
