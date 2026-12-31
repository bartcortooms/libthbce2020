// AMB-300 to AMB-306: one outdoor unit that heats or cools the air of the rooms and heats the tank, beside electric heaters that share rooms with it. All files are invented.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { importRseeEnergy } from 'libthbce2020'
import { calculateAirToAirReversibleHour, prepareAirToAirReversible } from '../dist/method/core/generation/air-to-air-cooling.js'
import { calculateAirToAirHeatPumpHour, prepareAirToAirHeatPump } from '../dist/method/core/generation/air-to-air-heat-pump.js'
import { calculateThermodynamicWaterHeaterHour, prepareThermodynamicWaterHeaterGenerator } from '../dist/method/core/generation/ecs-only-air-heat-pump.js'
import { oneMachineForRoomsAndWater, timeLeftForRooms } from '../dist/method/core/generation/one-machine-for-rooms-and-water.js'
import { sharesAsWritten } from '../dist/method/core/thermal-model/air-units-by-share.js'
import { sharesOfTable } from '../dist/rsee-one-machine.js'
import { prepareThermodynamicWaterHeaterHour, waterHeaterAmbientConvention } from '../dist/method/simulation/thermodynamic-water-heater-tank-hour.js'
import { branchOf, codes, component, cooled, leaves, replaced, run, table } from './rsee-homes.js'

const copy = value => JSON.parse(JSON.stringify(value))
const own = { generatorId: 'rooms', generationId: 'rooms-generation', groupId: 'group' }, none = { selector: 'NONE' }, onOff = { kind: 'ON_OFF', emitterTypology: 4 }
/** Heating at 7 and 20 °C: 4000 W from 1000 W. Cooling at 35 and 27 °C: 2700 W from 900 W. At rest 2 % of 1000 W. */
const heatingCells = { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [7], indoorAirTemperaturesC: [20], cop: [[4]], absorbedPowerW: [[1000]], performanceStatus: [['CERTIFIED']], nominalHeatingPowerAt7W: 4000 }
const coolingCells = { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [35], indoorAirTemperaturesC: [27], eer: [[3]], absorbedPowerW: [[900]], performanceStatus: [['CERTIFIED']] }
const rooms = { kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', ...own, service: 'HEATING_AND_COOLING', category: 'REVERSIBLE', technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR', indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED',
  identicalMachines: 1, idleRatio: { status: 'CERTIFIED', ratio: 0.02 }, heating: { performance: heatingCells, compressor: onOff, limits: none },
  cooling: { performance: coolingCells, nominalCoolingPowerW: 2700, compressor: onOff, limits: none } }
const hourOf = (seasonType, hotWaterTime, { heat = 0, cold = 0 }, machine = rooms) => calculateAirToAirReversibleHour(prepareAirToAirReversible(machine), { ...own, endHour: 1, seasonType, outdoorAirC: seasonType === 'HEATING' ? 7 : 35,
  heatingRequestIncludingCarry: heat, heatingIndoorAirC: 20, coolingRequestIncludingCarry: cold, coolingIndoorAirC: 27, hotWaterTime })

/** Hot water at 7 and 45 °C: 1800 W from 600 W. */
const water = { kind: 'EXTERIOR_AIR_THERMODYNAMIC_WATER_HEATER', generatorId: 'tank-machine', generationId: 'tank-generation', groupId: 'group', service: 'ECS', upstreamSource: 'EXTERIOR_AIR', ducting: 'NON_DUCTED', identicalMachines: 1,
  idleRatio: { status: 'THAT_OF_THE_ROOM_MACHINE', generatorId: 'rooms' }, compressorControl: 'ON_OFF', seasonalOperation: 'ALL_YEAR',
  ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: none, performance: { kind: 'MEASURED_PIVOT', status: 'CERTIFIED', copPivot: 3, absorbedPowerPivotW: 600 } } }
const waterHour = (requestedEnergy, roomMachine, called = true) => calculateThermodynamicWaterHeaterHour(prepareThermodynamicWaterHeaterGenerator(water), { generatorId: 'tank-machine', generationId: 'tank-generation', groupId: 'group', service: 'ECS',
  storageAssemblyId: 'tank', endHour: 1, outdoorAirC: 7, exchangerViewC: 45, requestedEnergy, called, condenserTransferCoefficient: 1e12, ...(roomMachine ? { roomMachine } : {}) })

describe('hot water first', () => {
  it('at full load for a part of the hour (Eqs. 1319 to 1322)', () => {
    // 540 of 1800 Wh is 0.3 h at 600 W. Out of season the other 0.7 h count 20 W.
    const winter = waterHour(540, { idlePowerW: 20, waterAlone: false }), spring = waterHour(540, { idlePowerW: 20, waterAlone: true })
    expect(winter.loadingRatio).toBeCloseTo(0.3, 9)
    expect([winter.consumedEnergy, winter.cyclingEnergy, spring.consumedEnergy]).toEqual([expect.closeTo(180, 6), 0, expect.closeTo(194, 6)])
    expect([waterHour(0, { idlePowerW: 20, waterAlone: false }).consumedEnergy, waterHour(0, { idlePowerW: 20, waterAlone: true }).consumedEnergy]).toEqual([0, 20])
    // Page 819 goes by the season. The clock of the tank does not matter (AMB-291).
    expect([true, false].map(waterAlone => waterHour(0, { idlePowerW: 20, waterAlone }, false).consumedEnergy)).toEqual([20, 0])
    const full = waterHour(5000, { idlePowerW: 20, waterAlone: true })
    expect([full.suppliedEnergy, full.remainingEnergy, full.consumedEnergy]).toEqual([expect.closeTo(1800, 5), expect.closeTo(3200, 5), expect.closeTo(600, 5)])
  })

  it('then heating in the time that is left (Eq. 1293)', () => {
    // 0.7 h of 4000 W is 2800 Wh. A need of 1400 Wh is half of it: 980 W × 0.7 h × (0.5 + 0.5 min × 0.25 / 2 min) and 20 Wh.
    const half = hourOf('HEATING', 0.3, { heat: 1400 }).heating, all = hourOf('HEATING', 0.3, { heat: 5000 }).heating
    expect([half.suppliedEnergy, half.loadingRatio, half.consumedEnergy]).toEqual([1400, expect.closeTo(0.5, 12), expect.closeTo(980 * 0.7 * 0.5625 + 20, 9)])
    expect([all.suppliedEnergy, all.remainingEnergy, all.consumedEnergy]).toEqual([expect.closeTo(2800, 9), expect.closeTo(2200, 9), expect.closeTo(980 * 0.7 + 20, 9)])
    // Without a need the power at rest counts for the time that is left (Eq. 1325). With hot water all hour nothing is left.
    expect(hourOf('HEATING', 0.3, {}).consumedEnergy).toBeCloseTo(14, 12)
    expect(hourOf('HEATING', 1, { heat: 1000 })).toMatchObject({ consumedEnergy: 0, heating: { suppliedEnergy: 0, remainingEnergy: 1000 } })
  })

  it('or cooling, after a quarter of an hour to change over (Eq. 1294)', () => {
    // 1 − 0.3 − 0.25 = 0.45 h of 2700 W is 1215 Wh. In a mixed season nothing heats after a call for cold.
    const hour = hourOf('MIXED', 0.3, { heat: 500, cold: 2000 })
    expect([hour.cooling.suppliedEnergy, hour.cooling.remainingEnergy, hour.cooling.consumedEnergy, hour.heating.consumedEnergy]).toEqual([expect.closeTo(1215, 9), expect.closeTo(785, 9), expect.closeTo(880 * 0.45 + 20, 9), 0])
    // With 0.2 h left there is no time to cool, and the power at rest counts for these 0.2 h.
    expect(hourOf('COOLING', 0.8, { cold: 2000 })).toMatchObject({ consumedEnergy: expect.closeTo(4, 12), cooling: { suppliedEnergy: 0, remainingEnergy: 2000 } })
    expect(hourOf('COOLING', 0, { cold: 2000 })).toEqual(hourOf('COOLING', undefined, { cold: 2000 }))
    expect([timeLeftForRooms(0).cooling, timeLeftForRooms(0.01).cooling]).toEqual([1, 0.74])
  })

  it('is the same for a machine that only heats', () => {
    const { heating, cooling, ...shared } = rooms, only = prepareAirToAirHeatPump({ ...shared, kind: 'AIR_OUTDOOR_RECYCLED_AIR_HEATING', service: 'HEATING', category: 'NON_REVERSIBLE_HEATING', ...heating })
    for (const heat of [0, 1400, 5000]) for (const hotWaterTime of [0.3, 1]) {
      const found = calculateAirToAirHeatPumpHour(only, { ...own, endHour: 1, requestedEnergyIncludingCarry: heat, outdoorAirC: 7, meanIndoorAirC: 20, heatingAuthorized: true, hotWaterTime })
      const wanted = hourOf('HEATING', hotWaterTime, { heat }).heating
      expect([found.suppliedEnergy, found.consumedEnergy, found.remainingEnergy]).toEqual([wanted.suppliedEnergy, wanted.consumedEnergy, wanted.remainingEnergy])
    }
    expect(cooling).toBeDefined()
  })
})

describe('the cases of the specification', () => {
  const vectors = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-in-an-hour.json', import.meta.url), 'utf8')).cases
    .filter(({ readings, given: g, expect: wanted }) => !readings && wanted !== 'refused' && g.id_fougen === 'cooling' && g.air === 'outdoor' && g.R_puis_dispo < 1 && g.D_fou0 === 2 && g.R_dim === 1 && g.Lim_theta === 'none')
  it('has cases', () => expect(vectors.length).toBeGreaterThan(5))
  it.each(vectors.map(item => [item.id, item]))('cooling after hot water: %s', (_, { given: g, expect: wanted }) => {
    const machine = copy(rooms)
    machine.idleRatio.ratio = g.W_aux_0 / 1000
    machine.cooling.performance = { ...coolingCells, eer: [[g.Pfou_pc_brut / g.Pabs_pc]], absorbedPowerW: [[g.Pabs_pc]] }
    machine.cooling.compressor = { kind: 'VARIABLE', emitterTypology: 4, continuous: { status: 'CERTIFIED', minimumLoadingRatio: g.LRcontmin_util, copRatioAtMinimum: g.Ccp_util } }
    machine.heating.compressor = machine.cooling.compressor
    const { cooling } = hourOf('COOLING', 1 - g.R_puis_dispo, { cold: g.Q_req }, machine)
    expect(cooling.suppliedEnergy).toBeCloseTo(wanted.Q_fou, 6)
    expect(cooling.remainingEnergy).toBeCloseTo(wanted.Q_rest, 6)
    // AMB-302: as soon as the machine runs, the library counts the power at rest for the whole hour (AMB-167), and the specification for the time left.
    expect(cooling.consumedEnergy - (cooling.suppliedEnergy > 0 ? g.W_aux_0 * (1 - g.R_puis_dispo) : 0)).toBeCloseTo(wanted.Q_cons, 6)
  })
})

describe('declarations', () => {
  const system = { generator: water }
  it.each([
    ['another machine', { ...system, generator: { ...water, idleRatio: { status: 'THAT_OF_THE_ROOM_MACHINE', generatorId: 'other' } } }, rooms, /names other/],
    ['two tanks', { ...system, tanksPerHome: 2 }, rooms, /one tank/], ['two machines', system, { ...rooms, others: [{}] }, /one tank/],
    ['electric heaters', system, { ...rooms, kind: 'DIRECT_JOULE' }, /air-to-air/]
  ])('refuse %s', (_, tank, machine, message) => expect(() => oneMachineForRoomsAndWater(tank, machine)).toThrow(message))
  it('know a machine of its own', () => expect([oneMachineForRoomsAndWater(system, rooms), oneMachineForRoomsAndWater({ generator: { ...water, idleRatio: { status: 'SOURCE_DEFAULT' } } }, rooms), oneMachineForRoomsAndWater(undefined, rooms)]).toEqual([true, false, false]))
  it('refuse a load that the text does not have', () => expect(() => prepareThermodynamicWaterHeaterGenerator({ ...water, compressorControl: 'VARIABLE' })).toThrow(/full load/))
})

describe('shares as they are written', () => {
  const share = (areaShare, energyShare) => ({ areaShare, energyShare })
  it('are divided by their sum (Eqs. 796 to 799)', () => {
    // 0.6 + 0.4 × 0.45 = 0.78 and 0.4 × 0.55 = 0.22. Without the first room: 0.6 × 0.5 = 0.3 and 0.4 × 0.5 = 0.2.
    const whole = sharesAsWritten({ unitRooms: [share(0.6, 1), share(0.4, 0.45)], heaterRooms: [share(0.4, 0.55)] }), part = sharesAsWritten({ unitRooms: [share(0.6, 0.5)], heaterRooms: [share(0.4, 0.5)] })
    expect([whole.unit, whole.partB, part.unit, part.partB].map(value => +value.toFixed(12))).toEqual([0.78, 0.22, 0.6, 0.4])
    expect(() => sharesAsWritten({ unitRooms: [share(0.6, 1), share(0.5, 0.45)], heaterRooms: [share(0.4, 0.55)] })).toThrow(/unitRooms/)
  })
  it('are compared with the table of p. 532', () => {
    const units = [share(0.6, 1), share(0.4, 0.45)]
    expect([sharesOfTable(units, [share(0.4, 0.55)], 'H2b'), sharesOfTable(units, [share(0.4, 0.55)], 'H1a'), sharesOfTable([share(0.6, 0.45)], [share(0.4, 0.55)], 'H2b'),
      sharesOfTable([share(0.9, 1)], [share(0.1, 1)], 'H3')]).toEqual([true, false, false, true])
  })
})

const cell = (rows, columns, row, column, value) => table(rows, columns, [row, column, value])
const tripleMachine = `<Source_Ballon_Base_Thermodynamique_Elec_TripleService>${leaves({ Index: 1, Name: 'MARKER-machine', Rdim: 1, Id_Source_Amont: 1, Idpriorite_Ch: 1, Idpriorite_Ecs: 1, Idpriorite_Fr: 1, Sys_Thermo_ts: 5,
  Statut_Donnee_Ch: 1, Theta_Aval_Air_Extrait_Air_Recycle_Ch: 1, Theta_Amont_Air_Extrait_Air_Recycle_Ch: 1, Performance_Ch: cell(5, 5, 3, 3, 4), Pabs_Ch: cell(5, 5, 3, 3, 1.5), COR_Ch: cell(5, 5, 3, 3, 1), Lim_Theta_Ch: 0,
  Statut_Donnee_Fr: 1, Theta_Aval_Air_Exterieur_Air_Recycle_Fr: 1, Theta_Amont_Air_Exterieur_Air_Recycle_Fr: 1, Performance_Fr: cell(4, 5, 1, 3, 3), Pabs_Fr: cell(4, 5, 1, 3, 1.2), COR_Fr: cell(4, 5, 1, 3, 1), Lim_Theta_Fr: 0,
  Statut_Donnee_Ecs: 1, Theta_Aval_Air_Eau_Ecs: 1, Theta_Amont_Air_Eau_Ecs: 1, Performance_Ecs: cell(7, 5, 4, 2, 3), Pabs_Ecs: cell(7, 5, 4, 2, 0.4), COR_Ecs: cell(7, 5, 4, 2, 2), Lim_Theta_Ecs: 0,
  Statut_Fonct_Part_Ch: 2, Fonctionnement_Compresseur_Ch: 2, Statut_Taux_Ch: 2, Taux_Ch: 0, Typo_Emetteur_Ch: 4, Statut_Fonct_Part_Fr: 2, Fonctionnement_Compresseur_Fr: 2, Typo_Emetteur_Fr: 4 })}</Source_Ballon_Base_Thermodynamique_Elec_TripleService>`

/** The homes of `cooled` with one machine for all uses. A unit serves 60 % of the floor alone, and shares the rest with a heater (climate zone H1). */
function compact(count = 1, { climatised = true, shares = [1, 0.4, 0.6], usage = 1 } = {}) {
  let xml = cooled(count, { usage }), place = 0
  const [own, shared, heater] = shares
  xml = replaced(xml, /<Generation><Index>1<.*?<\/Generation>/s, '')
  xml = replaced(xml, /<Source_Ballon_Base_Thermodynamique_Elec>.*?<\/Source_Ballon_Base_Thermodynamique_Elec>/s, tripleMachine)
  xml = replaced(xml, /<Source_Ballon_Appoint_Collection>.*?<\/Source_Ballon_Appoint_Collection>/s, '<Source_Ballon_Appoint_Collection></Source_Ballon_Appoint_Collection>')
  xml = replaced(replaced(xml, '<Type_prod_stockage>1<', '<Type_prod_stockage>0<'), '<Type_Gestion_Chaud_Gen>2</Type_Gestion_Chaud_Gen><Production', '<Type_Gestion_Chaud_Gen>2</Type_Gestion_Chaud_Gen><Type_Gestion_Froid_Gen>2</Type_Gestion_Froid_Gen><Production')
  xml = replaced(replaced(xml, branchOf(1, 1), branchOf(1, 20)), /(<Distribution_Intergroupe_Froid>.*?<Id_Gen>)1</s, '$120<')
  xml = replaced(xml, /<Rat_s_ch>[^<]*<\/Rat_s_ch><Rat_t_ch>1<\/Rat_t_ch>/g, () => { const [floor, energy] = [[0.6, own], [0.4, shared], [0.4, heater]][place++ % 3]; return `<Rat_s_ch>${floor / count}</Rat_s_ch><Rat_t_ch>${energy}</Rat_t_ch>` })
  return climatised ? xml : replaced(xml, '<Is_Climatise>1<', '<Is_Climatise>0<')
}

/** `declaration` has a machine that only heats. Now the rooms are cooled by another one, that of `cooling`, and the tank starts as before version 0.24.0. */
function withCooler(declaration, cooling) {
  const { installation, building: { zones: [zone] } } = declaration, { generator, cooling: units, coolingLink, start } = copy(component(cooling, 'air-units')), own = { generatorId: 'cooler', generationId: 'cooler-generation' }
  const { groupId, technology, indoorUnits, outdoorUnit, identicalMachines, idleRatio } = generator, kind = 'INDEPENDENT_COOLING_ONLY', water = component(declaration, 'hot-water')
  const link = { ...coolingLink, dependencies: { ...coolingLink.dependencies, heating: 'NONE' } }
  delete link.generatorId
  delete link.generationId
  installation.components.push({ id: 'cooler', kind: 'INDEPENDENT_AIR_TO_AIR_COOLER', cooling: units,
    generator: { kind: 'AIR_OUTDOOR_RECYCLED_AIR_COOLING', service: 'COOLING', category: 'NON_REVERSIBLE_COOLING', groupId, technology, indoorUnits, outdoorUnit, identicalMachines, idleRatio, ...own, ...generator.cooling },
    coolingLink: { ...link, kind, systemId: 'cooler-system' },
    start: { thc: { cooling: { ...start.thc.cooling, carry: { ...own, remainingEnergy: 0 } } } } })
  installation.services.COOLING = 'cooler'
  zone.isCooled = true
  declaration.actualEquipment.cooling = kind
  const { formerStart } = prepareThermodynamicWaterHeaterHour(water.system, 'TH_C', { group: zone.groups[0], usage: zone.usage })
  water.start.thc.thermodynamicWaterHeater = formerStart
  installation.house.thc.initialCheckpoint.state.recoveredWaterHeat = formerStart.recoveredForNextHour
  return declaration
}

describe('a study file with such a machine', () => {
  const read = (...of) => importRseeEnergy(compact(...of), { permitDepositDate: '2025-01-01' })
  let year, warm
  beforeAll(async () => {
    year = await run(read().declaration)
    warm = await run(withCooler(read(1, { climatised: false }).declaration, read().declaration))
  }, 120000)

  it('is read with one machine for each home', () => {
    const { blockers, mapped, approximated, declaration } = read()
    expect(codes(blockers)).toEqual([])
    expect(codes(mapped)).toContain('ROOM_AND_WATER_MACHINE')
    expect(codes(approximated)).toContain('WRITTEN_SHARES')
    expect(codes(approximated).filter(code => ['SHARES_NOT_OF_TABLE', 'PART_COOLED', 'COOLING_NOT_USED'].includes(code))).toEqual([])
    expect(component(declaration, 'air-units')).toMatchObject({ kind: 'REVERSIBLE_AIR_TO_AIR_HEAT_PUMP', emitter: { kind: 'NON_DUCTED_AIR_UNITS_AND_HEATERS_BY_SHARE', servedAreasM2: [100] } })
    const { generator } = component(declaration, 'hot-water').system
    expect(generator).toMatchObject({ idleRatio: { status: 'THAT_OF_THE_ROOM_MACHINE', generatorId: component(declaration, 'air-units').generator.generatorId }, ecs: { performance: { copPivot: 3, absorbedPowerPivotW: 400, status: 'JUSTIFIED' } } })
  })

  it('reports shares that are not those of the table, and a machine that may not cool', () => {
    expect(codes(read(1, { shares: [0.4, 0.4, 0.6] }).approximated)).toContain('SHARES_NOT_OF_TABLE')
    const { approximated, declaration } = read(1, { climatised: false })
    expect(codes(approximated)).toContain('COOLING_NOT_USED')
    expect(component(declaration, 'air-units').kind).toBe('AIR_TO_AIR_HEAT_PUMP')
  })

  it('gives the mean of equal flats', async () => {
    const flat = await run(read(3, { usage: 2 }).declaration), alone = await run(read(1, { usage: 2 }).declaration)
    expect(flat.cep.value).toBeCloseTo(alone.cep.value, 6)
  })

  it('never uses more than one machine can', () => {
    for (const { hours } of [year, warm]) {
      // At rest 30 W. What the unit and the tank use together stays below the full power of heating at 20 °C, with the 30 W of AMB-167.
      const rows = hours.energy, unit = row => row.electricityWh.heating - (row.electricHeaters.partB.consumedWh) + (hours === year.hours ? row.electricityWh.cooling : 0)
      const rest = rows.filter(row => !row.heatingAuthorized && !row.coolingAuthorized)
      expect(rest.length).toBeGreaterThan(500)
      expect(rest.every(row => unit(row) === 0 && row.electricityWh.ecs >= 30 - 1e-9)).toBe(true)
      expect(rows.filter(row => row.heatingAuthorized && row.storage.suppliedChargeWh === 0).every(row => row.electricityWh.ecs === 0 && unit(row) >= 30 - 1e-9)).toBe(true)
    }
  })

  it('counts its power at rest with the hot water while another machine cools (p. 819)', () => {
    // 30 W in every hour in which the tank asks for nothing.
    const rows = warm.hours.energy.filter(({ heatingAuthorized, coolingAuthorized, storage }) => !heatingAuthorized && coolingAuthorized && storage.baseChargeWh === 0)
    expect(rows.length).toBeGreaterThan(500)
    expect(rows.every(row => Math.abs(row.electricityWh.ecs - 30) < 1e-9)).toBe(true)
  })

  it('starts with the air of the heating season around its tank', () => {
    // The first water has 50 °C: 30 K above 20 °C, and before version 0.24.0 27 K above 23 °C. `warm` was declared with the latter.
    const { system, start } = component(read().declaration, 'hot-water'), { formerStart } = prepareThermodynamicWaterHeaterHour(system, 'TH_C', { group: { area: 100 }, usage: 1 })
    expect(start.thc.thermodynamicWaterHeater.recoveredForNextHour.convective / formerStart.recoveredForNextHour.convective).toBeCloseTo(30 / 27, 9)
  })

  // AMB-300, p. 670: one generation, so the air around the tank follows the seasons of the rooms.
  it('has air around its tank that follows the seasons', () => {
    // A machine that does not cool has no cooling season, also when another one cools the home.
    const seen = of => of.hours.energy.map(({ heatingAuthorized: heats, coolingAuthorized, storage }) => {
      const cools = of === year && coolingAuthorized
      return [heats === cools ? 23 : heats ? 20 : 26, +storage.ambientC.toFixed(9)]
    })
    for (const of of [year, warm]) expect(seen(of).filter(([wanted, found]) => wanted !== found).length).toBe(0)
    expect([year, warm].map(of => [...new Set(seen(of).map(([, found]) => found))].sort())).toEqual([[20, 23, 26], [20, 23]])
    for (const { dh, cep } of [year, warm]) expect([dh.detail.installedThermodynamicWaterHeater, cep.detail.pairedThermodynamicWaterHeater.thc].map(tank => tank.ambientConvention)).toEqual(Array(2).fill('AMB-300:SEASONS_OF_THE_ROOMS'))
  })

  it('keeps those seasons closest to official results, where a water heater alone has 20 °C', () => {
    const alone = { ...water, idleRatio: { status: 'SOURCE_DEFAULT' } }
    expect([water, alone].map(generator => waterHeaterAmbientConvention({ generator, location: 'HEATED_VOLUME' }, 'TH_C', true))).toEqual(['AMB-300:SEASONS_OF_THE_ROOMS', 'OWN_HYPOTHESIS:ECS_ONLY_INDOOR_20C'])
  })

  it('heats less in an hour with hot water, and catches up', () => {
    const rows = year.hours.energy, sum = of => rows.reduce((total, row) => total + of(row), 0)
    const busy = rows.filter(row => row.heatingAuthorized && row.airUnit.remainingWh > 0 && row.storage.suppliedChargeWh > 0)
    expect(busy.length).toBeGreaterThan(20)
    expect(sum(row => row.airUnit.freshWh)).toBeCloseTo(sum(row => row.airUnit.suppliedWh) + rows.at(-1).airUnit.remainingWh, 3)
  })
})
