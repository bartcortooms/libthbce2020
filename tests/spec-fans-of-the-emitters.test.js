// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { fanSpeedByHand } from '../dist/method/simulation/thc-indoor-fans.js'
import { resolveDhSingleHeatingEmitter } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { resolveThCCoolingEmitter } from '../dist/method/core/thermal-model/thc-cooling-emission.js'

const { cases } = JSON.parse(readFileSync(new URL('../spec/vectors/fans-of-the-emitters.json', import.meta.url), 'utf8'))

// One emitter for the whole group that the library accepts, apart from its fans.
const WHOLE_GROUP = { ceilingBand: 'BELOW_4', servedAreaRatio: 1, servedEnergyRatio: 1, complementaryEmitters: 'NONE', backLoss: 'NONE', servedAreasM2: [80] }
const temporalControl = { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }
const heating = localFans => ({ ...WHOLE_GROUP, kind: 'SINGLE_NON_DUCTED_AIR', spatialClass: 'B2', temporalControl, presenceDetection: 'NONE', localFans })
const cooling = localFans => ({ ...WHOLE_GROUP, kind: 'SINGLE_NON_DUCTED_AIR_COOLING', spatialClass: 'B', temporalControl, localFans })

// Fans that people set by hand: those of the circuits of offices. Every case has them beside others, so each emitter is compared alone.
describe('fans that people set by hand', () => {
  const speeds = { high: 'HIGH', middle: 'MIDDLE', low: 'LOW', 'very-low': 'VERY_LOW', stopped: 'STOPPED' }, watts = { HIGH: 'P_VCV_GV', MIDDLE: 'P_VCV_MV', LOW: 'P_VCV_PV', STOPPED: undefined }
  const byHand = cases.filter(({ readings, expect: wanted }) => !readings && wanted !== 'refused').flatMap(({ id, given: g, expect: wanted }) => g.Gest_VCV.flatMap((control, i) => control === 'manual' ? [{ id, g, wanted, i }] : []))

  it('has enough cases', () => expect(byHand.length).toBeGreaterThan(40))
  it.each(byHand)('agrees on $id, emitter $i', ({ g, wanted, i }) => {
    const found = fanSpeedByHand({ areaM2: g.A_gr, heat: g.Q_sys_ch_em[i] / (g.Rat_eff_ch[i] || 1), cold: -g.Q_sys_fr_em[i] / (g.Rat_eff_fr[i] || 1), heatingAuthorized: g.Aut_ch_eff === 1 && g.id_em_chaud[i] === 1,
      coolingAuthorized: g.Aut_fr_eff === 1 && g.id_em_froid[i] === 1, restarting: g.i_relance === 1 }, g.i_occ_zone === 1 && g.i_occ_zone_1 === 0, speeds[g.vitesse_1[i]])
    if (wanted.vitesse) expect(found).toBe(speeds[wanted.vitesse[i]])
    expect(watts[found] ? g[watts[found]][i] : 0).toBe(wanted.W_vent_loc[i])
  })
})

// A single emitter has no fans in the library. It must refuse an emitter that has one, and may leave the electricity out for all others.
describe('fans inside the emitters of a group', () => {
  const controls = [...new Set(cases.flatMap(({ given }) => given.Gest_VCV))]

  it.each(controls.filter(control => control !== 'none'))('are refused with the control %s', control => {
    expect(() => resolveDhSingleHeatingEmitter(heating(control))).toThrow(/fan/i)
    expect(() => resolveThCCoolingEmitter(cooling(control))).toThrow(/fan/i)
  })

  it('are accepted if there are none, and these use nothing', () => {
    expect(controls).toContain('none')
    expect(() => resolveDhSingleHeatingEmitter(heating('NONE'))).not.toThrow()
    expect(() => resolveThCCoolingEmitter(cooling('NONE'))).not.toThrow()
    for (const { given, expect: wanted } of cases.filter(item => item.expect !== 'refused')) {
      given.Gest_VCV.forEach((control, i) => control === 'none' && expect(wanted.W_vent_loc[i]).toBe(0))
    }
  })
})
