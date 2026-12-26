// AMB-184: electric heaters and a heat pump water heater in each home of a study file.
import { describe, expect, it } from 'vitest'
import { importRseeEnergy } from 'libthbce2020'
import { codes, replaced, extracted, heatersOf, study, component, run } from './rsee-homes.js'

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
    // Eq. 2493, the same for houses and flats: 0.011 for each °C·h from 350 up to 1250, times 1 for H1c below 400 m (Tableau 336), over 2.3.
    const { coolingForfait } = together.cep.detail, degreeHours = together.dh.value
    expect(degreeHours).toBeGreaterThan(350)
    expect(coolingForfait.finalKwhPerM2).toBeCloseTo(0.011 * (Math.min(degreeHours, 1250) - 350) * 1 / 2.3, 9)
    expect(together.cep.value).toBeCloseTo(2.3 * (together.finalEnergy.detail.annual.electricity.totalConsumed / 1000 / 100 + coolingForfait.finalKwhPerM2), 6)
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
