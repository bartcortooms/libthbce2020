import type { Climate } from './climate.js'
import { compare, distancesToMaxima, type Comparison } from './comparison.js'
import type { Progress } from './recording.js'
import type { Indicator, Report } from './report.js'
import { simulate } from './simulate.js'
import type { ComfortProfile } from './method/simulation/dh-comparison.js'
import { compile, tryCompile, withComfortProfile, type Study, type DesignInput, type InputIssue } from './study.js'

export interface Design {
  /** A unique choice name, independent of the building ID. */
  readonly label: string
  readonly input: DesignInput
}

type Limited = Exclude<Indicator, 'finalEnergy'>

export interface DesignLimits {
  /** All four comparisons must be available to return within or above. */
  readonly status: 'within' | 'above' | 'incomplete'
  readonly distances: ReturnType<typeof distancesToMaxima>
  readonly missing: readonly Limited[]
  readonly above: readonly Limited[]
}

export type DesignResult =
  | { readonly kind: 'reference', readonly label: string, readonly report: Report, readonly limits: DesignLimits }
  | { readonly kind: 'variant', readonly label: string, readonly report: Report, readonly limits: DesignLimits,
      readonly change: Comparison }
  | { readonly kind: 'invalid', readonly label: string, readonly issues: readonly InputIssue[] }

export interface DesignOptions {
  readonly indicators?: readonly Indicator[]
  /** Apply one summer calculation to the reference and all installed alternatives. Off by default: 'published'. */
  readonly comfortProfile?: ComfortProfile
  readonly onProgress?: (progress: Progress & { readonly label: string }) => void
}

const limited: readonly Limited[] = ['bbio', 'dh', 'cep', 'cepNr']

/** Compare the four thermal values to their raw maxima. This is not a building compliance decision. */
export function checkLimits(report: Report): DesignLimits {
  const distances = distancesToMaxima(report)
  const missing = limited.filter(key => distances[key] === undefined)
  const above = limited.filter(key => distances[key]?.above)
  return { status: missing.length ? 'incomplete' : above.length ? 'above' : 'within', distances, missing, above }
}

/**
 * Run one reference, then one independent variant at a time on the same weather.
 * Inputs are read lazily. Breaking the loop never starts the next simulation.
 * A malformed baseline throws. A malformed alternative can be reported and skipped.
 */
export async function* studyDesigns(
  reference: Design,
  variants: Iterable<Design> | AsyncIterable<Design>,
  climate: Climate,
  { indicators, comfortProfile, onProgress }: DesignOptions = {}
): AsyncGenerator<DesignResult> {
  const seen = new Set<string>()
  if (indicators !== undefined && !Array.isArray(indicators)) throw new TypeError('Expected an array of indicators.')
  const selection = indicators === undefined ? undefined : [...indicators]
  if (onProgress !== undefined && typeof onProgress !== 'function') throw new TypeError('Expected a progress callback.')
  function options(label: string) {
    if (typeof label !== 'string' || !label.trim() || seen.has(label)) {
      throw new TypeError('Give each design a unique, nonempty label.')
    }
    seen.add(label)
    return {
      ...(selection === undefined ? {} : { indicators: selection }),
      ...(onProgress === undefined ? {} : { onProgress: (progress: Progress) => onProgress({ label, ...progress }) })
    }
  }

  if (comfortProfile !== undefined && selection && !selection.some(k => k === 'dh' || k === 'cep' || k === 'cepNr')) {
    throw new TypeError('A comfort profile requires DH, Cep or Cep,nr.')
  }
  function selected(study: Study) {
    return comfortProfile === undefined ? study : withComfortProfile(study, comfortProfile)
  }

  const original = reference.label
  const settings = options(original)
  const baseline = await simulate(selected(compile(reference.input, climate)), settings)
  // The consumer owns the returned report, even if it is edited before the next iteration.
  yield { kind: 'reference', label: original, report: structuredClone(baseline), limits: checkLimits(baseline) }
  for await (const { label, input } of variants) {
    const settings = options(label)
    const result = tryCompile(input, climate)
    if (result.status === 'invalid') {
      yield { kind: 'invalid', label, issues: result.issues }
      continue
    }
    if (comfortProfile !== undefined && result.model.kind !== 'house') {
      yield { kind: 'invalid', label, issues: [{ code: 'UNSUPPORTED_RESIDENTIAL_SCOPE', path: 'installation',
        message: 'A comfort comparison requires an installed house.' }] }
      continue
    }
    const report = await simulate(selected(result.model), settings)
    const change = compare(baseline, report)
    yield { kind: 'variant', label, report, limits: checkLimits(report),
      change: { ...change, reference: original, variant: label } }
  }
}
