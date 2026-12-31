// AMB-184: electric heaters and a heat pump water heater in each home of a study file.
import { describe, expect, it } from 'vitest'
import { importRseeEnergy, importRseeSummer } from 'libthbce2020'
import { branchOf, codes, emitterOf, replaced, extracted, matrix, outdoor, heatersOf, study, component, run, twoWaterHeaters } from './rsee-homes.js'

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
    // Status 2 of the file is a certified loss (AMB-185).
    expect(system.tank).toMatchObject({ volume: 180, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 1.9, controller: { baseSensorZone: 1, hysteresis: { status: 'ENTERED', kelvin: 3 } },
      backup: { nominalPowerW: 1600, zone: 1, sensorZone: 2, relativeHeight: 0.4, programming: 'NIGHT_ONLY', hysteresis: { status: 'ENTERED', kelvin: 8 } } })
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
    // Eq. 1766: a certified loss of 1.9 W/K counts as it is. The tank stands at 55 °C or a little below, in rooms of at least 16 °C.
    const loss = 1.9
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
    expect(blocked('<Typologie_Emetteur_Chaud>2<', '<Typologie_Emetteur_Chaud>3<')).toEqual(['HEATING_EMITTERS'])
    for (const part of [0, 1.1]) expect(blocked('<Rat_s_ch>1<', `<Rat_s_ch>${part}<`)).toEqual(['HEATING_EMITTERS'])
    expect(blocked('<Type_Gestion_Chaud_Gen>2<', '<Type_Gestion_Chaud_Gen>1<', study(2, { apart: true }))).toEqual(['HEATING_SYSTEM'])
    expect(blocked('</Generation_Collection>', heatersOf(30, 1, 2) + '</Generation_Collection>')).toEqual(['HEATING_SYSTEM'])
    expect(blocked('<Sys_Thermo_Ecs>1<', '<Sys_Thermo_Ecs>3<')).toEqual(['HEATING_SYSTEM'])
    expect(blocked('<Fonctionnement_Compresseur>2<', '<Fonctionnement_Compresseur>1<')).toEqual(['WATER_HEATER_VALUES'])
    expect(blocked('<Fonctionnement_Compresseur>2<', '<Fonctionnement_Compresseur>3<')).toEqual(['WATER_HEATER_VALUES'])
    expect(blocked('<Pvent_Gaine>0<', '<Pvent_Gaine>5<')).toEqual(['WATER_HEATER_VALUES'])
    expect(blocked('<Id_SF_Extraction>1<', '<Id_SF_Extraction>2<', study(1, { water: extracted }))).toEqual(['WATER_HEATER_VALUES'])
    expect(blocked('<z_reg_appoint>2<', '<z_reg_appoint>5<')).toEqual(['TANK_CONTROL'])
  })

  it('are refused when a table has another size than the text prints for that air', () => {
    // Figure 126, p. 782: 7 rows and 5 columns for outdoor air. Figure 127, p. 784: 7 rows and 6 columns for extracted air.
    // The third column is 7 °C in the first and 15 °C in the second, so a table of the other size does not say at what temperature it was measured.
    const as = (water, columns, column, rows = ' ;') => ({ ...water, machine: { ...water.machine, ...Object.fromEntries([['Performance', 2.9], ['Pabs', 0.4], ['COR', 1]].map(([name, value]) => [name, matrix(columns, column, value) + rows])) } })
    const blocked = water => codes(importRseeEnergy(study(1, { water })).blockers)
    expect([as(outdoor, 5, 2), as(extracted, 6, 3)].map(blocked)).toEqual([[], []])
    for (const water of [as(outdoor, 6, 2), as(outdoor, 6, 3), as(outdoor, 4, 2), as(extracted, 5, 3), as(outdoor, 5, 2, ' ;0 0 0 0 0')]) expect(blocked(water)).toEqual(['WATER_HEATER_VALUES'])
  })
})

describe('a water heater with a compressor of variable speed in a study file (AMB-243)', () => {
  const variable = fields => replaced(study(), '<Fonctionnement_Compresseur>2<', `${fields}<Fonctionnement_Compresseur>1<`)

  it('is carried as written, with the default or its own lowest load', () => {
    const { declaration, blockers, approximated } = importRseeEnergy(variable('<Statut_Fonctionnement_Continu>2</Statut_Fonctionnement_Continu>'))
    expect(blockers).toEqual([])
    expect(codes(approximated)).toContain('WATER_COMPRESSOR')
    expect(component(declaration, 'hot-water').system.generator).toMatchObject({ compressorControl: 'VARIABLE', continuous: { status: 'SOURCE_DEFAULT' } })
    const own = importRseeEnergy(variable('<Statut_Fonctionnement_Continu>1</Statut_Fonctionnement_Continu><LRcontmin>0.3</LRcontmin><CCP_LRcontmin>1.2</CCP_LRcontmin>'))
    expect(component(own.declaration, 'hot-water').system.generator.continuous).toEqual({ status: 'JUSTIFIED', minimumLoadingRatio: 0.3, copRatioAtMinimum: 1.2 })
    const usual = importRseeEnergy(study())
    expect(codes(usual.approximated)).not.toContain('WATER_COMPRESSOR')
    expect(component(usual.declaration, 'hot-water').system.generator.compressorControl).toBe('ON_OFF')
  })

  it('uses at most the loss of switching less than one that switches on and off', async () => {
    const used = async xml => (await run(importRseeEnergy(xml).declaration)).finalEnergy.detail.annual.thermodynamicWaterHeater.consumed
    const [slows, switches] = [await used(variable('<Statut_Fonctionnement_Continu>2</Statut_Fonctionnement_Continu>')), await used(study())]
    // Eq. 1302 with 0.5 and 26 min: 0.5 / 26 × (1 − LR) of what the compressor uses, so never more than 1.93 %. Eq. 1281 keeps the COP.
    expect(slows).toBeLessThan(switches)
    expect(switches / slows - 1).toBeLessThan(0.5 / 26)
  }, 60000)
})

describe('several sorts of water heaters in one group of a study file (AMB-193)', () => {
  it('are read, each with the taps and pipes on it', () => {
    const { declaration, blockers, mapped, approximated } = importRseeEnergy(twoWaterHeaters())
    expect(blockers).toEqual([])
    expect(mapped.find(note => note.code === 'WATER_HEATERS_OF_HOMES')).toMatchObject({ count: 2 })
    // Two tanks serve three flats.
    expect(codes(approximated)).toContain('TANKS_AND_HOMES')
    const { system } = component(declaration, 'hot-water'), [other] = system.others
    expect(system.emitter).toMatchObject({ kind: 'MEAN_HOME_ECS_EMITTER', outlets: [{ homes: 3, areaShare: 0.6, applianceClass: 'SHOWERS_ONLY' }, { homes: 1, areaShare: 0.4, applianceClass: 'LARGE_BATH' }] })
    expect([system, other].map(({ tanksPerHome, servesOutlets, tank, secondary }) => [tanksPerHome, servesOutlets, tank.volume, secondary.heatedPipeLength])).toEqual([[2 / 4, [0], 150, 12 / 4], [1 / 4, [1], 270, 14 / 4]])
    expect(system.others).toHaveLength(1)
    expect(other.generator.ecs.performance).toMatchObject({ copPivot: 2.9 })
    expect(new Set([system, other].flatMap(({ generator, backup }) => [generator.generatorId, backup.generatorId])).size).toBe(4)
    expect(JSON.stringify(declaration)).not.toContain('MARKER')
  })

  it('read an entered length of the pipes and the default for each sort (AMB-194)', () => {
    // The first record says 1, the default: 6 m for 80 m² (Eq. 1729), here for 60 % of 400 m². The 12 m beside it do not count. The second says 0 and has 14 m.
    const { declaration, blockers } = importRseeSummer(replaced(twoWaterHeaters(), '<delta_lvc>0<', '<delta_lvc>1<')), { system } = component(declaration, 'hot-water')
    expect(blockers).toEqual([])
    expect([system, ...system.others].map(({ secondary }) => secondary.heatedPipeLength)).toEqual([18 / 4, 14 / 4])
    // The other way round: 6 m for 80 m² of 40 % of the floor, and the 12 m of the first.
    const second = twoWaterHeaters().replace(/(<delta_lvc>0<.*?)<delta_lvc>0</s, '$1<delta_lvc>1<'), { system: other } = component(importRseeSummer(second).declaration, 'hot-water')
    expect([other, ...other.others].map(({ secondary }) => secondary.heatedPipeLength)).toEqual([12 / 4, 12 / 4])
  })

  it('give DH and Cep, with the consumption of each', async () => {
    const summer = await run(importRseeSummer(twoWaterHeaters()).declaration), { dh, cep, cepNr, finalEnergy } = await run(importRseeEnergy(twoWaterHeaters()).declaration)
    expect(summer.dh.status).toBe('computed')
    for (const figure of [dh, cep, cepNr]) expect(figure.status).toBe('computed')
    const { annual } = finalEnergy.detail, { heaters } = annual.thermodynamicWaterHeater
    expect(heaters.map(({ volumeLitres, tanksPerHome }) => [volumeLitres, tanksPerHome])).toEqual([[150, 0.5], [270, 0.25]])
    expect(heaters.reduce((sum, { consumedWh }) => sum + consumedWh, 0)).toBeCloseTo(annual.electricity.consumed.ecs, 6)
  }, 60000)

  it('may be another number of equal tanks than homes', () => {
    // Four equal flats on two tanks. Without the way from the taps to the tanks, two tanks are not enough to go by.
    const link = '<Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS><Index>1</Index><Type_Reseau_Intergroupe_ECS>0</Type_Reseau_Intergroupe_ECS><Id_Gen>20</Id_Gen></Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection>'
    const two = replaced(study(4, { usage: 2 }), '<nb_assembl>4<', '<nb_assembl>2<')
    expect(codes(importRseeSummer(two).blockers)).toEqual(['HOT_WATER_SYSTEM'])
    const linked = replaced(replaced(two, '<Distribution_Intergroupe_Chaud_Collection>', link + '<Distribution_Intergroupe_Chaud_Collection>'), /<delta_lvc>/g, '<Id_Dist_Primaire>1</Id_Dist_Primaire><delta_lvc>')
    const { declaration, approximated } = importRseeEnergy(linked), { system } = component(declaration, 'hot-water')
    expect(system).toMatchObject({ tanksPerHome: 0.5, emitter: { kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER' } })
    expect(system).not.toHaveProperty('others')
    expect(codes(approximated)).toContain('TANKS_AND_HOMES')
    expect(codes(importRseeEnergy(study(4, { usage: 2 })).approximated)).not.toContain('TANKS_AND_HOMES')
  })

  it('may be connected in other seasons than the heating, which changes nothing (AMB-214)', async () => {
    // Eqs. 839 to 841 look at the generations that heat a group. A water heater heats none.
    const file = twoWaterHeaters(), water = replaced(file, /(<Index>20<.*?<Idraccord_Reseau_Gen>)0</s, '$11<')
    expect(importRseeEnergy(water)).toMatchObject({ blockers: [], declaration: importRseeEnergy(file).declaration })
    const heating = importRseeEnergy(replaced(file, /(<Index>1<\/Index><Id_Bat>.*?<Idraccord_Reseau_Gen>)0</s, '$11<'))
    expect(heating.blockers).toEqual([])
    expect(JSON.stringify(heating.declaration)).toContain('PERMANENT')
  })

  it('may take their heat from the extracted air, and each gets all the air of the one unit of the building (AMB-213)', async () => {
    const { declaration, blockers, approximated } = importRseeEnergy(twoWaterHeaters({ first: extracted, second: extracted }))
    expect(blockers).toEqual([])
    expect(codes(approximated)).toContain('EXTRACTED_AIR_SHARED')
    const { system } = component(declaration, 'hot-water')
    for (const { generator } of [system, ...system.others]) expect(generator.extractedAir).toEqual({ timesMeanHome: 4, outsideDuctResistanceM2KPerW: 0.6, ductAmbientReductionFactor: 1, lowestOutletC: 3 })
    // The air of the mean home is that of one flat with a unit of its own, and the unit of the building has four times as much.
    const airOf = report => report.hours.energy[0].storage.extractedAir.massFlowKgPerS, building = await run(declaration)
    expect(building.cep.status).toBe('computed')
    expect(airOf(building) / airOf(await run(importRseeEnergy(study(1, { usage: 2, water: extracted })).declaration))).toBeCloseTo(4, 9)
  }, 60000)

  it('get the air of the building as equal machines of flats, and that of their own unit in a row of houses (AMB-213)', () => {
    const read = (homes, usage) => {
      const { declaration, approximated } = importRseeEnergy(study(homes, { usage, water: extracted }))
      return [component(declaration, 'hot-water').system.generator.extractedAir.timesMeanHome, codes(approximated).includes('EXTRACTED_AIR_SHARED')]
    }
    expect(read(4, 2)).toEqual([4, true])
    expect(read(4, 1)).toEqual([undefined, false])
    expect(read(1, 2)).toEqual([undefined, false])
  }, 60000)

  it('are refused when the text does not cover them', () => {
    const blocked = (xml, from, to) => codes(importRseeEnergy(from ? replaced(xml, from, to) : xml).blockers)
    expect(blocked(twoWaterHeaters(), '<nb_assembl>2<', '<nb_assembl>1.5<')).toContain('HOT_WATER_SYSTEM')
    // Taps on no tank, a tank without taps, and pipes between groups.
    expect(blocked(twoWaterHeaters(), '<Id_Dist_Primaire>2<', '<Id_Dist_Primaire>3<')).toContain('HOT_WATER_SYSTEM')
    expect(blocked(twoWaterHeaters(), '<Id_Dist_Primaire>2<', '<Id_Dist_Primaire>1<')).toContain('HOT_WATER_SYSTEM')
    expect(blocked(twoWaterHeaters(), '<Type_Reseau_Intergroupe_ECS>0</Type_Reseau_Intergroupe_ECS><Id_Gen>21<', '<Type_Reseau_Intergroupe_ECS>1</Type_Reseau_Intergroupe_ECS><Id_Gen>21<')).toEqual(['HOT_WATER_LOOP_VALUES', 'HOT_WATER_NETWORK'])
  })
})

/** Radiant heaters that follow the presence of people on 90 % of the floor, and others in the bathroom, with one generation or their own. */
const twoKinds = (changes, { apart = false, homes = 1 } = {}) => {
  const bathroom = Object.entries(changes).reduce((text, [name, value]) => replaced(text, new RegExp(`<${name}>[^<]*<`), `<${name}>${value}<`), emitterOf(2, 0.1, apart ? 2 : 1))
  return importRseeEnergy(study(homes, { usage: homes > 1 ? 2 : 1, equipment: { emitters: bathroom + emitterOf(1, 0.9, 1),
    generations: apart ? heatersOf(1, 1, 4 * homes) + heatersOf(2, 1, 0.5 * homes) : heatersOf(1, 1, 4.5 * homes), branches: branchOf(1, 1) + (apart ? branchOf(2, 2) : '') } }))
}
const plain = { detection_presence: 0 }

describe('emitters that serve less than the whole floor of a study file (AMB-258)', () => {
  it('give all the heat of the group', () => {
    const whole = importRseeEnergy(study()), part = importRseeEnergy(replaced(study(), '<Rat_s_ch>1<', '<Rat_s_ch>0.9<'))
    expect(codes(part.approximated)).toContain('ROOMS_WITHOUT_EMITTER')
    expect(codes(whole.approximated)).not.toContain('ROOMS_WITHOUT_EMITTER')
    expect(component(part.declaration, 'heating').emitter.servedAreaRatio).toBe(1)
    expect(part.declaration).toEqual(whole.declaration)
  })

  it('keep their proportions among each other', () => {
    // Eq. 797: 0.2 of the floor beside 0.6 is 0.2 / 0.8 of the heat.
    const xml = study(1, { equipment: { emitters: replaced(emitterOf(2, 0.2, 1), '<Typologie_Emetteur_Chaud>2<', '<Typologie_Emetteur_Chaud>1<') + emitterOf(1, 0.6, 1), generations: heatersOf(1, 1, 4.5), branches: branchOf(1, 1) } })
    const { declaration, blockers } = importRseeEnergy(xml), { emitter } = component(declaration, 'heating')
    expect(blockers).toEqual([])
    expect(emitter.servedAreaRatio).toBe(1)
    expect(emitter.otherHeaters.map(({ servedAreaRatio }) => servedAreaRatio)).toEqual([expect.closeTo(0.25, 12)])
  })
})

describe('electric heaters of two kinds in one home of a study file (AMB-205)', () => {
  it('are carried with their part of the floor, the larger part first', () => {
    const { declaration, blockers, approximated } = twoKinds({ ...plain, Typologie_Emetteur_Chaud: 1, Classe_Variation_Spatiale_Chaud: 5, Delta_Temp_vt_ch: 0.4 })
    expect(blockers).toEqual([])
    expect(codes(approximated)).not.toContain('HEATERS_JOINED')
    expect(component(declaration, 'heating').emitter).toMatchObject({ convectionCategory: 'WALL_RADIANT', presenceDetection: 'ROOM_BY_ROOM', servedAreaRatio: 1,
      otherHeaters: [{ servedAreaRatio: 0.1, convectionCategory: 'AIR_HEATING', spatialClass: 'C', temporalControl: { status: 'CERTIFIED', variationK: 0.4 }, presenceDetection: 'NONE' }] })
  })

  it('heat as the one emitter whose setpoint they have on average', async () => {
    const [two, one] = [twoKinds({ ...plain, Delta_Temp_vt_ch: 0.8 }), importRseeEnergy(study())].map(({ declaration }) => declaration)
    // Eqs. 798 to 800: 0.9 x (0.3 - 0.15) + 0.1 x 0.8 = 0.215 K above the setpoint, beside the 0.2 K of class B3.
    Object.assign(component(one, 'heating').emitter, { presenceDetection: 'NONE', temporalControl: { status: 'CERTIFIED', variationK: 0.215 } })
    const [found, wanted] = [await run(two), await run(one)].map(({ hours }) => hours.energy.map(({ usefulHeatingWh }) => usefulHeatingWh))
    expect(Math.max(...wanted)).toBeGreaterThan(0)
    expect(Math.max(...found.map((heat, hour) => Math.abs(heat - wanted[hour])))).toBeLessThan(1e-6)
  }, 60000)

  it('are one kind when only their records are apart, and one generator with the sum of the powers', () => {
    const { declaration, blockers, approximated } = twoKinds({}, { apart: true, homes: 3 })
    expect(blockers).toEqual([])
    expect(codes(approximated)).toContain('HEATERS_JOINED')
    const { emitter, generator } = component(declaration, 'heating')
    expect(emitter).not.toHaveProperty('otherHeaters')
    expect(generator.nominalPower).toBeCloseTo(4500, 9)
  })
})
