/**
 * Compile the envelope once. Equipment and each mode have independent admission
 * stages so a refusal in one year cannot turn into a zero in another.
 */
import { woodBoilerStatements } from '../core/generation/wood-boiler.js';
import type { SimulationConfig } from '../simulation/types.js';
import { takesAirOfUnit, unsupportedComparisonSurface } from '../simulation/dh-comparison.js';
import type { ComfortRecording } from '../simulation/annual-dh.js';
import type { EnergyTrace } from '../simulation/annual-thc.js';
import { annexEditionOf } from '../core/regulatory/annex-edition.js';
import { SimulationDiagnostics } from '../validation/invariants/invariant-violation-log.js';
import { fuelPostsOf, InstallationCompositionError, isCeilingFanComponent, isOwnHeatPump } from '../composition/components.js';
import type { AirToAirHeatPumpComponent, DirectJouleTankHotWaterComponent, HeatingOnlyAirWaterHeatPumpComponent, ReversibleAirWaterHeatPumpComponent, PairedJouleTowelHeatingComponent,
  ReversibleAirToAirHeatPumpComponent, ThermodynamicWaterHeaterComponent } from '../composition/installation-graph.js';
import type { DhInstalledDeclaredCoolingOnlyService, DhInstalledReversibleAirToAirHpCooling } from '../simulation/dh-cooling-context.js';
import { compileInstallationGraph, placeInstallationDh, placeInstallationThC, readHouseSection, requirePlainInstallationData,
  type CompiledDh, type CompiledThC, type InstallationGraphStage } from '../composition/compose-residential.js';
import { cepDenominator, convertResidentialCarrierCep, FUELS, type CarrierCepConversion, type FuelCarrier, type ResidentialFuelAnnualEnergy } from '../indicators/cep/residential-carrier-cep.js';
import { firstHourAlone, type GroupInZone, type GroupYear } from '../simulation/shared-zone-dh.js';
import type { OfficeDhYear } from '../simulation/office-dh.js';
import type { AmongGroups } from '../simulation/shared-plant-of-offices.js';
import type { OfficeEnergyYear } from '../simulation/office-thc.js';
import { groupDhYear, simulateResidentialDhInstallation, type ResidentialDhInstallationInput } from '../simulation/annual-dh.js';
import { energyComparisonBasis } from '../simulation/energy-comparison.js';
import { residentialThCYear, simulateResidentialThC, type OfPermit, type ResidentialThCAnnualInput } from '../simulation/annual-thc.js';
import type { FlatsOfZone } from '../simulation/energy-hour.js';
import { UsageType, type Building } from '../core/building/types.js';
import { hasVenetianControl } from '../core/solar/shutter-support.js';
import { buildingSiteIssue } from '../core/building/building.js';
import { assessResidentialPlanarBridgeInputs, composedHeatingFloor } from './residential-later-cep-admission.js';
import { admitResidentialCep, authorResidentialBuilding, prepareResidentialBbio, ConsumerInputError, evaluateResidentialBbio, evaluateResidentialLimits,
  finalEnergyEquipmentUnsupported, requireAllAroundSpaces,
  installedBayDeclaration, outcome, preparedWeather, requireFixedSfDuration, requireInput, requireSupportedLocalElectricity,
  requireRegulatoryScreening, requireResidentialPhotovoltaicLedger, requireSameResidentialCepGroup, requireSiteBaseTemperatureOperand,
  requireTable96Applicability, residentialCepCommon, residentialCepReferenceSurface, residentialDhValueParts, residentialEvaluationDraft,
  sameDeclaration, selectedEquipment } from './residential-evaluation-house.js';
import { meanHome, requireEquipmentOfHome, requireSharedPlantOfBuilding, type HomesOfBothZones } from './mean-home.js';
import { combinationSignature, residentialCombination, traceResidentialResult, type ComponentDependency } from './residential-evaluation-trace.js';
import type { ResidentialCepValue, ResidentialComposedEvaluationRequest, ResidentialDhValue, ResidentialEngineIdentity, ResidentialEquipment,
  ResidentialEvaluationResult, ResidentialEvaluationWeather,
  ResidentialOutcome, ResidentialThCValue, ResidentialUnsupportedReason } from './residential-evaluation-types.js';

/** Translate installation errors into residential input errors. */
function compositionReason(error: InstallationCompositionError): ResidentialUnsupportedReason {
  return { code: error.code === 'MISSING_DECLARATION' ? 'MISSING_INPUT'
    : error.code === 'INVALID_DECLARATION' ? 'INVALID_DECLARATION' : 'UNSUPPORTED_RESIDENTIAL_SCOPE',
  inputPaths: error.inputPaths, message: error.message };
}
function reasonsOf(error: unknown): readonly ResidentialUnsupportedReason[] | undefined {
  if (error instanceof InstallationCompositionError) return [compositionReason(error)];
  if (error instanceof ConsumerInputError) return error.reasons;
  return undefined;
}
/** Run one composition stage, keeping every reason of its refusal; any other failure stays an execution error. */
function stage<T>(run: () => T): { value?: T; issues?: readonly ResidentialUnsupportedReason[]; error?: unknown } {
  try { return { value: run() }; }
  catch (error) {
    const issues = reasonsOf(error);
    return issues === undefined ? { error } : { issues };
  }
}

interface ComposedStages {
  readonly graph: ReturnType<typeof stage<InstallationGraphStage>>;
  readonly dh: ReturnType<typeof stage<CompiledDh>>;
  readonly thc: ReturnType<typeof stage<CompiledThC>>;
}
/**
 * Report missing or invalid site data at its input path before constructing the building.
 * Annexe III §3.1.3 (A 955–985) requires department and altitude for
 * « θbase_ext = θbase_ext_0 - 0.005 * alt_corr ». The constructor also requires
 * a 2- or 3-character department and finite altitude up to MAX_SITE_ALTITUDE_M.
 */
function requireBuildingSite(location: Building['location'] | undefined): void {
  const issue = buildingSiteIssue(location);
  if (issue !== undefined) {
    throw new ConsumerInputError({ code: issue.missing ? 'MISSING_INPUT' : 'INVALID_DECLARATION',
      inputPaths: [`building.location.${issue.operand}`], message: issue.message });
  }
}

/** The graph stage, then each mode's placement; none of them reads weather or runs an engine. The building is that of one home. */
function composeStages(request: ResidentialComposedEvaluationRequest, getHome: () => Building): ComposedStages {
  const graph = stage(() => {
    const stray = ['dh', 'thc'].filter(key => Object.hasOwn(request, key));
    requireInput(stray.length === 0, 'INVALID_DECLARATION', stray,
      'A composed request declares its equipment as an installation graph; family declarations are not read beside it.');
    // The graph compiler checks malformed declarations, including explicit undefined.
    requireInput(Object.hasOwn(request, 'installation'), 'MISSING_INPUT', ['installation'],
      'Declare the installed equipment as an installation graph.');
    const building = getHome(), zone = building.zones[0], group = zone.groups[0];
    requireInput(zone.groups.length === 1, 'UNSUPPORTED_RESIDENTIAL_SCOPE', ['building.zones[0].groups'],
      'An equipment installation must serve exactly one real residential group.');
    return compileInstallationGraph(request.installation, { zoneId: zone.id, groupId: group.id, groupArea: group.area, dwellings: zone.dwellingInfo?.numberOfDwellings,
      groupVolume: group.volume, location: request.building.location,
      dwellingReferenceSurface: { partId: building.id, declaration: building.regulatoryReferenceSurface } });
  });
  if (graph.value === undefined) return { graph, dh: graph as ComposedStages['dh'], thc: graph as ComposedStages['thc'] };
  const compiled = graph.value;
  return { graph,
    dh: stage(() => placeInstallationDh(compiled, readHouseSection(request.installation, 'dh'))),
    thc: stage(() => placeInstallationThC(compiled, readHouseSection(request.installation, 'thc'))) };
}
function required<T>(staged: { value?: T; issues?: readonly ResidentialUnsupportedReason[]; error?: unknown }): T {
  if (staged.issues !== undefined) throw new ConsumerInputError(staged.issues[0], ...staged.issues.slice(1));
  if (staged.error !== undefined) throw staged.error;
  return staged.value!;
}

/** The composed house executes exactly the selected (actual or reference) equipment. */
function requireExecutedEquipment(request: ResidentialComposedEvaluationRequest, graph: InstallationGraphStage): ResidentialEquipment {
  const selected = selectedEquipment(request);
  const differing = (Object.keys(graph.executedEquipment) as (keyof ResidentialEquipment)[])
    .filter(service => graph.executedEquipment[service] !== selected[service]);
  requireInput(differing.length === 0, 'EQUIPMENT_SCENARIO_MISMATCH',
    [...differing.map(service => request.scenario.kind === 'ACTUAL' ? `actualEquipment.${service}` : `scenario.equipment.${service}`),
      'installation.services'],
    'The installed components and house declarations must execute exactly the selected equipment.');
  return graph.executedEquipment;
}

/** Both modes require a home whose cooling flag and usage agree with its installation. */
function requireComposedHome(building: Building, whole: Building, graph: InstallationGraphStage, homesOfBoth?: HomesOfBothZones): void {
  requireInput(building.zones[0].isCooled === graph.groupCooled,
    'EQUIPMENT_SCENARIO_MISMATCH', ['building.zones[0]', 'installation.components'],
    'The home is cooled exactly when a component cools it.');
  requireEquipmentOfHome(building.zones[0].usage, graph.components);
  requireSharedPlantOfBuilding(whole.zones[0].dwellingInfo?.numberOfDwellings ?? 1, graph.components, homesOfBoth);
}

/** The lifts count the flats of the whole building, which the calculation of the mean flat no longer has. */
function requireLiftsOfBuilding({ zones: [zone] }: Building, uses: ResidentialThCAnnualInput['installedUses'], flatsOfZone?: FlatsOfZone): void {
  const flats = uses?.lifts?.zones?.find?.(({ id }) => id === zone.id)?.numberOfDwellings;
  requireInput(flats === undefined || flats === (flatsOfZone ?? zone.dwellingInfo)?.numberOfDwellings, 'INVALID_DECLARATION',
    ['installation.house.thc.installedUses.lifts.zones', 'building.zones[0].dwellingInfo.numberOfDwellings'], 'The number of flats is the same in the lifts and in the zone.');
}

/** REQ-024: c45° B/C and e90° D Venetian products are independently declared. */
function requireModeProtectionSupport(building: Building, mode: 'Th-C' | 'Th-D'): void {
  for (const [index, bay] of building.envelope.windows.entries()) {
    if (bay.pmType !== 'store_venitien') continue;
    const path = `building.envelope.windows[${index}]`;
    requireInput(hasVenetianControl(bay) && bay.hasSecondPM === false && bay.inclination === 90,
      'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.gpmControl`, `${path}.hasSecondPM`, `${path}.inclination`],
      `${mode} Venetian is calculated for homes on a vertical bay, by hand or with a clock and the limits of its control, with explicit PM2 absence.`);
    requireInput(bay.baySolar?.exposure === 'EXTERIOR_AIR' && bay.nonSolarizedBuffer === undefined &&
      !building.solarizedBuffers?.some(buffer => buffer.interfaceIds.includes(bay.id)),
      'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.baySolar.exposure`, `${path}.nonSolarizedBuffer`, 'building.solarizedBuffers'],
      `${mode} Venetian supports actual exterior-air bays; buffer-facing optics remain separate.`);
    const productKey = mode === 'Th-C' ? 'manualVenetianOpticsThC' : 'manualVenetianOpticsThD';
    requireInput(bay[productKey] !== undefined, 'MISSING_INPUT', [`${path}.${productKey}`],
      `Declare actual ${mode} directional solar/luminous products separately; another mode's products are never substituted.`);
    if (mode === 'Th-D') {
      const products = bay.manualVenetianOpticsThD!;
      const productPath = `${path}.manualVenetianOpticsThD`;
      requireInput(products !== null && typeof products === 'object' && products.kind === 'ASSEMBLED_BAY' &&
        (products.contourIntegration === 'INCLUDED' || products.contourIntegration === 'SEPARATE_HOURLY'),
        'INVALID_DECLARATION', [productPath], 'Th-D requires completed assembled E90° products and explicit contour ownership.');
      const missing: string[] = [];
      for (const stream of ['directSolar', 'diffuseSolar', 'reflectedSolar'] as const) {
        for (const component of ['sw1', 'sw2', 'sw3'] as const) {
          if (products[stream]?.[component] === undefined) missing.push(`${productPath}.${stream}.${component}`);
        }
      }
      for (const stream of ['directLight', 'reflectedLight'] as const) {
        for (const component of ['global', 'diffuse'] as const) {
          if (products[stream]?.[component] === undefined) missing.push(`${productPath}.${stream}.${component}`);
        }
      }
      for (const field of ['diffuseLight', 'source', 'basis'] as const) {
        if (products[field] === undefined) missing.push(`${productPath}.${field}`);
      }
      requireInput(missing.length === 0, 'MISSING_INPUT', missing,
        'Every E90° directional solar and luminous product must be declared before entering the Th-D year.');
    }
  }
}

/** Cep pairs matching house declarations. The graph supplies the same equipment to both modes. */
function requireSameHouseModes(dh: CompiledDh, thc: CompiledThC): void {
  requireInput(sameDeclaration(installedBayDeclaration(dh.bayOpenings), installedBayDeclaration(thc.bayOpenings)) &&
    dh.siteAltitude === thc.siteAltitude && dh.floorAboveGround === thc.floorAboveGround &&
    sameDeclaration(dh.windExposure, thc.windExposure),
  'CEP_INPUT_MISMATCH', ['installation.house.dh', 'installation.house.thc'],
  'Paired Th-D and Th-C must use the same house bays and site declarations.');
}

/** Copy the echo keys a component owns from an engine result, under the value's key. */
function echoes(graph: InstallationGraphStage, mode: 'dh' | 'thc', value: object): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const { definition } of graph.components) {
    const echo = definition.echo, key = echo?.[mode];
    const engineKey = mode === 'dh' && echo !== undefined && 'dhEngineKey' in echo ? echo.dhEngineKey : key;
    if (key !== undefined && engineKey !== undefined && engineKey in value && (value as Record<string, unknown>)[engineKey] !== undefined) {
      out[key] = globalThis.structuredClone((value as Record<string, unknown>)[engineKey]);
    }
  }
  return out;
}

/** The renewable part of the heat of the network, from its substation. Without a substation there is no such heat. */
function renewableShareOf({ peers }: InstallationGraphStage): number {
  const { HEATING: heating } = peers;
  return heating.kind === 'HEAT_NETWORK_SUBSTATION' ? heating.installation.generator.renewableShare : Number.NaN;
}

/** Check both modes against the component that consumes the declared energy carrier. */
function cepValues(conversion: CarrierCepConversion,
  common: ReturnType<typeof residentialCepCommon<CarrierCepConversion['physicalFinal'], CarrierCepConversion['regulatoryFinal'], CarrierCepConversion['coolingForfait']>>,
  graph: InstallationGraphStage,
  dh: ResidentialDhValue, physical: ResidentialThCValue): { total: ResidentialCepValue; nonrenewable: ResidentialCepValue } {
  const shared = { ...common, ...ceilingFanPairing(graph, dh, physical), ...photovoltaicPairing(conversion, physical) };
  const [bought, ...otherFuels] = FUELS.filter(([key]) => conversion.primary.cep.byCarrier[key] !== undefined);
  if (bought === undefined) {
    return carrierPair({ ...shared, ...electricPairing(graph, dh, physical), ...storedHotWaterPairing(graph, dh, physical),
      ...independentCoolerPairing(graph, dh, physical) }, conversion);
  }
  const [fuel, carrier] = bought;
  const fuelComponents = graph.components.filter(item => fuelPostsOf(item)[carrier] !== undefined)
    .map(({ path }) => path);
  const echoed = graph.components.filter(({ definition }) => definition.echo !== undefined && !isStoredHotWaterEcho(definition.echo));
  // A separate stored hot-water component is corroborated beside the gas boiler or stove too.
  const stored = storedHotWaterPairing(graph, dh, physical);
  // REQ-099/100/102/103: corroborate the one fuel-consuming component and its executed echoes.
  requireInput(echoed.length === 1 && otherFuels.length === 0 && conversion.physicalFinal.byCarrier[fuel] !== undefined &&
    conversion.regulatoryFinal.byCarrier[fuel] !== undefined && conversion.primary.cepNr.byCarrier[fuel] !== undefined &&
    Object.keys(conversion.physicalFinal.byCarrier).length === 2,
  'CEP_INPUT_MISMATCH', fuelComponents, 'A fuel-consuming component requires its one fuel final-energy ledger and its own executed echoes.');
  const { definition, path } = echoed[0];
  const echoMissing = 'Mixed Cep requires the component\'s executed echo in both modes.';
  switch (definition.echo!.cep) {
    case 'pairedGasHeating': {
      const thc = 'executedGasHeating' in physical ? physical.executedGasHeating : undefined, installed = dh.installedGasHeating;
      requireInput(thc !== undefined && installed !== undefined, 'CEP_INPUT_MISMATCH', [path], echoMissing);
      return carrierPair({ ...shared, pairedGasHeating: { thc: globalThis.structuredClone(thc), dh: globalThis.structuredClone(installed) }, ...stored,
        ...independentCoolerPairing(graph, dh, physical) }, conversion);
    }
    case 'pairedSharedGasHeating': {
      const thc = 'executedSharedGasHeating' in physical ? physical.executedSharedGasHeating : undefined, installed = dh.installedSharedGasHeating;
      requireInput(thc !== undefined && installed !== undefined, 'CEP_INPUT_MISMATCH', [path], echoMissing);
      return carrierPair({ ...shared, pairedSharedGasHeating: { thc: globalThis.structuredClone(thc), dh: globalThis.structuredClone(installed) },
        ...independentCoolerPairing(graph, dh, physical) }, conversion);
    }
    case 'pairedStandaloneGasHotWater': {
      const thc = 'executedStandaloneGasHotWater' in physical ? physical.executedStandaloneGasHotWater : undefined;
      const installed = dh.installedStandaloneGasHotWater;
      requireInput(thc !== undefined && installed !== undefined, 'CEP_INPUT_MISMATCH', [path], echoMissing);
      return carrierPair({ ...shared, pairedStandaloneGasHotWater: { thc: globalThis.structuredClone(thc), dh: globalThis.structuredClone(installed) },
        ...independentCoolerPairing(graph, dh, physical) }, conversion);
    }
    case 'pairedManualLogHeating': {
      const component = echoed[0].component;
      const thc = 'executedManualLogHeating' in physical ? physical.executedManualLogHeating : undefined, installed = dh.installedManualLogHeating;
      // REQ-107. Both modes must use the declared log stove and principal heater.
      requireInput(thc !== undefined && installed !== undefined && component.kind === 'MANUAL_LOG_STOVE_WITH_ELECTRIC_PRINCIPAL' &&
        sameDeclaration(thc.installation, component.installation) && sameDeclaration(installed.installation, component.installation),
      'CEP_INPUT_MISMATCH', [path], 'Mixed wood Cep requires the same complete executed manual log installation in both modes.');
      return carrierPair({ ...shared, pairedManualLogHeating: { thc: globalThis.structuredClone(thc), dh: globalThis.structuredClone(installed) }, ...stored }, conversion);
    }
    case 'pairedPelletHeating': {
      const component = echoed[0].component;
      const thc = 'executedPelletHeating' in physical ? physical.executedPelletHeating : undefined, installed = dh.installedPelletHeating;
      // REQ-100. Both modes must use the declared pellet stove and electric complement.
      requireInput(thc !== undefined && installed !== undefined && component.kind === 'PELLET_STOVE_WITH_ELECTRIC_COMPLEMENT' &&
        sameDeclaration(thc.installation, component.installation) && sameDeclaration(installed.installation, component.installation),
      'CEP_INPUT_MISMATCH', [path], 'Mixed wood Cep requires the same complete executed pellet installation in both modes.');
      return carrierPair({ ...shared, pairedPelletHeating: { thc: globalThis.structuredClone(thc), dh: globalThis.structuredClone(installed) }, ...stored }, conversion);
    }
    case 'pairedSharedSystem':
      // AMB-227: the heat pump with a gas boiler behind it. The pairing compares the boiler of both results.
      if (fuelComponents.includes(path)) return carrierPair({ ...shared, ...electricPairing(graph, dh, physical), ...independentCoolerPairing(graph, dh, physical) }, conversion);
      throw noFuelExpected(path);
    case 'pairedAirToAirHeatPump':
    case 'pairedReversibleAirToAirHeatPump':
    case 'pairedJouleHeating':
    case 'pairedHeatingOnlyAirWater':
    case 'pairedDirectJouleTank':
    case 'pairedThermodynamicWaterHeater':
      // An all-electric component cannot corroborate an unexplained fuel ledger.
      throw noFuelExpected(path);
  }
}
const noFuelExpected = (path: string) => new ConsumerInputError({ code: 'CEP_INPUT_MISMATCH', inputPaths: [path],
  message: 'An all-electric component consumes no fuel; a fuel ledger beside it has no Cep shape.' });

/**
 * REQ-088/089/106. Th-C runs the independent cooler as the group's generator.
 * Th-D retains the link and product with cooling disabled (§13.5.3.1).
 */
function independentCoolerPairing(graph: InstallationGraphStage, dh: ResidentialDhValue, physical: ResidentialThCValue):
  Pick<ResidentialCepValue, 'pairedIndependentAirConditioner'> {
  const cooler = graph.components.find(({ component }) => component === graph.peers.COOLING);
  if (cooler === undefined || cooler.component.kind !== 'INDEPENDENT_AIR_TO_AIR_COOLER') return {};
  const component = cooler.component, path = cooler.path;
  const executed = 'executedCooledGroup' in physical ? physical.executedCooledGroup : undefined;
  const link = dh.coolingContext.actual.installation;
  requireInput(executed !== undefined && sameDeclaration(executed.generator, component.generator) && link?.kind === 'INDEPENDENT_COOLING_ONLY' &&
    'generator' in link && sameDeclaration(link, { ...component.coolingLink, generator: component.generator }), 'CEP_INPUT_MISMATCH', [path],
  'Both modes must echo the complete same independent cooler.');
  // The kind check above selects the declared cooling-only link of the installed-cooling union.
  return { pairedIndependentAirConditioner: { thc: globalThis.structuredClone(executed),
    dhCooling: globalThis.structuredClone(link as DhInstalledDeclaredCoolingOnlyService),
    thDRole: 'DECLARATION_ONLY_AC_DISABLED' } };
}

/** REQ-078. Match the fan installed in Th-D to the declaration and the fan run by Th-C. */
function ceilingFanPairing(graph: InstallationGraphStage, dh: ResidentialDhValue, physical: ResidentialThCValue):
  Pick<ResidentialCepValue, 'pairedCeilingFan'> {
  const fan = graph.components.find(({ component }) => component === graph.peers.CEILING_FANS);
  if (fan === undefined || !isCeilingFanComponent(fan.component)) return {};
  const executed = 'executedCeilingFan' in physical ? physical.executedCeilingFan : undefined;
  requireInput(executed !== undefined && dh.installedCeilingFan !== undefined && sameDeclaration(dh.installedCeilingFan, fan.component.fan) &&
    sameDeclaration(executed.installation, fan.component.fan), 'CEP_INPUT_MISMATCH', [fan.path],
  'Paired residential Cep requires the same actual ceiling fan in Th-D and Th-C.');
  return { pairedCeilingFan: { dh: globalThis.structuredClone(dh.installedCeilingFan), thc: globalThis.structuredClone(executed) } };
}
/** REQ-087: the executed Th-C production and the conversion's self-consumption balance; export is reported, never credited. */
function photovoltaicPairing(conversion: CarrierCepConversion, physical: ResidentialThCValue): Pick<ResidentialCepValue, 'pairedPhotovoltaic'> {
  const executed = 'executedPhotovoltaic' in physical ? physical.executedPhotovoltaic : undefined;
  return executed === undefined || conversion.photovoltaic === undefined ? {}
    : { pairedPhotovoltaic: { thc: globalThis.structuredClone(executed), balance: conversion.photovoltaic } };
}

/** The echoes of a stored hot-water component, independent of the consumed carriers. */
function isStoredHotWaterEcho(echo: NonNullable<InstallationGraphStage['components'][number]['definition']['echo']>): boolean {
  return echo.cep === 'pairedDirectJouleTank' || echo.cep === 'pairedThermodynamicWaterHeater';
}

/**
 * REQ-073/082. Th-D and Th-C must use the declared tank or CET.
 * Only one hot-water component can supply this group.
 */
function storedHotWaterPairing(graph: InstallationGraphStage, dh: ResidentialDhValue, physical: ResidentialThCValue):
  Pick<ResidentialCepValue, 'pairedDirectJouleTank' | 'pairedThermodynamicWaterHeater'> {
  const hotWater = graph.components.find(({ component }) => component === graph.peers.DOMESTIC_HOT_WATER);
  if (hotWater === undefined) return {};
  const { component, path } = hotWater;
  if (component.kind === 'DIRECT_JOULE_TANK_HOT_WATER') return { pairedDirectJouleTank: directJouleTankPairing(component, path, dh, physical) };
  if (component.kind === 'THERMODYNAMIC_WATER_HEATER') {
    return { pairedThermodynamicWaterHeater: thermodynamicWaterHeaterPairing(component, path, dh, physical) };
  }
  return {};
}
function directJouleTankPairing(component: DirectJouleTankHotWaterComponent, path: string, dh: ResidentialDhValue,
  physical: ResidentialThCValue): NonNullable<ResidentialCepValue['pairedDirectJouleTank']> {
  const thc = 'executedDirectJouleTank' in physical ? physical.executedDirectJouleTank : undefined, installed = dh.installedDirectJouleTank;
  requireInput(thc !== undefined && installed !== undefined && installed.assemblyId === component.system.assemblyId &&
    sameDeclaration(thc.installation, component.system), 'CEP_INPUT_MISMATCH', [path],
  'Paired direct-Joule storage Cep requires the same actual tank, controller and generator in Th-D and Th-C.');
  return { dh: globalThis.structuredClone(installed), thc: globalThis.structuredClone(thc) };
}
function thermodynamicWaterHeaterPairing(component: ThermodynamicWaterHeaterComponent, path: string, dh: ResidentialDhValue,
  physical: ResidentialThCValue): NonNullable<ResidentialCepValue['pairedThermodynamicWaterHeater']> {
  const thc = 'executedThermodynamicWaterHeater' in physical ? physical.executedThermodynamicWaterHeater : undefined;
  const installed = dh.installedThermodynamicWaterHeater;
  requireInput(thc !== undefined && installed !== undefined && installed.assemblyId === component.system.assemblyId &&
    sameDeclaration(thc.installation, component.system), 'CEP_INPUT_MISMATCH', [path],
  'Paired thermodynamic water heater Cep requires the same actual CET, tank, controller and condenser correction in Th-D and Th-C.');
  return { dh: globalThis.structuredClone(installed), thc: globalThis.structuredClone(thc) };
}

/**
 * Match both results to the electric heating component (REQ-070, REQ-083/084,
 * REQ-090, REQ-097, REQ-098). Check separate hot-water storage independently.
 */
function electricPairing(graph: InstallationGraphStage, dh: ResidentialDhValue, physical: ResidentialThCValue):
  Pick<ResidentialCepValue, 'pairedSharedSystem' | 'pairedAirToAirHeatPump' | 'pairedReversibleAirToAirHeatPump' | 'pairedJouleHeating' |
    'pairedHeatingOnlyAirWater'> {
  const paired = graph.components.filter(({ definition }) => definition.echo !== undefined && !isStoredHotWaterEcho(definition.echo));
  if (paired.length === 0) return {};
  requireInput(paired.length === 1, 'CEP_INPUT_MISMATCH', paired.map(({ path }) => path),
    'The electric Cep shape pairs the heating echo of one component.');
  const { component, path } = paired[0];
  if (component.kind === 'AIR_TO_AIR_HEAT_PUMP') return { pairedAirToAirHeatPump: airToAirPairing(component, path, dh, physical) };
  if (component.kind === 'REVERSIBLE_AIR_TO_AIR_HEAT_PUMP') {
    return { pairedReversibleAirToAirHeatPump: reversibleAirToAirPairing(component, path, dh, physical) };
  }
  if (component.kind === 'PAIRED_JOULE_TOWEL_HEATING') return { pairedJouleHeating: pairedJouleTowelPairing(component, path, dh, physical) };
  if (isOwnHeatPump(component)) {
    return { pairedHeatingOnlyAirWater: heatingOnlyAirWaterPairing(component, path, dh, physical) };
  }
  const thc = 'executedSharedSystem' in physical ? physical.executedSharedSystem : undefined;
  requireInput(thc !== undefined && dh.installedSharedSystem !== undefined, 'CEP_INPUT_MISMATCH',
    [path], 'Shared heat-pump Cep requires the component\'s executed echo in both modes.');
  // REQ-070. Both modes must identify the declared shared machine.
  if (component.kind !== 'SHARED_AIR_WATER_HEAT_PUMP') throw new Error('Only the shared heat pump owns the pairedSharedSystem echo.');
  const system = component.system, installed = dh.installedSharedSystem;
  requireInput(installed.kind === system.kind && installed.assemblyId === system.storage.assemblyId &&
    installed.generationId === system.storage.generationId &&
    sameDeclaration(thc.heatPump, system.heatPump) && sameDeclaration(thc.heatingBackup, system.heatingBackup) &&
    sameDeclaration(thc.boilerBackup, system.boilerBackup) &&
    sameDeclaration(thc.storage, system.storage) && sameDeclaration(thc.secondary, system.secondary) &&
    sameDeclaration(thc.ecsEmitter, system.emitter) && sameDeclaration(thc.heatingEmitter, component.emitter) &&
    sameDeclaration(thc.hydraulic, component.hydraulic) && sameDeclaration(thc.generationControl, component.generationControl),
  'CEP_INPUT_MISMATCH', [path],
  'Executed Th-D and Th-C shared installation must corroborate the declared heat pump.');
  return { pairedSharedSystem: { dh: globalThis.structuredClone(dh.installedSharedSystem),
    thc: globalThis.structuredClone(thc) } };
}

/** REQ-097. Match the ordinary and towel heaters and the named emitter across modes. */
function pairedJouleTowelPairing(component: PairedJouleTowelHeatingComponent, path: string, dh: ResidentialDhValue,
  physical: ResidentialThCValue): NonNullable<ResidentialCepValue['pairedJouleHeating']> {
  const thc = 'executedPairedJouleHeating' in physical ? physical.executedPairedJouleHeating : undefined, installed = dh.installedPairedJouleHeating;
  requireInput(thc !== undefined && installed !== undefined && sameDeclaration(thc.emitter, installed.emitter) &&
    sameDeclaration(thc.ordinary, installed.ordinary) && sameDeclaration(thc.towel, installed.towel) &&
    sameDeclaration(thc.emitter, component.emitter) && sameDeclaration(thc.ordinary, component.generators.ordinary) &&
    sameDeclaration(thc.towel, component.generators.towel), 'CEP_INPUT_MISMATCH', [path],
  'Cep requires identical actual ordinary/towel generators and complete room/control/provenance declarations in both modes.');
  return { thc: globalThis.structuredClone(thc), dh: globalThis.structuredClone(installed) };
}

/** REQ-098/093. Match the pump, emitter, circuit, control, source and backup across modes. */
function heatingOnlyAirWaterPairing(component: HeatingOnlyAirWaterHeatPumpComponent | ReversibleAirWaterHeatPumpComponent, path: string, dh: ResidentialDhValue,
  physical: ResidentialThCValue): NonNullable<ResidentialCepValue['pairedHeatingOnlyAirWater']> {
  const thc = 'executedHeatingOnlyAirWater' in physical ? physical.executedHeatingOnlyAirWater : undefined, installed = dh.installedHeatingOnlyAirWater;
  requireInput(thc !== undefined && installed !== undefined && sameDeclaration(installed.installation, component.installation) &&
    sameDeclaration(thc.installation, component.installation) && sameDeclaration(installed.heatingBackup, thc.heatingBackup) &&
    sameDeclaration(thc.heatingBackup, 'heatingBackup' in component ? component.heatingBackup : undefined), 'CEP_INPUT_MISMATCH', [path],
  'Heating-only Cep requires the exact full actual product/floor/circuit/control/source declaration in both modes.');
  return { thc: globalThis.structuredClone(thc), dh: globalThis.structuredClone(installed) };
}

/** REQ-083/084. Check the pump and indoor units in both modes. */
function airToAirPairing(component: AirToAirHeatPumpComponent, path: string, dh: ResidentialDhValue, physical: ResidentialThCValue):
  NonNullable<ResidentialCepValue['pairedAirToAirHeatPump']> {
  const thc = 'executedAirToAirHeatPump' in physical ? physical.executedAirToAirHeatPump : undefined, installed = dh.installedAirToAirHeatPump;
  requireInput(thc !== undefined && installed !== undefined && sameDeclaration(thc.installation, installed.installation) &&
    sameDeclaration(thc.emitter, installed.emitter) && sameDeclaration(thc.installation, component.generator) &&
    sameDeclaration(thc.emitter, component.emitter), 'CEP_INPUT_MISMATCH', [path],
  'Paired air/air heat pump Cep requires the same installed heat pump and air emitter in Th-D and Th-C.');
  return { dh: globalThis.structuredClone(installed), thc: globalThis.structuredClone(thc) };
}
/**
 * REQ-090. Th-D retains the reversible pump, its indoor units and its cooling link.
 * Th-C runs the same pump as the cooled group's generator.
 */
function reversibleAirToAirPairing(component: ReversibleAirToAirHeatPumpComponent, path: string, dh: ResidentialDhValue,
  physical: ResidentialThCValue): NonNullable<ResidentialCepValue['pairedReversibleAirToAirHeatPump']> {
  const executed = 'executedCooledGroup' in physical ? physical.executedCooledGroup : undefined, installed = dh.installedAirToAirHeatPump;
  const link = dh.coolingContext.actual.installation;
  requireInput(executed !== undefined && installed !== undefined && sameDeclaration(installed.installation, executed.generator) &&
    sameDeclaration(executed.generator, component.generator) && sameDeclaration(installed.emitter, component.emitter) &&
    link?.kind === 'REVERSIBLE_AIR_TO_AIR_HP_COOLING' && sameDeclaration(link, component.coolingLink), 'CEP_INPUT_MISMATCH', [path],
  'Paired reversible air/air Cep requires the same installed machine in Th-D and both Th-C slots, the same air emitter and its own Th-D cooling link.');
  // The kind check above selects the air/air link of the installed-cooling union.
  return { thc: globalThis.structuredClone(executed), dh: globalThis.structuredClone(installed),
    dhCooling: globalThis.structuredClone(link as DhInstalledReversibleAirToAirHpCooling) };
}

/** Carrier conversion's primary/final values are exposed directly, without a family projection. */
function carrierPair(common: Omit<ResidentialCepValue, 'indicator' | 'total' | 'byCarrier' | 'calculationBasis'>,
  conversion: CarrierCepConversion): { total: ResidentialCepValue; nonrenewable: ResidentialCepValue } {
  const value = (indicator: 'CEP' | 'CEP_NR', energy: CarrierCepConversion['primary']['cep' | 'cepNr']): ResidentialCepValue =>
    ({ ...common, indicator, total: energy.total, byCarrier: energy.byCarrier, calculationBasis: 'CONDITIONAL_CARRIER_MI_CEP' });
  return { total: value('CEP', conversion.primary.cep), nonrenewable: value('CEP_NR', conversion.primary.cepNr) };
}

/**
 * Cep reports declaration failures before annual failures, with Th-D first within
 * each group. Errors raised after enterYear count as annual failures even when
 * the engine detects a bad declaration.
 */
type FailedOutcome = Exclude<ResidentialOutcome<unknown>, { status: 'computed' }>;
function cepDependencyFailure(dependencies: readonly { outcome: ResidentialOutcome<unknown> | undefined; yearReached: boolean }[]):
  FailedOutcome | undefined {
  const failed = dependencies.flatMap(({ outcome: dependency, yearReached }) =>
    dependency === undefined || dependency.status === 'computed' ? [] : [{ failure: dependency, yearReached }]);
  return (failed.find(({ yearReached }) => !yearReached) ?? failed[0])?.failure;
}

interface PreparedDh {
  graph: InstallationGraphStage;
  declarations: CompiledDh;
  equipment: ResidentialEquipment;
  building: Building;
}
interface PreparedThC {
  thc: CompiledThC;
  equipment: ResidentialEquipment;
  building: Building;
}
export interface EvaluationPlan {
  getBuilding: () => Building;
  /** The house, or the mean flat of a building of flats (AMB-180). */
  getHome: () => Building;
  stages: ComposedStages;
  bbio: ReturnType<typeof stage<ReturnType<typeof prepareResidentialBbio>>>;
  dh: ReturnType<typeof stage<PreparedDh>>;
  thc: ReturnType<typeof stage<PreparedThC>>;
}

/** `homesOfBoth`: the homes of two zones that share a boiler (AMB-220) or solar panels (AMB-224). `flatsOfZone`: those of all groups of the zone (AMB-233). */
export function prepareEvaluation(request: ResidentialComposedEvaluationRequest, homesOfBoth?: HomesOfBothZones, flatsOfZone?: FlatsOfZone): EvaluationPlan {
  const buildingStage = stage(() => {
    requirePlainInstallationData(request.building, 'building');
    requireBuildingSite(request.building?.location);
    // Shared-zone Th-B can contain several actual groups. No single-group
    // installation may be accidentally applied only to the first of them.
    const shared = request.building?.zones?.[0]?.groups?.length > 1 ? request.bbio?.sharedZoneBbio : undefined;
    return authorResidentialBuilding(request.building, shared);
  });
  const getBuilding = () => required(buildingStage);
  // Several houses in one declaration are still refused by the engines. A row is declared as its mean house (AMB-177).
  const homeStage = stage(() => {
    const building = getBuilding(), { usage, dwellingInfo, groups } = building.zones[0];
    return usage === UsageType.COLLECTIVE_HOUSING && groups.length === 1 && dwellingInfo?.numberOfDwellings !== 1
      ? authorResidentialBuilding(meanHome(request.building)) : building;
  });
  const getHome = () => required(homeStage);
  const stages = composeStages(request, getHome);
  const bbio = stage(() => prepareResidentialBbio(request, getBuilding));
  const dh = stage(() => {
    const graph = required(stages.graph);
    // The house section is refused at its own path before the equipment labels it would have executed.
    const declarations = required(stages.dh);
    const equipment = requireExecutedEquipment(request, graph);
    requireFixedSfDuration(declarations.system, `${graph.ventilationPath}.system`);
    requireRegulatoryScreening(declarations.windExposure, 'installation.house.dh.windExposure');
    const building = getHome();
    requireAllAroundSpaces(building);
    requireComposedHome(building, getBuilding(), graph, homesOfBoth);
    requireModeProtectionSupport(building, 'Th-D');
    if (declarations.comfortProfile !== undefined) {
      const profilePath = 'installation.house.dh.comfortProfile';
      const issue = unsupportedComparisonSurface(building, declarations.comfortProfile);
      if (issue !== undefined) throw new ConsumerInputError({ code: 'UNSUPPORTED_RESIDENTIAL_SCOPE',
        inputPaths: [profilePath, 'building.envelope'], message: issue });
      if (takesAirOfUnit(declarations.comfortProfile)) {
        requireInput(equipment.ventilation === 'FIXED_SINGLE_FLOW' || equipment.ventilation === 'FIXED_DOUBLE_FLOW',
          'UNSUPPORTED_RESIDENTIAL_SCOPE', [profilePath, graph.ventilationPath],
          'A profile with vent-air requires fixed single-flow extraction or double flow.');
      }
    }
    return { graph, declarations, equipment, building };
  });
  const thc = stage(() => {
    const graph = required(stages.graph);
    // The reversible triple-service pump supports Bbio and DH only.
    if (graph.thcState === 'NONE') throw new ConsumerInputError(finalEnergyEquipmentUnsupported());
    const thc = required(stages.thc);
    const equipment = requireExecutedEquipment(request, graph);
    requireFixedSfDuration(thc.system, `${graph.ventilationPath}.system`);
    // REQ-086/087. Report unsupported storage at its declared path before the engine runs.
    requireSupportedLocalElectricity(thc.installedUses, 'installation.house.thc.installedUses');
    requireRegulatoryScreening(thc.windExposure, 'installation.house.thc.windExposure');
    requireTable96Applicability(thc.heatingProgramming, false, 'installation.house.thc.heatingProgramming');
    requireSiteBaseTemperatureOperand(thc.heatingProgramming?.exteriorBaseTemperature, request.building.location, thc.siteAltitude,
      'installation.house.thc.heatingProgramming.exteriorBaseTemperature', 'installation.house.thc.siteAltitude');
    const building = getHome();
    requireAllAroundSpaces(building);
    requireComposedHome(building, getBuilding(), graph, homesOfBoth);
    requireLiftsOfBuilding(getBuilding(), thc.installedUses, flatsOfZone);
    requireModeProtectionSupport(building, 'Th-C');
    return { thc, equipment, building };
  });
  return { getBuilding, getHome, stages, bbio, dh, thc };
}

type DhYearResult = ReturnType<typeof simulateResidentialDhInstallation>;
type ThCYearResult = ReturnType<typeof simulateResidentialThC>;
/** Runs the year of a group beside those of the others, and gives its result when all have ended. */
export type YearTogether<Result> = (member: Omit<GroupInZone<Result>, 'groupId' | 'homes'>) => Promise<Result>;
/** One group among the others of its zone, or one zone among those on a plant: the years of all of them run together, hour by hour. */
export interface GroupOfZone {
  /** Adults per m² of the whole zone (Eqs. 32 to 36), when it has more groups than this one. */
  readonly adultsPerM2?: number;
  /** The flats of the whole zone, which its lifts serve. */
  readonly flats?: FlatsOfZone;
  readonly dh: YearTogether<DhYearResult>;
  readonly thc: YearTogether<ThCYearResult>;
  /** The DH of a group of offices (AMB-481). */
  readonly officeDh: YearTogether<OfficeDhYear>;
  /** The energy of a group of offices or teaching (AMB-490). */
  readonly officeThc: YearTogether<OfficeEnergyYear>;
  /** What that group shares with the others: heaters, tanks, lifts and panels (AMB-492). */
  readonly office?: AmongGroups;
  /** Its indoor units share a generation with those of another group (AMB-271): the homes of this one. */
  readonly airMachines?: { readonly homes: number };
}

export interface Observations {
  diagnostics: SimulationDiagnostics;
  bbio: Pick<SimulationConfig, 'onHour' | 'observeBays' | 'ledger'>;
  dh?: ComfortRecording;
  thc?: EnergyTrace;
  /** There when the zone has other groups, whose years run beside this one. */
  groupOfZone?: GroupOfZone;
  /** Bbio and DH, each as soon as its year is complete and while the next one is still to come. */
  onOutcome?: (which: 'bbio' | 'dh', result: ReturnType<typeof residentialEvaluationDraft>) => void;
}

type WeatherOf<K extends 'dh' | 'thc'> = NonNullable<ResidentialEvaluationWeather[K]>;

/** What the year of the DH begins with. */
function dhYearInput(plan: EvaluationPlan, weatherOfYear: () => WeatherOf<'dh'>) {
  const { declarations, building } = required(plan.dh), year = weatherOfYear();
  requireInput('coldWaterTemperatureSource' in year && year.coldWaterTemperatureSource === 'EXPLICIT_HOURLY',
    'WEATHER_MISMATCH', ['weather.dh.coldWaterTemperatureSource'], 'DH requires explicit hourly cold-water temperatures.');
  // Engine-boundary cast: the compiled declarations are the placed component and house declarations.
  return { year, input: { ...globalThis.structuredClone(declarations), building, weather: year } as ResidentialDhInstallationInput };
}

/** What the year of the energy begins with. */
function thcYearInput(plan: EvaluationPlan, { permitDepositDate }: ResidentialComposedEvaluationRequest, weatherOfYear: () => WeatherOf<'thc'>): ResidentialThCAnnualInput {
  const { thc, building } = required(plan.thc), year = weatherOfYear();
  requireInput(year.coldWaterTemperatureSource === 'EXPLICIT_HOURLY', 'WEATHER_MISMATCH', ['weather.thc'],
    'Th-C ECS requires genuine hourly Teau provenance, not a Bbio weather cast.');
  const edition: OfPermit = thc.installedUses.lifts === undefined ? {} : { edition: annexEditionOf(permitDepositDate) };
  return { ...globalThis.structuredClone(thc), building, weather: year, ...edition } as ResidentialThCAnnualInput;
}

/** What a Cep needs besides the two years. REQ-072/079: the later envelope route reads the heating component's own emitter, named at its component path. */
function admitComposedCep(request: ResidentialComposedEvaluationRequest, { stages, getBuilding, getHome }: EvaluationPlan) {
  const graph = required(stages.graph), admission = admitResidentialCep(request, getBuilding(), graph.groupCooled, composedHeatingFloor(graph));
  requireSameHouseModes(required(stages.dh), required(stages.thc));
  const referenceSurface = residentialCepReferenceSurface(getHome());
  cepDenominator(referenceSurface);
  return { admission, referenceSurface };
}

/**
 * The start of a year, for the fast calculation (docs/fast.md): everything that the library checks before a year and in its first hour.
 * @throws what `evaluateComposedResidential` would report in place of a result.
 */
export function startResidentialYear(indicator: 'dh' | 'cep', request: ResidentialComposedEvaluationRequest, weather: ResidentialEvaluationWeather, plan: EvaluationPlan,
  { adultsPerM2, flats, panels, aroundSpaces }: Pick<GroupOfZone, 'adultsPerM2' | 'flats'> & Pick<NonNullable<Observations['thc']>, 'panels'> & { readonly aroundSpaces?: readonly string[] } = {}): void {
  if (indicator === 'cep') {
    const issue = assessResidentialPlanarBridgeInputs(request);
    if (issue !== undefined) throw new ConsumerInputError(issue);
    admitComposedCep(request, plan);
    firstHourAlone(residentialThCYear(thcYearInput(plan, request, () => preparedWeather(request, weather, 'thc')), { retainHourly: false, adultsOfZonePerM2: adultsPerM2, flatsOfZone: flats, ...(panels && { panels }) }), aroundSpaces);
  }
  firstHourAlone(groupDhYear(dhYearInput(plan, () => preparedWeather(request, weather, 'dh')).input, { retainHourly: false }, adultsPerM2), aroundSpaces);
}

export async function evaluateComposedResidential(request: ResidentialComposedEvaluationRequest, weather: ResidentialEvaluationWeather,
  engine: ResidentialEngineIdentity, plan: EvaluationPlan = prepareEvaluation(request),
  observations: Observations = { diagnostics: new SimulationDiagnostics(), bbio: {} }): Promise<ResidentialEvaluationResult> {
  const needsCep = request.requestedIndicators.includes('CEP') || request.requestedIndicators.includes('CEP_NR');
  const { stages, getBuilding, getHome } = plan;
  const { diagnostics } = observations;
  // Cep-only invalid metadata must not launch its dependency years; independently requested physics still runs.
  const planarInputIssue = needsCep ? assessResidentialPlanarBridgeInputs(request) : undefined;
  const needsCepDependencies = needsCep && planarInputIssue === undefined;
  const result = residentialEvaluationDraft(request, engine);
  // Only in the report: the results do not read it.
  result.assumptions.push(...woodBoilerStatements(request.installation?.components ?? []));
  // The ceilings need no year: each result can be judged as soon as it is there.
  await evaluateResidentialLimits(request, result.limits, () => {
    const building = getBuilding();
    requireInput(building.zones[0].groups.length === 1, 'UNSUPPORTED_RESIDENTIAL_SCOPE', ['building.zones[0].groups'],
      'House-level limits require a single real residential group.');
    return building;
  });
  if (request.requestedIndicators.includes('BBIO')) {
    result.bbio = await diagnostics.run(() =>
      evaluateResidentialBbio(() => required(plan.bbio), weather, observations.bbio));
    observations.onOutcome?.('bbio', result);
  }

  // Each dependency enters its year only through `enterYear`, which marks the mode and prepares the year in one step, so no
  // check can run between the mark and the year. Cep uses the mark to report a declaration refusal of either mode before a
  // year failure of the other (see `cepDependencyFailure`).
  const yearReached = { dh: false, thc: false };
  const enterYear = <T>(mode: keyof typeof yearReached, prepare: () => T): T => { yearReached[mode] = true; return prepare(); };
  let dhOutcome: ResidentialOutcome<ResidentialDhValue> | undefined;
  if (request.requestedIndicators.includes('DH') || needsCepDependencies) dhOutcome = await outcome<ResidentialDhValue>(async () => {
    const { graph, equipment } = required(plan.dh);
    const { input, year } = dhYearInput(plan, () => enterYear('dh', () => preparedWeather(request, weather, 'dh')));
    const { groupOfZone, dh: recording } = observations;
    const value = groupOfZone === undefined ? diagnostics.run(() => simulateResidentialDhInstallation(input, recording))
      : await groupOfZone.dh({ year: groupDhYear(input, recording, groupOfZone.adultsPerM2), endAir: ({ finalState }) => finalState.air, within: body => diagnostics.run(body) });
    const parts = residentialDhValueParts(value, equipment, year);
    // REQ-078. Include the fan declaration used for DH.
    const fan = graph.peers.CEILING_FANS;
    return { ...parts.provenance, ...echoes(graph, 'dh', value), ...parts.core,
      ...(fan === undefined || !isCeilingFanComponent(fan) ? {} : { installedCeilingFan: globalThis.structuredClone(fan.fan) }),
      ...parts.tail } as ResidentialDhValue;
  });
  if (request.requestedIndicators.includes('DH')) {
    result.dh = dhOutcome;
    observations.onOutcome?.('dh', result);
  }

  let physicalOutcome: ResidentialOutcome<ResidentialThCValue> | undefined;
  if (request.requestedIndicators.includes('FINAL_ENERGY') || needsCepDependencies) physicalOutcome = await outcome<ResidentialThCValue>(async () => {
    const { equipment } = required(plan.thc);
    const input = thcYearInput(plan, request, () => enterYear('thc', () => preparedWeather(request, weather, 'thc'))), { groupOfZone } = observations;
    const value = groupOfZone === undefined ? diagnostics.run(() => simulateResidentialThC(input, observations.thc))
      : await groupOfZone.thc({ year: residentialThCYear(input, { retainHourly: false, ...observations.thc, adultsOfZonePerM2: groupOfZone.adultsPerM2, flatsOfZone: groupOfZone.flats, ...(groupOfZone.airMachines && { airMachines: groupOfZone.airMachines }) }) as GroupYear<ThCYearResult>,
        endAir: ({ finalCheckpoint }) => finalCheckpoint.state.thermal.air, within: body => diagnostics.run(body) });
    return { ...value, executedEquipment: globalThis.structuredClone(equipment),
      ...(input.comparisonProfile === undefined ? {} : { comparison: energyComparisonBasis(input.comparisonProfile) }) };
  });
  if (request.requestedIndicators.includes('FINAL_ENERGY')) result.finalEnergy = physicalOutcome;

  if (needsCep) {
    const dependencyFailure = cepDependencyFailure([{ outcome: dhOutcome, yearReached: yearReached.dh },
      { outcome: physicalOutcome, yearReached: yearReached.thc }]);
    if (planarInputIssue !== undefined) {
      const refusal: ResidentialOutcome<ResidentialCepValue> = { status: 'unsupported', reasons: [planarInputIssue] };
      if (request.requestedIndicators.includes('CEP')) result.cep = refusal;
      if (request.requestedIndicators.includes('CEP_NR')) result.cepNr = refusal;
    } else if (dependencyFailure !== undefined) {
      if (request.requestedIndicators.includes('CEP')) result.cep = dependencyFailure;
      if (request.requestedIndicators.includes('CEP_NR')) result.cepNr = dependencyFailure;
    } else {
      const pair = await outcome(() => {
        if (dhOutcome?.status !== 'computed' || physicalOutcome?.status !== 'computed') throw new Error('Cep dependencies were not evaluated.');
        const graph = required(stages.graph), building = getHome();
        const dh = dhOutcome.value, physical = physicalOutcome.value;
        const { admission, referenceSurface } = admitComposedCep(request, plan);
        requireSameResidentialCepGroup(building, dh, physical, graph.groupCooled,
          { dh: 'installation.house.dh', thc: 'installation.house.thc' });
        // Th-C production must match the installed photovoltaic component, including its absence.
        const production = graph.components.find(({ component }) => component === graph.peers.LOCAL_PRODUCTION);
        const { annualPhotovoltaic } = requireResidentialPhotovoltaicLedger(physical,
          [production?.path ?? 'installation.services', 'physical.annual.photovoltaic']);
        requireInput((physical.installedUses.localElectricityProduction === 'PHOTOVOLTAIC') === (production !== undefined), 'CEP_INPUT_MISMATCH',
          [production?.path ?? 'installation.services'], 'The executed Th-C local production is the bound photovoltaic component.');
        // Each component declares the posts it books per carrier and the engine ledger it books them under;
        // the executed year carries exactly that ledger, and no other ledger of that carrier.
        const fuelYear = <C extends FuelCarrier>(carrier: C) => {
          const posts = graph.fuelPosts[carrier];
          const ledgers = Object.entries(physical.annual).filter(([, value]) =>
            value !== null && typeof value === 'object' && 'carrier' in value && value.carrier === carrier);
          requireInput(ledgers.length === (posts === undefined ? 0 : 1), 'CEP_INPUT_MISMATCH',
            ledgers.map(([key]) => `physical.annual.${key}`).concat('installation.components'),
            `A ${carrier} ledger exists exactly when an installed component consumes ${carrier}.`);
          const annual = ledgers[0]?.[1] as ResidentialFuelAnnualEnergy<C> | undefined;
          return posts === undefined || annual === undefined ? undefined : { posts, annual };
        };
        const naturalGas = fuelYear('NATURAL_GAS'), wood = fuelYear('WOOD'), networkHeat = fuelYear('NETWORK_HEAT');
        const conversion = convertResidentialCarrierCep({ consumedCarriers: graph.consumedCarriers,
          annualElectricity: physical.annual.electricity,
          ...(naturalGas === undefined ? {} : { naturalGas }), ...(wood === undefined ? {} : { wood }),
          ...(networkHeat === undefined ? {} : { networkHeat: { ...networkHeat, renewableShare: renewableShareOf(graph) } }),
          groupCooled: graph.groupCooled, hydraulicDistribution: graph.hydraulicDistribution, lifts: physical.installedUses.lifts !== undefined, referenceSurface,
          rawGroupDh: dh.degreeHours, climateZone: building.location.climateZone, altitude: building.location.altitude,
          localElectricityProduction: annualPhotovoltaic === undefined ? { kind: 'NONE' } : { kind: 'PHOTOVOLTAIC', annual: annualPhotovoltaic } });
        return cepValues(conversion, residentialCepCommon(request, admission, conversion, dh, physical), graph, dh, physical);
      });
      if (request.requestedIndicators.includes('CEP')) result.cep = pair.status === 'computed'
        ? { status: 'computed', value: pair.value.total } : pair;
      if (request.requestedIndicators.includes('CEP_NR')) result.cepNr = pair.status === 'computed'
        ? { status: 'computed', value: pair.value.nonrenewable } : pair;
    }
  }

  const graph = stages.graph.value;
  const combination = graph === undefined ? undefined : residentialCombination(combinationSignature(graph.kinds, []));
  // Include only components used by Th-D. Photovoltaic production belongs to Th-C.
  const dhCombination = graph === undefined ? undefined : residentialCombination(combinationSignature(Object.fromEntries(
    Object.entries(graph.kinds).filter(([service]) => graph.components.some(({ component, definition }) =>
      component === graph.peers[service as keyof typeof graph.peers] && definition.placesDh))), []));
  const components: ComponentDependency[] = graph === undefined ? []
    : graph.components.map(({ path, definition }) => ({ path, dh: definition.placesDh }));
  return traceResidentialResult(result, request.assumptions,
    combination === undefined ? {} : { dh: dhCombination, finalEnergy: combination, cep: combination }, components);
}
