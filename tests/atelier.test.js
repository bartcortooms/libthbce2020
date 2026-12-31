import { Buffer, File } from 'node:buffer'
import { readFileSync, readdirSync } from 'node:fs'
import { setTimeout as pause } from 'node:timers/promises'
import { URL } from 'node:url'
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import {
  compile,
  compileBioclimatic,
  declaration,
  exampleGroundCooling,
  exampleExtractHeatPump,
  exampleHouse,
  importRsee,
  inspectRsee,
  loadClimate,
  measureShape,
  rseeResults,
  simulate,
  siteOf,
  teachingClimate,
  tryCompile
} from '../dist/index.js'
import {
  declare,
  defaults,
  describedInputs,
  exampleStudy,
  massing,
  shapeMassing,
  siteOfDeclaration
} from '../examples/studio/model.ts'
import { packages } from '../examples/studio/packages.ts'
import {
  allowed,
  equipmentKeys,
  equipmentWords,
  offers,
  refusal,
  sizeOffer,
  waterBy,
  waterWord
} from '../examples/studio/equipment.ts'
import { hasOfficeCep, prepare } from '../examples/studio/compile.ts'
import { departments } from '../examples/studio/departments.ts'
import { airFlow, beyondStove, hasHygro } from '../examples/studio/fitted.ts'
import { wetRooms } from '../examples/studio/rooms.ts'
import { BAHIA_V12_EXTENDED_ROWS } from '../dist/method/authoring/bahia-extended-rows.js'
import { airLimits, airRooms, coldIn } from '../examples/studio/air-living.ts'
import { answered, kindsOf, phraseOf, questionsOf, stillOpen } from '../examples/studio/kinds.ts'
import { grounds, libraryExample } from '../examples/studio/ground.ts'
import { air, fansOf } from '../examples/studio/numbers-air.ts'
import {
  coldOf,
  garageDetail,
  garageWords,
  limitWords,
  allowanceWords,
  noteUnder,
  unitWords
} from '../examples/studio/equipment-notes.ts'
import { assumed } from '../examples/studio/own-form.ts'
import { openQuestions, pickNext } from '../examples/studio/next-question.ts'
import { rangeProbes, undecided, yearsOf as yearsOfHouse } from '../examples/studio/own-range.ts'
import { fanFlow, machineAt } from '../examples/studio/extract-water.ts'
import { atAllHours, usualPumps } from '../examples/studio/own-water.ts'
import { testOf } from '../examples/studio/water-test.ts'
import { between, bothEnds, drawnEnd } from '../examples/studio/ends.ts'
import {
  compared,
  controlRange,
  decisions,
  describedBy,
  fits,
  mostGlass,
  objection,
  read,
  settle,
  shapeOf,
  sideNames,
  words,
  write
} from '../examples/studio/own.ts'
import { inWall } from '../examples/studio/own-glass.ts'
import { closedBehind, withGlass } from '../examples/studio/glazing.ts'
import { changesBetween } from '../examples/studio/changes.ts'
import { example as opened } from '../examples/studio/example-house.ts'
import { direction, lessonFor, lessons } from '../examples/studio/lessons.ts'
import { causeOf } from '../examples/studio/causes.ts'
import { wayTo } from '../examples/studio/why.ts'
import { partsFor } from '../examples/studio/fall.ts'
import { choices, exacts, groups, settingsOf, signature, wordsFor } from '../examples/studio/options.ts'
import { linkOf, readLink, readStudy, snapshot } from '../examples/studio/studies.ts'
import { begin, undo } from '../examples/studio/history.ts'
import { adopt, openHouses, putBack, removeHouse, show } from '../examples/studio/house-list.ts'
import { renumbered } from '../examples/studio/session.ts'
import {
  attempt,
  change,
  giveBack,
  go,
  keepTrial,
  startOf as houseOf,
  state,
  yearBefore
} from '../examples/studio/store.ts'
import { zones, siteOfZone, withHeatwave, openYears } from '../examples/studio/weather.ts'
import { withSun } from '../examples/weather/sun.ts'
import { compute, halt, listen, recall, recognize, request } from '../examples/studio/worker.ts'
import { hottest } from '../examples/studio/lanes.ts'
import { daysIn, legal, lengthOf, rowOf, rowsIn, startOf, sum } from '../examples/studio/tools.ts'
import { curvesOf, series, tooHot } from '../examples/studio/curves.ts'
import { howFar, standOf } from '../examples/studio/estimate.ts'
import { ceilingOn, figuresOf, indicators, tightest } from '../examples/studio/figures.ts'
import { rulesFor } from '../examples/studio/rule-words.ts'
import { exampleFile } from '../examples/studio/example-file.ts'
import {
  buildingName,
  homesTogether,
  openStudy,
  reasonOfWeather,
  shiftOfWeather,
  statement,
  studySize,
  withResults,
  writeStudy,
  resultsOf
} from '../examples/studio/rsee.ts'
import { flatsOf, hasCarPark, hasLift, inParts, partName, shownIn, wholeOf } from '../examples/studio/home-words.ts'
import {
  cooled,
  extracted,
  extractPumps,
  study as homesFile,
  heatedByGas,
  onExtract,
  twoWaterHeaters,
  withStove
} from './rsee-homes.js'
import {
  change as replacing,
  cooledOffice,
  electricOffice,
  machineOffice,
  networkOffice,
  officeFile,
  withYear
} from './rsee-office-file.js'
import { hasWords, otherwise, reasonsFor } from '../examples/studio/study-notes.ts'
import { withoutSettings } from '../examples/studio/study-step.ts'
import {
  assumedShutters,
  hasNews,
  hasToTell,
  questionsOf as asksOf,
  readHouse,
  readNext,
  standingOf,
  supposes
} from '../examples/studio/study-read.ts'
import { headlineOf, meaningOf, placeOf, pointsOf, printed, titleOf } from '../examples/studio/study-figures.ts'
import { largestLoss, lossOf, readPart } from '../examples/studio/losses.ts'
import { directionOf, unfold } from '../examples/studio/unfolded.ts'
import { recognise, refuseBinary } from '../examples/studio/recognise.ts'
import { yearsOf } from '../examples/studio/workbook.ts'
import { checkYear, modeOf, plainCsv } from '../examples/studio/weather-file.ts'
import { fileNameOf } from '../examples/studio/houses.ts'
import { groupedFlats, syntheticRsee, zonedFlats } from './rsee-fixture.js'
import { effectOf, levers, orderOf } from '../examples/studio/effects.ts'
import { packYears } from '../examples/weather/pack.js'
import { dismiss, figuresFor, remember, want } from '../examples/studio/results.ts'
import { annual, flowsOf, useNames } from '../examples/studio/energy.ts'
import { balance } from '../examples/studio/losses.ts'
import { bbioAccount, ceilingOf, cepAccount, dhAccount, nodeAccount } from '../examples/studio/accounts.ts'
import { lineName, monthsIn, pathNames, tally } from '../examples/studio/budget.ts'
import { jumps } from '../examples/studio/jumps.ts'
import { partsOf } from '../examples/studio/sum.ts'
import {
  covers,
  daysShown,
  during,
  edgeAt,
  movedBy,
  movedTo,
  rangeOf,
  shifted,
  showDays,
  theseDays,
  timeWords,
  toNext,
  toWidth,
  widthOf,
  withEdge
} from '../examples/studio/time.ts'
import { byMonth, reading, layersOf } from '../examples/studio/band.ts'
import { blank, heat, palette, wear } from '../examples/studio/color.ts'
import { setLanguage } from '../examples/studio/i18n.ts'

const baseline = { ...defaults, json: 'private draft left in editor' }
const session = {
  inputs: { ...baseline, bay: 12 },
  start: { inputs: baseline },
  fig: 'dh',
  near: 1,
  hour: 4936
}
const without = (value, ...keys) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))
/** A study as the first format wrote it. */
const old = (data, view = 'compare') => ({
  ...without(data, 'figure', 'near'),
  format: 'atelier-thbce/1',
  view,
  hour: 4936,
  level: 2
})

/** A zip of text files, as a spreadsheet writes one. */
function zip(files) {
  const bodies = [],
    directory = []
  let at = 0
  for (const [name, text] of Object.entries(files)) {
    const packed = deflateRawSync(text),
      local = Buffer.alloc(30),
      entry = Buffer.alloc(46)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(name.length, 26)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(8, 10)
    entry.writeUInt32LE(packed.length, 20)
    entry.writeUInt32LE(text.length, 24)
    entry.writeUInt16LE(name.length, 28)
    entry.writeUInt32LE(at, 42)
    bodies.push(local, Buffer.from(name), packed)
    directory.push(entry, Buffer.from(name))
    at += 30 + name.length + packed.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(at, 16)
  return Buffer.concat([...bodies, ...directory, end])
}

describe('Inspecting the same event across pictures', () => {
  it('keeps a season or a month from one figure to the next', () => {
    const saved = { ...state }
    try {
      Object.assign(state, { fig: 'bbio', near: 0, period: 'winter', layers: ['sun'] })
      for (const fig of ['dh', 'cep', 'bbio']) {
        go({ fig })
        expect(state).toMatchObject({ fig, near: 0, period: 'winter', layers: [''] })
      }
    } finally {
      Object.assign(state, saved)
    }
  })

  it('keeps the hour and zoom while clearing figure-specific layers', () => {
    const saved = { ...state }
    try {
      Object.assign(state, { fig: 'bbio', near: 2, hour: 4936, layers: ['sun'] })
      for (const fig of ['dh', 'cep', 'bbio']) {
        go({ fig })
        expect(state).toMatchObject({ fig, near: 2, hour: 4936, layers: [''] })
      }
    } finally {
      Object.assign(state, saved)
    }
  })

  it('distinguishes the largest hourly excess from the largest daily total', () => {
    const excess = new Float32Array(8760)
    excess[3700] = 5
    excess[3900] = 4
    excess[3901] = 3
    expect(jumps({ curves: { summer: { excess } } }, 'dh').map(item => item[1])).toEqual([3700, 3900])
  })

  // A link to such a picture without an hour left the page on "The year is being calculated".
  it('opens a day even for a figure the house does not have', () => {
    const shell = { curves: { need: { heating: new Float32Array(8760), cooling: new Float32Array(8760) } } }
    for (const fig of ['dh', 'cep']) expect(jumps(shell, fig)).toEqual([['Un jour d’hiver', expect.any(Number)]])
  })
})

describe('The time chosen on the year', () => {
  const heating = new Float32Array(8760),
    cooling = new Float32Array(8760)
  heating[rowOf(20, 7)] = 900
  heating[rowOf(330, 7)] = 700
  cooling[rowOf(200, 16)] = 500
  const run = { curves: { need: { heating, cooling, air: new Float32Array(8760) } } },
    year = { near: 0, period: 'year', hour: undefined },
    step = (now, move) => ({ ...now, ...move })

  it('goes from the year to an hour and back around one moment', () => {
    const august = { near: 0, period: 7, hour: undefined }
    expect(toWidth('season', august, run, 'bbio')).toEqual({ near: 0, period: 'summer' })
    let now = step(year, { period: 6 })
    for (const width of ['days', 'hour']) {
      now = step(now, toNext(1, now, run, 'bbio'))
      expect(widthOf(now)).toBe(width)
      // The hour of July that needs most, as nothing was chosen in it before.
      expect(now.hour).toBe(rowOf(200, 16))
    }
    for (const [width, period] of [
      ['days', 6],
      ['month', 6],
      ['season', 'summer'],
      ['year', 'year']
    ]) {
      now = step(now, toNext(-1, now, run, 'bbio'))
      expect(widthOf(now)).toBe(width)
      if (width !== 'days') expect(now.period).toBe(period)
    }
    expect(toNext(-1, now, run, 'bbio')).toEqual({})
    // The hour looked at before is found again within what is shown, and only there.
    expect(toWidth('hour', now, run, 'bbio').hour).toBe(rowOf(200, 16))
    expect(toWidth('hour', step(now, { period: 'winter' }), run, 'bbio').hour).toBe(rowOf(20, 7))
  })

  it('covers every day of a season once, with the winter at both ends of the year', () => {
    expect(daysShown(step(year, { period: 'winter' }))).toEqual([
      [0, 120],
      [273, 365]
    ])
    expect(daysShown(step(year, { period: 'summer' }))).toEqual([[151, 273]])
    expect(daysShown(year)).toEqual([[0, 365]])
    const days = [...Array(365).keys()],
      within = period => days.filter(day => covers(step(year, { period }), day))
    // May is in neither season.
    expect(days.length - within('winter').length - within('summer').length).toBe(31)
    expect(within(4)).toHaveLength(31)
  })

  it('moves by its own width, around the end of the year', () => {
    expect(shifted(1, step(year, { period: 11 }), run, 'bbio')).toEqual({ period: 0 })
    expect(shifted(-1, step(year, { period: 'winter' }), run, 'bbio')).toEqual({ period: 'summer' })
    expect(shifted(1, { near: 1, period: 'year', hour: 8750 }, run, 'bbio').hour).toBe(14)
    expect(shifted(-1, { near: 2, period: 'year', hour: 0 }, run, 'bbio').hour).toBe(8759)
  })

  const at = (first, last) => ({ near: 0, period: { first, last }, hour: undefined })
  it('takes an edge to any day and leaves the other where it is', () => {
    for (let day = 0; day < 365; day++) {
      const days = withEdge('end', day + 1, { first: 0, last: 200 })
      expect(days).toEqual({ first: 0, last: day })
      expect(rangeOf(step(year, showDays(days, year, run, 'bbio')))).toEqual(days)
    }
    // One day is the least, on either side.
    expect(withEdge('end', 3, { first: 40, last: 90 })).toEqual({ first: 40, last: 40 })
    expect(withEdge('start', 300, { first: 40, last: 90 })).toEqual({ first: 90, last: 90 })
    // The winter keeps its two ends, and stops at the end of the year.
    expect(withEdge('start', 300, { first: 273, last: 119 })).toEqual({ first: 300, last: 119 })
    expect(withEdge('start', 999, { first: 273, last: 119 })).toEqual({ first: 0, last: 119 })
    expect(withEdge('end', -9, { first: 273, last: 119 })).toEqual({ first: 273, last: 364 })
    expect(lengthOf(withEdge('start', 0, { first: 273, last: 119 }))).toBe(365)
  })

  it('draws an edge to the first of a month, and lets it stop a day beside it', () => {
    expect([30.1, 30.3, 31.7, 31.9].map(edgeAt)).toEqual([30, 31, 31, 32])
    for (let day = 0; day <= 365; day++) expect(edgeAt(day)).toBe(day)
  })

  it('shows the hours of a week or less and the totals beyond, and names what has a button', () => {
    const shown = (first, last, totals) => step(year, showDays({ first, last }, year, run, 'bbio', totals))
    expect(shown(196, 202)).toEqual({ near: 1, period: { first: 196, last: 202 }, hour: rowOf(200, 16) })
    expect(shown(196, 203)).toEqual(at(196, 203))
    expect(shown(196, 202, true)).toEqual(at(196, 202))
    expect(widthOf(shown(196, 202))).toBeUndefined()
    expect(widthOf(shown(196, 203))).toBeUndefined()
    for (const [first, last, width] of [
      [0, 364, 'year'],
      [273, 119, 'season'],
      [151, 272, 'season'],
      [120, 150, 'month'],
      [199, 201, 'days']
    ])
      expect(widthOf(shown(first, last))).toBe(width)
    // The hour of three days is in the middle one, so that they are the three that were asked for.
    for (const first of [0, 57, 87, 298, 362])
      expect(rangeOf(shown(first, first + 2))).toEqual({ first, last: first + 2 })
  })

  it('moves chosen days with their length, also over the end of the year', () => {
    const later = days => step(at(340, 359), movedBy(days, at(340, 359), run, 'bbio'))
    expect(rangeOf(later(10))).toEqual({ first: 350, last: 4 })
    expect(daysShown(later(10))).toEqual([
      [0, 5],
      [350, 365]
    ])
    expect(timeWords(later(10))).toBe('Du 17 décembre au 5 janvier')
    expect(rangeOf(step(later(10), shifted(-1, later(10), run, 'bbio')))).toEqual({ first: 330, last: 349 })
    const five = step(year, showDays({ first: 100, last: 104 }, year, run, 'bbio')),
      on = step(five, movedBy(1, five, run, 'bbio'))
    expect(rangeOf(on)).toEqual({ first: 101, last: 105 })
    expect(legal(on.hour)[0]).toBe(legal(five.hour)[0] + 1)
    expect(rangeOf(step(five, movedTo(rowOf(200, 16), five, run, 'bbio')))).toEqual({ first: 198, last: 202 })
    // The buttons go on from there.
    expect(toWidth('days', five, run, 'bbio')).toMatchObject({ near: 1, period: 'year', hour: five.hour })
    expect(toNext(-1, at(10, 40), run, 'bbio')).toEqual({ near: 0, period: 'winter' })
    expect(toNext(1, at(10, 40), run, 'bbio')).toEqual({ near: 0, period: 0 })
  })

  it('says what is shown, in both languages', () => {
    const at = (day, near) => ({ near, period: 'year', hour: rowOf(day, 12) }),
      chosen = (first, last) => ({ near: 0, period: { first, last }, hour: undefined })
    try {
      expect(timeWords(at(223, 1))).toBe('Du 11 au 13 août')
      expect(timeWords(at(212, 1))).toBe('Du 31 juillet au 2 août')
      expect(timeWords(chosen(64, 64))).toBe('Le 6 mars')
      expect([during({ first: 92, last: 106 }), during({ first: 64, last: 64 }), theseDays(5), theseDays(1)]).toEqual([
        'du 3 au 17 avril',
        'le 6 mars',
        'Ces cinq jours',
        'Cette journée'
      ])
      vi.stubGlobal('document', { documentElement: {} })
      setLanguage('en')
      expect(timeWords(chosen(92, 106))).toBe('3 to 17 April')
      expect(timeWords(at(223, 1))).toBe('11 to 13 August')
      expect(timeWords(step(year, { period: 'winter' }))).toBe('Winter, October to April')
    } finally {
      vi.stubGlobal('document', { documentElement: {} })
      setLanguage('fr')
      vi.unstubAllGlobals()
    }
  })
})

describe('What an estimate says of a ceiling', () => {
  // One year with a figure at a share of its ceiling.
  const year = (key, share) => ({
      values: { [key]: 100 * share },
      limits: { [key]: 100 },
      over: { [key]: share > 1 }
    }),
    stand = (key, ...shares) =>
      standOf(
        key,
        shares.map(share => year(key, share))
      )

  it('concludes only where the gaps seen against real studies would not turn it around', () => {
    // A figure p % too low belongs to a study of figure / (1 − p), and one too high to figure / (1 + p).
    for (const key of ['bbio', 'dh', 'cepNr']) {
      const { low, high } = { low: 1 + compared[key].low / 100, high: 1 + compared[key].high / 100 }
      expect(stand(key, low * 0.999)).toBe('under')
      expect(stand(key, low * 1.001)).toBe('near')
      expect(stand(key, high * 0.999)).toBe('near')
      expect(stand(key, high * 1.001)).toBe('over')
    }
    // Only Cep,nr was compared with studies. Cep is taken to be as far.
    expect(stand('cep', 1 + compared.cepNr.high / 100 + 0.001)).toBe('over')
  })

  it('concludes for every year the house can still be, or not at all', () => {
    expect(stand('bbio', 0.5, 0.6)).toBe('under')
    expect(stand('bbio', 0.5, 0.9)).toBe('near')
    expect(stand('bbio', 0.5, 1.5)).toBe('open')
    // Some of them are still to be calculated.
    expect(standOf('bbio', undefined)).toBe('open')
  })

  it('states the same gaps in both languages', () => {
    vi.stubGlobal('document', { documentElement: {} })
    for (const [language, below, above] of [
      ['fr', 'trop bas', 'trop haut'],
      ['en', 'too low', 'too high']
    ]) {
      setLanguage(language)
      for (const key of ['bbio', 'dh', 'cepNr']) {
        const { low, high } = compared[key]
        const words = howFar().slice(howFar().indexOf({ bbio: 'Bbio', dh: 'DH', cepNr: 'Cep,nr' }[key]))
        expect(words).toMatch(
          new RegExp(
            `^[^%]* ${Math.abs(low)}\\s?% ${low < 0 ? below : above}[^%]* ${Math.abs(high)}\\s?% ${high < 0 ? below : above}`
          )
        )
      }
    }
    setLanguage('fr')
    vi.unstubAllGlobals()
  })
})

describe('The two ceilings of Cep', () => {
  const figures = (cep, cepNr, cepMax = 85.5, nrMax = 62.7) => ({
    values: { cep, cepNr },
    limits: { cep: cepMax, cepNr: nrMax },
    over: { cep: cep > cepMax, cepNr: cepNr > nrMax }
  })

  it('shows the one the house is closest to, or exceeds', () => {
    expect(tightest(figures(59.9, 59.9), 'cep')).toMatchObject({ key: 'cepNr', limit: 62.7, over: false })
    expect(tightest(figures(65, 65), 'cep')).toMatchObject({ key: 'cepNr', over: true })
    // Wood counts in Cep and not in Cep,nr.
    expect(tightest(figures(84, 20), 'cep')).toMatchObject({ key: 'cep', limit: 85.5, over: false })
    expect(tightest({ values: { dh: 842 }, limits: { dh: 1250 }, over: { dh: false } }, 'dh')).toMatchObject({
      key: 'dh',
      limit: 1250
    })
    expect(tightest({ values: { bbio: 70 }, limits: {}, over: {} }, 'bbio')).toMatchObject({
      limit: undefined,
      over: false,
      share: undefined
    })
  })

  it('does not draw the Cep,nr ceiling on the scale of a different Cep', () => {
    expect(ceilingOn(figures(65, 65), 'cep')).toMatchObject({ limit: 62.7, over: true })
    expect(ceilingOn(figures(70, 61), 'cep')).toMatchObject({ key: 'cep', limit: 85.5, over: false })
  })

  it('measures a choice against the ceiling that judges it, and orders the settings by what they can still gain', () => {
    const files = { bc: { name: 'order test', size: 1, lastModified: 1 } },
      inputs = { ...defaults, climate: 'csv' },
      home = { inputs, files }
    remember(inputs, figures(59.9, 59.9), files)
    const gives = {
      wall: ({ wall }) => (wall === 0.36 ? [65, 65] : [57, 57]),
      roof: ({ roof }) => (roof < inputs.roof ? [59.8, 59.8] : [85, 85]),
      solar: () => [40, 40],
      q4: () => [60, 60]
    }
    for (const [key, of] of Object.entries(gives))
      for (const item of choices(key, inputs).filter(item => !item.now && !item.blocked))
        remember({ ...inputs, ...item.patch }, figures(...of(item.patch)), files)
    const effects = Object.keys(gives).map(key => effectOf(key, 'cep', home)),
      wall = effects[0]
    expect(effects.every(({ whole }) => whole)).toBe(true)
    // 65 is under the ceiling of Cep and above that of Cep,nr, which is the one that judges.
    expect(wall.worst.patch.wall).toBe(0.36)
    expect(wall.worst.share).toBeGreaterThan(1)
    // The roof moves Cep most of all, and only for the worse: it does not come first.
    expect(effects[1].loss).toBeGreaterThan(wall.gain + wall.loss)
    expect(orderOf(effects)).toEqual({ better: ['solar', 'wall'], best: ['roof'], still: ['q4'] })
    expect(effectOf('wall', 'dh', home)).toBeUndefined()
  })
})

describe('Atelier study files and links', () => {
  it('restores a comparison from controls without sharing the editor buffer or weather', () => {
    const data = snapshot(true, { ...session, files: { bc: 'local input' } })
    const encoded = encodeURIComponent(JSON.stringify(data))
    expect(encoded).not.toContain('private')
    expect(encoded).not.toContain('local')
    const study = readStudy(JSON.parse(decodeURIComponent(encoded)), true)
    expect(study.current.bay).toBe(12)
    expect(study.reference.bay).toBe(defaults.bay)
    expect(study.current.json).toBe('')
    expect(study).toMatchObject({ figure: 'dh', near: 1, hour: 4936 })
  })

  it('keeps a season or a month, and still reads a study that names none', () => {
    const at = view => snapshot(true, { ...session, ...view })
    for (const period of ['winter', 'summer', 0, 11])
      expect(readStudy(at({ near: 0, period }), true)).toMatchObject({ near: 0, period })
    // Days chosen freely, over their totals or their hours, and over the end of the year.
    const near = { near: 1, hour: rowOf(100, 12) }
    for (const view of [
      { near: 0, period: { first: 92, last: 106 } },
      { near: 0, period: { first: 350, last: 4 } },
      { ...near, period: { first: 98, last: 102 } }
    ]) {
      expect(readStudy(at(view), true)).toMatchObject(view)
      expect(readLink('#study=' + encodeURIComponent(JSON.stringify(at(view)))).period).toEqual(view.period)
    }
    for (const [view, period] of [
      [{ near: 0 }, { first: 1 }],
      [{ near: 0 }, { first: 1, last: 365 }],
      [{ near: 0 }, { first: 1.5, last: 9 }],
      [{ near: 0 }, { first: 1, last: 0 }],
      [{ near: 0 }, { first: 1, last: 9, more: 1 }],
      [near, { first: 1, last: 5 }],
      [near, { first: 90, last: 110 }]
    ])
      expect(() => readStudy({ ...at(view), period }, true), JSON.stringify(period)).toThrow()
    // The whole year, and any hour, are written as they were before there were seasons to save.
    for (const view of [
      { near: 0, period: 'year' },
      { near: 2, period: 'winter' }
    ])
      expect(at(view)).not.toHaveProperty('period')
    for (const period of ['year', 'spring', 12, -1, null])
      expect(() => readStudy({ ...at({ near: 0 }), period }, true)).toThrow()
    expect(() => readStudy({ ...at({ near: 1 }), period: 'winter' }, true)).toThrow()
  })

  it('writes a link it can read, and refuses a broken one', () => {
    state.inputs = { ...defaults, zone: 'H3' }
    expect(readLink(linkOf()).current.zone).toBe('H3')
    state.inputs = { ...defaults }
    expect(readLink('#stage')).toBeUndefined()
    expect(() => readLink('#study=%7B')).toThrow()
  })

  it('still opens files and links of the first format, with their values', () => {
    const data = snapshot(true, session)
    for (const [view, figure, near] of [
      ['compare', 'bbio', 0],
      ['house', 'bbio', 0],
      ['hour', 'bbio', 2],
      ['summer', 'dh', 0],
      ['energy', 'cep', 0]
    ]) {
      const study = readLink('#study=' + encodeURIComponent(JSON.stringify(old(data, view))))
      expect(study).toMatchObject({ figure, near, hour: near ? 4936 : null })
      expect(study.current).toEqual({ ...defaults, bay: 12 })
      expect(study.reference).toEqual({ ...defaults })
    }
    expect(() => readStudy(old(data, 'unknown'), true)).toThrow()
  })

  it('allows private inputs only in files, on either side of the comparison', () => {
    for (const input of [
      { ...baseline, climate: 'csv' },
      { ...baseline, example: 'custom', json: JSON.stringify(declare(defaults)) }
    ]) {
      for (const variation of [{ inputs: input }, { start: { inputs: input } }]) {
        const privateStudy = { ...session, ...variation }
        expect(() => snapshot(true, privateStudy)).toThrow()
        const file = snapshot(false, privateStudy)
        expect(readStudy(file, false).hour).toBe(4936)
        expect(() => readStudy(file, true)).toThrow()
      }
    }
  })

  it('reopens a study saved before the regional weather, at Tours under today’s climate', () => {
    const data = old(snapshot(true, session))
    expect([data.current.zone, data.current.future]).toEqual(['H2b', 'now'])
    const study = readStudy(
      { ...data, current: { ...without(data.current, 'zone', 'future'), climate: 'synthetic' } },
      true
    )
    expect(study.current).toMatchObject({ climate: 'open', zone: 'H2b', future: 'now' })
    expect(() => readStudy({ ...data, current: { ...data.current, zone: 'H9' } }, true)).toThrow()
    expect(() => readStudy({ ...data, current: { ...data.current, future: '6c' } }, true)).toThrow()
  })

  it('refuses invalid time, unknown settings and out-of-range controls', () => {
    const data = snapshot(true, session)
    for (const invalid of [
      { hour: 8760 },
      { figure: 'unknown' },
      { near: 3 },
      { language: 'de' },
      { format: 'atelier-thbce/3' },
      { current: { ...data.current, open: 105 } },
      { reference: { ...data.reference, extra: true } }
    ]) {
      expect(() => readStudy({ ...data, ...invalid }, true)).toThrow()
    }
  })

  // Until shutters were a setting, two packages of the rectangular house brought them and nothing else had any.
  const written = patch => {
    const data = snapshot(true, { inputs: { ...defaults }, fig: 'dh', near: 0 })
    return {
      ...data,
      current: { ...without(data.current, 'shutters', 'size', ...equipmentKeys), system: 'typical', ...patch }
    }
  }
  it('reopens a house saved before the shutter setting with the shutters it had, in every format', () => {
    for (const [patch, name, shutters] of [
      [{ system: 'typical' }, 'typical', true],
      [{ system: 'shutters' }, 'electric', true],
      [{ system: 'gas' }, 'gas', false],
      [{ system: 'air-water' }, 'air-water', false],
      [{ example: 'attic', system: 'electric' }, 'electric', false],
      [{ example: 'pitched', system: 'electric' }, 'electric', false],
      [{ example: 'drawing', system: 'electric' }, 'electric', false],
      [{ example: 'shell' }, 'typical', false]
    ]) {
      const data = { ...written(patch), reference: written({}).current }
      for (const study of [
        readStudy(data, false),
        readLink('#study=' + encodeURIComponent(JSON.stringify(data))),
        readStudy(old(data), true),
        recognise('a.json', JSON.stringify(data)).study
      ]) {
        expect(study.current, JSON.stringify(patch)).toMatchObject({
          ...without(patch, 'system'),
          ...packages[name],
          size: 76,
          shutters
        })
        expect(study.current).not.toHaveProperty('system')
        expect(study.reference).toEqual({ ...defaults })
        // What is written from now on says it in full, and is read as it stands.
        expect(readStudy(snapshot(true, { ...session, inputs: study.current }), true).current).toEqual(study.current)
      }
    }
    // A new file names its shutters: the retired package is not a package in it.
    expect(() => readStudy(written({ system: 'shutters', shutters: true }), true)).toThrow()
    expect(() => readStudy(written({ shutters: 'yes' }), true)).toThrow()
    // Nor does it name a package beside the settings that took its place, or a pair that is not calculated.
    const now = patch => {
      const data = snapshot(true, { inputs: { ...defaults }, fig: 'dh', near: 0 })
      return { ...data, current: { ...data.current, ...patch } }
    }
    expect(readStudy(now({}), true).current).toEqual({ ...defaults })
    for (const patch of [
      { system: 'gas' },
      { heat: 'coal' },
      { water: 'tank', vent: 'none' },
      { cooling: 'yes' },
      { heat: 'logs', water: 'same' },
      { heat: 'pellet', water: 'tank', cooling: true },
      { size: 39 },
      { size: 80.5 },
      { size: 201 },
      { size: 120, heat: 'air', water: 'tank' }
    ])
      expect(() => readStudy(now(patch), true), JSON.stringify(patch)).toThrow()
  })

  it('gives those old houses the figures they had', { timeout: 120000 }, async () => {
    // Unrounded, from the version before the setting. DH and Cep of the houses with shutters were taken again when Th-D got
    // its cooling season (AMB-088): the version before that gave the old ones to the last digit.
    // DH and Cep of the second were taken again when the heating pipes came to follow the mean room temperature (AMB-161).
    // DH and Cep of all three were taken again for AMB-170: the search for the indoor pressure stops within 1e-9 Pa, at
    // other last digits. They moved by at most 0.000002. Searched to 1e-12 Pa, both versions agree to nine decimals.
    // The Bbio of the first was taken again for AMB-036 and AMB-052.
    // All were taken again for AMB-217: windows open over 1 °C.
    // Those of the attic were taken again for AMB-238: its windows on two storeys span 4.65 m, no longer 1.5 m.
    // DH and Cep were taken again when electric tanks stopped heating on a rounding difference.
    for (const [patch, bbio, dh, cep] of [
      [{ system: 'shutters' }, 72.43484234852075, 804.4896301896267, 161.75947250980542],
      [{ system: 'gas' }, 80.54788776524785, 1341.0989816711462, 112.66498335664653],
      [{ example: 'attic', system: 'electric' }, 80.2478447311282, 1526.8792578557411, 159.48862475190532]
    ]) {
      const values = await figuresOnly(readStudy(written(patch), true).current)
      for (const [key, was] of Object.entries({ bbio, dh, cep }))
        expect(values[key], JSON.stringify(patch) + key).toBeCloseTo(was, 9)
    }
  })

  const figuresOnly = async inputs => {
    const house = declare(inputs)
    return figuresOf(await simulate(compile(house, await openClimate(inputs, house)), {})).values
  }
  // Each package once, in one of the four shapes, unrounded, from the version in which it was one setting. All 64 pairs
  // and the shell were compared in the same way when the settings were separated. DH and Cep were taken again for AMB-088.
  // Those of the houses with a heating circuit were taken again for AMB-161, and every Bbio for AMB-036 and AMB-052,
  // with the Cep of the two cooled houses. The other figures stayed the same.
  // All were taken again for AMB-217: windows open over 1 °C.
  // The Cep of the two houses with panels was taken again for AMB-237: the inverter follows the entered peak power.
  // Those of the gable and the attic were taken again for AMB-238: their windows on two storeys span 4.65 m, no longer 1.5 m.
  // DH and Cep of the houses with an electric tank were taken again when it stopped heating on a rounding difference.
  // The Cep of the two cooled houses was taken again for AMB-077: their windows follow the season of the house.
  it.each([
    ['rectangle', 'typical', 72.43484234852075, 793.7103142541582, 59.33420586522806, 59.33420586522806],
    ['drawing', 'hygro', 80.64281645253527, 1011.4630179857726, 149.5898852625257, 149.5898852625257],
    ['pitched', 'electric', 81.52710243782064, 1008.2665419219908, 176.27730534311286, 176.27730534311286],
    ['attic', 'electric-pv', 73.3451916056398, 957.3357573185247, 152.59614188743606, 152.59614188743606],
    ['drawing', 'double-flow', 80.64281645253527, 1024.7247354367128, 158.7127014227076, 158.7127014227076],
    ['pitched', 'air-air', 81.52710243782064, 1021.0606630574175, 117.17502554446608, 117.17502554446608],
    ['attic', 'air-water', 73.3451916056398, 979.8381138390732, 104.9114797065181, 104.9114797065181],
    ['rectangle', 'variable-flow', 72.43484234852075, 826.2940815997168, 95.56682042571906, 95.56682042571906],
    ['pitched', 'floor-cooling', 82.02123253052358, 1023.4398737797367, 121.37090143520072, 121.37090143520072],
    ['attic', 'floor-cet', 73.81973575350847, 979.3197296289522, 94.69877431034723, 94.69877431034723],
    // Taken again for AMB-170: the last digits of the pressure make the thermostat of the tank start an hour later or earlier.
    ['rectangle', 'floor-pv', 72.43484234852075, 824.7982261242015, 82.05944307238846, 82.05944307238846],
    ['drawing', 'gas', 80.64281645253527, 1007.3485118772817, 120.80166188916219, 120.80166188916219],
    // Since 0.7.0 the boiler counts each hour at rest once (AMB-098).
    ['attic', 'combi', 73.3451916056398, 938.597389784793, 87.25107668467152, 87.25107668467152],
    ['rectangle', 'gas-water', 72.43484234852075, 789.0226402692624, 141.32285578810604, 141.32285578810604],
    ['drawing', 'logs', 80.64281645253527, 1007.3501448344914, 168.96411733349, 146.6474293041101],
    ['pitched', 'pellet', 81.52710243782064, 1008.285824761755, 154.6955763849581, 114.86371647148614]
  ])(
    'gives an old file of the house %s with the package %s the figures it had',
    { timeout: 60000 },
    async (example, system, ...was) => {
      const { current } = readStudy(
        written({ example, system, shutters: true, turn: example === 'drawing' ? 0 : 90 }),
        true
      )
      const values = await figuresOnly(current)
      // Another version of JavaScript changes the last bits, and the hours of a year add them up.
      for (const [i, key] of ['bbio', 'dh', 'cep', 'cepNr'].entries()) expect(values[key], key).toBeCloseTo(was[i], 5)
    }
  )

  // The figures of the attic with electric heating at 1.5 m, the height that the page took for it before AMB-238.
  it('keeps the figures of a saved declaration that gives its opening height', { timeout: 60000 }, async () => {
    const house = declare(readStudy(written({ example: 'attic', system: 'electric' }), true).current)
    house.openingStackHeight = { kind: 'GENERAL' }
    const inputs = { ...defaults, example: 'custom', json: JSON.stringify(house) },
      { current } = readStudy(snapshot(false, { inputs, fig: 'dh', near: 0 }), false),
      values = await figuresOnly(current)
    expect(declare(current).openingStackHeight).toEqual({ kind: 'GENERAL' })
    for (const [key, was] of Object.entries({
      bbio: 80.41416501733968,
      dh: 1589.0406052477406,
      cep: 159.45590855635143
    }))
      expect(values[key], key).toBeCloseTo(was, 5)
  })
})

describe('A change on trial', () => {
  it('counts a move of two per cent at most as about the same', () => {
    expect([direction(100, 102), direction(100, 97), direction(100, 103), direction(0, 0), direction(0, 5)]).toEqual([
      0, -1, 1, 0, 1
    ])
  })

  it('gives the house back with its earlier changes, or adds its own change to them', async () => {
    const saved = { ...state },
      draw = vi.stubGlobal(
        'Worker',
        class {
          postMessage() {}
          terminate() {}
        }
      )
    const first = { ...defaults },
      rules = 'closest',
      start = { inputs: first, files: {}, run: { inputs: first, files: {}, rules } },
      inputs = { ...defaults, inertia: 5 },
      run = { inputs, files: {}, rules }
    const begin = (bay = 16) => {
      Object.assign(state, {
        inputs,
        files: {},
        run,
        start,
        variants: undefined,
        variant: undefined,
        trial: undefined,
        busy: false,
        error: '',
        notice: '',
        near: 0
      })
      attempt('bay', { bay })
    }
    /** The year of the trial, as if the worker had answered. */
    const land = () => {
      state.run = { inputs: state.inputs, files: {}, rules }
      state.trial = { ...state.trial, stage: 'done' }
      state.busy = false
    }
    try {
      // A change counts from the moment it is made, also where its year is still on its way.
      begin()
      expect(state).toMatchObject({ start: { inputs, run }, trial: { stage: 'run' } })
      const kept = () => openHouses().find(house => house.id === state.house)
      expect(kept()).toMatchObject({ inputs: { ...inputs, bay: 16 }, start, variant: state.variant })
      giveBack()
      expect(state).toMatchObject({ inputs, run, start, trial: undefined })
      begin()
      land()
      expect(yearBefore()).toBe(run)
      expect(kept()).toMatchObject({ inputs: { ...inputs, bay: 16 }, start })
      giveBack()
      expect(state).toMatchObject({ inputs, run, start, trial: undefined })
      begin()
      land()
      keepTrial()
      expect(state.start).toBe(start)
      expect(state.inputs).toEqual({ ...inputs, bay: 16 })
      // Another choice of the same setting takes the place of the first, and starts from the same house.
      begin()
      land()
      attempt('bay', { bay: 6 })
      expect(state.trial).toMatchObject({ from: inputs, to: { bay: 6 } })
      expect(houseOf('bay').inputs).toEqual(inputs)
      land()
      // A trial of another setting keeps this one, and so does any other change of the house.
      attempt('wall', { wall: 0.15 })
      expect(state.trial).toMatchObject({
        setting: 'wall',
        from: { inertia: 5, bay: 6 },
        to: { inertia: 5, bay: 6, wall: 0.15 }
      })
      land()
      change({ filing: '' })
      change({ zone: 'H3' })
      expect(state).toMatchObject({
        start,
        trial: undefined,
        inputs: { inertia: 5, bay: 6, wall: 0.15, zone: 'H3' }
      })
      // The choice that the house has already ends the trial.
      begin()
      land()
      attempt('bay', { bay: inputs.bay })
      expect(state).toMatchObject({ inputs, start, trial: undefined })
      // There is no weather here: let the last request fail before the state is put back.
      await pause(20)
    } finally {
      Object.assign(state, saved)
      draw.unstubAllGlobals()
    }
  })
})

describe('Atelier: the example and the houses of the visitor', () => {
  const own = width => ({
    id: 1,
    origin: 'described',
    name: '',
    content: 'described',
    inputs: describedInputs({ width }),
    files: {}
  })
  const widthOfHouse = house => describedBy(house.inputs).answers.width
  it('gives the houses of an earlier version numbers of their own', () => {
    const example = { id: 0, origin: 'own', name: '', content: '', inputs: { ...defaults, wall: 0.15 }, files: {} },
      { houses, house } = renumbered([example, own(9), own(10), own(11)], 1),
      ids = houses.map(({ id }) => id)
    expect(ids[0]).toBe(0)
    expect(new Set(ids).size).toBe(4)
    // The first with the number on screen keeps the screen, the others were replaced by it.
    expect(widthOfHouse(houses.find(({ id }) => id === house))).toBe(9)
    expect(renumbered([example, own(9)], 0).house).toBe(0)
    // A declaration written over the example, as the page once allowed, is a house of the visitor.
    const written = renumbered([{ ...example, inputs: { ...defaults, example: 'custom', json: '{}' } }], 0)
    expect(written.houses).toMatchObject([{ id: 0, inputs: opened }, { origin: 'declaration' }])
    expect(written.house).toBe(written.houses[1].id)
  })
  it('opens each house beside the others, and the same one once', async () => {
    const saved = { ...state },
      stub = vi.stubGlobal(
        'Worker',
        class {
          postMessage() {}
          terminate() {}
        }
      )
    try {
      state.houses = [{ id: 0, origin: 'own', name: '', content: '', inputs: { ...opened }, files: {} }]
      Object.assign(state, { house: 0, inputs: { ...opened }, told: undefined })
      const open = width => {
          adopt({ ...own(width), id: undefined })
          // The year of the house is not awaited here.
          state.busy = false
        },
        widths = () => state.houses.filter(({ id }) => id).map(widthOfHouse)
      for (const width of [8, 9, 10, 9]) open(width)
      expect(widths().toSorted((a, b) => a - b)).toEqual([8, 9, 10])
      expect(widthOfHouse(state)).toBe(9)
      expect(
        state.houses
          .filter(({ id }) => id)
          .map(({ nth }) => nth)
          .toSorted()
      ).toEqual([1, 2, 3])
      const gone = state.house
      begin()
      removeHouse(gone)
      expect(state.house).toBe(0)
      undo()
      expect(state.house).toBe(gone)
      expect(state.removed).toEqual([])
      // Later it comes back from the end of the list, with the others where they are.
      removeHouse(gone)
      show(0)
      putBack(gone)
      expect([state.house, state.removed.length]).toEqual([gone, 0])
      // The example has no way off the list.
      removeHouse(0)
      expect(state.houses.some(({ id }) => !id)).toBe(true)
      // No house leaves the list by itself, however many there are.
      for (let width = 11; width < 14; width += 0.1) open(Number(width.toFixed(1)))
      expect(state.houses.length).toBeGreaterThan(30)
      expect(widths()).toContain(8)
      await pause(20)
    } finally {
      Object.assign(state, saved)
      stub.unstubAllGlobals()
    }
  })
})

describe('Atelier houses and weather', () => {
  it('declares the house at the reference station of each zone', () => {
    for (const zone of zones) {
      const site = declare({ ...defaults, zone }).site
      expect(site.climateZone).toBe(zone)
      expect(site).toMatchObject(siteOfZone(zone))
    }
  })

  it('puts the heatwave hours back into the typical year', () => {
    const year = 'h,te0 (C)\n0,1.0\n1,2.0\n2,3.0\n'
    expect(withHeatwave(year, 'h,te0 (C)\n1,9.5')).toBe('h,te0 (C)\n0,1.0\n1,9.5\n2,3.0\n')
    const sunny = withSun('h,te0 (C)\n0,1.0\n12,2.0', 47.4, 0.7).split('\n')
    expect(sunny[0]).toBe('h,te0 (C),Gamma (),Psi ()')
    expect(sunny[1].split(',')).toHaveLength(4)
  })

  it('moves the closed-shutter value with the glazing and undoes both together', () => {
    expect(closedBehind(defaults, 0.9)).toBe(0.8)
    for (const glass of [0.7, 0.9, 1.35, 1.8, 3])
      expect(closedBehind({ glass, protectedU: closedBehind(defaults, glass) }, defaults.glass)).toBe(
        defaults.protectedU
      )
    const dragged = { ...defaults }
    for (let glass = 1.2; glass > 0.89; glass -= 0.05)
      Object.assign(dragged, withGlass(dragged, Math.round(glass * 20) / 20))
    expect(dragged).toMatchObject({ glass: 0.9, protectedU: 0.8 })
    // The value of a closed shutter is no change to a house that has none.
    expect(changesBetween({ ...defaults, shutters: false }, { ...defaults, shutters: false, protectedU: 0.7 })).toEqual(
      []
    )
    expect(changesBetween(defaults, { ...defaults, shutters: false, protectedU: 0.7 }).map(item => item.key)).toEqual([
      'shutters'
    ])
    const [change, ...others] = changesBetween(defaults, dragged)
    expect(others).toEqual([])
    expect({ ...dragged, ...change.back }).toEqual(defaults)
    // A study saved before the two moved together goes back to exactly what it held.
    const saved = { ...defaults, glass: 0.9 }
    expect({ ...saved, ...changesBetween(defaults, saved)[0].back }).toEqual(defaults)
    expect(changesBetween(defaults, { ...dragged, protectedU: 0.7 }).map(item => item.key)).toEqual([
      'glass',
      'protectedU'
    ])
  })

  it('offers only houses the calculation accepts, and names each of them apart', () => {
    for (const example of ['rectangle', 'drawing', 'pitched', 'attic', 'shell'])
      for (const name of Object.keys(packages)) {
        const inputs = { ...defaults, example, ...packages[name] }
        for (const key of settingsOf(inputs)) {
          const list = choices(key, inputs)
            .filter(item => !item.blocked)
            .map(item => ({ ...inputs, ...item.patch }))
          for (const house of list) expect(() => declare(house)).not.toThrow()
          // Figures are kept under this name: two houses that share it would show each other's results.
          if (key !== 'example')
            expect(new Set(list.map(house => signature(house))).size).toBe(
              new Set(list.map(house => JSON.stringify([declare(house), house.future]))).size
            )
        }
      }
  })
})

describe('One choice changes one thing', () => {
  const types = ['rectangle', 'drawing', 'pitched', 'attic']
  const values = {
    heat: [
      'pump',
      'floor',
      'air',
      'air-living',
      'gas',
      'pellet',
      'logs',
      'panels',
      'ground',
      'ground-floor',
      'ground-cooled',
      'pump-default',
      'pump-reset',
      'floor-default'
    ],
    water: ['same', 'heat-pump', 'heat-pump-extract', 'tank', 'solar', 'gas', 'heat-pump-only'],
    vent: ['hygro', 'fixed', 'recovery'],
    cooling: [false, true],
    fans: ['none', 'both'],
    solar: [false, true]
  }
  const machines = Object.entries(values).reduce(
    (all, [key, list]) => all.flatMap(made => list.map(value => ({ ...made, [key]: value }))),
    [{}]
  )
  const accepted = inputs => {
    try {
      const house = declare(inputs)
      return !tryCompile(house, teachingClimate(siteOf(house))).issues?.length
    } catch {
      return false
    }
  }
  it.each([['rectangle', 76], ['rectangle', 100], ['rectangle', 120], ...types.slice(1).map(example => [example, 76])])(
    'says of every combination of equipment whether the library calculates it: %s of %i m²',
    { timeout: 120000 },
    (example, size) => {
      for (const machine of machines) {
        const inputs = { ...defaults, example, size, ...machine }
        // Panels on the roof are tried with what is calculated without them.
        if (machine.solar && refusal(inputs)) continue
        // So are the fans.
        if (machine.fans !== 'none' && refusal({ ...inputs, fans: 'none' })) continue
        expect(accepted(inputs), JSON.stringify(machine)).toBe(!refusal(inputs))
      }
    }
  )
  it('the library accepts the shutters and the shell too', () => {
    for (const example of [...types, 'shell'])
      for (const shutters of [true, false]) {
        const house = declare({ ...defaults, example, shutters })
        expect(accepted({ ...defaults, example, shutters })).toBe(true)
        expect(house.envelope.windowTypes.clear.pmType).toBe(shutters ? 'volet' : undefined)
        if (example === 'rectangle')
          expect(house.envelope.windowTypes.casement.pmType).toBe(shutters ? 'volet' : undefined)
      }
  })

  it('offers every part of the equipment, with the reason where it cannot be taken and with what follows it', () => {
    for (const machine of machines)
      for (const size of [76, 120]) {
        const inputs = { ...defaults, ...machine, size }
        if (refusal(inputs)) continue
        for (const key of equipmentKeys) {
          const list = offers(key, inputs)
          // Nothing is hidden, and nothing changes that was not said.
          expect(list).toHaveLength(offers(key, defaults).length)
          for (const { patch, blocked, follows } of list) {
            expect(Boolean(blocked)).toBe(Boolean(refusal({ ...inputs, ...patch })))
            expect(Boolean(follows)).toBe(Object.keys(patch).length > 1 && !blocked)
          }
        }
      }
    const at = (key, value, inputs) => offers(key, { ...defaults, ...inputs }).find(({ patch }) => patch[key] === value)
    expect(at('heat', 'air')).toMatchObject({
      patch: { heat: 'air', water: 'heat-pump' },
      follows: expect.stringContaining('chauffe-eau thermodynamique')
    })
    expect(at('water', 'gas').blocked).toBeTruthy()
    expect(at('heat', 'pellet', { cooling: true }).blocked).toContain('climatisation')
    expect(choices('heat', { ...defaults, heat: 'pump-default' }).find(item => item.now).own).toBe(true)
  })

  it('other equipment leaves the envelope alone, and another type of house leaves the equipment and the shutters alone', () => {
    for (const machine of Object.values(packages))
      for (const shutters of [true, false]) {
        const inputs = { ...defaults, ...machine, shutters }
        for (const item of choices('example', inputs))
          expect({ ...inputs, ...item.patch }).toEqual({ ...inputs, example: item.now ? 'rectangle' : item.id })
        const kinds = house => {
          const { installation, ventilation } = declare(house)
          return [installation.kind, ventilation.kind]
        }
        for (const example of types) expect(kinds({ ...inputs, example })).toEqual(kinds(inputs))
      }
    // The pipes in the slab are the one part of the envelope that comes with the equipment.
    const fabric = house => {
      const { slab, ...others } = declare(house).envelope
      return [others, slab.effectiveFloorResistance]
    }
    for (const example of types)
      for (const machine of Object.values(packages))
        expect(fabric({ ...defaults, example, ...machine })).toEqual(fabric({ ...defaults, example }))
  })

  it('gives another useful area the same shape and the same share of windows, and undoes it whole', () => {
    const large = { ...defaults, ...sizeOffer(120, defaults).patch },
      glass = house => declare(house).envelope.windows.reduce((sum, window) => sum + window.areaM2, 0)
    expect(large).toMatchObject({ size: 120, width: 12.5, bay: 13.5 })
    expect(declare(large).geometry.shabM2).toBe(120)
    expect(glass(large) / 120).toBeCloseTo(glass(defaults) / 76, 2)
    const [change, ...others] = changesBetween(defaults, large)
    expect(others).toEqual([])
    expect(change.detail).toContain('8,5 → 13,5 m²')
    expect({ ...large, ...change.back }).toEqual(defaults)
  })

  it('takes any useful area in whole square metres, and stops where the method does', () => {
    for (const size of [40, 83, 137, 200]) {
      const house = { ...defaults, ...sizeOffer(size, defaults).patch }
      expect(declare(house).geometry.shabM2).toBe(size)
      // The slab holds the useful area with the same share of walls as at 76 m².
      const { widthM, depthM } = declare(house).geometry
      expect((widthM * depthM) / size).toBeCloseTo(80 / 76, 6)
      const saved = snapshot(true, { inputs: house, fig: 'bbio', near: 0 })
      expect(readStudy(saved, true).current).toMatchObject({ size })
    }
    const split = { ...defaults, heat: 'air', water: 'tank' }
    expect(sizeOffer(100, split).blocked).toBeUndefined()
    expect(sizeOffer(101, split).blocked).toMatch(/100 m²/)
  })

  it('turns the rectangle by turning its windows, and says which way the large one looks', () => {
    const facing = turn =>
      declare({ ...defaults, turn }).envelope.windows.reduce((most, window) =>
        window.areaM2 > most.areaM2 ? window : most
      ).facade
    expect([0, 90, 180, 270].map(facing)).toEqual(['SOUTH', 'WEST', 'NORTH', 'EAST'])
    expect(
      [0, 90].map(turn => {
        const { widthM, depthM } = declare({ ...defaults, width: 16, turn }).geometry
        return [widthM, depthM]
      })
    ).toEqual([
      [16, 5],
      [5, 16]
    ])
    expect(wordsFor('turn', { ...defaults, turn: 90 })[0]).toBe('à l’ouest')
  })

  it('undoes a heating that brought another hot water, and what no longer goes with it', () => {
    const air = { ...defaults, heat: 'air', water: 'heat-pump' },
      [change, ...others] = changesBetween(defaults, air)
    expect(others).toEqual([])
    expect(change.detail).toContain('eau chaude')
    expect({ ...air, ...change.back }).toEqual(defaults)
    // From panels: gas water stays behind only as long as the panels do.
    const panels = { ...defaults, heat: 'panels', water: 'tank' },
      gas = { ...panels, water: 'gas' }
    for (const { back } of changesBetween(defaults, gas)) expect(refusal({ ...gas, ...back })).toBeUndefined()
  })

  it('a window too large for two storeys is made smaller, said with the change of house and given back with it', () => {
    const inputs = { ...defaults, bay: 13.5 },
      attic = { ...inputs, ...choices('example', inputs).find(item => item.id === 'attic').patch }
    expect(attic.bay).toBe(10)
    const [change, ...others] = changesBetween(inputs, attic)
    expect(others).toEqual([])
    expect(change.detail).toContain('13,5 → 10 m²')
    expect({ ...attic, ...change.back }).toEqual(inputs)
    // Undoing the house keeps what was changed beside it.
    const both = { ...defaults, example: 'drawing', heat: 'gas', bay: 6 }
    expect({ ...both, ...changesBetween(defaults, both).find(item => item.key === 'example').back }).toEqual({
      ...both,
      example: 'rectangle'
    })
  })

  it('offers the shutters with the windows, their closed value with them, and lists them', () => {
    expect(groups(defaults).find(([, keys]) => keys.includes('shutters'))[1]).toContain('open')
    expect(levers(defaults)).toContain('shutters')
    expect(exacts('shutters', defaults).map(([key]) => key)).toEqual(['protectedU'])
    expect(exacts('shutters', { ...defaults, shutters: false })).toEqual([])
    expect(exacts('glass', defaults).map(([key]) => key)).toEqual(['glass'])
    expect(wordsFor('shutters', defaults)).toEqual(['oui', 'Uw volet fermé = 1,06 W/(m²·K)'])
    expect(wordsFor('shutters', { ...defaults, shutters: false })[0]).toBe('non')
  })

  it('says what two storeys change in the heating before it is chosen', () => {
    for (const heat of ['air', 'floor', 'pellet', 'logs']) {
      const words = example => wordsFor('heat', { ...defaults, heat, example })[1]
      expect(words('attic').length, heat).toBeGreaterThan(words('drawing').length)
      expect(words('drawing'), heat).toBe(words('rectangle'))
    }
  })
})

// The page unpacks its weather from the document: the tests give it the same files.
async function openClimate(inputs, house) {
  const key = inputs.zone + '.' + inputs.future,
    name = inputs.zone + (inputs.future === 'now' ? '' : '.' + inputs.future)
  vi.stubGlobal('document', {
    getElementById: () => ({
      textContent: JSON.stringify({ [key]: packYears(name) })
    })
  })
  const years = await openYears(siteOfDeclaration(house).climateZone, inputs.future, 'closest')
  vi.unstubAllGlobals()
  return loadClimate({
    location: siteOf(house),
    ...(inputs.example === 'shell' ? { thBC: { ...years.thBC, bbioOnly: true } } : { thBC: years.thBC, thD: years.thD })
  })
}
async function yearOf(patch) {
  const inputs = { ...defaults, ...patch },
    house = declare(inputs),
    shell = inputs.example === 'shell'
  const { hours, ...report } = await simulate(compile(house, await openClimate(inputs, house)), {
    hours: 'all',
    heatBudget: true,
    heatBudgetDays: Array.from({ length: 8760 }, (_, hour) => legal(hour)[0])
  })
  return { inputs, house, report, curves: curvesOf(hours), shell, hours }
}
const total = list => list.reduce((acc, value) => acc + value, 0),
  everyMonth = Array.from({ length: 12 }, (_, i) => i)

describe('Atelier pictures add up to the figure beside them', () => {
  for (const [name, patch] of Object.entries({
    'the example house': {},
    'gas heating and hot water': { ...packages['gas-water'] },
    'solar panels': { ...packages['floor-pv'] },
    logs: { ...packages.logs },
    'active cooling at Marseille, +4 °C': { ...packages['floor-cooling'], zone: 'H3', future: '4c' },
    'an attic house': { example: 'attic', ...packages.electric },
    'an attic house with a heat pump': { example: 'attic' },
    'a gable with a split on each floor': { example: 'pitched', ...packages['air-air'], shutters: false },
    'one unit in the living room and electric heaters': { heat: 'air-living', water: 'tank' },
    'the same on two floors at Trappes': { example: 'pitched', zone: 'H1a', heat: 'air-living', water: 'heat-pump' },
    'a solar water heater': { heat: 'panels', water: 'solar' },
    'a solar water heater and solar panels at Marseille': { zone: 'H3', heat: 'panels', water: 'solar', solar: true },
    'a water heater on extracted air beside a heat pump': { heat: 'pump', water: 'heat-pump-extract' },
    'a heat pump on the ground': { heat: 'ground' },
    'a floor cooled by the ground, on two floors': { example: 'pitched', heat: 'ground-cooled', vent: 'fixed' },
    'an L-shaped house with a combi boiler': { example: 'drawing', ...packages.combi },
    'a gable on a heating slab': { example: 'pitched', ...packages['floor-pv'] },
    'a shell': { example: 'shell' }
  }))
    it(name, { timeout: 60000 }, async () => {
      const run = await yearOf(patch),
        { values } = figuresOf(run.report)
      const flows = Object.values(balance(run, everyMonth))
      expect(Math.abs(total(flows))).toBeLessThan(1e-3 * total(flows.map(Math.abs)))
      expect(total(partsOf(run, 'bbio').map(([size]) => size))).toBeCloseTo(values.bbio, 6)
      expect(total(byMonth(reading('bbio', '', run)))).toBeCloseTo(
        balance(run, everyMonth).heating - balance(run, everyMonth).cooling,
        0
      )
      if (run.shell) return expect([values.dh, values.cep]).toEqual([undefined, undefined])
      expect(total(byMonth(reading('dh', '', run)))).toBeCloseTo(values.dh, 1)
      expect(total(partsOf(run, 'dh').map(([size]) => size))).toBeCloseTo(values.dh, 6)
      expect(total(partsOf(run, 'cep').map(([size]) => size))).toBeCloseTo(values.cep, 1)
      const f = annual(run)
      // The months of Cep are the year: what is bought, given to the rooms and made by the panels. What the air gives is a
      // difference: with a pump that loses in one month and gains in another, only the balance of the two adds up.
      const parts = everyMonth.map(month => flowsOf(run, [month])),
        near = value => expect.closeTo(value / 1000, 0)
      for (const read of [
        flows => flows.bought,
        flows => flows.air + flows.ground - flows.spent,
        flows => flows.given,
        flows => flows.used.water,
        flows => flows.pv?.produced ?? 0
      ])
        expect(total(parts.map(read)) / 1000).toEqual(near(read(f)))
      expect(flowsOf(run, everyMonth).bought / 1000).toEqual(near(f.bought))
      expect(total(byMonth(reading('cep', '', run)))).toBeCloseTo(f.bought / 1000, 3)
      expect(f.bought / 1000).toBeCloseTo(run.report.finalEnergy.value, 3)
      // What comes in is what is used, made or lost: energy bought and produced, plus heat taken from the air or the ground.
      expect(f.sources.grid + f.sources.sun + f.sources.gas + f.sources.wood).toBeCloseTo(
        total(Object.values(f.used)),
        3
      )
      expect(f.air + f.ground + f.fumes + f.sunHeat + f.used.heating + f.used.water).toBeCloseTo(
        f.given + f.water + f.spent,
        3
      )
      expect(f.given + f.water - f.pipes - f.tank).toBeLessThanOrEqual(f.useful + f.drawn + 1)
    })

  for (const [name, patch] of Object.entries({
    'the example house': {},
    pellets: { ...packages.pellet },
    gas: { ...packages['gas-water'] },
    'solar panels': { ...packages['floor-pv'] },
    'active cooling at Marseille, +4 °C': { ...packages['floor-cooling'], zone: 'H3', future: '4c' },
    'an L-shaped house': { example: 'drawing', ...packages.electric },
    'a pitched house': { example: 'pitched', ...packages.electric },
    'pellets on two floors': { example: 'attic', ...packages.pellet },
    'logs on two floors, without shutters': { example: 'pitched', ...packages.logs, shutters: false },
    'a shell with a filing': { example: 'shell', filing: '2026-07-01' }
  }))
    it('the accounts under it add up too: ' + name, { timeout: 60000 }, async () => {
      const run = await yearOf(patch),
        { report } = run,
        { values, limits } = figuresOf(report),
        { need } = run.curves
      const points = bbioAccount(run)
      expect(points.total).toBeCloseTo(values.bbio, 9)
      expect(bbioAccount(run, { months: everyMonth }).total).toBeCloseTo(values.bbio, 6)
      expect(bbioAccount(run, { from: 0, to: 8760 }).total).toBeCloseTo(values.bbio, 2)
      // Every month of the heat balance comes to zero, under the names of the picture.
      for (const month of everyMonth)
        expect(Math.abs(total(tally(report.heatBudget, [month]).map(path => path.value)))).toBeLessThan(0.01)
      expect(tally(report.heatBudget, everyMonth).every(path => pathNames(false)[path.id])).toBe(true)
      expect(
        report.heatBudget.lines.map(line => lineName(line) ?? '').filter(text => /undefined|bay-loss|gain-/.test(text))
      ).toEqual([])
      // Two lines are no path of heat: the residual, and the electricity of the lighting, whose heat is in the internal gains.
      const followed = new Set(tally(report.heatBudget, everyMonth).flatMap(path => path.lines))
      expect(new Set(report.heatBudget.lines.filter(line => !followed.has(line)).map(line => line.component))).toEqual(
        new Set(['balance-residual', 'lighting'])
      )
      // Each of the three temperatures closes its own balance, at every kind of hour.
      for (let hour = 7; hour < 8760; hour += 97) {
        const { rows: flows, sums } = nodeAccount(run, hour),
          size = Math.max(...Object.values(flows).flat().map(Math.abs))
        for (const sum of sums) expect(Math.abs(sum)).toBeLessThan(Math.max(0.5, 1e-3 * size))
      }
      // The need of an hour is the gap of temperature it is written from.
      for (let hour = 0; hour < 8760; hour++) {
        if (need.heating[hour] > 0) expect(need.alone[hour]).toBeLessThan(need.heatTo[hour])
        if (need.cooling[hour] > 0) expect(need.alone[hour]).toBeGreaterThan(need.coolTo[hour])
      }
      // Any days: what is drawn, what is accounted for and what the hours hold are one number, and the two parts of a year add up.
      const cut = [
          { first: 62, last: 299 },
          { first: 300, last: 61 }
        ],
        five = { first: 98, last: 102 }
      for (const days of [...cut, five]) {
        const flows = Object.fromEntries(tally(report.heatBudget, days).map(path => [path.id, path.value])),
          kwh = id => bbioAccount(run, rowsIn(days)).rows.find(row => row.id === id).kwh
        const inside = new Set(daysIn(days)),
          hourly = curve => total(Array.from(curve).filter((_, hour) => inside.has(legal(hour)[0]))) / 1000
        expect(flows.heating).toBeCloseTo(hourly(need.heating), 2)
        expect(-flows.cooling).toBeCloseTo(hourly(need.cooling), 2)
        expect([kwh('heating'), kwh('cooling')]).toEqual([
          expect.closeTo(flows.heating, 2),
          expect.closeTo(-flows.cooling, 2)
        ])
        expect(Math.abs(total(Object.values(flows)))).toBeLessThan(0.01)
        if (run.shell) continue
        const energy = flowsOf(run, days)
        expect(energy.bought / 1000).toBeCloseTo(cepAccount(run, rowsIn(days)).kwh, 3)
        expect(energy.bought / 1000).toBeCloseTo(hourly(run.curves.energy.bought), 1)
      }
      const whole = tally(report.heatBudget, everyMonth),
        [one, other] = cut.map(days => tally(report.heatBudget, days))
      whole.forEach(({ value }, i) => expect(one[i].value + other[i].value).toBeCloseTo(value, 6))
      expect(total(cut.map(days => bbioAccount(run, rowsIn(days)).total))).toBeCloseTo(values.bbio, 2)
      if (!run.shell) {
        expect(total(cut.map(days => dhAccount(run, daysIn(days)).total))).toBeCloseTo(values.dh, 1)
        expect(dhAccount(run, daysIn(cut[0]), true).total).toBeCloseTo(dhAccount(run, daysIn(cut[0])).total, 3)
      }
      const ceilings = run.shell ? ['bbio'] : ['bbio', 'cep', 'cepNr']
      for (const key of ceilings) {
        const { base, parts, value } = ceilingOf(report, key)
        expect(base * (1 + total(parts.map(part => part.share)))).toBeCloseTo(value, 9)
        expect(value).toBeCloseTo(limits[key], 6)
      }
      if (run.shell) return
      const bought = cepAccount(run),
        hourly = cepAccount(run, { from: 0, to: 8760 }),
        allowance = bought.rows.find(row => row.id === 'allowance')
      expect([bought.total, bought.nr]).toEqual([expect.closeTo(values.cep, 6), expect.closeTo(values.cepNr, 6)])
      // The kWh of the first column are bought, the allowance is not.
      expect(bought.kwh).toBeCloseTo(report.finalEnergy.value, 3)
      expect(hourly.kwh).toBeCloseTo(bought.kwh, 0)
      expect(total(everyMonth.map(month => cepAccount(run, { months: [month] }).total))).toBeCloseTo(hourly.total, 3)
      expect(hourly.total + (allowance?.points ?? 0)).toBeCloseTo(values.cep, 1)
      expect(bought.apart).toBe(['pellet', 'logs'].includes(patch.heat))
      // The shutters of the model on screen are as far down as those of the calculation.
      for (const { shut } of [run.curves.need, run.curves.summer]) {
        expect(shut.every(share => share >= 0 && share <= 1)).toBe(true)
        expect(shut.some(share => share > 0)).toBe(Boolean(run.inputs.shutters))
      }
      const hot = dhAccount(run)
      expect(total(hot.rows.map(row => row.degreeHours))).toBeCloseTo(values.dh, 1)
      expect(hot.hours).toBe(run.curves.summer.excess.filter(value => value > 0).length)
      expect(
        total(
          dhAccount(
            run,
            Array.from({ length: 365 }, (_, day) => day)
          ).rows.map(row => row.degreeHours)
        )
      ).toBeCloseTo(values.dh, 1)
    })

  const words = act => {
    try {
      return ['fr', 'en'].map(code => {
        vi.stubGlobal('document', { documentElement: {} })
        setLanguage(code)
        return act()
      })
    } finally {
      setLanguage('fr')
      vi.unstubAllGlobals()
    }
  }
  const figs = ['bbio', 'dh', 'cep']
  /** What the answer says of a change on each figure, in both languages: numbers, and steps that add up to the difference. */
  const explained = (key, a, b, name) => {
    for (const fig of a.shell || b.shell ? ['bbio'] : figs) {
      for (const { words: text } of words(() => causeOf(key, a, b, fig))) {
        expect(text.length, name + fig).toBeGreaterThan(20)
        expect(text, name + fig).not.toMatch(/undefined|NaN|Infinity/)
      }
      const size = run => total(partsFor(run, fig).map(([, value]) => value))
      expect(size(b) - size(a), name + fig).toBeCloseTo(b.report[fig].value - a.report[fig].value, 0)
    }
  }
  // Homes far from the example, so that a lesson is not written for one house only.
  const homes = {
    'the example house': {},
    'a heavy house in Marseille': { zone: 'H3', inertia: 5, bay: 6 },
    'an attic house without shutters': { example: 'attic', shutters: false }
  }
  const steps = own => ({
    bay: { bay: own.example === 'attic' ? 10 : 16 },
    wall: { wall: 0.1 },
    roof: { roof: 0.3 },
    glass: { glass: 0.9, protectedU: 0.8 },
    q4: { q4: 0.3 },
    inertia: { inertia: own.inertia === 5 ? 3 : 5 },
    shutters: { shutters: !own.shutters },
    open: { open: 0.1, side: 0.1 },
    future: { future: '27c' },
    heat: { heat: 'panels', water: 'tank' }
  })
  for (const [name, patch] of Object.entries(homes))
    for (const keys of [
      ['bay', 'wall', 'roof', 'glass', 'q4'],
      ['inertia', 'shutters', 'open', 'future', 'heat']
    ])
      it(`${name}: what a change of ${keys.join(', ')} teaches is true of it`, { timeout: 120000 }, async () => {
        const own = { ...defaults, ...patch },
          a = await yearOf(own)
        for (const key of keys) {
          const b = await yearOf({ ...own, ...steps(own)[key] })
          const lesson = lessons().find(item => item.key === key && item.holds(a, b))
          expect(lesson?.key, key).toBe(key)
          for (const text of words(() => lessonFor(key, lesson.fig, a, b).why(a, b))) {
            expect(text).toMatch(/\d/)
            expect(text).not.toMatch(/undefined|NaN/)
          }
          explained(key, a, b, key + ' ')
          explained(key, b, a, key + ' back ')
        }
      })

  // The answer has to stand in whatever house the visitor has, and not only in the example.
  // Heat recovery is compared with extraction at a fixed rate: beside extraction that follows humidity it can heat more.
  for (const [name, own] of Object.entries({
    'the example house': {},
    'an L-shaped house with panels in Nancy': { example: 'drawing', zone: 'H1b', heat: 'panels', water: 'tank' },
    'a gable with panels in Marseille, without shutters': {
      example: 'pitched',
      zone: 'H3',
      shutters: false,
      heat: 'panels',
      water: 'tank'
    }
  }))
    it('what a change of equipment teaches is true of ' + name, { timeout: 120000 }, async () => {
      const inputs = { ...defaults, vent: 'fixed', ...own },
        a = await yearOf(inputs)
      for (const [id, patch] of Object.entries({
        recovery: { vent: 'recovery' },
        active: { cooling: true },
        pv: { solar: true },
        wood: own.heat ? { heat: 'pellet' } : { heat: 'pellet', water: 'tank' }
      })) {
        const { key, holds } = lessons().find(item => item.id === id),
          b = await yearOf({ ...inputs, ...patch })
        expect(holds(a, b), id).toBe(true)
        explained(key, a, b, id + ' ')
        explained(key, b, a, id + ' back ')
      }
    })

  it(
    'the same window raises Bbio in one house and lowers it in another, and the lesson says which',
    { timeout: 60000 },
    async () => {
      const said = []
      // The second house is very heavy and stands where summers are cooler.
      for (const own of [{}, { inertia: 5, zone: 'H1a' }]) {
        const from = { ...defaults, ...own },
          a = await yearOf(from),
          b = await yearOf({ ...from, bay: 16 })
        said.push([
          direction(a.report.bbio.value, b.report.bbio.value),
          lessonFor('bay', 'bbio', a, b).why(a, b).includes('le froid en plus l’emporte')
        ])
      }
      expect(said).toEqual([
        [1, true],
        [-1, false]
      ])
    }
  )

  it(
    'names no winner between heating and cooling where light turns Bbio the other way',
    { timeout: 60000 },
    async () => {
      const from = { ...defaults, inertia: 5, zone: 'H1b' },
        a = await yearOf(from),
        b = await yearOf({ ...from, bay: 14 }),
        { heatingNeeds, coolingNeeds } = b.report.bbio.detail.components,
        before = a.report.bbio.detail.components
      // The two needs together rise, and Bbio falls.
      expect(heatingNeeds + coolingNeeds).toBeGreaterThan(before.heatingNeeds + before.coolingNeeds)
      expect(b.report.bbio.value).toBeLessThan(a.report.bbio.value)
      for (const [one, other] of [
        [a, b],
        [b, a]
      ]) {
        const [text] = words(() => lessonFor('bay', 'bbio', one, other).why(one, other))
        expect(text).toContain('se compensent presque')
        expect(text).not.toContain('l’emporte')
      }
    }
  )

  it('an answer does not leave a surprise or a contradiction unexplained', { timeout: 120000 }, async () => {
    // The 8,760 records of a year are large: only its curves and its report are kept.
    const lean = async patch => ({ ...(await yearOf(patch)), hours: undefined }),
      a = await lean({})
    const said = async (key, fig, patch) => {
      const b = await lean(patch)
      return { b, id: lessonFor(key, fig, a, b)?.id, text: words(() => causeOf(key, a, b, fig).words)[0] }
    }
    // Bbio rises and Cep falls, because the cooling needed is not bought.
    const wide = await said('bay', 'cep', { bay: 16 })
    expect([
      wide.id,
      wide.b.report.bbio.value > a.report.bbio.value,
      wide.b.report.cep.value < a.report.cep.value
    ]).toEqual(['apart', true, true])
    // Heat recovery saves no heating beside a smaller flow, and its fans take more.
    const recovery = await said('vent', 'cep', { vent: 'recovery' })
    expect(recovery.id).toBe('unrecovered')
    expect(recovery.b.report.cep.value).toBeGreaterThan(a.report.cep.value)
    // A heavy house saves mostly cooling.
    const heavy = await said('inertia', 'bbio', { inertia: 5 })
    expect(heavy.id).toBe('mass')
    expect(heavy.text).toContain('surtout le froid qui baisse')
    // More is bought and Cep falls: both sides of the sum are given, and they add up to it.
    const open = await said('open', 'cep', { open: 80, side: 80 }),
      [bought, allowance] = [...open.text.matchAll(/\s:\s([+−][\d,]+)/g)].map(([, x]) =>
        Number(x.replace('−', '-').replace(',', '.'))
      )
    expect(bought).toBeGreaterThan(0)
    expect(open.text).toContain('le forfait l’emporte')
    expect(Math.abs(bought + allowance - (open.b.report.cep.value - a.report.cep.value))).toBeLessThan(0.11)
    // Two amounts never read the same, and more sun is not given beside a lower DH.
    const [, now, before] = (await said('width', 'bbio', { width: 7 })).text.match(
      /([\d,]+)\skWh\*\* au lieu de ([\d,]+)/
    )
    expect(now).not.toBe(before)
    expect((await said('glass', 'dh', { glass: 1.8, protectedU: 1.44 })).text).not.toContain('le soleil apporte')
    // A link to layers of the year leads to ones that the figure has. The figure itself has no name.
    for (const { fig, look } of lessons())
      for (const layer of look?.[1].layers?.filter(Boolean) ?? [])
        expect(words(() => layersOf(look[1].fig ?? fig, a).map(([key]) => key))[0]).toContain(layer)
    // Cep is counted by the square metre.
    expect((await said('size', 'cep', { size: 120 })).text).toMatch(/par\sm²/)
  })

  it('the reason begins with the change and names what moved the figure', { timeout: 120000 }, async () => {
    const lean = async patch => ({ ...(await yearOf(patch)), hours: undefined }),
      a = await lean({}),
      told = (key, fig, b) => words(() => wayTo(key, a, b, fig))[0]
    const comma = value => value.toFixed(1).replace('.', ',')
    const wide = await lean({ bay: 16 }),
      bbio = told('bay', 'bbio', wide)
    expect(bbio.change).toBe('Avec une baie plus grande')
    expect(bbio.then).toMatch(/^il entre plus de soleil\s: .*le froid en plus l’emporte\.$/)
    // The steps go from the first quantity to the figure itself, and leave out what did not move.
    expect(bbio.steps[0].name).toBe('soleil d’hiver')
    expect(bbio.steps.at(-1)).toMatchObject({
      name: 'Bbio',
      from: comma(a.report.bbio.value),
      to: comma(wide.report.bbio.value)
    })
    for (const { from, to } of bbio.steps) expect(from).not.toBe(to)
    expect(told('bay', 'cep', wide).then).toContain('personne ne l’achète')
    // The larger part comes first: a heavy house saves more on the allowance than on what is bought.
    expect(told('inertia', 'cep', await lean({ inertia: 5 })).then).toMatch(/^le forfait d’été baisse avec le DH, et /)
    // In Trappes the allowance falls while DH rises: the sentence does not tie the two.
    const trappes = await lean({ zone: 'H1a' })
    expect(trappes.report.dh.value).toBeGreaterThan(a.report.dh.value)
    expect(told('zone', 'cep', trappes).then).toContain('le forfait d’été baisse. ')
    // A figure that stays has no reason to give.
    expect(told('vent', 'bbio', await lean({ vent: 'recovery' }))).toBeUndefined()
  })

  it('a figure calculated alone is the figure of the whole year', { timeout: 60000 }, async () => {
    for (const patch of [{}, { heat: 'pellet', water: 'tank', example: 'attic' }]) {
      const inputs = { ...defaults, ...patch },
        { report } = await yearOf(inputs),
        house = declare(inputs),
        study = compile(house, await openClimate(inputs, house))
      for (const fig of figs) {
        const alone = figuresOf(await simulate(study, { indicators: indicators[fig] })),
          whole = figuresOf(report)
        expect(alone.values[fig], fig).toBe(whole.values[fig])
        expect(tightest(alone, fig), fig).toEqual(tightest(whole, fig))
      }
    }
  })
})

describe('What the pictures say of an hour', () => {
  it(
    'names the hours too hot in which the method counts no cooling, from what it recorded',
    { timeout: 60000 },
    async () => {
      const {
        hours,
        curves: { need, summer }
      } = await yearOf({})
      let found = 0
      for (const {
        hour,
        groups: [group]
      } of hours.bbio) {
        const asked = group.coolingBeforeSeasonW > 0 && !group.coolingAuthorized
        expect(tooHot(need, hour), 'hour ' + hour).toBe(asked)
        if (!asked) continue
        found++
        expect([need.cooling[hour], need.opening[hour]]).toEqual([0, 0])
        expect(need.held[hour]).toBeCloseTo(need.alone[hour], 3)
      }
      expect(found).toBeGreaterThan(100)
      // The windows do open in the season, so a closed one says something.
      expect(Math.max(...need.opening)).toBeGreaterThan(1)
      // What is taken off the felt temperature is its distance to the mean of air and walls.
      const heated = summer.drift.findIndex(value => value > 1)
      expect((summer.air[heated] + summer.walls[heated]) / 2 - summer.felt[heated]).toBeCloseTo(summer.drift[heated], 3)
    }
  )

  it(
    'fills a day of DH with the largest excess that counts, not with the hottest hour',
    { timeout: 60000 },
    async () => {
      const run = await yearOf({ zone: 'H3', bay: 12, inertia: 1 }),
        { excess, felt, limit } = run.curves.summer
      let apart = 0
      for (let day = 0; day < 365; day++) {
        const rows = Array.from({ length: 24 }, (_, clock) => rowOf(day, clock)),
          most = Math.max(...rows.map(r => excess[r])),
          hour = hottest(run, day)
        if (!most) continue
        expect(felt[hour] - limit[hour]).toBeCloseTo(most, 3)
        if (Math.max(...rows.map(r => felt[r])) - felt[hour] > 0.5) apart++
      }
      expect(apart).toBeGreaterThan(5)
    }
  )

  it('keeps what the cooling could not supply apart from the heating', { timeout: 60000 }, async () => {
    const {
      hours,
      curves: { energy }
    } = await yearOf({ ...packages['air-air'], zone: 'H3', future: '27c' })
    const late = hours.energy.filter(row => row.services.cooling.remainingWh > 50)
    expect(late.length).toBeGreaterThan(10)
    for (const { hour, services } of late)
      expect([energy.coldOwed[hour], energy.owed[hour]]).toEqual([
        expect.closeTo(services.cooling.remainingWh, 2),
        expect.closeTo(services.heating.remainingWh, 2)
      ])
  })

  it('gives every hour of the year one cell, the last one included', () => {
    const rows = Array.from({ length: 365 }, (_, day) =>
      Array.from({ length: 24 }, (_, clock) => rowOf(day, clock))
    ).flat()
    expect(rows[0]).toBe(8759)
    // The clock change of spring leaves out an hour that nobody lives, and shows the one beside it twice.
    expect(new Set(rows).size).toBeGreaterThanOrEqual(8759)
    for (const day of [0, 1, 200, 364]) expect(legal((startOf(day) + 8760) % 8760)).toEqual([day, 0])
    const ones = new Float32Array(8760)
    ones[8759] = 5
    expect(sum(ones, startOf(0), startOf(0) + 72)).toBe(5)
  })
})

describe('Waiting for a year', () => {
  /** Workers that answer when they are told to. */
  function engine() {
    const made = [],
      weather = JSON.stringify({ 'H2b.now': packYears('H2b') })
    vi.stubGlobal('document', {
      documentElement: {},
      getElementById: id => ({ textContent: id === 'open-weather' ? weather : '""' })
    })
    vi.stubGlobal(
      'Worker',
      class {
        orders = []
        stopped = false
        constructor() {
          made.push(this)
        }
        postMessage(order) {
          this.orders.push(order)
        }
        terminate() {
          this.stopped = true
        }
      }
    )
    return made
  }
  const device = (patch = {}, small = false) => {
    vi.stubGlobal('matchMedia', query => ({ matches: small && /width/.test(query) }))
    vi.stubGlobal('navigator', { hardwareConcurrency: 4, ...patch })
  }
  const houses = [0.31, 0.32, 0.33, 0.34, 0.35].map(wall => ({ ...defaults, wall })),
    request = async ({ wall }) => ({ house: wall, weather: {} })
  const figures = bbio => ({ values: { bbio }, limits: {}, over: {} }),
    told = worker => worker.onmessage({ data: { type: 'probe', figures: figures(worker.orders.at(-1).house) } })

  const probes = (list, fig) => list.map(inputs => ({ inputs, files: {}, fig })),
    means = (changed = () => {}, busy = () => false) => ({ request, changed, busy })
  const waits = async (made, act) => {
    act()
    await pause(5)
    return made.map(worker => worker.orders.map(order => order.house))
  }

  it('calculates the most wanted first with two workers, and each figure goes to its own house whatever comes first', async () => {
    const made = engine()
    device()
    try {
      expect(await waits(made, () => want(probes(houses, 'bbio'), means()))).toEqual([[0.31], [0.32]])
      expect(made[0].orders[0].fig).toBe('bbio')
      expect(await waits(made, () => told(made[1]))).toEqual([[0.31], [0.32, 0.33]])
      // One house fails: it leaves a gap and the others go on.
      made[1].onmessage({ data: { type: 'error', message: 'no' } })
      await pause(5)
      await waits(made, () => told(made[0]))
      await waits(made, () => told(made[1]))
      await waits(made, () => told(made[0]))
      expect(houses.map(house => figuresFor(house, {}, 'bbio')?.values.bbio)).toEqual([
        0.31,
        0.32,
        undefined,
        0.34,
        0.35
      ])
      // Bbio alone does not make a year known, nor does it answer for another figure.
      expect(figuresFor(houses[0], {})).toBeUndefined()
      expect(figuresFor(houses[0], {}, 'dh')).toBeUndefined()
      // The workers stay for the next list, and what is known is not calculated again.
      expect(await waits(made, () => want(probes(houses, 'bbio'), means()))).toEqual(
        [
          [0.31, 0.34, 0.35],
          [0.32, 0.33]
        ].map(list => expect.arrayContaining(list.slice(0, 1)))
      )
      expect(made).toHaveLength(2)
      expect(made.flatMap(worker => worker.orders)).toHaveLength(5)
    } finally {
      dismiss()
      vi.unstubAllGlobals()
    }
  })

  it('starts no worker before the whole page has come, because its code is in the last part', async () => {
    const made = engine()
    device()
    let come
    Object.assign(globalThis.document, { readyState: 'loading', addEventListener: (_, act) => (come = act) })
    try {
      const early = houses.map(house => ({ ...house, wall: house.wall + 0.4 }))
      expect(await waits(made, () => want(probes(early, 'bbio'), means()))).toEqual([])
      globalThis.document.readyState = 'interactive'
      expect(await waits(made, come)).toEqual([[early[0].wall], [early[1].wall]])
    } finally {
      dismiss()
      vi.unstubAllGlobals()
    }
  })

  it('a new list takes the place of the old one and loses nothing that is under way; the year on screen comes first', async () => {
    const made = engine()
    device()
    const others = houses.map(house => ({ ...house, wall: house.wall + 0.1 })),
      news = houses.map(house => ({ ...house, wall: house.wall + 0.2 }))
    let busy = false
    try {
      await waits(made, () =>
        want(
          probes(others, 'bbio'),
          means(undefined, () => busy)
        )
      )
      await waits(made, () =>
        want(
          probes(news, 'bbio'),
          means(undefined, () => busy)
        )
      )
      expect(await waits(made, () => told(made[0]))).toEqual([[others[0].wall, news[0].wall], [others[1].wall]])
      expect(figuresFor(others[0], {}, 'bbio')).toBeDefined()
      busy = true
      expect(await waits(made, () => told(made[1]))).toEqual([[others[0].wall, news[0].wall], [others[1].wall]])
      expect(made.some(worker => worker.stopped)).toBe(false)
      dismiss()
      expect(made.every(worker => worker.stopped)).toBe(true)
    } finally {
      dismiss()
      vi.unstubAllGlobals()
    }
  })

  it('keeps to one worker on a phone, and where memory or processors are few', async () => {
    try {
      for (const [patch, small] of [[{}, true], [{ deviceMemory: 4 }], [{ hardwareConcurrency: 2 }]]) {
        const made = engine()
        device(patch, small)
        await waits(made, () => want(probes(houses.map(house => ({ ...house, roof: 0.3 }))), means()))
        expect(made).toHaveLength(1)
        dismiss()
      }
    } finally {
      dismiss()
      vi.unstubAllGlobals()
    }
  })

  it('keeps twenty years, ten on a phone, and lets go of the one not looked at for the longest', () => {
    const year = wall => ({ inputs: { ...defaults, wall }, files: {}, report: {}, curves: {} }),
      kept = walls => walls.filter(wall => recall({ ...defaults, wall }))
    try {
      for (const [small, most, from] of [
        [false, 20, 1],
        [true, 10, 2]
      ]) {
        device({ hardwareConcurrency: 8 }, small)
        const walls = Array.from({ length: most }, (_, i) => from + i / 100)
        walls.forEach(wall => recognize(year(wall)))
        // The oldest is looked at again, so the next to go is the second.
        expect(recall({ ...defaults, wall: walls[0] })).toBeDefined()
        recognize(year(from + 0.5))
        expect(kept(walls)).toEqual(walls.filter((_, i) => i !== 1))
      }
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('knows Bbio, then DH, while the year is on its way, for that house alone', async () => {
    const made = engine(),
      house = { ...defaults, ...packages.electric, wall: 0.27 },
      told = []
    listen({ progress() {}, early: () => told.push('early'), failed() {}, missing() {}, day() {}, ready() {} })
    try {
      await compute(house, {}, () => told.push('year'))
      const [{ run }] = made[0].orders,
        tell = (values, of = run) =>
          made[0].onmessage({ data: { type: 'early', run: of, figures: { values, limits: {}, over: {} } } })
      // What an earlier order still sends is not that of this house.
      tell({ bbio: 1 }, run - 1)
      expect(figuresFor(house, {}, 'bbio')).toBeUndefined()
      tell({ bbio: 60 })
      expect(figuresFor(house, {}, 'bbio').values.bbio).toBe(60)
      expect(figuresFor(house, {}, 'dh')).toBeUndefined()
      tell({ dh: 400 })
      expect(figuresFor(house, {}, 'dh').values).toEqual({ bbio: 60, dh: 400 })
      expect(figuresFor(house, {}, 'cep')).toBeUndefined()
      expect(figuresFor(house, {})).toBeUndefined()
      expect(told).toEqual(['early', 'early'])
    } finally {
      halt()
      vi.unstubAllGlobals()
    }
  })

  it('does not start a year again when it is asked for while on its way', async () => {
    const made = engine(),
      got = []
    device()
    listen({ progress() {}, failed: message => got.push(message), missing() {}, day() {}, ready() {} })
    try {
      const first = compute({ ...defaults, ...packages.electric }, {}, () => got.push('first'))
      compute({ ...defaults, ...packages.electric }, {}, () => got.push('early'))
      await first
      compute({ ...defaults, ...packages.electric }, {}, () => got.push('last'), [0, 2])
      expect(made).toHaveLength(1)
      expect(made[0].orders).toHaveLength(1)
      made[0].onmessage({
        data: {
          type: 'result',
          run: made[0].orders[0].run,
          shell: false,
          report: { limits: { maxima: {} } },
          curves: {}
        }
      })
      expect(got).toEqual(['last'])
      // Another house takes its place at once.
      await compute({ ...defaults, ...packages.electric, wall: 0.3 }, {}, () => {})
      await compute({ ...defaults, ...packages.electric, wall: 0.31 }, {}, () => {})
      expect(made).toHaveLength(2)
      expect(made[0].stopped).toBe(true)
    } finally {
      halt()
      vi.unstubAllGlobals()
    }
  })
})

describe('Atelier palette', () => {
  it('gives heating one colour in the needs and in the purchases, and too much heat another', () => {
    expect(palette['use-heating']).toBe(palette.heating)
    expect(palette.excess).not.toBe(palette.heating)
  })
  it('can be read by day and in the evening, and a drawing takes the colours of the look on screen', () => {
    const light = colour =>
        [1, 3, 5]
          .map(i => parseInt(colour.slice(i, i + 2), 16) / 255)
          .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
          .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0),
      contrast = (a, b) => {
        const [low, high] = [light(a), light(b)].sort((x, y) => x - y)
        return (high + 0.05) / (low + 0.05)
      },
      day = { ...palette },
      nothing = blank(),
      most = heat(1)
    try {
      for (const look of ['day', 'night']) {
        wear(look)
        for (const word of ['ink', 'soft', 'faint', 'accent', 'good', 'over', 'heating-word', 'cooling-word'])
          for (const ground of ['paper', 'raised', 'scene', 'winter', 'summer', 'air'])
            expect(contrast(palette[word], palette[ground]), [look, word, ground].join(' ')).toBeGreaterThanOrEqual(4.5)
        for (const fill of ['heating', 'cooling', 'sun', 'excess', 'excess-pale', 'use-water', 'use-fans'])
          expect(contrast(palette['on-fill'], palette[fill]), look + ' ' + fill).toBeGreaterThanOrEqual(4.5)
        expect(palette['use-heating']).toBe(palette.heating)
      }
      expect(Object.keys(palette)).toEqual(Object.keys(day))
      expect(blank()).not.toEqual(nothing)
      // By day the most is dark, in the evening it is bright.
      expect(heat(1)[0]).toBeGreaterThan(most[0])
    } finally {
      wear('day')
    }
    expect(palette).toEqual(day)
  })
  it('is defined in one place', () => {
    const folder = new URL('../examples/studio/', import.meta.url),
      found = []
    for (const file of [
      ...readdirSync(folder).filter(name => name.endsWith('.ts') && name !== 'color.ts'),
      '../studio.ts',
      '../studio.css',
      '../studio.html'
    ]) {
      for (const [colour] of readFileSync(new URL(file, folder), 'utf8').matchAll(
        /#[0-9a-f]{6}\b|#[0-9a-f]{3}\b(?=[;'" ])/gi
      ))
        found.push(file + ' ' + colour)
    }
    expect(found).toEqual([])
    const css = readFileSync(new URL('../studio.css', folder), 'utf8'),
      named = [...css.matchAll(/var\(--([\w-]+)\)/g)]
        .map(match => match[1])
        // Sizes of text, space, corners and controls, shadows and hatching, then fonts, widths, a colour set by the drawing, how much of each calculation is done, where the bar ended before, and how many houses are compared.
        .filter(name => !/^(t|s|r|h|shadow)-/.test(name))
        .filter(
          name =>
            ![
              // The height of the series over the year, the least of one, and how many are shown.
              'room',
              'least',
              'bands',
              // How many characters the longest figure beside a bar has.
              'longest',
              'hatched',
              'here',
              'under',
              'at',
              'ui',
              'text',
              'math',
              'rail',
              'side',
              'element-colour',
              'bbio',
              'dh',
              'cep',
              'was',
              'columns'
            ].includes(name)
        )
    expect(named.filter(name => !(name in palette))).toEqual([])
  })
})

const inBoth = say =>
  ['fr', 'en'].map(code => {
    vi.stubGlobal('document', { documentElement: {} })
    try {
      setLanguage(code)
      return say()
    } finally {
      setLanguage('fr')
      vi.unstubAllGlobals()
    }
  })

describe('What a study says, in words', () => {
  const file = { bbio: 72, bbioMax: 75, dh: 600, dhMax: 1250, cep: 60, cepMax: 80, cepNr: 50, cepNrMax: 55 }
  /** Every wording, in both languages. */
  it('has one sentence that is true for every set of figures', () => {
    expect(inBoth(() => headlineOf(file))).toEqual([
      'Dans l’étude, Bbio, DH, Cep et Cep,nr sont sous leurs plafonds',
      'In the study, Bbio, DH, Cep and Cep,nr are under their ceilings'
    ])
    expect(headlineOf({ ...file, dh: 1300 })).toBe(
      'Dans l’étude, DH dépasse son plafond\u00a0; Bbio, Cep et Cep,nr sont sous leurs plafonds'
    )
    expect(headlineOf({ bbio: 75, bbioMax: 75 })).toBe('Dans l’étude, Bbio atteint son plafond')
    expect(headlineOf({ bbio: 80, bbioMax: 75, dh: 1300, dhMax: 1250 })).toBe(
      'Dans l’étude, Bbio et DH dépassent leurs plafonds'
    )
    expect(headlineOf({ bbio: 72, dh: 600 })).toBe('L’étude donne Bbio et DH, sans plafond')
    expect(headlineOf({})).toBe('Cette étude ne contient pas de résultats')
    // A figure without its ceiling is not among those that are said to be under theirs.
    expect(headlineOf({ bbio: 72, bbioMax: 75, cep: 60 })).toBe('Dans l’étude, Bbio est sous son plafond')
  })
  it('does not hide a small excess behind rounded figures', () => {
    expect(placeOf(67.116, 67.1)).toBe('above')
    expect(titleOf('bbio', { bbio: 75.02, bbioMax: 75 })).toBe('Bbio 75\u00a0: juste au-dessus du plafond')
    expect(titleOf('bbio', file)).toMatch(/^Bbio 72\s: 4\s% sous le plafond$/)
    expect(titleOf('dh', { bbio: 72 })).toBe('Pas de DH dans ce fichier')
    expect(printed({ bbio: 72 })).toEqual({ values: { bbio: 72 }, limits: {}, over: {} })
  })
  it('explains the DH from its value', () => {
    expect(meaningOf('dh', file)).toMatch(/300 heures à 2 °C[\s\S]*Au-dessus de 350/)
    expect(meaningOf('dh', { ...file, dh: 300 })).not.toMatch(/Au-dessus de 350/)
    expect(meaningOf('dh', { ...file, dh: 0 })).not.toMatch(/par exemple/)
    expect(meaningOf('dh', {})).not.toMatch(/par exemple/)
  })
  it('never sounds like a certificate', () => {
    for (const figures of [file, { ...file, bbio: 90, dh: 1300, cep: 90, cepNr: 70 }, {}])
      for (const text of inBoth(() =>
        [
          headlineOf(figures),
          ...['bbio', 'dh', 'cep'].flatMap(key => [titleOf(key, figures), meaningOf(key, figures)])
        ].join()
      ))
        expect(text).not.toMatch(/admis|refus|conforme|valid|réussi|échou|complian|pass(es|ed)?\b|fail/i)
  })
  it('splits a Bbio only into needs that add up to it', () => {
    const needs = { heatingKWhM2: 25, coolingKWhM2: 5, lightingKWhM2: 2.4 }
    expect(pointsOf({ bbio: 72, ...needs })).toEqual([50, 10, 12])
    expect(pointsOf({ bbio: 90, ...needs })).toBeUndefined()
    expect(pointsOf({ bbio: 72, heatingKWhM2: 25 })).toBeUndefined()
  })
  it('reads the example study back as it was written', () => {
    const needs = { heatingKWhM2: 25, coolingKWhM2: 5, lightingKWhM2: 2.4 },
      { xml } = writeStudy(declare(exampleStudy))
    expect(rseeResults(withResults(xml, { ...file, ...needs }))).toEqual({ ...file, ...needs })
  })
})

describe('What a study asks and what stops its figures', () => {
  const opened = (xml, supplied) => readHouse(xml, inspectRsee(xml).buildings, 0, supplied),
    equipped = { buildings: [{ exact: true, energy: true }] },
    whole = syntheticRsee(equipped),
    figures = study => ['bbio', 'dh', 'cep'].map(fig => standingOf(study, fig))
  it('has all three figures of a file with the equipment that the library reads', () => {
    const study = opened(whole)
    expect(figures(study)).toEqual(['ready', 'ready', 'ready'])
    expect(study.json).toContain('"scenario"')
    expect(() => prepare(JSON.parse(study.json), teachingClimate(siteOf(JSON.parse(study.json))))).not.toThrow()
  })
  it('says that 15 m counts when the windows air over more, and why a study with a negative height does not open', () => {
    const height = metres => whole.replace(/<Httf>[\d.]+</, `<Httf>${metres}<`)
    expect(figures(opened(height(15)))).toEqual(['ready', 'ready', 'ready'])
    const limited = study => otherwise(study).find(({ code }) => code === 'OPENING_HEIGHT_LIMIT')
    expect(limited(opened(height(15)))).toBeUndefined()
    expect(figures(opened(height(15.5)))).toEqual(['ready', 'ready', 'ready'])
    expect(limited(opened(height(15.5))).how).toMatch(/^15 m/)
    expect(inspectRsee(height(-1)).buildings[0]).toMatchObject({
      importable: false,
      refusal: { code: 'INVALID_FILE' }
    })
    expect(() => opened(height(-1))).toThrow(/Httf/)
  })
  it('asks for the settings of automatic shutters, and counts on them only once they are given', () => {
    const xml = whole.replace('<Choix_PM_GPM>2<', '<Choix_PM_GPM>1<'),
      before = opened(xml)
    expect(figures(before)).toEqual(['ready', 'asks', 'asks'])
    expect(asksOf(before).pending).toBe(1)
    expect(hasToTell(before)).toBe(true)
    const after = opened(xml, { settings: assumedShutters })
    expect(figures(after)).toEqual(['ready', 'ready', 'ready'])
    expect(asksOf(after)).toMatchObject({ shutters: 1, pending: 0 })
    expect(otherwise(after).find(({ code }) => code === 'AUTOMATIC_SETTINGS_SUPPLIED').how).toMatch(/25 °C, 24 °C/)
  })
  it('supposes the light and no wind for an automatic Venetian blind, and says so', () => {
    const table = columns => Array(7).fill(Array(columns).fill('0.1').join(' ')).join(' ;'),
      slats = kind => `<M_${kind}_Sw_BC>${table(24)}</M_${kind}_Sw_BC><M_${kind}_Sw_E>${table(24)}</M_${kind}_Sw_E>`,
      blind = (code, tables) =>
        whole
          .replace(/<M_suntracking_Sw_BC>.*?<\/M_fixe_Sw_BC>/, tables)
          .replace('<Choix_PM_GPM>2<', `<Choix_PM_GPM>${code}<`),
      stays = blind(
        9,
        slats('fixe') + `<M_fixe_Tl_BC>${table(15)}</M_fixe_Tl_BC><M_fixe_Tl_E>${table(15)}</M_fixe_Tl_E>`
      ),
      follows = blind(7, slats('suntracking') + `<M_suntracking_Tl_BCE>${table(15)}</M_suntracking_Tl_BCE>`)
    for (const xml of [stays, follows]) {
      const before = opened(xml),
        calm = opened(xml, { settings: assumedShutters }),
        after = opened(xml, { settings: { ...assumedShutters, vventlimAutoMs: 8 } }),
        saidOf = study => otherwise(study).find(({ code }) => code === 'VENETIAN_LIMITS_ASSUMED')?.how
      for (const study of [before, calm, after]) expect(figures(study)).toEqual(['ready', 'ready', 'ready'])
      expect(asksOf(before)).toMatchObject({ shutters: 1, pending: 0, warmth: false, venetian: true, wind: true })
      expect(asksOf(before).windWaits).toBe(false)
      expect(hasToTell(before)).toBe(true)
      expect([before, calm, after].map(supposes)).toEqual([true, false, false])
      const [french, english] = inBoth(() => saidOf(before))
      expect(french).toMatch(/15\s000 lux, jamais relevés par le vent/)
      expect(english).toMatch(/15,000 lux, never raised by the wind/)
      expect(saidOf(calm)).not.toMatch(/lux/)
      expect(saidOf(after)).toBeUndefined()
      expect(asksOf(after)).toMatchObject({ shutters: 1, pending: 0, warmth: false })
      const { how } = otherwise(after).find(({ code }) => code === 'AUTOMATIC_SETTINGS_SUPPLIED')
      expect(how).toMatch(/8 m\/s/)
      expect(how).not.toMatch(/°C/)
    }
  })
  it('asks for the date of the permit only where the file has none', () => {
    const xml = whole.replace(/<Date_depot_PC>.*?<\/Date_depot_PC>/, ''),
      before = opened(xml)
    expect(asksOf(before).permit).toBe(true)
    expect(asksOf(opened(whole)).permit).toBe(false)
    expect(figures(before)).toEqual(['ready', 'ready', 'asks'])
    expect(figures(opened(xml, { permit: '2025-01-01' }))).toEqual(['ready', 'ready', 'ready'])
  })
  it('says once of a permit from May 2026 that the values are taken as they stand', () => {
    const dated = whole.replace(/(<Date_depot_PC>).*?(<)/, '$12026-07-01$2'),
      none = whole.replace(/<Date_depot_PC>.*?<\/Date_depot_PC>/, ''),
      said = study => otherwise(study).filter(({ code }) => code === 'LATER_PERMIT')
    for (const study of [opened(dated), opened(none, { permit: '2026-07-01' })]) {
      expect(figures(study)).toEqual(['ready', 'ready', 'ready'])
      const [[french], [english]] = inBoth(() => said(study))
      expect(french.figures).toEqual(['bbio', 'dh', 'cep'])
      expect(french.how).toMatch(/pas vérifié/)
      expect(english.how).toMatch(/not checked/)
      expect(said(study)).toHaveLength(1)
    }
    expect(said(opened(whole))).toEqual([])
  })
  it('names what stops a figure, in both languages, and asks nothing that would not help', () => {
    const study = opened(syntheticRsee({ buildings: [{ exact: true, summer: true }] }))
    expect(standingOf(study, 'dh')).toBe('ready')
    expect(standingOf(study, 'cep')).toBe('blocked')
    expect(asksOf(study).permit).toBe(false)
    const [french, english] = inBoth(() => reasonsFor(study, 'cep'))
    expect(french.length).toBeGreaterThan(0)
    french.forEach((reason, i) => expect(reason.long).not.toBe(english[i].long))
    const bare = opened(syntheticRsee())
    expect(figures(bare).slice(1)).toEqual(['blocked', 'blocked'])
    expect(reasonsFor(bare, 'dh').length).toBeGreaterThan(0)
  })
  it('names the unheated space that a ventilation unit refers to and the file does not have', () => {
    const study = opened(syntheticRsee({ buildings: [{ exact: true, summer: true }] })),
      stopped = spaces => {
        const note = { code: 'VENTILATION_SPACE_MISSING', message: '', spaces }
        return { ...study, equipment: { ...study.equipment, blocked: { dh: [note], cep: [note] } } }
      }
    const [french, english] = inBoth(() => reasonsFor(stopped([7]), 'dh'))
    expect(french[0].long).toMatch(/au local non chauffé n° 7, que le bâtiment ne décrit pas/)
    expect(english[0].long).toMatch(/to unheated space no\. 7, which the building does not describe/)
    const [several] = inBoth(() => reasonsFor(stopped([7, 9]), 'cep'))
    expect(several[0].long).toMatch(/aux locaux non chauffés n° 7, 9/)
  })
  it('carries the answers of one house over to the next of the same file', () => {
    const file = (...buildings) => syntheticRsee({ buildings }).replaceAll('<Choix_PM_GPM>2<', '<Choix_PM_GPM>1<'),
      warm = { exact: true, summer: true },
      xml = file(warm, warm),
      first = opened(xml),
      settings = { eclimAutoLux: 20000, tophLimHighC: 27, tophLimLowC: 25 },
      answered = readNext(first, 0, { settings }),
      second = readNext(answered, 1)
    expect(asksOf(first).pending).toBe(1)
    expect(second.settings).toEqual(settings)
    expect(asksOf(second).pending).toBe(0)
    expect(figures(second)).toEqual(['ready', 'ready', 'blocked'])
    expect(hasNews(second)).toBe(false)
    // Without an answer the next house has none either, and is not asked again.
    const without = readNext(first, 1)
    expect(without.settings).toBeUndefined()
    expect(figures(without)[1]).toBe('asks')
    expect(hasNews(without)).toBe(false)
    // A Cep that cannot be calculated is news once, and after a house that had its own.
    const mixed = readNext(opened(file({ exact: true, energy: true }, warm)), 0, { settings }),
      other = readNext(mixed, 1)
    expect(figures(mixed)).toEqual(['ready', 'ready', 'ready'])
    expect(other.settings).toEqual(settings)
    expect(hasNews(other)).toBe(true)
    expect(hasNews(readNext(other, 1))).toBe(false)
    // What was taken back stays so, and the same file opened again starts afresh.
    expect(readNext(readNext(answered, 0, {}), 1).settings).toBeUndefined()
    expect(opened(xml).settings).toBeUndefined()
  })
  it('names an answer only for a house that rests on it', () => {
    const plain = readHouse(whole, inspectRsee(whole).buildings, 0, {
      settings: assumedShutters,
      permit: '2025-01-01'
    })
    expect([plain.settings, plain.permit]).toEqual([undefined, undefined])
    expect(plain.answer.settings).toEqual(assumedShutters)
  })
  it('has words in both languages for every code of the import of equipment', () => {
    const codes = ['summer', 'equipment', 'office-summer'].flatMap(name =>
      [
        ...readFileSync(new URL(`../src/rsee-${name}.ts`, import.meta.url), 'utf8').matchAll(/^ {2}([A-Z_]+): ['"]/gm)
      ].map(([, code]) => code)
    )
    expect(codes.length).toBeGreaterThan(40)
    // The settings of the shutters are not a reason but a question of the step.
    expect(codes.filter(code => !hasWords(code))).toEqual(['AUTOMATIC_SETTINGS'])
  })
  it('names an air-to-air machine, and what stops it', () => {
    const ready = opened(cooled())
    expect(figures(ready)).toEqual(['ready', 'ready', 'ready'])
    expect(ready.equipment.machines).toEqual(['pump-air', 'joule', 'water-outdoor'])
    expect(otherwise(ready).find(({ code }) => code === 'AIR_UNIT_ROOMS').figures).toEqual(['cep'])
    // The method switches the cooling off for DH: that is no assumption of ours.
    const ducted = opened(cooled().replaceAll('<Gest_vcv>0<', '<Gest_vcv>3<'))
    expect(figures(ducted)).toEqual(['ready', 'ready', 'blocked'])
    expect(otherwise(ducted).map(({ code }) => code)).not.toContain('COOLING_REPRESENTED')
    // Units with ducts are calculated (AMB-262), but these give no power for their fans.
    expect(reasonsFor(ducted, 'cep')[0].long).toMatch(/dont les ventilateurs se règlent seuls.*des valeurs manquent/)
    // A machine that only heats is not read: the reason is how it is written, not that it is unknown.
    const warm = opened(cooled().replace('<Is_Climatise>1<', '<Is_Climatise>0<'))
    expect(reasonsFor(warm, 'cep')[0].long).toMatch(
      /pompe à chaleur air\/air.*une autre forme que celle que nous savons lire/
    )
  })
  it('opens homes with a gas boiler, and does not call the boiler unknown when something else stops them', () => {
    expect(figures(opened(heatedByGas()))).toEqual(['ready', 'ready', 'ready'])
    const held = opened(heatedByGas(1, { circuit: { Type_2nd: 0 } }))
    expect(figures(held)).toEqual(['ready', 'ready', 'blocked'])
    expect(reasonsFor(held, 'cep')[0].long).toMatch(/une chaudière.*une autre forme que celle que nous savons lire/)
    const mixed = { ...held, equipment: { ...held.equipment, machines: ['combustion', 'joule'] } },
      [{ long }] = reasonsFor(mixed, 'cep')
    expect(long).toMatch(/Une chaudière gaz à condensation par logement/)
    expect(long).not.toMatch(/ne savons pas calculer une chaudière/)
  })
  it('opens homes with a heat pump on extracted air, and shows its heat as taken from that air', async () => {
    const ready = opened(onExtract(extractPumps(2)))
    expect(figures(ready)).toEqual(['ready', 'ready', 'ready'])
    expect(ready.equipment.machines).toEqual(['pump-both'])
    expect(otherwise(ready).find(({ code }) => code === 'EXTRACT_AIR_WITHOUT_LIMIT').figures).toEqual(['cep'])
    const house = exampleExtractHeatPump(),
      flowsOf = async () => {
        const report = await simulate(compile(house, teachingClimate(siteOf(house))), { hours: 'all' })
        return annual({ report, curves: curvesOf(report.hours) })
      }
    // Outdoor air is mixed in, so the picture says air only.
    const mixed = await flowsOf()
    expect([mixed.air > 1e6, mixed.houseAir]).toEqual([true, 0])
    const { hp } = house.installation
    hp.extractedAir.addsOutdoorAir = false
    delete hp.heating.performanceOfMixture
    delete hp.ecs.performanceOfMixture
    const alone = await flowsOf()
    expect(alone.houseAir).toBeGreaterThan(1e6)
    expect(alone.houseAir).toBeCloseTo(alone.air, 3)
  }, 60000)
  it('opens a house with a wood stove, and calls it a stove when something stops it', () => {
    const ready = opened(withStove({ levels: [2, 1] }))
    expect(figures(ready)).toEqual(['ready', 'ready', 'ready'])
    expect(ready.equipment.machines).toEqual(['joule', 'stove', 'water-outdoor'])
    expect(otherwise(ready).find(({ code }) => code === 'STOVE_LEVELS').figures).toEqual(['cep'])
    const byHand = opened(withStove().replace('<Regulation_Poele_Ou_Insert>0<', '<Regulation_Poele_Ou_Insert>1<'))
    expect(figures(byHand)).toEqual(['ready', 'ready', 'blocked'])
    expect(reasonsFor(byHand, 'cep')[0].long).toMatch(/un poêle ou un insert.*une autre forme/)
  })
  it('promises no figure for the settings of the shutters when something else stops it', () => {
    const automatic = file => opened(file.replaceAll('<Choix_PM_GPM>2<', '<Choix_PM_GPM>1<')),
      summer = automatic(syntheticRsee({ buildings: [{ exact: true, summer: true }] }))
    expect(withoutSettings(automatic(whole))).toMatch(/ne donne ni DH ni Cep\.$/)
    // A no-break space stands before a French colon.
    const [french, english] = inBoth(() => withoutSettings(summer).replace(/[\u00a0\u202f]/g, ' ')),
      [{ short }] = reasonsFor(summer, 'cep')
    expect(french).toContain('ne donne pas de DH. Même avec elles, il ne donne pas de Cep : ' + short)
    expect(english).toContain('gives no DH. Even with them it gives no Cep: ')
    expect(withoutSettings(automatic(syntheticRsee()))).toMatch(
      /Même avec elles, notre calcul ne donne ni DH ni Cep\s: /
    )
  })
  it('opens homes with several sorts of water heaters, and speaks of them in the plural', () => {
    const study = opened(twoWaterHeaters())
    expect(figures(study)).toEqual(['ready', 'ready', 'ready'])
    expect(study.equipment.machines).toEqual(['joule', 'water-outdoor'])
    expect(otherwise(study).map(({ code }) => code)).toContain('TANKS_AND_HOMES')
    const mixed = opened(twoWaterHeaters({ second: extracted }))
    expect(figures(mixed)).toEqual(['ready', 'ready', 'ready'])
    // One machine on the unit has its air alone. With more, the same air can give its heat more than once.
    const sharedAir = study => otherwise(study).find(({ code }) => code === 'EXTRACTED_AIR_SHARED')
    expect(sharedAir(mixed)).toBeUndefined()
    expect(sharedAir(opened(twoWaterHeaters({ first: extracted, second: extracted }))).figures).toEqual(['cep'])
    const named = tanks => inBoth(() => series(undefined, tanks).cep.find(([key]) => key === 'energy.tank')[1])
    expect(named([{}, {}])).toEqual(['Température haute des ballons', 'Temperature at the top of the tanks'])
    expect(named()).toEqual(['Température haute du ballon', 'Temperature at the top of the tank'])
  })
  it('opens a block of flats, and says whose figures and whose kWh it shows', () => {
    const flats = opened(homesFile(8, { usage: 2 })),
      { declaration } = flats.last
    expect(figures(flats)).toEqual(['ready', 'ready', 'ready'])
    expect(flatsOf(declaration)).toBe(8)
    expect(flatsOf(opened(homesFile(2)).last.declaration)).toBeUndefined()
    expect(inBoth(() => wholeOf(declaration).the)).toEqual(['le bâtiment', 'the building'])
    expect(['bbio', 'dh', 'cep'].map(fig => shownIn(declaration, fig).the)).toEqual([
      'le bâtiment',
      'le logement moyen',
      'le logement moyen'
    ])
    expect(inBoth(() => buildingName(inspectRsee(homesFile(8, { usage: 2 })).buildings[0]))).toEqual([
      expect.stringMatching(/· 8 logements$/),
      expect.stringMatching(/· 8 flats$/)
    ])
  })
  it('counts the lift and the car park of a block of flats, and names them', () => {
    const fields = 'Index 1 H 9 Netage 3 C 1 Q 630 V 1 TechMac 0 Cp 0.5 ScVeille 0'.split(' '),
      lift = fields.map((name, i) => (i % 2 ? '' : `<${name}>${fields[i + 1]}</${name}>`)).join(''),
      withLift = homesFile(8, { usage: 2 }).replace(
        '</Batiment>',
        `<Ascenseur_Collection><Ascenseur>${lift}</Ascenseur></Ascenseur_Collection></Batiment>`
      ),
      { declaration } = opened(withLift).equipment
    expect(figures(opened(withLift))).toEqual(['ready', 'ready', 'ready'])
    expect(inBoth(() => useNames(declaration).fans)).toEqual([
      'Ventilation, pompes et ascenseur',
      'Fans, pumps and lift'
    ])
    expect(inBoth(() => useNames(opened(homesFile(8, { usage: 2 })).equipment.declaration).fans)).toEqual([
      'Ventilation et pompes',
      'Fans and pumps'
    ])
    expect([hasLift(declaration), hasCarPark(declaration)]).toEqual([true, false])
    const parked = globalThis.structuredClone(declaration)
    parked.installation.house.thc.installedUses.parkingLighting = 'CAR_PARK'
    expect(hasCarPark(parked)).toBe(true)
    expect(reasonsFor(opened(withLift.replace('<Netage>3<', '<Netage>1<')), 'cep')[0].long).toMatch(
      /entre deux niveaux/
    )
  })
  it('opens flats in two zones for their Bbio, and says that they are calculated in two parts', async () => {
    const { whole, holding, first, second } = zonedFlats(),
      study = opened(whole),
      { declaration } = study.last
    expect(figures(study)).toEqual(['ready', 'blocked', 'blocked'])
    expect(flatsOf(declaration)).toBe(5)
    expect(studySize(study)).toMatch(/^250 m², 5 logements, zone/)
    // Its parts have no equipment in this file, which is said as of any other building.
    expect(reasonsFor(study, 'dh').length).toBeGreaterThan(0)
    expect(reasonsFor(study, 'dh').some(({ long }) => /zones/.test(long))).toBe(false)
    // An earlier version of the page kept such a study without its parts.
    expect(
      inBoth(
        () =>
          reasonsFor(
            {
              ...study,
              parts: undefined,
              equipment: { ...study.equipment, blocked: { dh: [{ code: 'TWO_ZONES' }], cep: [] } }
            },
            'dh'
          )[0].long
      )
    ).toEqual([expect.stringMatching(/Ouvrez de nouveau son fichier/), expect.stringMatching(/Open its file again/)])
    const { hours } = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), {
        indicators: ['bbio'],
        hours: 'all'
      }),
      { need } = curvesOf(hours),
      hour = 500,
      [a, b] = hours.bbio[hour].groups
    expect(need.heating[hour]).toBeGreaterThan(0)
    expect(need.heating[hour]).toBeCloseTo(a.heatingW + b.heatingW, 2)
    // The two zones have 100 and 150 m².
    expect(need.alone[hour]).toBeCloseTo(0.4 * a.freeOperativeC + 0.6 * b.freeOperativeC, 4)
    const refusal = xml => openStudy(xml, () => {}).catch(error => error.message)
    const higher = second.replace(/<Hauteur_Zone>[\d.]+</, '<Hauteur_Zone>9<')
    expect(await refusal(holding(second, higher))).toMatch(
      /La méthode en fait une seule zone, mais leurs hauteurs diffèrent/
    )
    // With the same height they are opened as the groups of one zone (AMB-235).
    const [joined, ...others] = opened(holding(second, second)).last.declaration.building.zones
    expect(others).toEqual([])
    expect(joined.groups).toHaveLength(2)
    expect(await refusal(holding(first, second, second))).toMatch(/plusieurs zones.*Il lit aussi deux zones/)
  }, 60000)
  it('opens flats in several groups of one zone for their Bbio, and calls each part by its place in the file', async () => {
    const { whole, grouped, usual, marked, large } = groupedFlats(),
      summerless = grouped([usual, large.replace('<Delta_trav_surv>1<', '<Delta_trav_surv>0<')]),
      textOf = node =>
        Array.isArray(node) ? node.map(textOf).join('') : node?.props ? textOf(node.props.children) : (node ?? ''),
      study = opened(whole),
      { declaration } = study.last,
      [zone] = declaration.building.zones
    expect(figures(study)).toEqual(['ready', 'blocked', 'blocked'])
    expect(studySize(study)).toMatch(/^350 m², 7 logements, zone/)
    expect(inParts(declaration)).toBe(true)
    expect(inParts(opened(grouped([usual])).last.declaration)).toBe(false)
    expect(await openStudy(summerless, () => {}).catch(error => error.message)).toMatch(
      /pour une partie d’entre eux pas en été/
    )
    expect(inBoth(() => partName(declaration, zone.groups[1].id))).toEqual(['Groupe 2', 'Group 2'])
    expect(partName(opened(zonedFlats().whole).last.declaration, 'rsee-building-1-2-group')).toBe('Zone 2')
    // Two zones, of which the second has two groups. The numbers go on in the second zone, as in the tabs of DH.
    const { holding, first, second } = zonedFlats(),
      both = opened(holding(first, second.replace(/<Groupe>.*<\/Groupe>/s, '$&$&'))),
      zones = both.last.declaration.building.zones
    expect(figures(both)).toEqual(['ready', 'blocked', 'blocked'])
    expect(
      inBoth(() => zones.flatMap(({ groups }) => groups.map(({ id }) => partName(both.last.declaration, id))))
    ).toEqual([
      ['Zone 1', 'Zone 2, Groupe 2', 'Zone 2, Groupe 3'],
      ['Zone 1', 'Zone 2, Group 2', 'Zone 2, Group 3']
    ])
    // Several groups can be calculated in one zone and in two: what these files lack is another thing.
    for (const lacking of [study, both]) {
      const said = inBoth(() =>
        reasonsFor(lacking, 'dh')
          .map(({ long }) => long)
          .join()
      )
      expect(said[0]).not.toBe('')
      expect(said.join()).not.toMatch(/en plusieurs groupes|as several groups|several groups in/)
    }
    // Air crosses all of them or none: that is no reason for the parts.
    expect(
      inBoth(() => {
        vi.stubGlobal('Node', class {})
        return textOf(homesTogether(study, 'bbio', true))
      })
    ).toEqual([
      expect.stringMatching(/calculé en 3 groupes, chacun avec ses températures\.[^]*moyenne\.$/),
      expect.stringMatching(/calculated in 3 groups, each with its own temperatures\.[^]*mean\.$/)
    ])
    const refusal = xml => openStudy(xml, () => {}).catch(error => error.message)
    expect(await refusal(grouped([marked(usual), marked(large)]))).toMatch(/plusieurs groupes comme le hall/)
    // Two values of airtightness in one zone take their mean (AMB-242), and the report says so.
    const mixed = await openStudy(grouped([usual, large.replace('<Q4PaSurf>0.6<', '<Q4PaSurf>0.7<')]), () => {})
    expect(mixed.last.report.approximated.map(({ code }) => code)).toContain('AIRTIGHTNESS_MEAN')
  })
  it('refuses what is no housing, and flats that it cannot read, in plain words', async () => {
    const file = homesFile(8, { usage: 2 }),
      refusal = xml =>
        openStudy(xml, () => {}).then(
          () => 'opened',
          error => error.message
        )
    for (const [from, to, words] of [
      [/<Usage>2</g, '<Usage>16<', /décrit un usage, ou plusieurs dans un bâtiment, que l’Atelier ne sait pas lire/],
      [/<Is_Traversant>[^<]*<\/Is_Traversant>/g, '', /si les logements ont des fenêtres sur plusieurs côtés/],
      [/<Delta_trav_surv>[^<]*<\/Delta_trav_surv>/g, '', /si les logements ont des fenêtres sur plusieurs côtés/],
      [/<NB_logement>[^<]*<\/NB_logement>/g, '', /combien de logements/],
      [/<Hauteur_Zone>[^<]*</g, '<Hauteur_Zone>101<', /à plus de 50 m du sol/],
      [/<Httf>[^<]*</g, '<Httf>-1<', /une hauteur négative/]
    ]) {
      expect(file.match(from), String(from)).not.toBeNull()
      const message = await refusal(file.replace(from, to))
      expect(message).toMatch(words)
      expect(message).not.toMatch(/cette maison/)
    }
    // A sunlit space without any of its values.
    const veranda = syntheticRsee().replaceAll('Espace_Tampon_Non_Solarise', 'Espace_Tampon_Solarise')
    expect(await refusal(veranda)).toMatch(/donne sur une véranda/)
  })
  it('opens offices without readable equipment for their Bbio alone', async () => {
    const file = syntheticRsee({ buildings: [{ usage: 3, exact: true }] }),
      study = await openStudy(file, () => {})
    expect(figures(study)).toEqual(['ready', 'blocked', 'blocked'])
    expect(studySize(study)).toMatch(/^100\s?m² de bureaux/)
    // A DH or a Cep of 0 without a ceiling is no result. One with a ceiling is.
    const { last } = study,
      results = values => resultsOf({ ...study, last: { ...last, report: { ...last.report, fileResults: values } } })
    expect(results({ bbio: 72, bbioMax: 75, dh: 0, dhMax: 0, cep: 0, cepNr: 0 })).toEqual({
      bbio: 72,
      bbioMax: 75,
      dhMax: 0
    })
    expect(results({ bbio: 72, dh: 0, dhMax: 1150 }).dh).toBe(0)
    // The rule on air between storeys changes nothing here: the text lets it pass in offices.
    const tall = JSON.parse(JSON.stringify(last.declaration))
    for (const { infiltrationGeometry: air } of tall.building.zones) air.hZone = 11.2
    expect(rulesFor('bbio', tall).join(' ')).not.toMatch(/logement|étage/)
    // The light of meeting rooms follows the date of the permit, and the page says that 50 lux looks like a misprint.
    const lightOf = async date => {
      const dated = await openStudy(file.replace('<Simu>', `<Simu><Date_depot_PC>${date}</Date_depot_PC>`), () => {})
      return otherwise(dated).find(({ code }) => code.startsWith('MEETING_ROOM')).how
    }
    expect(await lightOf('2026-02-01')).toMatch(/^500 lux/)
    expect(await lightOf('2026-06-01')).toMatch(/^50 lux.*coquille/)
  })
  it('gives the DH of offices whose equipment it reads, and says which of it has no Cep', () => {
    const study = opened(officeFile),
      { officeEquipment } = JSON.parse(study.json)
    expect(figures(study)).toEqual(['ready', 'ready', 'blocked'])
    expect(officeEquipment.ventilation).toBeDefined()
    expect(inBoth(() => reasonsFor(study, 'cep').map(({ long }) => long))).toEqual([
      [
        expect.stringMatching(/^Pour le chauffage d’un tel bâtiment, nous savons calculer/),
        expect.stringMatching(/^Une batterie réchauffe l’air soufflé/)
      ],
      [
        expect.stringMatching(/^For the heating of such a building we can calculate/),
        expect.stringMatching(/^A coil warms the supplied air/)
      ]
    ])
    // What only stands for the conventional building of Bbio is not said of DH, and nothing is said of Cep.
    const told = otherwise(opened(cooledOffice)),
      of = code => told.find(item => item.code === code)?.figures
    expect(of('AUTOMATIC_OPENING')).toEqual(['bbio'])
    expect(of('HOT_WATER_ASSUMED')).toContain('dh')
    // The text itself switches the cooling off.
    expect(of('COOLING_SWITCHED_OFF')).toBeUndefined()
  })
  it('gives offices a Cep when all of their equipment is calculated, and names what is not', () => {
    for (const file of [electricOffice, machineOffice(), networkOffice()]) {
      const study = opened(file)
      expect(figures(study)).toEqual(['ready', 'ready', 'ready'])
      expect(reasonsFor(study, 'cep')).toEqual([])
      expect(hasOfficeCep(JSON.parse(study.json))).toBe(true)
    }
    const read = resultsOf(opened(withYear(networkOffice())))
    expect(read).toMatchObject({ cep: 70, cepMax: 90, cepNr: 65, cepNrMax: 80 })
    // The machine that the file names, in the row and in full. Cooling is a reason of its own.
    const boiler = opened(
        replacing(
          electricOffice,
          ['<Generateur_Effet_Joule>', '<Generateur_Combustion>'],
          ['</Generateur_Effet_Joule>', '</Generateur_Combustion>'],
          ['<Is_Climatise>0<', '<Is_Climatise>1<']
        )
      ),
      [heating, cooling, ...others] = reasonsFor(boiler, 'cep')
    expect(figures(boiler)).toEqual(['ready', 'ready', 'blocked'])
    expect(heating.short).toBe('le chauffage (une chaudière)')
    expect(heating.long).toMatch(/^Le fichier décrit une chaudière\. Pour le chauffage d’un tel bâtiment/)
    expect(cooling.short).toBe('la climatisation')
    expect(others).toEqual([])
  })
  it('asks to open offices again that an earlier version of the page read without their Cep', () => {
    // Opened when the page gave no Cep of offices, a study says so.
    const old = opened(electricOffice),
      kept = { ...old, equipment: { ...old.equipment, blocked: { dh: [], cep: [{ code: 'OFFICES', message: '' }] } } }
    expect(reasonsFor(kept, 'cep')[0].long).toMatch(/Ouvrez de nouveau son fichier/)
  })
  it('says what stops the DH of offices, and keeps their Bbio', () => {
    const automatic = own => [
      '<Has_Gestion_Auto_Ouverture>0<',
      `<Param_OuvBaie_Ete>${own}</Param_OuvBaie_Ete><Has_Gestion_Auto_Ouverture>1<`
    ]
    for (const [pair, words] of [
      [['<Epsilon>0.8<', '<Epsilon>0<'], /échangeur/],
      [['<Type_Ventilation_Mecanique>1<', '<Type_Ventilation_Mecanique>2<'], /une autre ventilation/],
      [automatic('24 23 22 21 10 2'), /réglages propres/]
    ]) {
      const study = opened(replacing(officeFile, pair))
      expect(figures(study)).toEqual(['ready', 'blocked', 'blocked'])
      expect(reasonsFor(study, 'dh')[0].long).toMatch(words)
    }
    // One that was opened when the page gave no DH of offices.
    const old = opened(officeFile),
      note = { code: 'OFFICES', message: '' },
      kept = { ...old, equipment: { ...old.equipment, blocked: { dh: [note], cep: [note] } } }
    expect(reasonsFor(kept, 'dh')[0].long).toMatch(/Ouvrez de nouveau son fichier/)
  })
  it('names the rules for the DH of offices, and none about homes', () => {
    const { building } = JSON.parse(opened(officeFile).json),
      named = rulesFor('dh', { building, installations: [] })
    expect(named.some(line => /facteur solaire/.test(line))).toBe(true)
    expect(named.filter(line => /logement|retour des occupants|brasseurs/i.test(line))).toEqual([])
  })
  it('has nothing to ask or to report of the example study', () => {
    const study = opened(exampleFile())
    expect(figures(study)).toEqual(['ready', 'ready', 'ready'])
    expect(hasToTell(study)).toBe(false)
  })
})

describe('A house known by its surfaces', () => {
  const { declaration } = importRsee(syntheticRsee()),
    net = unfold(declaration),
    { envelope } = declaration.building,
    total = list => list.reduce((acc, { area }) => acc + area, 0)
  it('is unfolded without losing a surface', () => {
    const { sides, roof, skylight, floor, behind: apart } = net,
      behind = envelope.walls.filter(({ id }) => id.includes('-bay-'))
    expect(behind).toHaveLength(1)
    expect(total(sides.map(side => side.wall))).toBeCloseTo(total(envelope.walls))
    expect(total(sides.map(side => side.glass)) + skylight.area).toBeCloseTo(total(envelope.windows))
    // A door or window to an unheated space is among the walls, and is still known apart.
    expect(apart.area).toBeCloseTo(total(behind))
    expect(roof.area).toBeCloseTo(total(envelope.roofs))
    expect(floor.area).toBeCloseTo(total(envelope.floors))
  })
  it('puts every wall on its own side, also when the house is turned', () => {
    // The method counts a direction in degrees from the south, and names the eight main ones.
    const wall = (orientation, area) => ({ id: 'w' + area, area, uValue: 0.2, orientation }),
      at = (...walls) => unfold({ building: { envelope: { walls } } }).sides
    const plain = at(wall('N', 10), wall('E', 20), wall('S', 30), wall('W', 40))
    expect(plain.map(side => side.wall.area)).toEqual([10, 20, 30, 40])
    expect(plain.map(side => directionOf(side.bearing))).toEqual(['nord', 'est', 'sud', 'ouest'])
    const turned = at(wall(20, 30), wall(110, 40), wall(200, 10), wall(290, 20))
    expect(turned.map(side => side.wall.area)).toEqual([10, 20, 30, 40])
    expect(turned.map(side => Math.round(side.bearing))).toEqual([20, 110, 200, 290])
  })
  it('is not made of a house that has a plan', () => {
    expect(unfold(declare(defaults))).toBeUndefined()
  })
})

describe('The symbol that stands for a study', () => {
  it('gives each part the areas and the losses of the whole study', async () => {
    const { declaration } = importRsee(syntheticRsee()),
      { envelope } = declaration.building,
      report = await simulate(prepare(declaration, teachingClimate(siteOf(declaration))), { heatBudget: true }),
      run = { house: declaration, report },
      flows = Object.fromEntries(tally(report.heatBudget, monthsIn('winter')).map(({ id, value }) => [id, value])),
      own = { walls: envelope.walls, windows: envelope.windows, roof: envelope.roofs, floor: envelope.floors }
    for (const [id, surfaces] of Object.entries(own)) {
      const part = readPart(run, id, monthsIn('winter'))
      expect(part.area, id).toBeCloseTo(surfaces.reduce((acc, { area }) => acc + area, 0))
      expect(part.lost, id).toBeCloseTo(-flows[id])
      expect(part.each * part.area, id).toBeCloseTo(-flows[id])
    }
    // The table beside the picture says the same.
    const { sides, skylight, roof, floor } = unfold(declaration),
      sum = kind => sides.reduce((acc, side) => acc + side[kind].area, 0),
      table = { walls: sum('wall'), windows: sum('glass') + skylight.area, roof: roof.area, floor: floor.area }
    for (const [id, area] of Object.entries(table))
      expect(readPart(run, id, monthsIn('winter')).area, id).toBeCloseTo(area)
    // Air and junctions have no area, and none is made up.
    for (const id of ['air', 'bridges', 'sun', 'heating']) expect(readPart(run, id, monthsIn('winter'))).toBeUndefined()
  })
})

describe('The largest loss', () => {
  it('is that of the budget, and is told apart from the largest one for each m²', async () => {
    const house = declare(defaults),
      report = await simulate(prepare(house, teachingClimate(siteOf(house))), { heatBudget: true }),
      run = { house, inputs: defaults, report },
      winter = monthsIn('winter'),
      losses = tally(report.heatBudget, winter)
        .filter(({ id }) => ['air', 'walls', 'roof', 'floor', 'windows', 'bridges'].includes(id))
        .toSorted((a, b) => a.value - b.value),
      largest = largestLoss(run, winter)
    expect(largest.id).toBe(losses[0].id)
    expect(largest.value).toBeCloseTo(-losses[0].value)
    // Air takes the most out of this house, and a square metre of window more than one of wall.
    expect([largest.id, largest.densest]).toEqual(['air', 'windows'])
    const parts = losses.map(({ id }) => lossOf(run, id, winter))
    expect(parts.filter(({ most }) => most)).toHaveLength(1)
    expect(parts.reduce((acc, { share }) => acc + share, 0)).toBeLessThanOrEqual(1 + 1e-9)
    // Air and junctions have no area to be divided by.
    expect(lossOf(run, 'air', winter).each).toBeUndefined()
  })
})

describe('What an opened study can be compared for', () => {
  it('never says that the visitor’s own weather file is the conventional year', () => {
    const words = (complete, own) =>
      ['fr', 'en'].map(code => {
        vi.stubGlobal('document', { documentElement: {} })
        try {
          setLanguage(code)
          return statement(
            { verdict: { complete, differences: complete ? [] : [{}, {}], weather: { climateZone: 'H1c' } } },
            own
          )
        } finally {
          setLanguage('fr')
          vi.unstubAllGlobals()
        }
      })
    for (const complete of [true, false]) {
      const [fr, en] = words(complete, 'mine.csv')
      expect(fr).toContain('votre fichier mine.csv. Si c’est bien l’année conventionnelle de la zone H1c')
      expect(en).toContain('your file mine.csv. If it is the conventional year of zone H1c')
      const [sans, without] = words(complete)
      expect(sans).toContain('sans les comparer')
      expect(without).toContain('Not to be compared yet')
    }
  })
})

describe('How much the weather of the page moves a figure', () => {
  const study = (climateZone, example = false) => ({
    example,
    last: { report: { verdict: { complete: true, differences: [], weather: { climateZone } } } }
  })
  /** What the page says about the weather, in French and in English. */
  const said = (fig, opened, inputs = {}) => {
    const before = state.inputs
    vi.stubGlobal('document', { documentElement: {} })
    try {
      state.inputs = { ...before, climate: 'open', future: 'now', ...inputs }
      return ['fr', 'en'].map(code => (setLanguage(code), reasonOfWeather(opened, fig)))
    } finally {
      state.inputs = before
      setLanguage('fr')
      vi.unstubAllGlobals()
    }
  }
  const zoneNames = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3']
  const sizes = {
    bbio: () => '11 %',
    dh: zone => ({ H1c: '1 à 14 %', H2d: '10 à 28 %' })[zone] ?? '18 %',
    cep: () => '9 %'
  }

  it.each(['bbio', 'dh', 'cep'])('goes with %s and with the zone', fig => {
    for (const zone of zoneNames) {
      const [fr, en] = said(fig, study(zone)),
        size = sizes[fig](zone)
      expect(fr, zone).toContain(size)
      expect(en, zone).toContain(size.replace('à', 'to'))
      expect(fr.match(/\d+ %/g), zone).toHaveLength(1)
      expect(fr.includes('augmente beaucoup'), zone).toBe(false)
      expect(fr.includes('abaissons les températures d’été de 1,095 °C'), zone).toBe(fig === 'dh' && zone === 'H1c')
      expect(en.includes('lower the summer temperatures by 1.095 °C'), zone).toBe(fig === 'dh' && zone === 'H1c')
      expect(fr.includes('réduit les DH'), zone).toBe(fig === 'dh' && zone === 'H2d')
      // No Cep went above its maximum because of it.
      expect(fr.includes('Ne jugez donc pas'), zone).toBe(fig !== 'cep')
      expect(en.includes('do not judge'), zone).toBe(fig !== 'cep')
    }
  })

  it('says of H1c by the text that nothing is lowered and DH is far too high', () => {
    expect(shiftOfWeather('dh', 'H1c', 'text')).toContain('de 31 à 97 %')
    expect(shiftOfWeather('dh', 'H1c', 'text')).not.toContain('abaiss')
    for (const zone of zoneNames.filter(zone => zone !== 'H1c'))
      expect(shiftOfWeather('dh', zone, 'text')).toBe(shiftOfWeather('dh', zone, 'closest'))
  })

  it('asks for the weather of the rules that a year is calculated with, and leaves an opened file as it is', async () => {
    vi.stubGlobal('document', {
      getElementById: () => ({ textContent: JSON.stringify({ 'H1c.now': packYears('H1c') }) })
    })
    try {
      const inputs = { ...defaults, zone: 'H1c' },
        text = 'h,te0 (C)\n0,1.0\n',
        files = { bc: new File([text], 'bc.csv'), d: new File([text], 'd.csv') },
        ids = await Promise.all(
          ['closest', 'text'].map(async by => {
            const { weather } = await request(inputs, {}, by)
            return [weather.rules, weather.thD.id]
          })
        ),
        own = await Promise.all(
          ['closest', 'text'].map(async by => (await request({ ...inputs, climate: 'csv' }, files, by)).weather.thD.csv)
        )
      expect(ids).toEqual([
        ['closest', 'open-H1c.now-heatwave-lowered'],
        ['text', 'open-H1c.now-heatwave']
      ])
      expect(own[0]).toBe(own[1])
      expect(own[0]).toContain('1.0')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('is not said of another weather, nor of the study that the page wrote', () => {
    for (const fig of ['bbio', 'dh', 'cep'])
      for (const zone of ['H1c', 'H2b']) {
        const others = [
          said(fig, study(zone), { climate: 'csv' }),
          said(fig, study(zone), { future: '2c' }),
          said(fig, study(zone, true)),
          said(fig, study(zone, true), { future: '2c' })
        ]
        for (const words of others.flat()) expect(words).not.toMatch(/\d %|Ne jugez|do not judge/)
      }
  })
})

describe('What a file holds', () => {
  const why = act => {
    try {
      act()
    } catch (error) {
      return error.message
    }
    return 'opened'
  }
  const saved = JSON.stringify(snapshot(false, session))
  it('is found from its content, whatever its name', () => {
    expect(recognise('a.txt', syntheticRsee()).kind).toBe('rsee')
    expect(recognise('a.json', '\uFEFF ' + saved).kind).toBe('saved')
    expect(recognise('a.json', JSON.stringify(old(JSON.parse(saved)))).kind).toBe('saved')
    expect(recognise('a.txt', 'h;Te0;Teciel\n0;1;2').kind).toBe('weather')
    expect(recognise('a.json', JSON.stringify(declare(defaults))).kind).toBe('declaration')
  })
  it('gives the house of an annual report, under the climate it was calculated with', () => {
    const report = (id, source = '') =>
      recognise(
        'r.json',
        JSON.stringify({ house: declare(defaults), report: { climate: { sources: { thBC: { id, source } } } } })
      ).inputs
    expect(JSON.parse(report('open-H2b.4c-x').json)).toEqual(JSON.parse(JSON.stringify(declare(defaults))))
    expect(report('open-H2b.4c-x').future).toBe('4c')
    expect(report('open-H2b-x')).toMatchObject({ future: 'now', climate: 'open' })
    expect(report('mine.csv', 'Local CSV · mine.csv').climate).toBe('csv')
    // The report of a house without shutters holds its declaration, so it stays without.
    const bare = recognise(
      'r.json',
      JSON.stringify({ house: declare({ ...defaults, ...packages.gas, shutters: false }), report: {} })
    ).inputs
    expect(declare(bare)).toEqual(
      JSON.parse(JSON.stringify(declare({ ...defaults, ...packages.gas, shutters: false })))
    )
    expect(JSON.parse(bare.json).envelope.windowTypes.clear.pmType).toBeUndefined()
  })
  it('gives both years of the zone from a workbook laid out like that of the ministry, to the last digit', async () => {
    const cell = (column, row, value) =>
        typeof value === 'number'
          ? `<c r="${column}${row}"><v>${value}</v></c>`
          : `<c r="${column}${row}" t="s"><v>${['h', 'Te0', 'note & more'].indexOf(value)}</v></c>`,
      sheet = shift =>
        '<?xml version="1.0"?><worksheet><sheetData>' +
        `<row r="1">${cell('A', 1, 'h')}${cell('B', 1, 'Te0')}<c r="C1" s="4"/>${cell('AA', 1, 'note & more')}</row>` +
        `<row r="2">${cell('A', 2, 0)}<c r="B2"><f>1+1</f><v>${shift + 0.123456789}</v></c></row></sheetData></worksheet>`,
      book = zip({
        'xl/workbook.xml':
          '<workbook><sheets><sheet name="H1a_Th-BC" sheetId="1" r:id="rId1"/><sheet name="H2b_Th-BC" sheetId="2" r:id="rId2"/>' +
          '<sheet name="H2b_Th-D" sheetId="3" r:id="rId3"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels':
          '<Relationships>' +
          [1, 2, 3].map(k => `<Relationship Id="rId${k}" Target="worksheets/sheet${k}.xml"/>`).join('') +
          '</Relationships>',
        'xl/sharedStrings.xml':
          '<sst><si><t>h</t></si><si><t>Te0</t></si><si><r><t>note </t></r><r><t>&amp; more</t></r></si></sst>',
        'xl/worksheets/sheet1.xml': sheet(100),
        'xl/worksheets/sheet2.xml': sheet(5),
        'xl/worksheets/sheet3.xml': sheet(20)
      }),
      file = new File([book], 'meteo.xlsx'),
      years = await yearsOf(file, 'H2b', ['bc', 'd'])
    const [head, first] = (await years.bc.text()).trim().split('\n')
    expect(head.split(',').slice(0, 2)).toEqual(['h', 'Te0'])
    expect(head.split(',')[26]).toBe('note & more')
    expect(first).toBe('0,5.123456789')
    expect(await years.d.text()).toContain('0,20.123456789')
    expect(modeOf(years.bc.name) + modeOf(years.d.name)).toBe('bcd')
    // A zone that the workbook does not hold is never replaced by another.
    await expect(yearsOf(file, 'H3', ['bc', 'd'])).rejects.toThrow(/H3_Th-BC ni H3_Th-D/)
    await expect(yearsOf(new File(['PK not a zip'], 'a.xlsx'), 'H2b', ['bc'])).rejects.toThrow(/ne se lit pas/)
  })
  it('is refused with what to do, and never with the words of a parser', () => {
    for (const [name, start, words] of [
      ['a.xml', '%PDF-1.7', /PDF/],
      ['a.pdf', 'x', /PDF/],
      ['a.bin', '\x89PNG', /image/],
      ['a.xlsx', 'PK\x03\x04', /classeur/],
      ['a.docx', 'PK\x03\x04', /document de texte/],
      ['a.bin', 'PK\x03\x04', /archive/]
    ])
      expect(
        why(() => refuseBinary(name, start)),
        name
      ).toMatch(words)
    expect(why(() => refuseBinary('a.xml', '<?xml'))).toBe('opened')
    for (const [name, text, words] of [
      ['a.json', '', /vide ou abîmé/],
      ['a.json', '{"a":', /vide ou abîmé/],
      ['a.json', '{"a":1}', /ne vient pas de l’Atelier/],
      ['a.json', '{"climate":{},"hour":3}', /une seule heure/],
      ['a.txt', 'Bonjour', /ni une étude RE2020/],
      ['a.json', '{"format":"atelier-thbce/9"}', /ne connaît pas/],
      ['a.xml', syntheticRsee().slice(0, 4000), /incomplet/],
      ['a.json', '{"site":{}}', /Détail du calcul/],
      ['a.json', '{"a":"' + 'x'.repeat(20 * 2 ** 20) + '"}', /20 Mio/]
    ])
      expect(
        why(() => recognise(name, text)),
        text.slice(0, 40)
      ).toMatch(words)
  })
})

describe('The visitor’s own weather years', () => {
  const columns = ['h', 'Te0', 'Teciel', 'Teau', 'IDn', 'Idi', 'Gamma', 'Psi', 'we0', 'Vent']
  const year = (rows = 8760, change = row => row) =>
    [columns, ...Array.from({ length: rows }, (_, h) => [h, h === 5 ? -7.5 : 10, 2, 11, 0, 0, 0, 0, 6, 3])]
      .map((row, i) => change(row, i).join(','))
      .join('\n')
  it('are read as a French spreadsheet writes them', async () => {
    const french =
      '\uFEFF' + year().replaceAll(',', ';').replaceAll('.', ',').replaceAll('\n', '\r\n') + '\r\n;;;;;;;;;\r\n'
    expect(plainCsv(year())).toBe(year())
    expect(plainCsv(french).replace('\uFEFF', '').replaceAll('\r\n', '\n')).toBe(year())
    expect(await checkYear(french, 'bc', true)).toEqual({ min: -7.5, max: 10 })
  })
  it('are refused with the row or the column, before anything is calculated', async () => {
    const bad = async text => (await checkYear(text, 'bc', true)).bad
    expect(await bad(year(902))).toMatch(/^902 lignes au lieu de 8 760/)
    expect(await bad(year(8760, row => row.filter((_, i) => i !== 6)))).toMatch(/colonne .*Gamma/)
    expect(await bad(year(8760, row => row.filter((_, i) => i !== 3)))).toMatch(/colonne .*Teau/)
    expect(await bad(year(8760, (row, i) => (i === 11 ? row.with(1, 'x') : row)))).toMatch(/ligne 12\s: .*Te0/)
    expect(await bad('Bonjour')).toMatch(/\S/)
  })
  it('take the place that their name announces, and no other', () => {
    expect(
      ['Th-BC-H1c.csv', 'H2b_Th-D.csv', 'thbc.csv', 'RT_BC_H1a.csv', 'annee.csv', 'dossier-bc-th-d.csv'].map(modeOf)
    ).toEqual(['bc', 'd', 'bc', 'bc', undefined, undefined])
  })
})

describe('Names of the files that are saved', () => {
  it('say which house, and never repeat the name of a file that was opened', () => {
    expect(fileNameOf({ name: 'x', inputs: defaults })).toBe('atelier-plain-pied-rectangulaire-tours')
    expect(
      fileNameOf({
        name: 'client.json',
        inputs: { ...defaults, example: 'custom', json: JSON.stringify(declare(defaults)) }
      })
    ).toBe('atelier-declaration-H2b')
  })
})

describe('Writing the house on screen as an RSEE', () => {
  it(
    'can write every type of house, every equipment package and every other choice of the page',
    { timeout: 60000 },
    () => {
      const types = choices('example', baseline).map(item => ({ ...baseline, ...item.patch }))
      const houses = types.flatMap(type => [
        type,
        ...levers(type).flatMap(key =>
          choices(key, type)
            .filter(item => !item.now && !item.blocked)
            .map(item => ({ ...type, ...item.patch }))
        )
      ])
      expect(houses.length).toBeGreaterThan(100)
      for (const inputs of houses) {
        const { xml, report } = writeStudy(declare(inputs))
        expect(xml).toContain('<Entree_Projet>')
        expect(report.omitted.some(line => line.code === 'EQUIPMENT')).toBe(true)
      }
    }
  )
})

describe('A described house', () => {
  const area = own => measureShape(shapeOf(settle(own)))
  it('gives every question an answer from the start, and keeps only what was said', () => {
    const { own, answers } = describedBy(describedInputs({}))
    expect(own).toEqual({})
    // The need of the living room in the cold follows from the built house: 0 says that nobody gave it, and is no entry.
    const { cold, ...first } = answers
    expect(cold).toBe(0)
    expect(fits('cold', 0)).toBe(false)
    for (const [key, value] of Object.entries(first)) expect(fits(key, value), key).toBe(true)
    // 12 × 9 m outside with walls of 35 cm: 11.3 × 8.3 m inside, of which 95 % is useful.
    expect(answers.area).toBe(89)
    expect(area({}).footprintM2).toBeCloseTo(11.3 * 8.3, 9)
    expect(write(read('{"rooms":5,"width":10}'))).toBe(write(read('{"width":10,"rooms":5}')))
    for (const text of [
      '{"width":3}',
      '{"width":"10"}',
      '{"front":32}',
      '{"plan":"e1200"}',
      '{"place":"99"}',
      '{"x":1}',
      '[]',
      '{"decided":["bay"]}'
    ])
      expect(() => read(text), text).toThrow()
  })
  it('knows the zone of every department', () => {
    expect(departments.size).toBe(96)
    for (const place of departments.keys()) expect(zones).toContain(describedInputs({ place }).zone)
    expect(describedInputs({ place: '13' }).zone).toBe('H3')
  })
  it('measures an L, wherever its missing corner is', () => {
    for (const corner of ['front-right', 'back-right', 'back-left', 'front-left']) {
      const { footprintM2, perimeterM, bridgesM } = area({ width: 12, depth: 10, corner, cutWidth: 5, cutDepth: 4 })
      expect(footprintM2, corner).toBeCloseTo(11.3 * 9.3 - 5 * 4, 9)
      expect(perimeterM, corner).toBeCloseTo(2 * (11.3 + 9.3), 9)
      expect(bridgesM.insideCorners, corner).toBeCloseTo(2.5, 9)
    }
  })
  it('places the windows that were given, and no more than the walls take', () => {
    for (const own of [
      { frontGlass: 9, leftGlass: 2.5 },
      { storeys: 'two', corner: 'back-left', backGlass: 12 },
      { storeys: 'slopes', rightGlass: 6 },
      { frontGlass: 60, storeys: 'two', width: 6 }
    ]) {
      const answers = settle(own),
        shape = shapeOf(answers)
      for (const name of sideNames) {
        const placed = shape.levels
          .flatMap(level => level.openings)
          .filter(({ sideId }) => sideId.startsWith(name))
          .reduce((sum, bay) => sum + bay.widthM * bay.heightM, 0)
        expect(placed, name).toBeCloseTo(answers[name + 'Glass'], 9)
        expect(placed).toBeLessThanOrEqual(mostGlass(answers, name) + 1e-9)
      }
    }
    expect(settle({ leftBeside: 'joined', leftGlass: 5 }).leftGlass).toBe(0)
  })
  it('gives the air that the rooms ask for', () => {
    // Arrêté du 24 mars 1982: 45 for the kitchen, 30 for the bathroom and for a single WC, and 90 in all for four
    // main rooms; with two bathrooms and two WCs 45 + 2 × 30 + 2 × 15.
    expect(airFlow({ rooms: 4, wet: 'one', floors: [90] })).toBe(105)
    expect(airFlow({ rooms: 4, wet: 'shared', floors: [90] })).toBe(90)
    expect(airFlow({ rooms: 5, wet: 'two-two', floors: [90] })).toBe(135)
    expect(hasHygro({ rooms: 6, wet: 'shared', floors: [90] })).toBe(false)
  })
  it('finds the humidity-controlled system of every set of rooms that is assessed', { timeout: 120000 }, () => {
    const set = wet => wetRooms[wet].join(),
      extended = Object.values(BAHIA_V12_EXTENDED_ROWS),
      isExtended = (rooms, wet) =>
        extended.some(({ mainRooms, wetCounts: [a, b, , c] }) => mainRooms === rooms && [a, b, c].join() === set(wet))
    let found = 0,
      late = 0
    // Every choice is another set of rooms, with a WC somewhere.
    expect(new Set(words.wet.map(set)).size).toBe(words.wet.length)
    expect(words.wet.every(wet => wetRooms[wet][0] + wetRooms[wet][2] > 0)).toBe(true)
    for (const wet of words.wet)
      for (let rooms = 2; rooms <= 7; rooms++) {
        const inputs = { ...describedInputs({ rooms, wet, storeys: 'two', area: 118 }), vent: 'hygro' },
          ok = hasHygro({ rooms, wet, floors: [59, 59] })
        expect(Boolean(refusal(inputs)), [wet, rooms].join()).toBe(!ok)
        if (isExtended(rooms, wet)) {
          expect(ok).toBe(true)
          late++
        }
        if (!ok) {
          expect(refusal(inputs)).toContain('ne couvre pas')
          continue
        }
        found++
        const house = declare(inputs)
        expect(() => prepare(house, teachingClimate(siteOf(house))), [wet, rooms].join()).not.toThrow()
      }
    // docs/ventilation.md: one row for each cell with a letter. The one with another wet room is no choice of the page.
    expect(late).toBe(extended.length)
    expect(found).toBe(4 * 4 + 6 + 3 + 5 * 5)
  })
  const withGarage = 'e1200.n900.w1200.s900_c1-200-600-350'
  // One test for each house, so that the workflow can share them out: together they take two minutes there.
  it.each([
    {},
    { storeys: 'two' },
    { storeys: 'slopes', width: 9, depth: 7 },
    { corner: 'back-right', rooms: 5, wet: 'two-two', width: 11 },
    { width: 15, depth: 9, rooms: 6, wet: 'shared' },
    { storeys: 'two', width: 10, depth: 8 },
    { width: 18, depth: 12 },
    { plan: withGarage, storeys: 'two', rooms: 5, area: 118 }
  ])('refuses the equipment that the calculation refuses, and no other: %j', { timeout: 120000 }, own => {
    let refused = 0,
      tried = 0
    for (const heat of ['pump', 'floor', 'air', 'air-living', 'gas', 'pellet', 'logs', 'panels', ...grounds])
      for (const water of [
        'same',
        'heat-pump',
        'heat-pump-extract',
        'tank',
        'solar',
        'gas',
        ...(own.plan ? ['heat-pump-garage', 'tank-garage'] : [])
      ])
        for (const vent of ['hygro', 'fixed', 'recovery']) {
          const inputs = { ...describedInputs(own), heat, water, vent, cooling: water === 'same' },
            zone = siteOf(declare(describedInputs(own)))
          let fault
          try {
            const house = declare(inputs)
            prepare(house, teachingClimate(zone))
          } catch (error) {
            fault = error
          }
          const name = [JSON.stringify(own), heat, water, vent].join()
          expect(Boolean(refusal(inputs)), name + ' ' + fault).toBe(Boolean(fault))
          expect(refusal(allowed(inputs)), name).toBeUndefined()
          refused += Number(Boolean(fault))
          tried++
        }
    // Most pairs of a heating and a water heater do not go together, but far from all.
    expect(refused).toBeGreaterThan(50)
    expect(refused / tried, `${refused} of ${tried}`).toBeLessThan(0.8)
  })
  it('leaves whole bedrooms to the electric panels where a pellet stove may not heat the whole house', () => {
    // Beside a living room of 40 m², 5 × 11 + 2 + 6 parts are 63. Of 120 m² the bathroom takes 7.6 and a bedroom 14.0:
    // 98.4 m² are left for the stove. Of 124 m² the same leaves 101.3, so a second bedroom goes.
    const fit = { rooms: 6, wet: 'one', floors: [120], living: 40 },
      inputs = { ...describedInputs({ width: 15, depth: 9.8, rooms: 6, wet: 'one' }), heat: 'pellet', water: 'tank' },
      { emitter } = declare(inputs).installation.pelletHeatingInstallation,
      area = part => emitter.rooms.filter(room => room.part === part).reduce((sum, { areaM2 }) => sum + areaM2, 0)
    expect(beyondStove(fit)).toEqual(['bedroom-5'])
    expect(beyondStove({ ...fit, floors: [124] })).toEqual(['bedroom-5', 'bedroom-4'])
    expect(beyondStove({ rooms: 4, wet: 'one', floors: [95], living: 40 })).toEqual([])
    expect(beyondStove({ rooms: 7, wet: 'two', floors: [100, 100], living: 58 })).toBeUndefined()
    expect(area('A') + area('B')).toBeLessThanOrEqual(100)
    expect(area('O')).toBeGreaterThan(0)
    expect(area('A')).toBeGreaterThan(area('O') + area('BATH'))
    expect(area('A') + area('B') + area('O') + area('BATH')).toBeCloseTo(emitter.groupAreaM2, 9)
    expect(equipmentWords('heat', inputs)[1]).toContain('panneaux électriques')
    expect(refusal({ ...inputs, heat: 'logs' })).toMatch(/100 m²/)
  })
  it('runs the test of a heat pump water heater as sheet 9.22 does, and finds the published medians again', () => {
    // The components of spec/ (water-heater-test-*, tank-*, heat-pump-*), chained hour by hour, give these for the same machine.
    const check = testOf({ cop: 3.1, absorbedW: 450, loss: 1.93 }, 55)
    expect(check.heatingMin).toBeCloseTo(335.91603, 4)
    expect(check.standbyW).toBeCloseTo(28.636707, 5)
    expect(check.cop).toBeCloseTo(2.8233226, 6)
    for (const { machine, test } of Object.values(usualPumps)) {
      const found = testOf(machine, test.waterC)
      // Eq. 2249 asks for 0.01 %.
      expect(Math.hypot(...Object.keys(found).map(key => found[key] / test[key] - 1))).toBeLessThan(1e-4)
    }
  })
  it('gives a described house the usual hot water, and leaves the examples as they are', () => {
    const of = (own, set) => declare({ ...describedInputs(own), ...set }).installation,
      pump = of({}, { heat: 'pump', water: 'same' }),
      heater = of({}, { heat: 'air', water: 'heat-pump' }).domesticHotWater,
      tank = of({ recharge: 'night' }, { heat: 'panels', water: 'tank' }).domesticHotWater,
      { machine } = usualPumps.heating
    expect(pump.hp.ecs.performance).toEqual({
      kind: 'MEASURED_PIVOT',
      status: 'CERTIFIED',
      copPivot: machine.cop,
      absorbedPowerPivotW: machine.absorbedW
    })
    expect(pump.tank).toMatchObject({ standingLossStatus: 'CERTIFIED', standingLossCoefficient: machine.loss })
    expect(pump.secondary.heatedPipeLength).toEqual({ kind: 'SOURCE_EQ1730' })
    expect(pump.tank.controller.programming).toBe('PERMANENT')
    expect(heater.generator.performance).toMatchObject({
      status: 'CERTIFIED',
      copPivot: usualPumps.heater.machine.cop
    })
    expect(heater.tank.standingLossStatus).toBe('CERTIFIED')
    // 1.73 kWh a day at 45 K.
    expect(tank.tank).toMatchObject({ lossStatus: 'CERTIFIED' })
    expect(tank.tank.lossCoefficient).toBeCloseTo(1.6019, 4)
    expect(tank.controller.programming).toBe('NIGHT_ONLY')
    // A few hours a day leave this machine cold, and an electric tank in a large house: the calculation would stop.
    const large = { recharge: 'day', storeys: 'two', width: 18, depth: 12, area: 101 },
      when = ({ domesticHotWater, tank }) =>
        (domesticHotWater ?? { controller: tank.controller }).controller.programming
    expect(when(of({ recharge: 'day' }, { heat: 'air', water: 'heat-pump' }))).toBe('PERMANENT')
    expect(when(of(large, { heat: 'panels', water: 'tank' }))).toBe('PERMANENT')
    expect(when(of(large, { heat: 'pump', water: 'same' }))).toBe('DAY_ONLY')
    expect(declare({ ...defaults, heat: 'pump', water: 'same' }).installation.hp.ecs.performance.copPivot).toBe(3.3)
    expect(
      declare({ ...defaults, heat: 'panels', water: 'tank' }).installation.domesticHotWater.tank.lossStatus
    ).toMatch(/DEFAULT/)
  })
  it('asks when the tank heats only where there is a tank', () => {
    const house = describedInputs({})
    expect(
      assumed({ ...house, heat: 'panels', water: 'tank' }) - assumed({ ...house, heat: 'panels', water: 'gas' })
    ).toBe(1)
    expect(assumed(describedInputs({ recharge: 'any' }))).toBe(assumed(house) - 1)
  })
  it('keeps the heating hours of the tank open until they are given, also for a drawn plan', () => {
    const plan = 'e1343k.n900.w1343.s900',
      times = own => atAllHours(describedInputs(own)).map(inputs => describedBy(inputs).answers.recharge)
    for (const own of [{}, { plan }]) {
      expect(times(own)).toEqual(['any', 'night', 'day'])
      for (const recharge of ['any', 'night', 'day']) expect(times({ ...own, recharge })).toEqual([recharge])
    }
    expect(atAllHours(defaults)).toEqual([defaults])
    // No tank, or one whose hours cannot be chosen: nothing is open.
    for (const set of [
      { heat: 'gas', water: 'gas' },
      { heat: 'air', water: 'heat-pump' }
    ])
      expect(atAllHours({ ...describedInputs({}), ...set })).toHaveLength(1)
    // A figure of each hour is needed before the range is known. Bbio knows no hot water.
    const house = { ...describedInputs({}), own: write({ decided: [...decisions] }) },
      home = { inputs: house, files: {} }
    expect(rangeProbes(home, 'cep')).toHaveLength(2)
    expect(rangeProbes(home, 'bbio')).toHaveLength(0)
    expect(rangeProbes({ ...home, inputs: { ...house, shutters: 'auto' } }, 'dh')).toHaveLength(5)
    expect(
      rangeProbes({ ...home, inputs: { ...house, own: write({ ...read(house.own), recharge: 'day' }) } }, 'cep')
    ).toEqual([])
    const years = { any: 60, night: 80, day: 50 }
    for (const inputs of atAllHours(house)) {
      expect(yearsOfHouse(home, 'cep')).toBeUndefined()
      const value = years[describedBy(inputs).answers.recharge]
      remember(
        inputs,
        { values: { cep: value, cepNr: value, dh: 1, bbio: 1 }, limits: { cepNr: 75 }, over: { cepNr: value > 75 } },
        {}
      )
    }
    const found = yearsOfHouse(home, 'cep')
    expect(found.map(({ values }) => values.cepNr)).toEqual([60, 80, 50])
    // Under its ceiling at any time and above it at night: that is not decided.
    expect(standOf('cepNr', found)).toBe('open')
    expect(howFar(false, true)).toContain('heures de chauffe')
    expect(howFar()).not.toContain('heures de chauffe')
  })
  /** The described house with the glazing and the junctions of the example, and no door, shutter box or sill in its walls. */
  const withoutProducts = (house, plain) => {
    const { assembledSolarFactors, bareLight } = plain.envelope.windowTypes.clear
    house.envelope.wall = plain.envelope.wall
    ;['wallRoof', 'wallFloor', 'outsideCorner'].forEach((kind, i) => {
      const { psiValue, sfC, sfE } = plain.envelope.bridges[i]
      Object.assign(house.envelope.junctions[kind], { psiValue, sfC, sfE })
    })
    for (const type of Object.values(house.envelope.windowTypes))
      Object.assign(type, { assembledSolarFactors, bareLight })
    return house
  }
  it('gives the same three figures as the example house of the same size', { timeout: 60000 }, async () => {
    // One level of 10 × 8 m inside under a flat roof, with the windows of the example on the same sides.
    const own = { width: 10.7, depth: 8.7, roof: 'flat', area: 76, rooms: 4 },
      plain = declare(defaults),
      house = withoutProducts(declare(describedInputs(own)), plain),
      total = windows => windows.reduce((sum, { areaM2 }) => sum + areaM2, 0),
      climate = teachingClimate(siteOf(plain))
    expect(measureShape(house.shape).windowsM2).toBeCloseTo(total(plain.envelope.windows), 9)
    const [a, b] = [
      await simulate(compile(plain, climate)),
      await simulate(prepare(house, teachingClimate(siteOf(house))))
    ]
    // The windows lie lower or higher in the wall, and the rooms ask for 105 m³/h in place of 90.
    for (const key of ['bbio', 'dh', 'cep']) expect(Math.abs(b[key].value / a[key].value - 1), key).toBeLessThan(0.08)
  })
  it('counts the assumed glazing, door, shutter boxes and sills, and names them', () => {
    const { envelope, shape } = declare(describedInputs({})),
      { netM2, along } = {
        netM2: measureShape(shape).walls.reduce((sum, wall) => sum + wall.netM2, 0),
        along: shape.levels[0].openings.reduce((sum, { widthM }) => sum + widthM, 0)
      }
    // A door of 1.94 m² at 1.1, boxes of 0.3 m at 0.8 and sills at 0.04 W/(m·K), in walls at 0.22 W/(m²·K).
    const more = 1.94 * (1.1 - 0.22) + along * (0.3 * (0.8 - 0.22) + 0.04)
    expect(envelope.wall.uValue).toBeCloseTo(0.22 + more / netM2, 9)
    expect(envelope.wall.source).toMatch(/door of 1.94 m².*shutter boxes.*window sills/)
    for (const { assembledSolarFactors, bareLight } of Object.values(envelope.windowTypes)) {
      for (const { sw1, sw2 } of Object.values(assembledSolarFactors)) {
        expect(sw1 + sw2).toBeLessThan(0.54 * 0.95)
        expect(sw1 + sw2).toBeGreaterThan(0.54 * 0.5)
      }
      expect(bareLight.tliSp).toBeLessThan(0.67 * 0.95)
    }
    const bare = declare({ ...describedInputs({}), shutters: false })
    expect(bare.envelope.wall.uValue).toBeCloseTo(0.22 + (1.94 * (1.1 - 0.22) + along * 0.04) / netM2, 9)
    // The example keeps its own.
    expect(declare(defaults).envelope.wall.uValue).toBe(0.22)
  })
  it('asks how far the house stands from a joined one, and shows it', () => {
    const own = { width: 8, depth: 10, storeys: 'two', rightBeside: 'joined' },
      of = more => describedBy({ own: write({ ...own, ...more }) })
    // In line, as in every house saved before the question.
    expect(of({ rightShift: 0 }).shape).toEqual(of({}).shape)
    // Set back by 2 m: our wall is free behind, and the other house stands out in front.
    const back = of({ rightShift: 2 }),
      front = of({ rightShift: -2 })
    expect(back.shape.sides[1].neighbour).toMatchObject({ startM: -2, widthM: 10 })
    expect(front.shape.sides[1].neighbour).toMatchObject({ startM: 2, widthM: 10 })
    const wall = ({ surfaces }) => surfaces.walls.find(({ sideId }) => sideId === 'right').grossM2
    expect(wall(back)).toBeCloseTo(1.65 * 2.5, 9)
    expect(wall(front)).toBeCloseTo(wall(back), 9)
    // The left side runs from the back to the front.
    expect(of({ leftBeside: 'joined', leftShift: 2 }).shape.sides[3].neighbour).toMatchObject({ startM: 2, widthM: 10 })
    expect([...shapeMassing(back.shape).joinedSpan]).toEqual([[1, [-2, 8]]])
    expect([...shapeMassing(front.shape).joinedSpan]).toEqual([[1, [2, 12]]])
    expect(objection({ ...own, rightShift: 9.5 })).toMatch(/Au plus 9(,0)?\sm/)
    // Without the joined house the answer waits.
    expect(of({ rightBeside: 'open', rightShift: 9.5 }).shape.sides[1]).toEqual({ id: 'right', beyond: 'OUTSIDE' })
    // The wall that goes on has 0.132, and the front that meets the other house 0.213.
    const { junctions } = declare(describedInputs({ ...own, rightShift: 2 })).envelope
    expect(junctions.partyWallStep.psiValue).toBeCloseTo((0.198 + 0.066) / 2, 9)
    expect(junctions.partyWallRecess.psiValue).toBeCloseTo((0.162 + 0.264) / 2, 9)
  })
  it('asks the living room for a stove, and fills the floors with the other rooms', () => {
    const own = { width: 11, depth: 9, area: 85, rooms: 4, wet: 'one' },
      roomsOf = more => {
        const { emitter } = declare({ ...describedInputs({ ...own, ...more }), heat: 'pellet', water: 'heat-pump' })
          .installation.pelletHeatingInstallation
        return emitter
      },
      area = ({ rooms }, part) => rooms.filter(room => room.part === part).reduce((sum, { areaM2 }) => sum + areaM2, 0)
    // The median of 1,178 projects between 70 and 90 m².
    expect(settle(own).living).toBe(35)
    expect(area(roomsOf({}), 'A')).toBeCloseTo(35, 9)
    const asked = roomsOf({ living: 48 })
    expect(area(asked, 'A')).toBe(48)
    expect(asked.rooms.reduce((sum, { areaM2 }) => sum + areaM2, 0)).toBeCloseTo(85, 9)
    // The 37 m² left go to three bedrooms, a bathroom and a WC as 33 : 6 : 2.
    expect(asked.electricBath.rooms[0].areaM2).toBeCloseTo((37 * 6) / 41, 9)
    // 85 − 3 × 7 − 3 − 1.
    expect(settle({ ...own, living: 90 }).living).toBe(60)
    // Upstairs nothing changes, and a ground floor without another room has a hall.
    const two = { ...own, storeys: 'two', width: 8, depth: 7, rooms: 3, wet: 'shared', living: 30 },
      { rooms } = roomsOf(two)
    expect(rooms.find(({ roomId }) => roomId === 'hall').areaM2).toBeCloseTo(42.5 - 30, 9)
    // Another heating does not know it.
    const pump = more => JSON.stringify(declare(describedInputs({ ...own, ...more })).installation)
    expect(pump({ living: 48 })).toBe(pump({}))
  })
  it('heats the water with the sun, and says that this heat is not bought', { timeout: 120000 }, async () => {
    const run = await yearOf({ heat: 'panels', water: 'solar' }),
      tank = await yearOf({ heat: 'panels', water: 'tank' }),
      f = annual(run),
      year = run.report.finalEnergy.detail.annual.solarWaterHeater
    expect(f.sunHeat).toBeCloseTo(year.sunHeatWh, 0)
    expect(f.air).toBe(0)
    // Only the pump uses electricity that heats nothing.
    expect(f.spent).toBeCloseTo(year.pumpWh, 0)
    expect(f.water).toBeCloseTo(year.sunHeatWh + year.backupHeatWh, 0)
    expect(annual(tank).sunHeat).toBe(0)
    expect(causeOf('water', tank, run, 'cep').words).toContain('chaleur du soleil')
    // From a heat pump to the sun: not every kWh of heat has to be bought.
    const pump = await yearOf({})
    expect(causeOf('heat', pump, run, 'cep').words).not.toContain('toute la chaleur est achetée')
    expect(lessonFor('heat', 'cep', pump, run)?.id).not.toBe('pump')
  })
  it('puts the tank in the garage of a plan, only where there is one', async () => {
    const mine = { ...describedInputs({ plan: withGarage, storeys: 'two', area: 98 }), heat: 'panels', water: 'tank' },
      without = { ...describedInputs({ storeys: 'two' }), heat: 'panels', water: 'tank' },
      ids = inputs => offers('water', inputs).map(({ patch }) => patch.water),
      tankOf = inputs => declare(inputs).installation.domesticHotWater
    expect(ids(mine)).toEqual([
      'same',
      'heat-pump',
      'heat-pump-extract',
      'heat-pump-garage',
      'tank',
      'tank-garage',
      'solar',
      'gas'
    ])
    expect(ids(without)).toEqual(['same', 'heat-pump', 'heat-pump-extract', 'tank', 'solar', 'gas'])
    expect(refusal({ ...without, water: 'tank-garage' })).toContain('garage')
    expect(refusal({ ...defaults, heat: 'panels', water: 'tank-garage' })).toContain('garage')
    // The same tank in both places. The method has no default for the pipe in the garage: 3 m is a value of the page.
    const { location, secondary, ...inGarage } = tankOf({ ...mine, water: 'tank-garage' }),
      inside = tankOf(mine)
    expect(location).toBe('GARAGE')
    expect(secondary).toEqual({ ...inside.secondary, outsidePipe: { length: 3 } })
    expect({ ...inGarage, location: inside.location, secondary: inside.secondary }).toEqual(inside)
    // A garage taken off the plan takes its tank into the house, and another heating keeps the tank where it stands.
    expect(allowed({ ...without, water: 'tank-garage' })).toMatchObject({ heat: 'panels', water: 'tank' })
    const to = offers('heat', { ...mine, water: 'heat-pump-garage' }).find(({ patch }) => patch.heat === 'logs')
    expect(to.patch.water).toBe('tank-garage')
    // The page offers no hours there: a night can be too short for a tank in the cold.
    expect(
      tankOf({ ...mine, own: write({ ...describedBy(mine).own, recharge: 'night' }), water: 'tank-garage' }).controller
        .programming
    ).toBe('PERMANENT')
    expect(garageWords('heat-pump-garage')).toMatch(/air froid.*consommation serait plus haute/)
    expect(garageWords('tank-garage')).not.toContain('air froid')
    expect(garageDetail('heat-pump-garage')).toContain('ventilateur')
    expect(garageDetail('tank-garage')).not.toContain('ventilateur')
    const [here, there] = await Promise.all(
      ['tank', 'tank-garage'].map(water => {
        const house = declare({ ...mine, water })
        return simulate(prepare(house, teachingClimate(siteOf(house))), {})
      })
    )
    expect(there.cep.value).toBeGreaterThan(here.cep.value)
  }, 60000)
  it('offers the water heater on extracted air where the ventilation extracts, with the values of one product', async () => {
    const mine = { ...describedInputs({}), heat: 'panels', water: 'heat-pump-extract' },
      waterOf = inputs => declare(inputs).installation.domesticHotWater
    expect(refusal(mine)).toBeUndefined()
    expect(refusal({ ...mine, vent: 'recovery' })).toContain('avant ou après')
    expect(allowed({ ...mine, vent: 'recovery' })).toMatchObject({ water: 'heat-pump', vent: 'recovery' })
    // Its air is no reason to change the ventilation of the house.
    expect(waterBy('heat-pump-extract', { ...mine, water: 'tank', vent: 'recovery' }, true)).toBeUndefined()
    expect(questionsOf('water', mine)[0].answers.map(({ name, on }) => [name, on])).toEqual([
      ['air extérieur', false],
      ['air extrait de la maison', true]
    ])
    // Between the tests at 100 and 222.8 m³/h, by hand: 4.81 + 0.52 × 61.4 / 122.8 = 5.07.
    expect(machineAt(161.4)).toEqual({ cop: 5.07, absorbedW: 140, loss: 2.25 })
    expect(machineAt(20).cop).toBe(4.49)
    expect(machineAt(500).cop).toBeCloseTo(5.33, 9)
    expect(waterOf(mine).generator).toMatchObject({
      upstreamSource: 'EXTRACT_AIR',
      performance: { status: 'JUSTIFIED' }
    })
    // Five main rooms: 17.8 + 9 × 3 / 5 W. The words give the fan of the calculation.
    expect(declare(mine).ventilation.fanBaseW).toBeCloseTo(23.2, 9)
    expect(equipmentWords('vent', mine)[1]).toContain('23 W')
    expect(declare({ ...mine, water: 'tank' }).ventilation.fanBaseW).toBeLessThan(10)
    for (const vent of ['fixed', 'hygro']) {
      const inputs = { ...mine, vent },
        house = declare(inputs),
        report = await simulate(prepare(house, teachingClimate(siteOf(house))), {}),
        { answers, floors } = describedBy(inputs),
        flow = fanFlow({ ...answers, floors }, vent)
      expect(Math.abs(flow / report.extractions[0].fanM3PerHour - 1)).toBeLessThan(vent === 'fixed' ? 0.01 : 0.25)
    }
  }, 60000)
  it('shows the heat that comes from the extracted air apart from that of the outside air', async () => {
    const both = await yearOf({ heat: 'pump', water: 'heat-pump-extract' }),
      outdoor = await yearOf({ heat: 'pump', water: 'heat-pump' }),
      f = annual(both),
      heater = both.report.finalEnergy.detail.annual.thermodynamicWaterHeater
    expect(f.houseAir).toBeCloseTo(heater.suppliedCharge - heater.consumed, 0)
    expect(f.air).toBeGreaterThan(f.houseAir)
    expect(annual(outdoor).houseAir).toBe(0)
    expect(causeOf('water', outdoor, both, 'cep').words).toContain('à l’air que la ventilation sort de la maison')
    expect(causeOf('water', both, outdoor, 'cep').words).not.toContain('ventilation sort')
  }, 60000)
  it('keeps the kit of the solar water heater in a described house, and lets the heating follow while it is free', () => {
    const mine = describedInputs({ storeys: 'two' }),
      sun = { heat: 'panels', water: 'solar' }
    expect(waterBy('solar', mine, true)).toEqual(sun)
    expect(waterBy('solar', mine, false)).toBeUndefined()
    const { domesticHotWater } = declare({ ...mine, ...sun }).installation
    expect(domesticHotWater.kind).toBe('SOLAR_STORAGE')
    expect(domesticHotWater.generator).toEqual(declare({ ...defaults, ...sun }).installation.domesticHotWater.generator)
    expect(domesticHotWater.controller.programming).toBe('PERMANENT')
    expect(refusal({ ...mine, water: 'solar' })).toContain('radiateurs électriques')
  })
  describe('a choice in two steps', () => {
    const ids = (key, inputs, seen) => kindsOf(key, inputs, seen).map(({ id }) => id),
      house = described => ({ ...describedInputs({ storeys: 'two', ...described }) })
    it('gives the kinds first and every version of the calculation under one of them', () => {
      expect(ids('heat', defaults)).toEqual(['pump', 'gas', 'stove', 'electric'])
      expect(ids('water', house())).toEqual(['same', 'heat-pump', 'tank', 'solar', 'gas'])
      expect(ids('shutters', house())).toEqual(['yes', 'no'])
      expect(ids('wall', defaults)).toEqual(choices('wall', defaults).map(({ id }) => id))
      for (const [key, inputs] of [
        ['heat', house()],
        ['water', { ...house({ plan: withGarage, area: 98 }), heat: 'panels', water: 'tank' }],
        ['shutters', house()]
      ]) {
        const found = new Set(),
          visit = seen => {
            if (found.has(seen[key])) return
            found.add(seen[key])
            for (const { patch } of [
              ...kindsOf(key, inputs, seen),
              ...questionsOf(key, inputs, seen).flatMap(q => q.answers)
            ])
              visit({ ...inputs, ...patch })
          }
        visit(inputs)
        for (const { patch } of choices(key, inputs)) expect(found).toContain({ ...inputs, ...patch }[key])
      }
    })
    it('asks where the tank is only beside a garage, and no more of a gas boiler', () => {
      const tank = { heat: 'panels', water: 'tank' }
      expect(questionsOf('water', { ...house(), ...tank })).toEqual([])
      expect(questionsOf('water', { ...house({ plan: withGarage, area: 98 }), ...tank })).toHaveLength(1)
      expect(questionsOf('heat', { ...defaults, heat: 'gas' })).toEqual([])
      expect(questionsOf('shutters', defaults)).toEqual([])
    })
    it('shows a machine that is not on offer when a file has it', () => {
      const inputs = { ...defaults, heat: 'pump-default' }
      expect(ids('heat', inputs)).toHaveLength(4)
      expect(phraseOf('heat', inputs).said).toContain('sans certificat')
      expect(phraseOf('water', { ...defaults, water: 'heat-pump-only' }).said).toContain('sans appoint')
    })
    it('leaves nothing open in the example of the page, which is known in full', () => {
      const changed = { ...opened, heat: 'panels', water: 'heat-pump' }
      expect(phraseOf('heat', changed).assumed).toBe('')
      expect(questionsOf('heat', changed).every(({ assumed }) => !assumed)).toBe(true)
      expect(undecided(changed)).toEqual([])
    })
    it('starts from the first version that can be calculated', () => {
      const cooled = { ...defaults, heat: 'panels', water: 'heat-pump', cooling: true, vent: 'hygro' },
        pump = kindsOf('heat', cooled).find(({ id }) => id === 'pump')
      expect(pump.blocked).toBeUndefined()
      expect(refusal({ ...cooled, ...pump.patch })).toBeUndefined()
    })
    it('remembers what is known of a kind and leaves the rest open', () => {
      const start = house(),
        all = stillOpen('heat', start).length,
        take = (seen, patch, at) => {
          const after = { ...seen, ...patch }
          return { ...after, own: answered('heat', seen, after, at) }
        },
        known = inputs => read(inputs.own),
        pump = take(start, { heat: 'pump' }, 0)
      expect(known(pump)).toMatchObject({ partly: { heat: [0] } })
      expect(phraseOf('heat', pump)).toEqual({
        kind: 'pompe à chaleur',
        said: '',
        assumed: 'air extérieur, radiateurs'
      })
      const open = stillOpen('heat', pump).map(({ patch }) => patch.heat ?? pump.heat)
      expect(open.length).toBeLessThan(all)
      expect(open).toContain('ground')
      expect(open).not.toContain('gas')
      expect(undecided(pump)).toContain('heat')
      const ground = take(pump, { heat: 'ground' }, 1)
      expect(known(ground).partly).toEqual({ heat: [0, 1] })
      const whole = take(ground, {}, 2)
      expect(known(whole).partly).toBeUndefined()
      expect(known(whole).decided).toContain('heat')
      expect(undecided(whole)).not.toContain('heat')
      // One question open again: the floor of it can be cooled.
      expect(known(take(whole, { heat: 'ground-floor' }, 2)).partly).toEqual({ heat: [0, 1, 2] })
      // Another kind knows nothing of the answers of the first one, and a boiler has no more to ask.
      expect(known(take(whole, { heat: 'pellet' }, 0)).partly).toEqual({ heat: [0] })
      expect(known(take(pump, { heat: 'gas' }, 0)).decided).toContain('heat')
      expect(signature(pump)).toBe(signature(start))
      expect(() => read('{"partly":{"heat":[7]}}')).toThrow('partly')
      expect(() => read('{"partly":{"bay":[0]}}')).toThrow('partly')
    })
  })
  describe('a heat pump on the ground', () => {
    it('is an answer under the heat pump, and what it heats is the next question', () => {
      const inputs = { ...defaults, heat: 'ground' },
        heatsAt = (at, before, seen) =>
          questionsOf('heat', before, seen)
            .find(question => question.at === at)
            .answers.map(({ patch }) => patch.heat ?? before.heat)
      expect(heatsAt(1, defaults, defaults)).toEqual(['pump', 'ground'])
      expect(heatsAt(2, defaults, inputs)).toEqual(['ground', 'ground-floor'])
      const floor = { ...defaults, heat: 'ground-floor' }
      expect(heatsAt(3, defaults, floor)).toEqual(['ground-floor', 'ground-cooled'])
      // The other source keeps what it heats.
      expect(heatsAt(1, defaults, floor)).toEqual(['floor', 'ground-floor'])
      const cooled = { ...defaults, cooling: true }
      expect(questionsOf('heat', cooled, { ...cooled, heat: 'ground-floor' })[2].answers[1].blocked).toContain(
        'sans climatisation'
      )
      expect(offers('water', inputs).find(({ patch }) => patch.water === 'tank').blocked).toContain('géothermique')
    })
    it('takes its heat from the ground in every picture, and says so', { timeout: 60000 }, async () => {
      const [air, ground] = [await yearOf({}), await yearOf({ heat: 'ground' })],
        flows = annual(ground)
      expect(annual(air).ground).toBe(0)
      expect(flows.air).toBe(0)
      expect(flows.ground).toBeGreaterThan(1e6)
      // The picture has a difference: the heat out of the ground, less what the pump and the machine use beside the compressor.
      const taken = sum(ground.curves.energy.ground)
      expect(flows.ground).toBeLessThan(taken)
      expect(flows.ground).toBeGreaterThan(0.85 * taken)
      expect(causeOf('heat', air, ground, 'cep').words).not.toContain('Elle prend')
      const bare = await yearOf({ heat: 'panels', water: 'tank' })
      expect(causeOf('heat', ground, bare, 'cep').words).toContain('au sol')
      expect(causeOf('heat', ground, bare, 'cep').words).not.toContain('à l’air')
    })
    it('cools the floor without calling it air conditioning or a saving', { timeout: 60000 }, async () => {
      const inputs = { heat: 'ground-cooled' },
        [plain, cooled] = [await yearOf({ heat: 'ground-floor' }), await yearOf(inputs)],
        [before, after] = [plain, cooled].map(run => figuresOf(run.report).values)
      expect(after.bbio).toBe(before.bbio)
      expect(after.dh).toBeLessThan(before.dh)
      expect(cooled.curves.floor.cold.some(value => value > 0)).toBe(true)
      expect(plain.curves.floor).toBeUndefined()
      // Nothing under the name of air conditioning, and more electricity rather than less.
      expect(annual(cooled).used.cooling).toBe(0)
      expect(annual(cooled).used.fans).toBeGreaterThan(annual(plain).used.fans)
      expect(annual(cooled).bought).toBeGreaterThan(annual(plain).bought)
      expect(after.cep).toBeLessThan(before.cep)
      const { words } = causeOf('heat', plain, cooled, 'cep')
      expect(words).toContain('forfait')
      expect(words).not.toMatch(/climatiseur|économi/)
      const note = noteUnder('heat', { ...defaults, ...inputs }, () => {}, plain, cooled)
      expect(note).toContain('pas une climatisation')
      expect(note).toContain('du sol et de la sonde, supposés ici')
      expect(note).toContain('forfait d’été, pas par une économie')
      expect(noteUnder('heat', { ...defaults, ...inputs }, () => {})).not.toContain('forfait')
      expect(note).toContain('n’est pas calculée')
    })
    it('compares with shallow ground as the example of the library does', { timeout: 60000 }, async () => {
      for (const { groundC, dh } of libraryExample) {
        const house = exampleGroundCooling(),
          { hp } = house.installation
        if (groundC) [hp.groundSource.minimumGroundC, hp.groundSource.maximumGroundC] = groundC
        else delete hp.groundCooling
        const report = await simulate(compile(house, teachingClimate(siteOf(house))), { indicators: ['dh'] })
        expect(Math.round(report.dh.value)).toBe(dh)
      }
    })
    it('speaks of the summer allowance only where Cep falls by it', () => {
      const run = (allowance, value) => ({
          report: {
            cep: {
              ...{ status: 'computed', value },
              detail: { coolingForfait: { finalKwhPerM2: allowance }, byCarrier: { electricity: { factor: 2.3 } } }
            }
          }
        }),
        warm = run(2, 60)
      // 2 × 2.3 = 4.6 less allowance, with purchases that rise by 0.6.
      expect(allowanceWords(warm, run(0, 56))).toBe(
        ' Le Cep baisse par le forfait d’été, pas par une économie d’électricité.'
      )
      // The purchases fall as well.
      expect(allowanceWords(warm, run(0, 50))).toContain('en partie')
      // Cep rises, the allowance stays, or there is nothing to compare with.
      for (const [before, after] of [
        [warm, run(0, 61)],
        [warm, run(2, 58)],
        [run(0, 60), run(0, 58)],
        [undefined, warm],
        [warm, undefined]
      ])
        expect(allowanceWords(before, after)).toBe('')
    })
    it('cools a slab of another size with pipes in proportion', () => {
      const water = inputs => declare({ ...defaults, heat: 'ground-cooled', ...inputs }).installation.hp.groundCooling
      expect(water({}).floor.exchangeWPerK).toBe(300)
      expect(water({ size: 152 }).floor.exchangeWPerK).toBe(600)
      // Two floors: only the slab of the ground floor has pipes.
      expect(water({ example: 'pitched' }).floor.exchangeWPerK).toBe(150)
    })
  })
  it('shows the air and the electricity of each fan of a declaration', { timeout: 60000 }, async () => {
    const house = exampleHouse('electric'),
      { basis, wetRoomInventory, inlets, extract, fans, productReference } = house.ventilation,
      system = (id, serves, flow, power) => ({
        ...{ id, kind: 'FIXED_SINGLE_FLOW', serves, productReference },
        extract: { ...extract, baseFlowM3PerHour: flow, peakFlowM3PerHour: flow },
        fans: { ...fans, baseW: power, peakW: power }
      })
    house.ventilation = {
      ...{ kind: 'SEVERAL_SINGLE_FLOW', basis, wetRoomInventory, inlets },
      systems: [
        system('ducted', ['KITCHEN', 'SEPARATE_WC'], 75, 15),
        system('bathroom', ['BATHROOM_WITHOUT_WC'], 15, 3)
      ]
    }
    const study = compile(house, teachingClimate(siteOf(house))),
      { hours, ...report } = await simulate(study, { hours: 'all' }),
      listed = fansOf({ house, report })
    expect(air({ house, report }).props.title).toBe('L’air de chaque ventilateur')
    expect(listed.map(({ name }) => name)).toEqual(['Cuisine, WC', 'Salle de bains'])
    // A full declaration does not say the rooms.
    expect(fansOf({ house: declaration(study), report }).map(({ name }) => name)).toEqual([
      'Ventilateur 1',
      'Ventilateur 2'
    ])
    expect(listed[0].electricityKWh).toBeCloseTo(5 * listed[1].electricityKWh, 6)
    // The hours of the year count the same electricity.
    const drawn = hours.energy.reduce((sum, { electricityWh }) => sum + electricityWh.ventilationAuxiliary, 0) / 1000
    expect(listed.reduce((sum, { electricityKWh }) => sum + electricityKWh, 0)).toBeCloseTo(drawn, 6)
  })
  it('tells a house that only blows air in from one that takes it out', { timeout: 60000 }, async () => {
    const house = exampleHouse('electric'),
      source = 'Invented for this test',
      { basis, wetRoomInventory, extract } = house.ventilation,
      titled = report => air({ house, report }).props.title,
      extracted = await simulate(compile(house, teachingClimate(siteOf(house))))
    expect(titled(extracted)).toBe('L’air du ventilateur')
    house.ventilation = {
      ...{ kind: 'FIXED_SUPPLY_FLOW', basis, wetRoomInventory, productReference: source, preheater: 'NONE' },
      supply: {
        ...{ baseFlowM3PerHour: 90, peakFlowM3PerHour: 90, overrun: 'UNCERTIFIED', leakageClass: 'A' },
        ...{ ducts: extract.ducts, outsideDuctResistanceM2KPerW: 0.6, reference: source }
      },
      ...{ ductAmbientReductionFactor: 1, ductAmbientReference: source },
      fans: { baseW: 18, peakW: 42, peakHoursPerWeek: 14, reference: source },
      outlets: { moduleM3PerHour: 120, reference: source }
    }
    house.scenario.actualEquipment.ventilation = 'FIXED_SUPPLY_FLOW'
    for (const start of [house.initial.thC, ...house.initial.thDStartupSeeds]) start.previousSupplyDensityKgPerM3 = 1.2
    const blown = await simulate(compile(house, teachingClimate(siteOf(house))))
    expect(blown.supply.electricityKWh).toBeGreaterThan(0)
    expect(blown.extractions).toBeUndefined()
    expect(titled(blown)).toBe('L’air insufflé')
  })
  describe('one air unit in the living room', () => {
    it('lets the rooms out of reach give way to larger bathrooms', () => {
      const of = baths => ({
          ...describedInputs({ plan: withGarage, storeys: 'two', rooms: 5, area: 118, apart: 40, baths }),
          heat: 'air-living',
          water: 'tank'
        }),
        apart = baths => describedBy(of(baths)).answers.apart
      expect(apart(12)).toBe(40)
      // 118 m² less a living room of 40 m² and these bathrooms.
      expect(apart(39)).toBeCloseTo(39, 6)
      const house = declare(of(39))
      expect(() => prepare(house, teachingClimate(siteOf(house)))).not.toThrow()
    })
    const unit = { heat: 'air-living', water: 'heat-pump' },
      mine = own => ({ ...describedInputs(own), ...unit }),
      roomsOf = inputs => declare(inputs).installation.rooms,
      sizes = ({ floors }) =>
        floors.map(floor =>
          [floor.partAM2, floor.partBM2, floor.bathroomsM2, floor.outOfReachM2].map(m2 => +m2.toFixed(6))
        )
    it('starts from the rooms and the heat loss of the library example', () => {
      const inputs = { ...defaults, ...unit },
        cold = coldOf(inputs)
      expect(sizes(roomsOf(inputs))).toEqual([[35, 35, 6, 0]])
      // Walls 72 × 0.22, windows 18 × 1.25, roof 80 × 0.11, slab 80 × 0.17, bridges 36 × (0.18 + 0.12) + 10 × 0.08,
      // 90 m³/h of ventilation, and a third of 0.5 × (72 + 18 + 80) m³/h of leaks at 0.34 Wh/(m³·K).
      expect(cold.lossWPerK).toBeCloseTo(15.84 + 22.5 + 8.8 + 13.6 + 11.6 + 0.34 * (90 + (0.5 * 170) / 3), 6)
      // The library example has 1300 W for the same rooms.
      expect(cold.needW).toBe(Math.round((cold.lossWPerK * 25.5 * 35) / 76 / 10) * 10)
      expect(Math.abs(cold.needW / 1300 - 1)).toBeLessThan(0.03)
      expect(cold.helps).toBe(true)
      expect(coldOf(defaults)).toBeUndefined()
    })
    it('leaves whole bedrooms of a large house to their heaters', () => {
      // 120 m²: scale 120/76. The living room, the WC and two bedrooms have 93.2 m², a third would make 110.5.
      const [[living, helped, baths, apart]] = sizes(roomsOf({ ...defaults, ...unit, size: 120 }))
      expect(living + helped).toBeCloseTo((59 * 120) / 76, 5)
      expect(apart).toBeCloseTo((11 * 120) / 76, 5)
      expect(living + helped + baths + apart).toBeCloseTo(120, 5)
      expect(refusal({ ...defaults, ...unit, size: 120 })).toBeUndefined()
      // The garage house of a plan and every other described house: the floors stay full, and the unit within 100 m².
      for (const own of [
        {},
        { storeys: 'two' },
        { storeys: 'slopes' },
        { storeys: 'two', width: 14, depth: 12, rooms: 2 },
        { storeys: 'two', width: 14, depth: 12, rooms: 7, wet: 'two-two' }
      ]) {
        const { floors } = describedBy(mine(own)),
          list = sizes(roomsOf(mine(own)))
        list.forEach((rooms, i) => expect(total(rooms), JSON.stringify(own)).toBeCloseTo(floors[i], 4))
        expect(total(list.map(([a, b]) => a + b))).toBeLessThanOrEqual(100 + 1e-6)
        expect(list.flat().every(m2 => m2 >= 0)).toBe(true)
      }
    })
    it('takes what the visitor knows of the rooms and of the cold', () => {
      const own = { storeys: 'two', baths: 12, apart: 20, cold: 1500 },
        rooms = roomsOf(mine(own)),
        list = sizes(rooms)
      expect(total(list.map(([, , baths]) => baths))).toBeCloseTo(12, 5)
      expect(list.map(([, , , apart]) => apart)).toEqual([0, 20])
      expect(rooms.partANeedAtBaseW).toBe(1500)
      expect(assumed(mine({}))).toBe(assumed({ ...mine({}), heat: 'air' }) + 4)
      expect(assumed(mine(own))).toBe(assumed(mine({ storeys: 'two' })) - 3)
      // Another heating does not know them.
      const pump = more => JSON.stringify(declare(describedInputs(more)))
      expect(pump(own)).toBe(pump({ storeys: 'two' }))
      const limits = airLimits({ rooms: 4, wet: 'one', floors: [120], living: 40 })
      expect(limits.apart.least).toBe(14)
      expect(airRooms({ rooms: 4, wet: 'one', floors: [120], living: 40, baths: 6, apart: 14 })).toEqual([
        { living: 40, helped: expect.closeTo(60, 9), baths: expect.closeTo(6, 9), apart: 14 }
      ])
    })
    it('says so where the unit is too weak, and the electricity jumps there', { timeout: 120000 }, async () => {
      const { unitW } = coldOf(mine({})),
        limit = Math.floor(unitW / 1.3 / 10) * 10,
        [strong, weak] = [limit, limit + 10].map(cold => mine({ cold }))
      expect([strong, weak].map(inputs => coldOf(inputs).helps)).toEqual([true, false])
      expect(unitWords(coldOf(strong))).toContain('aide aussi les autres pièces')
      expect(unitWords(coldOf(weak))).toContain('trop juste')
      // Less than the living room needs is not just enough.
      expect(unitWords(coldOf(mine({ cold: 9000 })))).toContain('trop peu')
      // The rule and the jump stand in the calculation.
      for (const inputs of [strong, weak]) {
        expect(unitWords(coldOf(inputs))).not.toMatch(/1,3 fois|d’un coup/)
        expect(limitWords(coldOf(inputs))).toMatch(/1,3 fois.*d’un coup/)
      }
      const outOfReach = own => unitWords(coldOf(mine(own))).includes('hors de sa portée')
      expect([{ apart: 0 }, { storeys: 'two', apart: 20 }].map(outOfReach)).toEqual([false, true])
      const heating = async inputs => {
        const house = declare(inputs),
          report = await simulate(prepare(house, teachingClimate(siteOf(house))), {})
        return report.finalEnergy.detail.annual
      }
      const [a, b] = [await heating(strong), await heating(weak)]
      expect(b.airToAirHeatPump.supplied).toBeLessThan(0.8 * a.airToAirHeatPump.supplied)
      expect(b.electricHeaters.partB.supplied).toBeGreaterThan(1.3 * a.electricHeaters.partB.supplied)
      expect(coldIn({})).toBeUndefined()
    })
  })
  it('takes usual junctions, each with its source', () => {
    const of = (own, more) => declare({ ...describedInputs(own), ...more }).envelope.junctions
    const psi = (...given) =>
      Object.fromEntries(Object.entries(of(...given)).map(([kind, { psiValue }]) => [kind, psiValue]))
    // 9 × 8 m outside is 8.3 × 7.3 m inside: two gables of 7.3 m in an edge of 31.2 m.
    const two = { storeys: 'two', width: 9, depth: 8 }
    expect(psi(two)).toEqual({
      wallRoof: expect.closeTo(0.04 + (0.03 * 14.6) / 31.2, 9),
      wallFloor: 0.16,
      outsideCorner: 0.02,
      insideCorner: 0.16,
      intermediateFloor: 0.26,
      ridge: 0.05
    })
    // An L without its corner of 3 × 2 m has two wings, which end in gables of 5.3 m.
    const cut = { ...two, corner: 'back-left', cutWidth: 3, cutDepth: 2 }
    expect(psi(cut).wallRoof).toBeCloseTo(0.04 + (0.03 * 10.6) / 31.2, 9)
    // The library finds the same ends in the area of the slopes.
    const { atticOuterM2, footprintM2 } = measureShape(shapeOf(settle({ ...cut, pitch: 45 })))
    expect(atticOuterM2).toBeCloseTo(footprintM2 * Math.SQRT2 + (2 * 5.3 ** 2) / 4, 9)
    // Slopes of 45° over 9.3 × 7.3 m: eaves of 9.3 m and four edges of 3.65 × √2 m.
    const edges = 4 * 3.65 * Math.SQRT2
    expect(psi({ storeys: 'slopes', width: 10, depth: 8, pitch: 45 }).wallRoof).toBeCloseTo(
      (0.04 * 18.6 + 0.07 * edges) / (18.6 + edges),
      9
    )
    expect(psi({ ...two, roof: 'flat' }).wallRoof).toBe(0.18)
    expect([1, 2, 3, 4, 5].map(inertia => psi(two, { inertia }).intermediateFloor)).toEqual([
      0.16, 0.16, 0.26, 0.26, 0.26
    ])
    // Between two houses: half of 0.39 at the fronts, half of 0.215 under an attic. What is left of the roof is eaves.
    const row = { ...two, leftBeside: 'joined', rightBeside: 'joined' }
    expect(psi(row)).toMatchObject({ partyWallCorner: 0.195, partyWallRoof: 0.1075, wallFloor: 0.16, wallRoof: 0.04 })
    expect(psi(row)).not.toHaveProperty('partyWallFloor')
    // One gable of 7.3 m in an open edge of 23.9 m.
    expect(psi({ ...two, leftBeside: 'joined' }).wallRoof).toBeCloseTo(0.04 + (0.03 * 7.3) / 23.9, 9)
    expect(psi({ ...row, roof: 'flat' }).partyWallRoof).toBe(0.01)
    expect(psi({ ...row, storeys: 'slopes' })).toMatchObject({
      partyWallRoof: 0.025,
      wallRoof: expect.closeTo(0.04, 9)
    })
    for (const { source } of [...Object.values(of(two)), ...Object.values(of(row))])
      expect(source).toMatch(/Th-U 5\/5.* p\. \d+|Avis Technique|of our own/)
  })
  // Worked out by hand from the tables of Annexe IV. 1.2 × 1.2 m: Ks = 0.6 / 0.2 = 3 and K = 0.6 / 0.35 = 1.714.
  it.each([
    // South, winter: 0.55 × (0.65 + 0.6 × 0.25) + 0.45 × (0.55 + 0.6 × 0.25) × 0.95.
    [
      'south',
      0,
      {},
      0.55 * 0.8 + 0.45 * 0.7 * 0.95,
      0.4 * 0.52 * 0.9 + 0.6 * 0.7 * 0.95,
      0.5 * (0.45 + 0.25 * 0.7143) + 0.5 * (0.5 + 0.2 * 0.7143)
    ],
    [
      'west',
      90,
      {},
      0.95 * (0.45 * 0.65 + 0.55 * 0.7),
      0.95 * (0.45 * 0.65 + 0.55 * 0.7),
      0.4 * (0.55 + 0.2 * 0.7143) + 0.6 * (0.5 + 0.2 * 0.7143)
    ],
    [
      'north',
      180,
      {},
      0.95 * (0.05 * 0.14 + 0.95 * 0.7),
      0.95 * (0.05 * 0.14 + 0.95 * 0.7),
      0.05 * (0.15 + 0.15 * 0.7143) + 0.95 * (0.5 + 0.2 * 0.7143)
    ],
    [
      'south of a cooled house',
      360,
      { cooled: true },
      0.95 * (0.55 * 0.68 + 0.45 * 0.7),
      0.4 * 0.52 * 0.9 + 0.6 * 0.7 * 0.95,
      0.5 * (0.45 + 0.25 * 0.7143) + 0.5 * (0.5 + 0.2 * 0.7143)
    ],
    ['south beside an inside corner', 0, { corner: true }, 0.55 + 0.45 * 0.95, 0.4 * 0.9 + 0.6 * 0.95, 1]
  ])('takes the shade of the wall around a window to the %s', (_, towards, more, winter, summer, lit) => {
    const kept = inWall({ widthM: 1.2, heightM: 1.2, towards, wallM: 0.35, cooled: false, corner: false, ...more })
    expect(kept.winter).toBeCloseTo(winter, 9)
    expect(kept.summer).toBeCloseTo(summer, 9)
    expect(kept.light).toBeCloseTo(0.95 * lit, 4)
  })
  it('turns that shade with the house', () => {
    const sun = (own, side) => {
      const { assembledSolarFactors } = Object.entries(declare(describedInputs(own)).envelope.windowTypes).find(
        ([key]) => key.startsWith('casement-' + side)
      )[1]
      return assembledSolarFactors.c.sw1
    }
    // A front to the west turns the left side to the north and the right side to the south.
    expect(sun({ front: 90 }, 'right')).toBeGreaterThan(sun({ front: 0 }, 'right'))
    expect(sun({ front: 90 }, 'left')).toBeLessThan(sun({ front: 0 }, 'left'))
  })
  it('works its shutters by hand, by a motor or by a control with two ends', () => {
    const mine = describedInputs({}),
      clear = shutters => Object.values(declare({ ...mine, shutters }).envelope.windowTypes)[0]
    expect(clear(true)).toMatchObject({ gpmControl: 'manual', pmMotorized: false })
    expect(clear('motor')).toMatchObject({ gpmControl: 'manual', pmMotorized: true })
    expect(clear('auto')).toMatchObject({ gpmControl: 'auto', gpmAutoController: controlRange.closesOften })
    expect(clear('auto-seldom')).toMatchObject({ gpmControl: 'auto', gpmAutoController: controlRange.closesSeldom })
    expect(clear('auto')).not.toHaveProperty('pmMotorized')
    expect(clear(false)).not.toHaveProperty('gpmControl')
    const list = choices('shutters', mine)
    expect(list.map(({ words }) => words[0])).toEqual(['à la main', 'motorisés', 'automatiques', 'non'])
    expect(choices('shutters', defaults)).toHaveLength(2)
    const auto = { ...mine, shutters: 'auto' },
      saved = snapshot(true, { ...session, inputs: auto, start: undefined })
    expect(readStudy(JSON.parse(JSON.stringify(saved)), true).current.shutters).toBe('auto')
    for (const current of [
      { ...saved.current, shutters: 'auto-seldom' },
      { ...saved.current, shutters: 'yes' }
    ])
      expect(() => readStudy({ ...saved, current }, true)).toThrow()
    expect(() => readStudy({ ...saved, current: { ...defaults, shutters: 'auto' } }, false)).toThrow()
    expect(changesBetween(mine, auto).map(({ text }) => text)).toEqual(['à la main → automatiques'])
  })
  it('gives automatic shutters as a range, and never as one figure', () => {
    const inputs = { ...describedInputs({}), shutters: 'auto' }
    expect(bothEnds(inputs).map(({ shutters }) => shutters)).toEqual(['auto', 'auto-seldom'])
    expect(bothEnds(describedInputs({}))).toHaveLength(1)
    const ends = [612.4, 431.2].map(dh => ({ values: { dh }, limits: {}, over: {} }))
    expect(between(ends, 'dh')).toBe('431–612')
    expect(between([ends[0], undefined], 'dh')).toBe('612–…')
    expect(between([ends[0], ends[0]], 'dh')).toBe('612')
    expect(drawnEnd(inputs)).toMatch(/se fermer souvent/)
    expect(drawnEnd(defaults)).toBe('')
  })
  it('finds the heating that goes with an answer on hot water, unless the heating is decided', () => {
    const mine = describedInputs({})
    expect(waterWord(mine)).toBe('same')
    expect(waterBy('tank', mine, false)).toEqual({ heat: 'pump', water: 'tank' })
    // Gas for the water is a boiler that does both, while nobody has said what heats the rooms.
    expect(waterBy('gas', mine, true)).toEqual({ heat: 'gas', water: 'same' })
    expect(waterBy('gas', mine, false)).toBeUndefined()
    expect(waterBy('gas', { ...mine, heat: 'panels', water: 'tank' }, false)).toEqual({ heat: 'panels', water: 'gas' })
    const boiler = { ...mine, heat: 'gas' }
    expect(waterWord(boiler)).toBe('gas')
    expect(waterBy('same', boiler, true)).toEqual({ heat: 'pump', water: 'same' })
    expect(waterBy('same', boiler, false)).toBeUndefined()
  })
  it('is written in a file and in a link with its answers, and no draft of another house', () => {
    const inputs = describedInputs({ place: '67', storeys: 'two', decided: ['wall'] }),
      saved = snapshot(true, { ...session, inputs, start: undefined })
    expect(saved.current.own).toBe('{"place":"67","storeys":"two","decided":["wall"]}')
    expect(saved.current).not.toHaveProperty('json')
    expect(readStudy(JSON.parse(JSON.stringify(saved)), true).current.own).toBe(saved.current.own)
    for (const own of [undefined, '', '{"rooms":9}', 4])
      expect(() => readStudy({ ...saved, current: { ...saved.current, own } }, true)).toThrow()
    expect(snapshot(true, { ...session, start: undefined }).current).not.toHaveProperty('own')
  })
  it('is not another house because a setting is decided', () => {
    const [a, b, c] = [{}, { decided: ['heat'] }, { rooms: 5 }].map(describedInputs)
    expect(signature(a)).toBe(signature(b))
    expect(changesBetween(a, b)).toEqual([])
    expect(signature(a)).not.toBe(signature(c))
    expect(settingsOf(a)).not.toContain('size')
    expect(settingsOf(a)).toContain('wall')
  })
  it('is drawn with its corner, its neighbour and a ridge over the wider wing', () => {
    const shape = massing(
      declare(
        describedInputs({ width: 12, depth: 10, corner: 'back-right', cutWidth: 5, cutDepth: 4, leftBeside: 'joined' })
      )
    )
    expect(shape.footprint).toHaveLength(6)
    expect(shape.joined.map(edge => shape.faces[edge])).toEqual(['left'])
    // The wings are 6 and 7 m wide.
    expect(shape.ridge).toBeCloseTo(2.5 + 3.5 * Math.tan((35 * Math.PI) / 180), 9)
  })
  it('can be written as a study, or the page says why not', () => {
    for (const own of [{}, { storeys: 'slopes' }, { storeys: 'two', rightBeside: 'joined' }])
      expect(writeStudy(declare(describedInputs(own))).xml).toContain('<Entree_Projet>')
    // The format has no place for the light of a window beside an inside corner.
    expect(() => writeStudy(declare(describedInputs({ corner: 'front-left' })))).toThrow(/angle rentrant/)
  })
})

describe('The next question of an estimate', () => {
  const house = describedInputs({})
  it('is an open setting, in a fixed order while its effects are not calculated', () => {
    const open = openQuestions({ inputs: house, files: {} }, ['bbio'])
    expect(open[0]).toBe('heat')
    const decided = describedInputs({ decided: ['heat'] })
    expect(openQuestions({ inputs: decided, files: {} }, ['bbio'])).toEqual(open.slice(1))
  })
  it('comes back to what was left without an answer when nothing else is open', () => {
    const left = new Set()
    expect(pickNext(['heat', 'wall'], '', left)).toBe('heat')
    expect(pickNext(['heat', 'wall'], 'heat', left)).toBe('wall')
    expect(pickNext(['heat'], 'wall', left)).toBe('heat')
    expect(pickNext([], 'heat', left)).toBeUndefined()
  })
})

describe('R beside U', () => {
  it('leaves out the air on both faces, and comes back to the same U', async () => {
    const { resistanceOf, transmittanceOf } = await import('../examples/studio/insulation.ts')
    // By hand: 1/0.15 = 6.667, less 0.13 inside and 0.04 outside. For a roof 0.10 and 0.04.
    expect(resistanceOf('wall', 0.15)).toBeCloseTo(6.497, 3)
    expect(resistanceOf('roof', 0.2)).toBeCloseTo(4.86, 6)
    expect(transmittanceOf('wall', 4.5)).toBe(0.214)
    for (const u of [0.36, 0.22, 0.15, 0.1]) expect(transmittanceOf('wall', resistanceOf('wall', u))).toBe(u)
    for (const u of [0.2, 0.11, 0.08, 0.06]) expect(transmittanceOf('roof', resistanceOf('roof', u))).toBe(u)
  })
})
