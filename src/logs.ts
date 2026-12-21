import { exampleHouse } from './houses.js'
import type { House } from './house.js'

type LogHouse = Extract<House, { installation: { manualLogHeatingInstallation: unknown } }>
type System = LogHouse['installation']['manualLogHeatingInstallation']
type Room = System['emitter']['rooms'][number]
const lesson = (choice: string) => 'Synthetic manual log lesson — ' + choice

/** One heated level. The stove is in the open living space and every other room has a door. */
function roomSurvey(levelId: string): Room[] {
  const ordinary = { levelId, additionalEmitterReservation: 'NONE', principalEmitter: 'AB_ELECTRIC' } as const
  const bedrooms = [10, 12, 12].map((areaM2, index) => ({
    ...ordinary, roomId: 'bedroom-' + (index + 1), areaM2, use: 'NIGHT', part: 'B',
    source: lesson(areaM2 + ' m² bedroom with a wall panel')
  } as const))
  return [
    { ...ordinary, roomId: 'living', areaM2: 34, use: 'DAY', part: 'A',
      source: lesson('open living room including kitchen and circulation') },
    ...bedrooms,
    { ...ordinary, roomId: 'wc', areaM2: 2, use: 'DAY', part: 'B',
      source: lesson('separate WC with electric heat on the principal circuit') },
    { ...ordinary, roomId: 'bath', areaM2: 6, use: 'BATHROOM', part: 'BATH',
      principalEmitter: 'BATH_ELECTRIC', source: lesson('bathroom with separate electric heating') }
  ]
}

/** The electric teaching house with its 5 kW of panels split across two circuits and a manual log stove. */
export function exampleLogs(): LogHouse {
  const { installation: electric, initial, scenario, ceilingFan, ceilingFanEnsemble, ...house } = exampleHouse('electric')
  const { pairedJouleHeating, ...roomStart } = initial
  if (scenario.kind !== 'REFERENCE_EQUIPMENT' || ceilingFan || ceilingFanEnsemble || pairedJouleHeating ||
      house.geometry.storeys !== 1 || house.geometry.kind === 'OCCUPIED_GABLE' || house.geometry.shabM2 !== 76 ||
      electric.heatingGenerator.nominalPowerW !== 5000 || electric.domesticHotWater.kind !== 'STORAGE') {
    throw new Error('The log stove example requires the single-storey 76 m² lesson with 5 kW panels and the electric tank.')
  }

  const id = 'lesson-manual-logs'
  const groupId = id + '-part-group'
  const levelId = 'ground'
  const rooms = roomSurvey(levelId)
  const source = lesson('manual log stove with thermostatic electric panels and separate electric tank')
  const stoveSource = lesson('invented NF EN 13240 inputs for classroom use, 4.5 kW and 78% efficiency')
  const basis = 'REFERENCE_EQUIPMENT'
  const owner = (name: string) => ({ generatorId: id + '-' + name, generationId: id + '-' + name + '-supply' })
  const stove = owner('stove')
  const electricAB = owner('principal')
  const electricBath = owner('bath')
  const noExtras = { presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' } as const
  const panel = (circuit: Room['principalEmitter']) => ({
    ...noExtras, convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4',
    temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }, servedEnergyRatio: 1, boost: 'NONE',
    rooms: rooms.filter(room => room.principalEmitter === circuit).map(({ roomId, areaM2, source }) => ({ roomId, areaM2, source }))
  } as const)
  const start = <Mode extends 'TH_C' | 'TH_D'>(mode: Mode) => ({
    endHour: 0, mode, startupConvention: 'CALLER_AUTHORED_MODE_OWNED',
    stove: { ...stove, remainingEnergy: 0, undersizedHours: 0 },
    electricAB: { ...electricAB, remainingEnergy: 0, undersizedHours: 0 },
    electricBath: { ...electricBath, remainingEnergy: 0, undersizedHours: 0 },
    source: lesson(mode + ' starts with no unmet energy or preceding shortage hours')
  } as const)
  return {
    ...house, id,
    scenario: { ...scenario, id: id + '-system',
      actualEquipment: { ...scenario.actualEquipment, heating: 'MANUAL_LOG_PRINCIPAL_ELECTRIC' } },
    initial: { ...roomStart, manualLogHeating: { thC: start('TH_C'), thD: start('TH_D') } },
    installation: {
      kind: 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_SEPARATE_STORAGE_ECS', basis, source,
      heatingProgramming: electric.heatingProgramming, ecsEmitter: electric.ecsEmitter,
      domesticHotWater: electric.domesticHotWater,
      manualLogHeatingInstallation: {
        basis, source,
        emitter: {
          kind: 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_BATH_ELECTRIC', groupId, groupAreaM2: house.geometry.shabM2,
          levelId, levelInventory: [{ levelId, areaM2: 76, source: lesson('all useful area on the ground floor') }],
          rooms, roomCoverage: 'COMPLETE_ACTUAL_ROOMS',
          connections: rooms.filter(room => room.roomId !== 'living').map(room => ({
            firstRoomId: 'living', secondRoomId: room.roomId, kind: 'OPENABLE_DOOR',
            source: lesson('door onto the common living space')
          })),
          generationScope: 'EACH_SERVES_ONLY_THIS_GROUP', programming: 'ONE_GROUP_COMMON_PROGRAMMING',
          distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0', source,
          stove: { ...stove, ...noExtras, emitterId: 'log-stove', stoveRoomId: 'living',
            type: 'NON_ACCUMULATION_LOG', stopControl: 'MANUAL', temperatureRegulation: 'MANUAL',
            source: lesson('manually controlled freestanding stove in the living room') },
          electricOwnership: { kind: 'COMMON_AB', electricAB: {
            ...electricAB, ...panel('AB_ELECTRIC'), emitterId: 'main-panels', stopControl: 'MANUAL',
            temperatureRegulation: 'ROOM_THERMOSTAT', source: lesson('one 4.4 kW principal circuit for A and B')
          } },
          electricBath: { ...electricBath, ...panel('BATH_ELECTRIC'), emitterId: 'bath-panel',
            source: lesson('separately controlled 600 W wall panel') }
        },
        generators: {
          stove: { ...stove, groupId, kind: 'MANUAL_LOG_STOVE', fuel: 'WOOD_LOGS', service: 'HEATING_ONLY',
            count: 1, location: 'INDOORS_HEATED_VOLUME', accumulation: 'NONE', temperatureRegulation: 'MANUAL',
            stopControl: 'MANUAL', productId: 'classroom-log-4.5', testingStandard: 'NF_EN_13240',
            nominalPowerKW: 4.5, efficiencyPercent: 78, performanceSource: stoveSource, auxiliaryPower: 18,
            auxiliarySource: lesson('assume 18 W for the stove auxiliary at full load'), source: stoveSource, basis },
          electricAB: { ...electricAB, groupId, kind: 'DIRECT_JOULE', service: 'HEATING', nominalPower: 4400 },
          electricBath: { ...electricBath, groupId, kind: 'DIRECT_JOULE', service: 'HEATING', nominalPower: 600 }
        }
      }
    }
  }
}
