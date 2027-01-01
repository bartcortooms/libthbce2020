/** REQ-071/REQ-072/REQ-079. Check 2026 assembled-envelope inputs for Cep and Cep,nr. */
import type { InstallationGraphStage } from '../composition/compose-residential.js';
import type { ResidentialCepAssembledEnvelope2026, ResidentialCepFinishedValues2026, ResidentialHouseRequest,
  ResidentialUnsupportedReason } from './residential-evaluation-types.js';
import { Orientation } from '../core/building/types.js';
import { orientationToRepositoryAzimuth } from '../core/solar/orientation-conventions.js';
import { hasVenetianControl, isSupportedShutter, isSecondProtectionKnown } from '../core/solar/shutter-support.js';
import { resolveWindowBareLightTransmissions } from '../core/lighting/bare-bay-light-transmission.js';
import type { Building, Window } from '../core/building/types.js';
import { SolarizedBufferRuntime } from '../core/building/solarized-buffer-runtime.js';
import { validateEquivalentContourMaskOwnership, validateWindowRevealAndBareBayGeometry,
  validateWindowRevealNearMask } from '../core/solar/reveal-near-mask.js';
import { calculateBuriedWallTransmittance, calculateGroundFloorUe } from '../core/building/heated-buried-transmittance.js';
import { resolveSlabSoilConductivity, SlabSoilConductivityInputError,
  type SlabSoilConductivityProvenance } from '../core/building/slab-soil-conductivity.js';
import { calculateUnheatedBufferLossReduction } from '../core/building/unheated-buffer-reduction.js';
import { selectAtticBFactor } from '../core/building/attic-b-factor.js';
import { resolveDeclaredEffectiveOpaqueBoundary } from '../core/solar/opaque-surface-solar.js';

import { assessCrawlSpaceFloor, isOverCrawlSpace } from './crawl-space-admission.js';
import { capturePlanarRecord, capturePlanarFactor, planarDataOperand, PLANAR_JUNCTION_ASSOCIATION,
  PlanarBridgeAuthoringError, type PlanarBridgeJunctionAssociation } from './planar-bridge-authoring.js';

type Reason = ResidentialUnsupportedReason;
const boundary = (inputPaths: string[], message: string): Reason =>
  ({ code: 'CEP_SOURCE_BOUNDARY_UNRESOLVED', inputPaths, message });
const mismatch = (inputPaths: string[], message: string): Reason =>
  ({ code: 'CEP_INPUT_MISMATCH', inputPaths, message });

type EnvelopeRoute = ResidentialCepAssembledEnvelope2026 | ResidentialCepFinishedValues2026;
const isFinishedValues = (route: EnvelopeRoute | null | undefined): route is ResidentialCepFinishedValues2026 =>
  route?.kind === 'FINISHED_VALUES_NOT_CHECKED_2026';

/** AMB-232. The values themselves are not judged. A part of the other route beside them would look as if they were. */
function assessFinishedValues(route: ResidentialCepFinishedValues2026, request: ResidentialHouseRequest): Reason | undefined {
  const unknown = Object.keys(route).find(key => !['kind', 'appliesToPartId', 'source'].includes(key));
  if (unknown !== undefined)
    return boundary([`cep.thermalInputRoute.${unknown}`], 'Finished values that are taken as given have only a kind, a part and a source.');
  if (typeof route.source !== 'string' || !route.source.trim())
    return boundary(['cep.thermalInputRoute.source'], 'Say where the finished values come from.');
  return route.appliesToPartId === request.cep?.partId && route.appliesToPartId === request.building.id ? undefined
    : mismatch(['cep.thermalInputRoute.appliesToPartId', 'cep.partId', 'building.id'], 'The finished values must be those of the same evaluated building part.');
}

/** AMB-232. A permit before May 2026 needs no such statement, and must not carry one. */
export const finishedValuesBeforeMay2026 = (route: EnvelopeRoute | undefined): Reason | undefined => isFinishedValues(route)
  ? { code: 'INVALID_DECLARATION', inputPaths: ['cep.thermalInputRoute'], message: 'Finished values for the rules of 29 April 2026 need a permit from 1 May 2026.' }
  : undefined;

/** REQ-032: one raw authoring association per native planar bridge; no physical registry. */
function capturePlanarInventory(route: ResidentialCepAssembledEnvelope2026): PlanarBridgeJunctionAssociation[] {
  const path = 'cep.thermalInputRoute.planarBridgeJunctions';
  if (!('planarBridgeJunctions' in route)) return [];
  const value = planarDataOperand(route, 'planarBridgeJunctions', path);
  if (!Array.isArray(value)) throw new PlanarBridgeAuthoringError(path, 'The selected planar association inventory must be an array.');
  for (const key of Reflect.ownKeys(value)) if (key !== 'length' &&
      (typeof key !== 'string' || !/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length))
    throw new PlanarBridgeAuthoringError(path, 'Only actual indexed planar association entries are supported.');
  const entries: PlanarBridgeJunctionAssociation[] = [];
  for (let index = 0; index < value.length; index++) {
    const itemPath = `${path}[${index}]`;
    const item = capturePlanarRecord(planarDataOperand(value, String(index), itemPath), itemPath,
      ['bridgeId', 'bridgePath', 'opaquePlaneId', 'opaquePlanePath', 'groupId', 'association', 'lengthBasis', 'integration']);
    for (const key of ['bridgeId', 'bridgePath', 'opaquePlaneId', 'opaquePlanePath', 'groupId'])
      if (typeof item[key] !== 'string' || !(item[key] as string).trim())
        throw new PlanarBridgeAuthoringError(`${itemPath}.${key}`, 'An exact actual component ID/path is required.');
    if (item.association !== PLANAR_JUNCTION_ASSOCIATION)
      throw new PlanarBridgeAuthoringError(`${itemPath}.association`, 'Declare an actual non-integrated, nonduplicated ordinary exterior wall junction.');
    if (item.lengthBasis !== 'ACTUAL_JUNCTION_LENGTH')
      throw new PlanarBridgeAuthoringError(`${itemPath}.lengthBasis`, 'Actual per-junction length is required; no perimeter splitting is supplied.');
    if (item.integration !== 'SIMPLIFIED')
      throw new PlanarBridgeAuthoringError(`${itemPath}.integration`, 'Select source-level SIMPLIFIED integration independently of factor-plane orientation.');
    entries.push({ bridgeId: item.bridgeId as string, bridgePath: item.bridgePath as string,
      opaquePlaneId: item.opaquePlaneId as string, opaquePlanePath: item.opaquePlanePath as string,
      groupId: item.groupId as string, association: PLANAR_JUNCTION_ASSOCIATION,
      lengthBasis: 'ACTUAL_JUNCTION_LENGTH', integration: 'SIMPLIFIED' });
  }
  return entries;
}

/** REQ-032. Check source associations separately for Cep eligibility. */
export function assessResidentialPlanarBridgeInputs(request: ResidentialHouseRequest): Reason | undefined {
  if (!request.requestedIndicators.includes('CEP') && !request.requestedIndicators.includes('CEP_NR')) return undefined;
  const envelope = request.building?.envelope;
  if (!envelope) return undefined;
  const bridgeListDescriptor = Object.getOwnPropertyDescriptor(envelope, 'linearThermalBridges');
  if (bridgeListDescriptor && (!bridgeListDescriptor.enumerable || !('value' in bridgeListDescriptor)))
    return boundary(['building.envelope.linearThermalBridges'], 'Bridge source classification requires an own enumerable data inventory.');
  if (!bridgeListDescriptor && 'linearThermalBridges' in envelope)
    return boundary(['building.envelope.linearThermalBridges'], 'Inherited bridge source inventories are unsupported.');
  const bridgeList = bridgeListDescriptor?.value;
  if (!Array.isArray(bridgeList)) return undefined;
  for (let index = 0; index < bridgeList.length; index++) try {
    planarDataOperand(bridgeList, String(index), `building.envelope.linearThermalBridges[${index}]`);
  } catch (error) { return boundary([error instanceof PlanarBridgeAuthoringError ? error.inputPath : 'building.envelope.linearThermalBridges'], String(error)); }
  const route = request.cep?.thermalInputRoute;
  if (route !== undefined && (typeof route !== 'object' || route === null || Array.isArray(route)))
    return boundary(['cep.thermalInputRoute'], 'Later Cep requires a structured assembled-envelope route.');
  let selected = !!route && 'planarBridgeJunctions' in route;
  for (const [index, bridge] of bridgeList.entries()) {
    if (!bridge || typeof bridge !== 'object') continue;
    const descriptor = Object.getOwnPropertyDescriptor(bridge, 'radiation');
    if (descriptor && !('value' in descriptor)) return boundary([`building.envelope.linearThermalBridges[${index}].radiation`],
      'Bridge source classification requires a stable own data operand.');
    const radiation = descriptor?.value;
    if (radiation && typeof radiation === 'object' && 'planarSurface' in radiation) selected = true;
    if (!descriptor && 'radiation' in bridge) return boundary([`building.envelope.linearThermalBridges[${index}].radiation`],
      'Inherited bridge radiation is unsupported at the planar source boundary.');
  }
  if (!selected) return undefined;
  if (route) try {
    for (const key of ['kind', 'thBatEdition', 'appliesToPartId', 'source']) planarDataOperand(route, key, `cep.thermalInputRoute.${key}`);
    if (request.cep) planarDataOperand(request.cep, 'partId', 'cep.partId');
    planarDataOperand(request.building, 'id', 'building.id');
  } catch (error) { return boundary([error instanceof PlanarBridgeAuthoringError ? error.inputPath : 'cep.thermalInputRoute'], String(error)); }
  if (!route || route.kind !== 'DECLARED_ASSEMBLED_ENVELOPE_2026' || route.thBatEdition !== '2026-04-29' ||
      route.appliesToPartId !== request.building.id || request.cep?.partId !== request.building.id)
    return boundary(['cep.thermalInputRoute'], 'The source junction requires its same-part assembled-envelope route.');
  try {
    planarDataOperand(request.building, 'zones', 'building.zones');
    for (let index = 0; index < request.building.zones.length; index++) {
      planarDataOperand(request.building.zones, String(index), `building.zones[${index}]`);
      const zone = request.building.zones[index];
      planarDataOperand(zone, 'groups', `building.zones[${index}].groups`);
      for (let groupIndex = 0; groupIndex < zone.groups.length; groupIndex++)
        planarDataOperand(zone.groups, String(groupIndex), `building.zones[${index}].groups[${groupIndex}]`);
    }
  } catch (error) { return boundary([error instanceof PlanarBridgeAuthoringError ? error.inputPath : 'building.zones'], String(error)); }
  const groups = request.building.zones.flatMap(zone => zone.groups);
  if (groups.length !== 1) return mismatch(['building.zones'], 'The planar consumer requires the existing single actual group.');
  try { planarDataOperand(groups[0], 'id', 'building.zones[0].groups[0].id'); }
  catch (error) { return boundary([error instanceof PlanarBridgeAuthoringError ? error.inputPath : 'building.zones'], String(error)); }
  const groupId = groups[0].id;
  const sourceFor = (path: string, componentId: string): Reason | undefined => {
    let matches: ResidentialHouseRequest['assumptions'];
    try { matches = request.assumptions.filter((item, index) =>
      planarDataOperand(item, 'inputPath', `assumptions[${index}].inputPath`) === path); }
    catch (error) { return boundary([error instanceof PlanarBridgeAuthoringError ? error.inputPath : path], String(error)); }
    if (matches.length !== 1) return boundary([path, 'assumptions'], 'Exactly one attributed source claim is required.');
    const claim = matches[0];
    for (const key of ['inputPath', 'componentId', 'basis', 'source']) {
      try { planarDataOperand(claim, key, `${path}.sourceDeclaration.${key}`); }
      catch (error) { return boundary([error instanceof PlanarBridgeAuthoringError ? error.inputPath : path], String(error)); }
    }
    return claim.basis === 'SOURCE_DECLARATION' && claim.componentId === componentId &&
      typeof claim.source === 'string' && !!claim.source.trim() ? undefined
      : boundary([path, 'assumptions'], 'The exact-path SOURCE_DECLARATION must bind the actual component ID.');
  };
  let planarOwners: PlanarBridgeJunctionAssociation[];
  try { planarOwners = capturePlanarInventory(route); }
  catch (error) { return boundary([error instanceof PlanarBridgeAuthoringError ? error.inputPath
    : 'cep.thermalInputRoute.planarBridgeJunctions'], String(error)); }
  const usedPlanarOwners = new Set<number>();
  for (const bridge of bridgeList) {
    const index = bridgeList.indexOf(bridge);
    const path = `building.envelope.linearThermalBridges[${index}]`;
    if (!bridge || typeof bridge !== 'object') return boundary([path], 'An actual native bridge declaration is required.');
    // Check the source operand descriptor before invoking a possible changing classification getter.
    const radiationDescriptor = Object.getOwnPropertyDescriptor(bridge, 'radiation');
    if (radiationDescriptor !== undefined && !('value' in radiationDescriptor))
      return boundary([`${path}.radiation`], 'Bridge radiation must be a stable data declaration.');
    const radiation = bridge.radiation;
    if (radiation && 'planarSurface' in radiation) {
      try {
        planarDataOperand(bridge, 'radiation', `${path}.radiation`);
        const raw = capturePlanarRecord(radiation, `${path}.radiation`, ['mode', 'planarSurface']);
        if (raw.mode !== 'SIMPLIFIED') throw new PlanarBridgeAuthoringError(`${path}.radiation.mode`,
          'The ordinary-wall planar consumer admits unmasked SIMPLIFIED integration only.');
        capturePlanarFactor(raw.planarSurface, `${path}.radiation.planarSurface`);
        for (const key of ['id', 'groupIds', 'length', 'psiValue', 'bFactor', 'ratioPsiBoundary'])
          planarDataOperand(bridge, key, `${path}.${key}`);
        if (!Array.isArray(bridge.groupIds) || bridge.groupIds.length !== 1)
          throw new PlanarBridgeAuthoringError(`${path}.groupIds`, 'Exactly one actual junction group is required.');
        planarDataOperand(bridge.groupIds, '0', `${path}.groupIds[0]`);
        for (const key of Reflect.ownKeys(bridge.groupIds)) if (key !== 'length' && key !== '0')
          throw new PlanarBridgeAuthoringError(`${path}.groupIds`, 'Only the actual sole group is supported.');
        capturePlanarRecord(bridge.ratioPsiBoundary, `${path}.ratioPsiBoundary`, ['kind']);
        if (bridge.groupIds.length !== 1 || bridge.groupIds[0] !== groupId || bridge.bFactor !== 1 ||
            bridge.ratioPsiBoundary?.kind !== 'EXTERIOR' || !Number.isFinite(bridge.length) || bridge.length <= 0 ||
            !Number.isFinite(bridge.psiValue) || bridge.psiValue < 0)
          return mismatch([path], 'A positive actual exterior junction with independent thermal Psi and exactly one matching group is required.');
        const sameIds = bridgeList.filter(candidate =>
          planarDataOperand(candidate, 'id', `${path}.id`) === bridge.id);
        if (sameIds.length !== 1) return mismatch([`${path}.id`], 'The actual source junction ID must be unique; duplicate components would double-count.');
        const matches = planarOwners.map((item, ownerIndex) => ({ item, ownerIndex })).filter(({ item }) => item.bridgeId === bridge.id);
        if (matches.length !== 1) return mismatch(['cep.thermalInputRoute.planarBridgeJunctions', path],
          'Exactly one actual factor-plane association is required for each selected source bridge.');
        const { item, ownerIndex } = matches[0], ownerPath = `cep.thermalInputRoute.planarBridgeJunctions[${ownerIndex}]`;
        if (item.bridgePath !== path || item.groupId !== groupId)
          return mismatch([`${ownerPath}.bridgePath`, `${ownerPath}.groupId`], 'Association path/group must match the actual selected bridge.');
        planarDataOperand(envelope, 'walls', 'building.envelope.walls');
        for (let wallIndex = 0; wallIndex < envelope.walls.length; wallIndex++)
          planarDataOperand(envelope.walls, String(wallIndex), `building.envelope.walls[${wallIndex}]`);
        const planeIndices = envelope.walls.map((wall, wallIndex) => ({ wallIndex, id:
          planarDataOperand(wall, 'id', `building.envelope.walls[${wallIndex}].id`) })).filter(candidate => candidate.id === item.opaquePlaneId);
        if (planeIndices.length !== 1) return mismatch([`${ownerPath}.opaquePlaneId`], 'The actual factor-plane ID must resolve to exactly one wall.');
        const planeIndex = planeIndices[0].wallIndex;
        if (planeIndex < 0 || item.opaquePlanePath !== `building.envelope.walls[${planeIndex}]`)
          return mismatch([`${ownerPath}.opaquePlaneId`, `${ownerPath}.opaquePlanePath`], 'Identify the actual opaque factor plane by its exact wall ID/path.');
        const plane = envelope.walls[planeIndex], planePath = item.opaquePlanePath;
        for (const key of ['id', 'groupId', 'area', 'inclination', 'opaqueSolar']) planarDataOperand(plane, key, `${planePath}.${key}`);
        for (const key of ['isInterior', 'bufferSpaceId', 'mixedGroundVoid', 'declaredEffectiveBoundary', 'bFactor'])
          if (key in plane) planarDataOperand(plane, key, `${planePath}.${key}`);
        if (plane.opaqueSolar) for (const key of ['exposure', 'factorSource', 'colorClass'])
          planarDataOperand(plane.opaqueSolar, key, `${planePath}.opaqueSolar.${key}`);
        if (plane.groupId !== groupId || !Number.isFinite(plane.area) || !(plane.area > 0) || plane.inclination !== 90 || plane.isInterior === true ||
            plane.bufferSpaceId !== undefined || plane.mixedGroundVoid !== undefined || plane.declaredEffectiveBoundary !== undefined ||
            (plane.bFactor !== undefined && plane.bFactor !== 1) || plane.opaqueSolar?.exposure !== 'EXTERIOR' ||
            plane.opaqueSolar.factorSource !== 'COLOR_CLASS')
          return boundary([`${ownerPath}.opaquePlaneId`, planePath], 'The actual factor plane must be a positive ordinary vertical exterior wall in the existing COLOR_CLASS route.');
        usedPlanarOwners.add(ownerIndex);
        for (const field of ['psiValue', 'length', 'radiation.planarSurface.kind', 'radiation.planarSurface.psiC',
          ...(raw.planarSurface && typeof raw.planarSurface === 'object' &&
            Object.getOwnPropertyDescriptor(raw.planarSurface, 'kind')?.value === 'CALCULATED'
            ? ['radiation.planarSurface.absorptivity'] : [])]) {
          const missing = sourceFor(`${path}.${field}`, bridge.id); if (missing !== undefined) return missing;
        }
        const associationSource = sourceFor(ownerPath, bridge.id); if (associationSource !== undefined) return associationSource;
        const planeSource = sourceFor(`${ownerPath}.opaquePlaneId`, plane.id); if (planeSource !== undefined) return planeSource;
        continue;
      } catch (error) { return boundary([error instanceof PlanarBridgeAuthoringError ? error.inputPath : `${path}.radiation`], String(error)); }
    }
  }
  if (usedPlanarOwners.size !== planarOwners.length) return mismatch(['cep.thermalInputRoute.planarBridgeJunctions'],
    'The association inventory must match the selected planar bridges exactly; entered/unused/duplicate entries are unsupported.');
  return undefined;
}

/**
 * AMB-097. A window stands upright, or lies in an inclined roof: Annexe III Eqs. 207–208 give its U and Eq. 252 counts it leeward
 * below 60°. Its assembled Sw has then no contour factor (Annexe IV §3.3.2.3.2), and near masks are for vertical bays only.
 * A slope is declared net of its windows, so its gross area is theirs and its own.
 */
type Slope = Building['envelope']['roofs'][number];
const liesIn = (window: Window, slope: Slope) => window.inclination === slope.inclination && window.orientation === slope.orientation;
const admittedTilt = (window: Window, roofs: readonly Slope[]) => window.inclination === 90 ||
  (window.inclination > 0 && window.inclination < 60 && window.revealNearMask?.kind === 'none' && roofs.some(roof => liesIn(window, roof)));
const equalSlopes = (first: Slope, second: Slope, windows: readonly Window[]) => {
  const gross = (slope: Slope) => windows.filter(window => liesIn(window, slope)).reduce((total, { area }) => total + area, slope.area as number);
  return first.area === second.area || Math.abs(gross(first) - gross(second)) <= 1e-9 * gross(first);
};

/** The slopes of one ridge face away from each other, to the last digits of a house that is turned. */
const lookOpposite = (first: Slope['orientation'], second: Slope['orientation']) => first !== undefined && second !== undefined &&
  first !== Orientation.HORIZONTAL && second !== Orientation.HORIZONTAL &&
  Math.abs(Math.abs(orientationToRepositoryAzimuth(first) - orientationToRepositoryAzimuth(second)) - 180) < 1e-9;

/** Closed key set of one `equivalentMaskBays` declaration. */
/**
 * AMB-152. A bay whose factors have a projecting shade or fixed slats in them, with fins, an inside corner or an overhang beside that
 * shade. ✅ Tables 39 and 52, first row: the correction for the angle of the sun is 1 for both.
 */
function assessFixedShadeMaskBay(window: Window, path: string, inventory: ResidentialCepAssembledEnvelope2026['equivalentMaskBays'],
  sourceFor: (path: string, componentId: string) => Reason | undefined): Reason | undefined {
  const isProtected = window.pmType !== undefined;
  if (isProtected && (!isSupportedShutter(window) || !isSecondProtectionKnown(window))) {
    return boundary([`${path}.pmType`], 'Beside a fixed shade only a shutter or roller blind is admitted.');
  }
  try {
    validateWindowRevealNearMask(window.revealNearMask!, window.inclination, `Window ${window.id}`);
    validateWindowRevealAndBareBayGeometry(window.revealNearMask!, window.bareLight!, `Window ${window.id}`);
  } catch (error) {
    return boundary([`${path}.revealNearMask`], `Invalid masks beside a fixed shade: ${String(error)}.`);
  }
  const at = Array.isArray(inventory) ? inventory.findIndex(item => item?.windowId === window.id && item.windowPath === path) : -1;
  if (at < 0) return boundary(['cep.thermalInputRoute.equivalentMaskBays'], 'Declare how the factors of this bay were made.');
  const entry = inventory![at], itemPath = `cep.thermalInputRoute.equivalentMaskBays[${at}]`, basis = 'FIXED_SHADE_IN_FACTORS_FRIV_1';
  const unknownKey = Object.keys(entry).find(key => !EQUIVALENT_MASK_BAY_KEYS.includes(key));
  if (unknownKey !== undefined) return mismatch([`${itemPath}.${unknownKey}`], 'Unknown equivalent-mask bay declaration field.');
  if (entry.solarFactorBasis !== basis) return boundary([`${itemPath}.solarFactorBasis`], 'The solar factors of this bay have its fixed shade in them.');
  if (entry.protectedFactorBasis !== (isProtected ? basis : undefined)) {
    return boundary([`${itemPath}.protectedFactorBasis`], 'With a shutter, and only then, declare that the protected factors have the fixed shade in them.');
  }
  for (const field of [`${itemPath}.solarFactorBasis`, ...(isProtected ? [`${itemPath}.protectedFactorBasis`] : []), `${path}.bareLight`,
    ...['physicalInstallation', 'head', 'left', 'right', 'fixedShade'].map(slot => `${path}.revealNearMask.${slot}`)]) {
    const missing = sourceFor(field, window.id);
    if (missing !== undefined) return missing;
  }
  return undefined;
}

const EQUIVALENT_MASK_BAY_KEYS = ['windowId', 'windowPath', 'solarFactorBasis', 'protectedFactorBasis'];
/**
 * REQ-071/028/033/041. Check one bay with equivalent masks that include its contour.
 * ✅ Th-Bat 29 April 2026 §3.3.2.3.2 (printed p. 205) and §3.3.3.2.2 (p. 221), identical to the
 * retained Annexe IV: « débords latéraux et/ou surplombs » of a vertical bay are described by
 * « masques proches verticaux et horizontaux équivalents », « englobant l'impact du tableau des baies »
 * on the Sw side (§3.3.2.3.2, A4:5658) and « englobant l'impact du contour des baies » on the TL side
 * (§3.3.3.2.2, A4:6161), with Ffs,Cbati = Ffs,Ebati = Fflbati = 1; Tableau 39 (p. 213) and Tableau 52 (p. 227) « avec surplombs »
 * give Friv = 1. The engine applies these factors to product TLw. The caller must
 * declare c/e Sw on the same rows, including protected Sw and light for manual shutters.
 * A lateral mask alone requires its own bare Table 39 placement/Ks and Table 52 K.
 * Exterior protection in place independently qualifies the protected row.
 */
function assessEquivalentMaskBay(window: Window, index: number,
  inventory: ResidentialCepAssembledEnvelope2026['equivalentMaskBays'],
  sourceFor: (path: string, componentId: string) => Reason | undefined): Reason | undefined {
  const path = `building.envelope.windows[${index}]`;
  const reveal = window.revealNearMask;
  if (reveal?.kind !== 'equivalent-contour-inclusive') return boundary([`${path}.revealNearMask`], 'Equivalent masks expected.');
  if (reveal.physicalInstallation !== 'overhang' && reveal.physicalInstallation !== 'lateral-and-overhang' && reveal.physicalInstallation !== 'lateral-only') {
    return boundary([`${path}.revealNearMask.physicalInstallation`], 'Declare the actual physical lateral/overhang installation.');
  }
  if (reveal.fixedShade !== undefined) return assessFixedShadeMaskBay(window, path, inventory, sourceFor);
  const lateralOnly = reveal.physicalInstallation === 'lateral-only';
  const light = window.bareLight;
  if (light?.kind !== 'product-tlw' || light.integration?.kind !== 'transparent' ||
      light.integration.integrationFamily !== 'destination-handled-lateral-or-overhang' ||
      light.integration.diffusion?.kind !== 'non-diffusing') {
    return boundary([`${path}.bareLight`],
      'Equivalent contour-inclusive masks are admitted only with non-diffusing product-TLw light of the destination-handled family (§3.3.3.2.2, Fbati = 1); contour-only or declared-integrated light keeps a contour correction.');
  }
  // Tableaux 39/52 row 1 « … et/ou avec protection mobile extérieure en place et/ou avec
  // surplombs … » (A4:5945/6391) is a disjunction, and Annexe III composes the masks with both Rprot shares
  // (Eq. 219, A3:7792–7803). Both rows and Eq. 219 read the closed share alone, so its control does not matter.
  const protectedBay = window.pmType !== undefined;
  if (protectedBay && (!isSupportedShutter(window) || !isSecondProtectionKnown(window))) {
    return boundary([`${path}.pmType`],
      'Under equivalent masks only a completely declared volet or roller blind is admitted (Tableaux 39/52 row 1, Formules 177/179, 212/213).');
  }
  try {
    const context = `Later Cep window ${window.id}`;
    // REQ-028/041: a contour head alone establishes no physical lateral installation.
    // Preserve the actual classification refusal path before the shared geometry validator.
    if (lateralOnly && ![reveal.left, reveal.right].some(mask => mask !== undefined && mask !== null &&
        mask.kind !== 'none' && mask.depth > 0)) {
      return boundary([`${path}.revealNearMask.physicalInstallation`],
        'A physical lateral-only installation requires a positive equivalent side projection; an equivalent contour head alone does not establish lateral geometry.');
    }
    validateWindowRevealNearMask(reveal, window.inclination, context);
    validateEquivalentContourMaskOwnership(reveal, window.baySolar?.nearMasks, context);
    validateWindowRevealAndBareBayGeometry(reveal, light, context);
  } catch (error) {
    return boundary([`${path}.revealNearMask`], `Invalid equivalent contour-inclusive masks: ${String(error)}.`);
  }
  const entries = Array.isArray(inventory)
    ? inventory.filter(item => item !== null && typeof item === 'object' && item.windowId === window.id && item.windowPath === path)
    : [];
  if (entries.length !== 1) {
    return boundary(['cep.thermalInputRoute.equivalentMaskBays', `${path}.assembledSolarFactors`], 'Declare exactly one actual equivalent-mask optical assembly basis for this bay.');
  }
  const itemPath = `cep.thermalInputRoute.equivalentMaskBays[${inventory!.indexOf(entries[0])}]`;
  const solarDescriptor = Object.getOwnPropertyDescriptor(entries[0], 'solarFactorBasis');
  if (!solarDescriptor || !solarDescriptor.enumerable || !Object.hasOwn(solarDescriptor, 'value')) {
    return mismatch([`${itemPath}.solarFactorBasis`], 'Equivalent-mask solar basis requires an enumerable own data declaration.');
  }
  const solarBasis: unknown = solarDescriptor.value;
  if (lateralOnly) {
    // REQ-071/028: AnnexeIV Table39 Ks uses d_pext; Table52 luminous K instead uses full opaque e.
    // Both destination branches set Fbati1, but no lateral label supplies a fictitious overhang/Friv1.
    if (solarBasis === null || typeof solarBasis !== 'object' ||
        ![Object.prototype, null].includes(Object.getPrototypeOf(solarBasis))) {
      return boundary([`${itemPath}.solarFactorBasis`, `${path}.assembledSolarFactors`], 'A lateral-only bay requires its actual Table39 solar-incidence placement and glazing-to-exterior-plane distance.');
    }
    const allowed = ['kind', 'glazingPosition', 'glazingToExteriorPlaneM'];
    const descriptors = Object.getOwnPropertyDescriptors(solarBasis);
    if (Reflect.ownKeys(solarBasis).length !== allowed.length || Reflect.ownKeys(solarBasis).some(key => typeof key !== 'string' || !allowed.includes(key)) ||
        allowed.some(key => !descriptors[key]?.enumerable || !Object.hasOwn(descriptors[key], 'value'))) {
      return mismatch([`${itemPath}.solarFactorBasis`], 'Lateral solar-incidence basis requires exactly its three enumerable own data operands.');
    }
    const kind: unknown = descriptors.kind.value;
    const position: unknown = descriptors.glazingPosition.value;
    const distance: unknown = descriptors.glazingToExteriorPlaneM.value;
    if (kind !== 'LATERAL_ONLY_FBATI_1_TABLE_39' || (position !== 'NEAR_INTERIOR' && position !== 'OTHER') ||
        typeof distance !== 'number' || !Number.isFinite(distance) || distance < 0 || (position === 'NEAR_INTERIOR' && distance === 0)) {
      return boundary([`${itemPath}.solarFactorBasis.glazingPosition`, `${itemPath}.solarFactorBasis.glazingToExteriorPlaneM`, `${path}.assembledSolarFactors`], 'Supply actual finite nonnegative d_pext and a truthful Table39 placement; a zero exterior offset cannot declare near-interior glazing.');
    }
  } else if (solarBasis !== 'AVEC_SURPLOMBS_FBATI_FRIV_1') {
    return boundary([`${itemPath}.solarFactorBasis`, `${path}.assembledSolarFactors`], 'Physical overhang Sw retains its declared Fbati=Friv1 assembly basis.');
  }
  const unknownKey = Object.keys(entries[0]).find(key => !EQUIVALENT_MASK_BAY_KEYS.includes(key));
  if (unknownKey !== undefined) return mismatch([`${itemPath}.${unknownKey}`], 'Unknown equivalent-mask bay declaration field.');
  const protectedBasis: unknown = entries[0].protectedFactorBasis;
  if (!protectedBay && protectedBasis !== undefined) {
    return mismatch([`${itemPath}.protectedFactorBasis`], 'An unprotected bay has no protected Sw or light basis to declare.');
  }
  if (protectedBay && protectedBasis !== (lateralOnly ? 'EXTERIOR_PM_IN_PLACE_FBATI_FRIV_1' : 'AVEC_SURPLOMBS_FBATI_FRIV_1')) {
    return boundary([`${itemPath}.protectedFactorBasis`, `${path}.protectedAssembledSolarFactors`, `${path}.protectedLightTransmission`],
      'Declare protected c/e Sw and light with Fbati=Friv1 from the actual physical overhang or exterior PM in place; an old contour-corrected product would count contour twice.');
  }
  for (const field of [`${itemPath}.solarFactorBasis`, ...(lateralOnly ? [
    `${itemPath}.solarFactorBasis.glazingPosition`, `${itemPath}.solarFactorBasis.glazingToExteriorPlaneM`] : []),
    ...(protectedBay ? [`${itemPath}.protectedFactorBasis`] : []),
    ...['physicalInstallation', 'head', 'left', 'right', ...(reveal.reveal === undefined ? [] : ['reveal'])].map(slot => `${path}.revealNearMask.${slot}`),
    `${path}.bareLight.tlw`, `${path}.bareLight.integration`]) {
    const missing = sourceFor(field, window.id);
    if (missing !== undefined) return missing;
  }
  return undefined;
}

/** REQ-072/079. The installed emitter determines whether the floor has integrated heating. */
export interface ResidentialHeatingFloor {
  /** The emitter declarations a refused binding names. */
  readonly emitterPaths: readonly string[];
  /** REQ-072: the installed heating emitter is integrated in `floor` and carries its Eq795 whole-floor equivalent Ue. */
  bindsIntegratedFloor(floor: { readonly id: string; readonly uValue: number }): boolean;
  /** REQ-079 (Table 62 Nota): the installed heating integrates nothing into an ordinary slab of `groupId`. */
  leavesSlabOrdinary(groupId: string): boolean;
}

/** Read the emitter directly from the heating component and preserve its path for errors. */
export function composedHeatingFloor(stage: InstallationGraphStage): ResidentialHeatingFloor {
  const heating = stage.components.find(({ component }) => component === stage.peers.HEATING);
  const emission = heating?.definition.heatingFloor?.(heating.component, heating.path);
  if (emission === undefined) throw new Error('Every component kind serving HEATING declares its heating floor emission.');
  return {
    emitterPaths: [emission.path],
    bindsIntegratedFloor: floor => emission.integrated !== undefined && emission.integrated.integratedFloorId === floor.id &&
      emission.integrated.backLoss.boundary === 'EXTERIOR_OR_UNHEATED' &&
      emission.integrated.backLoss.equivalentFloorUValueWPerM2K === floor.uValue,
    leavesSlabOrdinary: groupId => emission.ordinarySlab(groupId),
  };
}

type LaterWall = Building['envelope']['walls'][number];
type LaterFloor = Building['envelope']['floors'][number];
type SpaceWalls = { walls?: { wallId: string; wallPath: string }[] };
const lists = (space: SpaceWalls | undefined, wall: LaterWall, path: string) =>
  Array.isArray(space?.walls) && space.walls.some(entry => entry?.wallId === wall.id && entry.wallPath === path);

/** AMB-093/094, Annexe IV §§1.3.3 and 1.5.2. A wall towards an unheated space takes one reduction b, and neither sun nor sky. */
function assessShelteredWall(wall: LaterWall, path: string, owner: string, expected: number | undefined): Reason | undefined {
  if (wall.inclination !== 90 || wall.isInterior === true || wall.mixedGroundVoid !== undefined || wall.bFactor !== undefined || wall.opaqueSolar !== undefined)
    return boundary([path], `A wall behind ${owner} is vertical and has no competing selector.`);
  return assessReduction(wall.declaredEffectiveBoundary, path, `A wall behind ${owner}`, expected);
}

function assessReduction(declared: LaterWall['declaredEffectiveBoundary'], path: string, what: string, expected: number | undefined): Reason | undefined {
  if (declared?.kind !== 'DECLARED_EFFECTIVE' || declared.factorSource !== 'DECLARED' || declared.bSolar !== 0 || declared.bVoute !== 0 ||
      declared.sfE === undefined || expected === undefined || Math.abs(declared.bTherm - expected) > 1e-12) {
    return mismatch([`${path}.declaredEffectiveBoundary`],
      `${what} receives neither sun nor sky and has the thermal reduction of that space.`);
  }
  return undefined;
}

/**
 * The attic of a lower roof shares its reduction with the ceiling below, which the roof inventory recomputes. That of a garage
 * is recomputed here from the declared areas.
 */
function assessWallBehindSpace(wall: LaterWall, path: string, route: ResidentialCepAssembledEnvelope2026, request: ResidentialHouseRequest): Reason | undefined {
  const attics = (route.nonSolarizedAttics ?? []).filter(item => lists(item, wall, path));
  const spaces = (route.nonSolarizedSpaces ?? []).filter(item => lists(item, wall, path));
  if (attics.length + spaces.length !== 1 || (attics[0]?.atticId ?? spaces[0]?.spaceId) !== wall.bufferSpaceId)
    return boundary([path, 'cep.thermalInputRoute'], 'A wall behind an unheated space needs exactly one declared space that lists it.');
  if (attics.length === 1) {
    const ceiling = request.building.envelope.roofs.find(roof => roof.id === attics[0].roofId && roof.bufferSpaceId === wall.bufferSpaceId);
    return assessShelteredWall(wall, path, 'an attic', ceiling?.declaredEffectiveBoundary?.bTherm);
  }
  return assessGarage(spaces[0], route, request, b => assessShelteredWall(wall, path, 'a garage', b));
}

type LaterSpace = NonNullable<ResidentialCepAssembledEnvelope2026['nonSolarizedSpaces']>[number];
/** The reduction b of a garage, computed again from its declared areas, for each surface towards it. */
function assessGarage(space: LaterSpace, route: ResidentialCepAssembledEnvelope2026, request: ResidentialHouseRequest,
  assess: (b: number) => Reason | undefined): Reason | undefined {
  const entry = `cep.thermalInputRoute.nonSolarizedSpaces[${route.nonSolarizedSpaces!.indexOf(space)}]`;
  if (space.kind !== 'GARAGE' || space.solarized !== false || space.dhwHeatRejection !== 0 || space.method !== 'DEFAULT_TABLE')
    return boundary([entry], 'Only a non-solarized garage without heat rejection, with the default table, was audited.');
  try {
    return assess(selectAtticBFactor({ ...space.table, buildingId: request.building.id, atticId: space.spaceId }).value);
  } catch (error) {
    return boundary([`${entry}.table`], `Selected reduction of the garage is incomplete or invalid: ${String(error)}.`);
  }
}

/**
 * AMB-104, Annexe III §5.4.1 and Table 48. A wall that gives on a solarised space takes the hourly b of that space for its loss and its
 * sun, and no sky. What stays its own are its U and the two solar factors, which the engine reads from a declared boundary.
 */
/** What needs a source beside U: the colour, or both factors c of a surface with plants, which Annexe IV §4.3.1.3.3 takes from its table or from another procedure. */
const solarSources = (solar: { readonly factorSource: string } | undefined): readonly string[] | undefined =>
  solar?.factorSource === 'COLOR_CLASS' ? ['colorClass'] : solar?.factorSource === 'VEGETATED' ? ['sfC', 'vegetatedSfC'] : undefined;

function assessWallBehindSunspace(wall: LaterWall, path: string, sourceFor: (path: string, componentId: string) => Reason | undefined): Reason | undefined {
  const declared = wall.declaredEffectiveBoundary;
  if (wall.inclination !== 90 || wall.isInterior === true || wall.bufferSpaceId !== undefined || wall.mixedGroundVoid !== undefined ||
      wall.bFactor !== undefined || wall.opaqueSolar !== undefined || declared?.kind !== 'DECLARED_EFFECTIVE' ||
      declared.sfE === undefined || (declared.factorSource === 'VEGETATED' && declared.vegetatedSfE === undefined))
    return boundary([path], 'A wall behind a solarized space is vertical, has complete declared solar factors c and e, and has no competing selector.');
  const factors = declared.factorSource === 'VEGETATED' ? ['sfC', 'sfE', 'vegetatedSfC', 'vegetatedSfE'] : ['sfC', 'sfE'];
  for (const field of ['uValue', ...factors.map(factor => 'declaredEffectiveBoundary.' + factor)]) {
    const missing = sourceFor(`${path}.${field}`, wall.id);
    if (missing !== undefined) return missing;
  }
  return undefined;
}

/** AMB-101, Annexe IV §§1.3.3 and 1.5.2. The floor of heated rooms over a garage takes the reduction b of that garage. */
function assessFloorOverSpace(floor: LaterFloor, path: string, route: ResidentialCepAssembledEnvelope2026, request: ResidentialHouseRequest): Reason | undefined {
  const spaces = (route.nonSolarizedSpaces ?? []).filter(({ floors }) =>
    Array.isArray(floors) && floors.some(entry => entry?.floorId === floor.id && entry.floorPath === path));
  if (spaces.length !== 1 || spaces[0].spaceId !== floor.bufferSpaceId)
    return boundary([path, 'cep.thermalInputRoute'], 'A floor over an unheated space needs exactly one declared space that lists it.');
  if (floor.type !== 'UNHEATED_SPACE' || floor.bFactor !== undefined || floor.perimeter !== undefined)
    return boundary([path], 'A floor over a garage has no contact with the ground and no competing selector.');
  return assessGarage(spaces[0], route, request, b => assessReduction(floor.declaredEffectiveBoundary, path, 'A floor over a garage', b));
}

/** AMB-102. A part of a wall with soil against it: its Ue is computed again from the slab and the depth of the ground floor. */
function assessBuriedWall(wall: LaterWall, path: string, route: ResidentialCepAssembledEnvelope2026, request: ResidentialHouseRequest): Reason | undefined {
  const entries = (route.buriedWalls ?? []).filter(item => item?.wallId === wall.id && item.wallPath === path);
  if (entries.length !== 1 || wall.inclination !== 90 || wall.isInterior === true || wall.mixedGroundVoid !== undefined ||
      wall.declaredEffectiveBoundary !== undefined || wall.bFactor !== 1)
    return boundary([path, 'cep.thermalInputRoute.buriedWalls'], 'A wall in the ground is vertical, has b = 1 and needs exactly one entry that lists it.');
  const [ground] = route.groundFloorUe, itemPath = `cep.thermalInputRoute.buriedWalls[${route.buriedWalls!.indexOf(entries[0])}]`;
  if (route.groundFloorUe.length !== 1 || !('slab' in ground) || ground.basementDepth === undefined)
    return boundary([itemPath, 'cep.thermalInputRoute.groundFloorUe'], 'A wall in the ground needs one ground floor with its slab and its depth.');
  try {
    const { slab } = resolveSlabSoilConductivity(ground.slab, { partId: request.building.id, groupId: wall.groupId, floorId: ground.floorId });
    const { uValue } = calculateBuriedWallTransmittance({ soilConductivity: slab.soilConductivity, depth: ground.basementDepth, floor: slab,
      wall: { layerResistance: entries[0].layerResistance, surfaceConditions: { kind: 'CONVENTIONAL' } } }, `Buried wall ${wall.id}`);
    return uValue === wall.uValue ? undefined : mismatch([itemPath, `${path}.uValue`], 'A wall in the ground must have the equivalent Ue of §4.3.1.2.2.2.4.');
  } catch (error) {
    return boundary([itemPath], `The wall in the ground is incomplete or invalid: ${String(error)}.`);
  }
}
const isBuried = (wall: LaterWall) => wall.opaqueSolar?.exposure === 'NOT_EXPOSED' && wall.opaqueSolar.reason === 'GROUND_CONTACT';

/** AMB-144, Annexe IV §1.4.1. A junction between two surfaces that both give on one attic has the b of that attic, and no sun or sky. */
function assessBridgeBehindAttic(bridge: Building['envelope']['linearThermalBridges'][number], path: string, route: ResidentialCepAssembledEnvelope2026, request: ResidentialHouseRequest): Reason | undefined {
  const { radiation, ratioPsiBoundary: boundaryOf } = bridge;
  const attics = (route.nonSolarizedAttics ?? []).filter(({ bridges }) =>
    Array.isArray(bridges) && bridges.some(entry => entry?.bridgeId === bridge.id && entry.bridgePath === path));
  if (attics.length !== 1 || radiation?.mode !== 'DETAILED' || radiation.exposure.kind !== 'NON_SOLAR_BUFFER' || radiation.exposure.bufferId !== attics[0].atticId)
    return boundary([path, 'cep.thermalInputRoute.nonSolarizedAttics'], 'A junction behind an attic needs exactly one declared attic that lists it.');
  const b = request.building.envelope.roofs.find(roof => roof.id === attics[0].roofId)?.declaredEffectiveBoundary?.bTherm;
  return b !== undefined && [bridge.bFactor, radiation.exposure.bEtNs, boundaryOf?.kind === 'OTHER_UNHEATED_SPACE' ? boundaryOf.b : undefined].every(own => own !== undefined && Math.abs(own - b) <= 1e-12)
    ? undefined : mismatch([`${path}.bFactor`], 'A junction behind an attic has the thermal reduction of that attic.');
}

/** Check assembled envelope declarations against the heating emission and actual floor. */
export function assessLaterCepEnvelope(request: ResidentialHouseRequest, heating: ResidentialHeatingFloor,
  soilProvenance?: SlabSoilConductivityProvenance[], physicalBuilding?: Building): Reason | undefined {
  const route = request.cep?.thermalInputRoute;
  if (isFinishedValues(route)) return assessFinishedValues(route, request);
  if (route === undefined || route === null || route.kind !== 'DECLARED_ASSEMBLED_ENVELOPE_2026' ||
      route.thBatEdition !== '2026-04-29' || typeof route.source !== 'string' || !route.source.trim()) {
    return boundary(['cep.thermalInputRoute'], 'Later Cep requires a named, caller-established 29-April-2026 assembled-envelope route.');
  }
  if (route.appliesToPartId !== request.cep?.partId || route.appliesToPartId !== request.building.id) {
    return mismatch(['cep.thermalInputRoute.appliesToPartId', 'cep.partId', 'building.id'],
      'The assembled-envelope route must apply to the same evaluated building part.');
  }
  if (!Array.isArray(route.groundFloorUe)) {
    return boundary(['cep.thermalInputRoute.groundFloorUe'], 'Declare the used ground-floor equivalent-Ue inventory, including an empty inventory.');
  }
  if (route.groundFloorUe.some(item => item === null || typeof item !== 'object' ||
      typeof item.floorId !== 'string' || typeof item.inputPath !== 'string')) {
    return boundary(['cep.thermalInputRoute.groundFloorUe'], 'Each typed ground-Ue declaration needs a floor ID and exact input path.');
  }
  if (route.nonSolarizedAttics !== undefined && !Array.isArray(route.nonSolarizedAttics)) {
    return boundary(['cep.thermalInputRoute.nonSolarizedAttics'], 'The selected non-solarized attic inventory must be explicit and structured.');
  }
  const atticEntries = route.nonSolarizedAttics === undefined ? [] : route.nonSolarizedAttics;
  const groupId = request.building.zones[0].groups[0].id;
  const envelope = request.building.envelope;
  const active = (part: { area: number; groupId: string }) => part.area > 0 && part.groupId === groupId;
  const unique = (items: Array<{ id: string }>, inventory: string): Reason | undefined => {
    const ids = items.map(item => item.id);
    return ids.some(id => typeof id !== 'string' || !id.trim()) || new Set(ids).size !== ids.length
      ? mismatch([`building.envelope.${inventory}`], 'Selected assembled-envelope components need unique nonempty IDs.')
      : undefined;
  };
  const sourceFor = (path: string, componentId: string): Reason | undefined => {
    // Ordinary dimensions, materials and assembled values may carry explicit modelling assumptions.
    // Neither basis certifies a product or changes a status-selected source law; exclusive source elections below remain strict.
    const matches = request.assumptions.filter(item => item.inputPath === path);
    return matches.length === 1 && (matches[0].basis === 'SOURCE_DECLARATION' || matches[0].basis === 'CALLER_ASSUMPTION') && matches[0].componentId === componentId &&
      typeof matches[0].source === 'string' && !!matches[0].source.trim()
      ? undefined : boundary([path, 'assumptions'],
        'Each selected assembled operand needs one exclusive attributed SOURCE_DECLARATION or CALLER_ASSUMPTION bound to its actual component ID.');
  };
  // REQ-079: a caller assumption beside the source claim would make the slab operand ambiguous.
  const exclusiveSourceFor = (path: string, componentId: string): Reason | undefined =>
    request.assumptions.filter(item => item.inputPath === path).length === 1 &&
      request.assumptions.find(item => item.inputPath === path)?.basis === 'SOURCE_DECLARATION' ? sourceFor(path, componentId)
      : boundary([path, 'assumptions'],
        'Each elected non-integrated slab operand needs exactly one exact-path claim: a SOURCE_DECLARATION bound to the floor ID, with no duplicate or conflicting assumption.');

  const walls = envelope.walls.filter(active);
  const roofs = envelope.roofs.filter(active);
  const floors = envelope.floors.filter(active);
  const windows = envelope.windows.filter(active);
  const linear = envelope.linearThermalBridges.filter(bridge => bridge.length > 0 && bridge.groupIds.includes(groupId));
  const points = envelope.pointThermalBridges.filter(bridge => bridge.count > 0 && bridge.groupIds.includes(groupId));
  for (const [items, name] of [[walls, 'walls'], [roofs, 'roofs'], [floors, 'floors'], [windows, 'windows'],
    [linear, 'linearThermalBridges'], [points, 'pointThermalBridges']] as const) {
    const invalid = unique(items, name);
    if (invalid !== undefined) return invalid;
  }
  if (envelope.vrBoxes?.some(box => active(box))) {
    return boundary(['building.envelope.vrBoxes'], 'Selected roller-shutter-box product transmittance is outside this audited assembled route.');
  }
  // REQ-101 / AnnexeIII §5.4.1: only a fully validated actual interface owner admits the buffer receiver.
  const solarized = physicalBuilding === undefined ? undefined : new SolarizedBufferRuntime(physicalBuilding, 'TH_C');
  for (const wall of walls) {
    const index = envelope.walls.indexOf(wall);
    const path = `building.envelope.walls[${index}]`;
    if (physicalBuilding?.id === request.building.id && solarized?.ownsInterface(wall.id) === true) {
      const refused = assessWallBehindSunspace(wall, path, sourceFor);
      if (refused !== undefined) return refused;
      continue;
    }
    if (wall.bufferSpaceId !== undefined || isBuried(wall)) {
      const refused = wall.bufferSpaceId === undefined ? assessBuriedWall(wall, path, route, request) : assessWallBehindSpace(wall, path, route, request);
      const missing = refused ?? sourceFor(`${path}.uValue`, wall.id);
      if (missing !== undefined) return missing;
      continue;
    }
    if (wall.inclination !== 90 || wall.isInterior === true || wall.bufferSpaceId !== undefined ||
        wall.mixedGroundVoid !== undefined || wall.declaredEffectiveBoundary !== undefined ||
        (wall.bFactor !== undefined && wall.bFactor !== 1) ||
        wall.opaqueSolar?.exposure !== 'EXTERIOR' || solarSources(wall.opaqueSolar) === undefined) {
      return boundary([path], 'Only the selected simple exterior vertical wall with a color class, or with the solar factors of its plants, was audited.');
    }
    for (const field of ['uValue', ...solarSources(wall.opaqueSolar)!.map(factor => 'opaqueSolar.' + factor)]) {
      const missing = sourceFor(`${path}.${field}`, wall.id);
      if (missing !== undefined) return missing;
    }
  }
  if ((route.buriedWalls ?? []).length !== walls.filter(isBuried).length)
    return mismatch(['cep.thermalInputRoute.buriedWalls'], 'The listed walls in the ground must match exactly those of the envelope.');
  for (const [index, space] of (route.nonSolarizedSpaces ?? []).entries()) for (const field of ['aiuInsulation', 'aueInsulation', 'ratioSource', 'uvSource']) {
    const missing = sourceFor(`cep.thermalInputRoute.nonSolarizedSpaces[${index}].table.${field}`, space.spaceId);
    if (missing !== undefined) return missing;
  }
  // ✅ Annexe III Table48 β is measured from horizontal; §5.17.3.4 reassembles Incl_k=2
  // Roof films at actual β. Th-Bat 2026 §4.3.1.3.1/Table67 applies to « Toute inclinaison ».
  // Check the two-slope declaration before the roof calculation.
  const gable = route.occupiedGableRoof;
  const gablePath = 'cep.thermalInputRoute.occupiedGableRoof';
  const gableIds = new Set<string>();
  if (gable !== undefined) {
    if (gable === null || typeof gable !== 'object' || Object.keys(gable).some(key => !['kind', 'slopes'].includes(key)) ||
        gable.kind !== 'CENTRED_EQUAL_EAVE_FULLY_HEATED' || !Array.isArray(gable.slopes) || gable.slopes.length !== 2)
      return boundary([gablePath], 'Declare exactly two ordinary opaque slopes of one fully heated centred equal-eave gable.');
    for (const [index, entry] of gable.slopes.entries()) {
      const entryPath = `${gablePath}.slopes[${index}]`;
      if (entry === null || typeof entry !== 'object' || Object.keys(entry).some(key => !['roofId', 'roofPath', 'construction', 'uValueMeaning'].includes(key)) ||
          entry.construction !== 'ORDINARY_DECLARED_ASSEMBLED' || entry.uValueMeaning !== 'UPWARD_FLOW_INCL_K_2')
        return boundary([entryPath], 'Each ordinary slope declares its exact roof path/ID and upward-flow assembled U meaning; specialized roof assemblies remain outside this route.');
      const roof = roofs.find(item => item.id === entry.roofId);
      if (roof === undefined || gableIds.has(entry.roofId) || entry.roofPath !== `building.envelope.roofs[${envelope.roofs.indexOf(roof)}]` ||
          !Number.isFinite(roof.inclination) || roof.inclination <= 0 || roof.inclination >= 90 || roof.underAttic === true ||
          roof.bufferSpaceId !== undefined || roof.declaredEffectiveBoundary !== undefined)
        return mismatch([entryPath], 'Each slope must bind one distinct actual exterior inclined Roof of the heated group.');
      for (const field of ['construction', 'uValueMeaning']) {
        const missing = sourceFor(`${entryPath}.${field}`, roof.id); if (missing !== undefined) return missing;
      }
      for (const field of ['area', 'inclination', 'orientation']) {
        const missing = sourceFor(`${entry.roofPath}.${field}`, roof.id); if (missing !== undefined) return missing;
      }
      gableIds.add(roof.id);
    }
    const [first, second] = roofs.filter(({ id }) => gableIds.has(id));
    const opposite = lookOpposite(first.orientation, second.orientation);
    if (!opposite || first.inclination !== second.inclination || !equalSlopes(first, second, windows))
      return mismatch([gablePath, 'building.envelope.roofs'], 'The centred equal-eave gable requires equal actual slope areas, windows included, equal inclinations and opposite orientations.');
  }
  for (const roof of roofs) {
    const index = envelope.roofs.indexOf(roof);
    const path = `building.envelope.roofs[${index}]`;
    if (roof.underAttic === true || roof.declaredEffectiveBoundary !== undefined || roof.bufferSpaceId !== undefined) {
      // REQ-072: the selected ceiling belongs to one named, non-solarized attic.
      const matches = atticEntries.filter(item => item?.roofId === roof.id && item.roofPath === path);
      if (matches.length !== 1 || roof.inclination !== 0 || roof.underAttic !== true ||
          !roof.bufferSpaceId?.trim() || matches[0].atticId !== roof.bufferSpaceId ||
          matches[0].solarized !== false || matches[0].dhwHeatRejection !== 0 ||
          roof.opaqueSolar !== undefined || roof.bFactor !== undefined || roof.atticBFactor !== undefined) {
        return boundary([path, 'cep.thermalInputRoute.nonSolarizedAttics'],
          'The effective ceiling needs one matching non-solarized, zero-rejection attic and no competing selector.');
      }
      const declared = roof.declaredEffectiveBoundary;
      if (declared?.kind !== 'DECLARED_EFFECTIVE' || declared.factorSource !== 'DECLARED' ||
          declared.bSolar !== 0 || declared.bVoute !== 0 || declared.sfE === undefined) {
        return boundary([`${path}.declaredEffectiveBoundary`],
          'Non-solarized Eq112 requires bSolar=0, the buffered opaque boundary requires bVoute=0, and the c/e carrier must be complete.');
      }
      try {
        resolveDeclaredEffectiveOpaqueBoundary({ declaredEffectiveBoundary: declared, opaqueSolar: roof.opaqueSolar,
          bFactor: roof.bFactor, atticBFactor: roof.atticBFactor, context: `Roof ${roof.id}` });
      } catch (error) {
        return boundary([`${path}.declaredEffectiveBoundary`], `Invalid effective attic carrier: ${String(error)}.`);
      }
      const atticIndex = atticEntries.indexOf(matches[0]);
      const atticPath = `cep.thermalInputRoute.nonSolarizedAttics[${atticIndex}]`;
      const entry = matches[0];
      let calculatedB: number;
      try {
        if (entry.method === 'DEFAULT_TABLE') {
          if (entry.losses !== undefined || entry.table === undefined) return boundary([atticPath], 'Select exactly one attic reduction method.');
          calculatedB = selectAtticBFactor({ ...entry.table, buildingId: request.building.id,
            atticId: entry.atticId }).value;
        } else {
          if (entry.table !== undefined || entry.losses === undefined) return boundary([atticPath], 'Select exactly one attic reduction method.');
          calculatedB = calculateUnheatedBufferLossReduction(entry.losses, `Attic ${entry.atticId}`).b;
        }
      } catch (error) {
        const selectedPath = `${atticPath}.${entry.method === 'DEFAULT_TABLE' ? 'table' : 'losses'}`;
        return boundary([selectedPath], `Selected attic reduction is incomplete or invalid: ${String(error)}.`);
      }
      // This tolerance permits only floating-operation order in the same Eq4 ratio.
      if (Math.abs(declared.bTherm - calculatedB) > 1e-12) {
        return mismatch([`${path}.declaredEffectiveBoundary.bTherm`,
          `${atticPath}.${entry.method === 'DEFAULT_TABLE' ? 'table' : 'losses'}`],
          'The selected attic thermal reduction must equal its recomputed §1.5 method.');
      }
      if (entry.method === 'DEFAULT_TABLE') {
        for (const field of ['aiuInsulation', 'aueInsulation', 'ratioSource', 'uvSource']) {
          const missing = sourceFor(`${atticPath}.table.${field}`, roof.id);
          if (missing !== undefined) return missing;
        }
      } else {
        for (const field of ['heatedToBufferTransmission', 'bufferToExteriorTransmission',
          'airFromHeatedVolume', 'airFromExterior']) {
          const missing = sourceFor(`${atticPath}.losses.${field}`, roof.id);
          if (missing !== undefined) return missing;
        }
      }
      const missing = sourceFor(`${path}.uValue`, roof.id);
      if (missing !== undefined) return missing;
    } else {
      if ((roof.inclination !== 0 && !gableIds.has(roof.id)) || (roof.bFactor !== undefined && roof.bFactor !== 1) ||
          roof.opaqueSolar?.exposure !== 'EXTERIOR' || solarSources(roof.opaqueSolar) === undefined) {
        return boundary([path], 'Only the selected ordinary exterior flat roof, explicitly sourced occupied-gable slopes or non-solarized attic is audited.');
      }
      for (const field of ['uValue', ...solarSources(roof.opaqueSolar)!.map(factor => 'opaqueSolar.' + factor)]) {
        const missing = sourceFor(`${path}.${field}`, roof.id);
        if (missing !== undefined) return missing;
      }
    }
  }
  if (atticEntries.length !== roofs.filter(roof => roof.underAttic === true).length) {
    return mismatch(['cep.thermalInputRoute.nonSolarizedAttics'],
      'Attic loss declarations must match exactly the selected attic roofs.');
  }
  const declaredGround = new Set<string>();
  for (const floor of floors) {
    const index = envelope.floors.indexOf(floor);
    const path = `building.envelope.floors[${index}]`;
    if (floor.bufferSpaceId !== undefined) {
      const missing = assessFloorOverSpace(floor, path, route, request) ?? sourceFor(`${path}.uValue`, floor.id);
      if (missing !== undefined) return missing;
      continue;
    }
    if (isOverCrawlSpace(floor, route)) {
      const found = assessCrawlSpaceFloor(floor, { route, path, partId: request.building.id, groupId, heating, sourceFor, exclusiveSourceFor });
      if ('code' in found) return found;
      if (found.soil !== undefined) soilProvenance?.push(found.soil);
      declaredGround.add(floor.id);
      continue;
    }
    if (floor.type !== 'GROUND_CONTACT' || floor.declaredEffectiveBoundary !== undefined ||
        (floor.bFactor !== undefined && floor.bFactor !== 1)) {
      return boundary([path], 'Only a declared ground-contact equivalent Ue is admitted; mixed, void and effective-boundary routes were not audited.');
    }
    const uPath = `${path}.uValue`;
    const matching = route.groundFloorUe.filter(item => item.floorId === floor.id && item.inputPath === uPath &&
      (item.meaning === 'ASSEMBLED_EQUIVALENT_UE' || item.meaning === 'DERIVED_EQUIVALENT_UE' ||
        item.meaning === 'DERIVED_NON_INTEGRATED_EQUIVALENT_UE'));
    if (matching.length !== 1) {
      return boundary(['cep.thermalInputRoute.groundFloorUe', uPath],
        'Each selected ground floor needs one typed equivalent-Ue declaration, not raw slab U.');
    }
    const declared = matching[0];
    if (declared.meaning === 'ASSEMBLED_EQUIVALENT_UE' && 'slab' in declared &&
        declared.slab !== null && typeof declared.slab === 'object' && 'soilConductivity' in declared.slab) {
      const choice = declared.slab.soilConductivity;
      if (choice !== null && typeof choice === 'object' && 'kind' in choice && choice.kind === 'SOURCE_NO_SOIL_INFORMATION')
        return { code: 'INVALID_DECLARATION',
          inputPaths: [`cep.thermalInputRoute.groundFloorUe[${route.groundFloorUe.indexOf(declared)}].slab.soilConductivity`],
          message: 'An already assembled Ue does not consume a slab derivation or its source soil choice.' };
    }
    let resolvedSoil: SlabSoilConductivityProvenance | undefined;
    if (declared.meaning === 'DERIVED_EQUIVALENT_UE') {
      const itemPath = `cep.thermalInputRoute.groundFloorUe[${route.groundFloorUe.indexOf(declared)}]`;
      const slab = declared.slab;
      if (declared.integratedEmitterFloorId !== floor.id || slab === undefined || slab === null ||
          slab.insulation?.kind !== 'CONTINUOUS' || slab.surfaceConditions?.kind !== 'CONVENTIONAL' ||
          slab.surfaceConditions.heatFlow !== 'UPWARD') {
        return boundary([itemPath], 'A bound integrated-heating continuous slab must use explicit Table62 UPWARD films.');
      }
      if (!heating.bindsIntegratedFloor(floor)) {
        return mismatch([itemPath, ...heating.emitterPaths, uPath],
          'Both installed modes must bind the same physical floor and Eq795 whole-floor equivalent Ue.');
      }
      let producedUValue;
      try {
        const context = `Slab-on-ground floor ${floor.id}`;
        const resolved = resolveSlabSoilConductivity(slab, { partId: request.building.id, groupId, floorId: floor.id });
        if (resolved.provenance !== undefined) {
          const soilPath = `${itemPath}.slab.soilConductivity`;
          const missing = exclusiveSourceFor(soilPath, floor.id);
          if (missing !== undefined) return missing;
          const claim = request.assumptions.find(item => item.inputPath === soilPath);
          if (claim?.source !== resolved.provenance.source)
            return mismatch([soilPath, 'assumptions'], 'The soil election evidence and the actual floor-bound source claim must agree.');
          resolvedSoil = resolved.provenance;
        }
        producedUValue = calculateGroundFloorUe(resolved.slab, declared.basementDepth, context).uValue;
      } catch (error) {
        if (error instanceof SlabSoilConductivityInputError) return { code: error.code,
          inputPaths: [`${itemPath}.slab.${error.operand}`], message: error.message };
        return boundary([`${itemPath}.slab`], `The selected slab derivation is incomplete or invalid: ${String(error)}.`);
      }
      if (producedUValue !== floor.uValue || slab.area !== floor.area || slab.perimeter !== floor.perimeter ||
          floor.groupId !== groupId) {
        return mismatch([itemPath, uPath], 'Selected physical floor must equal its expressed §4.3 derived equivalent Ue and geometry.');
      }
      for (const field of ['area', 'perimeter', 'wallThickness', 'soilConductivity',
        'effectiveFloorResistance', 'insulation.kind', 'surfaceConditions.heatFlow']) {
        const missing = sourceFor(`${itemPath}.slab.${field}`, floor.id);
        if (missing !== undefined) return missing;
      }
    } else if (declared.meaning === 'DERIVED_NON_INTEGRATED_EQUIVALENT_UE') {
      // REQ-079: Table 62 reserves the upward Rsi for integrated-heating floors and cold
      // stores; the caller must elect the ordinary unheated slab explicitly, never by a
      // heating label or by an absent emitter, and it then takes the DOWNWARD row.
      const itemPath = `cep.thermalInputRoute.groundFloorUe[${route.groundFloorUe.indexOf(declared)}]`;
      const slab = declared.slab;
      if ('integratedEmitterFloorId' in declared ||
          declared.physicalElection !== 'ORDINARY_NON_INTEGRATED_UNHEATED_CONTINUOUS_SLAB' ||
          slab === undefined || slab === null || typeof slab !== 'object' ||
          slab.insulation?.kind !== 'CONTINUOUS' || slab.surfaceConditions?.kind !== 'CONVENTIONAL' ||
          slab.surfaceConditions.heatFlow !== 'DOWNWARD') {
        return boundary([itemPath],
          'An elected ordinary non-integrated continuous slab must use explicit Table62 DOWNWARD films and carry no integrated-emitter binding.');
      }
      if (!heating.leavesSlabOrdinary(groupId)) {
        return mismatch([itemPath, ...heating.emitterPaths],
          'A non-integrated slab Ue is admitted only for the direct-Joule Th-C/Th-D pair whose conventional single Joule emitter or both actual named ordinary/towel Joule owners are neither floor/low-temperature radiant nor spatial class A (heated floor, §8.1.3.1.2), with the named towel remaining WALL_RADIANT in both modes, or for the air/air indoor units (SINGLE_NON_DUCTED_AIR, class B2 or C), or the paired shared-HP or complete owned heating-only gas wall-hung hydronic radiators (SINGLE_HYDRONIC_RADIATOR), or the complete pellet/B/bath equivalent emission with both actual electric owners nonfloor/nonclassA.');
      }
      let producedUValue;
      try {
        const context = `Slab-on-ground floor ${floor.id}`;
        const resolved = resolveSlabSoilConductivity(slab, { partId: request.building.id, groupId, floorId: floor.id });
        if (resolved.provenance !== undefined) {
          const soilPath = `${itemPath}.slab.soilConductivity`;
          const missing = exclusiveSourceFor(soilPath, floor.id);
          if (missing !== undefined) return missing;
          const claim = request.assumptions.find(item => item.inputPath === soilPath);
          if (claim?.source !== resolved.provenance.source)
            return mismatch([soilPath, 'assumptions'], 'The soil election evidence and the actual floor-bound source claim must agree.');
          resolvedSoil = resolved.provenance;
        }
        producedUValue = calculateGroundFloorUe(resolved.slab, declared.basementDepth, context).uValue;
      } catch (error) {
        if (error instanceof SlabSoilConductivityInputError) return { code: error.code,
          inputPaths: [`${itemPath}.slab.${error.operand}`], message: error.message };
        return boundary([`${itemPath}.slab`], `The elected slab derivation is incomplete or invalid: ${String(error)}.`);
      }
      if (producedUValue !== floor.uValue || slab.area !== floor.area || slab.perimeter !== floor.perimeter ||
          floor.groupId !== groupId) {
        return mismatch([itemPath, uPath], 'Selected physical floor must equal its expressed §4.3 derived equivalent Ue and geometry.');
      }
      for (const field of ['physicalElection', 'slab.area', 'slab.perimeter', 'slab.wallThickness',
        'slab.soilConductivity', 'slab.effectiveFloorResistance', 'slab.insulation.kind',
        'slab.surfaceConditions.heatFlow']) {
        const missing = exclusiveSourceFor(`${itemPath}.${field}`, floor.id);
        if (missing !== undefined) return missing;
      }
    }
    if ('basementDepth' in declared && declared.basementDepth !== undefined) {
      const missing = sourceFor(`cep.thermalInputRoute.groundFloorUe[${route.groundFloorUe.indexOf(declared)}].basementDepth`, floor.id);
      if (missing !== undefined) return missing;
    }
    if (resolvedSoil !== undefined) soilProvenance?.push(resolvedSoil);
    declaredGround.add(floor.id);
    const missing = (declared.meaning === 'DERIVED_NON_INTEGRATED_EQUIVALENT_UE' ? exclusiveSourceFor : sourceFor)(uPath, floor.id);
    if (missing !== undefined) return missing;
  }
  if (route.groundFloorUe.length !== declaredGround.size) {
    return mismatch(['cep.thermalInputRoute.groundFloorUe'],
      'Typed ground-Ue declarations must match exactly the selected ground-floor IDs and paths.');
  }
  for (const window of windows) {
    const index = envelope.windows.indexOf(window);
    const path = `building.envelope.windows[${index}]`;
    if ((window.type !== undefined && window.type !== 'window') || !admittedTilt(window, roofs) ||
        window.nonSolarizedBuffer !== undefined ||
        (window.buffered === true && (physicalBuilding?.id !== request.building.id || solarized?.ownsInterface(window.id) !== true)) ||
        (window.bFactor !== undefined && window.bFactor !== 1) ||
        window.baySolar?.exposure !== 'EXTERIOR_AIR' ||
        window.assembledSolarFactors?.c === undefined || window.assembledSolarFactors.e === undefined) {
      return boundary([path], 'An authored assembled c/e window requires a direct exterior boundary or a fully validated actual solarized-buffer interface owner.');
    }
    for (const field of ['uValue', 'assembledSolarFactors.c', 'assembledSolarFactors.e']) {
      const missing = sourceFor(`${path}.${field}`, window.id);
      if (missing !== undefined) return missing;
    }
    // Th-Bat 2026 §3.3.2.3.2 (p. 205) / §3.3.3.2.2 (p. 221): design near masks of a vertical bay are
    // described once, as equivalent masks including the contour. A separate mask beside a contour-only,
    // contiguous-reveal or declared-integrated bay is not an audited 2026 branch.
    if (!Array.isArray(window.baySolar.nearMasks) || window.baySolar.nearMasks.length !== 0) {
      return boundary([`${path}.baySolar.nearMasks`],
        'Design near masks are admitted only as the equivalent contour-inclusive carrier (Th-Bat 2026 §3.3.2.3.2/§3.3.3.2.2) with baySolar.nearMasks=[].');
    }
    if (window.revealNearMask?.kind === 'equivalent-contour-inclusive') {
      const invalid = assessEquivalentMaskBay(window, index, route.equivalentMaskBays, sourceFor);
      if (invalid !== undefined) return invalid;
    } else if (window.bareLight?.kind === 'product-tlw') {
      const integration = window.bareLight.integration;
      if (integration === undefined || integration === null || integration.kind !== 'transparent' ||
          integration.integrationFamily !== 'contour-only' ||
          integration.diffusion?.kind !== 'non-diffusing') {
        return boundary([`${path}.bareLight.integration`],
          'Only the audited ordinary transparent non-diffusing contour-only light-integration route is admitted.');
      }
      for (const field of ['bareLight.tlw', 'bareLight.integration']) {
        const missing = sourceFor(`${path}.${field}`, window.id);
        if (missing !== undefined) return missing;
      }
      // REQ-071/028: 29 April 2026 Th-Bat pp.216,219–220,227, Formulas210–211/216 and Tables43–45/52.
      // §3.3.3.2.2 prints e<5cm identity then « Sinon » Tables44/45; both ordinary limbs are audited.
      // Reuse the source resolver for positive finite L/H/e, frame/diffusion and actual mask ownership;
      // no second contour interpolation or identity factor is introduced at the admission boundary.
      try {
        resolveWindowBareLightTransmissions({ source: window.bareLight,
          orientation: window.orientation, inclination: window.inclination,
          revealNearMask: window.revealNearMask, nearMasks: window.baySolar.nearMasks });
      } catch (error) {
        return boundary([`${path}.bareLight.integration`],
          `Invalid ordinary contour-light declaration: ${error instanceof Error ? error.message : String(error)}`);
      }
    } else if (window.bareLight?.kind === 'declared-integrated') {
      const missing = sourceFor(`${path}.bareLight`, window.id);
      if (missing !== undefined) return missing;
    } else {
      return boundary([`${path}.bareLight`], 'Later Cep needs a selected assembled bare-light input.');
    }
    if (window.pmType === 'store_venitien') {
      // REQ-024/071: 2026 Th-Bat pp200–201/218, Table27/42 and Form181–193/214–215
      // preserve the C45/E90 products. This audit consumes completed assembled bays only;
      // intrinsic corrections and equivalent-mask Venetian applicability remain outside it.
      if (!hasVenetianControl(window) || !isSecondProtectionKnown(window) || window.uValueWithPM === undefined ||
          window.manualVenetianOpticsThC === undefined || window.manualVenetianOpticsThC.kind === 'INTRINSIC_PRODUCT' || window.manualVenetianOpticsThD?.kind !== 'ASSEMBLED_BAY' ||
          request.building.solarizedBuffers?.some(buffer => buffer.interfaceIds.includes(window.id))) {
        return boundary([path], 'Later Cep Venetian admission requires ordinary exterior PM1 with a complete control, completed assembled C45°/E90° products, actual Uap and an explicit PM2 or none; intrinsic and buffer-facing routes remain unaudited.');
      }
      for (const field of ['uValueWithPM', 'manualVenetianOpticsThC', 'manualVenetianOpticsThD']) {
        const missing = sourceFor(`${path}.${field}`, window.id);
        if (missing !== undefined) return missing;
      }
    } else if (window.pmType !== undefined) {
      if (!isSupportedShutter(window) || (window.hasSecondPM !== undefined && !isSecondProtectionKnown(window)) ||
          window.uValueWithPM === undefined || window.protectedAssembledSolarFactors?.c === undefined ||
          window.protectedAssembledSolarFactors.e === undefined || window.protectedLightTransmission === undefined) {
        return boundary([path], 'Only a volet or roller blind with complete authored protected assembled inputs was audited.');
      }
      for (const field of ['uValueWithPM', 'protectedAssembledSolarFactors.c',
        'protectedAssembledSolarFactors.e', 'protectedLightTransmission']) {
        const missing = sourceFor(`${path}.${field}`, window.id);
        if (missing !== undefined) return missing;
      }
    }
  }
  const equivalentBays = windows.filter(window => window.revealNearMask?.kind === 'equivalent-contour-inclusive').length;
  if (route.equivalentMaskBays !== undefined &&
      (!Array.isArray(route.equivalentMaskBays) || route.equivalentMaskBays.length !== equivalentBays)) {
    return mismatch(['cep.thermalInputRoute.equivalentMaskBays'],
      'Equivalent-mask Sw-basis declarations must match exactly the selected bays carrying equivalent masks.');
  }
  const planarIssue = assessResidentialPlanarBridgeInputs(request); if (planarIssue !== undefined) return planarIssue;
  for (const bridge of linear) {
    const index = envelope.linearThermalBridges.indexOf(bridge);
    const path = `building.envelope.linearThermalBridges[${index}]`;
    const radiation = bridge.radiation;
    if (radiation && 'planarSurface' in radiation) continue;
    const simplified = radiation?.mode === 'SIMPLIFIED' && bridge.bFactor === 1 &&
      Object.keys(radiation).every(key => ['mode', 'sfC', 'sfE'].includes(key));
    const buffered = radiation?.mode === 'DETAILED' && radiation.exposure?.kind === 'NON_SOLAR_BUFFER';
    if (buffered) {
      const refused = assessBridgeBehindAttic(bridge, path, route, request);
      if (refused !== undefined) return refused;
    }
    const detailed = buffered || radiation?.mode === 'DETAILED' && radiation.exposure?.kind === 'EXTERIOR';
    if ((!simplified && !detailed) || !('sfC' in radiation) || radiation.sfC === undefined ||
        !Number.isFinite(radiation.sfC) ||
        radiation.sfC < 0 || radiation.sfC > 1 ||
        !('sfE' in radiation) || radiation.sfE === undefined || !Number.isFinite(radiation.sfE) ||
        radiation.sfE < 0 || radiation.sfE > 1) {
      return boundary([`${path}.radiation`],
        'Only the selected exterior detailed or unbuffered simplified bridge with independent Sf-C/E is audited.');
    }
    for (const field of ['psiValue', 'radiation.sfC', 'radiation.sfE']) {
      const missing = sourceFor(`${path}.${field}`, bridge.id);
      if (missing !== undefined) return missing;
    }
    // REQ-041. Use the receiver's orientation, profile and masks. Vertical receivers use 0.30 m width.
    // Geometry-derived masks do not turn a SIMPLIFIED inventory into a detailed receiver.
    if (radiation?.mode === 'DETAILED' && radiation.masks !== 'NONE' && radiation.masks.kind === 'NEAR_AND_AZIMUTHAL') {
      for (const field of ['radiation.annexAzimuth', 'radiation.inclination', 'radiation.masks']) {
        const missing = sourceFor(`${path}.${field}`, bridge.id);
        if (missing !== undefined) return missing;
      }
    }
  }
  for (const point of points) {
    const index = envelope.pointThermalBridges.indexOf(point);
    const missing = sourceFor(`building.envelope.pointThermalBridges[${index}].chiValue`, point.id);
    if (missing !== undefined) return missing;
  }
  return undefined;
}
