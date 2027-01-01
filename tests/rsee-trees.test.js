// Trees on the horizon of a study file (AMB-414), in an invented home and an invented office.
import { beforeAll, describe, expect, it } from 'vitest'
import { closestToOfficialResults, compile, compileBioclimatic, compileDeclaration, declaration, exampleHouse, exportRsee, importRsee, importRseeEnergy, importRseeOffice, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { syntheticRsee } from './rsee-fixture.js'
import { electricOffice } from './rsee-office-file.js'

const home = syntheticRsee({ buildings: [{ exact: true, energy: true }] }), heights = Array(36).fill(70)
const seasonOf = (from, to) => (from === undefined ? '' : `<Debut_Vegetation>${from}</Debut_Vegetation>`) + (to === undefined ? '' : `<Fin_Vegetation>${to}</Fin_Vegetation>`)
/** The file with a horizon of 70° before every bay that has none: trees with leaves between two hours, or something that stands there all year. */
const before = (file, vegetation, from, to) => {
  const mask = `<Masque_Lointain_Azimutal><Index>9</Index><Gamma>${heights.join(' ')}</Gamma><Vegetation>${vegetation}</Vegetation>${seasonOf(from, to)}</Masque_Lointain_Azimutal>`
  const changed = file.replaceAll('<Masque_Collection></Masque_Collection></Baie>', `<Masque_Collection>${mask}</Masque_Collection></Baie>`)
  expect(changed).not.toBe(file)
  return changed
}
const treesOf = declaration => declaration.building.envelope.windows.flatMap(({ baySolar }) => baySolar?.azimuthalMasks ?? []).filter(({ horizon }) => horizon[0] === 70)
const notes = ({ dropped }) => dropped.filter(({ code }) => code === 'DECIDUOUS_MASK').map(({ count }) => count)

describe('the leaves of the trees in the file', () => {
  const read = (...season) => { const { declaration, report } = importRsee(before(home, 1, ...season)); return { trees: treesOf(declaration), left: notes(report) } }
  it.each([
    ['as the file has them', [2500, 7300], [2500, 7300]], ['all year, in the hours of a leap year', [1, 8784], [1, 8760]], ['from the first hour to the last', [0, 8760], [0, 8760]],
    ['by the convention of the text, when it says nothing', [], [2161, 6553]], ['by the convention at one end', [3000], [3000, 6553]]
  ])('count %s', (_, season, [vegetationStart, vegetationEnd]) => {
    const { trees, left } = read(...season)
    expect(trees.length).toBeGreaterThan(0)
    for (const tree of trees) expect(tree).toEqual({ kind: 'deciduous', horizon: heights, vegetationStart, vegetationEnd })
    expect(left).toEqual([])
  })
  it('are written back as they were read', () => {
    const { declaration } = importRsee(before(home, 1, 2500, 7300)), again = importRsee(exportRsee(declaration).xml)
    expect(treesOf(again.declaration)).toEqual(treesOf(declaration))
  })
  it.each([['is empty', [0, 0]], ['runs over the new year', [6553, 2161]], ['lies behind the year', [8760, 8784]], ['cannot be read', ['april', 6553]], ['ends too late', [1, 9000]], ['begins before the year', [-5, 6553]]])('do not count when their season %s, and the report says so', (_, season) => {
    const { trees, left } = read(...season)
    expect(trees).toEqual([])
    expect(left).toEqual([expect.any(Number)])
  })
})

describe('the plants on the walls of the file', () => {
  const planted = (from, to) => home.replaceAll('<Is_Vegetalise>0</Is_Vegetalise><T_Simul_Deb_V>0</T_Simul_Deb_V><T_Simul_Fin_V>0</T_Simul_Fin_V>',
    `<Is_Vegetalise>1</Is_Vegetalise><T_Simul_Deb_V>${from}</T_Simul_Deb_V><T_Simul_Fin_V>${to}</T_Simul_Fin_V>`)
  const read = xml => {
    const { declaration: { building: { envelope } }, report } = importRsee(xml)
    return { sun: [...envelope.walls, ...envelope.roofs].map(({ declaredEffectiveBoundary: sun }) => sun).filter(sun => sun?.bSolar === 1), notes: report.approximated.filter(({ code }) => code === 'GREEN_SURFACE') }
  }
  it('count between their hours, and are written back', () => {
    const { sun, notes } = read(planted(2161, 6553)), bare = read(home).sun
    expect(sun.length).toBeGreaterThan(0)
    // The invented file gives plants the factors of the bare wall.
    for (const [i, each] of sun.entries()) expect(each).toMatchObject({ factorSource: 'VEGETATED', vegetatedSfC: bare[i].sfC, vegetatedSfE: bare[i].sfE, vegetationStart: 2161, vegetationEnd: 6553 })
    expect(notes).toEqual([])
    expect(read(exportRsee(importRsee(planted(2161, 6553)).declaration).xml).sun).toEqual(sun)
  })
  it('do not count, with a note, when the file has no season for them', () => {
    const { sun, notes } = read(planted(0, 0))
    expect(sun).toEqual(read(home).sun)
    expect(notes).toEqual([expect.objectContaining({ code: 'GREEN_SURFACE' })])
  })
})

describe.each([
  ['a home', home, text => { const { declaration } = importRseeEnergy(text); return compileDeclaration(declaration, teachingClimate(siteOf(declaration))) }],
  ['an office', electricOffice, text => { const { declaration } = importRseeOffice(text); return compileBioclimatic(declaration, teachingClimate(siteOf(declaration))) }]
])('%s behind trees', (name, file, prepare) => {
  const found = {}, office = name === 'an office'
  const figures = async study => { const report = await simulate(study, { indicators: ['bbio', 'dh', 'cep'] }); return { bbio: report.bbio.value, dh: report.dh.value, cep: (office ? report.office : report).cep.value } }
  let studies
  beforeAll(async () => {
    studies = { open: prepare(file), summer: prepare(before(file, 1, 2161, 6553)), year: prepare(before(file, 1, 1, 8784)), wall: prepare(before(file, 0)) }
    for (const [key, study] of Object.entries(studies)) found[key] = await figures(study)
  }, 120000)
  it('gets less sun: Bbio, DH and Cep all follow the season of the leaves', () => {
    for (const figure of ['bbio', 'dh', 'cep']) {
      expect(found.summer[figure], figure).not.toBeCloseTo(found.open[figure], 2)
      // The first and the last hour of the year are dark, so leaves all year are a horizon like any other.
      expect(found.year[figure], figure).toBeCloseTo(found.wall[figure], 9)
    }
    for (const figure of ['bbio', 'cep']) expect(found.year[figure], figure).not.toBeCloseTo(found.summer[figure], 2)
    expect(found.year.dh).toBeLessThan(found.open.dh)
  })
  it('gets the same from the fast calculation, or no answer', async () => {
    const fast = await loadFast()
    for (const [key, study] of Object.entries(studies)) for (const figure of ['bbio', 'dh', 'cep']) {
      const answer = fast[figure](study)
      // The home has heaters beside a heat pump. When a wall changes by one part in ten billion, its DH and Cep in the library move by up to 3e-5 and 5e-4 (AMB-217).
      if (figure === 'bbio' || !answer.refused) expect(answer[figure], key + ' ' + figure).toBeCloseTo(found[key][figure], figure === 'bbio' || office ? 5 : 2)
    }
  }, 60000)
})

it.each(['published', 'closest'])('the fast calculation has the same shade on windows, walls and roofs, %s', async rules => {
  const house = exampleHouse('electric'), input = globalThis.structuredClone(declaration(compile(house, teachingClimate(siteOf(house))))), { windows, walls, roofs } = input.building.envelope
  const run = async trees => {
    for (const sun of [...windows.map(bay => bay.baySolar), ...[...walls, ...roofs].map(part => part.opaqueSolar)]) if (sun?.azimuthalMasks) sun.azimuthalMasks = trees
    const plain = compileDeclaration(input, teachingClimate(siteOf(input))), study = rules === 'closest' ? closestToOfficialResults(plain) : plain
    const report = await simulate(study, { indicators: ['bbio', 'dh', 'cep'] }), fast = await loadFast()
    for (const figure of ['bbio', 'dh', 'cep']) expect(fast[figure](study)[figure], figure).toBeCloseTo(report[figure].value, 3)
    return report
  }
  const open = await run([]), shaded = await run([{ kind: 'deciduous', horizon: heights, vegetationStart: 2508, vegetationEnd: 7310 }])
  for (const figure of ['bbio', 'dh', 'cep']) expect(shaded[figure].value, figure).not.toBeCloseTo(open[figure].value, 2)
}, 60000)
