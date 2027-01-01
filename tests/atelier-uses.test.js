// A building with several uses in the Atelier: one of them at a time, with the Bbio and the Cep of all together. Every study is invented.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import {
  closestToOfficialResults,
  compileBioclimatic,
  compileDeclaration,
  importRseeParts,
  importRseeUses,
  inspectRsee,
  simulate,
  simulateBbioParts,
  simulateUses,
  siteOf,
  teachingClimate
} from 'libthbce2020'
import { hasOfficeCep } from '../examples/studio/compile.ts'
import { available, computed, figuresOfRun } from '../examples/studio/figures.ts'
import { setLanguage } from '../examples/studio/i18n.ts'
import { shownIn, wholeOf } from '../examples/studio/home-words.ts'
import { adopt } from '../examples/studio/house-list.ts'
import { defaults } from '../examples/studio/model.ts'
import {
  buildingName,
  averageInPicture,
  homesTogether,
  openStudy,
  resultsOf,
  studySize,
  takeBuilding
} from '../examples/studio/rsee.ts'
import { figureOf } from '../examples/studio/other-assumption.ts'
import { keepRules } from '../examples/studio/rules.ts'
import { state } from '../examples/studio/store.ts'
import { studyTitle } from '../examples/studio/study.ts'
import { reasonsFor } from '../examples/studio/study-notes.ts'
import { jsonOf, readHouse, readNext, standingOf, withMixed } from '../examples/studio/study-read.ts'
import { besideOf, useOf, usesOf } from '../examples/studio/uses.ts'
import { useWords } from '../examples/studio/use-words.ts'
import { radiatorsAndTank } from './rsee-office-file.js'
import { flatsInGroups, flatsInTwoParts, inTwoBuildings, joined, sharedPump, withPanels } from './rsee-homes.js'
import {
  besideOffices,
  besideTwoZones,
  flats,
  mixed,
  officesInGroups,
  onOneHeater,
  onOnePlant,
  withResults
} from './rsee-mixed-file.js'
import { equipped, taught, withUnits } from './rsee-office-groups-file.js'
import { besideEachOther, roomsFile, usedAs } from './rsee-teaching-file.js'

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
  // The wait for the other uses goes on evenly where that for the part on screen ends. A step comes every 80 ms.
  const order = ['bbio', 'dh', 'thc'],
    at = said
      .filter(({ type }) => type === 'progress')
      .map(({ mode, completed, total }) => order.indexOf(mode) + completed / total)
  expect(at).toEqual(at.toSorted((a, b) => a - b))
  expect(at.at(-1)).toBeCloseTo(Math.ceil(at.at(-1) - 1e-9), 9)
  expect(Math.max(...at.slice(1).map((share, i) => share - at[i]))).toBeLessThan(0.4)
  return { inputs: {}, house, ...answer }
}
/** The Cep of the building by the library, from the same file. */
const libraryOf = async (xml, rules = 'closest') => {
  const { bbio, studies } = importRseeUses(xml),
    climate = teachingClimate(siteOf(bbio.parts[0].declaration)),
    compiled = own => {
      const study = (own.installation ? compileDeclaration : compileBioclimatic)(own, climate)
      return rules === 'text' ? study : closestToOfficialResults(study)
    }
  return simulateUses(
    studies.map(({ id, zones }) => ({
      id,
      zones: zones.map(zone => ({ ...zone, groups: zone.groups.map(compiled) }))
    }))
  )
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
    // The offices beside the homes are those that the page shows when they are chosen.
    const { beside, ...chosen } = JSON.parse(work.json)
    expect(JSON.parse(homes.json).beside).toEqual([{ use: 'offices', declaration: chosen, equipped: true }])
    expect(beside.map(({ use }) => use)).toEqual(['homes'])
    // Bbio and Cep are those of the building, DH is of the part.
    expect([homes, work].map(resultsOf)).toMatchObject([
      { bbio: 72, bbioMax: 75, dh: 900, dhMax: 1250, cep: 70 },
      { bbio: 72, bbioMax: 75, dh: 640, dhMax: 1150, cep: 70 }
    ])
    for (const study of [homes, work]) {
      expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'ready', 'ready'])
      expect(study.json).toBe(jsonOf(study))
    }
    // The same part of the same file, with other answers.
    expect(useOf(readNext(work, 0).last.declaration)).toBe('offices')
  })

  it('has a DH for each group of the offices, and the Cep of the building', async () => {
    // Under common panels every part needs what the others use in the hour (AMB-652).
    const xml = withPanels(besideOffices(flats, officesInGroups)),
      study = opened(xml, 'offices')
    expect(study.parts.map(({ last }) => last.declaration.building.zones[0].groups[0].area)).toEqual([25, 75])
    expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'ready', 'ready'])
    expect(study.last.declaration.beside.map(({ use }) => use)).toEqual(['homes'])
    const run = await yearOf(study),
      whole = await libraryOf(xml),
      [homes, offices] = whole.uses,
      produced = ({ finalEnergy }) => finalEnergy.detail.annual.photovoltaic.production
    expect(run.parts.map(({ report }) => report.dh.status)).toEqual(['computed', 'computed'])
    expect(run.report.cepOfBuilding.cep).toBeCloseTo(whole.cep.value, 9)
    expect(run.report.cep.value).toBeCloseTo(offices.cep.value, 9)
    const beside = await yearOf(opened(xml, 'homes'))
    expect(beside.report.cepOfBuilding.cep).toBeCloseTo(whole.cep.value, 9)
    expect(beside.report.cep.value).toBe(homes.cep.value)
    // The picture of a part has its own share of the panels.
    const sum = ({ produced: values }) => values.reduce((all, Wh) => all + Wh, 0)
    expect(sum(run.curves.energy) / produced(run.report)).toBeCloseTo(1, 5)
    expect(sum(beside.curves.energy) / produced(beside.report)).toBeCloseTo(1, 5)
  }, 240000)

  // On the heat pump the offices alone: the picture of their machine and tank is another one, and that of the flats is not.
  it.each([
    ['boiler', onOnePlant(), ['homes', 'offices']],
    ['heat pump', onOnePlant(sharedPump(), radiatorsAndTank()), ['offices']]
  ])(
    'calculates flats and offices on one %s together, for DH too (AMB-462 and AMB-677)',
    async (_, xml, shown) => {
      const whole = await libraryOf(xml)
      for (const use of shown) {
        const study = opened(xml, use),
          found = whole.uses[['homes', 'offices'].indexOf(use)]
        expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'ready', 'ready'])
        expect(study.equipment.approximated.map(({ code }) => code)).toContain('PLANT_OF_SEVERAL_USES')
        const { report, curves } = await yearOf(study)
        expect(report.dh.value).toBe(found.zones[0].groups[0].dh.value)
        expect(report.cep.value).toBeCloseTo(found.cep.value, 9)
        expect(report.cepOfBuilding.cep).toBeCloseTo(whole.cep.value, 9)
        expect(report.ofBuilding.areaM2).toBe(whole.areaM2)
        expect(Object.keys(curves)).toEqual(expect.arrayContaining(['summer', 'energy']))
      }
    },
    240000
  )

  it('has the figures of the library for the building and for each part, and no Cep by the text when one part has no hot water', async () => {
    const climate = teachingClimate(siteOf(importRseeParts(mixed).homes.envelope.declaration)),
      { bbio } = importRseeParts(mixed),
      closest = {
        ...bbio,
        parts: bbio.parts.map(({ declaration, ...part }) => ({
          ...part,
          declaration: { ...declaration, bbio: { ...declaration.bbio, comparisonProfile: 'closest' } }
        }))
      },
      cep = await libraryOf(mixed)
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
        expect([available(run, 'dh'), available(run, 'cep')]).toEqual([true, rules === 'closest'])
        if (rules === 'closest') {
          const own = cep.uses[i],
            { cepOfBuilding } = run.report
          expect(run.report.dh.value).toBe(own.zones[0].groups[0].dh.value)
          expect(run.report.cep.value).toBeCloseTo(own.cep.value, 9)
          expect(cepOfBuilding.cep).toBeCloseTo(cep.cep.value, 9)
          expect(cepOfBuilding.cepNr).toBeCloseTo(cep.cepNr.value, 9)
          expect(cepOfBuilding.areaM2).toBeCloseTo(cep.areaM2, 9)
          expect([figuresOfRun(run).values.cep, figureOf(run, 'cep')]).toEqual([cepOfBuilding.cep, cepOfBuilding.cep])
        } else expect(figuresOfRun(run).values).not.toHaveProperty('cep')
        // The ceiling of one part is not that of the building.
        expect(figuresOfRun(run).limits).not.toMatchObject({ bbio: expect.anything() })
        expect(figuresOfRun(run).limits).not.toMatchObject({ cep: expect.anything() })
      }
    }
  }, 240000)

  it('says that only the text leaves its Cep open', () => {
    const study = opened(mixed, 'homes')
    expect(standingOf(study, 'cep')).toBe('ready')
    try {
      keepRules('text')
      expect(standingOf(study, 'cep')).toBe('blocked')
      expect(['bbio', 'dh'].map(fig => standingOf(study, fig))).toEqual(['ready', 'ready'])
      expect(inBoth(() => reasonsFor(study, 'cep').map(({ long }) => long))).toEqual([
        [expect.stringMatching(/^Une partie de ce bâtiment n’a pas d’eau chaude\./)],
        [expect.stringMatching(/^A part of this building has no hot water\./)]
      ])
    } finally {
      keepRules('closest')
    }
  })

  it('gives the figures of the building in the tabs and by the other rules, and no other before they are there', async () => {
    const study = opened(mixed),
      run = await yearOf(study),
      { value } = run.report.ofBuilding
    const early = said.filter(({ type }) => type === 'early')
    expect(early.length).toBeGreaterThan(0)
    for (const { figures } of early)
      expect(Object.keys(figures.values)).toEqual(figures.values.dh === undefined ? [] : ['dh'])
    expect([figuresOfRun(run).values.bbio, figureOf(run, 'bbio')]).toEqual([value, value])
    expect(run.report.bbio.value).not.toBeCloseTo(value, 0)
    await worker.onmessage({ data: { type: 'probe', house: run.house, fig: 'bbio', rules: 'closest' } })
    expect(said.at(-1).figures.values.bbio).toBe(value)
    await worker.onmessage({ data: { type: 'probe', house: run.house, fig: 'cep', rules: 'closest' } })
    expect(said.at(-1).figures.values.cep).toBeCloseTo(run.report.cepOfBuilding.cep, 9)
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
      expect.stringMatching(/Chaque partie a son DH\. Voici celui des logements\. Nous n’avons/),
      expect.stringMatching(/Each part has its own DH\. This is that of the homes\. We have not/)
    ])
    // Beside the picture, of what it is.
    expect(inBoth(() => averageInPicture(homes, 'dh'))).toEqual([
      expect.stringMatching(/^\. Les températures.*logement moyen/),
      expect.stringMatching(/^\. The temperatures.*average flat/)
    ])
    expect(averageInPicture(work, 'dh')).toBe(null)
    expect(inBoth(() => wordsOf(homesTogether(work, 'cep', false)))[0]).toMatch(
      /Le Cep est celui du bâtiment entier\.\s*$/
    )
    expect(inBoth(() => wordsOf(homesTogether(work, 'cep', true)))[0]).toMatch(
      /Le Cep est celui du bâtiment entier\. L’image montre seulement la partie bureaux\. Nous n’avons encore comparé/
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
        [expect.stringMatching(/chauffe cette partie du bâtiment en sert aussi une autre\..*Le Bbio n’en dépend pas/)],
        [expect.stringMatching(/heats this part of the building also serves another\..*Bbio does not depend on it/)]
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
      // These files have rooms and no equipment.
      expect(['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'blocked', 'blocked'])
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
    expect(inBoth(() => studySize(study).replace(/\s/g, ' '))[1]).toMatch(
      /^a secondary school of 100 m², a canteen of 100 m² and a sports hall of 100 m², zone H/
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
    // The canteen of this file has no equipment, and the DH of the homes does not need it.
    expect(['bbio', 'dh', 'cep'].map(fig => standingOf(homes, fig))).toEqual(['ready', 'ready', 'blocked'])
    await expect(openStudy(besideEachOther(whole, roomsFile(26)), () => {})).rejects.toThrow(/une zone par usage/)
    await expect(
      openStudy(whole.replaceAll('Espace_Tampon_Non_Solarise', 'Espace_Tampon_Solarise'), () => {})
    ).rejects.toThrow(/touche plusieurs usages/)
    await expect(openStudy(whole.replace('<Usage>25<', '<Usage>29<'), () => {})).rejects.toThrow(/usage, ou plusieurs/)
  })

  it('has the DH of each part and the Cep of the building when each has its own equipment', async () => {
    const both = joined(usedAs(equipped(1), 5, '2026-07-06'), usedAs(equipped(1), 26)),
      whole = await libraryOf(both, 'text')
    for (const [i, use] of ['secondary-school', 'canteen'].entries()) {
      const study = opened(both, use),
        run = await yearOf(study, 'text')
      expect(['dh', 'cep'].map(fig => standingOf(study, fig))).toEqual(['ready', 'ready'])
      expect(run.report.dh.value).toBe(whole.uses[i].zones[0].groups[0].dh.value)
      expect(run.report.cepOfBuilding.cep).toBeCloseTo(whole.cep.value, 9)
    }
  }, 240000)

  it('shares a lift of the school and the canteen, and says what is missing when it cannot', async () => {
    const lift = kind =>
        joined(usedAs(equipped(1), 5, '2026-07-06'), usedAs(equipped(1), 26)).replace(
          '</Batiment>',
          `<Ascenseur_Collection><Ascenseur><Index>1</Index><H>7</H><Netage>2</Netage><C>1 2</C><Q>630</Q><V>1</V>${kind}<Cp>0.5</Cp><ScVeille>0</ScVeille></Ascenseur></Ascenseur_Collection></Batiment>`
        ),
      xml = lift('<TechMac>1</TechMac>'),
      whole = await libraryOf(xml),
      run = await yearOf(opened(xml, 'canteen'))
    expect(run.report.cepOfBuilding.cep).toBeCloseTo(whole.cep.value, 9)
    // What belongs to the building takes its Cep away, and no DH.
    const unknown = opened(lift(''), 'canteen')
    expect(['dh', 'cep'].map(fig => standingOf(unknown, fig))).toEqual(['ready', 'blocked'])
    expect(reasonsFor(unknown, 'cep').map(({ short }) => short)).toEqual(['un ascenseur commun à plusieurs usages'])
  }, 240000)

  it.each([1, 2])(
    'keeps the DH of higher education in %i group(s) beside a canteen whose equipment is not read, and says what its Cep lacks',
    groups => {
      const higher = taught(groups === 1 ? equipped(1) : withUnits()),
        alone = opened(higher),
        together = opened(besideEachOther(higher, roomsFile(26)), 'higher-education')
      expect([alone, together].map(study => standingOf(study, 'dh'))).toEqual(['ready', 'ready'])
      expect([alone, together].map(study => standingOf(study, 'cep'))).toEqual(['ready', 'blocked'])
      expect([alone, together].map(({ json }) => hasOfficeCep(JSON.parse(json)))).toEqual([true, false])
      expect(together.parts?.length ?? 1).toBe(groups)
      expect(inBoth(() => reasonsFor(together, 'cep').map(({ long }) => long))).toEqual([
        [expect.stringMatching(/^Le Cep est celui du bâtiment entier, et l’énergie de la cantine manque\. /)],
        [expect.stringMatching(/^Cep is that of the whole building, and the energy of the canteen is missing\. /)]
      ])
    }
  )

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
