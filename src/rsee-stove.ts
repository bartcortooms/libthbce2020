// A wood stove of a study file with electric heaters in the other rooms and a heat pump water heater, for Th-C (AMB-201).
//
// The file gives each emitter the part of the floor that it serves and the share of the heat of those rooms that it gives.
// With a thermostat the stove gives all the heat of the day rooms around it (part A) and half that of the others (part B).
// Electric heaters give the other half and all the heat of the bathrooms (Annexe III §8.2.4.1, p. 533).
import { wholeFloor } from './rsee-row.js'
import type { XmlNode } from './rsee-xml.js'
import type { Records } from './rsee-records.js'
import { emissionOf, file, generationOf, generationsOf, positive, programmeOf, tanksOf, type HotWater, type Installed, type Names, type Reading } from './rsee-equipment.js'
import { connectedAlike, powerOf, startOf, waterHeatersOf, waterWords } from './rsee-heaters.js'
import { meanHome } from './method/authoring/mean-home.js'
import type { PelletStoveWithElectricComplementComponent } from './method/composition/installation-graph.js'

const stoveName = 'Generateur_Poele_Insert'
export const hasStove = (records: Records) => generationsOf(records).some(item => records.child(item, 'Generateur_Collection')?.children.some(({ name }) => name === stoveName))

/** Tableau 83, by the code of `Nombre_niveaux_desservis`: the variation in space of a stove which serves one level or two. */
const spatialVariations = [0.9, 1.4]

/** On how many levels a stove emitter works, when it has the values of Tableaux 83, 85 and 88 for a stove with a thermostat which stores no heat. */
function levelsOf(records: Records, emitter: XmlNode): 1 | 2 | undefined {
  const is = (name: string, value: number) => records.number(emitter, name) === value, code = records.number(emitter, 'Nombre_niveaux_desservis') ?? -1
  const known = is('Is_emetteur_chaud', 1) && is('Classe_Variation_Spatiale_Chaud', 6) && is('Statut_Variation_Temporelle_Chaud', 3) && is('Regulation_Poele_Ou_Insert', 0) &&
    is('Delta_Temp_vt_ch', 2) && is('Pem_conv_ch', 0.5) && spatialVariations[code] !== undefined && is('Delta_Temp_vs_ch', spatialVariations[code]) &&
    records.off(emitter, 'Per_dos', 'Carac_Haut_Plafond', 'Is_emetteur_froid', 'detection_presence')
  return known ? code + 1 as 1 | 2 : undefined
}

const areaOf = (records: Records, emitter: XmlNode) => records.number(emitter, 'Rat_s_ch') ?? 0

/** A stove serves at most 100 m² without the bathrooms, and wood is the main energy only when it gives more heat than all heaters together (p. 533). */
const withinReach = (records: Records, [a, b, bathrooms]: readonly number[]) => (a! + b!) * (records.number(records.group, 'SHAB') ?? Infinity) <= 100 + 1e-9 && a! > bathrooms!

/** The stove in part A and in part B, the electric heaters of part B and those of the bathrooms, with the shares of page 533. */
function emittersOf({ records, approximated, blockers }: Reading) {
  const all = records.list(records.group, 'Emetteur_Collection', 'Emetteur'), stoves = all.filter(item => records.number(item, 'Typologie_Emetteur_Chaud') === 6)
  const gives = (items: readonly XmlNode[], share: number) => items.find(item => records.number(item, 'Rat_t_ch') === share), others = all.filter(item => !stoves.includes(item))
  const a = gives(stoves, 1), b = gives(stoves, 0.5), beside = gives(others, 0.5), bathrooms = gives(others, 1)
  if (all.length !== 4 || !a || !b || !beside || !bathrooms || areaOf(records, b) !== areaOf(records, beside) ||
      !wholeFloor([a, b, bathrooms].map(item => areaOf(records, item)))) return void blockers.add('HEATING_EMITTERS')
  const levels = [a, b].map(item => levelsOf(records, item)), heaters = { electricB: emissionOf(records, beside, 1, 0.5)?.emission, electricBath: emissionOf(records, bathrooms, 1)?.emission }
  if (levels.includes(undefined) || !heaters.electricB || !heaters.electricBath || ![beside, bathrooms].every(item => records.off(item, 'detection_presence')) ||
      !withinReach(records, [a, b, bathrooms].map(item => areaOf(records, item)))) return void blockers.add('HEATING_EMITTERS')
  if (levels[0] !== levels[1]) approximated.add('STOVE_LEVELS')
  return { nodes: { a, b, beside, bathrooms }, heaters, shares: { A: areaOf(records, a), B: areaOf(records, b), BATH: areaOf(records, bathrooms) }, twoLevels: levels.includes(2) }
}

/** The one stove of a generation, with the values of Tableau 141. */
function applianceOf(records: Records, generation: XmlNode) {
  const machines = records.child(generation, 'Generateur_Collection')?.children ?? [], [machine] = machines
  const powerKW = records.number(machine, 'Pngen'), efficiency = records.number(machine, 'Eta_H_sys_N'), auxiliaryW = records.amount(machine, 'Pauxvent')
  if (machines.length !== 1 || machine!.name !== stoveName || records.number(machine, 'Rdim') !== 1 || tanksOf(records, generation).length ||
      !positive(powerKW) || powerKW > 100 || !positive(efficiency) || efficiency > 100 || auxiliaryW === undefined) return undefined
  return { powerKW, efficiency, auxiliaryW }
}

/** The stove and the two electric generators, with nothing else in the house but what heats the water. */
function plantOf({ records, homes }: Reading, { a, b, beside, bathrooms }: Record<'a' | 'b' | 'beside' | 'bathrooms', XmlNode>) {
  const own = generationsOf(records), [stove, same, ordinary, bath] = [a, b, beside, bathrooms].map(item => generationOf(records, item, own))
  if (homes !== 1 || !stove || stove !== same || !ordinary || !bath || new Set([stove, ordinary, bath]).size !== 3) return undefined
  const water = own.filter(item => tanksOf(records, item).length > 0), appliance = applianceOf(records, stove), electricB = powerOf(records, ordinary), electricBath = powerOf(records, bath)
  if (!appliance || !electricB || !electricBath || !water.length || own.some(item => ![stove, ordinary, bath, ...water].includes(item))) return undefined
  return { stove, water, ...appliance, powers: { electricB, electricBath } }
}

type Emitters = NonNullable<ReturnType<typeof emittersOf>>
type Plant = NonNullable<ReturnType<typeof plantOf>>

/**
 * The calculation takes rooms. The file has only the three parts of the floor, so each part is written as one room, connected to
 * the stove by a door. With a stove on two levels, part B is on the second. The places of the rooms change nothing else.
 */
function roomsOf({ shares, twoLevels }: Emitters, areaM2: number) {
  const whole = shares.A + shares.B + shares.BATH, level = (part: string) => twoLevels && part === 'B' ? 'upper' : 'ground'
  const rooms = ([['A', 'DAY', 'NONE'], ['B', 'NIGHT', 'B_ELECTRIC'], ['BATH', 'BATHROOM', 'BATH_ELECTRIC']] as const).map(([part, use, complementaryEmitter]) => ({
    roomId: 'part-' + part, areaM2: areaM2 * shares[part] / whole, source: file, use, part, levelId: level(part), complementaryEmitter, additionalEmitterReservation: 'NONE' }))
  const onLevel = (levelId: string) => rooms.filter(room => room.levelId === levelId).reduce((sum, room) => sum + room.areaM2, 0)
  return { rooms, connections: ['part-B', 'part-BATH'].map(secondRoomId => ({ firstRoomId: 'part-A', secondRoomId, kind: 'OPENABLE_DOOR', source: file })), levelId: 'ground',
    ...(twoLevels ? { roomCoverage: 'COMPLETE_ACTUAL_ROOMS', levelInventory: ['ground', 'upper'].map(levelId => ({ levelId, areaM2: onLevel(levelId), source: file })) }
      : { roomCoverage: 'COMPLETE_SINGLE_LEVEL_ACTUAL_ROOMS' }) }
}

function stoveOf(emitters: Emitters, plant: Plant, { id, groupId }: Names, areaM2: number) {
  const owner = (name: string) => ({ generatorId: `${id}-${name}`, generationId: `${id}-${name}-generation` })
  const owners = { stove: owner('stove'), electricB: owner('heaters'), electricBath: owner('bathroom-heater') }, layout = roomsOf(emitters, areaM2)
  const none = { presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' }, controls = { temperatureRegulation: 'ROOM_THERMOSTAT', stopControl: 'MANUAL' }, basis = 'ACTUAL_DECLARATION'
  const heater = (role: 'electricB' | 'electricBath', part: string) => ({ ...owners[role], ...none, emitterId: owners[role].generatorId + '-emitter', convectionCategory: 'WALL_RADIANT', ...emitters.heaters[role],
    servedEnergyRatio: 1, boost: 'NONE', source: file, rooms: layout.rooms.filter(room => room.part === part).map(room => ({ roomId: room.roomId, areaM2: room.areaM2, source: room.source })) })
  const generator = (role: 'electricB' | 'electricBath') => ({ ...owners[role], groupId, kind: 'DIRECT_JOULE', service: 'HEATING', nominalPower: 1000 * plant.powers[role] })
  const start = (mode: string) => ({ mode, endHour: 0, startupConvention: 'CALLER_AUTHORED_MODE_OWNED', source: 'Importer default',
    ...Object.fromEntries(Object.entries(owners).map(([role, item]) => [role, { ...item, remainingEnergy: 0, undersizedHours: 0 }])) })
  return {
    id: 'heating', kind: 'PELLET_STOVE_WITH_ELECTRIC_COMPLEMENT', distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0',
    installation: { basis, source: file,
      emitter: { kind: 'PELLET_STOVE_B_ELECTRIC_BATH_ELECTRIC', groupId, groupAreaM2: areaM2, ...layout, generationScope: 'EACH_SERVES_ONLY_THIS_GROUP', programming: 'ONE_GROUP_COMMON_PROGRAMMING',
        distribution: 'FICTITIOUS_LOSSLESS_ID_TYPE_0', source: file,
        stove: { ...owners.stove, ...none, ...controls, emitterId: owners.stove.generatorId + '-emitter', stoveRoomId: 'part-A', type: 'NON_ACCUMULATION_PELLET', source: file },
        electricB: heater('electricB', 'B'), electricBath: heater('electricBath', 'BATH') },
      generators: {
        stove: { ...owners.stove, ...controls, groupId, kind: 'PELLET_STOVE', fuel: 'WOOD_PELLETS', service: 'HEATING_ONLY', count: 1, location: 'INDOORS_HEATED_VOLUME', accumulation: 'NONE',
          productId: owners.stove.generatorId, testingStandard: 'NF_EN_14785', nominalPowerKW: plant.powerKW, efficiencyPercent: plant.efficiency, performanceSource: file,
          auxiliaryPower: plant.auxiliaryW, auxiliarySource: file, source: file, basis },
        electricB: generator('electricB'), electricBath: generator('electricBath') } },
    start: { dh: start('TH_D'), thc: { carry: { ...owners.stove, remainingEnergy: 0 }, undersizedHours: 0, pelletHeating: start('TH_C') } }
  } as unknown as PelletStoveWithElectricComplementComponent
}

/** The stove, the electric heaters and the water heater of a house, or undefined after naming what is in the way. */
export function stoveAndWaterOf(reading: Reading, names: Names, hotWater: HotWater): Installed | undefined {
  const { records, mapped, blockers } = reading, emitters = emittersOf(reading)
  if (!emitters) return undefined
  const plant = plantOf(reading, emitters.nodes)
  if (!plant) return void blockers.add('HEATING_SYSTEM')
  const water = waterHeatersOf(reading, plant.water, names, hotWater), programme = programmeOf(reading, plant.stove)
  if (!connectedAlike(records, plant.stove, plant.water)) return void blockers.add('HEATING_PROGRAMME')
  if (!water || !programme) return undefined
  mapped.add('WOOD_STOVE')
  return { programme, equipment: { heating: 'PELLET_COMPLEMENTARY_ELECTRIC', domesticHotWater: 'HEAT_PUMP_STORAGE' }, services: { HEATING: 'heating', DOMESTIC_HOT_WATER: 'hot-water' },
    described: ['Wood stove and electric heaters', waterWords(water)],
    start: study => {
      const { start, state } = startOf(water, study)
      return { components: [stoveOf(emitters, plant, names, meanHome(study.building).zones[0]!.groups[0]!.area), { id: 'hot-water', kind: 'THERMODYNAMIC_WATER_HEATER', system: water, start }], state }
    } }
}
