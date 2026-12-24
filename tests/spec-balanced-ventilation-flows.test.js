// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateFixedResidentialMouth } from '../dist/method/core/ventilation/residential-installed-mouth.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/balanced-ventilation-flows.json', import.meta.url), 'utf8'))
// A case with `readings` follows an option that neither the specification nor the library takes. The library has no stronger ventilation against heat.
const done = cases.filter(({ given, expect: wanted, readings }) => wanted !== 'refused' && !readings && !given.i_rafnoc_active)
const near = (got, wanted) => expect(Math.abs(got - wanted), `${got} for ${wanted}`).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const OVERRUN = { default: 'UNCERTIFIED', 'self-regulating': 'CERTIFIED_AUTOREGULATING' }
const PER_TERMINAL = ['q_spec_conv_pointe', 'debit_de_base', 'q_base_hygiene', 'composants']
const terminalsOf = g => g.composants.map((_, i) => Object.fromEntries(PER_TERMINAL.map(name => [name, g[name][i]])))
const NO_DUCTS = { kind: 'DECLARED', area: 0, heatedVolumeLeakageFraction: 0, airtightnessTestAtReception: 'PERFORMED' }

function ductsOf(g) {
  if (g.Is_surf_cond_def === '1') return { kind: 'CONVENTIONAL_SINGLE_MOUTH', dwellingShab: g.SHAB_gr, heatedVolumeLeakageRatio: { source: 'TABLE61_DEFAULT' } }
  return { kind: 'DECLARED', area: g.A_cond_projet, heatedVolumeLeakageFraction: g.Ratfuitevc_projet, airtightnessTestAtReception: 'PERFORMED' }
}

/** The library describes one terminal at a time, so the first one carries the ducts of a side that is given as a whole. */
const move = (g, terminal, index, ducts = ductsOf(g)) => calculateFixedResidentialMouth({
  groupId: 'group', systemId: 'unit', mouthId: `terminal ${index}`, systemKind: 'DOUBLE_FLOW', direction: g.Isouf === '0' ? 'EXTRACT' : 'SUPPLY',
  usage: g.Usage_number === '1' ? 'INDIVIDUAL_HOUSE' : 'COLLECTIVE_HOUSING', leakageClass: g.Cletres === 'DEF' ? 'DEFAULT' : g.Cletres,
  baseFlow: terminal.q_base_hygiene, peakFlow: terminal.q_spec_conv_pointe, overrun: OVERRUN[terminal.composants], ducts: index === 0 ? ducts : NO_DUCTS
})

/** For balanced ventilation the library takes no assessment. */
const described = g => g.composants.length > 0 && terminalsOf(g).every(t => t.debit_de_base === 'hygiene' && t.composants !== 'evaluation')
/** It does not choose between the weekly mean and an hourly flow, and refuses a terminal with two flows. */
const twoFlows = g => terminalsOf(g).some(t => t.q_base_hygiene !== t.q_spec_conv_pointe)
/** Why the library refuses a case, if it does. */
const refusal = g => {
  if (g.Usage_number === '2' && g.Is_surf_cond_def === '1') return /requires DECLARED duct area/
  if (twoFlows(g)) return /Variable residential mouth flow/
  return g.Is_surf_cond_def === '1' && g.SHAB_gr === 0 ? /requires positive/ : undefined
}

describe('spec: volume of air on one side of the balanced ventilation of a dwelling', () => {
  const compared = { 0: 0, 1: 0 }
  for (const { id, given, expect: wanted } of done.filter(({ given: g }) => described(g))) {
    const reason = refusal(given)
    if (reason) {
      it(`the library refuses ${id}`, () => expect(() => terminalsOf(given).map((t, i) => move(given, t, i))).toThrow(/Variable residential mouth flow|requires DECLARED|requires positive/))
      continue
    }
    compared[given.Isouf] += 1
    it(`moves the same air on ${id}`, () => {
      const parts = terminalsOf(given).map((t, i) => move(given, t, i))
      const total = name => parts.reduce((sum, part) => sum + part[name], 0)
      near(total('signedGroupFlowM3PerHour'), wanted.q_spec)
      near(total('signedFanFlowM3PerHour'), wanted.q_cond)
      near(total('ductAreaM2'), wanted.A_cond)
      near(total('outsideHeatedVolumeDuctAreaM2'), (1 - wanted.Ratfuitevc) * wanted.A_cond)
    })
  }
  it('was compared on enough cases of both sides', () => {
    expect(compared[0]).toBeGreaterThanOrEqual(6)
    expect(compared[1]).toBeGreaterThanOrEqual(6)
  })
})
