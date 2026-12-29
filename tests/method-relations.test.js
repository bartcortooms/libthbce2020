// Relations between two runs that hold whatever the values are, and the register of interpretations.
// More insulation does not always lower Bbio (it can add cooling), so nothing here says it does.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, compileShell, exampleCollective, exampleShell, simulate, siteOf, teachingClimate } from 'libthbce2020'

const climate = teachingClimate(siteOf(exampleShell()))
const copy = value => JSON.parse(JSON.stringify(value))

async function shell (change, options) {
  const input = exampleShell()
  change(input)
  const result = await simulate(compileShell(input, climate), options)
  expect(result.bbio.status).toBe('computed')
  return result
}
const heating = result => result.bbio.detail.annualEnergy.heating

/** Side-by-side copies of one flat, each with its own slab and roof, in one block of the same height. */
function row (count) {
  const input = copy(exampleCollective())
  const { building } = input
  const [zone] = building.zones
  const { envelope } = building
  const ids = Array.from({ length: count }, (_, i) => 'flat-' + i)
  const forEach = items => ids.flatMap(id => items.map(item => ({ ...copy(item), id: id + '-' + item.id, groupId: id })))
  const middle = items => items.filter(item => item.groupId === 'middle')
  Object.assign(envelope, { walls: forEach(middle(envelope.walls)), windows: forEach(middle(envelope.windows)), floors: forEach(envelope.floors), roofs: forEach(envelope.roofs) })
  zone.groups = ids.map((id, i) => {
    const group = { ...copy(zone.groups[1]), id }
    group.residentialBbioVentilationSystems = group.residentialBbioVentilationSystems.map(system => ({ ...system, groupId: id, systemId: id + '-ventilation' }))
    group.regulatoryReferenceSurface.provenance.sourceField = `building.zones[0].groups[${i}].regulatoryReferenceSurface.value`
    return group
  })
  zone.dwellingInfo.numberOfDwellings = count
  zone.infiltrationGeometry.hZone = 2.5
  building.regulatoryReferenceSurface.value = 60 * count
  input.bbio.sharedZoneBbio.initialHumidity = ids.map(groupId => ({ groupId, endHour: 0, humidity: 0.006 }))
  return input
}

describe('relations that hold whatever the values', () => {
  it('lets in solar gains in proportion to the glazed area', async () => {
    const hours = Array.from({ length: 48 }, (_, i) => 4000 + i)
    const [single, double] = await Promise.all([1, 2].map(factor => shell((input) => {
      for (const window of input.envelope.windows) window.areaM2 *= factor
    }, { hours })))
    let lit = 0
    single.hours.bbio.forEach((hour, i) => hour.groups[0].bays.forEach((bay, j) => {
      const other = double.hours.bbio[i].groups[0].bays[j]
      expect(other.irradianceWm2).toBe(bay.irradianceWm2)
      for (const key of ['fs1W', 'fs2W', 'fs3W']) expect(other[key]).toBeCloseTo(2 * bay[key], 8)
      if (bay.fs1W > 0) lit++
    }))
    expect(lit).toBeGreaterThan(50)
  })

  it('needs more heating when a wall or roof lets more heat out, or when the envelope leaks more', async () => {
    const reference = heating(await shell(() => {}))
    const worse = {
      wall: input => { input.envelope.wall.uValue += 0.05 },
      roof: input => { input.envelope.roof.uValue += 0.05 },
      bridge: input => { input.envelope.bridges[0].psiValue += 0.1 },
      leaks: input => { input.q4PaSurf += 0.2 }
    }
    for (const [name, change] of Object.entries(worse)) expect(heating(await shell(change)), name).toBeGreaterThan(reference)
  })

  it('gives the same result per m² for two, three or five identical dwellings', async () => {
    const [two, ...others] = await Promise.all([2, 3, 5].map(async count => (await simulate(compileBioclimatic(row(count), climate))).bbio))
    expect(two.status).toBe('computed')
    for (const other of others) expect(other.value).toBeCloseTo(two.value, 8)
  })

  it('weighs the needs 2, 2 and 5: Bbio = 2 heating + 2 cooling + 5 lighting (Annexe II §5.2.1, eq. 126; Annexe III table 331, p. 1358)', async () => {
    const { bbio } = await shell((input) => { for (const window of input.envelope.windows) window.areaM2 *= 2 })
    const { heatingNeeds, coolingNeeds, lightingNeeds } = bbio.detail.components
    expect(Math.min(heatingNeeds, coolingNeeds, lightingNeeds)).toBeGreaterThan(0)
    expect(bbio.value).toBeCloseTo(2 * heatingNeeds + 2 * coolingNeeds + 5 * lightingNeeds, 8)
  })
})

describe('register of interpretations', () => {
  const root = new globalThis.URL('../', import.meta.url)
  const read = (folder, pattern) => readdirSync(new globalThis.URL(folder, root), { recursive: true }).filter(name => pattern.test(name))
    .map(name => readFileSync(new globalThis.URL(folder + name, root), 'utf8')).join('\n')
  const keys = (text, pattern) => new Set(Array.from(text.matchAll(pattern), match => match[1]))
  const used = keys(read('src/', /\.ts$/), /\b(AMB-\d{3})\b/g)
  // An entry is the line that opens it, « - **AMB-012 · Title** » or the table row « | AMB-012 | », not a mention.
  const entries = keys(read('docs/interpretations/', /^(?!README).*\.md$/), /^(?:- \*\*|\| )(AMB-\d{3}) [·|] /gm)

  it('explains every AMB key named in src/', () => {
    expect(used.size).toBeGreaterThan(50)
    expect([...used].filter(key => !entries.has(key))).toEqual([])
  })
  it('has no entry that src/ no longer names', () => expect([...entries].filter(key => !used.has(key))).toEqual([]))
})
