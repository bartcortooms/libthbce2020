// The described house as a declaration: its shape, with the constructions and the equipment of the example house.
import { sunspaceMade } from './plan-sunspace.ts'
import { describedBy, garageOf, inSlopesOf, paneOf, siteOf, typicalBox, typicalDoor, typicalGlazing } from './own.ts'
import { closedBehind } from './glazing.ts'
import { inSlope, inWall, setBackOf, typicalRoofWindow } from './own-glass.ts'
import { junctionsOf, usual, usualOutside } from './own-junctions.ts'
import { outsideOf } from './wall-side.ts'
import { waterFor } from './own-water.ts'
import { fit } from './fitted.ts'
import { bufferFor } from './buffer.ts'
import { upstairsOf } from './heated-floors.ts'
import { inTheCold } from './air-living.ts'
import { drill } from './ground-values.ts'
import { certify } from './exchanger.ts'
import { fromSheet } from './machine-values.ts'
import { constrained } from './noise.ts'
import { inGarage, toGarage } from './garage-water.ts'
import { onExtract, printedMachine } from './extract-water.ts'
import type { House, ShapedHouse, ShapeOpening, ShapeRoofWindow } from '../../dist/index.js'
import type { Described, SideName } from './own.ts'
import type { Inputs } from './types.ts'

const note = (text: string) => 'Atelier described house — illustrative value — ' + text
const without = <T extends object, K extends string>(value: T, ...keys: K[]) =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>
type WindowType = ShapedHouse['envelope']['windowTypes'][string]
/** Whether a pergola that counts is above this window. */
function shadedBy(inputs: Inputs, id: string) {
  const { plan, surfaces } = describedBy(inputs)
  return Boolean(
    surfaces.pergolas?.some(({ windowIds }, i) => plan?.pergolas?.[i]?.cover !== 'none' && windowIds.includes(id))
  )
}
/** The glazing of this window: that of the settings, or another kind of the plan. A shutter adds the same resistance to each. */
function glazingOf(clear: WindowType, typeId: string, inputs: Inputs) {
  const key = paneOf(typeId),
    pane = key && describedBy(inputs).plan?.panes?.[key],
    { solar: sun, light: day } = typicalGlazing
  if (!pane) return { solar: sun, light: day, own: {}, said: '', taken: 'the median of nine product lines' }
  const { u, solar = sun, light = day } = pane
  return {
    solar,
    light,
    own: { uValue: u, ...('uValueWithPM' in clear ? { uValueWithPM: closedBehind(inputs, u) } : {}) },
    said: ' · ' + note(`glazing ${key} of the plan: Uw = ${u}`),
    taken: pane.solar || pane.light ? `given for glazing ${key} or assumed` : 'the median of nine product lines'
  }
}
/**
 * A window of the catalogues in its place in the wall. The large windows slide and the others are casements. Beside an inside
 * corner or a fin, and under an overhang, the method wants the light of the whole product and the depth of the reveal.
 */
function placed(clear: WindowType, opening: ShapeOpening, inputs: Inputs): WindowType {
  const { solar, light, own, said, taken } = glazingOf(clear, opening.typeId, inputs),
    { sideId, typeId, widthM, heightM, overhang, fins } = opening,
    { answers, shape } = describedBy(inputs),
    { front } = answers,
    wallM = shape.wallThicknessM,
    setBackM = setBackOf(wallM, outsideOf(inputs)),
    under = Boolean(overhang) || shadedBy(inputs, opening.id),
    corner = !under && (Boolean(fins) || typeId.endsWith('-corner')),
    towards = front + turns[sideId.split('-')[0] as SideName],
    kept = inWall({ widthM, heightM, towards, wallM, setBackM, cooled: inputs.cooling, corner, under }),
    // One sixth of the sun that comes in is first absorbed by the window, as in the example.
    parts = (left: number) => ({ sw1: (solar * left * 5) / 6, sw2: (solar * left) / 6, sw3: 0 }),
    { bareLight } = clear as { bareLight: { tliSp: number; tlidSp: number } },
    tliSp = light * kept.light
  return {
    ...structuredClone(clear),
    ...own,
    ...(typeId.startsWith('casement') ? { aouvMaxFraction: inputs.side / 100, openingType: 'française' } : {}),
    assembledSolarFactors: { c: parts(kept.winter), e: parts(kept.summer) },
    bareLight: { ...bareLight, tliSp, tlidSp: (bareLight.tlidSp * tliSp) / bareLight.tliSp },
    ...(corner ? { besideCorner: { tlw: light, glazingPosition: 'OTHER', glazingToExteriorPlaneM: setBackM } } : {}),
    ...(under ? { underOverhang: { tlw: light, glazingToExteriorPlaneM: setBackM } } : {}),
    source:
      clear.source +
      said +
      ' · ' +
      note(
        `Sw = ${solar} and TLw = ${light}, ${taken}, in a wall of ${wallM} m with the glazing ` +
          `${setBackM} m behind its face (${under ? 'without correction, under an overhang or a pergola: Annexe IV §3.3.2.3.2' : 'Annexe IV, Formulas 173 to 176 and 210'})`
      ) +
      (typeId.startsWith('casement')
        ? ' · Studio assumption for casement windows: maximum opening fraction = ' + inputs.side / 100
        : '')
  } as WindowType
}
/** A roof window of the catalogues in its slope. The shutters of the house, where it has them, are on it as well. */
function lying(
  clear: WindowType,
  { sideId, widthM, heightM }: ShapeRoofWindow,
  pitch: number,
  front: number
): WindowType {
  const { uValue, shut, solar, shutSolar, light, opens, roofM } = typicalRoofWindow,
    kept = inSlope({ widthM, heightM, towards: front + turns[sideId as SideName], pitch }),
    parts = ([sw1, sw2]: readonly [number, number], left = 1) => ({ sw1: sw1 * left, sw2: sw2 * left, sw3: 0 }),
    closes = 'pmType' in clear && clear.pmType !== undefined
  return {
    ...structuredClone(clear),
    uValue: uValue.upright,
    inSlope: { uHorizontal: uValue.flat, ...(closes ? { uHorizontalWithPM: shut.flat } : {}) },
    assembledSolarFactors: { c: parts(solar.winter, kept.sun), e: parts(solar.summer, kept.sun) },
    bareLight: { kind: 'declared-integrated', tliSp: light * kept.light, tlidSp: 0 },
    ...(closes
      ? {
          uValueWithPM: shut.upright,
          protectedAssembledSolarFactors: { c: parts(shutSolar.winter), e: parts(shutSolar.summer) },
          protectedLightTransmission: { global: 0, diffuse: 0 }
        }
      : {}),
    aouvMaxFraction: opens,
    openingType: 'basculante',
    source:
      clear.source +
      ' · ' +
      note(
        `roof window: Document Technique d’Application 6/13-2118, glazing 76, standard installation, in a roof of ${roofM} m ` +
          `(Annexe IV §3.3.2.3.2 and Formula 210)`
      )
  } as WindowType
}
const turns: Record<SideName, number> = { front: 0, left: 90, back: 180, right: 270 }
/** The shape with one type for each size and orientation of window, and these types. */
function glazed(shape: ShapedHouse['shape'], clear: WindowType, inputs: Inputs) {
  const windowTypes: Record<string, WindowType> = {},
    levels = shape.levels.map(level => ({
      ...level,
      openings: level.openings.map(opening => {
        const { sideId, typeId, widthM, heightM, overhang, fins } = opening,
          shade = overhang || shadedBy(inputs, opening.id) ? ['under'] : fins ? ['beside'] : [],
          own = [typeId, sideId.split('-')[0], Math.round(widthM * 100), Math.round(heightM * 100), ...shade].join('-')
        windowTypes[own] ??= placed(clear, opening, inputs)
        return { ...opening, typeId: own }
      })
    }))
  const windows = inSlopesOf(shape).map(window => {
    const own = ['roof', window.sideId, Math.round(window.widthM * 100), Math.round(window.heightM * 100)].join('-'),
      { pitch, front } = describedBy(inputs).answers
    windowTypes[own] ??= lying(clear, window, pitch, front)
    return { ...window, typeId: own }
  })
  return {
    shape: {
      ...shape,
      levels,
      ...(windows.length ? { roof: { ...shape.roof, windows } } : {})
    } as ShapedHouse['shape'],
    windowTypes
  }
}
/** What the walls lose around the windows, in W/K, by the side of their insulation. */
function windowEdges(openings: readonly ShapeOpening[], outside: boolean) {
  const { sill, lintel, jamb } = outside ? usualOutside : usual,
    along = openings.reduce((sum, { widthM }) => sum + widthM, 0),
    up = openings.reduce((sum, { heightM }) => sum + 2 * heightM, 0)
  return {
    lost: (sill.psi + lintel.psi) * along + jamb.psi * up,
    words:
      `${along.toFixed(1)} m of window sills (ψ = ${sill.psi}, ${sill.source})` +
      (outside
        ? `, as many of lintels (ψ = ${lintel.psi}) and ${up.toFixed(1)} m of jambs (ψ = ${jamb.psi}, ${jamb.source})`
        : '')
  }
}
/**
 * The entrance door, the boxes of the shutters and the edges of the windows. The shape has no place for them, so they are
 * counted in the walls, by area: the walls keep their U, and what they lose has these three in it.
 */
function withDoorBoxesAndEdges(wall: House['envelope']['wall'], inputs: Inputs) {
  const { surfaces, shape, doorM2 } = describedBy(inputs),
    area = surfaces.walls.reduce((sum, { netM2 }) => sum + netM2, 0),
    openings = shape.levels.flatMap(level => level.openings),
    along = openings.reduce((sum, { widthM }) => sum + widthM, 0),
    boxM2 = inputs.shutters ? along * typicalBox.heightM : 0,
    edges = windowEdges(openings, outsideOf(inputs)),
    { uValue } = wall as { uValue: number }
  if (!area) return wall
  return {
    ...wall,
    uValue:
      uValue +
      ((typicalDoor.uValue - uValue) * doorM2 + (typicalBox.uValue.inWall - uValue) * boxM2 + edges.lost) / area,
    source:
      wall.source +
      ' · ' +
      note(
        `wall U = ${uValue} averaged with a door of ${Number(doorM2.toFixed(2))} m² (Ud = ${typicalDoor.uValue}), ` +
          `${boxM2.toFixed(1)} m² of shutter boxes (Uc = ${typicalBox.uValue.inWall}) and ${edges.words}`
      )
  }
}
/** The walls that have another insulation than the rest: the same wall apart from that. */
function wallTypesOf({ shape }: Described, wall: House['envelope']['wall'], inputs: Inputs) {
  const names = [...shape.sides, ...shape.levels.flatMap(({ sides = [] }) => sides)].flatMap(
    ({ wallTypeId }) => wallTypeId ?? []
  )
  if (!names.length) return {}
  return {
    wallTypes: Object.fromEntries(
      [...new Set(names)].map(name => {
        const own = {
          ...wall,
          uValue: Number(name.slice(1)) / 1000,
          source: note('insulation of this wall, chosen by the visitor')
        }
        return [name, withDoorBoxesAndEdges(own as typeof wall, inputs)]
      })
    )
  }
}
type Roof = Extract<House['envelope'], { roof: { uValue: number } }>['roof']
/** The roof beside a smaller upper floor and the garage: what the plan says of them, and what is assumed. */
function besideHouse({ plan, shape, answers, surfaces }: Described, roof: Roof, slabR: number) {
  const { lowerRoof, garage } = shape,
    u = plan?.lower?.u,
    covered = {
      ...roof,
      uValue: u ?? roof.uValue,
      source: u
        ? note('insulation of the lower roof, chosen by the visitor')
        : roof.source + ' · ' + note('assumed for the lower roof too')
    }
  return {
    ...(lowerRoof?.kind === 'FLAT' ? { lowerRoof: covered } : {}),
    ...(lowerRoof?.kind === 'UNHEATED_ATTIC'
      ? { lowerCeiling: { uValue: covered.uValue, source: covered.source }, lowerAttic: ventilated }
      : {}),
    ...(garage && plan
      ? {
          garage: {
            aueInsulation: garageOf(answers, plan).insulated ? 'INSULATED' : 'NON_INSULATED',
            // Table 6 of Annexe IV §1.5.2, garage of a house.
            uvUe: 3,
            source: note('unheated garage')
          }
        }
      : {}),
    ...(plan?.sunspace ? { sunspace: sunspaceMade(plan.sunspace, note('unheated sunspace')) } : {}),
    // 0.17 m²·K/W on both faces of a floor over an unheated space (Annexe IV §1.3.2, Table 1, note 2).
    ...(surfaces.overGarage
      ? {
          garageCeiling: {
            uValue: Number((1 / (slabR + 0.34)).toFixed(3)),
            source: note(`floor over the garage, assumed as well insulated as the ground slab, R = ${slabR} m²·K/W`)
          }
        }
      : {})
  }
}
const ventilated = {
  aiuInsulation: 'INSULATED',
  aueInsulation: 'NON_INSULATED',
  uvUe: 3,
  source: note('ventilated attic under tiles')
}
/** Takes the rectangular house of these settings apart, and builds the described one with it. */
export function intoShape(house: House, inputs: Inputs): ShapedHouse {
  const described = describedBy(inputs),
    { answers, floors } = described,
    { envelope, limits } = house,
    { shape, windowTypes } = glazed(described.shape, envelope.windowTypes.clear as WindowType, inputs),
    // Without an opening height the library takes it from the windows of the shape (AMB-238).
    rest = without(structuredClone(house), 'geometry', 'envelope', 'limits', 'openingStackHeight'),
    { wall, slab, roof } = envelope as Extract<House['envelope'], { roof: { uValue: number } }>,
    // The shape gives the height and the low floor itself.
    filed = without(limits!.maxima!, 'finishedAtticFloorAreaBelow1p8', 'ceilingHeight'),
    place = { zone: inputs.zone, low: siteOf(inputs).altitude === undefined },
    maxima = constrained(answers.noise, inputs.cooling, place)
      ? { ...filed, constraint: { ...filed.constraint, category: 2 } }
      : filed
  const { overGarage, step } = described.surfaces,
    rooms = {
      ...answers,
      floors,
      heatedFloors: upstairsOf(inputs),
      overGarage: overGarage && step ? overGarage.floorM2 / step.upperFootprintM2 : 0
    }
  fit(rest, rooms, answers.storeys === 'slopes')
  waterFor(rest.installation, inputs)
  bufferFor(rest.installation, inputs)
  drill(rest.installation, described.own)
  fromSheet(rest.installation, described.own, inputs.heat)
  certify(rest.ventilation, described.own)
  if (inGarage(inputs.water)) toGarage(rest.installation)
  if (onExtract(inputs.water)) printedMachine(rest, { ...answers, floors }, inputs.vent)
  const made = {
    ...rest,
    site: { ...rest.site, ...siteOf(inputs) },
    limits: { maxima },
    noiseZone: answers.noise,
    shape,
    envelope: {
      wall: withDoorBoxesAndEdges(wall, inputs),
      ...wallTypesOf(described, wall, inputs),
      slab: { ...slab, effectiveFloorResistance: inputs.slab, wallThickness: shape.wallThicknessM },
      ...(shape.roof.kind === 'UNHEATED_ATTIC'
        ? {
            ceiling: { uValue: roof.uValue, source: roof.source },
            attic: ventilated,
            // The slopes over open rooms are insulated like the ceiling beside them, and the wall between the two like the others.
            ...(shape.roof.openSlopes
              ? {
                  roof,
                  atticWall: { uValue: wall.uValue, source: note('wall towards the attic, taken like the outer walls') }
                }
              : {})
          }
        : { roof }),
      ...besideHouse(described, roof, inputs.slab),
      windowTypes,
      junctions: junctionsOf(inputs)
    }
  } as unknown as ShapedHouse
  inTheCold(made, answers.cold || undefined)
  return made
}
