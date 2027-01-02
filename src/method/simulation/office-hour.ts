/** The parts of an hour that DH (Th-D) and the use of energy (Th-C) of offices and teaching share: where the gains go, the balance of air and the water of the people. */
import { type Building, type Window, type Zone } from '../core/building/types.js';
import type { ThermalGroup } from '../core/types.js';
import type { WeatherData } from '../core/climate/types.js';
import { hasSummer, useScenario } from '../core/internal-gains/use-scenarios.js';
import { deriveInternalGainRoutingGeometry, routeInternalRadiativeGains } from '../core/internal-gains/internal-gain-routing.js';
import { requireLamps } from '../core/lighting/office-lamps.js';
import type { DhRecoveredWaterHeat } from '../core/thermal-model/dh-domestic-hot-water.js';
import { buildGroupEnvelopeTransmission } from '../core/thermal-model/envelope-transmission-adapter.js';
import { HeatTransferCalculator } from '../core/thermal-model/heat-transfer.js';
import type { createBbioInternalAirState, createWeatherExternalAirState } from '../core/ventilation/air-state.js';
import { CVENT_LOCAL_WIND_CORRECTION } from '../core/solar/gpm-constants.js';
import { isSupportedShutter, isSupportedVenetian } from '../core/solar/shutter-support.js';
import { requireBayOpeningFraction } from '../core/ventilation/bay-opening-fraction.js';
import { prepareInfiltrationGeometry, type InfiltrationScreeningDeclaration } from '../core/ventilation/infiltration-calculator.js';
import type { ExteriorAirInlets } from '../core/ventilation/exterior-inlet.js';
import type { OfficeAirInlets, OfficeVentilation, OfficeVentilationResult } from '../core/ventilation/office-ventilation.js';
import { VENTILATION_CONSTANTS } from '../core/ventilation/types.js';
import { metersPerSecond, watts, wattsPerKelvin, type Length, type WattsPerKelvin } from '../utils/units.js';
import { calculateEq361SurfaceLossFactor } from './annual-simulation.js';
import type { ModuleIntegrator, SolarGainResult } from './module-integrator.js';
import type { AirBalanceRequest, AirOfHour } from './shared-zone-dh.js';

const isCalculated = (zone: Zone | undefined) => zone?.isHeated === true && hasSummer(zone.usage);

/** Refuses a building that these years cannot take. `optics` is the calculation whose light and heat through slats are needed. */
export function requireOffice(building: Building, name: 'DH' | 'Cep' = 'DH'): ThermalGroup {
  const zone = building.zones[0], group = zone?.groups[0], optics = name === 'DH' ? 'manualVenetianOpticsThD' : 'manualVenetianOpticsThC';
  if (building.zones.length !== 1 || zone.groups.length !== 1 || !isCalculated(zone)) {
    throw new Error(`The ${name} needs one heated zone of offices or teaching with one group.`);
  }
  if (building.solarizedBuffers?.length) throw new Error(`The ${name} of offices does not support a glazed buffer space yet.`);
  for (const bay of building.envelope.windows) {
    if ((bay.hasSecondPM === true && bay.pmType === undefined) || (bay.pmType !== undefined && !(bay.pmType === 'store_venitien' ? isSupportedVenetian(bay, building, optics) : isSupportedShutter(bay)))) {
      throw new Error(`The ${name} of offices needs window '${bay.id}' with a complete control of its shutter or blind, and no second protection without a first.`);
    }
  }
  for (const local of group.roomLighting?.locals ?? []) requireLamps(local, zone.usage, `Group '${group.id}'`);
  return group;
}

/** The building without cooling. ZoneImpl and BuildingImpl have getters, which a spread leaves out. */
export function withoutCooling(actual: Building): Building {
  const declared = actual.zones[0];
  return { ...actual, heatedFloorArea: actual.heatedFloorArea, usefulFloorArea: actual.usefulFloorArea,
    zones: [{ ...declared, area: declared.area, volume: declared.volume, isCooled: false }] };
}

/** The windows that open (§5.13.3.1). */
export function openingWindows(windows: readonly Window[], groupId: string) {
  const open = windows.filter(bay => bay.type !== 'door' && requireBayOpeningFraction(bay.aouvMaxFraction, `Window '${bay.id}'`) > 0);
  if (open.length === 0) return 'NONE';
  return { kind: open.some(bay => bay.pmType !== undefined) ? 'MANUAL_WITH_PM1' as const : 'MANUAL_UNPROTECTED' as const, groupId, bayIds: open.map(bay => bay.id), hygienicWindowAeration: 'NONE' as const };
}

/** Eqs. 829 and 38: water from people and appliances, kg/s. */
export function moistureOf({ usage }: Pick<Zone, 'usage'>, group: ThermalGroup, dayOfYear: number, hourOfDay: number): number {
  const { occupantMoistureKgPerHPerM2, equipmentMoistureKgPerHPerM2 } = useScenario(usage).gains(dayOfYear, hourOfDay);
  return (occupantMoistureKgPerHPerM2 + equipmentMoistureKgPerHPerM2) * group.area / 3600;
}

export interface OfficeAirHour {
  readonly hour: number;
  readonly climate: WeatherData;
  readonly externalAir: ReturnType<typeof createWeatherExternalAirState>;
  readonly previousAir: ReturnType<typeof createBbioInternalAirState>;
  readonly ventilation: OfficeVentilationResult;
  readonly throughWindowsKgPerS: number;
}

/** ✅ §5.6.3.2.2, p. 149: the inlets are at the heights of the zone, a quarter and three quarters of it when air moves between its storeys. */
function airInletsOf(zone: Zone, groupId: string, declared: OfficeAirInlets | undefined): 'none' | ExteriorAirInlets {
  if (declared === undefined) return 'none';
  const zoneHeight = zone.infiltrationGeometry === undefined ? zone.groups[0]!.height : zone.infiltrationGeometry.hZone;
  if (zoneHeight === undefined) throw new Error('Air inlets need the height of the zone.');
  return { ...declared, usage: 'WITHOUT_HOMES', groupId, zoneHeight };
}

/** What stays the same all year: the walls, the leaks and the ways of the heat. `roofAtTheTop`: our hypothesis ROOF_LEAK_AT_ZONE_HEIGHT (AMB-679). */
export function prepareOfficeRooms(building: Building, inertia: { readonly Hgis: WattsPerKelvin; readonly Hgmqs: WattsPerKelvin },
  equipment: { readonly windExposure: InfiltrationScreeningDeclaration; readonly floorAboveGround: Length; readonly ventilation: Pick<OfficeVentilation, 'airInlets'> },
  roofAtTheTop: boolean) {
  const zone = building.zones[0], groupId = zone.groups[0].id, 
    geometry = prepareInfiltrationGeometry(building, equipment.windExposure, undefined, undefined, undefined, roofAtTheTop ? 'OWN_HYPOTHESIS:ROOF_LEAK_AT_ZONE_HEIGHT' : undefined).get(groupId)!;
  const transmission = HeatTransferCalculator.calculateExternalHeatTransfer(buildGroupEnvelopeTransmission(building.envelope, groupId, new Set([groupId]), building.id));
  const massSource = HeatTransferCalculator.calculateExteriorMassSource(wattsPerKelvin(transmission.HTH_k + transmission.HTH_pt), inertia.Hgmqs);

  const airInlets = airInletsOf(zone, groupId, equipment.ventilation.airInlets);

  /** Sun, people, appliances, lamps and hot water, sent to the air, the surfaces and the mass (§5.21.3.10). Eq. 361 gives the loss through the glazing. */
  const routeGains = (iteration: number, integrator: ModuleIntegrator, solar: SolarGainResult, water: DhRecoveredWaterHeat) => {
    const internal = integrator.calculateInternalGains(iteration), own = internal.byGroup.get(groupId)!;
    const Hges = integrator.getHgesOverrideForGroup(groupId) ?? transmission.HTH_b, context = `Office group '${groupId}', hour ${iteration + 1}`;
    const routing = { groupAreaRatio: 1, ...deriveInternalGainRoutingGeometry(solar.glazingArea, inertia.Hgis, inertia.Hgmqs, context),
      eq361SurfaceLossFactor: calculateEq361SurfaceLossFactor(solar.glazingArea, Hges, context), context };
    const routed = routeInternalRadiativeGains({ ...routing, radiativeZonePower: own.radiative });
    // The heat of hot water can be negative (Eq. 1732), so it is sent with the shares of 1 W.
    const perWatt = routeInternalRadiativeGains({ ...routing, radiativeZonePower: watts(1) });
    return { internal: own, Hges, lampsW: internal.lightingByGroup.get(groupId)!, appliancesW: internal.equipmentByGroup.get(groupId)!,
      airW: solar.direct + own.convective + water.convective,
      surfaceW: watts(solar.diffuseShortwave + routed.surfaceRadiativePower + water.radiative * perWatt.surfaceRadiativePower),
      massW: watts(solar.diffuseLongwave + routed.massRadiativePower + water.radiative * perWatt.massRadiativePower) };
  };

  /** What the balance of the air of the zone needs from these rooms (§§5.6 and 6.7). */
  const requestAir = ({ hour, climate, externalAir, previousAir, ventilation }: OfficeAirHour): AirBalanceRequest => ({ zone: { solvePurpose: 'INSTALLED_C_D', zoneId: zone.id, hour, hall: 'fictitious', airInlets,
    siteAltitude: building.location.altitude, floorAboveGround: equipment.floorAboveGround, externalAir, windSpeed: metersPerSecond(CVENT_LOCAL_WIND_CORRECTION * climate.windSpeed),
    groups: [{ geometry, previous: { groupId, endHour: hour - 1, air: previousAir }, mechanical: ventilation.mechanical }] } });

  /** The air that enters after that balance, also from the other groups of the zone, and the heat that it carries. */
  const enteringAir = ({ climate, externalAir, ventilation, throughWindowsKgPerS }: OfficeAirHour, { pressure, fromGroups = [] }: AirOfHour) => {
    const flow = pressure.groups[0];
    // Eq. 256: air that people let in for freshness and against heat is the larger of the two, not their sum.
    const throughWindows = Math.max(throughWindowsKgPerS, ventilation.airingKgPerS);
    const inlets = [
      ...(ventilation.mechanical.kind === 'explicit' ? [{ id: 'supply', massFlowKgPerS: flow.supplyMassFlow, air: ventilation.mechanical.supplyAir }] : []),
      ...flow.components.filter(part => part.massFlow > 0).map(part => ({ id: part.id, massFlowKgPerS: part.massFlow, air: externalAir })),
      ...flow.passiveInlets.filter(part => part.massFlow > 0).map(part => ({ id: `inlet-${part.id}`, massFlowKgPerS: part.massFlow, air: externalAir })),
      ...(throughWindows > 0 ? [{ id: 'windows', massFlowKgPerS: throughWindows, air: externalAir }] : []), ...fromGroups];
    let heatCapacityFlow = 0, enteringAirCorrectionW = 0;
    for (const inlet of inlets) {
      const capacity = inlet.massFlowKgPerS * (VENTILATION_CONSTANTS.AIR_SPECIFIC_HEAT + VENTILATION_CONSTANTS.WATER_VAPOR_SPECIFIC_HEAT * inlet.air.humidityRatio);
      heatCapacityFlow += capacity;
      enteringAirCorrectionW += capacity * (inlet.air.temperature - climate.temperature);
    }
    return { flow, heatCapacityFlow, enteringAirCorrectionW, residualKgPerS: pressure.massBalanceResidual,
      moist: inlets.map(inlet => ({ id: inlet.id, massFlowKgPerS: inlet.massFlowKgPerS, humidityKgPerKg: inlet.air.humidityRatio })) };
  };
  return { massSource, routeGains, requestAir, enteringAir };
}
