/**
 * Check non-ducted air/air heat pumps before simulation (REQ-083/084/088/090).
 * Report errors at the component paths supplied by the caller.
 */
import type { Building } from '../core/building/types.js';
import { requireAirUnitWithHeaters, type AirUnitsAndHeatersEmitterInput } from '../core/thermal-model/air-unit-with-heaters.js';
import { assessAirToAirHeatPumpDeclaration, type AirToAirHeatPumpGenerator } from '../core/generation/air-to-air-heat-pump.js';
import { assessAirToAirCoolingDeclaration, type AirToAirReversibleGenerator } from '../core/generation/air-to-air-cooling.js';
import { assessNonDuctedAirServedAreaEntries, dhSingleAirEmitterStrayKeys, nonDuctedAirServedAreaSumIssue, resolveDhSingleAirEmitter,
  type DhSingleAirEmitterInput } from '../core/thermal-model/dh-heating-emission.js';
import type { DhInstalledReversibleAirToAirHpCooling } from '../simulation/dh-cooling-context.js';
import { ConsumerInputError, requireInput } from './consumer-input.js';
import type { ResidentialUnsupportedReason } from '../authoring/residential-evaluation-types.js';

/** REQ-090: the equipment literal of the house cooled by its own reversible non-ducted air/air split. */
export const REVERSIBLE_AIR_TO_AIR_COOLING = 'REVERSIBLE_AIR_TO_AIR_HP_COOLING';

/** The evaluated zone and group an air/air declaration is checked against. */
export interface AirToAirGroup {
  readonly zoneId: string;
  readonly groupId: string;
  readonly groupArea: number;
}

/** REQ-083: the installed air/air heat pump declaration, refused at its own path before any simulation. */
export function requireAirToAirHeatPumpDeclaration(value: unknown, prefix: string): void {
  const [first, ...more] = assessAirToAirHeatPumpDeclaration(value).map((refused): ResidentialUnsupportedReason => ({
    code: refused.kind === 'MISSING_INPUT' ? 'MISSING_INPUT'
      : refused.kind === 'UNSUPPORTED_SCOPE' ? 'UNSUPPORTED_RESIDENTIAL_SCOPE' : 'INVALID_DECLARATION',
    inputPaths: [`${prefix}${refused.inputPath}`], message: refused.message }));
  if (first !== undefined) throw new ConsumerInputError(first, ...more);
}

/**
 * REQ-084: the per-unit served areas of the non-ducted indoor units, refused at the list's own path: each
 * entry finite, positive and at most 100 m² (A 18754), and their sum the group area (the record is full-share).
 */
function requireAirEmitterServedAreas(value: unknown, path: string, group: AirToAirGroup): void {
  const entries = assessNonDuctedAirServedAreaEntries(value, 'HEATING');
  const sum = entries.length === 0 ? nonDuctedAirServedAreaSumIssue(value as readonly number[], group.groupArea) : undefined;
  const [first, ...more] = (sum === undefined ? entries : [sum]).map((issue): ResidentialUnsupportedReason => ({
    code: issue.kind, inputPaths: [`${path}${issue.inputPath}`], message: issue.message }));
  if (first !== undefined) throw new ConsumerInputError(first, ...more);
}

/**
 * REQ-084: the indoor units as the group's sole full-share air emitter. A complementary
 * emitter (§8.2.3 mixed emission and fixed time shares), a local fan (already
 * inside Pabs, §8.26.1) or a partial share is refused at its own path, and so is a per-unit
 * served-area list whose unit exceeds the 100 m² convention of A 18754 or that does not cover the group.
 */
export function requireAirEmitterDeclaration(value: unknown, prefix: string, group: AirToAirGroup): void {
  const emitter = value as Record<string, unknown> | undefined;
  requireInput(emitter?.kind === 'SINGLE_NON_DUCTED_AIR', 'EQUIPMENT_SCENARIO_MISMATCH', [`${prefix}.kind`],
    'The selected air/air heat pump heats through its own non-ducted air emitter (SINGLE_NON_DUCTED_AIR); a Joule or hydronic emitter is not substituted.');
  // A leftover Joule operand (convectionCategory) or a value of another temporal status is
  // refused at its own path rather than ignored.
  const [firstStray, ...moreStray] = dhSingleAirEmitterStrayKeys(emitter).map((key): ResidentialUnsupportedReason => ({
    code: 'INVALID_DECLARATION', inputPaths: [`${prefix}.${key}`],
    message: 'Undeclared air emitter key; no Joule, hydronic or other-status operand is ignored.' }));
  if (firstStray !== undefined) throw new ConsumerInputError(firstStray, ...moreStray);
  requireInput(emitter.complementaryEmitters === 'NONE', emitter.complementaryEmitters === undefined ? 'MISSING_INPUT'
    : 'UNSUPPORTED_RESIDENTIAL_SCOPE', [`${prefix}.complementaryEmitters`],
  'Only a house whose every room, bathrooms included, is served by the air units is admitted; any complementary emitter puts the group under §8.2.3 mixed emission, outside this slice.');
  requireInput(emitter.localFans === 'NONE', 'INVALID_DECLARATION', [`${prefix}.localFans`],
    'Non-ducted indoor-unit fans are inside the heat pump absorbed power (§8.26.1; §8.25); a local emitter fan would count them twice.');
  requireInput(emitter.servedAreaRatio === 1 && emitter.servedEnergyRatio === 1, 'UNSUPPORTED_RESIDENTIAL_SCOPE',
    [`${prefix}.servedAreaRatio`, `${prefix}.servedEnergyRatio`], 'The air emitter must serve the whole group (Rat = 1).');
  requireAirEmitterServedAreas(emitter.servedAreasM2, `${prefix}.servedAreasM2`, group);
  // The remaining Table 82/87 value checks are the kernel's own; surface them here, before any simulation.
  try { resolveDhSingleAirEmitter(emitter as unknown as DhSingleAirEmitterInput); }
  catch (error) {
    throw new ConsumerInputError({ code: 'INVALID_DECLARATION', inputPaths: [prefix],
      message: error instanceof Error ? error.message : String(error) });
  }
}

/** AMB-110 to AMB-115: the air units and the electric heaters beside it, against the group and the machine. */
export function requireAirUnitWithHeatersDeclaration(emitter: AirUnitsAndHeatersEmitterInput, generator: AirToAirHeatPumpGenerator | AirToAirReversibleGenerator, path: string,
  group: AirToAirGroup & { readonly location: Building['location'] }): void {
  try { requireAirUnitWithHeaters(emitter, generator, { id: group.groupId, area: group.groupArea, climateZone: group.location.climateZone }); }
  catch (error) {
    throw new ConsumerInputError({ code: 'INVALID_DECLARATION', inputPaths: [path], message: error instanceof Error ? error.message : String(error) });
  }
}

/**
 * REQ-090: the one reversible machine (Tableau 146 « 2 : Machine réversible air extérieur / air
 * recyclé », Sys_Thermo_Rev = 2), refused at its own path by the REQ-088 admission (ducted or
 * extract-air units, stray keys at every level) and then by its kind.
 */
export function requireReversibleAirToAirDeclaration(value: unknown, prefix: string): void {
  // An admitted but different air/air product (heating-only pump, mono-service cooler) is a substitution of the
  // selected machine, refused at its kind before its own admission would call the kind out of scope.
  const kind = value !== null && typeof value === 'object' ? (value as { kind?: unknown }).kind : undefined;
  requireInput(kind !== 'AIR_OUTDOOR_RECYCLED_AIR_HEATING' && kind !== 'AIR_OUTDOOR_RECYCLED_AIR_COOLING',
    'EQUIPMENT_SCENARIO_MISMATCH', [`${prefix}.kind`],
    'REVERSIBLE_AIR_TO_AIR_HP_COOLING selects one reversible machine (AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE, Tableau 146, A 27176–27183); a heating-only pump or mono-service cooler is not substituted.');
  const [first, ...more] = assessAirToAirCoolingDeclaration(value).map((refused): ResidentialUnsupportedReason => ({
    code: refused.kind === 'MISSING_INPUT' ? 'MISSING_INPUT'
      : refused.kind === 'UNSUPPORTED_SCOPE' ? 'UNSUPPORTED_RESIDENTIAL_SCOPE' : 'INVALID_DECLARATION',
    inputPaths: [`${prefix}${refused.inputPath}`], message: refused.message }));
  if (first !== undefined) throw new ConsumerInputError(first, ...more);
  requireInput((value as { kind?: unknown }).kind === 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', 'EQUIPMENT_SCENARIO_MISMATCH',
    [`${prefix}.kind`], 'REVERSIBLE_AIR_TO_AIR_HP_COOLING selects one reversible machine (AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE); a mono-service cooler is not substituted.');
}

const REVERSIBLE_DH_COOLING_KEYS = ['kind', 'systemId', 'zoneId', 'groupId', 'generatorId', 'generationId', 'dependencies'] as const;
const REVERSIBLE_DH_COOLING_DEPENDENCY_KEYS = ['heating', 'ventilation', 'recirculation', 'dehumidification', 'recoveredHeat'] as const;

/**
 * REQ-090 (REQ-074 pattern): the Th-D link of the actual cooling to the same air/air machine. It is kept
 * as provenance; §13.5.3.1 (A 51560) disables the cooling for DH. Stray keys are refused at their path.
 * `paths.link` names the link, `paths.machine` the machine it must name.
 */
export function requireReversibleDhCoolingLink(value: unknown, machine: { generatorId?: unknown; generationId?: unknown;
  groupId?: unknown }, group: AirToAirGroup, paths: { readonly link: string; readonly machine: string }): void {
  const link = value as (Record<string, unknown> & { dependencies?: Record<string, unknown> }) | undefined;
  requireInput(link !== null && typeof link === 'object', 'MISSING_INPUT', [paths.link],
    `Selected REVERSIBLE_AIR_TO_AIR_HP_COOLING requires its actual Th-D cooling link (${paths.link}).`);
  const stray = Object.keys(link).filter(key => !(REVERSIBLE_DH_COOLING_KEYS as readonly string[]).includes(key))
    .map(key => `${paths.link}.${key}`);
  if (link.dependencies !== null && typeof link.dependencies === 'object') {
    stray.push(...Object.keys(link.dependencies)
      .filter(key => !(REVERSIBLE_DH_COOLING_DEPENDENCY_KEYS as readonly string[]).includes(key))
      .map(key => `${paths.link}.dependencies.${key}`));
  }
  const [firstStray, ...moreStray] = stray.map((path): ResidentialUnsupportedReason => ({ code: 'INVALID_DECLARATION',
    inputPaths: [path], message: 'Undeclared cooling-link key; no operand is ignored.' }));
  if (firstStray !== undefined) throw new ConsumerInputError(firstStray, ...moreStray);
  const installed = link as Partial<DhInstalledReversibleAirToAirHpCooling>;
  requireInput(installed.kind === REVERSIBLE_AIR_TO_AIR_COOLING, 'EQUIPMENT_SCENARIO_MISMATCH', [`${paths.link}.kind`],
    'The reversible split\'s actual cooling is linked as REVERSIBLE_AIR_TO_AIR_HP_COOLING; another cooling service is not substituted.');
  requireInput(typeof installed.systemId === 'string' && installed.systemId.trim().length > 0 &&
    installed.generatorId === machine.generatorId && installed.generationId === machine.generationId &&
    installed.groupId === machine.groupId && installed.zoneId === group.zoneId && installed.groupId === group.groupId,
  'EQUIPMENT_SCENARIO_MISMATCH', [paths.link, paths.machine],
  'Actual reversible cooling must name the executed air/air generator, generation, zone and group.');
  const dependencies = installed.dependencies;
  requireInput(dependencies?.heating === 'SAME_AIR_TO_AIR_HEAT_PUMP' && dependencies.ventilation === 'NONE' &&
    dependencies.recirculation === 'NONE' && dependencies.dehumidification === 'NONE' && dependencies.recoveredHeat === 'NONE',
  'EQUIPMENT_SCENARIO_MISMATCH', [`${paths.link}.dependencies`],
  'The reversible split heats as the same air/air heat pump; no ventilation, recirculation, dehumidification (AMB-064) or recovered-heat dependency outlives the disabled cooling.');
}
