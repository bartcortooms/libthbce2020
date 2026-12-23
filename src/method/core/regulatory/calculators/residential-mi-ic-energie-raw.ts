/**
 * Unrounded Icénergie_max of an ordinary single house, for the editions of residential-mi-maxima-raw.ts.
 * ✅ Annexe à l'article R.172-4, Chapters II.II and III.II (« maisons individuelles ou accolées »).
 * Every edition gives Icénergie_max the same modulation as Cep,nr_max: 1 + Mcgéo + Mccombles + Mcsurf_moy +
 * Mcsurf_tot + Mccat, plus McHSP from July 2026. Only the ceiling is defined here, not the indicator.
 */
import type { ResidentialMiMaximaRaw } from './residential-mi-maxima-raw.js';

/**
 * ✅ Chapter III.II. 160 kg éq. CO2/m² in the three filing periods (2022–2024, 2025–2027, from 2028), in the four
 * editions, for a house without a district heating network. Décret 2024-1258 adds a separate row for a connected
 * house (200, then 160 from 2028), which this value does not cover. The 280 of gas-ready plots ends in 2023.
 */
export const IC_ENERGIE_MAX_MOYEN_MI = 160;

export function calculateResidentialMiIcEnergieRaw(maxima: Pick<ResidentialMiMaximaRaw, 'cepNr'>) {
  const { coefficients } = maxima.cepNr;
  const { geo, combles, surfaceMoy, surfaceTot, category, hsp = 0 } = coefficients;
  return { unit: 'kgCO2e/m²' as const, base: IC_ENERGIE_MAX_MOYEN_MI, coefficients,
    raw: IC_ENERGIE_MAX_MOYEN_MI * (1 + (geo + combles + surfaceMoy + surfaceTot + category + hsp)) };
}
