// What a wall takes from the sun and the light of a window. A catalogue gives a window by itself. In a house it stands back
// in the thickness of the wall, and its frame of wall shades it. Annexe IV has yearly factors for that, by orientation and
// size. The tables of the sun are for vertical windows with no projection beside or above them. A window in a slope lies in the
// plane of the roof, so that nothing shades its sun, but its light still comes through the thickness of the roof.

/**
 * From the outer face of the wall to the glazing: behind 20 cm of masonry, at the insulation inside. A thinner wall than the
 * usual 35 cm has it as far in for its own thickness. With the insulation outside the window stands at the outer face of the
 * masonry, behind the 15 cm of insulation and render. All are assumptions of the form.
 */
export const setBackOf = (wallM: number, outside = false) => {
  const depth = outside ? 15 : 20
  return Math.min(depth, Math.round((wallM * 100 * depth) / 35)) / 100
}

type Row = readonly number[]
/** Between two entries a straight line, and beyond the ends the last value (Annexe IV §3.3.2.3.2). */
function between(at: number, entries: Row, values: Row) {
  const next = entries.findIndex(entry => at <= entry)
  if (next === 0) return values[0]
  if (next < 0) return values[values.length - 1]
  const share = (at - entries[next - 1]) / (entries[next] - entries[next - 1])
  return values[next - 1] + share * (values[next] - values[next - 1])
}
/** South, east or west, and north, in degrees from the south. */
const sides = [0, 90, 180]
const facing = (fromSouth: number, values: Row) => between(fromSouth, sides, values)

/** Table 28: the share of the sun that comes straight from it. C is for heating and cooling, E for summer comfort. */
const straight = { c: [0.55, 0.45, 0.05], e: [0.4, 0.45, 0.05] }
const ks = [1.5, 4, 7, 10, 25]
const eastWest = [0.5, 0.75, 0.9, 0.9, 1],
  north = [0.05, 0.2, 0.35, 0.45, 1]
/** Table 29, by Ks. A cooled house has another row for the south. */
const direct = {
  heated: [[0.65, 0.9, 0.95, 0.95, 1], eastWest, north],
  cooled: [[0.5, 0.8, 0.9, 0.95, 1], eastWest, north],
  summer: [[0.25, 0.7, 0.85, 0.9, 1], eastWest, north]
}
/** Table 30. */
const sky = [0.55, 0.8, 0.9, 0.9, 1]
/** Tables 43 to 45, for light, by K. */
const light = {
  straight: [0.5, 0.4, 0.05],
  k: [1, 2, 5],
  direct: [
    [0.45, 0.7, 0.85],
    [0.55, 0.75, 0.9],
    [0.15, 0.3, 0.6]
  ],
  sky: [0.5, 0.7, 0.85]
}

/** The same three for light in a slope of 45° and for a window laid flat, which has no side (Tables 43 to 45). */
const inclined = [
  {
    straight: [0.5, 0.5, 0.5],
    direct: [
      [0.5, 0.7, 0.9],
      [0.5, 0.7, 0.9],
      [0.5, 0.7, 0.9]
    ],
    sky: [0.5, 0.7, 0.85]
  },
  {
    straight: [0.6, 0.5, 0.25],
    direct: [
      [0.65, 0.8, 0.95],
      [0.6, 0.75, 0.9],
      [0.15, 0.4, 0.7]
    ],
    sky: [0.5, 0.75, 0.9]
  },
  light
]

export interface Placed {
  widthM: number
  heightM: number
  /** Clockwise from the south, in degrees. */
  towards: number
  wallM: number
  /** From the outer face of the wall to the glazing. */
  setBackM: number
  cooled: boolean
  /** Beside an inside corner the library puts the frame of wall in the hourly shade, so that it is not in these factors. */
  corner: boolean
  /** Under an overhang the method wants the product as it is, also without the correction for slanting rays. */
  under?: boolean
}
const offSouth = (towards: number) => Math.abs(((((towards + 180) % 360) + 360) % 360) - 180)
/** What is left of Sw in winter and in summer, and of TLw (Formulas 173 to 176, 201, 210, 211 and 216, Tables 39 and 52). */
export function inWall({ widthM, heightM, towards, wallM, setBackM, cooled, corner, under }: Placed) {
  if (under) return { winter: 1, summer: 1, light: 0.95 }
  const angle = offSouth(towards),
    size = (widthM * heightM) / (widthM + heightM),
    deep = size / setBackM,
    thick = size / wallM,
    south = angle < 30,
    // Slanting rays pass the glass less well, except behind a deep and narrow frame.
    slant = (steep: number) => (deep < 1.7 ? 1 : steep)
  const sun = (share: Row, rows: readonly Row[], steep: number) => {
    const part = facing(angle, share),
      kept = corner
        ? 1
        : facing(
            angle,
            rows.map(row => between(deep, ks, row))
          )
    return part * kept * slant(steep) + (1 - part) * (corner ? 1 : between(deep, ks, sky)) * slant(0.95)
  }
  const day = facing(angle, light.straight),
    lit = facing(
      angle,
      light.direct.map(row => between(thick, light.k, row))
    )
  return {
    winter: sun(straight.c, cooled ? direct.cooled : direct.heated, south && !cooled ? 1 : 0.95),
    summer: sun(straight.e, direct.summer, south ? 0.9 : 0.95),
    light: 0.95 * (corner ? 1 : day * lit + (1 - day) * between(thick, light.k, light.sky))
  }
}

/**
 * An ordinary roof window, from the Document Technique d'Application 6/13-2118 of the VELUX GGU: glazing 76 in the standard
 * installation (Tables 5 to 8, calculated by the Th-Bat rules for 1.14 × 1.40 m). The price list of July 2026 still gives
 * such Uw (1.1 to 1.3) and Sw (0.20 to 0.23) for that glazing. The document has U upright and laid flat, bare and shut.
 */
export const typicalRoofWindow = {
  uValue: { upright: 1.3, flat: 1.8 },
  shut: { upright: 1.1, flat: 1.4 },
  /** Sw1 and Sw2 in winter and in summer, as printed. Rounded there, they add up to 0.01 less than the Sw of 0.22 and 0.23. */
  solar: { winter: [0.14, 0.07], summer: [0.14, 0.08] },
  shutSolar: { winter: [0.01, 0.01], summer: [0.01, 0.03] },
  light: 0.43,
  /** Table 44 of Annexe III §5.13.3.2.4 has no pivoting window. This is its value for one that tilts by 15°: an assumption. */
  opens: 0.4,
  /** From the ceiling to the tiles. The form takes the thickness of a wall that nobody measured: an assumption. */
  roofM: 0.35
} as const
/**
 * What is left of Sw and of TLw in a slope below 60°. The frame of roof takes nothing from the sun (§3.3.2.3.2), and slanting
 * rays pass the glass less well, except behind a closed shutter (Tables 39 and 52).
 */
export function inSlope({
  widthM,
  heightM,
  towards,
  pitch
}: Pick<Placed, 'widthM' | 'heightM' | 'towards'> & { pitch: number }) {
  const angle = offSouth(towards),
    thick = (widthM * heightM) / (widthM + heightM) / typicalRoofWindow.roofM,
    at = (value: (table: (typeof inclined)[number]) => number) => between(pitch, [0, 45, 90], inclined.map(value)),
    day = at(({ straight: share }) => facing(angle, share)),
    lit = at(({ direct: rows }) =>
      facing(
        angle,
        rows.map(row => between(thick, light.k, row))
      )
    ),
    grey = at(({ sky: row }) => between(thick, light.k, row))
  return { sun: 0.95, light: 0.95 * (day * lit + (1 - day) * grey) }
}
