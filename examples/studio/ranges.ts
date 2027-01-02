// What each number among the settings can be. A file or a link can hold any value between the ends: the step belongs to
// the slider, and moves no value that nobody touches.
import { officeValues } from './office-house.ts'
import { largestBay } from './model.ts'
import type { Example, NumberSetting } from './types.ts'

export interface Range {
  min: number
  max: number
  step: number
  unit: string
  digits: number
  /** These are kinds that have a number, so that nothing lies between two of them. */
  only?: readonly number[]
}
const range = (min: number, max: number, step: number, unit = '', digits = 0): Range => ({
  min,
  max,
  step,
  unit,
  digits
})
const ranges: Record<NumberSetting, Range> = {
  size: range(40, 200, 1, 'm²'),
  width: range(6, 16, 0.5, 'm', 1),
  bay: range(1, 16, 0.5, 'm²', 1),
  wall: range(0.08, 0.6, 0.01, 'W/(m²·K)', 2),
  roof: range(0.06, 0.5, 0.01, 'W/(m²·K)', 2),
  // Up to single glazing in a metal frame: see `oldWindows` in glazing.ts.
  glass: range(0.7, 6.2, 0.05, 'W/(m²·K)', 2),
  protectedU: range(0.6, 6.2, 0.02, 'W/(m²·K)', 2),
  open: range(0, 100, 5, '%'),
  side: range(0, 100, 5, '%'),
  turn: { ...range(0, 270, 90, '°'), only: [0, 90, 180, 270] },
  inertia: { ...range(1, 5, 1), only: [1, 2, 3, 4, 5] },
  q4: range(0.1, 1.7, 0.05, 'm³/(h·m²)', 2),
  slab: range(0.1, 8, 0.01, 'm²·K/W', 2),
  joint: range(0.1, 1, 0.01, 'W/(m·K)', 2),
  officeSize: { ...range(150, 1000, 1, 'm²'), only: officeValues.officeSize },
  storeys: { ...range(1, 3, 1), only: officeValues.storeys },
  bays: { ...range(20, 55, 1, '%'), only: officeValues.bays }
}
export const numberSettings = Object.keys(ranges) as NumberSetting[]
/** The range of a setting. The large window is smaller in a house of two storeys. */
export const rangeOf = (key: NumberSetting, example?: Example): Range =>
  key === 'bay' && example ? { ...ranges.bay, max: largestBay(example) } : ranges[key]
