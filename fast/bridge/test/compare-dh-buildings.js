// The fast DH of flats, offices and teaching beside the library, in the result and in every hour.
//
//   node fast/bridge/test/compare-dh-buildings.js rooms [first] [number]               the offices of the specification with other ventilation, lamps, water and uses
//   node fast/bridge/test/compare-dh-buildings.js flats [first seed] [number]          random houses as flats
//   node fast/bridge/test/compare-dh-buildings.js <weather directory> <study file>...  imported studies of flats, with the official years `<zone>_Th-BC.csv` and `<zone>_Th-D.csv`
//
// Neither the studies nor that weather belong in this repository.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { weatherFor } from '../../../dist/climate.js'
import { flatsOf } from '../../../tests/flats-fixture.js'
import { part } from '../../../tests/part-of-offices.js'
import { T, fast } from './compare.js'
import { dhHoursApart, notReported, randomFull, summerAt } from './compare-dh.js'
import { dice } from './random-house.js'

/** `value` and `result` in degree hours; `result` is the difference. `first` is the first hour in which the two part. `began` is the study for the library, where it has to start in another state. */
export async function compareDhBuilding(study, began = study, tolerance = 1e-7) {
  let own
  try { own = fast.dh(study, { hours: true, anyway: true }) } catch (error) { return { refused: error.code ?? 'ERROR', reason: String(error.message ?? error) } }
  const report = await T.simulate(began, { indicators: ['dh'], hours: 'all' })
  if (report.dh?.value === undefined) return { library: JSON.stringify(report.dh).slice(0, 300) }
  const { value } = report.dh, { most, first } = dhHoursApart(report.hours.comfort, own.hours, tolerance, notReported(study))
  return { value, fast: own.dh, result: Math.abs(value - own.dh), most, ...(first ? { first } : {}) }
}

const EXTRA = { startHour: 22, endHour: 7, startsAboveC: 24, stopsBelowC: 21, smallestDifferenceK: 2, outdoorAboveC: 10 }
/** Offices and teaching with other ventilation, water and lamps, the same for the same number. */
export function randomPart(seed) {
  const { chance, between, one, whole } = dice(seed + 5e6), usage = [3, 3, 4, 5, 7][seed % 5], declaration = part(usage), { officeEquipment } = declaration, { ventilation } = officeEquipment, [group] = declaration.building.zones[0].groups
  if (usage < 5) group.roomLighting.edition = 'FROM_MAY_2026'
  delete officeEquipment.start
  for (const { lamps } of group.roomLighting.locals) Object.assign(lamps, { presenceControl: whole(0, 4), daylightControl: whole(0, 4), separateDaylightControl: chance(0.5) })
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
  if (chance(0.2)) officeEquipment.hotWater = { kind: 'NONE_IN_THE_PROJECT' }
  return declaration
}

const yearFor = async declaration => summerAt(declaration)
const count = (from, number) => Array.from({ length: number }, (_, k) => +from + k)
/** The rules of the closest profile that the engine has for these rooms. */
const roomRules = new Set(['MEETING_ROOM_AT_500_LUX', 'ROOM_DAYLIGHT_DIVIDED_TWICE'])
/** The engine starts with 18 °C in the mass, and the library with 19 (AMB-391), but it can be told. */
export const asTheEngine = (officeEquipment, climate) => ({ ...officeEquipment, start: { airC: 19, surfaceC: 19, massC: 18, operativeC: 19, humidityKgPerKg: Math.max(0, weatherFor(climate).dh.data.getHour(0).humidityRatio) } })
export const closestOf = key => 'hypotheses:' + [...new Set(Object.entries(T.officialDifferences).flatMap(([id, { closest = [], offices = [], words }]) => closest.includes(key) && offices.includes(key) && !roomRules.has(id) ? [words[key]] : []))].join('+')
/** Each gives a name and the study by a profile. */
export async function* rooms(from = 0, number = 5) {
  for (const seed of count(from, +number)) {
    const declaration = randomPart(seed), climate = await yearFor(declaration)
    const by = (equipment, profile) => T.compileBioclimatic({ ...declaration, officeEquipment: { ...equipment, ...(profile === 'closest' ? { comfortProfile: closestOf('dh') } : {}) } }, climate)
    yield [seed, profile => by(declaration.officeEquipment, profile), profile => by(asTheEngine(declaration.officeEquipment, climate), profile)]
  }
}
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
  const [kind, ...rest] = process.argv.slice(2), from = { rooms, flats }[kind] ?? ((...files) => imported(kind, homes, ...files))
  for await (const [name, studyBy, begunBy = studyBy] of from(...rest)) for (const profile of ['published', 'closest']) {
    let line
    try { line = await compareDhBuilding(studyBy(profile), begunBy(profile)) } catch (error) { line = { library: String(error.stack ?? error).slice(0, 300) } }
    console.log(JSON.stringify({ name, profile, ...line }))
  }
}
