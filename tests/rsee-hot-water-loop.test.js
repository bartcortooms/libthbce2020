// AMB-195: the hot water loop of a study file, between shared tanks and the homes, for DH.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeSummer, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { codes, component, looped, replaced, study } from './rsee-homes.js'

const dhOf = async declaration => simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh'], hours: 'all' })
const loopIn = declaration => component(declaration, 'hot-water').system.secondary.primaryNetwork

describe('the hot water loop of a study file', () => {
  it('is read with its shared tanks, whatever heats them outside', async () => {
    const { declaration, blockers, mapped, approximated } = importRseeSummer(looped())
    expect(blockers).toEqual([])
    expect(codes(mapped)).toContain('HOT_WATER_LOOP')
    expect(codes(approximated)).toContain('TANKS_OUTSIDE')
    for (const code of ['LOOP_OF_BUILDINGS', 'TANKS_AND_HOMES']) expect(codes(approximated)).not.toContain(code)
    expect(loopIn(declaration)).toMatchObject({ kind: 'LOOP', homes: 4, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, pumpPowerW: 40 })
    expect(component(declaration, 'hot-water').system).toMatchObject({ location: 'OUTDOORS', tanksPerHome: 0.5, tank: { volume: 180 } })
    const report = await dhOf(declaration)
    expect(report.dh.status).toBe('computed')
    // 60 m at 50.5 °C on average in rooms counted at 20 °C lose 0.2 · 60 · 30.5 = 366 W. A quarter is for each home, and 0.3 of it goes to the air an hour later
    // (Eqs. 1743 and 1744, Table 324). Nobody draws water in the first hours of the year, and the tanks outside give nothing.
    expect(report.hours.comfort[2].hotWaterRecovery.convectiveW).toBeCloseTo(0.3 * 366 / 4, 9)
  }, 60000)

  it('warms the flats in summer', async () => {
    const [short, long] = await Promise.all([1, 60].map(length => dhOf(importRseeSummer(looped({ changes: { l_vc_prim_bcl_e: length } })).declaration)))
    expect(long.dh.value).toBeGreaterThan(short.dh.value + 10)
  }, 60000)

  it('is shared by floor area when it serves another building too (Eq. 1737)', () => {
    // The other building has 600 m² beside the 400 m² of this one.
    const xml = replaced(looped(), /<Batiment>.*?<\/Batiment>/s, text => text + replaced(replaced(text, '<Index>1<', '<Index>2<'), '<SHAB>400<', '<SHAB>600<'))
    const { declaration, blockers, approximated } = importRseeSummer(xml, { building: 0 })
    expect(blockers).toEqual([])
    expect(codes(approximated)).toContain('LOOP_OF_BUILDINGS')
    const { heatedLength, outsideLength, pumpPowerW, homes } = loopIn(declaration)
    expect([heatedLength, outsideLength, pumpPowerW].map(value => Number(value.toFixed(9)))).toEqual([24, 4, 16])
    expect(homes).toBe(4)
  })

  it('may hang on heat pump tanks in the heated volume, and not on others there', () => {
    const { declaration, blockers, approximated } = importRseeSummer(looped({ outside: false }))
    expect(blockers).toEqual([])
    expect(codes(approximated)).not.toContain('TANKS_OUTSIDE')
    expect(component(declaration, 'hot-water').system).toMatchObject({ location: 'HEATED_VOLUME', secondary: { outsidePipe: 'NONE', primaryNetwork: { heatedLength: 60 } } })
    expect(codes(importRseeSummer(looped({ outside: false, gas: true })).blockers)).toEqual(['HOT_WATER_SYSTEM'])
  })

  it('is refused when its values are missing or it has a heater, and always for Cep', () => {
    const blockedBy = changes => codes(importRseeSummer(looped({ changes })).blockers)
    for (const changes of [{ u_prim_e: '' }, { l_vc_prim_bcl_e: 0, l_hvc_prim_bcl_e: 0 }, { l_vc_prim_bcl_e: '' }, { p_circ_prim_e: '' }, { Is_Rechauf_Bcl_e: 1 }, { Id_Gen: 99 }]) expect(blockedBy(changes), JSON.stringify(changes)).toEqual(['HOT_WATER_LOOP_VALUES'])
    // A pipe with a heating wire is another kind of network.
    expect(blockedBy({ Type_Reseau_Intergroupe_ECS: 2 })).toEqual(['HOT_WATER_SYSTEM'])
    expect(codes(importRseeEnergy(looped({ outside: false })).blockers)).toContain('HOT_WATER_NETWORK')
  })

  it('takes many parts of the floor that are each rounded at the fourth digit', () => {
    // Sixteen flats with 0.0625 each, written so that the sum is 0.9998.
    let place = 0
    const xml = study(16, { usage: 2 }).replace(/<Rat_em_e>[^<]*</g, () => `<Rat_em_e>${place++ < 2 ? 0.0624 : 0.0625}<`)
    expect(codes(importRseeSummer(xml).blockers)).toEqual([])
    expect(codes(importRseeSummer(study(2, { usage: 2 }).replace(/<Rat_em_e>[^<]*</g, '<Rat_em_e>0.4999<')).blockers)).toEqual(['HOT_WATER_VALUES'])
  })
})
