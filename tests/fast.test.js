// The fast Bbio of fast/ beside the library (docs/fast.md). `npm run fast:compare` does the same for as many random houses as you like.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadFast } from '../fast/index.js'
import { fastBbio, numbersOf, preparedBbio, refusals, rulesOf, supported, unsupported } from '../fast/bridge/index.js'
import { roomsOf } from '../fast/bridge/layout.js'
import { timetablesOf } from '../fast/bridge/timetables.js'
import { climateOf, compare } from '../fast/bridge/test/compare.js'
import { compareBuilding } from '../fast/bridge/test/compare-buildings.js'
import { examples } from '../fast/bridge/test/examples.js'
import { withPlants } from '../fast/bridge/test/plants.js'
import { randomRooms } from '../fast/bridge/test/random-building.js'
import { withScreens } from '../fast/bridge/test/random-blinds.js'
import { randomHouse } from '../fast/bridge/test/random-house.js'
import { yearOf } from '../fast/bridge/test/weather.js'
import {
  bioclimaticDeclaration, compile, compileBioclimatic, compileDeclaration, declaration, exampleHouse, loadClimate, officialDifferences, simulate, siteOf,
  teachingClimate, withBbioProfile
} from '../dist/index.js'
import { recordFile, recordOf, wasmFile } from '../tools/fast.js'

const house = exampleHouse('electric'), climate = teachingClimate(siteOf(house))
const base = bioclimaticDeclaration(compile(house, climate))
const randomStudy = async (seed, plants = false) => {
  const { house } = randomHouse(seed, base)
  if (plants) expect(withPlants(house)).toBeGreaterThan(0)
  return compileBioclimatic(house, await climateOf(house))
}

const screened = async seed => {
  const { house } = randomHouse(seed, base)
  expect(withScreens(house.building)).toBeGreaterThan(0)
  return [house, await climateOf(house)]
}

/** Points of Bbio between the two when each runs by itself. The worst of 330 random houses was 0.044. */
const FREE = 0.1
/**
 * With each hour from the temperatures of the library, the figures of the year agree to 1e-9 and every hour to 1e-7 of its size:
 * the library itself looks for the pressure of the air to 1e-9 Pa.
 */
async function agree(study) {
  const found = await compare(study, 1e-7)
  expect(found.first).toBeUndefined()
  expect(found.ledResult).toBeLessThan(1e-9)
  expect(found.points).toBeLessThan(FREE)
}

describe('the fast Bbio agrees with the library', () => {
  const both = ['published', 'closest']
  for (const [name, make] of examples()) for (const profile of both) {
    it(`${name}, ${profile}`, () => agree(withBbioProfile(make(), profile)))
  }
  // One house in each climate zone. The first has plants on its walls with the rules of the text.
  for (let seed = 1000; seed < 1008; seed++) for (const profile of both) {
    it(`random house ${seed}, ${profile}`, async () => agree(withBbioProfile(await randomStudy(seed, seed === 1000 && profile === 'published'), profile)))
  }
  it('random house 2 with screens against glare, closest', async () => agree(withBbioProfile(compileBioclimatic(...await screened(2)), 'closest')))
  // The two days that stay in the sum of cold (AMB-625) give it another day in autumn: 309 and not 308.
  it('random house 27, closest', async () => agree(withBbioProfile(await randomStudy(27), 'closest')))
  // Offices have a conventional ventilation by the hours of use, with a density of its own in the engine (AMB-626).
  it('offices of 24 m in three groups: the leak of their roof stands at the top with a rule of its own, and not with that of homes (AMB-679)', async () => {
    const office = randomRooms(0, base)
    for (const zone of office.building.zones) Object.assign(zone.infiltrationGeometry, { hZone: 24, pressureHeightBand: 'FROM_15_TO_50_M' })
    const study = compileBioclimatic(office, await climateOf(office)), published = (await simulate(study, { indicators: ['bbio'] })).bbio.value
    expect((await simulate(withBbioProfile(study, 'hypotheses:air-between-storeys'), { indicators: ['bbio'] })).bbio.value).toBe(published)
    const found = await compareBuilding(withBbioProfile(study, 'hypotheses:roof-leak'))
    expect(found.library ?? found.reason).toBeUndefined()
    expect(found.points).toBeLessThan(1e-9)
    expect(found.value).toBeGreaterThan(published + 1)
  })
  it('invented offices, closest', async () => {
    const offices = randomRooms(0, base), found = await compareBuilding(withBbioProfile(compileBioclimatic(offices, await climateOf(offices)), 'closest'))
    expect(found.library ?? found.reason).toBeUndefined()
    expect(found.first).toBeUndefined()
    expect(found.points).toBeLessThan(1e-9)
  })
  for (const [id, { words }] of Object.entries(officialDifferences)) if (words.bbio && supported[id] === 'engine') {
    it(`${id} by itself`, async () => {
      // In house 89 the heating and the cooling season run together. In 27 the heating starts again in spring, a day later than by the text.
      const study = withBbioProfile(await randomStudy({ WINDOWS_WITH_BOTH_SEASONS: 89, HEATING_START_SUM: 27 }[id] ?? 6), 'hypotheses:' + words.bbio)
      expect(rulesOf(preparedBbio(study))).toEqual([id])
      await agree(study)
    })
  }
})

it('knows every rule of the register, or lists it as unknown', () => {
  const rules = Object.entries(officialDifferences)
  expect([...Object.keys(supported), ...Object.keys(unsupported)].sort()).toEqual(rules.map(([id]) => id).sort())
  for (const [id, { closest }] of rules) if (closest.includes('bbio')) expect(supported).toHaveProperty(id)
})

describe('a refusal', () => {
  const window = change => ({ envelope: { windows: [first] } }) => { Object.assign(first, change) }
  /** What brings each code about, in the building or the Bbio declaration of a study that is not refused. */
  const changes = {
    NOT_A_HOUSE: building => { building.zones[0].usage = 29 },
    SHARED_AIR: (_, bbio) => { bbio.sharedZoneBbio = { hall: 'ANOTHER' } },
    SOLARIZED_BUFFER: building => { building.solarizedBuffers = [{}] },
    BUFFER_WINDOW: window({ buffered: true }),
    POINT_BRIDGE: ({ envelope }) => { envelope.pointThermalBridges = [{}] },
    VENETIAN_BLIND: window({ pmType: 'store_venitien' }),
    SECOND_PROTECTION: window({ pmType: undefined, hasSecondPM: true }),
    NEAR_MASKS: ({ envelope }) => { envelope.walls.find(wall => wall.opaqueSolar.exposure === 'EXTERIOR').opaqueSolar.nearMasks = [1, 2].map(width => ({ kind: 'vertical-left', depth: 1, clearance: 0, width })) },
    SITE_WIND: ({ envelope }) => { envelope.windExposure = 'sheltered' },
    NO_LEAK: ({ envelope }) => { envelope.q4PaSurf = 0 },
    // Without a conductance the heat balance has no place for the sun on the bridges.
    SUN_WITHOUT_LOSS: ({ envelope }) => {
      for (const kind of ['walls', 'roofs', 'floors']) for (const surface of envelope[kind]) surface.uValue = 0
      for (const bridge of envelope.linearThermalBridges) Object.assign(bridge, { psiValue: 0, radiation: { mode: 'SIMPLIFIED', sfC: 0.05, sfE: 0.05 } })
    },
    LOSS: ({ envelope }) => { envelope.linearThermalBridges[0].psiValue = 5000 },
    GLASS: window({ area: 5000 }),
    START: (_, bbio) => { bbio.initialization.mode = 'cyclic' },
    SETPOINT: building => { building.zones[0].groups[0].heatingSetpoint = 20 },
    SHUTTER: window({ pmType: 'volet', gpmControl: 'other' }),
    UNKNOWN_FIELD: ({ envelope }) => { envelope.walls[0].somethingNew = 1 },
    INCOMPLETE: building => { building.zones[0].groups[0].area = NaN }
  }
  for (const [code, change] of Object.entries(changes)) it(code, async () => {
    const prepared = preparedBbio(await randomStudy(2))
    // A plain copy: the library's own objects cannot be changed.
    const { zones: [zone], ...rest } = prepared.building
    const { building, bbio } = globalThis.structuredClone({ building: { ...rest, zones: [{ ...zone }] }, bbio: prepared.bbio })
    expect(numbersOf({ building, bbio }).length).toBeGreaterThan(100)
    change(building, bbio)
    expect(() => numbersOf({ building, bbio })).toThrow(expect.objectContaining({ name: 'Refused', code }))
  })

  it('is not given for a building that leaves out its wind exposure, which the library takes as an average one', async () => {
    const { zones, ...rest } = declaration(compile(house, climate)).building, { windExposure, ...envelope } = rest.envelope
    expect(windExposure).toBe('average')
    const study = compileBioclimatic({ ...base, building: { ...rest, zones, envelope } }, climate)
    const report = await simulate(study, { indicators: ['bbio'] })
    expect((await loadFast()).bbio(study).bbio).toBeCloseTo(report.bbio.value, 6)
  })
  it('SEVERAL_ZONES and NOT_A_HOUSE, for the Cep of what only the Bbio and the DH have', async () => {
    const { building } = preparedBbio(await randomStudy(2)), [zone] = building.zones, of = zones => () => roomsOf({ ...building, zones })
    expect(of([zone, zone])).toThrow(expect.objectContaining({ code: 'SEVERAL_ZONES' }))
    expect(of([{ ...zone, usage: 2 }])).toThrow(expect.objectContaining({ code: 'NOT_A_HOUSE' }))
  })
  it('RULE, for a profile that nobody told it about', () => {
    expect(() => rulesOf({ bbio: { comparisonProfile: 'unheard-of' } })).toThrow(expect.objectContaining({ code: 'RULE' }))
  })
  it('NO_WEATHER, for a climate with a hot year alone', async () => {
    const { csv } = yearOf('H1a')
    const hot = await loadClimate({ location: climate.location, thD: { csv, id: 'hot', source: 'A typical year in the place of a hot one' } })
    expect((await loadFast()).bbio(compileBioclimatic(base, hot))).toMatchObject({ refused: 'NO_WEATHER' })
  })
  it('NOT_PREPARED, for a study without a Bbio declaration', async () => {
    const { bbio, ...rest } = declaration(compile(house, climate))
    expect(bbio).toBeDefined()
    const study = compileDeclaration(rest, climate)
    expect(study.preflight.bbio.status).toBe('unsupported')
    expect((await loadFast()).bbio(study)).toMatchObject({ refused: 'NOT_PREPARED' })
  })
  it('has a test here for every code, and each stands in the types and the guide', () => {
    const codes = Object.keys(refusals).sort()
    // Those of the equipment, the openings and the Cep are in fast-dh.test.js and fast-cep.test.js, STOPPED is in dry-mountain-air.test.js, and LIBRARY in fast-refusals.test.js.
    expect([...Object.keys(changes), 'SEVERAL_ZONES', 'RULE', 'COOLING', 'NO_WEATHER', 'NOT_PREPARED', 'VENTILATION', 'EQUIPMENT', 'FANS', 'OPENING', 'STOPPED', 'LIBRARY'].sort()).toEqual(codes)
    const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')
    expect([...read('../fast/index.d.ts').matchAll(/^ {2}\| '(\w+)'$/gm)].map(([, code]) => code).sort()).toEqual(codes)
    expect([...read('../docs/fast.md').matchAll(/^\| `([A-Z_]+)` \|/gm)].map(([, code]) => code).sort()).toEqual(codes)
  })
})

describe('the entry libthbce2020/fast', () => {
  it('gives the four figures of the report', async () => {
    const study = compile(house, climate), report = await simulate(study, { indicators: ['bbio'] })
    const { heatingNeeds, coolingNeeds, lightingNeeds } = report.bbio.detail.components
    const found = (await loadFast()).bbio(study)
    expect(Object.keys(found)).toEqual(['bbio', 'heatingNeeds', 'coolingNeeds', 'lightingNeeds'])
    for (const [name, value] of Object.entries({ bbio: report.bbio.value, heatingNeeds, coolingNeeds, lightingNeeds })) expect(found[name]).toBeCloseTo(value, 6)
  })
  it('takes the file as bytes or by its address', async () => {
    const study = compile(house, climate), address = new URL('../fast/thbce.wasm', import.meta.url), bytes = readFileSync(address)
    const { bbio } = (await loadFast()).bbio(study)
    for (const source of [bytes, new Uint8Array(bytes).buffer, address, address.href, 'data:application/wasm;base64,' + bytes.toString('base64')]) {
      expect((await loadFast(source)).bbio(study).bbio).toBe(bbio)
    }
  })
  it('does not mix up the rules or the houses that share a climate', async () => {
    const fast = await loadFast(), study = await randomStudy(5), closest = withBbioProfile(study, 'closest')
    const [first, other] = [study, closest].map(each => fast.bbio(each).bbio)
    expect(other).not.toBe(first)
    expect([study, closest].map(each => fast.bbio(each).bbio)).toEqual([first, other])
    // The sun that it keeps for one set of rules does not reach the other.
    expect((await loadFast()).bbio(closest).bbio).toBe(other)
  })
  it('calculates above 2 GB of memory, and keeps only the last climates when a loop makes many', async () => {
    const { WebAssembly } = globalThis, begin = WebAssembly.instantiate
    let memory
    WebAssembly.instantiate = async (...given) => { const made = await begin(...given); memory = made.instance.exports.memory; return made }
    const fast = await fastBbio(readFileSync(wasmFile), 3).finally(() => { WebAssembly.instantiate = begin }), on = own => fast.bbio(compileBioclimatic(base, own)), { bbio } = on(climate)
    memory.grow(2 ** 15)
    for (let i = 0; i < 4; i++) expect(on(teachingClimate(siteOf(house))).bbio).toBe(bbio)
    const full = memory.buffer.byteLength
    expect(full).toBeGreaterThan(2 ** 31 + 2 ** 22)
    for (let i = 0; i < 6; i++) on(teachingClimate(siteOf(house)))
    expect(memory.buffer.byteLength - full).toBeLessThan(2 ** 23)
    // The first climate has left, and comes back.
    expect(on(climate).bbio).toBe(bbio)
  }, 60000)
  it('refuses with a code and words', async () => {
    const study = await randomStudy(5)
    preparedBbio(study).building.envelope.pointThermalBridges.push({})
    const { refused, reason } = (await loadFast()).bbio(study)
    expect(refused).toBe('POINT_BRIDGE')
    expect(reason.length).toBeGreaterThan(10)
  })
})

it('hands over for flats the timetables that the engine has built in', () => {
  const { about, ...builtIn } = JSON.parse(readFileSync(new URL('../fast/engine/src/timetables.json', import.meta.url), 'utf8'))
  expect(about).toBeTruthy()
  expect(timetablesOf(1)).toEqual(builtIn)
  expect(timetablesOf(0.9).values).toMatchObject({ Rat_loc: [0.9, expect.closeTo(0.1, 12)], is_hab: [1, 0], Q_max_proc: [5.7, 0], Q_max_occ: [90, 0] })
})
it('has the file that its sources gave (otherwise: npm run fast)', () => {
  expect(JSON.parse(readFileSync(recordFile, 'utf8'))).toEqual(recordOf(readFileSync(wasmFile)))
})
