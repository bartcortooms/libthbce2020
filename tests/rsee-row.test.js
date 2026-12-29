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
 * With `together` the radiators of all homes are one record, and `electric` keeps the electric emitter of the house, also as one record.
 */
function row(count, usage = 1, { together = false, electric = false } = {}) {
  let xml = syntheticRsee({ buildings: [{ exact: true, energy: true, dwellings: count, usage }] })
  const each = (name, share) => { xml = replaced(xml, new RegExp(`<${name}>.*?</${name}>`, 's'), text => times(text, count, share ?? (item => item))) }
  if (electric) xml = replaced(xml, /(<Generation><Index>12<.*?)<Rdim>1</s, `$1<Rdim>${count}<`)
  else for (const part of [/<Emetteur><Index>2<.*?<\/Emetteur>/s, /<Generation><Index>12<.*?<\/Generation>/s, /<Distribution_Intergroupe_Chaud><Index>2<.*?<\/Distribution_Intergroupe_Chaud>/s]) xml = replaced(xml, part, '')
  xml = replaced(xml, /<(SHAB|V|Ak|Ab|Ll|Qv_occ_BBIO|Pvent_base_rep|Pvent_pointe_rep)>([\d.]+)</g, (_, name, value) => `<${name}>${count * value}<`)
  if (together) xml = replaced(xml, /<(Lvc|Qnom_Ch|Pcirculateur_Ch)>([\d.]+)</g, (_, name, value) => `<${name}>${count * value}<`)
  if (!together) each('Emetteur', text => text.replace(/<Rat_s_ch>[\d.]+</, `<Rat_s_ch>${1 / count}<`))
  else if (!electric) xml = replaced(xml, '<Rat_s_ch>0.9<', '<Rat_s_ch>1<')
  each('Emetteur_ECS', text => text.replace('<Rat_em_e>1<', `<Rat_em_e>${1 / count}<`))
  if (usage === 2) xml = replaced(xml, /<Rat_em_e>/g, '<nb_lgt_gr_em_e>1</nb_lgt_gr_em_e><Rat_em_e>')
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

  it('gives each home its part of radiators that are written for all of them (AMB-199)', async () => {
    const heating = study => study.installation.components.find(item => item.id === 'heat-pump')
    const shared = importRseeEnergy(row(4, 1, { together: true }))
    expect(shared.blockers).toEqual([])
    // The record has 160 m of pipes, 2 m³/h and a pump of 100 W for four homes.
    expect(heating(shared.declaration).hydraulic).toMatchObject({ nominalFlowM3PerHour: 0.5, groupPumpPowerW: 25, network: { heatedLengthM: 40, heatedLinearUWattsPerMK: 0.3 } })
    expect(heating(shared.declaration)).toEqual(heating(importRseeEnergy(row(4)).declaration))

    // Beside an electric emitter on a tenth of the floor of each home: 2 heaters of 1 kW for two homes.
    const [house, two] = [1, 2].map(count => importRseeEnergy(row(count, 1, { together: true, electric: true })))
    expect([house.blockers, two.blockers]).toEqual([[], []])
    expect(heating(two.declaration).emitter.electric).toMatchObject({ servedAreaRatio: 0.1, generator: { nominalPower: 1000 } })
    const [alone, both] = [await run(house.declaration), await run(two.declaration)]
    for (const figure of ['dh', 'cep', 'cepNr']) {
      expect(alone[figure].status, figure).toBe('computed')
      expect(both[figure].value, figure).toBeCloseTo(alone[figure].value, 5)
    }
  }, 120000)

  /** A row of two in which each house has its own radiators and its own electric heater, for the given parts of the floor of both. */
  const ownHeaters = (radiators, electric) => {
    const xml = row(2, 1, { electric: true })
    const all = xml.match(/<Emetteur_Collection>(.*?)<\/Emetteur_Collection>/s)[1].match(/<Emetteur>.*?<\/Emetteur>/gs)
    const [water, heater] = [all[0], all.at(-1)], share = (text, part) => replaced(text, /<Rat_s_ch>[\d.]+</, `<Rat_s_ch>${part}<`)
    return replaced(xml, /<Emetteur_Collection>.*?<\/Emetteur_Collection>/s,
      `<Emetteur_Collection>${radiators.map((part, i) => share(water, part) + share(heater, electric[i])).join('')}</Emetteur_Collection>`)
  }
  it('gives each home its own radiators and electric heater, also for unequal parts of the floor (AMB-208)', async () => {
    const heating = study => study.installation.components.find(item => item.id === 'heat-pump')
    const [house, equal, unequal] = [row(1, 1, { together: true, electric: true }), ownHeaters([0.45, 0.45], [0.05, 0.05]), ownHeaters([0.54, 0.36], [0.06, 0.04])].map(xml => importRseeEnergy(xml))
    expect([house.blockers, equal.blockers, unequal.blockers]).toEqual([[], [], []])
    expect(heating(equal.declaration).hydraulic).toEqual(heating(house.declaration).hydraulic)
    expect(heating(equal.declaration).emitter.electric).toMatchObject({ generator: { nominalPower: 1000 } })
    expect(heating(equal.declaration).emitter.electric.servedAreaRatio).toBeCloseTo(0.1, 12)
    // 0.54 and 0.36 of the floor beside their mean 0.45.
    const { homeFlows, ...circuit } = heating(unequal.declaration).hydraulic
    expect(homeFlows).toEqual([expect.closeTo(1.2, 12), expect.closeTo(0.8, 12)])
    expect(circuit).toEqual(heating(house.declaration).hydraulic)

    const [alone, two, mixed] = [await run(house.declaration), await run(equal.declaration), await run(unequal.declaration)]
    for (const figure of ['dh', 'cep', 'cepNr']) {
      expect(two[figure].value, figure).toBeCloseTo(alone[figure].value, 5)
      expect(mixed[figure].status, figure).toBe('computed')
    }
    // The two divide the floor in another order, and a last digit can grow a little over a summer.
    expect(mixed.dh.value).toBeCloseTo(alone.dh.value, 4)
    // At a constant pressure Eq. 862 is a plain power, so every hour of the pump has the factor (1.2^⅔ + 0.8^⅔) ÷ 2.
    const pumps = await Promise.all([[0.45, 0.45, 0.05, 0.05], [0.54, 0.36, 0.06, 0.04]].map(async ([a, b, c, d]) => {
      const study = importRseeEnergy(replaced(ownHeaters([a, b], [c, d]), /<Gest_Circ_2nd_Ch>3</g, '<Gest_Circ_2nd_Ch>2<'))
      return (await run(study.declaration)).finalEnergy.detail.annual.electricity.consumed.distributionAuxiliary
    }))
    expect(pumps[1] / pumps[0]).toBeCloseTo((1.2 ** (2 / 3) + 0.8 ** (2 / 3)) / 2, 4)

    // A minimum flow leaves the small home with cooler water at a light load. A constant flow does not.
    const flow = (xml, from, to) => importRseeEnergy(replaced(xml, from, to))
    const minimum = [/<Q2nd_Resid>0</g, '<Q2nd_Resid>0.1<']
    expect(codes(flow(ownHeaters([0.54, 0.36], [0.06, 0.04]), ...minimum).blockers)).toEqual(['HEATING_CIRCUIT'])
    expect(codes(flow(ownHeaters([0.45, 0.45], [0.05, 0.05]), ...minimum).blockers)).toEqual([])
    const constant = flow(ownHeaters([0.54, 0.36], [0.06, 0.04]), /<Mode_Reg_Debit_Ch>3</g, '<Mode_Reg_Debit_Ch>1<')
    expect(constant.blockers).toEqual([])
    expect(heating(constant.declaration).hydraulic).not.toHaveProperty('homeFlows')
    // The same parts of eight tenths of the floor: the emitters give all the heat (Eq. 797, AMB-258).
    const partly = importRseeEnergy(ownHeaters([0.432, 0.288], [0.048, 0.032]))
    expect(partly.blockers).toEqual([])
    expect(codes(partly.approximated)).toContain('ROOMS_WITHOUT_EMITTER')
    expect(heating(partly.declaration).emitter.electric.servedAreaRatio).toBeCloseTo(0.1, 12)
    expect(heating(partly.declaration).hydraulic.homeFlows).toEqual([expect.closeTo(1.2, 12), expect.closeTo(0.8, 12)])
    // Parts of more than the floor.
    expect(codes(importRseeEnergy(ownHeaters([0.54, 0.36], [0.06, 0.06])).blockers)).toEqual(['HEATING_EMITTERS'])
  }, 180000)

  it('reads one record for all homes as it reads one for each', () => {
    const summer = importRseeSummer(row(2)), ventilation = study => study.installation.components.find(item => item.id === 'ventilation')
    // A mouth for both homes together, with the flows and the ducts of both.
    const shared = importRseeSummer(replaced(replaced(row(2), /(<Bouche_Conduit>.*?<\/Bouche_Conduit>)\1/s, '$1'),
      /<(A_cond_rep|Qv_rep_pointe|Qv_rep_base)>([\d.]+)</g, (_, name, value) => `<${name}>${2 * value}<`))
    expect(shared.blockers).toEqual([])
    expect(ventilation(shared.declaration)).toEqual(ventilation(summer.declaration))
  })

  it('lets homes differ in area and taps, and refuses equipment that differs or is not counted for each home', () => {
    const blocked = (from, to) => { const result = importRseeEnergy(replaced(row(2), from, to)); expect(result.declaration).toBeUndefined(); return codes(result.blockers) }
    let part = 0
    const unequal = importRseeEnergy(row(2).replace(/<Rat_em_e>0\.5</g, () => `<Rat_em_e>${[0.45, 0.55][part++]}<`))
    expect(unequal.blockers).toEqual([])
    expect(unequal.declaration.installation.components[0].system.emitter.outlets.map(item => item.areaShare)).toEqual([0.45, 0.55])
    expect(blocked('<Qv_rep_base>60<', '<Qv_rep_base>170<')).toEqual(['VENTILATION_VALUES'])
    expect(blocked('<nb_assembl>2<', '<nb_assembl>1<')).toEqual(['HOT_WATER_SYSTEM'])
    // The taps are linked to the heat pump. With one assembly it is one machine with one tank for both homes (AMB-228).
    const link = '<Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS><Index>1</Index><Type_Reseau_Intergroupe_ECS>0</Type_Reseau_Intergroupe_ECS><Id_Gen>11</Id_Gen></Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection>'
    const linked = replaced(replaced(row(2), '<Distribution_Intergroupe_Chaud_Collection>', link + '<Distribution_Intergroupe_Chaud_Collection>'), /<delta_lvc>/g, '<Id_Dist_Primaire>1</Id_Dist_Primaire><delta_lvc>')
    expect(codes(importRseeEnergy(linked).blockers)).toEqual([])
    const one = importRseeEnergy(replaced(linked, '<nb_assembl>2<', '<nb_assembl>1<'))
    expect(codes(one.blockers)).toEqual([])
    expect(one.declaration.installation.components.find(item => item.id === 'heat-pump').system).toMatchObject({ homes: 2, storage: { position: { kind: 'HEATED_VOLUME' } }, heatPump: { heating: { identicalMachines: 1 } } })
    expect(blocked('<app_ecs>1<', '<app_ecs>9<')).toEqual(['HOT_WATER_VALUES'])
    // Radiators that differ in the length of their pipes alone are one set, and in more they are refused (AMB-276).
    const longer = importRseeEnergy(replaced(row(2), '<Lvc>40<', '<Lvc>50<'))
    expect(longer.blockers).toEqual([])
    const heatedLengths = study => JSON.stringify(study.declaration.installation.components.find(item => item.id === 'heat-pump').hydraulic).match(/"\w*ength\w*":[\d.]+/g)
    expect(heatedLengths(longer)[0]).toBe(heatedLengths(importRseeEnergy(row(2)))[0].replace('40', '45'))
    expect(blocked('<Lvc>40<', '<Qnom_Ch>9</Qnom_Ch><Lvc>40<')).toEqual(['HEATING_EMITTERS'])
    expect(blocked(/<Rdim>2</, '<Rdim>1<')).toEqual(['HEATING_SYSTEM'])
    // Two records of radiators for three homes are two sets of the group, which then has rooms without an emitter (AMB-258 and AMB-276).
    const two = importRseeEnergy(replaced(row(3), /<Emetteur>.*?<\/Emetteur>/s, ''))
    expect(codes(two.blockers)).toEqual([])
    expect(codes(two.approximated)).toContain('ROOMS_WITHOUT_EMITTER')
  })
})

describe('flats with the same equipment', () => {
  const component = ({ declaration }, id) => declaration.installation.components.find(item => item.id === id)
  const taps = result => component(result, 'hot-water').system

  it('keep the whole building, with the equipment of one flat and the usage of flats', async () => {
    const [alone, together] = [importRseeEnergy(row(1, 2)), importRseeEnergy(row(3, 2))]
    expect([alone.blockers, together.blockers]).toEqual([[], []])
    expect(codes(together.approximated)).toContain('MEAN_HOME')
    const { building, installation } = together.declaration
    expect(building.zones[0]).toMatchObject({ usage: 2, dwellingInfo: { numberOfDwellings: 3 } })
    expect(building.regulatoryReferenceSurface.value).toBe(300)
    expect(installation.house.thc.installedUses.commonAreaLighting).toBe('HALLS_AND_STAIRS')
    expect(component(together, 'ventilation')).toMatchObject({ system: { usage: 'COLLECTIVE_HOUSING', extract: { usage: 'COLLECTIVE_HOUSING' } }, airInlets: { usage: 'COLLECTIVE_HOUSING' } })
    expect(component(together, 'heat-pump').system.emitter).toMatchObject({ usage: 2, groupArea: 100 })
    const [one, three, house] = [await run(alone.declaration), await run(together.declaration), await run(importRseeEnergy(row(1)).declaration)]
    expect(three.flats).toBe(3)
    for (const figure of ['dh', 'cep', 'cepNr']) expect(three[figure].value / one[figure].value, figure).toBeCloseTo(1, 8)
    // Light of halls and stairs, 2.19 W for each m² in 524.2 hours of full movement (AMB-182).
    expect(three.finalEnergy.detail.annual.commonParts.lightingWh).toBeCloseTo(100 * 2.19 * 524.2, 4)
    expect(house.finalEnergy.detail.annual).not.toHaveProperty('commonParts')
  }, 120000)

  it('may share one record of taps, with the default pipes of Eq. 1729', () => {
    // One record for two flats of 100 m² each.
    const shared = (from, to) => importRseeSummer(replaced(replaced(row(2, 2), /(<Emetteur_ECS>.*?<\/Emetteur_ECS>)<Emetteur_ECS>.*?<\/Emetteur_ECS>/s, '$1')
      .replace('<Rat_em_e>0.5<', '<Rat_em_e>1<').replace('<nb_lgt_gr_em_e>1<', '<nb_lgt_gr_em_e>2<'), from, to))
    // Entered: 8 m for both flats together, or a network of 8 m in each.
    expect(taps(shared('<nb_dist_2nd_e>1<', '<nb_dist_2nd_e>1<')).secondary.heatedPipeLength).toBe(4)
    expect(taps(shared('<nb_dist_2nd_e>1<', '<nb_dist_2nd_e>2<')).secondary.heatedPipeLength).toBe(8)
    // The number of networks need not be that of the flats (p. 1071): 3 × 8 / 2. A part of a network does not exist.
    expect(taps(shared('<nb_dist_2nd_e>1<', '<nb_dist_2nd_e>3<')).secondary.heatedPipeLength).toBe(12)
    for (const none of [0, 1.5]) expect(codes(shared('<nb_dist_2nd_e>1<', `<nb_dist_2nd_e>${none}<`).blockers)).toEqual(['HOT_WATER_VALUES'])
    // Default: 6 m for 80 m², so 7.5 m for 100 m². With halls and stairs, 230 m² of useful area make 8.625 m in each flat.
    expect(taps(shared('<delta_lvc>0<', '<delta_lvc>1<')).secondary.heatedPipeLength).toBeCloseTo(7.5, 12)
    const useful = importRseeSummer(replaced(replaced(row(2, 2), /<delta_lvc>0</g, '<delta_lvc>1<'), '<SU>0<', '<SU>230<'))
    expect(taps(useful).secondary.heatedPipeLength).toBeCloseTo(8.625, 12)
    expect(codes(shared('<nb_lgt_gr_em_e>2<', '<nb_lgt_gr_em_e>1<').blockers)).toEqual([])
    expect(codes(shared('<nb_lgt_gr_em_e>2<', '<nb_lgt_gr_em_e>1.5<').blockers)).toEqual(['HOT_WATER_VALUES'])
  })

  it('may have one flow all day, whatever the division by the number of flats leaves in the last digit', async () => {
    // 265.7 m³/h for six flats.
    const shared = importRseeSummer(replaced(replaced(row(6, 2), /(<Bouche_Conduit>.*?<\/Bouche_Conduit>)\1{5}/s, '$1'), /<(Qv_rep_pointe|Qv_rep_base)>[\d.]+</g, '<$1>265.7<'))
    expect(shared.blockers).toEqual([])
    const { dh } = await simulate(compileDeclaration(shared.declaration, teachingClimate(siteOf(shared.declaration))), { indicators: ['dh'] })
    expect(dh.status).toBe('computed')
  }, 60000)

  it('take the default ducts of Eq. 424, 0.05 m² for each m³/h of the peak flow', () => {
    const ducts = (area, share) => {
      const result = importRseeSummer(replaced(row(1, 2), /<valeur_surface_conduit_rep>1<(.*?)<A_cond_rep>5<(.*?)<Ratfuitevc>[\d.]+</s, (_, a, b) =>
        `<valeur_surface_conduit_rep>0<${a}<A_cond_rep>${area}<${b}<Ratfuitevc>${share}<`))
      return result.declaration ? component(result, 'ventilation').system.extract : codes(result.blockers)
    }
    const { assessment: { peakFlow } } = ducts(0, 0.5)
    expect(ducts(0, 0.5).ducts).toEqual({ kind: 'CONVENTIONAL_COLLECTIVE_SINGLE_FLOW' })
    expect(ducts(0.05 * peakFlow, 0.5).ducts).toEqual({ kind: 'CONVENTIONAL_COLLECTIVE_SINGLE_FLOW' })
    expect(ducts(0, 0.8).ducts).toMatchObject({ kind: 'DECLARED', area: 0.05 * peakFlow, heatedVolumeLeakageFraction: 0.8 })
    // Another area beside the selector of the default contradicts it.
    expect(ducts(0.1 * peakFlow, 0.5)).toEqual(['VENTILATION_VALUES'])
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
  // 1 is a heavy floor and 4 an emitter on air. The file has radiators, so they get 2 with a note (AMB-287).
  for (const value of [1, 4]) {
    expect(entered(typology(value))).toBe(2)
    expect(codes(typology(value).approximated)).toContain('EMITTER_CLASS_CORRECTED')
  }
  expect(codes(typology(3).approximated)).not.toContain('EMITTER_CLASS_CORRECTED')
  expect(codes(typology(5).blockers)).toEqual(['HEAT_PUMP_VALUES'])
})

it('accepts an annual inertia without an exchange area when it stores nothing of its own (Eqs. 316 and 332)', () => {
  const none = xml => importRseeSummer(xml.replace('<Type_Inertie_Annuelle>0<', '<Type_Inertie_Annuelle>1<').replace('<Ama_surf>1<', '<Ama_surf>0<'))
  expect(none(row(1)).blockers).toEqual([])
  const inertia = { ...none(row(1)).declaration.installation.house.dh.inertia }
  expect(resolveDhGroupInertia(inertia).annual).toEqual({ capacityDifference: 0, conductanceDifference: 0 })
  // With a capacity of its own the area is needed.
  expect(() => resolveDhGroupInertia({ ...inertia, annual: { type: 0, capacityPerArea: 9000 } })).toThrow()
})
