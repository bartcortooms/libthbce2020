import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRsee, importRseeEnergy, importRseeSummer, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { calculateDhThermalBridgeRadiationByGroup } from '../dist/method/core/solar/thermal-bridge-radiation.js'
import { calculateExteriorInletFlow } from '../dist/method/core/ventilation/exterior-inlet.js'
import { syntheticRsee } from './rsee-fixture.js'
import { study } from './rsee-homes.js'

const xml = syntheticRsee({ buildings: [{ exact: true, summer: true }] })
const codes = notes => notes.map(note => note.code)
const component = (study, id) => study.installation.components.find(item => item.id === id)
const blockedBy = (from, to) => {
  expect(xml).toContain(from)
  const result = importRseeSummer(xml.replaceAll(from, to))
  expect(result.declaration).toBeUndefined()
  return codes(result.blockers)
}
const every = Array.from({ length: 8760 }, (_, hour) => hour)
const run = study => simulate(compileDeclaration(study, teachingClimate(siteOf(study))), { indicators: ['dh'], hours: every })

describe('reading what DH depends on from a study file', () => {
  const { declaration, envelope, blockers, mapped, approximated } = importRseeSummer(xml)

  it('carries the ventilation, inlets, inertia and tank as written, and says what it represents', () => {
    expect(blockers).toEqual([])
    expect(envelope).toEqual(importRsee(xml))
    expect(codes(mapped)).toEqual(['AIR_INLETS', 'VENTILATION', 'HOT_WATER_STORAGE', 'INERTIA'])
    expect(codes(approximated)).toEqual(['PEAK_DURATION', 'LEAKAGE_CLASS', 'HOT_WATER_REPRESENTED', 'SHUTTER_SOLAR_FACTORS', 'HEATING_REPRESENTED'])
    const ventilation = component(declaration, 'ventilation')
    expect(ventilation.airInlets).toMatchObject({ module: 50, reverseFlowFactor: 1 })
    // 14 of the 168 hours at 144 m³/h and 154 at 60: 60 + 84 / 12.
    expect(ventilation.system.extract.assessment).toMatchObject({ peakFlow: 144, overrunFactor: 1.1, peakHoursPerWeek: 14 })
    expect(ventilation.system.extract.assessment.equivalentFlow).toBeCloseTo(67, 10)
    expect(ventilation.system.extract).toMatchObject({ leakageClass: 'DEFAULT', ducts: { kind: 'DECLARED', area: 5, heatedVolumeLeakageFraction: 0.25 } })
    expect(declaration.installation.house.dh.inertia).toMatchObject({ sequential: { type: 3 }, annual: { type: 0, capacityPerArea: 300 },
      sequentialExchangeAreaRatio: 2, annualExchangeAreaRatio: 1, area: 100, daily: { customInertia: { Cmq_surf: 165 } } })
    const { tank, secondary } = component(declaration, 'hot-water').system
    expect(tank).toMatchObject({ volume: 200, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 3 })
    expect(secondary).toMatchObject({ heatedPipeLength: 8, pipeInternalDiameter: 0.012 })
    expect(declaration.actualEquipment).toMatchObject({ heating: 'OTHER', domesticHotWater: 'OTHER' })
  })

  it('reads the status of a tank loss as 0 default, 1 justified, 2 certified (AMB-185)', () => {
    const tank = status => component(importRseeSummer(xml.replace('Defaut>2</Valeur_Certifiee', `Defaut>${status}</Valeur_Certifiee`)).declaration, 'hot-water').system.tank
    expect(tank(2)).toMatchObject({ standingLossStatus: 'CERTIFIED', standingLossCoefficient: 3 })
    // The default is the value of Tableau 282, whatever is written beside it.
    expect(tank(0)).toMatchObject({ standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK' })
    expect(tank(0)).not.toHaveProperty('standingLossCoefficient')
    expect(tank(1)).toMatchObject({ standingLossStatus: 'JUSTIFIED', standingLossCoefficient: 3 })
  })

  it('reads self-regulating air inlets with their two modules (AMB-200)', async () => {
    const regulating = (...second) => { let i = 0; return xml.replace(/<Type_entree_air>0<\/Type_entree_air><Module>(\d+)<\/Module>/g, (_, module) =>
      `<Type_entree_air>1</Type_entree_air><Module>0</Module><Delta_P1_AR>${second[2] ?? 20}</Delta_P1_AR><Delta_P2_AR>100</Delta_P2_AR><Module_1>${module}</Module_1><Module_2>${second[i++]}</Module_2>`) }
    const found = importRseeSummer(regulating(10, 14)), inlets = component(found.declaration, 'ventilation').airInlets
    // 20 + 30 and 10 + 14 m³/h.
    expect(inlets).toMatchObject({ kind: 'pressure-regulating-exterior', module: 50, highPressureModule: 24, lowerThresholdPa: 20, upperThresholdPa: 100, reverseFlowFactor: 1 })
    // Eq. 141 with Cd = 0.68 and 1.2 kg/m³: 0.9994 m³/h at 20 Pa for each unit of a module, and √5 times that at 100 Pa.
    const flow = pressure => calculateExteriorInletFlow({ ...inlets, zoneHeight: 2.5 }, pressure), unit = 0.68 * Math.sqrt(2 / 1.2) * 1e-4 * Math.sqrt(10) * 3600
    expect(flow(20)).toBeCloseTo(50 * unit, 10)
    expect(flow(60)).toBeCloseTo((50 + 24 * Math.sqrt(5)) / 2 * unit, 10)
    // With M′ = M and no regulation below any pressure that occurs, such inlets are fixed ones.
    const [regulated, plain] = [await run(importRseeSummer(regulating(20, 30, 90)).declaration), await run(declaration)]
    expect(regulated.dh.status).toBe('computed')
    expect(regulated.dh.value).toBeCloseTo(plain.dh.value, 10)
    // 20 × √(20/100) = 8.94, so with 8 the flow would fall. And one fixed inlet beside a regulating one.
    for (const refused of [regulating(8, 14), xml.replace('<Type_entree_air>0<', '<Type_entree_air>1<')]) {
      expect(codes(importRseeSummer(refused).blockers)).toEqual(['AIR_INLET_TYPE'])
    }
  }, 60000)

  it('takes an unknown code of the annual inertia only beside the capacity of the sequential one (Eq. 316, AMB-209)', () => {
    const coded = (cms, cma, annual = 2, sequential = 3) => importRseeSummer(xml.replace('<Cms_surf>0<', `<Cms_surf>${cms}<`).replace('<Cma_surf>300<', `<Cma_surf>${cma}<`)
      .replace('<Type_Inertie_Annuelle>0<', `<Type_Inertie_Annuelle>${annual}<`).replace('<Type_Inertie_Sequentielle>3<', `<Type_Inertie_Sequentielle>${sequential}<`))
    // Class 3 has 250 kJ/(K·m²) in Tableau 54.
    const [known, unknown] = [coded(250, 250, 1), coded(250, 250)]
    expect([codes(known.blockers), codes(unknown.blockers)]).toEqual([[], []])
    expect(unknown.declaration).toEqual(known.declaration)
    expect(codes(unknown.approximated)).toContain('ANNUAL_INERTIA_CODE')
    expect(codes(known.approximated)).not.toContain('ANNUAL_INERTIA_CODE')
    // Two capacities, two equal ones that are not those of the class, and another unknown code.
    for (const other of [coded(250, 300), coded(300, 300), coded(250, 250, 3)]) expect(codes(other.blockers)).toEqual(['INERTIA_VALUES'])
    expect(codes(coded(300, 300, 2, 0).blockers)).toEqual([])
  })

  it('reads the codes 3 and 4 of the annual inertia as entered values, only beside those of the Th-Bat classes light and medium (AMB-284)', () => {
    const coded = (annual, capacity, area = 1) => importRseeSummer(xml.replace('<Type_Inertie_Annuelle>0<', `<Type_Inertie_Annuelle>${annual}<`)
      .replace('<Cma_surf>300<', `<Cma_surf>${capacity}<`).replace('<Ama_surf>1<', `<Ama_surf>${area}<`))
    for (const [code, capacity] of [[3, 2000], [4, 6000]]) {
      const [entered, ofClass] = [coded(0, capacity), coded(code, capacity)]
      expect(ofClass.blockers).toEqual([])
      expect(ofClass.declaration).toEqual(entered.declaration)
      expect(ofClass.declaration.installation.house.dh.inertia).toMatchObject({ annual: { type: 0, capacityPerArea: capacity }, annualExchangeAreaRatio: 1 })
      expect([ofClass, entered].map(({ approximated }) => codes(approximated).includes('ANNUAL_INERTIA_CLASS'))).toEqual([true, false])
    }
    // The values of the other class, another capacity, another area, and a code that no table has.
    for (const other of [coded(3, 6000), coded(4, 2000), coded(4, 5999), coded(4, 6000, 2.5), coded(3, 2000, 0), coded(5, 6000)]) expect(codes(other.blockers)).toEqual(['INERTIA_VALUES'])
  })

  it('takes that code too where the sequential class adds nothing to the daily capacity (Tableau 54, AMB-209)', () => {
    // The daily capacity is entered: 165 kJ/(K·m²).
    const coded = (sequential, capacity, annual = 2) => importRseeSummer(xml.replace('<Type_Inertie_Sequentielle>3<', `<Type_Inertie_Sequentielle>${sequential}<`)
      .replace('<Cms_surf>0<', `<Cms_surf>${capacity}<`).replace('<Type_Inertie_Annuelle>0<', `<Type_Inertie_Annuelle>${annual}<`).replace('<Cma_surf>300<', `<Cma_surf>${capacity}<`))
    for (const sequential of [1, 2]) {
      const [known, unknown] = [coded(sequential, 165, 1), coded(sequential, 165)]
      expect(unknown.blockers).toEqual([])
      expect(unknown.declaration).toEqual(known.declaration)
      expect(codes(unknown.approximated)).toContain('ANNUAL_INERTIA_CODE')
      expect(codes(coded(sequential, 200).blockers)).toEqual(['INERTIA_VALUES'])
    }
  })

  it('takes the exchange area of the sequential class when the file has another (Th-Bat rules, Tableaux 89 and 110)', () => {
    const notes = (sequential, area, dailyCapacity = 165) => {
      const { blockers, approximated, declaration } = importRseeSummer(xml.replace('<Type_Inertie_Sequentielle>3<', `<Type_Inertie_Sequentielle>${sequential}<`)
        .replace('<Ams_surf>2<', `<Ams_surf>${area}<`).replace('<Cmq_surf>165<', `<Cmq_surf>${dailyCapacity}<`))
      expect(blockers).toEqual([])
      return [declaration.installation.house.dh.inertia.sequentialExchangeAreaRatio, ...codes(approximated).filter(code => code.startsWith('SEQUENTIAL_'))]
    }
    // Light has 2 m²/m², medium 2.5 and heavy 3. The daily area is 2.5.
    expect([notes(3, 2), notes(4, 2.5), notes(5, 3)]).toEqual([[2], [2.5], [3]])
    // In those rules the class decides the area (AMB-099).
    expect([notes(3, 1.5), notes(3, 2.5), notes(5, 2.5)]).toEqual([[2, 'SEQUENTIAL_AREA'], [2, 'SEQUENTIAL_AREA'], [3, 'SEQUENTIAL_AREA']])
    // Without capacity beyond the daily one the area has no effect, and an entered capacity has no area of its class.
    expect([notes(3, 2.5, 260), notes(2, 1)]).toEqual([[2.5], [1]])
  })

  it('takes an exchange area of zero for the slow storage where the class stores nothing more (Tableau 54 and Eq. 331, AMB-336)', async () => {
    const slow = (sequential, area, annual = 1) => importRseeSummer(xml.replace('<Type_Inertie_Sequentielle>3<', `<Type_Inertie_Sequentielle>${sequential}<`).replace('<Ams_surf>2<', `<Ams_surf>${area}<`)
      .replace('<Type_Inertie_Annuelle>0<', `<Type_Inertie_Annuelle>${annual}<`).replace('<Ama_surf>1<', `<Ama_surf>${annual === 1 ? 0 : 1}<`))
    for (const sequential of [1, 2]) {
      const without = slow(sequential, 0)
      expect(codes(without.blockers)).toEqual([])
      expect(without.declaration.installation.house.dh.inertia).toMatchObject({ sequentialExchangeAreaRatio: 0, annualExchangeAreaRatio: 0 })
    }
    // The area cannot matter, so any other gives the same.
    const [none, some] = [await run(slow(1, 0).declaration), await run(slow(1, 1.2).declaration)]
    expect(none.dh.status).toBe('computed')
    expect(none.dh.value).toBe(some.dh.value)
    // The class light stores more than the 165 of the day, and an entered capacity can.
    for (const sequential of [0, 3]) expect(codes(slow(sequential, 0).blockers)).toEqual(['INERTIA_VALUES'])
    // The annual capacity of 300 still counts by itself.
    expect(codes(slow(1, 0, 0).blockers)).toEqual([])
  }, 60000)

  it('reads roller blinds worked by hand, as they are (AMB-210)', async () => {
    const blinds = importRseeSummer(xml.replace('<Choix_PM_GPM>3<', '<Choix_PM_GPM>5<'))
    expect(blinds.blockers).toEqual([])
    const bays = blinds.declaration.building.envelope.windows.filter(bay => bay.pmType === 'store_enroulable')
    expect(bays).not.toEqual([])
    for (const bay of bays) expect(bay).toMatchObject({ gpmControl: 'manual', pmMotorized: false })
    expect((await run(blinds.declaration)).dh.status).toBe('computed')
  }, 60000)

  it('reads a screen against glare beside a shutter, and leaves out one without (AMB-640)', async () => {
    const { declaration, blockers } = importRseeSummer(xml.replace('<PM2>0<', '<PM2>1<')), [bay, other] = declaration.building.envelope.windows
    expect(blockers).toEqual([])
    expect([bay, other]).toMatchObject([{ pmType: 'volet', hasSecondPM: true }, { hasSecondPM: false }])
    expect((await run(declaration)).dh.status).toBe('computed')
  }, 60000)

  it('gives no study when the file leaves something open or the library cannot calculate it', () => {
    expect(blockedBy('<Choix_PM_GPM>2<', '<Choix_PM_GPM>1<')).toEqual(['AUTOMATIC_SETTINGS'])
    expect(blockedBy('<PM2>0<', '<PM2>1<')).toContain('PROTECTION')
    expect(blockedBy('<Has_Gestion_Auto_Ouverture>0<', '<Has_Gestion_Auto_Ouverture>1<')).toEqual(['AUTOMATIC_OPENING'])
    expect(blockedBy('<Type_Ventilation_Mecanique>0<', '<Type_Ventilation_Mecanique>3<')).toEqual(['VENTILATION_SYSTEM'])
    expect(blockedBy('<Cdep>2<', '<Cdep>1<')).toEqual(['OVERRUN_CODE'])
    expect(blockedBy('<A_cond_rep>5<', '<A_cond_rep>0<')).toEqual(['VENTILATION_VALUES'])
    expect(blockedBy('<Type_entree_air>0<', '<Type_entree_air>1<')).toEqual(['AIR_INLET_TYPE'])
    expect(blockedBy('<Ama_surf>1<', '<Ama_surf>0<')).toEqual(['INERTIA_VALUES'])
    expect(blockedBy('<Pos_Gen>1<', '<Pos_Gen>2<')).toEqual(['HOT_WATER_SYSTEM'])
    expect(blockedBy('<l_hvc_2nd_e>0<', '<l_hvc_2nd_e>-3<')).toEqual(['HOT_WATER_VALUES'])
    expect(codes(importRseeSummer(syntheticRsee()).blockers)).toEqual(expect.arrayContaining(['VENTILATION_SYSTEM', 'INERTIA_VALUES', 'HOT_WATER_SYSTEM']))
  })

  it('leaves pipes outside the heated volume out of DH, and refuses Cep behind a separate water heater (AMB-266)', async () => {
    const longer = xml.replace('<l_hvc_2nd_e>0<', '<l_hvc_2nd_e>30<'), { declaration, blockers, approximated } = importRseeSummer(longer), without = importRseeSummer(xml)
    expect(blockers).toEqual([])
    expect(codes(approximated).filter(code => !codes(without.approximated).includes(code))).toEqual(['WATER_PIPES_OUTSIDE'])
    // The file has 8 m inside. Eq. 1732 has no other length, and nothing of Eq. 1733 reaches a room, so the study for DH is the same.
    expect(component(declaration, 'hot-water').system.secondary).toMatchObject({ heatedPipeLength: 8, outsidePipe: 'NONE' })
    expect(declaration.installation).toEqual(without.declaration.installation)
    expect((await run(declaration)).dh.status).toBe('computed')
    const energy = importRseeEnergy(study(1).replace('<l_hvc_2nd_e>0<', '<l_hvc_2nd_e>30<'))
    expect(energy.declaration).toBeUndefined()
    expect(codes(energy.blockers)).toEqual(['HOT_WATER_PIPES_OUTSIDE'])
    expect(codes(importRseeEnergy(study(1)).blockers)).toEqual([])
  }, 60000)

  it('takes the default length of the hot-water pipes, 6 m for 80 m² (Eq. 1729)', () => {
    const xml = syntheticRsee({ buildings: [{ exact: true, summer: true }] }).replace('<delta_lvc>0<', '<delta_lvc>1<')
    // The house has 100 m².
    expect(component(importRseeSummer(xml).declaration, 'hot-water').system.secondary.heatedPipeLength).toBeCloseTo(7.5, 12)
  })

  it('calculates a DH, and no Cep, which does not depend on the represented heating', async () => {
    const result = await run(declaration)
    expect(result.dh.status).toBe('computed')
    const other = JSON.parse(JSON.stringify(declaration)), heating = component(other, 'heating')
    heating.generator.nominalPower = 3000
    Object.assign(heating.emitter, { convectionCategory: 'AIR_HEATING', spatialClass: 'C' })
    const changed = await run(other)
    expect(changed.dh.status).toBe('computed')
    expect(Math.abs(changed.dh.value - result.dh.value)).toBeLessThanOrEqual(0.005 * result.dh.value + 0.1)
    const cep = await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['cep'] })
    expect(cep.cep.status).not.toBe('computed')
  }, 60000)

  it('gives a bridge to an unheated space no sun and no sky in Th-D (Eqs. 112 and 113)', () => {
    const bridge = declaration.building.envelope.linearThermalBridges.find(item => item.type === 'buffer')
    const group = bridge.groupIds[0]
    for (const adaptive of [false, true]) {
      const gains = calculateDhThermalBridgeRadiationByGroup([bridge], new Set([group]), { directNormalIrradiance: 800, diffuseHorizontalIrradiance: 100,
        globalHorizontalIrradiance: 600, skyTemperature: 0, temperature: 25 }, { altitude: 45, azimuth: 0 }, 4000, adaptive)
      expect(gains.get(group)).toEqual({ solar: 0, coldSky: 0 })
    }
  })
})
