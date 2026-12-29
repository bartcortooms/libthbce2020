// The DH and Cep of a study file with a gas boiler in each home and no tank, and of homes with different taps. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeSummer, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { codes, component, gasBoiler, heatedByGas, replaced, run, study } from './rsee-homes.js'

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

  it('is refused with pipes outside the heated volume, for which it runs longer (AMB-266)', () => {
    blocked(replaced(heatedByGas(), '<l_hvc_2nd_e>0<', '<l_hvc_2nd_e>3<'), 'HOT_WATER_VALUES')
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
    blocked(replaced(heatedByGas(), '<Type_Reseau_Intergroupe_ECS>0<', '<Type_Reseau_Intergroupe_ECS>1<'), 'HOT_WATER_LOOP_VALUES')
    for (const boiler of [{ Pn_gen: 0 }, { Pint: gasBoiler.Pn_gen }, { R_pn: 112 }, { Valeur_Mesuree_Defaut_Q_po_30: 2 }, { Ventilation: 3 }]) blocked(heatedByGas(1, { boiler }), 'BOILER_VALUES')
  })
})

describe('the Cep of homes with a gas boiler (AMB-192)', () => {
  const imported = (...given) => { const found = importRseeEnergy(heatedByGas(...given)); expect(found.blockers).toEqual([]); return found }
  const refused = (code, ...given) => { const { declaration, blockers } = importRseeEnergy(typeof given[0] === 'string' ? given[0] : heatedByGas(...given)); expect(declaration).toBeUndefined(); expect(codes(blockers)).toContain(code) }

  it('takes the radiators and the circuit of the file', () => {
    const { declaration, mapped, approximated } = imported()
    expect(codes(mapped)).toEqual(expect.arrayContaining(['GAS_BOILER', 'RADIATORS']))
    expect(codes(approximated)).toContain('WATER_LAW')
    expect(codes(approximated)).not.toContain('RADIATORS_REPRESENTED')
    const { installation } = component(declaration, 'boiler')
    expect(installation.emitter).toMatchObject({ spatialClass: 'B3', temporalControl: { status: 'CERTIFIED', variationK: 0.5 } })
    expect(installation.hydraulic).toMatchObject({ flowControl: 'VARIABLE', residualFlowM3PerHour: 0, nominalFlowM3PerHour: 0.3, nominalEmitterDropK: 20, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', groupPumpPowerW: 30,
      network: { heatedLengthM: 40, heatedLinearUWattsPerMK: 0.5 }, temperatureControl: { kind: 'OUTDOOR_MODULATED', designDepartureC: 70, minimumDepartureC: 20, limitOutdoorC: 15, baseOutdoorC: expect.any(Number) } })
    // Eq. 983: 70 °C less half of the drop of 20 K. A combustion boiler goes up to 100 °C (p. 699).
    expect(installation.generationControl).toEqual({ kind: 'NETWORK_FOLLOWING', distributionMaximumC: 60, generatorMaximumC: 100 })
  })

  it('gives each home its part of a circuit that is written for all of them', async () => {
    const flats = { usage: 2 }, together = imported(3, flats).declaration, apart = imported(3, { ...flats, apart: true }).declaration
    const { hydraulic } = component(together, 'boiler').installation
    for (const [found, wanted] of [[hydraulic.nominalFlowM3PerHour, 0.3], [hydraulic.groupPumpPowerW, 30], [hydraulic.network.heatedLengthM, 40]]) expect(found).toBeCloseTo(wanted, 12)
    expect(component(apart, 'boiler').installation.hydraulic.nominalFlowM3PerHour).toBe(0.3)
    const [one, three] = [await run(imported(1, flats).declaration), await run(together)]
    for (const figure of ['dh', 'cep', 'cepNr']) {
      expect(one[figure].status, figure).toBe('computed')
      expect(three[figure].value, figure).toBeCloseTo(one[figure].value, 5)
    }
    const { annual } = one.finalEnergy.detail
    expect(annual.sharedGas.consumed.heating).toBeGreaterThan(0)
    expect(annual.sharedGas.consumed.ecs).toBeGreaterThan(0)
    // The pump of an hour follows the flow that the radiators need (Eqs. 855 and 862).
    const hour = one.hours.energy.find(item => item.heatingNeed.emitterRequestWh > 0)
    expect(hour.electricityWh.distributionAuxiliary).toBeCloseTo(30 * (hour.heatingNeed.emitterRequestWh / (998 * 1.163 * 20) / 0.3) ** (2 / 3), 8)
  }, 120000)

  it('is refused when the heating is written in a form that is not carried', () => {
    refused('HEATING_EMITTERS', 1, { circuit: { Type_2nd: 0 } })
    refused('HEATING_EMITTERS', replaced(heatedByGas(), '<detection_presence>0<', '<detection_presence>1<'))
    // Two flats with radiators of different circuits.
    refused('HEATING_EMITTERS', replaced(heatedByGas(2, { usage: 2, apart: true }), '<Lvc>40<', '<Lvc>50<'))
    refused('HEATING_SYSTEM', replaced(heatedByGas(), '<Lvc_Prim>0<', '<Lvc_Prim>5<'))
    refused('HEATING_CIRCUIT', 1, { circuit: { Qnom_Ch: 0 } })
    // A boiler kept at one temperature is not carried.
    refused('HEATING_PROGRAMME', replaced(heatedByGas(), '<Type_Gestion_Chaud_Gen>2<', '<Type_Gestion_Chaud_Gen>1<'))
    // Water that returns at 50 °C and loses 20 K has a mean temperature of 60 °C (Eq. 983).
    const constant = water => replaced(replaced(replaced(heatedByGas(), '<Type_Gestion_Chaud_Gen>2<', `<Type_Gestion_Chaud_Gen>1</Type_Gestion_Chaud_Gen><Theta_Wm_Ch>${water}</Theta_Wm_Ch><Rien>0<`).replace('<Rien>0</Type_Gestion_Chaud_Gen>', ''),
      '<Gest_2nd_Ch>3<', '<Gest_2nd_Ch>2<'), '<Theta_Ret_Dim_Ch>0<', '<Theta_Ret_Dim_Ch>50<')
    refused('WATER_TOO_COOL', constant(59))
    refused('HEATING_PROGRAMME', constant(60))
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
  const large = [['<app_ecs>1<', '<app_ecs>4<'], ['<l_vc_2nd_e>8<', '<l_vc_2nd_e>10<'], ['<d_int_2nd_e>12<', '<d_int_2nd_e>18<']]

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

  it('count the bath by the rows of Tableau 275 (AMB-313)', () => {
    for (const [code, applianceClass] of [[1, 'SHOWERS_ONLY'], [2, 'SMALL_BATH'], [3, 'STANDARD_OR_OTHER'], [4, 'LARGE_BATH']]) {
      expect(component(importRseeSummer(replaced(study(1), '<app_ecs>1<', `<app_ecs>${code}<`)).declaration, 'hot-water').system.emitter.applianceClass).toBe(applianceClass)
    }
  })

  it('keep their own number of homes when the sum is not that of the building (Eq. 1687)', () => {
    const { declaration, blockers, approximated } = importRseeSummer(replaced(heatedByGas(2, { usage: 2 }), /<nb_lgt_gr_em_e>1</, '<nb_lgt_gr_em_e>2<'))
    expect(blockers).toEqual([])
    expect(approximated.map(({ code }) => code)).toContain('HOMES_ON_TAPS')
    expect(component(declaration, 'boiler').hotWater.emitter).toMatchObject({ kind: 'MEAN_HOME_ECS_EMITTER', groupHomes: 2, groupArea: 100, outlets: [{ homes: 2, areaShare: 0.5 }, { homes: 1, areaShare: 0.5 }] })
  })

  it('need the number of homes of each record', () => {
    blocked(replaced(heatedByGas(2, { usage: 2 }), /<nb_lgt_gr_em_e>1</, '<nb_lgt_gr_em_e>0<'), 'HOT_WATER_VALUES')
    blocked(replaced(heatedByGas(2, { usage: 2 }), /<app_ecs>1</, '<app_ecs>9<'), 'HOT_WATER_VALUES')
  })
})
