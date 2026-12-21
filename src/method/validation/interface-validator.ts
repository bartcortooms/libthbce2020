import type { HeatTransferCoefficients, HeatFluxes } from '../core/types.js';
import { logger } from '../utils/logger.js';

/** Runtime checks at the boundaries of the thermal network. */
export class InterfaceValidator {
  static validateHeatTransferCoefficients(coefficients: HeatTransferCoefficients, context: string): void {
    if (coefficients === null || typeof coefficients !== 'object' || Array.isArray(coefficients)) {
      throw new Error(`${context}: expected heat transfer coefficients`);
    }
    const required = ['Hgis', 'Hgmqs', 'Hgei', 'Hgem', 'Hges'] as const;
    for (const key of required) {
      if (!Number.isFinite(coefficients[key])) {
        throw new Error(`${context}: expected finite ${key} in W/K, got ${coefficients[key]}`);
      }
    }
    this.validateZeroExchangeAreaCoefficients(coefficients, context);
    this.validateEq339CouplingCoefficients(coefficients, context);

    const expected = [...required, 'zeroExchangeArea', 'eq339Coupling'];
    const unexpected = Object.keys(coefficients).filter(key => !expected.includes(key));
    if (unexpected.length > 0) {
      logger.warn(`${context}: unexpected heat transfer properties ${unexpected.join(', ')}`);
    }
  }

  static validateHeatFluxes(fluxes: HeatFluxes, context: string): void {
    if (fluxes === null || typeof fluxes !== 'object' || Array.isArray(fluxes)) {
      throw new Error(`${context}: expected heat fluxes`);
    }
    for (const key of ['φi', 'φs', 'φmq', 'φsl', 'φsh'] as const) {
      if (!Number.isFinite(fluxes[key])) {
        throw new Error(`${context}: expected finite ${key} in W, got ${fluxes[key]}`);
      }
    }
  }

  /** Validate only the defining Eq339/344 information at declared zero exchange area. */
  static validateZeroExchangeAreaCoefficients(
    coefficients: Pick<HeatTransferCoefficients, 'Hgmqs' | 'Hgem' | 'zeroExchangeArea'>,
    context: string
  ): void {
    const branch = coefficients.zeroExchangeArea;
    if (branch === undefined) {
      if (coefficients.Hgmqs === 0) {
        throw new Error(`${context}: zero Hgmqs requires producer-derived zeroExchangeArea provenance; a bare zero tuple is undefined.`);
      }
      return;
    }
    if (branch === null || typeof branch !== 'object' ||
        coefficients.Hgmqs !== 0 || coefficients.Hgem !== 0 ||
        !Number.isFinite(branch.HTH) || branch.HTH === 0 ||
        !Number.isFinite(branch.opaqueSourceMultiplier) ||
        branch.opaqueSourceMultiplier !== coefficients.Hgmqs / (coefficients.Hgmqs - branch.HTH)) {
      throw new Error(
        `${context}: inconsistent zeroExchangeArea provenance; requires Hgmqs=Hgem=0, ` +
          'finite nonzero HTH and the computed Eq344 multiplier Hgmqs/(Hgmqs-HTH)=0.'
      );
    }
  }

  /** Validate the signed positive-M source pair, without recovering T from E. */
  static validateEq339CouplingCoefficients(
    coefficients: Pick<HeatTransferCoefficients, 'Hgmqs' | 'Hgem' | 'zeroExchangeArea' | 'eq339Coupling'>,
    context: string
  ): void {
    const branch = coefficients.eq339Coupling;
    const mass = coefficients.Hgmqs;
    const exterior = coefficients.Hgem;
    if (branch === undefined) {
      if (mass > 0 && exterior < 0) {
        throw new Error(`${context}: negative Hgem with positive Hgmqs requires producer-derived eq339Coupling; the opaque source factor cannot be reconstructed from E alone.`);
      }
      return;
    }
    if (branch === null || typeof branch !== 'object' || coefficients.zeroExchangeArea !== undefined ||
        !Number.isFinite(mass) || mass <= 0 || !Number.isFinite(exterior) || exterior >= 0 ||
        !Number.isFinite(branch.HTH) || !(branch.HTH < 0 || branch.HTH > mass) ||
        !Number.isFinite(branch.opaqueSourceMultiplier) || branch.opaqueSourceMultiplier === 0 ||
        (branch.HTH < 0 ? branch.opaqueSourceMultiplier <= 0 : branch.opaqueSourceMultiplier >= 0) ||
        branch.opaqueSourceMultiplier !== mass / (mass - branch.HTH)) {
      throw new Error(`${context}: inconsistent eq339Coupling; requires positive M, negative E, finite signed raw T and its computed nonzero M/(M-T), with no zeroExchangeArea tag.`);
    }
    const expectedExterior = branch.HTH * branch.opaqueSourceMultiplier;
    // Bound roundoff across six operations: one division for raw T, two
    // operations for supplied E, then subtraction, division and multiplication
    // for reconstructed E. The relative bound has no dimensional floor.
    const unitRoundoff = Number.EPSILON / 2;
    const gamma6 = 6 * unitRoundoff / (1 - 6 * unitRoundoff);
    const allowance = gamma6 * Math.max(Math.abs(exterior), Math.abs(expectedExterior));
    if (!Number.isFinite(expectedExterior) || expectedExterior >= 0 ||
        Math.abs(exterior - expectedExterior) > allowance) {
      throw new Error(`${context}: eq339Coupling does not match the source coefficient E=T*kappa; received E=${exterior}, expected ${expectedExterior}.`);
    }
  }

  /** Resolve only the two explicit source branches; ordinary arithmetic stays exact. */
  static opaqueSourceMultiplier(
    coefficients: Pick<HeatTransferCoefficients, 'Hgmqs' | 'Hgem' | 'zeroExchangeArea' | 'eq339Coupling'>,
    context: string
  ): number {
    this.validateZeroExchangeAreaCoefficients(coefficients, context);
    this.validateEq339CouplingCoefficients(coefficients, context);
    if (coefficients.zeroExchangeArea !== undefined) return coefficients.zeroExchangeArea.opaqueSourceMultiplier;
    if (coefficients.eq339Coupling !== undefined) return coefficients.eq339Coupling.opaqueSourceMultiplier;
    return 1 + coefficients.Hgem / coefficients.Hgmqs;
  }
}
