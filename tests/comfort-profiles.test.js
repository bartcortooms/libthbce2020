import { describe, expect, it } from 'vitest'
import {
  HouseInputError, compile, compileDeclaration, compare, declaration, exampleHouse, exampleShell, explain,
  simulate, siteOf, teachingClimate, withComfortProfile, comfortProfileOf, studyDesigns
} from 'libthbce2020'
import { calculateDhThermalBridgeRadiationByGroup } from '../dist/method/core/solar/thermal-bridge-radiation.js'

const solarOnly = 'hypotheses:opaque-sun+bridge-sun'
const every = solarOnly + '+vent-air+tank-room'
const air = 'hypotheses:air-between-storeys', airAndSun = solarOnly + '+air-between-storeys'

function model(system) {
  const input = exampleHouse(system)
  return compile(input, teachingClimate(siteOf(input)))
}

describe('summer comparison profiles', () => {
  it('refuses a former profile name and lists the present ones', () => {
    const study = model('electric')
    for (const former of ['2025.E1.0.0', '2025.E1.0.0:opaque', '2025.E1.0.0:solar']) {
      const list = `Unknown comfort profile "${former}". Choose one of: published, hypotheses:opaque-sun, ${solarOnly}, ${every}, ${air}, ${airAndSun}.`
      expect(() => withComfortProfile(study, former)).toThrow(list)
      const saved = declaration(study)
      saved.installation.house.dh.comfortProfile = former
      expect(compileDeclaration(saved, study.climate).preflight.dh.issues[0].message).toContain(list)
    }
  })

  it('reports the missing installation path for an incomplete expanded study', () => {
    const original = model('electric')
    for (const edit of [
      input => { delete input.installation },
      input => { delete input.installation.house },
      input => { input.installation.house.dh = null },
      input => { input.installation.house.dh = [] },
      input => { input.installation.house.dh = 1 }
    ]) {
      const input = declaration(original)
      edit(input)
      const partial = compileDeclaration(input, original.climate)
      expect(partial.preflight.bbio.status).toBe('ready')
      const select = () => withComfortProfile(partial, every)
      expect(select).toThrow(HouseInputError)
      expect(select).toThrow(/installation\.house\.dh/)
    }
  })

  it('uses the entire length and horizontal irradiance only on simplified bridges', () => {
    const bridge = {
      id: 'b', groupIds: ['g'], length: 10, psiValue: 0.1, bFactor: 1,
      radiation: { mode: 'SIMPLIFIED', sfC: 0.01, sfE: 0.02 }
    }
    const weather = { temperature: 24, skyTemperature: 10,
      directNormalRadiation: 600, diffuseHorizontalRadiation: 100 }
    const sun = { gamma: Math.PI / 6, psi: 0 }
    const gains = flag => calculateDhThermalBridgeRadiationByGroup(
      [bridge], new Set(['g']), weather, sun, 4320, true, undefined, flag
    ).get('g')
    const hypothesis = 'OWN_HYPOTHESIS:BRIDGE_SUN'
    // §5.18, Eq. 298. Only the south-facing quarter sees direct beam.
    // The diffuse and reflected limbs are 100/2 and (600/2+100) × .2/2.
    expect(gains().solar).toBeCloseTo(10 * 0.02 * (600 * Math.cos(Math.PI / 6) / 4 + 50 + 40), 10)
    // Under the hypothesis the shortwave limb uses 600 × sin(30°) + 100, still with Sf-e (Eq. 303).
    expect(gains(hypothesis).solar).toBeCloseTo(10 * 0.02 * 400, 10)
    expect(gains(hypothesis).coldSky).toBe(0)
    expect(() => gains('other edition')).toThrow(/hypothesis/)
    delete bridge.radiation.sfE
    expect(() => gains(hypothesis)).toThrow(/Sf-e/)
    Object.assign(bridge.radiation, { mode: 'DETAILED', sfE: 0.02, annexAzimuth: 0,
      inclination: 90, masks: 'NONE', exposure: { kind: 'EXTERIOR' } })
    expect(gains(hypothesis)).toEqual(gains())
    expect(gains(hypothesis).solar).toBeCloseTo(10 * 0.02 * (600 * Math.cos(Math.PI / 6) + 50 + 40), 10)
  })

  it('keeps the physical house and weather intact, including after a JSON round trip', () => {
    const original = model('electric')
    const alternate = withComfortProfile(original, every)
    expect(alternate.climate).toBe(original.climate)
    expect(alternate.derived).toEqual(original.derived)
    const expanded = declaration(alternate)
    expect(expanded.installation.house.dh.comfortProfile).toBe(every)
    const restored = compileDeclaration(JSON.parse(JSON.stringify(expanded)), original.climate)
    expect(restored.preflight.dh.status).toBe('ready')
    expect(declaration(withComfortProfile(restored, 'published'))).toEqual(declaration(original))
    expect(declaration(original).installation.house.dh).not.toHaveProperty('comfortProfile')
    for (const profile of [null, '', '2025', 'unpublished', 0]) {
      expect(() => withComfortProfile(original, profile)).toThrow(/profile/)
      expanded.installation.house.dh.comfortProfile = profile
      const { preflight } = compileDeclaration(expanded, original.climate)
      expect(preflight.dh.status).toBe('unsupported')
      expect(preflight.dh.issues[0].path).toBe('installation.house.dh.comfortProfile')
      expect(preflight.thc.status).toBe('ready')
    }
    const shell = exampleShell()
    expect(() => withComfortProfile(compile(shell, teachingClimate(siteOf(shell))), every)).toThrow(/house/)
  })

  it('lets air move between storeys, alone or with the two rules for the sun', async () => {
    const saved = declaration(model('electric')), noon = 4811
    saved.building.zones[0].infiltrationGeometry.hZone = 8
    const study = compileDeclaration(saved, model('electric').climate)
    const run = profile => simulate(withComfortProfile(study, profile), { indicators: ['dh'], hours: [noon] })
    const [published, storeys, sun, both] = await Promise.all(['published', air, solarOnly, airAndSun].map(run))
    const ids = report => report.dh.detail.calculationBasis.rules?.map(rule => rule.id)
    expect([published, storeys, both].map(ids)).toEqual([undefined, ['AIR_BETWEEN_STOREYS'], ['OPAQUE_WINTER_FACTOR', 'BRIDGE_HORIZONTAL_SUN', 'AIR_BETWEEN_STOREYS']])
    const solar = report => report.hours.comfort[0].solar
    // The rule for the air leaves the sun as it is.
    expect(solar(storeys)).toEqual(solar(published))
    expect(solar(both)).toEqual(solar(sun))
    expect(storeys.dh.value).not.toBe(published.dh.value)
    expect(both.dh.value).not.toBe(sun.dh.value)
  }, 30000)

  it('reports an unsupported full ventilation profile before running the year', () => {
    const source = model('electric')
    const expanded = declaration(withComfortProfile(source, every))
    const ventilation = expanded.installation.components.find(component => component.kind === 'FIXED_SINGLE_FLOW_VENTILATION')
    ventilation.kind = 'ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION'
    ventilation.system.kind = 'ASSESSED_HYGRO_RESIDENTIAL_SINGLE_FLOW_EXTRACTION'
    expanded.actualEquipment = { ...expanded.scenario.equipment, ventilation: 'HYGRO_SINGLE_FLOW' }
    expanded.scenario = { id: 'hygro', kind: 'ACTUAL' }
    const { preflight } = compileDeclaration(expanded, source.climate)
    expect(preflight.dh.status).toBe('unsupported')
    expect(preflight.dh.issues[0]).toMatchObject({
      path: 'installation.house.dh.comfortProfile', code: 'UNSUPPORTED_RESIDENTIAL_SCOPE'
    })
    expect(preflight.bbio.status).toBe('ready')
  })

  it('uses the same profile across designs, including a Cep-only comparison', async () => {
    const input = exampleHouse('electric')
    const baseline = { label: 'Original', input }
    const climate = teachingClimate(siteOf(input))
    const alternatives = [{ label: 'Empty', input: exampleShell() }, { label: 'Twin', input: globalThis.structuredClone(input) }]
    const run = studyDesigns(baseline, alternatives, climate, { indicators: ['cep'], comfortProfile: every })
    const original = (await run.next()).value
    expect(original.report.dh).toBeUndefined()
    expect(comfortProfileOf(original.report)).toBe(every)
    expect(original.report.cep.detail.rawDh.degreeHours).toBeGreaterThan(0)
    const empty = (await run.next()).value
    expect(empty.kind).toBe('invalid')
    expect(empty.issues[0].path).toBe('installation')
    const twin = (await run.next()).value
    expect(comfortProfileOf(twin.report)).toBe(every)
    expect(twin.change.changes.cep.delta).toBe(0)
    expect((await run.next()).done).toBe(true)
    await expect(studyDesigns(baseline, [], climate, { indicators: ['bbio'], comfortProfile: every }).next())
      .rejects.toThrow(/comfort profile/)
  }, 30000)

  it('exposes solar terms, group extraction and the previous water recovery on the actual Th-D trajectory', async () => {
    const source = model('air-air')
    const options = { indicators: ['dh'], hours: [0, 1, 4811, 4812] }
    const physical = await simulate(source, options)
    const solar = await simulate(withComfortProfile(source, solarOnly), options)
    const full = await simulate(withComfortProfile(source, every), options)
    for (const report of [physical, solar, full]) expect(report.dh.status).toBe('computed')
    expect(physical.dh.detail.calculationBasis.profile).toBe('published')
    expect(solar.dh.detail.calculationBasis.profile).toBe(solarOnly)
    expect(full.dh.detail.calculationBasis).toMatchObject({ kind: 'OWN_HYPOTHESES', profile: every })
    const ids = report => report.dh.detail.calculationBasis.rules.map(rule => rule.id)
    const sun = ['OPAQUE_WINTER_FACTOR', 'BRIDGE_HORIZONTAL_SUN']
    expect(ids(solar)).toEqual(sun)
    expect(ids(full)).toEqual([...sun, 'DOUBLE_FLOW_AIR_MASS', 'EXTRACT_AIR_DENSITY', 'TANK_ROOM_20C'])
    // Each rule is labelled as ours and stands beside the published one, in the report and in its explanation.
    const { notes } = explain(full, 'dh')
    for (const rule of full.dh.detail.calculationBasis.rules) {
      expect(rule.status).toBe('OWN_HYPOTHESIS')
      expect(rule.source).toMatch(/^Annexe III §/)
      expect(notes.some(note => note.startsWith('Our hypothesis: ' + rule.changes) && note.includes(rule.published))).toBe(true)
    }
    expect(notes.join(' ')).toContain('prove nothing about any other tool')
    expect(compare(solar, full).notes.some(note => note.includes('profiles differ'))).toBe(true)
    expect(explain(full, 'dh').notes.join(' ')).toContain('20 °C')
    const [first, second, before, noon] = full.hours.comfort
    const base = physical.hours.comfort[0].heatPumpWaterHeater
    expect(base.ambientC).toBeCloseTo(23, 10)
    expect(solar.hours.comfort[0].heatPumpWaterHeater.ambientC).toBeCloseTo(23, 10)
    expect(first.heatPumpWaterHeater.ambientC).toBeCloseTo(20, 10)
    // Same initial four 50 °C layers and tank conductance. Only the ΔT changes.
    expect(first.heatPumpWaterHeater.standingLossW / base.standingLossW).toBeCloseTo(30 / 27, 10)
    expect(second.hotWaterRecovery.convectiveW).toBe(first.heatPumpWaterHeater.nextConvectiveW)
    expect(second.hotWaterRecovery.radiativeW).toBe(first.heatPumpWaterHeater.nextRadiativeW)
    const leakage = 3600 * 0.027e-3 * 10 * 80 ** 0.667
    const groupM3h = 1.30 * 90 + 0.25 * leakage
    expect(noon.extractKgPerS).toBeCloseTo(-groupM3h * 1.2 * 292 / (273 + before.end.airC) / 3600, 12)
    expect(noon.supplyKgPerS).toBe(0)
    const weather = source.climate.hour('Th-D', noon.hour)
    const horizontal = weather.directNormalWm2 * Math.sin(weather.solarElevationRad) + weather.diffuseHorizontalWm2
    expect(horizontal).toBeGreaterThan(0)
    expect(noon.solar.bridgeSolarW).toBeCloseTo((36 * 0.005 + 36 * 0.003 + 10 * 0.002) * horizontal, 8)
    const s = noon.solar
    expect(s.envelopeRadiationW).toBeCloseTo(s.opaqueSolarW + s.opaqueColdSkyW + s.bridgeSolarW + s.bridgeColdSkyW, 9)
  }, 30000)

  it('balances a double-flow comparison using the group extraction mass and carries its basis into Cep', async () => {
    const input = withComfortProfile(model('double-flow'), every)
    const report = await simulate(input, { indicators: ['dh', 'cep', 'cepNr'], hours: [5020, 5021] })
    expect(report.dh.status).toBe('computed')
    for (const key of ['cep', 'cepNr']) {
      expect(report[key].status).toBe('computed')
      expect(report[key].detail.rawDh.calculationBasis).toEqual(report.dh.detail.calculationBasis)
      expect(report[key].detail.rawDh.degreeHours).toBe(report.dh.value)
      expect(explain(report, key).notes.join(' ')).toContain(every)
    }
    // No distribution leakage surface. Eq. 451 uses dry 20 °C and the last indoor endpoint.
    const [prior, h] = report.hours.comfort
    expect(h.extractKgPerS).toBeCloseTo(-1.3 * 90 * 1.2 * 293 / (273 + prior.end.airC) / 3600, 12)
    expect(h.supplyKgPerS).toBeGreaterThan(0)
    expect(Math.abs(h.pressureResidualKgPerS)).toBeLessThan(1e-8)
    expect(h.heatPumpWaterHeater).toBeUndefined()
  }, 30000)
})
