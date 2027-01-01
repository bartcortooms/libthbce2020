/** AMB-632. The buffer tank in the heating circuit of a described house: what is asked, what is checked and what the report says. */
import { bufferTankIssue, highestDepartureOf, prepareHeatingBufferTank, type HeatingBufferTank } from '../core/thermal-model/heating-buffer-tank.js';
import type { IndirectHpStorageSystem } from '../core/thermal-model/dh-indirect-hp-storage.js';
import type { SharedHpGroupHydraulicCircuit } from '../core/thermal-model/underfloor-hydraulic-hour.js';

type Omitting<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type Need = (condition: boolean, inputPath: string, message: string) => void;
/** It has no position of its own: it stands where the heat pump and the hot water tank stand (Annexe III p. 1156). */
export type CompactBufferTank = Omitting<HeatingBufferTank, 'kind' | 'position'> & { readonly basis: 'ACTUAL_DECLARATION' | 'REFERENCE_EQUIPMENT' };

const PATH = 'installation.bufferTank';
const isFields = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The names, the fields and what cannot stand beside the tank. The figures are checked with the circuit, in `bufferTankOf`. */
export function validateBufferTank(installation: unknown, need: Need): void {
  if (!isFields(installation) || installation.bufferTank === undefined) return;
  const { bufferTank: tank, heatingBackup } = installation;
  need(isFields(tank), PATH, 'Declare the buffer tank as one object, or leave it out when there is none.');
  if (!isFields(tank)) return;
  need(typeof tank.source === 'string' && tank.source.trim() !== '', `${PATH}.source`, 'Say where the figures of the buffer tank come from.');
  need(tank.basis === 'ACTUAL_DECLARATION' || tank.basis === 'REFERENCE_EQUIPMENT', `${PATH}.basis`, 'Declare actual or reference equipment.');
  need(typeof tank.setpointC === 'number', `${PATH}.setpointC`, 'Give the temperature in °C at which the heat pump keeps the buffer tank. The Cep depends on it more than on the volume, so there is no default.');
  need(heatingBackup === undefined, PATH, 'A buffer tank for heating is calculated behind a heat pump that is the only heater of the rooms. Leave out heatingBackup or the buffer tank.');
}

/** The tank as the calculation takes it. It throws where a figure cannot be right. */
export function bufferTankOf({ basis: _basis, ...tank }: CompactBufferTank, storage: Pick<IndirectHpStorageSystem, 'position'>, circuit: SharedHpGroupHydraulicCircuit): HeatingBufferTank {
  void _basis;
  const { position } = storage;
  const whole = { ...globalThis.structuredClone(tank), kind: 'HEATING_BUFFER_TANK_ON_PIPES',
    position: position.kind === 'HEATED_VOLUME' ? { kind: 'HEATED_VOLUME' } : { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: position.bufferThermalCoefficient } } as HeatingBufferTank;
  const issue = bufferTankIssue({ bufferTank: whole, storage });
  if (issue !== undefined) throw new Error(issue.message);
  prepareHeatingBufferTank(whole, highestDepartureOf(circuit));
  return whole;
}

/** What the report says about the buffer tank, because the method leaves a choice or something is not counted. */
export const bufferTankStatements = (components: readonly object[]): { inputPath: string; source: string; description: string }[] => components.flatMap((component, i) => {
  const tank = (component as { system?: { bufferTank?: HeatingBufferTank } }).system?.bufferTank, inputPath = `installation.components[${i}].system.bufferTank`;
  if (tank === undefined) return [];
  return [{ inputPath, source: tank.source, description: `A buffer tank of ${tank.volume} L between the heat pump and the heating circuit, kept at ${tank.setpointC} °C all year.` },
    { inputPath, source: 'AMB-632', description: 'The tank gives its water at most once an hour, as the method calculates it. Heat that it still owes is asked again and uses no electricity until it is made. ' +
      'The electricity of a pump between the heat pump and the tank is not calculated.' }];
});
