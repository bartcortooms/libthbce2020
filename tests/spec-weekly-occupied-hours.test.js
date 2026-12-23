// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { expect, it } from 'vitest'
import { UsageType } from '../dist/method/core/building/types.js'
import { referenceWeekOccupiedHours } from '../dist/method/core/internal-gains/conventional-scenario.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/weekly-occupied-hours.json', import.meta.url), 'utf8'))

// The library has the weeks of homes and offices built in. These two cases have the same number of hours a day.
it.each([
  ['people-at-work-by-day', UsageType.SINGLE_FAMILY_HOUSE],
  ['offices-five-days-of-ten-hours', UsageType.OFFICE]
])('the occupied hours of a week agree on %s', (name, usage) => {
  expect(referenceWeekOccupiedHours(usage)).toBe(cases.find(({ id }) => id === name).expect.Nb_h_occ_ref)
})
