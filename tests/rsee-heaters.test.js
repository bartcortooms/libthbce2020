// AMB-184: electric heaters and a heat pump water heater in each home of a study file.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { syntheticRsee } from './rsee-fixture.js'

const codes = notes => notes.map(note => note.code)
const leaves = record => Object.entries(record).map(([name, value]) => `<${name}>${value}</${name}>`).join('')
const replaced = (text, from, to) => { expect(text.match(from), String(from)).not.toBeNull(); return text.replace(from, to) }
const matrix = (columns, column, value) => Array.from({ length: 7 }, (_, i) => Array.from({ length: columns }, (_, j) => i === 4 && j === column ? value : 0).join(' ')).join(' ;')

const outdoor = { machine: { Sys_Thermo_Ecs: 1, Theta_Aval_Air_Eau_Ecs: 1, Theta_Amont_Air_Eau_Ecs: 1, Performance: matrix(5, 2, 2.9), Pabs: matrix(5, 2, 0.4), COR: matrix(5, 2, 1) },
  source: { Source_Amont_Air: 1, Id_SF_Extraction: 0, Tair_Lim: 0 } }
const extracted = { machine: { Sys_Thermo_Ecs: 2, Theta_Aval_Air_Extrait_Eau_Ecs: 1, Theta_Amont_Air_Extrait_Eau_Ecs: 1, Performance: matrix(6, 3, 3.5), Pabs: matrix(6, 3, 0.3), COR: matrix(6, 3, 1) },
  source: { Source_Amont_Air: 3, Id_SF_Extraction: 1, Tair_Lim: 3 } }

const emitterOf = (index, share, branch) => `<Emetteur>${leaves({ Index: index, Name: 'MARKER-heater', Is_emetteur_chaud: 1, Is_emetteur_froid: 0, Typologie_Emetteur_Chaud: 2,
  Classe_Variation_Spatiale_Chaud: 4, Statut_Variation_Temporelle_Chaud: 0, Delta_Temp_vt_ch: 0.3, detection_presence: 1, Rat_s_ch: share, Rat_t_ch: 1 })}` +
  `<Distribution_Groupe_Chaud>${leaves({ Type_2nd: 0, Id_Dist_1re: branch })}</Distribution_Groupe_Chaud></Emetteur>`
const heatersOf = (index, count, power) => `<Generation>${leaves({ Index: index, Id_Bat: 1, Pos_Gen: 1, Type_Priorite: 1, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2 })}` +
  `<Generateur_Collection><Generateur_Effet_Joule>${leaves({ Index: index, Rdim: count, Pmax: power, Id_Fou_Gen: 1, Idpriorite_Ch: 1 })}</Generateur_Effet_Joule></Generateur_Collection></Generation>`
const branchOf = (index, generation) => `<Distribution_Intergroupe_Chaud>${leaves({ Index: index, Type_Prim: 0, Lvc_Prim: 0, Lhvc_Prim: 0, Pcirc_Prim_Ch: 0, Id_Gen: generation })}</Distribution_Intergroupe_Chaud>`
const waterOf = (count, { machine, source }) => `<Generation>${leaves({ Index: 20, Id_Bat: 1, Pos_Gen: 1, Type_Priorite: 2, Idraccord_Reseau_Gen: 0, Type_Gestion_Chaud_Gen: 2 })}` +
  '<Production_Stockage_ECS_Collection><Production_Stockage>' +
  leaves({ Index: 1, Type_prod_stockage: 1, Id_Fou_Sto: 3, nb_assembl: count, V_tot: 180, UA_S: 1.9, Valeur_Certifiee_Justifiee_Defaut: 2, Nature_Ballon: 5, Statut_faux: 1, f_aux: 0.5, Theta_Cons: 55,
    Theta_Max: 90, type_gest_th_base: 0, Statut_Delta_Theta_Base: 1, Delta_Theta_base: 3, hech_base: 0, z_reg_base: 1, type_gest_th_appoint: 1, Statut_Delta_Theta_Appoint: 1,
    Delta_Theta_appoint: 8, hech_appoint: 0.4, z_appoint: 1, z_reg_appoint: 2 }) +
  `<Source_Ballon_Base_Collection><Source_Ballon_Base_Thermodynamique_Elec>${leaves({ Index: 1, Name: 'MARKER-machine', Rdim: 1, Id_Source_Amont: 1, Idpriorite_Ecs: 1, Statut_Donnee: 1,
    ...machine, Statut_Val_Pivot: 0, Val_Cop: 0, Val_Pabs: 0, Lim_Theta: 1, Theta_Max_Av: 65, Theta_Min_Am: -5, Valeur_Declaree_Defaut: 1, Fonctionnement_Compresseur: 2,
    Statut_Taux: 0, Taux: 0 })}</Source_Ballon_Base_Thermodynamique_Elec></Source_Ballon_Base_Collection>` +
  `<Source_Ballon_Appoint_Collection><Source_Ballon_Appoint_Effet_Joule>${leaves({ Index: 1, Rdim: 1, Pmax: 1.6, Id_Fou_Gen: 3 })}</Source_Ballon_Appoint_Effet_Joule></Source_Ballon_Appoint_Collection>` +
  `</Production_Stockage></Production_Stockage_ECS_Collection><Source_Amont_Collection><Source_Amont>${leaves({ Index: 1, Id_Fl_Amont: 2, ...source, Pvent_Gaine: 0 })}</Source_Amont></Source_Amont_Collection></Generation>`

/** One invented home, or `count` of them written as one zone and one group: the heaters once for all, or once for each home. */
function study(count = 1, { usage = 1, water = outdoor, apart = false } = {}) {
  let xml = syntheticRsee({ buildings: [{ exact: true, energy: true, dwellings: count, usage }] })
  const homes = Array.from({ length: count }, (_, i) => i + 1), fill = (name, inside) => { xml = replaced(xml, new RegExp(`<${name}>.*</${name}>`, 's'), `<${name}>${inside}</${name}>`) }
  const each = (name, share = text => text) => { xml = replaced(xml, new RegExp(`<${name}>.*?</${name}>`, 's'), text => homes.map(() => share(text)).join('')) }
  fill('Emetteur_Collection', apart ? homes.map(i => emitterOf(i, 1 / count, i)).join('') : emitterOf(1, 1, 1))
  fill('Generation_Collection', (apart ? homes.map(i => heatersOf(i, 1, 4.5)).join('') : heatersOf(1, 1, 4.5 * count)) + waterOf(count, water))
  fill('Distribution_Intergroupe_Chaud_Collection', apart ? homes.map(i => branchOf(i, i)).join('') : branchOf(1, 1))
  xml = replaced(xml, /<(SHAB|V|Ak|Ab|Ll|Qv_occ_BBIO|Pvent_base_rep|Pvent_pointe_rep)>([\d.]+)</g, (_, name, value) => `<${name}>${count * value}<`)
  each('Emetteur_ECS', text => text.replace('<Rat_em_e>1<', `<Rat_em_e>${1 / count}<`))
  if (usage === 2) xml = replaced(xml, /<Rat_em_e>/g, '<nb_lgt_gr_em_e>1</nb_lgt_gr_em_e><Rat_em_e>')
  xml = replaced(xml, '<Qv_rep_base>', '<R_rep>0.6</R_rep><Qv_rep_base>')
  each('Bouche_Conduit')
  return replaced(xml, /(<Entree_Air_Collection>)(.*?)(<\/Entree_Air_Collection>)/s, (_, start, inlets, end) => start + inlets.repeat(count) + end)
}
const component = (declaration, id) => declaration.installation.components.find(item => item.id === id)
const run = declaration => simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'], hours: 'all' })

describe('electric heaters and a heat pump water heater of a study file', () => {
  const alone = importRseeEnergy(study())

  it('are carried as written', () => {
    const { declaration, blockers, mapped, approximated } = alone
    expect(blockers).toEqual([])
    expect(codes(mapped)).toEqual(expect.arrayContaining(['ELECTRIC_HEATERS', 'PRESENCE_DETECTION', 'WATER_HEATER', 'TANK']))
    expect(codes(approximated)).toEqual(expect.arrayContaining(['CONDENSER', 'AUXILIARY_STATUS']))
    expect(codes(approximated)).not.toContain('HOT_WATER_REPRESENTED')
    expect(component(declaration, 'heating')).toMatchObject({ generator: { nominalPower: 4500 },
      emitter: { convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', temporalControl: { status: 'CERTIFIED', variationK: 0.3 }, presenceDetection: 'ROOM_BY_ROOM' } })
    const { system } = component(declaration, 'hot-water')
    expect(system.generator).toMatchObject({ upstreamSource: 'EXTERIOR_AIR', idleRatio: { status: 'CERTIFIED', ratio: 0 },
      ecs: { limits: { selector: 'EITHER', minimumOutdoorAirC: -5, maximumDownstreamWaterC: 65 },
        performance: { kind: 'MEASURED_PIVOT', status: 'CERTIFIED', copPivot: 2.9, absorbedPowerPivotW: 400 } } })
    // Status 2 is the default of Tableau 282, and not the 1.9 W/K beside it (AMB-185).
    expect(system.tank).toMatchObject({ volume: 180, standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK', controller: { baseSensorZone: 1, hysteresis: { status: 'ENTERED', kelvin: 3 } },
      backup: { nominalPowerW: 1600, zone: 1, sensorZone: 2, relativeHeight: 0.4, programming: 'NIGHT_ONLY', hysteresis: { status: 'ENTERED', kelvin: 8 } } })
    expect(system.tank).not.toHaveProperty('standingLossCoefficient')
    expect(declaration.actualEquipment).toMatchObject({ heating: 'DIRECT_JOULE', domesticHotWater: 'HEAT_PUMP_STORAGE' })
    expect(JSON.stringify(declaration)).not.toContain('MARKER')
  })

  it('give the consumption of the declared equipment', async () => {
    const { hours, dh, cep, cepNr, finalEnergy: { detail: { annual } } } = await run(alone.declaration)
    for (const figure of [dh, cep, cepNr]) expect(figure.status).toBe('computed')
    // An electric heater consumes what it gives (Eqs. 1065 to 1070), and these are large enough for every hour.
    const heat = hours.energy.reduce((sum, { usefulHeatingWh }) => sum + usefulHeatingWh, 0)
    expect(heat).toBeGreaterThan(0)
    expect(annual.electricity.consumed.heating / heat).toBeCloseTo(1, 9)
    // Tableau 282, other tanks, and Eq. 1768: 0.189 × 180^0.55 kWh a day over 45 K. The tank stands at 55 °C or a little below, in rooms of at least 16 °C.
    const loss = 0.189 * 180 ** 0.55 * 1000 / (45 * 24)
    expect(annual.tankCharge.signedStandingLoss).toBeLessThan(loss * (55 - 16) * 8760)
    expect(annual.tankCharge.signedStandingLoss).toBeGreaterThan(loss * 20 * 8760)
    expect(annual.electricity.consumed.ecs).toBeCloseTo(annual.thermodynamicWaterHeater.consumed + annual.integratedTankBackup.consumed, 6)
  }, 60000)

  it.each([['houses', 1], ['flats', 2]])('are those of one home in a building of equal %s', async (_, usage) => {
    const [one, three] = [importRseeEnergy(study(1, { usage })), importRseeEnergy(study(3, { usage }))]
    expect([one.blockers, three.blockers]).toEqual([[], []])
    expect(component(three.declaration, 'heating').generator.nominalPower).toBeCloseTo(4500, 9)
    const [single, together] = [await run(one.declaration), await run(three.declaration)]
    for (const figure of ['dh', 'cep', 'cepNr']) {
      expect(single[figure].status, figure).toBe('computed')
      expect(together[figure].value, figure).toBeCloseTo(single[figure].value, 5)
    }
  }, 120000)

  it('may be written once for each home', () => {
    const { declaration, blockers } = importRseeEnergy(study(3, { apart: true }))
    expect(blockers).toEqual([])
    expect(declaration).toEqual(importRseeEnergy(study(3)).declaration)
  })

  it('can take their heat from the extracted air', async () => {
    const { declaration, blockers, approximated } = importRseeEnergy(study(1, { water: extracted }))
    expect(blockers).toEqual([])
    expect(codes(approximated)).toContain('EXTRACTED_AIR_PATH')
    expect(component(declaration, 'hot-water').system.generator).toMatchObject({ upstreamSource: 'EXTRACT_AIR',
      extractedAir: { outsideDuctResistanceM2KPerW: 0.6, ductAmbientReductionFactor: 1, lowestOutletC: 3 },
      ecs: { kind: 'AIR_EXTRACT_WATER_ECS', performance: { copPivot: 3.5, absorbedPowerPivotW: 300 } } })
    const report = await run(declaration)
    expect(report.cep.status).toBe('computed')
    expect(report.hours.energy.every(({ storage }) => storage.extractedAir)).toBe(true)
    // The ducts cross the garage, with b = 0.8.
    const inside = importRseeEnergy(replaced(study(1, { water: extracted }), '<Dugd>', '<Id_Et>7</Id_Et><Dugd>'))
    expect(component(inside.declaration, 'hot-water').system.generator.extractedAir.ductAmbientReductionFactor).toBe(0.8)
  }, 60000)

  it('are refused when a part is missing or not carried', () => {
    const blocked = (from, to, xml = study()) => {
      const result = importRseeEnergy(replaced(xml, from, to))
      expect(result.declaration).toBeUndefined()
      return codes(result.blockers)
    }
    expect(blocked('<detection_presence>1<', '<detection_presence>2<')).toEqual(['HEATING_EMITTERS'])
    expect(blocked('<Typologie_Emetteur_Chaud>2<', '<Typologie_Emetteur_Chaud>1<')).toEqual(['HEATING_EMITTERS'])
    expect(blocked('<Rat_s_ch>1<', '<Rat_s_ch>0.9<')).toEqual(['HEATING_EMITTERS'])
    expect(blocked('<Delta_Temp_vt_ch>0.3<', '<Delta_Temp_vt_ch>0.4<', study(2, { apart: true }))).toEqual(['HEATING_EMITTERS'])
    expect(blocked('<Pmax>4.5<', '<Pmax>5<', study(2, { apart: true }))).toEqual(['HEATING_SYSTEM'])
    expect(blocked('</Generation_Collection>', heatersOf(30, 1, 2) + '</Generation_Collection>')).toEqual(['HEATING_SYSTEM'])
    expect(blocked('<Sys_Thermo_Ecs>1<', '<Sys_Thermo_Ecs>3<')).toEqual(['HEATING_SYSTEM'])
    expect(blocked('<Fonctionnement_Compresseur>2<', '<Fonctionnement_Compresseur>1<')).toEqual(['WATER_HEATER_VALUES'])
    expect(blocked('<Pvent_Gaine>0<', '<Pvent_Gaine>5<')).toEqual(['WATER_HEATER_VALUES'])
    expect(blocked('<Id_SF_Extraction>1<', '<Id_SF_Extraction>2<', study(1, { water: extracted }))).toEqual(['WATER_HEATER_VALUES'])
    expect(blocked('<z_reg_appoint>2<', '<z_reg_appoint>5<')).toEqual(['TANK_CONTROL'])
  })
})
