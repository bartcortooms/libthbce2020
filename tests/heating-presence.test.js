// AMB-183: electric heaters that follow the presence of people, room by room (Tableau 81, Eqs. 799 and 800).
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const study = emitter => {
  const input = exampleHouse('electric')
  Object.assign(input.installation.emitter, emitter)
  return compile(input, teachingClimate(siteOf(input)))
}
const certified = variationK => ({ temporalControl: { status: 'CERTIFIED', variationK } })

describe('electric heaters that follow the presence of people', () => {
  let detected, steadier, plain
  beforeAll(async () => {
    const year = emitter => simulate(study(emitter), { hours: 'all' })
    detected = await year({ ...certified(0.5), presenceDetection: 'ROOM_BY_ROOM' })
    // Eq. 800 adds the variation in time and the 0.15 K of detection to the same setpoint: 0.5 - 0.15 = 0.35 K.
    steadier = await year(certified(0.35))
    plain = await year({ ...certified(0.5), presenceDetection: 'NONE' })
  }, 120_000)

  it('heats each hour to 0.15 K less (Eqs. 799 and 800)', () => {
    const need = ({ hours }) => hours.energy.map(({ usefulHeatingWh }) => usefulHeatingWh)
    const wanted = need(steadier), found = need(detected)
    expect(wanted.some(value => value > 0)).toBe(true)
    expect(Math.max(...found.map((value, hour) => Math.abs(value - wanted[hour])))).toBeLessThan(1e-6)
    expect(detected.cep.value).toBeCloseTo(steadier.cep.value, 9)
    expect(detected.cep.value).toBeLessThan(plain.cep.value)
  })

  it('does not take the 0.15 K off the operative temperature (Eqs. 825 and 826)', () => {
    const warm = detected.hours.energy.findIndex(({ usefulHeatingWh }) => usefulHeatingWh > 0)
    const operative = ({ hours }) => hours.energy[warm].end.operativeC
    expect(operative(steadier) - operative(detected)).toBeCloseTo(0.5 - 0.35, 9)
  })

  it('leaves Bbio alone, which has one conventional emitter (p. 513)', () => {
    expect(detected.bbio.value).toBe(plain.bbio.value)
  })

  it('is refused in another form', () => {
    expect(() => study({ presenceDetection: true })).toThrow(/ROOM_BY_ROOM/)
    expect(() => study({ presenceDetection: 'SOME_ROOMS' })).toThrow(/ROOM_BY_ROOM/)
  })
})
