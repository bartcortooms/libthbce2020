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
const following = { M_suntracking_Sw_BC: solar(0), M_suntracking_Sw_E: solar(0.01), M_suntracking_Tl_BCE: light(0.002) }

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

  const settings = { eclimAutoLux: 25000, tophLimHighC: 26, tophLimLowC: 25, vventlimAutoMs: 8 }
  const codes = notes => notes.map(note => note.code)
  it('reads an automatic one with slats at 45° and the settings that are supplied (AMB-212)', () => {
    const { declaration, report } = importRsee(withBlind(9), { automaticProtection: settings }), [bay] = declaration.building.envelope.windows
    const [byHand] = importRsee(withBlind(8)).declaration.building.envelope.windows
    // The control of these blinds does not look at the temperature.
    expect(bay).toEqual({ ...byHand, gpmControl: 'auto', gpmClockType: 0, gpmAutoController: { eclimAutoLux: 25000, vventlimAutoMs: 8 } })
    expect(find(report.mapped, 'AUTOMATIC_VENETIAN_BLINDS')).toMatchObject({ count: 1, effect: 'none' })
    expect(find(report.approximated, 'AUTOMATIC_SETTINGS_SUPPLIED').message).toContain('8 m/s of wind')
    expect(importRseeSummer(withBlind(9), { automaticProtection: settings }).blockers).toEqual([])
  })

  it('reads slats that follow the sun from the row that belongs to each height', () => {
    const { declaration, report } = importRsee(withBlind(7, following), { automaticProtection: settings }), [bay] = declaration.building.envelope.windows
    const { kind, heights } = bay.manualVenetianOptics
    expect([kind, heights.length]).toEqual(['SUN_TRACKING_BAY', 6])
    // A sun at 0° on closed slats, the first row and the first height.
    expect(heights[0]).toEqual({ directSolar: { sw1: 0, sw2: 0.02, sw3: 0 }, diffuseSolar: { sw1: 0, sw2: 0.02, sw3: 0.006 }, reflectedSolar: { sw1: 0, sw2: 0.02, sw3: 0.007 },
      directLight: { global: 0.002, diffuse: 0 }, diffuseLight: 0, reflectedLight: { global: 0, diffuse: 0 } })
    // A sun at 60° on slats at 30°, the fifth row and the fifth height: Sw1 = 4 × 4 / 100, for diffuse light 4 × 2 / 100. Light 0.002 + 4 × 4 / 80.
    expect(heights[4]).toEqual({ directSolar: { sw1: 0.16, sw2: 0.06, sw3: 0.004 }, diffuseSolar: { sw1: 0.08, sw2: 0.06, sw3: 0.006 }, reflectedSolar: { sw1: 0.04, sw2: 0.06, sw3: 0.007 },
      directLight: { global: 0.202, diffuse: 0.04 }, diffuseLight: 0.2, reflectedLight: { global: 0.266667, diffuse: 0.133333 } })
    expect(bay.manualVenetianOpticsThC).toEqual(bay.manualVenetianOptics)
    // DH: the first row of its own solar table and of the only table of light, with the sun at 0°.
    expect(bay.manualVenetianOpticsThD).toMatchObject({ directSolar: { sw1: 0, sw2: 0.03, sw3: 0 }, directLight: { global: 0.002, diffuse: 0 } })
    expect(report.unrecognised).toEqual([])
  })

  it('takes the light and wind limits and the clock of the file before those that are supplied', () => {
    const file = withBlind(9).replace('<Type_Horl>0<', '<Eclim_Auto>40000</Eclim_Auto><Vvent_Lim_Auto>12</Vvent_Lim_Auto><Type_Horl>1<')
    const { declaration, report } = importRsee(file, { automaticProtection: settings })
    expect(declaration.building.envelope.windows[0]).toMatchObject({ gpmControl: 'auto', gpmClockType: 1, gpmAutoController: { eclimAutoLux: 40000, vventlimAutoMs: 12 } })
    expect(codes(report.approximated)).not.toContain('AUTOMATIC_SETTINGS_SUPPLIED')
    expect(report.verdict.complete).toBe(true)
    const own = withBlind(9).replace('<Type_Horl>0<', '<M_Rprot1_Auto_SV>0 1</M_Rprot1_Auto_SV><Type_Horl>0<')
    expect(codes(importRsee(own, { automaticProtection: settings }).report.approximated)).toContain('AUTOMATIC_MATRIX')
  })

  it('assumes what neither the file nor the caller gives: 15,000 lux, and no wind that raises it (AMB-212)', () => {
    const { vventlimAutoMs, ...noWind } = settings
    expect(vventlimAutoMs).toBe(8)
    const limitsOf = (file, options) => {
      const { declaration, report } = importRsee(file, options), [{ gpmControl, gpmAutoController }] = declaration.building.envelope.windows
      expect(gpmControl).toBe('auto')
      expect(importRseeSummer(file, options).blockers).toEqual([])
      return [gpmAutoController, ['VENETIAN_LIMITS_ASSUMED', 'AUTOMATIC_SETTINGS_SUPPLIED'].map(code => codes(report.approximated).includes(code))]
    }
    const both = { eclimAutoLux: 15000, vventlimAutoMs: 100 }
    expect(limitsOf(withBlind(9))).toEqual([both, [true, false]])
    expect(limitsOf(withBlind(7, following))).toEqual([both, [true, false]])
    expect(limitsOf(withBlind(9), { automaticProtection: noWind })).toEqual([{ eclimAutoLux: 25000, vventlimAutoMs: 100 }, [true, true]])
    // The file has the light, so the caller adds nothing without a wind limit.
    const light = withBlind(9).replace('<Type_Horl>0<', '<Eclim_Auto>40000</Eclim_Auto><Type_Horl>0<')
    expect(limitsOf(light, { automaticProtection: noWind })).toEqual([{ eclimAutoLux: 40000, vventlimAutoMs: 100 }, [true, false]])
    // Inside, the wind does not matter.
    const inside = withBlind(9).replace('<Prot_Ext>1<', '<Prot_Ext>0<')
    expect(limitsOf(inside)).toEqual([{ eclimAutoLux: 15000 }, [true, false]])
    expect(limitsOf(inside, { automaticProtection: noWind })).toEqual([{ eclimAutoLux: 25000 }, [false, true]])
    const { message, effect } = find(importRsee(withBlind(9)).report.approximated, 'VENETIAN_LIMITS_ASSUMED')
    expect(message).toMatch(/no conventional value.*15000 lux.*one study/)
    expect(effect).toBe('direction-unknown')
  })

  it('does not guess a control that the file has and that cannot be used', () => {
    // A clock with set hours, and no hours.
    const noHours = file => file.replace('<Type_Horl>0<', '<Type_Horl>2<')
    const { declaration, report } = importRsee(noHours(withBlind(9)))
    expect(declaration.building.envelope.windows[0]).toEqual(importRsee(withBlind(8)).declaration.building.envelope.windows[0])
    expect(find(report.approximated, 'VENETIAN_SETTINGS')).toMatchObject({ count: 1, direction: { heating: 'higher', cooling: 'higher' } })
    expect(codes(importRseeSummer(noHours(withBlind(9))).blockers)).toEqual(['PROTECTION'])
    // Slats that follow the sun and none at 45°: nothing to work by hand.
    const without = importRsee(noHours(withBlind(7, following)))
    expect(without.declaration.building.envelope.windows[0].pmType).toBeUndefined()
    expect(find(without.report.dropped, 'VENETIAN_BLIND')).toMatchObject({ count: 1, effect: 'direction-known', direction: { cooling: 'higher' } })
    expect(codes(importRseeSummer(noHours(withBlind(7, following))).blockers)).toEqual(['PROTECTION'])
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
    for (const [file, options] of [[withBlind(8), {}], [withBlind(9), { automaticProtection: settings }], [withBlind(7, following), { automaticProtection: settings }]]) {
      const { declaration, blockers } = importRseeEnergy(south(file), options)
      expect(blockers).toEqual([])
      const results = await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh', 'cep'] })
      expect([results.dh.status, results.cep.status]).toEqual(['computed', 'computed'])
    }
  }, 120000)
})
