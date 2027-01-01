// A sunlit space that touches both zones of a building or several groups (AMB-371), and gas boilers of the homes of both zones in one record (AMB-370).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { compileDeclaration, importRsee, inspectRsee, importRseeEnergy, importRseeGroups, importRseeZones, simulate, simulateGroups, simulateZones, simulateZonesOfGroups, siteOf, teachingClimate } from 'libthbce2020'
import { calculateSolarizedBufferHour, prepareSolarizedBuffer, sourceSolarizedBufferStart } from '../dist/method/core/building/solarized-buffer.js'
import { spacesBeside } from '../dist/shared-spaces.js'
import { loadFast } from '../fast/index.js'
import { maker } from '../examples/studio/energy.ts'
import { figuresOfRun } from '../examples/studio/figures.ts'
import { readHouse } from '../examples/studio/study-read.ts'
import { cepOfPicture } from './atelier-energy.js'
import { codes, component, heatedByGas, joined, leaves, replaced, tied, together } from './rsee-homes.js'

// Invented values throughout.
const garage = /<Espace_Tampon_Non_Solarise>.*?<\/Espace_Tampon_Non_Solarise>/s
const glass = (index, alpha) => `<Paroi_Ext_ET>${leaves({ Index: index, Alpha: alpha, Beta: 90, Aue: 12, Uue: 1.9, Swe_ap: 0.2, Swe_sp: 0.5, Tle_ap: 0.25, Tle_sp: 0.6, Rouv_max: 0.3 })}<Masque_Collection></Masque_Collection></Paroi_Ext_ET>`
const hall = `<Espace_Tampon_Solarise>${leaves({ Index: 7, Name: 'MARKER-hall', A_et: 14, Volet: 33, Httfet: 1.2, Uet_pb: 0.4, Is_Protected: 1, Protet_ext: 0, Id_surv: 1, Def_Qv_et_base: 1, Qv_et_base: 20, b_et_solarise: 0.6 })}` +
  `<Paroi_Ext_ET_Collection>${glass(1, 0)}${glass(2, 270)}</Paroi_Ext_ET_Collection></Espace_Tampon_Solarise>`
const besideHall = xml => replaced(xml, garage, hall), outdoors = xml => replaced(xml, /<Id_Et>7</g, '<Id_Et>0<')
// Air does not cross these flats in winter. In summer they are like the others.
const still = xml => replaced(xml, '<Is_Traversant>1<', '<Is_Traversant>0<'), poor = xml => replaced(xml, /<Uk>[\d.]+</g, '<Uk>0.7<')
/** The boilers of both zones as one record, for as many homes. */
const oneRecord = (first, second, homes) => [/<Generation><Index>107<.*?<\/Generation>/s, /<Distribution_Intergroupe_ECS><Index>103<.*?<\/Distribution_Intergroupe_ECS>/s, /<Distribution_Intergroupe_Chaud><Index>101<.*?<\/Distribution_Intergroupe_Chaud>/s]
  .reduce((text, own) => replaced(text, own, ''), replaced(replaced(replaced(joined(first, second), /<Id_Dist_1re>101</g, '<Id_Dist_1re>1<'), /<Id_Dist_Primaire>103</g, '<Id_Dist_Primaire>3<'), /<Rdim>\d+</, `<Rdim>${homes}<`))
const flats = (count, options) => heatedByGas(count, { usage: 2, ...options })
const figures = ['dh', 'finalEnergy', 'cep', 'cepNr'], near = (found, wanted, name, precision) => expect(Math.abs(found - wanted) / Math.abs(wanted), name).toBeLessThan(precision)
/** Two zones differ in how the wind presses on them (Annexe III Tableaux 23 and 24), so homes can only be alike in a year without wind. */
function windless(declaration) {
  // The climate freezes each hour as soon as it is there.
  const { freeze } = Object, frozen = vi.spyOn(Object, 'freeze').mockImplementation(item => { if (typeof item?.windSpeed === 'number') item.windSpeed = 0; return freeze(item) })
  try { return teachingClimate(siteOf(declaration)) } finally { frozen.mockRestore() }
}
const zonesIn = xml => importRseeZones(xml).zones.map(zone => { expect(codes(zone.blockers)).toEqual([]); return zone })
const compiled = declarations => { const climate = windless(declarations[0]); return declarations.map(item => compileDeclaration(item, climate)) }
const run = (declarations, options = {}) => simulateZones(compiled(declarations), { indicators: figures, ...options })

describe('the gas boilers of the homes of both zones in one record', () => {
  it('are the boilers of one building when the homes are alike', async () => {
    const zones = zonesIn(oneRecord(flats(2), still(flats(3)), 5)), declarations = zones.map(({ declaration }) => declaration)
    for (const { approximated } of zones) expect(approximated).toContainEqual(expect.objectContaining({ code: 'BOILERS_OF_BOTH_ZONES', count: 5 }))
    const [one, other] = declarations.map(item => component(item, 'boiler').installation)
    expect(one).toMatchObject({ homes: 5, generator: { count: 5, nominalPower: 24000, location: 'HEATED_VOLUME' } })
    expect(other.generator.generationId).toBe(one.generator.generationId)
    // The circuits of the homes stay their own: 0.3 m³/h in each.
    for (const { hydraulic } of [one, other]) expect(hydraulic.nominalFlowM3PerHour).toBeCloseTo(0.3, 12)
    const both = await run(declarations), whole = importRseeEnergy(flats(5)).declaration, alone = await simulate(compiled([whole])[0], { indicators: figures })
    // Openings of windows make rounding grow in some hours (AMB-217).
    for (const zone of both.zones) for (const key of figures) near(zone[key].value, alone[key].value, key, 1e-5)
  }, 120000)

  it('each do an equal part when the zones differ', async () => {
    const { zones } = await run(zonesIn(oneRecord(flats(2), still(poor(flats(3))), 5)).map(({ declaration }) => declaration), { indicators: ['finalEnergy'], hours: 'all' })
    const [first, second] = zones.map(({ hours }) => hours.energy)
    let compared = 0
    for (const [i, own] of first.entries()) {
      const other = second[i], asked = [2 * own.services.heating.freshWh, 3 * other.services.heating.freshWh], total = asked[0] + asked[1]
      if (total === 0) continue
      compared++
      // Annexe III Eqs. 996 and 1739: the gas goes by demand, whatever boiler burns it.
      expect(2 * own.gasWh.heating).toBeCloseTo((2 * own.gasWh.heating + 3 * other.gasWh.heating) * asked[0] / total, 6)
    }
    expect(compared).toBeGreaterThan(1000)
  }, 120000)

  it('are refused when the record counts other homes, or stands elsewhere', () => {
    const blocked = xml => importRseeZones(xml).zones.map(({ summer }) => codes(summer.blockers))
    for (const homes of [2, 3, 4, 10]) for (const found of blocked(oneRecord(flats(2), still(flats(3)), homes))) expect(found).toEqual(expect.arrayContaining(['ZONES_SHARE_GENERATION', 'HOT_WATER_SYSTEM']))
    for (const found of blocked(replaced(oneRecord(flats(2), still(flats(3)), 5), '<Pos_Gen>1<', '<Pos_Gen>0<'))) expect(found).toContain('HOT_WATER_SYSTEM')
  })
})

/** The hall and what the surfaces of each zone conduct to it. */
const conductedBy = declarations => spacesBeside(compiled(declarations), declarations, 'zones').map(spaces => [...spaces.values()][0])

describe('a sunlit space that touches both zones', () => {
  it('stands whole in both studies, each with its own surfaces', () => {
    const declarations = zonesIn(besideHall(joined(flats(2), still(flats(3))))).map(({ declaration }) => declaration), [one, other] = declarations.map(({ building }) => building.solarizedBuffers[0])
    const whole = importRsee(besideHall(joined(flats(2), still(flats(3))))).declaration.building.solarizedBuffers[0]
    expect({ ...one, interfaceIds: [] }).toEqual({ ...whole, interfaceIds: [] })
    expect({ ...other, interfaceIds: [] }).toEqual({ ...whole, interfaceIds: [] })
    expect([...one.interfaceIds, ...other.interfaceIds].sort()).toEqual([...whole.interfaceIds].sort())
    expect(new Set([...one.interfaceIds, ...other.interfaceIds]).size).toBe(whole.interfaceIds.length)
  })

  it('knows what the surfaces of the other zone conduct (Eqs. 106 and 107)', () => {
    const declarations = zonesIn(besideHall(joined(flats(2), still(poor(flats(3)))))).map(({ declaration }) => declaration), beside = conductedBy(declarations)
    declarations.forEach(({ building: { envelope, solarizedBuffers: [{ interfaceIds }], zones: [zone] } }, i) => {
      const faces = items => items.filter(({ id }) => interfaceIds.includes(id))
      const byHand = faces([...envelope.walls, ...envelope.floors, ...envelope.roofs]).reduce((sum, { area, uValue }) => sum + area * uValue, 0) +
        faces(envelope.windows).reduce((sum, { area, uValue }) => sum + area * uValue, 0) + faces(envelope.linearThermalBridges).reduce((sum, { length, psiValue }) => sum + length * psiValue, 0)
      expect(byHand).toBeGreaterThan(0)
      // The other zone gets what this one conducts.
      expect(beside[1 - i]).toEqual([{ groupId: zone.groups[0].id, wattsPerKelvin: expect.closeTo(byHand, 9) }])
    })
  })

  describe('in a year', () => {
    let differing, declarations
    beforeAll(async () => {
      declarations = zonesIn(besideHall(joined(flats(2), still(poor(flats(3)))))).map(({ declaration }) => declaration)
      differing = await run(declarations)
    }, 120000)

    it('is that of the fast calculation', async () => {
      const fast = await loadFast(), zones = compiled(declarations), { zones: found } = fast.dhZones(zones)
      for (const [i, { groups: [{ dh }] }] of found.entries()) near(dh, differing.zones[i].dh.value, 'dh', 1e-3)
      near(fast.cepZones(zones).cep, differing.cep.value, 'cep', 1e-4)
    })

    let known
    /** Homes that are alike in both zones, calculated once. */
    const alikeZones = () => (known ??= run(zonesIn(besideHall(joined(flats(2), still(flats(3))))).map(({ declaration }) => declaration)))

    it('is the space of one building when the homes are alike', async () => {
      const alike = await alikeZones(), alone = await simulate(compiled([importRseeEnergy(besideHall(flats(5))).declaration])[0], { indicators: figures })
      for (const zone of alike.zones) for (const key of figures) near(zone[key].value, alone[key].value, key, 1e-5)
    }, 120000)
    it('does not depend on the order of the zones', async () => {
      const swapped = await run([...declarations].reverse())
      for (const key of figures) for (const i of [0, 1]) near(swapped.zones[1 - i][key].value, differing.zones[i][key].value, key, 1e-9)
    }, 120000)
    it('also stands beside one plant for both', async () => {
      const { zones } = await run(zonesIn(besideHall(oneRecord(flats(2), still(flats(3)), 5))).map(({ declaration }) => declaration)), alone = await simulate(compiled([importRseeEnergy(besideHall(flats(5))).declaration])[0], { indicators: figures })
      for (const zone of zones) for (const key of figures) near(zone[key].value, alone[key].value, key, 1e-5)
    }, 120000)
    it('also stands beside several groups of one of the zones (AMB-430)', async () => {
      const { zones } = importRseeGroups(besideHall(joined(flats(2), together(still(flats(1)), still(flats(2)))))), all = zones.flatMap(({ energy }) => energy)
      for (const { blockers } of all) expect(codes(blockers)).toEqual([])
      const [first, second, third] = compiled(all.map(({ declaration }) => declaration)), cut = await simulateZonesOfGroups([{ groups: [first] }, { groups: [second, third] }], { indicators: figures })
      const whole = await alikeZones()
      for (const [z, { groups }] of cut.zones.entries()) for (const group of groups) for (const key of figures) near(group[key].value, whole.zones[z][key].value, key, 1e-5)
    }, 120000)
    it('changes the zone beside it', async () => {
      // The first zone keeps its homes and gets better insulated neighbours. Only the hall lies between them, and it is a little warmer or colder for that.
      const others = await alikeZones()
      expect(others.zones[0].finalEnergy.value).not.toBeCloseTo(differing.zones[0].finalEnergy.value, 3)
      near(others.zones[0].finalEnergy.value, differing.zones[0].finalEnergy.value, 'first zone', 0.05)
    }, 120000)
    it('leaves no result to one zone alone, nor a Bbio to each', async () => {
      const [first] = compiled(declarations), { dh, bbio, cep } = await simulate(first)
      for (const measure of [dh, bbio, cep]) expect(measure).toMatchObject({ status: 'unsupported' })
      expect(JSON.stringify(dh)).toContain('simulateZones')
      const both = await run(declarations, { indicators: ['bbio'] })
      expect(both.bbio.status).toBe('unsupported')
    }, 120000)
    it('is refused in other words, or without the other zone', async () => {
      const changed = change => { const copy = globalThis.structuredClone(declarations); change(copy[1].building); return run(copy) }
      await expect(changed(({ solarizedBuffers: [space] }) => { space.floorAreaM2 = 15 })).rejects.toThrow('same words')
      await expect(changed(building => { delete building.solarizedBuffers })).rejects.toThrow('every group that it touches')
    }, 120000)
  })
})

describe('the balance of a sunlit space beside two zones', () => {
  it('weighs the air of both by what they conduct (Eqs. 106 to 108)', () => {
    const [{ building: { solarizedBuffers: [declared] } }] = zonesIn(besideHall(joined(flats(2), still(flats(3))))).map(({ declaration }) => declaration)
    const dark = { ...declared, planes: declared.planes.map(plane => ({ ...plane, solarUnprotected: 0, solarProtected: 0 })) }, [one, other] = dark.linkedGroupIds
    const prepared = prepareSolarizedBuffer(dark, [{ groupId: one, wattsPerKelvin: 10 }, { groupId: other, wattsPerKelvin: 30 }]), start = sourceSolarizedBufferStart(prepared, 'TH_C')
    const group = (groupId, airC) => ({ groupId, previousEndHour: 1, previousAirTemperatureC: airC, previousOperativeTemperatureC: airC, occupied: true, residentialOrAccommodation: true, heatingAuthorized: true, coolingAuthorized: false })
    const night = dark.planes.map(({ id }) => ({ planeId: id, directWattsPerM2: 0, diffuseWattsPerM2: 0, reflectedWattsPerM2: 0, illuminanceLux: 0 }))
    const hour = calculateSolarizedBufferHour(prepared, { endHour: 2, legalHour: 3, exteriorTemperatureC: 0, localWindMetersPerSecond: 0, groups: [group(one, 16), group(other, 20)], planes: night, previous: { ...start, endHour: 1 } })
    // (10 · 16 + 30 · 20) / 40 = 19 °C. Outside: 2 · 12 · 1.9 of glass, 14 · 0.4 of floor and 0.34 · 20 of air = 58 W/K. Inside 40 W/K.
    expect(hour.equivalentGroupAirC).toBeCloseTo(19, 12)
    const balance = 40 * 19 / 98, nextC = balance - (balance - 10) * Math.exp(-98 * 3600 / (200000 * 14))
    expect(hour.next.airTemperatureC).toBeCloseTo(nextC, 10)
    expect(hour.thermalFactor).toBeCloseTo((19 - nextC) / 19, 10)
  })
})

describe('a sunlit space that touches several groups', () => {
  it('is that of one group when the homes are alike', async () => {
    const read = xml => importRseeGroups(xml).zones[0], { energy, options } = read(besideHall(together(tied(3), tied(1)))), [one] = read(besideHall(tied(4))).energy
    for (const { blockers } of energy) expect(codes(blockers)).toEqual([])
    const declared = energy.map(({ declaration }) => declaration), { groups } = await simulateGroups(compiled(declared), { ...options, indicators: figures })
    const alone = await simulate(compiled([one.declaration])[0], { indicators: figures })
    for (const group of groups) for (const key of ['dh', 'finalEnergy', 'cep']) near(group[key].value, alone[key].value, key, 1e-5)
  }, 120000)
  it('does nothing to a group that does not touch it', async () => {
    const both = besideHall(together(tied(3), tied(2))), parts = both.split(/(?=<Groupe>)/)
    expect(parts).toHaveLength(3)
    // Three groups: two around the hall and one outdoors.
    const third = outdoors(parts[2].match(/<Groupe>.*?<\/Groupe>/s)[0]).replace('<Index>2<', '<Index>3<')
    const xml = replaced(replaced(both, '</Groupe_Collection>', () => third + '</Groupe_Collection>'), '<NB_logement>5<', '<NB_logement>7<')
    const { groups, options } = importRseeGroups(xml).zones[0]
    for (const { blockers } of groups) expect(codes(blockers)).toEqual([])
    expect(groups.map(({ declaration }) => declaration.building.solarizedBuffers?.length ?? 0)).toEqual([1, 1, 0])
    const { groups: results } = await simulateGroups(compiled(groups.map(({ declaration }) => declaration)), options)
    for (const { dh } of results) expect(dh.status).toBe('computed')
  }, 120000)
  it('is refused for groups of several houses', () => {
    const houses = besideHall(together(replaced(tied(2), /<Usage>2</, '<Usage>1<'), replaced(tied(1), /<Usage>2</, '<Usage>1<')))
    for (const { declaration } of importRseeGroups(houses).zones[0].groups) expect(declaration).toBeUndefined()
  })
})

describe('the Atelier', () => {
  const said = []
  beforeAll(async () => {
    vi.stubGlobal('self', { postMessage: message => said.push(message) })
    await import('../examples/studio-worker.ts')
  })
  afterAll(() => vi.unstubAllGlobals())

  it('has all figures of a building with such a hall and such boilers, and names the boilers of the homes', async () => {
    const xml = besideHall(oneRecord(flats(2), still(flats(3)), 5)), house = JSON.parse(readHouse(xml, inspectRsee(xml).buildings, 0).json)
    await globalThis.self.onmessage({ data: { type: 'run', run: 1, house, rules: 'text' } })
    expect(said.filter(({ type }) => type === 'error')).toEqual([])
    const { report, curves, parts } = said.at(-1), run = { inputs: {}, files: {}, house, shell: false, report, curves, parts }
    const climate = teachingClimate(siteOf(house)), found = await simulateZones(zonesIn(xml).map(({ declaration }) => compileDeclaration(declaration, climate)), { indicators: figures })
    expect(figuresOfRun(run).dhOf).toEqual(found.zones.map(({ dh }) => expect.closeTo(dh.value, 6)))
    expect(cepOfPicture(run).cep).toBeCloseTo(found.cep.value, 3)
    expect(maker(run)).toBe('Chaudières gaz')
  }, 120000)
})
