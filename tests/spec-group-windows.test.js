// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateEnvelopeTransmission } from '../dist/method/core/thermal-model/envelope-transmission.js'
import { calculateZoneEnvelopeSurfaceRecaps } from '../dist/method/simulation/winter-envelope-losses.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const directions = { sud: 'south', nord: 'north', ouest: 'west', est: 'east' }

/** The library calculates each window's conductance from its area, U and buffer factor. An area of 1 m² and a factor of 1 or -1 give back the one in the case. */
const bay = (H, i) => ({ kind: 'bay', id: `window-${i}`, area: 1, uSp: Math.abs(H), uApFraction: 0, bTherm: H < 0 ? -1 : 1 })

/** One zone that holds this group alone. */
function areas (g) {
  const bays = g.A_b.map((areaM2, i) => ({ areaM2, inclinationDegrees: g.beta_b[i], orientation: g.alpha_b[i] }))
  return calculateZoneEnvelopeSurfaceRecaps([{ zoneId: 'zone', groups: [{ groupId: 'group', opaque: [], bays }] }], undefined)[0].bayOrientation.groups[0]
}

// The library adds up the heat and the light of the windows inside its hourly loop, out of reach here. It has no types of
// window: it treats every room as an ordinary one, which is type 2.
const outOfReach = /^(F_|Flt)/
const refusedElsewhere = ['refused-fourth-type', 'refused-negative-sunlight', 'refused-negative-light']

describe('the windows of a group', () => {
  const { absolute, cases: all } = cases('group-windows')
  const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))
  // A known difference. The library multiplies the share of a direction by the area of all windows, as printed, and gives
  // the area that really faces that way beside it. So it is compared with the chosen option and with the printed one.
  const asPrinted = readings => readings !== undefined && Object.keys(readings).length === 1 && readings['area-by-direction'] === 'as-printed'
  // Everywhere else but at the divisions by zero the library follows the chosen reading, so the other options are left out.
  for (const { id, given, expect: wanted, readings } of all.filter(item => (!item.readings || asPrinted(item.readings)) && !refusedElsewhere.includes(item.id))) {
    if (wanted === 'refused') {
      it(`gives no areas by direction for ${id}`, () => {
        const { total, cardinals } = areas(given)
        expect(total.status === 'unavailable' || Object.values(cardinals).every(c => c.status === 'unavailable')).toBe(true)
      })
      continue
    }
    it(`agrees on ${id}`, () => {
      const compared = ['H_TH_b', 'A_baies', 'A_baies_v', 'A_baies_h', 'part_baies_horiz', ...Object.keys(directions).flatMap(d => [`part_baies_${d}`, `A_baies_${d}`])]
      expect(Object.keys(wanted).filter(name => !outOfReach.test(name)).sort()).toEqual(compared.sort())
      close(calculateEnvelopeTransmission(given.H_ges_b.map(bay)).HTH_b, wanted.H_TH_b, 'H_TH_b')
      const found = areas(given)
      close(found.total.areaM2, wanted.A_baies, 'A_baies')
      close(found.vertical.areaM2, wanted.A_baies_v, 'A_baies_v')
      close(found.horizontal.areaM2, wanted.A_baies_h, 'A_baies_h')
      // A known difference. Where a share would divide by zero, the library says that there is none and the specification says 0.
      if (wanted.A_baies === 0) expect(found.horizontalAtZero.status).toBe('unavailable')
      else close(found.horizontalAtZero.fraction, wanted.part_baies_horiz, 'part_baies_horiz')
      for (const [name, direction] of Object.entries(directions)) {
        const one = found.cardinals[direction]
        if (wanted.A_baies_v === 0) expect(one.status, name).toBe('unavailable')
        else {
          close(one.verticalFraction, wanted[`part_baies_${name}`], `part_baies_${name}`)
          close(asPrinted(readings) ? one.areaM2 : one.verticalSectorAreaM2, wanted[`A_baies_${name}`], `A_baies_${name}`)
        }
      }
    })
  }
})
