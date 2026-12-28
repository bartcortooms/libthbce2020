// Two zones of flats that air crosses alike in a study file: one zone in the text, with the groups of both (AMB-235). The files are invented.
import { describe, expect, it } from 'vitest'
import { importRsee, importRseeGroups, importRseeZones, inspectRsee } from 'libthbce2020'
import { codes, flatsInTwoParts, inTwoZones, replaced, tied, together } from './rsee-homes.js'

const airy = xml => replaced(xml, /<Uk>0.2</g, '<Uk>0.5<')
const withoutNote = ({ declaration, report }) => ({ declaration, mapped: report.mapped.filter(({ code }) => code !== 'ZONES_JOINED') })

describe('two zones that air crosses alike', () => {
  const [first, second] = [tied(3), airy(tied(2))], file = inTwoZones(first, second), asOne = together(first, second)

  it('are the groups of one zone, as if the file had written that', () => {
    expect(withoutNote(importRsee(file))).toEqual(withoutNote(importRsee(asOne)))
    expect(codes(importRsee(file).report.mapped)).toContain('ZONES_JOINED')
    expect(codes(importRsee(asOne).report.mapped)).not.toContain('ZONES_JOINED')
    expect(inspectRsee(file).buildings[0]).toMatchObject({ importable: true, zones: 1, groups: 2, dwellings: 5 })
  })

  it('give the same studies for DH and Cep', () => {
    const studies = xml => importRseeGroups(xml).zones.map(({ groups, energy, options }) => ({ options, groups: groups.map(({ declaration }) => declaration), energy: energy.map(({ declaration }) => declaration) }))
    const [read] = studies(file)
    expect(read.energy.every(study => study !== undefined)).toBe(true)
    expect([read]).toEqual(studies(asOne))
    // importRseeZones is for zones that do not share their air.
    expect(codes(importRseeZones(file).zones[0].blockers)).toEqual(['SEVERAL_GROUPS'])
  })

  it('name the lifts of both for the one zone', () => {
    const lift = zones => `<Ascenseur_Collection><Ascenseur><Index>1</Index><H>11.2</H><Netage>4</Netage><C>${zones}</C><Q>630</Q><V>1</V><TechMac>1</TechMac><Cp>0.5</Cp><ScVeille>0</ScVeille></Ascenseur></Ascenseur_Collection></Batiment>`
    const [{ energy }] = importRseeGroups(replaced(file, '</Batiment>', lift('1 2'))).zones, [{ energy: one }] = importRseeGroups(replaced(asOne, '</Batiment>', lift('1'))).zones
    expect(energy.map(({ declaration }) => declaration.installation.house.thc.installedUses.lifts)).toEqual(one.map(({ declaration }) => declaration.installation.house.thc.installedUses.lifts))
  })

  it('have the DH that the file prints for each', () => {
    const crossed = flatsInTwoParts({ change: [text => text, text => replaced(replaced(text, '<Is_Traversant>0<', '<Is_Traversant>1<'), '<Delta_trav_surv>0<', '<Delta_trav_surv>1<')] })
    const { fileResults } = importRsee(crossed).report
    expect(fileResults).not.toHaveProperty('zones')
    expect(fileResults.groups).toEqual([{ zone: 0, dh: 1046, dhMax: 1250 }, { zone: 0, dh: 1186, dhMax: 1250 }])
    expect(importRseeGroups(crossed).zones[0].groups.map(({ envelope }) => envelope.report.fileResults.dh)).toEqual([1046, 1186])
  })
})
