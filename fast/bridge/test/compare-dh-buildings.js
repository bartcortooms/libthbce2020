// The fast DH of flats, offices and teaching beside the library, in the result and in every hour.
//
//   node fast/bridge/test/compare-dh-buildings.js rooms [first] [number]               the offices of the specification with other ventilation, lamps, water and uses
//   node fast/bridge/test/compare-dh-buildings.js handling [first] [number]            with an air handling unit that blows air of the rooms in again
//   node fast/bridge/test/compare-dh-buildings.js flats [first seed] [number]          random houses as flats
//   node fast/bridge/test/compare-dh-buildings.js <weather directory> <study file>...  imported studies of flats, with the official years `<zone>_Th-BC.csv` and `<zone>_Th-D.csv`
//
// Neither the studies nor that weather belong in this repository.
import { readFileSync } from 'node:fs'
import { blinded } from './random-blinds.js'
import { join } from 'node:path'
import { flatsOf } from '../../../tests/flats-fixture.js'
import { part } from '../../../tests/part-of-offices.js'
import { T, fast } from './compare.js'
import { dhHoursApart, notReported, randomFull, summerAt } from './compare-dh.js'
import { dice } from './random-house.js'

/** `value` and `result` in degree hours; `result` is the difference. `first` is the first hour in which the two part. */
export async function compareDhBuilding(study, tolerance = 1e-7) {
  let own
  try { own = fast.dh(study, { hours: true }) } catch (error) { return { refused: error.code ?? 'ERROR', reason: String(error.message ?? error) } }
  const report = await T.simulate(study, { indicators: ['dh'], hours: 'all' })
  if (report.dh?.value === undefined) return { library: JSON.stringify(report.dh).slice(0, 300) }
  // A block of flats on one boiler has no hours: the engine then has all homes, and the report their mean.
  const { value } = report.dh, { most, first } = own.hours ? dhHoursApart(report.hours.comfort, own.hours, tolerance, notReported(study)) : {}
  return { value, fast: own.dh, result: Math.abs(value - own.dh), most, ...(first ? { first } : {}) }
}

const EXTRA = { startHour: 22, endHour: 7, startsAboveC: 24, stopsBelowC: 21, smallestDifferenceK: 2, outdoorAboveC: 10 }
/** Offices and teaching, or the use that is given, with other ventilation, water and lamps, the same for the same number. */
export function randomPart(seed, given) {
  const { chance, between, one, whole } = dice(seed + 5e6), usage = given ?? [3, 3, 4, 5, 7][seed % 5], declaration = part(usage), { officeEquipment } = declaration, { ventilation } = officeEquipment, [group] = declaration.building.zones[0].groups
  if (usage < 5) delete group.roomLighting.edition
  declaration.dhFiling.permitDepositDate = usage >= 6 ? '2026-06-01' : one(['2025-06-01', '2026-06-01'])
  delete officeEquipment.start
  for (const { lamps } of group.roomLighting.locals) if (lamps) Object.assign(lamps, { presenceControl: whole(0, 4), daylightControl: whole(0, 4), separateDaylightControl: chance(0.5) })
  const side = declared => {
    Object.assign(declared.ducts, { leakageClass: one(['A', 'B', 'C', 'DEFAULT']), shareInHeatedVolume: one(['DEFAULT', between(0, 1)]), areaM2: one(['DEFAULT', between(20, 120)]) })
    for (const terminal of declared.terminals) Object.assign(terminal, { flowWhenEmpty: one([0, terminal.flowInUse / 5]), control: one(['NONE', 'PRESENCE', 'COUNT_OR_CO2', between(0.5, 1)]), excess: one(['DEFAULT', 'SELF_REGULATING', between(1, 1.4)]) })
    return declared
  }
  const { unit } = ventilation
  for (const name of ['supply', 'extract']) { side(unit[name]); Object.assign(unit.fans[name], { whenEmptyW: between(0, 60), extraW: 400 }) }
  if (chance(0.3)) unit.exchanger = 'NONE'
  else Object.assign(unit.exchanger, { efficiencyStatus: one(['DECLARED', 'JUSTIFIED', 'CERTIFIED']) }, chance(0.3) ? { bypass: 'NONE' } : {})
  if (chance(0.4)) {
    for (const name of ['supply', 'extract']) for (const terminal of unit[name].terminals) terminal.extraFlow = terminal.flowInUse / 2
    unit.extraVentilation = { when: one(['SUMMER_NIGHTS', 'NIGHTS', 'SUMMER', 'ALWAYS']), summer: EXTRA, restOfYear: { ...EXTRA, startsAboveC: 25 } }
  }
  if (chance(0.4)) ventilation.airingByHand = { flowInUse: between(50, 400), flowWhenEmpty: one([0, 40]) }
  if (chance(0.4)) ventilation.extractOnly = [{ id: 'toilets', ...side({ terminals: [{ id: 't', flowInUse: 90, flowWhenEmpty: 0, control: 'NONE', excess: 'DEFAULT' }], ducts: { ...unit.extract.ducts } }), fan: { inUseW: 40, whenEmptyW: 0 } }]
  if (chance(0.2)) { ventilation.unit = 'NONE'; ventilation.airingByHand = { flowInUse: 600, flowWhenEmpty: 0 } }
  if (chance(0.2) && [3, 4, 5, 6, 7, 17].includes(usage)) officeEquipment.hotWater = { kind: 'NONE_IN_THE_PROJECT' }
  againstHeat(seed, declaration)
  return declaration
}
/** A school canteen with one meal a day or three, in turn. */
export const randomCanteen = seed => randomPart(seed, 26 + seed % 2)
/** A sports hall, in every second one with a window of the other rooms. */
export function randomHall(seed) {
  const hall = randomPart(seed, 25), { windows } = hall.building.envelope
  if (seed % 2 === 1 && windows.length > 1) windows.at(-1).lights = 'OTHER_ROOMS'
  return hall
}
/** Water that evaporates in the stale air, in every second office, and windows that a control opens. Dice of its own: the rest of an office stays as it was. */
function againstHeat(seed, { building, officeEquipment }) {
  const { chance, between, one } = dice(seed + 9e6), { unit } = officeEquipment.ventilation
  if (unit !== 'NONE' && seed % 2 === 1) unit.evaporativeCooling = { roomsAboveC: between(20, 25), flow: { startsAfterK: between(0, 1), overK: between(0.5, 3) } }
  const settings = () => { const shutsBelowC = between(20, 24); return { shutAtC: shutsBelowC - 1, shutsBelowC, opensAboveC: shutsBelowC + 1, openAtC: shutsBelowC + between(1.5, 3), outdoorShutAtC: 8, outdoorOpenAtC: between(10, 16), outdoorColderByK: one([-1, 0, 2]) } }
  if (chance(0.5)) officeEquipment.automaticWindows = building.envelope.windows.filter(({ aouvMaxFraction: most }) => most > 0).map(({ id }) => chance(0.5) ? id : { id, heatingSeason: settings(), betweenSeasons: settings(), coolingSeason: settings() })
}

/** The same offices with an air handling unit that blows air of the rooms in again: of type 2, or with `byNeed` of type 3 or 4. */
export function withRecirculation(seed, byNeed = false) {
  const declaration = randomPart(seed), { ventilation } = declaration.officeEquipment, { one, between } = dice(seed + 8e6), { unit } = ventilation
  // An office without a unit would say nothing about it.
  if (unit === 'NONE') return withRecirculation(seed + 1000, byNeed)
  unit.recirculation = { control: one(['STANDARD', 'OPTIMISED']), leastFreshAirUpToC: between(0, 10), allFreshAirAtC: between(12, 18), ...(byNeed ? { follows: one(['TEMPERATURE', 'FLOW']) } : {}) }
  for (const name of ['supply', 'extract']) {
    for (const terminal of unit[name].terminals) Object.assign(terminal, { freshFlowInUse: terminal.flowInUse, flowInUse: terminal.flowInUse * 2.5, control: 'NONE' })
    unit.fans[name].freshInUseW = unit.fans[name].inUseW / 2
  }
  return declaration
}

const yearFor = async declaration => summerAt(declaration)
const count = (from, number) => Array.from({ length: number }, (_, k) => +from + k)
/** Each gives a name and the study by a profile. */
export async function* rooms(from = 0, number = 5, of = randomPart) {
  for (const seed of count(from, +number)) {
    const declaration = of(seed), climate = await yearFor(declaration)
    const by = (equipment, profile) => T.compileBioclimatic({ ...declaration, officeEquipment: { ...equipment, ...(profile === 'closest' ? { comfortProfile: 'closest' } : {}) } }, climate)
    yield [seed, profile => by(declaration.officeEquipment, profile)]
  }
}
export const handling = (from, number) => rooms(from, number, seed => withRecirculation(seed, seed % 2 === 1))
/** The uses that came in 2026, in turn: libraries, crèches, restaurants, shops, changing rooms, private sports buildings, hotels, care homes, hospitals, airports and industry. */
const others = [6, 12, 13, 14, 15, 16, 17, 18, 28, 8, 9, 10, 11, 19, 20, 21, 22, 23, 24]
export const randomOther = seed => randomPart(seed, others[seed % others.length])
export const otherUses = (from, number) => rooms(from, number, randomOther)
export const blinds = (from, number) => rooms(from, number, blinded(randomPart))
export const canteens = (from, number) => rooms(from, number, seed => seed % 3 === 2 ? blinded(randomCanteen)(seed) : randomCanteen(seed))
export const halls = (from, number) => rooms(from, number, seed => seed % 3 === 2 ? blinded(randomHall)(seed) : randomHall(seed))
const homes = study => profile => T.withComfortProfile(study, profile)
export async function* flats(from = 0, number = 5) {
  for (const seed of count(from, +number)) {
    const flat = flatsOf(randomFull(seed), 1 + seed % 9), [group] = flat.building.zones[0].groups
    group.openingStackHeight = { kind: 'GENERAL' }
    group.surventilationTraversant = seed % 2 === 0
    yield [seed, homes(T.compileDeclaration(flat, await yearFor(flat)))]
  }
}
/** `by` gives the study of a home by a profile. */
export async function* imported(weather, by, ...files) {
  const years = new Map(), read = (zone, scenario) => ({ csv: readFileSync(join(weather, `${zone}_${scenario}.csv`), 'utf8'), source: 'official', id: zone + scenario })
  for (const file of files) for (const { position } of T.inspectRsee(readFileSync(file, 'utf8')).buildings) try {
    const text = readFileSync(file, 'utf8'), { declaration } = T.importRseeEnergy(text, { building: position, permitDepositDate: '2025-01-01', automaticProtection: { eclimAutoLux: 20000, tophLimHighC: 26, tophLimLowC: 25 } })
    const location = T.siteOf(declaration), { zone } = location
    if (!years.has(zone)) years.set(zone, { thBC: read(zone, 'Th-BC'), thD: read(zone, 'Th-D') })
    yield [file + ' ' + position, by(T.compileDeclaration(declaration, await T.loadClimate({ location, ...years.get(zone) })))]
  } catch (error) { console.log(JSON.stringify({ name: file + ' ' + position, notImported: error.message.slice(0, 200) })) }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [kind, ...rest] = process.argv.slice(2), from = { rooms, canteens, halls, otherUses, blinds, handling, flats }[kind] ?? ((...files) => imported(kind, homes, ...files))
  for await (const [name, studyBy] of from(...rest)) for (const profile of ['published', 'closest']) {
    let line
    try { line = await compareDhBuilding(studyBy(profile)) } catch (error) { line = { library: String(error.stack ?? error).slice(0, 300) } }
    console.log(JSON.stringify({ name, profile, ...line }))
  }
}
