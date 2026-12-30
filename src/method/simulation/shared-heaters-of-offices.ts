import type { OfficeHeating } from './office-heating.js';

/** The electric heaters of a group that also heat other groups (AMB-492): their name, their power in W, and the part of the floor of this group that they heat (Rat_eff, Eqs. 797 and 890). */
export function sharedHeatersOf(heating: OfficeHeating | undefined): { readonly name: string; readonly nominalPowerW: number; readonly part: number } | undefined {
  if (heating?.kind === 'ELECTRIC') return heating.sharedAs === undefined ? undefined : { name: heating.sharedAs, nominalPowerW: heating.nominalPowerW, part: 1 };
  if (heating?.kind !== 'REVERSIBLE_AIR_TO_AIR') return undefined;
  const { units, heaters = [] } = heating, common = heaters.find(({ sharedAs }) => sharedAs !== undefined);
  const whole = [...units.map(unit => unit.heating), ...heaters].reduce((sum, { servedAreaRatio }) => sum + servedAreaRatio, 0);
  return common && { name: common.sharedAs!, nominalPowerW: common.nominalPowerW, part: common.servedAreaRatio / whole };
}
