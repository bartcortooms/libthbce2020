// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createBbioInternalAirState, createInternalAirState } from '../dist/method/core/ventilation/air-state.js'
import { calculateAssessedHygroResidentialMouth, calculateFixedResidentialMouth } from '../dist/method/core/ventilation/residential-installed-mouth.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/extract-ventilation-of-a-dwelling.json', import.meta.url), 'utf8'))
// A case with `readings` follows an option that neither the specification nor the library takes. The library has no stronger ventilation against heat, and no extraction at low pressure.
const done = cases.filter(({ given, expect: wanted, readings }) => wanted !== 'refused' && !readings && !given.i_rafnoc_active && given.pression === 'high')
const near = (got, wanted) => expect(Math.abs(got - wanted), `${got} for ${wanted}`).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

const HOURS = { manual: 14, timed: 7 }
const OVERRUN = { default: 'UNCERTIFIED', 'self-regulating': 'CERTIFIED_AUTOREGULATING' }
const PER_OUTLET = ['q_spec_rep_conv_pointe', 'debit_de_base', 'q_base_hygiene', 'Qvarep_spec', 'n_manual', 'n_timed', 'composants', 'Cdep_eval']
const outletsOf = g => g.n_manual.map((_, i) => Object.fromEntries(PER_OUTLET.map(name => [name, g[name][i]])))

/** All ducts of the network, for one outlet. In collective housing the default area follows the flow of each outlet. */
function ductsOf(g) {
  if (g.Is_surf_cond_def === '0') return { kind: 'DECLARED', area: g.A_cond_projet, heatedVolumeLeakageFraction: g.Ratfuitevc_projet, airtightnessTestAtReception: 'PERFORMED' }
  if (g.Usage_number === '2') return { kind: 'CONVENTIONAL_COLLECTIVE_SINGLE_FLOW' }
  return { kind: 'CONVENTIONAL_SINGLE_MOUTH', dwellingShab: g.SHAB_gr, heatedVolumeLeakageRatio: { source: 'TABLE61_DEFAULT' } }
}
const NO_DUCTS = { kind: 'DECLARED', area: 0, heatedVolumeLeakageFraction: 0, airtightnessTestAtReception: 'PERFORMED' }

/** The library describes one outlet at a time, so the first one carries the ducts of a network that is given as a whole. */
function draw(g, outlet, index) {
  const ducts = ductsOf(g)
  const common = {
    groupId: 'group', systemId: 'system', mouthId: `outlet ${index}`, systemKind: 'SINGLE_FLOW', direction: 'EXTRACT',
    usage: g.Usage_number === '1' ? 'INDIVIDUAL_HOUSE' : 'COLLECTIVE_HOUSING', leakageClass: g.Cletres === 'DEF' ? 'DEFAULT' : g.Cletres,
    ducts: index === 0 || ducts.kind === 'CONVENTIONAL_COLLECTIVE_SINGLE_FLOW' ? ducts : NO_DUCTS
  }
  if (outlet.debit_de_base === 'hygiene') {
    return calculateFixedResidentialMouth({ ...common, baseFlow: outlet.q_base_hygiene, peakFlow: outlet.q_spec_rep_conv_pointe, overrun: OVERRUN[outlet.composants] })
  }
  return calculateAssessedHygroResidentialMouth({
    ...common,
    assessment: {
      id: 'a', installedCompositionReference: 'a', inletCharacteristicReference: 'a', durationReference: 'a', certification: 'CERTIFIED_HYGRO_COVERED_BY_ASSESSMENT',
      equivalentFlow: outlet.Qvarep_spec, peakFlow: outlet.q_spec_rep_conv_pointe, overrunFactor: outlet.Cdep_eval,
      peakHoursPerWeek: outlet.n_manual * HOURS.manual + outlet.n_timed * HOURS.timed
    }
  })
}

/** The library has a Cdep of an assessment only together with a mean flow of an assessment. */
const described = g => g.n_manual.length > 0 && outletsOf(g).every(o => (o.debit_de_base === 'assessment') === (o.composants === 'evaluation'))
/** It does not choose between the weekly mean and an hourly flow, and refuses an outlet with two flows. */
const twoFlows = g => outletsOf(g).some(o => o.debit_de_base === 'hygiene' && o.q_base_hygiene !== o.q_spec_rep_conv_pointe)
/** It also refuses an assessment without flow, or with a normal flow below 0 or above the high flow, and a house without living area. */
const refused = /derived assessed base flow|derived base exceeds|requires positive/

const total = (g, name) => outletsOf(g).reduce((sum, outlet, index) => sum + draw(g, outlet, index)[name], 0)
const density = g => (g.omega_i_fin < 0 ? createBbioInternalAirState : createInternalAirState)(g.theta_i_fin, g.omega_i_fin).density

describe('spec: air that the installed extract ventilation draws out of a dwelling', () => {
  let compared = 0
  for (const { id, given, expect: wanted } of done.filter(({ given: g }) => described(g))) {
    if (twoFlows(given)) {
      it(`does not choose a flow on ${id}`, () => expect(() => total(given, 'groupFlow')).toThrow(/Variable residential mouth flow|derived|positive/))
      continue
    }
    let library
    try {
      library = { group: total(given, 'signedGroupFlowM3PerHour'), fan: total(given, 'signedFanFlowM3PerHour'), ductsOutside: total(given, 'outsideHeatedVolumeDuctAreaM2') }
    } catch (error) {
      it(`refuses ${id}`, () => expect(error.message).toMatch(refused))
      continue
    }
    compared += 1
    it(`draws the same air on ${id}`, () => {
      near(library.group, wanted.q_spec_repris)
      near(library.fan, wanted.q_repris_cond)
      // The library makes the mass flow inside its air balance. Here only its density is compared.
      near(library.group * density(given) / 3600, wanted.q_m_spec_repris)
      // The library gives the ducts outside the heated volume, not the whole area and the share inside it.
      near(library.ductsOutside, (1 - wanted.Ratfuitevc) * wanted.A_cond_rep)
    })
  }

  it('was compared on enough cases', () => expect(compared).toBeGreaterThanOrEqual(12))
})
