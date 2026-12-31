// Homes which a study file describes as several thermal groups of one zone (AMB-215).
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, importRsee, importRseeEnergy, importRseeSummer, importRseeZones, inspectRsee, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { groupedFlats, syntheticRsee } from './rsee-fixture.js'

const { whole, grouped, sized, marked, cold, large, usual } = groupedFlats()
const bbioOf = async (xml, options) => {
  const { declaration } = importRsee(xml)
  const report = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['bbio'], ...options })
  expect(report.bbio.status, JSON.stringify(report.bbio)).toBe('computed')
  expect(report.assumptionWarnings).toEqual([])
  return report
}
const pointsOf = ({ bbio }) => bbio.detail.needsOutputs.groups.map(group => group.annual.totalBbio)
const refusal = xml => {
  const { importable, refusal: found } = inspectRsee(xml).buildings[0]
  expect(importable).toBe(false)
  expect(() => importRsee(xml)).toThrow(found.message)
  return found
}

describe('several groups of one zone in a study file', () => {
  it('keeps the area, the airflow and the surfaces of each group, and the homes of the zone', () => {
    const { declaration: { building, bbio }, report } = importRsee(whole), [zone] = building.zones
    expect(report.building).toEqual({ position: 0, of: 1, dwellings: 7, usage: 2 })
    expect(report.unrecognised).toEqual([])
    expect(building.regulatoryReferenceSurface.value).toBe(350)
    expect(zone.groups.map(group => [group.area, group.volume, group.residentialBbioVentilationSystems[0].hygieneFlow])).toEqual([[100, 250, 120], [150, 375, 180], [100, 250, 120]])
    // Annexe III Eqs. 33 and 34: the mean home is that of the whole zone, with 90 % of 350 m² for seven homes.
    expect(zone.dwellingInfo).toMatchObject({ numberOfDwellings: 7, averageDwellingArea: 45 })
    const ids = zone.groups.map(group => group.id), { walls, windows, roofs, floors, linearThermalBridges } = building.envelope, surfaces = [...walls, ...windows, ...roofs, ...floors]
    expect(new Set(ids).size).toBe(3)
    expect(new Set(surfaces.map(item => item.id)).size).toBe(surfaces.length)
    const areas = ids.map(id => surfaces.filter(item => item.groupId === id).reduce((sum, { area }) => sum + area, 0))
    expect(areas[1]).toBeCloseTo(1.5 * areas[0], 9)
    expect(areas[2]).toBeCloseTo(areas[0], 9)
    expect(linearThermalBridges.map(item => item.groupIds[0])).toEqual(ids.flatMap(id => [id, id, id]))
    expect(bbio.initialHumidity).toBeUndefined()
    expect(bbio.sharedZoneBbio).toMatchObject({ zoneId: zone.id, hall: 'FICTITIOUS', airInlets: 'NONE' })
    expect(bbio.sharedZoneBbio.initialHumidity.map(item => item.groupId)).toEqual(ids)
    const said = code => report.mapped.find(note => note.code === code)
    expect(said('SEVERAL_GROUPS')).toMatchObject({ count: 3, effect: 'none' })
    expect(said('GROUP').message).toMatch(/^Group 1: .* Group 2: .* Group 3: /)
    expect(importRsee(grouped([usual])).report.mapped.map(note => note.code)).not.toContain('SEVERAL_GROUPS')
  })

  it('gives equal groups the Bbio of one group with the surfaces of both', async () => {
    // Groups that are alike have the same air, so none passes between them. Every need doubles with the area.
    const [one, two] = [await bbioOf(grouped([sized(usual, 2)], 4)), await bbioOf(grouped([usual, usual], 4))]
    expect(two.bbio.value).toBeCloseTo(one.bbio.value, 9)
    for (const points of pointsOf(two)) expect(points).toBeCloseTo(one.bbio.value, 9)
  }, 60000)

  it('lets the groups differ, and adds their needs over the whole area in any order', async () => {
    const report = await bbioOf(whole), [first, second, third] = pointsOf(report)
    expect(first).toBeGreaterThan(second + 50)
    // Annexe III Eqs. 2377 and 2378.
    expect(report.bbio.value).toBeCloseTo((100 * first + 150 * second + 100 * third) / 350, 9)
    expect((await bbioOf(grouped([large, usual, cold]))).bbio.value).toBeCloseTo(report.bbio.value, 6)
  }, 60000)

  it('lets the group that the file marks as the Hall pass on the air, and says so', async () => {
    const xml = grouped([cold, marked(large), usual]), { declaration: { building: { zones: [zone] }, bbio: { sharedZoneBbio: shared } }, report } = importRsee(xml)
    expect(shared).toMatchObject({ hall: 'REAL', hallGroupId: zone.groups[1].id })
    // Its own conventional airflow stays: 180 m³/h in and out.
    expect(shared.hallVentilationSystems).toEqual([expect.objectContaining({ groupId: zone.groups[1].id, supply: { base: 180, peak: 180 }, extract: { base: 180, peak: 180 } })])
    expect(report.unrecognised).toEqual([])
    expect(report.mapped.find(note => note.code === 'HALL_GROUP').message).toMatch(/^Group 2, with 150 m²/)
    const [through, without] = [await bbioOf(xml), await bbioOf(whole)]
    expect(through.bbio.value).not.toBe(without.bbio.value)
    // AMB-215 gives this difference.
    expect(Math.abs(through.bbio.value - without.bbio.value)).toBeLessThan(0.001)
    const { declaration } = importRsee(xml), fast = await loadFast()
    expect(fast.bbio(compileBioclimatic(declaration, teachingClimate(siteOf(declaration)))).bbio).toBeCloseTo(through.bbio.value, 6)
  }, 60000)

  it('takes the mean of different values of airtightness by area (AMB-242)', async () => {
    // One group was measured by sampling: 0.6 × 1.2 = 0.72. The other has 1.5 times its surfaces, so Eq. 2400 gives (0.72 + 1.5 × 0.6) / 2.5.
    const sampled = usual.replace('<id_echantillonnage_permea>1<', '<id_echantillonnage_permea>0<'), xml = grouped([sampled, large])
    const { declaration: { building: { zones: [zone] } }, report } = importRsee(xml)
    expect(zone.effectiveQ4PaSurf).toBeCloseTo(0.648, 12)
    expect(report.approximated.find(({ code }) => code === 'AIRTIGHTNESS_MEAN')).toMatchObject({ effect: 'direction-unknown', message: expect.stringMatching(/0\.72 and 0\.6 .*0\.648/) })
    expect(importRsee(whole).report.approximated.map(({ code }) => code)).not.toContain('AIRTIGHTNESS_MEAN')
    // The floors do not count: a larger one changes nothing.
    const floor = grouped([sampled.replace('<Beta>180</Beta><Ak>100<', '<Beta>180</Beta><Ak>300<'), large])
    expect(floor).not.toBe(xml)
    expect(importRsee(floor).declaration.building.zones[0].effectiveQ4PaSurf).toBeCloseTo(0.648, 12)
    await bbioOf(xml)
  }, 60000)

  it('refuses what the text has once for a zone', () => {
    expect(refusal(grouped([marked(usual), marked(large)]))).toMatchObject({ code: 'INVALID_FILE', message: expect.stringMatching(/^2 groups are marked as the Hall/) })
    expect(refusal(grouped([usual, large.replace('<Delta_trav_surv>1<', '<Delta_trav_surv>0<')]))).toMatchObject({ code: 'INVALID_FILE', message: expect.stringMatching(/0 for some groups/) })
  })

  it('reads a row of houses in several groups', async () => {
    const row = whole.replace('<Usage>2<', '<Usage>1<')
    expect(importRsee(row).declaration.building.zones[0].dwellingInfo).toEqual({ numberOfDwellings: 7, averageDwellingArea: 50 })
    await bbioOf(row)
  }, 60000)

  it('gives no DH or Cep, and prints none of the file', () => {
    for (const result of [importRseeSummer(whole), importRseeEnergy(whole), importRseeZones(whole).zones[0]]) {
      expect(result.declaration).toBeUndefined()
      expect(result.blockers.map(note => [note.code, note.count])).toEqual([['SEVERAL_GROUPS', 3]])
    }
    const file = syntheticRsee({ buildings: [{ usage: 2, dwellings: 7, exact: true }], full: { groups: 3 } })
    expect(importRsee(file.replace(/<Groupe>.*<\/Groupe>/s, () => cold + large + usual)).report.fileResults).not.toHaveProperty('dh')
  })
})
