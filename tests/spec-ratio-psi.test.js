// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateBuildingThermalBridgeRatio } from '../dist/method/indicators/bbio/thermal-bridge-ratio.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/ratio-psi.json', import.meta.url), 'utf8'))
const close = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted)))

/** A house of one group that owns all bridges. A bridge with a reduction of 1 touches the outdoors. */
const library = g => calculateBuildingThermalBridgeRatio({
  id: 'b',
  usage: 1,
  zones: [{ id: 'z', usage: 1, groups: [{ id: 'g', zoneId: 'z' }] }],
  regulatoryReferenceSurface: { value: g.SREF, basis: 'SHAB', scope: { kind: 'whole-building' }, provenance: { source: 'spec', sourceField: 'SREF' } },
  envelope: {
    linearThermalBridges: g.Psi_l.map((psiValue, i) => ({
      id: `l${i}`, groupIds: ['g'], psiValue, length: g.l_l[i], ratioPsiBoundary: g.b_l[i] === 1 ? { kind: 'EXTERIOR' } : { kind: 'OTHER_UNHEATED_SPACE', b: g.b_l[i] }
    }))
  }
})

describe('the heat lost through thermal bridges per square metre of floor', () => {
  for (const { id, given, expect: wanted } of cases) {
    if (wanted === 'refused') {
      it(`refuses ${id}`, () => expect(() => library(given)).toThrow())
      continue
    }
    it(`agrees on ${id}`, () => {
      const found = library(given)
      close(found.linearTransmission, wanted.H_psi, 'H_psi')
      close(found.unroundedRatioPsi, wanted.Ratio_psi, 'Ratio_psi')
    })
  }
})
