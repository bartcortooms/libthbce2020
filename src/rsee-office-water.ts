// The hot water of offices in a study file, as far as the library can calculate it: electric tanks, or none at all.
import type { OfficeElectricTanks, OfficeHotWater } from './method/simulation/office-hot-water.js'
import { hysteresisOf, programmes, tanksOf, zone } from './rsee-equipment.js'
import type { Records } from './rsee-records.js'
import { factorOf, type Surroundings } from './rsee-shared-plant.js'
import { generationsBehindTaps, tankValues } from './rsee-tanks.js'
import { appliances } from './rsee-summer.js'
import type { XmlNode } from './rsee-xml.js'

export function tapsOf(records: Records, emitter: XmlNode): Pick<OfficeElectricTanks, 'taps' | 'pipes' | 'needAreaM2'> | undefined {
  const pipes = records.child(emitter, 'Distribution_Groupe_ECS'), part = (name: string) => records.amount(emitter, 'part_em_e_' + name) ?? 0
  const mixingShares = { ordinary: part('melangeurs'), economic: part('mitigeur_thermo'), timed: part('temporisateur') }, applianceClass = appliances[records.number(emitter, 'app_ecs') ?? 0]
  // `delta_lvc` counts the other way round from the text: 1 for the default length (AMB-194).
  const lengthM = records.number(pipes, 'delta_lvc') === 1 ? 'DEFAULT' as const : records.amount(pipes, 'l_vc_2nd_e'), diameterMm = records.amount(pipes, 'd_int_2nd_e'), needAreaM2 = records.amount(emitter, 'nu_gr_em_e')
  if (Math.abs(mixingShares.ordinary + mixingShares.economic + mixingShares.timed - 1) > 1e-9 || !applianceClass || lengthM === undefined || !diameterMm || !needAreaM2 ||
      records.number(emitter, 'Rat_em_e') !== 1 || records.number(pipes, 'nb_dist_2nd_e') !== 1 || !records.off(pipes, 'l_hvc_2nd_e')) return undefined
  return { taps: { mixingShares, applianceClass }, needAreaM2, pipes: { lengthM, internalDiameterM: diameterMm / 1000, temperatureC: 53 } }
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

/** `UNKNOWN` when the file has hot water that is not calculated, or a large building without hot water, whose storeys the file does not give. */
export function officeHotWaterOf(reading: Surroundings, areaM2: number): OfficeHotWater | 'UNKNOWN' {
  const { records } = reading
  const [emitter, ...others] = records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS')
  if (!emitter) return areaM2 <= 750 ? { kind: 'NONE_IN_THE_PROJECT' } : 'UNKNOWN'
  const [behind] = generationsBehindTaps({ records }), generation = records.list(records.input, 'Generation_Collection', 'Generation').find(item => behind !== undefined && records.number(item, 'Index') === behind)
  const taps = others.length ? undefined : tapsOf(records, emitter), tanks = tanksIn(reading, generation)
  return taps && tanks ? { ...tanks, ...taps } : 'UNKNOWN'
}
