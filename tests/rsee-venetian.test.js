// Venetian blinds of a study file. The tables are invented, with a value in every cell that tells its place.
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, compileDeclaration, importRsee, importRseeEnergy, importRseeSummer, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { syntheticRsee } from './rsee-fixture.js'

// Rows of slats at 90°, 75°, … 0° (Annexe III pp. 235 and 236), numbered 0 to 6 here.
const table = row => [0, 1, 2, 3, 4, 5, 6].map(slats => row(slats).map(value => +value.toFixed(6)).join(' ')).join(' ;')
// Six heights of the sun, then diffuse and reflected light. `more` tells the tables of winter and summer apart.
const solar = more => table(slats => [0, 1, 2, 3, 4, 5, 6, 7].flatMap(place => [slats * (8 - place) / 100, 0.02 + more + slats / 100, place / 1000]))
const light = more => table(slats => [...[0, 1, 2, 3, 4, 5].flatMap(height => [more + slats * (8 - height) / 80, slats / 100]), slats / 20, slats / 15, slats / 30])
const tables = { M_fixe_Sw_BC: solar(0), M_fixe_Sw_E: solar(0.01), M_fixe_Tl_BC: light(0), M_fixe_Tl_E: light(0.004) }

/** The study with `code` as the protection of its first window, which had a manual shutter. */
const withBlind = (code, own = tables) => syntheticRsee({ buildings: [{ energy: true, exact: true }] })
  .replace('<M_suntracking_Sw_BC>0 0 ;0 0</M_suntracking_Sw_BC><M_fixe_Sw_BC>0 0 ;0 0</M_fixe_Sw_BC>', Object.entries(own).map(([name, text]) => `<${name}>${text}</${name}>`).join(''))
  .replace('<Choix_PM_GPM>2<', `<Choix_PM_GPM>${code}<`)
const find = (notes, code) => notes.find(note => note.code === code)

describe('Venetian blinds of a study file', () => {
  it('reads the slats at 45° for Bbio and Cep and closed slats for DH (AMB-211)', () => {
    const { declaration, report } = importRsee(withBlind(8)), [bay] = declaration.building.envelope.windows
    expect(bay).toMatchObject({ pmType: 'store_venitien', gpmControl: 'manual', pmStoreIsExterior: true, hasSecondPM: false, pmAirPassageClass: 1, uValueWithPM: 1.1 })
    const { coefficients } = bay.manualVenetianOptics
    // The fourth row. A low sun: Sw1 = 3 × 8 / 100, Sw2 = 0.02 + 3 / 100. A sun at 75°, the sixth height: 3 × 3 / 100 and 5 / 1000.
    expect(coefficients.direct).toHaveLength(6)
    expect(coefficients.direct[0]).toEqual({ solar: { sw1: 0.24, sw2: 0.05, sw3: 0 }, light: { global: 0.3, diffuse: 0.03 } })
    expect(coefficients.direct[5]).toEqual({ solar: { sw1: 0.09, sw2: 0.05, sw3: 0.005 }, light: { global: 0.1125, diffuse: 0.03 } })
    expect(coefficients).toMatchObject({ diffuseSolar: { sw1: 0.06, sw2: 0.05, sw3: 0.006 }, reflectedSolar: { sw1: 0.03, sw2: 0.05, sw3: 0.007 }, diffuseLight: 0.15, reflectedLight: { global: 0.2, diffuse: 0.1 } })
    expect(bay.manualVenetianOpticsThC).toEqual(bay.manualVenetianOptics)
    // The first row of the summer tables, with the sun at 0°.
    expect(bay.manualVenetianOpticsThD).toMatchObject({ directSolar: { sw1: 0, sw2: 0.03, sw3: 0 }, diffuseSolar: { sw1: 0, sw2: 0.03, sw3: 0.006 }, reflectedSolar: { sw1: 0, sw2: 0.03, sw3: 0.007 },
      directLight: { global: 0.004, diffuse: 0 }, diffuseLight: 0, reflectedLight: { global: 0, diffuse: 0 } })
    expect(find(report.mapped, 'VENETIAN_BLINDS')).toMatchObject({ count: 1, effect: 'none' })
    expect(report.verdict.complete).toBe(true)
    expect(report.unrecognised).toEqual([])
    // Rows for slats turned the other way may follow.
    const longer = Object.fromEntries(Object.entries(tables).map(([name, text]) => [name, text + ' ;' + text.split(' ;').slice(1).join(' ;')]))
    expect(importRsee(withBlind(8, longer)).declaration.building.envelope.windows[0]).toEqual(bay)
  })

  it('leaves an automatic one out and says that cooling is then too high', () => {
    for (const code of [7, 9]) {
      const { declaration, report } = importRsee(withBlind(code))
      expect(declaration.building.envelope.windows[0].pmType).toBeUndefined()
      const note = find(report.dropped, 'VENETIAN_BLIND')
      expect(note).toMatchObject({ count: 1, effect: 'direction-known', direction: { cooling: 'higher' } })
      expect(note.message).toContain('They are in the file with their slats')
      expect(find(report.dropped, 'UNUSED_VALUES').fields).not.toContain('Baie/M_fixe_Tl_E')
      expect(importRseeSummer(withBlind(code)).blockers.map(item => item.code)).toEqual(['PROTECTION'])
    }
  })

  it('leaves out one without usable tables, or in a sloping window', () => {
    const zeros = tables.M_fixe_Sw_BC.replace(/[\d.]+/g, '0'), missing = { M_fixe_Sw_BC: tables.M_fixe_Sw_BC, M_fixe_Tl_BC: tables.M_fixe_Tl_BC }
    // More diffuse light than light.
    const impossible = { ...tables, M_fixe_Tl_BC: tables.M_fixe_Tl_BC.replaceAll(' 0.03 ', ' 0.9 ') }
    const files = [withBlind(8, missing), withBlind(8, { ...tables, M_fixe_Sw_BC: zeros }), withBlind(8, impossible), withBlind(8, { ...tables, M_fixe_Sw_BC: '0.1 0.2 ;0.3 0.4' }),
      withBlind(8).replace('<Alpha>0</Alpha><Beta>90</Beta><Ab>6<', '<Alpha>0</Alpha><Beta>80</Beta><Ab>6<')]
    for (const file of files) {
      const { declaration, report } = importRsee(file)
      expect(find(report.dropped, 'VENETIAN_SLATS')).toMatchObject({ count: 1, effect: 'direction-unknown' })
      expect(declaration.building.envelope.windows[0].pmType).toBeUndefined()
      expect(importRseeSummer(file).blockers.map(item => item.code)).toEqual(['PROTECTION'])
    }
  })

  it('calculates Bbio, DH and Cep of such a house', async () => {
    // The window looks south, so that the blind matters.
    const south = file => file.replace('<Alpha>0</Alpha><Beta>90</Beta><Ab>6<', '<Alpha>180</Alpha><Beta>90</Beta><Ab>6<')
    const needs = async file => {
      const { declaration } = importRsee(south(file))
      return (await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['bbio'] })).bbio.detail.annualEnergy
    }
    const blind = await needs(withBlind(8)), bare = await needs(withBlind(0))
    expect(blind.cooling).toBeLessThan(bare.cooling)
    expect(blind.lighting).toBeGreaterThan(bare.lighting)
    const { declaration, blockers } = importRseeEnergy(south(withBlind(8)))
    expect(blockers).toEqual([])
    const results = await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh', 'cep'] })
    expect(results.dh.status).toBe('computed')
    expect(results.cep.status).toBe('computed')
  }, 60000)
})
