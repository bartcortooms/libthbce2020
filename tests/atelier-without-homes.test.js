// Buildings without homes in the Atelier: schools, canteens and sports halls with their Bbio alone, higher education and offices in several groups with the DH of each group.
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
import { available, computed, figuresOf } from '../examples/studio/figures.ts'
import { hasOfficeCep } from '../examples/studio/compile.ts'
import { define, termKeys } from '../examples/studio/glossary.ts'
import { indoorsOf, supposedEmpty, wholeOf } from '../examples/studio/home-words.ts'
import { adopt } from '../examples/studio/house-list.ts'
import { setLanguage } from '../examples/studio/i18n.ts'
import { defaults } from '../examples/studio/model.ts'
import { dhByText, hasBbioAlone, holdsNoHomes, lacksCepHere, noYearHere } from '../examples/studio/offices.ts'
import { homesTogether, kindOf, openStudy, reportBox, resultsOf, studySize } from '../examples/studio/rsee.ts'
import { rulesFor } from '../examples/studio/rule-words.ts'
import { ruledOf } from '../examples/studio/rules-switch.ts'
import { state } from '../examples/studio/store.ts'
import { studyPicture } from '../examples/studio/study.ts'
import { partsWords, sizeOfPart } from '../examples/studio/study-parts.ts'
import { printedParts, yearOfPart } from '../examples/studio/parts.ts'
import { noteWords, otherwise, reasonsFor } from '../examples/studio/study-notes.ts'
import { readHouse, standingOf } from '../examples/studio/study-read.ts'
import { shapeOfStudy } from '../examples/studio/study-shape.ts'
import { comparedOf, hasDhByText, useWords, whyBbioAlone, whyNoCep } from '../examples/studio/use-words.ts'
import { equippedFile, roomsFile } from './rsee-teaching-file.js'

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
      25,
      2,
      /^Un gymnase\. .*2 groupes.*aucune étude de gymnase/,
      /^A sports hall\. .*2 groups.*any study of a sports hall/
    ]
  ]

const canteens = ['des cantines scolaires', 'of school canteens']
describe.each(cases)('a study of use %i in %i group(s)', (usage, groups, french, english) => {
  const xml = roomsFile(usage, groups),
    study = opened(xml),
    house = study.last.declaration
  it('has a year of its Bbio, and says why the others are not there', async () => {
    expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'blocked', 'blocked'])
    const year = await yearOf(study)
    expect(computed(year.report.bbio)).toBe(true)
    expect(['bbio', 'dh', 'cep'].map(fig => available(year, fig))).toEqual([true, false, false])
    // Of schools no equipment is read. That of the others is, and here values of it are missing.
    const isSchool = usage === 4 || usage === 5
    // Of canteens and sports halls the DH and the Cep are not in the calculation at all.
    const of = { 25: ['des gymnases', 'of sports halls'], 26: canteens, 27: canteens }[usage]
    for (const fig of ['dh', 'cep'])
      expect(
        inBoth(() =>
          reasonsFor(study, fig)
            .map(({ long }) => long)
            .join()
        )
      ).toEqual(
        of
          ? [
              expect.stringMatching(`^Nous ne calculons encore que le Bbio ${of[0]}\\. Le DH et le Cep`),
              expect.stringMatching(`^We only calculate the Bbio ${of[1]} so far\\. DH and Cep`)
            ]
          : isSchool && fig === 'dh'
            ? [expect.stringMatching(/que le Bbio/), expect.stringMatching(/only calculates the Bbio/)]
            : fig === 'dh'
              ? [expect.stringMatching(/inertie/i), expect.stringMatching(/heat/i)]
              : [
                  expect.stringMatching(/pas encore le Cep d/),
                  expect.stringMatching(/not calculate the Cep of .* from a study yet/)
                ]
      )
  })
  it('says what it is and on how little the figure rests', () => {
    const [fr, en] = inBoth(() => wordsOf(homesTogether(study, 'bbio', true)).replace(/\s+/g, ' '))
    expect(fr).toMatch(french)
    expect(en).toMatch(english)
    const [building] = inspectRsee(xml).buildings
    expect(kindOf(building)).toBe(useWords(house).kind)
    expect(studySize(study)).toContain(
      `${100 * groups}\u00a0m² ${useWords(house).ofArea}`.replace('\u00a0', studySize(study).match(/\s/)[0])
    )
    expect(house.building.zones[0].groups).toHaveLength(groups)
  })
  it('speaks of no home, and of offices only when it has them', () => {
    show(study)
    expect([holdsNoHomes(state.inputs), hasBbioAlone(state.inputs), lacksCepHere(state.inputs)]).toEqual([
      true,
      ![3, 7].includes(usage),
      true
    ])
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
    for (const key of ['thb', 'thd', 'dh', 'cep', 'shab', 'setpoint']) {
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
])('a study of use %i in two groups with its equipment', (usage, french, english) => {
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
        await yearOf(study, 'text'),
        await simulate(withBbioProfile(whole, 'closest'), { indicators: ['bbio'] }),
        // The library refuses other rules than those of the text for the DH of higher education (AMB-485).
        await simulateGroups(usage === 3 ? studies.map(closestToOfficialResults) : studies)
      ],
      dhOf = ({ parts }) => parts.map(({ report }) => report.dh.value)
    expect(dhOf(year)).toEqual(closest.groups.map(({ dh }) => dh.value))
    expect(dhOf(year)[1]).toBeGreaterThan(dhOf(year)[0] + 50)
    expect(year.report.bbio.value).toBe(bbio.value)
    expect([available(year, 'bbio'), available(year, 'cep')]).toEqual([true, false])
    if (usage === 7) expect(dhOf(asText)).toEqual(dhOf(year))
    else expect(dhOf(asText)[0]).not.toBe(dhOf(year)[0])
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
    const [parText, byText] = inBoth(dhByText).map(words => words.replace(/\s+/g, ' '))
    expect([fr.includes(parText), en.includes(byText)]).toEqual([usage === 7, usage === 7])
    expect([holdsNoHomes(state.inputs), hasBbioAlone(state.inputs), lacksCepHere(state.inputs)]).toEqual([
      true,
      false,
      true
    ])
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
it('has the DH of higher education in one group, by the text with both choices of the rules', async () => {
  const study = opened(equippedFile(7, [1]))
  expect(study.parts).toBe(undefined)
  expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'ready', 'blocked'])
  const [closest, text] = [await yearOf(study), await yearOf(study, 'text')]
  expect(computed(closest.report.dh)).toBe(true)
  expect(closest.report.dh.value).toBe(text.report.dh.value)
  expect(closest.report.bbio.value).not.toBe(text.report.bbio.value)
  expect(inBoth(() => wordsOf(homesTogether(study, 'dh', true)))).toEqual([
    expect.stringMatching(/suit seulement le texte publié.*une seule étude/),
    expect.stringMatching(/follows the published text only.*only one study/)
  ])
}, 120000)
it('names what stands in the way of the DH of all groups', () => {
  for (const usage of [3, 7]) {
    const study = opened(equippedFile(usage, [0.4, 0.6], { extraction: true }))
    expect(standingOf(study, 'dh')).toBe('blocked')
    expect(study.parts.map(({ equipment }) => equipment.declaration)).toEqual([undefined, undefined])
    expect(inBoth(() => reasonsFor(study, 'dh').map(({ long }) => long))).toEqual([
      [expect.stringMatching(/plusieurs groupes.*partager son ventilateur/)],
      [expect.stringMatching(/several groups.*divide its fan/)]
    ])
    // Nothing is said of a DH that is not there.
    expect(inBoth(() => wordsOf(partsWords(study))).join()).not.toMatch(
      /comparé|compared|limite de confort|comfort limit/
    )
  }
})
it('has the differences that the comparison of the DH of higher education gave', () => {
  const table = readFileSync(new URL('../docs/validation.md', import.meta.url), 'utf8').split(
      '### A building for higher education, DH predicted first'
    )[1],
    now = table.match(/as published is now (\d+) and (\d+) % too high/).slice(1),
    { few, far } = inBoth(() => comparedOf(opened(roomsFile(7)).last.declaration, 'dh'))[1]
  for (const words of [few, far]) expect(words.match(/\d+/g)).toEqual(now)
})
it('has the figures that the comparison of one study of higher education gave', () => {
  // The row of the table: light, heating, cooling and Bbio, each before and with the rule for daylight.
  const row = readFileSync(new URL('../docs/validation.md', import.meta.url), 'utf8').match(
      /\| `rset-am`, higher education \|.*/
    )[0],
    [light, heating, cooling, bbio] = [...row.matchAll(/→ ([−+])(\d+(?:\.\d+)?) %/g)].map(([, sign, value]) => [
      sign,
      value
    ]),
    [, words] = inBoth(() => comparedOf(opened(roomsFile(7)).last.declaration, 'bbio').far)
  expect(words).toMatch(/Bbio and our light are within about 1%/)
  for (const [, value] of [light, bbio]) expect(Number(value)).toBeLessThanOrEqual(1)
  expect([heating, cooling]).toEqual([
    ['−', words.match(/heating is (\d+)% lower/)[1]],
    ['+', words.match(/cooling (\d+)% higher/)[1]]
  ])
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
  expect(await refusal(roomsFile(7, 2).replace('<Is_Hall>0<', '<Is_Hall>1<'))).toMatch(/un groupe comme le hall/)
  // A sports hall whose windows or rooms cannot be read (AMB-504 and AMB-505).
  const hall = roomsFile(25)
  for (const wrong of [
    hall.replace('<Type_volume>0</Type_volume>', ''),
    hall.replace('<Type_Baie>0<', '<Type_Baie>2<'),
    hall.replace('<Type_Baie>0<', '<Type_Baie>1<')
  ])
    expect(await refusal(wrong)).toMatch(/si une fenêtre du gymnase éclaire la salle de sport ou les autres locaux/)
  expect(await refusal(hall.replace(/scolaire>1<(.*?<Eiproj>)500</s, 'scolaire>1<$1100<'))).toMatch(/un autre ordre/)
  expect(await refusal(roomsFile(26, 1, '2026-02-01'))).toMatch(/cantines scolaires.*1er mai 2026/)
})
it('says that no window lights a sports hall when the file has none for it', () => {
  const study = opened(
    roomsFile(25).replace('<Type_volume>0</Type_volume><Type_Baie>0<', '<Type_volume>1</Type_volume><Type_Baie>2<')
  )
  const how = () => otherwise(study).find(({ code }) => code === 'HALL_WITHOUT_DAYLIGHT')
  expect(inBoth(() => how().what)).toEqual(['Lumière du jour dans le gymnase', 'Daylight in the sports hall'])
  expect(inBoth(() => how().how)).toEqual([
    'aucune, d’après les fenêtres du fichier',
    'none, by the windows of the file'
  ])
})
it.each([25, 26, 27])('has no DH or Cep of use %i, also when equipment is declared', usage => {
  const { declaration } = opened(roomsFile(usage)).last,
    equipped = { ...declaration, officeEquipment: { heating: {}, hotWater: {} } }
  for (const house of [declaration, equipped]) {
    expect(whyBbioAlone(house)).toMatch(/que le Bbio/)
    expect(whyNoCep(house)).toBe(whyBbioAlone(house))
    expect([hasDhByText(house), hasOfficeCep(house)]).toEqual([false, false])
  }
})
