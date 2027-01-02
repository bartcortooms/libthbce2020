import {
  closestToOfficialResults,
  explainBalance,
  explainComfort,
  isShell,
  loadClimate,
  simulate,
  siteOf,
  teachingClimate
} from '../dist/index.js'
import { readGbxml } from '../dist/gbxml/index.js'
import { loadFast } from '../fast/index.js'
import { hasOfficeCep, hasOfficeDh, isExpanded, prepare } from './studio/compile.ts'
import { isInParts } from './studio/parts.ts'
import type { InParts } from './studio/parts.ts'
import { inTurn } from './studio/in-turn.ts'
import type { Sharing } from './studio/in-turn.ts'
import { yearOfParts } from './studio/parts-year.ts'
import { plantOf, yearOnPlant } from './studio/plant-year.ts'
import { amountsOfOffices, energyOfOffices } from './studio/office-energy.ts'
import type { Amounts } from './studio/building-energy.ts'
import { curvesOf } from './studio/curves.ts'
import { computed, figuresOf, figuresOfRun, indicators, mains } from './studio/figures.ts'
import { ceilingsOfDescribed } from './studio/office-ceilings.ts'
import { makeUpOf } from './studio/make-up.ts'
import {
  areaOfPart,
  bbioOfBuilding,
  besideOf,
  cepOfBuilding,
  hasCepBeside,
  hasCommonPlant,
  isLeftOpen
} from './studio/uses.ts'
import { isUnderPanels, yearOnCommonPlant, yearUnderPanels } from './studio/uses-year.ts'
import { legal } from './studio/tools.ts'
import { ceilingsKey } from './studio/ceilings-key.ts'
import type { FastCalculator } from '../fast/index.js'
import type {
  BioclimaticDeclaration,
  Climate,
  ClimateInput,
  ClimateCsv,
  ClimateLocation,
  DesignInput,
  HourlyResults,
  Progress
} from '../dist/index.js'
import type { Quick } from './studio/quick.ts'
import { quickOfParts } from './studio/parts-quick.ts'
import { quickOfUses } from './studio/uses-quick.ts'
import type { Beside } from './studio/uses.ts'
import type {
  AnnualReport,
  AnyFigure,
  BuildingCep,
  Curves,
  Declared,
  Figure,
  Figures,
  HourRecord,
  Order,
  Part,
  Rules,
  Run,
  Series,
  YearStep,
  WorkerInput
} from './studio/types.ts'

/** The page speaks of legal days, the library counts in UTC. */
const legalDays = Array.from({ length: 8760 }, (_, hour) => legal(hour)[0])

// The full devices and heat balances stay here and are served one UTC day at a time.
let hours: HourlyResults | undefined
/** The summer of each part of a building in parts. */
let summers: Awaited<ReturnType<typeof yearOfParts>>['summers'] = []

function observe(hour: number, part?: Part): HourRecord {
  const own: Pick<HourlyResults, 'bbio' | 'comfort' | 'energy'> =
      part === undefined ? hours! : { bbio: [], comfort: summers[part] ?? [], energy: [] },
    bbio = own.bbio[hour],
    comfort = own.comfort[hour],
    energy = own.energy[hour]
  return {
    hour,
    bbio,
    comfort,
    energy,
    ...(bbio ? { balance: explainBalance(bbio.groups[0]) } : {}),
    ...(comfort ? { discomfort: explainComfort(comfort) } : {})
  }
}

// The list of settings asks for dozens of runs under one weather: parse it once.
let lastKey: string | undefined, lastClimate: Climate
async function climateFor(location: ClimateLocation, thBC: WorkerInput['weather']['thBC'], thD?: ClimateCsv) {
  if (thBC === undefined && thD === undefined) return teachingClimate(location)
  const key = JSON.stringify([location, thBC.id, thBC.bbioOnly, thBC.csv.length, thD?.id, thD?.csv.length])
  if (key !== lastKey) [lastKey, lastClimate] = [key, await loadClimate({ location, thBC, thD } as ClimateInput)]
  return lastClimate
}

/** The rules that come closest to official results, as far as we know them: docs/validation.md. */
const assume = (study: ReturnType<typeof prepare>, rules: Rules) =>
  rules === 'text' ? study : closestToOfficialResults(study)

/** Puts the Cep of a house in its report where its plant serves other buildings too, and gives the curves of its picture. */
async function addPlant(
  report: AnnualReport,
  house: Declared,
  climate: Climate,
  rules: Rules,
  tell: { progress?: (progress: YearStep) => void; figures?: (amounts: Amounts) => void } = {}
): Promise<Curves> {
  const shared = plantOf(house),
    year = shared && (await yearOnPlant(shared, climate, { assume: study => assume(study, rules), ...tell }))
  Object.assign(report, year?.amounts)
  return year?.curves ?? {}
}

/** The year of offices. Their Cep takes a second year, so that the other two figures do not wait for it. */
async function yearOfOffices(
  house: Declared,
  climate: Climate,
  rules: Rules,
  figs: readonly Figure[],
  /** With `early` the hours are wanted for a picture. */
  tell?: { progress: (progress: YearStep) => void; early?: (figures: Figures) => void }
) {
  const study = assume(prepare(house, climate), rules),
    own = figs.filter(fig => fig !== 'cep'),
    first =
      own.length > 0
        ? await simulate(study, {
            indicators: own,
            ...(tell && {
              hours: 'all',
              heatBudget: true,
              heatBudgetDays: legalDays,
              progressEvery: 'day',
              onProgress: tell.progress
            })
          })
        : undefined
  const ceilings = ceilingsOfDescribed(house),
    known = ceilings && { ceilings }
  if (!figs.includes('cep')) return { report: { ...first!, ...known }, hours: first!.hours, curves: {} }
  if (first) tell?.early?.(figuresOf({ ...first, ...known }))
  const second = await simulate(study, {
    indicators: ['finalEnergy', 'cep', 'cepNr'],
    ...(tell?.early && { hours: 'all' }),
    ...(tell && {
      progressEvery: 'day',
      // The year of the allowance follows that of the energy. The page is told of one.
      onProgress: ({ mode, completed, total }: Progress) =>
        tell.progress({ mode: 'thc', completed: (completed + (mode === 'dh' ? total : 0)) / 2, total, hour: completed })
    })
  })
  const energy = energyOfOffices(second.hours)
  return {
    report: { ...(first ?? second), ...amountsOfOffices(second), ...known } as AnnualReport,
    hours: first?.hours ?? second.hours,
    curves: energy ? { energy } : {}
  }
}
/** The Bbio of a building with several uses: each part that is not on screen takes a year of Bbio too. */
async function addBbioBeside(
  report: AnnualReport,
  beside: readonly Beside[],
  climate: Climate,
  rules: Rules,
  tell?: Sharing
) {
  if (!computed(report.bbio)) return
  const all = [report.bbio],
    onProgress = tell && inTurn(beside.length, tell)
  for (const { declaration } of beside) {
    const { bbio } = await simulate(assume(prepare(declaration, climate), rules), {
      indicators: ['bbio'],
      ...(onProgress && { progressEvery: 'day', onProgress })
    })
    if (!computed(bbio)) return
    all.push(bbio)
  }
  report.ofBuilding = bbioOfBuilding(all)
}
/** The Cep of a house of any kind, with its floor area. */
const cepIn = (report: AnnualReport, house: Pick<BioclimaticDeclaration, 'building'>): BuildingCep | undefined =>
  computed(report.cep) && computed(report.cepNr)
    ? { cep: report.cep.value, cepNr: report.cepNr.value, areaM2: areaOfPart(house) }
    : undefined
async function yearOfCep(
  house: BioclimaticDeclaration,
  climate: Climate,
  rules: Rules,
  tell?: Sharing
): Promise<AnnualReport> {
  const told = (years: number) => tell && inTurn(years, tell),
    offices = hasOfficeDh(house)
  if (isInParts(house)) {
    // The Bbio comes first, then the summer and the energy. Of offices the last two are one.
    const progress = told(offices ? 2 : 3)
    return (
      await yearOfParts(house, climate, {
        figs: ['cep'],
        assume: study => assume(study, rules),
        ...(progress && { progress })
      })
    ).report
  }
  const onProgress = told(offices ? 1 : 2)
  if (offices)
    return (await yearOfOffices(house, climate, rules, ['cep'], onProgress && { progress: onProgress })).report
  return simulate(assume(prepare(house, climate), rules), {
    indicators: indicators.cep,
    ...(onProgress && { progressEvery: 'day', onProgress })
  })
}
/** The Cep of a building with several uses. Without the year of each there is none, and then that of one part is not shown either. */
async function addCepBeside(
  report: AnnualReport,
  house: Declared,
  beside: readonly Beside[],
  climate: Climate,
  rules: Rules,
  tell?: Sharing
): Promise<Curves> {
  if (hasCepBeside(house) && !isLeftOpen(house, rules) && isUnderPanels(report)) {
    const year = await yearUnderPanels([house, ...beside.map(({ declaration }) => declaration)], climate, {
      assume: study => assume(study, rules),
      hours: tell !== undefined,
      progress: tell
    })
    if (year?.building) {
      Object.assign(report, year.amounts, { cepOfBuilding: year.building })
      if (year.energy && hours) hours = { ...hours, energy: year.energy }
      return year.curves
    }
    Object.assign(report, { cep: undefined, cepNr: undefined, finalEnergy: undefined })
    return {}
  }
  const all = [cepIn(report, house as BioclimaticDeclaration)]
  if (hasCepBeside(house) && !isLeftOpen(house, rules))
    for (const [i, { declaration }] of beside.entries()) {
      if (!all.every(Boolean)) break
      const told: Sharing | undefined = tell && ((share, hour) => tell((i + share) / beside.length, hour))
      all.push(cepIn(await yearOfCep(declaration, climate, rules, told), declaration))
    }
  const known = all.filter(item => item !== undefined)
  if (known.length === beside.length + 1) report.cepOfBuilding = cepOfBuilding(known)
  else Object.assign(report, { cep: undefined, cepNr: undefined, finalEnergy: undefined })
  return {}
}
/**
 * How much of the last figure of the part on screen is its own, for a building with several uses: then come the Bbio of the
 * others, and their Cep, which takes their summer too. A year of Bbio takes about half as long as another.
 */
function sharesOf(house: Declared, rules: Rules) {
  const others = besideOf(house)?.length ?? 0,
    bbio = others / 2,
    // On one plant the years of all uses are made together.
    all = 1 + bbio + (hasCepBeside(house) && !hasCommonPlant(house) && !isLeftOpen(house, rules) ? 2 * others : 0)
  return { own: 1 / all, bbio: bbio / all }
}
/** Puts the figures of a building with several uses in the report of the part on screen, and gives the curves that change with them. */
async function addBeside(
  report: AnnualReport,
  house: Declared,
  climate: Climate,
  rules: Rules,
  figs: readonly Figure[] = mains,
  tell?: Sharing
): Promise<Curves> {
  const beside = besideOf(house)
  if (!beside) return {}
  // The ceilings of a part are not those of the building, which are not calculated.
  const limits = { ...report.limits } as Record<string, unknown>
  for (const fig of ['bbio', 'cep', 'cepNr']) delete limits[fig]
  Object.assign(report, { limits })
  const { own, bbio } = sharesOf(house, rules)
  if (figs.includes('bbio'))
    await addBbioBeside(report, beside, climate, rules, tell && ((share, hour) => tell(own + share * bbio, hour)))
  return figs.includes('cep')
    ? addCepBeside(
        report,
        house,
        beside,
        climate,
        rules,
        tell && ((share, hour) => tell(own + bbio + share * (1 - own - bbio), hour))
      )
    : {}
}
/** Where the years of the part on screen and those of the other uses say how far they are. */
interface Told {
  progress: (progress: YearStep) => void
  beside: Sharing
}
/** The same where one plant serves several uses, with the year of all of them. */
async function commonYear(house: Declared, climate: Climate, rules: Rules, figs: readonly Figure[], tell?: Told) {
  const year = await yearOnCommonPlant(house, climate, rules, {
      figs,
      assume: study => assume(study, rules),
      ...(tell && { days: legalDays, progress: tell.progress })
    }),
    { report } = year
  await addBeside(report, house, climate, rules, figs.includes('bbio') ? ['bbio'] : [], tell?.beside)
  return year
}
/** The figures of offices for which their declaration has the equipment. */
const ofOffices = (house: Declared, rules: Rules): Figure[] =>
  hasOfficeCep(house) && !isLeftOpen(house, rules) ? mains : ['bbio', 'dh']
/** The last year of a house: that of the last figure that the page waits for. */
function lastOf(house: Declared, rules: Rules): Progress['mode'] {
  if (hasOfficeDh(house)) return ofOffices(house, rules).includes('cep') ? 'thc' : 'dh'
  return isShell(house as DesignInput) || isExpanded(house) ? 'bbio' : 'thc'
}

// ---- The fast calculation: figures alone, for what stands beside a choice
let engine: Uint8Array<ArrayBuffer> | undefined, fast: FastCalculator | undefined
/** The ceilings need no year. A climate without that of Bbio has the library stop after them. */
const bare = new Map<string, Promise<Climate>>(),
  ceilings = new Map<string, Ceilings>()
type Ceilings = Pick<AnnualReport, 'limits' | 'ceilings'>
async function ceilingsOf(house: Declared, thD: ClimateCsv) {
  const key = ceilingsKey(house),
    location = siteOf(house),
    place = JSON.stringify(location)
  if (!ceilings.has(key)) {
    if (!bare.has(place)) bare.set(place, loadClimate({ location, thD }))
    const { limits } = await simulate(prepare(house, await bare.get(place)!), { indicators: ['bbio'] })
    const own = ceilingsOfDescribed(house)
    ceilings.set(key, { limits, ...(own && { ceilings: own }) })
  }
  return ceilings.get(key)!
}
const quickFigures = (found: Ceilings, values: Partial<Record<AnyFigure, number>>) =>
  figuresOf({
    ...found,
    ...Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { status: 'computed', value }]))
  } as unknown as AnnualReport)
/** What the fast calculation knows of a building with several uses. */
async function quickOfAll(house: Declared, climate: Climate, thD: ClimateCsv, rules: Rules): Promise<Quick> {
  const { values, ofPart, dhOf } = quickOfUses(fast!, house, climate, rules, study => assume(study, rules)),
    { bbio, dh, cep, cepNr } = values,
    // The ceilings of a part are not those of the building.
    limits = (await ceilingsOf(house, thD)).limits?.dh,
    of = (values: Partial<Record<AnyFigure, number>>) =>
      quickFigures({ limits: (limits ? { dh: limits } : {}) as AnnualReport['limits'] }, values)
  return {
    ...(bbio === undefined ? {} : { bbio: { ...of({ bbio }), ofPart } }),
    ...(dh === undefined ? {} : { dh: { ...of({ dh }), dhOf } }),
    ...(cep === undefined ? {} : { cep: { ...of({ cep, cepNr: cepNr! }), ofPart } })
  }
}
/** What the fast calculation knows of a building with one use in parts. */
async function quickInParts(house: InParts, climate: Climate, thD: ClimateCsv, rules: Rules): Promise<Quick> {
  const { values, dhOf } = quickOfParts(fast!, house, climate, study => assume(study, rules)),
    { bbio, dh, cep, cepNr } = values,
    limits = await ceilingsOf(house, thD)
  return {
    ...(bbio === undefined ? {} : { bbio: quickFigures(limits, { bbio }) }),
    ...(dh === undefined ? {} : { dh: { ...quickFigures(limits, { dh }), dhOf } }),
    ...(cep === undefined ? {} : { cep: quickFigures(limits, { cep, cepNr: cepNr! }) })
  }
}
/** What the fast calculation knows of a house. What it refuses is left out, and the library calculates it. */
async function quickOf({ house, thBC, thD, rules }: { house: Declared } & WorkerInput['weather']): Promise<Quick> {
  const mixed = besideOf(house) !== undefined
  // A plant of other buildings and an envelope alone are for the library.
  if (!thD || thBC.bbioOnly || plantOf(house)) return {}
  const climate = await climateFor(siteOf(house), thBC, thD)
  fast ??= await loadFast(engine)
  if (mixed) return quickOfAll(house, climate, thD, rules)
  if (isInParts(house)) return quickInParts(house, climate, thD, rules)
  const study = assume(prepare(house, climate), rules),
    need = fast.bbio(study),
    // The equipment of offices can be enough for the DH alone.
    year = hasOfficeDh(house) && !hasOfficeCep(house) ? undefined : fast.cep(study),
    summer = !year || year.refused ? fast.dh(study) : year,
    limits = await ceilingsOf(house, thD)
  return {
    ...(need.refused ? {} : { bbio: quickFigures(limits, { bbio: need.bbio }) }),
    ...(summer.refused || summer.dh === undefined ? {} : { dh: quickFigures(limits, { dh: summer.dh }) }),
    ...(!year || year.refused ? {} : { cep: quickFigures(limits, { cep: year.cep, cepNr: year.cepNr }) })
  }
}
/** Nothing at all when WebAssembly is not allowed here. */
async function manyQuick({ engine: given, list }: Extract<Order, { type: 'quick' }>) {
  engine = given ?? engine
  try {
    fast ??= await loadFast(engine)
  } catch {
    return undefined
  }
  const found: Quick[] = []
  for (const item of list)
    try {
      found.push(item ? await quickOf(item) : {})
    } catch {
      // The library says what is wrong with this house. After an error the engine starts afresh.
      fast = undefined
      found.push({})
    }
  return found
}

/** An annual run of a candidate change: figures and ceilings only, no hourly records. */
async function probe({ house, fig, parts: madeOf, thBC, thD, rules }: Extract<Order, { type: 'probe' }>) {
  const climate = await climateFor(siteOf(house), thBC, thD),
    withParts = (figures: Figures, report: AnnualReport) =>
      madeOf ? { ...figures, makeUp: makeUpOf(report) } : figures
  if (hasCommonPlant(house)) {
    const { report, parts } = await commonYear(house, climate, rules, fig ? [fig] : mains)
    return withParts(figuresOfRun({ report, ...(parts && { parts }) }), report)
  }
  if (isInParts(house)) {
    const { report, parts } = await yearOfParts(house, climate, {
      figs: fig ? [fig] : mains,
      assume: study => assume(study, rules)
    })
    await addBeside(report, house, climate, rules, fig && [fig])
    return withParts(figuresOfRun({ report, parts }), report)
  }
  if (hasOfficeDh(house)) {
    const { report } = await yearOfOffices(house, climate, rules, fig ? [fig] : ofOffices(house, rules))
    await addBeside(report, house, climate, rules, fig && [fig])
    return withParts(figuresOfRun({ report }), report)
  }
  // Without a choice an envelope gets its Bbio, and a house all three.
  const report = await simulate(assume(prepare(house, climate), rules), fig ? { indicators: indicators[fig] } : {})
  if ((fig ?? 'cep') === 'cep') await addPlant(report, house, climate, rules)
  await addBeside(report, house, climate, rules, fig && [fig])
  return withParts(figuresOfRun({ report }), report)
}

/** The page gets a step at most this often, in ms: a day of the year can take less than one. */
const often = 80
/** Passes on the first step of each figure, its last one, and between them no more than the page can show. */
function teller(send: (progress: YearStep) => void) {
  let mode: Progress['mode'] | undefined,
    last = 0
  return (progress: YearStep) => {
    const now = performance.now()
    if (progress.mode === mode && progress.completed < progress.total && now - last < often) return
    mode = progress.mode
    last = now
    send(progress)
  }
}

type Made = Pick<Run, 'shell' | 'report' | 'curves' | 'parts'>
/** The year goes to the page. Its curves are handed over and not copied. */
const send = (run: number, year: Made) =>
  self.postMessage(
    { type: 'result', run, ...year },
    // `self` is typed as a window. In a worker the second argument is the list of what is handed over.
    [year.curves, ...(year.parts ?? []).map(part => part?.curves ?? {})].flatMap(curves =>
      Object.values(curves as Curves).flatMap(mode =>
        Object.values(mode as Record<string, Series>).map(values => values.buffer)
      )
    ) as WindowPostMessageOptions
  )

/** The year where one plant serves several uses, with its hours and pictures. */
async function madeOnCommonPlant(house: Declared, climate: Climate, rules: Rules, tell: Told): Promise<Made> {
  const year = await commonYear(house, climate, rules, mains, tell)
  ;({ hours, summers } = year)
  return {
    shell: false,
    report: year.report,
    curves: { ...curvesOf(hours!), ...year.curves },
    ...(year.parts && { parts: year.parts })
  }
}
self.onmessage = async ({ data }: MessageEvent<Order>) => {
  try {
    if (data.type === 'day') {
      const day = data.day
      if (!Number.isInteger(day) || day < 0 || day > 364 || !hours) throw new RangeError('Select a completed day.')
      const rows = []
      for (let hour = day * 24; hour < day * 24 + 24; hour++) rows.push(observe(hour, data.part))
      self.postMessage({ type: 'day', day, part: data.part, run: data.run, rows })
      return
    }
    if (data.type === 'quick') {
      self.postMessage({ type: 'quick', found: await manyQuick(data) })
      return
    }
    if (data.type === 'probe') {
      self.postMessage({ type: 'probe', figures: await probe(data) })
      return
    }
    if (data.type === 'weather') {
      await climateFor(siteOf(data.house), data.thBC, data.thD)
      return
    }
    if (data.type === 'shape') {
      self.postMessage({ type: 'shape', reading: readGbxml(data.source) })
      return
    }
    if (data.type !== 'run')
      throw new TypeError('Expected a run, a day, a probe, a quick request, a weather or a shape.')
    const { house, thBC, thD } = data
    const climate = await climateFor(siteOf(house), thBC, thD)
    const early = (figures: Figures) => {
        const { dh } = figures.values
        // The Bbio and the Cep of a building are there once those of its other parts are.
        self.postMessage({
          type: 'early',
          run: data.run,
          figures: besideOf(house) ? { ...figures, values: dh === undefined ? {} : { dh } } : figures
        })
      },
      tell = teller(progress => self.postMessage({ type: 'progress', run: data.run, ...progress })),
      // The other uses of a building come after the last figure of the part on screen, and count with it.
      { own } = sharesOf(house, data.rules),
      last = lastOf(house, data.rules),
      onProgress = ({ mode, completed, total, hour = completed }: YearStep) =>
        tell({ mode, completed: mode === last ? completed * own : completed, total, hour }),
      beside: Sharing = (share, hour) => tell({ mode: last, completed: share * 8760, total: 8760, hour })
    if (hasCommonPlant(house)) {
      return send(data.run, await madeOnCommonPlant(house, climate, data.rules, { progress: onProgress, beside }))
    }
    if (isInParts(house)) {
      const year = await yearOfParts(house, climate, {
        figs: mains,
        days: legalDays,
        assume: study => assume(study, data.rules),
        progress: onProgress,
        early: (report, parts) => early(figuresOfRun({ report, parts }))
      })
      hours = year.hours
      summers = year.summers
      const common = await addBeside(year.report, house, climate, data.rules, mains, beside)
      return send(data.run, {
        shell: false,
        report: year.report,
        curves: { ...curvesOf(hours!), ...year.energy, ...common },
        parts: year.parts
      })
    }
    if (hasOfficeDh(house)) {
      const year = await yearOfOffices(house, climate, data.rules, ofOffices(house, data.rules), {
        progress: onProgress,
        early
      })
      hours = year.hours
      summers = []
      const report: AnnualReport & { hours?: HourlyResults } = { ...year.report }
      delete report.hours
      const common = await addBeside(report, house, climate, data.rules, mains, beside)
      return send(data.run, {
        shell: false,
        report,
        curves: { ...curvesOf(hours!), ...year.curves, ...common }
      })
    }
    const study = assume(prepare(house, climate), data.rules)
    const { hours: rows, ...report } = await simulate(study, {
      hours: 'all',
      heatBudget: true,
      heatBudgetDays: legalDays,
      onIndicator: report => early(figuresOf(report)),
      progressEvery: 'day',
      onProgress
    })
    hours = rows
    summers = []
    if (plantOf(house)) early(figuresOf(report))
    const energy = await addPlant(report, house, climate, data.rules, {
      progress: onProgress,
      figures: amounts => early(figuresOf({ ...report, ...amounts }))
    })
    const common = await addBeside(report, house, climate, data.rules, mains, beside)
    send(data.run, {
      shell: study.kind === 'bioclimatic',
      report,
      curves: { ...curvesOf(rows), ...energy, ...common }
    })
  } catch (error) {
    self.postMessage({
      type: 'error',
      run: (data as { run?: number }).run,
      message: error instanceof Error ? error.message : String(error)
    })
  }
}
