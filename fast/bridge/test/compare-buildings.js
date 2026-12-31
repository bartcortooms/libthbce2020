// The fast Bbio of flats, of several groups and of several zones beside the library. The engine cannot start each hour from the temperatures of the library
// here, so each calculates by itself, and `first` is the first hour in which they part.
//
//   node fast/bridge/test/compare-buildings.js [first seed] [number of buildings]     random buildings
//   node fast/bridge/test/compare-buildings.js rooms [first seed] [number]          the same in the other uses: offices, teaching, canteens and sports halls
//   node fast/bridge/test/compare-buildings.js <weather directory> <study file>...  imported studies, with the official years `<zone>_Th-BC.csv`
//
// Neither the studies nor that weather belong in this repository.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { hourColumns } from '../index.js'
import { T, climateOf, fast, hoursApart } from './compare.js'
import { randomBuilding, randomRooms } from './random-building.js'

/** The last 25 hours of the year have another week in the two calculations, but for homes and offices (`checkRooms`), so the hours are compared up to there. */
const LAST_DAY = 8735

/** `points`: of Bbio, for the whole. `groups`: the largest difference of one group. `needs`: of the three needs of the whole, in kWh/m². */
export async function compareBuilding(study, tolerance = 1e-7) {
  let own
  try { own = fast.bbio(study, { hours: true, anyway: true }) } catch (error) { return { refused: error.code ?? String(error), reason: error.message } }
  const report = await T.simulate(study, { indicators: ['bbio'], hours: 'all' })
  if (report.bbio?.value === undefined) return { library: JSON.stringify(report.bbio).slice(0, 300) }
  const { value, detail: { components } } = report.bbio, rooms = T.bioclimaticDeclaration(study).building.zones.some(({ usage }) => usage > 3), hours = report.hours.bbio.slice(0, rooms ? LAST_DAY : 8760)
  const needs = Math.max(...Object.keys(components).map(name => Math.abs(components[name] - own[name])))
  const ids = T.bioclimaticDeclaration(study).building.zones.flatMap(({ groups }) => groups.map(({ id }) => id))
  const year = 8760 * hourColumns.length
  const apart = ids.map((id, k) => hoursApart(hours.map(({ groups }) => ({ groups: [groups.find(({ groupId }) => groupId === id)] })), own.hours.subarray(k * year, (k + 1) * year), tolerance))
  const parted = apart.flatMap(({ first }, group) => first ? [{ group, ...first }] : []).sort((a, b) => a.hour - b.hour)
  return { value, fast: own.bbio, points: Math.abs(value - own.bbio), needs, most: Math.max(...apart.map(({ most }) => most)), ...(parted.length ? { first: parted[0] } : {}) }
}

async function* imported(weather, files) {
  const years = new Map()
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const { position } of T.inspectRsee(text).buildings) {
      const name = [file, position]
      try {
        const { declaration } = T.importRsee(text, { building: position, permitDepositDate: '2025-01-01', automaticProtection: { eclimAutoLux: 20000, tophLimHighC: 26, tophLimLowC: 25 } })
        const location = T.siteOf(declaration), { zone } = location
        if (!years.has(zone)) years.set(zone, { csv: readFileSync(join(weather, zone + '_Th-BC.csv'), 'utf8'), source: 'official', id: zone })
        yield [name.join(' '), declaration, await T.loadClimate({ location, thBC: years.get(zone) })]
      } catch (error) { console.log(JSON.stringify({ name: name.join(' '), notImported: error.message.slice(0, 200) })) }
    }
  }
}

/** The rules of the closest profile that the engine has for these rooms. */
const roomRules = new Set(['MEETING_ROOM_AT_500_LUX', 'ROOM_DAYLIGHT_DIVIDED_TWICE'])
const closestWords = new Set(Object.entries(T.officialDifferences).flatMap(([id, { closest = [], words }]) => closest.includes('bbio') && !roomRules.has(id) ? [words.bbio] : []))
const profilesOf = rooms => ['published', rooms ? 'hypotheses:' + [...closestWords].join('+') : 'closest']

async function* random(of, from = 0, count = 8) {
  const example = T.exampleHouse('electric'), base = T.bioclimaticDeclaration(T.compile(example, T.teachingClimate(T.siteOf(example))))
  for (let seed = from; seed < from + count; seed++) {
    const building = of(seed, base)
    yield [seed, building, await climateOf(building)]
  }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [first, ...rest] = process.argv.slice(2), rooms = first === 'rooms', numbers = rooms || first === undefined || Number.isInteger(+first)
  for await (const [name, declaration, climate] of rooms ? random(randomRooms, ...rest.map(Number)) : numbers ? random(randomBuilding, ...[first, ...rest].filter(Boolean).map(Number)) : imported(first, rest)) for (const profile of profilesOf(rooms)) {
    let line
    try { line = await compareBuilding(T.withBbioProfile(T.compileBioclimatic(declaration, climate), profile)) } catch (error) { line = { library: error.message.slice(0, 300) } }
    console.log(JSON.stringify({ name, zones: declaration.building.zones.map(({ usage, groups }) => usage + ':' + groups.length).join(' '), profile, ...line }))
  }
}
