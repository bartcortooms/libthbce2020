import { describe, expect, it } from 'vitest'
import {
  bbioProfileOf, bioclimaticDeclaration, compare, compile, compileBioclimatic, compileDeclaration, declaration, exampleHouse, exampleShell,
  explain, simulate, siteOf, teachingClimate, withBbioProfile
} from 'libthbce2020'
import { calculateThermalBridgeRadiationByGroup } from '../dist/method/core/solar/thermal-bridge-radiation.js'

const windows = 'hypotheses:windows-all-year', bridges = 'hypotheses:bridge-sun'
const prepare = input => compile(input, teachingClimate(siteOf(input)))
const bbioOf = (study, options) => simulate(study, { indicators: ['bbio'], ...options })

describe('the Bbio comparison', () => {
  it('opens a window on days without the authorisation to cool, and changes nothing by default', async () => {
    const study = prepare(exampleShell()), hours = 'all'
    const published = await bbioOf(study, { hours }), compared = await bbioOf(withBbioProfile(study, windows), { hours })
    // An opening outside the cooling season is what Eq. 244 rules out.
    const openedOutside = report => report.hours.bbio.filter(hour => hour.groups.some(group => !group.coolingAuthorized &&
      group.bays.some(bay => (bay.opening?.actualM2 ?? 0) > 0))).length
    expect(openedOutside(published)).toBe(0)
    expect(openedOutside(compared)).toBeGreaterThan(0)
    expect(bbioProfileOf(published)).toBe('published')
    expect(published.bbio.detail).not.toHaveProperty('comparison')
  })

  it('has the windows half open when people come home to a room that cools down, and only then (AMB-364)', async () => {
    // In the south, where rooms are between 22 and 25 °C on some evenings before the heating season.
    const shell = exampleShell(), hours = 'all'
    Object.assign(shell.site, { climateZone: 'H3', department: '13', postalCode: '13000', latitude: 43.3, longitude: 5.4 })
    const study = prepare(shell)
    const [before, after] = await Promise.all([windows, `${windows}+windows-on-return`].map(profile => bbioOf(withBbioProfile(study, profile), { hours })))
    expect(after.bbio.detail.comparison.rules.map(rule => rule.id)).toEqual(['WINDOWS_ALL_YEAR', 'WINDOWS_ON_RETURN'])
    const group = (report, hour) => report.hours.bbio[hour].groups[0], share = (report, hour) => group(report, hour).bays[0].opening.rouv
    const heatingOnly = ({ heatingAuthorized, coolingAuthorized }) => heatingAuthorized && !coolingAuthorized
    const returns = after.hours.bbio.map((_, hour) => hour).filter(hour => hour > 0 && group(after, hour).occupied && !group(after, hour - 1).occupied)
    expect(returns.length).toBeGreaterThan(200)
    const [now, earlier] = [0, 1].map(back => hour => group(after, hour - back).start.operativeC)
    // Shut below 10 °C outside, and open in proportion up to 18 °C.
    const cooler = returns.filter(hour => now(hour) < earlier(hour) && now(hour) > 22 && after.hours.bbio[hour].outdoorC > 10 && after.hours.bbio[hour].outdoorC < Math.min(25, now(hour) + 3) &&
      !heatingOnly(group(after, hour)))
    const half = cooler.filter(hour => now(hour) >= 23 && now(hour) < 25)
    expect([half.length, cooler.filter(hour => now(hour) < 23).length].every(count => count > 0)).toBe(true)
    for (const hour of cooler) {
      // Half of the people act (Pocc). There is no noise.
      const mild = Math.min(1, (after.hours.bbio[hour].outdoorC - 10) / 8), room = now(hour) < 23 ? 0 : now(hour) < 25 ? 0.5 : 1
      expect(share(after, hour)).toBeCloseTo(0.5 * mild * room, 9)
    }
    // Until the first such return nothing differs.
    for (let hour = 0; hour < half[0]; hour++) if (group(before, hour).occupied) expect(share(after, hour)).toBe(share(before, hour))
    expect(share(before, half[0])).toBe(0)
    // A zone with a declaration of shared air has the rule too: here one group that shares it with nobody.
    const { bbio: { initialHumidity, ...bbio }, ...house } = JSON.parse(JSON.stringify(bioclimaticDeclaration(study))), [{ id: zoneId }] = house.building.zones
    const shared = compileBioclimatic({ ...house, bbio: { ...bbio, sharedZoneBbio: { zoneId, hall: 'NONE', airInlets: 'NONE', floorAboveGround: 0, initialHumidity } } }, study.climate)
    expect((await bbioOf(withBbioProfile(shared, `${windows}+windows-on-return`))).bbio.value).toBeCloseTo(after.bbio.value, 6)
  })

  it('leaves the horizon out for walls and roofs, and keeps it for thermal bridges, windows and trees (AMB-365)', async () => {
    let leaves = {}
    const example = prepare(exampleShell()), horizon = () => [{ kind: 'permanent', horizon: Array(36).fill(60), ...leaves }]
    /** The Bbio of the shell with a horizon of 60° on the named parts, which no sun of its site passes for long. */
    const run = async (parts, rule) => {
      const saved = JSON.parse(JSON.stringify(bioclimaticDeclaration(example))), { walls, roofs, windows, linearThermalBridges } = saved.building.envelope
      const [bridge] = linearThermalBridges
      bridge.radiation = { mode: 'DETAILED', annexAzimuth: 0, inclination: 90, sfC: 0.05, sfE: 0.05, exposure: { kind: 'EXTERIOR' },
        masks: parts.includes('bridge') ? { kind: 'AZIMUTHAL', azimuthalMasks: horizon() } : 'NONE' }
      if (parts.includes('walls')) for (const { opaqueSolar } of [...walls, ...roofs]) if (opaqueSolar?.exposure === 'EXTERIOR') opaqueSolar.azimuthalMasks = horizon()
      if (parts.includes('windows')) for (const { baySolar } of windows) baySolar.azimuthalMasks = horizon()
      return (await bbioOf(withBbioProfile(compileBioclimatic(saved, example.climate), rule ? 'hypotheses:no-horizon-on-walls' : 'published'))).bbio.value
    }
    const open = await run([], false)
    expect(await run(['walls'], false)).not.toBeCloseTo(open, 3)
    expect(await run(['walls'], true)).toBeCloseTo(open, 9)
    for (const part of ['bridge', 'windows']) {
      const shaded = await run([part], false)
      expect(shaded).not.toBeCloseTo(open, 3)
      expect(await run([part], true)).toBeCloseTo(shaded, 9)
      expect(await run(['walls', part], true)).toBeCloseTo(shaded, 9)
    }
    // Trees are a mask of their own in the text (§3.2.3.15).
    leaves = { kind: 'deciduous', vegetationStart: 0, vegetationEnd: 8760 }
    const behindTrees = await run(['walls'], false)
    expect(behindTrees).not.toBeCloseTo(open, 3)
    expect(await run(['walls'], true)).toBeCloseTo(behindTrees, 9)
  }, 60000)

  it('gives simplified bridges the sun of a horizontal surface, alone or with the windows', async () => {
    const study = prepare(exampleShell()), noon = 4811
    const run = profile => bbioOf(withBbioProfile(study, profile), { hours: [noon] })
    const [published, sun, both] = await Promise.all(['published', bridges, `${windows}+bridge-sun`].map(run))
    const ids = report => report.bbio.detail.comparison?.rules.map(rule => rule.id)
    expect([ids(published), ids(sun), ids(both)]).toEqual([undefined, ['BRIDGE_HORIZONTAL_SUN'], ['WINDOWS_ALL_YEAR', 'BRIDGE_HORIZONTAL_SUN']])
    // On a clear summer noon the sun is high: a horizontal surface receives more than four walls on average.
    const gain = report => report.hours.bbio[0].groups[0].flows.solarInjectedW
    expect(gain(sun)).toBeGreaterThan(gain(published))
    expect(sun.bbio.detail.components.coolingNeeds).toBeGreaterThan(published.bbio.detail.components.coolingNeeds)
    expect(both.bbio.value).not.toBe(sun.bbio.value)
  })

  it('takes the full length and the horizontal sun at one hour, worked out by hand', () => {
    const bridge = { id: 'b', groupIds: ['g'], length: 10, psiValue: 0.1, bFactor: 1, radiation: { mode: 'SIMPLIFIED', sfC: 0.01, sfE: 0.02 } }
    const weather = { temperature: 24, skyTemperature: 10, directNormalRadiation: 600, diffuseHorizontalRadiation: 100 }
    const gains = rule => calculateThermalBridgeRadiationByGroup([bridge], new Set(['g']), weather, { gamma: Math.PI / 6, psi: 0 }, 4320, undefined, rule).get('g').solar
    // Eq. 298: a quarter of the length faces the beam. Diffuse and reflected light are 100/2 and (600/2 + 100) × 0.2/2.
    expect(gains()).toBeCloseTo(10 * 0.01 * (600 * Math.cos(Math.PI / 6) / 4 + 50 + 40), 10)
    // Horizontal: 600 × sin 30° + 100.
    expect(gains('OWN_HYPOTHESIS:BRIDGE_SUN')).toBeCloseTo(10 * 0.01 * 400, 10)
  })

  it('lets air move between storeys from 3 m of zone height', async () => {
    const storeys = 'hypotheses:air-between-storeys'
    const pair = async height => {
      const saved = bioclimaticDeclaration(prepare(exampleShell()))
      saved.building.zones[0].infiltrationGeometry.hZone = height
      const study = compileBioclimatic(saved, prepare(exampleShell()).climate)
      const [published, compared] = await Promise.all([study, withBbioProfile(study, storeys)].map(each => bbioOf(each)))
      expect(compared.bbio.detail.comparison.rules.map(rule => rule.id)).toEqual(['AIR_BETWEEN_STOREYS'])
      return [published, compared].map(report => report.bbio.detail.components)
    }
    const [low, lowCompared] = await pair(2.9), [tall, tallCompared] = await pair(8)
    expect(lowCompared).toEqual(low)
    // Warm air leaves through the upper leaks and cold air enters below, so a tall zone needs more heat.
    expect(tallCompared.heatingNeeds).toBeGreaterThan(tall.heatingNeeds)
    expect(tallCompared.lightingNeeds).toBe(tall.lightingNeeds)
  })

  it('opens the cooling season later in a home that warms up slowly', async () => {
    const study = prepare(exampleShell()), saved = bioclimaticDeclaration(study)
    // Small windows: less sun, so the heat that opens the season adds up over more days.
    for (const window of saved.building.envelope.windows) window.area *= 0.5
    const small = compileBioclimatic(saved, study.climate)
    const [published, compared] = await Promise.all([small, withBbioProfile(small, 'hypotheses:cooling-start')].map(each => bbioOf(each, { hours: 'all' })))
    const start = report => report.hours.bbio.findIndex(hour => hour.groups[0].coolingAuthorized)
    expect(compared.bbio.detail.comparison.rules.map(rule => rule.id)).toEqual(['COOLING_START_THRESHOLD'])
    // Both begin at 9h, so whole days lie between them.
    expect(start(compared)).toBeGreaterThan(start(published))
    expect((start(compared) - start(published)) % 24).toBe(0)
    expect(compared.bbio.detail.components.heatingNeeds).toBe(published.bbio.detail.components.heatingNeeds)
  })

  it('is named with its result, its explanation and a comparison', async () => {
    const study = prepare(exampleShell())
    const published = await bbioOf(study), compared = await bbioOf(withBbioProfile(study, windows))
    expect(bbioProfileOf(compared)).toBe(windows)
    expect(compared.bbio.detail.comparison.rules).toMatchObject([{ id: 'WINDOWS_ALL_YEAR', status: 'OWN_HYPOTHESIS', source: expect.stringContaining('244') }])
    expect(explain(compared, 'bbio').notes.join(' ')).toContain('our own hypotheses')
    expect(explain(published, 'bbio').notes.join(' ')).not.toContain('hypothes')
    expect(compare(published, compared).notes.join(' ')).toContain(`Bbio profiles differ (published and ${windows})`)
  })

  it('goes with the declaration of a shell and of a house, and comes off again', () => {
    const shell = prepare(exampleShell()), house = prepare(exampleHouse('electric'))
    for (const [study, exported, restore] of [[shell, bioclimaticDeclaration, compileBioclimatic], [house, declaration, compileDeclaration]]) {
      const saved = JSON.parse(JSON.stringify(exported(withBbioProfile(study, windows))))
      expect(saved.bbio.comparisonProfile).toBe(windows)
      expect(exported(withBbioProfile(restore(saved, study.climate), 'published'))).toEqual(exported(study))
    }
  })

  it('refuses an unknown name, chosen or saved', () => {
    const study = prepare(exampleShell())
    expect(() => withBbioProfile(study, 'windows')).toThrow('these words with a + between them: windows-all-year, windows-on-return, no-horizon-on-walls, bridge-sun, air-density, air-between-storeys, roof-leak, crossing, roof-by-slope, room-daylight, meeting-room-light, blind-u-value, shutter-limits, cooling-start, heating-start, opening-height, buffer-windows, wind-sector-limit, roof-windows-in-wind, lamps-next-hour, windows-both-seasons, season-hour.')
    const saved = bioclimaticDeclaration(study)
    saved.bbio.comparisonProfile = 'windows'
    expect(() => compileBioclimatic(saved, study.climate)).toThrow(/bbio\.comparisonProfile/)
  })
})
