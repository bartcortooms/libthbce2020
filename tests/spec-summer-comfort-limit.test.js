// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SimulationMode } from '../dist/method/core/modes/types.js'
import { calculateResidentialDhRawComfortInputs } from '../dist/method/indicators/dh/comfort-inputs.js'
import { UsageType } from '../dist/method/core/building/types.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/summer-comfort-limit.json', import.meta.url), 'utf8'))
const KELVIN = 273.15
const USAGES = { 1: UsageType.SINGLE_FAMILY_HOUSE, 2: UsageType.COLLECTIVE_HOUSING, 3: UsageType.OFFICE }

/** Place of an hour in the year, from its day in UTC and its start in legal time. */
function indexOf (day, start) {
  const inOffset = offset => 24 * (day - 1) + (start - offset + 24) % 24
  const summer = inOffset(2)
  return summer >= 1896 && summer < 7032 ? summer : inOffset(1)
}

/**
 * The library starts from a year of weather, so one year is built in which each case has a day of its own. The weather of a day
 * gives the running mean of the next: 5 × its mean − 4 × the mean before. The cases are sorted, so that no day is out of range.
 */
function library (asked, usage) {
  const sorted = [...asked].sort((a, b) => a.given.theta_rm - b.given.theta_rm)
  const means = Array.from({ length: 365 }, (_, day) => day === 0 ? 0 : sorted[Math.min(day, sorted.length) - 1].given.theta_rm)
  const daily = means.map((mean, day) => day < 364 ? 5 * means[day + 1] - 4 * mean : mean)
  const setpoints = means.map((_, day) => sorted[Math.min(Math.max(day, 1), sorted.length) - 1].given.theta_iifr_plus)
  const year = make => Array.from({ length: 8760 }, (_, hour) => ({ endHour: hour + 1, ...make(Math.floor(hour / 24)) }))
  const { hourlyInputs } = calculateResidentialDhRawComfortInputs({
    mode: SimulationMode.TH_D,
    temperatureBasis: 'SITE_CORRECTED',
    groupId: 'group',
    usage,
    hourlyWeather: year(day => ({ outdoorTemperature: daily[day] + KELVIN })),
    hourlyScenarios: year(day => ({ zoneOccupied: true, occupiedCoolingSetpoint: setpoints[day] + KELVIN }))
  })
  return new Map(sorted.map((item, place) => [item.id, hourlyInputs[indexOf(place + 2, item.given.Hleg_deb)].rawComfortTemperature - KELVIN]))
}

describe('the summer comfort limit', () => {
  // The library knows houses, flats and offices only. It has the limit without the correction for fans. It follows the chosen readings, except that
  // it takes hleg at the start of the hour. The specification takes the end: the two differ in the hours from 6 to 7 and from 22 to 23. Offices have no lower limit at night, so there the two agree.
  const known = cases.filter(({ id, given }) => USAGES[given.Usage_number] && !id.startsWith('refused'))
  const start = known.filter(({ readings }) => readings?.['start-or-end-of-the-hour'] === 'start')
  const chosen = known.filter(({ readings }) => !readings)
  const same = [...chosen.filter(({ given }) => given.Usage_number === '3' || ![6, 22].includes(given.Hleg_deb)), ...start]
  const other = chosen.filter(({ given }) => given.Usage_number !== '3' && [6, 22].includes(given.Hleg_deb))
  const found = new Map(Object.entries(USAGES).flatMap(([number, usage]) =>
    [...library([...same, ...other].filter(({ given }) => given.Usage_number === number), usage)]))

  it('compares most of the cases of homes, and those of offices', () => {
    expect(same.length).toBeGreaterThan(35)
    expect(other.length).toBeGreaterThan(5)
    expect(same.filter(({ given }) => given.Usage_number === '3').length).toBeGreaterThan(5)
  })

  for (const { id, expect: wanted } of same) {
    it(`agrees on ${id}`, () => expect(found.get(id)).toBeCloseTo(wanted.theta_op_conf_ch, 9))
  }

  for (const { id, given, expect: wanted } of other) {
    it(`is an hour later than the specification on ${id}`, () => {
      const byDay = Math.min(wanted.theta_op_inc_max_C1, given.theta_iifr_plus + 2)
      const [inLibrary, inSpecification] = given.Hleg_deb === 6 ? [given.theta_iifr_plus, byDay] : [byDay, given.theta_iifr_plus]
      expect(found.get(id)).toBeCloseTo(inLibrary, 9)
      expect(wanted.theta_op_conf_ch).toBeCloseTo(inSpecification, 9)
    })
  }
})
