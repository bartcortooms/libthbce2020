/** What heats the radiators and the hot water of a home or of a whole building: gas boilers (AMB-218, AMB-222), wood boilers (AMB-280), or the substation of a heat network (AMB-251). */
import type { TankExchangerByWhatIsOwed } from '../thermal-model/heating-water-tank.js';
import { type BoilerElectricityOnOneLine, type BoilerRules } from './natural-gas-condensing-boiler.js';
import { celsius, wattHours, watts } from '../../utils/units.js';
import { prepareHeatNetworkSubstation, substationHour, type EqualSubstations, type HeatNetworkSubstationDeclaration, type PreparedHeatNetworkSubstation, type SubstationRequest } from './heat-network-substation.js';
import { calculateSharedBoilersHour, prepareSharedNaturalGasCondensingBoiler, type HotWaterAtFullLoad, type PreparedSharedNaturalGasCondensingBoiler, type SharedBoilerHour,
  type SharedBoilerServiceRequest, type SharedNaturalGasCondensingBoilerDeclaration, type SharedNaturalGasCondensingBoilerHourRequest } from './shared-natural-gas-condensing-boiler.js';
import { prepareWoodBoiler, woodBoilersHour, type PreparedWoodBoiler, type WoodBoilerDeclaration, type WoodBoilerInUse, type WoodLossOf2012 } from './wood-boiler.js';

export type SharedHeatGeneratorDeclaration = SharedNaturalGasCondensingBoilerDeclaration | WoodBoilerDeclaration | HeatNetworkSubstationDeclaration;
export type PreparedSharedHeatGenerator = PreparedSharedNaturalGasCondensingBoiler | PreparedWoodBoiler | PreparedHeatNetworkSubstation;

export const isSubstation = (generator: { readonly kind: string }): generator is HeatNetworkSubstationDeclaration => generator.kind === 'HEAT_NETWORK_SUBSTATION';
const isPreparedSubstation = (generator: PreparedSharedHeatGenerator): generator is PreparedHeatNetworkSubstation => isSubstation(generator.declaration);
export const burnsWood = (generator: { readonly kind: string }): generator is WoodBoilerDeclaration => generator.kind === 'WOOD_BOILER';
const isPreparedWoodBoiler = (generator: PreparedSharedHeatGenerator): generator is PreparedWoodBoiler => burnsWood(generator.declaration);

/** What a comparison with official results changes in the generator. */
export interface GeneratorRules { /** Of the tank behind the generator. */ readonly tankExchanger?: TankExchangerByWhatIsOwed | undefined; readonly fullLoad?: HotWaterAtFullLoad | undefined; readonly woodLoss?: WoodLossOf2012 | undefined; readonly woodInUse?: WoodBoilerInUse | undefined; readonly oneLine?: BoilerElectricityOnOneLine | undefined; readonly boiler?: BoilerRules | undefined }
export const prepareSharedHeatGenerator = (generator: SharedHeatGeneratorDeclaration, { fullLoad, woodLoss, woodInUse, oneLine, boiler }: GeneratorRules = {}): PreparedSharedHeatGenerator =>
  isSubstation(generator) ? prepareHeatNetworkSubstation(generator) : burnsWood(generator) ? prepareWoodBoiler(generator, woodLoss, oneLine, fullLoad, boiler?.heat, woodInUse) : prepareSharedNaturalGasCondensingBoiler(generator, fullLoad, oneLine, boiler);

const nothing = wattHours(0);

/** One use of the substation in the words of a boiler. It burns no gas and uses no electricity (Eq. 1479). */
function useOf(substation: EqualSubstations, service: 'ECS' | 'HEATING', enabled: boolean, endHour: number, request: SharedBoilerServiceRequest, conditions: Omit<SubstationRequest, 'requestedEnergy' | 'waterC'>): SharedBoilerHour['ecs'] {
  const { requestedEnergyIncludingCarry: requestedEnergy, waterTemperatureC } = request;
  const ran = enabled ? substationHour(substation, { requestedEnergy, waterC: waterTemperatureC, ...conditions }) : undefined;
  const suppliedEnergy = ran?.suppliedEnergy ?? nothing, maximumPower = ran?.maximumPower ?? watts(0), runtimeRatio = ran?.runtimeRatio ?? 0;
  return Object.freeze({ service, enabled, endHour, requestedEnergy, maximumPower, intermediatePower: watts(0), maximumEnergy: wattHours(maximumPower),
    availableEnergy: ran?.availableEnergy ?? nothing, availableFraction: conditions.availableFraction, suppliedEnergy, remainingEnergy: ran?.remainingEnergy ?? requestedEnergy,
    thermalLossEnergy: ran?.lossEnergy ?? nothing, gasEnergy: nothing, networkEnergy: ran?.networkEnergy ?? nothing, auxiliaryEnergy: nothing,
    loadingRatio: ran?.loadingRatio ?? 0, runtimeRatio, correctedEfficiencies: Object.freeze({ nominalPercentPCS: undefined, intermediatePercentPCS: undefined }),
    state: Object.freeze({ suppliedEnergy, waterTemperatureC, runtimeRatio }),
    gas: Object.freeze({ endUse: service, carrier: 'NATURAL_GAS' as const, energy: nothing }), electricity: Object.freeze({ endUse: service, carrier: 'ELECTRICITY' as const, energy: nothing }) });
}

/**
 * One hour of all equal substations. Hot water comes first, and the rooms have what is left of the hour (Eq. 1468). While the rooms may be heated,
 * hot water has the losses of the time that it takes and heating those of the rest. Otherwise hot water has all of them (Eq. 1482).
 * A substation for hot water alone takes no time from the rooms, and has its losses all year (id_ECS_seule, p. 675, AMB-497).
 */
function substationsHour(substation: PreparedHeatNetworkSubstation, { endHour, heatingEnabled, ecsEnabled, ambientTemperatureC, hotWaterAmbientC = ambientTemperatureC, ecs: water, heating: rooms }: SharedNaturalGasCondensingBoilerHourRequest): SharedBoilerHour {
  const { generatorId, generationId, groupId, hotWater } = substation, apart = hotWater !== undefined, ambientC = celsius(ambientTemperatureC);
  const ecs = useOf(hotWater ?? substation, 'ECS', ecsEnabled, endHour, water, { ambientC: celsius(hotWaterAmbientC), availableFraction: 1, losses: heatingEnabled && !apart ? 'RUNNING_TIME' : 'AVAILABLE_TIME' });
  const availableHeatingFraction = apart ? 1 : 1 - ecs.runtimeRatio, heating = useOf(substation, 'HEATING', heatingEnabled, endHour, rooms, { ambientC, availableFraction: availableHeatingFraction, losses: 'AVAILABLE_TIME' });
  const both = (key: 'requestedEnergy' | 'remainingEnergy' | 'suppliedEnergy' | 'thermalLossEnergy') => wattHours(ecs[key] + heating[key]);
  const suppliedEnergy = both('suppliedEnergy'), networkEnergy = wattHours(ecs.networkEnergy! + heating.networkEnergy!);
  const state = Object.freeze({ generatorId, generationId, groupId, endHour, ecs: ecs.state, heating: heating.state });
  return Object.freeze({ generatorId, generationId, groupId, service: 'HEATING_AND_ECS' as const, endHour, ecs, heating, availableHeatingFraction,
    requestedEnergy: both('requestedEnergy'), remainingEnergy: both('remainingEnergy'), maximumPower: watts(apart ? ecs.maximumPower + heating.maximumPower : Math.max(ecs.maximumPower, heating.maximumPower)),
    suppliedEnergy, thermalLossEnergy: both('thermalLossEnergy'), gasEnergy: nothing, networkEnergy, auxiliaryEnergy: nothing,
    componentAmbientEnergy: nothing, // Eq. 1480: none of its losses reaches the rooms, wherever it stands.
    loadingRatio: apart ? Math.max(ecs.runtimeRatio, heating.runtimeRatio) : ecs.runtimeRatio + heating.runtimeRatio, efficiency: networkEnergy > 0 ? suppliedEnergy / networkEnergy : 0, state, nextState: state });
}

export const calculateSharedHeatGeneratorHour = (generator: PreparedSharedHeatGenerator, request: SharedNaturalGasCondensingBoilerHourRequest): SharedBoilerHour =>
  isPreparedSubstation(generator) ? substationsHour(generator, request) : isPreparedWoodBoiler(generator) ? woodBoilersHour(generator, request) : calculateSharedBoilersHour(generator, request);

/** The network of the installation, if it is on one. */
export const networkOf = (generator: { readonly kind: string }) => isSubstation(generator) ? { renewableShare: generator.renewableShare } : undefined;
