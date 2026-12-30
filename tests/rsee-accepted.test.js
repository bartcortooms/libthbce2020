// Study files that were refused for a detail that decides nothing, or that the text settles (AMB-440 to AMB-444). All files are invented.
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, compileDeclaration, importRsee, importRseeEnergy, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { codes, replaced, study } from './rsee-homes.js'

const flats = () => study(4, { usage: 2 })
const results = async xml => {
  const { declaration, blockers } = importRseeEnergy(xml)
  expect(codes(blockers)).toEqual([])
  const { bbio, dh, cep } = await simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['bbio', 'dh', 'cep'] })
  return [bbio, dh, cep].map(({ value }) => value)
}
const close = (found, wanted) => found.forEach((value, i) => expect(value).toBeCloseTo(wanted[i], 8))

describe('a flat window with a horizon (AMB-440)', () => {
  // Hills of 0° to 5°, higher on one side.
  const hills = Array.from({ length: 36 }, (_, i) => i % 6)
  /** The first window of each file lies flat. */
  const flat = (alpha, heights) => replaced(flats(), /<Baie>.*?<\/Baie>/s, text => [[/<Alpha>[^<]*</, `<Alpha>${alpha}<`], [/<Beta>[^<]*</, '<Beta>0<'],
    [/<Masque_Collection>.*<\/Masque_Collection>/s, `<Masque_Collection><Masque_Lointain_Azimutal><Index>1</Index><Gamma>${heights.join(' ')}</Gamma><Vegetation>0</Vegetation></Masque_Lointain_Azimutal></Masque_Collection>`]]
    .reduce((own, [from, to]) => replaced(own, from, to), text))
  const windowOf = xml => { const { declaration, report } = importRsee(xml); return { window: declaration.building.envelope.windows[0], mapped: codes(report.mapped) } }

  it('counts the sectors from the direction in the file', () => {
    expect(windowOf(flat(30, hills))).toMatchObject({ window: { orientation: 30, inclination: 0 }, mapped: expect.arrayContaining(['FLAT_BAY_HORIZON']) })
    // The same height all round needs no direction.
    const even = windowOf(flat(30, Array(36).fill(5)))
    expect(even.window.orientation).toBe('H')
    expect(even.mapped).not.toContain('FLAT_BAY_HORIZON')
  })

  it('gives the same results when the window and its horizon turn against each other', async () => {
    const side = Array.from({ length: 36 }, (_, i) => i < 12 ? 5 : 0), turned = side.map((_, i) => side[(i + 9) % 36])
    const [first, same, other] = [await results(flat(30, side)), await results(flat(120, turned)), await results(flat(120, side))]
    close(same, first)
    expect(other[0]).not.toBeCloseTo(first[0], 8)
  }, 60000)
})

describe('a surface of 0 m² (AMB-441)', () => {
  /** A copy of the first wall or window, on the other side of the building. */
  const withMore = (tag, field, size, unusual = '') => replaced(flats(), new RegExp(`<${tag}>.*?</${tag}>`, 's'),
    text => text + replaced(replaced(text, new RegExp(`<${field}>[^<]*<`), `<${field}>${size}<`), /<Alpha>[^<]*</, '<Alpha>270<').replace(`</${tag}>`, `${unusual}</${tag}>`))
  const surfaces = [['wall', 'Paroi_Opaque', 'Ak'], ['window', 'Baie', 'Ab']]

  it.each(surfaces)('is left out with a note: a %s', (_, tag, field) => {
    const plain = importRsee(flats()), { declaration, report } = importRsee(withMore(tag, field, 0))
    expect(report.dropped.find(({ code }) => code === 'NO_AREA')).toMatchObject({ count: 1, effect: 'none' })
    expect(report.unrecognised).toEqual([])
    expect(codes(plain.report.dropped)).not.toContain('NO_AREA')
    const { walls, windows } = declaration.building.envelope, usual = plain.declaration.building.envelope
    expect([walls.length, windows.length]).toEqual([usual.walls.length, usual.windows.length])
    expect(codes(importRseeEnergy(withMore(tag, field, 0)).blockers)).toEqual([])
  })

  it.each(surfaces)('changes nothing, as a %s of almost 0 m² shows', async (_, tag, field) => {
    const [none, little] = [await results(withMore(tag, field, 0)), await results(withMore(tag, field, 1e-9))]
    expect(none).toEqual(await results(flats()))
    little.forEach((value, i) => expect(Math.abs(value / none[i] - 1)).toBeLessThan(1e-5))
  }, 60000)

  it('is not a negative area, which is still an error', async () => {
    const { declaration } = importRsee(withMore('Paroi_Opaque', 'Ak', -1)), { bbio } = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['bbio'] })
    expect(bbio.status).not.toBe('computed')
  })
})
