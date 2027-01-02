// What the settings of described offices stand for, all in one place. They are values of ordinary small offices of today, and
// docs/usual-offices.md says where each comes from.

/** U-values in W/(m²·K) of the walls, the roof and the floor. */
export const fabrics = {
  low: { wall: 0.25, roof: 0.18, floor: 0.21 },
  usual: { wall: 0.21, roof: 0.14, floor: 0.18 },
  high: { wall: 0.15, roof: 0.1, floor: 0.13 }
} as const
/** Uw in W/(m²·K), the share of the sun that comes in (Sw), and that of the light (TLw). Both count the reveal (AMB-095). */
export const glasses = {
  clear: { u: 1.5, solar: 0.45, light: 0.58 },
  double: { u: 1.4, solar: 0.32, light: 0.46 },
  solar: { u: 1.4, solar: 0.23, light: 0.37 },
  triple: { u: 0.8, solar: 0.3, light: 0.48 }
} as const
/** A blind outside the window when it is down, with the window behind it. The light and what it takes off the Uw are ours. */
export const blindsDown = {
  hand: { solar: 0.1, light: 0.05, diffuseLight: 0.02, lessU: 0.1 },
  auto: { solar: 0.07, light: 0.05, diffuseLight: 0.02, lessU: 0.1 }
} as const
/** When an automatic blind comes down: what the page supposes of a study that does not say it. */
export const automaticBlind = { eclimAutoLux: 20000, tophLimHighC: 26, tophLimLowC: 25, vventlimAutoMs: 12 } as const
/**
 * W for each m² of offices and meeting rooms, and of corridors and toilets. The codes are those of the method: presence 1 is a
 * switch and 4 goes on and off by itself, day 1 leaves the daylight out and 2 follows it.
 */
export const lights = {
  strong: { desks: { w: 10, presence: 1, day: 1 }, corridors: { w: 4, presence: 1, day: 1 } },
  switch: { desks: { w: 7, presence: 1, day: 1 }, corridors: { w: 2.5, presence: 4, day: 2 } },
  auto: { desks: { w: 5, presence: 4, day: 2 }, corridors: { w: 2, presence: 4, day: 2 } }
} as const
/** The rooms: the share of the floor area that the method gives offices, and how much of each has daylight, which is ours. */
export const rooms = [
  { type: 'OFFICE', areaRatio: 0.605, daylightAccessRatio: 0.8 },
  { type: 'MEETING_ROOM', areaRatio: 0.105, daylightAccessRatio: 0.7 },
  // The method has 0.256, and a sum of 1.001 (AMB-472).
  { type: 'CIRCULATION', areaRatio: 0.255, daylightAccessRatio: 0.15 },
  { type: 'SANITARY', areaRatio: 0.035, daylightAccessRatio: 0 }
] as const
/** The people that the method puts in those rooms. */
export const peoplePerM2 = 0.605 * 0.1 + 0.105 * 0.42
/** Fresh air in m³/h for each m², the share of the heat that goes back into it, and what each fan takes in W per m³/h. */
export const airing = {
  ...{ inUse: 4, whenEmpty: 0.4, recovered: 0.8 },
  ...{ balancedFanWPerM3h: 0.35, extractFanWPerM3h: 0.3 }
} as const
/** COP at 7 °C and EER at 35 °C outside, as certified values. Without an EER it does not cool. */
export const pumps = {
  pump: { cop: 3.8, eer: undefined },
  modest: { cop: 2.8, eer: 2.2 },
  reversible: { cop: 3.8, eer: 3 },
  efficient: { cop: 4.5, eer: 4 }
} as const
/** The power of the heating for each m², more where no heat is recovered from the air, and what a heat pump takes at rest. Ours. */
export const machines = { wattsPerM2: 50, wattsPerM2Extract: 80, idleRatio: 0.006, variationK: 0.4 } as const
/** One small electric tank for each 300 m². Ours. */
export const tank = { forM2: 300, volumeL: 15, powerW: 2000 } as const
/** ψ in W/(m·K) at the foot and the top of the walls, and where a floor between two levels meets them. Ours. */
export const bridges = { edges: 0.12, floors: 0.1 } as const
export const building = {
  ...{ storeyM: 3, ceilingM: 2.7, deepestM: 13 },
  /** Floor area in use for each m² of floor inside the walls. */
  usedShare: 0.9,
  /** In m³/(h·m²) at 4 Pa: as measured, and what the method takes without a measurement. */
  ...{ q4PaSurf: 1, q4Unmeasured: 1.7 },
  inertia: 3,
  /** The share of a window that can open. */
  opening: 0.3,
  /** Of walls and roof in a medium colour: Th-Bat 2020, Table 66. */
  absorptance: 0.6
} as const
/** The facts that the ceilings ask for. */
export const permit = { date: '2026-06-01', category: 1, noise: 'BR1' } as const
