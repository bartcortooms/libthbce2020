import type { Declaration, House } from './house.js'
import type { CompactSlab } from './method/authoring/compact-ground-floor.js'
import type { AirWaterHeatingProduct } from './pump.js'
import type { Shell } from './shell.js'

/** Every example house stands on a slab. */
type OnSlab<T extends { envelope: object }> = T & { envelope: { slab: Declaration<CompactSlab> } }
type Electric = OnSlab<Extract<House, { installation: { kind: 'DIRECT_JOULE' } }>>
type AirAir = OnSlab<Extract<House, { installation: { kind: 'AIR_TO_AIR_HEAT_PUMP' } }>>
type AirWater = OnSlab<Extract<House, { installation: { kind: 'SHARED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK' } }>>
type Gas = OnSlab<Extract<House, { installation: { gasHeatingInstallation: unknown } }>>
type Pellet = OnSlab<Extract<House, { installation: { pelletHeatingInstallation: unknown } }>>
type Equipment = Extract<House['scenario'], { kind: 'REFERENCE_EQUIPMENT' }>['actualEquipment']
type Construction = Pick<House, 'id' | 'permitDepositDate' | 'site' | 'geometry' | 'inertia' |
  'openingStackHeight' | 'q4PaSurf' | 'noiseZone' | 'windExposure' | 'bbioHumidity' |
  'seasonalNetworkConnections' | 'envelope' | 'limits'>

const lesson = (choice: string) => 'Synthetic classroom house — ' + choice
const basis = 'REFERENCE_EQUIPMENT'
const livingArea = 76

/** Independent example inputs, never used to complete another house. */
function building(id: string) {
  return {
    id,
    permitDepositDate: '2026-09-10',
    site: {
      climateZone: 'H2b', altitude: 120, latitude: 47.2, longitude: 2.6,
      timeZone: 1, department: '18', postalCode: '18000'
    },
    geometry: {
      basis: 'REFERENCE_HOUSE', source: lesson('single level, 80 m² inside the walls, 76 m² useful'),
      storeys: 1, widthM: 10, depthM: 8, heightM: 2.5, shabM2: livingArea,
      floorAboveGroundM: 0, mainRooms: 4,
      pressureHeightBand: { band: 'BELOW_15_M', source: lesson('mean wind pressure height of 2 m') }
    },
    limits: { maxima: {
      applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
      noiseBasis: 'CHAPTER_V_ESTABLISHED', constraint: { basis: 'CHAPTER_V_ESTABLISHED', category: 1 },
      finishedAtticFloorAreaBelow1p8: 0,
      ceilingHeight: { basis: 'UNIFORM_HABITABLE_CEILING_HEIGHT', meters: 2.5, source: lesson('uniform ceiling') }
    } },
    noiseZone: 'BR1', windExposure: 'average', openingStackHeight: { kind: 'GENERAL' }, q4PaSurf: 0.5,
    bbioHumidity: { kgPerKg: 0.006, source: lesson('6 g water per kg dry air at the end of hour zero') },
    seasonalNetworkConnections: { kind: 'UNIFORM', connection: 'ISOLATABLE',
      source: lesson('all generators, including hot water, can be isolated') },
    inertia: {
      daily: { inertiaClass: 3 }, sequential: { type: 1 }, annual: { type: 1 },
      sequentialExchangeAreaRatio: 2.5, annualExchangeAreaRatio: 2.5
    },
    envelope: {
      externalShading: { kind: 'NO_EXTERNAL_MASKS', source: lesson('unobstructed surroundings') },
      wall: { uValue: 0.23, colorClass: 'MOYEN', source: lesson('insulated exterior masonry') },
      roofBoundary: { kind: 'EXTERIOR_FLAT_ROOF' },
      roof: { construction: 'ORDINARY_DECLARED_ASSEMBLED', uValue: 0.16, colorClass: 'CLAIR',
        source: lesson('light flat roof with upward film resistances included') },
      slab: {
        wallThickness: 0.35, soilConductivity: 2, effectiveFloorResistance: 3.2,
        insulation: { kind: 'CONTINUOUS' }, source: lesson('insulated slab on soil'),
        physicalElection: { kind: 'ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB',
          source: lesson('no heating circuit in the slab') }
      },
      windowTypes: {
        clear: {
          basis, source: lesson('sliding windows without shutters, installed seasonal solar and light data'),
          uValue: 1.35, hasSecondPM: false,
          assembledSolarFactors: { c: { sw1: 0.45, sw2: 0.09, sw3: 0 }, e: { sw1: 0.4, sw2: 0.08, sw3: 0 } },
          bareLight: { kind: 'declared-integrated', tliSp: 0.62, tlidSp: 0.08 },
          revealNearMask: { kind: 'none' }, aouvMaxFraction: 0.4, openingType: 'coulissant'
        }
      },
      windows: [
        { facade: 'SOUTH', typeId: 'clear', areaM2: 6 },
        { facade: 'WEST', typeId: 'clear', areaM2: 2.5 },
        { facade: 'EAST', typeId: 'clear', areaM2: 2.5 },
        { facade: 'NORTH', typeId: 'clear', areaM2: 2 }
      ],
      bridges: [
        { lengthM: 36, psiValue: 0.18, sfC: 0.005, sfE: 0.005, source: lesson('roof perimeter') },
        { lengthM: 36, psiValue: 0.12, sfC: 0.003, sfE: 0.003, source: lesson('slab perimeter') },
        { lengthM: 10, psiValue: 0.08, sfC: 0.002, sfE: 0.002, source: lesson('four vertical corners') }
      ]
    }
  } satisfies Construction
}

/** The classroom envelope studied before any equipment is selected. */
export function exampleShell(): Shell {
  const { id, site, geometry, inertia, noiseZone, windExposure, openingStackHeight, q4PaSurf, envelope } = building('lesson-shell')
  return {
    id, site, geometry, inertia: { daily: inertia.daily }, noiseZone, windExposure, openingStackHeight, q4PaSurf, envelope,
    isCooled: false,
    bbioInitial: { massC: 18, humidityKgPerKg: 0.006, source: lesson('initial mass at 18 °C and air at 6 g/kg') },
    wetRooms: { ...wetRoomCounts(), source: lesson('one bathroom and one separate WC') }
  }
}

function inventory(id: string, heating: Equipment['heating'], hotWater: Equipment['domesticHotWater'],
  ventilation: Equipment['ventilation'], cooling: Equipment['cooling']): House['scenario'] {
  return {
    kind: 'REFERENCE_EQUIPMENT', id: id + '-system', deviations: [],
    actualEquipment: { heating, domesticHotWater: hotWater, cooling, ventilation, ceilingFans: 'NONE' }
  }
}

function startup(): Pick<Electric['initial'], 'hourZeroConvention' | 'bayOpeningRatio' | 'thC' |
    'thDStartupSeeds' | 'bbioMassC' | 'heatingScenarioTail'> {
  return {
    hourZeroConvention: { kind: 'EMPTY_SHUTTER_HISTORY_HEATING_AUTHORIZED',
      source: lesson('start in winter with no shutter history') },
    bayOpeningRatio: 0,
    thC: { airC: 19, resolutionC: 19, massC: 18, operativeC: 19, humidityKgPerKg: 0.006,
      origin: lesson('19 °C indoors and 18 °C in the mass, with windows closed at the initial instant') },
    thDStartupSeeds: [
      { airC: 15, resolutionC: 15, massC: 15, humidityKgPerKg: 0.006 },
      { airC: 25, resolutionC: 25, massC: 25, humidityKgPerKg: 0.006 }
    ],
    bbioMassC: 18,
    heatingScenarioTail: { selectors: [0, 0, 0, 0, 0, 1], source: lesson('six declared lookahead slots after year end') }
  }
}

function wetRoomCounts() {
  return { numberOfBathroomsWithWc: 0, numberOfBathroomsWithoutWc: 1, numberOfOtherWetRooms: 0, numberOfSeparateWcs: 1 }
}

function wetRooms() {
  return { numberOfMainRooms: 4, ...wetRoomCounts() }
}

function singleFlow(): Extract<Electric['ventilation'], { kind: 'FIXED_SINGLE_FLOW' }> {
  return {
    kind: 'FIXED_SINGLE_FLOW', basis, wetRoomInventory: wetRooms(), productReference: lesson('fixed exhaust unit'),
    extract: {
      baseFlowM3PerHour: 90, peakFlowM3PerHour: 90, overrun: 'UNCERTIFIED', leakageClass: 'A',
      ducts: { kind: 'DECLARED', area: 10, heatedVolumeLeakageFraction: 0.25, airtightnessTestAtReception: 'PERFORMED' },
      flowReference: lesson('fixed exhaust rate and tested extraction duct')
    },
    fans: { baseW: 18, peakW: 42, peakHoursPerWeek: 14, reference: lesson('two speeds and daily two-hour peak') },
    inlets: { kind: 'FIXED_EXTERIOR', moduleM3PerHour: 120, reverseFlowFactor: 0.25,
      reference: lesson('outdoor wall inlets, combined rating') }
  }
}

function controls(): Pick<Electric['installation'], 'heatingProgramming' | 'ecsEmitter'> {
  return {
    heatingProgramming: { kind: 'CLOCK_WITH_ROOM_CONTROL', exteriorBaseTemperature: { kind: 'SOURCE_DEPARTMENT_ALTITUDE' } },
    ecsEmitter: {
      kind: 'FULL_SHARE_SINGLE_HOUSE_ECS_EMITTER', servedAreaShare: 1, servedDwellingCount: 1,
      mixingShares: { ordinary: 0, economic: 1, timed: 0 }, applianceClass: 'STANDARD_OR_OTHER',
      greywaterRecovery: 'NONE'
    }
  }
}

type ElectricStorage = Extract<Electric['installation']['domesticHotWater'], { kind: 'STORAGE' }>
type WithTank = { installation: { domesticHotWater: ElectricStorage } }

function distribution(): ElectricStorage['secondary'] & { outsidePipe: 'NONE' } {
  return {
    kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', heatedPipeLength: 6, pipeInternalDiameter: 0.012,
    identicalNetworks: 1, distributionTemperature: 53, outsidePipe: 'NONE', primaryNetwork: 'NONE',
    greywaterRecovery: 'NONE', drawSchedule: 'RESIDENTIAL_CONVENTIONAL_POSITIVE_DEMAND'
  }
}

function electricTank(): ElectricStorage {
  return {
    kind: 'STORAGE', location: 'HEATED_VOLUME', backup: 'NONE', secondary: distribution(),
    tank: { volume: 200, maximumTemperature: 363.15, lossStatus: 'SOURCE_DEFAULT_TABLE_283_JOULE',
      orientation: 'VERTICAL', source: lesson('vertical 200 L cylinder rated to 90 °C'), basis },
    controller: { sensorZone: 4, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } },
    generator: { nominalPowerW: 2200, source: lesson('2.2 kW immersion element') }
  }
}

function electric(id: string): Electric & WithTank {
  return {
    ...building(id),
    scenario: inventory(id, 'DIRECT_JOULE', 'DIRECT_JOULE_STORAGE', 'FIXED_SINGLE_FLOW', 'NONE'),
    ventilation: singleFlow(), initial: startup(),
    installation: {
      kind: 'DIRECT_JOULE', source: lesson('electric panels with separate hot water'), basis,
      emitter: { convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4',
        temporalControl: 'TOTAL_SHUTOFF', source: lesson('wall panels serving the full area') },
      heatingGenerator: { nominalPowerW: 5000, source: lesson('combined panel capacity') },
      ...controls(), domesticHotWater: electricTank()
    }
  }
}

function withPhotovoltaics(id: string): Electric & WithTank & Required<Pick<Electric, 'photovoltaic'>> {
  return {
    ...electric(id),
    photovoltaic: {
      basis: 'ACTUAL_DECLARATION', source: lesson('assume eight guaranteed 400 W modules on roof racks'),
      moduleCount: 8, moduleSunlitAreaM2: 1.9, technology: 'MONOCRYSTALLINE_SILICON',
      tiltDeg: 20, azimuthDeg: 0, rearConfinement: 'FREE_BACK',
      peakPowerKwp: 3.2, peakPowerStatus: 'DECLARED',
      temperatureCoefficient: { status: 'SOURCE_DEFAULT' }, noct: { status: 'SOURCE_DEFAULT' },
      farMasks: { kind: 'NO_FAR_MASK', source: lesson('open southern horizon') },
      attribution: 'BUILDING_SUPPORTED', gridConnection: 'GRID_CONNECTED', buildingPermit: 'IN_BUILDING_PERMIT',
      inverter: { acNominalPower: { kind: 'SOURCE_DEFAULT' }, efficiency: { kind: 'NO_INFORMATION' },
        source: lesson('one inverter without efficiency data') }
    }
  }
}

type DoubleFlow = Extract<Electric['ventilation'], { kind: 'FIXED_DOUBLE_FLOW' }>

function duct(direction: string): DoubleFlow['supply'] {
  return {
    baseFlowM3PerHour: 90, peakFlowM3PerHour: 90, overrun: 'UNCERTIFIED', leakageClass: 'A',
    ducts: { kind: 'DECLARED', area: 0, heatedVolumeLeakageFraction: 0, airtightnessTestAtReception: 'PERFORMED' },
    outsideDuctResistanceM2KPerW: 0, reference: lesson(direction + ' at 90 m³/h, no exposed duct surface')
  }
}

function withHeatRecovery(id: string): Electric & WithTank & { ventilation: DoubleFlow } {
  const house = electric(id)
  const start = house.initial
  return {
    ...house,
    scenario: inventory(id, 'DIRECT_JOULE', 'DIRECT_JOULE_STORAGE', 'FIXED_DOUBLE_FLOW', 'NONE'),
    ventilation: {
      kind: 'FIXED_DOUBLE_FLOW', basis, productReference: lesson('balanced ventilation with a plate exchanger'),
      wetRoomInventory: wetRooms(), supply: duct('supply'), extract: duct('extract'), inlets: 'NONE',
      ductAmbientReductionFactor: 1, ductAmbientReference: lesson('exterior boundary with zero exposed area'),
      fans: { supplyBaseW: 16, supplyPeakW: 30, extractBaseW: 18, extractPeakW: 42, peakHoursPerWeek: 14,
        reference: lesson('additional supply fan on the same schedule as the extract fan') },
      exchanger: { kind: 'SIMPLIFIED', efficiencyStatus: 'DECLARED', efficiency: 0.75, electricalPowerW: 0,
        frostProtection: 'NONE', exhaustFrostLimit: 5, bypass: { kind: 'NONE' },
        reference: lesson('passive exchanger, no bypass or frost control') },
      extras: { climaticWell: 'NONE', hydraulicWell: 'NONE', preheating: 'NONE', precooling: 'NONE',
        winterHumidification: 'NONE', summerHumidification: 'NONE', mechanicalOverventilation: 'NONE',
        recirculation: 'NONE' }
    },
    initial: {
      ...start,
      thC: { ...start.thC, previousSupplyDensityKgPerM3: 1.21,
        origin: lesson('19 °C indoors and 18 °C in the mass, windows closed, 1.21 kg/m³ supply air') },
      thDStartupSeeds: start.thDStartupSeeds.map((seed, index) => ({
        ...seed, previousSupplyDensityKgPerM3: index === 0 ? 1.23 : 1.18
      }))
    }
  }
}

function heatPumpTank(): Extract<AirAir['installation']['domesticHotWater'], { condenserCorrection: unknown }> {
  return {
    kind: 'HEAT_PUMP_STORAGE', location: 'HEATED_VOLUME', backup: 'NONE', secondary: distribution(),
    generator: {
      upstreamSource: 'EXTERIOR_AIR', ducting: 'NON_DUCTED', compressorControl: 'ON_OFF',
      performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 450 },
      limits: { selector: 'NONE' }, idleRatio: { status: 'SOURCE_DEFAULT' }, seasonalOperation: 'ALL_YEAR',
      source: lesson('separate heat pump water heater with 450 W pivot input'), basis
    },
    tank: { volume: 200, maximumTemperature: 363.15, condenser: { relativeHeight: 0 },
      standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK', source: lesson('integrated 200 L cylinder rated to 90 °C'), basis },
    controller: { baseSensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'ENTERED', kelvin: 3 },
      source: lesson('3 K thermostat differential'), basis },
    condenserCorrection: { kind: 'AMB_063_CONVENTIONAL_UAHX' }
  }
}

function airAir(id: string): AirAir & { installation: { domesticHotWater: ReturnType<typeof heatPumpTank> } } {
  return {
    ...building(id),
    scenario: inventory(id, 'HEAT_PUMP', 'HEAT_PUMP_STORAGE', 'FIXED_SINGLE_FLOW', 'REVERSIBLE_AIR_TO_AIR_HP_COOLING'),
    ventilation: singleFlow(), initial: startup(),
    installation: {
      kind: 'AIR_TO_AIR_HEAT_PUMP', basis, source: lesson('reversible split with separate hot water'),
      heatPump: {
        technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR', indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED',
        identicalMachines: 1, compressor: { kind: 'ON_OFF' }, source: lesson('4 kW heating, 3 kW cooling'), basis,
        heating: {
          performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1250, nominalHeatingPowerAt7W: 4000 },
          limits: { selector: 'NONE' }
        },
        cooling: {
          performance: { kind: 'SOURCE_DEFAULT_EER', absorbedPowerPivotW: 1200 }, nominalCoolingPowerW: 3000,
          limits: { selector: 'NONE' }, programming: { kind: 'CLOCK_WITH_ROOM_CONTROL' },
          emitter: { temporalControl: { shutoff: 'TOTAL_SHUTOFF' } }, source: lesson('timed cooling over the full area')
        }
      },
      emitter: { spatialClass: 'B2', ceilingBand: 'BELOW_4', temporalControl: { shutoff: 'TOTAL_SHUTOFF' },
        servedAreasM2: [livingArea], source: lesson('one wall unit serving the full area') },
      ...controls(), domesticHotWater: heatPumpTank()
    }
  }
}

// A common radiator design makes the two heat sources easier to compare.
// The distribution maximum is the mean of the design supply and return.
const designReturnC = 37.5
const nominalEmitterDropK = 5
const distributionMaximumC = designReturnC + nominalEmitterDropK / 2
const unheatedBufferFactor = 0.5

function radiatorCircuit() {
  return {
    groupType: 1, intergroupType: 1, function: 'HEATING', flowControl: 'CONSTANT_INTERMITTENT',
    temperatureControl: { kind: 'CONSTANT_RETURN', designReturnC }, nominalEmitterDropK,
    nominalFlowM3PerHour: 0.8, pumpControl: 'CONSTANT_SPEED', groupPumpPowerW: 24,
    network: { kind: 'WHOLE_RADIATOR_NETWORK', heatedLengthM: 32, heatedLinearUWattsPerMK: 0.21,
      unheatedLengthM: 2, unheatedLinearUWattsPerMK: 0.25,
      declarationReference: lesson('supply and return total 34 m, 2 m through an unheated casing') },
    intergroup: { kind: 'NO_PHYSICAL_BRANCH', heatedLengthM: 0, unheatedLengthM: 0, pumpPowerW: 0 }
  } as const satisfies AirWater['installation']['hydraulic']
}

function radiatorControl() {
  return {
    spatialClass: 'C', ceilingBand: 'BELOW_4', temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }
  } as const
}

function airWater(id: string): AirWater & { installation: { hp: { heating: AirWaterHeatingProduct } } } {
  return {
    ...building(id),
    scenario: inventory(id, 'HEAT_PUMP_DOUBLE_SERVICE', 'HEAT_PUMP_DOUBLE_SERVICE', 'FIXED_SINGLE_FLOW', 'NONE'),
    ventilation: singleFlow(), initial: { ...startup(), operatingWaterC: 20 },
    installation: {
      kind: 'SHARED_AIR_WATER_HP_RADIATOR_INDIRECT_TANK', source: lesson('one outdoor unit with two services'),
      hp: {
        basis, source: lesson('on/off compressor with conventional COP tables'),
        heating: {
          kind: 'AIR_OUTDOOR_WATER_HEATING', identicalMachines: 1,
          compressor: { kind: 'ON_OFF', emitterTypology: 2 }, limits: { selector: 'NONE' },
          performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1750, nominalHeatingPowerAt7W: 5000 },
          idleRatio: { status: 'SOURCE_DEFAULT' }
        },
        ecs: { kind: 'AIR_OUTDOOR_WATER_ECS', service: 'ECS', limits: { selector: 'NONE' },
          performance: { kind: 'SOURCE_DEFAULT_COP', absorbedPowerPivotW: 1450 } }
      },
      hydraulic: radiatorCircuit(), unheatedBufferFactor,
      radiatorEmitter: { ...radiatorControl(), source: lesson('single radiator circuit with room control'), basis },
      generationControl: { kind: 'NETWORK_FOLLOWING', distributionMaximumC, generatorMaximumC: 60 },
      ...controls(), secondary: distribution(),
      tank: {
        kind: 'BASE_ONLY_INDIRECT_SHARED_HP_ECS_TANK', productionType: 0, storageService: 'ECS_ONLY',
        backup: 'NONE', position: { kind: 'HEATED_VOLUME' }, connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER',
        volume: 200, maximumTemperature: 363.15, standingLossStatus: 'SOURCE_DEFAULT_OTHER_TANK',
        chargeExchanger: { kind: 'ACTUAL', relativeHeight: 0.4, transferCoefficient: 1600,
          source: lesson('assume 1.6 kW/K for the lower coil') },
        controller: { baseSensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } },
        source: lesson('indirect 200 L cylinder rated to 90 °C'), basis
      }
    }
  }
}

function gas(id: string): Gas & WithTank {
  const groupId = id + '-part-group'
  const generationId = id + '-heating'
  const generatorId = id + '-boiler'
  const source = lesson('wall-mounted gas boiler for space heating with separate electric hot water')
  const conventional = () => ({ status: 'SOURCE_DEFAULT', source: lesson('no product rating entered') } as const)
  const coldBoiler = () => ({
    boiler: { generatorId, generationId, groupId, endHour: 0, suppliedEnergy: 0, waterTemperatureC: 20 },
    recoveredGenerationHeat: { convective: 0, radiative: 0 }
  } as const)
  const idleCircuit = () => ({
    groupId, generationId, endHour: 0, operatingWaterC: 20, recoveredHydraulicHeat: { convective: 0, radiative: 0 }
  } as const)
  return {
    ...building(id),
    scenario: inventory(id, 'GAS_CONDENSING', 'DIRECT_JOULE_STORAGE', 'FIXED_SINGLE_FLOW', 'NONE'),
    ventilation: singleFlow(),
    installation: {
      kind: 'NATURAL_GAS_CONDENSING_RADIATORS_SEPARATE_ELECTRIC_STORAGE_ECS', source, basis,
      gasHeatingInstallation: {
        source, basis,
        generator: {
          kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING',
          service: 'HEATING_ONLY', count: 1, location: 'HEATED_VOLUME', wallLossCategory: 2,
          generatorId, generationId, groupId, productId: 'classroom-boiler-10', basis,
          source: lesson('10 kW boiler, 3 kW intermediate point, fan-assisted'),
          nominalPower: 10000, intermediatePower: 3000, nominalEfficiency: conventional(),
          intermediateEfficiency: conventional(), standbyLoss: conventional(), standbyAuxiliary: conventional(),
          intermediateAuxiliary: conventional(), nominalAuxiliary: conventional()
        },
        emitter: { kind: 'SINGLE_HYDRONIC_RADIATOR', ...radiatorControl(), servedAreaRatio: 1,
          servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' },
        hydraulic: { ...radiatorCircuit(), groupId, generationId, groupCircuitId: id + '-radiators',
          intergroupId: id + '-intergroup' },
        generationControl: { kind: 'CONSTANT', constantWaterC: distributionMaximumC,
          distributionMaximumC, generatorMaximumC: 100 },
        unheatedBufferFactor
      },
      ...controls(), domesticHotWater: electricTank()
    },
    initial: {
      ...startup(),
      gasHeating: {
        thC: { checkpoint: coldBoiler(), hydraulic: idleCircuit(), remainingEnergyWh: 0, undersizedHours: 0,
          source: lesson('Th-C starts with boiler off, water at 20 °C and no carry') },
        thD: { checkpoint: { ...coldBoiler(), hydraulic: { ...idleCircuit(), generationCarry: 0 },
          undersizedHours: 0, startupConvention: 'CALLER_AUTHORED_MODE_OWNED' },
          source: lesson('independent Th-D start with boiler off and water at 20 °C') }
      }
    }
  }
}

type PelletSystem = Pellet['installation']['pelletHeatingInstallation']

function pelletRooms(): Pick<PelletSystem['emitter'], 'rooms' | 'connections' | 'levelId' | 'roomCoverage'> {
  const levelId = 'ground'
  const level = { levelId, additionalEmitterReservation: 'NONE' } as const
  const bedrooms = [1, 2, 3].map(n => ({
    ...level, roomId: 'bedroom-' + n, areaM2: 11, use: 'NIGHT', part: 'B',
    complementaryEmitter: 'B_ELECTRIC', source: lesson('11 m² bedroom with a panel')
  } as const))
  const rooms: PelletSystem['emitter']['rooms'] = [
    { ...level, roomId: 'living', areaM2: 35, use: 'DAY', part: 'A', complementaryEmitter: 'NONE',
      source: lesson('open living room including kitchen and circulation') },
    ...bedrooms,
    { ...level, roomId: 'wc', areaM2: 2, use: 'DAY', part: 'B', complementaryEmitter: 'B_ELECTRIC',
      source: lesson('separate WC served by the bedroom panel circuit') },
    { ...level, roomId: 'bath', areaM2: 6, use: 'BATHROOM', part: 'BATH', complementaryEmitter: 'BATH_ELECTRIC',
      source: lesson('bathroom with its own heater') }
  ]
  return {
    rooms, levelId, roomCoverage: 'COMPLETE_SINGLE_LEVEL_ACTUAL_ROOMS',
    connections: rooms.filter(room => room.roomId !== 'living').map(room => ({
      firstRoomId: 'living', secondRoomId: room.roomId, kind: 'OPENABLE_DOOR',
      source: lesson('door from the open living space')
    }))
  }
}

function pellet(id: string): Pellet & WithTank {
  const groupId = id + '-part-group'
  const source = lesson('pellet stove with two complementary electric circuits')
  const stoveSource = lesson('assume 5 kW at 84% and 32 W process auxiliary under NF EN 14785')
  const layout = pelletRooms()
  const panelRooms = (part: 'B' | 'BATH') => layout.rooms.filter(room => room.part === part)
    .map(({ roomId, areaM2, source }) => ({ roomId, areaM2, source }))
  const owner = (name: string) => ({ generatorId: id + '-' + name, generationId: id + '-' + name + '-supply' })
  const stove = owner('stove')
  const electricB = owner('bedrooms')
  const electricBath = owner('bathroom')
  const noExtras = { presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' } as const
  const panel = () => ({
    ...noExtras, convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4',
    temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }, servedEnergyRatio: 1, boost: 'NONE'
  } as const)
  const start = (mode: 'TH_C' | 'TH_D') => ({
    checkpoint: {
      mode, endHour: 0, startupConvention: 'CALLER_AUTHORED_MODE_OWNED',
      stove: { ...stove, remainingEnergy: 0, undersizedHours: 0 },
      electricB: { ...electricB, remainingEnergy: 0, undersizedHours: 0 },
      electricBath: { ...electricBath, remainingEnergy: 0, undersizedHours: 0 },
      source: lesson(mode + ' starts without energy carry or shortage history')
    },
    source: lesson(mode + ' start for all three heaters')
  } as const)
  return {
    ...building(id),
    scenario: inventory(id, 'PELLET_COMPLEMENTARY_ELECTRIC', 'DIRECT_JOULE_STORAGE', 'FIXED_SINGLE_FLOW', 'NONE'),
    ventilation: singleFlow(),
    initial: { ...startup(), pelletHeating: { thC: start('TH_C'), thD: start('TH_D') } },
    installation: {
      kind: 'PELLET_STOVE_COMPLEMENTARY_ELECTRIC_SEPARATE_STORAGE_ECS', basis, source,
      pelletHeatingInstallation: {
        basis, source,
        emitter: {
          kind: 'PELLET_STOVE_B_ELECTRIC_BATH_ELECTRIC', groupId, groupAreaM2: livingArea, ...layout,
          generationScope: 'EACH_SERVES_ONLY_THIS_GROUP', programming: 'ONE_GROUP_COMMON_PROGRAMMING',
          distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0', source,
          stove: { ...stove, ...noExtras, emitterId: 'living-stove', stoveRoomId: 'living',
            type: 'NON_ACCUMULATION_PELLET', stopControl: 'MANUAL', temperatureRegulation: 'ROOM_THERMOSTAT',
            source: stoveSource },
          electricB: { ...electricB, ...panel(), emitterId: 'ordinary-panels', rooms: panelRooms('B'),
            source: lesson('1.6 kW panels in bedrooms and WC') },
          electricBath: { ...electricBath, ...panel(), emitterId: 'bath-panel', rooms: panelRooms('BATH'),
            source: lesson('600 W bathroom panel') }
        },
        generators: {
          stove: { ...stove, groupId, kind: 'PELLET_STOVE', fuel: 'WOOD_PELLETS', service: 'HEATING_ONLY',
            count: 1, location: 'INDOORS_HEATED_VOLUME', accumulation: 'NONE', temperatureRegulation: 'ROOM_THERMOSTAT',
            stopControl: 'MANUAL', productId: 'classroom-stove-5', testingStandard: 'NF_EN_14785',
            nominalPowerKW: 5, efficiencyPercent: 84, performanceSource: stoveSource, auxiliaryPower: 32,
            auxiliarySource: stoveSource, source: stoveSource, basis },
          electricB: { ...electricB, groupId, kind: 'DIRECT_JOULE', service: 'HEATING', nominalPower: 1600 },
          electricBath: { ...electricBath, groupId, kind: 'DIRECT_JOULE', service: 'HEATING', nominalPower: 600 }
        }
      },
      ...controls(), domesticHotWater: electricTank()
    }
  }
}

const examples = {
  electric, 'air-air': airAir, 'air-water': airWater, gas, pellet,
  'electric-pv': withPhotovoltaics, 'double-flow': withHeatRecovery
}

export type ExampleSystem = keyof typeof examples
/** Available experiments. Each must be selected explicitly. */
export const exampleSystems = Object.freeze(Object.keys(examples) as ExampleSystem[])

/** Return a fresh editable declaration. Every product, status and start is a teaching assumption. */
export function exampleHouse<S extends ExampleSystem>(system: S): ReturnType<(typeof examples)[S]>
export function exampleHouse(system: ExampleSystem): House {
  if (typeof system !== 'string' || !Object.hasOwn(examples, system)) {
    throw new RangeError('Select one of ' + exampleSystems.join(', '))
  }
  return examples[system]('lesson-' + system)
}
