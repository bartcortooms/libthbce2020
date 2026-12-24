import { describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, compileShape, declaration, declareShape, exampleDrawing, exampleHouse, simulate, siteOf, teachingClimate, tryCompile
} from '../dist/index.js'
import { calculateRevealNearMaskFactors } from '../dist/method/core/solar/reveal-near-mask.js'

const context = 'test', none = { kind: 'none' }, radians = Math.PI / 180
const factors = (nearMask, relativeSolarAzimuth, solarHeight) =>
  calculateRevealNearMaskFactors({ nearMask, inclination: 90, relativeSolarAzimuth, solarHeight, context })
/** A wing on the right, `clearance` from the window, measured from the outer face of the wall. */
const beside = (depth, clearance, reveal, width = 1.4) => ({ kind: 'equivalent-contour-inclusive', physicalInstallation: 'lateral-only',
  left: none, right: { kind: 'vertical-right', depth, clearance, width }, head: none, ...(reveal ? { reveal } : {}) })

describe('the reveal of a window with near masks', () => {
  it('takes the wider of two shadows on each edge', () => {
    const mask = beside(4, 1, { depth: 0.2, width: 1.4, height: 1.2 })
    // The sun 30° to the right and 40° high. The wing reaches (4 + 0.2) tan 30° − 1 = 1.42 m, over the whole window.
    expect(factors(mask, -30 * radians, 40 * radians).direct).toBe(0)
    // 15° to the right: 4.2 tan 15° − 1 = 0.125 m of the wing against 0.2 tan 15° = 0.054 m of the reveal.
    const height = 0.2 * Math.tan(40 * radians) / Math.cos(15 * radians)
    expect(factors(mask, -15 * radians, 40 * radians).direct)
      .toBeCloseTo((1 - (4.2 * Math.tan(15 * radians) - 1) / 1.4) * (1 - height / 1.2), 12)
    // 10° to the right the wing misses the window and only the reveal is left. To the left there is only the reveal.
    for (const side of [-1, 1]) {
      const top = 0.2 * Math.tan(40 * radians) / Math.cos(10 * radians)
      expect(factors(mask, side * 10 * radians, 40 * radians).direct)
        .toBeCloseTo((1 - 0.2 * Math.tan(10 * radians) / 1.4) * (1 - top / 1.2), 12)
    }
    // Eq. 21 from the middle of the window: 0.6 m up to the lintel, 0.2 m behind the wall.
    expect(factors(mask, 0, 0).diffuse).toBeCloseTo(Math.atan(3) / (Math.PI / 2), 12)
  })

  it('keeps the factors of a declaration without a reveal', () => {
    const { direct, diffuse } = factors(beside(4, 1), -15 * radians, 40 * radians)
    expect(direct).toBeCloseTo(1 - (4 * Math.tan(15 * radians) - 1) / 1.4, 12)
    expect(diffuse).toBe(1)
  })

  /**
   * The same reveal by its masks and by Fbati. For a window in a plain wall the text prints yearly factors (Annexe IV,
   * Tables 29 and 30). Here the hourly masks are weighted with a clear sky at 47° north. The two are different averages:
   * the tables are rounded to 0.05 and rest on other weather. They stay within 0.09 for the south, east and west and for the sky.
   *
   * Direct sun from the north is left out: at Ks = 4 the masks keep about 0.36 of it and Table 29 says 0.20. The masks are
   * right for each position of the sun (the test below traces the rays). The average is what differs: a north wall only gets
   * grazing sun, some 76° from the side on average, and the mean goes from 0.10 to 0.55 with the hours and the clarity
   * of the sky that are counted. The text does not say how its tables were averaged, so the exact cause is not known.
   */
  it.each([
    [1.5, 0.65, 0.25, 0.5, 0.55], [4, 0.9, 0.7, 0.75, 0.8], [7, 0.95, 0.85, 0.9, 0.9], [10, 0.95, 0.9, 0.9, 0.9]
  ])('agrees with Fbati of a plain wall at Ks = %s', (ks, winter, summer, east, sky) => {
    const side = 1.4, depth = side / 2 / ks
    // A wing 50 m away shades nothing.
    const mask = beside(1e-9, 50, { depth, width: side, height: side }, side), latitude = 47 * radians
    const yearly = (azimuth, from, to) => {
      let kept = 0, all = 0
      for (let day = from; day <= to; day++) {
        const declination = 23.45 * radians * Math.sin(2 * Math.PI * (284 + day) / 365)
        for (let hour = -12; hour < 12; hour += 0.5) {
          const angle = hour * 15 * radians
          const sine = Math.sin(latitude) * Math.sin(declination) + Math.cos(latitude) * Math.cos(declination) * Math.cos(angle)
          if (sine <= 0.03) continue
          const sun = Math.atan2(Math.cos(declination) * Math.sin(angle),
            Math.sin(latitude) * Math.cos(declination) * Math.cos(angle) - Math.cos(latitude) * Math.sin(declination))
          const on = Math.exp(-0.35 / sine) * Math.sqrt(1 - sine * sine) * Math.cos(sun - azimuth)
          if (on <= 0) continue
          all += on
          kept += on * factors(mask, sun - azimuth, Math.asin(sine)).direct
        }
      }
      return kept / all
    }
    const pairs = [[yearly(0, 274, 485), winter], [yearly(0, 152, 273), summer], [yearly(Math.PI / 2, 1, 365), east], [factors(mask, 0, 0.5).diffuse, sky]]
    for (const [masks, fbati] of pairs) expect(Math.abs(masks - fbati)).toBeLessThan(0.09)
  })

  it.each([[55, 5], [65, 15], [76, 10], [80, 25]])('agrees with traced rays for grazing sun, %s° from the side and %s° high', (aside, high) => {
    const side = 1.4, depth = 0.175, n = 400
    const across = depth * Math.tan(aside * radians), down = depth * Math.tan(high * radians) / Math.cos(aside * radians)
    // From each point of the glazing towards the sun: does the ray leave through the opening in the face of the wall?
    let lit = 0
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if ((i + 0.5) / n * side + across < side && (j + 0.5) / n * side + down < side) lit++
    }
    const mask = beside(1e-9, 50, { depth, width: side, height: side }, side)
    expect(Math.abs(factors(mask, aside * radians, high * radians).direct - lit / n ** 2)).toBeLessThan(0.005)
  })

  it('refuses a separate reveal beside factors that have it in them', () => {
    const house = exampleHouse('electric'), type = house.envelope.windowTypes.clear
    type.revealNearMask = { kind: 'contiguous-reveal', depth: 0.2, width: 1.2, height: 1.2 }
    const integration = { kind: 'transparent', integrationFamily: 'contour-only', width: 1.2, height: 1.2, opaqueWallThickness: 0.35,
      framePosition: 'other', diffusion: { kind: 'non-diffusing' } }
    for (const bareLight of [type.bareLight, { kind: 'product-tlw', tlw: 0.7, integration }]) {
      type.bareLight = bareLight
      expect(tryCompile(house, teachingClimate(siteOf(house)))).toMatchObject({ status: 'invalid', issues: [{ path: 'building.envelope.windows[0].revealNearMask' }] })
    }
  })
})

const integration = { kind: 'transparent', integrationFamily: 'destination-handled-lateral-or-overhang', width: 1.2, height: 1.2, opaqueWallThickness: 0.35,
  framePosition: 'other', diffusion: { kind: 'non-diffusing' } }
const uncounted = report => report.assumptions.filter(({ source }) => source === 'AMB-095')

describe('the routes that make near masks', () => {
  function drawn(depth) {
    const drawing = exampleDrawing(), { house, envelope } = drawing
    house.bays.push({ id: 'wing', faceId: 'return-east', typeId: 'corner', startM: 1, sillM: 0.5, widthM: 1.2, heightM: 1.2 })
    envelope.windowTypes.corner = { ...envelope.windowTypes.clear, bareLight: { kind: 'product-tlw', tlw: 0.7, integration },
      solarMounting: { glazingPosition: 'OTHER', glazingToExteriorPlaneM: depth } }
    return compile(drawing, teachingClimate(siteOf(drawing)))
  }

  it('puts the glazing of a drawn window behind the face of its wall', async () => {
    const window = study => declaration(study).building.envelope.windows.at(-1).revealNearMask
    expect(window(drawn(0.2))).toMatchObject({ reveal: { depth: 0.2, width: 1.2, height: 1.2 }, left: { clearance: 1 } })
    expect(window(drawn(0.2)).left.depth).toBeCloseTo(4, 9)
    expect(window(drawn(0))).not.toHaveProperty('reveal')
    const [deep, flush] = [await simulate(drawn(0.2)), await simulate(drawn(0))]
    expect(deep.dh.value).toBeLessThan(flush.dh.value)
    expect(deep.cep.value).toBeGreaterThan(0)
    expect(uncounted(deep)).toEqual([])
    expect(uncounted(flush)).toEqual([expect.objectContaining({ inputPath: 'building.envelope.windows[4].revealNearMask' })])
  })

  it('does the same for a described shape, and keeps an older declaration without a reveal', async () => {
    const house = exampleHouse('electric'), { envelope } = house, { clear } = envelope.windowTypes
    const junction = { psiValue: 0.1, sfC: 0, sfE: 0, source: 'test' }
    const outline = [[0, 0], [12.7, 0], [12.7, 4.7], [8.7, 4.7], [8.7, 8.7], [0, 8.7]].map(([xM, yM]) => ({ xM, yM }))
    const described = { ...Object.fromEntries(Object.entries(house).filter(([key]) => !['geometry', 'envelope', 'limits'].includes(key))),
      shape: { outline, rotationClockwiseDegrees: 0, wallThicknessM: 0.35, source: 'test', roof: { kind: 'FLAT' },
        sides: ['s', 'e', 'in-n', 'in-e', 'n', 'w'].map(id => ({ id, beyond: 'OUTSIDE' })),
        levels: [{ heightM: 2.5, habitableM2: 76, mainRooms: 4, openings: [{ id: 'wing', sideId: 'in-e', typeId: 'corner', startM: 1, sillM: 0.5, widthM: 1.2, heightM: 1.2 }] }] },
      envelope: { wall: envelope.wall, roof: envelope.roof, slab: envelope.slab,
        windowTypes: { corner: { ...clear, besideCorner: { tlw: 0.7, glazingPosition: 'OTHER', glazingToExteriorPlaneM: 0.2 } } },
        junctions: { wallRoof: junction, wallFloor: junction, outsideCorner: junction, insideCorner: junction } } }
    const climate = teachingClimate(siteOf(house)), target = declareShape(described, climate)
    expect(target.building.envelope.windows[0].revealNearMask.reveal).toEqual({ depth: 0.2, width: 1.2, height: 1.2 })
    const now = await simulate(compileShape(described, climate), { indicators: ['bbio'] })
    expect(uncounted(now)).toEqual([])
    delete target.building.envelope.windows[0].revealNearMask.reveal
    const old = await simulate(compileDeclaration(target, climate), { indicators: ['bbio'] })
    expect(uncounted(old)).toHaveLength(1)
    expect(old.bbio.value).not.toBe(now.bbio.value)
  })

  it('takes the reveal of a window under an overhang when it is declared', async () => {
    const house = exampleHouse('electric'), { envelope } = house, { clear } = envelope.windowTypes
    envelope.windowTypes.under = { ...clear, bareLight: { kind: 'product-tlw', tlw: 0.7, integration } }
    envelope.windows[0].typeId = 'under'
    const bay = { windowIndex: 0, headDepthM: 0.8, headClearanceM: 0.3, cheeks: 'NONE', swBasis: 'AVEC_SURPLOMBS' }
    const under = more => {
      envelope.externalShading = { kind: 'EQUIVALENT_HEAD_MASKS', source: 'test', bays: [{ ...bay, ...more }] }
      return house
    }
    const climate = teachingClimate(siteOf(house))
    const plain = compile(under({}), climate), deep = compile(under({ revealDepthM: 0.2 }), climate)
    expect(declaration(plain).building.envelope.windows[0].revealNearMask).not.toHaveProperty('reveal')
    expect(declaration(deep).building.envelope.windows[0].revealNearMask).toMatchObject({ head: { depth: 0.8 }, reveal: { depth: 0.2, width: 1.2, height: 1.2 } })
    const [a, b] = [await simulate(plain), await simulate(deep)]
    expect(b.dh.value).toBeLessThan(a.dh.value)
    expect(b.cep.value).toBeGreaterThan(0)
    expect([uncounted(a).length, uncounted(b).length]).toEqual([1, 0])
    expect(tryCompile(under({ revealDepthM: 0 }), climate)).toMatchObject({ status: 'invalid', issues: [{ path: 'envelope.externalShading.bays[0].revealDepthM' }] })
  })
})
