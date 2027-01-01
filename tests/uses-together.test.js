// A building with several uses, each with its own equipment (AMB-647 and AMB-648). Everything is invented: no study with several uses has been compared.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileBioclimatic, compileDeclaration, declaration, exampleFloorPv, simulate, simulateUses, siteOf, teachingClimate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { climateOfGroups, groupDeclaration } from './groups-fixture.js'
import { part } from './part-of-offices.js'

const homes = () => compileDeclaration(groupDeclaration('flats', 3), climateOfGroups)
const { location } = groupDeclaration('flats', 3).building
const named = ({ building: { zones: [zone] } }, id) => { zone.id = id; zone.groups[0].zoneId = id }
/** A use without homes on the same site, with a zone of its own. */
const rooms = (usage, factor, edit = () => {}) => {
  const declared = part(usage, { id: `group-${usage}`, factor })
  Object.assign(declared.building, { location })
  named(declared, `zone-${usage}`)
  // From the start that the text gives, for the calculation in Rust.
  delete declared.officeEquipment.start
  edit(declared)
  return compileBioclimatic(declared, climateOfGroups)
}
/** Windows that open amplify the rounding of both calculations (AMB-217). */
const shut = ({ building }) => { for (const window of building.envelope.windows) window.aouvMaxFraction = 0 }
const use = (id, study, maxima) => ({ id, zones: [{ groups: [study] }], ...(maxima && { maxima }) })
const all = ['dh', 'finalEnergy', 'cep', 'cepNr']

describe('homes, offices and a canteen, each with its own equipment', () => {
  const studies = [homes(), rooms(3, 1, shut), rooms(26, 0.5, shut)]
  let report, alone
  beforeAll(async () => {
    const maxima = [{ cep: 90, cepNr: 70 }, { cep: 100, cepNr: 80 }, { cep: 250, cepNr: 120 }], seen = new Set()
    report = await simulateUses(['homes', 'offices', 'canteen'].map((id, i) => use(id, studies[i], maxima[i])), { onProgress: (_, name) => seen.add(name) })
    expect([...seen]).toEqual(['homes', 'offices', 'canteen'])
    alone = await Promise.all(studies.map(study => simulate(study, { indicators: all })))
  }, 120000)

  it('have the DH that each has alone, and no DH together', () => {
    expect(report.uses.map(({ zones: [{ groups: [{ dh }] }] }) => dh.value)).toEqual(alone.map(({ dh }) => dh.value))
    expect(report).not.toHaveProperty('dh')
    expect(report.uses.map(({ usage }) => usage)).toEqual([2, 3, 26])
  })

  it('have their energy added up over the sum of SHAB and SU (Eqs. 2412 to 2415), and their maxima weighted by it', () => {
    // By hand: three flats of the example house, and the useful area of the offices once and a half time.
    const own = alone[0].finalEnergy.detail, [flats, work, meals] = report.uses.map(({ areaM2 }) => areaM2), area = flats + work + meals
    expect(meals).toBeCloseTo(work / 2, 9)
    expect(report.areaM2).toBe(area)
    const kWh = [3 * own.importedKWh, alone[1].office.finalEnergy.value, alone[2].office.finalEnergy.value]
    expect(report.finalEnergy.value).toBeCloseTo(kWh[0] + kWh[1] + kWh[2], 6)
    const values = [alone[0], alone[1].office, alone[2].office]
    for (const key of ['cep', 'cepNr']) {
      expect(report[key].value).toBeCloseTo((flats * values[0][key].value + work * values[1][key].value + meals * values[2][key].value) / area, 9)
      report.uses.forEach((one, i) => expect(one[key].value).toBeCloseTo(values[i][key].value, 9))
    }
    expect(report.maxima.cep).toBeCloseTo((90 * flats + 100 * work + 250 * meals) / area, 9)
    expect(report.maxima.cepNr).toBeCloseTo((70 * flats + 80 * work + 120 * meals) / area, 9)
  })

  it('have the same in the calculation in Rust', async () => {
    const fast = await loadFast(), given = ['homes', 'offices', 'canteen'].map((id, i) => use(id, studies[i])), found = fast.cepUses(given)
    expect(found.refused, found.reason).toBeUndefined()
    const [flats, ...others] = found.uses, summers = fast.dhUses(given).uses
    // The windows of these flats open. A billionth more loss through a wall then moves the Cep of the library itself by 2e-4, so the flats are held against their study alone in Rust.
    const { cep, cepNr } = fast.cepGroups([studies[0]])
    expect([flats.cep, flats.cepNr]).toEqual([cep, cepNr])
    others.forEach((one, i) => {
      for (const key of ['cep', 'cepNr']) expect(one[key], one.id + ' ' + key).toBeCloseTo(report.uses[i + 1][key].value, 6)
      expect(summers[i + 1].zones[0].groups[0].dh, one.id).toBeCloseTo(report.uses[i + 1].zones[0].groups[0].dh.value, 6)
    })
    expect(found.areaM2).toBe(report.areaM2)
    for (const key of ['cep', 'cepNr']) expect(found[key]).toBeCloseTo(found.uses.reduce((sum, one) => sum + one.areaM2 * one[key], 0) / report.areaM2, 9)
  }, 60000)
})

describe('what several uses may not have', () => {
  const { installation: photovoltaic } = declaration(compile(exampleFloorPv(), teachingClimate(siteOf(exampleFloorPv())))).installation.components.find(({ kind }) => kind === 'BUILDING_PHOTOVOLTAIC')
  const offices = use('offices', rooms(3, 1)), school = use('school', rooms(5, 1)), dh = { indicators: ['dh'] }
  const refused = (uses, options = {}) => expect(simulateUses(uses, options)).rejects

  it('refuses one use, a use twice, and the same names', async () => {
    await refused([offices]).toThrow(/at least two uses/)
    await refused([offices, { ...offices, id: 'more' }]).toThrow(/one entry/)
    await refused([offices, use('school', rooms(5, 1, own => named(own, 'zone-3')))]).toThrow(/its own id/)
    await refused([offices, { ...school, maxima: { cep: 90, cepNr: 80 } }]).toThrow(/every use, or of none/)
    await refused([offices, use('school', rooms(5, 1, own => { own.officeEquipment.energyProfile = 'closest' }))]).toThrow(/in the same way/)
  })

  it('refuses what serves the whole building, for the Cep and not for the DH', async () => {
    const withPanels = use('school', rooms(5, 1, own => { own.officeEquipment.photovoltaic = photovoltaic }))
    await refused([offices, withPanels]).toThrow(/Solar panels.*AMB-647/)
    await refused([offices, withPanels]).toMatchObject({ issues: [{ path: 'uses[1].zones[0].groups[0].officeEquipment.photovoltaic' }] })
    expect((await simulateUses([offices, withPanels], dh)).uses[1].zones[0].groups[0].dh.status).toBe('computed')
  }, 60000)

  it('refuses a use without hot water beside another, unless nothing is assumed for it (§9.24, AMB-648)', async () => {
    const dry = profile => rooms(3, 1, ({ officeEquipment: own }) => { own.hotWater = { kind: 'NONE_IN_THE_PROJECT' }; if (profile) Object.assign(own, { energyProfile: profile, comfortProfile: profile }) })
    await refused([use('offices', dry()), school]).toThrow(/§9\.24.*AMB-648/)
    const closest = use('school', rooms(5, 1, ({ officeEquipment: own }) => { Object.assign(own, { energyProfile: 'closest', comfortProfile: 'closest' }) }))
    const { uses, cep } = await simulateUses([use('offices', dry('closest')), closest])
    expect(cep.status).toBe('computed')
    expect(uses[0].zones[0].groups[0].office.finalEnergy.detail.uses.hotWater).toBe(0)
  }, 60000)
})
