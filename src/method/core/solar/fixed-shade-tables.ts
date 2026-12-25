/**
 * Tables of the Th-Bat rules (Annexe IV, 29 April 2026) for what stands in front of a window: the reveal, a projecting shade and
 * fixed slats. §3.3.2.3 (pp. 203-212) is about sunlight and §3.3.3.2 (pp. 219-226) about daylight. Every value is as printed.
 * Orientations go south, east and west, north, unless a table says otherwise.
 */
type Row = readonly number[]

/** Heads of the columns: the form of the window Ks (Formula 201), the form K (Formula 216), and the length of a shade l_pp / H. */
export const KS_OF_REVEAL: Row = [1.5, 4, 7, 10, 25]
export const KS_OF_SHADE: Row = [1.5, 7, 25]
export const K_OF_LIGHT: Row = [1, 2, 5]
export const SHADE_LENGTHS: Row = [0, 0.5, 1]
/** Angle between the wall and the shade, in degrees. */
export const SHADE_ANGLES: Row = [45, 90]
/** Heights of the sun across the slats, in degrees (Tables 34 and 48). At 90 nothing passes. */
export const SLAT_ANGLES: Row = [0, 15, 30, 45, 60, 75, 90]
/** Greatest transmission and greatest openness in Tables 31, 32 and 46. */
export const SHADE_TRANSMISSION_MAX = 0.2

/** Table 28 (p. 203). Share of direct sunlight: [vertical, at 45°][orientation][conditions C, conditions E]. */
export const TABLE_28: readonly (readonly Row[])[] = [
  [
    [0.55, 0.4],
    [0.45, 0.45],
    [0.05, 0.05]
  ],
  [
    [0.6, 0.6],
    [0.5, 0.55],
    [0.3, 0.45]
  ]
]
/** Tables 29 and 30 (pp. 205 and 206). Effect of the reveal. Rows: south C-clim, south C-ch, south E, east and west, north. Columns: `KS_OF_REVEAL`. */
export const TABLE_29: readonly Row[] = [
  [0.5, 0.8, 0.9, 0.95, 1],
  [0.65, 0.9, 0.95, 0.95, 1],
  [0.25, 0.7, 0.85, 0.9, 1],
  [0.5, 0.75, 0.9, 0.9, 1],
  [0.05, 0.2, 0.35, 0.45, 1]
]
export const TABLE_30: Row = [0.55, 0.8, 0.9, 0.9, 1]
/**
 * Tables 31 and 32 (pp. 207 and 208). Direct sunlight under a projecting shade: [length][form Ks][orientation as in Table 29][column].
 * Columns: 1 to 3 at 45° and 4 to 6 at 90°, each opaque, then a cloth of transmission 0.2 with openness 0, then with openness 0.2.
 */
export const TABLE_31: readonly (readonly (readonly Row[])[])[] = [
  [
    [
      [0.45, 0.45, 0.45, 0.45, 0.45, 0.45],
      [0.6, 0.6, 0.6, 0.6, 0.6, 0.6],
      [0.2, 0.2, 0.2, 0.2, 0.2, 0.2],
      [0.55, 0.55, 0.55, 0.55, 0.55, 0.55],
      [0.05, 0.05, 0.05, 0.05, 0.05, 0.05]
    ],
    [
      [0.85, 0.85, 0.85, 0.85, 0.85, 0.85],
      [0.85, 0.85, 0.85, 0.85, 0.85, 0.85],
      [0.75, 0.75, 0.75, 0.75, 0.75, 0.75],
      [0.9, 0.9, 0.9, 0.9, 0.9, 0.9],
      [0.55, 0.55, 0.55, 0.55, 0.55, 0.55]
    ],
    [
      [1, 1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1, 1]
    ]
  ],
  [
    [
      [0.2, 0.25, 0.25, 0.35, 0.35, 0.35],
      [0.3, 0.35, 0.4, 0.5, 0.5, 0.55],
      [0, 0.05, 0.05, 0.05, 0.05, 0.1],
      [0.3, 0.35, 0.35, 0.5, 0.5, 0.5],
      [0.05, 0.05, 0.05, 0.05, 0.05, 0.05]
    ],
    [
      [0.45, 0.5, 0.5, 0.65, 0.65, 0.7],
      [0.55, 0.6, 0.65, 0.8, 0.8, 0.8],
      [0.2, 0.3, 0.3, 0.3, 0.35, 0.4],
      [0.5, 0.55, 0.6, 0.75, 0.75, 0.75],
      [0.5, 0.5, 0.5, 0.65, 0.65, 0.65]
    ],
    [
      [0.6, 0.65, 0.7, 0.8, 0.8, 0.85],
      [0.75, 0.75, 0.8, 0.95, 0.95, 0.95],
      [0.4, 0.5, 0.55, 0.55, 0.55, 0.65],
      [0.7, 0.75, 0.75, 0.9, 0.9, 0.9],
      [0.85, 0.85, 0.9, 1, 1, 1]
    ]
  ],
  [
    [
      [0, 0.1, 0.1, 0.2, 0.2, 0.25],
      [0.05, 0.1, 0.15, 0.35, 0.35, 0.4],
      [0, 0.05, 0.05, 0, 0, 0.05],
      [0.05, 0.1, 0.15, 0.3, 0.35, 0.35],
      [0, 0, 0, 0.05, 0.05, 0.05]
    ],
    [
      [0.05, 0.15, 0.2, 0.35, 0.35, 0.45],
      [0.1, 0.2, 0.25, 0.55, 0.55, 0.6],
      [0, 0.1, 0.15, 0.05, 0.1, 0.2],
      [0.1, 0.2, 0.25, 0.45, 0.5, 0.55],
      [0.2, 0.25, 0.3, 0.6, 0.6, 0.6]
    ],
    [
      [0.1, 0.25, 0.3, 0.45, 0.5, 0.55],
      [0.2, 0.3, 0.35, 0.7, 0.7, 0.75],
      [0, 0.15, 0.2, 0.1, 0.15, 0.3],
      [0.15, 0.3, 0.35, 0.6, 0.6, 0.7],
      [0.4, 0.45, 0.5, 0.95, 0.95, 0.95]
    ]
  ]
]
/** Table 33 (p. 208). Diffuse and reflected sunlight under a projecting shade: [form Ks][angle]. */
export const TABLE_33: readonly Row[] = [
  [0.3, 0.55],
  [0.45, 0.9],
  [0.5, 0.95]
]
/** Table 36 (p. 211). Shares of the light of the sky and of that from the ground: [south, west, north, east][conditions C, conditions E]. */
export const TABLE_36_SKY: readonly Row[] = [
  [0.3, 0.4],
  [0.4, 0.35],
  [0.65, 0.6],
  [0.4, 0.4]
]
export const TABLE_36_GROUND: readonly Row[] = [
  [0.15, 0.2],
  [0.15, 0.2],
  [0.3, 0.3],
  [0.2, 0.2]
]
/** Table 38 (p. 212). Results for the slats of Figure 115, with the reveal: rows as in Table 29, columns `KS_OF_SHADE`. */
export const TABLE_38: readonly Row[] = [
  [0.15, 0.25, 0.25],
  [0.2, 0.35, 0.35],
  [0.05, 0.05, 0.1],
  [0.2, 0.3, 0.35],
  [0.05, 0.15, 0.2]
]
export const TABLE_38_DIFFUSE: Row = [0.3, 0.45, 0.5]

/** Table 43 (p. 219). Share of direct light: by the slope of the window, then by orientation. */
export const TABLE_43: Readonly<Record<0 | 45 | 90, readonly [number, number, number]>> = { 0: [0.5, 0.5, 0.5], 45: [0.6, 0.5, 0.25], 90: [0.5, 0.4, 0.05] }
type Three = readonly [number, number, number]
/** Tables 44 and 45 (p. 220). Effect of the wall around the window: by its slope, then [orientation][form K]. */
export const TABLE_44: Readonly<Record<0 | 45 | 90, readonly [Three, Three, Three]>> = {
  0: [[0.5, 0.7, 0.9], [0.5, 0.7, 0.9], [0.5, 0.7, 0.9]],
  45: [[0.65, 0.8, 0.95], [0.6, 0.75, 0.9], [0.15, 0.4, 0.7]],
  90: [[0.45, 0.7, 0.85], [0.55, 0.75, 0.9], [0.15, 0.3, 0.6]]
}
export const TABLE_45: Readonly<Record<0 | 45 | 90, Three>> = { 0: [0.5, 0.7, 0.85], 45: [0.5, 0.75, 0.9], 90: [0.5, 0.7, 0.85] }
/** Table 46 (p. 222). Direct light under a projecting shade: [length][form K][orientation][column as in Table 31]. */
export const TABLE_46: readonly (readonly (readonly Row[])[])[] = [
  [
    [
      [0.45, 0.45, 0.45, 0.45, 0.45, 0.45],
      [0.55, 0.55, 0.55, 0.55, 0.55, 0.55],
      [0.15, 0.15, 0.15, 0.15, 0.15, 0.15]
    ],
    [
      [0.7, 0.7, 0.7, 0.7, 0.7, 0.7],
      [0.75, 0.75, 0.75, 0.75, 0.75, 0.75],
      [0.3, 0.3, 0.3, 0.3, 0.3, 0.3]
    ],
    [
      [0.85, 0.85, 0.85, 0.85, 0.85, 0.85],
      [0.9, 0.9, 0.9, 0.9, 0.9, 0.9],
      [0.6, 0.6, 0.6, 0.6, 0.6, 0.6]
    ]
  ],
  [
    [
      [0.25, 0.25, 0.3, 0.4, 0.4, 0.35],
      [0.35, 0.35, 0.35, 0.5, 0.5, 0.5],
      [0.1, 0.1, 0.1, 0.15, 0.15, 0.1]
    ],
    [
      [0.3, 0.3, 0.35, 0.5, 0.5, 0.5],
      [0.4, 0.4, 0.45, 0.6, 0.6, 0.6],
      [0.2, 0.2, 0.2, 0.3, 0.3, 0.25]
    ],
    [
      [0.4, 0.4, 0.4, 0.6, 0.6, 0.55],
      [0.45, 0.45, 0.5, 0.7, 0.7, 0.65],
      [0.35, 0.35, 0.35, 0.55, 0.55, 0.45]
    ]
  ],
  [
    [
      [0.05, 0.05, 0.1, 0.35, 0.35, 0.25],
      [0.1, 0.1, 0.15, 0.4, 0.4, 0.35],
      [0.05, 0.05, 0.05, 0.1, 0.1, 0.05]
    ],
    [
      [0.1, 0.1, 0.15, 0.4, 0.4, 0.3],
      [0.1, 0.1, 0.15, 0.5, 0.5, 0.4],
      [0.15, 0.1, 0.15, 0.2, 0.2, 0.2]
    ],
    [
      [0.1, 0.15, 0.15, 0.5, 0.5, 0.45],
      [0.15, 0.15, 0.2, 0.6, 0.6, 0.55],
      [0.2, 0.2, 0.2, 0.3, 0.3, 0.3]
    ]
  ]
]
/** Table 47 (p. 223). Diffuse and reflected light under a projecting shade: [length][form K][angle]. */
export const TABLE_47: readonly (readonly Row[])[] = [
  [
    [0.5, 0.5],
    [0.7, 0.7],
    [0.85, 0.85]
  ],
  [
    [0.3, 0.45],
    [0.4, 0.55],
    [0.5, 0.65]
  ],
  [
    [0.15, 0.35],
    [0.2, 0.5],
    [0.3, 0.65]
  ]
]
/** Table 49 (p. 225). Shares of the light of the sky and of that from the ground: south, west, north, east. */
export const TABLE_49_SKY: Row = [0.3, 0.4, 0.65, 0.4]
export const TABLE_49_GROUND: Row = [0.2, 0.2, 0.3, 0.2]
/** Table 51 (p. 226). Results for the slats of Figure 124, with the wall around the window: [orientation][form K]. */
export const TABLE_51: readonly Row[] = [
  [0.1, 0.15, 0.2],
  [0.2, 0.25, 0.3],
  [0.05, 0.05, 0.1]
]
export const TABLE_51_DIFFUSE: Row = [0.25, 0.35, 0.4]
