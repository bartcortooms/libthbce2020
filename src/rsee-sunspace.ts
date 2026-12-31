// A sunlit unheated space of a study file (Espace_Tampon_Solarise), such as a veranda or a glazed stairwell, as the space of
// Annexe III §§5.3 and 5.4 that the library calculates. What each field means here, and what is our reading, is AMB-246.
import type { SolarizedBufferControllerStart, SolarizedBufferDeclaration, SolarizedBufferPlane } from './method/core/building/solarized-buffer.js'
import type { Notes } from './rsee-account.js'
import type { XmlNode } from './rsee-xml.js'

/** How the importer reads a file. Everything goes through its ledger. */
export interface SunspaceReader {
  readonly number: (item: XmlNode, name: string, where: string) => number
  readonly optional: (item: XmlNode, name: string) => number | undefined
  readonly choice: (item: XmlNode, name: string, allowed: readonly number[], where?: string) => number | undefined
  readonly planesOf: (item: XmlNode) => readonly XmlNode[]
  /** What shades a face, as for a bay. */
  readonly masksOf: (item: XmlNode, where: string) => { readonly azimuthalMasks: readonly unknown[], readonly nearMasks: readonly unknown[] }
  readonly invalid: (message: string) => never
  readonly unsupported: (message: string) => never
  readonly mapped: Notes
  readonly approximated: Notes
}

/** Where DH and Cep start. In Th-B homes do too, at their setpoint, and the other uses start with their walls (AMB-246). */
const ROOMS_AT_START_C = 19
const field = 'Espace_Tampon_Solarise'

export class Sunspace {
  readonly id: string
  /** The fixed factor b of the Th-Bat rules, for the ratio of the thermal bridges alone. 1 when the file has none. */
  readonly fixedB: number
  private readonly interfaceIds: string[] = []
  private readonly groupIds = new Set<string>()

  constructor(private readonly item: XmlNode, index: number, id: string, private readonly reader: SunspaceReader) {
    this.id = id + '-sunlit-space-' + index
    const b = reader.optional(item, 'b_et_solarise')
    this.fixedB = b !== undefined && b >= 0 && b <= 1 ? b : 1
  }

  /** A wall, bay or thermal bridge of a group that faces the space. */
  face(elementId: string, groupId: string) {
    this.interfaceIds.push(elementId)
    this.groupIds.add(groupId)
  }

  /** The declaration of the space, or undefined when no surface faces it. The rooms beside it start at this temperature in Th-B. */
  declaration(roomsInBbioC = ROOMS_AT_START_C): SolarizedBufferDeclaration | undefined {
    if (!this.interfaceIds.length) return undefined
    const { item, reader } = this, floorAreaM2 = reader.number(item, 'A_et', field), floorUValueWPerM2K = reader.number(item, 'Uet_pb', field), stackHeightM = reader.number(item, 'Httfet', field)
    if (floorAreaM2 < 0 || floorUValueWPerM2K < 0 || stackHeightM < 0) reader.invalid(field + ' has a negative floor area, U-value of its floor or height between its openings.')
    if (floorAreaM2 === 0) {
      reader.approximated.add('SUNLIT_SPACE_FLOOR', 'A sunlit unheated space with a floor of 0 m² (A_et). It loses nothing through a floor and stores no heat, because the method counts its heat capacity for each m² of floor (Annexe III Eqs. 115, 116 and 125, AMB-605). ' +
        'Its temperature is that of the balance of each hour. When the file gives it no airflow either, no air enters while it is shut.', 1)
    }
    const faces = reader.planesOf(item)
    if (!faces.length) reader.invalid(field + ' has no wall to the outside (Paroi_Ext_ET).')
    const planes = faces.map((face, i) => this.plane(face, i)), linkedGroupIds = [...this.groupIds]
    const startAt = (roomsC: number): SolarizedBufferControllerStart => ({ origin: 'Importer default: rooms at ' + roomsC + ' °C, blinds up and openings shut (AMB-246)',
      previousGroupOperativeC: Object.fromEntries(linkedGroupIds.map(id => [id, roomsC])), previousReferenceC: 10, previousProtectionRatio: 0, previousRequestedOpeningRatio: 0 })
    const declared: SolarizedBufferDeclaration = { id: this.id, floorAreaM2, floorUValueWPerM2K, planes, linkedGroupIds, interfaceIds: this.interfaceIds, protection: this.protection(planes), stackHeightM,
      baseAirflow: this.airflow(), nightEligibleOpeningFraction: 1, startupByMode: { TH_B: startAt(roomsInBbioC), TH_C: startAt(ROOMS_AT_START_C), TH_D: startAt(ROOMS_AT_START_C) } }
    reader.mapped.add('SUNLIT_SPACE', 'A sunlit unheated space, such as a veranda: its floor, its outer walls with their glass, masks and openings, and what of the building faces it. It has a temperature of its own for each hour, from 10 °C at the start (Annexe III §§5.3 and 5.4). ' +
      'The walls, windows and thermal bridges beside it lose heat to it and get their sun through its glass. The windows beside it are not counted among those that people open to the open air (§5.13.1).', 1)
    return declared
  }

  private plane(face: XmlNode, i: number): SolarizedBufferPlane {
    const { reader } = this, where = 'Paroi_Ext_ET[' + (i + 1) + ']', read = (name: string) => reader.number(face, name, where)
    const share = (name: string) => {
      const value = read(name)
      return value >= 0 && value <= 1 ? value : reader.invalid(where + '/' + name + ' is not a share from 0 to 1.')
    }
    const areaM2 = read('Aue'), uValueWPerM2K = read('Uue'), inclinationDegrees = read('Beta')
    if (areaM2 < 0 || uValueWPerM2K < 0) reader.invalid(where + ' has a negative area or U-value.')
    if (!(inclinationDegrees >= 0 && inclinationDegrees <= 90) && inclinationDegrees !== 180) reader.unsupported(where + ' of a sunlit space has tilt ' + inclinationDegrees + '°. Its walls go from 0° to 90° (Annexe III Tableau 14), and one that looks straight down has 180° (AMB-605).')
    if (inclinationDegrees === 180) {
      reader.approximated.add('SUNLIT_SPACE_FACE_DOWN', 'Outer surfaces of a sunlit unheated space that look straight down, over the open air. The method gives them no direct, diffuse or reflected sun (Annexe III Eqs. 7 to 10), so they only lose heat. ' +
        'Tableau 14 ends at 90° and the calculation of the sun at 180° (AMB-605).', 1)
    }
    const lightUnprotected = share('Tle_sp')
    return { id: this.id + '-face-' + (i + 1), areaM2, uValueWPerM2K, inclinationDegrees,
      // §3.2.2: Alpha runs clockwise from the south, and the declaration from the north.
      azimuthDegrees: (((read('Alpha') + 180) % 360) + 360) % 360,
      solarUnprotected: share('Swe_sp'), solarProtected: share('Swe_ap'), lightUnprotected, lightProtected: share('Tle_ap'), maximumOpeningRatio: share('Rouv_max'),
      environment: { revealNearMask: { kind: 'none' }, bareLight: { kind: 'declared-integrated', tliSp: lightUnprotected, tlidSp: 0 },
        baySolar: { exposure: 'EXTERIOR_AIR', bSolar: 1, ...reader.masksOf(face, where) } } } as unknown as SolarizedBufferPlane
  }

  private protection(planes: readonly SolarizedBufferPlane[]): SolarizedBufferDeclaration['protection'] {
    const { item, reader } = this, blinds = reader.choice(item, 'Is_Protected', [0, 1], field)
    if (blinds === undefined) reader.invalid(field + '/Is_Protected is not 0 or 1.')
    if (blinds === 0) {
      if (planes.some(plane => plane.solarProtected !== plane.solarUnprotected || plane.lightProtected !== plane.lightUnprotected)) {
        reader.approximated.add('SUNLIT_SPACE_BLINDS', 'A sunlit space without blinds (Is_Protected 0, Annexe III Tableau 15), although its glass has other factors with blinds. It is calculated without them, so those factors are not used.', 1)
      }
      return { location: 'NONE', windLimitMetersPerSecond: 0 }
    }
    const outside = reader.choice(item, 'Protet_ext', [0, 1], field)
    if (outside === undefined) reader.invalid(field + '/Protet_ext is not 0 or 1.')
    if (outside === 0) return { location: 'INTERIOR', windLimitMetersPerSecond: 0 }
    const limit = reader.optional(item, 'Vventc_lim')
    return limit !== undefined && limit > 0 ? { location: 'EXTERIOR', windLimitMetersPerSecond: limit }
      : reader.unsupported('A sunlit space (Espace_Tampon_Solarise) has outside blinds without a wind limit (Vventc_lim). Annexe III Tableau 15 gives no value for it.')
  }

  /** §5.4.3.3.1.4. The published format does not say which way round Def_Qv_et_base reads, so the flow itself decides. */
  private airflow(): SolarizedBufferDeclaration['baseAirflow'] {
    const { item, reader } = this, written = reader.optional(item, 'Qv_et_base')
    reader.choice(item, 'Def_Qv_et_base', [0, 1])
    if (written !== undefined && written > 0) return { kind: 'DECLARED', cubicMetersPerHour: written }
    reader.approximated.add('SUNLIT_SPACE_AIR', 'The file gives no airflow above 0 for a sunlit space that is shut. It has the default of the method, 1 m³/h for each m² of its floor (Annexe III p. 126, AMB-246).', 1)
    return { kind: 'SOURCE_1_M3_PER_H_M2' }
  }
}

interface Linked { readonly linkedGroupIds: readonly string[] }
type Placed = { readonly id: string, readonly groupId?: string } | { readonly id: string, readonly groupIds: readonly string[] }
/** A building with only the sunlit spaces that touch one of these groups, each with only their surfaces around it. One that also touches another group keeps that link (AMB-371). */
export function withSunspacesOf<T extends { readonly solarizedBuffers?: readonly (Linked & { readonly interfaceIds: readonly string[] })[], readonly envelope: object }>(building: T, groupIds: readonly string[]): T {
  const { solarizedBuffers = [], ...rest } = building, surfaces = (Object.values(building.envelope) as unknown[]).flatMap(items => Array.isArray(items) ? items as Placed[] : [])
  const mine = new Set(surfaces.filter(item => ('groupIds' in item ? item.groupIds : [item.groupId]).some(id => groupIds.includes(id!))).map(({ id }) => id))
  const own = solarizedBuffers.filter(space => space.linkedGroupIds.some(id => groupIds.includes(id))).map(space => ({ ...space, interfaceIds: space.interfaceIds.filter(id => mine.has(id)) }))
  return { ...rest, ...(own.length ? { solarizedBuffers: own } : {}) } as unknown as T
}
/** Whether a sunlit space touches a group that is not one of these. */
export function reachesFurther({ solarizedBuffers = [] }: { readonly solarizedBuffers?: readonly Linked[] }, groupIds: readonly string[]): boolean {
  return solarizedBuffers.some(space => space.linkedGroupIds.some(id => !groupIds.includes(id)))
}
