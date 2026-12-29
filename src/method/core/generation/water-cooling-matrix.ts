/** The performance table of a machine on outdoor air that cools water, for floors, ceilings and fan coils (Annexe III §8.23.3.5.1, pp. 794 and 795). */
import type { CoolingMatrixSpec } from './heating-thermodynamic-matrix.js';

/**
 * @source ✅ Figure 132 with Tableaux 195 to 197 and Eqs. 1263 and 1264: outdoor air of 5, 15, 25, 35 and 45 °C by the mean temperature of the water,
 * 4, 9.5, 15, 20.5 and 26 °C. The pivot is 35 °C by 9.5 °C, and its default EER 0.8 × 2.7 = 2.16 (Eq. 1238). The column of the pivot is completed first.
 */
export const WATER_COOLING_MATRIX: CoolingMatrixSpec = Object.freeze({
  mode: 'COOLING', label: 'Outdoor air/water cooling', figure: 'Figure 132', eerTable: 'Tableau 196', pabsTable: 'Tableau 197',
  upstreamC: Object.freeze([5, 15, 25, 35, 45]), downstreamC: Object.freeze([4, 9.5, 15, 20.5, 26]),
  upstreamAxisKey: 'outdoorAirTemperaturesC', downstreamAxisKey: 'meanWaterTemperaturesC',
  pivotRow: 1, pivotColumn: 3, valUtilMax: 2.7, defaultPivotEer: 2.16,
  // Tableau 195, with the rows and the columns from zero.
  selections: Object.freeze({ downstream: [[1], [1, 3], [1, 2, 3], [1, 2, 3, 4], [0, 1, 2, 3, 4]], upstream: [[3], [2, 3], [1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3, 4]] }),
  defaults: Object.freeze({
    eerDownstream: Object.freeze([0.9, 1, 1.075, 1.15, 1.225]), eerUpstream: Object.freeze([1.6, 1.4, 1.2, 1, 0.8]),
    powerDownstream: Object.freeze([0.945, 1, 1.055, 1.11, 1.165]), powerUpstream: Object.freeze([1.3, 1.2, 1.1, 1, 0.9]),
  }),
});
