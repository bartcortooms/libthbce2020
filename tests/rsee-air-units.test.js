// AMB-186: a reversible air-to-air machine in each home of a study file, with electric heaters in the bathrooms or without.
import { beforeAll, describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeSummer, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { codes, component, emitterOf, heatersOf, branchOf, leaves, replaced, run, study } from './rsee-homes.js'

/** A table of `rows` by `columns` with these values, written as [row, column, value] from zero. */
const table = (rows, columns, ...values) => Array.from({ length: rows }, (_, i) => Array.from({ length: columns }, (_, j) => values.find(([row, column]) => row === i && column === j)?.[2] ?? 0).join(' ')).join(' ;')

const unitOf = (index, heating, cooling, branch) => `<Emetteur>${leaves({ Index: index, Name: 'MARKER-unit', Is_emetteur_chaud: 1, Is_emetteur_froid: 1, Per_dos: 0, Carac_Haut_Plafond: 0,
  Typologie_Emetteur_Chaud: 1, Classe_Variation_Spatiale_Chaud: 3, Statut_Variation_Temporelle_Chaud: 0, Delta_Temp_vt_ch: 0.5, detection_presence: 0, Rat_s_ch: heating, Rat_t_ch: 1,
  Typologie_Emetteur_Froid: 1, Classe_Variation_Spatiale_Froid: 2, Statut_Variation_Temporelle_Froid: 1, Delta_Temp_vt_fr: -0.6, Rat_s_fr: cooling, Rat_t_fr: 1, Gest_vcv: 0, P_VCV_gv: 0 })}` +
  `<Distribution_Groupe_Chaud>${leaves({ Type_2nd: 0, Id_Dist_1re: branch })}</Distribution_Groupe_Chaud><Distribution_Groupe_Froid>${leaves({ Type_2nd: 0, Id_Dist_1re: branch })}</Distribution_Groupe_Froid></Emetteur>`
/** Heating: 7 and -7 °C outdoors at 20 °C indoors, both certified. Cooling: 35 °C outdoors and 27 °C indoors, justified. */
const machineOf = (index, count) => `<Generation>${leaves({ Index: index, Id_Bat: 1, Pos_Gen: 0, Type_Priorite: 1, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2, Type_Gestion_Froid_Gen: 2 })}` +
  `<Generateur_Collection><Generateur_Thermodynamique_Elec_Autre>${leaves({ Index: 1, Name: 'MARKER-machine', Rdim: count, Cat_Gen: 509, Sys_Thermo: 2,
    Id_Source_Amont_Ch: 1, Statut_Donnee_Ch: 1, Theta_Aval_Air_Exterieur_Air_Recycle: 1, Theta_Amont_Air_Exterieur_Air_Recycle: 2,
    COP: table(5, 5, [3, 3, 4], [3, 1, 2.4]), Pabs_Ch: table(5, 5, [3, 3, 1.5], [3, 1, 1.7]), COR_Ch: table(5, 5, [3, 3, 1], [3, 1, 1]),
    Lim_Theta_Ch: 1, Theta_Max_Av: 32, Theta_Min_Am: -15, Valeur_Declaree_Defaut_Ch: 1, Fonctionnement_Compresseur_Ch: 1, Statut_Fonctionnement_Continu_Ch: 2, Statut_Taux_Ch: 2, Taux_Ch: 0, Typo_Emetteur_Ch: 4,
    Id_Source_Amont_Fr: 1, Statut_Donnee_Fr: 1, Theta_Aval_Air_Exterieur_Air_Recycle_Fr: 1, Theta_Amont_Air_Exterieur_Air_Recycle_Fr: 1,
    EER: table(4, 5, [1, 3, 3.5]), Pabs_Fr: table(4, 5, [1, 3, 1.4]), COR_Fr: table(4, 5, [1, 3, 2]),
    Lim_Theta_Fr: 2, Theta_Max_Am: 46, Theta_Min_Av: 16, Valeur_Declaree_Defaut_Fr: 1, Fonctionnement_Compresseur_Fr: 1, Statut_Fonctionnement_Continu_Fr: 1, LRcontmin_Fr: 0.3, CCP_LRcontmin_Fr: 1.2,
    Statut_Taux_Fr: 2, Typo_Emetteur_Fr: 4 })}</Generateur_Thermodynamique_Elec_Autre></Generateur_Collection>` +
  `<Source_Amont_Collection><Source_Amont>${leaves({ Index: 1, Id_Fl_Amont: 2, Source_Amont_Air: 1, Pvent_Gaine: 0 })}</Source_Amont></Source_Amont_Collection></Generation>`
const heater = (index, share, branch) => emitterOf(index, share, branch).replace('<detection_presence>1<', '<detection_presence>0<')

/** Homes of 100 m² with two units each, 55 and 37 m², and a bathroom of 8 m². The machines are written once, or once for each home. */
function cooled(count = 1, { bathrooms = true, apart = false, usage = 1 } = {}) {
  const homes = Array.from({ length: count }, (_, i) => i), branch = i => apart ? 2 * i + 1 : 1
  const emitters = homes.flatMap(i => [unitOf(3 * i + 1, bathrooms ? 0.55 / count : 0.6 / count, 0.6 / count, branch(i)), unitOf(3 * i + 2, bathrooms ? 0.37 / count : 0.4 / count, 0.4 / count, branch(i)),
    ...(bathrooms ? [heater(3 * i + 3, 0.08 / count, 50)] : [])]).join('')
  const machines = apart ? homes.map(i => machineOf(i + 1, 1)).join('') : machineOf(1, count)
  const cold = i => `<Distribution_Intergroupe_Froid>${leaves({ Index: branch(i), Lvc_Prim: 0, Lhvc_Prim: 0, Pcirc_Prim_Fr: 0, Id_Gen: apart ? i + 1 : 1 })}</Distribution_Intergroupe_Froid>`
  const machineBranches = apart ? homes : [0]
  let xml = study(count, { usage, equipment: { emitters, generations: machines + (bathrooms ? heatersOf(15, count, 1) : ''),
    branches: machineBranches.map(i => branchOf(branch(i), apart ? i + 1 : 1)).join('') + (bathrooms ? branchOf(50, 15) : '') } })
  xml = replaced(xml, '<Is_Climatise>0<', '<Is_Climatise>1<')
  xml = replaced(xml, '<Type_Pgrm_Ch>2<', '<Type_Pgrm_Fr>3</Type_Pgrm_Fr><Type_Pgrm_Ch>2<')
  return replaced(xml, '</Distribution_Intergroupe_Chaud_Collection>', '</Distribution_Intergroupe_Chaud_Collection><Distribution_Intergroupe_Froid_Collection>' +
    machineBranches.map(cold).join('') + '</Distribution_Intergroupe_Froid_Collection>')
}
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
    expect(blockedBy('<Rat_s_ch>0.08<', '<Rat_s_ch>0.05<')).toEqual(['HEATING_EMITTERS'])
    // A machine for several homes, on another air, or beside another one for the cooling.
    expect(blockedBy('<Rdim>1</Rdim><Cat_Gen>', '<Rdim>2</Rdim><Cat_Gen>')).toEqual(['HEATING_SYSTEM'])
    expect(blockedBy('<Rdim>3</Rdim><Cat_Gen>', '<Rdim>1</Rdim><Cat_Gen>', cooled(3))).toEqual(['HEATING_SYSTEM'])
    expect(blockedBy('<Sys_Thermo>2<', '<Sys_Thermo>3<')).toEqual(['HEATING_SYSTEM'])
    expect(blockedBy('<Pcirc_Prim_Fr>0<', '<Pcirc_Prim_Fr>40<')).toEqual(['HEATING_SYSTEM'])
    // Values that are missing or contradict each other.
    expect(blockedBy('<Theta_Amont_Air_Exterieur_Air_Recycle>2<', '<Theta_Amont_Air_Exterieur_Air_Recycle>3<')).toEqual(['HEAT_PUMP_VALUES'])
    expect(blockedBy('<Fonctionnement_Compresseur_Fr>1<', '<Fonctionnement_Compresseur_Fr>2<')).toEqual(['HEAT_PUMP_VALUES'])
    expect(blockedBy('<Typo_Emetteur_Fr>4<', '<Typo_Emetteur_Fr>3<')).toEqual(['HEAT_PUMP_VALUES'])
    expect(blockedBy('<Type_Pgrm_Fr>3<', '<Type_Pgrm_Fr>0<')).toEqual(['HEATING_PROGRAMME'])
  })
})
