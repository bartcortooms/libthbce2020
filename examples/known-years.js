// Calculates years for `build.js`, one after the other, away from its own thread: several of these share the list.
import { parentPort, workerData } from 'node:worker_threads'

// The modules of the page unpack the weather from the document: here it is the text just packed.
globalThis.document = {
  documentElement: {},
  getElementById: id => (id === 'open-weather' ? { textContent: workerData.weather } : null)
}
const { siteOf, loadClimate, simulate, closestToOfficialResults } = await import('../dist/index.js')
const { prepare } = await import('./studio/compile.ts')
const { declare, siteOfDeclaration } = await import('./studio/model.ts')
const { openYears } = await import('./studio/weather.ts')
const { figuresOf } = await import('./studio/figures.ts')

const climates = new Map()
async function climateOf(inputs, house) {
  const site = siteOfDeclaration(house),
    key = JSON.stringify([siteOf(house), inputs.future])
  if (!climates.has(key))
    climates.set(
      key,
      await loadClimate({ location: siteOf(house), ...(await openYears(site.climateZone ?? site.zone, inputs.future)) })
    )
  return climates.get(key)
}
const yearOf = async (inputs, asked = {}) => {
  const house = declare(inputs)
  return {
    house,
    report: await simulate(closestToOfficialResults(prepare(house, await climateOf(inputs, house))), asked)
  }
}
/** The example study as the page reads it back from its file, which knows no ceilings: those are of the house itself. */
async function studyYear(inputs) {
  const { exampleFile } = await import('./studio/example-file.ts')
  const { importRseeEnergy } = await import('../dist/index.js')
  const { declaration, blockers } = importRseeEnergy(exampleFile())
  if (!declaration) throw new Error('The example study cannot be calculated: ' + blockers.map(({ code }) => code))
  return printedBy(
    await simulate(closestToOfficialResults(prepare(declaration, await climateOf(inputs, declaration)))),
    figuresOf((await yearOf(inputs)).report).limits
  )
}

/**
 * The hours of the opening year keep 16 bits of each value: they are at most 0.002 % off, and the page shows no more than
 * four digits of an hour. The last byte cannot be packed, and it would be a tenth of the page.
 */
function rounded(values) {
  const out = Float32Array.from(values),
    bits = new Uint32Array(out.buffer)
  for (let i = 0; i < bits.length; i++) bits[i] = (bits[i] + 0x80) & 0xffffff00
  return out
}
/** The whole year of a house, as the worker of the page would give it, and as the page reads it: see studio/opening.ts. */
async function wholeYear(inputs) {
  const { gzipSync } = await import('node:zlib')
  const { legal } = await import('./studio/tools.ts')
  const { curvesOf } = await import('./studio/curves.ts')
  const { shuffle } = await import('./studio/bytes.ts')
  const {
      house,
      report: { hours, ...report }
    } = await yearOf(inputs, {
      hours: 'all',
      heatBudget: true,
      heatBudgetDays: Array.from({ length: 8760 }, (_, hour) => legal(hour)[0])
    }),
    curves = Object.entries(curvesOf(hours)).flatMap(([figure, own]) =>
      Object.entries(own).map(([name, values]) => [[figure, name], values])
    ),
    block = new Uint8Array(await new Blob(curves.map(([, values]) => rounded(values))).arrayBuffer())
  return {
    inputs,
    house,
    rules: 'closest',
    shell: false,
    report,
    names: curves.map(([name]) => name),
    block: gzipSync(shuffle(block), { level: 9 }).toString('base64')
  }
}

/** What the example study prints: the year of its house, as the file of a study gives it. */
function printedBy({ bbio, ...report }, limits) {
  const { values } = figuresOf({ bbio, ...report }),
    { components } = bbio.detail
  return {
    bbio: values.bbio,
    bbioMax: limits.bbio,
    dh: values.dh,
    dhMax: limits.dh,
    cep: values.cep,
    cepMax: limits.cep,
    cepNr: values.cepNr,
    cepNrMax: limits.cepNr,
    heatingKWhM2: components.heatingNeeds,
    coolingKWhM2: components.coolingNeeds,
    lightingKWhM2: components.lightingNeeds
  }
}
const kinds = {
  figures: async inputs => figuresOf((await yearOf(inputs)).report),
  study: studyYear,
  opening: wholeYear
}
parentPort.on('message', async ({ kind, name, inputs }) => {
  parentPort.postMessage({ kind, name, made: await kinds[kind](inputs) })
})
