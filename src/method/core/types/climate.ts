/**
 * Climate conditions for thermal calculations
 * Encapsulates outdoor environmental data for a given timestep
 */
export interface ClimateConditions {
  /**
   * Outdoor air temperature
   * @units °C
   */
  outdoorTemp: number;
}
