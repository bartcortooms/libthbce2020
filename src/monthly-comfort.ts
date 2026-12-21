import type { ComfortHour } from './method/simulation/comfort-hour.js'

/** One UTC calendar month of the comfort year. The three counts include equality. */
export interface MonthlyComfort {
  readonly occupiedAdaptiveHours: number
  readonly hoursAtOrAboveComfort: number
  readonly hoursAtOrAboveComfortPlusOneDegree: number
  readonly hoursAtOrAboveComfortPlusTwoDegrees: number
  /** Greatest positive excess over the corrected threshold. Earliest UTC index wins a tie. */
  readonly peak: {
    readonly hour: number
    readonly legalHour: number
    readonly operativeC: number
    readonly correctedComfortC: number
    readonly excessK: number
  } | null
  /** Earliest longest run of strictly positive DH within this month. Both UTC indices are inclusive. */
  readonly longestEpisode: {
    readonly firstHour: number
    readonly lastHour: number
    readonly degreeHours: number
  } | null
}

// Called once per consecutive weather hour by the annual recorder. Keep the actual
// Eq. 2549–2552 increments, including exact threshold ties that contribute zero DH.
export function comfortMonth() {
  let degreeHours = 0
  let occupiedAdaptiveHours = 0
  let atLimit = 0, plusOne = 0, plusTwo = 0
  let peak: MonthlyComfort['peak'] = null
  let longest: MonthlyComfort['longestEpisode'] = null
  let current: MonthlyComfort['longestEpisode'] = null

  function add(row: ComfortHour) {
    if (row.occupied && row.adaptiveComfortPeriod) occupiedAdaptiveHours++
    atLimit += row.hoursAtOrAboveComfort
    plusOne += row.hoursAtOrAboveComfortPlusOneDegree
    plusTwo += row.hoursAtOrAboveComfortPlusTwoDegrees
    degreeHours += row.degreeHours
    if (row.degreeHours === 0) {
      current = null
      return
    }

    // One-hour steps make the positive contribution numerically equal to the excess in K.
    if (peak === null || row.degreeHours > peak.excessK) {
      peak = {
        hour: row.hour, legalHour: row.legalHour, operativeC: row.operativeC,
        correctedComfortC: row.correctedComfortC, excessK: row.degreeHours
      }
    }
    current = {
      firstHour: current === null ? row.hour : current.firstHour,
      lastHour: row.hour,
      degreeHours: current === null ? row.degreeHours : current.degreeHours + row.degreeHours
    }
    if (longest === null || current.lastHour - current.firstHour > longest.lastHour - longest.firstHour) {
      longest = current
    }
  }

  function finish(): { dh: number, comfort: MonthlyComfort } {
    return { dh: degreeHours, comfort: {
      occupiedAdaptiveHours, hoursAtOrAboveComfort: atLimit,
      hoursAtOrAboveComfortPlusOneDegree: plusOne, hoursAtOrAboveComfortPlusTwoDegrees: plusTwo,
      peak, longestEpisode: longest
    } }
  }

  return { add, finish }
}
