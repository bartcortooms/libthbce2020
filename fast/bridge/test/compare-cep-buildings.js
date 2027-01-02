// The fast Cep of flats, offices and teaching beside the library, in the result and in every hour.
//
//   node fast/bridge/test/compare-cep-buildings.js rooms [first] [number]               the offices of the specification with other equipment and uses
//   node fast/bridge/test/compare-cep-buildings.js canteens [first] [number]            school canteens, every third with blinds or shutters
//   node fast/bridge/test/compare-cep-buildings.js units [first] [number]               the same with machines that heat and cool the air, and fans in their indoor units
//   node fast/bridge/test/compare-cep-buildings.js circuits [first] [number]            with machines whose water warms and cools fan coils, or warms a floor
//   node fast/bridge/test/compare-cep-buildings.js parts [first] [number]               the same with several sets of fan coils, a floor and an electric heater
//   node fast/bridge/test/compare-cep-buildings.js tanks [first] [number]               the same machines also warm a tank, or radiators and a tank in a care home
//   node fast/bridge/test/compare-cep-buildings.js machines [first] [number]            with one machine that warms a floor and a tank, and may cool the floor
//   node fast/bridge/test/compare-cep-buildings.js network [first] [number]             on a heat network that warms radiators, and the fresh air of a ventilation unit
//   node fast/bridge/test/compare-cep-buildings.js handling [first] [number]            with an air handling unit that blows air of the rooms in again
//   node fast/bridge/test/compare-cep-buildings.js supplied [first] [number]            with one that heats the rooms by the temperature or the flow of its air
//   node fast/bridge/test/compare-cep-buildings.js small [first] [number]               with electric heaters behind the machines, or without a tank for the hot water
//   node fast/bridge/test/compare-cep-buildings.js ducts [first] [number]               the same and others with several sets of ducts on each side of their ventilation
//   node fast/bridge/test/compare-cep-buildings.js flats [first seed] [number] [more]   random houses as flats; `more` as in compare-cep.js
//   node fast/bridge/test/compare-cep-buildings.js <weather directory> <study file>...  imported studies of flats, as in compare-dh-buildings.js
//
// Neither the studies nor that weather belong in this repository.
import { flatsOf } from '../../../tests/flats-fixture.js'
import * as oneMachine from '../../../tests/office-with-one-machine.js'
import { blinded } from './random-blinds.js'
import { hourColumnsCepBuilding, hourColumnsCepGroup } from '../index.js'
import { T, fast } from './compare.js'
import { randomEnergy } from './compare-cep.js'
import { yearsAt } from './compare-dh.js'
import { imported, randomCanteen, randomHall, randomOther, randomPart, withRecirculation } from './compare-dh-buildings.js'
import { dice } from './random-house.js'

/** What the library has of an hour in the columns of the fast calculation, and what counts as the size of a quantity. The first of each pair is of homes, the second of offices. */
const uses = { heating: ['heating', 'heating'], cooling: ['cooling', 'cooling'], hotWater: ['ecs', 'hotWater'], lighting: ['lighting', 'lighting'], fans: ['ventilationAuxiliary', 'ventilation'], pumps: ['distributionAuxiliary', 'pumps'] }
const ofHomes = {
  ...Object.fromEntries(Object.entries(uses).map(([name, [home]]) => [name, hour => hour.electricityWh[home]])), lifts: hour => hour.lifts?.liftsWh ?? 0,
  heatingGas: hour => hour.gasWh?.heating ?? 0, hotWaterGas: hour => hour.gasWh?.ecs ?? 0, heatingWood: hour => hour.woodWh?.heating ?? 0, panels: hour => hour.photovoltaic?.productionWh ?? 0,
  airC: hour => hour.end.airC, operativeC: hour => hour.end.operativeC, heatingAuthorized: hour => +hour.heatingAuthorized, coolingAuthorized: hour => +(hour.coolingAuthorized ?? false)
}
const ofOffices = {
  ...Object.fromEntries(Object.entries(uses).map(([name, [, office]]) => [name, hour => hour.uses[office]])), lifts: hour => hour.uses.lifts, appliances: hour => hour.appliancesWh, heatingNetwork: hour => hour.networkHeatWh, panels: hour => hour.producedWh,
  // The library has the fuel of an hour for both services together.
  airC: hour => hour.airC, operativeC: hour => hour.operativeC
}
const sizes = { airC: 20, operativeC: 20, heatingAuthorized: 1, coolingAuthorized: 1 }

/** The largest difference in an hour, as a part of its size, and the first hour above the tolerance. */
function hoursApart(rows, theirs, { hours, groupHours }, tolerance) {
  let most = 0, first
  for (const [columns, ours] of [[hourColumnsCepBuilding, hours], [hourColumnsCepGroup, groupHours]]) rows.forEach((row, hour) => columns.forEach((name, k) => {
    if (!theirs[name]) return
    const a = theirs[name](row), b = ours[hour * columns.length + k], off = Math.abs(a - b) / Math.max(sizes[name] ?? 1000, Math.abs(a))
    if (!(off <= most)) most = off
    if (!(off <= tolerance) && (!first || hour < first.hour)) first = { hour, name, library: a, fast: b }
  }))
  return { hours: most, ...(first ? { first } : {}) }
}

const fuelOfOffices = ({ energy: { value } = {}, cep: { detail } }) => {
  const { carrier, heatingKWh, hotWaterKWh } = value?.fuel ?? {}, each = kWh => kWh / detail.usefulAreaM2
  return carrier === undefined ? {} : carrier === 'WOOD' ? { heatingWood: each(heatingKWh), hotWaterWood: each(hotWaterKWh) } : { heatingGas: each(heatingKWh), hotWaterGas: each(hotWaterKWh) }
}
/** kWh/m² that the library buys, by the names of `cep().bought`, with the Cep and the Cep,nr. */
function libraryOf(report) {
  if (report.office?.cep?.value !== undefined) {
    const { cep, cepNr } = report.office, { finalKWhPerM2: of, coolingLumpSum: { finalKWhPerM2: coolingLumpSum } } = cep.detail
    return { cep: cep.value, cepNr: cepNr.value, heating: of.heating, hotWater: of.hotWater, lighting: of.lighting, fans: of.ventilation, pumps: of.pumps, cooling: of.cooling - coolingLumpSum, lifts: of.lifts, coolingLumpSum, ...fuelOfOffices(report.office), ...(cep.detail.networkHeatKWhPerM2 ? { heatingNetwork: cep.detail.networkHeatKWhPerM2 } : {}) }
  }
  if (report.cep?.value === undefined || report.cepNr?.value === undefined) return undefined
  const { regulatoryFinal: { byCarrier: { electricity: { importedByPost: of }, naturalGas, wood } }, coolingForfait } = report.cep.detail, lump = coolingForfait.finalKwhPerM2
  return { cep: report.cep.value, cepNr: report.cepNr.value, heating: of.heating, hotWater: of.ecs, lighting: of.lighting, fans: of.ventilationAuxiliary, pumps: of.distributionAuxiliary, cooling: of.cooling - lump,
    lifts: of.occupantMobility ?? 0, coolingLumpSum: lump, heatingGas: naturalGas?.importedByPost.heating ?? 0, hotWaterGas: naturalGas?.importedByPost.ecs ?? 0, heatingWood: wood?.importedByPost.heating ?? 0 }
}

/** `result` is the largest difference of the Cep, the Cep,nr and their parts in kWh/m², and `where` the part. `hours` is the largest difference in an hour, as a part of its size. */
export async function compareCepBuilding(study, tolerance = 1e-7) {
  let own
  try { own = fast.cep(study, { hours: true }) } catch (error) { return { refused: error.code ?? 'ERROR', reason: String(error.message ?? error) } }
  const report = await T.simulate(study, { indicators: ['cep', 'cepNr'], hours: 'all' }), theirs = libraryOf(report)
  if (theirs === undefined) return { library: JSON.stringify(report.office?.cep ?? report.cep).slice(0, 300) }
  const apart = Object.entries(theirs).map(([name, value]) => [name, Math.abs(value - (own[name] ?? own.bought[name]))]).sort((a, b) => b[1] - a[1]), rows = report.hours.office ?? report.hours.energy
  return { value: theirs.cep, fast: own.cep, result: apart[0][1], ...(apart[0][1] > 1e-6 ? { where: Object.fromEntries(apart.filter(([, off]) => off > 1e-6).slice(0, 5)) } : {}), ...hoursApart(rows, report.hours.office ? ofOffices : ofHomes, own, tolerance) }
}

/** Other heaters, lifts, car parks and panels for the offices of `randomPart`, the same for the same number. */
export function randomOffices(seed, part = randomPart) {
  const declaration = part(seed), { officeEquipment } = declaration, { chance, between, one, whole } = dice(seed + 6e6)
  if (seed % 3 > 0) officeEquipment.heating.nominalPowerW *= one([0.3, 1, 1])
  if (chance(0.4)) officeEquipment.lifts = Array.from({ length: whole(1, 2) }, (_, k) => ({ id: 'lift-' + k, kind: one(['GEARED', 'GEARLESS', 'OTHER']), loadKg: one([630, 1000]), speedMPerS: 1, travelM: between(6, 20), floors: whole(2, 6),
    balance: one(['DEFAULT', 0.4]), standby: one(['DEFAULT', { powerW: 120, first: { dropW: 60, afterS: 300 } }]) }))
  if (chance(0.4)) officeEquipment.carParks = { projectReferenceAreaM2: declaration.building.regulatoryReferenceSurface.value * one([1, 3]), parks: [{ id: 'park', position: one(['INTERIOR', 'EXTERIOR']), use: 'OFFICES', places: whole(5, 40), levels: whole(1, 2),
    lighting: { installedPowerW: one(['DEFAULT', 900]), presenceDetection: one(['NONE', { weekdays: [[7, 20]], weekend: [] }]), whenClosed: one(['OFF', 'ON']) }, ventilation: 'NONE' }] }
  return declaration
}

const count = (from, number) => Array.from({ length: number }, (_, k) => +from + k)
export async function* rooms(from = 0, number = 5, of = randomOffices) {
  for (const seed of count(from, +number)) {
    const declaration = of(seed), climate = await yearsAt(declaration)
    yield [seed, profile => T.compileBioclimatic({ ...declaration, officeEquipment: { ...declaration.officeEquipment, ...(profile === 'closest' ? { energyProfile: 'closest', comfortProfile: 'closest' } : {}) } }, climate)]
  }
}

const compressor = { kind: 'VARIABLE', emitterTypology: 3, continuous: { status: 'SOURCE_DEFAULT' } }
const machine = { identicalMachines: 1, idleRatio: { status: 'CERTIFIED', ratio: 0.006 },
  heating: { compressor, limits: { selector: 'NONE' }, performance: { kind: 'DECLARED_COP', declaredCopPivot: 4, absorbedPowerPivotW: 5000, nominalHeatingPowerAt7W: 20000 } },
  cooling: { compressor, limits: { selector: 'NONE' }, nominalCoolingPowerW: 20000, performance: { kind: 'DECLARED_EER', declaredEerPivot: 4, absorbedPowerPivotW: 5000 } } }
/** Machines on outdoor air with one or two sets of indoor units, most with fans of their own, and sometimes an electric heater. */
export function withUnits(seed, part) {
  const declaration = randomOffices(seed, part), { officeEquipment } = declaration, { chance, one } = dice(seed + 7e6), sets = one([[0.9], [0.5, 0.4]])
  const fans = () => ({ control: one(['BY_HAND', 'NEVER_STOPS', 'STOPS_WITHOUT_NEED']), highSpeedW: 200, middleSpeedW: 100, lowSpeedW: 20, ...(chance(0.5) ? { veryLowSpeedW: 5 } : {}) }), fanned = chance(0.8)
  declaration.building.zones[0].isCooled = true
  delete officeEquipment.heatingEmitter
  officeEquipment.heating = { kind: 'REVERSIBLE_AIR_TO_AIR', restart: officeEquipment.heating.restart, machine, cooling: { restart: 'FIXED_CLOCK' },
    units: sets.map(servedAreaRatio => ({ ceilingBand: 'BELOW_4', heating: { servedAreaRatio, spatialClass: 'C', temporalControl: { status: 'CERTIFIED', variationK: 0.4 } }, cooling: { servedAreaRatio, temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'NO_TOTAL_SHUTOFF' } }, ...(fanned ? { fans: fans() } : {}) })),
    ...(chance(0.4) ? { heaters: [{ servedAreaRatio: 0.1, nominalPowerW: 1000, convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: 'TOTAL_SHUTOFF' }] } : {}) }
  // The coil of some follows the need, with the air of each speed (AMB-270).
  const other = dice(seed + 14e6)
  for (const unit of officeEquipment.heating.units) if (unit.fans && other.chance(0.5)) {
    const highSpeedM3PerHour = other.between(600, 4000)
    Object.assign(unit.fans, { highSpeedM3PerHour, middleSpeedM3PerHour: 0.7 * highSpeedM3PerHour, lowSpeedM3PerHour: 0.4 * highSpeedM3PerHour })
  }
  // Of two sets one may have its fans in the power of the machine: its coil dries nothing (AMB-064).
  const last = dice(seed + 21e6)
  if (sets.length > 1 && last.chance(0.4)) delete last.one(officeEquipment.heating.units).fans
  return declaration
}
export const handling = (from, number) => rooms(from, number, seed => randomOffices(seed, withRecirculation))
const water = { flowControl: 'CONSTANT_CONTINUOUS', pumpControl: 'CONSTANT_SPEED' }, spare = { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }
/** Water of the machines for the coils of a ventilation unit, with pipes to it: one or two for warmth, one for cold. */
function waterForUnit(seed, officeEquipment) {
  const { unit } = officeEquipment.ventilation, more = dice(seed + 15e6)
  if (unit !== 'NONE' && more.chance(0.6)) {
    const [emitter] = officeEquipment.heating.emitters, { heating = emitter, cooling } = emitter, around = () => ({ heatedLengthM: more.between(0, 30), heatedLinearUWattsPerMK: 0.3, unheatedLengthM: more.between(0, 15), unheatedLinearUWattsPerMK: 0.4 })
    const warm = more.chance(0.7), frost = unit.exchanger !== 'NONE' && more.chance(0.5), cold = cooling !== undefined && more.chance(0.6)
    if (warm) unit.preheating = { outdoorBelowC: more.one([12, 15]), supplyC: more.one([17, 19]) }
    if (frost) unit.frostProtection = { staleAirAboveC: more.one([1, 5]) }
    // The text refuses such a coil beside water that evaporates (Eq. 388).
    if (cold) Object.assign(unit, { precooling: { outdoorAboveC: more.one([22, 24]), supplyC: more.one([16, 18]), coilWaterC: 9.5 }, evaporativeCooling: 'NONE' })
    if (warm || frost || cold) officeEquipment.heating.airUnit = { ...(warm || frost ? { warm: { ...heating.circuit, pipes: around() } } : {}), ...(cold ? { cold: { ...cooling.circuit, ...around() } } : {}) }
  }
}
/** Machines whose water warms and may cool the fan coils of the offices, with pipes around the rooms, or a heated floor. An even number also has a unit that blows air of the rooms in again. */
export function withCircuits(seed) {
  const declaration = withUnits(seed, seed % 2 === 0 ? withRecirculation : undefined), { officeEquipment } = declaration, { chance, between, one } = dice(seed + 9e6)
  const pipes = () => ({ heatedLengthM: between(0, 60), heatedLinearUWattsPerMK: 0.3, unheatedLengthM: between(0, 20), unheatedLinearUWattsPerMK: 0.4 }), flow = () => one([{ flowControl: 'CONSTANT_CONTINUOUS' }, { flowControl: 'CONSTANT_INTERMITTENT' }, { flowControl: 'VARIABLE', residualFlowM3PerHour: 0.2 }])
  const common = chance(0.4), shared = () => [{ id: 'a', ...pipes(), pumpControl: 'CONSTANT_SPEED', pumpPowerW: 50 }], cools = chance(0.7), compressor = { kind: one(['ON_OFF', 'VARIABLE']), emitterTypology: 3 }
  if (compressor.kind === 'VARIABLE') compressor.continuous = { status: 'SOURCE_DEFAULT' }
  const link = common ? { commonPipes: 'a' } : {}, limits = { selector: 'NONE' }
  declaration.building.zones[0].isCooled = cools
  officeEquipment.heating = { kind: 'AIR_TO_WATER_CIRCUITS', restart: one(['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL']), bufferFactor: one([1, 0.6]),
    machine: { identicalMachines: one([1, 2]), idleRatio: { status: 'CERTIFIED', ratio: 0.01 }, compressor, limits, performance: { kind: 'DECLARED_COP', declaredCopPivot: 3.5, absorbedPowerPivotW: 6000, nominalHeatingPowerAt7W: 21000 } },
    ...(cools ? { cooling: { restart: one(['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL']), machine: { ...(seed % 4 === 1 ? { idleRatio: { status: 'CERTIFIED', ratio: 0.03 } } : {}), nominalCoolingPowerW: 18000, performance: { kind: 'DECLARED_EER', declaredEerPivot: 3, absorbedPowerPivotW: 6000 }, compressor, limits } } } : {}),
    ...(common ? { commonPipes: { warm: shared(), ...(cools ? { cold: shared() } : {}) } } : {}),
    emitters: [{ kind: 'FAN_COIL', ceilingBand: 'BELOW_4', fans: { control: one(['BY_HAND', 'NEVER_STOPS', 'STOPS_WITHOUT_NEED']), highSpeedW: 300, middleSpeedW: 150, lowSpeedW: 40, highSpeedM3PerHour: 5000, middleSpeedM3PerHour: 3000, lowSpeedM3PerHour: 1500 },
      heating: { servedAreaRatio: 1, spatialClass: 'B2', temporalControl: spare, ...link, circuit: { ...water, ...flow(), temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 50 }, designDropK: 10, nominalFlowM3PerHour: 2, pumpPowerW: 60, pipes: pipes() } },
      ...(cools ? { cooling: { servedAreaRatio: 1, temporalControl: spare, ...link, circuit: { ...water, residualFlowM3PerHour: 0, ...flow(), temperatureControl: { kind: 'CONSTANT_DEPARTURE', departureC: 7 }, nominalDifferenceK: -5, nominalFlowM3PerHour: 3, pumpPowerW: 60, ...pipes() } } } : {}) }] }
  // Every fourth has a heated floor in the place of the fan coils, and nothing that cools.
  if (seed % 4 === 3) {
    const { heating } = officeEquipment, [{ heating: { circuit, commonPipes } }] = heating.emitters
    declaration.building.zones[0].isCooled = false
    delete heating.cooling
    delete heating.commonPipes?.cold
    heating.machine.compressor = { ...compressor, emitterTypology: 1 }
    heating.emitters = [{ kind: 'HEATED_FLOOR', servedAreaRatio: 1, ceilingBand: 'BELOW_4', temporalControl: spare, backLossFraction: 0.1, ...(commonPipes ? { commonPipes } : {}),
      circuit: { ...circuit, temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 35 }, designDropK: 5 } }]
  }
  waterForUnit(seed, officeEquipment)
  return declaration
}
/** A heat network with radiators, for most also with a coil in the air of the first ventilation unit. */
export function withNetwork(seed) {
  const declaration = randomOffices(seed), { officeEquipment } = declaration, { chance, between, one, whole } = dice(seed + 10e6), { unit } = officeEquipment.ventilation
  const pump = () => ({ pumpControl: one(['CONSTANT_SPEED', 'VARIABLE_CONSTANT_PRESSURE', 'VARIABLE_REDUCED_PRESSURE']), pumpPowerW: whole(20, 90) }), pipes = () => ({ heatedLengthM: between(0, 60), heatedLinearUWattsPerMK: 0.3, unheatedLengthM: between(0, 30), unheatedLinearUWattsPerMK: 0.4 })
  const circuit = () => ({ ...one([{ flowControl: 'CONSTANT_INTERMITTENT', pumpControl: 'CONSTANT_SPEED', pumpPowerW: 50 }, { flowControl: 'VARIABLE', residualFlowM3PerHour: 0.1, ...pump() }]), temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: one([50, 60, 70]) }, designDropK: one([10, 15]), nominalFlowM3PerHour: between(1, 3) })
  delete unit.preheating
  delete unit.frostProtection
  officeEquipment.heatingEmitter = { convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.4 } }
  officeEquipment.heating = { kind: 'HEAT_NETWORK', restart: officeEquipment.heating.restart, bufferFactor: one([1, 0.5]), radiators: { ...circuit(), pipes: pipes() },
    substation: { network: one(['LOW_TEMPERATURE_WATER', 'HIGH_TEMPERATURE_WATER', 'LOW_PRESSURE_STEAM', 'HIGH_PRESSURE_STEAM']), insulationClass: whole(1, 4), count: whole(1, 2), nominalPowerW: one([8000, 60000]), renewableShare: between(0, 1), location: one(['HEATED_VOLUME', 'UNHEATED']) },
    ...(chance(0.5) ? { sharedPipes: { ...pipes(), bufferThermalCoefficient: one([1, 0.7]), ...pump() } } : {}) }
  if (unit !== 'NONE' && chance(0.7)) {
    officeEquipment.heating.airUnit = circuit()
    unit.preheating = { outdoorBelowC: one([12, 15]), supplyC: one([17, 19]) }
  }
  return declaration
}
/** The same radiators on gas or wood boilers in the place of the network, which make the hot water of two in three: with a tank or without. */
export function withBoilers(seed) {
  const declaration = withNetwork(seed), { officeEquipment } = declaration, { substation, ...circuits } = officeEquipment.heating, { chance, between, one, whole } = dice(seed + 21e6)
  void substation
  const wood = seed % 2 === 1, fan = chance(0.5), count = whole(1, 2), nominalPower = one([12000, 60000]), usual = { status: 'SOURCE_DEFAULT', source: 'test' }
  // One in five has efficiencies that are declared without a proof, which the text lowers.
  const declared = seed % 5 === 4 ? Object.fromEntries(['nominalEfficiency', 'intermediateEfficiency'].map((name, k) => [name, { status: 'DECLARED', valuePercentPCS: (wood ? [84, 86] : [88, 97])[k], source: 'test' }])) : {}
  const values = Object.fromEntries(['nominalEfficiency', 'intermediateEfficiency', 'standbyLoss', 'standbyAuxiliary', 'nominalAuxiliary', 'intermediateAuxiliary'].map(name => [name, usual]))
  officeEquipment.heating = { ...circuits, kind: 'BOILER', ...(circuits.airUnit === undefined && chance(0.3) ? { constantWaterC: 75 } : {}),
    boiler: { ...(wood ? { kind: 'WOOD_BOILER', fuel: one(['LOGS', 'PELLETS', 'CHIPS']) } : { kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING' }),
      count, location: one(['HEATED_VOLUME', 'UNHEATED']), nominalPower, intermediatePower: 0.3 * nominalPower, wallLossCategory: fan ? 2 : 1, ...(wood ? { loading: fan ? 'AUTOMATIC_FAN' : 'AUTOMATIC_NATURAL_DRAUGHT' } : {}), ...values, ...declared } }
  if (seed % 3 === 0) return declaration
  const water = { pipes: { lengthM: one(['DEFAULT', 12]), internalDiameterM: 0.014, temperatureC: 50 }, taps: { mixingShares: { ordinary: 0.5, economic: 0.5, timed: 0 }, applianceClass: 'SHOWERS_ONLY' } }
  officeEquipment.hotWater = seed % 3 === 1 ? { kind: 'FROM_THE_BOILER', boilerWaterC: one([55, 70]), ...water }
    : { kind: 'TANK_OF_THE_BOILER', count, volumeL: whole(80, 300), maximumTemperatureC: 90, exchangerHeight: between(0, 0.3), controller: { sensorZone: whole(1, 3), programming: one(['PERMANENT', 'NIGHT_ONLY']), hysteresis: { status: 'SOURCE_DEFAULT_2K' } },
      loss: one([{ status: 'DEFAULT' }, { status: 'CERTIFIED', wattsPerKelvin: 1.8 }]), ...water }
  return declaration
}
/** One machine outdoors or in the rooms that warms a floor and a tank, and cools the floor of two in three. It rests with another power while it cools, which counts closest to official results. */
export function withOneMachine(seed) {
  const declaration = randomOffices(seed), { officeEquipment } = declaration, heating = structuredClone(oneMachine.forOffice), { one, between } = dice(seed + 16e6)
  Object.assign(heating, one([{ location: 'HEATED_VOLUME' }, { location: 'UNHEATED', bufferFactor: between(0.3, 1) }]), { restart: officeEquipment.heating.restart })
  if (seed % 3 === 2) delete heating.cooling
  else heating.cooling.machine.idleRatio = { status: 'CERTIFIED', ratio: 0.03 }
  Object.assign(officeEquipment, { heating, hotWater: structuredClone(oneMachine.hotWater), heatingEmitter: structuredClone(oneMachine.heatedFloor) })
  declaration.building.zones[0].isCooled = heating.cooling !== undefined
  return declaration
}
export const machines = (from, number) => rooms(from, number, withOneMachine)
export const boilers = (from, number) => rooms(from, number, withBoilers)
export const network = (from, number) => rooms(from, number, withNetwork)
/** The same with two sets of fan coils on circuits of their own, and beside them a heated floor and an electric heater. Those with a floor stay as they are. */
export function withParts(seed) {
  const declaration = withCircuits(seed), { heating } = declaration.officeEquipment, [coils] = heating.emitters, { between, chance } = dice(seed + 17e6)
  if (coils.kind !== 'FAN_COIL') return declaration
  const share = between(0.2, 0.8), temporalControl = coils.heating.temporalControl
  const part = (ratio, flow) => { const own = structuredClone(coils); for (const use of ['heating', 'cooling']) if (own[use]) own[use].servedAreaRatio = ratio; for (const speed of ['high', 'middle', 'low']) own.fans[speed + 'SpeedM3PerHour'] *= flow; return own }
  const [first, second] = [part(0.7 * share, 1), part(0.7 * (1 - share), 0.6)]
  second.heating.circuit.temperatureControl.designDepartureC = 45
  if (second.cooling) second.cooling.circuit.temperatureControl.departureC = 9
  // On no common pipes, so that the machines have two networks.
  if (chance(0.5)) delete second.heating.commonPipes
  heating.emitters = [first, second, { kind: 'HEATED_FLOOR', servedAreaRatio: 0.25, ceilingBand: 'BELOW_4', temporalControl, backLossFraction: 0.1, circuit: { ...structuredClone(coils.heating.circuit), temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 35 }, designDropK: 5 } },
    { kind: 'ELECTRIC', servedAreaRatio: 0.05, nominalPowerW: 900, convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: 'TOTAL_SHUTOFF' }]
  return declaration
}
/** The machines of `withParts` also warm a tank. Every third warms radiators and nothing else, in a care home, and another third has water of one temperature. */
export function withTankOfParts(seed) {
  const care = seed % 3 === 0, declaration = care ? randomOffices(seed, one => randomPart(one, 19)) : withParts(seed), { officeEquipment } = declaration, { one, between } = dice(seed + 23e6), { machine: { hotWater } } = oneMachine.forOffice
  if (care) {
    const { heating } = withCircuits(4).officeEquipment, [{ heating: { circuit } }] = heating.emitters
    declaration.building.zones[0].isCooled = false
    officeEquipment.heating = { kind: 'AIR_TO_WATER_CIRCUITS', restart: officeEquipment.heating.restart, bufferFactor: 1, machine: { ...heating.machine, compressor: { kind: 'ON_OFF', emitterTypology: 2 } },
      emitters: [{ kind: 'RADIATORS', servedAreaRatio: 1, convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.4 }, circuit }] }
    delete officeEquipment.heatingEmitter
  }
  const { heating, ventilation: { unit } } = officeEquipment
  Object.assign(heating.machine, { hotWater, identicalMachines: 1 + seed % 2 })
  Object.assign(heating, one([{ location: 'HEATED_VOLUME' }, { location: 'UNHEATED', bufferFactor: between(0.3, 1) }]))
  if (seed % 3 === 1) {
    heating.constantWaterC = 52
    delete heating.airUnit?.warm
    for (const name of ['preheating', 'frostProtection']) delete unit[name]
    if (heating.airUnit && !heating.airUnit.cold) delete heating.airUnit
  }
  officeEquipment.hotWater = structuredClone(oneMachine.hotWater)
  // By day an element warms nearly the whole tank of a care home.
  if (care) {
    officeEquipment.hotWater.controller.programming = 'NIGHT_ONLY'
    officeEquipment.hotWater.element = { nominalPowerW: 2500, zone: 3, sensorZone: 3, relativeHeight: 0, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' }, heatedFraction: 0.99 }
  }
  return declaration
}
export const tanksOfParts = (from, number) => rooms(from, number, withTankOfParts)
const ofRooms = ({ servedAreaRatio, spatialClass, temporalControl }) => ({ servedAreaRatio, ...(spatialClass ? { spatialClass } : {}), temporalControl })
/** Gives the unit of the offices coils for the rooms, an odd number by its temperature, an even one by its flow (types 3 and 4, AMB-658), and their air the place of the fan coils `coils`. */
function blowInPlaceOf({ ceilingBand, heating: warm, cooling: cold }, seed, { heating, ventilation: { unit } }) {
  const { one } = dice(seed + 22e6), follows = seed % 2 ? 'TEMPERATURE' : 'FLOW', blown = degrees => follows === 'FLOW' ? { supplyC: degrees } : {}
  for (const name of ['preheating', 'precooling', 'frostProtection']) delete unit[name]
  Object.assign(unit.recirculation, { follows, coils: { ...(warm ? { heating: blown(one([30, 35])) } : {}), ...(cold ? { cooling: { coilWaterC: 9.5, ...blown(one([14, 16])) } } : {}) } })
  heating.airUnit = { ...(warm ? { warm: warm.circuit } : {}), ...(cold ? { cold: cold.circuit } : {}) }
  return { kind: 'SUPPLIED_AIR', ceilingBand, ...(warm ? { heating: ofRooms(warm) } : {}), ...(cold ? { cooling: ofRooms(cold) } : {}) }
}
/** An air handling unit whose air heats the rooms, and cools them where the machines do. */
export function withSuppliedAir(seed) {
  const declaration = withCircuits(4 * seed), { heating } = declaration.officeEquipment
  heating.emitters = [blowInPlaceOf(heating.emitters[0], seed, declaration.officeEquipment)]
  delete heating.commonPipes
  return declaration
}
/** The same beside other emitters: by turns fan coils, a heated floor and an electric heater; fan coils; an electric heater; fan coils that only cool and a floor, with a unit that only heats; and fan coils that only heat, with a unit that only cools. */
export function withUnitBeside(seed) {
  const declaration = withParts(2 * seed), { officeEquipment } = declaration, { heating } = officeEquipment, [first, second, floor, electric] = heating.emitters, kind = seed % 5
  if (kind === 3) { delete second.cooling; if (first.cooling) delete first.heating }
  if (kind === 4 && first.cooling) { delete second.heating; delete first.cooling }
  const blown = blowInPlaceOf(second, seed, officeEquipment)
  heating.emitters = [[first, blown, floor, electric], [first, blown], [blown, electric], [first, blown, floor], [first, blown]][kind]
  for (const does of ['heating', 'cooling']) {
    const parts = heating.emitters.flatMap(one => one[does] ?? (does === 'heating' && one.servedAreaRatio ? one : [])), all = parts.reduce((sum, { servedAreaRatio }) => sum + servedAreaRatio, 0)
    for (const part of parts) part.servedAreaRatio /= all
  }
  return declaration
}
export const supplied = (from, number) => rooms(from, number, withSuppliedAir)
export const besides = (from, number) => rooms(from, number, withUnitBeside)
/** Two ventilation units for the same rooms, each with pipes of its own from a heat network, boilers or machines that may cool too (AMB-573). Behind machines the second has now and then one of the two coils alone. */
export function withTwoUnits(seed) {
  const declaration = [withNetwork, withBoilers, withCircuits][seed % 3](seed), { officeEquipment } = declaration, { ventilation, heating } = officeEquipment, { one, between, chance } = dice(seed + 23e6), { unit } = ventilation
  if (heating.airUnit === undefined) return withTwoUnits(seed + 999)
  const other = structuredClone(unit), part = between(0.3, 0.9), circuits = structuredClone(heating.airUnit)
  for (const name of ['supply', 'extract']) {
    for (const terminal of other[name].terminals) for (const key of Object.keys(terminal)) if (key.endsWith('Flow') || key.startsWith('flow') || key.startsWith('fresh')) if (typeof terminal[key] === 'number') terminal[key] *= part
    for (const key of Object.keys(other.fans[name])) other.fans[name][key] *= part
  }
  if (other.preheating) Object.assign(other.preheating, { outdoorBelowC: one([11, 16]), supplyC: one([16, 20]) })
  for (const circuit of circuits.warm || circuits.cold ? Object.values(circuits) : [circuits]) Object.assign(circuit, { nominalFlowM3PerHour: between(1, 3), pumpPowerW: between(30, 90) })
  if (circuits.warm && circuits.cold && chance(0.6)) {
    if (chance(0.5)) { delete circuits.warm; delete other.preheating; delete other.frostProtection } else { delete circuits.cold; delete other.precooling }
  }
  ventilation.otherUnits = [other]
  heating.otherAirUnits = [circuits]
  return declaration
}
export const twoUnits = (from, number) => rooms(from, number, withTwoUnits)
/** A ventilation unit with electric coils beside electric heaters, a heat network, boilers or machines that may cool its air too (AMB-660). */
export function withElectricCoils(seed) {
  const declaration = [randomOffices, withNetwork, withBoilers, withCircuits][seed % 4](seed), { ventilation: { unit }, heating } = declaration.officeEquipment, { one, chance } = dice(seed + 24e6)
  if (unit === 'NONE') return withElectricCoils(seed + 1000)
  const warm = chance(0.7), frost = unit.exchanger !== 'NONE' && (!warm || chance(0.5)), cold = heating.airUnit?.cold
  delete unit.preheating
  delete unit.frostProtection
  delete heating.airUnit
  if (cold) heating.airUnit = { cold }
  if (!warm && !frost) return withElectricCoils(seed + 1000)
  if (warm) unit.preheating = { outdoorBelowC: one([12, 15]), supplyC: one([17, 19]), heatedBy: 'ELECTRICITY' }
  if (frost) unit.frostProtection = { staleAirAboveC: one([1, 5]), heatedBy: 'ELECTRICITY' }
  return declaration
}
export const electricCoils = (from, number) => rooms(from, number, withElectricCoils)
/** A ventilation unit with one coil on the water of a heat network, boilers or machines, and one with electricity: against frost in even seeds, and behind the exchanger in odd ones (AMB-660). */
export function withTwoSources(seed) {
  const declaration = [withNetwork, withBoilers, withCircuits][(seed >> 1) % 3](seed), { ventilation: { unit }, heating: { airUnit } } = declaration.officeEquipment, { one } = dice(seed + 25e6)
  if (unit === 'NONE' || unit.exchanger === 'NONE' || airUnit === undefined || ('cold' in airUnit && airUnit.warm === undefined)) return withTwoSources(seed + 1000)
  unit.preheating = { outdoorBelowC: one([12, 15]), supplyC: one([17, 19]), ...(seed % 2 && { heatedBy: 'ELECTRICITY' }) }
  unit.frostProtection = { staleAirAboveC: one([1, 5]), ...(!(seed % 2) && { heatedBy: 'ELECTRICITY' }) }
  return declaration
}
export const twoSources = (from, number) => rooms(from, number, withTwoSources)
/** A humidifier for winter, with steam on electricity or on the water that warms a coil too, or with water that evaporates (AMB-661). */
export function withHumidifier(seed) {
  const kind = seed % 3, declaration = (kind === 1 ? withTwoSources : withElectricCoils)(seed), { unit } = declaration.officeEquipment.ventilation, humidity = dice(seed + 26e6).one([0.005, 0.006, 0.008])
  if (unit.recirculation?.follows !== undefined) return withHumidifier(seed + 999)
  unit.humidifier = kind === 2 ? { by: 'EVAPORATION', humidity } : { by: 'STEAM', humidity, ...(kind === 0 && { heatedBy: 'ELECTRICITY' }) }
  return declaration
}
export const humidified = (from, number) => rooms(from, number, withHumidifier)
/** Ceiling fans in offices or teaching, a canteen or a hall, of one or two types with each of the three controls (§8.32, AMB-659). They have rooms of 12 to 18 m² a fan, and never more than are in use. */
export function withCeilingFans(seed) {
  const declaration = randomOffices(seed, [randomPart, randomPart, randomCanteen, randomHall][seed % 4]), { area } = declaration.building.zones[0].groups[0], { one, chance, between } = dice(seed + 23e6)
  const differences = { stopDropK: one([0, 1]), fullSpeedRiseK: one([1, 2, 3]), startRiseK: one([0, 0.5]) }, proof = () => one(['CERTIFIED', 'JUSTIFIED', 'DECLARED'])
  declaration.officeEquipment.ceilingFans = Array.from({ length: chance(0.4) ? 2 : 1 }, (_, k) => {
    const roomsAreaM2 = between(0.1, 0.34) * area, control = ['MANUAL', 'THERMOSTAT', 'FULLY_AUTOMATIC'][(seed + k) % 3]
    return { id: `fan-${k}`, count: Math.ceil(roomsAreaM2 / between(12, 18)), roomsAreaM2, ceilingHeightM: 2.7, maxFlowM3PerHour: between(5000, 12000), maxPowerW: between(15, 60), flowStatus: proof(), powerStatus: proof(), control,
      ...(control === 'MANUAL' ? {} : { differences }), ...(control === 'FULLY_AUTOMATIC' ? { startsAtC: one([25, 26.5]) } : {}) }
  })
  return declaration
}
export const fanned = (from, number) => rooms(from, number, withCeilingFans)
/** Gives each side of every unit and extraction two or three sets of ducts, by parting its first outlet (AMB-420). One part has the ducts of all, and the others have their own share in the heated volume. */
export function withSetsOfDucts(declaration, seed) {
  const { ventilation: { unit, otherUnits = [], extractOnly } } = declaration.officeEquipment, { one, chance, between } = dice(seed + 27e6)
  for (const side of [...[unit, ...otherUnits].filter(own => own !== 'NONE').flatMap(({ supply, extract }) => [supply, extract]), ...extractOnly]) {
    const [first, ...others] = side.terminals, sets = one([2, 2, 3])
    const part = Object.fromEntries(Object.entries(first).map(([name, value]) => [name, /flow$|^flow|^fresh/i.test(name) && typeof value === 'number' ? value / sets : value]))
    side.terminals = [...Array.from({ length: sets }, (_, k) => ({ ...part, id: `${first.id}-${k}`, ...(k > 0 && { ownDucts: { areaM2: chance(0.3) ? 'DEFAULT' : between(2, 20), shareInHeatedVolume: one([0, 0.4, 0.95]) } }) })), ...others]
  }
  return declaration
}
/** Small offices: electric heaters behind the machines that warm a floor, or radiators and a tank; electric heaters without a tank for the hot water, in a third beside machines that heat and cool the air. */
export function withSmallPlant(seed) {
  const declaration = [withTankOfParts, withCircuits, withUnits][seed % 3]([3 * seed, 4 * seed + 3, seed][seed % 3]), { officeEquipment } = declaration, { one, whole } = dice(seed + 28e6)
  if (seed % 3 < 2) {
    Object.assign(officeEquipment.heating.machine.performance, { absorbedPowerPivotW: 600, nominalHeatingPowerAt7W: 2100 })
    officeEquipment.heating.backup = { nominalPowerW: one([1000, 4000, 20000]) }
  }
  if (seed % 3) officeEquipment.hotWater = { kind: 'ELECTRIC_WITHOUT_TANK', nominalPowerW: whole(1, 4) * one([200, 2000]), pipes: { lengthM: one(['DEFAULT', 12]), internalDiameterM: 0.014, temperatureC: 50 }, taps: { mixingShares: { ordinary: 0.5, economic: 0.5, timed: 0 }, applianceClass: 'SHOWERS_ONLY' } }
  return declaration
}
export const small = (from, number) => rooms(from, number, withSmallPlant)
/** Several sets of ducts in those offices, or in others whose unit blows air of the rooms in again. */
export const ducts = (from, number) => rooms(from, number, seed => withSetsOfDucts(seed % 2 ? withUnits(seed, seed % 4 === 1 ? withRecirculation : undefined) : withSmallPlant(seed), seed))
export const parts = (from, number) => rooms(from, number, withParts)
export const circuits = (from, number) => rooms(from, number, withCircuits)
export const units = (from, number) => rooms(from, number, withUnits)
export const blinds = (from, number) => rooms(from, number, blinded(randomOffices))
export const canteens = (from, number) => rooms(from, number, seed => (seed % 3 === 2 ? blinded(own => randomOffices(own, randomCanteen)) : own => randomOffices(own, randomCanteen))(seed))
export const otherUses = (from, number) => rooms(from, number, seed => randomOffices(seed, randomOther))
export const halls = (from, number) => rooms(from, number, seed => (seed % 3 === 2 ? blinded(own => randomOffices(own, randomHall)) : own => randomOffices(own, randomHall))(seed))
const homes = study => profile => T.withComfortProfile(T.withEnergyProfile(study, profile), profile)
export async function* flats(from = 0, number = 5, more = '') {
  for (const seed of count(from, +number)) {
    const flat = flatsOf(randomEnergy(seed, undefined, more), 1 + seed % 9), [group] = flat.building.zones[0].groups
    group.openingStackHeight = { kind: 'GENERAL' }
    group.surventilationTraversant = seed % 2 === 0
    yield [seed, homes(T.compileDeclaration(flat, await yearsAt(flat)))]
  }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [kind, ...rest] = process.argv.slice(2), from = { rooms, canteens, halls, otherUses, units, circuits, parts, tanks: tanksOfParts, machines, network, blinds, handling, supplied, besides, twoUnits, fanned, small, ducts, flats }[kind] ?? ((...files) => imported(kind, homes, ...files))
  for await (const [name, studyBy] of from(...rest)) for (const profile of ['published', 'closest']) {
    let line
    try { line = await compareCepBuilding(studyBy(profile)) } catch (error) { line = { library: String(error.stack ?? error).slice(0, 300) } }
    console.log(JSON.stringify({ name, profile, ...line }))
  }
}
