/**
 * Report assumptions whose input paths name no declared value on the request, and an opening height that contradicts the windows.
 * Warnings leave assumptionsUsed and all indicator outcomes intact.
 */
import type { ResidentialAssumptionWarning } from './residential-evaluation-types.js';
import { openingHeightWarnings } from './opening-height-warning.js';

/** Keys that name the prototype chain, never own declared data. */
const PROTOTYPE_SEGMENTS: ReadonlySet<string> = new Set(['__proto__', 'prototype', 'constructor']);
const ARRAY_INDEX = /^(0|[1-9]\d*)$/;

/** `a.b[0].c` → `['a', 'b', '0', 'c']`; undefined when the path is not of that form (an empty key, a stray bracket). */
function pathSegments(path: string): string[] | undefined {
  if (!/^[^.[\]]+(\.[^.[\]]+|\[\d+\])*$/.test(path)) return undefined;
  return path.replace(/\[(\d+)\]/g, '.$1').split('.');
}

/**
 * Whether `path` addresses own data of `root`: each segment is an own enumerable data property holding a declared
 * value (an accessor is never invoked), and a segment read on an array is a canonical index within its length.
 */
export function addressesOwnData(root: unknown, path: string): boolean {
  const segments = pathSegments(path);
  if (segments === undefined) return false;
  let current = root;
  for (const segment of segments) {
    if (PROTOTYPE_SEGMENTS.has(segment) || current === null || typeof current !== 'object') return false;
    if (Array.isArray(current) && (!ARRAY_INDEX.test(segment) || Number(segment) >= current.length)) return false;
    const descriptor = Object.getOwnPropertyDescriptor(current, segment);
    if (descriptor === undefined || descriptor.enumerable !== true || !Object.hasOwn(descriptor, 'value') || descriptor.value === undefined) {
      return false;
    }
    current = descriptor.value;
  }
  return true;
}

/** The opening heights that contradict the windows, then every assumption of `request` whose `inputPath` addresses no own data of it, in request order. */
export const residentialAssumptionWarnings = (request: object): ResidentialAssumptionWarning[] =>
  [...openingHeightWarnings(request), ...unaddressedAssumptions(request)];

function unaddressedAssumptions(request: object): ResidentialAssumptionWarning[] {
  const descriptor = Object.getOwnPropertyDescriptor(request, 'assumptions');
  const assumptions: unknown = descriptor !== undefined && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
  if (!Array.isArray(assumptions)) return [];
  return assumptions.flatMap((assumption: unknown): ResidentialAssumptionWarning[] => {
    const inputPath = assumption !== null && typeof assumption === 'object' ? (assumption as { inputPath?: unknown }).inputPath : undefined;
    return typeof inputPath === 'string' && addressesOwnData(request, inputPath) ? []
      : [{ inputPath: String(inputPath), reason: 'ADDRESSES_NOTHING' }];
  });
}
