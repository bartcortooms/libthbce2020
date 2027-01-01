/**
 * Several equal homes as their mean home, for Th-D and Th-C.
 *
 * Both calculate one home with its own equipment. When every home has the same equipment, the building is
 * calculated as its mean home: every area, volume, length and flow divided by the number of homes. The balances
 * of heat, air and water are proportional to these quantities, and temperatures, wind, sun and controls do not
 * depend on them. So the mean home has the DH and the consumption per m² of the building (AMB-177 for rows of
 * houses, AMB-180 for flats). Bbio needs no such step: it takes the number of homes itself.
 */
import { requireInput } from '../composition/consumer-input.js';
import { homeUsage } from '../core/building/one-home.js';
import { UsageType } from '../core/building/types.js';
import type { ComponentKind } from '../composition/components.js';
import type { BuildingPhotovoltaicComponent, CeilingFanEnsembleComponent } from '../composition/installation-graph.js';
import type { SolarizedBufferBesideOthers } from '../core/building/solarized-buffer.js';
import type { ResidentialBuildingDeclaration } from './residential-evaluation-types.js';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
const divide = <K extends string>(owner: { [key in K]?: number } | undefined, count: number, ...keys: K[]) => {
  for (const key of keys) if (owner?.[key] !== undefined) (owner as Mutable<Record<K, number>>)[key] /= count;
};

type Group = ResidentialBuildingDeclaration['zones'][number]['groups'][number];
function divideGroup(group: Group, count: number) {
  divide(group, count, 'area', 'volume');
  divide(group.regulatoryReferenceSurface, count, 'value');
  for (const window of group.windowsToUnheatedSpaces ?? []) divide(window as { area: number }, count, 'area');
  for (const system of group.residentialBbioVentilationSystems ?? []) divide(system as { hygieneFlow: number }, count, 'hygieneFlow');
}

/** The building divided by its number of homes. The number of adults follows from the mean area, which stays. */
export function meanHome<T extends ResidentialBuildingDeclaration>(building: T): T {
  const mean = globalThis.structuredClone(building), zone = mean.zones[0]!, count = zone.dwellingInfo?.numberOfDwellings ?? 1, { envelope } = mean;
  if (count === 1) return mean;
  for (const key of ['bufferSpaces', 'windowHTHAggregates'] as const) {
    requireInput(!mean[key]?.length, 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`building.${key}`],
      'DH and Cep of several homes take their mean home. A building with this part cannot be divided by its number of homes.');
  }
  zone.dwellingInfo!.numberOfDwellings = 1;
  divide(mean.regulatoryReferenceSurface, count, 'value');
  divide(mean, count, 'heavyMassArea', 'totalInternalSurfaceArea', 'totalGlazingArea');
  for (const group of zone.groups) divideGroup(group, count);
  for (const surface of [...envelope.walls, ...envelope.roofs, ...envelope.floors, ...envelope.windows, ...envelope.vrBoxes ?? []]) divide(surface, count, 'area');
  // The balance of a sunlit space is proportional to its floor, its walls, its airflow and what faces it (AMB-246).
  for (const space of mean.solarizedBuffers ?? []) {
    divide(space, count, 'floorAreaM2');
    if (space.baseAirflow.kind === 'DECLARED') divide(space.baseAirflow, count, 'cubicMetersPerHour');
    for (const plane of space.planes) divide(plane, count, 'areaM2');
    for (const other of (space as SolarizedBufferBesideOthers).beside ?? []) divide(other, count, 'wattsPerKelvin');
  }
  for (const wall of envelope.walls) {
    divide(wall, count, 'grossArea');
    divide(wall.mixedGroundVoid, count, 'soilArea', 'voidArea');
  }
  for (const floor of envelope.floors) divide(floor, count, 'perimeter');
  for (const bridge of envelope.linearThermalBridges) divide(bridge, count, 'length');
  for (const bridge of envelope.pointThermalBridges) divide(bridge, count, 'chiValue');
  return mean;
}

/** What the text gives to houses alone, or what we have not read for flats yet (AMB-180). */
const HOUSE_ONLY: Partial<Record<ComponentKind, string>> = {
  PELLET_STOVE_WITH_ELECTRIC_COMPLEMENT: 'A stove as main heating is for houses (§8.2.4).',
  MANUAL_LOG_STOVE_WITH_ELECTRIC_PRINCIPAL: 'A stove as main heating is for houses (§8.2.4).',
  CEILING_FAN: 'Declare the ceiling fans of flats as a CEILING_FAN_ENSEMBLE, with the number of homes.',
};

interface SharedPlantOwners {
  readonly installation?: { readonly homes?: number; readonly servesOtherUses?: true; readonly hydraulic?: SharedCircuit };
  readonly hydraulic?: SharedCircuit;
  readonly system?: { readonly kind?: string; readonly homes?: number; readonly servesOtherUses?: true; readonly secondary?: { readonly primaryNetwork?: 'NONE' | { readonly homes: number } } };
  readonly hotWater?: { readonly declaration?: { readonly primaryNetwork?: 'NONE' | { readonly homes: number } } };
}
interface SharedCircuit { readonly intergroup?: { readonly kind: string; readonly homes?: number } }

/** Where a declaration says how many homes a boiler or a heat pump and its pipes serve. */
function homesOfPlant({ installation, hydraulic, hotWater, system }: SharedPlantOwners) {
  const loop = hotWater?.declaration?.primaryNetwork, behindPump = system?.kind === 'SINGLE_GROUP_SHARED_HP_WITH_INDIRECT_ECS_STORAGE' ? system.secondary?.primaryNetwork : undefined;
  return [
    [installation?.homes, 'installation.homes'], [system?.homes, 'system.homes'], [installation?.hydraulic?.intergroup?.homes, 'installation.hydraulic.intergroup.homes'],
    [hydraulic?.intergroup?.homes, 'hydraulic.intergroup.homes'], [loop === undefined || loop === 'NONE' ? undefined : loop.homes, 'hotWater.declaration.primaryNetwork.homes'],
    [behindPump === undefined || behindPump === 'NONE' ? undefined : behindPump.homes, 'system.secondary.primaryNetwork.homes']
  ] as const;
}

/** AMB-462 and AMB-677: homes on a plant of several uses are not calculated without the others. */
function requireNoOtherUses(path: string, owners: SharedPlantOwners): void {
  const mark = owners.system?.servesOtherUses === undefined ? 'installation' : 'system';
  requireInput(owners[mark]?.servesOtherUses === undefined, 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.${mark}.servesOtherUses`],
    'These homes share their boilers, heat network or heat pump with other uses of the building. simulateUses calculates them together.');
}

/**
 * AMB-218 and AMB-226: a shared boiler or heat pump and its pipes are declared whole, for all homes of the building. The mean home gets an equal part of them.
 * AMB-220: with a boiler or heat pump of two zones, `onPlant` is the number of homes of both. The pipes then serve both or this zone alone.
 * AMB-462: when it also serves other uses, the homes are calculated with them (`withUses`) or not at all.
 * AMB-256: when it also serves other buildings, `inBuilding` is the number of homes of this one. Its pipes may serve them alone.
 */
export function requireSharedPlantOfBuilding(homes: number, components: readonly PlacedDeclaration[], { onPlant = homes, onPanels = homes, inBuilding = homes, withUses = false }: HomesOfBothZones = {}): void {
  for (const { path, component } of components) {
    if (component.kind === 'BUILDING_PHOTOVOLTAIC') {
      requirePanelsOfBuilding(path, component as BuildingPhotovoltaicComponent, onPanels);
      continue;
    }
    if (component.kind === 'CEILING_FAN_ENSEMBLE') {
      const { fan } = component as CeilingFanEnsembleComponent;
      requireInput(fan.usage === 'INDIVIDUAL_HOUSE' || fan.homes === homes, 'INVALID_DECLARATION', [`${path}.fan.homes`], `This zone has ${homes} ${homes === 1 ? 'home' : 'homes'}. Give the same number for its ceiling fans.`);
      continue;
    }
    if (!withUses) requireNoOtherUses(path, component as SharedPlantOwners);
    for (const [found, field] of homesOfPlant(component as SharedPlantOwners)) {
      requireInput(found === undefined || found === onPlant || ((found === homes || found === inBuilding) && field !== 'installation.homes' && field !== 'system.homes'), 'INVALID_DECLARATION', [`${path}.${field}`],
        `The building has ${onPlant} ${onPlant === 1 ? 'home' : 'homes'}. Give the same number here: what other homes ask of a shared plant is not known.`);
    }
  }
}

/** The homes of both zones of a building, where they share a boiler or heat pump (AMB-220) or the panels (AMB-224). */
export interface HomesOfBothZones { readonly onPlant?: number; readonly onPanels?: number; readonly inBuilding?: number; readonly withUses?: boolean }

/** AMB-224: the panels are those of the whole building, so the number of homes that use them must be known. */
function requirePanelsOfBuilding(path: string, { installation: { homes } }: BuildingPhotovoltaicComponent, wanted: number): void {
  requireInput(homes === undefined ? wanted === 1 : homes === wanted, homes === undefined ? 'MISSING_INPUT' : 'INVALID_DECLARATION', [`${path}.installation.homes`],
    `The building has ${wanted} ${wanted === 1 ? 'home' : 'homes'}. Give this number for its solar panels: they serve all of them.`);
}

interface PlacedDeclaration { readonly path: string; readonly component: { readonly kind: ComponentKind } }
interface UsageOwners {
  readonly emitter?: { readonly kind?: string; readonly usage?: unknown };
  readonly hotWater?: { readonly emitter?: { readonly usage?: unknown } };
  readonly system?: { readonly kind?: string; readonly usage?: unknown; readonly emitter?: { readonly usage?: unknown } };
  readonly airInlets?: 'NONE' | { readonly usage?: unknown };
  readonly fan?: { readonly usage?: unknown };
}

/** The hot-water outlets, the ventilation and its air inlets say whether they are in a house or a flat. They must agree with the zone. */
export function requireEquipmentOfHome(usage: UsageType, components: readonly PlacedDeclaration[]): void {
  const flats = usage === UsageType.COLLECTIVE_HOUSING, name = homeUsage({ usage });
  for (const { path, component } of components) {
    const refused = flats ? HOUSE_ONLY[component.kind] : undefined;
    requireInput(refused === undefined, 'UNSUPPORTED_RESIDENTIAL_SCOPE', [path], refused ?? '');
    const { emitter, hotWater, system, airInlets, fan } = component as UsageOwners;
    requireInput(!flats || system?.kind !== 'SINGLE_HOUSE_SOLAR_TANK', 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${path}.system`],
      'This library does not calculate a solar water heater for flats yet.');
    const outlets = [[emitter?.usage, 'emitter'], [hotWater?.emitter?.usage, 'hotWater.emitter'], [system?.emitter?.usage, 'system.emitter']] as const;
    for (const [found, field] of outlets) {
      requireInput(found === undefined || found === usage, 'INVALID_DECLARATION', [`${path}.${field}.usage`],
        `The hot-water outlets need the usage of their zone, ${usage}.`);
    }
    requireInput(fan === undefined || fan.usage === name, 'INVALID_DECLARATION', [`${path}.fan.usage`], `Ceiling fans need the usage of their zone, ${name}.`);
    const air = [[system?.usage, 'system'], [airInlets === 'NONE' ? undefined : airInlets?.usage, 'airInlets']] as const;
    for (const [found, field] of air) {
      requireInput(found === undefined || found === name, 'INVALID_DECLARATION', [`${path}.${field}.usage`],
        `Ventilation needs the usage of its zone, ${name}.`);
    }
  }
}
