import { describe, expect, it } from 'vitest'
import {
  exampleHouse, exampleSystems, teachingClimate, siteOf, climateZoneFor, compile, compileDeclaration,
  declaration, tryCompile, compileBioclimatic, bioclimaticDeclaration, HouseInputError, simulate, version
} from 'libthbce2020'
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'

const house = () => exampleHouse('electric')
const climate = teachingClimate(siteOf(house()))

describe('preparing a year before any simulation', () => {
  it('identifies the version of the installed library', () => {
    expect(version).toBe(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version)
  })

  it('requires exact Chapter IV department codes and cross-checks the declared climate zone', () => {
    for (const [department, zone] of Object.entries({
      '01': 'H1c', '02': 'H1a', '08': 'H1b', '22': 'H2a', '18': 'H2b', '31': 'H2c', '84': 'H2d', '2A': 'H3', '2B': 'H3'
    })) expect(climateZoneFor(department)).toBe(zone)
    for (const code of ['1', '20', '2b', '971', 'toString', '__proto__', null, 18]) {
      expect(() => climateZoneFor(code)).toThrow(RangeError)
    }
    const input = house()
    input.site.climateZone = 'H1a'
    const mismatchedClimate = teachingClimate(siteOf(input))
    expect(() => compile(input, mismatchedClimate)).toThrow(/Department 18 is in H2b/)
    expect(tryCompile(input, mismatchedClimate).issues[0].path).toBe('site.climateZone')
  })

  it.each(exampleSystems)('round-trips an expanded %s graph without a weather transport', system => {
    const original = exampleHouse(system)
    const model = compile(original, climate)
    const saved = declaration(model)
    const data = JSON.stringify(saved)
    const copy = compileDeclaration(JSON.parse(data), climate)
    for (const mode of ['bbio', 'dh', 'thc']) expect(copy.preflight[mode].status).toBe('ready')
    expect(saved).not.toHaveProperty('requestedIndicators')
    expect(saved).not.toHaveProperty('weather')
    expect(saved.bbio.initialHumidity[0].humidity).toBe(original.bbioHumidity.kgPerKg)
    expect(saved.assumptions.some(a => a.inputPath === 'bbio.initialHumidity[0].humidity' &&
      a.source === original.bbioHumidity.source)).toBe(true)
    expect(JSON.stringify(declaration(copy)) === data).toBe(true)
    original.site.timeZone = 7
    saved.building.location.timeZone = 8
    expect(declaration(model).building.location.timeZone).toBe(1)
    expect(() => compileDeclaration(saved, climate)).toThrow(/timeZone/)
  })

  it('rejects duplicate site declarations and prototype keys at every plain-data boundary', () => {
    const model = compile(house(), climate)
    for (const [exportInput, readInput] of [
      [declaration, compileDeclaration], [bioclimaticDeclaration, compileBioclimatic]
    ]) {
      const altered = exportInput(model)
      altered.site = house().site
      altered.building.location.timeZone = 8
      expect(() => readInput(altered, climate)).toThrow(HouseInputError)
      delete altered.site
      expect(() => readInput(altered, climate)).toThrow(/timeZone/)
      const injected = exportInput(model)
      Object.defineProperty(injected.building, '__proto__', { value: {}, enumerable: true })
      expect(() => readInput(injected, climate)).toThrow(/Reserved object keys/)
    }
  })

  it('can prepare only the thermal building, without an invented installation or permit date', () => {
    const shell = bioclimaticDeclaration(compile(house(), climate))
    expect(Object.keys(shell).sort()).toEqual(['assumptions', 'bbio', 'building', 'id'])
    const model = compileBioclimatic(shell, climate)
    expect(model.kind).toBe('bioclimatic')
    expect(model.preflight.bbio.status).toBe('ready')
    expect(model.preflight.dh.status).toBe('unsupported')
    expect(() => declaration(model)).toThrow(/bioclimaticDeclaration/)
  })

  it('does not read accessors or accept missing, sparse, cyclic or nonfinite inputs', () => {
    let calls = 0
    const input = house()
    Object.defineProperty(input, 'q4PaSurf', { get() { calls++; return 0.6 } })
    expect(tryCompile(input, climate).issues[0].path).toBe('house.q4PaSurf')
    expect(calls).toBe(0)
    for (const change of [
      h => { delete h.bbioHumidity }, h => { h.bbioHumidity.source = '' },
      h => { h.bbioHumidity.kgPerKg = -0.001 }, h => { h.initial.thC.massC = Infinity },
      h => { delete h.envelope.windows[1] }, h => { h.site.loop = h.site },
      h => { h.site.altitude++ }, h => { h.installation.source = undefined }
    ]) {
      const bad = house()
      change(bad)
      expect(() => compile(bad, climate)).toThrow(HouseInputError)
      const error = tryCompile(bad, climate)
      expect(error.status).toBe('invalid')
      expect(error.issues[0].path.length).toBeGreaterThan(0)
    }
    const zero = house()
    zero.bbioHumidity.kgPerKg = 0
    expect(declaration(compile(zero, climate)).bbio.initialHumidity[0].humidity).toBe(0)
  })

  it('detects an absent Th-C placement without losing Th-B or Th-D', async () => {
    const edit = declaration(compile(house(), climate))
    delete edit.installation.house.thc
    const study = compileDeclaration(edit, climate)
    expect(study.preflight.thc.status).toBe('unsupported')
    expect(study.preflight.bbio.status).toBe('ready')
    expect(study.preflight.dh.status).toBe('ready')
    const report = await simulate(study, { indicators: ['finalEnergy'], hours: [0] })
    expect(report.finalEnergy.status).toBe('unsupported')
    expect(report.finalEnergy.reasons[0].inputPaths).toContain('installation.house.thc')
    expect(report.hours.energy.length).toBe(0)
    expect(report.months.every(m => !('finalEnergy' in m))).toBe(true)
    expect(report.bbio).toBeUndefined()
  })

  it('rejects unknown and repeated selections, including holes and ambiguous hours', async () => {
    const model = compile(house(), climate)
    for (const options of [{ indicators: [] }, { indicators: ['dh', 'dh'] }, { indicators: ['unknown'] },
      { indicators: Array(1) }, { hours: [0, 0] }, { hours: [8760] }, { hours: [-1] }, { hours: [0.5] },
      { hours: [NaN] }, { hours: 'every' }, { ledger: true }, { onProgress: true }, { progressEvery: 'week' }]) {
      await expect(simulate(model, options)).rejects.toThrow()
    }
    await expect(simulate({ ...model })).rejects.toThrow(/compiled study/)
  })
})
it('reports malformed imported metadata at its declaration boundary', () => {
  const saved = declaration(compile(house(), climate))
  for (const fields of [{ scenario: null }, { assumptions: [null] }]) {
    expect(() => compileDeclaration({ ...saved, ...fields }, climate)).toThrow(HouseInputError)
  }
})
