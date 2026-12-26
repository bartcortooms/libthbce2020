// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { UsageType } from '../dist/method/core/building/types.js'
import { createBbioInternalAirState, createConventionalExternalAirState, createExternalAirState, createInternalAirState, createSupplyAirState } from '../dist/method/core/ventilation/air-state.js'
import { resolveDefectHeights } from '../dist/method/core/ventilation/infiltration-calculator.js'
import { solveZoneAirflow } from '../dist/method/core/ventilation/zone-airflow.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/zone-air-balance.json', import.meta.url), 'utf8'))
const sum = values => values.reduce((total, value) => total + value, 0)

/** The library wants an absent inlet declared absent, and grouped inlets only where there are several groups. */
function inlets (g) {
  const several = g.M.length > 1
  const fixed = g.regulation === 'fixed'
  const kind = fixed ? 'fixed-exterior' : 'pressure-regulating-exterior'
  const own = g.M.map((module, i) => module === 0 && (fixed || g.M_prime[i] === 0)
    ? { groupId: `g${i}`, kind: 'none' }
    : { groupId: `g${i}`, kind, module, reverseFlowFactor: g.r[i], ...(!fixed && { highPressureModule: g.M_prime[i] }) })
  if (own.every(item => item.kind === 'none')) return 'none'
  const zone = { usage: 'INDIVIDUAL_HOUSE', zoneHeight: g.h_zone, ...(!fixed && { lowerThresholdPa: g.dP_1, upperThresholdPa: g.dP_2 }) }
  return several ? { kind: `group-${kind}`, ...zone, groups: own } : { ...own[0], ...zone }
}

/** The library takes the volumes of the fans. With the density of the air they move, a mass gives that volume. */
function solve (g) {
  const usage = g.delta_permea_verticale === 0 ? UsageType.SINGLE_FAMILY_HOUSE : UsageType.OFFICE
  const heights = resolveDefectHeights(usage, g.h_zone)
  const supplyAir = createSupplyAirState(20, 0)
  const groups = g.M.map((_, i) => {
    const air = (g.omega_i_fin[i] < 0 ? createBbioInternalAirState : createInternalAirState)(g.theta_i_fin[i], g.omega_i_fin[i])
    const quarter = g.C_def_facade[i] / 4
    return {
      geometry: {
        groupId: `g${i}`,
        zoneId: 'zone',
        heights,
        pressureCoefficients: { windward: g.Cp_v[i], leeward: g.Cp_s[i], roof: g.Cp_t[i] },
        coefficients: { facadeWindwardLow: quarter, facadeWindwardHigh: quarter, facadeLeewardLow: quarter, facadeLeewardHigh: quarter, roof: g.C_def_toit[i] }
      },
      previous: { groupId: `g${i}`, endHour: 0, air },
      mechanical: {
        kind: 'explicit',
        supplyAir,
        supplyFlow: g.q_m_spec_souffle[i] * 3600 / supplyAir.density,
        extractFlow: -g.q_m_spec_repris[i] * 3600 / air.density
      }
    }
  })
  const result = solveZoneAirflow({
    solvePurpose: sum(g.C_def_facade) + sum(g.C_def_toit) > 0 ? 'INSTALLED_C_D' : 'BBIO',
    zoneId: 'zone',
    hour: 1,
    hall: groups.length > 1 ? 'fictitious' : 'none',
    airInlets: inlets(g),
    siteAltitude: g.z,
    floorAboveGround: g.h_plancher,
    // Humidity just below 0 comes from the altitude correction. The library has other functions for it.
    externalAir: (g.we < 0 ? createConventionalExternalAirState : createExternalAirState)(g.theta_ext, g.we),
    windSpeed: g.V_ventc,
    groups
  })
  const each = pick => result.groups.map(pick)
  const flows = parts => parts.map(part => part.massFlow)
  const entering = parts => sum(flows(parts).map(flow => Math.max(flow, 0)))
  const leaving = parts => sum(flows(parts).map(flow => Math.min(flow, 0)))
  return {
    P_ib: result.pibPa,
    rho_int: groups.map(group => group.previous.air.density),
    q_m_def: each(group => sum(flows(group.components))),
    q_m_EA: each(group => sum(flows(group.passiveInlets))),
    q_m_hall: each(group => group.hallMassFlow),
    q_m_neuf_EA: each(group => entering(group.passiveInlets)),
    q_m_neuf_def: each(group => entering(group.components)),
    q_m_neuf: each(group => entering(group.passiveInlets) + entering(group.components)),
    q_m_traversant: each(group => leaving(group.passiveInlets) + leaving(group.components)),
    Q_v_def_entr: each(group => group.volumeFlowTotals.leakageEnteringM3PerH),
    Q_v_def_sort: each(group => group.volumeFlowTotals.leakageLeavingM3PerH),
    Q_v_EA_entr: each(group => group.volumeFlowTotals.inletEnteringM3PerH),
    Q_v_EA_sort: each(group => group.volumeFlowTotals.inletLeavingM3PerH)
  }
}

/** What the library cannot be given, apart from what both refuse. */
function outsideTheLibrary (g) {
  if (inlets(g) !== 'none') {
    if (g.T_AN.some(temperature => temperature !== g.theta_ext)) return 'inlets behind a buffer space'
    if (g.delta_permea_verticale === 1) return 'inlets in a zone with vertical air transfer'
  }
  return g.h_zone === 0 ? 'a zone of height zero' : undefined
}

/** The library counts heights from the floor of the zone, the specification from sea level (AMB-170). */
const aboveSeaLevel = g => g.z + g.h_plancher !== 0
const fromTheFloor = ({ readings }) => Object.keys(readings).length === 1 && readings['origin-of-the-altitudes'] === 'from-the-floor'

describe('the pressure and the air flows of a zone', () => {
  // The library follows the chosen reading of every ambiguity but one, so it is not compared with the others.
  // H_v_def is left out: the library does not calculate it.
  for (const { id, given, readings, expect: wanted } of cases.filter(item => !item.readings || fromTheFloor(item))) {
    if (![0, 1].includes(given.delta_permea_verticale)) {
      it.skip(`${id}: the library derives the indicator and cannot be given another value`, () => {})
      continue
    }
    if (id === 'refused-no-leaks-with-self-regulating-inlets') {
      it.skip(`${id}: the library solves the zones among these that have one solution`, () => {})
      continue
    }
    if (wanted === 'refused') {
      it(`refuses ${id}`, () => expect(() => solve(given)).toThrow())
      continue
    }
    const gap = outsideTheLibrary(given)
    if (gap) {
      it.skip(`${id}: the library cannot take ${gap}`, () => {})
      continue
    }
    const otherOrigin = !readings && aboveSeaLevel(given)
    if (otherOrigin && given.M.length > 1) {
      it.skip(`${id}: the library counts heights from the floor of the zone`, () => {})
      continue
    }
    it(`agrees on ${id}`, () => {
      const found = solve(given)
      // In a zone of one group the origin moves this pressure and no flow.
      if (otherOrigin) delete found.P_ib
      for (const name of Object.keys(found).filter(key => key in wanted)) {
        const [a, b] = [found[name], wanted[name]].map(value => [value].flat())
        expect(a.length, name).toBe(b.length)
        a.forEach((value, i) => expect(Math.abs(value - b[i]), `${name} ${i}`).toBeLessThan(absolute * Math.max(1, Math.abs(b[i]))))
      }
    })
  }
})
