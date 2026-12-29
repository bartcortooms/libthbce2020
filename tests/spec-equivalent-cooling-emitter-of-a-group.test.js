// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { resolveThCCoolingEmitter } from '../dist/method/core/thermal-model/thc-cooling-emission.js'

const { absolute, cases } = JSON.parse(readFileSync(new URL('../spec/vectors/equivalent-cooling-emitter-of-a-group.json', import.meta.url), 'utf8'))

/** The library takes a column of Table 84. It leaves 8 m to its caller, so this follows the chosen reading. */
function ceilingBand (height) {
  if (height < 4) return 'BELOW_4'
  if (height < 6) return 'FROM_4_TO_BELOW_6'
  return height <= 8 ? 'FROM_6_TO_BELOW_8' : 'ABOVE_8'
}

function temporalControl (e) {
  if (e.temporal_source === 'certified') return { status: 'CERTIFIED', variationK: e.delta_vt_own }
  if (e.temporal_source === 'tested') return { status: 'JUSTIFIED', measuredVariationK: e.delta_vt_own }
  return { status: 'SOURCE_DEFAULT', shutoff: e.full_stop === 'yes' ? 'TOTAL_SHUTOFF' : 'NO_TOTAL_SHUTOFF' }
}

const emittersOf = given => given.Rat_s_fr.map((_, i) => Object.fromEntries(Object.entries(given).map(([name, values]) => [name, values[i]])))

/** The library knows blown air of class B and a cooled floor, which is of class A. Either cools the whole group. */
const isFloor = e => e.convection === 'cooled-floor' && e.class_em === 'A'
const known = e => e.spatial_source === 'class' && (isFloor(e) || (e.convection === 'cold-air' && e.class_em === 'B'))

const resolve = e => resolveThCCoolingEmitter(isFloor(e) ? { kind: 'COOLED_FLOOR', ceilingBand: ceilingBand(e.h_sp), temporalControl: temporalControl(e), backLossFraction: 0 } : {
  kind: 'SINGLE_NON_DUCTED_AIR_COOLING',
  spatialClass: e.class_em,
  ceilingBand: ceilingBand(e.h_sp),
  temporalControl: temporalControl(e),
  servedAreaRatio: 1,
  servedEnergyRatio: 1,
  complementaryEmitters: 'NONE',
  localFans: 'NONE',
  backLoss: 'NONE',
  servedAreasM2: [80]
})

const near = (found, wanted, name) => expect(Math.abs(found - wanted), name).toBeLessThan(absolute)

const RESULTS = {
  P_sd_eq_fr: 'sensorAirFraction',
  P_em_eq_fr: 'convectiveFraction',
  delta_vt_eq_fr: 'temporalVariation',
  delta_vs_eq_fr: 'spatialVariation'
}

describe('one equivalent cooling emitter for a group', () => {
  const chosen = cases.filter(item => !item.readings)
  const calculated = chosen.filter(item => item.expect !== 'refused')

  it('has cases of a cooled floor', () => expect(calculated.filter(({ given }) => emittersOf(given).some(e => known(e) && isFloor(e))).length).toBeGreaterThan(0))

  const parts = calculated.filter(item => item.intermediate && emittersOf(item.given).some(known))
  it.each(parts)('agrees on each emitter that it knows in $id', ({ given, intermediate }) => {
    emittersOf(given).forEach((e, i) => {
      if (!known(e)) return
      const found = resolve(e)
      near(found.spatialVariation, intermediate.delta_vs_fr[i], 'delta_vs_fr')
      near(found.temporalVariation, intermediate.delta_vt_fr[i], 'delta_vt_fr')
      near(found.convectiveFraction, intermediate.P_emconv_fr[i], 'P_emconv_fr')
    })
  })

  const alone = calculated.filter(({ given }) => {
    const [e, ...others] = emittersOf(given)
    return e && others.length === 0 && e.Rat_s_fr * e.Rat_t_fr === 1 && known(e)
  })
  it.each(alone)('agrees on the whole of $id', ({ given, expect: wanted }) => {
    const found = resolve(emittersOf(given)[0])
    // The cases of the independent reader do not give every result.
    const names = Object.keys(RESULTS).filter(name => name in wanted)
    expect(names).toContain('delta_vt_eq_fr')
    for (const name of names) near(found[RESULTS[name]], wanted[name], name)
    if (wanted.Rat_eff_fr) near(found.effectiveShare, wanted.Rat_eff_fr[0], 'Rat_eff_fr')
  })

  it.each(['refused-certified-value-too-near-to-zero', 'refused-certified-value-with-the-sign-of-heating', 'refused-tested-value-with-the-sign-of-heating'])('refuses %s', id => {
    const { given } = cases.find(item => item.id === id)
    expect(() => resolve(emittersOf(given)[0])).toThrow()
  })
})
