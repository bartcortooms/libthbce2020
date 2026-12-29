/** Installed components determine the topology reported in the results. */
interface InstalledResultShape {
  readonly emitter: { readonly kind: string };
  readonly directJouleTank?: unknown;
  readonly thermodynamicWaterHeater?: unknown;
  readonly heatingInstallation?: unknown;
  readonly gasHeatingInstallation?: unknown;
  readonly sharedGasHeatingInstallation?: { readonly generator: { readonly kind: string } };
  readonly standaloneGasHotWaterInstallation?: unknown;
  readonly pelletHeatingInstallation?: unknown;
  readonly manualLogHeatingInstallation?: unknown;
  readonly sharedSystem?: unknown;
}

function sharedTopology({ kind }: { readonly kind: string }) {
  if (kind === 'HEAT_NETWORK_SUBSTATION') return 'HEAT_NETWORK_SUBSTATION_RADIATORS_AND_ECS' as const;
  return kind === 'WOOD_BOILER' ? 'WOOD_BOILER_RADIATORS_AND_ECS' as const : 'SHARED_NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ECS' as const;
}

/** Describe the installation after the engine has selected its physical components. */
export function residentialResultTopology(input: InstalledResultShape) {
  if (input.sharedSystem !== undefined) return 'SHARED_HP_HYDRONIC_INDIRECT_ECS' as const;
  if (input.sharedGasHeatingInstallation !== undefined) return sharedTopology(input.sharedGasHeatingInstallation.generator);
  if (input.standaloneGasHotWaterInstallation !== undefined) return 'DIRECT_JOULE_WITH_STANDALONE_INSTANTANEOUS_GAS_ECS' as const;
  if (input.gasHeatingInstallation !== undefined) {
    if (input.directJouleTank !== undefined) return 'NATURAL_GAS_CONDENSING_RADIATORS_SEPARATE_ELECTRIC_STORAGE_ECS' as const;
    if (input.thermodynamicWaterHeater !== undefined) return 'NATURAL_GAS_CONDENSING_RADIATORS_SEPARATE_THERMODYNAMIC_ECS' as const;
    return 'NATURAL_GAS_CONDENSING_RADIATORS_INSTANTANEOUS_ELECTRIC_ECS' as const;
  }
  if (input.heatingInstallation !== undefined) {
    if (input.emitter.kind === 'SINGLE_HYDRONIC_UNDERFLOOR') return 'HEATING_ONLY_AIR_WATER_UNDERFLOOR_WITH_SEPARATE_CET' as const;
    if (input.directJouleTank !== undefined) return 'HEATING_ONLY_AIR_WATER_RADIATORS_WITH_SEPARATE_ELECTRIC_STORAGE' as const;
    if (input.thermodynamicWaterHeater !== undefined) return 'HEATING_ONLY_AIR_WATER_RADIATORS_WITH_SEPARATE_CET' as const;
    throw new Error('A validated heating-only hydronic result requires its installed separate storage.');
  }
  if (input.manualLogHeatingInstallation !== undefined) return 'MANUAL_LOG_STOVE_PRINCIPAL_ELECTRIC_SEPARATE_STORAGE_ECS' as const;
  if (input.pelletHeatingInstallation !== undefined) {
    if (input.directJouleTank !== undefined) return 'PELLET_STOVE_COMPLEMENTARY_ELECTRIC_SEPARATE_STORAGE_ECS' as const;
    if (input.thermodynamicWaterHeater !== undefined) return 'PELLET_STOVE_COMPLEMENTARY_ELECTRIC_SEPARATE_THERMODYNAMIC_ECS' as const;
    return 'PELLET_STOVE_COMPLEMENTARY_ELECTRIC_INSTANTANEOUS_ECS' as const;
  }
  throw new Error('No result topology is defined for the installed components.');
}
