/** The declaration of a solar water heater for one home, its checks and the system it stands for. AMB-120 to AMB-129. */
import type { DhMiEcsDemandEmitter } from '../core/thermal-model/dh-ecs-demand.js';
import type { DhStorageSecondaryDistributionDeclaration } from '../core/thermal-model/dh-domestic-hot-water.js';
import type { DirectJouleGenerator } from '../core/generation/direct-joule.js';
import { SOLAR_TANK_SETPOINT_C } from '../core/thermal-model/solar-tank.js';
import { solarKitLoop, SolarKitError, type SolarKit } from '../core/generation/solar-loop.js';
import { CollectorPlaneError, requireCollectorPlane, type CollectorPlane } from '../core/generation/collector-plane.js';
import type { SolarTankSystem } from '../simulation/solar-tank-hour.js';
import { hotWaterLitres } from '../core/thermal-model/dh-joule-storage.js';
import { celsius, celsiusToKelvin, wattsPerKelvin } from '../utils/units.js';
import { isRecord, named, positive, rejectUnknownFields } from './compact-input.js';

type Basis = 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT';

/**
 * Collectors, a pump and a tank that were tested together as one product, with an electric element inside the tank
 * (Annexe III §9.23, IdCESI).
 */
export interface CompactSolarHotWater {
  kind: 'SOLAR_STORAGE';
  /** From the report of the test (NF EN 12976-2 with ISO 9459-5), or the certificate of the product. */
  kit: SolarKit & { source: string; basis: Basis };
  /** Where the collectors lie, declared as for solar panels. */
  collectors: CollectorPlane & { source: string };
  /** What the test does not give about the tank. */
  tank: {
    /** Highest temperature of the water that the control allows, from the sheet of the product. */
    maximumTemperatureC: number;
    /** Height of the top of the solar exchanger above the bottom of the tank, as a share of the height of the tank. */
    exchangerHeightShare: number;
    source: string;
    basis: Basis;
  };
  /** The electric element inside the tank. */
  generator: { nominalPowerW: number; source: string };
  /** When the element may run, and how far the water may cool before it starts. */
  controller: SolarTankSystem['controller'];
  secondary: Omit<DhStorageSecondaryDistributionDeclaration, 'groupId' | 'networkId' | 'storageAssemblyId'>;
}

const PATH = 'installation.domesticHotWater';
type Need = (condition: boolean, inputPath: string, message: string) => void;

function validateKit(kit: CompactSolarHotWater['kit'], need: Need): void {
  if (!isRecord(kit)) { need(false, `${PATH}.kit`, 'Declare the results of the test of the whole kit.'); return; }
  rejectUnknownFields(kit, `${PATH}.kit`, ['collectorAreaM2', 'equivalentAreaM2', 'equivalentLossWPerM2K', 'pumpPowerW',
    'tankVolumeLitres', 'tankLossWPerK', 'backupShare', 'source', 'basis'], need);
  try { solarKitLoop(kit); }
  catch (error) {
    if (!(error instanceof SolarKitError)) throw error;
    need(false, `${PATH}.kit.${error.field}`, error.message);
  }
}

function validateTank(tank: CompactSolarHotWater['tank'], need: Need): void {
  if (!isRecord(tank)) { need(false, `${PATH}.tank`, 'Declare the highest temperature of the tank and the height of its solar exchanger.'); return; }
  rejectUnknownFields(tank, `${PATH}.tank`, ['maximumTemperatureC', 'exchangerHeightShare', 'source', 'basis'], need);
  need(tank.maximumTemperatureC >= SOLAR_TANK_SETPOINT_C && tank.maximumTemperatureC <= 100, `${PATH}.tank.maximumTemperatureC`,
    'Give the highest temperature of the tank in °C, from 55 to 100. The element heats to 55 °C.');
  need(tank.exchangerHeightShare >= 0 && tank.exchangerHeightShare <= 1, `${PATH}.tank.exchangerHeightShare`,
    'Give the height of the top of the solar exchanger as a share of the height of the tank, from 0 to 1.');
}

function validateCollectors(collectors: CompactSolarHotWater['collectors'], need: Need): void {
  if (!isRecord(collectors)) { need(false, `${PATH}.collectors`, 'Declare the direction, the slope and the shade of the collectors.'); return; }
  rejectUnknownFields(collectors, `${PATH}.collectors`, ['tiltDeg', 'azimuthDeg', 'farMasks', 'source'], need);
  try { requireCollectorPlane(collectors); }
  catch (error) {
    if (!(error instanceof CollectorPlaneError)) throw error;
    need(false, `${PATH}.collectors.${error.field}`, error.message);
  }
}

function validateController(controller: CompactSolarHotWater['controller'], need: Need): void {
  if (!isRecord(controller)) { need(false, `${PATH}.controller`, 'Declare when the element may run and its hysteresis.'); return; }
  rejectUnknownFields(controller, `${PATH}.controller`, ['programming', 'hysteresis'], need);
  need(['PERMANENT', 'NIGHT_ONLY', 'DAY_ONLY'].includes(controller.programming), `${PATH}.controller.programming`,
    'Say when the element may run: PERMANENT, NIGHT_ONLY or DAY_ONLY.');
  const band = controller.hysteresis;
  need(band?.status === 'SOURCE_DEFAULT_2K' || (band?.status === 'DECLARED' && band.kelvin >= 0 && band.kelvin <= 20),
    `${PATH}.controller.hysteresis`, 'Declare SOURCE_DEFAULT_2K, or DECLARED with 0 to 20 kelvin.');
}

/** Heating beside which the solar water heater is offered. */
export function validateSolarHotWater(water: CompactSolarHotWater, installationKind: string, need: Need): void {
  need(installationKind === 'DIRECT_JOULE', `${PATH}.kind`,
    'A solar water heater is offered beside electric heaters only (installation.kind DIRECT_JOULE).');
  rejectUnknownFields(water, PATH, ['kind', 'kit', 'collectors', 'tank', 'generator', 'controller', 'secondary'], need);
  validateKit(water.kit, need);
  validateCollectors(water.collectors, need);
  validateTank(water.tank, need);
  rejectUnknownFields(water.generator, `${PATH}.generator`, ['nominalPowerW', 'source'], need);
  need(positive(water.generator?.nominalPowerW), `${PATH}.generator.nominalPowerW`,
    'Give the power of the electric element in the tank. Without it, or with a boiler or a heat pump as backup, the kit is not offered.');
  validateController(water.controller, need);
  need(isRecord(water.secondary), `${PATH}.secondary`, 'Declare the pipes from the tank to the taps.');
  if (isRecord(water.secondary)) {
    need(water.secondary.identicalNetworks === 1, `${PATH}.secondary.identicalNetworks`, 'Declare identicalNetworks: 1, the pipes of one home.');
    need(water.secondary.distributionTemperature <= SOLAR_TANK_SETPOINT_C, `${PATH}.secondary.distributionTemperature`,
      'The pipes cannot need more than the 55 °C to which the element heats.');
  }
  for (const field of ['kit', 'collectors', 'tank', 'generator'] as const) {
    need(named(water[field]?.source), `${PATH}.${field}.source`, 'Say where these values come from.');
  }
  for (const field of ['kit', 'tank'] as const) {
    need(['ACTUAL_DECLARATION', 'REFERENCE_EQUIPMENT'].includes(water[field]?.basis), `${PATH}.${field}.basis`,
      'Say whether this is the product itself (ACTUAL_DECLARATION) or an example (REFERENCE_EQUIPMENT).');
  }
}

/** The system of a checked declaration. */
export function authorSolarTank(water: CompactSolarHotWater, owner: { readonly buildingId: string; readonly groupId: string },
  emitter: DhMiEcsDemandEmitter, generator: DirectJouleGenerator): SolarTankSystem {
  const { collectorAreaM2, equivalentAreaM2, equivalentLossWPerM2K, pumpPowerW, tankVolumeLitres, tankLossWPerK, backupShare } = water.kit;
  const kit: SolarKit = { collectorAreaM2, equivalentAreaM2, equivalentLossWPerM2K, pumpPowerW, tankVolumeLitres, tankLossWPerK, backupShare };
  const { tiltDeg, azimuthDeg, farMasks } = water.collectors;
  const assemblyId = `${owner.buildingId}-ecs-tank-assembly`, { groupId } = owner, { generationId } = generator;
  return { kind: 'SINGLE_HOUSE_SOLAR_TANK', assemblyId, location: 'HEATED_VOLUME', emitter,
    secondary: { ...water.secondary, kind: 'SINGLE_DWELLING_DIRECT_STORAGE_SECONDARY_ECS', groupId,
      networkId: emitter.secondaryNetworkId, storageAssemblyId: assemblyId },
    tank: { kind: 'SOLAR_TANK_WITH_ELEMENT', tankId: `${owner.buildingId}-ecs-tank`, groupId, generationId,
      volume: hotWaterLitres(kit.tankVolumeLitres), maximumTemperature: celsiusToKelvin(celsius(water.tank.maximumTemperatureC)),
      lossStatus: 'CERTIFIED', lossCoefficient: wattsPerKelvin(kit.tankLossWPerK), exchangerHeightShare: water.tank.exchangerHeightShare },
    generator, kit, collectors: globalThis.structuredClone({ tiltDeg, azimuthDeg, farMasks }), controller: globalThis.structuredClone(water.controller) };
}
