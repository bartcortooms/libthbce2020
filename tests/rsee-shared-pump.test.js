// AMB-228: the heat pumps of a whole building in a study file, alone or with a second heater behind them. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRsee, importRseeEnergy, importRseeZones, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { codes, component, joined, onOneBoiler, replaced, sharedPump, table } from './rsee-homes.js'

const imported = (...given) => { const found = importRseeEnergy(sharedPump(...given)); expect(codes(found.blockers)).toEqual([]); return found }
const pumpOf = declaration => component(declaration, 'heat-pump')
const blockersOf = (given, count = 4) => codes(importRseeEnergy(sharedPump(count, given)).blockers)
const compiled = declaration => compileDeclaration(declaration, teachingClimate(siteOf(declaration)))
const year = { indicators: ['dh', 'finalEnergy', 'cep'] }

describe('the heat pumps of a building', () => {
  it('are read with their tank, pipes and loop as they stand', () => {
    const { declaration, mapped, approximated } = imported()
    expect(codes(mapped)).toEqual(expect.arrayContaining(['SHARED_HEAT_PUMP', 'SHARED_HEATING_PIPES', 'HOT_WATER_LOOP', 'TANK', 'RADIATORS']))
    expect(mapped.find(note => note.code === 'SHARED_HEAT_PUMP').count).toBe(2)
    for (const code of ['HEATER_ORDER', 'SHARED_BOILER_READING', 'OUTDOOR_PLANT', 'HOT_WATER_REPRESENTED']) expect(codes(approximated)).not.toContain(code)
    const { system, hydraulic } = pumpOf(declaration)
    expect(system).toMatchObject({ homes: 4, heatPump: { kind: 'SHARED_AIR_OUTDOOR_WATER',
      heating: { identicalMachines: 2, limits: { selector: 'EITHER', minimumOutdoorAirC: -18, maximumDepartureWaterC: 62 },
        performance: { cop: [[4.2]], absorbedPowerW: [[3000]], nominalHeatingPowerAt7W: 12600 } },
      ecs: { performance: { copPivot: 3.8, absorbedPowerPivotW: 3200 } } },
    storage: { kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK', volume: 800, standingLossStatus: 'CERTIFIED', standingLossCoefficient: 3.2, maximumTemperature: 368.15,
      position: { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: 0.8 }, chargeExchanger: { relativeHeight: 0.7 }, controller: { baseSensorZone: 2, programming: 'PERMANENT' } },
    secondary: { heatedPipeLength: 8, primaryNetwork: { kind: 'LOOP', homes: 4, heatedLength: 60, outsideLength: 10, bufferThermalCoefficient: 0.8, pumpPowerW: 40 } } })
    for (const field of ['tanks', 'boilerBackup', 'heatingBackup']) expect(system).not.toHaveProperty(field)
    expect(hydraulic).toMatchObject({ nominalFlowM3PerHour: 0.3, intergroup: { kind: 'SHARED_PIPES', homes: 4, heatedLengthM: 80, unheatedLengthM: 10, pumpPowerW: 60 } })
    expect(declaration.actualEquipment).toMatchObject({ heating: 'HEAT_PUMP_DOUBLE_SERVICE', domesticHotWater: 'HEAT_PUMP_DOUBLE_SERVICE' })
  })

  it('may have electric backups for the tank and the rooms', async () => {
    const { declaration, mapped } = imported(4, { backup: 'element', heaters: true }), { storage, heatingBackup } = pumpOf(declaration).system
    expect(codes(mapped)).toContain('HEATING_BACKUP')
    // Two heaters of 5 kW.
    expect(heatingBackup).toMatchObject({ nominalPowerW: 10000, heatingPriority: { heatPump: 1, backup: 2 } })
    expect(storage).toMatchObject({ kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', backup: { nominalPowerW: 4000, zone: 3, sensorZone: 4, hysteresis: { kelvin: 3 } } })
    expect((await simulate(compiled(declaration), { indicators: ['cep'] })).cep.status).toBe('computed')
  }, 60000)

  it('may have gas boilers behind them', async () => {
    const { declaration, summer, mapped, approximated } = imported(4, { backup: 'boiler' }), { storage, boilerBackup } = pumpOf(declaration).system
    expect(mapped.find(note => note.code === 'BOILER_BEHIND_PUMP').count).toBe(2)
    expect(codes(approximated)).toContain('SHARED_BOILER_READING')
    expect(codes(approximated)).not.toContain('HEATER_ORDER')
    // 93.24 / 1.11 = 84 and 107.67 / 1.11 = 97 (Tableau 116).
    expect(boilerBackup).toMatchObject({ heatingPriority: { heatPump: 1, backup: 2 }, generator: { technology: 'CONDENSING', count: 2, location: 'UNHEATED', nominalPower: 30000, intermediatePower: 9000,
      nominalEfficiency: { status: 'CERTIFIED', valuePercentPCS: expect.closeTo(84, 10) }, intermediateEfficiency: { valuePercentPCS: expect.closeTo(97, 10) }, standbyLoss: { value: 40 } } })
    expect(storage).toMatchObject({ kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_BOILER_BACKUP',
      backup: { generatorId: boilerBackup.generator.generatorId, zone: 1, sensorZone: 1, chargeExchanger: { relativeHeight: 0.3 }, hysteresis: { kelvin: 3 }, heatedFraction: { fraction: 0.5 } } })
    const report = await simulate(compiled(declaration), year)
    expect(report.cep.status).toBe('computed')
    expect(report.finalEnergy.detail.gasKWh).toBeGreaterThan(0)
    // The plant stands outside, so what heats the water does not count for DH.
    expect(report.dh.value).toBeCloseTo((await simulate(compiled(summer.declaration), { indicators: ['dh'] })).dh.value, 3)
  }, 90000)

  it('may have gas boilers with a tank of their own behind them (AMB-283)', async () => {
    const tank = { Type_prod_stockage: 2, V_tot_appoint: 1200, Valeur_Certifiee_Justifiee_Defaut_Appoint: 1, UA_S_appoint: 2.5, Theta_Max_appoint: 90 }
    const { declaration, mapped } = imported(4, { backup: 'boiler', tank }), { storage, boilerBackup } = pumpOf(declaration).system
    expect(mapped.find(note => note.code === 'BOILER_BEHIND_PUMP').count).toBe(2)
    expect(storage).toMatchObject({ kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_SECOND_TANK', productionType: 2, volume: 800,
      backup: { kind: 'SECOND_TANK_WITH_BOILER', generatorId: boilerBackup.generator.generatorId, volume: 1200, standingLossStatus: 'JUSTIFIED', standingLossCoefficient: 2.5, maximumTemperature: 363.15, zone: 1, sensorZone: 1 } })
    const report = await simulate(compiled(declaration), year)
    expect([report.dh.status, report.cep.status]).toEqual(['computed', 'computed'])
    expect(report.finalEnergy.detail.gasKWh).toBeGreaterThan(0)
    // Without the values of the second tank, and with an electric element in it.
    expect(blockersOf({ backup: 'boiler', tank: { ...tank, V_tot_appoint: 0 } })).toEqual(['TANK_CONTROL'])
    expect(blockersOf({ backup: 'element', tank })).toContain('HEATING_SYSTEM')
  }, 60000)

  it('come first when the file gives both heaters one number', () => {
    const { declaration, approximated } = imported(4, { backup: 'boiler', boiler: { Idpriorite_Ch: 1 } })
    expect(codes(approximated)).toContain('HEATER_ORDER')
    expect(pumpOf(declaration).system.boilerBackup.heatingPriority).toEqual({ heatPump: 1, backup: 2 })
    expect(blockersOf({ backup: 'boiler', machine: { Idpriorite_Ch: 2 }, boiler: { Idpriorite_Ch: 1 } })).toEqual(['HEATING_SYSTEM'])
    expect(blockersOf({ heaters: true, heater: { Idpriorite_Ch: 1 } })).toEqual(['HEATING_SYSTEM'])
  })

  it('stand once at each of several tanks', () => {
    // Two assemblies, each a tank with two heat pumps and two boilers (Eq. 1960).
    const { system } = pumpOf(imported(4, { backup: 'boiler', tank: { nb_assembl: 2 } }).declaration)
    expect([system.tanks, system.heatPump.heating.identicalMachines, system.boilerBackup.generator.count]).toEqual([2, 4, 4])
  })

  it('are refused when they are another plant', () => {
    const boiler = 'boiler'
    // Pellets, a boiler that does not condense or gives only hot water, one behind the tank, an electric heater beside it, a machine on the ground, and without priority
    for (const given of [{ backup: boiler, boiler: { Generateur: 6 } }, { backup: boiler, boiler: { R_Pint: 95 } }, { backup: boiler, boiler: { Id_Fou_Gen_1: 3 } }, { backup: boiler, tank: { Type_prod_stockage: 3 } },
      { backup: boiler, heaters: true }, { source: { Id_Fl_Amont: 1 } }, { machine: { Sys_Thermo_ds: 2 } }, { generation: { Type_Priorite: 1 } }]) {
      expect(blockersOf(given), JSON.stringify(given)).toContain('HEATING_SYSTEM')
    }
  })
  it('are refused when a value is missing or not carried', () => {
    for (const [given, code] of [[{ machine: { Statut_Donnee_Ch: 0 } }, 'HEAT_PUMP_VALUES'], [{ machine: { Theta_Aval_Air_Eau_Ecs: 7 } }, 'HEAT_PUMP_VALUES'], [{ backup: 'boiler', boiler: { Pn_gen: 0 } }, 'SHARED_BOILER_VALUES'],
      [{ tank: { Pw_circ_prim_ECS: 150 } }, 'SHARED_BOILER_VALUES'], [{ generation: { Id_Et: 99 } }, 'SHARED_BOILER_VALUES'], [{ backup: 'boiler', tank: { z_reg_appoint: 0 } }, 'TANK_CONTROL'], [{ tank: { Theta_Cons: 60 } }, 'TANK_CONTROL'],
      [{ generation: { Type_Gestion_Chaud_Gen: 1 } }, 'HEATING_PROGRAMME'], [{ backup: 'boiler', tank: { hech_appoint: 0.9, z_appoint: 3 } }, 'EQUIPMENT_VALUES']]) {
      expect(blockersOf(given), JSON.stringify(given)).toEqual([code])
    }
  })

  it('make water of the one temperature in the file, with a note when the radiators need more (Eqs. 983 and 1010, AMB-287)', async () => {
    // The water leaves at 70 °C and loses 20 K in the radiators, so its mean temperature is 60 °C.
    const constant = Theta_Wm_Ch => imported(4, { generation: { Type_Gestion_Chaud_Gen: 1, Theta_Wm_Ch } })
    const controlOf = ({ declaration }) => pumpOf(declaration).generationControl
    expect(controlOf(constant(59))).toEqual({ kind: 'CONSTANT', constantWaterC: 59, distributionMaximumC: 60, generatorMaximumC: 60, belowNetworks: true })
    expect(controlOf(constant(60))).toEqual({ kind: 'CONSTANT', constantWaterC: 60, distributionMaximumC: 60, generatorMaximumC: 60 })
    expect([59, 60].map(value => codes(constant(value).approximated).includes('WATER_BELOW_NEED'))).toEqual([true, false])
    // A declaration has to say that it knows of the contradiction.
    const silent = constant(59).declaration
    delete pumpOf(silent).generationControl.belowNetworks
    expect((await simulate(compiled(silent), year)).cep.status).toBe('execution_error')
    // Cooler water gives a better COP and nothing else, so the heating takes less electricity.
    const heating = await Promise.all([50, 60].map(async value => (await simulate(compiled(constant(value).declaration), year)).cep.detail.regulatoryFinal.byCarrier.electricity.importedByPost.heating))
    expect(heating[0]).toBeLessThan(heating[1])
  }, 120000)

  it('may leave the part load at its default when they only run on and off', () => {
    const { heating } = pumpOf(imported(4, { machine: { Statut_Fonct_Part_Ch: 2, Fonctionnement_Compresseur_Ch: 2 } }).declaration).system.heatPump
    expect(heating.compressor).toMatchObject({ kind: 'ON_OFF' })
    expect(blockersOf({ machine: { Statut_Fonct_Part_Ch: 2 } })).toEqual(['HEAT_PUMP_VALUES'])
  })

  it('keep several measured points for hot water', () => {
    // Water of 35 and 45 °C and air of 2 and 7 °C. The matrices have rows from 5 to 65 °C and columns from -7 to 35 °C.
    const given = values => table(7, 5, ...[[3, 1], [3, 2], [4, 1], [4, 2]].map((place, i) => [...place, values[i]]))
    const machine = { Theta_Aval_Air_Eau_Ecs: 2, Theta_Amont_Air_Eau_Ecs: 2, Performance_Ecs: given([3.9, 4.6, 3.1, 3.8]), Pabs_Ecs: given([2.6, 2.8, 3, 3.2]), COR_Ecs: given([1, 1, 1, 2]) }
    const { ecs } = pumpOf(imported(4, { machine }).declaration).system.heatPump
    expect(ecs.performance).toEqual({ kind: 'MEASURED_CELLS', airTemperaturesC: [2, 7], downstreamWaterTemperaturesC: [35, 45], cop: [[3.9, 4.6], [3.1, 3.8]],
      absorbedPowerW: [[2600, 2800], [3000, 3200]], performanceStatus: [['CERTIFIED', 'CERTIFIED'], ['CERTIFIED', 'JUSTIFIED']] })
    expect(blockersOf({ machine: { ...machine, Pabs_Ecs: given([2.6, 0, 3, 3.2]) } })).toEqual(['HEAT_PUMP_VALUES'])
  })

  it('may have electric towel rails beside the radiators', async () => {
    const { declaration, mapped } = imported(4, { rails: 0.08 }), { emitter } = pumpOf(declaration)
    expect(codes(mapped)).toContain('ELECTRIC_EMITTER')
    // 2 kW for four flats.
    expect(emitter).toMatchObject({ kind: 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER', electric: { servedAreaRatio: expect.closeTo(0.08, 12), generator: { nominalPower: 500 } } })
    expect((await simulate(compiled(declaration), { indicators: ['cep'] })).cep.status).toBe('computed')
    // A heater that warms the air instead of a wall that radiates: 0.95 of its heat by convection (Tableau 85), and nothing else changes.
    const blown = replaced(sharedPump(4, { rails: 0.08 }), /(<Emetteur><Index>2<.*?<Typologie_Emetteur_Chaud>)2</s, '$11<'), other = importRseeEnergy(blown)
    expect(codes(other.blockers)).toEqual([])
    expect(pumpOf(other.declaration).emitter).toEqual({ ...emitter, electric: { ...emitter.electric, convectionCategory: 'AIR_HEATING' } })
    expect((await simulate(compiled(other.declaration), { indicators: ['cep'] })).cep.status).toBe('computed')
    // Without a measured variation in time it is that of Tableau 87: 1.8 K when the regulation can stop all heat.
    const unmeasured = (stops, variation) => importRseeEnergy(replaced(sharedPump(4, { rails: 0.08 }), /(<Emetteur><Index>2<.*?<Statut_Variation_Temporelle_Chaud>)0<\/Statut_Variation_Temporelle_Chaud><Delta_Temp_vt_ch>[\d.]+</s,
      `$12</Statut_Variation_Temporelle_Chaud><Couple_Regulateur_Emetteur_Chaud>${stops}</Couple_Regulateur_Emetteur_Chaud><Delta_Temp_vt_ch>${variation}<`))
    expect(pumpOf(unmeasured(1, 1.8).declaration).emitter.electric.temporalControl).toEqual({ status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' })
    expect(pumpOf(unmeasured(0, 0).declaration).emitter.electric.temporalControl).toEqual({ status: 'SOURCE_DEFAULT', shutoff: 'NO_TOTAL_SHUTOFF' })
    expect((await simulate(compiled(unmeasured(1, 1.8).declaration), { indicators: ['cep'] })).cep.status).toBe('computed')
    expect(codes(unmeasured(0, 1.8).blockers)).toEqual(['HEATING_EMITTERS'])
    // Rails on the generation of the heat pump, or a third generation that heats nothing.
    expect(codes(importRseeEnergy(replaced(sharedPump(4, { rails: 0.08 }), '<Id_Gen>8<', '<Id_Gen>7<')).blockers)).toContain('HEATING_SYSTEM')
  }, 60000)

  it('may stand among the rooms of one zone', () => {
    const { declaration } = imported(4, { generation: { Pos_Gen: 1, Id_Et: 0 } })
    expect(pumpOf(declaration).system.storage.position).toEqual({ kind: 'HEATED_VOLUME' })
  })
})

it('one plant heats two zones', async () => {
  const { zones } = importRseeZones(onOneBoiler(sharedPump(2, { backup: 'boiler', boiler: { Idpriorite_Ch: 1 } }), sharedPump(3, { crossed: false })))
  for (const { blockers } of zones) expect(codes(blockers)).toEqual([])
  const systems = zones.map(zone => pumpOf(zone.declaration).system)
  for (const { homes, secondary } of systems) expect([homes, secondary.primaryNetwork.homes]).toEqual([5, 5])
  expect(systems[0].storage.tankId).toBe(systems[1].storage.tankId)
  const climate = teachingClimate(siteOf(zones[0].declaration)), report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)), { indicators: ['cep', 'finalEnergy'] })
  expect(report.cep.status).toBe('computed')
}, 240000)

it('two zones keep their own plant when only the towel rails have one generation', async () => {
  const flats = [sharedPump(2, { rails: 0.08 }), sharedPump(3, { rails: 0.08, crossed: false })]
  const shared = replaced(replaced(joined(...flats), /<Generation><Index>108<.*?<\/Generation>/s, ''), '<Id_Gen>108<', '<Id_Gen>8<')
  const { zones } = importRseeZones(shared)
  for (const { blockers, approximated } of zones) {
    expect(codes(blockers)).toEqual([])
    expect(codes(approximated)).toContain('ZONES_SHARE_HEATERS')
  }
  const pumps = zones.map(zone => pumpOf(zone.declaration))
  expect(pumps.map(({ system }) => [system.homes, system.heatPump.heating.identicalMachines])).toEqual([[2, 2], [3, 2]])
  expect(new Set(pumps.map(({ system }) => system.heatPump.generationId)).size).toBe(2)
  // The rails use as much electricity as they give, so sharing them changes nothing.
  const climate = teachingClimate(siteOf(zones[0].declaration)), cep = async (declared, run) => (await run(declared, { indicators: ['cep'] })).cep.value
  const both = await cep(zones.map(zone => compileDeclaration(zone.declaration, climate)), simulateZones), apart = []
  for (const xml of flats) apart.push(await cep(compileDeclaration(importRseeEnergy(xml).declaration, climate), simulate))
  expect(both).toBeCloseTo((2 * apart[0] + 3 * apart[1]) / 5, 1)
}, 240000)

it('one plant among the rooms heats two zones, each with its own towel rails', async () => {
  const inside = { generation: { Pos_Gen: 1, Id_Et: 0 } }
  const { zones } = importRseeZones(onOneBoiler(sharedPump(2, { ...inside, rails: 0.08 }), sharedPump(3, { ...inside, rails: 0.12, crossed: false })))
  for (const { blockers } of zones) expect(codes(blockers)).toEqual([])
  const emitters = zones.map(zone => pumpOf(zone.declaration).emitter)
  expect(emitters.map(({ electric }) => electric.servedAreaRatio)).toEqual([expect.closeTo(0.08, 12), expect.closeTo(0.12, 12)])
  expect(new Set(emitters.map(({ electric }) => electric.generator.generationId)).size).toBe(2)
  const climate = teachingClimate(siteOf(zones[0].declaration)), compiledZones = zones.map(zone => compileDeclaration(zone.declaration, climate))
  const report = await simulateZones(compiledZones, { indicators: ['dh', 'cep'] })
  expect(report.cep.status).toBe('computed')
  // For DH alone each zone has its part of the tank by floor area, kept warm by another machine.
  for (const [i, { summer }] of zones.entries()) {
    const alone = await simulate(compileDeclaration(summer.declaration, climate), { indicators: ['dh'] })
    // The tank stays near its setpoint either way. What the real plant adds to the rooms is small beside the whole.
    expect(Math.abs(alone.dh.value - report.zones[i].dh.value)).toBeLessThan(0.02 * report.zones[i].dh.value)
  }
}, 240000)

describe('gas boilers behind the heat pumps, among the rooms (AMB-307)', () => {
  const second = { Type_prod_stockage: 2, V_tot_appoint: 1200, Valeur_Certifiee_Justifiee_Defaut_Appoint: 1, UA_S_appoint: 2.5, Theta_Max_appoint: 90 }
  const inside = { backup: 'boiler', boiler: { Idpriorite_Ch: 1 }, generation: { Pos_Gen: 1, Id_Et: 0 } }
  const waterOf = summer => component(summer.declaration, 'hot-water').system.tank

  it('are read there, with one tank or two', () => {
    for (const tank of [{}, second]) {
      const { declaration, summer } = imported(4, { ...inside, tank }), { storage, boilerBackup } = pumpOf(declaration).system
      expect([storage.position, boilerBackup.generator.location]).toEqual([{ kind: 'HEATED_VOLUME' }, 'HEATED_VOLUME'])
      expect(codes(summer.approximated)).toContain('BOILER_LEFT_OUT')
    }
    // 800 and 1200 litres, 3.2 and 2.5 W/K.
    const both = waterOf(imported(4, { ...inside, tank: second }).summer), one = waterOf(imported(4, inside).summer)
    expect([one.volume, one.standingLossCoefficient, both.volume]).toEqual([800, 3.2, 2000])
    expect(both.standingLossCoefficient).toBeCloseTo(5.7, 12)
  })

  it('serve two zones, which are calculated together', async () => {
    const { zones } = importRseeZones(onOneBoiler(sharedPump(2, { ...inside, tank: second }), sharedPump(3, { ...inside, tank: second, crossed: false })))
    for (const { blockers, summer } of zones) expect([codes(blockers), codes(summer.blockers)]).toEqual([[], []])
    const climate = teachingClimate(siteOf(zones[0].declaration))
    const report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)), { indicators: ['dh', 'cep'] })
    expect(report.cep.status).toBe('computed')
    for (const { dh } of report.zones) expect(dh.status).toBe('computed')
  }, 240000)

  it('are refused there without heat pumps, or when they do not condense', () => {
    const { zones } = importRseeZones(onOneBoiler(sharedPump(2, { ...inside, boiler: { R_Pint: 95 } }), sharedPump(3, { ...inside, crossed: false })))
    for (const { summer } of zones) expect(codes(summer.blockers)).toContain('ZONES_SHARE_GENERATION')
  })
})

it('the only group of a zone may be marked as its hall', () => {
  const marked = importRsee(replaced(sharedPump(), '<Is_Hall>0<', '<Is_Hall>1<')).report
  expect(marked.unrecognised).toEqual(importRsee(sharedPump()).report.unrecognised)
  const unknown = importRsee(replaced(sharedPump(), '<Is_Hall>0<', '<Is_Hall>2<')).report
  expect(unknown.unrecognised.map(item => item.name)).toContain('Groupe/Is_Hall=2')
})
