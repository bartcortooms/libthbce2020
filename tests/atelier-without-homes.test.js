// Buildings without homes in the Atelier: schools, canteens, sports halls, higher education and offices in several groups with the DH of each group.
// Every study is invented.
/* global URL */
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import {
  closestToOfficialResults,
  compileBioclimatic,
  importRseeOfficeGroups,
  inspectRsee,
  simulate,
  simulateGroups,
  siteOf,
  teachingClimate,
  withBbioProfile
} from 'libthbce2020'
import { available, computed, figuresOf, judges } from '../examples/studio/figures.ts'
import { define, termKeys } from '../examples/studio/glossary.ts'
import { withoutCeiling } from '../examples/studio/numbers-heat.ts'
import { indoorsOf, supposedEmpty, wholeOf } from '../examples/studio/home-words.ts'
import { adopt } from '../examples/studio/house-list.ts'
import { setLanguage } from '../examples/studio/i18n.ts'
import { defaults } from '../examples/studio/model.ts'
import { holdsNoHomes, lacksCepHere, noYearHere } from '../examples/studio/offices.ts'
import { maker } from '../examples/studio/energy.ts'
import { homesTogether, kindOf, openStudy, reportBox, resultsOf, shiftOfWeather, studySize } from '../examples/studio/rsee.ts'
import { cepAccount } from '../examples/studio/accounts.ts'
import { rulesFor } from '../examples/studio/rule-words.ts'
import { ruledOf } from '../examples/studio/rules-switch.ts'
import { state } from '../examples/studio/store.ts'
import { studyPicture } from '../examples/studio/study.ts'
import { partsWords, sizeOfPart } from '../examples/studio/study-parts.ts'
import { printedParts, yearOfPart } from '../examples/studio/parts.ts'
import { noteWords, otherwise, reasonsFor } from '../examples/studio/study-notes.ts'
import { readHouse, standingOf } from '../examples/studio/study-read.ts'
import { shapeOfStudy } from '../examples/studio/study-shape.ts'
import { comparedOf, insideHeat, useWords } from '../examples/studio/use-words.ts'
import { part } from './part-of-offices.js'
import { equippedFile, roomsFile, usedAs } from './rsee-teaching-file.js'
import { change } from './rsee-office-file.js'
import { equipped, taught, withUnits } from './rsee-office-groups-file.js'

const said = [],
  worker = { postMessage: message => said.push(globalThis.structuredClone(message)) }
beforeAll(async () => {
  vi.stubGlobal('self', worker)
  await import('../examples/studio-worker.ts')
})
async function yearOf(study, rules = 'closest') {
  said.length = 0
  vi.stubGlobal('self', worker)
  const house = JSON.parse(study.json)
  await worker.onmessage({ data: { type: 'run', run: 1, house, rules } })
  const answer = said.at(-1)
  expect(answer.type, answer.message).toBe('result')
  return { inputs: {}, house, ...answer }
}
const opened = xml => readHouse(xml, inspectRsee(xml).buildings, 0)
const inBoth = say =>
  ['fr', 'en'].map(code => {
    vi.stubGlobal('document', { documentElement: {} })
    vi.stubGlobal('Node', class {})
    try {
      setLanguage(code)
      return say()
    } finally {
      setLanguage('fr')
      vi.unstubAllGlobals()
    }
  })
/** The words of a piece of the page. Its own parts are described too. */
const wordsOf = node =>
  node === null || node === undefined || typeof node === 'boolean'
    ? ''
    : Array.isArray(node)
      ? node.map(wordsOf).join(' ')
      : typeof node === 'object'
        ? wordsOf(node.props?.children)
        : String(node)
const show = study =>
  adopt({
    ...{ name: 'etude.xml', origin: 'study', content: '', study, files: {} },
    inputs: { ...defaults, example: 'custom', json: study.json }
  })
const ofHomes = /\bmaisons?\b|\bhouses?\b|\blogements?\b|\bhomes?\b|\bflats?\b|\bdwellings?\b/i,
  cases = [
    [
      3,
      2,
      /^Des bureaux\. .*2 groupes.*aucune étude de bureaux en plusieurs groupes/,
      /^Offices\. .*2 groups.*any study of offices in several groups/
    ],
    [4, 1, /^Une école primaire\. .*aucune étude d’école/, /^A primary school\. .*any study of a school/],
    [5, 1, /^Un collège ou un lycée\. .*aucune étude d’école/, /^A secondary school\. .*any study of a school/],
    [
      7,
      2,
      /^Un bâtiment d’enseignement supérieur ou de recherche\. .*2 groupes.*une seule étude/,
      /^A building for higher education or research\. .*2 groups.*only one study/
    ],
    [26, 1, /^Une cantine scolaire\. .*aucune étude de cantine/, /^A school canteen\. .*any study of a canteen/],
    [27, 1, /^Une cantine scolaire de trois repas par jour\. /, /^A school canteen with three meals a day\. /],
    [
      13,
      1,
      /^Un restaurant ouvert en continu\. .*aucune étude de restaurant/,
      /^A restaurant that is open all day\. .*any study of a restaurant/
    ],
    [
      28,
      1,
      /^Un établissement sportif privé\. .*aucune étude de gymnase/,
      /^A private sports building\. .*any study of a sports hall/
    ],
    [
      25,
      2,
      /^Un gymnase\. .*2 groupes.*aucune étude de gymnase/,
      /^A sports hall\. .*2 groups.*any study of a sports hall/
    ]
  ]

describe.each(cases)('a study of use %i in %i group(s)', (usage, groups, french, english) => {
  const xml = roomsFile(usage, groups),
    study = opened(xml),
    house = study.last.declaration
  it('has a year of its Bbio, and says why the others are not there', async () => {
    expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'blocked', 'blocked'])
    const year = await yearOf(study)
    expect(computed(year.report.bbio)).toBe(true)
    expect(['bbio', 'dh', 'cep'].map(fig => available(year, fig))).toEqual([true, false, false])
    for (const fig of ['dh', 'cep'])
      expect(
        inBoth(() =>
          reasonsFor(study, fig)
            .map(({ long }) => long)
            .join()
        )
        // Its equipment is read, and here values of it are missing.
      ).toEqual([expect.stringMatching(/inertie/i), expect.stringMatching(/heat/i)])
  })
  it('says what it is and on how little the figure rests', () => {
    const [fr, en] = inBoth(() => wordsOf(homesTogether(study, 'bbio', true)).replace(/\s+/g, ' '))
    expect(fr).toMatch(french)
    expect(en).toMatch(english)
    const [building] = inspectRsee(xml).buildings
    expect(kindOf(building)).toBe(useWords(house).kind)
    expect(studySize(study)).toContain(useWords(house).sized(`${100 * groups} m²`))
    expect(house.building.zones[0].groups).toHaveLength(groups)
  })
  it('speaks of no home, and of offices only when it has them', () => {
    show(study)
    expect([holdsNoHomes(state.inputs), lacksCepHere(state.inputs)]).toEqual([true, true])
    expect(shapeOfStudy(house)).toMatchObject({ block: true, homes: 1 })
    for (const words of inBoth(() =>
      [
        wordsOf(homesTogether(study, 'bbio', true)),
        wordsOf(studyPicture('dh')),
        wordsOf(studyPicture('cep')),
        wordsOf(reportBox(study)),
        otherwise(study).flatMap(({ what, how }) => [what, how]),
        rulesFor('bbio', house),
        [wholeOf(house).the, supposedEmpty(house), indoorsOf(house)]
      ]
        .flat()
        .join('\n')
    )) {
      expect(words.split('\n').filter(line => ofHomes.test(line))).toEqual([])
      if (usage !== 3)
        expect(
          words.split('\n').filter(line => /\b(ces|des|les) bureaux\b|\b(the|these|of) offices\b/i.test(line))
        ).toEqual([])
    }
  })
  it('explains the terms without a home', () => {
    for (const key of ['bbiomax', 'thb', 'thd', 'dh', 'cep', 'shab', 'setpoint', 'forfait', 'psi', 'q4']) {
      expect(termKeys).toContain(key)
      for (const { title, body } of inBoth(() => define(key, house))) {
        expect(title + wordsOf(body), key).not.toMatch(ofHomes)
        if (usage !== 3) expect(title + wordsOf(body), key).not.toMatch(/bureaux|offices/i)
      }
    }
  })
})

describe.each([
  [3, /^Des bureaux, en 2 groupes\. .*aucune étude de bureaux en plusieurs groupes/, /^Offices, in 2 groups\. /],
  [
    7,
    /^Un bâtiment d’enseignement supérieur ou de recherche, en 2 groupes\. .*une seule étude/,
    /^A building for higher education or research, in 2 groups\. .*only one study/
  ]
])('a study of use %i in two groups with the equipment for its DH', (usage, french, english) => {
  const xml = equippedFile(usage),
    study = opened(xml),
    house = JSON.parse(study.json)
  it('has the DH of each group beside that of the file, and no Cep', async () => {
    expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'ready', 'blocked'])
    expect(printedParts(study).map(({ value }) => value)).toEqual([700, 900])
    expect(resultsOf(study).dh).toBe(900)
    const climate = teachingClimate(siteOf(house)),
      studies = importRseeOfficeGroups(xml).groups.map(({ declaration }) => compileBioclimatic(declaration, climate)),
      whole = compileBioclimatic(study.last.declaration, climate),
      [year, asText, { bbio }, closest] = [
        await yearOf(study),
        // The other choice of the rules once: it goes the same way for both uses.
        usage === 3 && (await yearOf(study, 'text')),
        await simulate(withBbioProfile(whole, 'closest'), { indicators: ['bbio'] }),
        await simulateGroups(studies.map(closestToOfficialResults))
      ],
      dhOf = ({ parts }) => parts.map(({ report }) => report.dh.value)
    expect(dhOf(year)).toEqual(closest.groups.map(({ dh }) => dh.value))
    expect(dhOf(year)[1]).toBeGreaterThan(dhOf(year)[0] + 50)
    expect(year.report.bbio.value).toBe(bbio.value)
    expect([available(year, 'bbio'), available(year, 'cep')]).toEqual([true, false])
    if (asText) expect(dhOf(asText)[0]).not.toBe(dhOf(year)[0])
    // Each group has its hours for the pictures.
    const first = yearOfPart({ files: {}, shell: false, ...year }, 0)
    expect(available(first, 'dh')).toBe(true)
    expect(first.curves.summer.felt).toHaveLength(8760)
    expect(inBoth(() => wholeOf(first.house).the)).toEqual(['le groupe 1', 'group 1'])
    expect(figuresOf(first.report).limits.dh).toBe(usage === 3 ? 1150 : 900)
  }, 120000)
  it('says what the groups are, how DH counts and on how little it rests', () => {
    show(study)
    const [fr, en] = inBoth(() => wordsOf(partsWords(study)).replace(/\s+/g, ' '))
    expect(fr).toMatch(french)
    expect(en).toMatch(english)
    for (const words of [fr, en, ...inBoth(() => sizeOfPart(study, 1))]) expect(words).not.toMatch(ofHomes)
    expect(inBoth(() => sizeOfPart(study, 1))).toEqual(['75\u00a0m²', '75\u00a0m²'])
    expect([holdsNoHomes(state.inputs), lacksCepHere(state.inputs)]).toEqual([true, true])
    const said = inBoth(() =>
      [
        wordsOf(homesTogether(study, 'bbio', true)),
        wordsOf(studyPicture('cep')),
        wordsOf(reportBox(study)),
        study.equipment.mapped.concat(study.equipment.approximated).map(note => noteWords(note, house)),
        noYearHere(house, 'cep'),
        otherwise(study).flatMap(({ what, how }) => [what, how]),
        rulesFor('dh', ruledOf(house))
      ]
        .flat()
        .join('\n')
        .split('\n')
    )
    for (const words of said) {
      expect(words.filter(line => ofHomes.test(line))).toEqual([])
      if (usage !== 3)
        expect(words.filter(line => /\b(ces|des|les) bureaux\b|\b(the|these|of) offices\b/i.test(line))).toEqual([])
    }
  })
})
describe.each([
  [3, file => file, /aucune étude de bureaux en plusieurs groupes/, /any study of offices in several groups/],
  [5, file => usedAs(file, 5), /aucune étude d’école/, /any study of a school/],
  [7, taught, /une seule étude/, /only one study/],
  [26, file => usedAs(file, 26), /aucune étude de cantine/, /any study of a canteen/],
  [14, file => usedAs(file, 14), /aucune étude de restaurant/, /any study of a restaurant/],
  [25, file => usedAs(file, 25), /aucune étude de gymnase/, /any study of a sports hall/]
])('a study of use %i in two groups with all of its equipment', (usage, as, french, english) => {
  it('has the Cep of the building by the rules of the page, with its hours', async () => {
    const xml = as(withUnits()),
      study = opened(xml),
      house = JSON.parse(study.json),
      climate = teachingClimate(siteOf(house)),
      studies = importRseeOfficeGroups(xml).groups.map(({ declaration }) => compileBioclimatic(declaration, climate)),
      figures = { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'] },
      expected = await simulateGroups(studies.map(closestToOfficialResults), figures),
      published = usage === 3 && (await simulateGroups(studies, figures)),
      year = await yearOf(study),
      { cep, cepNr } = year.report
    expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'ready', 'ready'])
    expect([cep.value, cepNr.value]).toEqual([expected.cep.value, expected.cepNr.value])
    // What it is made of adds up to it, and the hours to what is bought.
    const run = { ...year, inputs: {} },
      { rows, total, kwh } = cepAccount(run)
    expect(total).toBeCloseTo(cep.value, 6)
    expect(rows.reduce((sum, { points }) => sum + points, 0)).toBeCloseTo(cep.value, 6)
    expect(year.curves.energy.bought).toHaveLength(8760)
    expect(year.curves.energy.bought.reduce((sum, Wh) => sum + Wh, 0) / 1000 / kwh).toBeCloseTo(1, 4)
    expect(inBoth(() => maker(run))).toEqual(['Chauffage et ballon', 'Heating and tank'])
    // By the text once: it goes the same way for both uses.
    const asText = published && (await yearOf(study, 'text'))
    if (published) {
      expect(asText.report.cep.value).toBe(published.cep.value)
      expect(asText.report.cep.value).not.toBe(cep.value)
    }
    // The lump sum for cooling rests on the DH beside it, by either choice.
    for (const [{ parts }, { groups }] of [[year, expected], ...(published ? [[asText, published]] : [])])
      expect(parts.map(({ report }) => report.dh.value)).toEqual(
        groups.map(({ office }) => office.cep.detail.coolingLumpSum.degreeHours)
      )
  }, 180000)
  it('says whose it is and on how little it rests', () => {
    const study = opened(as(withUnits()))
    show(study)
    expect(lacksCepHere(state.inputs)).toBe(false)
    const [fr, en] = inBoth(() => wordsOf(homesTogether(study, 'cep', true)).replace(/\s+/g, ' '))
    for (const [words, expected] of [
      [fr, french],
      [en, english],
      [fr, /2 groupes.*Cep est celui du bâtiment entier/],
      [en, /2 groups.*Cep is that of the whole building/]
    ])
      expect(words).toMatch(expected)
    for (const words of [fr, en]) {
      expect(words).not.toMatch(ofHomes)
      if (usage !== 3) expect(words).not.toMatch(/\b(ces|des|les) bureaux\b|\boffices\b/i)
    }
  })
  it('names the equipment that stands in the way for all groups, and keeps their DH', () => {
    const file = as(equipped(0.25, 0.75)),
      at = file.lastIndexOf('<Type_Pgrm_Ch>2<'),
      study = opened(file.slice(0, at) + change(file.slice(at), ['<Type_Pgrm_Ch>2<', '<Type_Pgrm_Ch>0<']))
    expect(['dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'blocked'])
    expect(study.equipment.blocked.cep.map(({ code }) => code)).toEqual(['OFFICE_HEATING'])
    expect(inBoth(() => reasonsFor(study, 'cep').map(({ long }) => long))).toEqual([
      [expect.stringMatching(/chauffage d’un tel bâtiment/)],
      [expect.stringMatching(/heating of such a building/)]
    ])
    const [fr, en] = inBoth(() => noYearHere(JSON.parse(study.json), 'cep'))
    expect(fr).toMatch(/pas tous les équipements/)
    expect(en).toMatch(/not have all the equipment/)
  })
})
it('has the DH and the Cep of a school that is declared with its equipment', async () => {
  const school = part(4),
    year = await yearOf({ json: JSON.stringify(school) }),
    { office } = await simulate(closestToOfficialResults(compileBioclimatic(school, teachingClimate(siteOf(school)))), {
      indicators: ['cep']
    })
  expect(['bbio', 'dh', 'cep'].map(fig => available(year, fig))).toEqual([true, true, true])
  expect(year.report.cep.value).toBe(office.cep.value)
}, 90000)
it('says of schools that no study was compared, where one is declared with its equipment', () => {
  for (const usage of [4, 5]) {
    const { declaration } = opened(roomsFile(usage)).last
    for (const fig of ['dh', 'cep']) {
      expect(inBoth(() => comparedOf({ ...declaration, officeEquipment: {} }, fig).few)).toEqual([
        expect.stringMatching(/aucune étude d’école/),
        expect.stringMatching(/any study of a school/)
      ])
    }
  }
})
it('has the DH of higher education in one group, by both choices of the rules', async () => {
  const study = opened(equippedFile(7, [1]))
  expect(study.parts).toBe(undefined)
  expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'ready', 'blocked'])
  const [closest, text] = [await yearOf(study), await yearOf(study, 'text')]
  expect(computed(closest.report.dh)).toBe(true)
  expect(closest.report.dh.value).not.toBe(text.report.dh.value)
  expect(closest.report.bbio.value).not.toBe(text.report.bbio.value)
  expect(inBoth(() => wordsOf(homesTogether(study, 'dh', true)))).toEqual([
    expect.stringMatching(/une seule étude/),
    expect.stringMatching(/only one study/)
  ])
}, 120000)
it('names what stands in the way of the DH of all groups', () => {
  for (const usage of [3, 7]) {
    // One fan for the toilets of both groups is calculated, and the page says that nothing like it was compared.
    const shared = opened(equippedFile(usage, [0.4, 0.6], { extraction: true }))
    expect(standingOf(shared, 'dh')).toBe('ready')
    const notes = () => otherwise(shared).flatMap(({ what, how }) => [what, how])
    expect(inBoth(() => notes().join(' '))).toEqual([
      expect.stringMatching(/Extraction d’air commune.*aucune étude semblable/),
      expect.stringMatching(/One extraction of air.*no study like this/)
    ])
    const study = opened(
      equippedFile(usage, [0.4, 0.6]).replace('<Type_Ventilation_Mecanique>1<', '<Type_Ventilation_Mecanique>5<')
    )
    expect(standingOf(study, 'dh')).toBe('blocked')
    expect(study.parts.map(({ equipment }) => equipment.declaration)).toEqual([undefined, undefined])
    expect(inBoth(() => reasonsFor(study, 'dh').map(({ long }) => long))).toEqual([
      [expect.stringMatching(/des centrales de traitement d’air/)],
      [expect.stringMatching(/air handling units/)]
    ])
    // Nothing is said of a DH that is not there.
    expect(inBoth(() => wordsOf(partsWords(study))).join()).not.toMatch(
      /comparé|compared|limite de confort|comfort limit/
    )
  }
})
/** The section with the DH and the Cep by the closest rules, and the numbers of the last cell of a row. */
const closestRow = name =>
  readFileSync(new URL('../docs/validation.md', import.meta.url), 'utf8')
    .split('### Offices and higher education, DH and Cep with the closest rules')[1]
    .split('\n')
    .filter(line => line.startsWith(`| \`${name}\``))
    .map(line => line.split('|').slice(1, -1))
const numbersOf = cell => cell.match(/\d+/g)
const percent = cell => parseFloat(cell.trim().replace('−', '-'))
/** The parts of today: light, heating, cooling and Bbio, then heating, cooling and Cep. */
const today = name =>
  readFileSync(new URL('../docs/validation.md', import.meta.url), 'utf8')
    .split('### Offices and higher education with version 0.27.0')[1]
    .split('\n')
    .find(line => line.startsWith(`| \`${name}\``))
    .split('|')
    .slice(2, -1)
    .map(percent)
it('has the differences that the comparison of the DH of higher education gave', () => {
  const [[, text, , , closest]] = closestRow('rset-am'),
    { few, far } = inBoth(() => comparedOf(opened(roomsFile(7)).last.declaration, 'dh'))[1]
  const [first, second] = numbersOf(closest)
  expect(Number(first)).toBe(0)
  expect(few).toMatch(new RegExp(`within 1% in one group and ${second}% higher`))
  expect(far.match(/\d+/g)).toEqual(numbersOf(text))
})
it('has the differences that the comparison of the Cep of higher education gave', () => {
  const [light, , , , heating, cooling, now] = today('rset-am'),
    { few, far } = inBoth(() => comparedOf(opened(roomsFile(7)).last.declaration, 'cep') ?? {})[1]
  expect(few).toMatch(new RegExp(`ours is ${Math.round(now)}% higher`))
  expect(far).toMatch(/heating, hot water and light are within about 2%/)
  expect(Math.max(Math.abs(light), Math.abs(heating))).toBeLessThanOrEqual(2)
  expect(far.match(/cooling is (\d+)% higher/)[1]).toBe(String(cooling))
})
it('has the differences that the comparison of offices gave', () => {
  const names = ['rset-n', 'rset-aa', 'rset-an', 'rset-ao'],
    offices = { building: { zones: [{ usage: 3, groups: [{}] }] }, officeEquipment: {} },
    [bbio, dh, cep] = ['bbio', 'dh', 'cep'].map(fig => inBoth(() => comparedOf(offices, fig))[1]),
    five = [...names, 'rset-ap'].map(today),
    far = today('rset-g'),
    largest = at => Math.ceil(Math.max(...five.map(row => Math.abs(row[at]))))
  expect(Math.max(...names.map(name => Number(numbersOf(closestRow(name)[0].at(-1)).at(-1))))).toBe(0)
  expect(dh.few).toMatch(/within 1% of theirs/)
  expect(bbio.far).toMatch(`cooling is within ${largest(2)}% of theirs in five studies, and ${far[2]}% higher in the sixth`)
  expect(bbio.far).toMatch(`heating is up to ${-far[1]}% lower`)
  expect(Math.max(...[...five, far].map(row => Math.abs(row[3])))).toBeLessThan(2)
  expect(cep.far).toMatch(`within ${largest(6)}% of that of five of the six`)
  expect(cep.far).toMatch(`count up to ${Math.max(...five.map(row => row[5] || 0))}% more of it`)
  expect(cep.few).toMatch(`still ${Math.round(-far[6])}% too low`)
  expect(cep.far).toMatch(`count ${-far[4]}% less heat from the network`)
})
it('has the figures that the comparison of one study of higher education gave', () => {
  const [light, heating, cooling, bbio] = today('rset-am'),
    [, words] = inBoth(() => comparedOf(opened(roomsFile(7)).last.declaration, 'bbio').far)
  expect(words).toMatch(/Bbio and our light are within about 1%/)
  for (const value of [light, bbio]) expect(Math.abs(value)).toBeLessThanOrEqual(1)
  expect(words).toMatch(`heating is ${-heating}% lower there and our cooling ${cooling}% higher`)
})
it('does not show a DH or a Cep of 0 without a ceiling as a result', () => {
  const study = opened(roomsFile(4)),
    { last } = study,
    results = { bbio: 72, bbioMax: 75, dh: 0, cep: 0, cepNr: 0 }
  expect(resultsOf({ ...study, last: { ...last, report: { ...last.report, fileResults: results } } })).toEqual({
    bbio: 72,
    bbioMax: 75
  })
})
it('says in its own words why a file cannot be read', async () => {
  const refusal = xml => openStudy(xml, () => {}).catch(error => error.message)
  expect(await refusal(roomsFile(7, 1, '2026-02-01'))).toMatch(/1er mai 2026/)
  expect(await refusal(roomsFile(4, 1, '2022-02-01'))).toMatch(/1er juillet 2022/)
  expect(await refusal(roomsFile(5).replace(/<Locaux_Secondaire_Jour>\d/, '<Locaux_Secondaire_Jour>12'))).toMatch(
    /un numéro que nous ne savons pas lire/
  )
  expect(await refusal(roomsFile(7).replace(/<Eclairage_Collection>.*?<\/Eclairage_Collection>/s, ''))).toMatch(
    /quels locaux a ce bâtiment/
  )
  expect(await refusal(roomsFile(7, 2).replaceAll('<Is_Hall>0<', '<Is_Hall>1<'))).toMatch(
    /plusieurs groupes comme le hall/
  )
  // A sports hall whose windows or rooms cannot be read (AMB-504 and AMB-505).
  const hall = roomsFile(25)
  for (const wrong of [
    hall.replace('<Type_volume>0</Type_volume>', ''),
    hall.replace('<Type_Baie>0<', '<Type_Baie>2<'),
    hall.replace('<Type_Baie>0<', '<Type_Baie>1<')
  ])
    expect(await refusal(wrong)).toMatch(/si une fenêtre éclaire la salle de sport, .* ou les autres locaux/)
  expect(await refusal(hall.replace(/scolaire>1<(.*?<Eiproj>)500</s, 'scolaire>1<$1100<'))).toMatch(/un autre ordre/)
  expect(await refusal(roomsFile(26, 1, '2026-02-01'))).toMatch(/autres usages.*1er mai 2026/)
})
it('says that no window lights a sports hall when the file has none for it', () => {
  const study = opened(
    roomsFile(25).replace('<Type_volume>0</Type_volume><Type_Baie>0<', '<Type_volume>1</Type_volume><Type_Baie>2<')
  )
  const how = () => otherwise(study).find(({ code }) => code === 'HALL_WITHOUT_DAYLIGHT')
  expect(inBoth(() => how().what)).toEqual(['Lumière du jour dans le plus grand local', 'Daylight in the largest room'])
  expect(inBoth(() => how().how)).toEqual([
    'aucune, d’après les fenêtres du fichier',
    'none, by the windows of the file'
  ])
})
it('does not call the study that we compared "this study", which is the one on screen', () => {
  const house = { building: { zones: [{ usage: 7 }] }, officeEquipment: {} }
  for (const fig of ['bbio', 'dh', 'cep'])
    for (const { far } of inBoth(() => comparedOf(house, fig))) {
      expect(far).not.toMatch(/cette étude|this study/)
      expect(far).toMatch(/seule étude d’enseignement supérieur|only study of higher education/)
    }
})

it('says why there is no ceiling for DH', () => {
  const said = dhFiling =>
    inBoth(() => wordsOf(withoutCeiling({ house: { building: { zones: [{ usage: 3 }] }, dhFiling } })))
  expect(said({ category: 3 })[0]).toMatch(/n’en fixe pas pour ces bureaux/)
  expect(said(undefined)[0]).toMatch(/date du permis et de la catégorie/)
})
it('names the appliances of each use, and their heat only where the method has some', () => {
  // Chapter 15: no heat of appliances in any room of a restaurant (16) or of changing rooms (18), and 8 W/m² in the sales areas of a shop (17).
  for (const [usage, heat, cep, kept] of [
    [3, 'Occupants et appareils', ', hors ordinateurs et autres appareils', false],
    [16, 'Occupants et éclairage', ', hors appareils du restaurant', true],
    [17, 'Occupants et appareils', ', hors appareils du commerce', true],
    [18, 'Occupants et éclairage', ', hors appareils du vestiaire', true]
  ]) {
    const house = { building: { zones: [{ usage }] } }
    expect([insideHeat(house), judges(house).cep[1]]).toEqual([heat, cep])
    // The open year was compared in studies of other uses than these.
    expect(/études d’autres usages que nous/.test(shiftOfWeather('bbio', 'H1a', 'closest', house))).toBe(kept)
  }
})
