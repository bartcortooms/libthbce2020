// AMB-275 to AMB-277: unequal radiators and several kinds of electric heaters in one group of a study file, and a tank whose element has a share of 0. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { branchOf, codes, component, emitterOf, heatersOf, replaced, sharedPump } from './rsee-homes.js'

const pumpOf = declaration => component(declaration, 'heat-pump')
const read = xml => { const found = importRseeEnergy(xml); expect(codes(found.blockers)).toEqual([]); return found }
const blockersOf = xml => codes(importRseeEnergy(xml).blockers)

/** The radiators of four flats, 160 m of pipes, 1.2 m³/h and 120 W on 90 % of the floor, as one record for each of `parts`. */
const inParts = (parts, xml = sharedPump(4, { rails: 0.1 })) => replaced(xml, /<Emetteur>.*?<\/Emetteur>/s, record =>
  parts.map(({ index, ...values }) => Object.entries(values).reduce((text, [name, value]) => replaced(text, new RegExp(`<${name}>[^<]*<`), `<${name}>${value}<`), replaced(record, '<Index>1<', `<Index>${index}<`))).join(''))
const third = { index: 11, Rat_s_ch: 0.3, Lvc: 50, Qnom_Ch: 0.4, Pcirculateur_Ch: 40 }, rest = { index: 12, Rat_s_ch: 0.6, Lvc: 110, Qnom_Ch: 0.8, Pcirculateur_Ch: 80 }

describe('radiators of one group in unequal records', () => {
  it('are the one circuit that they add up to', () => {
    // 50 + 110 = 160 m, 0.4 + 0.8 = 1.2 m³/h and 40 + 80 = 120 W, and the same 1.333 m³/h for the whole floor in both.
    const rounded = value => JSON.parse(JSON.stringify(value), (_, item) => typeof item === 'number' ? Number(item.toPrecision(12)) : item)
    const joined = rounded(read(inParts([third, rest])).declaration)
    expect(pumpOf(joined).hydraulic).toMatchObject({ nominalFlowM3PerHour: 0.3 })
    expect(joined).toEqual(rounded(read(sharedPump(4, { rails: 0.1 })).declaration))
  })

  it('may differ by what the file rounds, and by no more', () => {
    expect(blockersOf(inParts([third, { ...rest, Qnom_Ch: 0.79 }]))).toEqual([])
    expect(blockersOf(inParts([third, { ...rest, Qnom_Ch: 0.75 }]))).toEqual(['HEATING_EMITTERS'])
  })

  it('are refused when their water has another temperature or another minimum flow', () => {
    for (const change of [{ Theta_Dep_Dim_Ch: 60 }, { Umoyen_Vc_Ch: 0.3 }, { Q2nd_Resid: 0.1 }, { Classe_Variation_Spatiale_Chaud: 5 }])
      expect(blockersOf(inParts([third, { ...rest, ...change }])), JSON.stringify(change)).toEqual(['HEATING_EMITTERS'])
  })
})

/** Beside the radiators, radiant heaters on 4 % of the floor and warm air on 6 %, on two generations of 2 and 3 kW. */
const twoKinds = (change = text => text) => {
  const still = text => text.replace('<detection_presence>1<', '<detection_presence>0<')
  let xml = replaced(sharedPump(4, { rails: 0.1 }), '<Rat_s_ch>0.1<', '<Rat_s_ch>0.04<')
  xml = replaced(xml, '</Emetteur_Collection>', change(still(emitterOf(3, 0.06, 9)).replace('<Typologie_Emetteur_Chaud>2<', '<Typologie_Emetteur_Chaud>1<').replace('<Classe_Variation_Spatiale_Chaud>4<', '<Classe_Variation_Spatiale_Chaud>5<')) + '</Emetteur_Collection>')
  xml = replaced(xml, '</Generation_Collection>', heatersOf(9, 1, 3) + '</Generation_Collection>')
  return replaced(xml, '</Distribution_Intergroupe_Chaud_Collection>', branchOf(9, 9) + '</Distribution_Intergroupe_Chaud_Collection>')
}

describe('electric heaters of two kinds beside the radiators', () => {
  it('each count for their part of the floor, on the sum of their powers', async () => {
    const { declaration, approximated } = read(twoKinds()), { electric } = pumpOf(declaration).emitter
    expect(codes(approximated)).toContain('HEATERS_JOINED')
    // 2 + 3 kW for four flats.
    expect(electric).toMatchObject({ convectionCategory: 'AIR_HEATING', spatialClass: 'C', servedAreaRatio: expect.closeTo(0.1, 12), generator: { nominalPower: expect.closeTo(1250, 9) },
      otherHeaters: [{ convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', servedAreaRatio: expect.closeTo(0.04, 12) }] })
    const report = await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh', 'cep'] })
    expect([report.dh.status, report.cep.status]).toEqual(['computed', 'computed'])
  }, 60000)

  it('are refused with presence detection or another way to give heat', () => {
    expect(blockersOf(twoKinds(text => replaced(text, '<detection_presence>0<', '<detection_presence>1<')))).toEqual(['HEATING_EMITTERS'])
    expect(blockersOf(twoKinds(text => replaced(text, '<Typologie_Emetteur_Chaud>1<', '<Typologie_Emetteur_Chaud>6<')))).toEqual(['HEATING_EMITTERS'])
  })
})

describe('a tank whose second heater has a share of 0', () => {
  it('has four equal layers, and the report says so', () => {
    for (const backup of ['element', 'boiler']) {
      const zero = read(sharedPump(4, { backup, tank: { f_aux: 0 } })), half = read(sharedPump(4, { backup, tank: { Statut_faux: 0 } }))
      expect(codes(zero.approximated)).toContain('TANK_SHARE_ZERO')
      expect(codes(half.approximated)).not.toContain('TANK_SHARE_ZERO')
      expect(zero.declaration).toEqual(half.declaration)
    }
  })

  it('has the default of a half with the code 0, whatever number stands beside it (AMB-496)', () => {
    const half = read(sharedPump(4, { backup: 'element' }))
    for (const f_aux of [0, 0.5, 0.99, '']) {
      const { declaration, approximated } = read(sharedPump(4, { backup: 'element', tank: { Statut_faux: 0, f_aux } }))
      expect(JSON.stringify(declaration)).toContain('"heatedFraction":{"status":"SOURCE_DEFAULT_HALF"}')
      expect(JSON.stringify(half.declaration)).toContain('"heatedFraction":{"status":"ENTERED","fraction":0.5}')
      expect(codes(approximated)).not.toContain('TANK_SHARE_ZERO')
    }
    // The text has 2 for the default. The format of the file knows 0 and 1 only.
    for (const Statut_faux of [2, '']) expect(blockersOf(sharedPump(4, { backup: 'element', tank: { Statut_faux } }))).toEqual(['TANK_CONTROL'])
  })

  it('is refused without a share, or with one below 0', () => {
    for (const f_aux of ['', -0.1]) expect(blockersOf(sharedPump(4, { backup: 'element', tank: { f_aux } }))).toEqual(['TANK_CONTROL'])
  })
})
