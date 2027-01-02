// The Cep and the Cep,nr: from a prepared study to the list of numbers that `engine/src/flat_cep.rs` reads, in the same order, and from its answer to
// kWh of primary energy. The DH of the house is a part of the Cep, as the lump sum for cooling.
import * as lib from './library.js'
import { fansOf } from './fans.js'
import { blindsIn, complete, hasColdWater, hasNormalWind, inletsOf, namesOf, openedBays, raw, roomsOf, rulesOfProfile, withCoolingStart } from './layout.js'
import { burnsWood, coolingOf, emitterOf, equipmentOf, onRoomMachine } from './plant.js'
import { refuse, refuseField, refuseWithUses } from './refusal.js'
import { supportedCep } from './rules.js'

const KELVIN = 273.15

/** What `hours` holds for each hour, in this order. */
export const hourColumnsCep = ['heatingAuthorized', 'season', 'openAreaM2', 'airOutsideWK', 'windowsWK', 'heatToAirW', 'heatToSurfacesW', 'heatingW',
  'heatingWh', 'hotWaterWh', 'lightingWh', 'fansWh', 'pumpsWh', 'heatingFuelWh', 'hotWaterGasWh', 'panelsWh', 'panelsUsedWh',
  'airC', 'surfaceC', 'massC', 'operativeC', 'humidityKgPerKg', 'tankBottomC', 'tankTopC',
  'coolingAuthorized', 'coolingW', 'coolingWh']

/** The prepared building and declarations for the Cep of a full study. */
/** `ofGroup`: the plan of a group that knows the others of its zone. `withUses`: its plant serves other uses, which are calculated beside it. */
export function preparedCep(study, ofGroup, withUses = false) {
  const plan = ofGroup ? { ...lib.planOf(study), plan: ofGroup } : lib.planOf(study)
  if (!withUses) refuseWithUses(plan)
  const prepared = plan.kind === 'house' ? ofPermit(plan) : officesOf(plan)
  refuse(!(prepared?.thc || prepared?.equipment) || !prepared.building, 'NOT_PREPARED')
  refuse(!study.climate.available.thc || !hasColdWater(study.climate), 'NO_WEATHER')
  return prepared
}

/** A home, with the edition of the text that holds for its permit, which changes the trips of its lifts. */
const ofPermit = ({ plan, request }) => plan.thc?.value && { ...plan.thc.value, edition: lib.annexEditionOf(request.permitDepositDate) }
/** Offices and teaching, with the edition of the text that holds for their permit and the DH above which their lump sum for cooling stays the same. */
function officesOf({ input, prepared, office }) {
  // The library has no Cep without the heating and the hot water.
  if (!office?.equipment.heating || !office.equipment.hotWater || !prepared.building) return undefined
  const filing = input.dhFiling, { building } = prepared
  return { building, equipment: office.equipment, edition: lib.annexEditionOf(filing?.permitDepositDate), highest: lib.highestDegreeHours(office, filing, building.zones[0].usage) }
}

/** The ids of the rules that a study asks for in place of the published ones, for the engine. */
/** The library has one rule for the air around a tank in the Cep. The engine has a second one for a tank that only an electric element heats. */
export const rulesOfCep = prepared => [...withCoolingStart(rulesOfProfile('cep', profileOf(prepared), supportedCep), prepared.building).flatMap(id => id === 'TANK_ROOM_20C' ? [id, 'ELECTRIC_TANK_ROOM_20C'] : [id]), ...readingsOf(prepared),
  ...(rulesHere(prepared).has('STANDBY_OF_COOLING_MODE') ? ['OWN_REST_WHILE_COOLING=closest'] : [])]
/** AMB-300 and AMB-415: the power at rest of a machine that also heats and cools the rooms is that of the hot water only outside both seasons. */
export const REST_OF_THREE_SERVICES = 'heat-pump-hot-water-before-heating.season-for-hot-water-only=neither-season'
/** AMB-163: with both seasons, a machine that is asked for cold and gives none rests for the heating. */
/** AMB-271: the air at a machine for several groups is their mean by what each asks for. */
const readingsOf = ({ thc, equipment }) => ['heat-pump-in-an-hour.rest-of-a-reversible-machine=heating-unless-it-gives-cold',
  'temperature-of-a-generation.one-shared-network-or-several=one-each', 'demand-and-temperature-for-cooling.one-shared-network-or-several=one-each',
  ...(onRoomMachine(thc?.thermodynamicWaterHeater) || equipment?.hotWater?.kind === 'TANK_OF_THE_MACHINE' ? [REST_OF_THREE_SERVICES] : [])]
export const profileOf = ({ thc, equipment }) => thc ? thc.comparisonProfile : lib.officeProfile('cep', equipment.energyProfile)
/** Those of them that change a product before the year begins. */
export const rulesHere = prepared => new Set(namesOf('cep', profileOf(prepared)))

export const fields = new Set(`configurationId siteAltitude floorAboveGround windExposure seasonalNetworkConnections bayOpenings heatingProgramming heatingScenarioTail
  installedUses initialCheckpoint emitter heatingDistribution domesticHotWater directJouleTank thermodynamicWaterHeater ecsEmitter system airInlets generators
  hydraulic generationControl unheatedBufferFactor sharedSystem heatingInstallation heatingBackup pelletHeatingInstallation manualLogHeatingInstallation standaloneGasHotWaterInstallation gasHeatingInstallation sharedGasHeatingInstallation comparisonProfile assessedVentilationYear photovoltaic cooling coolingGenerator ceilingFan`.split(/\s+/))

/** Every other use of the building has to be absent. */
function usesOf({ installedUses, photovoltaic, ceilingFan }) {
  const { ceilingFans, localElectricityProduction: local, ...others } = installedUses
  refuse(ceilingFans !== (ceilingFan === undefined ? 'NONE' : 'CEILING_FAN'), 'FANS', ceilingFans)
  for (const [name, value] of Object.entries(others)) refuse(value !== undefined && value !== 'NONE', 'EQUIPMENT', name)
  refuse((local === 'PHOTOVOLTAIC') !== (photovoltaic !== undefined) || !['NONE', 'PHOTOVOLTAIC'].includes(local), 'EQUIPMENT', 'solar panels')
}

const PROGRAMMERS = ['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER']
/** The clock of the heating. `heatingScenarioTail`, the first hours after the year, is not read: the year ends with eight ordinary hours, and those do not look ahead. */
export function programmerOf({ heatingProgramming, siteAltitude }, location) {
  const { programming } = lib.resolveThCHeatingProgramming(heatingProgramming, location, siteAltitude)
  return [PROGRAMMERS.indexOf(programming.kind), programming.exteriorBaseTemperature]
}

const isZero = value => value === undefined || value === 0
const is = (kelvin, celsius) => Math.abs(kelvin - KELVIN - celsius) < 1e-9
/** What the start of a year has to be for the engine: nothing waits, nothing is open and the water of the tank is at 50 °C. */
const ordinary = {
  'an hour within the year': ({ seasonHistory, state }) => seasonHistory.length === 0 && state.endHour === 0 && state.effectiveHeating.authorized && state.restartHeatingTarget === 0,
  'the rooms': ({ state: { thermal, operativeTemperature } }) => thermal.air === thermal.resolution && is(operativeTemperature, 19),
  'windows and shutters': ({ state: { openingStates, shutterHistory } }) => openingStates.every(({ interval }) => interval.lower === 0 && interval.upper === 0) &&
    shutterHistory.previousMaximumC === 0 && shutterHistory.currentMaximumC === 'EMPTY',
  'heat that waits': ({ state: { carry, undersizedHours, pelletHeating, manualLogHeating, electricHeaters } }, heating, tank) =>
    [...Object.values({ ...carry, ...pelletHeating, ...manualLogHeating, ...electricHeaters }).map(({ remainingEnergy }) => remainingEnergy), ...Object.values(undersizedHours ?? {}), heating?.generationCarry, tank?.unservedDrawCarry].every(isZero),
  'the tank': ({ state }, _, tank) => tank === undefined || tank?.temperatures.every(kelvin => is(kelvin, 50)) === true && !tank.previousDrawOccurred && !state.previousWaterDraw &&
    (tank.olderBackupSensorTemperature === undefined || is(tank.olderBackupSensorTemperature, 50)),
  'the buffer tank': (_, __, ___, { buffer } = {}) => buffer === undefined || ([...buffer.temperatures, buffer.olderSensorTemperature].every(kelvin => is(kelvin, 50)) && buffer.lastFlow === undefined && isZero(buffer.owedHours)),
  // Before the season nothing cools, and 100 °C is the setpoint without a restart.
  'the cooling': ({ state: { cooling } }) => cooling === undefined || (isZero(cooling.carry.remainingEnergy) && isZero(cooling.undersizedHours) && !cooling.effective.authorized && cooling.restartTarget === 100 && isZero(cooling.indoorFanHeat)),
  'the ground': (_, __, ___, storage) => isZero(storage?.ground?.heatIntoGroundWh) && isZero(storage?.ground?.cooling?.pipesWh),
  'the boiler': ({ state: { gasHeating, sharedGasHeating } }, heating) => {
    const boiler = gasHeating?.boiler ?? sharedGasHeating?.boiler.heating
    return boiler === undefined || (isZero(boiler.suppliedEnergy) && boiler.waterTemperatureC === heating.operatingWaterC && isZero(sharedGasHeating?.boiler.ecs.suppliedEnergy))
  },
  'the gas water heater': ({ state: { standaloneGasHotWater: heater } }) => isZero(heater?.waterHeater.suppliedEnergy)
}
/** The state before the first hour, once it is an ordinary start. */
export function startOf(checkpoint) {
  const { state } = checkpoint, { thermal, connected, gasHeating, sharedGasHeating, standaloneGasHotWater } = state
  const { heating, storage } = connected ?? { heating: state.heatingHydraulic }
  const tank = storage?.tank ?? state.directJouleTank?.tank ?? state.thermodynamicWaterHeater
  for (const [what, holds] of Object.entries(ordinary)) refuse(!holds(checkpoint, heating, tank, storage), 'START', what)
  // A heat pump with a tank may leave the start of the tank to the library, which works it out as the engine does.
  const given = [connected ? tank?.recoveredForNextHour : state.recoveredWaterHeat, storage?.buffer?.recoveredForNextHour, storage?.secondaryRecoveredForNextHour, heating?.recoveredHydraulicHeat, (gasHeating ?? sharedGasHeating ?? standaloneGasHotWater)?.recoveredGenerationHeat]
  const sum = way => given.reduce((total, heat) => total + (heat?.[way] ?? 0), 0)
  return { rooms: [thermal.air - KELVIN, thermal.mass - KELVIN, state.humidity], heat: [connected && !tank ? 1 : 0, sum('convective'), sum('radiative'), heating?.operatingWaterC ?? 20] }
}

/** Wh of every hour of the year from all fields of panels. They depend on the place alone, so houses with the same panels share them. */
const years = new WeakMap()
export function panelsOf(photovoltaic, climate, rules) {
  if (photovoltaic === undefined) return [0]
  const hypotheses = { listedLoads: rules.has('INVERTER_CURVE_POINTS'), degreesAsRadians: rules.has('PANEL_TILT_AS_RADIANS') }
  refuse((photovoltaic.homes ?? 1) !== 1, 'EQUIPMENT', 'solar panels for several homes')
  if (!years.has(climate)) years.set(climate, new Map())
  const known = years.get(climate), key = JSON.stringify([photovoltaic, hypotheses])
  if (!known.has(key)) {
    const panels = lib.prepareBuildingPhotovoltaic(photovoltaic, hypotheses)
    known.set(key, Array.from({ length: 8760 }, (_, hour) => {
      const now = climate.hour('Th-BC', hour)
      const weather = { temperature: now.outdoorC, skyTemperature: now.skyC, directNormalRadiation: now.directNormalWm2,
        diffuseHorizontalRadiation: now.diffuseHorizontalWm2, solarElevation: now.solarElevationRad, solarAzimuth: now.solarAzimuthRad }
      return panels.reduce((sum, field) => sum + raw(lib.calculatePhotovoltaicFieldHour(field, hour, weather).production), 0)
    }))
  }
  return [1, ...known.get(key)]
}

/** What `heatersOf` needs beside the declarations of a home. */
export function contextOf({ building, thc }, rules, group) {
  const { generators, sharedSystem, heatingInstallation, gasHeatingInstallation, sharedGasHeatingInstallation } = thc
  return { forTheCep: true, group, usage: building.zones[0].usage, location: building.location, siteAltitude: thc.siteAltitude,
    blownDensity: thc.initialCheckpoint.state.previousSupply?.density,
    heater: sharedSystem || heatingInstallation || gasHeatingInstallation || sharedGasHeatingInstallation ? undefined : generators.heating,
    waterHeater: generators?.ecs, timePerMachine: rules.has('HOT_WATER_TIME_PER_MACHINE'), lossOf2012: rules.has('WOOD_BOILER_LOSS_OF_2012'),
    frost: machineRulesOf(rules).frost,
    ...(rules.has('GAS_HEATER_WITHOUT_DEFAULT_LOSS') ? { defaultLoss: 'OWN_HYPOTHESIS:GAS_HEATER_WITHOUT_DEFAULT_LOSS' } : {}) }
}
/** Our rules for machines on outdoor air: `standby` for the power at rest in cooling, `frost` for small machines at −7 °C. */
export const machineRulesOf = rules => ({ ...(rules.has('STANDBY_OF_COOLING_MODE') ? { standby: 'OWN_HYPOTHESIS:STANDBY_OF_COOLING_MODE' } : {}),
  ...(rules.has('SMALL_HEAT_PUMP_IN_FROST') ? { frost: 'OWN_HYPOTHESIS:SMALL_HEAT_PUMP_IN_FROST' } : {}) })

/** Every number of a house for the Cep, or a refusal. */
export function numbersOfCep(prepared, climate) {
  const { building, thc } = prepared, rules = rulesHere(prepared)
  refuse(building.zones.some(zone => (zone.isCooled === true) !== (thc.cooling !== undefined)), 'COOLING', 'without the machine')
  for (const [name, value] of Object.entries(thc)) refuseField(value !== undefined && !fields.has(name), name)
  refuse(!hasNormalWind(thc), 'SITE_WIND')
  usesOf(thc)
  const { group, numbers } = roomsOf(building, blindsIn('cep'), openedBays(thc.bayOpenings))
  const context = contextOf(prepared, rules, group)
  const equipment = equipmentOf({ ...thc, sharedHp: thc.sharedSystem }, context), start = startOf(thc.initialCheckpoint)
  return complete([...numbers([0, 0], start.rooms), ...inletsOf(thc.airInlets, group.id), ...emitterOf(thc), ...equipment,
    ...programmerOf(thc, building.location), ...start.heat, ...coolingOf(thc, machineRulesOf(rules)), ...panelsOf(thc.photovoltaic, climate, rules),
    // In the year of the energy, only the fans of a group without cooling run (p. 993).
    ...fansOf(thc.cooling === undefined ? thc.ceilingFan : 'NONE')])
}

/** kWh/m² of final and of primary energy, from Wh of the year. */
export function cepOf({ building, thc }, dh, { used, bought, fuel, panels }) {
  const { altitude, climateZone } = building.location, area = 1000 * building.regulatoryReferenceSurface.value
  // A house that is cooled gets no lump sum (§13.3.3).
  const cooled = thc.cooling !== undefined
  const coolingLumpSum = cooled ? 0 : lib.calculateResidentialCoolingForfait(dh, climateZone, altitude).finalKwhPerM2
  const [heating, hotWater, lighting, fans, pumps, cooling] = bought.map(wh => wh / area), [heatingFuel, hotWaterFuel] = fuel.map(wh => wh / area)
  // A stove or a wood boiler burns wood, and another boiler gas. No house has both for its rooms. A stove makes no hot water, so a gas heater may stand beside it.
  const boiler = burnsWood(thc.sharedGasHeatingInstallation), stove = thc.pelletHeatingInstallation ?? thc.manualLogHeatingInstallation
  const [heatingGas, heatingWood] = stove || boiler ? [0, heatingFuel] : [heatingFuel, 0], [hotWaterGas, hotWaterWood] = boiler ? [0, hotWaterFuel] : [hotWaterFuel, 0]
  const electricity = heating + coolingLumpSum + hotWater + lighting + fans + pumps + cooling, burnt = heatingGas + hotWaterGas, wood = heatingWood + hotWaterWood
  return { cep: lib.ELECTRIC_PRIMARY_FACTOR * electricity + lib.NATURAL_GAS_PRIMARY_FACTOR * burnt + lib.WOOD_PRIMARY_FACTOR * wood,
    cepNr: lib.ELECTRIC_NONRENEWABLE_FACTOR * electricity + lib.NATURAL_GAS_NONRENEWABLE_FACTOR * burnt + lib.WOOD_NONRENEWABLE_FACTOR * wood, dh, bought: { heating, hotWater, lighting, fans, pumps, cooling, coolingLumpSum, heatingGas, hotWaterGas, heatingWood, ...(boiler ? { hotWaterWood } : {}) },
    usedWh: used, ...(thc.photovoltaic ? { panels: { production: panels[0] / area, used: panels[1] / area } } : {}) }
}
