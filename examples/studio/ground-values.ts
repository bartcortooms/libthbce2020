// The heat pump on the ground of a described house: what the visitor said of the machine, the probe and the ground, and what
// is assumed of the rest. Where the values come from: docs/studio/equipment.md, "Your probe and your heat pump".
import { exampleGroundCooling } from '../../dist/index.js'
import { L, n } from './i18n.ts'
import type { Ground } from './ground.ts'

/** What a visitor can say. Temperatures are in °C. */
export interface GroundAnswers {
  /** The COP of the data sheet for ground water of 0 °C and heating water of 35 °C (NF EN 14511). */
  pumpCop: number
  /** All probes together, in m. */
  probeM: number
  groundWinter: number
  groundSummer: number
  /** The water sent into the floor in summer, and the water from the probe up to which it is cooled. */
  floorWater: number
  floorLimit: number
}
export type GroundKey = keyof GroundAnswers
export const groundQuestions: readonly GroundKey[] = [
  'pumpCop',
  'probeM',
  'groundWinter',
  'groundSummer',
  'floorWater',
  'floorLimit'
]
type Said = Partial<GroundAnswers>

const { groundSource, groundCooling, heating } = exampleGroundCooling().installation.hp,
  { minimumGroundC, maximumGroundC, totalLengthM, thermalResistanceMKPerW } = groundSource,
  { supplyWaterC, warmestGroundWaterC } = groundCooling!,
  exampleCop = (heating.performance as unknown as Performance).cop[0][0],
  swing = maximumGroundC - minimumGroundC,
  /** How far the limit lies below the water sent into the floor, as in the example: the exchanger needs a difference. */
  gap = supplyWaterC - warmestGroundWaterC
interface Performance {
  cop: number[][]
  absorbedPowerW: number[][]
}
const tidy = (value: number) => Number(value.toFixed(3))
/** Every value: the ones given, and what is assumed beside them. */
export function groundValues(said: Said): GroundAnswers {
  const { groundWinter: winter, groundSummer: summer, floorLimit: limit } = said,
    floorWater =
      said.floorWater ?? (limit !== undefined && limit >= supplyWaterC ? Math.min(25, limit + gap) : supplyWaterC)
  return {
    pumpCop: said.pumpCop ?? exampleCop,
    probeM: said.probeM ?? totalLengthM,
    // One of the two brings the other along, as far from it as in the example.
    groundWinter: winter ?? (summer === undefined ? minimumGroundC : tidy(summer - swing)),
    groundSummer: summer ?? (winter === undefined ? maximumGroundC : tidy(winter + swing)),
    floorWater,
    floorLimit: limit ?? tidy(floorWater - gap)
  }
}
/** Why these values do not go together, or nothing. */
export function groundTrouble(said: Said) {
  const { groundWinter, groundSummer, floorWater, floorLimit } = groundValues(said)
  if (groundWinter > groundSummer)
    return L(
      `Le sol serait plus froid en fin d’été (${n(groundSummer, 1)}\u00a0°C) qu’en fin d’hiver (${n(groundWinter, 1)}\u00a0°C). Le calcul ne connaît pas ce cas.`,
      `The ground would be colder at the end of summer (${n(groundSummer, 1)}\u00a0°C) than at the end of winter (${n(groundWinter, 1)}\u00a0°C). The calculation does not know that case.`
    )
  if (floorLimit >= floorWater)
    return L(
      `L’eau de la sonde doit être plus froide que celle du plancher : la limite (${n(floorLimit, 1)}\u00a0°C) reste sous l’eau envoyée (${n(floorWater, 1)}\u00a0°C).`,
      `The water from the probe has to be colder than that of the floor: the limit (${n(floorLimit, 1)}\u00a0°C) stays below the water sent into it (${n(floorWater, 1)}\u00a0°C).`
    )
  return undefined
}
/**
 * More heat than any floor of our trials gave to the ground, in W for each m² of cooled floor. Without shutters the rooms
 * give more, and so they do to water below 18 °C. It only decides whether the limit is asked.
 */
const mostHeat = (floorWater: number, shutters: boolean) =>
  (shutters ? 55 : 85) + 4 * Math.max(0, supplyWaterC - floorWater)
export interface CooledFloor {
  areaM2: number
  shutters: boolean
}
/** Whether the water from the probe can come near the limit in this house. Far below it, the limit changes nothing. */
const nearLimit = (
  { groundSummer, probeM, floorWater, floorLimit }: GroundAnswers,
  { areaM2, shutters }: CooledFloor
) => groundSummer + (mostHeat(floorWater, shutters) * areaM2 * thermalResistanceMKPerW) / probeM > floorLimit
/** What is asked about such a heat pump, by what it does to the figures: Cep first, then DH where the floor is cooled. */
export function groundKeys(heat: Ground, said: Said, floor: CooledFloor): GroundKey[] {
  if (heat !== 'ground-cooled') return ['pumpCop', 'groundWinter', 'groundSummer', 'probeM']
  const limit = said.floorLimit !== undefined || nearLimit(groundValues(said), floor)
  return [
    'pumpCop',
    'groundSummer',
    'floorWater',
    ...(limit ? (['floorLimit'] as const) : []),
    'probeM',
    'groundWinter'
  ]
}
/**
 * A probe as deep as usual has ground of nearly one temperature around it all year. A larger difference, or a very cold
 * winter, is what a sensor in the liquid shows while the machine runs. Both limits are our own.
 */
export const looksRunning = (said: Said) => {
  if (said.groundWinter === undefined && said.groundSummer === undefined) return false
  const { groundWinter, groundSummer } = groundValues(said)
  return groundWinter < 7 || groundSummer - groundWinter > 4
}

interface OnGround {
  hp?: {
    source: string
    heating: { performance: Performance }
    groundSource?: { minimumGroundC: number; maximumGroundC: number; totalLengthM: number; source: string }
    groundCooling?: { supplyWaterC: number; warmestGroundWaterC: number; source: string }
  }
}
/** Puts what was said in an installation, in place. Without a word of the visitor it stays what it was. */
export function drill(installation: object, said: Said) {
  const { hp } = installation as OnGround
  if (!hp?.groundSource) return
  const values = groundValues(said),
    has = (...keys: GroundKey[]) => keys.some(key => said[key] !== undefined),
    note = ' · Atelier — values entered by the visitor'
  if (has('pumpCop')) {
    // The whole table for heating in proportion. The machine gives the same heat, with less electricity or with more.
    const { performance } = hp.heating,
      times = values.pumpCop / exampleCop,
      all = (rows: number[][], by: number) => rows.map(row => row.map(value => value * by))
    performance.cop = all(performance.cop, times)
    performance.absorbedPowerW = all(performance.absorbedPowerW, 1 / times)
    hp.source += note
  }
  if (has('probeM', 'groundWinter', 'groundSummer'))
    Object.assign(hp.groundSource, {
      minimumGroundC: values.groundWinter,
      maximumGroundC: values.groundSummer,
      totalLengthM: values.probeM,
      source: hp.groundSource.source + note
    })
  if (hp.groundCooling && has('floorWater', 'floorLimit'))
    Object.assign(hp.groundCooling, {
      supplyWaterC: values.floorWater,
      warmestGroundWaterC: values.floorLimit,
      source: hp.groundCooling.source + note
    })
}
