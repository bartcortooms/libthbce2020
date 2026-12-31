import { describe, expect, it } from 'vitest'
import {
  HouseInputError, compile, compileDeclaration, compare, declaration, exampleHouse, exampleShell, explain,
  simulate, siteOf, teachingClimate, withComfortProfile, comfortProfileOf, studyDesigns
} from 'libthbce2020'
import { computeDhBayOpeningControl } from '../dist/method/core/ventilation/dh-bay-opening-control.js'
import { calculateDhThermalBridgeRadiationByGroup } from '../dist/method/core/solar/thermal-bridge-radiation.js'
import { DhOperativeDayMaximum } from '../dist/method/core/solar/dh-manual-shutter.js'
import { scenarioTime } from '../dist/method/core/calendar/conventional-calendar.js'

const solarOnly = 'hypotheses:opaque-sun+bridge-sun'
const every = solarOnly + '+vent-air+tank-room'
const air = 'hypotheses:air-between-storeys', airAndSun = solarOnly + '+air-between-storeys'
const windows = 'hypotheses:windows', windowsAndSun = solarOnly + '+windows'

function model(system) {
  const input = exampleHouse(system)
  return compile(input, teachingClimate(siteOf(input)))
}

describe('summer comparison profiles', () => {
  it('refuses a former profile name and lists the present ones', () => {
    const study = model('electric')
    for (const former of ['2025.E1.0.0', '2025.E1.0.0:opaque', '2025.E1.0.0:solar']) {
      const list = `Unknown comfort profile "${former}". Choose published, closest, or "hypotheses:"`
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

  // Setpoint 26 °C and a limit of 28 °C. By Eqs. 242 and 243 and AMB-217 a window opens from 26 to 27 °C and shuts from 25 to 24 °C.
  // Without the rise of the limit all four are 2 °C lower.
  const opened = (endHour, legalHour, operativeC, before, hypotheses, adaptiveComfortPeriod = true) => computeDhBayOpeningControl({
    mode: 'TH_D', usage: 1, protection: 'NONE', groupId: 'g', bayId: 'w', endHour, legalHour, occupied: true,
    previous: { groupId: 'g', bayId: 'w', endHour: endHour - 1, interval: { lower: before, upper: before } },
    previousOperative: { endHour: endHour - 1, temperature: 273.15 + operativeC }, isHeatingSeasonWithoutCooling: false,
    occupiedCoolingSetpoint: 299.15, rawComfortLimit: 301.15, outdoorTemperature: 291.15, noiseZone: 'BR1', maximumOpeningArea: 1, adaptiveComfortPeriod, hypotheses
  }).state.interval.lower
  const hourAt = legal => 1 + Array.from({ length: 24 }, (_, i) => i).find(i => scenarioTime(i).hourOfDay === legal)

  it('opens a window by the setpoint alone on a day outside the adaptive comfort period (AMB-048)', () => {
    const noon = hourAt(12), at = (operativeC, before, ...rest) => opened(noon, 12, operativeC, before, ...rest)
    // Open from 24 to 25 °C and shut from 23 to 22 °C there, against 26 to 27 °C and 25 to 24 °C in the period.
    expect([24, 24.5, 25].map(celsius => at(celsius, 0, undefined, false))).toEqual([0, expect.closeTo(0.5, 9), 1])
    expect([24, 24.5, 25].map(celsius => at(celsius, 0))).toEqual([0, 0, 0])
    expect([23, 22.5, 22].map(celsius => at(celsius, 1, undefined, false))).toEqual([1, expect.closeTo(0.5, 9), 0])
    // Without the rise of the limit the day makes no difference.
    for (const celsius of [22.5, 24.5, 26.5]) expect(at(celsius, 0.3, { atSetpoint: true }, false)).toBe(at(celsius, 0.3, { atSetpoint: true }, true))
    expect(() => at(24, 0, undefined, null)).toThrow(/adaptive comfort period/)
  })

  it('ends the day that decides on shutters at 21 UTC, only under our own hypothesis', () => {
    // Each hour ends at its own number of degrees, and hour 45 (21:00 on 2 January) at 90.
    const at = hour => hour === 45 ? 90 : hour, played = endsAt21Utc => {
      const day = new DhOperativeDayMaximum({ groupId: 'g', endsAt21Utc }), found = {}
      for (let endHour = 1; endHour <= 73; endHour++)
        found[endHour] = day.advance({ groupId: 'g', endHour, previous: { endHour: endHour - 1, operativeTemperature: at(endHour - 1) + 273.15 } })
      return found
    }
    const [published, ours] = [false, true].map(played)
    // Eq. 175: the hours that end from 1 to 24 are the first day, and hour 25 opens the second.
    expect([published[24], published[25], published[48], published[49]].map(Math.round)).toEqual([0, 24, 24, 90])
    // The first day ends with hour 20, and the one that ends at 21:00 belongs to the second, which has the 90 only from hour 45 on.
    expect([ours[21], ours[22], ours[45], ours[46], ours[69], ours[70]].map(Math.round)).toEqual([0, 20, 20, 44, 44, 90])
  })

  it('leaves the horizon out for walls and roofs, not for windows, only under our own hypothesis', async () => {
    const saved = declaration(model('electric')), { walls, roofs } = saved.building.envelope
    const horizon = [{ kind: 'permanent', horizon: Array(36).fill(30) }], shaded = []
    for (const { opaqueSolar } of [...walls, ...roofs]) if (opaqueSolar?.exposure === 'EXTERIOR') { opaqueSolar.azimuthalMasks = horizon; shaded.push(opaqueSolar) }
    const run = async profile => (await simulate(withComfortProfile(compileDeclaration(saved, model('electric').climate), profile), { indicators: ['dh'] })).dh
    expect(shaded.length).toBeGreaterThan(0)
    const [published, free] = await Promise.all(['published', 'hypotheses:no-horizon-on-walls'].map(run)), open = (await simulate(model('electric'), { indicators: ['dh'] })).dh
    expect([published, free, open].map(({ status }) => status)).toEqual(['computed', 'computed', 'computed'])
    expect(published.value).toBeLessThan(open.value)
    // With shade on walls and roofs alone, the rule gives the house without any.
    expect(free.value).toBeCloseTo(open.value, 9)
  }, 60000)

  it('opens windows at the setpoint after hot days, and by the indoor temperature at night', () => {
    const day = 20, night = 2, atSetpoint = { atSetpoint: true, followNight: false }, followNight = { atSetpoint: false, followNight: true }
    const at = (hour, ...rest) => opened(hourAt(hour), hour, ...rest)
    expect(at(day, 24.25, 0)).toBe(0)
    expect(at(day, 24.25, 0, atSetpoint)).toBeCloseTo(0.25, 9)
    expect(at(day, 26.25, 0)).toBeCloseTo(0.25, 9)
    expect(at(day, 23.5, 1)).toBe(0)
    expect(at(day, 23.5, 1, atSetpoint)).toBe(1)
    // At night the published window stays as it is, and the other one opens and shuts.
    expect(at(night, 28, 0)).toBe(0)
    expect(at(night, 28, 0, followNight)).toBe(1)
    expect(at(night, 24.25, 1)).toBe(1)
    expect(at(night, 24.25, 1, followNight)).toBeCloseTo(0.25, 9)
    expect(at(day, 26.25, 0, followNight)).toBeCloseTo(0.25, 9)
  })

  it('comes home to a room that cools down as equation 345 of 2012 has it, and keeps the memory running in between (AMB-364)', () => {
    const hypotheses = { atSetpoint: true, followNight: true, onReturn: true, heatingSeason: true }
    /** One hour. `before` is the share, `was` whether people were there in the hour before and its temperature. */
    const step = (celsius, before, was, { occupied = true, heating = false, rules = hypotheses } = {}) => {
      const { state, multiplier } = computeDhBayOpeningControl({
        mode: 'TH_D', usage: 1, protection: 'NONE', groupId: 'g', bayId: 'w', endHour: hourAt(18), legalHour: 18, occupied,
        previous: { groupId: 'g', bayId: 'w', endHour: hourAt(18) - 1, interval: { lower: before, upper: before }, lastHour: { occupied: was[0], operativeC: was[1] } },
        previousOperative: { endHour: hourAt(18) - 1, temperature: 273.15 + celsius }, isHeatingSeasonWithoutCooling: heating,
        occupiedCoolingSetpoint: 299.15, rawComfortLimit: 301.15, outdoorTemperature: 291.15, noiseZone: 'BR1', maximumOpeningArea: 1, adaptiveComfortPeriod: true, hypotheses: rules
      })
      return { share: state.interval.lower, state, multiplier }
    }
    const cooling = [false, 30], warming = [false, 20], home = [true, 30]
    expect([22.5, 23.5, 24.5, 25.5].map(celsius => step(celsius, 0, cooling).share)).toEqual([0, 0.5, 0.5, 1])
    // A room that warms up, or people who were there already, follow the figure.
    for (const was of [warming, home]) expect([23.5, 24.5].map(celsius => step(celsius, 0, was).share)).toEqual([0, expect.closeTo(0.5, 9)])
    expect(step(23.5, 1, warming).share).toBe(1)
    // The windows are shut while nobody is there, but the memory moves.
    const away = step(24.4, 0, home, { occupied: false })
    expect([away.share, away.multiplier]).toEqual([expect.closeTo(0.4, 9), 0])
    expect(away.state.lastHour).toEqual({ occupied: false, operativeC: expect.closeTo(24.4, 9) })
    const without = step(24.4, 0.1, cooling, { occupied: false, rules: { ...hypotheses, onReturn: false } })
    expect([without.share, without.state]).toEqual([0.1, expect.not.objectContaining({ lastHour: expect.anything() })])
    // Heating season: open from 25 to 26 °C and shut from 25 to 24 °C, with 0.3 for noise and everybody opening. The text has 26 to 27 °C and half of the people.
    const asPrinted = { ...hypotheses, heatingSeason: false }, winter = (celsius, before, rules) => step(celsius, before, home, { heating: true, rules })
    expect([winter(25.5, 0).share, winter(24.5, 1).share, winter(25.5, 0).multiplier]).toEqual([0.5, 0.5, 0.3].map(share => expect.closeTo(share, 9)))
    expect([winter(25.5, 0, asPrinted).share, winter(24.5, 1, asPrinted).share, winter(25.5, 0, asPrinted).multiplier]).toEqual([0, 0.5, 0.15].map(share => expect.closeTo(share, 9)))
  })

  it('has the rules for windows alone or with those for the sun', async () => {
    const study = model('electric'), run = (source, profile) => simulate(withComfortProfile(source, profile), { indicators: ['dh'] })
    const [published, open, sun, both] = await Promise.all(['published', windows, solarOnly, windowsAndSun].map(profile => run(study, profile)))
    const ids = report => report.dh.detail.calculationBasis.rules?.map(rule => rule.id)
    expect([published, open, both].map(ids)).toEqual([undefined, ['WINDOWS_AT_SETPOINT', 'WINDOWS_FOLLOW_NIGHT'],
      ['OPAQUE_WINTER_FACTOR', 'BRIDGE_HORIZONTAL_SUN', 'WINDOWS_AT_SETPOINT', 'WINDOWS_FOLLOW_NIGHT']])
    // Either way: windows open earlier in the day, but shut at night once the room is cool.
    expect(open.dh.value).not.toBe(published.dh.value)
    expect(both.dh.value).not.toBe(sun.dh.value)
  }, 60000)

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
