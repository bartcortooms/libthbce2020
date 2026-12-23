// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateResidentialCoolingForfait } from '../dist/method/indicators/cep/residential-carrier-cep.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/cooling-lump-sum.json', import.meta.url), 'utf8'))

// The library knows the lump sum of one uncooled group of a house or flat, with 1250 °C.h as its high threshold.
// It gives no lump sum for a cooled group elsewhere: convertResidentialCarrierCep, compared in spec-cep-of-a-building.test.js.
const groups = cases.filter(({ expect: wanted, readings }) => !readings && wanted !== 'refused').flatMap(({ id, given, expect: wanted }) =>
  given.DH.map((dh, i) => ({
    id: given.DH.length > 1 ? `${id}, group ${i + 1}` : id, dh, zone: given.zone_climatique, altitude: given.Alt,
    known: ['1', '2'].includes(given.Usage_number[i]) && given.Groupe_is_climatise[i] === 0 && given.Seuil_haut[i] === 1250,
    wanted: wanted.Cef_fr_elec_refroidissement[i]
  }))).filter(({ known, altitude }) => known && altitude >= 0)
const onALimit = ({ altitude, dh }) => (altitude === 400 || altitude === 800) && dh > 350

describe('the lump sum for cooling', () => {
  it.each(groups.filter(group => !onALimit(group)))('agrees on $id', ({ dh, zone, altitude, wanted }) => {
    const { finalKwhPerM2 } = calculateResidentialCoolingForfait(dh, zone, altitude)
    expect(Math.abs(finalKwhPerM2 - wanted)).toBeLessThan(absolute * Math.max(1, wanted))
  })

  // The reading exactly-400-or-800-metres: Table 336 has both limits in two columns. The library gives no answer there.
  it.each(groups.filter(onALimit))('is refused by the library on $id', ({ dh, zone, altitude }) => {
    expect(() => calculateResidentialCoolingForfait(dh, zone, altitude)).toThrow('overlaps')
  })
})
