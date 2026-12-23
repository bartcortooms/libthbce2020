// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { resolveGroupDailyInertia } from '../dist/method/core/building/thermal-inertia.js'
import { conventionalSiteWe } from '../dist/method/core/climate/weather-humidity.js'
import { calculateEnvelopeRcInjection, calculateSignedEnvelopeRadiation } from '../dist/method/core/solar/opaque-surface-solar.js'
import { HeatTransferCalculator } from '../dist/method/core/thermal-model/heat-transfer.js'
import { VentilationCalculator } from '../dist/method/core/ventilation/ventilation-calculator.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const CLASSES = ['custom', 'very-light', 'light', 'medium', 'heavy', 'very-heavy']

/** The library takes walls, not their total. One element of 1 m² or 1 m carries it, and a negative one has a reduction factor of −1. */
function envelope (g) {
  const size = value => ({ u: Math.abs(value), bTherm: value < 0 ? -1 : 1 })
  const [wall, bridge, window] = [g.H_Th_op, g.H_Th_pt, g.H_TH_b].map(size)
  return [
    { kind: 'opaque', id: 'wall', area: 1, uKBeta: wall.u, bTherm: wall.bTherm },
    { kind: 'linear-bridge', id: 'bridge', length: 1, psi: bridge.u, bTherm: bridge.bTherm },
    { kind: 'bay', id: 'window', area: 1, uSp: window.u, uApFraction: 0, bTherm: window.bTherm }
  ]
}

function exchanges (g) {
  // The library takes m³/h and a density. With 1 kg/m³, 3600 times the mass flow in kg/s is that volume.
  const streams = g.q_entering.map((massFlow, i) => ({
    type: 'mechanical', massFlow, flowRate: massFlow * 3600, airState: { density: 1 }, temperature: g.theta_a[i], humidityRatio: g.omega_a[i]
  }))
  const renewal = streams.reduce((sum, s) => sum + VentilationCalculator.calculateAirRenewalCoefficient(s.flowRate, s.airState, s.humidityRatio), 0)
  const inertia = { inertiaClass: CLASSES.indexOf(g.inertia) }
  // The library refuses entered values beside a class of Table 53. The specification ignores them.
  if (g.inertia === 'custom') inertia.customInertia = { Amq_surf: g.A_mq_surf_entered, Cmq_surf: g.C_mq_surf_entered }
  const { amqSurf, cmqSurf } = resolveGroupDailyInertia({ id: 'group', ...inertia })
  const c = HeatTransferCalculator.calculateCoefficients({ id: 'group', area: g.A_gr, ...inertia }, envelope(g), renewal)
  const radiation = calculateSignedEnvelopeRadiation(g.phi_sh_s_op + g.phi_sh_s_pt, g.phi_sh_vc_op + g.phi_sh_vc_pt, 'test')
  return {
    H_gei: c.Hgei, H_ges: c.Hges, H_gemq: c.Hgem, H_gis: c.Hgis, H_gmqs: c.Hgmqs, amqSurf, cmqSurf,
    // Without entering air the library has no equivalent temperature.
    ...(renewal > 0 && { theta_ei_eq: VentilationCalculator.calculateEquivalentTemperature(streams) }),
    // The library passes the heat of Eq. 344 to the mass, not the temperature theta_em.
    heatOnTheMass: calculateEnvelopeRcInjection(radiation, c.Hgem, c.Hgmqs, 'test', c.zeroExchangeArea, c.eq339Coupling)
  }
}

describe('the exchanges of a group', () => {
  const { absolute, cases: all } = cases('group-exchanges')
  const chosen = all.filter(item => !item.readings)
  // Not compared: theta_es, because the library passes phi_sl to the surface point and never forms the temperature,
  // and A_tparois, which none of the functions called here returns. H_gis is proportional to it.
  const compared = ['H_gei', 'H_ges', 'H_gemq', 'H_gis', 'H_gmqs', 'theta_ei_eq']
  for (const { id, given, expect: wanted } of chosen.filter(item => item.expect !== 'refused')) {
    it(`agrees on ${id}`, () => {
      const found = exchanges(given)
      const near = (value, target, name) => expect(Math.abs(value - target), name).toBeLessThan(absolute * Math.max(1, Math.abs(target)))
      for (const name of compared) if (name in found && name in wanted) near(found[name], wanted[name], name)
      expect('theta_ei_eq' in found).toBe(given.q_entering.some(flow => flow > 0))
      // The library returns the values per m² of floor.
      near(found.amqSurf, wanted.A_mq / given.A_gr, 'A_mq')
      near(found.cmqSurf, wanted.C_mq / given.A_gr, 'C_mq')
      // A reader leaves out what the printed formulas leave without a value.
      if ('H_gemq' in wanted) near(found.heatOnTheMass, wanted.H_gemq * (wanted.theta_em - given.theta_e), 'heatOnTheMass')
    })
  }

  it('refuses walls that conduct exactly as much as the room side', () => {
    const { given } = chosen.find(item => item.id === 'refused-walls-conduct-as-much-as-the-room-side')
    expect(() => exchanges(given)).toThrow('Eq. 339')
  })

  it('keeps the negative humidity that the altitude correction gives', () => {
    const { given } = chosen.find(item => item.id === 'dry-outdoor-air-at-altitude')
    const lowest = Math.min(...given.omega_a.map(Number))
    expect(lowest).toBe(-0.00225)
    expect(conventionalSiteWe(lowest, 'test')).toBe(lowest)
  })

  // Known differences. The library keeps heat and temperature apart, so it can go on where the specification must refuse.
  it('passes the sun through walls that conduct nothing straight to the mass', () => {
    const { given } = chosen.find(item => item.id === 'refused-sun-through-walls-that-conduct-nothing')
    expect(exchanges(given)).toMatchObject({ H_gemq: 0, heatOnTheMass: 59 })
  })

  it('accepts a group without heavy surface', () => {
    const { given } = chosen.find(item => item.id === 'refused-no-heavy-surface')
    expect(exchanges(given)).toMatchObject({ H_gemq: 0, H_gmqs: 0 })
  })
})
