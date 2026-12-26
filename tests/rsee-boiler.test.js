// The DH of a study file with a gas boiler in each home and no tank, and of homes with different taps. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeSummer, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { codes, component, gasBoiler, heatedByGas, replaced, study } from './rsee-homes.js'

const summer = declaration => simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh'] })
const blocked = (xml, code) => {
  const { declaration, blockers } = importRseeSummer(xml)
  expect(declaration).toBeUndefined()
  expect(codes(blockers)).toEqual([code])
}

describe('a gas boiler in each home', () => {
  it('is carried with its efficiencies on the higher heating value', () => {
    const { declaration, blockers, mapped, approximated } = importRseeSummer(heatedByGas())
    expect(blockers).toEqual([])
    expect(codes(mapped)).toContain('GAS_BOILER')
    expect(codes(approximated)).toEqual(expect.arrayContaining(['RADIATORS_REPRESENTED', 'BOILER_READING']))
    expect(codes(approximated)).not.toContain('HOT_WATER_REPRESENTED')
    const { installation, hotWater } = component(declaration, 'boiler')
    // 97.68 / 1.11 = 88 and 107.67 / 1.11 = 97 (Tableau 116). Powers are written in kW, losses and auxiliaries in W.
    expect(installation.generator).toMatchObject({ nominalPower: 24000, intermediatePower: 7200, wallLossCategory: 2, standbyLoss: { status: 'MEASURED', value: 40 },
      standbyAuxiliary: { value: 3 }, nominalAuxiliary: { value: 45 }, intermediateAuxiliary: { status: 'SOURCE_DEFAULT' } })
    expect(installation.generator.nominalEfficiency).toMatchObject({ status: 'CERTIFIED', valuePercentPCS: expect.closeTo(88, 10) })
    expect(installation.generator.intermediateEfficiency).toMatchObject({ status: 'DECLARED', valuePercentPCS: expect.closeTo(97, 10) })
    expect(installation.ecsOperatingWaterC).toBe(55)
    expect(hotWater.declaration).toMatchObject({ heatedPipeLength: 8, pipeInternalDiameter: 0.012 })
  })

  it('takes the defaults of the text where the file asks for them', () => {
    const { generator } = component(importRseeSummer(heatedByGas(1, { boiler: { Valeur_Certifiee_Defaut_R_pn: 0, Valeur_Mesuree_Defaut_Q_po_30: 0, Valeur_Mesuree_Defaut_Q_aux_nom: 0 } })).declaration, 'boiler').installation
    for (const value of ['nominalEfficiency', 'standbyLoss', 'standbyAuxiliary', 'nominalAuxiliary']) expect(generator[value].status, value).toBe('SOURCE_DEFAULT')
  })

  it('gives several flats the DH of one of them', async () => {
    const [one, three] = [await summer(importRseeSummer(heatedByGas(1, { usage: 2 })).declaration), await summer(importRseeSummer(heatedByGas(3, { usage: 2 })).declaration)]
    expect(one.dh.status).toBe('computed')
    expect(three.dh.value).toBeCloseTo(one.dh.value, 5)
  }, 120000)

  it('is refused when it is another machine, or has no values', () => {
    // A classic boiler or LPG, heating alone, two boilers for one home, a machine with a tank, and an efficiency that no condensing boiler has.
    for (const boiler of [{ Generateur: 2 }, { Combustible_Gaz: 1 }, { Id_Fou_Gen_1: 1 }, { Rdim: 2 }, { R_Pint: 97 }, { Is_Cogeneration: 1 }]) blocked(heatedByGas(1, { boiler }), 'HOT_WATER_SYSTEM')
    blocked(replaced(heatedByGas(), '<Id_Gen>7</Id_Gen></Distribution_Intergroupe_ECS>', '<Id_Gen>8</Id_Gen></Distribution_Intergroupe_ECS>'), 'HOT_WATER_SYSTEM')
    blocked(replaced(heatedByGas(), '<Type_Reseau_Intergroupe_ECS>0<', '<Type_Reseau_Intergroupe_ECS>1<'), 'HOT_WATER_SYSTEM')
    for (const boiler of [{ Pn_gen: 0 }, { Pint: gasBoiler.Pn_gen }, { R_pn: 112 }, { Valeur_Mesuree_Defaut_Q_po_30: 2 }, { Ventilation: 3 }]) blocked(heatedByGas(1, { boiler }), 'BOILER_VALUES')
  })

  it('has no Cep yet', () => {
    const { declaration, blockers } = importRseeEnergy(heatedByGas())
    expect(declaration).toBeUndefined()
    expect(codes(blockers)).not.toContain('HOT_WATER_SYSTEM')
  })
})

describe('homes with different taps', () => {
  /** The taps of the second of two flats, with 60 % of the floor. */
  const differing = (xml, ...edits) => {
    let part = 0
    const own = xml.replace(/<Rat_em_e>0\.5</g, () => `<Rat_em_e>${[0.4, 0.6][part++]}<`)
    expect(part).toBe(2)
    return own.replace(/(<Emetteur_ECS>.*?<\/Emetteur_ECS>)(<Emetteur_ECS>.*?<\/Emetteur_ECS>)/s, (_, first, second) => first + edits.reduce((text, [from, to]) => replaced(text, from, to), second))
  }
  const large = [['<app_ecs>1<', '<app_ecs>3<'], ['<l_vc_2nd_e>8<', '<l_vc_2nd_e>10<'], ['<d_int_2nd_e>12<', '<d_int_2nd_e>18<']]

  it.each([['a boiler', heatedByGas(2, { usage: 2 }), found => found.hotWater.emitter, found => found.hotWater.declaration, 'boiler'],
    ['a tank', study(2, { usage: 2 }), found => found.system.emitter, found => found.system.secondary, 'hot-water']])('keep their own beside %s', (_, xml, emitterOf, pipesOf, id) => {
    const { declaration, blockers } = importRseeSummer(differing(xml, ...large))
    expect(blockers).toEqual([])
    const found = component(declaration, id), taps = { ordinary: 0, economic: 1, timed: 0 }
    expect(emitterOf(found)).toMatchObject({ kind: 'MEAN_HOME_ECS_EMITTER', groupArea: 100, outlets: [
      { homes: 1, areaShare: 0.4, applianceClass: 'SHOWERS_ONLY', mixingShares: taps }, { homes: 1, areaShare: 0.6, applianceClass: 'LARGE_BATH', mixingShares: taps }] })
    // The water in 10 m of 18 mm is that of 10 · (18/12)² = 22.5 m of 12 mm. With the 8 m of the other flat, half of it is 15.25 m.
    expect(pipesOf(found).heatedPipeLength).toBeCloseTo(15.25, 10)
    expect(pipesOf(found).pipeInternalDiameter).toBe(0.012)
  })

  it('need the number of homes of each record', () => {
    blocked(replaced(heatedByGas(2, { usage: 2 }), /<nb_lgt_gr_em_e>1</, '<nb_lgt_gr_em_e>2<'), 'HOT_WATER_VALUES')
    blocked(replaced(heatedByGas(2, { usage: 2 }), /<app_ecs>1</, '<app_ecs>9<'), 'HOT_WATER_VALUES')
  })
})
