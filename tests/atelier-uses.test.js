// A building with several uses in the Atelier: one of them at a time, with the Bbio of all together. Every study is invented.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import {
  closestToOfficialResults,
  compileBioclimatic,
  importRseeOffice,
  importRseeParts,
  importRseeSummer,
  importRseeUses,
  inspectRsee,
  simulate,
  simulateBbioParts,
  siteOf,
  teachingClimate
} from 'libthbce2020'
import { hasOfficeCep } from '../examples/studio/compile.ts'
import { available, computed, figuresOfRun } from '../examples/studio/figures.ts'
import { setLanguage } from '../examples/studio/i18n.ts'
import { shownIn, wholeOf } from '../examples/studio/home-words.ts'
import { adopt } from '../examples/studio/house-list.ts'
import { defaults } from '../examples/studio/model.ts'
import { buildingName, homesTogether, openStudy, resultsOf, studySize, takeBuilding } from '../examples/studio/rsee.ts'
import { figureOf } from '../examples/studio/other-assumption.ts'
import { state } from '../examples/studio/store.ts'
import { studyTitle } from '../examples/studio/study.ts'
import { reasonsFor } from '../examples/studio/study-notes.ts'
import { jsonOf, readHouse, readNext, standingOf, withMixed } from '../examples/studio/study-read.ts'
import { besideOf, useOf, usesOf } from '../examples/studio/uses.ts'
import { useWords } from '../examples/studio/use-words.ts'
import { flatsInGroups, flatsInTwoParts, inTwoBuildings } from './rsee-homes.js'
import { besideOffices, besideTwoZones, flats, mixed, offices, officesInGroups, onOneHeater, withResults } from './rsee-mixed-file.js'
import { taught, withUnits } from './rsee-office-groups-file.js'
import { besideEachOther, equippedFile, roomsFile } from './rsee-teaching-file.js'

const said = [],
  worker = { postMessage: message => said.push(globalThis.structuredClone(message)) }
beforeAll(async () => {
  vi.stubGlobal('self', worker)
  await import('../examples/studio-worker.ts')
})
const yearOf = async (study, rules = 'closest') => {
  said.length = 0
  vi.stubGlobal('self', worker)
  const house = JSON.parse(study.json)
  await worker.onmessage({ data: { type: 'run', run: 1, house, rules } })
  const answer = said.at(-1)
  expect(answer.type, answer.message).toBe('result')
  return { inputs: {}, house, ...answer }
}
const opened = (xml, use, position = 0) => readHouse(xml, withMixed(xml, inspectRsee(xml).buildings), position, {}, use)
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
/** With a permit from the day that the canteens and sports halls have rules. */
const dated = xml =>
  xml
    .replace(/<Date_depot_PC>.*?<\/Date_depot_PC>/, '')
    .replace('</Simu>', '<Date_depot_PC>2026-07-06</Date_depot_PC></Simu>')
/** The words of a piece of the page. */
const wordsOf = node =>
  node === null || node === undefined || typeof node === 'boolean'
    ? ''
    : Array.isArray(node)
      ? node.map(wordsOf).join('')
      : typeof node === 'object'
        ? wordsOf(node.props?.children)
        : String(node)

describe('a building with homes and offices', () => {
  const file = withResults(mixed)

  it('opens, and gives each part the results that belong to it', async () => {
    const homes = await openStudy(file, () => expect.unreachable('One building needs no choice.')),
      work = opened(file, 'offices')
    expect([homes, work].map(({ last }) => useOf(last.declaration))).toEqual(['homes', 'offices'])
    expect(besideOf(homes.last.declaration)[0].declaration).toEqual(importRseeParts(file).offices.envelope.declaration)
    // Bbio and Cep are those of the building, DH is of the part.
    expect([homes, work].map(resultsOf)).toMatchObject([
      { bbio: 72, bbioMax: 75, dh: 900, dhMax: 1250, cep: 70 },
      { bbio: 72, bbioMax: 75, dh: 640, dhMax: 1150, cep: 70 }
    ])
    for (const study of [homes, work]) {
      expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'ready', 'blocked'])
      expect(reasonsFor(study, 'cep').length).toBe(1)
      expect(study.json).toBe(jsonOf(study))
    }
    expect(inBoth(() => reasonsFor(work, 'cep')[0].long)).toEqual([
      expect.stringMatching(/^Le Cep est celui du bâtiment entier/),
      expect.stringMatching(/^Cep is that of the whole building/)
    ])
    // The same part of the same file, with other answers.
    expect(useOf(readNext(work, 0).last.declaration)).toBe('offices')
  })

  it('has a DH for each group of the offices, and no Cep', () => {
    const study = opened(besideOffices(flats, officesInGroups), 'offices')
    expect(study.parts.map(({ last }) => last.declaration.building.zones[0].groups[0].area)).toEqual([25, 75])
    expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'ready', 'blocked'])
    expect(study.last.declaration.beside.map(({ use }) => use)).toEqual(['homes'])
  })

  it('has the Bbio of the library for the building and for each part, and the DH of each part alone', async () => {
    const climate = teachingClimate(siteOf(importRseeParts(mixed).homes.envelope.declaration)),
      { bbio } = importRseeParts(mixed),
      closest = {
        ...bbio,
        parts: bbio.parts.map(({ declaration, ...part }) => ({
          ...part,
          declaration: { ...declaration, bbio: { ...declaration.bbio, comparisonProfile: 'closest' } }
        }))
      },
      // The machines for the hot water of a Cep also warm the rooms a little: here the homes have what DH needs, and no Cep.
      alone = { homes: importRseeSummer(flats).declaration, offices: importRseeOffice(offices).declaration }
    for (const [rules, declared] of [
      ['closest', closest],
      ['text', bbio]
    ]) {
      const whole = await simulateBbioParts(declared, climate)
      for (const [i, use] of ['homes', 'offices'].entries()) {
        const run = await yearOf(opened(mixed, use), rules),
          { ofBuilding } = run.report,
          { value, detail } = run.report.bbio
        expect(value).toBeCloseTo(whole.parts[i].totalBbio, 9)
        expect(ofBuilding.value).toBeCloseTo(whole.totalBbio, 9)
        expect(ofBuilding.areaM2).toBe(whole.totalReferenceSurface)
        const { heating, cooling, lighting } = ofBuilding.points
        expect(heating + cooling + lighting).toBeCloseTo(whole.totalBbio, 9)
        expect(2 * ofBuilding.kWhM2.heating).toBeCloseTo(heating, 9)
        expect(detail.referenceSurface.value).toBeLessThan(ofBuilding.areaM2)
        expect([available(run, 'dh'), available(run, 'cep')]).toEqual([true, false])
        const own = await yearOf({ json: JSON.stringify(alone[use]) }, rules)
        expect(run.report.dh.value).toBe(own.report.dh.value)
        expect(own.report).not.toHaveProperty('ofBuilding')
        // The ceiling of one part is not that of the building.
        expect(run.report.limits?.bbio).toBeUndefined()
      }
    }
  }, 240000)

  it('gives the Bbio of the building in the tabs and by the other rules, and no other before it is there', async () => {
    const study = opened(mixed),
      run = await yearOf(study),
      { value } = run.report.ofBuilding
    const early = said.filter(({ type }) => type === 'early')
    expect(early.length).toBeGreaterThan(0)
    for (const { figures } of early) expect(figures.values).not.toHaveProperty('bbio')
    expect([figuresOfRun(run).values.bbio, figureOf(run, 'bbio')]).toEqual([value, value])
    expect(run.report.bbio.value).not.toBeCloseTo(value, 0)
    await worker.onmessage({ data: { type: 'probe', house: run.house, fig: 'bbio', rules: 'closest' } })
    expect(said.at(-1).figures.values.bbio).toBe(value)
  }, 60000)

  it('calls a part a part, and says whose the figures are', () => {
    const [homes, work] = ['homes', 'offices'].map(use => opened(file, use))
    expect(inBoth(() => [homes, work].map(({ last }) => wholeOf(last.declaration).the))).toEqual([
      ['la partie logements', 'la partie bureaux'],
      ['the part with homes', 'the part with offices']
    ])
    expect(inBoth(() => wordsOf(homesTogether(work, 'bbio', true)))).toEqual([
      'Des logements et des bureaux dans un même bâtiment. Le Bbio de l’étude est celui du bâtiment entier. L’image montre seulement la partie bureaux. Nous n’avons encore comparé aucune étude de ce genre.',
      'Homes and offices in one building. The Bbio of the study is that of the whole building. The picture shows only the part with offices. We have not compared any study of this kind yet.'
    ])
    expect(inBoth(() => wordsOf(homesTogether(homes, 'dh', true)))).toEqual([
      expect.stringMatching(/Chaque partie a son DH\. Voici celui des logements\. Nous n’avons.*logement moyen/),
      expect.stringMatching(/Each part has its own DH\. This is that of the homes\. We have not.*average flat/)
    ])
    expect(inBoth(() => wordsOf(homesTogether(work, 'cep', false)))[0]).toMatch(
      /Le Cep est celui du bâtiment entier\.\s*$/
    )
    // Without a figure there is nothing that this could be the DH of.
    expect(inBoth(() => wordsOf(homesTogether(opened(onOneHeater), 'dh', false)))[0].trim()).toBe(
      'Des logements et des bureaux dans un même bâtiment. Chaque partie a son DH.'
    )
    expect(studySize(homes)).toBe(studySize(work))
    expect(studySize(homes)).toMatch(/m² de logements et .* m² de bureaux, zone H/)
    expect(buildingName(homes.buildings[0])).toBe('Bâtiment 1 · logements et bureaux')
  })

  it('goes from one part to the other in the page', () => {
    const study = opened(file)
    adopt({
      ...{ name: 'mixte.xml', origin: 'study', content: '', study, files: {} },
      inputs: { ...defaults, example: 'custom', json: study.json }
    })
    expect(studyTitle()).toBe('Dans l’étude, Bbio, le DH des logements, Cep et Cep,nr sont sous leurs plafonds')
    takeBuilding(0, undefined, 'offices')
    expect(state.inputs.json).toBe(opened(file, 'offices').json)
    expect(studyTitle()).toMatch(/le DH des bureaux/)
  })

  it('keeps the Bbio and says why there is no DH when one heater serves both', async () => {
    for (const use of ['homes', 'offices']) {
      const study = opened(onOneHeater, use),
        run = await yearOf(study)
      expect(standingOf(study, 'dh')).toBe('blocked')
      expect(inBoth(() => reasonsFor(study, 'dh').map(({ long }) => long))).toEqual([
        [expect.stringMatching(/sert les logements et les bureaux\..*Le Bbio n’en dépend pas/)],
        [expect.stringMatching(/serves the homes and the offices\..*Bbio does not depend on it/)]
      ])
      expect(computed(run.report.bbio)).toBe(true)
      expect(run.report.ofBuilding.value).toBeGreaterThan(0)
      expect(available(run, 'dh')).toBe(false)
    }
  }, 120000)

  it('has a DH for each of two zones or groups of the homes', async () => {
    for (const [xml, printed] of [
      [besideTwoZones(flatsInTwoParts()), [1046, 1186]],
      [besideTwoZones(flatsInGroups()), undefined]
    ]) {
      const study = opened(xml),
        run = await yearOf(study),
        whole = importRseeParts(xml)
      expect(study.parts.length).toBe(whole.homes.zones.flatMap(({ groups }) => groups).length)
      expect(run.parts.map(part => part.report.dh.status)).toEqual(study.parts.map(() => 'computed'))
      if (printed)
        expect(study.parts.map(({ last }) => last.report.fileResults.dh).toSorted((a, b) => a - b)).toEqual(printed)
      const climate = teachingClimate(siteOf(whole.homes.envelope.declaration)),
        homes = await simulate(
          closestToOfficialResults(compileBioclimatic(whole.homes.envelope.declaration, climate)),
          { indicators: ['bbio'] }
        )
      expect(run.report.bbio.value).toBeCloseTo(homes.bbio.value, 9)
      expect(run.report.ofBuilding.areaM2).toBeGreaterThan(homes.bbio.detail.referenceSurface.value)
    }
  }, 240000)

  it('stands beside other buildings of its file, and says why one does not open', async () => {
    const two = inTwoBuildings(mixed, flats),
      list = withMixed(two, inspectRsee(two).buildings)
    expect(list.map(({ importable }) => importable)).toEqual([true, true])
    expect(useOf(opened(two, 'homes', 1).last.declaration)).toBeUndefined()
    const sunlit = besideOffices(flats).replaceAll('Espace_Tampon_Non_Solarise', 'Espace_Tampon_Solarise')
    await expect(openStudy(sunlit, () => {})).rejects.toThrow(/Une véranda ou un autre espace vitré touche/)
  })
})

describe('a school with its canteen and its sports hall', () => {
  const whole = besideEachOther(roomsFile(5, 1, '2026-07-06'), roomsFile(26), roomsFile(25)),
    uses = ['secondary-school', 'canteen', 'sports-hall']

  it('opens with a choice of its parts, each with its own Bbio beside that of the building', async () => {
    const first = await openStudy(whole, () => expect.unreachable('One building needs no choice.')),
      { bbio } = importRseeUses(whole),
      climate = teachingClimate(siteOf(bbio.parts[0].declaration)),
      closest = bbio.parts.map(({ declaration, ...part }) => ({
        ...part,
        declaration: { ...declaration, bbio: { ...declaration.bbio, comparisonProfile: 'closest' } }
      })),
      report = await simulateBbioParts({ ...bbio, parts: closest }, climate)
    expect(useOf(first.last.declaration)).toBe('secondary-school')
    for (const [i, use] of uses.entries()) {
      const study = opened(whole, use),
        run = await yearOf(study)
      expect([useOf(study.last.declaration), usesOf(study.last.declaration)]).toEqual([use, uses])
      expect(run.report.bbio.value).toBeCloseTo(report.parts[i].totalBbio, 9)
      expect(run.report.ofBuilding.value).toBeCloseTo(report.totalBbio, 9)
      expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'blocked', 'blocked'])
      expect(inBoth(() => reasonsFor(study, 'dh').map(({ long }) => long))).toEqual([
        [expect.stringMatching(/que le Bbio d’un bâtiment qui réunit ces usages/)],
        [expect.stringMatching(/only calculate the Bbio of a building with these uses/)]
      ])
    }
  }, 240000)

  it('names its parts, and no home', () => {
    const study = opened(whole, 'sports-hall'),
      [building] = study.buildings
    expect(inBoth(() => wordsOf(homesTogether(study, 'bbio', true)))).toEqual([
      'Un collège ou un lycée, une cantine et un gymnase dans un même bâtiment. Le Bbio de l’étude est celui du bâtiment entier. L’image montre seulement le gymnase. Nous n’avons encore comparé aucune étude de ce genre.',
      'A secondary school, a canteen and a sports hall in one building. The Bbio of the study is that of the whole building. The picture shows only the sports hall. We have not compared any study of this kind yet.'
    ])
    expect(studySize(study).replace(/\s/g, ' ')).toMatch(
      /^100 m² de collège ou de lycée, 100 m² de cantine et 100 m² de gymnase, zone H/
    )
    expect(buildingName(building)).toBe('Bâtiment 1 · collège ou lycée, cantine et gymnase')
    // This file has one DH and three parts, so none of them may take it.
    expect(whole).toContain('<O_NbDegresHeures>')
    expect(resultsOf(study)).toMatchObject({ bbio: 72, bbioMax: 75 })
    expect(resultsOf(study)).not.toHaveProperty('dh')
  })

  it('opens homes beside a canteen, and says why another building does not', async () => {
    const beside = besideEachOther(dated(flats), roomsFile(26)),
      homes = opened(beside)
    expect(useOf(homes.last.declaration)).toBe('homes')
    expect(['bbio', 'dh', 'cep'].map(fig => standingOf(homes, fig))).toEqual(['ready', 'blocked', 'blocked'])
    await expect(openStudy(besideEachOther(whole, roomsFile(26)), () => {})).rejects.toThrow(/une zone par usage/)
    await expect(
      openStudy(whole.replaceAll('Espace_Tampon_Non_Solarise', 'Espace_Tampon_Solarise'), () => {})
    ).rejects.toThrow(/touche plusieurs usages/)
    await expect(openStudy(whole.replace('<Usage>25<', '<Usage>28<'), () => {})).rejects.toThrow(/usage, ou plusieurs/)
  })

  it.each([1, 2])(
    'takes the DH of higher education in %i group(s) away when it stands beside another use, and says why',
    groups => {
      const higher = equippedFile(7, groups === 1 ? [1] : [0.4, 0.6]),
        alone = opened(higher),
        together = opened(besideEachOther(higher, roomsFile(26)), 'higher-education')
      expect(['dh', 'cep'].map(fig => standingOf(alone, fig))).toEqual(['ready', 'blocked'])
      expect(['dh', 'cep'].map(fig => standingOf(together, fig))).toEqual(['blocked', 'blocked'])
      expect(together.parts).toBeUndefined()
      for (const fig of ['dh', 'cep'])
        expect(inBoth(() => reasonsFor(together, fig).map(({ long }) => long))).toEqual([
          [expect.stringMatching(/^Nous ne calculons encore que le Bbio d’un bâtiment qui réunit ces usages/)],
          [expect.stringMatching(/^We only calculate the Bbio of a building with these uses together/)]
        ])
      expect(reasonsFor(alone, 'cep')[0].long).toMatch(/chauffage d’un tel bâtiment/)
    }
  )
  it('takes the Cep of higher education away too when it stands beside another use', () => {
    const higher = taught(withUnits()),
      alone = opened(higher),
      together = opened(besideEachOther(higher, roomsFile(26)), 'higher-education')
    expect([alone, together].map(study => standingOf(study, 'cep'))).toEqual(['ready', 'blocked'])
    expect([alone, together].map(({ json }) => hasOfficeCep(JSON.parse(json)))).toEqual([true, false])
  })

  it('still reads the other part of a declaration that was saved without a list', () => {
    const { declaration } = opened(mixed).last
    expect(usesOf({ ...declaration, beside: besideOf(declaration)[0] })).toEqual(['homes', 'offices'])
  })
})

describe('the words for a building agree in French', () => {
  const zones = (...usages) => usages.map(usage => ({ usage, groups: [{}], dwellingInfo: { numberOfDwellings: 4 } })),
    alone = [1, 2, 3, 4, 5, 7, 25, 26, 27].map(usage => ({ building: { zones: zones(usage) } })),
    // The same with another use beside it, then a building in two zones and in two groups.
    beside = alone.map(house => ({
      ...house,
      beside: [{ use: house.building.zones[0].usage === 3 ? 'homes' : 'offices' }]
    })),
    parts = ['zones', 'groups'].flatMap(division => [0, 1].map(part => ({ ...alone[1], part, division }))),
    feminine = { article: /^(la |l’école )/, this: /^cette /, it: 'elle', held: 'la', e: 'e' },
    masculine = { article: /^le /, this: /^(ce|cet) /, it: 'il', held: 'le', e: '' }

  it('has one name in the singular, and the pronouns and endings of its gender', () => {
    const named = new Set()
    for (const house of [...alone, ...beside, ...parts])
      for (const words of [wholeOf(house), shownIn(house, 'dh')]) {
        const { article, this: these, ...own } = [feminine, masculine].find(({ e }) => e === words.e)
        named.add(words.the)
        expect(words.the).toMatch(article)
        expect(words.this).toMatch(these)
        expect(words).toMatchObject(own)
      }
    expect([...named]).toEqual(
      expect.arrayContaining([
        ...['la maison', 'le bâtiment', 'le logement moyen', 'la partie bureaux', 'l’école primaire'],
        ...['la cantine', 'le gymnase', 'la partie logements', 'le groupe 2']
      ])
    )
  })
  it('says with the right ending that nobody is there', () => {
    for (const { building } of alone.slice(2)) {
      const { this: name, assumedEmpty } = useWords({ building }),
        ending = /^cette /.test(name) ? 'supposée vide' : /^ces /.test(name) ? 'supposés vides' : 'supposé vide'
      expect(assumedEmpty).toMatch(new RegExp(` ${ending}$`))
    }
  })
})
