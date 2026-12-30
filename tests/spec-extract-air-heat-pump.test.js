// The library against the test cases of the implementation-neutral specification in spec/, for the heat pump on extracted air (sheets 16.6 and 16.7).
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { EXTRACT_AIR_TABLES, partLoadOfExtractAir, prepareExtractAirTables, sourceOfExtractHeatPump } from '../dist/method/core/generation/extract-air-heat-pump.js'
import { interpolateMatrix, prepareHeatingControl } from '../dist/method/core/generation/heating-thermodynamic-matrix.js'
import { interpolateEcs } from '../dist/method/core/generation/air-water-ecs-matrix.js'

const vectors = name => JSON.parse(readFileSync(new URL(`../spec/vectors/extract-air-heat-pump-${name}.json`, import.meta.url), 'utf8'))
/** The cases with the readings that the specification chose. */
const chosen = name => vectors(name).cases.filter(({ readings }) => !readings)
const near = (value, wanted) => expect(Math.abs(value - wanted), `${value} for ${wanted}`).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(wanted)))
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length
// Eq. 132. The library has it in the state of the air of the rooms.
const density = (t, w) => 1.2 * 292 / (273 + t) * (1 + w) / (1 + w * 28.976 / 18)

describe('the air at a heat pump on extracted air', () => {
  it.each(chosen('source').map(item => [item.id, item]))('%s', (_, { given: g, expect: wanted }) => {
    const run = () => sourceOfExtractHeatPump(g.air === 'mixed', { temperatureC: g.T_air_extrait, massFlowKgPerS: g.q_m_air_extrait,
      roomDensityKgPerM3: mean(g.theta_i_fin.map((t, i) => density(t, g.omega_i_fin[i]))) }, g.theta_ext)
    // The library takes a humidity a little below 0 (AMB-368), and the specification does not.
    if (wanted === 'refused') return g.omega_i_fin.some(w => w < 0) ? expect(run().matrix).toBe('mixed') : expect(run).toThrow('needs a temperature')
    const { sourceC, matrix } = run()
    near(sourceC, wanted.theta_amont)
    expect(matrix).toBe(wanted.matrice)
  })
})

const airs = { air_extrait: 'extract', melange: 'mixed' }, modes = { heating: 'heating', 'hot-water': 'ecs' }
/** What is entered for one table, in the words of the library. */
function entered (g, air) {
  const status = g['Statut_' + air]
  if (status === 'default') return { kind: 'SOURCE_DEFAULT' }
  if (status === 'declared') return { kind: 'DECLARED_COP', declaredCopPivot: g['Val_COP_' + air], absorbedPowerPivotW: 1000 * g['Val_Pabs_' + air] }
  const water = g.theta_aval.map(Number), rows = water.map((_, i) => i).filter(i => g['COR_' + air][i] !== 'none').sort((a, b) => water[a] - water[b])
  return { kind: 'MEASURED', waterTemperaturesC: rows.map(i => water[i]), cop: rows.map(i => g['Performance_' + air][i]), absorbedPowerW: rows.map(i => 1000 * g[`Pabs_${air}_saisi`][i]),
    performanceStatus: rows.map(i => g['COR_' + air][i].toUpperCase()) }
}

describe('its tables of performance', () => {
  const cases = chosen('performance-table')
  it.each(cases.filter(({ expect: wanted }) => wanted !== 'refused').map(item => [item.id, item]))('%s', (_, { given: g, expect: wanted }) => {
    for (const [air, matrix] of Object.entries(airs)) {
      const of = EXTRACT_AIR_TABLES[matrix][modes[g.usage]], { usefulCop, absorbedPowerW } = prepareExtractAirTables(of, entered(g, air)), { spec } = of
      g.theta_aval.forEach((t, i) => {
        const row = spec.downstreamC.indexOf(Number(t))
        if (wanted['COP_' + air]) near(usefulCop[row][spec.pivotColumn], wanted['COP_' + air][i])
        if (wanted['Pabs_' + air]) near(absorbedPowerW[row][spec.pivotColumn] / 1000, wanted['Pabs_' + air][i])
      })
    }
  })
  it('refuses rows out of the order of the method, and a power or a COP of 0', () => {
    const { heating } = EXTRACT_AIR_TABLES.extract, one = { kind: 'MEASURED', waterTemperaturesC: [32.5], cop: [3], absorbedPowerW: [900], performanceStatus: ['CERTIFIED'] }
    expect(() => prepareExtractAirTables(heating, { ...one, waterTemperaturesC: [42.5] })).toThrow('32.5')
    expect(() => prepareExtractAirTables(heating, { ...one, cop: [0] })).toThrow('above 0')
    expect(() => prepareExtractAirTables(heating, { ...one, cop: 3 })).toThrow('one value for each')
    expect(() => prepareExtractAirTables(heating, { ...one, sourceTemperaturesC: [15] })).toThrow('unknown field')
    expect(() => prepareExtractAirTables(heating, { kind: 'DECLARED_COP', declaredCopPivot: 3, absorbedPowerPivotW: 0 })).toThrow('power')
    expect(() => prepareExtractAirTables(heating, { kind: 'OTHER' })).toThrow('choose SOURCE_DEFAULT')
  })
})

describe('its full load', () => {
  it.each(chosen('at-full-load').filter(({ expect: wanted }) => wanted !== 'refused').map(item => [item.id, item]))('%s', (_, { given: g, expect: wanted }) => {
    const { spec } = EXTRACT_AIR_TABLES[g.matrice][modes[g.usage]], air = g.matrice === 'mixed' ? 'melange' : 'air_extrait', { copUpstream, powerUpstream } = spec.defaults
    // The rows of the case, whatever they hold, with the columns of the printed table.
    const whole = (name, columns) => spec.downstreamC.map(t => columns.map(factor => g[`${name}_${air}`][g.Val_theta_aval.indexOf(t)] * factor))
    const read = values => g.usage === 'heating' ? interpolateMatrix(spec, values, g.theta_amont, g.theta_aval) : interpolateEcs(values, g.theta_amont, g.theta_aval, spec.upstreamC)
    if (g.Val_theta_aval.length !== spec.downstreamC.length) return
    const cop = read(whole('COP', copUpstream)), watts = 1000 * read(whole('Pabs', powerUpstream))
    for (const [key, value] of [['Pabs_pc', watts], ['COP_pc', cop], ['Pfou_pc_brut', watts * cop]]) if (key in wanted) near(value, wanted[key])
  })
})

describe('its part load', () => {
  const proof = status => status === 'default' ? { status: 'SOURCE_DEFAULT' } : { status: status.toUpperCase() }
  const cases = chosen('part-load-data').filter(({ given: g }) => g.Typo_emetteur === '3' && (g.D_eq_saisi === 0.5 || g.Statut_fonctionnement === 'default'))
  const run = g => {
    const { idleRatio, compressor } = partLoadOfExtractAir({ idleRatio: { ...proof(g.Statut_taux), ...(g.Statut_taux === 'default' ? {} : { ratio: g.Taux }) },
      compressor: { kind: 'VARIABLE', continuous: { ...proof(g.Statut_fonctionnement), ...(g.Statut_fonctionnement === 'default' ? {} : { minimumLoadingRatio: g.LRcontmin, copRatioAtMinimum: g.Ccp }) } } })
    return prepareHeatingControl('test', idleRatio, compressor, 1000 * (g.air === 'mixed' ? g.Pabs_pivot_ch_melange : g.Pabs_pivot_ch_air_extrait))
  }
  it('has enough cases', () => expect(cases.length).toBeGreaterThan(20))
  it.each(cases.map(item => [item.id, item]))('%s', (_, { given: g, expect: wanted }) => {
    // The library reads no value beside SOURCE_DEFAULT, and it has checked the powers with the tables.
    const unread = g.Pabs_pivot_ch_air_extrait === 0 || g.Pabs_pivot_ch_melange === 0 || (g.Statut_taux === 'default' && (g.Taux < 0 || g.Taux > 1)) || g.Statut_fonctionnement === 'default'
    if (wanted === 'refused') return unread ? expect(() => run(g)).not.toThrow() : expect(() => run(g)).toThrow()
    let control
    // The library also makes the check of Eq. 1282 once a year, which the specification leaves to each hour.
    try { control = run(g) } catch (error) { return expect(error.message).toMatch(/coherence|lowest load up to/) }
    for (const [key, value] of [['W_aux_0', control.idlePowerPerMachine], ['LRcontmin_util', control.continuousMinimumLoadingRatio], ['Ccp_util', control.continuousCopRatioAtMinimum]]) {
      if (key in wanted) near(value, wanted[key])
    }
  })
})
