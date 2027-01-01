// The hot water of offices in a study file, as far as the library can calculate it: electric tanks, or none at all.
import { pipeMPerM2, type OfficeElectricTanks, type OfficeHotWater } from './method/simulation/office-hot-water.js'
import { hysteresisOf, positive, programmes, tanksOf, zone } from './rsee-equipment.js'
import type { Records } from './rsee-records.js'
import { wholeFloor } from './rsee-row.js'
import { factorOf, type Surroundings } from './rsee-shared-plant.js'
import { generationsBehindTaps, tankValues } from './rsee-tanks.js'
import { appliances } from './rsee-summer.js'
import type { XmlNode } from './rsee-xml.js'

const sharesOf = (records: Records, emitter: XmlNode) => { const part = (name: string) => records.amount(emitter, 'part_em_e_' + name) ?? 0; return { ordinary: part('melangeurs'), economic: part('mitigeur_thermo'), timed: part('temporisateur') } }
/** One record of taps for the whole group, with all of its pipes in the heated rooms. */
export function tapsOf(records: Records, emitter: XmlNode): Pick<OfficeElectricTanks, 'taps' | 'pipes' | 'needAreaM2'> | undefined {
  const pipes = records.child(emitter, 'Distribution_Groupe_ECS'), mixingShares = sharesOf(records, emitter), applianceClass = appliances[records.number(emitter, 'app_ecs') ?? 0]
  // `delta_lvc` counts the other way round from the text: 1 for the default length (AMB-194).
  const lengthM = records.number(pipes, 'delta_lvc') === 1 ? 'DEFAULT' as const : records.amount(pipes, 'l_vc_2nd_e'), diameterMm = records.amount(pipes, 'd_int_2nd_e'), needAreaM2 = records.amount(emitter, 'nu_gr_em_e')
  if (Math.abs(mixingShares.ordinary + mixingShares.economic + mixingShares.timed - 1) > 1e-9 || !applianceClass || lengthM === undefined || !diameterMm || !needAreaM2 ||
      records.number(emitter, 'Rat_em_e') !== 1 || records.number(pipes, 'nb_dist_2nd_e') !== 1 || !records.off(pipes, 'l_hvc_2nd_e')) return undefined
  return { taps: { mixingShares, applianceClass }, needAreaM2, pipes: { lengthM, internalDiameterM: diameterMm / 1000, temperatureC: 53 } }
}

/** The pipes behind one record of taps, in metres at the diameter of the first: their loss follows the volume of water in them (Eqs. 1730 to 1733, AMB-187). */
function pipesBehind(reading: Surroundings, emitter: XmlNode, firstMm: number, areaM2: number, note: (code: 'WATER_PIPE_LENGTHS') => void) {
  const { records } = reading, pipes = records.child(emitter, 'Distribution_Groupe_ECS'), networks = records.number(pipes, 'nb_dist_2nd_e'), diameterMm = records.amount(pipes, 'd_int_2nd_e')
  const usual = records.number(pipes, 'delta_lvc') === 1, written = records.amount(pipes, 'l_vc_2nd_e'), outsideM = records.amount(pipes, 'l_hvc_2nd_e') ?? 0, factor = pipes && outsideM > 0 ? factorOf(reading, pipes) : 0
  if (!positive(networks) || !Number.isInteger(networks) || !diameterMm || factor === undefined || (!usual && written === undefined)) return undefined
  // Only an entered length counts for each of the equal networks (p. 1071).
  const standardM = areaM2 * pipeMPerM2(records.number(records.zone, 'Usage') ?? 0), wide = (diameterMm / firstMm) ** 2
  if (usual && written && Math.abs(written / standardM - 1) > 0.02) note('WATER_PIPE_LENGTHS')
  return { usual: usual && wide === 1, lengthM: wide * (usual ? standardM : written! * networks), outsideM: wide * outsideM * networks, factor }
}
/** All records of taps of a group as one (AMB-187 and AMB-266). Their taps must be of one kind. */
function tapsOfAll(reading: Surroundings, emitters: readonly XmlNode[], areaM2: number, note: (code: 'WATER_PIPE_LENGTHS') => void): ReturnType<typeof tapsOf> {
  const { records } = reading, [first] = emitters as [XmlNode], mixingShares = sharesOf(records, first), applianceClass = appliances[records.number(first, 'app_ecs') ?? 0]
  const internalMm = records.amount(records.child(first, 'Distribution_Groupe_ECS'), 'd_int_2nd_e'), parts = emitters.map(item => records.amount(item, 'Rat_em_e')), areas = emitters.map(item => records.amount(item, 'nu_gr_em_e'))
  const alike = emitters.every(item => JSON.stringify([sharesOf(records, item), records.number(item, 'app_ecs')]) === JSON.stringify([mixingShares, records.number(first, 'app_ecs')]))
  if (!alike || Math.abs(mixingShares.ordinary + mixingShares.economic + mixingShares.timed - 1) > 1e-9 || !applianceClass || !internalMm || !wholeFloor(parts) || !areas.every(positive)) return undefined
  const pipes = emitters.map((item, i) => pipesBehind(reading, item, internalMm, areaM2 * parts[i]!, note)), known = pipes.filter(item => item !== undefined)
  if (known.length < pipes.length) return undefined
  const sum = (of: (item: typeof known[number]) => number) => known.reduce((total, item) => total + of(item), 0), outsideM = sum(item => item.outsideM)
  return { taps: { mixingShares, applianceClass }, needAreaM2: areas.reduce<number>((total, area) => total + area!, 0),
    pipes: { lengthM: known.every(item => item.usual) ? 'DEFAULT' : sum(item => item.lengthM), internalDiameterM: internalMm / 1000, temperatureC: 53,
      ...(outsideM > 0 ? { outside: { lengthM: outsideM, bufferFactor: sum(item => item.outsideM * item.factor) / outsideM } } : {}) } }
}

/** kW of the one electric element that keeps a tank at 55 °C. */
function elementIn(records: Records, tank: XmlNode) {
  const [element, ...others] = records.child(tank, 'Source_Ballon_Base_Collection')?.children ?? []
  const alone = !others.length && element?.name === 'Source_Ballon_Base_Effet_Joule' && records.number(element, 'Rdim') === 1 && records.number(tank, 'Type_prod_stockage') === 0
  return alone && records.number(tank, 'Theta_Cons') === 55 ? records.amount(element, 'Pmax') : undefined
}

/** Nothing for tanks in the heated rooms, and b of the space around the others. */
function placeOf(reading: Surroundings, generation: XmlNode): Pick<OfficeElectricTanks, 'outsideBufferFactor'> | undefined {
  const place = reading.records.number(generation, 'Pos_Gen'), outsideBufferFactor = place === 0 ? factorOf(reading, generation) : undefined
  if (place === 1) return {}
  return outsideBufferFactor === undefined ? undefined : { outsideBufferFactor }
}

/** The tanks have heaters of their own, also in a generation that heats the rooms with something else. In the rooms the air around them has 23 °C (AMB-396). */
function tanksIn(reading: Surroundings, generation: XmlNode | undefined): Omit<OfficeElectricTanks, 'taps' | 'pipes' | 'needAreaM2'> | undefined {
  const { records } = reading, [tank, ...others] = tanksOf(records, generation), power = tank && elementIn(records, tank)
  if (!generation || !tank || !power || others.length) return undefined
  const walls = tankValues({ records }, tank, { electricAlone: true }), count = records.number(tank, 'nb_assembl'), maximumTemperatureC = records.amount(tank, 'Theta_Max')
  const programming = programmes[records.number(tank, 'type_gest_th_base') ?? -1], hysteresis = hysteresisOf(records, tank, 'Base'), sensorZone = records.number(tank, 'z_reg_base')
  if (!walls?.standingLossCoefficient || !count || !Number.isInteger(count) || !maximumTemperatureC || !programming || !hysteresis || !zone(sensorZone)) return undefined
  const place = placeOf(reading, generation)
  return place && { kind: 'ELECTRIC_TANKS', count, ...place, volumeL: walls.volume, nominalPowerW: 1000 * power, maximumTemperatureC,
    loss: { status: walls.standingLossStatus === 'JUSTIFIED' ? 'JUSTIFIED' : 'CERTIFIED', wattsPerKelvin: walls.standingLossCoefficient },
    controller: { sensorZone: sensorZone as 1 | 2 | 3 | 4, programming, hysteresis: hysteresis.kelvin === undefined ? { status: 'SOURCE_DEFAULT_2K' } : { status: 'DECLARED', kelvin: hysteresis.kelvin } } }
}

const emittersOf = (records: Records) => records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS')
/** The number of the one generation behind all taps of a group. */
function behindTaps(records: Records): number | undefined {
  const [first, ...more] = new Set(generationsBehindTaps({ records }))
  return more.length ? undefined : first
}

/**
 * `UNKNOWN` when the file has hot water that is not calculated, or a large building without hot water, whose storeys the file does not give. A group with a tank that also serves
 * other groups names it (AMB-492). `areaM2` is that of the group, and `zoneAreaM2` that of its zone,
 * or `NOT_ASSUMED` for a use without assumed heaters (§9.24.2).
 */
export function officeHotWaterOf(reading: Surroundings, areaM2: number, zoneAreaM2: number | 'NOT_ASSUMED', note: (code: 'WATER_PIPE_LENGTHS') => void): OfficeHotWater | 'UNKNOWN' {
  const { records } = reading, emitters = emittersOf(records), others = records.others()
  if (!emitters.length) return zoneAreaM2 !== 'NOT_ASSUMED' && zoneAreaM2 <= 750 && others.every(other => !emittersOf(other).length) ? { kind: 'NONE_IN_THE_PROJECT' } : 'UNKNOWN'
  const behind = behindTaps(records), generation = records.list(records.input, 'Generation_Collection', 'Generation').find(item => behind !== undefined && records.number(item, 'Index') === behind)
  const taps = tapsOfAll(reading, emitters, areaM2, note), tanks = tanksIn(reading, generation), shared = others.filter(other => generationsBehindTaps({ records: other }).includes(behind))
  if (!taps || !tanks || shared.some(other => behindTaps(other) !== behind)) return 'UNKNOWN'
  return { ...tanks, ...(shared.length ? { sharedAs: 'tank-' + behind } : {}), ...taps }
}
