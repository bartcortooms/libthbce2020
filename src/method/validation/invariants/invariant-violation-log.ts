import type { InvariantResult } from './invariant-checker.js';

/** 🔧 Retain a short, deterministic sample even when every hour is flagged. */
const SAMPLE_SIZE = 5;
const MAX_MESSAGES_PER_SCOPE = 32;
const MAX_MESSAGE_LENGTH = 512;

interface Occurrence {
  /** Simulation hour. */
  readonly at: number;
  readonly violation: InvariantResult;
  /** Departure in K. */
  readonly magnitude: number;
}

interface Summary {
  scope: string;
  source: 'annual simulation hour';
  invariant: InvariantResult['invariant'];
  count: number;
  first: Occurrence[];
  worst: Occurrence;
}

interface Message {
  scope: string;
  level: 'warn' | 'error';
  message: string;
  count: number;
}

export interface SimulationDiagnosticReport {
  readonly advisories: ReadonlyArray<Readonly<Summary>>;
  readonly messages: ReadonlyArray<Readonly<Message>>;
}

interface Frame {
  readonly scope: string;
  readonly summaries: Map<string, Summary>;
  readonly messages: Map<string, Message>;
}

// A frame exists only during a synchronous call. Never leave one active until
// a promise settles. Each continuation must re-enter its own study explicitly.
let active: Frame | undefined;

function within<T>(frame: Frame, body: () => T): T {
  const parent = active;
  active = frame;
  try {
    return body();
  } finally {
    active = parent;
  }
}

/** One collector per evaluation. A snapshot never exposes the live counters. */
export class SimulationDiagnostics {
  readonly #frame: Frame = { scope: 'study', summaries: new Map(), messages: new Map() };

  run<T>(body: () => T): T {
    return within(this.#frame, body);
  }

  report(): SimulationDiagnosticReport {
    return structuredClone({
      advisories: [...this.#frame.summaries.values()],
      messages: [...this.#frame.messages.values()],
    });
  }
}

export function withInvariantViolationScope<T>(scope: string, body: () => T): T {
  return active === undefined ? body() : within({ ...active, scope }, body);
}

/** Input kinds are fixed by the checker. Never retain one observation per hour. */
export function reportInvariantViolations(
  source: Summary['source'], at: number, violations: readonly InvariantResult[]
): void {
  if (active === undefined || violations.length === 0) return;
  const { scope, summaries } = active;
  for (const violation of violations) {
    const { invariant, magnitude } = violation;
    const key = `${scope}\0${source}\0${invariant}`;
    const occurrence = { at, violation, magnitude };
    const summary = summaries.get(key);
    if (summary === undefined) {
      summaries.set(key, { scope, source, invariant, count: 1, first: [occurrence], worst: occurrence });
      continue;
    }
    summary.count++;
    if (summary.first.length < SAMPLE_SIZE) summary.first.push(occurrence);
    if (magnitude > summary.worst.magnitude) summary.worst = occurrence;
  }
}

/** Keep counts for repeated text and explicitly count overflow per severity. */
export function recordDiagnostic(level: Message['level'], text: string): void {
  if (active === undefined) {
    // All caller-facing studies run with a collector. Internal diagnostics
    // must not turn a stand-alone computation error into a successful result.
    if (level === 'error') throw new Error(text);
    return;
  }
  const { scope, messages } = active;
  const message = text.length <= MAX_MESSAGE_LENGTH ? text : text.slice(0, MAX_MESSAGE_LENGTH - 1) + '…';
  const key = `${scope}\0${level}\0${message}`;
  const prior = messages.get(key);
  if (prior !== undefined) {
    prior.count++;
    return;
  }
  let distinct = 0;
  for (const seen of messages.values()) {
    if (seen.scope === scope) distinct++;
  }
  if (distinct < MAX_MESSAGES_PER_SCOPE) {
    messages.set(key, { scope, level, message, count: 1 });
    return;
  }
  const overflow = `${scope}\0${level}`;
  const omitted = messages.get(overflow);
  if (omitted === undefined) {
    messages.set(overflow, { scope, level, message: 'Additional messages omitted', count: 1 });
  } else {
    omitted.count++;
  }
}
