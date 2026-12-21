import type { Joules, Kelvin, Seconds, Watts } from '../../utils/units.js';
import { energyBalanceToleranceW } from '../energy-balance-tolerance.js';
import { ValidationDefaults } from '../validation-defaults.js';

export class InvariantViolation extends Error {
  constructor(
    message: string,
    public readonly invariant: string,
    public readonly context: Record<string, unknown>
  ) {
    super(message);
    this.name = 'InvariantViolation';
  }
}

/** A physical impossibility throws. Only explanatory observations reach the report. */
export interface InvariantResult {
  readonly invariant: 'Heating causality' | 'Cooling causality' | 'Temperature ordering';
  readonly message: string;
  /** Temperatures in °C, active powers in W. */
  readonly context: Readonly<Record<string, number>>;
  /** Departure in K from the relation being checked. */
  readonly magnitude: number;
}

export interface ThermalState {
  indoorTemp: Kelvin;
  surfaceTemp: Kelvin;
  massTemp: Kelvin;
  exteriorTemp: Kelvin;
  heatingPower: Watts;
  coolingPower: Watts;
  solarGains: Watts;
  internalGains: Watts;
  ventilationLoss: Watts;
  transmissionLoss: Watts;
  storedEnergy?: Joules;
  previousStoredEnergy?: Joules;
  timeStep: Seconds;
}

/** 🔧 Physical guard on the hourly state, independent of the host environment. */
function checkTemperature(value: number, name: string): void {
  if (!Number.isFinite(value) || value < -50 || value > 100) {
    throw new InvariantViolation(
      `${name} = ${value}°C outside the finite range [-50, 100]°C`,
      `${name} in range`,
      { valueCelsius: value, minCelsius: -50, maxCelsius: 100 }
    );
  }
}

/** Inputs in °C, shared by the RC solver (Cas 1) and annual simulation (Cas 2). */
export function checkNodeTemperatures(
  indoorC: number, surfaceC: number, massC: number, exteriorC: number
): void {
  checkTemperature(indoorC, 'Indoor temperature');
  checkTemperature(surfaceC, 'Surface temperature');
  checkTemperature(massC, 'Mass temperature');
  checkTemperature(exteriorC, 'Exterior temperature');
}

function checkMagnitude(value: Watts, name: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new InvariantViolation(
      `${name} must be finite and non-negative, got ${value} W`,
      `${name} non-negative`,
      { value }
    );
  }
}

export function checkTransport(ventilationLoss: number, transmissionLoss: number): void {
  // A positive inward heat flow legitimately gives a negative loss.
  if (!Number.isFinite(ventilationLoss) || !Number.isFinite(transmissionLoss)) {
    throw new InvariantViolation(
      `Non-finite heat flow in W, ventilation=${ventilationLoss}, transmission=${transmissionLoss}`,
      'Finite transport',
      { ventilationLoss, transmissionLoss }
    );
  }
}

function checkConservation(state: ThermalState): void {
  const { previousStoredEnergy, storedEnergy, timeStep } = state;
  if (!Number.isFinite(timeStep) || timeStep <= 0) {
    throw new InvariantViolation(
      `Invalid timestep ${timeStep} s`, 'Positive finite timestep', { timeStep }
    );
  }
  // The annual solver checks its complete storage ledger separately. A caller
  // supplying a storage term here must provide both endpoints to close the balance.
  if (previousStoredEnergy === undefined && storedEnergy === undefined) return;
  if (previousStoredEnergy === undefined || storedEnergy === undefined ||
      !Number.isFinite(previousStoredEnergy) || !Number.isFinite(storedEnergy)) {
    throw new InvariantViolation(
      'Storage balance requires two finite energy endpoints in J',
      'Stored energy', { previousStoredEnergy, storedEnergy }
    );
  }
  const input = state.solarGains + state.internalGains + state.heatingPower;
  const output = state.ventilationLoss + state.transmissionLoss + state.coolingPower;
  const storage = (storedEnergy - previousStoredEnergy) / timeStep;
  const residual = input - output - storage;
  const grossFlow = input + Math.abs(state.ventilationLoss) + Math.abs(state.transmissionLoss) +
    state.coolingPower + Math.abs(storage);
  const tolerance = energyBalanceToleranceW(grossFlow);
  if (!Number.isFinite(residual) || Math.abs(residual) > tolerance) {
    throw new InvariantViolation(
      `Energy balance residual ${residual} W exceeds tolerance ${tolerance} W`,
      'Energy balance', { residual, tolerance, input, output, storage }
    );
  }
}

function degreesC(value: Kelvin, name: string): number {
  if (!Number.isFinite(value)) {
    throw new InvariantViolation(
      `${name} must be a finite temperature in K, got ${value}`, 'Finite temperature', { value }
    );
  }
  return value - 273.15;
}

function checkAll(state: ThermalState): InvariantResult[] {
  const indoorTemp = degreesC(state.indoorTemp, 'Indoor air');
  const massTemp = degreesC(state.massTemp, 'Mass');
  const exteriorTemp = degreesC(state.exteriorTemp, 'Exterior');
  checkNodeTemperatures(indoorTemp, degreesC(state.surfaceTemp, 'Surface'), massTemp, exteriorTemp);
  checkMagnitude(state.heatingPower, 'Heating power');
  checkMagnitude(state.coolingPower, 'Cooling power');
  checkMagnitude(state.solarGains, 'Solar gains');
  checkMagnitude(state.internalGains, 'Internal gains');
  checkTransport(state.ventilationLoss, state.transmissionLoss);
  checkConservation(state);

  // 🔧 Temperature patterns worth inspecting. These thresholds never change
  // power, temperature or the acceptance of an hour. Cooling is heat removed in W.
  const observations: InvariantResult[] = [];
  if (state.heatingPower > 100 && exteriorTemp < 15 && indoorTemp < exteriorTemp) {
    observations.push({
      invariant: 'Heating causality',
      message: 'Indoor air is colder than the exterior while heating.',
      context: { indoorTemp, exteriorTemp, heatingPower: state.heatingPower },
      magnitude: exteriorTemp - indoorTemp,
    });
  }
  if (state.coolingPower > 100 && exteriorTemp > 25 && indoorTemp > 30) {
    observations.push({
      invariant: 'Cooling causality',
      message: 'Indoor air exceeds 30°C while cooling.',
      context: { indoorTemp, exteriorTemp, coolingPower: state.coolingPower },
      magnitude: indoorTemp - 30,
    });
  }

  // AMB-013: the mass node need not lie between exterior and indoor air.
  // Keep the 30 K domain and 1 mK margin of the engineering observation.
  if (state.heatingPower > 0 && exteriorTemp < 15 && Math.abs(state.indoorTemp - state.exteriorTemp) <= 30) {
    // Form the inclusive interval first so an endpoint exactly at the margin
    // remains inside even when a subtraction would round the difference up.
    const lower = state.exteriorTemp - ValidationDefaults.temperatureToleranceStrictK;
    const upper = state.indoorTemp + ValidationDefaults.temperatureToleranceStrictK;
    const magnitude = Math.max(lower - state.massTemp, state.massTemp - upper);
    if (magnitude > 0) {
      observations.push({
        invariant: 'Temperature ordering',
        message: 'Mass temperature falls outside the expected heating interval.',
        context: { exteriorTemp, massTemp, indoorTemp, heatingPower: state.heatingPower },
        magnitude,
      });
    }
  }
  return observations;
}

/** This checker carries no mutable history between calls or studies. */
export function createInvariantChecker() {
  return Object.freeze({ checkAll });
}
