import type { ResidentialUnsupportedReason as Reason } from './method/authoring/residential-evaluation-types.js'
import { requirePlainInstallationData } from './method/composition/compose-residential.js'
import { InstallationCompositionError } from './method/composition/components.js'
import { ConsumerInputError } from './method/composition/consumer-input.js'

export interface InputIssue {
  readonly code: string
  readonly path: string
  readonly message: string
  readonly componentId?: string
}

/** Expected declaration failures only. Unexpected engine faults are never labelled as bad user input. */
export class HouseInputError extends TypeError {
  readonly issues: readonly InputIssue[]
  constructor(issues: readonly InputIssue[], cause?: unknown) {
    super(issues.map(({ path, message }) => path + ' · ' + message).join('\n'), { cause })
    this.name = 'HouseInputError'
    this.issues = issues
  }
}

export function invalid(path: string, message: string, cause?: unknown): never {
  throw new HouseInputError([{ code: 'INVALID_DECLARATION', path, message }], cause)
}

export function issues(reasons: readonly Reason[]): InputIssue[] {
  return reasons.flatMap(({ code, inputPaths, message }) => inputPaths.map(path => ({ code, path, message })))
}

export function guarded<T>(execute: () => T): T {
  try {
    return execute()
  } catch (error) {
    if (error instanceof InstallationCompositionError) {
      throw new HouseInputError(error.inputPaths.map(path => ({ path, code: error.code, message: error.message })), error)
    }
    if (error instanceof ConsumerInputError) throw new HouseInputError(issues(error.reasons), error)
    throw error
  }
}

/** Validate descriptors before reading any field or asking structuredClone to visit it. */
export function snapshot<T>(value: T, path: string): T {
  requirePlainInstallationData(value, path)
  if (value === null || typeof value !== 'object' || Array.isArray(value)) invalid(path, 'Expected a plain object.')
  return structuredClone(value)
}

export function requireKeys(input: object, allowed: readonly string[], path?: string) {
  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) invalid(path === undefined ? key : path + '.' + key, 'Unexpected declaration field.')
  }
}

export function rejectAuthoring(reasons: readonly {
  inputPath: string, message: string, code?: string, componentId?: string
}[]): never {
  throw new HouseInputError(reasons.map(reason => ({
    code: reason.code === undefined ? 'INVALID_DECLARATION' : reason.code,
    path: reason.inputPath, message: reason.message,
    ...(reason.componentId === undefined ? {} : { componentId: reason.componentId })
  })))
}
