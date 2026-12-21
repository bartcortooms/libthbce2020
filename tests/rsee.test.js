import { describe, expect, it } from 'vitest'
import { compileBioclimatic, importRsee, inspectRsee, rseeResults, RseeImportError, simulate, siteOf, teachingClimate } from 'libthbce2020'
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
  it('lists the buildings and says which are single-family houses', () => {
    const inventory = inspectRsee(syntheticRsee({ buildings: [{}, { usage: 2, dwellings: 8 }, { dwellings: 3 }, { zones: 2 }] }))
    expect(inventory).toMatchObject({ engineVersion: '2025.E1.0.0', department: '69', hasResults: true })
    expect(inventory.buildings.map(item => item.importable)).toEqual([true, false, false, false])
    expect(inventory.buildings.map(item => item.refusal?.code)).toEqual([undefined, 'NOT_A_HOUSE', 'SEVERAL_DWELLINGS', 'SEVERAL_ZONES'])
    expect(inventory.buildings[0]).toMatchObject({ position: 0, usages: [1], zones: 1, groups: 1, dwellings: 1, shabM2: 100 })
  })

  it('refuses what it cannot carry as one house, without guessing', () => {
    expect(refusal('<html><body>not a study</body></html>')).toBe('NOT_A_STUDY')
    expect(refusal(syntheticRsee({ version: '8.1.0.0' }))).toBe('UNSUPPORTED_VERSION')
    expect(refusal(syntheticRsee({ buildings: [{ usage: 2, dwellings: 8 }] }))).toBe('NOT_A_HOUSE')
    expect(refusal(syntheticRsee({ buildings: [{}, {}] }))).toBe('CHOOSE_A_BUILDING')
    expect(refusal(syntheticRsee({ buildings: [{}, { dwellings: 2 }] }), { building: 1 })).toBe('SEVERAL_DWELLINGS')
    expect(refusal(syntheticRsee({ buildings: [{}] }), { building: 3 })).toBe('CHOOSE_A_BUILDING')
    expect(refusal(syntheticRsee({ altitude: 350 }))).toBe('UNSUPPORTED_ELEMENT')
    expect(refusal(syntheticRsee({ department: 974 }))).toBe('UNSUPPORTED_ELEMENT')
    expect(refusal(syntheticRsee().replace('<Uk>0.15</Uk>', '<Uk>n/a</Uk>'))).toBe('INVALID_FILE')
    expect(refusal(syntheticRsee().replace('</Simu>', '</Simulation>'))).toBe('INVALID_FILE')
    expect(importRsee(syntheticRsee({ buildings: [{ usage: 2 }, {}] }), { building: 1 }).report.building).toEqual({ position: 1, of: 2 })
  })

  it('reads the second export dialect: byte-order mark, stylesheet instruction, CRLF and indentation', () => {
    const plain = importRsee(syntheticRsee()), dialect = importRsee(syntheticRsee({ dialect: true }))
    expect(dialect).toEqual(plain)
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
      openingStackHeight: { kind: 'OFFICIAL_INPUT_FILE', enteredHttf: 1.5 } })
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

    expect(codes(report.mapped)).toMatchObject({ OPAQUE: 7, BUFFER_SURFACES: 1, BAYS: 5, PROTECTIONS: 3, NEAR_MASKS: 3, BRIDGES: 3 })
    expect(codes(report.approximated)).toEqual({ ALTITUDE_CLASS: true, FAR_MASKS: 1, AUTOMATIC_PROTECTION: 1, BUFFER_BAY: 1 })
    expect(codes(report.dropped)).toMatchObject({ VENETIAN_BLIND: 1, EQUIPMENT: true, BBIO_CEILING: true, IDENTITY: true })
    expect(codes(report.defaults)).toEqual({ COORDINATES: true, INITIAL_STATE: true })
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

    for (const wrong of [{ ...settings, eclimAutoLux: -1 }, { ...settings, tophLimHighC: 22 }, { ...settings, tophLimLowC: undefined }, { ...settings, vventlimAutoMs: -2 }]) {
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

  it('never copies a name, a description or a party of the file', () => {
    const xml = syntheticRsee()
    expect(xml.match(/MARKER/g).length).toBeGreaterThan(20)
    expect(JSON.stringify(importRsee(xml))).not.toContain('MARKER')
    expect(JSON.stringify(inspectRsee(xml))).not.toContain('MARKER')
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
    // Without a day and night distinction (§5.9.3.2.7.1, type_horl 0) every hour is a day hour.
    for (const { occupied, lux, rprot } of closures(await run(0, winter))) {
      if (!occupied) expect(rprot).toBe(0)
      else if (lux === 0) expect(rprot).toBeCloseTo(0.125 * 0.1, 10)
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
