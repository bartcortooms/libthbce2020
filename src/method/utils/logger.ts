import { recordDiagnostic } from '../validation/invariants/invariant-violation-log.js';

/**
 * Capture concise details such as affected component IDs and property names.
 * Keep no references to model objects or host-specific error stacks.
 */
function describe(value: unknown, depth = 0): string {
  if (value instanceof Error) return value.message;
  if (value === null || typeof value !== 'object') return String(value);
  if (depth >= 2) return '…';
  if (Array.isArray(value)) return value.slice(0, 8).map(item => describe(item, depth + 1)).join(', ');
  return Object.entries(value).slice(0, 8)
    .map(([key, item]) => `${key}=${describe(item, depth + 1)}`).join(', ');
}

function capture(level: 'warn' | 'error', message: string, context: unknown[]): void {
  const details = context.map(value => describe(value));
  recordDiagnostic(level, [message, ...details].join(' '));
}

// Traces are exposed as structured simulation data. Debug text is never emitted.
const trace: (message: string, ...context: unknown[]) => void = () => undefined;

export const logger = Object.freeze({
  debug: trace,
  info: trace,
  warn(message: string, ...context: unknown[]) {
    capture('warn', message, context);
  },
  error(message: string, ...context: unknown[]) {
    capture('error', message, context);
  },
});
