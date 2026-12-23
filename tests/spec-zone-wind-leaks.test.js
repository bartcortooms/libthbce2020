// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { UsageType } from '../dist/method/core/building/types.js'
import {
  calculateZonePermeabilityCoefficients, classifyLossSurface, distributeGroupDefectCoefficients, resolveInfiltrationPressureCoefficients,
  resolveVerticalPermeabilityIndicator, resolveWinterInfiltrationTraversance
} from '../dist/method/core/ventilation/infiltration-calculator.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/zone-wind-leaks.json', import.meta.url), 'utf8'))
// A case with `readings` follows an option that neither the specification nor the library takes.
const done = cases.filter(({ expect: wanted, readings }) => wanted !== 'refused' && !readings)
const sum = values => values.reduce((total, value) => total + value, 0)

/** The uses that the library has, by their number in Table 4. Its own numbers are others. */
const USES = {
  1: UsageType.SINGLE_FAMILY_HOUSE, 2: UsageType.COLLECTIVE_HOUSING, 3: UsageType.OFFICE, 4: UsageType.PRIMARY_EDUCATION, 5: UsageType.SECONDARY_EDUCATION_DAY
}

const near = (got, wanted) => expect(Math.abs(got - wanted), `${got} for ${wanted}`).toBeLessThanOrEqual(absolute)

/** The library takes the area of each group and the permeability after the corrections, which a case gives as an output. */
function leaks (given, wanted) {
  const surfaces = given.A_gr_opv.map((area, i) => ({ facadeAreaM2: area + given.A_baies_v[i], roofAreaM2: given.A_gr_ophh[i] + given.A_baies_h[i] }))
  const zone = { facadeAreaM2: sum(surfaces.map(s => s.facadeAreaM2)), roofAreaM2: sum(surfaces.map(s => s.roofAreaM2)) }
  const total = calculateZonePermeabilityCoefficients(surfaces.map((s, i) => ({ surfaces: s, q4PaSurf: (wanted.Q_4Pa_surf ?? given.Q_4Pa_mesure)[i] })))
  return surfaces.map(own => distributeGroupDefectCoefficients(total, zone, own).coefficients)
}

/** The library is told the height band. It leaves open where exactly 15 m and 50 m belong, so the band here follows the specification. */
const height = given => given.h_plancher + given.h_zone / 2
const band = height => height <= 15 ? 'BELOW_15_M' : height > 50 ? 'ABOVE_50_M' : 'FROM_15_TO_50_M'

describe('spec: wind pressure coefficients and leakage of a zone', () => {
  for (const { id, given, expect: wanted } of done) {
    if (wanted.C_def_facade) {
      it(`shares out the leaks of ${id}`, () => leaks(given, wanted).forEach((own, i) => {
        near(own.facadeWindwardLow + own.facadeWindwardHigh + own.facadeLeewardLow + own.facadeLeewardHigh, wanted.C_def_facade[i])
        if (wanted.C_def_toit) near(own.roof ?? 0, wanted.C_def_toit[i])
      }))
    }

    // The library refuses normal shelter above 50 m, where Table 23 has only an open site. See the reading above-fifty-metres.
    const crossing = wanted.delta_trav_zone === 1
    if (wanted.Cp_v) {
      it(`has the pressure coefficients of ${id}`, () => {
        const read = () => resolveInfiltrationPressureCoefficients('average', crossing, band(height(given)))
        if (crossing && height(given) > 50) {
          expect(read).toThrow(/Ouvert/)
          return
        }
        wanted.Cp_v.forEach((windward, i) => expect(read()).toEqual({ windward, leeward: wanted.Cp_s[i], roof: wanted.Cp_t[i] }))
      })
    }

    const usage = USES[given.Usage_number]
    if (usage === undefined || wanted.delta_trav_zone === undefined || wanted.delta_permea_verticale === undefined) continue
    it(`lets air cross and rise alike in ${id}`, () => {
      const declared = usage === UsageType.COLLECTIVE_HOUSING ? given.logements_traversants_ete * given.portes_detalonnees === 1 : undefined
      expect(resolveWinterInfiltrationTraversance(usage, declared)).toBe(crossing)
      expect(resolveVerticalPermeabilityIndicator(usage, given.h_zone)).toBe(wanted.delta_permea_verticale)
    })
  }

  it('reads the row for an open site above 50 m as the specification does', () => {
    const { expect: wanted } = done.find(({ id }) => id === 'offices-just-above-50-m')
    expect(resolveInfiltrationPressureCoefficients('exposed', true, 'ABOVE_50_M')).toEqual({ windward: wanted.Cp_v[0], leeward: wanted.Cp_s[0], roof: wanted.Cp_t[0] })
  })

  // The other sheets, and so the specification, count exactly 30° from the vertical as a facade. See the reading exactly-thirty-degrees.
  it('refuses a wall at exactly 30° from the vertical', () => {
    expect(classifyLossSurface(61, 'wall')).toBe('facade')
    expect(classifyLossSurface(59, 'wall')).toBe('roof')
    expect(() => classifyLossSurface(60, 'wall')).toThrow(/exactly 30/)
  })

  it('refuses the uses that it does not have', () => expect(() => resolveWinterInfiltrationTraversance(8)).toThrow(/not supported/))

  it('refuses a negative permeability', () => {
    const { given } = cases.find(({ id }) => id === 'refused-negative-permeability')
    expect(() => leaks(given, { Q_4Pa_surf: given.Q_4Pa_mesure })).toThrow(/non-negative/)
  })
})
