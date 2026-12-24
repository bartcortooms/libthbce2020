import { isRecord, named, positive, nonnegative, type NeedWithExpertReason } from './compact-input.js';
import { requireShutterControl, shutterControlOf } from './compact-shutters.js';
import { captureOwnedField } from '../core/own-data.js';
import { HouseGeometryError } from './residential-house-geometry.js';
import { prepareResidentialHouse, type PreparedHouseAssembly, type HouseDeclarationSource, type ResidentialHousePreparationInput } from './residential-house.js';
import { annexAzimuthDegrees, orientationToRepositoryAzimuth } from '../core/solar/orientation-conventions.js';
import { captureCompactPlanarBridge, capturePlanarFactor, planarDataOperand, PlanarBridgeAuthoringError, type CompactPlanarBridge } from './planar-bridge-authoring.js';
import { UsageType, Orientation, type Window, type LinearThermalBridge, type Floor, type WindowEquivalentContourMasks } from '../core/building/types.js';
import { EQ20_HEAD_CLEARANCE_ASSUMPTION } from '../core/solar/near-mask.js';
import { validateWindowRevealAndBareBayGeometry, validateWindowRevealNearMask } from '../core/solar/reveal-near-mask.js';
import { resolveWindowBareLightTransmissions } from '../core/lighting/bare-bay-light-transmission.js';
import type { ThermalGroup } from '../core/types.js';
import { selectAtticBFactor, calculateAtticBFactorFromLosses } from '../core/building/attic-b-factor.js';
import { calculateSlabOnGroundUValue } from '../core/building/slab-on-ground.js';
import { resolveSlabSoilConductivity, SlabSoilConductivityInputError, type SlabOnGroundDeclaration } from '../core/building/slab-soil-conductivity.js';
import { expressCalculatedOpaqueUValue } from '../core/building/opaque-surface-resistance.js';
import { declaredEffectiveOpaqueBoundary, exteriorOpaqueSolarProperties, opaqueSolarReductionFactor } from '../core/solar/opaque-surface-solar.js';
import { exteriorAirBaySolarProperties, validateSwComponents } from '../core/solar/sw-components.js';
import { resolveRegulatoryInfiltrationScreening, InfiltrationScreeningInputError, resolveInfiltrationPressureCoefficients, type InfiltrationPressureHeightBand } from '../core/ventilation/infiltration-calculator.js';
import { deriveResidentialBbioHygieneFlows, type ResidentialDwellingWetRoomInventory } from '../core/ventilation/conventional-ventilation-flows.js';
import { nonDuctedAirServedAreaSumIssue } from '../core/thermal-model/dh-heating-emission.js';
import { AIR_TO_AIR_INSTALLATION } from './compact-air-to-air.js';
import { uses2026Envelope } from '../core/regulatory/residential-edition.js';
import type { ResidentialHouseRequest, ResidentialCepAssembledEnvelope2026, ResidentialBuildingDeclaration } from './residential-evaluation-types.js';
import { celsius, cubicMeters, degrees, meters, squareMeters, watts, wattsPerMeterKelvin, wattsPerSquareMeterKelvin } from '../utils/units.js';

import type { CompactGeometry, CompactResidentialConstructionInput, CompactAuthoringReason, CompactTwoStoreyDerived,
  CompactLostAtticDeclaration } from './compact-residential.js';
import type { ResidentialEdition } from '../core/regulatory/residential-edition.js';

type CompactEnvelope = CompactResidentialConstructionInput['envelope'];
type FourFacades = 'NORTH' | 'EAST' | 'SOUTH' | 'WEST';
/**
 * ✅ Annexe III §3.2.3 « Prise en compte des masques »: « seuls les masques décrits ont un impact sur
 * les calculs ». The text permits but does not require a near mask on the opaque wall; a head is
 * « considéré comme infini », so describing a bay canopy on the whole facade wall would overstate it.
 * The overhang is described on its bays only; opaque walls and bridges keep empty near masks.
 */
export const OVERHANG_OPAQUE_WALL_DISPOSITION = 'OVERHANG_NOT_DESCRIBED_ON_OPAQUE_WALLS' as const;
/** Sum actual floor declarations only; malformed raw JSON remains invalid, never defaulted. */
export function compactShab(geometry: CompactGeometry): number {
  return geometry?.kind === 'OCCUPIED_GABLE' ? geometry.storeys === 1 ? geometry.level?.shabM2 : geometry.ground?.shabM2 + geometry.upper?.shabM2 : geometry?.shabM2;
}
export function compactMainRooms(geometry: CompactGeometry): number {
  return geometry?.kind === 'OCCUPIED_GABLE' ? geometry.storeys === 1 ? geometry.level?.mainRooms : geometry.ground?.mainRooms + geometry.upper?.mainRooms : geometry?.mainRooms;
}
const facadeOrientation: Record<FourFacades, Orientation> = {
  NORTH: Orientation.NORTH, EAST: Orientation.EAST, SOUTH: Orientation.SOUTH, WEST: Orientation.WEST,
};
export const HP_INSTALLATION = 'SHARED_AIR_WATER_HP_UNDERFLOOR_INDIRECT_TANK';
export const HEATING_ONLY_INSTALLATION = 'HEATING_ONLY_AIR_WATER_HP_UNDERFLOOR_SEPARATE_CET';

/** The dimensions and products used in every mode. Emitter placement is checked
 * only when preparing a complete installation. No fan or heat source is synthesized. */
export type CompactEnvelopeInput = Pick<CompactResidentialConstructionInput,
  'id' | 'geometry' | 'site' | 'noiseZone' | 'windExposure' | 'openingStackHeight' | 'q4PaSurf' |
  'envelope' | 'physicalHouse'> & {
    inertia: Pick<CompactResidentialConstructionInput['inertia'], 'daily' | 'levelBasis'>;
    installation?: CompactResidentialConstructionInput['installation'];
  };
type InvalidEnvelope = { status: 'invalid'; reasons: CompactAuthoringReason[] };
export interface CapturedEnvelope {
  status: 'ready';
  geometry: CompactGeometry;
  physical: PreparedHouseAssembly | undefined;
  selectedAttic: CompactLostAtticDeclaration | undefined;
  screening: ReturnType<typeof resolveRegulatoryInfiltrationScreening>;
  need: NeedWithExpertReason;
  reasons: CompactAuthoringReason[];
}

const GEOMETRY_COMMON_KEYS = ['basis', 'source', 'storeys', 'widthM', 'depthM', 'shabM2', 'floorAboveGroundM', 'mainRooms'];
const TWO_STOREY_GEOMETRY_KEYS = ['levels', 'intermediateFloor', 'pressureHeightBand'];
const JUNCTION_KEYS = ['psiValue', 'sfC', 'sfE', 'source'];
const PRESSURE_HEIGHT_BANDS: readonly string[] = ['BELOW_15_M', 'FROM_15_TO_50_M', 'ABOVE_50_M'];
const unitInterval = (value: unknown) => nonnegative(value) && (value as number) <= 1;

/**
 * REQ-085. Report unsupported storey fields at their own paths.
 * A single storey has its own pressure band and excludes multi-storey declarations.
 */
function validateStoreys(input: CompactEnvelopeInput,
  need: (condition: boolean, inputPath: string, message: string) => void,
  reasons: Array<{ inputPath: string; message: string }>, screeningExposure: 'average' | undefined, physical: PreparedHouseAssembly | undefined, capturedGeometry: CompactGeometry): void {
  const geometry: unknown = capturedGeometry;
  const storeys = isRecord(geometry) ? geometry.storeys : undefined;
  need(storeys === 1 || storeys === 2, 'geometry.storeys',
    'Declare storeys: 1, or 2 for two fully heated floors of the same footprint; heated gables require kind: OCCUPIED_GABLE.');
  if (!isRecord(geometry)) return;
  const two = storeys === 2;
  const gable = geometry.kind === 'OCCUPIED_GABLE';
  need(geometry.kind === undefined || gable, 'geometry.kind', 'Only OCCUPIED_GABLE is an admitted named geometry arm.');
  const allowed = gable ? [...GEOMETRY_COMMON_KEYS.filter(key => key !== 'shabM2' && key !== 'mainRooms'),
    'kind', 'ridgeAxis', 'pressureHeightBand', ...(two ? ['ground', 'upper', 'intermediateFloor'] : ['level'])]
    : [...GEOMETRY_COMMON_KEYS, ...(two ? TWO_STOREY_GEOMETRY_KEYS : ['heightM', 'pressureHeightBand'])];
  for (const key of Object.keys(geometry).filter(key => !allowed.includes(key)))
    reasons.push({ inputPath: `geometry.${key}`, message: key === 'heightM'
      ? 'A two-storey house declares each storey\'s interior height in geometry.levels, not one heightM.'
      : TWO_STOREY_GEOMETRY_KEYS.includes(key) ? `geometry.${key} belongs to a two-storey house (storeys: 2) only.`
        : 'Unknown geometry field.' });
  const junction: unknown = input?.envelope?.intermediateFloorJunction;
  const levelBasis: unknown = input?.inertia?.levelBasis;
  const installation: unknown = input?.installation;
  const floorEmitter = isRecord(installation) && isRecord(installation.floorEmitter) ? installation.floorEmitter : undefined;
  if (!two) {
    need(junction === undefined, 'envelope.intermediateFloorJunction', 'A one-storey house has no intermediate-floor junction.');
    need(levelBasis === undefined, 'inertia.levelBasis', 'The worst-level inertia election applies to a two-storey house only.');
    need(floorEmitter?.storeyPlacement === undefined, 'installation.floorEmitter.storeyPlacement',
      'The underfloor storey placement applies to a two-storey house only.');
  }
  if (gable) {
    need(geometry.ridgeAxis === 'NORTH_SOUTH' || geometry.ridgeAxis === 'EAST_WEST', 'geometry.ridgeAxis',
      'Declare the cardinal ridge axis; the roof is centred with equal eaves and two opaque slopes.');
    for (const level of two ? ['ground', 'upper'] as const : ['level'] as const) {
      const value = geometry[level], path = `geometry.${level}`;
      need(isRecord(value), path, 'Declare actual sourced interior heights, SHAB and main rooms for this floor.');
      if (!isRecord(value)) continue;
      const heights = level === 'ground' ? ['interiorHeightM'] : ['eavesHeightM', 'ridgeHeightM'];
      for (const key of Object.keys(value)) need([...heights, 'shabM2', 'mainRooms', 'source'].includes(key),
        `${path}.${key}`, 'Unknown occupied-gable floor field; unsupported roof features are not inferred.');
      for (const key of [...heights, 'shabM2']) need(positive(value[key]), `${path}.${key}`, 'Declare a finite positive actual interior dimension or floor SHAB.');
      need(typeof value.shabM2 !== 'number' || !positive(value.shabM2) ||
        value.shabM2 <= (geometry.widthM as number) * (geometry.depthM as number),
        `${path}.shabM2`, 'Floor SHAB cannot exceed the interior footprint; no headroom rule derives it.');
      need(typeof value.mainRooms === 'number' && Number.isInteger(value.mainRooms) && value.mainRooms >= 0,
        `${path}.mainRooms`, 'Declare the actual nonnegative integer main-room count of this floor.');
      need(named(value.source), `${path}.source`, 'Attribute the actual floor heights, SHAB and room count.');
    }
    const top = two ? geometry.upper : geometry.level;
    if (isRecord(top)) need((top.ridgeHeightM as number) > (top.eavesHeightM as number),
      two ? 'geometry.upper.ridgeHeightM' : 'geometry.level.ridgeHeightM', 'The centred gable ridge must be strictly above the equal eaves.');
  } else if (two) {
    const levels = geometry.levels;
    need(Array.isArray(levels) && levels.length === 2, 'geometry.levels',
      'Declare exactly two levels, [ground floor, upper storey], each with its interior height.');
    if (Array.isArray(levels)) for (const [k, level] of levels.entries()) {
      const path = `geometry.levels[${k}]`;
      if (!isRecord(level)) { reasons.push({ inputPath: path, message: 'Declare the storey record { interiorHeightM }.' }); continue; }
      for (const key of Object.keys(level).filter(key => key !== 'interiorHeightM'))
        reasons.push({ inputPath: `${path}.${key}`, message: /width|depth|area|footprint|length|shab/i.test(key)
          ? 'Both storeys take the same interior footprint geometry.widthM × geometry.depthM; unequal storey footprints are outside this route.'
          : 'Unknown storey field.' });
      need(positive(level.interiorHeightM), `${path}.interiorHeightM`,
        'Declare the storey\'s finite positive interior height, slab face to slab face (Annexe IV §1.3.5, A4 401; fittings per A4 421).');
    }
  }
  if (two) {
    const floor = geometry.intermediateFloor;
    need(isRecord(floor), 'geometry.intermediateFloor', 'Declare the intermediate floor { thicknessM }.');
    if (isRecord(floor)) {
      for (const key of Object.keys(floor).filter(key => key !== 'thicknessM'))
        reasons.push({ inputPath: `geometry.intermediateFloor.${key}`,
          message: 'Unknown intermediate-floor field; its wall junction is envelope.intermediateFloorJunction.' });
      need(positive(floor.thicknessM), 'geometry.intermediateFloor.thicknessM',
        'Declare the finite positive intermediate-floor thickness; it enters h_zone (Annexe III §5.6) and no wall area.');
    }
  }
  const band = geometry.pressureHeightBand;
  if (two || gable || band !== undefined) need(isRecord(band), 'geometry.pressureHeightBand',
    'Declare the Tableau 23 h_moy band and its source; REQ-023 never infers it from h_zone.');
  if (isRecord(band)) {
    for (const key of Object.keys(band).filter(key => key !== 'band' && key !== 'source'))
      reasons.push({ inputPath: `geometry.pressureHeightBand.${key}`, message: 'Unknown pressure-height-band field.' });
    need(PRESSURE_HEIGHT_BANDS.includes(band.band as string), 'geometry.pressureHeightBand.band',
      'Select the Tableau 23 band BELOW_15_M, FROM_15_TO_50_M or ABOVE_50_M.');
    need(named(band.source), 'geometry.pressureHeightBand.source', 'Attribute the h_moy band.');
    // Table 22 fixes individual housing to traversant; the band must name a printed Tableau 23 row.
    if (PRESSURE_HEIGHT_BANDS.includes(band.band as string) &&
        screeningExposure !== undefined) try {
      resolveInfiltrationPressureCoefficients(screeningExposure, true, band.band as InfiltrationPressureHeightBand);
    } catch (error) { reasons.push({ inputPath: 'geometry.pressureHeightBand.band', message: String(error) }); }
  }
  if (!two) return;
  if (physical?.derived.pitchedRoof === undefined) {
    need(isRecord(junction), 'envelope.intermediateFloorJunction',
      'Declare the intermediate-floor/exterior-wall junction Ψ (Annexe IV A4 470) with its Sf-c/e and source; it has no default.');
    if (isRecord(junction)) {
      for (const key of Object.keys(junction).filter(key => !JUNCTION_KEYS.includes(key)))
        reasons.push({ inputPath: `envelope.intermediateFloorJunction.${key}`, message: key === 'lengthM'
          ? 'The junction length is derived from interior dimensions (Annexe IV A4 7890): the interior perimeter 2 × (widthM + depthM).'
          : 'Unknown intermediate-floor junction field.' });
      need(nonnegative(junction.psiValue), 'envelope.intermediateFloorJunction.psiValue', 'Declare the finite nonnegative junction Ψ.');
      need(unitInterval(junction.sfC), 'envelope.intermediateFloorJunction.sfC', 'Declare Sf-c in [0, 1].');
      need(unitInterval(junction.sfE), 'envelope.intermediateFloorJunction.sfE', 'Declare Sf-e in [0, 1].');
      need(named(junction.source), 'envelope.intermediateFloorJunction.source', 'Attribute the junction Ψ declaration.');
    }
  }
  if (physical?.derived.pitchedRoof !== undefined) need(junction === undefined, 'envelope.intermediateFloorJunction',
    'The actual pitched construction catalogue owns each intermediate junction; a second collapsed rectangle junction is not consumed.');
  need(levelBasis === 'WORST_LEVEL', 'inertia.levelBasis',
    "Declare levelBasis: 'WORST_LEVEL': the inertia of a set of levels is that of the level with the lowest daily class (Annexe IV Th-I §6.1.2).");
  if (isRecord(installation) && (installation.kind === HP_INSTALLATION || installation.kind === HEATING_ONLY_INSTALLATION))
    need(floorEmitter?.storeyPlacement === 'GROUND_SLAB_ONLY', 'installation.floorEmitter.storeyPlacement',
      "Declare storeyPlacement: 'GROUND_SLAB_ONLY': the integrated ground slab is the group's sole emitter (Rat_eff = 1); upper-storey heated floors are not modelled by this route.");
  if (isRecord(installation) && installation.kind === 'DIRECT_JOULE')
    need(floorEmitter?.storeyPlacement === undefined, 'installation.floorEmitter.storeyPlacement',
      'The underfloor storey placement belongs to the shared-HP family; a direct-Joule house has no underfloor emitter.');
  if (isRecord(installation) && installation.kind === 'DIRECT_JOULE' && isRecord(installation.emitter))
    need(installation.emitter.convectionCategory !== 'AIR_HEATING', 'installation.emitter.convectionCategory',
      'Route scope limit: this route does not model the per-level placement of air emitters, so the direct-Joule AIR_HEATING ' +
      'emitter is refused on two storeys. This is not a rule of the text: Annexe III A 18754 permits a non-ducted air ' +
      'system to heat « une maison à étages … dans la limite d\'un niveau au-dessus de lui » (100 m² in total).');
}

const EQUIVALENT_BAY_KEYS = ['windowIndex', 'headDepthM', 'headClearanceM', 'cheeks', 'swBasis', 'protectedBasis', 'revealDepthM'];
const MASK_KEYS = ['baySolar', 'nearMasks', 'azimuthalMasks'];
/**
 * The reveal cheeks meet the bay edge, so their wall-to-fin clearance is zero.
 * ✅ Annexe III Tableau 2 defines d_pd/d_pg as « Distance entre la paroi et le masque
 * proche vertical droit/gauche », alongside fin depths d_vd/d_vg and bay width lp_b.
 */
const CONTIGUOUS_CHEEK_CLEARANCE = meters(0);

/**
 * Validate the elected external-shading record and author one equivalent contour-inclusive carrier per
 * overhang bay (REQ-028/033/041). Returns the carriers by window index; refusals name compact paths.
 */
function authorExternalShading(e: CompactEnvelope, need: (condition: boolean, inputPath: string, message: string) => void,
  reasons: Array<{ inputPath: string; message: string }>): Map<number, WindowEquivalentContourMasks> {
  const carriers = new Map<number, WindowEquivalentContourMasks>();
  const shading = e.externalShading;
  const allowed = shading.kind === 'NO_EXTERNAL_MASKS' ? ['kind', 'source'] : ['kind', 'source', 'bays'];
  for (const key of Object.keys(shading).filter(key => !allowed.includes(key)))
    reasons.push({ inputPath: `envelope.externalShading.${key}`, message: MASK_KEYS.includes(key)
      ? 'Azimuthal and near masks are not compact inputs; a bay overhang is one equivalent head per bay (EQUIVALENT_HEAD_MASKS).'
      : 'Unknown external-shading field.' });
  for (const [key, type] of Object.entries(e.windowTypes)) {
    for (const field of MASK_KEYS.filter(field => Object.hasOwn(type, field)))
      reasons.push({ inputPath: `envelope.windowTypes.${key}.${field}`,
        message: 'The compact route owns baySolar with empty near and azimuthal masks; a head in nearMasks would describe a second horizontal mask beside the contour (Annexe IV §3.3.3.2.2 describes it once).' });
    need(type.revealNearMask?.kind !== 'equivalent-contour-inclusive', `envelope.windowTypes.${key}.revealNearMask`,
      'Equivalent contour-inclusive masks are authored per bay by externalShading EQUIVALENT_HEAD_MASKS, never on a reusable type.');
  }
  const bays = shading.kind === 'EQUIVALENT_HEAD_MASKS' ? shading.bays : [];
  if (shading.kind === 'EQUIVALENT_HEAD_MASKS')
    need(Array.isArray(bays) && bays.length > 0, 'envelope.externalShading.bays', 'Name at least one overhang bay.');
  const seen = new Set<number>();
  if (Array.isArray(bays)) for (const [k, bay] of bays.entries()) {
    const path = `envelope.externalShading.bays[${k}]`;
    if (bay === null || typeof bay !== 'object') { reasons.push({ inputPath: path, message: 'Declare one overhang bay record.' }); continue; }
    for (const key of Object.keys(bay).filter(key => !EQUIVALENT_BAY_KEYS.includes(key)))
      reasons.push({ inputPath: `${path}.${key}`, message: MASK_KEYS.includes(key)
        ? 'Near and azimuthal masks are not compact inputs; the bay overhang is its equivalent head.'
        : /height|width/i.test(key)
          ? 'h_p and l_p are the bay\'s own height and width by definition (Annexe III Tableau 2 hp_b/lp_b), taken from the type\'s product-TLw integration; they are not a separate input.'
          : 'Unknown overhang bay field.' });
    const index = bay.windowIndex;
    const exists = Number.isInteger(index) && index >= 0 && index < e.windows.length;
    need(exists, `${path}.windowIndex`, 'Reference an existing envelope.windows index.');
    need(!exists || !seen.has(index), `${path}.windowIndex`, 'Each bay takes one equivalent head record.');
    need(positive(bay.headDepthM), `${path}.headDepthM`, 'Declare the positive equivalent head depth d_hm; it is never derived from a canopy depth or a reveal.');
    need(nonnegative(bay.headClearanceM), `${path}.headClearanceM`, 'Declare the nonnegative equivalent head clearance d_hp.');
    need(bay.revealDepthM === undefined || positive(bay.revealDepthM), `${path}.revealDepthM`,
      'Declare the positive distance from the outer face of the wall to the glazing, or omit it.');
    const cheeks = bay.cheeks;
    const cheeksValid = cheeks === 'NONE' || (cheeks !== null && typeof cheeks === 'object' &&
      Object.keys(cheeks).every(key => key === 'leftDepthM' || key === 'rightDepthM') &&
      positive(cheeks.leftDepthM) && positive(cheeks.rightDepthM));
    need(cheeksValid, `${path}.cheeks`, "Declare 'NONE' or both positive equivalent cheek depths (zero-gap vertical fins).");
    need(bay.swBasis === 'AVEC_SURPLOMBS', `${path}.swBasis`,
      'The bay\'s c/e Sw must be assembled on the « avec surplombs » rows (Fbati = Friv = 1, Annexe IV §3.3.2.3.2 and Tableau 39); no-overhang factors are not valid here.');
    if (!exists) continue;
    seen.add(index);
    const typeId = e.windows[index].typeId, type = e.windowTypes[typeId];
    const typePath = `envelope.windowTypes.${typeId}`;
    need(type.revealNearMask?.kind === 'none', `${typePath}.revealNearMask`,
      "An overhang bay's type declares kind 'none': the equivalent masks include the contour, so a contiguous reveal would describe it twice.");
    const light = type.bareLight;
    const integration = light?.kind === 'product-tlw' ? light.integration : undefined;
    need(integration?.kind === 'transparent' && integration.integrationFamily === 'destination-handled-lateral-or-overhang',
      `${typePath}.bareLight`,
      'An overhang bay needs product-TLw light of the destination-handled-lateral-or-overhang family (Fbati = Friv = 1); contour-only or declared-integrated light keeps the contour correction.');
    if (type.pmType === undefined) {
      need(bay.protectedBasis === undefined, `${path}.protectedBasis`,
        'The bay\'s window type declares no protection, so there is no protected Sw or light basis to declare.');
    } else {
      // The window-type check has already refused any protection but the manual volet and any second PM;
      // the air-passage class stays whatever the type declares, as on every other protected bay (REQ-071).
      need(bay.protectedBasis === 'AVEC_SURPLOMBS', `${path}.protectedBasis`,
        'Declare protectedBasis: \'AVEC_SURPLOMBS\': the type\'s protected c/e Sw must be the product S^C/E_ws1..3 ' +
        '(Formules 177/179 with Fbati = 1, §3.3.2.3.2, and Friv = 1, Tableau 39 row 1) and its protected light ' +
        '{TL_ws, TL_ws_dif} (Formules 212/213 with Fbati = 1, §3.3.3.2.2, and Friv = 1, Tableau 52 row 1). A protected ' +
        'triple assembled for a no-overhang bay may carry the solar contour Fbati (Tableaux 29/30; 1 only when ' +
        'd_pext < 5 cm or Ks > 25, §3.3.2.3.2 A4:5670), and a protected light pair the light contour Fbati ' +
        '(Tableaux 44/45; 1 only when e < 5 cm, §3.3.3.2.2 A4:6130); either would then count the contour twice.');
    }
    if (integration?.kind !== 'transparent' || integration.integrationFamily !== 'destination-handled-lateral-or-overhang' ||
        !positive(bay.headDepthM) || !nonnegative(bay.headClearanceM) || !cheeksValid ||
        (bay.revealDepthM !== undefined && !positive(bay.revealDepthM))) continue;
    const width = integration.width, height = integration.height;
    const fins = cheeks === 'NONE' ? undefined : cheeks;
    const carrier: WindowEquivalentContourMasks = { kind: 'equivalent-contour-inclusive',
      physicalInstallation: fins === undefined ? 'overhang' : 'lateral-and-overhang',
      left: fins === undefined ? { kind: 'none' } : { kind: 'vertical-left', depth: meters(fins.leftDepthM), clearance: CONTIGUOUS_CHEEK_CLEARANCE, width },
      right: fins === undefined ? { kind: 'none' } : { kind: 'vertical-right', depth: meters(fins.rightDepthM), clearance: CONTIGUOUS_CHEEK_CLEARANCE, width },
      head: { kind: 'horizontal-head', depth: meters(bay.headDepthM), clearance: meters(bay.headClearanceM), width, height,
        engineeringAssumption: EQ20_HEAD_CLEARANCE_ASSUMPTION },
      ...(bay.revealDepthM === undefined ? {} : { reveal: { depth: meters(bay.revealDepthM), width, height } }) };
    try {
      validateWindowRevealNearMask(carrier, degrees(90), `Compact overhang bay ${index + 1}`);
      validateWindowRevealAndBareBayGeometry(carrier, light!, `Compact overhang bay ${index + 1}`);
      resolveWindowBareLightTransmissions({ source: light!, orientation: facadeOrientation[e.windows[index].facade],
        inclination: degrees(90), revealNearMask: carrier });
      carriers.set(index, carrier);
    } catch (error) { reasons.push({ inputPath: path, message: String(error) }); }
  }
  for (const [index, bay] of e.windows.entries()) {
    const light = e.windowTypes[bay.typeId]?.bareLight;
    need(seen.has(index) || light?.kind !== 'product-tlw' || light.integration?.kind !== 'transparent' ||
      light.integration.integrationFamily !== 'destination-handled-lateral-or-overhang', `envelope.windows[${index}].typeId`,
    'Destination-handled light belongs only to a bay named in EQUIVALENT_HEAD_MASKS.');
  }
  return carriers;
}

/** AMB-095. The masks of a drawn bay start at the outer face of the wall, and its product says how far behind it the glazing stands. */
function revealOf({ glazingToExteriorPlaneM: depth }: { glazingToExteriorPlaneM: number }, { widthM, heightM }: { widthM: number; heightM: number }) {
  return depth > 0 ? { reveal: { depth: meters(depth), width: meters(widthM), height: meters(heightM) } } : {};
}

/** Capture geometry, source declarations and independent exposure choices together. */
export function captureCompactEnvelope(input: CompactEnvelopeInput): CapturedEnvelope | InvalidEnvelope {
  const reasons: CompactAuthoringReason[] = [];
  const selectedPhysicalDescriptor = input === null || input === undefined ? undefined : Object.getOwnPropertyDescriptor(input, 'physicalHouse');
  const expertSelected = selectedPhysicalDescriptor !== undefined && selectedPhysicalDescriptor.enumerable &&
    'value' in selectedPhysicalDescriptor && selectedPhysicalDescriptor.value !== undefined;
  const need: NeedWithExpertReason = (condition, inputPath, message, metadata) => {
    if (!condition) reasons.push(expertSelected && metadata !== undefined
      ? { inputPath, message, code: metadata.code, componentId: metadata.componentId === undefined
        ? named(input.id) ? input.id : 'house' : metadata.componentId }
      : { inputPath, message });
  };
  // Check for malformed or unused thermal records before reading their fields.
  need(isRecord(input?.inertia), 'inertia', 'Declare the inertia record.',
    { code: input?.inertia === undefined ? 'MISSING_FACT' : 'INVALID_DECLARATION' });
  need(isRecord(input?.envelope), 'envelope', 'Declare the selected envelope record.',
    { code: input?.envelope === undefined ? 'MISSING_FACT' : 'INVALID_DECLARATION' });
  if (!isRecord(input?.inertia) || !isRecord(input?.envelope)) return { status: 'invalid', reasons };
  for (const key of Object.keys(input.inertia))
    need(['daily', 'sequential', 'annual', 'sequentialExchangeAreaRatio', 'annualExchangeAreaRatio', 'levelBasis'].includes(key),
      `inertia.${key}`, 'Unknown compact inertia field.', { code: 'INVALID_DECLARATION' });
  for (const key of Object.keys(input.envelope))
    need(['roofBoundary', 'externalShading', 'wall', 'slab', 'windowTypes', 'windows', 'bridges',
      'ceiling', 'attic', 'roof', 'intermediateFloorJunction'].includes(key),
    `envelope.${key}`, 'Unknown compact envelope field.', { code: 'INVALID_DECLARATION' });
  if (reasons.length > 0) return { status: 'invalid', reasons };
  // Capture this selected JSON method record once before any method/selector/loss property is read.
  // The same detached record owns validation, numerical preparation and published raw provenance.
  let selectedAttic: CompactLostAtticDeclaration | undefined;
  if (input?.envelope?.roofBoundary?.kind === 'LOST_ATTIC') {
    // Reject a known competing occupied-roof selector before requiring the unselected attic record.
    // Inspect own data only: this diagnostic does not invoke a geometry/kind accessor or relax later validation.
    const geometryDescriptor = Object.getOwnPropertyDescriptor(input, 'geometry');
    const enteredGeometry: unknown = geometryDescriptor !== undefined && geometryDescriptor.enumerable &&
      'value' in geometryDescriptor ? geometryDescriptor.value : undefined;
    const kindDescriptor = enteredGeometry !== null && typeof enteredGeometry === 'object' && !Array.isArray(enteredGeometry)
      ? Object.getOwnPropertyDescriptor(enteredGeometry, 'kind') : undefined;
    if (kindDescriptor !== undefined && kindDescriptor.enumerable && 'value' in kindDescriptor && kindDescriptor.value === 'OCCUPIED_GABLE')
      return { status: 'invalid', reasons: [{ inputPath: 'envelope.roofBoundary.kind',
        message: 'The occupied-gable geometry and roof boundary must agree.' }] };
    try { selectedAttic = captureOwnedField<CompactLostAtticDeclaration>(input.envelope, 'attic', 'envelope.attic'); }
    catch (error) { return { status: 'invalid', reasons: [{ inputPath: 'envelope.attic', message: String(error) }] }; }
  }
  let screening: ReturnType<typeof resolveRegulatoryInfiltrationScreening> | undefined;
  try { screening = resolveRegulatoryInfiltrationScreening(input?.windExposure); }
  catch (error) {
    if (!(error instanceof InfiltrationScreeningInputError)) throw error;
    reasons.push({ inputPath: 'windExposure', message: error.message });
  }
  let geometry: CompactGeometry;
  try { geometry = expertSelected ? captureOwnedField<CompactGeometry>(input, 'geometry', 'geometry') : input?.geometry; }
  catch (error) { return { status: 'invalid', reasons: [{ inputPath: 'geometry', message: String(error) }] }; }
  let physical: PreparedHouseAssembly | undefined;
  const physicalDescriptor = input === null || input === undefined ? undefined : Object.getOwnPropertyDescriptor(input, 'physicalHouse');
  if (physicalDescriptor !== undefined || (input !== null && input !== undefined && 'physicalHouse' in input)) {
    const absentOwnOptional = physicalDescriptor !== undefined && physicalDescriptor.enumerable &&
      'value' in physicalDescriptor && physicalDescriptor.value === undefined;
    if (!absentOwnOptional) try {
      const declared = captureOwnedField<PreparedHouseAssembly>(input, 'physicalHouse', 'physicalHouse');
      if (!geometry || !input.envelope) return { status: 'invalid', reasons: [{ inputPath: 'house', message: 'Physical house assembly requires its actual geometry/regulatory and construction declarations.' }] };
      const levelOwned = declared.drawing.kind === 'ORTHOGONAL_PARTIAL_UPPER_STOREY' || declared.drawing.kind === 'RECTANGULAR_PITCHED_ROOF';
      if (levelOwned && (!declared.referenceSurface || !declared.levelReferenceSurfaces))
        throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'physicalHouse.levelReferenceSurfaces', componentId: declared.drawing.id, message: 'Actual attributed useful level declarations required before partial revalidation.' });
      let reference: ResidentialHousePreparationInput['regulatorySurface'];
      if (levelOwned && declared.referenceSurface && declared.levelReferenceSurfaces) {
        const levels = declared.levelReferenceSurfaces;
        if (levels.length === 1 && declared.drawing.kind === 'RECTANGULAR_PITCHED_ROOF' && declared.drawing.levels.length === 1)
          reference = { levels: [levels[0]], source: declared.referenceSurface.source, floorAboveGroundM: geometry.floorAboveGroundM };
        else if (levels.length === 2)
          reference = { levels: [levels[0], levels[1]], source: declared.referenceSurface.source, floorAboveGroundM: geometry.floorAboveGroundM };
        else throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: 'physicalHouse.levelReferenceSurfaces', componentId: declared.drawing.id,
          message: 'Each actual heated level needs exactly one owned useful-area/room declaration.' });
      } else reference = { shabM2: compactShab(geometry), mainRooms: compactMainRooms(geometry), source: geometry.source, floorAboveGroundM: geometry.floorAboveGroundM };
      const ceiling = declared.drawing.kind === 'RECTANGULAR_PITCHED_ROOF' && declared.drawing.occupancy === 'LOST_ATTIC'
        ? captureOwnedField<HouseDeclarationSource & { uValue: number }>(input.envelope, 'ceiling', 'envelope.ceiling') : undefined;
      physical = prepareResidentialHouse({ house: declared.drawing,
        regulatorySurface: reference,
        envelope: { roofBoundary: input.envelope.roofBoundary, externalShading: input.envelope.externalShading, wallOffsetMeaning: declared.wallOffsetMeaning,
          slab: input.envelope.slab, wallConstructions: declared.wallConstructions,
          windowTypes: declared.windowTypes, junctionConstructions: declared.junctionConstructions,
          ...(declared.roofConstructions === undefined ? {} : { roofConstructions: declared.roofConstructions }),
          ...(declared.atticDeclaration === undefined ? {} : { attic: declared.atticDeclaration }),
          ...(ceiling === undefined ? {} : { ceiling }) } });
      if (physical.referenceSurface && (physical.referenceSurface.shabM2 !== compactShab(geometry) || physical.referenceSurface.mainRooms !== compactMainRooms(geometry)))
        throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: 'physicalHouse.referenceSurface', componentId: declared.drawing.id, message: 'Actual useful level sum and selected group/ECS normalization must agree.' });
      const actualProducts = captureOwnedField<CompactResidentialConstructionInput['envelope']['windowTypes']>(input.envelope, 'windowTypes', 'envelope.windowTypes');
      // Compare only the selected house product declarations, including their source/status. Both inputs
      // have already passed own-data capture; key order is not product identity and cannot change equality.
      const productData = (value: unknown): string => {
        if (Array.isArray(value)) return '[' + value.map(productData).join(',') + ']';
        if (value !== null && typeof value === 'object') return '{' + Object.entries(value)
          .sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => JSON.stringify(key) + ':' + productData(child)).join(',') + '}';
        const encoded = JSON.stringify(value);
        if (encoded === undefined) throw new Error('A selected house product requires explicit JSON operands.');
        return encoded;
      };
      if (declared.drawing.kind === 'ORTHOGONAL_SINGLE_LEVEL' &&
          (geometry.pressureHeightBand === undefined ? declared.drawing.pressureHeightBand !== undefined
            : declared.drawing.pressureHeightBand === undefined ||
              productData(geometry.pressureHeightBand) !== productData(declared.drawing.pressureHeightBand))) {
        throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: 'geometry.pressureHeightBand',
          componentId: declared.drawing.id, message: 'Compact pressure band must match its actual prepared physical owner.' });
      }
      if (physical.derived.pitchedRoof !== undefined && declared.drawing.kind === 'RECTANGULAR_PITCHED_ROOF') {
        const owner = declared.drawing, pitched = physical.derived.pitchedRoof, refs = physical.levelReferenceSurfaces;
        const consistent = (matches: boolean, path: string) => {
          if (!matches) throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: path, componentId: owner.id,
            message: 'Duplicated compact pitched fact must match its actual prepared physical owner.' });
        };
        // Same finite representation-only policy as the admitted physical geometry producer.
        // This compares duplicated continuous dimensions, never source selectors or output values.
        const sameComputedGeometry = (a: unknown, b: unknown): boolean => typeof a === 'number' && typeof b === 'number' &&
          Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
        consistent(geometry.storeys === owner.levels.length, 'geometry.storeys');
        const points = physical.derived.interiorVertices;
        consistent(sameComputedGeometry(geometry.widthM, Math.max(...points.map(point => point.xM)) - Math.min(...points.map(point => point.xM))), 'geometry.widthM');
        consistent(sameComputedGeometry(geometry.depthM, Math.max(...points.map(point => point.yM)) - Math.min(...points.map(point => point.yM))), 'geometry.depthM');
        consistent(geometry.source === owner.roofProfile.source, 'geometry.source');
        consistent(geometry.floorAboveGroundM === declared.referenceSurface?.floorAboveGroundM, 'geometry.floorAboveGroundM');
        if (!refs || refs.length !== owner.levels.length) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'physicalHouse.levelReferenceSurfaces', componentId: owner.id,
          message: 'Each actual heated level needs its own original useful area and room record.' });
        if (owner.occupancy === 'HEATED_GABLE') {
          if (geometry.kind !== 'OCCUPIED_GABLE') throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: 'geometry.kind', componentId: owner.id, message: 'Actual heated gable owner required.' });
          consistent(geometry.ridgeAxis === owner.ridgeAxis, 'geometry.ridgeAxis');
          consistent(geometry.pressureHeightBand !== undefined && productData(geometry.pressureHeightBand) === productData(owner.pressureHeightBand), 'geometry.pressureHeightBand');
          const level = geometry.storeys === 1 ? geometry.level : geometry.upper, index = geometry.storeys === 1 ? 0 : 1;
          const prefix = geometry.storeys === 1 ? 'geometry.level' : 'geometry.upper';
          if (!level) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: prefix, componentId: owner.id, message: 'Actual heated pitched level declaration required.' });
          consistent(sameComputedGeometry(level.eavesHeightM, pitched.interiorEavesHeightM), `${prefix}.eavesHeightM`);
          consistent(sameComputedGeometry(level.ridgeHeightM, pitched.interiorRidgeHeightM), `${prefix}.ridgeHeightM`);
          consistent(level.shabM2 === refs[index].shabM2, `${prefix}.shabM2`);
          consistent(level.mainRooms === refs[index].mainRooms, `${prefix}.mainRooms`);
          consistent(level.source === refs[index].source, `${prefix}.source`);
          if (geometry.storeys === 2) {
            if (!geometry.ground || !geometry.intermediateFloor || !owner.intermediateFloor)
              throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'geometry.ground', componentId: owner.id, message: 'Actual lower heated level and intermediate solid required.' });
            consistent(sameComputedGeometry(geometry.ground.interiorHeightM, owner.levels[0].drawing.interiorHeightM), 'geometry.ground.interiorHeightM');
            consistent(geometry.ground.shabM2 === refs[0].shabM2, 'geometry.ground.shabM2');
            consistent(geometry.ground.mainRooms === refs[0].mainRooms, 'geometry.ground.mainRooms');
            consistent(geometry.ground.source === refs[0].source, 'geometry.ground.source');
            consistent(sameComputedGeometry(geometry.intermediateFloor.thicknessM, owner.intermediateFloor.thicknessM), 'geometry.intermediateFloor.thicknessM');
          } else consistent(geometry.ground === undefined && geometry.upper === undefined && geometry.intermediateFloor === undefined, 'geometry.intermediateFloor');
        } else {
          if (geometry.kind !== undefined) throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: 'geometry.kind', componentId: owner.id, message: 'Lost attic retains actual ordinary heated levels, not a heated gable.' });
          if (geometry.storeys === 1) {
            consistent(sameComputedGeometry(geometry.heightM, owner.levels[0].drawing.interiorHeightM), 'geometry.heightM');
            consistent(geometry.pressureHeightBand !== undefined && productData(geometry.pressureHeightBand) === productData(owner.pressureHeightBand), 'geometry.pressureHeightBand');
          }
          else {
            if (!geometry.levels || !geometry.intermediateFloor || !owner.intermediateFloor)
              throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'geometry.levels', componentId: owner.id, message: 'Actual heated level/solid declarations required.' });
            for (const [index, level] of owner.levels.entries()) consistent(sameComputedGeometry(geometry.levels[index]?.interiorHeightM, level.drawing.interiorHeightM), `geometry.levels[${index}].interiorHeightM`);
            consistent(sameComputedGeometry(geometry.intermediateFloor.thicknessM, owner.intermediateFloor.thicknessM), 'geometry.intermediateFloor.thicknessM');
            consistent(geometry.pressureHeightBand !== undefined && productData(geometry.pressureHeightBand) === productData(owner.pressureHeightBand), 'geometry.pressureHeightBand');
          }
        }

        // REQ-084/085: the ordinary lost-attic compact projection has only total SHAB.
        // Bind actual own-floor air service to the original useful level owners, as on the partial-house seam.
        if (input.installation?.kind === AIR_TO_AIR_INSTALLATION && owner.occupancy === 'LOST_ATTIC' && owner.levels.length === 2) {
          const floors = input.installation.emitter.twoStoreyPlacement?.floors;
          if (Array.isArray(floors)) for (const [index, floor] of floors.entries()) {
            if (!floor || (floor.level !== 'GROUND' && floor.level !== 'UPPER')) continue; // Existing closed placement validator owns malformed/unknown levels.
            const ownedLevel = owner.levels[floor.level === 'GROUND' ? 0 : 1];
            if (!ownedLevel) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'physicalHouse.levelReferenceSurfaces', componentId: owner.id,
              message: 'Actual named heated level required for own-floor air service.' });
            const actual = refs.find(level => level.levelId === ownedLevel.drawing.id);
            if (!actual) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'physicalHouse.levelReferenceSurfaces', componentId: ownedLevel.drawing.id,
              message: 'Original owned useful level declaration required before air-system pairing.' });
            if (nonDuctedAirServedAreaSumIssue([floor.areaM2], actual.shabM2) !== undefined)
              throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: `installation.emitter.twoStoreyPlacement.floors[${index}].areaM2`, componentId: ownedLevel.drawing.id,
                message: 'Named air service must match this actual lost-attic heated level useful area under the existing float-rounding-only policy.' });
          }
        }
        if (declared.drawing.occupancy === 'HEATED_GABLE' && input.envelope.roofBoundary.kind === 'OCCUPIED_GABLE') {
          const roof = captureOwnedField<CompactResidentialConstructionInput['envelope']['roof']>(input.envelope, 'roof', 'envelope.roof');
          if (!roof || !('slopes' in roof) || !Array.isArray(roof.slopes) || roof.slopes.length !== 2)
            throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'envelope.roof.slopes', componentId: declared.drawing.id,
              message: 'Actual two-slope source product declaration required.' });
          for (const [index, slope] of physical.derived.pitchedRoof.slopes.entries()) {
            const product = physical.roofConstructions?.[slope.constructionId];
            if (!product || roof.slopes[index] === undefined || productData(roof.slopes[index]) !== productData({ construction: product.construction,
              uValue: product.uValue, colorClass: product.colorClass, source: product.source }))
              throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: `envelope.roof.slopes[${index}]`, componentId: slope.id,
                message: 'Actual selected slope product must match its prepared construction owner.' });
          }
        }
        if (declared.drawing.occupancy === 'LOST_ATTIC' && input.envelope.roofBoundary.kind === 'LOST_ATTIC') {
          const attic = physical.derived.pitchedRoof.attic, declaration = selectedAttic;
          if (!attic || !physical.atticDeclaration || !declaration) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: 'physicalHouse.atticDeclaration', componentId: declared.drawing.id,
            message: 'Actual lost-attic enclosure and raw method declaration required.' });
          if (declaration.method === 'EXPLICIT_LOSSES') {
            if (physical.atticDeclaration.method !== 'EXPLICIT_LOSSES' || productData(declaration.losses) !== productData(physical.atticDeclaration.losses))
              throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: 'envelope.attic.losses', componentId: declaration.id, message: 'Selected complete H/Q balance must match the prepared raw owner.' });
          } else {
            if (physical.atticDeclaration.method !== 'DEFAULT_TABLE' || declaration.selector.ratioSource.kind !== 'ATTRIBUTABLE_AREAS' ||
                declaration.selector.ratioSource.aiuArea !== attic.aiuM2 || declaration.selector.ratioSource.aueArea !== attic.aueM2)
              throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: 'envelope.attic.selector.ratioSource', componentId: declaration.id,
                message: 'Selected table requires the complete actual pitched enclosure areas, not an independent ratio or partial slope sum.' });
            const { ratioSource: _compiledAreas, ...table } = declaration.selector; void _compiledAreas;
            if (productData(table) !== productData(physical.atticDeclaration.selector))
              throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: 'envelope.attic.selector', componentId: declaration.id, message: 'Insulation/ventilation source choices must match the prepared raw attic.' });
          }
          for (const field of ['id', 'source', 'solarized', 'dhwHeatRejection'] as const)
            if (declaration[field] !== physical.atticDeclaration[field])
              throw new HouseGeometryError({ code: 'CONFLICTING_DECLARATION', inputPath: `envelope.attic.${field}`, componentId: declaration.id, message: 'Actual selected attic declaration must retain its prepared identity/source/classification.' });
        }
      }
      for (const typeId of new Set(physical.derived.bays.map(bay => bay.typeId))) {
        const product = physical.windowTypes[typeId];
        const expected = { ...product, basis: product.productBasis };
        if (!Object.hasOwn(actualProducts, typeId) || productData(actualProducts[typeId]) !== productData(expected))
          return { status: 'invalid', reasons: [{ inputPath: `envelope.windowTypes.${typeId}`,
            message: 'Selected physical catalogue and assembled window declaration conflict; the built product must match its actual source/status owner.',
            code: 'CONFLICTING_DECLARATION', componentId: typeId }] };
      }
    } catch (error) {
      return { status: 'invalid', reasons: [{ inputPath: error instanceof HouseGeometryError ? error.issue.inputPath : 'physicalHouse', message: String(error),
        ...(error instanceof HouseGeometryError ? { code: error.issue.code, componentId: error.issue.componentId } : {}) }] };
    }
  }
  need((geometry?.basis === 'ACTUAL_DECLARATION' || geometry?.basis === 'REFERENCE_HOUSE') &&
    named(geometry?.source), 'geometry.source', 'Declare whether physical dimensions are actual or a named reference house.');
  for (const field of geometry?.kind === 'OCCUPIED_GABLE' ? ['widthM', 'depthM'] as const
    : geometry?.storeys === 2 ? ['widthM', 'depthM', 'shabM2'] as const
    : ['widthM', 'depthM', 'heightM', 'shabM2'] as const)
    need(positive(geometry?.[field]), `geometry.${field}`, 'A finite positive physical/regulatory value is required.');
  validateStoreys(input, need, reasons, screening?.exposure, physical, geometry);
  need(nonnegative(geometry?.floorAboveGroundM), 'geometry.floorAboveGroundM', 'Declare a finite nonnegative height.');
  need(Number.isInteger(compactMainRooms(geometry)) &&
    compactMainRooms(geometry) >= 1 && compactMainRooms(geometry) <= 7,
    geometry?.kind === 'OCCUPIED_GABLE' ? 'geometry' : 'geometry.mainRooms', 'Declare one to seven main rooms in total.');
  need(named(input?.site?.department) && named(input?.site?.climateZone) &&
    Number.isFinite(input.site.altitude) && Number.isFinite(input.site.latitude) &&
    Number.isFinite(input.site.longitude) && Number.isFinite(input.site.timeZone),
  'site', 'Declare a complete weather-matched location.');
  need(input?.noiseZone !== undefined, 'noiseZone', 'Declare bay noise exposure.');
  need(input?.noiseZone === 'BR1' || input?.noiseZone === 'BR2' || input?.noiseZone === 'BR3',
    'noiseZone', 'The selected uniform-facade route requires one BR1/BR2/BR3 exposure.');
  need(input?.openingStackHeight !== undefined, 'openingStackHeight', 'Declare the physical opening span.');
  need(input?.openingStackHeight?.kind !== 'OFFICIAL_INPUT_FILE', 'openingStackHeight',
    'A compact physical house cannot use an official-file replay opening span.');
  need(nonnegative(input?.q4PaSurf), 'q4PaSurf', 'Declare effective airtightness.');

  need(Number.isInteger(input.inertia.daily?.inertiaClass),
    'inertia', 'Declare the daily inertia class.');
  need(input?.envelope !== undefined, 'envelope', 'Declare the selected envelope.');
  const shadingKind = input?.envelope?.externalShading?.kind as string | undefined;
  need((shadingKind === 'NO_EXTERNAL_MASKS' || shadingKind === 'EQUIVALENT_HEAD_MASKS') &&
    named(input.envelope.externalShading.source), 'envelope.externalShading',
  'Explicitly elect and source the unshaded exterior-facade route or per-bay equivalent head masks.');
  need(positive(input?.envelope?.wall?.uValue) && named(input?.envelope?.wall?.source), 'envelope.wall', 'Declare assembled wall U and source.');
  need(typeof input?.envelope?.wall?.colorClass === 'string' &&
    ['CLAIR', 'MOYEN', 'SOMBRE', 'NOIR'].includes(input.envelope.wall.colorClass),
    'envelope.wall.colorClass', 'Select a source Table 66 exterior color class.');
  const roofBoundary = input?.envelope?.roofBoundary?.kind;
  need(roofBoundary === 'LOST_ATTIC' || roofBoundary === 'EXTERIOR_FLAT_ROOF' || roofBoundary === 'OCCUPIED_GABLE',
    'envelope.roofBoundary.kind', 'Explicitly select a lost attic, ordinary exterior flat roof or occupied gable.');
  need((geometry?.kind === 'OCCUPIED_GABLE') === (roofBoundary === 'OCCUPIED_GABLE'),
    'envelope.roofBoundary.kind', 'The occupied-gable geometry and roof boundary must agree.');
  if (roofBoundary === 'OCCUPIED_GABLE') {
    if (isRecord(input.envelope.wall)) for (const key of Object.keys(input.envelope.wall))
      need(['uValue', 'colorClass', 'source'].includes(key), `envelope.wall.${key}`, 'This route requires one actual construction applicable to all four facades; distinct gable/eave constructions require a separate declaration.');
    for (const key of Object.keys(input.envelope.roofBoundary)) need(key === 'kind', `envelope.roofBoundary.${key}`, 'Unknown occupied-gable boundary field.');
    const roof: unknown = input.envelope.roof;
    need(isRecord(roof), 'envelope.roof', 'Declare the two ordinary assembled roof slopes.');
    if (isRecord(roof)) {
      for (const key of Object.keys(roof)) need(key === 'slopes', `envelope.roof.${key}`, 'Only two opaque slopes are admitted; no rooflights, dormers or attic.');
      need(Array.isArray(roof.slopes) && roof.slopes.length === 2, 'envelope.roof.slopes', 'Declare exactly two slopes in WEST/EAST or NORTH/SOUTH order.');
      if (Array.isArray(roof.slopes)) for (const [index, slope] of roof.slopes.entries()) {
        const path = `envelope.roof.slopes[${index}]`;
        need(isRecord(slope), path, 'Declare the actual slope construction, assembled U, color and source.');
        if (!isRecord(slope)) continue;
        for (const key of Object.keys(slope)) need(['construction', 'uValue', 'colorClass', 'source'].includes(key), `${path}.${key}`, 'Unknown ordinary-roof slope field.');
        need(slope.construction === 'ORDINARY_DECLARED_ASSEMBLED', `${path}.construction`, 'Elect the ordinary non-inverted, non-ventilated, non-vegetated assembled roof.');
        need(positive(slope.uValue), `${path}.uValue`, 'Declare finite positive assembled upward-flow roof U (Incl_k = 2).');
        need(['CLAIR', 'MOYEN', 'SOMBRE', 'NOIR'].includes(slope.colorClass as string), `${path}.colorClass`, 'Declare the actual exterior color class.');
        need(named(slope.source), `${path}.source`, 'Attribute the actual assembled U and color of this slope.');
      }
    }
    need(input.envelope.ceiling === undefined, 'envelope.ceiling', 'A fully heated gable has no attic ceiling.');
    need(input.envelope.attic === undefined, 'envelope.attic', 'A fully heated gable has no unheated attic.');
  } else if (roofBoundary === 'LOST_ATTIC') {
    need(positive(input.envelope.ceiling?.uValue) && named(input.envelope.ceiling?.source),
      'envelope.ceiling', 'Declare assembled ceiling U and source.');
    need(named(selectedAttic?.id) && named(selectedAttic?.source) &&
      selectedAttic?.solarized === false && selectedAttic?.dhwHeatRejection === 0,
      'envelope.attic', 'Declare a named non-solarized, zero-rejection lost attic.');
    if (selectedAttic?.method === 'EXPLICIT_LOSSES') {
      need(selectedAttic.selector === undefined && selectedAttic.losses !== undefined,
        'envelope.attic.losses', 'Declare exactly one complete explicit Hiu/Hue/Qiu/Que balance, without a table selector.');
    } else {
      need(selectedAttic?.method === undefined || selectedAttic.method === 'DEFAULT_TABLE',
        'envelope.attic.method', 'Select EXPLICIT_LOSSES or DEFAULT_TABLE.');
      need(selectedAttic?.selector !== undefined &&
        typeof selectedAttic.selector === 'object' && selectedAttic.selector !== null &&
        !('losses' in selectedAttic.selector) && selectedAttic.losses === undefined,
        'envelope.attic.selector', 'Declare exactly one source table selector, without H/Q losses.');
    }
    need(input.envelope.roof === undefined, 'envelope.roof',
      'A lost-attic ceiling cannot also declare an exterior roof.');
  } else if (roofBoundary === 'EXTERIOR_FLAT_ROOF') {
    need(input.envelope.roof?.construction === 'ORDINARY_DECLARED_ASSEMBLED',
      'envelope.roof.construction', 'Elect the ordinary non-inverted, non-ventilated, non-vegetated assembled roof route.');
    need(positive(input.envelope.roof?.uValue), 'envelope.roof.uValue',
      'Declare finite positive assembled exterior upward-flow roof U.');
    need(named(input.envelope.roof?.source), 'envelope.roof.source',
      'Attribute the assembled roof U and exterior color.');
    need(typeof input.envelope.roof?.colorClass === 'string' &&
      ['CLAIR', 'MOYEN', 'SOMBRE', 'NOIR'].includes(input.envelope.roof.colorClass),
      'envelope.roof.colorClass', 'Select a source Table 66 exterior color class.');
    need(input.envelope.ceiling === undefined, 'envelope.ceiling',
      'An exterior roof cannot also declare an attic ceiling.');
    need(input.envelope.attic === undefined, 'envelope.attic',
      'An exterior roof cannot also declare an attic or selector.');
  }
  need(input?.envelope?.slab?.insulation?.kind === 'CONTINUOUS' && named(input?.envelope?.slab?.source),
    'envelope.slab', 'Declare sourced continuous slab materials.');
  need(physical === undefined
    ? Array.isArray(input?.envelope?.windows) && input.envelope.windows.length > 0
    : physical.derived.bays.length > 0,
    physical === undefined ? 'envelope.windows' : 'house.bays', 'Declare actual facade openings.');
  need(input?.envelope?.windowTypes !== undefined && input.envelope.windowTypes !== null &&
    typeof input.envelope.windowTypes === 'object' && !Array.isArray(input.envelope.windowTypes),
  'envelope.windowTypes', 'Declare reusable window types.');
  if (Array.isArray(input.envelope.windows)) for (const [index, bay] of input.envelope.windows.entries())
    need(isRecord(bay), `envelope.windows[${index}]`, 'Use a window record with facade, type and area.');
  if (isRecord(input.envelope.windowTypes)) for (const [id, product] of Object.entries(input.envelope.windowTypes))
    need(named(id) && isRecord(product), `envelope.windowTypes.${id}`, 'Each window type needs a name and a product record.');
  need(Array.isArray(input?.envelope?.bridges), 'envelope.bridges', 'Declare physical bridges, including an empty inventory.');

  if (reasons.length) return { status: 'invalid', reasons };
  if (screening === undefined) throw new Error('Validated exposure has no prepared selector.');
  return { status: 'ready' as const, geometry, physical, selectedAttic, screening, need, reasons };
}

/** Film direction describes the physical slab. The optional Cep route only adds attribution. */
export function buildCompactEnvelope(selected: CompactEnvelopeInput, facts: CapturedEnvelope, {
  heatFlow, wetRoomInventory, assumptions, edition,
}: {
  heatFlow: 'DOWNWARD' | 'UPWARD';
  wetRoomInventory: ResidentialDwellingWetRoomInventory;
  assumptions: ResidentialHouseRequest['assumptions'];
  edition?: ResidentialEdition;
}) {
  const { geometry, physical, selectedAttic, screening, need, reasons } = facts;
  const g = geometry, e = selected.envelope;
  const occupiedRoof = e.roof !== undefined && 'slopes' in e.roof ? e.roof : undefined;
  const flatRoof = e.roof !== undefined && !('slopes' in e.roof) ? e.roof : undefined;
  if (physical !== undefined) {
    need(physical.drawing.kind === 'RECTANGULAR_PITCHED_ROOF'
      ? physical.derived.kind === 'PITCHED_ROOF' && physical.derived.pitchedRoof !== undefined && g.storeys === physical.drawing.levels.length &&
        (physical.drawing.occupancy === 'HEATED_GABLE' ? g.kind === 'OCCUPIED_GABLE' && e.roofBoundary.kind === 'OCCUPIED_GABLE'
          : g.kind === undefined && e.roofBoundary.kind === 'LOST_ATTIC')
      : e.roofBoundary.kind === 'EXTERIOR_FLAT_ROOF' &&
        (physical.drawing.kind === 'ORTHOGONAL_PARTIAL_UPPER_STOREY'
          ? g.storeys === 2 && physical.derived.kind === 'PARTIAL_UPPER_STOREY' && physical.derived.partialUpperStorey !== undefined
          : g.storeys === 1), 'house',
      physical.drawing.kind === 'RECTANGULAR_PITCHED_ROOF'
        ? 'The physical pitched house requires its actual heated-level count and matching heated-gable or lost-attic boundary.'
        : 'The physical house seam requires its validated one-level or actual partial-upper drawing and ordinary flat roof assembly.');
    need(e.windows.length === 0 && e.bridges.length === 0 && e.externalShading.kind === 'NO_EXTERNAL_MASKS',
      'envelope', 'Physical face/bay/junction ownership replaces preset inventories, never combines with a second rectangle envelope.');
  }
  const footprint = physical === undefined ? g.widthM * g.depthM : physical.derived.floorAreaM2;
  const perimeter = physical === undefined ? 2 * (g.widthM + g.depthM) : physical.derived.groundPerimeterM;
  if (g.storeys === 1)
    need(compactShab(g) <= footprint, 'geometry.shabM2', 'SHAB cannot exceed the selected one-storey physical footprint.');
  else if (g.kind !== 'OCCUPIED_GABLE') need(compactShab(g) <= (physical?.derived.partialUpperStorey === undefined ? 2 * footprint : physical.derived.partialUpperStorey.heatedFloorAreaM2), 'geometry.shabM2',
    'SHAB cannot exceed the summed floor area of the two equal storeys (2 × widthM × depthM).');
  // ✅ REQ-085, Annexe IV §1.3.5 « Seules les dimensions intérieures doivent être utilisées pour le calcul des
  // déperditions : Ne sont prises en compte que les parties des parois ayant deux faces, l'une intérieure et
  // l'autre, soit extérieure […] en regard l'une de l'autre. » and « La dimension intérieure d'une paroi verticale
  // doit inclure les épaisseurs des aménagements intérieurs […] Sinon la dimension intérieure doit s'arrêter au
  // niveau des aménagements. » (A4 400–401 and 421 are load-bearing; Figure 8, caption A4 425, is illustrative).
  // The exterior wall height is therefore the sum of the interior storey heights; the intermediate-floor band
  // has no interior face and is carried by the intermediate-floor junction bridge: its per-junction Ψ (A4 470)
  // weighted by its length from interior dimensions (A4 7890 / J 64005), the interior perimeter. One storey
  // keeps its single interior height unchanged.
  const shab = compactShab(g), mainRooms = compactMainRooms(g);
  const occupied = g.kind === 'OCCUPIED_GABLE' ? g : undefined;
  const occupiedLevel = occupied === undefined ? undefined : occupied.storeys === 1 ? occupied.level : occupied.upper;
  const physicalPitch = physical?.derived.pitchedRoof;
  const physicalPitchedDrawing = physical?.drawing.kind === 'RECTANGULAR_PITCHED_ROOF' ? physical.drawing : undefined;
  const rise = occupiedLevel === undefined ? undefined : occupiedLevel.ridgeHeightM - occupiedLevel.eavesHeightM;
  const span = occupied?.ridgeAxis === 'NORTH_SOUTH' ? g.widthM : g.depthM;
  const ridgeLength = occupied?.ridgeAxis === 'NORTH_SOUTH' ? g.depthM : g.widthM;
  const pitched = occupied === undefined || rise === undefined ? undefined : physicalPitch !== undefined ? {
    slopeAreaM2: physicalPitch.slopes[0].lossAreaM2, inclinationDegrees: physicalPitch.slopes[0].inclinationDegrees,
    slopeFacades: [physicalPitch.slopes[0].facade, physicalPitch.slopes[1].facade] as [FourFacades, FourFacades] } : {
    slopeAreaM2: ridgeLength * Math.hypot(span / 2, rise), inclinationDegrees: Math.atan(2 * rise / span) * 180 / Math.PI,
    slopeFacades: (occupied.ridgeAxis === 'NORTH_SOUTH' ? ['WEST', 'EAST'] : ['NORTH', 'SOUTH']) as [FourFacades, FourFacades] };
  // ✅ Annexe IV §1.3.5 interior faces: the triangular gable is heated envelope, not an attic ceiling.
  // Centred equal-eave geometry gives each slope L·hypot(S/2,r); β = atan(2r/S) from horizontal
  // (Annexe III Table48), each gable S·(h_ground+h_eaves)+S·r/2 and each eave L·(h_ground+h_eaves).
  const wallHeight = g.kind === 'OCCUPIED_GABLE'
    ? g.storeys === 1 ? g.level.eavesHeightM : g.ground.interiorHeightM + g.upper.eavesHeightM
    : g.storeys === 1 ? g.heightM : g.levels[0].interiorHeightM + g.levels[1].interiorHeightM;
  const grossWalls = { NORTH: g.widthM * wallHeight, EAST: g.depthM * wallHeight,
    SOUTH: g.widthM * wallHeight, WEST: g.depthM * wallHeight };
  if (occupied !== undefined && rise !== undefined) for (const facade of occupied.ridgeAxis === 'NORTH_SOUTH'
    ? ['NORTH', 'SOUTH'] as const : ['EAST', 'WEST'] as const) grossWalls[facade] += span * rise / 2;
  if (physicalPitch !== undefined && physical !== undefined) for (const facade of Object.keys(grossWalls) as FourFacades[])
    grossWalls[facade] = physical.derived.faces.filter(face => face.orientation === facadeOrientation[facade]).reduce((total, face) => total + face.grossLossAreaM2, 0);
  // 🔧 Physical air volume of the fully heated prism, excluding the intermediate-floor band (REQ-085).
  const volume = physical === undefined
    ? rise === undefined ? footprint * wallHeight : footprint * wallHeight + footprint * rise / 2
    : physical.derived.volumeM3;
  if (occupied !== undefined && pitched !== undefined) {
    need(positive(footprint) && positive(volume) && Number.isFinite(shab) &&
      Object.values(grossWalls).every(positive), 'geometry', 'Occupied-gable dimensions must produce finite positive physical areas and heated-air volume.');
    need(positive(pitched.slopeAreaM2) && positive(pitched.inclinationDegrees) && pitched.inclinationDegrees < 90,
      occupied.storeys === 1 ? 'geometry.level.ridgeHeightM' : 'geometry.upper.ridgeHeightM', 'The actual gable slope must be representable as a finite positive area and inclination strictly between 0 and 90 degrees.');
    need(pitched.inclinationDegrees !== 60, occupied.storeys === 1 ? 'geometry.level.ridgeHeightM' : 'geometry.upper.ridgeHeightM',
      'At exactly 60 degrees from horizontal the source permeability facade/roof classification leaves the 30-degree-from-vertical boundary unassigned (REQ-023).');
  }
  const twoStorey = g.storeys === 1 ? undefined : (() => {
    // ✅ Annexe III §5.6 (A 4384) defines h_zone as « Hauteur entre le point le plus bas de la zone
    // et le point le plus haut de la zone ». This includes the intermediate floor. Housing limits
    // defect heights to min(h_zone, 3) (§5.6.3.3.1) and has δ_permea_verticale = 0.
    const hZone = physicalPitch !== undefined ? physicalPitch.hZoneM : physical?.derived.partialUpperStorey !== undefined ? physical.derived.partialUpperStorey.hZoneM : g.kind === 'OCCUPIED_GABLE'
      ? g.ground.interiorHeightM + g.intermediateFloor.thicknessM + g.upper.ridgeHeightM
      : g.levels[0].interiorHeightM + g.intermediateFloor.thicknessM + g.levels[1].interiorHeightM;
    const grossWallAreasM2 = grossWalls;
    if (occupied !== undefined) need(positive(hZone), 'geometry', 'The actual lowest-to-highest pressure-zone height must be finite and positive.');
    // 🔧 Annexe III A 19058 names « Volume du groupe » without giving a formula.
    // Use heated air volume, excluding the solid intermediate floor. Group volume
    // enters the moisture balance, subsequent air density and ceiling-fan air speed.
    const derived: CompactTwoStoreyDerived = { wallHeightM: wallHeight, grossWallAreasM2,
      ...(rise === undefined ? {} : { gableRiseM: rise }), volumeM3: volume, intermediateFloorJunctionLengthM: physical === undefined ? perimeter : physical.junctions.filter(j => j.geometry.kind === 'WALL_INTERMEDIATE_FLOOR').reduce((sum, j) => sum + j.geometry.lengthM, 0), hZoneM: hZone };
    const junction = e.intermediateFloorJunction;
    // validateStoreys refuses a two-storey input without the junction; fail loudly if that contract breaks.
    if (junction === undefined && physicalPitch === undefined) throw new Error('Invariant: a validated two-storey house declares envelope.intermediateFloorJunction.');
    return { derived, junction, band: g.pressureHeightBand };
  })();
  // ✅ REQ-007: the group's useful area A_gr is the caller's SHAB, not the footprint. Annexe III
  // A_gr « Surface utile du groupe g de la zone »; Annexe IV Th-I « La surface utile d'un bâtiment ou
  // d'une partie de bâtiment est la surface habitable pour les logements »; §1.3.2 « La surface habitable
  // Shab pour les bâtiments résidentiels »; Eq 313 A_tparois = 4,5 × A_gr; the per-m² inertia inputs are
  // « ramenée à la surface utile du groupe A_gr » (input table, A 9772–9779) and Eqs 317–322 multiply them
  // back by that area. Slab, roof, facades and the air volume stay on the physical footprint.
  const groupArea = squareMeters(shab);
  if (e.roofBoundary.kind === 'LOST_ATTIC' && selectedAttic?.method !== 'EXPLICIT_LOSSES') {
    const ratio = selectedAttic?.selector.ratioSource;
    if (ratio?.kind === 'ATTRIBUTABLE_AREAS') need(ratio.aiuArea === footprint, 'envelope.attic.selector.ratioSource.aiuArea',
      'Heated-to-attic ceiling area must equal the selected physical footprint.');
  }
  const placed = { NORTH: 0, EAST: 0, SOUTH: 0, WEST: 0 };
  if (physical !== undefined) for (const [index, bay] of physical.derived.bays.entries())
    need(Object.hasOwn(e.windowTypes, bay.typeId), `house.bays[${index}].typeId`, 'Reference the actual reusable window product for each hosted physical bay.');
  for (const [index, bay] of e.windows.entries()) {
    need(Object.hasOwn(placed, bay.facade), `envelope.windows[${index}].facade`, 'Use one of the four physical facades.');
    need(positive(bay.areaM2), `envelope.windows[${index}].areaM2`, 'Opening area must be positive.');
    need(Object.hasOwn(e.windowTypes, bay.typeId), `envelope.windows[${index}].typeId`, 'Reference one declared reusable window type.');
    if (Object.hasOwn(placed, bay.facade) && Number.isFinite(bay.areaM2)) placed[bay.facade] += bay.areaM2;
  }
  for (const facade of Object.keys(placed) as FourFacades[]) need(placed[facade] < grossWalls[facade],
    `envelope.windows.${facade}`, 'Openings must leave positive opaque area on each facade.');
  for (const [key, type] of Object.entries(e.windowTypes)) {
    need(named(type.source) && positive(type.uValue) && type.assembledSolarFactors?.c !== undefined &&
      type.assembledSolarFactors?.e !== undefined && type.bareLight !== undefined && type.revealNearMask !== undefined &&
      nonnegative(type.aouvMaxFraction) && type.hasSecondPM === false, `envelope.windowTypes.${key}`,
    'Declare attributable bare c/e, light, reveal, thermal and opening data.');
    if (type.pmType !== undefined) requireShutterControl(type, `envelope.windowTypes.${key}`, need);
    if (type.pmType !== undefined) need(
      type.uValueWithPM !== undefined &&
      type.protectedAssembledSolarFactors?.c !== undefined && type.protectedAssembledSolarFactors?.e !== undefined &&
      type.protectedLightTransmission !== undefined && type.pmAirPassageClass !== undefined,
    `envelope.windowTypes.${key}`,
    'A protected type needs independent protected c/e, light, U and control declarations.');
    if (type.assembledSolarFactors?.c) try { validateSwComponents(type.assembledSolarFactors.c, `Window type ${key} c`); }
      catch (error) { reasons.push({ inputPath: `envelope.windowTypes.${key}.assembledSolarFactors.c`, message: String(error) }); }
    if (type.assembledSolarFactors?.e) try { validateSwComponents(type.assembledSolarFactors.e, `Window type ${key} e`); }
      catch (error) { reasons.push({ inputPath: `envelope.windowTypes.${key}.assembledSolarFactors.e`, message: String(error) }); }
  }
  // REQ-032. Capture planar-bridge inputs before calculating the factor on the selected facade.
  const sourceBridges = new Map<number, CompactPlanarBridge>();
  for (let index = 0; index < e.bridges.length; index++) {
    const path = `envelope.bridges[${index}]`;
    try {
      const bridge = planarDataOperand(e.bridges, String(index), path) as CompactEnvelope['bridges'][number];
      if (!bridge || typeof bridge !== 'object') throw new PlanarBridgeAuthoringError(path, 'A bridge declaration is required.');
      if ('solar' in bridge) {
        planarDataOperand(bridge, 'solar', `${path}.solar`);
        const captured = captureCompactPlanarBridge(bridge, path);
        const planeArea = grossWalls[captured.solar.planeFacade] - placed[captured.solar.planeFacade];
        need(planeArea > 0, `${path}.solar.planeFacade`, 'The actual ordinary exterior factor plane needs positive opaque area.');
        sourceBridges.set(index, captured);
      } else need(nonnegative(bridge.psiValue) && positive(bridge.lengthM) && nonnegative(bridge.sfC) &&
        bridge.sfC <= 1 && nonnegative(bridge.sfE) && bridge.sfE <= 1 && named(bridge.source),
        path, 'Declare sourced physical Ψ·length with independent Sf-c/e.');
    } catch (error) {
      reasons.push({ inputPath: error instanceof PlanarBridgeAuthoringError ? error.inputPath : path, message: String(error) });
    }
  }
  if (reasons.length) return { status: 'invalid' as const, reasons };
  const overhangCarriers = authorExternalShading(e, need, reasons);
  if (reasons.length) return { status: 'invalid' as const, reasons };

  const buildingId = `${selected.id}-part`, groupId = `${buildingId}-group`, zoneId = `${buildingId}-zone`;
  const floorId = `${buildingId}-slab`;
  const roofId = `${buildingId}-${e.roofBoundary.kind === 'LOST_ATTIC' ? 'ceiling' : e.roofBoundary.kind === 'OCCUPIED_GABLE' ? 'gable-roof' : 'flat-roof'}`;
  const occupiedRoofComponentId = (index: number) => {
    if (physicalPitch !== undefined) {
      const slope = physicalPitch.slopes[index];
      if (!slope) throw new Error('Actual prepared slope index required.');
      return `${buildingId}-${slope.id}`;
    }
    return `${roofId}-${index}`;
  };

  let atticB: number | undefined; let floor: Floor;
  // REQ-072 integrated underfloor: UPWARD; REQ-079 explicitly elected ordinary slab: DOWNWARD.
  const { physicalElection: _election, ...slabMaterials } = e.slab;
  void _election;
  const slabDeclaration: SlabOnGroundDeclaration = heatFlow === 'DOWNWARD'
    ? { ...slabMaterials, area: squareMeters(footprint), perimeter: meters(perimeter),
      surfaceConditions: { kind: 'CONVENTIONAL', heatFlow: 'DOWNWARD' }, insulation: { kind: 'CONTINUOUS' } }
    : { ...e.slab, area: squareMeters(footprint), perimeter: meters(perimeter),
      surfaceConditions: { kind: 'CONVENTIONAL', heatFlow: 'UPWARD' }, insulation: { kind: 'CONTINUOUS' } };
  let soilResolution: ReturnType<typeof resolveSlabSoilConductivity>;
  try { soilResolution = resolveSlabSoilConductivity(slabDeclaration, { partId: buildingId, groupId, floorId }); }
  catch (error) { return { status: 'invalid' as const, reasons: [{ inputPath: error instanceof SlabSoilConductivityInputError
    ? `envelope.slab.${error.operand}` : 'envelope.slab.soilConductivity', message: String(error) }] }; }
  const slab = soilResolution.slab;
  const rawSlab = soilResolution.provenance === undefined ? slab : slabDeclaration;
  if (e.roofBoundary.kind === 'LOST_ATTIC') try {
    const attic = selectedAttic!;
    atticB = attic.method === 'EXPLICIT_LOSSES'
      ? calculateAtticBFactorFromLosses({ buildingId, atticId: attic.id, kind: 'UNHEATED_ATTIC',
        solarized: attic.solarized, dhwHeatRejection: watts(attic.dhwHeatRejection), losses: attic.losses }).value
      : selectAtticBFactor({ ...attic.selector, buildingId, atticId: attic.id }).value;
  } catch (error) {
    return { status: 'invalid' as const, reasons: [{ inputPath: selectedAttic?.method === 'EXPLICIT_LOSSES' ? 'envelope.attic.losses' : 'envelope.attic.selector', message: String(error) }] };
  }
  try {
    const context = `Slab-on-ground floor ${floorId}`;
    const intermediate = calculateSlabOnGroundUValue(slab, context);
    const { uValue } = expressCalculatedOpaqueUValue(intermediate, context);
    floor = { id: floorId, name: heatFlow === 'UPWARD' ? 'Heated ground slab' : 'Ground slab', groupId,
      area: slab.area, perimeter: slab.perimeter, uValue,
      type: 'GROUND_CONTACT', bFactor: 1 }; // ✅ Annexe IV §1.4.1.
  } catch (error) { return { status: 'invalid' as const, reasons: [{ inputPath: 'envelope.slab', message: String(error) }] }; }

  const placedWindows = physical === undefined ? e.windows : physical.derived.bays.map(bay => ({ typeId: bay.typeId, areaM2: bay.areaM2 }));
  const windows: Window[] = placedWindows.map((bay, index) => {
    const type = e.windowTypes[bay.typeId];
    // REQ-028/033/041: an overhang bay's equivalent masks replace its type's absent reveal and own the contour.
    const physicalBay = physical?.derived.bays[index];
    const overhang = overhangCarriers.get(index);
    const lateral: WindowEquivalentContourMasks | undefined = physicalBay !== undefined && physicalBay.nearMasks.length > 0
      ? { kind: 'equivalent-contour-inclusive', physicalInstallation: 'lateral-only',
        left: (() => { const mask = physicalBay.nearMasks.find(m => m.kind === 'vertical-left');
          return mask !== undefined && mask.kind === 'vertical-left' ? { kind: 'vertical-left' as const, depth: mask.depth, clearance: mask.clearance, width: mask.width } : { kind: 'none' as const }; })(),
        right: (() => { const mask = physicalBay.nearMasks.find(m => m.kind === 'vertical-right');
          return mask !== undefined && mask.kind === 'vertical-right' ? { kind: 'vertical-right' as const, depth: mask.depth, clearance: mask.clearance, width: mask.width } : { kind: 'none' as const }; })(),
        head: { kind: 'none' }, ...revealOf(physical!.windowTypes[physicalBay.typeId].solarMounting, physicalBay) } : undefined;
    if (lateral !== undefined) overhangCarriers.set(index, lateral);
    return { id: physicalBay === undefined ? `${buildingId}-bay-${index + 1}` : `${buildingId}-${physicalBay.id}`, name: physicalBay === undefined ? `Bay ${index + 1}` : physicalBay.id, groupId,
      area: squareMeters(bay.areaM2), orientation: physicalBay === undefined ? facadeOrientation[e.windows[index].facade] : physicalBay.orientation, inclination: degrees(90),
      uValue: type.uValue, assembledSolarFactors: type.assembledSolarFactors,
      bareLight: type.bareLight, revealNearMask: lateral === undefined ? overhang === undefined ? type.revealNearMask : overhang : lateral,
      // The explicit externalShading selector authorizes empty exterior masks; an equivalent
      // contour-inclusive carrier requires baySolar.nearMasks=[] (single owner, REQ-033).
      baySolar: exteriorAirBaySolarProperties(`Compact bay ${index + 1}`, [], []),
      aouvMaxFraction: type.aouvMaxFraction, openingType: type.openingType, hasSecondPM: type.hasSecondPM,
      ...(type.pmType === undefined ? {} : { pmType: type.pmType, pmAirPassageClass: type.pmAirPassageClass,
        ...shutterControlOf(type),
        uValueWithPM: type.uValueWithPM, protectedAssembledSolarFactors: type.protectedAssembledSolarFactors,
        protectedLightTransmission: type.protectedLightTransmission }), type: 'window' };
  });
  const walls = physical === undefined ? (Object.keys(placed) as FourFacades[]).map(facade => ({
    id: `${buildingId}-wall-${facade.toLowerCase()}`, name: `${facade} exterior wall`, groupId,
    area: squareMeters(grossWalls[facade] - placed[facade]),
    uValue: wattsPerSquareMeterKelvin(e.wall.uValue), orientation: facadeOrientation[facade], inclination: degrees(90),
    opaqueSolar: exteriorOpaqueSolarProperties(e.wall.colorClass,
      opaqueSolarReductionFactor(1, `Compact ${facade} wall`), [], []),
  })) : physical.derived.faces.map(face => {
    const construction = physical.wallConstructions[face.constructionId];
    return { id: `${buildingId}-${face.id}`, name: face.id, groupId, area: squareMeters(face.netLossAreaM2),
      uValue: wattsPerSquareMeterKelvin(construction.uValue), orientation: face.orientation, inclination: degrees(90),
      opaqueSolar: exteriorOpaqueSolarProperties(construction.colorClass,
        opaqueSolarReductionFactor(1, `Actual exterior face ${face.id}`), [], face.nearMasks) };
  });
  const bridges: LinearThermalBridge[] = e.bridges.map((entered, index) => {
    const sourceBridge = sourceBridges.get(index);
    const bridge = sourceBridge === undefined ? entered : sourceBridge;
    const radiation: NonNullable<LinearThermalBridge['radiation']> = sourceBridge !== undefined
      ? { mode: 'SIMPLIFIED', planarSurface: capturePlanarFactor({ kind: sourceBridge.solar.factor.kind,
        psiC: sourceBridge.solar.factor.psiC, ...(sourceBridge.solar.factor.kind === 'CALCULATED'
          ? { absorptivity: sourceBridge.solar.factor.absorptivity } : {}) }, `envelope.bridges[${index}].solar.factor`) }
      : 'solar' in entered ? (() => { throw new Error('Validated planar bridge snapshot required.'); })()
        : { mode: 'SIMPLIFIED', sfC: meters(entered.sfC), sfE: meters(entered.sfE) };
    return { id: `${buildingId}-bridge-${index + 1}`, name: `Exterior bridge ${index + 1}`, type: 'declared',
      groupIds: [groupId], bFactor: 1, ratioPsiBoundary: { kind: 'EXTERIOR' },
      psiValue: wattsPerMeterKelvin(bridge.psiValue), length: meters(bridge.lengthM), radiation };
  });
  if (physical !== undefined) for (const { geometry: junction, construction } of physical.junctions) {
    const r = construction.radiation;
    let radiation: NonNullable<LinearThermalBridge['radiation']>;
    if (r.kind === 'SIMPLIFIED') radiation = { mode: 'SIMPLIFIED', sfC: meters(r.sfC), sfE: meters(r.sfE) };
    else {
      const face = physical.derived.faces.find(f => f.id === r.receiverFaceId);
      if (!face || !junction.faceIds.includes(face.id) || !Number.isFinite(r.receiverStartM) || r.receiverStartM < 0 ||
          r.receiverStartM + .30 > face.exteriorLengthM)
        return { status: 'invalid' as const, reasons: [{ inputPath: `house.junctions.${junction.id}.radiation`,
          message: 'Declare an actual connected vertical receiving face and explicit source0.30m span.' }] };
      const nearMasks = face.nearMasks.map(mask => ({ ...mask, width: meters(.30), clearance: meters(
        mask.kind === 'vertical-left' ? r.receiverStartM : face.exteriorLengthM - r.receiverStartM - .30) }));
      if (face.orientation === Orientation.HORIZONTAL) throw new Error('A physical vertical face cannot have horizontal orientation.');
      const alpha = ((orientationToRepositoryAzimuth(face.orientation) - 180) % 360 + 360) % 360;
      radiation = { mode: 'DETAILED', sfC: meters(r.sfC), sfE: meters(r.sfE), annexAzimuth: annexAzimuthDegrees(alpha),
        inclination: degrees(90), exposure: { kind: 'EXTERIOR' },
        masks: { kind: 'NEAR_AND_AZIMUTHAL', profile: 'VERTICAL', azimuthalMasks: [], nearMasks } };
    }
    bridges.push({ id: `${buildingId}-${junction.id}`, name: junction.id, type: 'declared', groupIds: [groupId], bFactor: 1,
      ratioPsiBoundary: { kind: 'EXTERIOR' }, psiValue: wattsPerMeterKelvin(construction.psiValue), length: meters(junction.lengthM), radiation });
  }
  const bridgeSources = e.bridges.map((bridge, index) => {
    const captured = sourceBridges.get(index); return captured === undefined ? bridge.source : captured.source;
  });
  if (physical !== undefined) bridgeSources.push(...physical.junctions.map(j => j.construction.source));
  const planarBridgeJunctions: NonNullable<ResidentialCepAssembledEnvelope2026['planarBridgeJunctions']> =
    [...sourceBridges].map(([index, bridge]) => {
      const planeIndex = walls.findIndex(wall => wall.id === `${buildingId}-wall-${bridge.solar.planeFacade.toLowerCase()}`);
      return { bridgeId: bridges[index].id, bridgePath: `building.envelope.linearThermalBridges[${index}]`,
        opaquePlaneId: walls[planeIndex].id, opaquePlanePath: `building.envelope.walls[${planeIndex}]`, groupId,
        association: bridge.solar.association, lengthBasis: 'ACTUAL_JUNCTION_LENGTH', integration: 'SIMPLIFIED' };
    });
  if (twoStorey !== undefined && physical === undefined) {
    const junction = twoStorey.junction;
    if (junction === undefined) throw new Error('Validated nonphysical two-storey junction declaration required.');
    // ✅ REQ-085: the caller's per-junction Ψ (Annexe IV A4 470) weighted by its length « déterminés à partir des
    // dimensions intérieures des locaux » (A4 7890 / J 64005): the interior perimeter where the slab band meets
    // the facades. §1.4.2's mean Ψ9 (A4 456 / J 56631, Eq. 2) coincides only for a single uniform junction.
    bridges.push({ id: `${buildingId}-intermediate-floor-junction`, name: 'Intermediate floor junction (Ψ9)',
      type: 'declared', groupIds: [groupId], bFactor: 1, ratioPsiBoundary: { kind: 'EXTERIOR' },
      psiValue: wattsPerMeterKelvin(junction.psiValue), length: meters(twoStorey.derived.intermediateFloorJunctionLengthM),
      radiation: { mode: 'SIMPLIFIED', sfC: meters(junction.sfC), sfE: meters(junction.sfE) } });
    bridgeSources.push(junction.source);
  }
  // ✅ Arrêté 24 March 1982 Articles3–4 plus FAQ RE2020-006 Dugd14, from the actual wet-room inventory.
  const bbioHygiene = deriveResidentialBbioHygieneFlows(wetRoomInventory).weighted;
  const zonePressure = physicalPitch !== undefined && physicalPitchedDrawing !== undefined
    ? { hZoneM: physicalPitch.hZoneM, band: physicalPitchedDrawing.pressureHeightBand }
    : twoStorey !== undefined ? { hZoneM: twoStorey.derived.hZoneM, band: twoStorey.band }
      : g.kind === 'OCCUPIED_GABLE' && g.storeys === 1 ? { hZoneM: g.level.ridgeHeightM, band: g.pressureHeightBand }
        : g.storeys === 1 && g.kind !== 'OCCUPIED_GABLE' && g.pressureHeightBand !== undefined
          ? { hZoneM: g.heightM, band: g.pressureHeightBand } : undefined;
  const group = (systemId: string): ThermalGroup => ({ id: groupId, name: 'Single heated dwelling', zoneId,
    area: groupArea, volume: cubicMeters(volume),
    // A two-storey group carries no single height under ceiling; its zone authors h_zone explicitly.
    ...(g.storeys === 1 && g.kind !== 'OCCUPIED_GABLE' && physicalPitch === undefined ? { height: meters(g.heightM) } : {}),
    inertiaClass: selected.inertia.daily.inertiaClass,
    // REQ-006: retain the same declared daily pair as Th-D; the shared resolver validates its class.
    ...(selected.inertia.daily.customInertia === undefined ? {} : { customInertia: selected.inertia.daily.customInertia }),
    // ✅ Annexe III §4.1/REQ-004 residential conventional setpoints.
    heatingSetpoint: celsius(19), coolingSetpoint: celsius(26),
    openingStackHeight: selected.openingStackHeight,
    residentialBbioVentilationSystems: [{ systemId, groupId,
      hygieneFlow: bbioHygiene }] });
  const building = (thermalGroup: ThermalGroup, cooledZone: boolean):
    ResidentialBuildingDeclaration => ({ id: buildingId, name: selected.id,
    location: selected.site, noiseZone: selected.noiseZone,
    regulatoryReferenceSurface: { value: squareMeters(compactShab(g)), basis: 'SHAB',
      scope: { kind: 'whole-building' }, provenance: physical?.referenceSurface !== undefined ? { source: physical.referenceSurface.source, sourceField: physicalPitch === undefined ? 'regulatorySurface.levels[0].shabM2 + regulatorySurface.levels[1].shabM2' : 'regulatorySurface.levels' } : { source: occupied === undefined ? 'Compact caller SHAB' : occupied.storeys === 1 ? occupied.level.source : `${occupied.ground.source}; ${occupied.upper.source}`, sourceField: occupied === undefined ? 'geometry.shabM2' : occupied.storeys === 1 ? 'geometry.level.shabM2' : 'geometry.ground.shabM2 + geometry.upper.shabM2' } },
    zones: [{ id: zoneId, name: 'Dwelling', usage: UsageType.SINGLE_FAMILY_HOUSE, groups: [thermalGroup],
      isHeated: true, isCooled: cooledZone,
      dwellingInfo: { numberOfDwellings: 1, averageDwellingArea: compactShab(g), numberOfMainRooms: mainRooms },
      // REQ-023/085: explicit §5.6 geometry; Table 22 fixes individual housing to winter-traversant.
      ...(zonePressure === undefined ? {} : { infiltrationGeometry: { hZone: meters(zonePressure.hZoneM),
        pressureHeightBand: zonePressure.band.band, winterTraversant: true } }) }],
    envelope: { walls, windows, floors: [floor], roofs: physicalPitch !== undefined && e.roofBoundary.kind === 'OCCUPIED_GABLE'
      ? physicalPitch.slopes.map((slope, index) => {
        const product = physical?.roofConstructions?.[slope.constructionId];
        if (!product) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: `envelope.roofConstructions.${slope.constructionId}`, componentId: slope.id, message: 'Validated actual heated slope construction required.' });
        return { id: occupiedRoofComponentId(index), name: slope.id, groupId, area: squareMeters(slope.lossAreaM2),
          inclination: degrees(slope.inclinationDegrees), orientation: facadeOrientation[slope.facade], uValue: wattsPerSquareMeterKelvin(product.uValue),
          opaqueSolar: exteriorOpaqueSolarProperties(product.colorClass, opaqueSolarReductionFactor(1, `Actual exterior slope ${slope.id}`), [], []) };
      }) : physical?.derived.partialUpperStorey !== undefined
      ? physical.derived.partialUpperStorey.roofPatches.map(patch => {
        const product = physical.roofConstructions?.[patch.constructionId];
        if (!product) throw new HouseGeometryError({ code: 'MISSING_FACT', inputPath: `envelope.roofConstructions.${patch.constructionId}`, componentId: patch.id, message: 'Validated actual roof patch product required.' });
        return { id: `${buildingId}-${patch.id}`, name: patch.id, groupId, area: squareMeters(patch.lossAreaM2),
          inclination: degrees(0), orientation: Orientation.HORIZONTAL, uValue: wattsPerSquareMeterKelvin(product.uValue),
          opaqueSolar: exteriorOpaqueSolarProperties(product.colorClass, opaqueSolarReductionFactor(1, `Actual horizontal roof ${patch.id}`), [], []) };
      }) : occupiedRoof !== undefined && pitched !== undefined
      ? occupiedRoof.slopes.map((slope, index) => ({ id: `${roofId}-${index}`, name: `Occupied gable ${pitched.slopeFacades[index]}`, groupId,
        area: squareMeters(pitched.slopeAreaM2), inclination: degrees(pitched.inclinationDegrees), orientation: facadeOrientation[pitched.slopeFacades[index]],
        uValue: wattsPerSquareMeterKelvin(slope.uValue), opaqueSolar: exteriorOpaqueSolarProperties(slope.colorClass,
          opaqueSolarReductionFactor(1, 'Compact exterior occupied gable'), [], []) }))
      : e.roofBoundary.kind === 'LOST_ATTIC'
      ? [{ id: roofId, name: 'Lost-attic ceiling', groupId,
        area: squareMeters(footprint), inclination: degrees(0), orientation: Orientation.HORIZONTAL,
        uValue: wattsPerSquareMeterKelvin(e.ceiling!.uValue), underAttic: true, bufferSpaceId: selectedAttic!.id,
        declaredEffectiveBoundary: declaredEffectiveOpaqueBoundary({ azimuthalMasks: [], nearMasks: [],
          bTherm: atticB!, bSolar: 0, bVoute: 0, sfC: 0, sfE: 0 }, 'Compact non-solarized attic ceiling') }]
      : [{ id: roofId, name: 'Exterior flat roof', groupId,
        area: squareMeters(footprint), inclination: degrees(0), orientation: Orientation.HORIZONTAL,
        uValue: wattsPerSquareMeterKelvin(flatRoof!.uValue),
        opaqueSolar: exteriorOpaqueSolarProperties(flatRoof!.colorClass,
          opaqueSolarReductionFactor(1, 'Compact exterior flat roof'), [], []) }],
      linearThermalBridges: bridges, pointThermalBridges: [],
      q4PaSurf: selected.q4PaSurf, windExposure: screening.exposure },
  });
  const overhangIndices = [...overhangCarriers.keys()].sort((a, b) => a - b);
  const equivalentMaskBays: NonNullable<ResidentialCepAssembledEnvelope2026['equivalentMaskBays']> = overhangIndices.map(index => ({ windowId: windows[index].id,
    windowPath: `building.envelope.windows[${index}]`, solarFactorBasis: 'AVEC_SURPLOMBS_FBATI_FRIV_1' as const,
    // REQ-071. Protected Sw triples and light factors use the same « avec surplombs » rows.
    ...(windows[index].pmType === undefined ? {} : { protectedFactorBasis: 'AVEC_SURPLOMBS_FBATI_FRIV_1' as const }) }));
  if (physical !== undefined) for (const [k, index] of overhangIndices.entries()) {
    const product = physical.windowTypes[physical.derived.bays[index].typeId];
    equivalentMaskBays[k] = { windowId: windows[index].id, windowPath: `building.envelope.windows[${index}]`,
      solarFactorBasis: { kind: 'LATERAL_ONLY_FBATI_1_TABLE_39', ...product.solarMounting },
      ...(windows[index].pmType === undefined ? {} : { protectedFactorBasis: 'EXTERIOR_PM_IN_PLACE_FBATI_FRIV_1' as const }) };
  }
  const shadingBays = e.externalShading.kind === 'EQUIVALENT_HEAD_MASKS' ? e.externalShading.bays : [];
  const shadingDerivations = physical !== undefined ? overhangIndices.map(index => ({
    inputPath: `house.bays[${index}]`, outputPath: `building.envelope.windows[${index}].revealNearMask`,
    rule: 'Annexe III Eq19 actual external reentrant wing depth/clearance and independent receiver width; diffuse/reflected identity. Annexe IV lateral Fbati1 with independently declared Table39 Ks and Table52 K. The reveal of the product is part of the masks (AMB-095).'
  })) : overhangIndices.map(index => ({
    inputPath: `envelope.externalShading.bays[${shadingBays.findIndex(bay => bay.windowIndex === index)}]`,
    outputPath: `building.envelope.windows[${index}].revealNearMask`,
    rule: 'Annexe IV §3.3.2.3.2/§3.3.3.2.2 equivalent contour-inclusive masks (Fbati = Friv = 1); Annexe III Eqs 19–21, 23–25; ' +
      'h_p/l_p = product-TLw integration height/width; AMB-043 d_hg := d_hp' }));
  const shadingProvenance = physical !== undefined || overhangIndices.length === 0 ? {} : { externalShading: {
    kind: 'EQUIVALENT_HEAD_MASKS' as const, engineeringAssumptions: ['AMB-043'] as ['AMB-043'],
    opaqueWallDisposition: OVERHANG_OPAQUE_WALL_DISPOSITION,
    bays: overhangIndices.map(index => ({ windowIndex: index, outputPath: `building.envelope.windows[${index}].revealNearMask`,
      physicalInstallation: overhangCarriers.get(index)!.physicalInstallation as 'overhang' | 'lateral-and-overhang' })) } };
  const physicalSources = new Map<string, { basis: 'SOURCE_DECLARATION' | 'CALLER_ASSUMPTION'; source: string; catalogue: { id: string; version: string; reference: string } }>();
  if (physical !== undefined) {
    physical.derived.faces.forEach((face, i) => physicalSources.set(walls[i].id, physical.wallConstructions[face.constructionId]));
    physical.derived.bays.forEach((bay, i) => physicalSources.set(windows[i].id, physical.windowTypes[bay.typeId]));
    physical.junctions.forEach((junction, i) => physicalSources.set(bridges[i].id, junction.construction));
    if (physicalPitch !== undefined && e.roofBoundary.kind === 'OCCUPIED_GABLE') for (const [index, slope] of physicalPitch.slopes.entries()) {
      const product = physical.roofConstructions?.[slope.constructionId];
      if (!product) throw new Error('Validated pitched roof construction lost before source attribution.');
      physicalSources.set(occupiedRoofComponentId(index), product);
    }
    if (physicalPitch !== undefined && e.roofBoundary.kind === 'LOST_ATTIC')
      physicalSources.set(roofId, captureOwnedField<HouseDeclarationSource & { uValue: number }>(e, 'ceiling', 'envelope.ceiling'));
    if (physical.derived.partialUpperStorey !== undefined) for (const patch of physical.derived.partialUpperStorey.roofPatches) {
      const product = physical.roofConstructions?.[patch.constructionId];
      if (!product) throw new Error('Validated roof construction lost before source attribution.');
      physicalSources.set(`${buildingId}-${patch.id}`, product);
    }
  }
  // REQ-071. Only the two later editions audit the entire assembled envelope. REQ-032 independently
  // checks each planar junction's ownership before a Cep run on every edition, using the same carrier.
  const includeEnvelopeRoute = edition !== undefined && (uses2026Envelope(edition) || planarBridgeJunctions.length > 0);
  const source = (inputPath: string, componentId: string, reference: string) => {
    if (!includeEnvelopeRoute && inputPath.startsWith('cep.thermalInputRoute.')) return;
    const attributable = physicalSources.get(componentId);
    assumptions.push({ inputPath, componentId, basis: attributable === undefined ? 'SOURCE_DECLARATION' : attributable.basis,
      source: attributable === undefined ? reference : `${reference}; catalogue ${attributable.catalogue.id}/${attributable.catalogue.version}/${attributable.catalogue.reference}`,
      description: `Selected attributable operand at ${inputPath}; free text is not certification.` });
  };
  const sourceEnvelope = (groundUe?: () => void) => {
    for (const [index, wall] of walls.entries()) for (const field of ['uValue', 'opaqueSolar.colorClass'])
      source(`building.envelope.walls[${index}].${field}`, wall.id, physical === undefined ? e.wall.source :
        physical.wallConstructions[physical.derived.faces[index].constructionId].source);
    for (const [index, wall] of walls.entries()) source(`building.envelope.walls[${index}].opaqueSolar.bSolar`,
      wall.id, e.externalShading.source);
    if (physical?.derived.partialUpperStorey !== undefined) {
      for (const [index, patch] of physical.derived.partialUpperStorey.roofPatches.entries()) {
        const product = physical.roofConstructions?.[patch.constructionId];
        if (!product) throw new Error('Actual roof source missing after preparation.');
        for (const field of ['uValue', 'opaqueSolar.colorClass']) source(`building.envelope.roofs[${index}].${field}`, `${buildingId}-${patch.id}`, product.source);
        source(`building.envelope.roofs[${index}].opaqueSolar.bSolar`, `${buildingId}-${patch.id}`, e.externalShading.source);
      }
    } else if (occupiedRoof !== undefined) {
      for (const [index, slope] of occupiedRoof.slopes.entries()) {
        for (const field of ['uValue', 'opaqueSolar.colorClass']) source(`building.envelope.roofs[${index}].${field}`, occupiedRoofComponentId(index), slope.source);
        source(`building.envelope.roofs[${index}].opaqueSolar.bSolar`, occupiedRoofComponentId(index), e.externalShading.source);
        for (const field of ['construction', 'uValueMeaning']) source(`cep.thermalInputRoute.occupiedGableRoof.slopes[${index}].${field}`, occupiedRoofComponentId(index), slope.source);
        for (const field of ['area', 'inclination', 'orientation']) source(`building.envelope.roofs[${index}].${field}`, occupiedRoofComponentId(index), occupied === undefined ? g.source : `${g.source}; ${occupiedLevel!.source}`);
      }
    } else {
      source('building.envelope.roofs[0].uValue', roofId,
        e.roofBoundary.kind === 'LOST_ATTIC' ? e.ceiling!.source : flatRoof!.source);
      if (e.roofBoundary.kind === 'LOST_ATTIC') {
        if (selectedAttic!.method === 'EXPLICIT_LOSSES') {
          for (const field of ['heatedToBufferTransmission', 'bufferToExteriorTransmission', 'airFromHeatedVolume', 'airFromExterior'])
            source(`cep.thermalInputRoute.nonSolarizedAttics[0].losses.${field}`, roofId, selectedAttic!.source);
        } else for (const field of ['aiuInsulation', 'aueInsulation', 'ratioSource', 'uvSource'])
          source(`cep.thermalInputRoute.nonSolarizedAttics[0].table.${field}`, roofId, selectedAttic!.source);
      } else {
        source('building.envelope.roofs[0].opaqueSolar.colorClass', roofId, flatRoof!.source);
        source('building.envelope.roofs[0].opaqueSolar.bSolar', roofId, e.externalShading.source);
      }
    }
    source('building.envelope.floors[0].uValue', floorId, e.slab.source);
    groundUe?.();
    for (const [index, bay] of windows.entries()) {
      const reference = e.windowTypes[placedWindows[index].typeId].source;
      source(`building.envelope.windows[${index}].baySolar`, bay.id, e.externalShading.source);
      if (overhangCarriers.has(index)) for (const field of ['physicalInstallation', 'head', 'left', 'right'])
        source(`building.envelope.windows[${index}].revealNearMask.${field}`, bay.id, e.externalShading.source);
      if (bay.revealNearMask?.kind === 'equivalent-contour-inclusive' && bay.revealNearMask.reveal !== undefined)
        source(`building.envelope.windows[${index}].revealNearMask.reveal`, bay.id, physical === undefined ? e.externalShading.source : reference);
      for (const field of ['uValue', 'assembledSolarFactors.c', 'assembledSolarFactors.e'])
        source(`building.envelope.windows[${index}].${field}`, bay.id, reference);
      if (bay.bareLight?.kind === 'product-tlw') for (const field of ['bareLight.tlw', 'bareLight.integration'])
        source(`building.envelope.windows[${index}].${field}`, bay.id, reference);
      else source(`building.envelope.windows[${index}].bareLight`, bay.id, reference);
      if (bay.pmType !== undefined) for (const field of ['uValueWithPM', 'protectedAssembledSolarFactors.c',
        'protectedAssembledSolarFactors.e', 'protectedLightTransmission'])
        source(`building.envelope.windows[${index}].${field}`, bay.id, reference);
    }
    for (const [index, bridge] of bridges.entries()) {
      const declaration = sourceBridges.get(index), path = `building.envelope.linearThermalBridges[${index}]`;
      if (declaration === undefined) {
        for (const field of ['psiValue', 'radiation.sfC', 'radiation.sfE']) source(`${path}.${field}`, bridge.id, bridgeSources[index]);
        if (physical !== undefined && bridge.radiation?.mode === 'DETAILED')
          for (const field of ['radiation.annexAzimuth', 'radiation.inclination', 'radiation.masks']) source(`${path}.${field}`, bridge.id, bridgeSources[index]);
      }
      else {
        source(`${path}.psiValue`, bridge.id, declaration.source);
        source(`${path}.length`, bridge.id, declaration.solar.lengthSource);
        source(`${path}.radiation.planarSurface.kind`, bridge.id, declaration.solar.associationSource);
        source(`${path}.radiation.planarSurface.psiC`, bridge.id, declaration.solar.factor.psiCSource);
        if (declaration.solar.factor.kind === 'CALCULATED')
          source(`${path}.radiation.planarSurface.absorptivity`, bridge.id, declaration.solar.factor.absorptivitySource);
        const ownerIndex = planarBridgeJunctions.findIndex(item => item.bridgeId === bridge.id);
        source(`cep.thermalInputRoute.planarBridgeJunctions[${ownerIndex}]`, bridge.id, declaration.solar.associationSource);
        source(`cep.thermalInputRoute.planarBridgeJunctions[${ownerIndex}].opaquePlaneId`,
          planarBridgeJunctions[ownerIndex].opaquePlaneId, declaration.solar.associationSource);
      }
    }
    // The type's source attributes its c/e Sw, here assembled on the « avec surplombs » rows.
    for (const [k, item] of equivalentMaskBays.entries()) {
      source(`cep.thermalInputRoute.equivalentMaskBays[${k}].solarFactorBasis`, item.windowId,
        e.windowTypes[placedWindows[overhangIndices[k]].typeId].source);
      if (typeof item.solarFactorBasis === 'object') for (const field of ['glazingPosition', 'glazingToExteriorPlaneM'])
        source(`cep.thermalInputRoute.equivalentMaskBays[${k}].solarFactorBasis.${field}`, item.windowId,
          e.windowTypes[placedWindows[overhangIndices[k]].typeId].source);
      if (item.protectedFactorBasis !== undefined)
        source(`cep.thermalInputRoute.equivalentMaskBays[${k}].protectedFactorBasis`, item.windowId,
          e.windowTypes[placedWindows[overhangIndices[k]].typeId].source);
    }
  };
  return { status: 'ready' as const, footprint, perimeter, shab, occupied, physicalPitch, pitched, volume, twoStorey, groupArea, sourceBridges,
    buildingId, groupId, zoneId, floorId, roofId, occupiedRoofComponentId, atticB, floor, soilResolution, rawSlab,
    windows, planarBridgeJunctions, bbioHygiene, zonePressure, group, building, equivalentMaskBays, shadingDerivations,
    shadingProvenance, includeEnvelopeRoute, source, sourceEnvelope };
}
