import { emitterClassFits, resolveHeatingEmitterTypology, type HydronicHeatingHeatPumpDeclaration } from '../core/generation/heating-emitter-typology.js';
import type { ExteriorBaseTemperatureSite } from '../core/climate/site-base-temperature.js';
import { prepareAirWaterHeatPump, type AirWaterHeatPumpInput, type SmallHeatPumpInFrost } from '../core/generation/air-water-heat-pump.js';
/** REQ-098 / AMB-061: declaration-only heating machine; actual matched hydronic emitter/network/recovery/history only. */
import { calculateDhSingleEmitterHeatingStep, hydronicMember, resolveDhSingleHeatingEmitter, partOfRadiators, shareGroupHeating, type DhWaterGroupEmitterInput, type RadiatorsWithElectricEmitterInput,
  type DhSingleEmitterHeatingStepInput, type DhSingleUnderfloorEmitterInput, type DhSingleHydronicRadiatorEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import { resolveDhGroupInertia } from '../core/thermal-model/dh-inertia.js';
import { calculateSharedHpGroupHydraulicHour, deriveUnderfloorIntergroupMaximum, requireSharedHpHydronicPairing,
  resolveSiteHeatingCircuit, type SharedHpGroupHydraulicCircuit, type UnderfloorHydraulicCircuitDeclaration, type UnderfloorHydraulicCircuit, type HydronicRadiatorHydraulicCircuitDeclaration, type HydronicRadiatorHydraulicCircuit } from '../core/thermal-model/underfloor-hydraulic-hour.js';
import { type HydraulicHeatingGenerationControl } from '../core/generation/hydraulic-heating-temperature.js';
import { deriveInternalGainRoutingGeometry, routeInternalRadiativeGains } from '../core/internal-gains/internal-gain-routing.js';
import type { PlantBeside } from '../core/thermal-model/zones-on-one-plant.js';
import { requireCoolingWithWater, type CoolingWithWater } from './cooling-with-water.js';
import { prepareReversibleWaterMachine } from '../core/generation/reversible-water-machine.js';
import type { DhInstalledCoolingService } from './dh-cooling-context.js';
import { NOT_COOLED_BESIDE_RADIATORS } from '../authoring/floor-and-radiators.js';
import { requireHomesOnHeatingPump } from './homes-on-heating-pump.js';
import { type Meters, type Celsius, type Kelvin, type WattHours, celsius, kelvinToCelsius, watts, wattHours } from '../utils/units.js';

export interface HeatingOnlyAirWaterThDFloorPredecessor {
  readonly groupId: string;
  readonly generationId: string;
  readonly endHour: number;
  readonly recoveredHydraulicHeat: { readonly convective: WattHours; readonly radiative: WattHours };
}

export interface HeatingOnlyAirWaterThDFloorDemandInput {
  /** Actual Th-D forcing already includes signed prior tank/secondary recovery. */
  readonly thermal: DhSingleEmitterHeatingStepInput['thermal'];
  /** REQ-066/096 actual full-group floor or radiator, alone or beside electric heaters (AMB-349); the circuit's loss geometry must match. */
  readonly emitter: DhWaterGroupEmitterInput;
  readonly heatingSetpoint: Kelvin;
  readonly effectiveHeatingAuthorized: boolean;
  readonly hydraulic: SharedHpGroupHydraulicCircuit;
  readonly generationControl: HydraulicHeatingGenerationControl;
  readonly previous: HeatingOnlyAirWaterThDFloorPredecessor;
  readonly outdoorAirC: Celsius;
  readonly unheatedBufferFactor: number;
  /** Actual group geometry, shared by signed storage and hydraulic radiative recovery. */
  readonly radiativeRecoveryRouting: { readonly glazingAreaM2: number; readonly eq361SurfaceLossFactor: number };
  /** AMB-220: the other zone on the same plant. */
  readonly beside?: PlantBeside | undefined;
}
type Rooms = ReturnType<typeof calculateDhSingleEmitterHeatingStep>;

/**
 * §4.6.3.1.3 and §13.4.3.1.2/Eq2499: the adopted hydraulic Th-D history is
 * ungated fresh generator-entry thermal need. Trial endpoints/loss recovery,
 * pump electricity and selector state are discarded. §8.5.1 excludes relaunch.
 */
export function calculateHeatingOnlyAirWaterThDFloorDemandHour(input: HeatingOnlyAirWaterThDFloorDemandInput,
  known?: { readonly emission: Rooms; readonly historyTrial: Rooms }) {
  const thermal = input?.thermal;
  const previous = input?.previous;
  const hydraulic = input?.hydraulic;
  if (!thermal?.baseFluxes || !previous || !hydraulic || !input.radiativeRecoveryRouting ||
      thermal.mode !== 'TH_D' || !Number.isSafeInteger(thermal.endHour) || thermal.endHour < 1 ||
      previous.endHour !== thermal.endHour - 1 || previous.groupId !== thermal.groupId ||
      hydraulic.groupId !== thermal.groupId || previous.generationId !== hydraulic.generationId ||
      typeof input.effectiveHeatingAuthorized !== 'boolean') {
    throw new Error('Heating-only Th-D hydronic requires one actual contiguous group/generation predecessor and explicit authorization.');
  }
  for (const [name, value] of Object.entries({
    convectiveRecovery: previous.recoveredHydraulicHeat?.convective,
    radiativeRecovery: previous.recoveredHydraulicHeat?.radiative,
    outdoorAirC: input.outdoorAirC, unheatedBufferFactor: input.unheatedBufferFactor,
  })) {
    if (!Number.isFinite(value)) throw new Error(`Heating-only Th-D hydronic ${name} must be finite.`);
  }
  if (previous.recoveredHydraulicHeat.convective < 0 || previous.recoveredHydraulicHeat.radiative < 0 ||
      input.unheatedBufferFactor < 0 || input.unheatedBufferFactor > 1) {
    throw new Error('Th-D hydraulic recovery must be nonnegative and buffer factor within [0,1].');
  }
  celsius(input.outdoorAirC);
  const requiredHpEmitterTypology = requireSharedHpHydronicPairing(hydronicMember(input.emitter), hydraulic);
  const inertia = resolveDhGroupInertia(thermal.inertia);
  const context = `Heating-only Th-D hydronic ${thermal.groupId}, hour ${thermal.endHour}`;
  const routed = routeInternalRadiativeGains({ groupAreaRatio: 1,
    ...deriveInternalGainRoutingGeometry(input.radiativeRecoveryRouting.glazingAreaM2,
      inertia.Hgis, inertia.Hgmqs, context),
    eq361SurfaceLossFactor: input.radiativeRecoveryRouting.eq361SurfaceLossFactor,
    radiativeZonePower: watts(previous.recoveredHydraulicHeat.radiative), context });
  const recoveredThermal = { ...thermal, baseFluxes: { ...thermal.baseFluxes,
    φi: watts(thermal.baseFluxes.φi + previous.recoveredHydraulicHeat.convective),
    φs: watts(thermal.baseFluxes.φs + routed.surfaceRadiativePower),
    φmq: watts(thermal.baseFluxes.φmq + routed.massRadiativePower) } };
  const emission = (authorized: boolean) => calculateDhSingleEmitterHeatingStep({
    thermal: recoveredThermal, emitter: input.emitter, heatingSetpoint: input.heatingSetpoint,
    restart: { kind: 'NOT_APPLICABLE_TH_D' }, effectiveHeatingAuthorized: authorized,
  });
  const { emission: physical, historyTrial } = known ?? { emission: emission(input.effectiveHeatingAuthorized), historyTrial: emission(true) };
  const network = (room: typeof physical) => calculateSharedHpGroupHydraulicHour(hydraulic, {
    groupId: thermal.groupId, ...partOfRadiators(input.emitter), emitterWaterRequest: shareGroupHeating(input.emitter, room.emitterEnergyRequest).hydronic,
    meanIndoorAirC: kelvinToCelsius(room.thermal.meanTemperatures.air),
    outdoorAirC: input.outdoorAirC,
    unheatedBufferFactor: input.unheatedBufferFactor, relaunch: false, beside: input.beside,
  });
  const physicalNetwork = network(physical);
  const historyNetwork = network(historyTrial), electricHistory = shareGroupHeating(input.emitter, historyTrial.emitterEnergyRequest).electric;
  const maximum = deriveUnderfloorIntergroupMaximum(hydraulic);
  if (!input.generationControl || Math.abs(input.generationControl.distributionMaximumC - maximum) > 1e-9) {
    throw new Error('Heating-only Th-D hydronic Eq900 maximum must equal its actual group design mean water temperature.');
  }
  requireHeatingOnlyHydraulicControl(input.generationControl, maximum);
  return Object.freeze({ endHour: thermal.endHour, groupId: thermal.groupId, generationId: hydraulic.generationId,
    emission: physical, historyTrial, heating: physical.thermal, network: physicalNetwork,
    requiredHpEmitterTypology,
    seasonUngatedGeneratorEntryNeed: electricHistory === undefined ? historyNetwork.generationFreshRequest : wattHours(historyNetwork.generationFreshRequest + electricHistory),
    distributionAuxiliaryElectricity: physicalNetwork.distributionElectricity,
    nextHeatingStateBeforeGeneration: Object.freeze({ groupId: thermal.groupId,
      generationId: hydraulic.generationId, endHour: thermal.endHour,
      recoveredHydraulicHeat: physicalNetwork.recoveredForNextHour }),
  });
}

/** REQ-098: static Eq983 declaration validation; no dummy finite-selector predecessor. */
export function requireHeatingOnlyHydraulicControl(control: HydraulicHeatingGenerationControl, maximum: Celsius): void {
  if (!control || (control.kind !== 'CONSTANT' && control.kind !== 'NETWORK_FOLLOWING') ||
      !Number.isFinite(control.distributionMaximumC) || !Number.isFinite(control.generatorMaximumC)) {
    throw new Error('Heating-only hydraulic control requires explicit kind and finite distribution/generator limits.');
  }
  celsius(control.distributionMaximumC); celsius(control.generatorMaximumC); celsius(maximum);
  if (Math.abs(control.distributionMaximumC - maximum) > 1e-9 ||
      control.generatorMaximumC < control.distributionMaximumC) {
    throw new Error('Heating-only hydraulic Eq900/Eq983 limits must match actual design and generator maximum.');
  }
  if (control.kind === 'CONSTANT') {
    if (!Number.isFinite(control.constantWaterC) || control.constantWaterC < control.distributionMaximumC ||
        control.constantWaterC > control.generatorMaximumC) {
      throw new Error('Heating-only constant water requires generator maximum >= constant >= distribution maximum.');
    }
    celsius(control.constantWaterC);
    if (Object.keys(control).some(key => !['kind', 'constantWaterC', 'distributionMaximumC', 'generatorMaximumC'].includes(key))) {
      throw new Error('Heating-only constant control contains undeclared operands.');
    }
  } else if (Object.keys(control).some(key => !['kind', 'distributionMaximumC', 'generatorMaximumC'].includes(key))) {
    throw new Error('Heating-only network-following control contains undeclared operands.');
  }
}

/** REQ-098: one exclusively-heating installed circuit/product, complete attributed physical declaration. */
export interface HeatingOnlyAirWaterInstallation {
  readonly generator: AirWaterHeatPumpInput;
  readonly emitter: DhSingleUnderfloorEmitterInput;
  readonly hydraulic: UnderfloorHydraulicCircuit;
  readonly generationControl: HydraulicHeatingGenerationControl;
  readonly unheatedBufferFactor: number;
  /** AMB-348: the number of homes that the heat pump heats. Its powers are those of the machine as it stands. Without this it is the machine of one home. */
  readonly homes?: number;
  /** AMB-677: the heat pump also heats other uses of the building. simulateUses then calculates the homes with them. Give `homes` too. */
  readonly servesOtherUses?: true;
  /** AMB-349: electric heaters with a generation of their own in the rooms without the floor or the radiators, such as towel rails. `servedAreaRatio` is their part of the floor area. */
  readonly electricEmitter?: RadiatorsWithElectricEmitterInput['electric'];
  /** AMB-351: the same machine cools the floors in summer. `homes` counts for both. */
  readonly cooling?: CoolingWithWater;
  readonly source: string;
  readonly basis: string;
}
export type HeatingOnlyAirWaterInstallationDeclaration = Omit<HeatingOnlyAirWaterInstallation, 'hydraulic' | 'generator'> & {
  readonly hydraulic: UnderfloorHydraulicCircuitDeclaration;
  readonly generator: HydronicHeatingHeatPumpDeclaration;
};
/** REQ-096: exact radiator/network arm; the original floor declaration stays floor-specific. */
export interface HeatingOnlyAirWaterRadiatorInstallation extends Omit<HeatingOnlyAirWaterInstallation, 'emitter' | 'hydraulic'> {
  readonly emitter: DhSingleHydronicRadiatorEmitterInput;
  readonly hydraulic: HydronicRadiatorHydraulicCircuit;
}
export type HeatingOnlyAirWaterRadiatorInstallationDeclaration = Omit<HeatingOnlyAirWaterRadiatorInstallation, 'generator' | 'hydraulic'> & {
  readonly generator: HydronicHeatingHeatPumpDeclaration;
  readonly hydraulic: HydronicRadiatorHydraulicCircuitDeclaration;
};
export type HeatingOnlyAirWaterHydronicInstallation = HeatingOnlyAirWaterInstallation | HeatingOnlyAirWaterRadiatorInstallation;
export type HeatingOnlyAirWaterHydronicInstallationDeclaration = HeatingOnlyAirWaterInstallationDeclaration | HeatingOnlyAirWaterRadiatorInstallationDeclaration;
type ResolvedHeatingOnlyInstallation<T> = {
  installation: T;
  provenance: ReturnType<typeof resolveSiteHeatingCircuit>['provenance'];
  outdoorLawConventionalProvenance: ReturnType<typeof resolveSiteHeatingCircuit>['outdoorLawConventionalProvenance'];
  heatingEmitterTypologyProvenance?: ReturnType<typeof resolveHeatingEmitterTypology>['provenance'];
};
export function resolveHeatingOnlyAirWaterInstallation(input: HeatingOnlyAirWaterInstallationDeclaration, site?: ExteriorBaseTemperatureSite, siteAltitude?: Meters): ResolvedHeatingOnlyInstallation<HeatingOnlyAirWaterInstallation>;
export function resolveHeatingOnlyAirWaterInstallation(input: HeatingOnlyAirWaterRadiatorInstallationDeclaration, site?: ExteriorBaseTemperatureSite, siteAltitude?: Meters): ResolvedHeatingOnlyInstallation<HeatingOnlyAirWaterRadiatorInstallation>;
export function resolveHeatingOnlyAirWaterInstallation(input: HeatingOnlyAirWaterHydronicInstallationDeclaration, site?: ExteriorBaseTemperatureSite, siteAltitude?: Meters): ResolvedHeatingOnlyInstallation<HeatingOnlyAirWaterHydronicInstallation>;
export function resolveHeatingOnlyAirWaterInstallation(input: HeatingOnlyAirWaterHydronicInstallationDeclaration,
  site?: ExteriorBaseTemperatureSite, siteAltitude?: Meters): ResolvedHeatingOnlyInstallation<HeatingOnlyAirWaterHydronicInstallation> {
  if (!input) throw new Error('Heating-only installation declaration is required.');
  const resolved = resolveSiteHeatingCircuit(input.hydraulic, site, siteAltitude);
  const typology = resolveHeatingEmitterTypology(input.generator, { groupId: resolved.circuit.groupId,
    generationId: resolved.circuit.generationId, emitter: input.emitter, hydraulic: resolved.circuit });
  const provenance = { ...(typology.provenance === undefined ? {} : { heatingEmitterTypologyProvenance: typology.provenance }),
    provenance: resolved.provenance, outdoorLawConventionalProvenance: resolved.outdoorLawConventionalProvenance };
  if (input.emitter.kind === 'SINGLE_HYDRONIC_UNDERFLOOR') {
    if ('network' in resolved.circuit) throw new Error('Heating-only floor requires its actual feeder circuit.');
    const installation: HeatingOnlyAirWaterInstallation = Object.freeze({ ...input, emitter: input.emitter, generator: typology.product, hydraulic: resolved.circuit });
    return { installation, ...provenance };
  }
  if (!('network' in resolved.circuit)) throw new Error('Heating-only radiator requires its actual whole radiator network.');
  const installation: HeatingOnlyAirWaterRadiatorInstallation = Object.freeze({ ...input, emitter: input.emitter, generator: typology.product, hydraulic: resolved.circuit });
  return { installation, ...provenance };
}
/** All that heats the rooms, for the equivalent emitter of Eqs. 796 to 799. */
export function emittersOfInstallation({ emitter, electricEmitter: electric }: Pick<HeatingOnlyAirWaterHydronicInstallation, 'emitter' | 'electricEmitter'>, groupId: string): DhWaterGroupEmitterInput {
  if (electric === undefined) return emitter;
  if (emitter.kind === 'SINGLE_HYDRONIC_UNDERFLOOR') return { kind: 'HYDRONIC_UNDERFLOOR_AND_ELECTRIC_EMITTER', groupId, floor: emitter, electric };
  const { spatialClass, ceilingBand, temporalControl } = emitter;
  return { kind: 'HYDRONIC_RADIATORS_AND_ELECTRIC_EMITTER', groupId, radiators: { spatialClass, ceilingBand, temporalControl }, electric };
}
function requireElectricBeside(input: HeatingOnlyAirWaterHydronicInstallation, groupId: string): void {
  if (input.electricEmitter === undefined) return;
  resolveDhSingleHeatingEmitter(emittersOfInstallation(input, groupId));
  const { generator } = input.electricEmitter;
  if (generator.generatorId === input.generator.generatorId || generator.generationId === input.generator.generationId) throw new Error('electricEmitter: its generator needs an identity and a generation of its own, not those of the heat pump.');
}
export function prepareHeatingOnlyAirWaterInstallation(input: HeatingOnlyAirWaterHydronicInstallation, groupId: string, hypothesis?: SmallHeatPumpInFrost) {
  if (!input || typeof input.source !== 'string' || !input.source.trim() ||
      typeof input.basis !== 'string' || !input.basis.trim() ||
      input.generator?.groupId !== groupId || input.hydraulic?.groupId !== groupId ||
      input.hydraulic.generationId !== input.generator.generationId ||
      (input.emitter?.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR' && input.emitter?.kind !== 'SINGLE_HYDRONIC_RADIATOR') ||
      !Number.isFinite(input.unheatedBufferFactor) || input.unheatedBufferFactor < 0 || input.unheatedBufferFactor > 1) {
    throw new Error('Heating-only floor requires complete actual attributed product/circuit owners and buffer factor.');
  }
  if (Object.keys(input).some(key => !['generator', 'emitter', 'hydraulic', 'generationControl', 'unheatedBufferFactor', 'homes', 'servesOtherUses', 'electricEmitter', 'cooling', 'source', 'basis'].includes(key))) {
    throw new Error('Heating-only installation contains undeclared operands.');
  }
  requireHomesOnHeatingPump(input.homes);
  requireElectricBeside(input, groupId);
  const typology = requireSharedHpHydronicPairing(input.emitter, input.hydraulic);
  requireHeatingOnlyHydraulicControl(input.generationControl, deriveUnderfloorIntergroupMaximum(input.hydraulic));
  const generator = prepareAirWaterHeatPump(input.generator, hypothesis);
  if (!emitterClassFits(generator.compressor.emitterTypology, typology)) {
    throw new Error('Heating-only product Table216 typology must match the actual installed hydronic emitter.');
  }
  requireOwnCooling(input, generator);
  return generator;
}
function requireOwnCooling({ cooling, emitter }: HeatingOnlyAirWaterHydronicInstallation, generator: ReturnType<typeof prepareAirWaterHeatPump>): void {
  if (cooling === undefined) return;
  if (emitter.kind !== 'SINGLE_HYDRONIC_UNDERFLOOR') throw new Error('cooling.emitter: cooling with water is calculated through a floor only.');
  if (emitter.radiators !== undefined) throw new Error('cooling.emitter: ' + NOT_COOLED_BESIDE_RADIATORS);
  requireCoolingWithWater(cooling);
  prepareReversibleWaterMachine(generator, cooling.machine);
}
/** AMB-351: whether the machine of a floor also cools it, as the zone says with its link. Th-D disables the cooling. */
export function floorCooledBy({ generatorId, generationId }: ReturnType<typeof prepareHeatingOnlyAirWaterInstallation>, cools: boolean, link: DhInstalledCoolingService | undefined): boolean {
  if (link?.kind !== 'REVERSIBLE_AIR_WATER_HP_COOLING') return false;
  if (!cools || link.generatorId !== generatorId || link.generationId !== generationId) throw new Error('The cooling of a floor belongs to the heat pump that warms it.');
  return true;
}

/** Exact declared emitter data, independent of JSON object insertion order. Arrays retain order. */
export function sameHeatingOnlyEmitterDeclaration(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((value, index) => sameHeatingOnlyEmitterDeclaration(value, right[index]));
  }
  const leftData = left as Record<string, unknown>, rightData = right as Record<string, unknown>;
  const keys = Object.keys(leftData);
  return keys.length === Object.keys(rightData).length && keys.every(key => Object.hasOwn(rightData, key) &&
    sameHeatingOnlyEmitterDeclaration(leftData[key], rightData[key]));
}
