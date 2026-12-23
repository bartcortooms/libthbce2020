// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateExteriorInletFlow } from '../dist/method/core/ventilation/exterior-inlet.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/air-inlets.json', import.meta.url), 'utf8'))

/** The library also wants an owner and a height, which do not affect the flow, and returns m³/h where the specification has m³/s. */
function flow (g) {
  const inlet = { usage: 'INDIVIDUAL_HOUSE', groupId: 'g', zoneHeight: 2.5, module: g.M, reverseFlowFactor: g.r }
  const regulation = { highPressureModule: g.M_prime, lowerThresholdPa: g.dP_1, upperThresholdPa: g.dP_2 }
  return calculateExteriorInletFlow(g.regulation === 'fixed'
    ? { kind: 'fixed-exterior', ...inlet }
    : { kind: 'pressure-regulating-exterior', ...inlet, ...regulation }, g.dP) / 3600
}

describe('the flow through one air inlet', () => {
  // The library follows the chosen reading of every ambiguity, so it is not compared with the others.
  for (const { id, given, expect: wanted } of cases.filter(item => !item.readings)) {
    if (given.regulation === 'fixed' && given.M === 0) {
      it(`differs on ${id}: the library wants an absent inlet to be declared absent`, () => {
        expect(wanted.q_v_EA).toBe(0)
        expect(() => flow(given)).toThrow('declare none for absence')
      })
    } else if (wanted === 'refused') {
      it(`refuses ${id}`, () => expect(() => flow(given)).toThrow())
    } else {
      it(`agrees on ${id}`, () => expect(Math.abs(flow(given) - wanted.q_v_EA)).toBeLessThan(absolute))
    }
  }

  // The solver needs this. A case holds one pressure difference, so it cannot show it.
  it('never falls and never jumps as the pressure difference rises', () => {
    const inlet = cases.find(item => item.id === 'straight-piece').given
    const flows = Array.from({ length: 20001 }, (_, i) => flow({ ...inlet, dP: (i - 5000) / 100 }))
    const steps = flows.slice(1).map((value, i) => value - flows[i])
    expect(Math.min(...steps)).toBeGreaterThan(0)
    // The steepest step is the one that leaves zero, where the curve is a square root.
    expect(Math.max(...steps)).toBe(steps[5000])
  })
})
