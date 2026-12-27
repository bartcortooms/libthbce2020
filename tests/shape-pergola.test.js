// Shades that let part of the sun through, on a described house: pergolas and fixed slats (AMB-150 to AMB-154). The house is the
// invented one of examples/combined-house.json: two storeys, electric heaters, a garage on the east side.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { compileDeclaration, compileShape, declareShape, HouseInputError, measureShape, simulate, siteOf, teachingClimate } from '../dist/index.js'

const text = readFileSync(new URL('../examples/combined-house.json', import.meta.url), 'utf8')
const find = ({ shape }, id) => shape.levels.flatMap(({ openings }) => openings).find(opening => opening.id === id)
/** The house without its pergola, facing due south, with the windows named here in the type for a shade. */
const house = (...edits) => {
  const copy = JSON.parse(text), { shape } = copy
  delete shape.pergolas
  shape.rotationClockwiseDegrees = 0
  delete find(copy, 'living').overhang
  Object.assign(find(copy, 'study'), { typeId: 'under-overhang' })
  for (const edit of edits) edit(copy)
  return copy
}
const climate = teachingClimate(siteOf(house()))
const sheet = { kind: 'SHEET', solarTransmission: 0.2, lightTransmission: 0.2, openness: 0, source: 'Invented test of a cloth' }
const pergola = patch => ({ id: 'terrace', sideId: 'south', level: 0, startM: 0.5, widthM: 4, depthM: 3, heightM: 2.4, cover: sheet, ...patch })
const with_ = (...pergolas) => target => { target.shape.pergolas = pergolas }
const windowOf = (declared, id) => {
  const { windows } = declared.building.envelope, i = windows.findIndex(({ name }) => name === id)
  return { ...windows[i], notes: declared.assumptions.filter(({ inputPath, basis }) => basis === 'CALLER_ASSUMPTION' && inputPath.startsWith('building.envelope.windows[' + i + ']')).map(({ description }) => description) }
}
const refusal = target => {
  try { compileShape(target, climate) } catch (error) {
    expect(error).toBeInstanceOf(HouseInputError)
    return error.issues[0].path + ': ' + error.issues[0].message
  }
  return 'accepted'
}

// A window of 2.1 × 2.1 m to the south, its glass 0.15 m deep in a wall of 0.35 m, under a cover as deep as the window is high.
// Ks = 2.1 × 2.1 / (0.15 × 4.2) = 7 and K = 1.05 / 0.35 = 3, a third of the way from 2 to 5. The house is not cooled, so C is C-ch.
const square = target => {
  Object.assign(find(target, 'living'), { widthM: 2.1, heightM: 2.1 })
  target.envelope.windowTypes['under-overhang'].underOverhang = { tlw: 0.65, glazingToExteriorPlaneM: 0.15 }
}
const byHand = {
  // Table 28: 0.55 of the sun is direct. Table 32: 0.55. Table 33: 0.90.
  c: 0.55 * 0.55 + 0.45 * 0.9,
  // Table 28: 0.40. Table 32: 0.10. Table 33: 0.90.
  e: 0.4 * 0.1 + 0.6 * 0.9,
  // Table 43: 0.50. Table 46: 0.40 at K 2 and 0.50 at K 5. Table 47: 0.50 and 0.65.
  light: 0.5 * (0.4 + 0.1 / 3) + 0.5 * (0.5 + 0.15 / 3)
}

describe('a pergola above a window', () => {
  const under = house(square, with_(pergola({ depthM: 2.1 })))

  it('gives the factors worked out by hand from the tables', () => {
    const declared = declareShape(under, climate), { assembledSolarFactors: { c, e }, bareLight, revealNearMask, notes } = windowOf(declared, 'living')
    const product = under.envelope.windowTypes['under-overhang'].assembledSolarFactors
    for (const part of ['sw1', 'sw2', 'sw3']) {
      expect(c[part]).toBeCloseTo(product.c[part] * byHand.c, 12)
      expect(e[part]).toBeCloseTo(product.e[part] * byHand.e, 12)
    }
    expect(bareLight.tliSp).toBeCloseTo(0.65 * byHand.light, 12)
    expect(bareLight.tlidSp).toBe(0)
    expect(revealNearMask).toEqual({ kind: 'none' })
    expect(notes[0]).toContain('times ' + Number(byHand.c.toFixed(4)))
  })

  it('is the house whose factors are written by hand', async () => {
    const plain = house(square), { clear } = plain.envelope.windowTypes
    const times = ({ sw1, sw2, sw3 }, by) => ({ sw1: sw1 * by, sw2: sw2 * by, sw3: sw3 * by })
    const { assembledSolarFactors: { c, e } } = plain.envelope.windowTypes['under-overhang']
    plain.envelope.windowTypes.hand = { ...clear, assembledSolarFactors: { c: times(c, byHand.c), e: times(e, byHand.e) },
      bareLight: { kind: 'declared-integrated', tliSp: 0.65 * byHand.light, tlidSp: 0 } }
    find(plain, 'living').typeId = 'hand'
    const [described, written] = [await simulate(compileShape(under, climate)), await simulate(compileShape(plain, climate))]
    for (const key of ['bbio', 'dh', 'cep']) expect(described[key].value / written[key].value, key).toBeCloseTo(1, 9)
    const open = house(square, target => { find(target, 'living').typeId = 'clear' })
    const without = await simulate(compileShape(open, climate), { indicators: ['bbio', 'dh'] })
    expect(described.dh.value).toBeLessThan(without.dh.value)
    // The report says what the method does not see, for this window alone.
    const said = described.assumptions.filter(({ source }) => source === 'AMB-151')
    expect(said.length).toBeGreaterThan(1)
    expect(new Set(said.map(({ inputPath }) => inputPath)).size).toBe(1)
    expect(described.assumptionWarnings).toEqual([])
  }, 240000)

  it('counts C-clim in cooled rooms', () => {
    const declared = declareShape(under, climate)
    expect(declared.building.zones[0].isCooled).toBe(false)
    expect(windowOf(declared, 'living').assembledSolarFactors.c.sw1).toBeCloseTo(0.5 * 0.7075, 12)
  })

  it('is not there at a depth of 0, and changes nothing where it covers no window', () => {
    const none = declareShape(house(), climate)
    expect(declareShape(house(with_(pergola({ depthM: 0 }))), climate)).toEqual(none)
    expect(measureShape(house(with_(pergola({ depthM: 0 }))).shape)).toEqual(measureShape(house().shape))
    expect(declareShape(house(with_(pergola({ sideId: 'north', startM: 0.5, widthM: 2 }))), climate)).toEqual(none)
  })

  it('is an overhang with a solid cover', () => {
    const solid = declareShape(house(with_(pergola({ depthM: 1, heightM: 2.5, cover: { kind: 'SOLID' } }))), climate)
    const overhang = declareShape(house(target => { find(target, 'living').overhang = { depthM: 1, aboveM: 0.3 } }), climate)
    const depth = ({ building }) => building.envelope.windows[0].revealNearMask.head
    expect(depth(solid).clearance).toBeCloseTo(0.3, 12)
    depth(solid).clearance = depth(overhang).clearance = 0.3
    expect(solid).toEqual(overhang)
  })

  it('says where it stands and which windows it covers', () => {
    const [terrace, balcony] = measureShape(house(with_(pergola({}), pergola({ id: 'balcony', level: 1, startM: 6.5, widthM: 3, depthM: 1.5 }))).shape).pergolas
    expect(terrace).toEqual({ id: 'terrace', heightM: 2.4, windowIds: ['living'],
      corners: [{ xM: 0.5, yM: 0 }, { xM: 0.5, yM: -3 }, { xM: 4.5, yM: -3 }, { xM: 4.5, yM: 0 }] })
    expect(balcony).toMatchObject({ windowIds: ['bedroom-2'] })
    expect(balcony.heightM).toBeCloseTo(2.5 + 0.3 + 2.4, 12)
  })

  it('stands beside another one on the same side, each with its own windows', () => {
    const study = compileShape(house(with_(pergola({}), pergola({ id: 'study-side', startM: 6.5, widthM: 3, depthM: 1, cover: { ...sheet, kind: 'SLATS' } }))), climate)
    for (const [mode, { status, issues }] of Object.entries(study.preflight)) expect(status, mode + JSON.stringify(issues)).toBe('ready')
    const declared = declareShape(house(with_(pergola({}), pergola({ id: 'study-side', startM: 6.5, widthM: 3, depthM: 1 }))), climate)
    const [living, room, above] = ['living', 'study', 'bedroom-2'].map(id => windowOf(declared, id))
    for (const [window, id] of [[living, 'terrace'], [room, 'study-side']]) {
      expect(window.assembledSolarFactors.e.sw1).toBeLessThan(0.5)
      expect(window.notes[0]).toContain('With pergola ' + id)
    }
    expect(above.notes).toEqual([])
  })

  it('says only what holds for this window', () => {
    const said = (id, patch) => windowOf(declareShape(house(with_(pergola(patch))), climate), id).notes.join(' ')
    const exact = said('living', { heightM: 2.2, depthM: 2 })
    expect(exact).toContain('width')
    for (const words of ['between the window and the cover', 'counts as 0.2', 'counts as 2.10 m', 'slats', 'plants']) expect(exact).not.toContain(words)
    expect(said('living', { heightM: 2.4 })).toContain('0.20 m between the window and the cover')
    expect(said('living', { depthM: 3 })).toContain('counts as 2.10 m')
    expect(said('living', { cover: { ...sheet, solarTransmission: 0.5 } })).toContain('lets 0.5 of the sun')
    expect(said('living', { cover: { ...sheet, kind: 'SLATS' } })).toContain('slats overhead')
  })

  it('takes what the plants count as from the caller', () => {
    const plants = more => pergola({ cover: { kind: 'PLANTS', ...more } })
    const leaves = Object.fromEntries(Object.entries(sheet).filter(([key]) => key !== 'kind'))
    const always = declareShape(house(with_(plants({ counts: 'ALWAYS_IN_LEAF', ...leaves }))), climate)
    expect(windowOf(always, 'living').notes.join(' ')).toContain('every month')
    expect(windowOf(always, 'living').assembledSolarFactors).toEqual(windowOf(declareShape(house(with_(pergola({}))), climate), 'living').assembledSolarFactors)
    const never = declareShape(house(with_(plants({ counts: 'NOT_AT_ALL' }))), climate), none = declareShape(house(), climate)
    expect(windowOf(never, 'living').notes).toEqual([expect.stringContaining('no shade at all')])
    expect(never.building).toEqual(none.building)
    expect(refusal(house(with_(plants(leaves))))).toMatch(/cover\.counts: Say how the plants count/)
  })

  it('shades a closed shutter too', () => {
    const shutter = { pmType: 'volet', uValueWithPM: 1, pmAirPassageClass: 4, gpmControl: 'manual', pmMotorized: false,
      protectedAssembledSolarFactors: { c: { sw1: 0.02, sw2: 0.03, sw3: 0 }, e: { sw1: 0.02, sw2: 0.03, sw3: 0 } }, protectedLightTransmission: { global: 0.01, diffuse: 0.005 } }
    const target = house(square, with_(pergola({ depthM: 2.1 })))
    for (const type of Object.values(target.envelope.windowTypes)) {
      // One of them has a Venetian blind.
      for (const key of ['manualVenetianOptics', 'manualVenetianOpticsThC', 'manualVenetianOpticsThD', 'pmStoreIsExterior']) delete type[key]
      Object.assign(type, shutter)
    }
    const { protectedAssembledSolarFactors: { c, e }, protectedLightTransmission } = windowOf(declareShape(target, climate), 'living')
    expect(c.sw2).toBeCloseTo(0.03 * byHand.c, 12)
    expect(e.sw1).toBeCloseTo(0.02 * byHand.e, 12)
    expect(protectedLightTransmission.global).toBeCloseTo(0.01 * byHand.light, 12)
  })
})

describe('a pergola with another shade', () => {
  const fins = { left: { depthM: 0.5, besideM: 0.1 } }, overhang = { depthM: 0.8, aboveM: 0.3 }

  it('leaves fins and an overhang where they are, from the face of the wall', async () => {
    const target = house(with_(pergola({ heightM: 2.2 })), copy => { Object.assign(find(copy, 'living'), { fins, overhang }) })
    const window = windowOf(declareShape(target, climate), 'living'), alone = windowOf(declareShape(house(with_(pergola({ heightM: 2.2 }))), climate), 'living')
    expect(window.assembledSolarFactors).toEqual(alone.assembledSolarFactors)
    expect(window.bareLight).toEqual(alone.bareLight)
    expect(window.revealNearMask).toMatchObject({ physicalInstallation: 'lateral-and-overhang', fixedShade: 'IN_FACTORS', left: { depth: 0.5 }, right: { kind: 'none' }, head: { depth: 0.8 } })
    expect(window.revealNearMask.reveal).toBeUndefined()
    const report = await simulate(compileShape(target, climate)), open = await simulate(compileShape(house(with_(pergola({ heightM: 2.2 }))), climate))
    expect(report.dh.value).toBeLessThan(open.dh.value)
    expect(report.cep.value).toBeGreaterThan(0)
    // The reveal is in the factors, so the report does not say that it is missing.
    const at = 'building.envelope.windows[0].revealNearMask'
    expect(report.assumptions.filter(({ source, inputPath }) => source === 'AMB-095' && inputPath === at)).toEqual([])
  }, 240000)

  it('checks how the factors of such a window were made', async () => {
    const declared = declareShape(house(with_(pergola({})), copy => { find(copy, 'living').fins = fins }), climate)
    const cep = async edit => {
      const copy = JSON.parse(JSON.stringify(declared))
      edit(copy, copy.building.envelope.windows[0].revealNearMask, copy.cep.thermalInputRoute.equivalentMaskBays[0])
      try { return JSON.stringify((await simulate(compileDeclaration(copy, climate), { indicators: ['cep'] })).cep) } catch (error) { return error.message }
    }
    expect(declared.cep.thermalInputRoute.equivalentMaskBays[0].solarFactorBasis).toBe('FIXED_SHADE_IN_FACTORS_FRIV_1')
    expect(await cep((copy, mask, entry) => { entry.solarFactorBasis = 'AVEC_SURPLOMBS_FBATI_FRIV_1' })).toContain('have its fixed shade in them')
    expect(await cep((copy, mask, entry) => { entry.protectedFactorBasis = 'FIXED_SHADE_IN_FACTORS_FRIV_1' })).toContain('With a shutter, and only then')
    expect(await cep((copy, mask) => { mask.reveal = { depth: 0.2, width: 3, height: 2.1 } })).toContain('have the reveal in them too')
    expect(await cep((copy, mask) => { delete mask.fixedShade })).toContain('destination-handled product-TL')
  }, 240000)

  it('is refused with a reason where the rules say nothing', () => {
    const slats = copy => { find(copy, 'living').fixedSlats = { kind: 'TYPICAL' } }
    const sunspace = copy => {
      const source = 'test', glass = { uValue: 2.4, solarFactor: 0.6, lightFactor: 0.65, openShare: 0 }
      copy.shape.sunspace = { sideId: 'south', startM: 0.6, widthM: 4, depthM: 2.5, heightM: 2.4, roofPitchDegrees: 8 }
      copy.envelope.sunspace = { walls: glass, roof: glass, floor: { uValue: 0.5, source }, source }
      copy.envelope.junctions.sunspaceEdge = { psiValue: 0.1, sfC: 0, sfE: 0, source }
    }
    const cases = [
      [[with_(pergola({ widthM: 2 }))], 'only partly under pergola terrace'],
      [[with_(pergola({ heightM: 2 }))], 'reaches above the cover'],
      [[with_(pergola({}), pergola({ id: 'second' }))], 'under terrace and second'],
      [[with_(pergola({}), pergola({ startM: 6 }))], 'its own id'],
      [[with_(pergola({})), slats], 'do not say how the two count together'],
      [[with_(pergola({})), sunspace], 'stands over the sunspace'],
      [[sunspace, slats], 'behind the sunspace'],
      [[with_(pergola({ cover: { kind: 'SOLID' } })), copy => { find(copy, 'living').overhang = overhang }], 'leave out one of them'],
      [[with_(pergola({ cover: { kind: 'AWNING' } }))], 'rolls out'],
      [[with_(pergola({ cover: { ...sheet, openness: 0.3 } }))], 'no larger than either'],
      [[with_(pergola({ cover: { ...sheet, solarTransmission: 1.2 } }))], 'from 0 to 1'],
      [[with_(pergola({ cover: { ...sheet, source: '' } }))], 'come from'],
      [[with_(pergola({ level: 2 }))], 'Name a level'],
      [[with_(pergola({ sideId: 'up' }))], 'Name a side'],
      [[with_(pergola({ slope: 5 }))], 'Unexpected declaration field'],
      [[with_(pergola({})), copy => { find(copy, 'living').typeId = 'clear' }], 'underOverhang: Declare the light'],
      [[with_(pergola({})), copy => { copy.envelope.windowTypes['under-overhang'].pmType = 'store_venitien' }], 'venetian blind']
    ]
    for (const [edits, words] of cases) expect(refusal(house(...edits)), words).toContain(words)
  })
})

describe('fixed slats before a window', () => {
  const slatted = (slats, ...more) => house(square, copy => { find(copy, 'living').fixedSlats = slats }, ...more)
  const own = { kind: 'CALCULATED', widthM: 0.1, thicknessM: 0.005, source: 'Invented calculation by XP P50-777',
    solar: { direct: [0.7, 0.6, 0.45, 0.3, 0.1, 0.05], sky: 0.4, ground: 0.8 }, light: { direct: [0.7, 0.6, 0.45, 0.3, 0.1, 0.05], sky: 0.4, ground: 0.8 } }

  it('take the printed results for the slats of the rules', () => {
    const declared = declareShape(slatted({ kind: 'TYPICAL' }), climate), { assembledSolarFactors: { c, e }, bareLight, notes } = windowOf(declared, 'living')
    // Table 38 at Ks 7, south: 0.35 for C-ch, 0.05 for E, 0.45 for the sky. Table 28: 0.55 and 0.40 direct.
    expect(c.sw1).toBeCloseTo(0.5 * (0.55 * 0.35 + 0.45 * 0.45), 12)
    expect(e.sw1).toBeCloseTo(0.5 * (0.4 * 0.05 + 0.6 * 0.45), 12)
    // Table 51 at K 3: 0.15 to 0.20 gives 0.1667, rounded to 0.15. The sky: 0.35 to 0.40 gives 0.3667, rounded to 0.35.
    expect(bareLight.tliSp).toBeCloseTo(0.65 * (0.5 * 0.15 + 0.5 * 0.35), 12)
    expect(notes.join(' ')).toContain('results that the rules print')
    const study = compileShape(slatted({ kind: 'TYPICAL' }), climate)
    for (const { status } of Object.values(study.preflight)) expect(status).toBe('ready')
  })

  it('average others over the year of Tours, wherever the house stands', () => {
    expect(refusal(slatted(own))).toContain('need the option slatsYear')
    const tours = teachingClimate({ zone: 'H2b', altitude: 100, latitude: 47.4, longitude: 0.7, timeZone: 1 })
    const { assembledSolarFactors: { c, e }, notes } = windowOf(declareShape(slatted(own), climate, { slatsYear: tours }), 'living')
    // More than nothing and less than the slats let through at best, with the reveal: rounded to 0.05 before the shares are mixed.
    const steps = ({ sw1 }, share) => [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6].some(direct =>
      Math.abs(sw1 / 0.5 - (share * direct + (1 - share) * 0.5)) < 1e-9)
    // Sky and ground at Ks 7 (Tables 30 and 36). C: 0.90 × (0.30 × 0.4 + 0.15 × 0.8) / 0.45 = 0.48. E: 0.90 × (0.40 × 0.4 + 0.20 × 0.8) / 0.60 = 0.48. Both give 0.50.
    expect(steps(c, 0.55)).toBe(true)
    expect(steps(e, 0.4)).toBe(true)
    // The high sun of summer passes less than that of winter.
    expect(e.sw1).toBeLessThan(c.sw1)
    expect(notes.join(' ')).toContain('synthetic year given for Tours')
    expect(() => compileShape(slatted(own), climate, { slatsYear: teachingClimate({ zone: 'H3', altitude: 0, latitude: 43, longitude: 5, timeZone: 1 }) })).toThrow('zone H2b')
  })

  it('are refused when the rules do not cover them', () => {
    expect(refusal(slatted({ ...own, thicknessM: 0.02 }))).toContain('thinner than a tenth')
    expect(refusal(slatted({ kind: 'MOVING' }))).toContain('Choose TYPICAL or CALCULATED')
    expect(refusal(slatted({ ...own, solar: { ...own.solar, direct: [0.5] } }))).toContain('six direct shares')
  })
})
