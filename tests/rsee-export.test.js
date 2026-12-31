import { describe, expect, it } from 'vitest'
import { authorBioclimatic, bioclimaticDeclaration, compile, compileBioclimatic, exampleAttic, exampleDrawing, exampleHouse, examplePitched, exampleShading,
  exampleShell, exportRsee, importRsee, RseeExportError, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { syntheticRsee } from './rsee-fixture.js'

/** The expanded envelope of a house, at the 100 m to which the lowest altitude class of a file corrects. */
function declared(house) {
  const input = globalThis.structuredClone(house)
  input.site.altitude = 100
  return bioclimaticDeclaration(compile(input, teachingClimate(siteOf(input))))
}
/** Open the exported file with what no file holds: coordinates and starting state. */
const reopen = (xml, { building, bbio }) => importRsee(xml, { site: building.location,
  initial: { massC: bbio.initialization.fixed.mass, humidityKgPerKg: bbio.initialHumidity[0].humidity } })
const bbio = async input => (await simulate(compileBioclimatic(input, teachingClimate(siteOf(input))), { indicators: ['bbio'] })).bbio.value
const values = (xml, name) => [...xml.matchAll(new RegExp(`<${name}>([^<]*)</${name}>`, 'g'))].map(match => match[1])

describe('writing a study file', () => {
  it.each([['a rectangular house', exampleHouse('electric')], ['a heated gable', examplePitched()], ['an unheated attic', exampleAttic()], ['shutters', exampleShading()]])(
    'gives the same Bbio once opened again: %s', { timeout: 30000 }, async (name, house) => {
      const input = declared(house), { xml } = exportRsee(input), { declaration, report } = reopen(xml, input)
      expect(report.unrecognised).toEqual([])
      expect(report.verdict.complete).toBe(true)
      expect(await bbio(declaration)).toBeCloseTo(await bbio(input), 9)
      expect(exportRsee(declaration).xml).toBe(xml)
    })

  it('writes departments 1 to 9 without a zero, as the format asks', () => {
    const input = declared(exampleHouse('electric'))
    for (const [department, climateZone, written] of [['06', 'H3', '6'], ['75', 'H1a', '75'], ['2A', 'H3', '2A']]) {
      Object.assign(input.building.location, { department, climateZone })
      expect(values(exportRsee(input).xml, 'Departement')).toEqual([written])
    }
  })

  it('writes the shade of an L-shaped house on its own walls, which the importer says it does not read', () => {
    const input = declared(exampleDrawing()), { xml, report } = exportRsee(input)
    expect(report.written.find(line => line.code === 'MASKS').count).toBeGreaterThan(0)
    expect(xml).toContain('<Masque_Vert_Gauche>')
    expect(reopen(xml, input).report.verdict.differences.map(line => line.code)).toEqual(['OPAQUE_NEAR_MASK'])
  })

  it('writes a colour as the solar factors of Annexe IV Formulas 259 and 260', () => {
    const shell = exampleShell()
    shell.envelope.wall.uValue = 0.5
    shell.envelope.wall.colorClass = 'SOMBRE'
    const { xml } = exportRsee(authorBioclimatic(shell))
    // αp 0.8 (Tableau 66) × U 0.5 × Rse 0.04; then 0.8 × 0.5 / (1 + 0.03 × 0.5) × 0.07, worked by hand.
    expect(Number(values(xml, 'Sf_ck')[0])).toBeCloseTo(0.016, 12)
    expect(Number(values(xml, 'Sf_ek')[0])).toBeCloseTo(0.0275862069, 9)
  })

  it.each([[0, '0'], [400, '0'], [401, '1'], [800, '1'], [801, '2']])('writes %i m as altitude class %s', (altitude, expected) => {
    const shell = exampleShell()
    shell.site.altitude = altitude
    expect(values(exportRsee(authorBioclimatic(shell)).xml, 'Altitude')).toEqual([expected])
  })

  it('writes a file it has read, controller settings and buffer spaces included', () => {
    const settings = { eclimAutoLux: 15000, tophLimHighC: 25, tophLimLowC: 23 }
    const first = importRsee(syntheticRsee({ buildings: [{ exact: true }] }), { automaticProtection: settings }).declaration
    const { building } = reopen(exportRsee(first).xml, first).declaration
    const plain = part => JSON.parse(JSON.stringify(part, (key, value) => ['id', 'name', 'groupId', 'groupIds', 'bufferId'].includes(key) ? undefined : value))
    expect(plain(building.envelope)).toEqual(plain(first.building.envelope))
  })

  it('says that a file has no place for assumed limits of shutters (AMB-267)', () => {
    const settings = { eclimAutoLux: 15000, tophLimHighC: 25, tophLimLowC: 23 }
    const declared = extra => importRsee(syntheticRsee({ buildings: [{ exact: true }] }).replace('<Choix_PM_GPM>3<', '<Choix_PM_GPM>1<'),
      { automaticProtection: { ...settings, ...extra } }).declaration
    const [plain, marked] = [exportRsee(declared({})), exportRsee(declared({ temperaturesAssumed: true }))]
    expect(marked.xml).toBe(plain.xml)
    expect([plain, marked].map(({ report }) => report.omitted.some(({ code }) => code === 'ASSUMED_LIMITS'))).toEqual([false, true])
  })

  it('says what it is, holds no result and copies no name or address', () => {
    const shell = exampleShell()
    shell.id = 'MARKER-study'
    shell.site.postalCode = '18999'
    const { xml, report } = exportRsee(authorBioclimatic(shell))
    expect(xml).toContain('Not a regulatory filing')
    expect(xml).not.toMatch(/MARKER|18999|Sortie_|<Name>|Datas_Comp/)
    expect(report.omitted.map(line => line.code)).toEqual(['EQUIPMENT', 'RESULTS', 'ADMINISTRATION', 'COORDINATES', 'INITIAL_STATE', 'SHAPE'])
  })

  it('refuses what it cannot write rather than leave it out', () => {
    const refusal = change => {
      const input = authorBioclimatic(exampleShell())
      change(input.building)
      try { exportRsee(input) } catch (error) { expect(error).toBeInstanceOf(RseeExportError); return error.path }
    }
    expect(refusal(() => {})).toBeUndefined()
    expect(refusal(building => { delete building.location.department })).toBe('building.location.department')
    expect(refusal(building => { building.zones.push(building.zones[0]) })).toBe('building.zones')
    expect(refusal(building => { building.zones[0].usage = 2 })).toBe('building.zones[0].usage')
    expect(refusal(building => { building.envelope.windows[1].pmType = 'store_venitien' })).toBe('building.envelope.windows[1].pmType')
    expect(refusal(building => { building.envelope.walls[0].somethingNew = 1 })).toBe('building.envelope.walls[0].somethingNew')
    expect(refusal(building => { building.envelope.pointThermalBridges.push({}) })).toBe('building.envelope.pointThermalBridges')
  })
})
