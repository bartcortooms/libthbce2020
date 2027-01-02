import { describe, expect, it } from 'vitest'
import { prepareInfiltrationGeometry } from '../dist/method/core/ventilation/infiltration-calculator.js'
import { compileBioclimatic, importRsee, inspectRsee, rseeResults, RseeImportError, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { syntheticRsee } from './rsee-fixture.js'

const refusal = (xml, options) => {
  try {
    importRsee(xml, options)
  } catch (error) {
    expect(error).toBeInstanceOf(RseeImportError)
    return error.code
  }
  throw new Error('Expected a refusal')
}
const codes = notes => Object.fromEntries(notes.map(note => [note.code, note.count ?? true]))

describe('reading an RE2020 study file', () => {
  it('lists the buildings and says which can be imported', () => {
    const inventory = inspectRsee(syntheticRsee({ buildings: [{}, { usage: 29, dwellings: 8 }, { dwellings: 3 }, { zones: 2 }] }))
    expect(inventory).toMatchObject({ engineVersion: '2025.E1.0.0', department: '69', hasResults: true })
    expect(inventory.buildings.map(item => item.importable)).toEqual([true, false, true, false])
    expect(inventory.buildings.map(item => item.refusal?.code)).toEqual([undefined, 'NOT_A_HOUSE', undefined, 'SEVERAL_ZONES'])
    expect(inventory.buildings[0]).toMatchObject({ position: 0, usages: [1], zones: 1, groups: 1, dwellings: 1, shabM2: 100 })
  })

  it('offers a building only when all of its record can be imported', () => {
    let position = 0
    // The middle of the second is 50.8 m above the ground. In the third, a wall faces a sunlit space that has none of its values.
    const file = syntheticRsee({ buildings: [{}, {}, {}] }).replace(/<Batiment>.*?<\/Batiment>/gs, text => [text,
      text.replace(/<Hauteur_Zone>[\d.]+</, '<Hauteur_Zone>101<'), text.replaceAll('Espace_Tampon_Non_Solarise', 'Espace_Tampon_Solarise')][position++])
    const inventory = inspectRsee(file)
    expect(inventory.buildings.map(item => item.refusal?.code)).toEqual([undefined, 'UNSUPPORTED_ELEMENT', 'INVALID_FILE'])
    expect(inventory.buildings[1].refusal.message).toContain('more than 50 m')
    expect(inventory.buildings[2].refusal.message).toContain('Espace_Tampon_Solarise')
    for (const { position: building, importable } of inventory.buildings) {
      if (importable) expect(importRsee(file, { building }).report.building.position).toBe(building)
      else expect(refusal(file, { building })).toBe(inventory.buildings[building].refusal.code)
    }
  })

  it('refuses what it cannot carry, without guessing', () => {
    expect(refusal('<html><body>not a study</body></html>')).toBe('NOT_A_STUDY')
    expect(refusal(syntheticRsee({ version: '8.1.0.0' }))).toBe('UNSUPPORTED_VERSION')
    expect(refusal(syntheticRsee({ buildings: [{ usage: 29 }] }))).toBe('NOT_A_HOUSE')
    expect(refusal(syntheticRsee({ buildings: [{}, {}] }))).toBe('CHOOSE_A_BUILDING')
    // The occupancy depends on the number of homes: without a usable one there is nothing to calculate.
    for (const dwellings of [0, 2.5, '']) expect(refusal(syntheticRsee({ buildings: [{ dwellings }] })), String(dwellings)).toBe('INVALID_FILE')
    expect(refusal(syntheticRsee({ buildings: [{}] }), { building: 3 })).toBe('CHOOSE_A_BUILDING')
    expect(refusal(syntheticRsee({ altitude: 350 }))).toBe('UNSUPPORTED_ELEMENT')
    expect(refusal(syntheticRsee({ department: 974 }))).toBe('UNSUPPORTED_ELEMENT')
    expect(refusal(syntheticRsee().replace('<Uk>0.15</Uk>', '<Uk>n/a</Uk>'))).toBe('INVALID_FILE')
    expect(refusal(syntheticRsee().replace('</Simu>', '</Simulation>'))).toBe('INVALID_FILE')
    expect(importRsee(syntheticRsee({ buildings: [{ usage: 2 }, {}] }), { building: 1 }).report.building).toEqual({ position: 1, of: 2, dwellings: 1, usage: 1 })
  })

  it('opens a row of houses which the file describes as one zone, and calculates it as that many homes', async () => {
    const one = importRsee(syntheticRsee({ buildings: [{ exact: true }] }))
    expect(one.report.mapped.map(note => note.code)).not.toContain('SEVERAL_DWELLINGS')
    // Two of those houses: twice every surface, length, volume and airflow, in one zone and one group.
    const twice = syntheticRsee({ buildings: [{ exact: true, dwellings: 2 }] })
      .replace(/<(SHAB|V|Ak|Ab|Ll|Qv_occ_BBIO)>([\d.]+)</g, (_, name, value) => `<${name}>${2 * value}<`)
    const row = importRsee(twice)
    expect(row.report.building).toEqual({ position: 0, of: 1, dwellings: 2, usage: 1 })
    expect(row.report.mapped.find(note => note.code === 'SEVERAL_DWELLINGS')).toMatchObject({ count: 2, effect: 'none' })
    expect(row.report.verdict.complete).toBe(true)
    expect(row.declaration.building.zones[0].dwellingInfo).toEqual({ numberOfDwellings: 2, averageDwellingArea: 100 })
    const needs = async ({ declaration }) => {
      const { bbio } = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['bbio'] })
      return [bbio.value, ...['heating', 'cooling', 'lighting'].map(need => bbio.detail.annualEnergy[need] / 1000 / bbio.detail.referenceSurface.value)]
    }
    // Every term of the balance is proportional to the number of equal homes, so each square metre needs the same.
    const alone = await needs(one), together = await needs(row)
    for (const [i, value] of together.entries()) expect(value).toBeCloseTo(alone[i], 8)
    // One house of that size has fewer people for each square metre (Annexe III Eq. 32), and so needs more heating.
    const large = await needs(importRsee(twice.replace('<NB_logement>2<', '<NB_logement>1<')))
    expect(large[1]).toBeGreaterThan(alone[1] + 0.1)
  })

  it('reports the slats of a Venetian blind only where there is one', () => {
    const slats = text => text.replaceAll('<M_fixe_Sw_BC>0 0 ;0 0<', '<M_fixe_Sw_BC>0.4 0.3 ;0.2 0.1<')
    // Bays without a protection or with a shutter hold the same matrices, filled with the factors of their glazing.
    const none = importRsee(slats(syntheticRsee({ buildings: [{ exact: true }] }))).report
    expect(none.verdict.complete).toBe(true)
    expect(none.unrecognised).toEqual([])
    expect(none.dropped.find(note => note.code === 'UNUSED_VALUES').fields).toContain('Baie/M_fixe_Sw_BC')
    // The manual Venetian blind of the other house has tables of two rows, which say nothing of slats at 45°.
    const report = importRsee(slats(syntheticRsee())).report
    expect(report.dropped.find(note => note.code === 'VENETIAN_SLATS')).toMatchObject({ count: 1, effect: 'direction-unknown' })
  })

  it('reads the second export dialect: byte-order mark, stylesheet instruction, CRLF and indentation', () => {
    const plain = importRsee(syntheticRsee()), dialect = importRsee(syntheticRsee({ dialect: true }))
    expect(dialect).toEqual(plain)
  })

  it('takes the wind pressure by the height of the middle of the zone (Annexe III Tableau 23, p. 145)', async () => {
    // Base of the zone above the ground and its height, then the middle: base + height / 2.
    const placed = (base, height, crossed = 1) => syntheticRsee({ buildings: [{ usage: 2, dwellings: 2 }] })
      .replace(/<Hauteur>[^<]*</, `<Hauteur>${base}<`).replace(/<Hauteur_Zone>[^<]*</, `<Hauteur_Zone>${height}<`).replace(/<Is_Traversant>1</, `<Is_Traversant>${crossed}<`)
    const band = (...sizes) => importRsee(placed(...sizes)).declaration.building.zones[0].infiltrationGeometry
    expect(band(0, 20)).toEqual({ hZone: 20, pressureHeightBand: 'BELOW_15_M', winterTraversant: true }) // 10 m
    expect(band(5, 20).pressureHeightBand).toBe('BELOW_15_M') // exactly 15 m
    expect(band(5.2, 20).pressureHeightBand).toBe('FROM_15_TO_50_M') // 15.2 m
    expect(band(14, 2.6).pressureHeightBand).toBe('FROM_15_TO_50_M') // 15.3 m, one storey high up
    expect(band(40, 20).pressureHeightBand).toBe('FROM_15_TO_50_M') // exactly 50 m
    expect(refusal(placed(40, 20.2))).toBe('UNSUPPORTED_ELEMENT') // 50.1 m
    // Tableau 24 has one row for every height, for a zone that air cannot cross.
    expect(importRsee(placed(40, 60, 0)).declaration.building.zones[0].infiltrationGeometry.winterTraversant).toBe(false)
    const heating = async (...sizes) => {
      const { declaration } = importRsee(placed(...sizes))
      const { bbio } = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['bbio'] })
      return bbio.detail.annualEnergy.heating
    }
    // Above 15 m the coefficient on the windward side goes from 0.25 to 0.45, so more air comes in. The base has no other effect.
    const low = await heating(2, 20)
    expect(await heating(5, 20)).toBe(low)
    expect(await heating(6, 20)).toBeGreaterThan(low)
    expect(await heating(60, 20, 0)).toBe(await heating(2, 20, 0))
  })

  // Annexe III §5.13.3.2.3, p. 266: 1.5 m, except above 4 m in a house or in tall rooms.
  it('takes the opening height of the file only where the method lets it be entered', async () => {
    const study = (usage, flag, metres) => importRsee(syntheticRsee({ buildings: [{ exact: true, usage, dwellings: usage }] })
      .replace('<Def_Httf>0<', `<Def_Httf>${flag}<`).replace('<Httf>1.5<', `<Httf>${metres}<`))
    const height = (...file) => study(...file).declaration.building.zones[0].groups[0].openingStackHeight
    const general = { kind: 'GENERAL' }, entered = enteredHttf => ({ kind: 'OFFICIAL_INPUT_FILE', enteredHttf })
    // A house, whatever the flag. Exactly 4 m is not above 4 m: the height then goes along without a use in the published calculation.
    for (const flag of [0, 1]) {
      expect(height(1, flag, 1.5)).toEqual(general)
      expect(height(1, flag, 2.5)).toEqual({ ...general, heightInFile: 2.5 })
      expect(height(1, flag, 4)).toEqual({ ...general, heightInFile: 4 })
      expect(height(1, flag, 4.9)).toEqual(entered(4.9))
    }
    // Flats, only with a height entered as an exception.
    expect(height(2, 1, 2.2)).toEqual(general)
    expect(height(2, 1, 12)).toEqual(general)
    expect(height(2, 0, 2.2)).toEqual(general)
    expect(height(2, 0, 12)).toEqual(entered(12))
    // AMB-442: « dans la limite de 15m maximum » where a height is entered. Elsewhere it has no use.
    const limited = (...file) => study(...file).report.approximated.some(({ code }) => code === 'OPENING_HEIGHT_LIMIT')
    expect([height(1, 0, 19), height(2, 0, 19), height(2, 1, 19), height(2, 0, 15)]).toEqual([entered(15), entered(15), general, entered(15)])
    expect([limited(1, 0, 19), limited(2, 0, 19), limited(2, 1, 19), limited(2, 0, 15)]).toEqual([true, true, false, false])
    expect(() => study(2, 0, -1)).toThrow('cannot be negative')
    const said = (...file) => study(...file).report.mapped.find(({ code }) => code === 'GROUP').message
    expect(said(2, 1, 12)).toContain('opening height 1.5 m (the file has 12 m,')
    expect(said(1, 0, 4.9)).toContain('opening height 4.9 m, zone')
    expect(said(1, 0, 1.5)).toContain('opening height 1.5 m, zone')
    // The height that does not count changes nothing, and the one that counts does.
    const cooling = async ({ declaration }) =>
      (await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['bbio'] })).bbio.detail.annualEnergy.cooling
    expect(await cooling(study(2, 1, 12))).toBe(await cooling(study(2, 1, 1.5)))
    expect(await cooling(study(2, 0, 12))).not.toBe(await cooling(study(2, 1, 12)))
  })

  it('carries the site, the group and the envelope as written', () => {
    const { declaration, report } = importRsee(syntheticRsee({ department: 6, altitude: 1 }))
    const { location, zones: [zone], envelope, regulatoryReferenceSurface } = declaration.building
    expect(location).toMatchObject({ department: '06', climateZone: 'H3', altitude: 500, timeZone: 1 })
    expect(regulatoryReferenceSurface).toMatchObject({ value: 100, basis: 'SHAB' })
    expect(zone).toMatchObject({ usage: 1, isCooled: false, effectiveQ4PaSurf: 0.6,
      infiltrationGeometry: { hZone: 2.6, pressureHeightBand: 'BELOW_15_M', winterTraversant: true },
      dwellingInfo: { numberOfDwellings: 1, averageDwellingArea: 100 } })
    expect(zone.groups[0]).toMatchObject({ area: 100, volume: 250, inertiaClass: 0, customInertia: { Amq_surf: 2.5, Cmq_surf: 165 },
      openingStackHeight: { kind: 'GENERAL' } })
    expect(zone.groups[0].residentialBbioVentilationSystems[0].hygieneFlow).toBe(120)

    // Alpha runs clockwise from south: exact compass bearings keep their letter, others their angle.
    expect(envelope.walls.map(wall => wall.orientation)).toEqual(['S', 'W', 'N', 325, 'E', 'E'])
    expect(envelope.walls[0]).toMatchObject({ area: 20, uValue: 0.2, inclination: 90,
      declaredEffectiveBoundary: { bTherm: 1, bSolar: 1, sfC: 0.004, sfE: 0.008 } })
    expect(envelope.walls[0].declaredEffectiveBoundary.azimuthalMasks[0].horizon.slice(16, 21)).toEqual([0, 10, 20, 10, 0])
    // The wall to the garage: its reduction factor and no sun.
    expect(envelope.walls[4].declaredEffectiveBoundary).toMatchObject({ bTherm: 0.8, bSolar: 0, bVoute: 0, sfC: 0, sfE: 0 })
    expect(envelope.roofs).toHaveLength(1)
    expect(envelope.roofs[0]).toMatchObject({ area: 100, uValue: 0.15, inclination: 0 })
    expect(envelope.floors[0]).toMatchObject({ area: 100, uValue: 0.18, type: 'EXTERIOR' })

    // The loss coefficients which a study file prints can be rebuilt from the declaration.
    const opaque = [...envelope.walls.slice(0, 5), ...envelope.roofs, ...envelope.floors]
      .reduce((sum, item) => sum + item.area * item.uValue * item.declaredEffectiveBoundary.bTherm, 0)
    expect(opaque).toBeCloseTo(20 * 0.2 + 22 * 0.2 + 25 * 0.2 + 15 * 0.2 + 10 * 0.3 * 0.8 + 15 + 18, 10)
    expect(report.fileResults.lossesWK.opaque).toBe(55.4)
    const bridges = envelope.linearThermalBridges.reduce((sum, item) => sum + item.length * item.psiValue * item.bFactor, 0)
    expect(bridges).toBeCloseTo(report.fileResults.lossesWK.bridges, 10)
  })

  it('maps bays, their protections and their masks, and says what it approximated', () => {
    const { declaration: { building: { envelope, noiseZone } }, report } = importRsee(syntheticRsee())
    const [south, west, roofWindow, north, blind] = envelope.windows
    expect(envelope.windows).toHaveLength(5)
    expect(noiseZone).toEqual({ kind: 'per-bay' })
    expect(south).toMatchObject({ area: 6, orientation: 'S', inclination: 90, uValue: 1.3, aouvMaxFraction: 0.5, noiseZone: 'BR1',
      assembledSolarFactors: { c: { sw1: 0.4, sw2: 0.05, sw3: 0 }, e: { sw1: 0.35, sw2: 0.04, sw3: 0 } },
      bareLight: { kind: 'declared-integrated', tliSp: 0.6, tlidSp: 0 },
      pmType: 'volet', gpmControl: 'manual', pmMotorized: false, pmAirPassageClass: 1, uValueWithPM: 1.1,
      protectedAssembledSolarFactors: { c: { sw1: 0, sw2: 0.02, sw3: 0.01 } }, protectedLightTransmission: { global: 0.02, diffuse: 0 } })
    // The overhang takes the bay width from the side fins of the same bay.
    expect(south.baySolar.nearMasks).toEqual([
      { kind: 'horizontal-head', depth: 0.5, clearance: 0.2, height: 2, width: 3, engineeringAssumption: 'AMB-043' },
      { kind: 'vertical-left', depth: 0.3, clearance: 0.1, width: 3 }, { kind: 'vertical-right', depth: 0.3, clearance: 0.1, width: 3 }])
    // Automatic management has no thresholds in the file: manual motorised, and reported.
    expect(west).toMatchObject({ pmType: 'volet', gpmControl: 'manual', pmMotorized: true })
    // Annexe III Eq. 207: halfway between 30° and 60°, halfway between horizontal and vertical U.
    expect(roofWindow.inclination).toBe(45)
    expect(roofWindow.uValue).toBeCloseTo(1.45, 12)
    expect(roofWindow.pmType).toBeUndefined()
    expect(north.pmType).toBeUndefined()
    expect(blind).toMatchObject({ pmType: 'store_enroulable', pmStoreIsExterior: false, pmMotorized: false, aouvMaxFraction: 0, noiseZone: 'BR2' })
    // The bay to the garage is a loss surface, the last wall.
    expect(envelope.walls.at(-1)).toMatchObject({ area: 2, uValue: 1.3, declaredEffectiveBoundary: { bTherm: 0.8, bSolar: 0 } })

    const [detailed, simplified, garage] = envelope.linearThermalBridges
    expect(detailed).toMatchObject({ length: 40, psiValue: 0.1, bFactor: 1,
      radiation: { mode: 'DETAILED', annexAzimuth: 180, inclination: 90, masks: 'NONE', sfC: 0.002, sfE: 0.004 } })
    // A bridge without geometry ignores the horizon the tool attached to it.
    expect(simplified.radiation).toEqual({ mode: 'SIMPLIFIED', sfC: 0.002, sfE: 0.004 })
    expect(garage).toMatchObject({ bFactor: 0.8, radiation: { sfC: 0, exposure: { kind: 'NON_SOLAR_BUFFER', bEtNs: 0.8 } } })

    expect(codes(report.mapped)).toMatchObject({ OPAQUE: 7, BUFFER_SURFACES: 1, BAYS: 5, PROTECTIONS: 3, NEAR_MASKS: 3, BRIDGES: 3, FAR_MASKS: 1 })
    expect(codes(report.approximated)).toEqual({ ALTITUDE_CLASS: true, AUTOMATIC_PROTECTION: 1, BUFFER_BAY: 1 })
    expect(codes(report.dropped)).toMatchObject({ VENETIAN_SLATS: 1, EQUIPMENT: 3, BBIO_CEILING: true, LIFE_CYCLE: true, LONG_INERTIA: 1, SUNLESS_MASK: 1 })
    expect(codes(report.defaults)).toEqual({ COORDINATES: true, INITIAL_STATE: true })
  })

  it('shades a wall with its own overhang and fins, and says which it leaves out (AMB-721)', () => {
    const overhang = '<Masque_Horizontal><Index>1</Index><Dhm>1</Dhm><Dhp>0.5</Dhp><hp_b>3</hp_b></Masque_Horizontal>'
    const fin = '<Masque_Vert_Gauche><Index>2</Index><Dvg>0.4</Dvg><Dpg>0.2</Dpg><lp_b>6</lp_b></Masque_Vert_Gauche>'
    /** The masks in the first surface of a kind: 1 a wall, 2 a roof. */
    const read = (kind, masks) => {
      const xml = syntheticRsee({ buildings: [{ exact: true }] })
        .replace(new RegExp(`(<Type_Paroi_Inclk>${kind}</Type_Paroi_Inclk>(?:(?!</Paroi_Opaque>).)*?<Masque_Collection>)`, 's'), '$1' + masks)
      const { declaration, report } = importRsee(xml), { walls, roofs } = declaration.building.envelope
      return { near: [walls, roofs][kind - 1][0].declaredEffectiveBoundary.nearMasks, left: report.dropped.find(({ code }) => code === 'OPAQUE_NEAR_MASK')?.count }
    }
    expect(read(1, overhang)).toEqual({ near: [{ kind: 'horizontal-head', depth: 1, clearance: 0.5, height: 3, width: 'not-authored', engineeringAssumption: 'AMB-043' }], left: undefined })
    expect(read(1, overhang + fin).near).toEqual([{ kind: 'horizontal-head', depth: 1, clearance: 0.5, height: 3, width: 6, engineeringAssumption: 'AMB-043' },
      { kind: 'vertical-left', depth: 0.4, clearance: 0.2, width: 6 }])
    expect(read(1, overhang + overhang)).toEqual({ near: [], left: 2 })
    expect(read(2, overhang)).toEqual({ near: [], left: 1 })
  })

  it('imports flats written as one zone and one group, with what the method leaves to the project', async () => {
    const flats = (winter = 1, airing = 1) => importRsee(syntheticRsee({ buildings: [{ exact: true, usage: 2, dwellings: 2 }] })
      .replace('<Is_Traversant>1<', `<Is_Traversant>${winter}<`).replace('<Delta_trav_surv>1<', `<Delta_trav_surv>${airing}<`))
    const { declaration, report } = flats(0, 1), [zone] = declaration.building.zones
    expect(report.building).toMatchObject({ dwellings: 2, usage: 2 })
    // Tableau 43 leaves the summer cross-ventilation of flats to the project: it is an operand, and not one of the fields left out.
    const left = report.dropped.find(note => note.code === 'NOT_AN_OPERAND')
    expect(left.fields).not.toContain('Groupe/Delta_trav_surv')
    expect(left.message).not.toMatch(/Tableau 43|single-family/)
    expect(report.mapped.find(note => note.code === 'FLATS')).toMatchObject({ effect: 'none' })
    expect([report.verdict.differences, report.unrecognised]).toEqual([[], []])
    // Eqs. 33 and 34: 90 % of 100 m² is the dwelling local, shared by two homes.
    expect(zone).toMatchObject({ usage: 2, dwellingInfo: { numberOfDwellings: 2, averageDwellingArea: 45, dwellingAreaFraction: 0.9 },
      infiltrationGeometry: { winterTraversant: false }, groups: [{ surventilationTraversant: true }] })
    const heating = async study => {
      const result = await simulate(compileBioclimatic(study.declaration, teachingClimate(siteOf(study.declaration))), { indicators: ['bbio'] })
      expect(result.bbio.status).toBe('computed')
      return result.bbio.detail.annualEnergy
    }
    const open = await heating(flats()), closed = await heating(flats(0, 0))
    // AMB-285 and AMB-627: 1 for winter beside 0 for summer. The published calculation takes 0, and the rule of the closest one the 1 of the file, for the leaks alone.
    const contradicted = flats(1, 0), entered = globalThis.structuredClone(contradicted)
    entered.declaration.bbio.comparisonProfile = 'hypotheses:crossing'
    expect((await heating(contradicted)).heating).toBe(closed.heating)
    const crossed = await heating(entered), fast = await loadFast()
    expect(crossed.heating).toBeGreaterThan(closed.heating)
    expect(fast.bbio(compileBioclimatic(entered.declaration, teachingClimate(siteOf(entered.declaration)))).heatingNeeds * entered.declaration.building.regulatoryReferenceSurface.value * 1000).toBeCloseTo(crossed.heating, 1)
    const geometry = ({ building }, rule) => [...prepareInfiltrationGeometry(building, 'average', undefined, undefined, rule).values()]
    const as = 'OWN_HYPOTHESIS:CROSSING_AS_ENTERED'
    expect(geometry(contradicted.declaration, as)).toEqual(geometry(flats().declaration))
    expect(geometry(contradicted.declaration)).toEqual(geometry(flats(0, 0).declaration))
    expect(geometry(flats(0, 1).declaration, as)).toEqual(geometry(flats(0, 1).declaration))
    // Air that can cross the homes brings in more cold in winter, and carries more heat off in summer.
    expect(open.heating).toBeGreaterThan(closed.heating)
    expect(open.cooling).toBeLessThan(closed.cooling)
    expect(refusal(syntheticRsee({ buildings: [{ usage: 2 }] }).replace('<Is_Traversant>1<', '<Is_Traversant>2<'))).toBe('INVALID_FILE')
    expect(refusal(syntheticRsee({ buildings: [{ usage: 2 }] }).replace('<Delta_trav_surv>1</Delta_trav_surv>', ''))).toBe('INVALID_FILE')
  }, 60000)

  it('takes the opening ratio of Tableau 44 when the file marks it as a default (AMB-179)', () => {
    const study = (flag, type, written = '0.5', openable = 1) => importRsee(syntheticRsee()
      .replaceAll('<Valeur_Saisie_Defaut_Rouvmax>1<', `<Valeur_Saisie_Defaut_Rouvmax>${flag}<`).replaceAll('<Type_Ouvrant>0<', `<Type_Ouvrant>${type}<`)
      .replaceAll('<Rouv_Max>0.5<', `<Rouv_Max>${written}<`).replaceAll('<Baie_ouvrable>1<', `<Baie_ouvrable>${openable}<`))
    const share = result => result.declaration.building.envelope.windows[0].aouvMaxFraction
    // Page 267: 80 % side-hung, 40 % top- or bottom-hung, 20 % tilt and turn, 40 % sliding.
    expect([0, 1, 2, 3].map(type => share(study(0, type)))).toEqual([0.8, 0.4, 0.2, 0.4])
    expect(share(study(0, 3, '0'))).toBe(0.4)
    // An entered ratio, a type that is not known and a bay that does not open.
    expect([study(1, 3), study(0, 7), study(0, 0, '0.5', 0)].map(share)).toEqual([0.5, 0.5, 0])
    for (const other of [study(1, 3), study(0, 7), study(0, 0, '0.5', 0)]) expect(codes(other.report.approximated).OPENING_RATIO_DEFAULT).toBeUndefined()
    expect(study(0, 7).report.unrecognised).toContainEqual(expect.objectContaining({ kind: 'value', name: 'Baie/Type_Ouvrant=7' }))
  })

  it('computes automatic shutters as automatic once their controller settings are known', () => {
    const settings = { eclimAutoLux: 15000, tophLimHighC: 25, tophLimLowC: 23 }
    // Supplied by the caller: used, and reported as an assumption which is not the file's.
    const { declaration, report } = importRsee(syntheticRsee(), { automaticProtection: settings })
    const west = declaration.building.envelope.windows[1]
    expect(west).toMatchObject({ pmType: 'volet', gpmControl: 'auto', gpmClockType: 0, pmDetecPres: false, hasSecondPM: false,
      gpmAutoController: settings, uValueWithPM: 1.1 })
    expect(west.pmMotorized).toBeUndefined()
    expect(declaration.building.envelope.windows[0]).toMatchObject({ gpmControl: 'manual', pmMotorized: false })
    expect(codes(report.mapped)).toMatchObject({ PROTECTIONS: 3, AUTOMATIC_PROTECTIONS: 1 })
    expect(codes(report.approximated)).toMatchObject({ AUTOMATIC_SETTINGS_SUPPLIED: 1 })
    expect(codes(report.approximated).AUTOMATIC_PROTECTION).toBeUndefined()
    expect(declaration.assumptions.filter(item => item.basis === 'CALLER_ASSUMPTION').map(item => item.inputPath)).toContain('building.envelope.windows')

    // Written in the file: they take precedence, and nothing is approximated.
    const own = leaves => syntheticRsee().replace('<Choix_PM_GPM>1</Choix_PM_GPM>', '<Choix_PM_GPM>1</Choix_PM_GPM>' + leaves)
    const held = importRsee(own('<Eclim_Auto>30000</Eclim_Auto><Temp_Op_Limh_Auto>26</Temp_Op_Limh_Auto><Temp_Op_Limb_Auto>24</Temp_Op_Limb_Auto>'),
      { automaticProtection: settings })
    expect(held.declaration.building.envelope.windows[1].gpmAutoController).toEqual({ eclimAutoLux: 30000, tophLimHighC: 26, tophLimLowC: 24 })
    expect(codes(held.report.approximated).AUTOMATIC_SETTINGS_SUPPLIED).toBeUndefined()
    expect(held.declaration.assumptions.map(item => item.inputPath)).not.toContain('building.envelope.windows')
    // A high limit below the low one is not a controller: the caller's settings are used.
    const reversed = importRsee(own('<Eclim_Auto>30000</Eclim_Auto><Temp_Op_Limh_Auto>22</Temp_Op_Limh_Auto><Temp_Op_Limb_Auto>24</Temp_Op_Limb_Auto>'),
      { automaticProtection: settings })
    expect(reversed.declaration.building.envelope.windows[1].gpmAutoController).toEqual(settings)
    expect(importRsee(own('<M_Rprot1_Auto>0 0 ;0 0</M_Rprot1_Auto>'), { automaticProtection: settings }).report.approximated.map(note => note.code))
      .toContain('AUTOMATIC_MATRIX')

    // The clock: twilight, or the day hours of Figure 29 by season.
    const clock = (type, hours) => importRsee(syntheticRsee().replaceAll('<Type_Horl>0</Type_Horl>', `<Type_Horl>${type}</Type_Horl>`)
      .replaceAll('<M_Horl_Jour>0 0 0 ;0 0 0</M_Horl_Jour>', `<M_Horl_Jour>${hours}</M_Horl_Jour>`), { automaticProtection: settings }).declaration.building.envelope.windows[1]
    expect(clock(1, '0 0 0 ;0 0 0')).toMatchObject({ gpmControl: 'auto', gpmClockType: 1 })
    expect(clock(1, '0 0 0 ;0 0 0').gpmDaySchedule).toBeUndefined()
    expect(clock(2, '7 7 8 ;19 20 21')).toMatchObject({ gpmControl: 'auto', gpmClockType: 2,
      gpmDaySchedule: { winter: { startHour: 7, endHour: 19 }, mid: { startHour: 7, endHour: 20 }, summer: { startHour: 8, endHour: 21 } } })
    expect(clock(2, '0 0 0 ;0 0 0')).toMatchObject({ gpmControl: 'manual', pmMotorized: true })

    // An exterior roller blind is raised by wind: without that limit it stays an approximation.
    const blind = wind => importRsee(syntheticRsee().replace('<Choix_PM_GPM>1</Choix_PM_GPM>', '<Choix_PM_GPM>4</Choix_PM_GPM>'),
      { automaticProtection: { ...settings, ...wind } })
    expect(blind({}).declaration.building.envelope.windows[1]).toMatchObject({ pmType: 'store_enroulable', gpmControl: 'manual', pmMotorized: true })
    expect(codes(blind({}).report.approximated)).toMatchObject({ AUTOMATIC_PROTECTION: 1 })
    expect(blind({ vventlimAutoMs: 12 }).declaration.building.envelope.windows[1]).toMatchObject({ gpmControl: 'auto', pmStoreIsExterior: true,
      gpmAutoController: { ...settings, vventlimAutoMs: 12 } })
    // A shutter has no wind rule (Annexe III §5.9.3.4.1.1): a supplied limit is not carried.
    expect(importRsee(syntheticRsee(), { automaticProtection: { ...settings, vventlimAutoMs: 12 } }).declaration.building.envelope.windows[1].gpmAutoController)
      .toEqual(settings)

    // Temperatures that are assumed keep that mark (AMB-267), and those of a file never get it.
    const assumed = { ...settings, temperaturesAssumed: true }, marked = importRsee(syntheticRsee(), { automaticProtection: assumed })
    expect(marked.declaration.building.envelope.windows[1].gpmAutoController).toEqual(assumed)
    expect(marked.report.approximated.find(note => note.code === 'AUTOMATIC_SETTINGS_SUPPLIED').message).toMatch(/takes 25 °C and 24 °C instead/)
    expect(importRsee(own('<Eclim_Auto>30000</Eclim_Auto><Temp_Op_Limh_Auto>26</Temp_Op_Limh_Auto><Temp_Op_Limb_Auto>24</Temp_Op_Limb_Auto>'),
      { automaticProtection: assumed }).declaration.building.envelope.windows[1].gpmAutoController).not.toHaveProperty('temperaturesAssumed')

    for (const wrong of [{ ...settings, temperaturesAssumed: false }, { ...settings, eclimAutoLux: -1 }, { ...settings, tophLimHighC: 22 }, { ...settings, tophLimLowC: undefined }, { ...settings, vventlimAutoMs: -2 }]) {
      expect(() => importRsee(syntheticRsee(), { automaticProtection: wrong })).toThrow(RangeError)
    }
  })

  it('reports supplied coordinates and starting state as supplied, not as defaults', () => {
    const { declaration, report } = importRsee(syntheticRsee(), { id: 'my-house', site: { latitude: 45.7, longitude: 4.9 },
      initial: { massC: 18, humidityKgPerKg: 0.005 } })
    expect(report.defaults).toEqual([])
    expect(declaration.id).toBe('my-house')
    expect(siteOf(declaration)).toEqual({ zone: 'H1c', altitude: 100, latitude: 45.7, longitude: 4.9, timeZone: 1 })
    expect(declaration.bbio).toEqual({ initialization: { mode: 'fixed', fixed: { air: 'setpoint', mass: 18 } },
      initialHumidity: [{ groupId: 'my-house-group', endHour: 0, humidity: 0.005 }] })
  })

  it('surfaces the results the tool itself computed', () => {
    const xml = syntheticRsee()
    const { fileResults } = importRsee(xml).report
    expect(fileResults).toMatchObject({ referenceSurfaceM2: 100, bbio: 72, bbioMax: 75, heatingKWhM2: 25, coolingKWhM2: 5, lightingKWhM2: 2.4 })
    expect(fileResults.monthly.heatingKWhM2).toEqual([6, 5, 3, 1, 0, 0, 0, 0, 0, 1, 3, 6])
    expect(fileResults.monthly.bbio).toHaveLength(12)
    expect(rseeResults(xml)).toEqual(fileResults)
    expect(rseeResults(xml, 4)).toBeUndefined()
    expect(importRsee(syntheticRsee({ results: false })).report.fileResults).toBeUndefined()
    expect(inspectRsee(syntheticRsee({ results: false })).hasResults).toBe(false)
  })

  it('says when the results count no hot water, and not when only the energy bought for it is 0 (AMB-338)', () => {
    const printed = more => importRsee(syntheticRsee({ full: true }).replace(/(<Sortie_Batiment_C>.*?)<O_Cep_annuel>/s, `$1${more}<O_Cep_annuel>`)).report.fileResults
    expect(printed('<O_B_Ecs_annuel>0</O_B_Ecs_annuel><O_Cef_imp_ecs_annuel>0</O_Cef_imp_ecs_annuel>')).toMatchObject({ withoutHotWater: true, cep: 60 })
    for (const more of ['', '<O_B_Ecs_annuel>18.2</O_B_Ecs_annuel><O_Cef_imp_ecs_annuel>0</O_Cef_imp_ecs_annuel>', '<O_Cef_imp_ecs_annuel>0</O_Cef_imp_ecs_annuel>']) expect(printed(more)).not.toHaveProperty('withoutHotWater')
  })

  it('takes the Cep of the building, and not that of a zone inside its record', () => {
    const zone = value => `<Sortie_Zone_C><Index>1</Index><O_SREF>50</O_SREF><O_Cep_annuel>${value}</O_Cep_annuel><O_Cep_nr_annuel>${value}</O_Cep_nr_annuel></Sortie_Zone_C>`
    const zones = `<Sortie_Zone_C_Collection>${zone(41)}${zone(79)}</Sortie_Zone_C_Collection>`, xml = syntheticRsee({ full: true })
    for (const placed of [xml.replace('</Sortie_Batiment_C>', zones + '</Sortie_Batiment_C>'), xml.replace(/(<Sortie_Batiment_C><Index>1<.Index>)/, '$1' + zones)]) {
      expect(placed).not.toBe(xml)
      expect(importRsee(placed).report.fileResults).toMatchObject({ cep: 60, cepNr: 50 })
    }
  })

  it('surfaces Cep, Cep,nr and DH with their ceilings, of the same building and only when they are printed', () => {
    const figures = { dh: 600, dhMax: 1250, cep: 60, cepMax: 80, cepNr: 50, cepNrMax: 55 }
    const xml = syntheticRsee({ full: true })
    expect(importRsee(xml).report.fileResults).toMatchObject(figures)
    expect(rseeResults(xml)).toMatchObject(figures)
    // The records stand in another order than the buildings: their Index tells whose they are.
    const two = syntheticRsee({ buildings: [{}, {}], full: true })
    const other = two.replace(/(<Sortie_Batiment_C><Index>2<.*?<O_Cep_annuel>)60/, '$199').replace(/(<Sortie_Batiment_D><Index>2<.*?<O_NbDegresHeures>)600/, '$1900')
    expect(importRsee(other, { building: 0 }).report.fileResults).toMatchObject(figures)
    expect(importRsee(other, { building: 1 }).report.fileResults).toMatchObject({ ...figures, cep: 99, dh: 900 })
    // A record of another building never stands in, nor does one group of several.
    const strange = importRsee(xml.replaceAll(/(<Sortie_Batiment_[CD]><Index>)1/g, '$17')).report.fileResults
    expect(strange.bbio).toBe(72)
    expect(Object.keys(strange).filter(key => key in figures)).toEqual([])
    expect(importRsee(syntheticRsee({ full: { groups: 2 } })).report.fileResults).not.toHaveProperty('dh')
    const part = importRsee(syntheticRsee({ full: { O_Cep_nr_Max: undefined, O_NbDegresHeures: '' } })).report.fileResults
    expect(part).not.toHaveProperty('cepNrMax')
    expect(part).not.toHaveProperty('dh')
    expect(part).toMatchObject({ dhMax: 1250, cepNr: 50 })
  })

  it('never copies a name, a description or a party of the file', () => {
    const xml = syntheticRsee()
    expect(xml.match(/MARKER/g).length).toBeGreaterThan(20)
    expect(JSON.stringify(importRsee(xml))).not.toContain('MARKER')
    expect(JSON.stringify(inspectRsee(xml))).not.toContain('MARKER')
  })

  it('accounts for every element of the building\'s thermal input', () => {
    const { report } = importRsee(syntheticRsee())
    // Nothing in the fixture is unknown: each element was read, or is known and unused with a reason.
    expect(report.unrecognised).toEqual([])
    expect(report.coverage.unrecognised).toBe(0)
    expect(report.coverage.read).toBeGreaterThan(300)
    expect(report.coverage.unused).toBeGreaterThan(100)
    // The lines the accounting raised name the fields they stand for.
    const dropped = Object.fromEntries(report.dropped.map(note => [note.code, note]))
    expect(dropped.EQUIPMENT.fields).toEqual(['Groupe/Emetteur_Collection', 'Projet/Generation_Collection', 'Zone/Ventilation_Mecanique_Collection'])
    expect(dropped.IDENTITY.fields).toEqual(['*/Description', '*/Index', '*/Name', 'Projet/Date'])
    expect(dropped.NOT_AN_OPERAND.fields).toContain('Groupe/Delta_trav_surv')
    expect(dropped.UNUSED_VALUES.fields).toContain('Baie/Uap_Vert')
    expect(dropped.BBIO_CEILING.fields).toEqual(['Groupe/S_combles'])
    // A second building of the file is outside the account of the first.
    const two = syntheticRsee({ buildings: [{}, { usage: 2 }] }).replace('<Usage>2</Usage>', '<Usage>2</Usage><Inconnu>1</Inconnu>')
    expect(importRsee(two, { building: 0 }).report.unrecognised).toEqual([])
  })

  it('reports an element, an attribute or an enumerated value it does not know, by name and count', () => {
    const unrecognised = xml => importRsee(xml).report.unrecognised
    // An element nobody has examined, as a field and as a record with fields of its own.
    const element = syntheticRsee().replace('<SHAB>100</SHAB>', '<SHAB>100</SHAB><Nouveau_Champ>3</Nouveau_Champ>')
      .replaceAll('<Sf_ck>', '<Reglage><Index>1</Index><Valeur>2</Valeur></Reglage><Sf_ck>')
    expect(unrecognised(element)).toEqual([{ kind: 'element', name: 'Groupe/Nouveau_Champ', count: 1 },
      { kind: 'element', name: 'Paroi_Opaque/Reglage', count: 7 }])
    // A field which is known holds a record: that is not the field which is known.
    expect(unrecognised(syntheticRsee().replace('<Nocc>4</Nocc>', '<Nocc><Adultes>2</Adultes></Nocc>')))
      .toEqual([{ kind: 'element', name: 'Zone/Nocc', count: 1 }])
    // A second copy of a field which is read once.
    expect(unrecognised(syntheticRsee().replace('<V>250</V>', '<V>250</V><V>300</V>'))).toEqual([{ kind: 'element', name: 'Groupe/V', count: 1 }])

    // The thermal input carries its data in elements. An attribute is reported, a namespace declaration is not.
    const attribute = syntheticRsee().replace('<Uk>0.15</Uk>', '<Uk unite="W/(m2.K)">0.15</Uk>').replace('<Simu>', '<Simu xmlns:x="urn:x" x:mode=\'3\'>')
    expect(unrecognised(attribute)).toEqual([{ kind: 'attribute', name: 'Paroi_Opaque/Uk/@unite', count: 1 },
      { kind: 'attribute', name: 'Projet/Simu/@x:mode', count: 1 }])
    expect(importRsee(attribute).declaration).toEqual(importRsee(syntheticRsee()).declaration)

    // A value outside the ones known, in a field which is read and in one which is only checked.
    const value = syntheticRsee().replaceAll('<Type_Horl>0</Type_Horl>', '<Type_Horl>7</Type_Horl>')
      .replace('<Is_Detail_Calcul>1</Is_Detail_Calcul>', '<Is_Detail_Calcul>2</Is_Detail_Calcul>')
      .replaceAll('<Type_Baie>2</Type_Baie>', '<Type_Baie>0</Type_Baie>').replace('<Choix_PM_GPM>5</Choix_PM_GPM>', '<Choix_PM_GPM>12</Choix_PM_GPM>')
      .replace('<Is_Hall>0</Is_Hall>', '<Is_Hall>MARKER hall</Is_Hall>')
    const { report } = importRsee(value)
    // Type_Horl is read on the automatic shutter only; Type_Baie on every bay but the one to the garage.
    expect(report.unrecognised).toEqual([{ kind: 'value', name: 'Baie/Choix_PM_GPM=12', count: 1 }, { kind: 'value', name: 'Baie/Type_Baie=0', count: 5 },
      { kind: 'value', name: 'Baie/Type_Horl=7', count: 1 }, { kind: 'value', name: 'Groupe/Is_Hall=…', count: 1 },
      { kind: 'value', name: 'Lineaire/Is_Detail_Calcul=2', count: 1 }])
    expect(report.coverage.unrecognised).toBe(9)
    expect(codes(report.dropped)).toMatchObject({ UNKNOWN_PROTECTION: 1 })
    expect(JSON.stringify(report)).not.toContain('MARKER')
    // Each of them makes a difference from the file's results expected, of unknown direction.
    expect(report.verdict.differences.filter(item => item.code === 'UNRECOGNISED_VALUE')).toHaveLength(5)
    expect(report.verdict.differences.find(item => item.code === 'UNRECOGNISED_VALUE')).toMatchObject({ count: 1, effect: 'direction-unknown', name: 'Baie/Choix_PM_GPM=12' })
    expect(importRsee(element).report.verdict.differences.map(item => item.code)).toContain('UNRECOGNISED_ELEMENT')
    expect(importRsee(attribute).report.verdict.differences.map(item => item.code)).toContain('UNRECOGNISED_ATTRIBUTE')
    // Where carrying on would mean guessing, the file is refused.
    expect(refusal(syntheticRsee().replace('<Vegetation>0</Vegetation>', ''))).toBe('INVALID_FILE')
    expect(refusal(syntheticRsee().replace('<Exp_BR>1</Exp_BR>', '<Exp_BR>4</Exp_BR>'))).toBe('INVALID_FILE')
    expect(refusal(syntheticRsee().replace('<Type_Paroi_Inclk>2</Type_Paroi_Inclk>', '<Type_Paroi_Inclk>4</Type_Paroi_Inclk>'))).toBe('UNSUPPORTED_ELEMENT')
  })

  it('says of every line whether it can change a Th-B result, and which way', () => {
    const { report } = importRsee(syntheticRsee())
    const all = [...report.mapped, ...report.approximated, ...report.dropped, ...report.defaults]
    for (const note of all) {
      expect(['none', 'direction-known', 'direction-unknown']).toContain(note.effect)
      expect(note.direction !== undefined).toBe(note.effect === 'direction-known')
    }
    const line = Object.fromEntries(all.map(note => [note.code, note]))
    expect(report.mapped.every(note => note.effect === 'none')).toBe(true)
    // A manual shutter is neither closed on winter nights nor on the summer days of an empty house.
    expect(line.AUTOMATIC_PROTECTION).toMatchObject({ effect: 'direction-known', direction: { heating: 'higher', cooling: 'higher' } })
    // Annexe III Figure 10 numbers the 36 sectors in the order of the heights (AMB-191).
    expect(line.FAR_MASKS.effect).toBe('none')
    expect(line.VENETIAN_SLATS.effect).toBe('direction-unknown')
    for (const code of ['ALTITUDE_CLASS', 'LONG_INERTIA', 'EQUIPMENT', 'IDENTITY', 'NOT_AN_OPERAND', 'SUNLESS_MASK', 'COORDINATES']) expect(line[code].effect).toBe('none')
    expect(line.INITIAL_STATE.effect).toBe('direction-unknown')

    // A mask left out lets more sun in: less heating, more cooling.
    const leafy = importRsee(syntheticRsee().replace('<Vegetation>0</Vegetation>', '<Vegetation>1</Vegetation>')).report // Leaves from hour 0 to hour 0.
    expect(leafy.dropped.find(note => note.code === 'DECIDUOUS_MASK')).toMatchObject({ count: 1, effect: 'direction-known',
      direction: { heating: 'lower', cooling: 'higher' } })
    // Fields which are only checked: away from the value that changes nothing, they are a line of their own.
    const flags = importRsee(syntheticRsee().replace('</Q4PaSurf>', '</Q4PaSurf><id_travaux_supplementaires>1</id_travaux_supplementaires>')
      .replace('<Loc_Occ_Pass>0<', '<Loc_Occ_Pass>1<').replaceAll('<Valeur_Saisie_Defaut_Rouvmax>1<', '<Valeur_Saisie_Defaut_Rouvmax>0<')
      .replace('</Emetteur_Collection>', '</Emetteur_Collection><Entree_Air_Collection><Entree_Air><Module>30</Module></Entree_Air></Entree_Air_Collection>')).report
    expect(codes(flags.approximated)).toMatchObject({ PERMEABILITY_FLAGS: 1, PASSING_ROOM_BAY: 1, OPENING_RATIO_DEFAULT: 4 })
    expect(flags.dropped.find(note => note.code === 'AIR_INLETS')).toMatchObject({ count: 1, effect: 'none', fields: ['Groupe/Entree_Air_Collection'] })
    expect(flags.unrecognised).toEqual([])
    // Tableau 30, by hand (AMB-572): the default of the use, whatever stands beside it, and never raised for a sample.
    const defaultOf = (text, written) => importRsee(text.replace('<Valeur_Saisie_Defaut_Q4PaSurf>1<', '<Valeur_Saisie_Defaut_Q4PaSurf>0<').replace(/<Q4PaSurf>[^<]*/, '<Q4PaSurf>' + written).replace('<id_echantillonnage_permea>1<', '<id_echantillonnage_permea>0<'))
    for (const [usage, value] of [[1, 0.6], [2, 1], [3, 1.7]]) {
      const { declaration, report } = defaultOf(syntheticRsee({ buildings: [{ usage, exact: true }] }), 0)
      expect(declaration.building.zones[0].effectiveQ4PaSurf).toBe(value)
      expect(codes(report.mapped)).toHaveProperty('PERMEABILITY_DEFAULT')
      expect(report.unrecognised).toEqual([])
    }
    expect(defaultOf(syntheticRsee(), 0.9).report.mapped.find(({ code }) => code === 'PERMEABILITY_DEFAULT').message).toMatch(/The 0.9 written beside it is not used/)
    // AMB-600: a protection with the class of a window without one is that of the most open protection.
    const airClass = value => importRsee(syntheticRsee().replace(/<Typo_Permea_PM>1</g, '<Typo_Permea_PM>' + value + '<'))
    expect(airClass(5).declaration).toEqual(airClass(4).declaration)
    expect(codes(airClass(5).report.mapped)).toHaveProperty('PROTECTION_AIR_CLASS')
    expect(codes(airClass(4).report.mapped)).not.toHaveProperty('PROTECTION_AIR_CLASS')
    // Annexe III §5.6.3.3.3: a permeability measured by sampling is multiplied by 1.2, by the engine and here.
    const sampled = importRsee(syntheticRsee().replace('<id_echantillonnage_permea>1<', '<id_echantillonnage_permea>0<'))
    expect(sampled.declaration.building.zones[0].effectiveQ4PaSurf).toBeCloseTo(0.72, 12)
    expect(sampled.report.mapped.find(note => note.code === 'PERMEABILITY_SAMPLING').effect).toBe('none')
    expect(importRsee(syntheticRsee()).report.mapped.map(note => note.code)).not.toContain('PERMEABILITY_SAMPLING')
    // Annexe III Tableau 22: a house is through-ventilated in winter whatever the file says.
    const closed = importRsee(syntheticRsee().replace('<Is_Traversant>1</Is_Traversant>', '<Is_Traversant>0</Is_Traversant>'))
    expect(closed.declaration.building.zones[0].infiltrationGeometry.winterTraversant).toBe(true)
    expect(closed.report.approximated.find(note => note.code === 'WINTER_TRAVERSANCE').effect).toBe('none')
  })

  it('reads a thermal bridge to an unheated space which the file does not have as one to the outside (AMB-241)', () => {
    // The third bridge of the file faces the garage, space 7. No space has number 9.
    const bridgeTo = space => syntheticRsee().replace(/(<Lineaire><Index>3<.*?<Id_Et>)7</s, `$1${space}<`), known = importRsee(bridgeTo(7)), missing = importRsee(bridgeTo(9)), outside = importRsee(bridgeTo(0))
    expect(known.declaration.building.envelope.linearThermalBridges[2]).toMatchObject({ type: 'buffer', bFactor: 0.8 })
    expect(missing.declaration).toEqual(outside.declaration)
    expect(missing.declaration.building.envelope.linearThermalBridges[2]).toMatchObject({ bFactor: 1, ratioPsiBoundary: { kind: 'EXTERIOR' } })
    expect(missing.report.approximated.find(note => note.code === 'BRIDGE_SPACE_MISSING')).toMatchObject({ count: 1, effect: 'direction-unknown' })
    for (const { report } of [known, outside]) expect(codes(report.approximated).BRIDGE_SPACE_MISSING).toBeUndefined()
    // A wall can carry much of the losses, so it still refuses the file.
    expect(() => importRsee(syntheticRsee().replace(/(<Paroi_Opaque><Index>5<.*?<Id_Et>)7</s, '$19<'))).toThrow(/names buffer space 9/)
  })

  it('derives one statement about the comparison with the file\'s own results', () => {
    // Everything which enters the calculation was read: a gap is a difference between the two calculations.
    const exact = importRsee(syntheticRsee({ buildings: [{ exact: true }], department: 6, altitude: 1 })).report
    expect(exact.verdict).toMatchObject({ complete: true, differences: [], weather: { climateZone: 'H3', altitudeM: 500 } })
    expect(exact.verdict.message).toBe('Every input of this file which enters the Th-B calculation was read. With the conventional Th-BC year of zone H3 at 500 m, ' +
      'a difference from the file\'s results is a difference between the two calculations.')
    expect(exact.mapped.find(note => note.code === 'FAR_MASKS')).toMatchObject({ count: 1, effect: 'none' })
    // The starting state is not in a file: it is an assumption of this calculation, named apart.
    expect(exact.verdict.assumed.map(item => item.code)).toEqual(['INITIAL_STATE'])

    // Otherwise the lines which can change a result are listed, with their direction when it is known.
    const { verdict } = importRsee(syntheticRsee()).report
    expect(verdict.complete).toBe(false)
    expect(verdict.differences.map(item => item.code)).toEqual(['AUTOMATIC_PROTECTION', 'BUFFER_BAY', 'VENETIAN_SLATS'])
    expect(verdict.differences[0]).toMatchObject({ count: 1, effect: 'direction-known', direction: { heating: 'higher', cooling: 'higher' } })
    expect(verdict.message).toBe('3 things in this file are not computed as the file\'s engine computes them, so a difference from its results is expected, ' +
      'also with the conventional Th-BC year of zone H1c at 100 m.')

    // Automatic shutters: manual without settings, of unknown direction with settings which are not the file's, exact with the file's own.
    const settings = { eclimAutoLux: 15000, tophLimHighC: 25, tophLimLowC: 23 }
    const automatic = syntheticRsee({ buildings: [{ exact: true }] }).replace('<Choix_PM_GPM>3</Choix_PM_GPM>', '<Choix_PM_GPM>1</Choix_PM_GPM>')
    expect(importRsee(automatic).report.verdict.differences.map(item => item.code)).toEqual(['AUTOMATIC_PROTECTION'])
    expect(importRsee(automatic).report.verdict.message).toContain('1 thing in this file is not computed as the file\'s engine computes it')
    const supplied = importRsee(automatic, { automaticProtection: settings }).report.verdict
    expect(supplied.differences).toMatchObject([{ code: 'AUTOMATIC_SETTINGS_SUPPLIED', effect: 'direction-unknown' }])
    const held = automatic.replace('<Choix_PM_GPM>1</Choix_PM_GPM>',
      '<Choix_PM_GPM>1</Choix_PM_GPM><Eclim_Auto>30000</Eclim_Auto><Temp_Op_Limh_Auto>26</Temp_Op_Limh_Auto><Temp_Op_Limb_Auto>24</Temp_Op_Limb_Auto>')
    expect(importRsee(held).report.verdict.complete).toBe(true)
  })

  it('gives a plain declaration which the annual Th-B calculation accepts', async () => {
    const { declaration } = importRsee(syntheticRsee())
    const saved = JSON.parse(JSON.stringify(declaration))
    expect(saved).toEqual(declaration)
    const study = compileBioclimatic(saved, teachingClimate(siteOf(saved)))
    expect(study.preflight.bbio).toEqual({ status: 'ready' })
    const report = await simulate(study)
    expect(report.bbio.status).toBe('computed')
    expect(report.bbio.detail.referenceSurface.value).toBe(100)
    const { heating, cooling, lighting } = report.bbio.detail.annualEnergy
    // Annexe II §5.2.1: the points are 2 × heating + 2 × cooling + 5 × lighting, per m² of reference surface.
    expect(report.bbio.value).toBeCloseTo((2 * heating + 2 * cooling + 5 * lighting) / 1000 / 100, 6)
    expect(heating).toBeGreaterThan(0)
  })

  it('runs a year with an automatic shutter and closes it as Annexe III Figure 44 says', async () => {
    // A controller with a band between its two temperature limits, and a twilight clock.
    const xml = syntheticRsee().replaceAll('<Type_Horl>0</Type_Horl>', '<Type_Horl>1</Type_Horl>')
    const run = async (clockType, hours) => {
      const { declaration } = importRsee(xml, { automaticProtection: { eclimAutoLux: 15000, tophLimHighC: 25, tophLimLowC: 23 } })
      declaration.building.envelope.windows[1].gpmClockType = clockType
      const report = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { hours })
      expect(report.bbio.status).toBe('computed')
      return report
    }
    const closures = report => report.hours.bbio.map(row => {
      const group = row.groups[0], bay = group.bays.find(item => item.shade?.control === 'auto')
      return { occupied: group.occupied, lux: bay.illuminanceLux, rprot: bay.shade.rprot }
    })
    // The first two days of January are in the heating season. Figure 44, winter: open by day, closed
    // at night. In occupation a share Pocc × Pderog = 0.5 × 0.25 of the bay follows the manual override
    // of Figure 35 without presence detector: 80 % at night, 10 % plus 90 % × Etp / 100 000 lux by day.
    const winter = Array.from({ length: 48 }, (_, hour) => hour)
    const twilight = closures(await run(1, winter))
    expect(twilight.some(hour => hour.lux === 0 && hour.occupied) && twilight.some(hour => hour.lux > 0)).toBe(true)
    for (const { occupied, lux, rprot } of twilight) {
      const override = lux === 0 ? 0.8 : 0.1 + 0.9 * Math.min(lux, 100000) / 100000
      expect(rprot).toBeCloseTo(occupied ? 0.125 * override + 0.875 * (lux === 0 ? 1 : 0) : lux === 0 ? 1 : 0, 10)
    }
    // Without a day and night distinction (§5.9.3.2.7.1, type_horl 0) every hour is a day hour for the control. The override
    // still has its night, 80 % (Figure 35, AMB-219).
    for (const { occupied, lux, rprot } of closures(await run(0, winter))) {
      if (!occupied) expect(rprot).toBe(0)
      else if (lux === 0) expect(rprot).toBeCloseTo(0.125 * 0.8, 10)
    }
    // Summer, Figure 44: by day an empty house is 75 % closed below the low limit and fully closed
    // above the high one; at night an occupied one is 90 % and 50 % closed. Between the limits the
    // shutter keeps the column of the limit which the temperature last crossed (Figure 31), also
    // when occupancy or daylight changed in the meantime.
    const july = Array.from({ length: 31 * 24 }, (_, hour) => 181 * 24 + hour)
    const rows = (await run(1, july)).hours.bbio
    const kept = { high: 0, low: 0 }
    let branch
    for (const [i, row] of rows.entries()) {
      if (i === 0) continue
      const previousC = rows[i - 1].groups[0].end.operativeC
      const inside = previousC >= 23 && previousC <= 25
      if (!inside) branch = previousC > 25 ? 'high' : 'low'
      if (!branch) continue
      const group = row.groups[0], bay = group.bays.find(item => item.shade?.control === 'auto')
      if (!group.occupied && bay.illuminanceLux > 0) expect(bay.shade.rprot).toBe(branch === 'high' ? 1 : 0.75)
      else if (group.occupied && bay.illuminanceLux === 0) expect(bay.shade.rprot).toBeCloseTo(0.125 * 0.8 + 0.875 * (branch === 'high' ? 0.5 : 0.9), 10)
      else continue
      if (inside) kept[branch]++
    }
    expect(kept.high).toBeGreaterThan(20)
    expect(kept.low).toBeGreaterThan(20)
  })
})
