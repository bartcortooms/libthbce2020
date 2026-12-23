import { describe, expect, it } from 'vitest'
import {
  compile, declaration, exampleHouse, exampleShading, indicators, simulate, siteOf, teachingClimate, tryCompile
} from 'libthbce2020'

const weather = teachingClimate(siteOf(exampleHouse('electric')))

describe('manual exterior shutters', () => {
  it('changes only the window type and identifier, with fresh editable data', () => {
    const bare = exampleHouse('electric')
    const shaded = exampleShading()
    const original = bare.envelope.windowTypes.clear
    const current = shaded.envelope.windowTypes.clear
    expect(shaded.id).toBe('lesson-electric-shutters')
    expect(current).toMatchObject({ ...original, source: expect.stringContaining('roller shutter') })
    current.protectedAssembledSolarFactors.c.sw1 = 0.01
    current.protectedLightTransmission.global = 0.02
    const fresh = exampleShading().envelope.windowTypes.clear
    expect(fresh.protectedAssembledSolarFactors.c.sw1).toBe(0.02)
    expect(fresh.protectedLightTransmission.global).toBe(0.028)
    shaded.envelope.windowTypes.clear = original
    expect({ ...shaded, id: bare.id }).toStrictEqual(bare)
  })

  it('places each shutter on its own bay with both seasonal products and the declared start', () => {
    const house = exampleShading()
    const model = compile(JSON.parse(JSON.stringify(house)), weather)
    for (const mode of ['bbio', 'dh', 'thc']) expect(model.preflight[mode].status).toBe('ready')
    const { building, installation, assumptions } = declaration(model)
    const { windows } = building.envelope
    expect(windows.length).toBe(4)
    for (const [index, bay] of windows.entries()) {
      expect(bay).toMatchObject({
        pmType: 'volet', gpmControl: 'manual', pmMotorized: false, hasSecondPM: false, pmAirPassageClass: 1,
        uValue: 1.35, uValueWithPM: 1.12,
        protectedAssembledSolarFactors: {
          c: { sw1: 0.02, sw2: 0.045, sw3: 0 }, e: { sw1: 0.018, sw2: 0.04, sw3: 0 }
        },
        protectedLightTransmission: { global: 0.028, diffuse: 0.016 }
      })
      for (const field of ['protectedAssembledSolarFactors.c', 'protectedAssembledSolarFactors.e',
        'uValueWithPM', 'protectedLightTransmission']) {
        const path = 'building.envelope.windows[' + index + '].' + field
        expect(assumptions.find(a => a.inputPath === path && a.componentId === bay.id)?.source)
          .toBe(house.envelope.windowTypes.clear.source)
      }
    }
    const expected = { kind: 'MANUAL_WITH_PM1', bayIds: windows.map(bay => bay.id) }
    const { dh, thc } = installation.house
    expect(dh.bayOpenings).toMatchObject(expected)
    expect(thc.bayOpenings).toMatchObject(expected)
    expect(thc.initialCheckpoint.state.shutterHistory).toEqual({ previousMaximumC: 0, currentMaximumC: 'EMPTY' })
  })

  it.each([
    ['missing summer data', window => { delete window.protectedAssembledSolarFactors.e }, 'envelope.windowTypes.clear'],
    ['missing air passage', window => { delete window.pmAirPassageClass }, 'envelope.windowTypes.clear'],
    ['automatic control without a presence detector or its absence', window => { window.gpmControl = 'auto' }, 'envelope.windowTypes.clear.pmDetecPres'],
    ['mixed openable bays', (_, envelope) => {
      envelope.windowTypes.bare = exampleHouse('electric').envelope.windowTypes.clear
      envelope.windows[0].typeId = 'bare'
    }, 'envelope.windows']
  ])('refuses %s on the compact route', (_, edit, path) => {
    const house = exampleShading()
    edit(house.envelope.windowTypes.clear, house.envelope)
    const result = tryCompile(house, weather)
    expect(result.status).toBe('invalid')
    expect(result.issues.map(issue => issue.path)).toContain(path)
  })

  it('reconciles the cooling need with zero cooling electricity in the synthetic year', async () => {
    const report = await simulate(compile(exampleShading(), weather))
    for (const name of indicators) expect(report[name].status).toBe('computed')
    expect(report.assumptionWarnings.length).toBe(0)
    const { heating, cooling, lighting } = report.bbio.detail.annualEnergy
    expect(heating / 1000).toBeCloseTo(2464.62, 2)
    expect(cooling / 1000).toBeCloseTo(1007.20, 2)
    expect(lighting / 1000).toBeCloseTo(145.02, 2)
    expect(report.bbio.value).toBeCloseTo((2 * (heating + cooling) + 5 * lighting) / (1000 * 76), 9)
    expect(report.finalEnergy.detail.annual.electricity.consumed.cooling).toBe(0)
    expect(report.dh.value).toBeCloseTo(1226.24, 2)
    expect(report.finalEnergy.value).toBeCloseTo(6085.08, 2)
    expect(report.cep.value).toBeCloseTo(193.79, 2)
    expect(report.cepNr.value).toBe(report.cep.value)
  }, 90000)
})
