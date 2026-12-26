// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { commonPartsLight } from '../dist/method/core/common-parts-light.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/light-of-common-parts.json', import.meta.url), 'utf8'))

/** The library has the timetable inside, so a case can be compared when some hour of the year has its movement. */
const hours = Array.from({ length: 8760 }, (_, i) => i)
const hourWith = movement => hours.find(i => Math.abs(commonPartsLight(1, i) / 2.19 - movement) < 1e-12)

describe('light of the common parts', () => {
  // The library follows the chosen readings, and asks for this light in flats only.
  const compared = cases.filter(({ readings, given, expect: wanted }) => !readings && wanted !== 'refused' && given.Usage_number === '2')
    .flatMap(({ id, given, expect: wanted }) => given.p_s_mob.map((share, i) => (
      { name: `${id}, hour ${i + 1}`, area: given.SREF_zn, hour: hourWith(share * given.p_a_mob[i]), wanted: wanted.W_cef_ecl_parties_communes[i] }
    ))).filter(({ hour }) => hour !== undefined)

  it('compares enough hours that are not dark', () => expect(compared.filter(({ wanted }) => wanted > 0).length).toBeGreaterThan(5))
  it.each(compared)('agrees on $name', ({ area, hour, wanted }) => {
    expect(Math.abs(commonPartsLight(area, hour) - wanted)).toBeLessThan(absolute * Math.max(1, wanted))
  })
})
