// A building of flats which a study file describes as two zones (AMB-197).
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, compileDeclaration, importRsee, importRseeEnergy, importRseeSummer, importRseeZones, inspectRsee, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { syntheticRsee, zonedFlats } from './rsee-fixture.js'

const { whole, swapped, alone, holding, first, second } = zonedFlats()
const compiled = declaration => compileBioclimatic(declaration, teachingClimate(siteOf(declaration)))
const bbioOf = async (xml, options) => {
  const report = await simulate(compiled(importRsee(xml).declaration), { indicators: ['bbio'], ...options })
  expect(report.bbio.status, JSON.stringify(report.bbio)).toBe('computed')
  return report
}
const refusal = xml => {
  const { importable, refusal: found } = inspectRsee(xml).buildings[0]
  expect(importable).toBe(false)
  expect(() => importRsee(xml)).toThrow(found.message)
  return found
}
const issueOf = declaration => {
  try { compiled(declaration) } catch (error) { return error.issues[0] }
  throw new Error('Expected a refusal')
}

describe('two zones of flats in a study file', () => {
  it('keeps the homes, the area and the surfaces of each zone', () => {
    const { declaration: { building, bbio }, report } = importRsee(whole)
    expect(report.building).toEqual({ position: 0, of: 1, dwellings: 5, usage: 2 })
    expect(building.regulatoryReferenceSurface.value).toBe(250)
    expect(building.zones.map(zone => [zone.dwellingInfo.numberOfDwellings, zone.groups[0].area, zone.infiltrationGeometry.winterTraversant,
      zone.groups[0].surventilationTraversant, zone.infiltrationGeometry.hZone, zone.effectiveQ4PaSurf])).toEqual([[2, 100, true, true, 2.6, 0.6], [3, 150, false, false, 5.2, 0.9]])
    const groups = building.zones.map(zone => zone.groups[0].id)
    expect(new Set(groups).size).toBe(2)
    expect(bbio.initialHumidity.map(item => item.groupId)).toEqual(groups)
    const { walls, windows, roofs, floors, linearThermalBridges } = building.envelope, surfaces = [...walls, ...windows, ...roofs, ...floors]
    expect(new Set(surfaces.map(item => item.id)).size).toBe(surfaces.length)
    const areas = groups.map(id => surfaces.filter(item => item.groupId === id).reduce((sum, { area }) => sum + area, 0))
    expect(areas[0]).toBeGreaterThan(0)
    expect(areas[1]).toBeCloseTo(1.5 * areas[0], 9)
    expect(linearThermalBridges.map(item => item.groupIds[0])).toEqual(groups.flatMap(id => [id, id, id]))
    const said = code => report.mapped.find(note => note.code === code)
    expect(said('TWO_ZONES').effect).toBe('none')
    expect(said('SEVERAL_DWELLINGS')).toMatchObject({ count: 5, message: expect.stringMatching(/^Zone 1: 2 homes.* Zone 2: 3 homes/) })
    expect(importRsee(alone[0]).report.mapped.map(note => note.code)).not.toContain('TWO_ZONES')
  })

  it('gives the building the needs of both zones over the whole area, each as it is alone', async () => {
    const both = await bbioOf(whole, { hours: [12, 4000] }), parts = await Promise.all(alone.map(xml => bbioOf(xml, { hours: [12, 4000] })))
    const [a, b] = parts.map(part => part.bbio.value)
    expect(Math.abs(a - b)).toBeGreaterThan(1)
    // Annexe III Eqs. 2377 and 2378: the needs are added and divided by the area, here 100 and 150 m².
    expect(both.bbio.value).toBeCloseTo((100 * a + 150 * b) / 250, 9)
    for (const need of ['heating', 'cooling', 'lighting']) {
      expect(both.bbio.detail.annualEnergy[need]).toBeCloseTo(parts.reduce((sum, part) => sum + part.bbio.detail.annualEnergy[need], 0), 5)
    }
    // No hour of one zone knows the other.
    for (const [i, row] of both.hours.bbio.entries()) for (const [zone, group] of row.groups.entries()) {
      const own = parts[zone].hours.bbio[i].groups[0]
      for (const key of ['heatingW', 'coolingW', 'freeOperativeC', 'heatingAuthorized', 'coolingAuthorized']) expect(group[key], key).toBe(own[key])
      expect(group.end).toEqual(own.end)
    }
    expect((await bbioOf(swapped)).bbio.value).toBeCloseTo(both.bbio.value, 9)
  }, 60000)

  it('gives no DH or Cep, and prints no DH of the file for the whole', () => {
    for (const read of [importRseeSummer, importRseeEnergy]) {
      const result = read(whole)
      expect(result.declaration).toBeUndefined()
      expect(result.blockers.map(note => note.code)).toEqual(['TWO_ZONES'])
    }
    expect(importRsee(syntheticRsee()).report.fileResults.lossesWK).toBeDefined()
    const results = whole.replace(/<Sortie_Zone_([BD])>.*?<\/Sortie_Zone_\1>/gs, '$&$&')
    expect(importRsee(results).report.fileResults).toMatchObject({ bbioMax: 75, cep: 60 })
    expect(importRsee(results).report.fileResults).not.toHaveProperty('dh')
    expect(importRsee(results).report.fileResults.zones).toEqual([{ index: '1', dh: 600, dhMax: 1250 }, { index: '1', dh: 600, dhMax: 1250 }])
    expect(importRsee(results).report.fileResults).not.toHaveProperty('lossesWK')
  })

  it('refuses two zones that air crosses in the same way and that have another height', () => {
    const higher = second.replace(/<Hauteur_Zone>[\d.]+</, '<Hauteur_Zone>9<')
    expect(refusal(holding(second, higher))).toMatchObject({ code: 'SEVERAL_ZONES', message: expect.stringMatching(/same Zone\/Is_Traversant/) })
  })

  it('lets air cross flats in neither season when the file says winter and not summer (p. 143, AMB-285)', () => {
    const summerless = first.replace('<Delta_trav_surv>1<', '<Delta_trav_surv>0<'), usual = summerless.replace('<Is_Traversant>1<', '<Is_Traversant>0<')
    const noted = report => report.approximated.some(({ code }) => code === 'WINTER_CROSSING_CONTRADICTED')
    for (const holdingIt of [zone => holding(zone), zone => holding(first, zone), zone => holding(zone, first)]) {
      const read = importRsee(holdingIt(summerless)), meant = importRsee(holdingIt(usual))
      // Only the mark of what the file says is different. The published calculation does not read it.
      const [marked] = read.declaration.building.zones.filter(zone => zone.infiltrationGeometry.crossedInFile)
      expect(marked.infiltrationGeometry.winterTraversant).toBe(false)
      delete marked.infiltrationGeometry.crossedInFile
      expect(read.declaration).toEqual(meant.declaration)
      expect([noted(read.report), noted(meant.report)]).toEqual([true, false])
    }
    // The other zone is crossed in both seasons, so the two stay two zones.
    expect(importRsee(holding(first, summerless)).declaration.building.zones).toHaveLength(2)
    // The other way round is allowed: the inner doors have no gap under them.
    expect(importRsee(holding(first.replace('<Is_Traversant>1<', '<Is_Traversant>0<'))).declaration.building.zones[0].groups[0].surventilationTraversant).toBe(true)
  })

  it('refuses other divisions of a building', () => {
    expect(refusal(holding(first, second, second)).code).toBe('SEVERAL_ZONES')
    expect(refusal(syntheticRsee({ buildings: [{ zones: 2 }] })).code).toBe('SEVERAL_ZONES')
    expect(refusal(holding(first, second.replace(/<Groupe>.*<\/Groupe>/s, ''))).code).toBe('INVALID_FILE')
    expect(refusal(holding(first, second.replace('<NB_logement>3<', '<NB_logement>0<'))).code).toBe('INVALID_FILE')
  })
})

describe('two zones of flats of which one or both have several groups', () => {
  // The zone of 150 m² gets a second group of 75 m² with walls and roof of U 0.6. The zone of 100 m² gets a copy of its group as the Hall.
  const divided = (zone, change) => zone.replace(/<Groupe>.*<\/Groupe>/s, group => group + change(group))
  const half = group => group.replace(/<(SHAB|V|Ak|Ab|Ll|Qv_occ_BBIO)>([\d.]+)</g, (_, name, value) => `<${name}>${value / 2}<`)
  const grouped = divided(second, group => half(group).replace(/<Uk>[\d.]+</g, '<Uk>0.6<')), hall = divided(first, group => group.replace('<Is_Hall>0<', '<Is_Hall>1<'))
  const hours = [12, 4000]

  it('gives each zone the needs that it has alone, hour by hour', async () => {
    for (const [zones, areas] of [[[first, grouped], [100, 225]], [[hall, second], [200, 150]], [[hall, grouped], [200, 225]]]) {
      const both = await bbioOf(holding(...zones), { hours }), parts = await Promise.all(zones.map(zone => bbioOf(holding(zone), { hours })))
      // Annexe III Eqs. 2377 and 2378: the needs are added and divided by the whole area.
      expect(both.bbio.value).toBeCloseTo(parts.reduce((sum, part, i) => sum + areas[i] * part.bbio.value, 0) / (areas[0] + areas[1]), 9)
      expect(both.assumptionWarnings).toEqual([])
      const { zones: needs, groups } = both.bbio.detail.needsOutputs
      expect(needs.map(zone => zone.annual.totalBbio).sort()).toEqual(parts.map(part => part.bbio.value).sort())
      expect(groups.length).toBe(parts.reduce((sum, part) => sum + part.bbio.detail.needsOutputs.groups.length, 0))
      for (const [i, row] of both.hours.bbio.entries()) {
        const alone = parts.flatMap(part => part.hours.bbio[i].groups)
        for (const [g, group] of row.groups.entries()) {
          for (const key of ['areaM2', 'heatingW', 'coolingW', 'freeOperativeC', 'heatingAuthorized', 'coolingAuthorized']) expect(group[key], key).toBe(alone[g][key])
          expect(group.end).toEqual(alone[g].end)
        }
      }
    }
    expect((await bbioOf(holding(grouped, first))).bbio.value).toBeCloseTo((await bbioOf(holding(first, grouped))).bbio.value, 9)
  }, 120000)

  it('declares the air of each such zone, and the first humidity of every group once', () => {
    const { declaration: { building: { zones }, bbio, assumptions }, report } = importRsee(holding(first, grouped)), [one, two] = zones
    expect(bbio.initialHumidity.map(item => item.groupId)).toEqual([one.groups[0].id])
    expect(bbio.sharedZoneBbio).toEqual([expect.objectContaining({ zoneId: two.id, hall: 'FICTITIOUS', initialHumidity: two.groups.map(({ id }) => expect.objectContaining({ groupId: id })) })])
    expect(assumptions.map(item => item.inputPath).filter(path => path.includes('Humidity'))).toEqual(
      ['bbio.initialHumidity[0].humidity', 'bbio.sharedZoneBbio[0].initialHumidity[0].humidity', 'bbio.sharedZoneBbio[0].initialHumidity[1].humidity'])
    expect(report.mapped.find(note => note.code === 'SEVERAL_GROUPS')).toMatchObject({ count: 2, message: expect.stringMatching(/^Zone 2: 2 groups/) })
    const both = importRsee(holding(hall, grouped)).declaration.bbio
    expect(both).not.toHaveProperty('initialHumidity')
    expect(both.sharedZoneBbio.map(shared => shared.hall)).toEqual(['REAL', 'FICTITIOUS'])
  })

  it('gives no DH or Cep of either zone, and the envelope of each', async () => {
    const xml = holding(first, grouped), read = importRseeZones(xml)
    expect(read.zones.map(zone => [zone.declaration, zone.summer.declaration, zone.blockers.map(note => note.code)])).toEqual([[undefined, undefined, ['SEVERAL_GROUPS']], [undefined, undefined, ['SEVERAL_GROUPS']]])
    expect(importRseeEnergy(xml).blockers.map(note => note.code)).toEqual(['TWO_ZONES', 'SEVERAL_GROUPS'])
    for (const [i, zone] of [first, grouped].entries()) {
      const report = await simulate(compiled(read.zones[i].summer.envelope.declaration), { indicators: ['bbio'] })
      expect(report.bbio.value).toBeCloseTo((await bbioOf(holding(zone))).bbio.value, 9)
      expect(report.assumptionWarnings).toEqual([])
    }
  }, 60000)

  it('takes one entry without a list, and refuses entries that fit no zone', async () => {
    const { declaration } = importRsee(holding(first, grouped)), { sharedZoneBbio: [shared] } = declaration.bbio
    const having = change => {
      const bbio = Object.fromEntries(Object.entries({ ...declaration.bbio, ...change }).filter(([, value]) => value !== undefined))
      return { ...declaration, bbio }
    }
    const valueOf = async study => (await simulate(compiled(study), { indicators: ['bbio'] })).bbio
    const list = await valueOf(declaration), single = await valueOf(having({ sharedZoneBbio: shared }))
    expect(single.value).toBe(list.value)
    expect(list.detail.sharedZoneBbio).toEqual([single.detail.sharedZoneBbio])
    const other = declaration.building.zones[0].id
    for (const wrong of [undefined, [], [shared, shared], [{ ...shared, zoneId: 'elsewhere' }], { ...shared, zoneId: other }, [shared, { ...shared, zoneId: other, hall: 'NONE' }]]) {
      expect(issueOf(having({ sharedZoneBbio: wrong })).path, JSON.stringify(wrong)).toMatch(/bbio\.sharedZoneBbio$|^building\.zones/)
    }
    expect(issueOf(having({ initialHumidity: undefined })).path).toBe('bbio.initialHumidity')
  }, 60000)
})

describe('a declaration with two zones', () => {
  const { declaration } = importRsee(whole), changed = change => {
    const copy = globalThis.structuredClone(declaration)
    change(copy)
    return copy
  }
  it('refuses zones that the text would join, and one without its seasons', () => {
    expect(issueOf(changed(({ building: { zones } }) => { zones[1].infiltrationGeometry.winterTraversant = true }))).toMatchObject({ path: 'building.zones' })
    expect(issueOf(changed(({ building: { zones } }) => { for (const zone of zones) zone.usage = 1 }))).toMatchObject({ path: 'building.zones' })
    expect(issueOf(changed(({ building: { zones } }) => { delete zones[1].isCooled }))).toMatchObject({ path: 'building.zones[1].isHeated' })
  })
  it('has no calculated ceiling, and is no study of DH or Cep', () => {
    expect(issueOf({ ...declaration, bbioFiling: { permitDepositDate: '2025-01-01', applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4', noiseBasis: undefined } }).message).toBeTruthy()
    const study = importRseeSummer(syntheticRsee({ buildings: [{ summer: true, exact: true }] })).declaration
    expect(study).toBeDefined()
    expect(() => compileDeclaration({ ...study, building: { ...declaration.building } }, teachingClimate(siteOf(declaration)))).toThrow()
  })
})
