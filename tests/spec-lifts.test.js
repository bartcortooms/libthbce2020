// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { liftYear } from '../dist/method/core/lifts.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/lifts.json', import.meta.url), 'utf8'))
const tripsPerPerson = 1582.4

function liftOf ({ TechMac, Q, V, H, netage, Cp_connu, Cp_saisi, veille_connue, Pti_saisi, dP1_saisi, T1_saisi, dP2_saisi, T2_saisi }) {
  const first = { dropW: dP1_saisi, afterS: T1_saisi }, second = { dropW: dP2_saisi, afterS: T2_saisi }
  return {
    id: 'lift', kind: TechMac.toUpperCase(), zones: ['z'], loadKg: Q, speedMPerS: V, travelM: H, floors: netage,
    balance: TechMac === 'hydraulic' || Cp_connu === 'no' ? 'DEFAULT' : Cp_saisi,
    standby: veille_connue === 'nothing' ? 'DEFAULT' : { powerW: Pti_saisi, ...(veille_connue === 'power' ? {} : { first }), ...(veille_connue === 'both-steps' ? { second } : {}) }
  }
}
/** Eq. 2282 for zones of flats. */
const tripsOf = ({ C, Q, Q_autres, NB }) => C.reduce((sum, served, z) => sum + (served ? Q / (Q + Q_autres[z]) * tripsPerPerson * NB[z] : 0), 0)

describe('lifts', () => {
  // The library follows the chosen readings, and has the nights and the trips of flats only.
  const compared = cases.filter(({ readings, given, expect: wanted }) => !readings && wanted !== 'refused' && given.Usage.every((usage, z) => usage === '2' || !given.C[z]))

  it('compares enough cases', () => expect(compared.length).toBeGreaterThan(20))
  it.each(compared.map(item => ({ name: item.id, ...item })))('agrees on $name', ({ given, expect: wanted }) => {
    const year = liftYear(liftOf(given), tripsOf(given))
    for (const [ours, theirs] of [[year.starts, wanted.Ndem], [year.movingHoursPerDay, wanted.Tmobh], [year.movingWh, wanted.Etm], [year.stillWh, wanted.Eti]]) {
      expect(Math.abs(ours - theirs)).toBeLessThan(absolute * Math.max(1, Math.abs(theirs)))
    }
  })
})
