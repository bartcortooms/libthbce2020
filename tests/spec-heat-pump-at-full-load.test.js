// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ECS_AIR_C, ECS_WATER_C, interpolateEcs } from '../dist/method/core/generation/air-water-ecs-matrix.js'
import { interpolateMatrix } from '../dist/method/core/generation/heating-thermodynamic-matrix.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/heat-pump-at-full-load.json', import.meta.url), 'utf8'))
const near = (got, wanted, name) => expect(Math.abs(got - wanted), name).toBeLessThanOrEqual(absolute * Math.max(1, Math.abs(wanted)))

/** The temperatures of the table as the library takes them: from cold to warm. */
function axesOf (given) {
  const upstreamC = [1, 2, 3, 4, 5, 6].slice(0, given.N_amont).map(j => given[`Val_theta_amont_${j}`])
  return { label: 'spec', upstreamC, downstreamC: [...given.Val_theta_aval].sort((a, b) => a - b) }
}

/** One table as the library takes it: one list for each row. */
function tableOf (given, name) {
  const { upstreamC, downstreamC } = axesOf(given)
  return downstreamC.map(water => upstreamC.map((_, j) => given[`${name}_${j + 1}`][given.Val_theta_aval.indexOf(water)]))
}

const forHotWater = ({ given }) => {
  const { upstreamC, downstreamC } = axesOf(given)
  return String(upstreamC) === String(ECS_AIR_C) && String(downstreamC) === String(ECS_WATER_C)
}

const calculated = cases.filter(item => item.expect !== 'refused' && !item.readings)

describe('a heat pump at full load', () => {
  it.each(calculated)('$id', ({ given, expect: wanted }) => {
    const at = values => interpolateMatrix(axesOf(given), values, given.theta_amont, given.theta_aval)
    near(at(tableOf(given, 'COP_util')), wanted.COP_pc, 'COP_pc')
    near(at(tableOf(given, 'Pabs_util')) * 1000, wanted.Pabs_pc, 'Pabs_pc')
  })

  it.each(calculated.filter(forHotWater))('$id, with the hot water function', ({ given, expect: wanted }) => {
    near(interpolateEcs(tableOf(given, 'COP_util'), given.theta_amont, given.theta_aval), wanted.COP_pc, 'COP_pc')
  })
})
