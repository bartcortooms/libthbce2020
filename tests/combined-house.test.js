// One invented house that combines the parts of a described house: examples/combined-house.json. The tests of a
// part try it with the simplest partners. This one finds a part that refuses another, or that counts something twice.
//
// To add a part: put it in the JSON, add how to leave it out to `parts`, and record the four results again. A part that
// cannot stand beside another becomes an entry of `variants`, not a second house. A combination that the library refuses
// goes into `refused`, with its reason. When one is accepted at last, its test fails: move it to the house or to `variants`.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  compileShape, declareShape, exampleAirUnit, exampleExtractWater, exampleGasWater, exampleGroundCooling, exampleHouse, exampleShading, exampleSolarWater, HouseInputError, measureJunctions, measureShape, simulate, siteOf, teachingClimate
} from '../dist/index.js'

// Our own figures for this version, from the synthetic climate. They show that something changed and are no proof that the
// method is right. If the house is the same and one of them moves, a calculated result changed: see docs/releases.md.
const recorded = { bbio: 88.66789, dh: 1248.53246, cep: 136.57848, cepNr: 136.57848 }
const tolerance = 1e-5

const text = readFileSync(new URL('../examples/combined-house.json', import.meta.url), 'utf8')
/** The house of the file, with a change. */
const house = (...edits) => {
  const copy = JSON.parse(text)
  for (const edit of edits) edit(copy)
  return copy
}
const climate = teachingClimate(siteOf(house()))
const opening = ({ shape }, id) => shape.levels.flatMap(level => level.openings).find(window => window.id === id)
const side = ({ shape }, id) => shape.sides.find(one => one.id === id)
const hotWater = (target, kind, installed) => {
  target.installation.domesticHotWater = installed
  target.scenario.actualEquipment.domesticHotWater = kind
}
const withoutFans = target => {
  delete target.ceilingFanEnsemble
  target.scenario.actualEquipment.ceilingFans = 'NONE'
}

/**
 * `without` leaves the part out, with what only that part needs. Hot water has to come from somewhere, so its part gives way
 * to an electric tank. `nothing` gives the part a size at which it does nothing, where it has one. `equipment` marks what
 * Bbio does not see. The electric heaters and the extraction are the base of the house and stay.
 */
const parts = [
  { name: 'garage', without: target => { delete target.shape.garage; delete target.envelope.garage; delete target.envelope.junctions.garageEdge } },
  { name: 'overhang', without: target => { delete opening(target, 'living').overhang; opening(target, 'living').typeId = 'clear' },
    nothing: target => { opening(target, 'living').overhang.depthM = 0; opening(target, 'living').typeId = 'clear' } },
  { name: 'fins', without: target => { delete opening(target, 'living-west').fins; opening(target, 'living-west').typeId = 'clear' },
    nothing: target => {
      const window = opening(target, 'living-west')
      window.fins.left.depthM = window.fins.right.depthM = 0
      window.typeId = 'clear'
    } },
  { name: 'pergola', without: target => { delete target.shape.pergolas; opening(target, 'study').typeId = 'clear' },
    nothing: target => { target.shape.pergolas[0].depthM = 0; opening(target, 'study').typeId = 'clear' } },
  // Lower than the middle of every window and wall behind it, an obstacle gives no shade.
  { name: 'obstacle', without: target => { delete side(target, 'south').obstacle }, nothing: target => { side(target, 'south').obstacle.heightM = 0.1 } },
  { name: 'wall types', without: target => { delete target.shape.wallParts; delete side(target, 'west').wallTypeId; delete target.envelope.wallTypes } },
  { name: 'inner walls', without: target => { delete target.shape.innerWalls; delete target.envelope.junctions.innerWall },
    nothing: target => { target.shape.innerWalls = []; delete target.envelope.junctions.innerWall } },
  { name: 'automatic Venetian blind', without: target => {
    const [, upper] = target.shape.levels
    upper.openings = upper.openings.filter(({ id }) => id !== 'landing')
    delete target.envelope.windowTypes.landing
  } },
  { name: 'heat pump water heater', equipment: true,
    without: target => hotWater(target, 'DIRECT_JOULE_STORAGE', exampleHouse('electric').installation.domesticHotWater) },
  { name: 'ceiling fans', equipment: true, without: withoutFans }
]

/** The living-room fan alone, in the form for a single fan. */
const singleFan = target => {
  const { servedRooms, ...fan } = target.ceilingFanEnsemble.day
  delete fan.fanTypeId
  delete target.ceilingFanEnsemble
  target.ceilingFan = { ...fan, servedRoom: servedRooms[0] }
}
/** The fans of the bedrooms start at a temperature of their own. In the file a thermostat starts them. */
const automaticFans = target => {
  Object.assign(target.ceilingFanEnsemble.night, { control: 'FULLY_AUTOMATIC', thresholds: { stopDrop: 1, maximumRise: 3 }, absoluteTriggerC: 25 })
}
const instantWater = target => hotWater(target, 'INSTANTANEOUS_JOULE', { kind: 'INSTANTANEOUS',
  generator: { nominalPowerW: 18000, source: 'Invented: heater without a tank' }, distribution: exampleGasWater().installation.domesticHotWater.distribution })
/** Humidity-controlled extraction with values of its own, in place of the fixed flow. */
const assessedVentilation = target => {
  const { basis, wetRoomInventory, extract: { leakageClass, ducts } } = target.ventilation
  target.ventilation = { kind: 'ASSESSED_HYGRO', type: 'HYGRO_B', basis, wetRoomInventory,
    evaluation: { document: 'Invented evaluation', version: '1', table: '1', page: '1' }, certificationReference: 'Invented certificate',
    extract: { equivalentFlowM3PerHour: 70, peakFlowM3PerHour: 240, overrunFactor: 1.1, leakageClass, ducts },
    inlets: { kind: 'FIXED_EXTERIOR', moduleM3PerHour: 115, reverseFlowFactor: 1 },
    fans: { baseW: 8, peakW: 30, peakHoursPerWeek: 7, reference: 'Invented: fan with timers' } }
  target.scenario.actualEquipment.ventilation = 'HYGRO_SINGLE_FLOW'
}

/** Two extraction systems with the default ducts, in place of the one: the bathroom upstairs has a fan with a humidity switch in its wall. */
const twoExtractions = target => {
  const { basis, wetRoomInventory, inlets, extract, fans, productReference } = target.ventilation
  const ducts = { kind: 'CONVENTIONAL_SINGLE_MOUTH', dwellingShab: 106, heatedVolumeLeakageRatio: { source: 'TABLE61_DEFAULT' } }
  const system = (id, serves, flows, power) => ({ id, kind: 'FIXED_SINGLE_FLOW', serves, productReference,
    extract: { ...extract, ...flows, ducts }, fans: { ...fans, ...power } })
  target.ventilation = { kind: 'SEVERAL_SINGLE_FLOW', basis, wetRoomInventory, inlets, systems: [
    system('ducted', ['KITCHEN', 'SEPARATE_WC', 'SEPARATE_WC', 'OTHER_WET_ROOM'], { baseFlowM3PerHour: 105, peakFlowM3PerHour: 180 }, { baseW: 17, peakW: 40 }),
    system('bathroom', ['BATHROOM_WITHOUT_WC'], { baseFlowM3PerHour: 15, peakFlowM3PerHour: 30 }, { baseW: 2, peakW: 5, peakHoursPerWeek: {
      kind: 'SOURCE_TABLE58_FIXED_SF_PEAK_DURATION', control: 'HUMIDITY_SWITCH', operation: 'INDEPENDENT', scope: 'SINGLE_ACTUAL_EXTRACTION_MOUTH',
      source: 'Invented: fan with a humidity switch' } })
  ] }
}

/** Air that is only blown in, with the default ducts, and outlets in the outside walls. The start gets the density of that air. */
const suppliedAir = target => {
  const { basis, wetRoomInventory } = target.ventilation, source = 'Invented teaching value'
  target.ventilation = { kind: 'FIXED_SUPPLY_FLOW', basis, wetRoomInventory, productReference: source, preheater: 'NONE',
    supply: { baseFlowM3PerHour: 130, peakFlowM3PerHour: 150, overrun: 'UNCERTIFIED', leakageClass: 'A', outsideDuctResistanceM2KPerW: 0.6, reference: source,
      ducts: { kind: 'CONVENTIONAL_SINGLE_MOUTH', dwellingShab: 106, heatedVolumeLeakageRatio: { source: 'TABLE61_DEFAULT' } } },
    ductAmbientReductionFactor: 0.9, ductAmbientReference: source,
    fans: { baseW: 25, peakW: 40, peakHoursPerWeek: 14, reference: source }, outlets: { moduleM3PerHour: 150, reference: source } }
  for (const start of [target.initial.thC, ...target.initial.thDStartupSeeds]) start.previousSupplyDensityKgPerM3 = 1.2
  target.scenario.actualEquipment.ventilation = 'FIXED_SUPPLY_FLOW'
}

/** A sunspace before the kitchen window, on the other side from the overhang and beside neither the garage nor the fins. */
const sunspace = ({ shape, envelope }) => {
  const source = 'Invented teaching value', glass = { uValue: 2.4, solarFactor: 0.6, lightFactor: 0.65, openShare: 0.2 }
  shape.sunspace = { sideId: 'north', startM: 5, widthM: 4, depthM: 2.5, heightM: 2.4, roofPitchDegrees: 8 }
  envelope.sunspace = { walls: glass, roof: glass, stackHeightM: 1.5, floor: { uValue: 0.5, source }, source }
  envelope.junctions.sunspaceEdge = { psiValue: 0.1, sfC: 0, sfE: 0, source }
}

const slatFactors = ['manualVenetianOptics', 'manualVenetianOpticsThC']
/** Another protection in the place of the Venetian blind. */
const withoutSlats = type => { for (const key of [...slatFactors, 'manualVenetianOpticsThD', 'pmStoreIsExterior']) delete type[key] }
/** The Venetian blind with slats at 45° (the fourth position), so that it only goes up and down. */
const fixedSlatAngle = ({ envelope: { windowTypes: { landing } } }) => {
  for (const key of slatFactors) {
    const { heights, contourIntegration, source } = landing[key], half = heights[3]
    landing[key] = { kind: 'ASSEMBLED_BAY', contourIntegration, source, basis: 'Slats at 45°', coefficients: { direct: heights.map(() => ({ solar: half.directSolar, light: half.directLight })),
      diffuseSolar: half.diffuseSolar, reflectedSolar: half.reflectedSolar, diffuseLight: half.diffuseLight, reflectedLight: half.reflectedLight } }
  }
}
/** The same blind worked by hand. */
const slatsByHand = target => {
  fixedSlatAngle(target)
  const { landing } = target.envelope.windowTypes
  for (const key of ['gpmClockType', 'gpmAutoController']) delete landing[key]
  landing.gpmControl = 'manual'
}
/** Inside the room, where the wind does not matter. */
const blindInside = ({ envelope: { windowTypes: { landing } } }) => {
  landing.pmStoreIsExterior = false
  delete landing.gpmAutoController.vventlimAutoMs
}

/** A shutter with an automatic control on every window. The settings are invented: the method has none (Table 33). */
const automaticShutters = ({ envelope }) => {
  const { pmType, pmAirPassageClass, uValueWithPM, protectedAssembledSolarFactors, protectedLightTransmission } = exampleShading().envelope.windowTypes.clear
  for (const type of Object.values(envelope.windowTypes)) {
    withoutSlats(type)
    Object.assign(type, { pmType, pmAirPassageClass, uValueWithPM, protectedAssembledSolarFactors, protectedLightTransmission,
      gpmControl: 'auto', gpmClockType: 1, pmDetecPres: false, gpmAutoController: { eclimAutoLux: 32000, tophLimHighC: 25, tophLimLowC: 24 } })
  }
}
/** A roller blind outside every window, worked by hand without a motor. */
const manualBlinds = found => {
  automaticShutters(found)
  for (const type of Object.values(found.envelope.windowTypes)) {
    for (const key of ['gpmClockType', 'pmDetecPres', 'gpmAutoController', 'gpmDaySchedule']) delete type[key]
    Object.assign(type, { pmType: 'store_enroulable', pmStoreIsExterior: true, gpmControl: 'manual', pmMotorized: false })
  }
}

/** The water heater in the garage, with 2 m of pipe up to the rooms. */
const tankInGarage = target => {
  const { domesticHotWater } = target.installation
  domesticHotWater.location = 'GARAGE'
  domesticHotWater.secondary.outsidePipe = { length: 2 }
}
/** Heaters that go down when nobody is in the room. */
const followPresence = target => { target.installation.emitter.presenceDetection = 'ROOM_BY_ROOM' }
/** One air-to-air heat pump in the living room and electric heaters in the other rooms. */
const airUnit = target => {
  const { installation: { kind, heatPump, emitter, rooms, electricHeaters }, scenario } = exampleAirUnit()
  const { domesticHotWater } = target.installation
  target.installation = { ...exampleAirUnit().installation, kind, heatPump, emitter, electricHeaters, domesticHotWater, rooms: { ...rooms, floors: [
    { level: 'GROUND', partAM2: 40, partBM2: 14, bathroomsM2: 0, outOfReachM2: 0 }, { level: 'UPPER', partAM2: 0, partBM2: 46, bathroomsM2: 6, outOfReachM2: 0 }] } }
  target.scenario.actualEquipment.heating = scenario.actualEquipment.heating
}
/** A unit in every main room, and a heater in the bathroom only. */
const unitsInEveryRoom = target => {
  airUnit(target)
  const { installation } = target
  installation.rooms = { source: installation.rooms.source, floors: [{ level: 'GROUND', unitsM2: [40, 14], bathroomsM2: 0 }, { level: 'UPPER', unitsM2: [16, 15, 15], bathroomsM2: 6 }] }
  installation.electricHeaters = { bathrooms: installation.electricHeaters.bathrooms }
}
/** The same units cool too. */
const coolingUnits = target => {
  unitsInEveryRoom(target)
  target.installation.heatPump.cooling = exampleHouse('air-air').installation.heatPump.cooling
  target.scenario.actualEquipment.cooling = 'REVERSIBLE_AIR_TO_AIR_HP_COOLING'
}

/** The heat pump water heater takes the extracted air in place of outdoor air. Of two systems, that of the ground floor. */
const extractWater = target => {
  hotWater(target, 'HEAT_PUMP_STORAGE', exampleExtractWater().installation.domesticHotWater)
  if (target.ventilation.kind === 'SEVERAL_SINGLE_FLOW') target.installation.domesticHotWater.generator.extractedAir.system = target.ventilation.systems[0].id
}

/** Solar collectors with their own tank, in place of the heat pump water heater. */
const solarWater = target => { hotWater(target, exampleSolarWater().scenario.actualEquipment.domesticHotWater, exampleSolarWater().installation.domesticHotWater) }

const cloth = { solarTransmission: 0.15, lightTransmission: 0.15, openness: 0.05, source: 'Invented teaching value' }
/** Over the window with fins, over two windows of the upper floor together, and over the study. */
const threePergolas = target => {
  const common = { level: 0, startM: 0, widthM: 4.5, depthM: 3, heightM: 2.4 }
  target.shape.pergolas.push({ ...common, id: 'west', sideId: 'west', cover: { kind: 'PLANTS', counts: 'ALWAYS_IN_LEAF', ...cloth } },
    { ...common, id: 'balcony', sideId: 'south', level: 1, widthM: 10, depthM: 1.2, cover: { kind: 'SHEET', ...cloth } })
  for (const id of ['living-west', 'bedroom-1', 'bedroom-2']) opening(target, id).typeId = 'under-overhang'
}
/** Slats before the bedroom window that looks over the garage. */
const slats = target => { Object.assign(opening(target, 'bedroom-3'), { typeId: 'under-overhang', fixedSlats: { kind: 'TYPICAL' } }) }
/** A ground-source heat pump whose water also cools the heated floor. No ceiling fan may stand beside a heated floor. */
const groundCooling = target => {
  const { installation, initial, scenario: { actualEquipment: { heating, domesticHotWater } } } = exampleGroundCooling()
  withoutFans(target)
  target.installation = { ...installation, floorEmitter: { ...installation.floorEmitter, storeyPlacement: 'GROUND_SLAB_ONLY' } }
  Object.assign(target.scenario.actualEquipment, { heating, domesticHotWater })
  Object.assign(target.initial, initial)
  // The pipes are in the slab.
  delete target.envelope.slab.physicalElection
}
/** Heated floors upstairs on the same circuit: 52 of the 106 m² are over heated rooms. */
const floorsUpstairs = target => {
  const { floorEmitter } = target.installation
  delete floorEmitter.storeyPlacement
  floorEmitter.otherFloors = [{ servedAreaRatio: 52 / 106, backLoss: { boundary: 'HEATED_ADJACENT' } }]
}
/** Radiators upstairs in place of those floors, on a circuit of their own. Such a floor is not cooled. */
const radiatorsUpstairs = target => {
  const { installation } = target, { floorEmitter, hydraulic, generationControl, hp } = installation, temporalControl = { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }
  delete floorEmitter.storeyPlacement
  delete hp.groundCooling
  floorEmitter.radiators = { servedAreaRatio: 52 / 106, spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl }
  hydraulic.radiators = { flowControl: 'CONSTANT_INTERMITTENT', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 45 }, nominalEmitterDropK: 7, nominalFlowM3PerHour: 0.4,
    pumpControl: 'CONSTANT_SPEED', groupPumpPowerW: 20, network: { kind: 'WHOLE_RADIATOR_NETWORK', heatedLengthM: 30, heatedLinearUWattsPerMK: 0.2, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0, declarationReference: 'Invented teaching value' } }
  generationControl.distributionMaximumC = 41.5
}
/** A buffer tank between the ground-source heat pump and the floors. The cold from the ground goes past it. */
const bufferTank = ({ installation }) => {
  installation.bufferTank = { volume: 200, setpointC: 40, maximumTemperature: 368.15, standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK', source: 'Invented teaching value', basis: 'REFERENCE_EQUIPMENT',
    controller: { baseSensorZone: 2, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } } }
}
/** The east bedroom is open up to the slopes, with a roof window to the north. The other rooms keep their attic. A variant: these bedrooms are under an attic. */
const openBedroom = ({ shape, envelope }) => {
  const source = 'Invented teaching value', { junctions, windowTypes } = envelope, { clear } = windowTypes
  shape.roof.openSlopes = { outline: [[7.2, 0], [10.7, 0], [10.7, 6.7], [7.2, 6.7]].map(([xM, yM]) => ({ xM, yM })), ridgeAlong: 'x',
    windows: [{ id: 'skylight', sideId: 'north', typeId: 'roof', startM: 1, upM: 1.5, widthM: 0.8, heightM: 1 }] }
  windowTypes.roof = { ...clear, inSlope: { uHorizontal: 1.6 * clear.uValue, uHorizontalWithPM: 1.6 * clear.uValue } }
  envelope.roof = { construction: 'ORDINARY_DECLARED_ASSEMBLED', uValue: 0.16, colorClass: 'MOYEN', source }
  envelope.atticWall = { uValue: 0.2, source }
  Object.assign(junctions, Object.fromEntries(['ridge', 'atticWallTop', 'atticWallFoot'].map(name => [name, { psiValue: 0.05, sfC: 0.002, sfE: 0.002, source }])))
}
/** A floor over a ventilated crawl space in the place of the slab. */
const crawlSpace = ({ envelope }) => {
  const { slab: { wallThickness, soilConductivity } } = envelope
  delete envelope.slab
  envelope.crawlSpace = { floor: { uValue: 0.25, intermediateLinearBridges: [], intermediatePointBridges: [] }, wallThickness, soilConductivity, groundInsulationResistance: 0,
    aboveGroundHeight: 0.6, aboveGroundWallUValue: 2.5, depth: 0.2, ventilationOpeningArea: 0.08, wind: { kind: 'CONVENTIONAL_NO_MEASUREMENT' }, windProtection: 'AVERAGE',
    source: 'Invented teaching value' }
}

const variants = [
  { name: 'a floor over a crawl space', edits: [crawlSpace] },
  { name: 'a floor over a crawl space, with a sunspace and an air unit', edits: [crawlSpace, sunspace, airUnit] },
  { name: 'a floor over a crawl space, heated and cooled with the ground', edits: [groundCooling, crawlSpace] },
  { name: 'a floor heated and cooled with the ground', edits: [groundCooling] },
  { name: 'floors on both storeys, heated and cooled with the ground', edits: [groundCooling, floorsUpstairs] },
  { name: 'a floor downstairs and radiators upstairs, heated with the ground', edits: [groundCooling, radiatorsUpstairs] },
  { name: 'floors on both storeys with a buffer tank, heated and cooled with the ground', edits: [groundCooling, floorsUpstairs, bufferTank] },
  { name: 'a floor heated and cooled with the ground, behind a sunspace', edits: [sunspace, groundCooling] },
  { name: 'a bedroom that is open up to the slopes', edits: [openBedroom] },
  { name: 'a bedroom that is open up to the slopes, with a sunspace below and automatic shutters', edits: [sunspace, openBedroom, automaticShutters] },
  { name: 'automatic shutters on every window', edits: [automaticShutters] },
  { name: 'roller blinds worked by hand on every window', edits: [manualBlinds] },
  { name: 'roller blinds worked by hand, also behind a sunspace', edits: [sunspace, manualBlinds] },
  { name: 'automatic shutters, also behind a sunspace', edits: [sunspace, automaticShutters] },
  { name: 'automatic shutters with an air unit and electric heaters', edits: [airUnit, automaticShutters] },
  { name: 'an air unit in every main room and a heater in the bathroom', edits: [unitsInEveryRoom] },
  { name: 'air units that also cool every main room, with a water heater on extracted air', edits: [coolingUnits, extractWater] },
  { name: 'automatic shutters with a solar water heater', edits: [solarWater, automaticShutters] },
  { name: 'a solar water heater', edits: [solarWater] },
  { name: 'a water heater on the extracted air', edits: [extractWater] },
  { name: 'a water heater on the extracted air of one of two systems, with an air unit and electric heaters', edits: [twoExtractions, airUnit, extractWater] },
  { name: 'a water heater on the air of humidity-controlled ventilation', edits: [assessedVentilation, extractWater] },
  { name: 'heaters that follow the presence of people', edits: [followPresence] },
  { name: 'the water heater in the garage', edits: [tankInGarage] },
  { name: 'an air unit with electric heaters, and the water heater in the garage', edits: [airUnit, tankInGarage] },
  { name: 'three pergolas, one of them before a window with fins', edits: [threePergolas] },
  { name: 'fixed slats', edits: [slats] },
  { name: 'an automatic Venetian blind with slats at 45°', edits: [fixedSlatAngle] },
  { name: 'a Venetian blind worked by hand', edits: [slatsByHand] },
  { name: 'an automatic Venetian blind inside', edits: [blindInside] },
  { name: 'a sunspace', edits: [sunspace] },
  { name: 'one fan in the living room, declared alone', edits: [singleFan] },
  { name: 'fans of the bedrooms with an automatic control', edits: [automaticFans] },
  { name: 'hot water without a tank', edits: [instantWater] },
  { name: 'humidity-controlled ventilation with its own assessed values', edits: [assessedVentilation] },
  { name: 'two extraction systems', edits: [twoExtractions] },
  { name: 'ventilation that only blows air in', edits: [suppliedAir] },
  { name: 'blown-in air, a sunspace and an air unit with electric heaters', edits: [suppliedAir, sunspace, airUnit] }
]

const refused = [
  { name: 'soil against the walls of a house over a crawl space', edit: target => { crawlSpace(target); target.shape.earth = { floorThicknessM: 0.4, sides: [{ sideId: 'north', heightM: 1 }] } },
    path: 'shape.earth', reason: 'not over a crawl space' },
  { name: 'a slab and a crawl space', edit: target => { const { slab } = target.envelope; crawlSpace(target); target.envelope.slab = slab },
    path: 'envelope.crawlSpace', reason: 'not both' },
  { name: 'automatic shutters without the light limit of their control',
    edit: target => { automaticShutters(target); target.envelope.windowTypes.clear.gpmAutoController = { tophLimHighC: 25, tophLimLowC: 24 } },
    path: 'envelope.windowTypes.clear.gpmAutoController.eclimAutoLux', reason: 'no conventional value (Table 33)' },
  { name: 'an automatic Venetian blind outside without the wind limit of its control', edit: target => { delete target.envelope.windowTypes.landing.gpmAutoController.vventlimAutoMs },
    path: 'envelope.windowTypes.landing.gpmAutoController.vventlimAutoMs', reason: 'no conventional value (Table 33)' },
  { name: 'temperature limits on a Venetian blind', edit: target => { target.envelope.windowTypes.landing.gpmAutoController.tophLimHighC = 26 },
    path: 'envelope.windowTypes.landing.gpmAutoController', reason: 'does not use them' },
  { name: 'slats that follow the sun on a blind worked by hand', edit: target => { const factors = target.envelope.windowTypes.landing.manualVenetianOptics; slatsByHand(target); target.envelope.windowTypes.landing.manualVenetianOptics = factors },
    path: 'envelope.windowTypes.landing', reason: 'belong to an automatic control' },
  { name: 'a Venetian blind beside a fin', edit: target => { opening(target, 'landing').fins = { left: { depthM: 0.5, besideM: 0.1 } }; target.envelope.windowTypes.landing.besideCorner = target.envelope.windowTypes['beside-fins'].besideCorner },
    path: 'envelope.windowTypes.landing.pmType', reason: 'beside a fin' },
  { name: 'a pergola over the sunspace', edit: target => { sunspace(target); target.shape.pergolas[0].sideId = 'north' },
    path: 'shape.pergolas', reason: 'stands over the sunspace' },
  { name: 'fans in bedrooms of more than 40 % of the house', edit: target => { target.ceilingFanEnsemble.night.servedRooms[0].area = 22; target.ceilingFanEnsemble.night.count = 4 },
    path: 'ceilingFanEnsemble.night', reason: 'p. 997' },
  { name: 'a thermostat of the fans without its settings', edit: target => { delete target.ceilingFanEnsemble.night.thresholds },
    path: 'ceilingFanEnsemble.night.thresholds', reason: 'no conventional values' },
  { name: 'a humidity-controlled system beside another extraction system',
    edit: target => { twoExtractions(target); target.ventilation.systems[0].kind = 'ASSESSED_HYGRO' },
    path: 'ventilation.systems[0].kind', reason: 'cannot stand beside another' },
  { name: 'a water heater on extracted air where air is only blown in', edit: target => { suppliedAir(target); extractWater(target) },
    path: 'installation.domesticHotWater.generator.upstreamSource', reason: 'has no extracted air' },
  { name: 'blown-in air that is preheated', edit: target => { suppliedAir(target); target.ventilation.preheater = { powerW: 1000 } },
    path: 'ventilation.preheater', reason: 'no preheating' },
  { name: 'soil against the wall behind the sunspace', edit: target => { sunspace(target); target.shape.earth = { floorThicknessM: 0.4, sides: [{ sideId: 'north', heightM: 1 }] } },
    path: 'shape.sunspace.sideId', reason: 'has soil against it' },
  { name: 'rooms that are open up to the slopes on one side of the ridge only', edit: target => { openBedroom(target); target.shape.roof.openSlopes.outline[2].yM = target.shape.roof.openSlopes.outline[3].yM = 3.35 },
    path: 'shape.roof.openSlopes.outline', reason: 'from the outer face of one eaves wall to that of the other' },
  { name: 'a garage as high as the upper floor', edit: target => { target.shape.garage.heightM = 4 },
    path: 'shape.garage.heightM', reason: 'rises along the upper floor' }
]

/** Compiled, and accepted for each of the three yearly calculations. */
function valid(target) {
  const study = compileShape(target, climate)
  for (const [mode, { status, issues }] of Object.entries(study.preflight)) expect(status, mode + ' ' + JSON.stringify(issues)).toBe('ready')
  return study
}
const worst = values => values.reduce((most, value) => Math.max(most, Math.abs(value)), 0)
/** Signed sum of the lines of each hour. */
function closure(ledger, signs) {
  const hours = Array(8760).fill(0)
  for (const { hour, kind, quantity } of ledger) hours[hour] += signs[kind] * quantity
  return worst(hours)
}
// Every hour of the house is calculated once for the tests of a process. Each test can also run alone.
let year
const whole = () => year ??= simulate(valid(house()), { hours: 'all', ledger: true })

describe('the house with every part', () => {
  it('has two storeys, five main rooms and each part', () => {
    const { shape } = house(), { garage, habitableM2, typedWalls, innerWallsM } = measureShape(shape)
    expect(shape.levels.map(({ mainRooms }) => mainRooms)).toEqual([2, 3])
    expect(habitableM2).toBe(106)
    expect(garage.wallM2).toBeCloseTo(6 * 2.4, 10)
    expect(new Set(typedWalls.map(({ wallTypeId }) => wallTypeId))).toEqual(new Set([undefined, 'extension', 'renovated']))
    expect(innerWallsM).toBe(5)
  })

  it.each(parts)('can leave out: $name', ({ without }) => {
    const target = house(without)
    expect(target).not.toEqual(house())
    valid(target)
  })

  it('can leave out every part together', () => { valid(house(...parts.map(({ without }) => without))) })

  // Equal declarations give equal results, so no year has to run.
  it.each(parts.filter(({ nothing }) => nothing))('is the same house with nothing of: $name', ({ without, nothing }) => {
    const absent = declareShape(house(without), climate)
    expect(declareShape(house(nothing), climate)).toEqual(absent)
    expect(declareShape(house(), climate)).not.toEqual(absent)
  })

  it.each(variants)('has a variant: $name', ({ edits }) => { valid(house(...edits)) })

  it('has the same junctions without a year as in the calculation, also towards an attic', () => {
    for (const edits of [[], [sunspace, openBedroom]]) {
      const target = house(...edits), { linearThermalBridges } = declareShape(target, climate).building.envelope
      const lost = measureJunctions(target).reduce((sum, { lengthM, psiValue, b }) => sum + lengthM * psiValue * b, 0)
      expect(lost).toBeCloseTo(linearThermalBridges.reduce((sum, { length, psiValue, bFactor }) => sum + length * psiValue * bFactor, 0), 9)
    }
  })

  it.each(refused)('does not take yet: $name', ({ edit, path, reason }) => {
    let error
    try { compileShape(house(edit), climate) } catch (caught) { error = caught }
    expect(error).toBeInstanceOf(HouseInputError)
    expect(error.issues).toContainEqual(expect.objectContaining({ path, message: expect.stringContaining(reason) }))
  })

  it('keeps its four results, closes its balances every hour and adds up its electricity', async () => {
    const report = await whole(), { hours, finalEnergy: { detail: energy } } = report
    // Soft: a changed figure does not hide whether the balances still close.
    for (const [key, value] of Object.entries(recorded)) expect.soft(Math.abs(report[key].value / value - 1), key + ' is ' + report[key].value).toBeLessThan(tolerance)

    // Heat in W: the year of Bbio, then the year of DH.
    expect.soft(closure(hours.ledger, { gain: 1, 'need-heating': 1, 'need-cooling': -1, loss: -1, storage: -1, residual: 0, lighting: 0 })).toBeLessThan(1e-6)
    expect.soft(closure(hours.comfortLedger, { gain: 1, loss: -1, storage: -1, residual: 0 })).toBeLessThan(1e-6)
    // Air in kg/s.
    expect(hours.comfort).toHaveLength(8760)
    expect.soft(worst(hours.comfort.map(({ pressureResidualKgPerS }) => pressureResidualKgPerS))).toBeLessThan(1e-9)
    // Hot water in Wh: what goes into the tank, comes out, leaks and stays. Then the draws, with what the hour before left.
    expect(hours.energy).toHaveLength(8760)
    expect.soft(worst(hours.energy.map(({ storage: tank }) => tank.suppliedChargeWh - tank.deliveredDrawWh - tank.signedStandingLossWh -
      tank.capSinkWh - tank.storedEnergyChangeWh))).toBeLessThan(1e-6)
    expect.soft(worst(hours.energy.map(({ services: { ecs }, ecsWaterWh, ecsPipeLossWh, storage }, i) => Math.max(
      Math.abs(ecsWaterWh + ecsPipeLossWh + (hours.energy[i - 1]?.services.ecs.remainingWh ?? 0) - ecs.suppliedWh - ecs.remainingWh),
      Math.abs(ecs.suppliedWh - storage.deliveredDrawWh))))).toBeLessThan(1e-6)

    // Electricity by use, from the hours and from the year.
    const { consumed } = energy.annual.electricity, total = Object.values(consumed).reduce((sum, wh) => sum + wh, 0)
    for (const [use, wh] of Object.entries(consumed)) {
      expect.soft(hours.energy.reduce((sum, { electricityWh }) => sum + electricityWh[use], 0), use).toBeCloseTo(wh, 3)
    }
    expect.soft(total / 1000).toBeCloseTo(energy.electricityKWh, 6)
    expect.soft(energy.electricityKWh).toBeCloseTo(report.finalEnergy.value, 6)
    for (const use of ['heating', 'ecs', 'lighting', 'ventilationAuxiliary']) expect.soft(consumed[use], use).toBeGreaterThan(0)
  }, 120000)

  it('has its results with blown-in air too, and the balance of the air closes in every hour', async () => {
    const { bbio, dh, cep, supply, extractions, hours } = await simulate(valid(house(suppliedAir)), { hours: 'all' })
    expect(bbio.value).toBe((await whole()).bbio.value)
    expect([dh.status, cep.status, extractions]).toEqual(['computed', 'computed', undefined])
    // (150 × 14 + 130 × 154) / 168 × 1.3
    expect(supply.ventsM3PerHour).toBeCloseTo(171.1666666667, 8)
    expect(hours.comfort).toHaveLength(8760)
    expect(worst(hours.comfort.map(({ pressureResidualKgPerS }) => pressureResidualKgPerS))).toBeLessThan(1e-9)
  }, 120000)

  it('keeps its Bbio with other equipment, and has a lower DH with the fans than without', async () => {
    const report = await whole(), equipment = parts.filter(part => part.equipment).map(({ without }) => without)
    const bare = await simulate(valid(house(...equipment)), { indicators: ['bbio'] })
    expect(bare.bbio.value).toBe(report.bbio.value)
    const still = await simulate(valid(house(withoutFans)), { indicators: ['dh'] })
    expect(report.dh.value).toBeLessThan(still.dh.value)
  }, 120000)
})
