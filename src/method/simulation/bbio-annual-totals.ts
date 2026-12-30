import { hasRooms } from '../core/internal-gains/use-scenarios.js';
import type { ConventionalScenarioUsage } from '../core/internal-gains/conventional-scenario.js';
import { getRawValue, wattHours, wattHoursToKilowattHours, watts } from '../utils/units.js';
import type { IntegratedVentilation } from './module-integrator.js';
import { type AnnualTotals, type AnnualVentilationSummary, type HourlyResults, SIMULATION_CONSTANTS } from './types.js';

/** Constant-space annual summaries independent of the heat-control history. */
export class BbioAnnualTotals {
  constructor(private readonly scenarioUsage: ConventionalScenarioUsage) {}

  private annualVentilationAccumulation: {
    sampleCount: number;
    minWPerK: number | undefined;
    maxWPerK: number | undefined;
    sumWPerK: number;
    timeIntegralWhPerK: number;
    eq382CoefficientWPerK: number | undefined;
    eq382MinWPerK: number | undefined;
    eq382MaxWPerK: number | undefined;
    eq382TimeIntegralWhPerK: number;
  } = {
    sampleCount: 0,
    minWPerK: undefined,
    maxWPerK: undefined,
    sumWPerK: 0,
    timeIntegralWhPerK: 0,
    eq382CoefficientWPerK: undefined,
    eq382MinWPerK: undefined,
    eq382MaxWPerK: undefined,
    eq382TimeIntegralWhPerK: 0,
  };

  private annualAccumulation = {
    heatingEnergy: wattHours(0),
    coolingEnergy: wattHours(0),
    ventilationLosses: wattHours(0), // Track ventilation losses for analysis
    heatingHours: 0,
    coolingHours: 0,
    maxHeatingPower: watts(0),
    maxCoolingPower: watts(0),
    sumTemperature: 0,
    hourCount: 0,
  };

  recordAnnualVentilation(
    ventilation: Pick<IntegratedVentilation, 'totalHourlyAirRenewalCoefficient' | 'totalConventionalBbioHventCoefficient'>,
    hour: number
  ): void {
    const eq333Coefficient = ventilation.totalHourlyAirRenewalCoefficient;
    if (eq333Coefficient === undefined) {
      throw new Error(`Missing building-total Eq. 333 Hgei at hour ${hour}.`);
    }
    const eq333WPerK = getRawValue(eq333Coefficient);
    if (!Number.isFinite(eq333WPerK) || eq333WPerK < 0) {
      throw new Error(
        `Building-total Eq. 333 Hgei must be finite and non-negative at hour ${hour}; received ${eq333WPerK} W/K.`
      );
    }

    const eq382Coefficient = ventilation.totalConventionalBbioHventCoefficient;
    if (eq382Coefficient === undefined) {
      throw new Error(`Missing building-total C_VEN_BBIO Eq. 382 Hvent at hour ${hour}.`);
    }
    const eq382WPerK = getRawValue(eq382Coefficient);
    if (!Number.isFinite(eq382WPerK) || eq382WPerK < 0) {
      throw new Error(
        `Building-total C_VEN_BBIO Eq. 382 Hvent must be finite and non-negative at hour ${hour}; received ${eq382WPerK} W/K.`
      );
    }

    // The habitation family's conventional Bbio supply flow is a run constant
    // (REQ-017 Dugd-weighted g,s scalar), so its Eq. 382 Hvent must not move.
    // Bureaux (REQ-039) selects the §6.2.3.1.3 flow hourly by the ch. 15 Ivent
    // (§6.2.3.2.2.1 Eqs 400–402: occupied maximum / unoccupied minimum), so
    // Hvent has at most two values. compileAnnualVentilation reports the
    // variation so an annual average cannot conceal an extra flow setting.
    const {
      eq382CoefficientWPerK: priorEq382WPerK,
      eq382MinWPerK: priorMin,
      eq382MaxWPerK: priorMax,
    } = this.annualVentilationAccumulation;
    if (priorEq382WPerK !== undefined && eq382WPerK !== priorEq382WPerK) {
      if (!hasRooms(this.scenarioUsage)) {
        throw new Error(
          `C_VEN_BBIO Eq. 382 Hvent changed during the run: ${priorEq382WPerK} W/K before hour ${hour}, ` +
            `${eq382WPerK} W/K at hour ${hour}.`
        );
      }
      if (
        priorMin !== undefined &&
        priorMax !== undefined &&
        priorMin !== priorMax &&
        eq382WPerK !== priorMin &&
        eq382WPerK !== priorMax
      ) {
        throw new Error(
          `C_VEN_BBIO Eq. 382 Hvent took a third value during a run with rooms: ${priorMin} and ` +
            `${priorMax} W/K observed before hour ${hour}, ${eq382WPerK} W/K at hour ${hour}. The ` +
            'Ivent-selected §6.2.3.1.3 flow admits exactly two values (Eqs 400–402).'
        );
      }
    }

    const timeStepHours = SIMULATION_CONSTANTS.SECONDS_PER_HOUR / 3600;
    const accumulation = this.annualVentilationAccumulation;
    accumulation.sampleCount += 1;
    accumulation.sumWPerK += eq333WPerK;
    accumulation.timeIntegralWhPerK += eq333WPerK * timeStepHours;
    accumulation.minWPerK =
      accumulation.minWPerK === undefined
        ? eq333WPerK
        : Math.min(accumulation.minWPerK, eq333WPerK);
    accumulation.maxWPerK =
      accumulation.maxWPerK === undefined
        ? eq333WPerK
        : Math.max(accumulation.maxWPerK, eq333WPerK);
    accumulation.eq382CoefficientWPerK = eq382WPerK;
    accumulation.eq382TimeIntegralWhPerK += eq382WPerK * timeStepHours;
    accumulation.eq382MinWPerK =
      accumulation.eq382MinWPerK === undefined
        ? eq382WPerK
        : Math.min(accumulation.eq382MinWPerK, eq382WPerK);
    accumulation.eq382MaxWPerK =
      accumulation.eq382MaxWPerK === undefined
        ? eq382WPerK
        : Math.max(accumulation.eq382MaxWPerK, eq382WPerK);
  }

  compileAnnualVentilation(): AnnualVentilationSummary {
    const accumulation = this.annualVentilationAccumulation;
    if (
      accumulation.sampleCount === 0 ||
      accumulation.minWPerK === undefined ||
      accumulation.maxWPerK === undefined ||
      accumulation.eq382CoefficientWPerK === undefined ||
      accumulation.eq382MinWPerK === undefined ||
      accumulation.eq382MaxWPerK === undefined
    ) {
      throw new Error('Cannot compile annual ventilation reporting without a completed timestep.');
    }

    // Constant Eq. 382 (habitation): report the exact constant. Ivent-selected
    // Eq. 382 (Bureaux, REQ-039): report the time-weighted mean plus the range.
    const eq382Constant = accumulation.eq382MinWPerK === accumulation.eq382MaxWPerK;
    const timeStepHours = SIMULATION_CONSTANTS.SECONDS_PER_HOUR / 3600;
    const eq382 = eq382Constant
      ? { coefficientWPerK: accumulation.eq382CoefficientWPerK }
      : {
          coefficientWPerK:
            accumulation.eq382TimeIntegralWhPerK / (accumulation.sampleCount * timeStepHours),
          variation: {
            sampleCount: accumulation.sampleCount,
            minWPerK: accumulation.eq382MinWPerK,
            maxWPerK: accumulation.eq382MaxWPerK,
            timeIntegralWhPerK: accumulation.eq382TimeIntegralWhPerK,
          },
        };

    return {
      eq333: {
        sampleCount: accumulation.sampleCount,
        minWPerK: accumulation.minWPerK,
        maxWPerK: accumulation.maxWPerK,
        meanWPerK: accumulation.sumWPerK / accumulation.sampleCount,
        timeIntegralWhPerK: accumulation.timeIntegralWhPerK,
      },
      eq382,
    };
  }

  recordHour(hour: Pick<HourlyResults, 'needs' | 'energyFlows' | 'temperatures'>): void {
    // Accumulate energy (already in Wh from conversion above)
    this.annualAccumulation.heatingEnergy = wattHours(
      getRawValue(this.annualAccumulation.heatingEnergy) + hour.needs.heating
    );
    this.annualAccumulation.coolingEnergy = wattHours(
      getRawValue(this.annualAccumulation.coolingEnergy) + hour.needs.cooling
    );


    // Positive leaves the building, negative enters it. W × 1 h = Wh.
    const ventilationEnergyWh = getRawValue(hour.energyFlows.ventilationLoss);
    this.annualAccumulation.ventilationLosses = wattHours(
      getRawValue(this.annualAccumulation.ventilationLosses) + ventilationEnergyWh
    );

    if (hour.needs.heating > 0) this.annualAccumulation.heatingHours++;
    if (hour.needs.cooling > 0) this.annualAccumulation.coolingHours++;

    // Track maximum power
    const heatingPower = hour.energyFlows.heatingPower;
    const coolingPower = hour.energyFlows.coolingPower;

    if (getRawValue(heatingPower) > getRawValue(this.annualAccumulation.maxHeatingPower)) {
      this.annualAccumulation.maxHeatingPower = heatingPower;
    }

    if (getRawValue(coolingPower) > getRawValue(this.annualAccumulation.maxCoolingPower)) {
      this.annualAccumulation.maxCoolingPower = coolingPower;
    }

    // Accumulate temperature
    this.annualAccumulation.sumTemperature += hour.temperatures.interior;
    this.annualAccumulation.hourCount++;
  }


  result(): AnnualTotals {
    // Convert accumulated Wh to kWh for final results
    const heatingKWh = wattHoursToKilowattHours(this.annualAccumulation.heatingEnergy);
    const coolingKWh = wattHoursToKilowattHours(this.annualAccumulation.coolingEnergy);
    const ventilationKWh = wattHoursToKilowattHours(this.annualAccumulation.ventilationLosses);

    return {
      heatingNeeds: getRawValue(heatingKWh),
      coolingNeeds: getRawValue(coolingKWh),
      ventilationLosses: getRawValue(ventilationKWh), // Include ventilation losses for analysis
      heatingHours: this.annualAccumulation.heatingHours,
      coolingHours: this.annualAccumulation.coolingHours,
      maxHeatingPower: getRawValue(this.annualAccumulation.maxHeatingPower),
      maxCoolingPower: getRawValue(this.annualAccumulation.maxCoolingPower),
      averageTemperature:
        this.annualAccumulation.sumTemperature / this.annualAccumulation.hourCount,
    };
  }
}
