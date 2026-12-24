// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { getTertiaryConventionalFlows } from '../dist/method/core/ventilation/conventional-ventilation-flows.js'
import { resolveResidentialBbioVentilationFlows } from '../dist/method/core/ventilation/residential-bbio-ventilation.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/bbio-ventilation-flows.json', import.meta.url), 'utf8'))
const near = (got, wanted) => expect(Math.abs(got - wanted), `${got} for ${wanted}`).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

// The library has the conventional flows of these three uses only.
const uses = { 3: 'office', 4: 'primary_education', 5: 'secondary_education' }
const isHome = ({ Usage_number: use }) => use === '1' || use === '2'

const homeFlows = g => resolveResidentialBbioVentilationFlows('g', [{
  systemId: 's', groupId: 'g',
  supply: { base: g.q_spec_souffle_conv_base, peak: g.q_spec_souffle_conv_pointe },
  extract: { base: g.q_spec_rep_conv_base, peak: g.q_spec_rep_conv_pointe }
}])

/** The library counts the extracted air as positive and has one flow for both directions outside homes. */
const flows = g => {
  if (isHome(g)) return homeFlows(g)
  const { qMaxOccupied, qMinUnoccupied } = getTertiaryConventionalFlows(uses[g.Usage_number], g.SREF_gr)
  const flow = g.I_vent > 0 ? qMaxOccupied : qMinUnoccupied
  return { supply: flow, extract: flow }
}

describe('spec: volume of air that ventilation moves in the Bbio calculation', () => {
  // A case with `readings` follows an option that neither the specification nor the library takes.
  for (const { id, given, expect: wanted } of cases.filter(({ given: g, expect: e, readings }) => e !== 'refused' && !readings && (isHome(g) || uses[g.Usage_number]))) {
    it(`moves the same air on ${id}`, () => {
      const { supply, extract } = flows(given)
      if (wanted.q_spec_souffle !== undefined) near(supply, wanted.q_spec_souffle)
      if (wanted.q_spec_repris !== undefined) near(-extract, wanted.q_spec_repris)
    })
  }

  // The library has no input for the hours at the high flow of the installed devices (Dugd_projet).
  for (const { id, given } of cases.filter(({ given: g, expect: e }) => e === 'refused' && g.Dugd_projet >= 0 && g.Dugd_projet <= 168 && (isHome(g) || g.SREF_gr <= 0))) {
    it(`stops on ${id}`, () => expect(() => flows(given)).toThrow(/non-negative|positive finite area/))
  }
})
