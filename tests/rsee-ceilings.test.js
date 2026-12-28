import { describe, expect, it } from 'vitest'
import { flatCeilings, importRsee, importRseeGroups, importRseeZones } from 'libthbce2020'
import { groupedFlats, syntheticRsee, zonedFlats } from './rsee-fixture.js'
import { replaced } from './rsee-homes.js'

const dated = (file, date) => file.replace('</Altitude></Simu>', `</Altitude><Date_depot_PC>${date}</Date_depot_PC></Simu>`)
const flats = (dwellings = 2, date = '2025-03-01') => dated(syntheticRsee({ buildings: [{ usage: 2, dwellings, exact: true }] }), date)
const ceilings = file => importRsee(file).report.ceilings
const works = (file, type) => replaced(file, '</Datas_Comp>', `<batiment_collection><batiment><type_travaux>${type}</type_travaux></batiment></batiment_collection></Datas_Comp>`)
const missing = file => { const read = ceilings(file); expect(read.maxima).toBeUndefined(); return read.missing.map(({ fact }) => fact) }

describe('the ceilings that follow from a study file (AMB-298)', () => {
  it('gives those of flats with the facts of the file', () => {
    const { usage, facts, missing: open, maxima } = ceilings(flats())
    expect([usage, open]).toEqual(['FLATS', []])
    expect(facts).toMatchObject({ climateZone: 'H1c', altitude: 100, habitableArea: 100, dwellings: 2, noiseZone: 'BR1', airConditioned: false, permitDepositDate: '2025-03-01' })
    // H1c, two flats of 50 m²: 65 × 1.15 − 1 + 19.5 − 1.5 and 70 × 1.05 + 2.5 + 13 − 1.
    expect(maxima.bbio.maximum).toBeCloseTo(91.75, 10)
    expect(maxima.cepNr.maximum).toBeCloseTo(88, 10)
    expect(maxima.cep.maximum).toBeCloseTo(85 * 88 / 70, 10)
    const { bbio, cep } = flatCeilings(facts)
    expect({ bbio, cep }).toStrictEqual({ bbio: maxima.bbio, cep: maxima.cep })
  })

  it('gives those of a house, and of a row by its mean house', () => {
    const row = (dwellings, change = file => file) => ceilings(change(dated(syntheticRsee({ buildings: [{ dwellings, exact: true }] }), '2024-05-01')))
    // H1c, 100 m²: 63 × 1.2 − 1, as 49 − 0.5 × 100, and 55 × 1.1 + 49.5 − 55.
    const one = row(1)
    expect([one.usage, one.maxima.bbio.maximum, one.maxima.cepNr.maximum]).toEqual(['HOUSE', expect.closeTo(74.6, 10), expect.closeTo(one.maxima.cepNr.base * (1 + one.maxima.cepNr.coefficients.geo) - 5.5, 10)])
    // Two of 50 m²: 24 points. With 10 m² of low attic floor on 100 m² Mbcombles is 0.04.
    const two = row(2, file => replaced(file, '<S_combles>0<', '<S_combles>10<'))
    expect(two.facts).toMatchObject({ habitableArea: 50, finishedAtticFloorAreaBelow1p8: 5 })
    expect(two.maxima.bbio.maximum).toBeCloseTo(63 * 1.24 + 24, 10)
  })

  it('takes the mean flat of each zone, and leaves the ceilings of the building out of the parts', () => {
    const file = dated(zonedFlats().whole, '2025-03-01'), { facts, maxima } = ceilings(file)
    // 100 m² for two flats and 150 m² for three: each mean is 50 m². 65 × 1.15 − 1 + 19.5 − 3.75.
    expect(facts.zones).toEqual([{ habitableArea: 100, dwellings: 2 }, { habitableArea: 150, dwellings: 3 }])
    expect(maxima.bbio.maximum).toBeCloseTo(89.5, 10)
    const zones = importRseeZones(file)
    expect(zones.envelope.report.ceilings.maxima).toStrictEqual(maxima)
    for (const { summer } of zones.zones) expect(summer.envelope.report).not.toHaveProperty('ceilings')
    for (const { groups } of importRseeGroups(dated(groupedFlats().whole, '2025-03-01')).zones) for (const { summer } of groups) expect(summer?.envelope.report ?? {}).not.toHaveProperty('ceilings')
  })

  it('names a fact that the file does not settle, and gives no maximum', () => {
    expect(missing(syntheticRsee({ buildings: [{ usage: 2, dwellings: 2, exact: true }] }))).toEqual(['permitDepositDate'])
    expect(missing(flats(2, '2021-05-01'))).toEqual(['permitDepositDate'])
    expect(missing(flats(2, '2026-07-01'))).toEqual(['ceilingHeight'])
    expect(missing(works(flats(), 2))).toEqual(['applicability'])
    expect(ceilings(works(flats(), 1)).missing).toEqual([])
    expect(missing(replaced(flats(), '<Exp_BR_Groupe>1<', '<Exp_BR_Groupe>0<'))).toEqual(['noiseZone'])
    // Category 2 without cooling, then where it cannot exist: Rhône is in H1c.
    const second = replaced(flats(), '<Categorie_CE>1<', '<Categorie_CE>2<')
    expect(missing(second)).toEqual(['constraint'])
    expect(missing(replaced(second, '<Is_Climatise>0<', '<Is_Climatise>1<'))).toEqual(['constraint'])
  })

  it('reads the ceiling height of a zone from July 2026', () => {
    const { facts, maxima } = ceilings(replaced(flats(2, '2026-07-01'), '<Hauteur_Zone>', '<HSP_moy>2.7</HSP_moy><Hauteur_Zone>'))
    expect(facts.ceilingHeight.meters).toBe(2.7)
    expect(maxima.bbio.maximum).toBeCloseTo(91.75 + 65 * 0.08 / 1.5, 10)
  })

  it('needs one noise class where it decides, by group', () => {
    const { grouped, cold, large, usual } = groupedFlats(), loud = replaced(usual, '<Exp_BR_Groupe>1<', '<Exp_BR_Groupe>2<')
    const file = groups => dated(grouped(groups), '2025-03-01')
    expect(missing(file([cold, large, loud]))).toEqual(['noiseZone'])
    // Department 18 is in H2b, where no class changes the maximum.
    expect(ceilings(file([cold, large, loud]).replace('<Departement>69<', '<Departement>18<')).maxima.bbio.coefficients.bruit).toBe(0)
    const both = [loud, replaced(loud, '<Exp_BR_Groupe>2<', '<Exp_BR_Groupe>3<')]
    expect(ceilings(file(both)).maxima.bbio.coefficients.bruit).toBe(0.1)
  })
})
