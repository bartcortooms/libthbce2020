import { declarationFields } from './declaration-fields.js'
import { HouseInputError, type InputIssue } from './input.js'

/** One form an object of a declaration can take. */
interface FieldVariant {
  /** The values of `kind` that select this form. */
  readonly kinds?: readonly string[]
  /** Names of the fields that hold a value, separated by spaces. */
  readonly names: string
  /** Fields that hold an object or a list, with its number in the table. */
  readonly nested: Readonly<Record<string, number>>
  /** Any other name is allowed, as in a catalogue of constructions. Its number in the table, or null for a value. */
  readonly others?: number | null
}
export interface FieldNode {
  readonly items?: number
  readonly variants?: readonly FieldVariant[]
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

function knows(variant: FieldVariant, name: string): boolean {
  return Object.hasOwn(variant.nested, name) || variant.names.split(' ').includes(name)
}

/** Unknown fields, seen from one form of the declaration. */
interface Finding {
  /** Objects whose `kind` this form does not have: another form is meant. */
  readonly otherKinds: number
  readonly paths: readonly string[]
}
const nothing: Finding = { otherKinds: 0, paths: [] }
const together = (findings: readonly Finding[]): Finding => ({
  otherKinds: findings.reduce((sum, { otherKinds }) => sum + otherKinds, 0), paths: findings.flatMap(({ paths }) => paths)
})

/** The form that is meant has the right kinds, then the fewest unknown fields, then those deepest inside. */
function closest(findings: readonly Finding[]): Finding {
  const depth = ({ paths }: Finding) => paths.join('').length
  return findings.reduce((best, found) =>
    (found.otherKinds - best.otherKinds || found.paths.length - best.paths.length || depth(best) - depth(found)) < 0 ? found : best)
}

function inField(value: unknown, path: string, name: string, variants: readonly FieldVariant[]): Finding {
  const owners = variants.filter(variant => knows(variant, name))
  const open = variants.filter(variant => variant.others !== undefined)
  if (owners.length === 0 && open.length === 0) return { otherKinds: 0, paths: [path] }
  const next = owners.length > 0 ? owners.map(variant => variant.nested[name]) : open.map(variant => variant.others)
  // An object can only be meant for a form that holds one here.
  const nodes = next.filter(node => typeof node === 'number')
  return nodes.length === 0 ? nothing : closest(nodes.map(node => inside(value, path, node)))
}

function inside(value: unknown, path: string, number: number): Finding {
  const { items, variants } = declarationFields[number]!
  if (Array.isArray(value)) {
    return items === undefined ? nothing : together(value.map((item, index) => inside(item, path + '[' + index + ']', items)))
  }
  if (!isObject(value) || variants === undefined) return nothing
  const own = (forms: readonly FieldVariant[]) => together(Object.keys(value).filter(name => value[name] !== undefined)
    .map(name => inField(value[name], path === '' ? name : path + '.' + name, name, forms)))
  const meant = variants.filter(({ kinds }) => kinds === undefined || kinds.some(kind => kind === value.kind))
  if (meant.length > 0) return own(meant)
  // An unknown `kind` is for the check of that equipment.
  return together([own(variants), { otherKinds: 1, paths: [] }])
}

/** Only electric heaters have the form for it, so its fields would be called unknown without the reason. */
function refuseSolarWaterElsewhere(input: unknown): void {
  const installation = isObject(input) ? input.installation : undefined
  if (!isObject(installation) || !isObject(installation.domesticHotWater)) return
  if (installation.domesticHotWater.kind !== 'SOLAR_STORAGE' || installation.kind === 'DIRECT_JOULE') return
  throw new HouseInputError([{ code: 'INVALID_DECLARATION', path: 'installation.domesticHotWater.kind',
    message: 'A solar water heater is offered beside electric heaters only (installation.kind DIRECT_JOULE).' }])
}

/**
 * Refuse a field that the declaration does not have. Without this a misspelled optional field changes nothing and
 * nobody is told. Values are checked where they are used.
 */
export function refuseUnknownFields(input: unknown): void {
  refuseSolarWaterElsewhere(input)
  const issues: InputIssue[] = inside(input, '', 0).paths
    .map(path => ({ code: 'INVALID_DECLARATION', path, message: 'Unknown field for this declaration.' }))
  if (issues.length > 0) throw new HouseInputError(issues)
}
