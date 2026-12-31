// Homes and offices in one building of a study file (AMB-460 to AMB-464). Invented files: the flats and the offices of other tests, side by side.
import { describe, expect, it } from 'vitest'
import { closestToOfficialResults, compileBioclimatic, compileDeclaration, importRsee, importRseeGroups, importRseeOffice, importRseeOfficeGroups, importRseeParts, importRseeZones, inspectRsee, simulate, simulateBbioParts,
  simulateGroups, siteOf, teachingClimate } from 'libthbce2020'
import { codes, flatsInGroups, flatsInTwoParts, inTwoBuildings, replaced } from './rsee-homes.js'
import { besideOffices, besideTwoZones, flats, mixed, offices, officesInGroups, onOneHeater } from './rsee-mixed-file.js'

const named = part => ({ id: 'rsee-building-1-' + part })
const climateOf = declaration => teachingClimate(siteOf(declaration))
const bbioAlone = async (declaration, change = study => study) => {
  const { bbio } = await simulate(change(compileBioclimatic(declaration, climateOf(declaration))), { indicators: ['bbio'] })
  expect(bbio.status, JSON.stringify(bbio)).toBe('computed')
  return bbio.value
}
const asPart = (declaration, partId) => ({ ...declaration, building: { ...declaration.building, regulatoryReferenceSurface: { ...declaration.building.regulatoryReferenceSurface, scope: { kind: 'building-part', partId } } } })
const withClosest = ({ parts, ...rest }) => ({ ...rest, parts: parts.map(({ declaration, ...part }) => ({ ...part, declaration: { ...declaration, bbio: { ...declaration.bbio, comparisonProfile: 'closest' } } })) })

describe('homes and offices in one building of a study file', () => {
  it('reads each part as it is read alone', () => {
    const { bbio, homes, offices: work, blockers, notCalculated } = importRseeParts(mixed)
    const [alone] = importRseeZones(flats, named('homes')).zones, office = importRseeOffice(offices, named('offices'))
    expect(blockers).toEqual([])
    expect(codes(notCalculated)).toEqual(['CEP_NOT_CALCULATED', 'BBIO_LIMIT_NOT_CALCULATED'])
    expect(homes.zones.length).toBe(1)
    expect(homes.zones[0].groups.map(({ declaration }) => declaration)).toEqual([alone.summer.declaration])
    // The car park belongs to the building.
    const { carParks, ...officeEquipment } = office.declaration.officeEquipment
    expect(carParks.parks.length).toBe(1)
    expect(work.summer.declaration).toEqual(asPart({ ...office.declaration, officeEquipment }, 'offices'))
    for (const kind of ['mapped', 'approximated', 'blockers']) {
      expect(homes.zones[0].groups[0][kind]).toEqual(alone.summer[kind])
      expect(work.summer[kind]).toEqual(office[kind].filter(({ code }) => code !== 'OFFICE_CAR_PARKS'))
    }
    expect(bbio).toMatchObject({ buildingId: 'rsee-building-1', zoneIds: [homes.envelope, work.envelope].map(({ declaration }) => declaration.building.zones[0].id) })
    expect(bbio.parts.map(({ declaration }) => declaration.building)).toEqual([asPart(homes.envelope.declaration, 'homes').building, asPart(work.envelope.declaration, 'offices').building])
    // The maxima of the homes alone are not those of the building (AMB-464).
    expect(homes.envelope.report).not.toHaveProperty('ceilings')
  })

  it('adds the needs of both parts for Bbio, with the published rules and with those closest to official results', async () => {
    const { bbio } = importRseeParts(mixed), climate = climateOf(bbio.parts[0].declaration), whole = [importRsee(flats).declaration, importRsee(offices).declaration]
    const areas = whole.map(({ building }) => building.regulatoryReferenceSurface.value)
    for (const [input, change] of [[bbio, undefined], [withClosest(bbio), closestToOfficialResults]]) {
      const report = await simulateBbioParts(input, climate), alone = await Promise.all(whole.map(declaration => bbioAlone(declaration, change)))
      report.parts.forEach(({ totalBbio }, i) => expect(totalBbio).toBeCloseTo(alone[i], 9))
      expect(report.totalReferenceSurface).toBe(areas[0] + areas[1])
      expect(report.totalBbio).toBeCloseTo((areas[0] * alone[0] + areas[1] * alone[1]) / (areas[0] + areas[1]), 9)
      for (const field of ['rawMaxBbio', 'reportedMaxBbio', 'atOrBelowBbioLimit']) expect(report).not.toHaveProperty(field)
      expect('comparison' in report).toBe(change !== undefined)
    }
  }, 120000)

  it('gives each part its own DH, and the offices no Cep of their own', async () => {
    const { homes: { zones: [{ groups, options }] }, offices: { summer } } = importRseeParts(mixed), climate = climateOf(summer.declaration)
    const alone = importRseeZones(flats).zones[0].summer.declaration, office = importRseeOffice(offices).declaration
    const dhOf = async study => (await simulate(study, { indicators: ['dh'] })).dh
    const report = await simulateGroups(groups.map(({ declaration }) => compileDeclaration(declaration, climate)), options)
    expect(report.groups[0].dh.status).toBe('computed')
    expect(report.groups[0].dh.value).toBe((await dhOf(compileDeclaration(alone, climate))).value)
    const part = compileBioclimatic(summer.declaration, climate), whole = compileBioclimatic(office, climate)
    const [own, other] = await Promise.all([part, whole].map(async study => (await simulate(study, { indicators: ['dh'] })).dh))
    expect(own.status).toBe('computed')
    expect(own.value).toBe(other.value)
    expect(whole.preflight.thc.status).toBe('ready')
    expect(part.preflight.thc).toMatchObject({ status: 'unsupported', issues: [{ message: expect.stringMatching(/AMB-463/) }] })
  }, 120000)

  it('reads offices in several groups beside homes, each as it is read without the homes', async () => {
    const { offices: { groups, summer }, bbio } = importRseeParts(besideOffices(flats, officesInGroups)), alone = importRseeOfficeGroups(officesInGroups, named('offices')).groups
    expect(summer).toBeUndefined()
    expect(groups.map(({ blockers }) => blockers)).toEqual([[], []])
    // The car park belongs to the whole building, so it is not in the study of a part. The file with both has other numbers for the heaters.
    const withoutParking = ({ officeEquipment: { carParks, ...own }, ...rest }) => { expect(carParks).toBeDefined(); return { ...rest, officeEquipment: { ...own, heating: { ...own.heating, sharedAs: 'heaters-105' } } } }
    expect(groups.map(({ declaration }) => declaration)).toEqual(alone.map(({ declaration }) => asPart(withoutParking(declaration), 'offices')))
    expect(bbio.parts[1].declaration.bbio.sharedZoneBbio).toBeDefined()
  })

  it('reads two zones of flats, or several groups of them, beside offices', async () => {
    const two = importRseeParts(besideTwoZones(flatsInTwoParts())), alone = importRsee(flatsInTwoParts()).declaration
    expect(two.homes.zones.map(({ groups }) => groups.length)).toEqual([1, 1])
    expect(two.homes.zones.map(({ groups }) => codes(groups[0].blockers))).toEqual([[], []])
    expect(two.bbio.zoneIds.length).toBe(3)
    const report = await simulateBbioParts(two.bbio, climateOf(alone))
    expect(report.parts[0].totalBbio).toBeCloseTo(await bbioAlone(alone), 9)
    expect(two.fileResults.zones.map(({ dh }) => dh)).toEqual([1046, 1186])

    const grouped = flatsInGroups(), several = importRseeParts(besideTwoZones(grouped)), [zone] = importRseeGroups(grouped, named('homes')).zones
    expect(several.homes.zones[0].groups.map(({ declaration }) => declaration)).toEqual(zone.groups.map(({ declaration }) => declaration))
    expect(several.homes.zones[0].options).toEqual(zone.options)
    expect(several.bbio.parts[0].declaration.bbio.sharedZoneBbio).toBeDefined()
  }, 120000)

  it('gives no DH when equipment serves both, or may do so, and keeps the Bbio', () => {
    const shared = importRseeParts(onOneHeater)
    // The heater of the offices then stands in the building without a use.
    expect(codes(shared.blockers)).toEqual(['SHARED_GENERATION'])
    const loose = importRseeParts(replaced(mixed, '<Generation><Index>105<', '<Generation><Id_Bat>1</Id_Bat><Index>177<'))
    expect(codes(loose.blockers)).toContain('UNCLEAR_GENERATION')
    const unit = importRseeParts(replaced(replaced(mixed, '<Ventilation_Mecanique><Index>1<', '<Ventilation_Mecanique><Index>3<'), '<Id_Systeme_Mecanique>2<', '<Id_Systeme_Mecanique>3<'))
    expect(codes(unit.blockers)).toEqual(['SHARED_VENTILATION'])
    // The heater of the flats next door also heats the offices.
    const further = importRseeParts(replaced(inTwoBuildings(mixed, flats), '<Id_Gen>105<', '<Id_Gen>101<'), { building: 0 })
    expect(codes(further.blockers)).toEqual(['SHARED_WITH_OTHER_BUILDING'])
    for (const { homes, offices: work, bbio } of [shared, loose, unit]) {
      expect(homes.zones).toEqual([])
      expect(work).not.toHaveProperty('summer')
      expect(bbio).toEqual(importRseeParts(mixed).bbio)
    }
  })

  it('refuses a sunlit space beside both, and shares one with a fixed factor', () => {
    const fixed = importRseeParts(mixed)
    const factors = ({ declaration }) => declaration.building.envelope.linearThermalBridges.map(({ bFactor }) => bFactor)
    expect(factors(fixed.homes.envelope)).toEqual([1, 1, 0.8])
    expect(factors(fixed.offices.envelope)).toEqual([1, 1, 0.8])
    expect(() => importRseeParts(mixed.replaceAll('Espace_Tampon_Non_Solarise', 'Espace_Tampon_Solarise'))).toThrow(/touches the homes and the offices.*AMB-461/)
  })

  it('says which importer reads what', () => {
    const [{ importable, refusal }] = inspectRsee(mixed).buildings
    expect(importable).toBe(false)
    expect(refusal).toMatchObject({ code: 'NOT_A_HOUSE', message: expect.stringMatching(/homes and offices.*importRseeParts/) })
    expect(() => importRsee(mixed)).toThrow(refusal.message)
    expect(() => importRseeParts(flats)).toThrow(/only homes/)
    expect(() => importRseeParts(offices)).toThrow(/only offices/)
    expect(() => importRseeParts(replaced(mixed, '<Usage>3<', '<Usage>16<'))).toThrow(/usage 2, 16/)
  })

  it('wants the operands of a maximum for all parts or for none, and one way of calculating', async () => {
    const { bbio } = importRseeParts(mixed), climate = climateOf(bbio.parts[0].declaration)
    const { parts: [first, second], ...rest } = bbio
    await expect(simulateBbioParts({ ...rest, parts: [first, { ...second, regulatoryInput: { permitYear: 2024, constraintCategory: 1 } }] }, climate)).rejects.toThrow(/every part, or for none/)
    await expect(simulateBbioParts({ ...rest, parts: [first, withClosest(bbio).parts[1]] }, climate)).rejects.toThrow(/same way of calculating/)
  })
})
