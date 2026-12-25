import { describe, expect, it } from 'vitest'
import {
  bbioProfileOf, bioclimaticDeclaration, compare, compile, compileBioclimatic, compileDeclaration, declaration, exampleHouse, exampleShell,
  explain, simulate, siteOf, teachingClimate, withBbioProfile
} from 'libthbce2020'

const windows = 'hypotheses:windows-all-year'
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
    expect(() => withBbioProfile(study, 'windows')).toThrow(`Choose one of: published, ${windows}.`)
    const saved = bioclimaticDeclaration(study)
    saved.bbio.comparisonProfile = 'windows'
    expect(() => compileBioclimatic(saved, study.climate)).toThrow(/bbio\.comparisonProfile/)
  })
})
