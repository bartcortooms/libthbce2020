// Write the envelope of one single-family house as the thermal input of an RSEE, the counterpart of
// rsee.ts. The file holds what the Th-B calculation uses and nothing else: no equipment, no party,
// no life-cycle part and none of this library's results, which are not those of the official engine.
//
// Every property of an element is asked for by name. One which this writer does not know refuses the
// export, so that nothing of the declaration is left out without a line in the report.
import type { BioclimaticDeclaration } from './house.js'
import { getDailyInertiaParameters } from './method/core/building/thermal-inertia.js'
import { OccupancyCalculator } from './method/core/internal-gains/occupancy-calculator.js'
import { calculateOpaqueSurfaceFactor, opaqueSolarAbsorptance, type OpaqueSurfaceColorClass } from './method/core/solar/opaque-surface-solar.js'
import type { WattsPerSquareMeterKelvin } from './method/utils/units.js'
import type { RseeEffect } from './rsee-account.js'

/** The house holds something which the file cannot say, or which this writer does not know. */
export class RseeExportError extends Error {
  /** Where in the declaration, such as `building.envelope.windows[2].pmType`. */
  readonly path: string
  constructor(path: string, message: string) {
    super(path + ': ' + message)
    this.name = 'RseeExportError'
    this.path = path
  }
}

/** One line of the export report. `code` is stable; `message` explains in English. */
export interface RseeExportNote {
  readonly code: string
  readonly message: string
  /** Number of elements concerned. */
  readonly count?: number
  /** Whether a calculation from the file can differ from the Th-B results of the declaration because of this line. */
  readonly effect: Extract<RseeEffect, 'none' | 'direction-unknown'>
}

export interface RseeExport {
  readonly xml: string
  readonly report: {
    /** Written with the value the calculation uses. */
    readonly written: readonly RseeExportNote[]
    /** Written in another form than the declaration has it. */
    readonly approximated: readonly RseeExportNote[]
    /** In the declaration, or expected in a complete study, and not in the file. */
    readonly omitted: readonly RseeExportNote[]
  }
}

// The edition of the engine input whose fields are written. It is a format, not the tool that wrote the file.
const edition = '2025.E1.0.0'
const bearings: Record<string, number> = { S: 0, SW: 45, W: 90, NW: 135, N: 180, NE: 225, E: 270, SE: 315, H: 0 }

type Item = Record<string, unknown>
type Leaf = string | number

// The schema of the engine input requires the fields below, also where the Th-B calculation has no use for them. 0 is "none" or "not applicable".
/** The factors of the decree for wood and heat networks. Status 0: the project asks for no others. */
const energyFactors = { Statut_PEF_Projet: 0, PEF_bois: 1, PEF_rdch: 1 }
/** Mode 0 is Th-B alone: the file has no equipment for the other two. */
const run = { Mode: 0, Avec_Clim_Fictive: 0, Option_Sensibilite: 0 }
const noNetwork = { Type_Reseau: 0, Is_Reseau_Classe: 0, RatENR_rdch: 0 }
const noEquipment = { Type_Pgrm_Ch: 0, Type_Pgrm_Fr: 0, Bois_Energie: 0, Is_Reseau_Ch: 0, Contenu_CO2_Reseau_Ch: 0, Is_Reseau_Fr: 0, Contenu_CO2_Reseau_Fr: 0 }
/** A surface without plants. */
const noPlants = { Is_Vegetalise: 0, T_Simul_Deb_V: 0, T_Simul_Fin_V: 0, Sfc_Vk: 0, Sfe_Vk: 0 }
/** A study file numbers the departments 1 to 9 without a zero, and Corsica as 99 (Corse-du-Sud) and 100 (Haute-Corse). */
const departmentInFile = (department: string) => ({ '2A': '99', '2B': '100' })[department] ?? department.replace(/^0/, '')

const leaves = (record: Record<string, Leaf>) => Object.entries(record).map(([name, value]) => `<${name}>${value}</${name}>`).join('')
const collection = (name: string, items: readonly string[]) => `<${name}>${items.join('')}</${name}>`
const isRecord = (value: unknown): value is Item => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Reads a record and refuses at the end what nobody asked for. */
class Reader {
  private readonly asked = new Set<string>()
  private readonly record: Item
  readonly path: string
  constructor(value: unknown, path: string) {
    if (!isRecord(value)) throw new RseeExportError(path, 'a record is expected.')
    this.record = value
    this.path = path
  }

  fault(name: string, message: string) { return new RseeExportError(this.path + '.' + name, message) }

  optional(name: string): unknown {
    this.asked.add(name)
    return this.record[name]
  }

  number(name: string): number {
    const value = this.optional(name)
    if (typeof value !== 'number' || !Number.isFinite(value)) throw this.fault(name, 'a finite number is expected.')
    return value
  }

  /** The value when it is one of `allowed`. */
  one<T extends string | number | boolean | undefined>(name: string, ...allowed: T[]): T {
    const value = this.optional(name)
    if (!allowed.includes(value as T)) throw this.fault(name, JSON.stringify(value) + ' cannot be written in an RSEE.')
    return value as T
  }

  list(name: string): unknown[] {
    const value = this.optional(name)
    if (value === undefined) return []
    if (!Array.isArray(value)) throw this.fault(name, 'a list is expected.')
    return value
  }

  child(name: string): Reader { return new Reader(this.optional(name), this.path + '.' + name) }

  /** Labels and provenance: known, and not written. */
  skip(...names: string[]) { for (const name of names) this.asked.add(name) }

  done() {
    const left = Object.keys(this.record).filter(name => this.record[name] !== undefined && !this.asked.has(name))
    if (left.length) throw this.fault(left[0]!, 'this property has no counterpart in the RSEE export.')
  }
}

/** A screen against glare comes beside a first protection only. */
function screenOf(bay: Reader, family: unknown): 0 | 1 {
  if (family === undefined) bay.one('hasSecondPM', false, undefined)
  return family !== undefined && bay.one('hasSecondPM', false, true, undefined) === true ? 1 : 0
}

function openingHeightOf(stack: Reader): number {
  const kind = stack.one('kind', 'GENERAL', 'INDIVIDUAL_HOUSING', 'OFFICIAL_INPUT_FILE')
  if (kind === 'INDIVIDUAL_HOUSING') return Math.min(stack.number('sharedDwellingOpeningSpan'), 15)
  if (kind === 'OFFICIAL_INPUT_FILE') return stack.number('enteredHttf')
  return stack.optional('heightInFile') === undefined ? 1.5 : stack.number('heightInFile')
}

/**
 * Write the envelope-only thermal input of a study file (RSEE) for one single-family house. The
 * result can be opened again with `importRsee`. It is not a regulatory filing: see docs/rsee.md.
 * Throws an RseeExportError rather than leave out a part of the envelope.
 */
export function exportRsee(declaration: BioclimaticDeclaration): RseeExport {
  const written: RseeExportNote[] = [], approximated: RseeExportNote[] = [], omitted: RseeExportNote[] = []
  const building = new Reader(declaration?.building, 'building')
  const site = building.child('location')
  const department = site.optional('department')
  if (typeof department !== 'string') throw site.fault('department', 'the file places a house by its department. Declare it.')
  const altitude = site.number('altitude')
  // Annexe III §3.1.3.4: up to 400 m, up to 800 m, above.
  const altitudeClass = altitude <= 400 ? 0 : altitude <= 800 ? 1 : 2

  const zones = building.list('zones')
  if (zones.length !== 1) throw building.fault('zones', 'one zone is written, this building has ' + zones.length + '.')
  const zone = new Reader(zones[0], 'building.zones[0]')
  zone.one('usage', 1)
  const dwelling = zone.child('dwellingInfo')
  dwelling.one('numberOfDwellings', 1)
  const pressure = zone.child('infiltrationGeometry')
  pressure.one('pressureHeightBand', 'BELOW_15_M')
  pressure.one('winterTraversant', true)
  const zoneHeight = pressure.number('hZone')
  const cooled = zone.one('isCooled', true, false)
  const groups = zone.list('groups')
  if (groups.length !== 1) throw zone.fault('groups', 'one thermal group is written, this zone has ' + groups.length + '.')
  const group = new Reader(groups[0], 'building.zones[0].groups[0]')
  const area = group.number('area'), volume = group.number('volume')
  group.one('heatingSetpoint', 19)
  group.one('coolingSetpoint', 26)

  const inertiaClass = group.one('inertiaClass', 0, 1, 2, 3, 4, 5)
  let customDaily: { amqSurf: number, cmqSurf: number } | undefined
  if (inertiaClass === 0) {
    const custom = group.child('customInertia')
    customDaily = { amqSurf: custom.number('Amq_surf'), cmqSurf: custom.number('Cmq_surf') }
    custom.done()
  }
  const { amqSurf, cmqSurf } = getDailyInertiaParameters(inertiaClass, customDaily)
  // Class 1 of the sequential and of the annual inertia adds nothing to the daily one (Annexe III Tableau 54 and p. 313).
  const inertia = { Index: 1, Type_Inertie_Quotidienne: inertiaClass, Amq_surf: amqSurf, Cmq_surf: cmqSurf,
    Type_Inertie_Sequentielle: 1, Ams_surf: amqSurf, Cms_surf: cmqSurf, Type_Inertie_Annuelle: 1, Ama_surf: amqSurf, Cma_surf: cmqSurf }

  // Annexe III §5.13.3.2.3: 1.5 m in the general case, and the real height of a house above 4 m, up to 15 m.
  const stack = group.child('openingStackHeight')
  const openingHeight = openingHeightOf(stack)
  stack.done()
  group.skip('windowSpan')
  const toUnheated = group.optional('windowsToUnheatedSpaces') !== undefined
  const ventilation = group.list('residentialBbioVentilationSystems')
  if (ventilation.length !== 1) throw group.fault('residentialBbioVentilationSystems', 'one conventional hygiene airflow is written.')
  const air = new Reader(ventilation[0], group.path + '.residentialBbioVentilationSystems[0]')
  const hygieneFlow = air.number('hygieneFlow')
  air.skip('systemId', 'groupId')
  air.done()

  const envelope = building.child('envelope')
  envelope.one('windExposure', 'average', undefined)
  const uniformQ4 = envelope.optional('q4PaSurf'), zoneQ4 = zone.optional('effectiveQ4PaSurf')
  const q4 = zoneQ4 ?? uniformQ4
  if (uniformQ4 !== undefined && zoneQ4 !== undefined) throw envelope.fault('q4PaSurf', 'the airtightness is given for the envelope and for the zone.')
  if (typeof q4 !== 'number' || !Number.isFinite(q4)) throw envelope.fault('q4PaSurf', 'one airtightness Q4Pa-surf is expected.')
  if (envelope.list('pointThermalBridges').length) throw envelope.fault('pointThermalBridges', 'point thermal bridges are not written.')

  // An unheated space is a reduction factor b, shared by the surfaces which have the same one.
  const buffers = new Map<number, number>()
  const bufferOf = (b: number) => {
    let index = buffers.get(b)
    if (index === undefined) buffers.set(b, index = buffers.size + 1)
    return index
  }

  let masked = 0
  /** Horizon masks, overhang and side fins of one element. */
  function masksOf(owner: Reader): string {
    const parts: string[] = []
    owner.list('azimuthalMasks').forEach((value, i) => {
      const mask = new Reader(value, owner.path + '.azimuthalMasks[' + i + ']')
      const season: Record<string, number> = mask.one('kind', 'permanent', 'deciduous') === 'permanent' ? { Vegetation: 0, Debut_Vegetation: 0, Fin_Vegetation: 0 }
        : { Vegetation: 1, Debut_Vegetation: mask.number('vegetationStart'), Fin_Vegetation: mask.number('vegetationEnd') }
      const horizon = mask.list('horizon')
      if (horizon.length !== 36 || horizon.some(angle => typeof angle !== 'number' || !Number.isFinite(angle))) throw mask.fault('horizon', '36 heights are expected.')
      mask.done()
      parts.push(`<Masque_Lointain_Azimutal>${leaves({ Index: parts.length + 1, Gamma: horizon.join(' '), ...season })}</Masque_Lointain_Azimutal>`)
    })
    const near = owner.list('nearMasks').map((value, i) => new Reader(value, owner.path + '.nearMasks[' + i + ']'))
    const kinds = near.map(mask => mask.one('kind', 'horizontal-head', 'vertical-left', 'vertical-right'))
    if (new Set(kinds).size < kinds.length) throw owner.fault('nearMasks', 'one overhang and one fin on each side are written.')
    near.forEach((mask, i) => {
      const depth = mask.number('depth'), clearance = mask.number('clearance'), Index = parts.length + 1
      if (kinds[i] === 'horizontal-head') {
        // The record has no width: the fins of the same element hold it.
        mask.skip('width', 'engineeringAssumption')
        parts.push(`<Masque_Horizontal>${leaves({ Index, Dhm: depth, Dhp: clearance, hp_b: mask.number('height') })}</Masque_Horizontal>`)
      } else if (kinds[i] === 'vertical-left') parts.push(`<Masque_Vert_Gauche>${leaves({ Index, Dvg: depth, Dpg: clearance, lp_b: mask.number('width') })}</Masque_Vert_Gauche>`)
      else parts.push(`<Masque_Vert_Droite>${leaves({ Index, Dvd: depth, Dpd: clearance, lp_b: mask.number('width') })}</Masque_Vert_Droite>`)
      mask.done()
    })
    if (parts.length) masked++
    return collection('Masque_Collection', parts)
  }

  const alphaOf = (owner: Reader): number => {
    const value = owner.optional('orientation')
    if (value === undefined) return 0
    const alpha = typeof value === 'number' ? value : bearings[value as string]
    if (alpha === undefined || !Number.isFinite(alpha)) throw owner.fault('orientation', 'a compass letter or an angle is expected.')
    return alpha
  }

  /** The U-value of a wall in the ground holds the soil. It receives neither sun nor sky. */
  const inGround = (wall: Reader): boolean => {
    if (wall.optional('opaqueSolar') === undefined) return false
    const solar = wall.child('opaqueSolar')
    if (solar.optional('exposure') !== 'NOT_EXPOSED') return false
    solar.one('reason', 'GROUND_CONTACT')
    solar.done()
    return true
  }
  // Opaque surfaces. Type_Paroi_Inclk is the heat-flow class of U: 1 vertical, 2 upward, 3 downward.
  const opaque: string[] = []
  let coloured = 0, grounded = 0, buffered = 0
  /** What a surface outdoors takes of the sun. */
  /** The plants of a surface, or none. Without factors of their own for the summer comfort they have those of the Bbio. */
  function plantsOf(solar: Reader, source: string) {
    if (source !== 'VEGETATED') return noPlants
    const sfC = solar.number('vegetatedSfC')
    return { Is_Vegetalise: 1, T_Simul_Deb_V: solar.number('vegetationStart'), T_Simul_Fin_V: solar.number('vegetationEnd'), Sfc_Vk: sfC,
      Sfe_Vk: solar.optional('vegetatedSfE') === undefined ? sfC : solar.number('vegetatedSfE') }
  }
  function exposed(item: Reader, u: number) {
    if (item.optional('opaqueSolar') === undefined) throw item.fault('opaqueSolar', 'the solar exposure of the surface is expected.')
    let sfC, sfE
    const exposure = item.child('opaqueSolar')
    exposure.one('exposure', 'EXTERIOR')
    exposure.one('bSolar', 1)
    const source = exposure.one('factorSource', 'COLOR_CLASS', 'DECLARED', 'VEGETATED'), plants = plantsOf(exposure, source)
    if (source === 'COLOR_CLASS') {
      // Annexe IV Formulas 259–260 and Tables 66–67, with the U-value the calculation uses.
      const colour = exposure.one<OpaqueSurfaceColorClass>('colorClass', 'CLAIR', 'MOYEN', 'SOMBRE', 'NOIR')
      sfC = calculateOpaqueSurfaceFactor(colour, u as WattsPerSquareMeterKelvin, item.path)
      sfE = opaqueSolarAbsorptance(colour) * (u / (1 + 0.03 * u)) * 0.07
      coloured++
    } else {
      sfC = exposure.number('sfC')
      sfE = exposure.optional('sfE') === undefined ? sfC : exposure.number('sfE')
    }
    const masks = masksOf(exposure)
    exposure.done()
    return { sfC, sfE, masks, plants }
  }
  /** Annexe IV §§1.4.3 and 4.3.1.2.3: the U of a floor over a crawl space holds the crawl space and the ground, so it is written like a slab. */
  function overCrawlSpace(type: string | undefined, item: Reader) {
    return type === 'UNHEATED_SPACE' && item.optional('bufferSpaceId') === undefined && item.optional('bFactor') === 1
  }
  function surface(value: unknown, path: string, kind: 1 | 2 | 3) {
    const item = new Reader(value, path)
    const u = item.number('uValue'), size = item.number('area')
    const beta = kind === 3 ? 180 : item.number('inclination')
    if (kind === 3) item.optional('inclination')
    if (kind === 1 ? !(beta > 0 && beta <= 90) : kind === 2 && !(beta >= 0 && beta < 90)) throw item.fault('inclination', beta + '° cannot be written for this kind of surface.')
    let sfC = 0, sfE = 0, buffer = 0, masks = collection('Masque_Collection', []), plants: Record<string, number> = noPlants
    const type = kind === 3 ? item.one('type', 'GROUND_CONTACT', 'EXTERIOR', 'UNHEATED_SPACE') : undefined
    const declared = item.optional('declaredEffectiveBoundary')
    item.optional('opaqueSolar')
    if (declared !== undefined) {
      const boundary = item.child('declaredEffectiveBoundary')
      boundary.one('kind', 'DECLARED_EFFECTIVE')
      const own = plantsOf(boundary, boundary.one('factorSource', 'DECLARED', 'VEGETATED'))
      const b = boundary.number('bTherm'), bSolar = boundary.number('bSolar'), bSky = boundary.number('bVoute')
      sfC = boundary.number('sfC')
      sfE = boundary.optional('sfE') === undefined ? sfC : boundary.number('sfE')
      if (b === 1 && bSolar === 1 && bSky === 1) {
        masks = masksOf(boundary)
        plants = own
      }
      else if (bSolar === 0 && bSky === 0) {
        // Annexe III §5.17: a surface to an unheated space receives neither sun nor sky.
        boundary.skip('azimuthalMasks', 'nearMasks')
        buffer = bufferOf(b)
        buffered++
        sfC = sfE = 0
      } else throw boundary.fault('bSolar', 'a surface outdoors (three factors of 1) or facing an unheated space (no sun, no sky) can be written.')
      boundary.done()
    } else if (kind === 1 ? inGround(item) : type === 'GROUND_CONTACT' || overCrawlSpace(type, item)) {
      grounded++
      item.one('bFactor', 1, undefined)
    } else if (type === 'UNHEATED_SPACE') throw item.fault('type', 'the factors of the unheated space are expected.')
    else {
      const sun = exposed(item, u)
      sfC = sun.sfC
      sfE = sun.sfE
      masks = sun.masks
      plants = sun.plants
    }
    item.skip('id', 'name', 'groupId', 'perimeter', 'underAttic', 'bufferSpaceId', 'bFactor')
    const alpha = alphaOf(item)
    item.done()
    opaque.push(`<Paroi_Opaque>${leaves({ Index: opaque.length + 1, Alpha: alpha, Beta: beta, Ak: size, Type_Paroi_Inclk: kind, Uk: u,
      Sf_ck: sfC, Sf_ek: sfE, ...plants, Id_Et: buffer })}${masks}</Paroi_Opaque>`)
  }
  envelope.list('walls').forEach((item, i) => surface(item, 'building.envelope.walls[' + i + ']', 1))
  envelope.list('roofs').forEach((item, i) => surface(item, 'building.envelope.roofs[' + i + ']', 2))
  envelope.list('floors').forEach((item, i) => surface(item, 'building.envelope.floors[' + i + ']', 3))

  // Bays.
  const noise = building.optional('noiseZone')
  let protections = 0, assumedLimits = 0, noisiest = 1
  const bays = envelope.list('windows').map((value, i) => {
    const bay = new Reader(value, 'building.envelope.windows[' + i + ']')
    bay.one('type', 'window', undefined)
    const beta = bay.number('inclination'), u = bay.number('uValue')
    if (!(beta >= 0 && beta <= 90)) throw bay.fault('inclination', 'bays between 0° and 90° are written.')
    const factors = bay.child('assembledSolarFactors'), c = factors.child('c'), e = factors.child('e'), light = bay.child('bareLight')
    light.one('kind', 'declared-integrated')
    const reveal = bay.child('revealNearMask')
    reveal.one('kind', 'none')
    const solar = bay.child('baySolar')
    solar.one('exposure', 'EXTERIOR_AIR')
    solar.one('bSolar', 1)
    const own = bay.optional('noiseZone') ?? noise
    if (own !== 'BR1' && own !== 'BR2' && own !== 'BR3') throw bay.fault('noiseZone', 'a noise class BR1, BR2 or BR3 is expected.')
    const share = bay.number('aouvMaxFraction')
    const family = bay.one('pmType', 'volet', 'store_enroulable', undefined)
    // A tilt between 30° and 60° mixes a vertical and a horizontal U-value (Annexe III Eq. 207). Both are the finished one.
    const record: Record<string, Leaf> = { Index: i + 1, Alpha: alphaOf(bay), Beta: beta, Ab: bay.number('area'), Type_volume: 1, Type_Baie: 2,
      Usp_Vert: u, Usp_Horiz: u, Sw1_sp_c: c.number('sw1'), Sw2_sp_c: c.number('sw2'), Sw3_sp_c: c.number('sw3'),
      Sw1_sp_e: e.number('sw1'), Sw2_sp_e: e.number('sw2'), Sw3_sp_e: e.number('sw3'), Tli_sp: light.number('tliSp'), Tlid_sp: light.number('tlidSp'),
      Id_Et: 0, Loc_Occ_Pass: 0, PM2: screenOf(bay, family), Exp_BR: Number(own.slice(2)), Baie_ouvrable: share > 0 ? 1 : 0, Valeur_Saisie_Defaut_Rouvmax: 1,
      Rouv_Max: share, Has_Gestion_Auto_Ouverture: 0, Valeur_Declaree_Defaut_Ouverture_Baie_Auto: 0, Type_Ouvrant: 0, Type_Horl: 0, Detec_Pres: 0 }
    noisiest = Math.max(noisiest, Number(own.slice(2)))
    // Nothing closes before the glass, so the closed window is the open one.
    if (family === undefined) Object.assign(record, { Choix_PM_GPM: 0, Typo_Permea_PM: 5, Prot_Ext: 0, Uap_Vert: u, Uap_Horiz: u,
      Sw1_ap: c.number('sw1'), Sw2_ap: c.number('sw2'), Sw3_ap: c.number('sw3'), Tli_ap: light.number('tliSp'), Tlid_ap: light.number('tlidSp') })
    else {
      protections++
      const automatic = bay.one('gpmControl', 'manual', 'auto') === 'auto'
      // 1–3 shutter, 4–6 roller blind: automatic, manual, manual motorised (Annexe III §5.9.3.2.5).
      const mode = automatic ? 1 : bay.one('pmMotorized', true, false) ? 3 : 2
      const exterior = family === 'volet' || bay.one('pmStoreIsExterior', true, false)
      const closed = bay.number('uValueWithPM'), shade = bay.child('protectedAssembledSolarFactors'), p = shade.child('c'), closedLight = bay.child('protectedLightTransmission')
      // The engine input has one set of closed factors. Th-B uses the one of condition C.
      shade.skip('e')
      Object.assign(record, { Choix_PM_GPM: (family === 'volet' ? 0 : 3) + mode, Typo_Permea_PM: bay.one('pmAirPassageClass', 0, 1, 2, 3, 4), Prot_Ext: exterior ? 1 : 0,
        Uap_Vert: closed, Uap_Horiz: closed, Sw1_ap: p.number('sw1'), Sw2_ap: p.number('sw2'), Sw3_ap: p.number('sw3'),
        Tli_ap: closedLight.number('global'), Tlid_ap: closedLight.number('diffuse') })
      for (const part of [shade, p, closedLight]) part.done()
      if (automatic) {
        const clock = bay.one('gpmClockType', 0, 1, 2), settings = bay.child('gpmAutoController')
        Object.assign(record, { Type_Horl: clock, Detec_Pres: bay.one('pmDetecPres', true, false) ? 1 : 0, Eclim_Auto: settings.number('eclimAutoLux'),
          Temp_Op_Limh_Auto: settings.number('tophLimHighC'), Temp_Op_Limb_Auto: settings.number('tophLimLowC') })
        assumedLimits += Number(settings.one('temperaturesAssumed', undefined, true) === true)
        if (settings.optional('vventlimAutoMs') !== undefined) record.Vvent_Lim_Auto = settings.number('vventlimAutoMs')
        settings.done()
        if (clock === 2) {
          // Figure 29: the first then the last day hour, each for winter, mid-season and summer.
          const day = bay.child('gpmDaySchedule'), seasons = ['winter', 'mid', 'summer'].map(name => day.child(name))
          record.M_Horl_Jour = [seasons.map(item => item.number('startHour')).join(' '), seasons.map(item => item.number('endHour')).join(' ')].join(' ;')
          day.done()
        }
      }
    }
    const masks = masksOf(solar)
    // The type of opening is a word here. The ratio written above is what the calculation uses.
    bay.skip('id', 'name', 'groupId', 'openingType', 'frameFactor')
    for (const part of [c, e, factors, light, reveal, solar, bay]) part.done()
    return `<Baie>${leaves(record)}${masks}</Baie>`
  })

  // Linear thermal bridges. Is_Detail_Calcul reads the other way round: 0 is a bridge with its own orientation.
  const bridges = envelope.list('linearThermalBridges').map((value, i) => {
    const bridge = new Reader(value, 'building.envelope.linearThermalBridges[' + i + ']')
    const radiation = bridge.child('radiation'), b = bridge.number('bFactor')
    const detailed = radiation.one('mode', 'SIMPLIFIED', 'DETAILED') === 'DETAILED'
    const sfC = radiation.number('sfC'), sfE = radiation.optional('sfE') === undefined ? sfC : radiation.number('sfE')
    let buffer = 0, masks = collection('Masque_Collection', []), geometry = { Alpha: 0, Beta: 90 }
    if (detailed) {
      geometry = { Alpha: radiation.number('annexAzimuth'), Beta: radiation.number('inclination') }
      const exposure = radiation.child('exposure')
      if (exposure.one('kind', 'EXTERIOR', 'NON_SOLAR_BUFFER') === 'NON_SOLAR_BUFFER') {
        exposure.skip('bufferId')
        if (exposure.number('bEtNs') !== b) throw exposure.fault('bEtNs', 'the same factor b as the bridge is expected.')
        buffer = bufferOf(b)
      }
      exposure.done()
      if (radiation.optional('masks') !== 'NONE') {
        const held = radiation.child('masks')
        held.one('kind', 'AZIMUTHAL', 'NEAR_AND_AZIMUTHAL')
        held.skip('profile')
        masks = masksOf(held)
        held.done()
      }
    }
    if (buffer === 0 && b !== 1) throw bridge.fault('bFactor', 'an exterior bridge has a factor b of 1.')
    radiation.done()
    bridge.skip('id', 'name', 'groupIds', 'type', 'ratioPsiBoundary')
    const psi = bridge.number('psiValue'), length = bridge.number('length')
    bridge.done()
    return `<Lineaire>${leaves({ Index: i + 1, Is_Detail_Calcul: detailed ? 0 : 1, ...geometry, Ll: length, Psil: psi, Sf_cl: sfC, Sf_el: sfE, Id_Et: buffer })}${masks}</Lineaire>`
  })

  // What describes the declaration and not the house.
  site.skip('climateZone', 'latitude', 'longitude', 'timeZone', 'postalCode')
  dwelling.skip('averageDwellingArea', 'numberOfMainRooms')
  zone.skip('id', 'name', 'isHeated')
  group.skip('id', 'name', 'zoneId', 'height')
  building.skip('id', 'name', 'regulatoryReferenceSurface')
  for (const part of [site, dwelling, pressure, group, zone, envelope, building]) part.done()

  written.push({ code: 'SITE', effect: 'none', message: 'Department ' + department + ', which gives the climate zone.' })
  written.push({ code: 'GROUP', effect: 'none', message: 'Habitable area, volume, daily inertia, airtightness Q4Pa-surf, conventional hygiene airflow, opening height and zone height.' })
  written.push({ code: 'OPAQUE', effect: 'none', count: opaque.length, message: 'Walls, roofs and floors: area, orientation, tilt, U-value and solar factors.' })
  written.push({ code: 'BAYS', effect: 'none', count: bays.length, message: 'Bays: area, orientation, tilt, U-value, solar factors, light transmission, openable share and noise class.' })
  if (protections) written.push({ code: 'PROTECTIONS', effect: 'none', count: protections, message: 'Shutters and roller blinds: closed U-value, solar factors, light transmission, air-passage class and management.' })
  if (bridges.length) written.push({ code: 'BRIDGES', effect: 'none', count: bridges.length, message: 'Linear thermal bridges: length, ψ and solar factors.' })
  if (masked) written.push({ code: 'MASKS', effect: 'none', count: masked, message: 'Elements with a horizon mask, an overhang or side fins.' })
  if (buffered) written.push({ code: 'BUFFER_SURFACES', effect: 'none', count: buffered, message: 'Surfaces facing an unheated space, with its reduction factor b and no sun.' })

  approximated.push({ code: 'ALTITUDE_CLASS', effect: 'none', message: 'The file holds an altitude class (' + ['up to 400 m', 'above 400 m up to 800 m', 'above 800 m'][altitudeClass] +
    ') and not the ' + altitude + ' m of the house. The method corrects a conventional weather year by that class (Annexe III §3.1.3.4). A teaching climate uses the exact altitude.' })
  if (coloured) approximated.push({ code: 'COLOUR_CLASS', effect: 'none', count: coloured, message: 'Colours of walls and roofs, written as the solar factors which the calculation derives from them (Annexe IV Formulas 259–260).' })
  if (grounded) approximated.push({ code: 'GROUND_FLOOR', effect: 'none', count: grounded, message: 'Floors and walls in the ground, written by their equivalent U-value and without sun, as study files do for the floors.' })

  omitted.push({ code: 'EQUIPMENT', effect: 'none', message: 'All installed equipment: heating, hot water, ventilation units, photovoltaics. Bbio does not use it. Cep, Cep,nr and DH cannot be computed from this file.' })
  omitted.push({ code: 'RESULTS', effect: 'none', message: 'The results. In a study file they are those of the official engine, and this library is not that engine.' })
  omitted.push({ code: 'ADMINISTRATION', effect: 'none', message: 'Parties, address, permit date and life-cycle analysis. This file is not a regulatory filing.' })
  omitted.push({ code: 'COORDINATES', effect: 'none', message: 'Latitude and longitude, for which the file has no field. They place the sun of a teaching climate only.' })
  omitted.push({ code: 'INITIAL_STATE', effect: 'direction-unknown', message: 'The starting state of the year, for which the file has no field.' })
  if (toUnheated) omitted.push({ code: 'BUFFER_WINDOWS', effect: 'none', message: 'That a window towards an unheated space opens. It is written as a wall with the same loss. The published Bbio does not use it, the one closest to official results does.' })
  if (assumedLimits) omitted.push({ code: 'ASSUMED_LIMITS', effect: 'none', count: assumedLimits, message: 'That the temperature limits of automatic shutters are assumed. The file has them as settings of the control. The published calculation takes them in both cases, the one closest to official results does not (AMB-267).' })
  omitted.push({ code: 'SHAPE', effect: 'none', message: 'Names, plan and positions. The file is an inventory of surfaces and cannot be drawn.' })

  const attic = declaration.bbioFiling?.finishedAtticFloorAreaBelow1p8
  const occupants = OccupancyCalculator.calculateNadeq(1, area, 1)
  approximated.push({ code: 'REQUIRED_BY_THE_SCHEMA', effect: 'none', message: 'Fields which the format requires and the Th-B calculation does not use. No equipment, no network, no plants on walls, and the factors of the decree for primary energy. ' +
    'The number of people is that of the method in adults (Annexe III §4.1.3.6.3.1). The bays have the first type of opening, and their own ratio counts.' })
  approximated.push({ code: 'LONG_INERTIA', effect: 'none', message: 'The inertia over weeks and over the year: no more than the daily one. The declaration does not give it. It counts for DH, which cannot be computed from this file.' })
  approximated.push({ code: 'SUMMER_ZONE', effect: 'none', message: 'More than 10 km from the sea. The declaration does not say it. This calculation does not use it.' })
  if (attic === undefined) approximated.push({ code: 'FINISHED_ATTIC', effect: 'none', message: 'No finished attic floor below 1.8 m. The declaration does not say it. It counts for the maximum Bbio, Cep and Cep,nr only.' })

  const spaces = [...buffers].map(([b, Index]) => `<Espace_Tampon_Non_Solarise>${leaves({ Index, b_et_ns: b })}</Espace_Tampon_Non_Solarise>`)
  const groupXml = `<Groupe>${leaves({ Index: 1, SHAB: area, V: volume, Def_Httf: 0, Httf: openingHeight, Is_Hall: 0, Categorie_CE: 1, Is_Climatise: cooled ? 1 : 0, Qv_occ_BBIO: hygieneFlow,
    // The conventional airflow of a home is the same when nobody is there (§6.1.3).
    Qv_inocc_BBIO: hygieneFlow, SU: 0, S_combles: attic ?? 0, Delta_trav_surv: 1, Is_Surelevation_Clim: 0, Exp_BR_Groupe: noisiest, ...noEquipment })}` +
    collection('Paroi_opaque_Collection', opaque) + collection('Lineaire_Collection', bridges) + `<Inertie>${leaves(inertia)}</Inertie>` +
    `<Permeabilite>${leaves({ Index: 1, Valeur_Saisie_Defaut_Q4PaSurf: 1, Q4PaSurf: q4, id_echantillonnage_permea: 1, id_travaux_supplementaires: 0 })}</Permeabilite>` + collection('Baie_Collection', bays) + '</Groupe>'
  const zoneXml = `<Zone>${leaves({ Index: 1, Usage: 1, NB_logement: 1, Hauteur: 0, Hauteur_Zone: zoneHeight, Is_Traversant: 1, Nocc: occupants })}${collection('Groupe_Collection', [groupXml])}</Zone>`
  const xml = '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<!-- Written by libthbce2020, an unofficial and uncertified implementation of Th-BCE 2020. Envelope only: no equipment, no results. Not a regulatory filing. -->\n' +
    `<projet><RSET><Entree_Projet>${leaves({ Index: 1, Version: edition, ...energyFactors })}<Batiment_Collection><Batiment>${leaves({ Index: 1, ...noNetwork })}` +
    collection('Espace_Tampon_Collection', spaces) + collection('Zone_Collection', [zoneXml]) + '</Batiment></Batiment_Collection>' +
    `<Simu>${leaves({ Index: 1, ...run, Departement: departmentInFile(department), Zone_Ete_Int_Lit: 1, Altitude: altitudeClass })}</Simu></Entree_Projet></RSET></projet>\n`
  return { xml: xml.replace(/></g, '>\n<'), report: { written, approximated, omitted } }
}
