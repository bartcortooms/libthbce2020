import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeSummer, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { resolveDhGroupInertia } from '../dist/method/core/thermal-model/dh-inertia.js'
import { syntheticRsee } from './rsee-fixture.js'

const codes = notes => notes.map(note => note.code)
const replaced = (text, from, to) => { expect(text.match(from), String(from)).not.toBeNull(); return text.replace(from, to) }
const times = (text, count, share) => Array.from({ length: count }, (_, i) => share(text, i)).join('')

/**
 * One invented house with radiators alone, or a row of `count` of them written as one zone and one group: every surface, length, volume and
 * airflow of the building that many times, a set of radiators, taps, a mouth and inlets for each home, and tanks and heaters counted.
 */
function row(count) {
  let xml = syntheticRsee({ buildings: [{ exact: true, energy: true, dwellings: count }] })
  const each = (name, share) => { xml = replaced(xml, new RegExp(`<${name}>.*?</${name}>`, 's'), text => times(text, count, share ?? (item => item))) }
  xml = replaced(xml, /<Emetteur><Index>2<.*?<\/Emetteur>/s, '')
  xml = replaced(xml, /<Generation><Index>12<.*?<\/Generation>/s, '')
  xml = replaced(xml, /<Distribution_Intergroupe_Chaud><Index>2<.*?<\/Distribution_Intergroupe_Chaud>/s, '')
  xml = replaced(xml, /<(SHAB|V|Ak|Ab|Ll|Qv_occ_BBIO|Pvent_base_rep|Pvent_pointe_rep)>([\d.]+)</g, (_, name, value) => `<${name}>${count * value}<`)
  each('Emetteur', text => text.replace(/<Rat_s_ch>[\d.]+</, `<Rat_s_ch>${1 / count}<`))
  each('Emetteur_ECS', text => text.replace('<Rat_em_e>1<', `<Rat_em_e>${1 / count}<`))
  each('Bouche_Conduit')
  xml = replaced(xml, /(<Entree_Air_Collection>)(.*?)(<\/Entree_Air_Collection>)/s, (_, start, inlets, end) => start + inlets.repeat(count) + end)
  xml = replaced(xml, '<nb_assembl>1<', `<nb_assembl>${count}<`)
  return replaced(xml, /<Generateur_Effet_Joule>(.*?)<Rdim>1</s, (_, before) => `<Generateur_Effet_Joule>${before}<Rdim>${count}<`)
}
const run = study => simulate(compileDeclaration(study, teachingClimate(siteOf(study))), { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'] })

describe('a row of houses with the same equipment', () => {
  const one = importRseeEnergy(row(1)), three = importRseeEnergy(row(3))

  it('is calculated as its mean home, and says so', () => {
    expect([one.blockers, three.blockers]).toEqual([[], []])
    expect(codes(one.approximated)).not.toContain('MEAN_HOME')
    expect(three.approximated.find(note => note.code === 'MEAN_HOME')).toMatchObject({ count: 3 })
    expect(codes(three.approximated)).not.toContain('UNEQUAL_HOMES')
    // The envelope import, and so Bbio, keeps the whole row.
    expect(three.summer.envelope.declaration.building.regulatoryReferenceSurface.value).toBe(300)
    expect(three.declaration.building.regulatoryReferenceSurface.value).toBeCloseTo(100, 10)
    expect(three.declaration.building.zones[0].dwellingInfo).toMatchObject({ numberOfDwellings: 1 })
  })

  it('has the DH and the consumption per m² of one of its houses', async () => {
    const [alone, together] = [await run(one.declaration), await run(three.declaration)]
    for (const figure of ['dh', 'cep', 'cepNr']) {
      expect(alone[figure].status, figure).toBe('computed')
      expect(together[figure].value, figure).toBeCloseTo(alone[figure].value, 5)
    }
    for (const [use, value] of Object.entries(alone.finalEnergy.detail.annual.electricity.consumed))
      if (typeof value === 'number') expect(together.finalEnergy.detail.annual.electricity.consumed[use] / 1000, use).toBeCloseTo(value / 1000, 5)
  }, 120000)

  it('reads one record for all homes as it reads one for each', () => {
    const summer = importRseeSummer(row(2)), ventilation = study => study.installation.components.find(item => item.id === 'ventilation')
    // A mouth for both homes together, with the flows and the ducts of both.
    const shared = importRseeSummer(replaced(replaced(row(2), /(<Bouche_Conduit>.*?<\/Bouche_Conduit>)\1/s, '$1'),
      /<(A_cond_rep|Qv_rep_pointe|Qv_rep_base)>([\d.]+)</g, (_, name, value) => `<${name}>${2 * value}<`))
    expect(shared.blockers).toEqual([])
    expect(ventilation(shared.declaration)).toEqual(ventilation(summer.declaration))
  })

  it('names unequal homes, and refuses equipment that differs or is not counted for each home', () => {
    const blocked = (from, to) => { const result = importRseeEnergy(replaced(row(2), from, to)); expect(result.declaration).toBeUndefined(); return codes(result.blockers) }
    let part = 0
    const unequal = importRseeEnergy(row(2).replace(/<Rat_em_e>0\.5</g, () => `<Rat_em_e>${[0.45, 0.55][part++]}<`))
    expect(codes(unequal.approximated)).toContain('UNEQUAL_HOMES')
    expect(unequal.declaration).toBeDefined()
    expect(blocked('<Qv_rep_base>60<', '<Qv_rep_base>70<')).toEqual(['VENTILATION_UNITS'])
    expect(blocked('<nb_assembl>2<', '<nb_assembl>1<')).toEqual(['HOT_WATER_SYSTEM'])
    expect(blocked('<l_vc_2nd_e>8<', '<l_vc_2nd_e>9<')).toEqual(['HOT_WATER_VALUES'])
    expect(blocked('<Lvc>40<', '<Lvc>50<')).toEqual(['HEATING_EMITTERS'])
    expect(blocked(/<Rdim>2</, '<Rdim>1<')).toEqual(['HEATING_SYSTEM'])
    // Electric emitters beside the radiators of a row.
    const mixed = importRseeEnergy(syntheticRsee({ buildings: [{ exact: true, energy: true, dwellings: 2 }] }))
    expect(codes(mixed.blockers)).toContain('HEATING_EMITTERS')
  })
})

it('counts a pump of variable speed at a constant flow as one of constant speed (§8.7.3.3.2.7)', () => {
  const circuit = xml => importRseeEnergy(xml).declaration.installation.components.find(item => item.id === 'heat-pump').hydraulic
  const constant = flow => row(1).replace('<Mode_Reg_Debit_Ch>3<', `<Mode_Reg_Debit_Ch>${flow}<`)
  expect(circuit(row(1))).toMatchObject({ flowControl: 'VARIABLE', pumpControl: 'VARIABLE_REDUCED_PRESSURE' })
  expect(circuit(constant(1))).toMatchObject({ flowControl: 'CONSTANT_CONTINUOUS', pumpControl: 'CONSTANT_SPEED' })
})

it('carries the emitter typology which the file enters, also the default of a water circuit (Tableau 216)', () => {
  const typology = value => importRseeEnergy(row(1).replace('<Typo_Emetteur_Ch>2<', `<Typo_Emetteur_Ch>${value}<`))
  const entered = result => result.declaration.installation.components.find(item => item.id === 'heat-pump').system.heatPump.heating.compressor.emitterTypology
  expect([entered(typology(2)), entered(typology(3))]).toEqual([2, 3])
  // 1 is a heavy floor and 4 an emitter on air.
  for (const value of [1, 4]) expect(codes(typology(value).blockers)).toEqual(['HEAT_PUMP_VALUES'])
})

it('accepts an annual inertia without an exchange area when it stores nothing of its own (Eqs. 316 and 332)', () => {
  const none = xml => importRseeSummer(xml.replace('<Type_Inertie_Annuelle>0<', '<Type_Inertie_Annuelle>1<').replace('<Ama_surf>1<', '<Ama_surf>0<'))
  expect(none(row(1)).blockers).toEqual([])
  const inertia = { ...none(row(1)).declaration.installation.house.dh.inertia }
  expect(resolveDhGroupInertia(inertia).annual).toEqual({ capacityDifference: 0, conductanceDifference: 0 })
  // With a capacity of its own the area is needed.
  expect(() => resolveDhGroupInertia({ ...inertia, annual: { type: 0, capacityPerArea: 9000 } })).toThrow()
})
