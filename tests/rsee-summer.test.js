import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRsee, importRseeSummer, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { calculateDhThermalBridgeRadiationByGroup } from '../dist/method/core/solar/thermal-bridge-radiation.js'
import { syntheticRsee } from './rsee-fixture.js'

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

  it('gives no study when the file leaves something open or the library cannot calculate it', () => {
    expect(blockedBy('<Choix_PM_GPM>2<', '<Choix_PM_GPM>1<')).toEqual(['AUTOMATIC_SETTINGS'])
    expect(blockedBy('<Choix_PM_GPM>3<', '<Choix_PM_GPM>5<')).toEqual(['MANUAL_ROLLER_BLIND'])
    expect(blockedBy('<PM2>0<', '<PM2>1<')).toContain('PROTECTION')
    expect(blockedBy('<Has_Gestion_Auto_Ouverture>0<', '<Has_Gestion_Auto_Ouverture>1<')).toEqual(['AUTOMATIC_OPENING'])
    expect(blockedBy('<Type_Ventilation_Mecanique>0<', '<Type_Ventilation_Mecanique>1<')).toEqual(['VENTILATION_SYSTEM'])
    expect(blockedBy('<Cdep>2<', '<Cdep>1<')).toEqual(['OVERRUN_CODE'])
    expect(blockedBy('<A_cond_rep>5<', '<A_cond_rep>0<')).toEqual(['VENTILATION_VALUES'])
    expect(blockedBy('<Type_entree_air>0<', '<Type_entree_air>1<')).toEqual(['AIR_INLET_TYPE'])
    expect(blockedBy('<Ama_surf>1<', '<Ama_surf>0<')).toEqual(['INERTIA_VALUES'])
    expect(blockedBy('<Pos_Gen>1<', '<Pos_Gen>2<')).toEqual(['HOT_WATER_SYSTEM'])
    expect(blockedBy('<l_hvc_2nd_e>0<', '<l_hvc_2nd_e>3<')).toEqual(['HOT_WATER_VALUES'])
    expect(codes(importRseeSummer(syntheticRsee()).blockers)).toEqual(expect.arrayContaining(['VENTILATION_SYSTEM', 'INERTIA_VALUES', 'HOT_WATER_SYSTEM']))
  })

  it('takes the default length of the hot-water pipes, 6 m for 80 m² (Eq. 1729)', () => {
    const xml = syntheticRsee({ buildings: [{ exact: true, summer: true }] }).replace('<delta_lvc>1<', '<delta_lvc>0<')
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
