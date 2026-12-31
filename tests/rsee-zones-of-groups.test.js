// A building of flats in two zones of which one or both have several groups, from a study file to its Cep (AMB-430). The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeGroups, importRseeZones, simulateGroups, simulateZones, simulateZonesOfGroups, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { codes, extractPumps, joined, leaves, onExtract, onPlantOf, replaced, sharedGas, tied, together, withPanels } from './rsee-homes.js'

const indicators = ['dh', 'finalEnergy', 'cep', 'cepNr'], none = found => expect(codes(found.blockers)).toEqual([])
let climate
const ready = found => { none(found); climate ??= teachingClimate(siteOf(found.declaration)); return compileDeclaration(found.declaration, climate) }
const studiesOf = xml => importRseeGroups(xml).zones.map(({ energy, options }) => ({ groups: energy.map(ready), ...options }))
const inGroups = (xml, more) => simulateZonesOfGroups(studiesOf(xml), { indicators, ...more })
const inZones = (xml, more) => simulateZones(importRseeZones(xml).zones.map(ready), { indicators, ...more })
const near = (found, wanted, name, precision = 1e-5) => expect(Math.abs(found - wanted), `${name}: ${found} and ${wanted}`).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const sided = { crossed: false }, airy = xml => replaced(xml, /<Uk>0.2</g, '<Uk>0.5<')
/** The calculation in Rust, which was written from the specification alone (docs/fast.md), beside a report of the library. */
async function sameInFast(zones, { cep, cepNr, zones: reports }, name) {
  const found = (await loadFast()).cepZones(zones)
  expect(found.reason, name).toBeUndefined()
  near(found.cep, cep.value, name + ': Cep')
  near(found.cepNr, cepNr.value, name + ': Cep,nr')
  found.zones.forEach(({ groups }, z) => groups.forEach(({ dh }, i) => near(dh, (reports[z].groups?.[i] ?? reports[z]).dh.value, `${name}: DH ${z}.${i}`)))
}
const sum = values => values.reduce((total, value) => total + value, 0)

/** Its extract unit gets a number that no other zone has. */
const ownUnit = xml => replaced(xml, '<Ventilation_Mecanique><Index>1<', '<Ventilation_Mecanique><Index>9<').replace(/<Qv_rep_pointe>/g, '<Id_Systeme_Mecanique>9</Id_Systeme_Mecanique>$&')
/** The same building with the second zone whole, and cut in two groups. */
const building = {
  'a gas boiler for the building': [plant => onPlantOf(joined(sharedGas(2), plant(1, 2)), 0, ...plant.cut ? [100, 200] : [100]), count => sharedGas(count, sided)],
  'a gas boiler for each zone': [plant => plant.cut ? onPlantOf(joined(sharedGas(2), plant(1, 2)), 100, 200) : joined(sharedGas(2), plant(1, 2)), count => sharedGas(count, sided)],
  'a heat pump on extracted air in each flat': [plant => joined(ownUnit(onExtract(extractPumps(2), { air: { Id_SF_Extraction: 9 } })), plant(1, 2)), (count, unit = 1) => onExtract(extractPumps(count, count, sided), { air: { Id_SF_Extraction: unit } })],
  'solar panels': [plant => withPanels(joined(tied(2), plant(1, 2))), count => tied(count, sided)]
}
const cut = make => Object.assign((a, b) => together(make(a), make(b, 2)), { cut: true }), uncut = make => Object.assign((a, b) => make(a + b), { cut: false })

describe('a zone of flats that is cut in two equal groups, beside another zone', () => {
  it.each(Object.entries(building))('leaves the results of the building as they are, with %s', async (kind, [file, make]) => {
    const [parts, whole] = [await inGroups(file(cut(make))), await inZones(file(uncut(make)))]
    // It does not know a heat pump on extracted air that heats the rooms.
    if (!kind.includes('extracted')) {
      await sameInFast(studiesOf(file(cut(make))), parts, 'cut')
      await sameInFast(importRseeZones(file(uncut(make))).zones.map(ready), whole, 'whole')
    }
    expect(parts).toMatchObject({ areaM2: 500, flats: 5 })
    expect(parts.zones.map(({ groups }) => groups.length)).toEqual([1, 2])
    for (const key of ['cep', 'cepNr', 'finalEnergy']) near(parts[key].value, whole[key].value, key)
    for (const [z, { groups }] of parts.zones.entries()) for (const group of groups) for (const key of ['cep', 'dh']) near(group[key].value, whole.zones[z][key].value, `${key} in zone ${z}`)
  }, 240000)
})

describe('two zones with one group each', () => {
  it('have exactly what simulateZones gives them', async () => {
    const xml = onPlantOf(joined(sharedGas(2), airy(sharedGas(3, sided))), 0, 100), [parts, whole] = [await inGroups(xml), await inZones(xml)]
    for (const key of ['cep', 'cepNr', 'finalEnergy']) expect(parts[key].value).toBe(whole[key].value)
    for (const [z, { groups: [group] }] of parts.zones.entries()) expect(group.dh.value).toBe(whole.zones[z].dh.value)
  }, 120000)
})

describe('groups that differ', () => {
  const file = onPlantOf(joined(sharedGas(2), together(sharedGas(1, sided), airy(sharedGas(2, sided)))), 0, 100, 200)

  it('pay for the plant by what each asks in the hour, over the whole building (Eqs. 996 to 998)', async () => {
    const { zones } = await inGroups(file, { hours: 'all' }), groups = zones.flatMap(zone => zone.groups), rows = groups.map(({ hours }) => hours.energy), homes = [2, 1, 2]
    let asked = 0
    rows[0].forEach((_, hour) => {
      const heat = rows.map((own, i) => own[hour].services.heating.freshWh * homes[i]), gas = rows.map((own, i) => own[hour].gasWh.heating * homes[i])
      if (!(sum(heat) > 0) || !(sum(gas) > 0)) return
      asked++
      gas.forEach((own, i) => near(own, sum(gas) * heat[i] / sum(heat), `group ${i} in hour ${hour}`))
    })
    expect(asked).toBeGreaterThan(500)
  }, 120000)

  it('have the DH of their own zone, whatever the other zone is', async () => {
    const xml = joined(tied(2), together(tied(1, sided), airy(tied(2, sided)))), [first, second] = studiesOf(xml), both = await simulateZonesOfGroups([first, second])
    const alone = await simulateGroups(second.groups)
    expect(both.zones[1].groups.map(({ dh }) => dh.value)).toEqual(alone.groups.map(({ dh }) => dh.value))
    expect(both).not.toHaveProperty('cep')
  }, 120000)

  it('add up to the building: amounts by floor area, energy by homes', async () => {
    const both = await inGroups(joined(tied(2), together(tied(1, sided), airy(tied(2, sided))))), [a, b, c] = both.zones.flatMap(({ groups }) => groups)
    // Eq. 2414: 200, 100 and 200 m² of 500.
    near(both.cep.value, 0.4 * a.cep.value + 0.2 * b.cep.value + 0.4 * c.cep.value, 'Cep', 1e-12)
    near(both.finalEnergy.value, 2 * a.finalEnergy.value + b.finalEnergy.value + 2 * c.finalEnergy.value, 'final energy', 1e-12)
  }, 120000)

  it('share a lift by the load of each zone, and in the zone by homes (Eq. 2309)', async () => {
    const lift = `<Ascenseur_Collection><Ascenseur>${leaves({ Index: 1, H: 9, Netage: 3, C: '1 2', Q: 630, V: 1, TechMac: 0, Cp: 0.45, ScVeille: 0 })}</Ascenseur></Ascenseur_Collection></Batiment>`
    const xml = replaced(joined(tied(2), together(tied(1, sided), tied(2, sided))), '</Batiment>', lift), report = await inGroups(xml), { zones } = report
    await sameInFast(studiesOf(xml), report, 'lift')
    const [a, b, c] = zones.flatMap(({ groups }) => groups.map(group => group.finalEnergy.detail.annual.lifts.liftsWh))
    expect(a).toBeGreaterThan(0)
    near(b, c, 'flats of one zone')
    near(2 * a, 3 * b, 'both zones')
  }, 120000)
})

describe('what is refused', () => {
  it('names a plant for some of the groups, in the file and in the studies', async () => {
    // The first zone and one of the two groups of the second.
    const some = onPlantOf(joined(sharedGas(2), together(sharedGas(1, sided), sharedGas(2, sided))), 0, 100)
    expect(importRseeGroups(some).zones.map(({ energy }) => energy.map(({ blockers }) => codes(blockers).includes('ZONES_SHARE_PLANT')))).toEqual([[true], [true, false]])
  })

  it('names the field that keeps two zones from being one building', async () => {
    const zones = studiesOf(joined(tied(2), together(tied(1, sided), tied(2, sided))))
    const refusal = async given => { try { await simulateZonesOfGroups(given) } catch (error) { return error.issues[0].path } throw new Error('Expected a refusal') }
    expect(await refusal([zones[0]])).toBe('zones')
    expect(await refusal([zones[1], zones[1]])).toBe('zones[1].groups[0].building.zones[0].id')
    expect(await refusal([zones[0], { ...zones[1], hall: { groupId: 'none' } }])).toBe('zones[1].hall.groupId')
    expect(await refusal([zones[0], { groups: [zones[1].groups[0], zones[0].groups[0]] }])).toMatch(/^zones\[1\]\.groups/)
  })
})
