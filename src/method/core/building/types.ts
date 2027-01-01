import type { ThermalBridgeRadiation } from '../solar/thermal-bridge-radiation.js';
import type { AnnexAzimuthDegrees } from '../solar/orientation-conventions.js';
import type { WindowLights } from '../lighting/window-rooms.js';
import type { GpmDaySchedule } from '../solar/gpm-control.js';
import type { ManualVenetianThDOptics, VenetianOptics } from '../solar/manual-venetian-optics.js';
import type { GlazedNonSolarizedUnheatedBuffer } from './non-solarized-buffer-bay.js';
import type { NearMask } from '../solar/near-mask.js';
/**
 * Building model types for Th-BCE 2020
 * Represents the hierarchical structure: Building → Zones → Groups
 */

import type { SolarizedBufferDeclaration } from './solarized-buffer.js';

import { BufferSpace } from './buffer-space.js';
import { ClimateZone } from '../climate/types.js';
import { ThermalGroup } from '../types.js';
import type {
  DeclaredEffectiveOpaqueBoundary,
  OpaqueSurfaceSolarProperties,
} from '../solar/opaque-surface-solar.js';
import type {
  ExplicitAssembledBaySw,
  ExteriorAirBaySolarProperties,
} from '../solar/sw-components.js';
import type { ResolvedAtticBFactor } from './attic-b-factor.js';
import {
  SquareMeters,
  CubicMeters,
  CubicMetersPerHourPerSquareMeter,
  Meters,
  WattsPerSquareMeterKelvin,
  WattsPerMeterKelvin,
  WattsPerKelvin,
  Degrees,
} from '../../utils/units.js';

/**
 * Usage types for zones as defined in regulatory documents
 * Source: Annexe III Tableau 4, p. 57. Study files carry the same numbers.
 */
export enum UsageType {
  SINGLE_FAMILY_HOUSE = 1, // Maison individuelle et accolée
  COLLECTIVE_HOUSING = 2, // Logement collectif
  OFFICE = 3, // Bureaux
  PRIMARY_EDUCATION = 4, // Enseignement primaire
  SECONDARY_EDUCATION_DAY = 5, // Enseignement secondaire (partie jour)
  HIGHER_EDUCATION = 7, // Bâtiments universitaires d'enseignement et de recherche, enseignements atypiques
  RESTAURANT_ALL_DAY = 13, // Restaurants en continu, 18 heures par jour, 7 jours sur 7
  RESTAURANT_ONE_MEAL = 14, // Restaurants, 1 repas par jour, 5 jours sur 7
  RESTAURANT_TWO_MEALS_SEVEN_DAYS = 15, // Restaurants, 2 repas par jour, 7 jours sur 7
  RESTAURANT_TWO_MEALS_SIX_DAYS = 16, // Restaurants, 2 repas par jour, 6 jours sur 7
  SPORTS_FACILITY = 25, // Etablissements sportifs municipaux ou scolaires
  SCHOOL_CANTEEN_ONE_MEAL = 26, // Restaurants scolaires, 1 repas par jour, 5 jours sur 7
  SCHOOL_CANTEEN_THREE_MEALS = 27, // Restaurants scolaires, 3 repas par jour, 5 jours sur 7
  SHOP = 17, // Commerces
  LIBRARY = 6, // Médiathèques et bibliothèques
  HOTEL_NIGHT = 8, // Hôtels 0, 1 et 2 étoiles (partie nuit)
  LARGE_HOTEL_NIGHT = 9, // Hôtels 3, 4 et 5 étoiles (partie nuit)
  HOTEL_DAY = 10, // Hôtels 0, 1 et 2 étoiles (partie jour)
  LARGE_HOTEL_DAY = 11, // Hôtels 3, 4 et 5 étoiles (partie jour)
  DAY_NURSERY = 12, // Etablissements d'accueil de la petite enfance
  CHANGING_ROOMS = 18, // Vestiaires seuls
  CARE_HOME = 19, // Etablissements sanitaires avec hébergement
  HEALTH_NIGHT = 20, // Etablissements de santé (partie nuit)
  HEALTH_DAY = 21, // Etablissements de santé (partie jour)
  AIRPORT = 22, // Aérogares
  INDUSTRY_THREE_SHIFTS = 23, // Industries ou artisanats 3x8h
  INDUSTRY_DAY = 24, // Industries ou artisanats 8h à 18h
  PRIVATE_SPORTS_FACILITY = 28, // Etablissements sportifs privés
  // Additional types exist in full regulation
}

/** ✅ Tableau 4 (p. 57), « hébergement » 1: people sleep here. It changes the air between storeys (p. 146), the fans at night (p. 1000) and a sunlit space (p. 115). */
const WITH_BEDS: ReadonlySet<UsageType> = new Set([UsageType.SINGLE_FAMILY_HOUSE, UsageType.COLLECTIVE_HOUSING, UsageType.HOTEL_NIGHT, UsageType.LARGE_HOTEL_NIGHT, UsageType.CARE_HOME, UsageType.HEALTH_NIGHT]);
export const peopleSleepIn = (usage: UsageType): boolean => WITH_BEDS.has(usage);

/** The two uses with a sports hall, municipal or school (25) and private (28). Chapter 15 and Tableau 78 give them the same rooms. */
export const isSportsUse = (usage: UsageType): boolean => usage === UsageType.SPORTS_FACILITY || usage === UsageType.PRIVATE_SPORTS_FACILITY;

/** Regulatory basis carried by SREF (Annexe III §1.3.2). */
export type RegulatoryReferenceSurfaceBasis = 'SHAB' | 'SU';

/**
 * The declared extent to which a regulatory reference surface applies.
 *
 * A part calculation is intentionally named: silently treating a partial
 * surface as the whole building would corrupt every normalized indicator.
 */
export type RegulatoryReferenceSurfaceScope =
  | { kind: 'whole-building' }
  | { kind: 'building-part'; partId: string };

/** Trace back to the input document/system and exact field carrying SREF. */
export interface RegulatoryReferenceSurfaceProvenance {
  source: string;
  sourceField: string;
}

/**
 * Explicit regulatory SREF input.
 *
 * This is deliberately distinct from thermal/group floor areas. FAQ
 * RE2020-005 confirms that a heated volume can contain area that is not SHAB.
 * Bbio entry points require and validate this contract; thermal-only building
 * models may omit it.
 */
export interface RegulatoryReferenceSurface {
  value: SquareMeters;
  basis: RegulatoryReferenceSurfaceBasis;
  provenance: RegulatoryReferenceSurfaceProvenance;
  scope: RegulatoryReferenceSurfaceScope;
}

/** Authored noise-exposure class of a bay (Annexe III §5.11.1). */
export type NoiseZone = 'BR1' | 'BR2' | 'BR3';

/** Explicit uniform declaration or separately authored Window.noiseZone values. */
export type BuildingBayNoiseExposure = NoiseZone | { kind: 'per-bay' };

/**
 * Protected-bay air-passage class from Annexe III Table 40.
 *
 * Source class 5 ("no protection") is deliberately not part of this type:
 * an unprotected bay is represented by the absence of `pmType` and
 * `pmAirPassageClass`, not by a protected class with a special value.
 */
export type ProtectedPmAirPassageClass = 0 | 1 | 2 | 3 | 4;

/**
 * Building location information
 */
export interface Location {
  /** Climate zone for France (H1a-H3) */
  climateZone: ClimateZone;

  /** Altitude in meters above sea level */
  altitude: Meters;

  /** Caller-declared department code for regulatory coefficients. */
  department: string;

  /** Latitude in degrees, from −90 to 90, required for solar geometry. */
  latitude: Degrees;

  /** Longitude in degrees, from −180 to 180, required for solar geometry. */
  longitude: Degrees;

  /**
   * Optional identification metadata; never supplies missing physical site fields.
   */
  postalCode?: string;
}

/**
 * Zone within a building
 * Groups spaces with same usage and control
 */
export interface Zone {
  /** Unique identifier */
  id: string;

  /** Zone name */
  name: string;

  /** Usage type from regulatory list */
  usage: UsageType;

  /** Thermal groups within this zone */
  groups: ThermalGroup[];

  /** Total useful floor area in m² (sum of groups) */
  get area(): SquareMeters;

  /** Total volume in m³ (sum of groups) */
  get volume(): CubicMeters;

  /** Is this zone heated? */
  isHeated: boolean;

  /**
   * Is this zone cooled? (Has cooling equipment installed)
   * REQ-011: This affects Cep calculations but NOT Bbio
   * Bbio always calculates theoretical cooling needs regardless of equipment
   */
  isCooled: boolean;

  /**
   * REQ-023: effective Q4Pa_surf in m³/(h·m²), after applicable adjustments.
   * Annexe III §5.6.2 Table 21 uses one value for all groups of this zone.
   * Author every zone explicitly, or use uniform Envelope.q4PaSurf, never both.
   */
  effectiveQ4PaSurf?: CubicMetersPerHourPerSquareMeter;

  /** Annexe III §5.6 pressure geometry, required for residential Th-B. */
  infiltrationGeometry?: {
    hZone: Meters;
    /** REQ-023: authored h_moy band for traversant zones only; 15/50 m equalities are not assigned by Table 23. */
    pressureHeightBand?: 'BELOW_15_M' | 'FROM_15_TO_50_M' | 'ABOVE_50_M';
    /** REQ-023: collective winter criteria (§5.6.3.1.3); Table 22 fixes other supported usages to true. */
    winterTraversant: boolean;
    /**
     * A study file says that air crosses these flats in winter, and not in summer. The published method takes 0 (p. 143, AMB-285), so
     * `winterTraversant` is false. Only our hypothesis CROSSING_AS_ENTERED (AMB-627) reads this.
     */
    crossedInFile?: true;
  };

  /** Dwelling information for residential zones (required for N_adeq calculation) */
  dwellingInfo?: {
    /** Average dwelling area in m² (A_lgt) */
    averageDwellingArea: number;
    /**
     * Collective housing: explicit Rat_hab = dwelling-local useful area / A_z.
     * A_z is the sum of this zone's group areas; the standard residential
     * construction uses each group's authored SHAB, not a building-wide SREF.
     * Annexe III §4.1.3.6.3.1 Eqs. 33–34 require
     * averageDwellingArea × numberOfDwellings = dwellingAreaFraction × A_z.
     * Required concrete input, including when produced by the explicit
     * createStandardCollectiveDwellingInfo standard-scenario constructor.
     */
    dwellingAreaFraction?: number;
    /** Number of dwellings (Nb_lgt) */
    numberOfDwellings: number;
    /**
     * Main rooms (« pièces principales ») per dwelling. Required when applying
     * the residential hygiene flow tables of the arrêté du 24 mars 1982.
     */
    numberOfMainRooms?: number;
  };
}

/**
 * Complete building definition
 */
export interface Building {
  /** Building identifier */
  id: string;

  /** Building name/description */
  name: string;

  /** Geographic location */
  location: Location;

  /** Thermal zones */
  zones: Zone[];

  /** Building envelope */
  envelope: Envelope;

  /**
   * Opening exposure: an explicit uniform class or per-bay declarations.
   * AMB-023: FAQ RE2020-014's room minimum concerns CE2 classification,
   * while Table 42 uses the considered bay's own exposure.
   */
  noiseZone: BuildingBayNoiseExposure;

  /** Buffer spaces (unheated volumes like verandas, attics) */
  bufferSpaces?: BufferSpace[];
  /** REQ-101. Dynamic solarized buffers require full boundary and controller inputs. */
  solarizedBuffers?: readonly SolarizedBufferDeclaration[];

  /** Construction year (for default values) */
  constructionYear?: number;

  /** Total heated floor area (SHON RT) */
  get heatedFloorArea(): SquareMeters;

  /** Total useful floor area */
  get usefulFloorArea(): SquareMeters;

  /**
   * Explicit SREF for regulatory indicator calculations.
   *
   * Required at every Bbio production boundary. It remains optional on the
   * generic thermal model so heating/cooling simulations do not have to invent
   * a regulatory surface; a Bbio call without it fails fast.
   */
  regulatoryReferenceSurface?: RegulatoryReferenceSurface;

  /**
   * REQ-018. These building totals are descriptive only. Annexe III §5.21,
   * Table 52 and Eqs. 351–352 use Amq, Atparois and Abaies for one thermal group.
   * The solar split uses that group’s glazing. The zone total in §5.14.3.4.12
   * instead sums the areas across groups.
   */

  /** Heavy mass surface area for the building (m²). */
  heavyMassArea?: SquareMeters;

  /** Total internal surface area for the building (m²). */
  totalInternalSurfaceArea?: SquareMeters;

  /** Total glazing area for the building (m²). */
  totalGlazingArea?: SquareMeters;

  /**
   * Solar absorptance coefficients for different surface types
   * Used to calculate effective areas for solar distribution
   */
  solarAbsorptance?: {
    /** Absorptance for heavy mass surfaces (default: 0.6) */
    heavyMass?: number;
    /** Absorptance for light internal surfaces (default: 0.3) */
    lightSurfaces?: number;
  };

  /** Window heat transfer by orientation (W/K), used for comparison only. */
  windowHTHAggregates?: WindowHTHAggregate[];
}

/**
 * Building envelope containing all external components
 */
export interface Envelope {
  /** Opaque walls (exterior) */
  walls: Wall[];

  /** Windows and glazed doors */
  windows: Window[];

  /** Floors (ground contact or exterior) */
  floors: Floor[];

  /** Roofs */
  roofs: Roof[];

  /** Linear thermal bridges */
  linearThermalBridges: LinearThermalBridge[];

  /** Point thermal bridges */
  pointThermalBridges: PointThermalBridge[];

  /** VR boxes (roller shutter boxes) */
  vrBoxes?: VRBox[];

  /**
   * REQ-023: uniform effective airtightness at 4 Pa in m³/(h·m²).
   * Annexe III §5.6.2/Table21 and Eq.150. Alternative to explicit
   * Zone.effectiveQ4PaSurf on every zone; mixed authoring is rejected.
   */
  q4PaSurf?: number;

  /**
   * Declared whole-building mechanical ventilation flow (m³/h).
   *
   * The single-group mechanical-flow calculation requires a positive value.
   * Residential Th-B uses conventional hygiene flows. Residential Th-C and
   * Th-D instead read the declared ventilation equipment.
   */
  mechanicalVentilationFlow?: number;

  /**
   * Site wind exposure category for Cp lookup (Annexe III, Tableau 23). The method calculates every site as « Normal »
   * (§5.6.3.1.3), so 'average' is the only value. A declaration may leave it out.
   */
  windExposure?: 'average';
}

/**
 * Orientation enumeration
 */
export enum Orientation {
  NORTH = 'N',
  NORTHEAST = 'NE',
  EAST = 'E',
  SOUTHEAST = 'SE',
  SOUTH = 'S',
  SOUTHWEST = 'SW',
  WEST = 'W',
  NORTHWEST = 'NW',
  HORIZONTAL = 'H',
}

/** Compass label or explicit Annexe III south-origin clockwise azimuth. */
export type EnvelopeOrientation = Orientation | AnnexAzimuthDegrees;

/**
 * Base envelope component
 */
export interface EnvelopeComponent {
  /** Component identifier */
  id: string;

  /** Component name/description */
  name: string;

  /** Surface area in m² */
  area: SquareMeters;

  /** Associated thermal group */
  groupId: string;
}

/**
 * Opaque wall component
 */
export interface Wall extends EnvelopeComponent {
  /**
   * Declared assembled U_k (W/(m²·K)) of Annexe III Table 48 for a vertical
   * paroi (Incl_k = 1): the Th-Bat Formule 238 value INCLUDING its Tableau 1
   * surface resistances (0.13 + 0.04 exterior; 0.13 + 0.13 to an unheated
   * space). Eq. 295 consumes it as U_k,β after the §5.17.3.4 re-assembly at
   * `inclination`, which is the identity at 90°. REQ-003 / REQ-038.
   */
  uValue: WattsPerSquareMeterKelvin;

  /** Orientation */
  orientation: EnvelopeOrientation;

  /** Inclination from horizontal (90° for vertical) */
  inclination: Degrees;

  /**
   * Explicit opaque-solar exposure and Table 66 color class.
   *
   * Thermal-only models may omit this field. The annual solar path requires
   * it for every wall and fails fast when the declaration is absent.
   */
  opaqueSolar?: OpaqueSurfaceSolarProperties;

  /**
   * Complete source-authored Table 48 boundary for Eqs. 289, 295 and 297.
   * Declare either these effective factors or physical surface and selector
   * inputs. A physical description attached for provenance supplies no factors.
   */
  declaredEffectiveBoundary?: DeclaredEffectiveOpaqueBoundary;

  /** Is this an interior partition to unheated space? */
  isInterior?: boolean;

  /** Temperature reduction factor b if interior wall */
  bFactor?: number;

  /** ID of the buffer space this wall separates from (if applicable) */
  bufferSpaceId?: string;

  /**
   * REQ-038: complete non-overlapping portions of one equivalent-Ue wall.
   * The void has the actual bufferSpaceId; isInterior cannot classify this
   * entire mixed boundary. Both portions are explicitly non-exposed.
   */
  mixedGroundVoid?: { soilArea: SquareMeters; voidArea: SquareMeters };

  /**
   * Optional gross-face metadata (m²). `area` remains the authored net opaque
   * area even when this is supplied; this scalar does not identify cutouts.
   */
  grossArea?: number;
}

/**
 * How the transparent product's normal-incidence global transmission TLw is
 * split between direct and diffused light.
 *
 * Annexe IV Formule 211 needs TLw_dif independently of TLw. A non-diffusing
 * declaration is therefore a sourced zero, not an omitted numeric input.
 */
export type BareBayLightDiffusion =
  | { kind: 'non-diffusing' }
  | { kind: 'diffusing'; tlwDiffuse: number };

/**
 * Near-mask/integration family presented to Annexe IV §3.3.3.2.2.
 *
 * Destination-handled fins/overhangs require the separate complete equivalent
 * contour-inclusive mask declaration. Fixed projections admit only the opaque
 * Table46 column with explicit geometry; other families remain refusals.
 */
export type BareBayLightIntegrationFamily =
  | 'contour-only'
  | 'destination-handled-lateral-or-overhang'
  | 'fixed-projection'
  | 'fixed-brise-soleil'
  | 'far-or-general-mask';

/**
 * Source-shaped inputs for the integrated bare-baie luminous factors.
 *
 * `opaqueWallThickness` is Annexe IV Formule 216's full opaque-wall
 * thickness e (inside plane to outside plane, insulation included). It is
 * deliberately not a reveal/embedding depth.
 */
export type WindowBareBayLightProperties =
  | { kind: 'opaque' }
  | {
      kind: 'transparent';
      width: Meters;
      height: Meters;
      opaqueWallThickness: Meters;
      framePosition: 'interior-flush' | 'other';
      integrationFamily: BareBayLightIntegrationFamily;
      diffusion: BareBayLightDiffusion;
      /** Required only for fixed-projection; Table46's opaque (tau=0) column. */
      fixedProjection?: {
        material: 'opaque';
        /** Figure113 l_pp along the projection plane, not horizontal depth. */
        length: Meters;
        /** Figure113 beta_pp measured from the vertical bay plane. */
        angleFromVertical: Degrees;
      };
    };

/**
 * A bay with missing light inputs may be stored for other calculations.
 * Resolving its light transmission requires a complete declaration.
 */
export interface UnavailableWindowBareBayLight {
  kind: 'unavailable';
  reason: string;
}

/**
 * One source-level declaration for the bare-baie luminous factors.
 *
 * Product TLw requires Formules 210–211 before it reaches Eqs. 225–226.
 * A declared integrated pair is already at the `sp,b` level and must not
 * receive geometry or installation corrections again.
 */
export type WindowBareLightSource =
  | {
      kind: 'product-tlw';
      /** Assembled bare-window TLw, not glazing TLg or integrated Tlisp,b. */
      tlw: number;
      integration: WindowBareBayLightProperties;
    }
  | {
      /** Authored Tli_sp/Tlid_sp factors, already integrated to the bay. */
      kind: 'declared-integrated';
      tliSp: number;
      tlidSp: number;
    }
  | UnavailableWindowBareBayLight;

/**
 * Source-shaped reveal ownership presented to Annexe III Figures 7–8.
 *
 * This geometry is deliberately separate from `bareLight`:
 * `depth` is the near-mask projection d_vg = d_vd = d_hm, while
 * `bareLight.integration.opaqueWallThickness` is Annexe IV Formule 216's full
 * opaque-wall thickness e. The component dimensions are nevertheless the
 * same physical individual-bay width and height used by transparent
 * product-integration geometry; construction and hourly validation require the two
 * source-shaped carriers to match exactly, even when one runtime Window
 * aggregates several identical bays through its area.
 */
export interface WindowEquivalentContourMasks {
  /** Annexe IV §3.3.3.2.2: these equivalent masks include the whole contour. */
  kind: 'equivalent-contour-inclusive';
  /** A contour head alone does not establish the Table52 physical overhang. */
  physicalInstallation: 'lateral-only' | 'overhang' | 'lateral-and-overhang';
  left: { kind: 'none' } | (NearMask & { kind: 'vertical-left' });
  right: { kind: 'none' } | (NearMask & { kind: 'vertical-right' });
  head: { kind: 'none' } | (NearMask & { kind: 'horizontal-head' });
  /**
   * AMB-095. The reveal of this bay: `depth` from the outer face of the wall to the glazing (d_pext of Formule 201), with
   * the bay's own width and height. The masks above are then measured from the outer face of the wall.
   * Without it they are taken as declared: measured from the glazing and with the reveal in them.
   */
  reveal?: { depth: Meters; width: Meters; height: Meters };
  /**
   * AMB-152. The light and the solar factors of this bay have its projecting shade or its fixed slats in them, together with its
   * reveal (Annexe IV §3.3.2.3.2 and §3.3.3.2.2). The masks above are then what stands beside that shade, from the outer face of the wall.
   */
  fixedShade?: 'IN_FACTORS';
}

export type WindowRevealNearMask =
  | { kind: 'none' }
  | {
      kind: 'contiguous-reveal';
      depth: Meters;
      width: Meters;
      height: Meters;
    }
  | WindowEquivalentContourMasks;

/**
 * Window or glazed door
 */
export interface Window extends EnvelopeComponent {
  /**
   * Own-bay Table 42 exposure when Building.noiseZone is { kind: 'per-bay' }.
   * Required for exterior openable bays; excluded doors, validated buffer-facing
   * bays and explicitly fixed bays may omit it. Uniform and per-bay authoring
   * are mutually exclusive (AMB-023 / REQ-027).
   */
  noiseZone?: NoiseZone;

  /**
   * Declared assembled window+frame Usp used directly by Eq. 210 (W/(m²·K)).
   * Account for an IN_WINDOW roller-shutter box separately through Uc × Ac.
   */
  uValue: WattsPerSquareMeterKelvin;

  /** Scalar g-value. A non-solarized buffer transmits zero solar flux. */
  solarFactor?: number;

  /**
   * The exterior Th-B and Th-C calculations require the three assembled Sw
   * components for condition c. Condition e or a scalar g-value is insufficient.
   */
  assembledSolarFactors?: ExplicitAssembledBaySw;

  /**
   * Explicit assembled factors of the complete bay with PM1 in place.
   *
   * For non-venetian PM1, Annexe III §5.10.3.6.3
   * applies the same c-condition component to direct, diffuse and reflected
   * incident radiation (Eq. 214). This carrier is deliberately separate
   * from the bare triple: a product global factor or an e-condition triple
   * cannot reconstruct it.
   */
  protectedAssembledSolarFactors?: ExplicitAssembledBaySw;

  /**
   * REQ-024: factors of the window with a Venetian blind for Th-B, distinct from non-Venetian scalar PM1 factors. Slats at 45° go with
   * both kinds of management. Slats that follow the sun (`SUN_TRACKING_BAY`) need `gpmControl: 'auto'` (AMB-212).
   * @source ✅ Annexe III §5.10.3.6.2; Annexe IV Tables27/42, Formulas181–186/214–215.
   */
  manualVenetianOptics?: VenetianOptics;

  /**
   * REQ-024: separately declared actual c45° products for the Th-C consumer.
   * No Th-C fallback to manualVenetianOptics: its physical declaration remains mode-owned.
   * @source ✅ Annexe III §5.10.3.6.2.1/.3 (Th-BC fixed45°, c-condition factors).
   */
  manualVenetianOpticsThC?: VenetianOptics;

  /**
   * REQ-024: separately declared completed e90° products for the Th-D consumer.
   * B/C c45° products cannot supply these profile-independent physical factors.
   * @source ✅ Annexe III §5.10.3.6.2.1/.3 Eq213 (Th-D fixed90°, e-condition factors).
   */
  manualVenetianOpticsThD?: ManualVenetianThDOptics;

  /**
   * A bay in direct contact with exterior air uses b_solaire = 1.
   */
  baySolar?: ExteriorAirBaySolarProperties;

  /**
   * Explicit bare-baie luminous source for the Einat path (REQ-028).
   * Product TLw and declared integrated factors are different source levels
   * and cannot reconstruct each other. Required on active exterior bays;
   * inactive on an explicit non-solarized buffer bay (b_ecl=0).
   */
  bareLight?: WindowBareLightSource;

  /**
   * Integrated bay luminous transmissions with PM1 in place: Tli_ap,b and
   * Tlid_ap,b. §5.10.3.6.3 expands this pair for a volet/store enroulable;
   * it is not a glazing TL nor a scalar opacity fallback.
   */
  protectedLightTransmission?: {
    readonly global: number;
    readonly diffuse: number;
  };

  /**
   * Explicit Annexe III §3.2.3.11–12 near-mask state.
   *
   * Callers distinguish no separate reveal, a positive contiguous reveal or
   * complete contour-inclusive equivalent masks. No state is inferred from wall thickness, frame position, area, or
   * an aggregate permanent-shading factor. Active exterior bays require a
   * declaration. Non-solarized buffer bays have zero solar flux, so separate
   * reveals have no effect. Complete equivalent masks require exterior exposure.
   */
  revealNearMask?: WindowRevealNearMask;

  /** Orientation */
  orientation: EnvelopeOrientation;

  /** Inclination from horizontal */
  inclination: Degrees;

  /**
   * Which rooms the window lights. Only for a sports hall (uses 25 and 28), and needed there for every window (AMB-501).
   * `LARGE_ROOM`: the hall. `LARGE_ROOM_EVENLY`: the hall too, for roof windows spread evenly over it. `OTHER_ROOMS`: any other room.
   * Spread evenly means that the centres are less than the height of the hall apart, and less than half that height from its edge (AMB-502).
   * @source ✅ Annexe III pp. 229 and 230: Type_baie 0, 1 and 2.
   */
  lights?: WindowLights;

  /** Frame factor (frame area / total area) */
  frameFactor?: number;

  /** Opening operation description (e.g., 'à frappe', 'coulissant', 'soufflet') */
  openingType?: string;

  /**
   * Explicit Rouvmax,b on the total bay area, including fixed parts (Table 35).
   * Required in [0,1] before ventilation runs; 0 declares a fixed bay.
   * Incomplete ingestion may retain absence, never a type-independent default.
   */
  aouvMaxFraction?: number;

  /** Shading devices */
  shading?: ShadingDevice[];

  /** True if a product total solar factor (g_tot) is provided and used */
  hasProductGtot?: boolean;

  /** Product total solar factor value when provided */
  productGtot?: number;

  /**
   * REQ-024: First protection mobile (PM1) type per Annexe III §5.9.2
   * (Type-PM: 1=volet, 2=store enroulable, 3=store vénitien).
   * When set, the GPM control law drives Rprot on the default Th-B path.
   */
  pmType?: 'volet' | 'store_enroulable' | 'store_venitien';

  /**
   * REQ-024 / REQ-027: explicit protected-bay `Typo_PM` class used by
   * Table 40 and Eq. 239. Required exactly when `pmType` is declared; it is
   * never inferred from the protection label, material, or roller-shutter
   * box. No protection is a separate state, not class 5.
   */
  pmAirPassageClass?: ProtectedPmAirPassageClass;

  /** REQ-024: GPM management mode (Type-GPM). Required when pmType is set. */
  gpmControl?: 'manual' | 'auto';

  /**
   * REQ-024: manual management motorization (type-GPM=3 motorized vs 2
   * non-motorized, §5.9.3.2.5). Required when pmType is set with manual
   * control — it selects different conventional matrices.
   */
  pmMotorized?: boolean;

  /** REQ-024: second protection mobile present (PM2, anti-glare §5.9.3.5) */
  hasSecondPM?: boolean;

  /**
   * Prot_ext for a store enroulable. Required only on paths where the source
   * wind branch can apply; a volet has no corresponding wind branch.
   */
  pmStoreIsExterior?: boolean;

  /**
   * REQ-024: Type_horl (§5.9.2) — day/night clock for AUTOMATIC management:
   * 0 = no day/night distinction (Jour always true), 1 = crepuscular clock
   * (Jour ⇔ Etp** ≠ 0, Eq. 182), 2 = personalized clock (requires the authored
   * gpmDaySchedule). Required when gpmControl='auto'.
   */
  gpmClockType?: 0 | 1 | 2;

  /** REQ-024: explicit Figure 29 M_horl_jour, required only for clock2. A day from 8 to 20 runs from 8:00 to 20:00 (AMB-158). */
  gpmDaySchedule?: GpmDaySchedule;

  /**
   * REQ-024: authored automatic PM1 controller settings (Annexe III §5.9.2
   * Table 33, conventional values “–”). Required for gpmControl='auto'.
   * Temperature limits are °C; illuminance and wind thresholds may be zero.
   * A shutter and a roller blind need both temperature limits. A Venetian blind has none (Eqs. 194 and 195).
   */
  gpmAutoController?: {
    eclimAutoLux: number;
    tophLimHighC?: number;
    tophLimLowC?: number;
    /**
     * Says that nobody declared the two temperature limits of this shutter or roller blind, so they are assumed. The published
     * calculation uses them all the same. The one closest to official results takes limits of its own instead (AMB-267).
     */
    temperaturesAssumed?: true;
    /** Required for an exterior roller or Venetian blind; no wind rule for volets. */
    vventlimAutoMs?: number;
  };

  /**
   * REQ-024: Detec_pres (§5.9.2) — presence detector for the manual
   * derogation of automatic management. Selects the "dérogation avec/sans
   * détecteur de présence" rows of the conventional matrices (Figure 35/38).
   * Required explicitly for automatic control; absence does not mean false.
   * A Venetian blind has one table for people (Figure 41), so it takes no detector.
   */
  pmDetecPres?: boolean;

  /** Declared assembled Uap with PM in place for the direct Eq. 210-211 blend. */
  uValueWithPM?: WattsPerSquareMeterKelvin;

  /** Distinguish windows, doors and roller-shutter boxes in one collection. */
  type?: 'window' | 'door' | 'vr-box';

  /** Scalar thermal classification. Th-B requires a complete nonSolarizedBuffer. */
  buffered?: boolean;
  /** REQ-101: actual solarized interface identity. */
  solarizedBufferId?: string;

  /** Declare this glazed boundary separately from buffered/bFactor and exterior baySolar. */
  nonSolarizedBuffer?: GlazedNonSolarizedUnheatedBuffer;

  /** Source-defined b_therm. Required when buffered=true; exterior bays use exactly 1. */
  bFactor?: number;
}

/**
 * Floor component
 */
export interface Floor extends EnvelopeComponent {
  /**
   * Declared assembled U_k (W/(m²·K)) for a horizontal paroi with downward
   * flux (Incl_k = 3), Th-Bat films included (0.17 + 0.04 exterior or ground,
   * Formule 243; 0.17 + 0.17 over an unheated space); for GROUND_CONTACT it
   * is the §4.3.1.2.2 equivalent Ue. Eq. 295 consumes it as U_k,β at 180°,
   * where the §5.17.3.4 re-assembly is the identity. REQ-003 / REQ-038.
   * The explicit §4.3.1.2.3 floor-over-void producer also supplies equivalent
   * Ue, with UNHEATED_SPACE and b=1: its void/ground exchange is already included.
   * MIXED_GROUND_UNHEATED_SPACE carries the §4.3.1.2.4 whole-floor weighted
   * equivalent Ue, likewise with b=1 and without another buffer boundary.
   */
  uValue: WattsPerSquareMeterKelvin;

  /** Floor type */
  type: 'GROUND_CONTACT' | 'EXTERIOR' | 'UNHEATED_SPACE' | 'MIXED_GROUND_UNHEATED_SPACE';

  /** Source azimuth retained for a declared-effective Eq. 289 surface. */
  orientation?: EnvelopeOrientation;

  /** Complete source-authored Table 48 boundary for Eqs. 289, 295 and 297. */
  declaredEffectiveBoundary?: DeclaredEffectiveOpaqueBoundary;

  /** Temperature reduction factor b; equivalent ground/void and mixed-floor Ue require b=1. */
  bFactor?: number;

  /** ID of the buffer space below this floor (if applicable) */
  bufferSpaceId?: string;

  /** Perimeter for ground contact floors (m) */
  perimeter?: number;
}

/**
 * Roof component
 */
export interface Roof extends EnvelopeComponent {
  /**
   * Declared assembled U_k (W/(m²·K)) for a horizontal paroi with upward
   * flux (Incl_k = 2), Th-Bat films included (0.10 + 0.04 exterior; 0.10 +
   * 0.10 under an unheated attic). Eq. 295 consumes it as U_k,β after the
   * §5.17.3.4 re-assembly at `inclination` (identity at 0°, interpolated
   * toward the vertical class above β1 = 30°). REQ-003 / REQ-038.
   */
  uValue: WattsPerSquareMeterKelvin;

  /** Orientation (for sloped roofs) */
  orientation?: EnvelopeOrientation;

  /** Inclination from horizontal (0° for flat) */
  inclination: Degrees;

  /**
   * Explicit opaque-solar exposure and Table 66 color class.
   *
   * A ceiling below an unheated attic is NOT_EXPOSED: it is not the exterior
   * roof skin receiving I_sr.
   */
  opaqueSolar?: OpaqueSurfaceSolarProperties;

  /** Complete source-authored Table 48 boundary for Eqs. 289, 295 and 297. */
  declaredEffectiveBoundary?: DeclaredEffectiveOpaqueBoundary;

  /** Is this under an unheated attic? */
  underAttic?: boolean;

  /**
   * Generic temperature-reduction factor for non-attic buffer boundaries.
   * An under-attic roof cannot use this numeric field as a selector bypass.
   */
  bFactor?: number;

  /**
   * Annexe IV §1.5 factor from complete explicit losses or the table selector.
   * Only `calculateAtticBFactorFromLosses` and `selectAtticBFactor` issue this
   * runtime-verifiable, building/roof-owner-bound token.
   */
  atticBFactor?: ResolvedAtticBFactor;

  /** ID of the buffer space above this roof (if applicable) */
  bufferSpaceId?: string;
}

/**
 * Static Ratio_psi boundary, independent of the hourly b_therm input.
 * @source ✅ Annexe IV Th-Bat §1.3.4, §1.4.1 and §1.5.
 */
export type ThermalBridgeRatioBoundary =
  | { kind: 'EXTERIOR' | 'GROUND_CONTACT' | 'CRAWLSPACE' | 'UNHEATED_BASEMENT' }
  | { kind: 'OTHER_UNHEATED_SPACE'; b: number }
  | { kind: 'HEATED_INTERIOR' };

/**
 * Linear thermal bridge
 */
export interface LinearThermalBridge {
  /** Unique identifier */
  id: string;

  /** Bridge name/designation */
  name: string;

  /** Bridge type identifier */
  type: string;

  /** Linear transmittance in W/(m·K) */
  psiValue: WattsPerMeterKelvin;

  /** Length in m */
  length: Meters;

  /** Source-defined b_therm multiplier for Eqs. 304/307 (may be negative). */
  bFactor: number;

  /** Required by the Th-B Ratio_psi output; never inferred from bFactor or a type label. */
  ratioPsiBoundary?: ThermalBridgeRatioBoundary;

  /** Required by Th-B radiation; transmission-only intake may remain incomplete. */
  radiation?: ThermalBridgeRadiation;

  /** Associated groups */
  groupIds: string[];
}

/**
 * Point thermal bridge
 */
export interface PointThermalBridge {
  /** Unique identifier */
  id: string;

  /** Bridge name/designation */
  name: string;

  /** Bridge type identifier */
  type: string;

  /** Point transmittance in W/K */
  chiValue: WattsPerKelvin;

  /** Number of occurrences */
  count: number;

  /** Associated groups */
  groupIds: string[];
}

/**
 * Shading device
 */
export interface ShadingDevice {
  /** Device type */
  type: 'OVERHANG' | 'SIDE_FIN' | 'BLIND' | 'SCREEN';

  /** Shading characteristics */
  properties: Record<string, number>;

  /** Is it movable? */
  isMovable: boolean;

  /** Control strategy */
  control?: 'MANUAL' | 'AUTOMATIC' | 'SCHEDULED';
}

/**
 * VR box (roller shutter box) configuration
 * Source: Annexe IV §3.2.6
 */
export enum VRBoxConfiguration {
  /** VR box within window opening (part of bloc-baie) */
  IN_WINDOW = 'IN_WINDOW',
  /** VR box behind lintel (separate opaque element) */
  BEHIND_LINTEL = 'BEHIND_LINTEL',
}

/**
 * VR box (coffre de volet roulant) component
 * Roller shutter boxes that create additional heat loss
 * Source: Annexe IV §3.2.6
 */
export interface VRBox extends EnvelopeComponent {
  /** Declared finite non-negative Uc in W/(m²·K). */
  uValue: WattsPerSquareMeterKelvin;

  /** Configuration type */
  configuration: VRBoxConfiguration;

  /** Associated window ID (required for IN_WINDOW Uc*Ac attribution). */
  windowId?: string;

  /** Temperature reduction factor b (if behind unheated space) */
  bFactor?: number;

  /** ID of the buffer space this VR box is adjacent to (if applicable) */
  bufferSpaceId?: string;
}

/** Window heat transfer by orientation, for checking aggregate values. */
export interface WindowHTHAggregate {
  /** Orientation group (can be compound like "south_west") */
  orientation: string;

  /** Heat transfer coefficient in W/K */
  hth: WattsPerKelvin;

  /** Source information for traceability */
  source?: string;
}
