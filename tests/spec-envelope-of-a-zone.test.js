// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  calculateEnvelopePermeabilityReport, calculateZoneEnvelopeSurfaceRecaps, calculateZoneLinearBridgeLengthRecaps, calculateZonePermeabilityAreaRecaps
} from '../dist/method/simulation/winter-envelope-losses.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/envelope-of-a-zone.json', import.meta.url), 'utf8'))
const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))
const asked = cases.filter(({ expect: wanted, readings }) => !readings && wanted !== 'refused')
const sum = values => values.reduce((total, value) => total + value, 0)

/** The library starts from single walls and windows, so each area of a group becomes one of them. */
const groups = g => g.SREF_gr.map((_, i) => ({
  groupId: `g${i}`,
  opaque: [[g.A_gr_ophh[i], 0], [g.A_gr_opv[i], 90], [g.A_gr_ophb[i], 180]].map(([areaM2, inclinationDegrees]) => ({ areaM2, inclinationDegrees })),
  bays: [
    ...[[g.A_baies_sud[i], 0], [g.A_baies_ouest[i], 90], [g.A_baies_nord[i], 180], [g.A_baies_est[i], 270]]
      .map(([areaM2, orientation]) => ({ areaM2, inclinationDegrees: 90, orientation })),
    { areaM2: g.A_baies_h[i], inclinationDegrees: 30, orientation: 0 }
  ]
}))

function library (g) {
  const area = new Map([['z', sum(g.SREF_gr)]])
  const bridges = g.L_gr_pt.map((length, i) => ({ groupId: `g${i}`, lengthsM: [length] }))
  // One leak per zone in the library. Eq. 2401 weighs zones as Eq. 2400 weighs groups, so each group stands for a zone.
  const leaks = g.Q_4Pa_surf.map((effectiveQ4PaSurf, i) => ({
    zoneId: `z${i}`, effectiveQ4PaSurf, groups: [{ groupId: `g${i}`, permeabilityAreaM2: g.A_gr_ophh[i] + g.A_gr_opv[i] + g.A_baies[i] }]
  }))
  return {
    recap: calculateZoneEnvelopeSurfaceRecaps([{ zoneId: 'z', groups: groups(g) }], area)[0],
    length: calculateZoneLinearBridgeLengthRecaps([{ zoneId: 'z', groups: bridges }], area)[0],
    permeable: calculateZonePermeabilityAreaRecaps([{ zoneId: 'z', effectiveQ4PaSurf: 1, groups: leaks.flatMap(zone => zone.groups) }], area)[0],
    leak: calculateEnvelopePermeabilityReport(leaks).building
  }
}

describe('the areas, windows and air tightness of a zone', () => {
  it('compares most of the cases', () => expect(asked.length).toBeGreaterThan(20))

  for (const { id, given, expect: wanted } of asked) {
    it(`agrees on ${id}`, () => {
      const { recap, length, permeable, leak } = library(given)
      if (permeable.area.permeabilityAreaM2 === 0) expect(leak.status).toBe('unavailable')
      else if (leak.status === 'available') close(leak.effectiveQ4PaSurf, wanted.Q4Pa_surf_zn, 'Q4Pa_surf_zn')
      // For a whole building the sheet defines only that one.
      if (!('A_op_zn' in wanted)) return
      // The library leaves out the ratio of all opaque walls, because the page prints another one in its place.
      close(recap.opaque.areaM2, wanted.A_op_zn, 'A_op_zn')
      const areas = { A_opv: recap.verticalOpaque, A_ophh: recap.upperOpaque, A_ophb: recap.lowerOpaque, A_T: recap.envelope, A_baies: recap.bays }
      for (const [name, { total, perReferenceSurface }] of Object.entries(areas)) {
        close(total.areaM2, wanted[`${name}_zn`], `${name}_zn`)
        close(perReferenceSurface.areaPerReferenceSurface, wanted[`${name}_surf_zn`], `${name}_surf_zn`)
      }
      close(length.total.lengthM, wanted.L_PT_zn, 'L_PT_zn')
      close(length.perReferenceSurface.lengthPerReferenceSurface, wanted.L_PT_surf_zn, 'L_PT_surf_zn')
      close(permeable.area.permeabilityAreaM2, wanted.A_T_perm_zn, 'A_T_perm_zn')
      close(permeable.area.areaPerReferenceSurface, wanted.A_T_perm_surf_zn, 'A_T_perm_surf_zn')
    })
  }

  // The library spreads the roof windows of a group over its directions, and needs vertical windows in every group.
  const directed = asked.filter(({ given: g }) => g.A_baies_h.every(area => area === 0) && g.A_baies_v.every(area => area > 0))
  it('compares the directions in several cases', () => expect(directed.length).toBeGreaterThan(5))
  for (const { id, given, expect: wanted } of directed) {
    it(`agrees on the directions of the windows in ${id}`, () => {
      const { fractions } = library(given).recap.bayOrientation
      for (const [there, here] of [['south', 'sud'], ['north', 'nord'], ['west', 'ouest'], ['east', 'est']]) {
        close(fractions[there].fraction, wanted[`Part_baies_${here}_zn`], here)
      }
    })
  }
})
