// Study files that were refused for a detail that decides nothing, or that the text settles (AMB-440 to AMB-448). All files are invented.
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
    // The same height all round needs no direction, but the wind can ask for it (AMB-622).
    const even = windowOf(flat(30, Array(36).fill(5)))
    expect(even.window.orientation).toBe(30)
    expect(even.mapped).not.toContain('FLAT_BAY_HORIZON')
  })

  it('gives the same results when the window and its horizon turn against each other', async () => {
    const side = Array.from({ length: 36 }, (_, i) => i < 12 ? 5 : 0), turned = side.map((_, i) => side[(i + 9) % 36])
    const [first, same, other] = [await results(flat(30, side)), await results(flat(120, turned)), await results(flat(120, side))]
    close(same, first)
    expect(other[0]).not.toBeCloseTo(first[0], 8)
  }, 60000)
})

describe('an engine input written for hourly results (AMB-445)', () => {
  const engineInput = xml => xml.match(/<Entree_Projet[\s\S]*<\/Entree_Projet>/)[0].replace(/^<Entree_Projet/, '<Projet').replace(/<\/Entree_Projet>$/, '</Projet>')
  const inside = (xml, parent, fields) => replaced(xml, new RegExp(`<${parent}>`, 'g'), `<${parent}>${fields}`)
  const hourly = ({ weather = 0, base = 0, pipes = 53, schedules = 0, inertia = 0 } = {}) => inside(inside(inside(engineInput(flats()), 'Simu',
    `<Source_Meteo>${weather}</Source_Meteo><Temp_base>${base}</Temp_base><Theta_2nd_e>${pipes}</Theta_2nd_e><Repertoire_meteo>C:\\MARKER-person\\weather</Repertoire_meteo>`), 'Zone',
  `<OpenScenarii_Mode>${schedules}</OpenScenarii_Mode><FullPathScenario>C:\\MARKER-person\\project.csv</FullPathScenario>`), 'Inertie',
  `<Use_Custom_Inerties_Sequentielle_Annuelle_ThBC>${inertia}</Use_Custom_Inerties_Sequentielle_Annuelle_ThBC>`)

  it('is the same study as without its extra fields', () => {
    const usual = importRseeEnergy(engineInput(flats())), { declaration, blockers } = importRseeEnergy(hourly()), { report } = importRsee(hourly())
    expect(codes(blockers)).toEqual([])
    expect(declaration).toEqual(usual.declaration)
    expect(report.unrecognised).toEqual([])
    const lines = report.dropped.filter(({ code }) => ['RUN_SWITCHES', 'RUN_PATHS', 'WATER_PIPE_TEMPERATURE'].includes(code))
    expect(lines.map(({ code, count, effect }) => [code, count, effect]).sort()).toEqual([['RUN_PATHS', 2, 'none'], ['RUN_SWITCHES', 4, 'none'], ['WATER_PIPE_TEMPERATURE', 1, 'none']])
  })

  it.each([
    [{ weather: 1 }, 'Simu/Source_Meteo=1'], [{ base: 18 }, 'Simu/Temp_base=18'], [{ pipes: 55 }, 'Simu/Theta_2nd_e=55'], [{ schedules: 2 }, 'Zone/OpenScenarii_Mode=2'],
    [{ inertia: 1 }, 'Inertie/Use_Custom_Inerties_Sequentielle_Annuelle_ThBC=1']
  ])('names another value: %o', (changes, name) => {
    const { blockers } = importRseeEnergy(hourly(changes)), { report } = importRsee(hourly(changes))
    expect(report.unrecognised).toEqual([{ kind: 'value', name, count: 1 }])
    expect(codes(blockers)).toContain('UNRECOGNISED_CONTENT')
  })

  it('never quotes a path', () => {
    for (const changes of [{}, { weather: 'C:\\\\MARKER-person' }]) expect(JSON.stringify([importRsee(hourly(changes)), importRseeEnergy(hourly(changes))])).not.toContain('MARKER')
  })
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

/** The first record of a kind with other values. */
const changed = (tag, fields, xml = flats()) => replaced(xml, new RegExp(`<${tag}>.*?</${tag}>`, 's'),
  text => Object.entries(fields).reduce((own, [name, value]) => replaced(own, new RegExp(`<${name}>[^<]*<`), `<${name}>${value}<`), text))

describe('the noise class of a window that does not open (AMB-446)', () => {
  const closed = noise => changed('Baie', { Baie_ouvrable: 0, Exp_BR: noise })

  it('may be anything, and changes nothing', async () => {
    for (const noise of [0, 4, '']) {
      const { declaration, report } = importRsee(closed(noise))
      expect(declaration).toEqual(importRsee(closed(1)).declaration)
      expect(report.dropped.find(({ code }) => code === 'NOISE_CLASS_UNUSED')).toMatchObject({ count: 1, effect: 'none' })
    }
    expect(codes(importRsee(closed(1)).report.dropped)).not.toContain('NOISE_CLASS_UNUSED')
    expect(await results(closed(3))).toEqual(await results(closed(1)))
  }, 60000)

  it('is still needed for a window that opens', () => {
    for (const noise of [0, 4, '']) expect(() => importRsee(changed('Baie', { Baie_ouvrable: 1, Exp_BR: noise }))).toThrow(/Exp_BR .* is not a noise class/)
  })
})

describe('a field with one accepted value (AMB-447)', () => {
  const { report: usual } = importRsee(flats()), read = fields => importRsee(changed('Baie', fields)).report

  it('is compared as a number', () => {
    for (const fields of [{ Type_Baie: '2.0' }, { Type_Baie: '2,0', Type_volume: '1.00' }, { Loc_Occ_Pass: '0.0' }]) expect(read(fields)).toEqual(usual)
    expect(codes(read({ Loc_Occ_Pass: '1.0' }).approximated)).toContain('PASSING_ROOM_BAY')
  })

  it('stays unrecognised with another number, a text or nothing', () => {
    expect([['Type_Baie', '2.1'], ['Loc_Occ_Pass', 'no'], ['Loc_Occ_Pass', '']].map(([name, value]) => read({ [name]: value }).unrecognised.map(item => item.name)))
      .toEqual([['Baie/Type_Baie=2.1'], ['Baie/Loc_Occ_Pass=no'], ['Baie/Loc_Occ_Pass=…']])
  })
})

describe('a tilt that is rounded (AMB-448)', () => {
  const surfaces = [['wall', 'Paroi_Opaque', 1, 90, 90.4], ['roof', 'Paroi_Opaque', 2, 0, -0.1], ['floor', 'Paroi_Opaque', 3, 180, 179.9], ['floor', 'Paroi_Opaque', 3, 180, 180.5]]
  const tilted = (kind, beta) => changed('Paroi_Opaque', { Type_Paroi_Inclk: kind, Beta: beta })

  it.each(surfaces)('is vertical or horizontal for a %s (%s, class %d, %d°, written %d°)', (_, __, kind, whole, written) => {
    const { declaration, report } = importRsee(tilted(kind, written))
    expect(declaration).toEqual(importRsee(tilted(kind, whole)).declaration)
    expect(report.approximated.find(({ code }) => code === 'TILT_ROUNDED')).toMatchObject({ count: 1, effect: 'direction-unknown' })
    expect(codes(importRsee(tilted(kind, whole)).report.approximated)).not.toContain('TILT_ROUNDED')
  })

  it('is vertical for a window', () => {
    expect(importRsee(changed('Baie', { Beta: 90.0001 })).declaration).toEqual(importRsee(changed('Baie', { Beta: 90 })).declaration)
  })

  it('stays refused further away, and is kept as written within its range', () => {
    for (const [kind, beta] of [[1, 90.6], [1, 100], [2, -0.6], [3, 179.4]]) expect(() => importRsee(tilted(kind, beta))).toThrow(/tilt/)
    expect(() => importRsee(changed('Baie', { Beta: 91 }))).toThrow(/tilt/)
    expect(importRsee(tilted(1, 89.7)).declaration.building.envelope.walls[0].inclination).toBe(89.7)
  })
})
