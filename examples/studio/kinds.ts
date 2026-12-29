// Some settings are chosen in two steps: first the kind, such as a heat pump, then what is asked about that kind, such as
// where it takes its heat. Every version stays one choice of the calculation. This file only says how to find it.
import { isExample } from './example-house.ts'
import { L } from './i18n.ts'
import { choices, possible } from './options.ts'
import { decide, describedBy, read, write } from './own.ts'
import { isDescribed } from './house-kind.ts'
import type { Decision } from './own.ts'
import type { Choice, Offered } from './options.ts'
import type { Heat, Inputs, Shutters, Water } from './types.ts'

/** The kind of a version, then its answer to each question in turn. */
type Path = readonly [kind: string, ...answers: string[]]
const heats: Record<Heat, Path> = {
  pump: ['pump', 'air', 'radiators'],
  'pump-default': ['pump', 'air', 'radiators-default'],
  'pump-reset': ['pump', 'air', 'radiators-reset'],
  floor: ['pump', 'air', 'floor'],
  'floor-default': ['pump', 'air', 'floor-default'],
  air: ['pump', 'air', 'units', 'house'],
  'air-living': ['pump', 'air', 'units', 'living'],
  ground: ['pump', 'ground', 'radiators'],
  'ground-floor': ['pump', 'ground', 'floor', 'warm'],
  'ground-cooled': ['pump', 'ground', 'floor', 'cooled'],
  gas: ['gas'],
  pellet: ['stove', 'pellet'],
  logs: ['stove', 'logs'],
  panels: ['electric', 'plain'],
  'panels-certified': ['electric', 'certified']
}
const waters: Record<Water, Path> = {
  same: ['same'],
  'heat-pump': ['heat-pump', 'outdoor', 'house'],
  'heat-pump-extract': ['heat-pump', 'extract'],
  'heat-pump-garage': ['heat-pump', 'outdoor', 'garage'],
  'heat-pump-only': ['heat-pump', 'outdoor', 'bare'],
  tank: ['tank', 'house'],
  'tank-garage': ['tank', 'garage'],
  solar: ['solar'],
  gas: ['gas']
}
const shutters = (value: Shutters): Path =>
  !value ? ['no'] : ['yes', value === true ? 'hand' : value === 'motor' ? 'motor' : 'auto']
const twoSteps = ['heat', 'water', 'shutters'] as const
type TwoSteps = (typeof twoSteps)[number]
export const hasKinds = (key: Offered): key is TwoSteps => (twoSteps as readonly Offered[]).includes(key)
const pathOf = (key: TwoSteps, inputs: Inputs): Path =>
  key === 'heat' ? heats[inputs.heat] : key === 'water' ? waters[inputs.water] : shutters(inputs.shutters)

/** The name of a kind that has several versions. A kind with one version has the name of that version. */
const kindNames = (): Record<string, string> => ({
  'heat pump': L('pompe à chaleur', 'heat pump'),
  'heat stove': L('poêle à bois', 'wood stove'),
  'heat electric': L('radiateurs électriques', 'electric heaters'),
  'water heat-pump': L('chauffe-eau thermodynamique', 'heat pump water heater'),
  'water tank': L('ballon électrique', 'electric tank'),
  'shutters yes': L('oui', 'yes')
})
/** What is asked about a kind, by its place in the path, and the words of each answer. */
const asked = (): Record<string, [question: string, names: Record<string, string>]> => {
  const where: [string, Record<string, string>] = [
    L('Où est le ballon', 'Where the tank is'),
    {
      house: L('dans la maison', 'in the house'),
      garage: L('dans le garage', 'in the garage'),
      bare: L('dans la maison, sans appoint', 'in the house, no backup')
    }
  ]
  return {
    'heat pump 1': [
      L('Source de chaleur', 'Heat source'),
      { air: L('air extérieur', 'outside air'), ground: L('sol', 'the ground') }
    ],
    'heat pump 2': [
      L('Elle chauffe par', 'It heats through'),
      {
        radiators: L('radiateurs', 'radiators'),
        'radiators-default': L('radiateurs, sans certificat', 'radiators, no certificate'),
        'radiators-reset': L('radiateurs, loi d’eau', 'radiators, outdoor reset'),
        floor: L('plancher chauffant', 'heated floor'),
        'floor-default': L('plancher chauffant, sans certificat', 'heated floor, no certificate'),
        units: L('unités à air', 'air units')
      }
    ],
    'heat pump 3 units': [
      L('Unités à air', 'Air units'),
      { house: L('toute la maison', 'whole house'), living: L('séjour seulement', 'living room only') }
    ],
    'heat pump 3 floor': [
      L('Le plancher l’été', 'The floor in summer'),
      {
        warm: L('pas de rafraîchissement', 'no cooling'),
        cooled: L('rafraîchi par le sol', 'cooled by the ground')
      }
    ],
    'heat stove 1': [L('Combustible', 'Fuel'), { pellet: L('granulés', 'pellets'), logs: L('bûches', 'logs') }],
    'heat electric 1': [
      'Thermostat',
      { plain: L('sans certificat', 'no certificate'), certified: L('certifié', 'certified') }
    ],
    'water heat-pump 1': [
      L('Source de chaleur', 'Heat source'),
      { outdoor: L('air extérieur', 'outside air'), extract: L('air extrait de la maison', 'air leaving the house') }
    ],
    'water heat-pump 2': where,
    'water tank 1': where,
    'shutters yes 1': [
      L('Commande', 'Control'),
      { hand: L('à la main', 'by hand'), motor: L('motorisés', 'motorised'), auto: L('automatiques', 'automatic') }
    ]
  }
}

interface Version extends Choice {
  path: Path
}
const versions = (key: TwoSteps, inputs: Inputs, all: Choice[]): Version[] =>
  all.map(item => ({ ...item, path: pathOf(key, { ...inputs, ...item.patch }) }))
const startsAs = (path: Path, other: Path, length: number) =>
  other.slice(0, length).every((step, i) => step === path[i])
/** Of several versions, the one that keeps most of the answers in `path`. One that can be calculated goes first. */
const closest = (list: Version[], path: Path) => {
  const cost = (item: Version) =>
    (item.blocked ? 100 : 0) - item.path.filter((step, i) => step === path[i]).length * 2 - (item.now ? 1 : 0)
  return list.toSorted((a, b) => cost(a) - cost(b))[0]
}
/** One question about the kind on screen. */
export interface Question {
  /** Its place in the path. */
  at: number
  question: string
  /** Nobody has said it of this described house. */
  assumed: boolean
  answers: (Choice & { name: string; on: boolean })[]
}
/** The questions about the kind of `seen`, the house on screen. `inputs` is the house before the change. */
export function questionsOf(key: Offered, inputs: Inputs, seen: Inputs = inputs): Question[] {
  if (!hasKinds(key)) return []
  const list = versions(key, inputs, choices(key, inputs)),
    path = pathOf(key, seen),
    known = knownOf(key, seen),
    all = asked()
  return path.flatMap((step, at) => {
    const beside = at ? list.filter(item => startsAs(path, item.path, at) && item.path[at]) : [],
      steps = [...new Set(beside.map(item => item.path[at]))],
      [question, names] = all[[key, path[0], at, ...(at > 2 ? [path[2]] : [])].join(' ')] ?? []
    if (steps.length < 2 || !question || !names) return []
    const answers = steps.map(id => ({
      ...closest(
        beside.filter(item => item.path[at] === id),
        path
      ),
      id: at + id,
      name: names[id],
      on: id === step
    }))
    return [{ at, question, assumed: !known.includes(at), answers }]
  })
}
/** The kinds as choices: the one on screen as it is, and each other one in its first version that can be calculated. */
export function kindsOf(key: Offered, inputs: Inputs, seen: Inputs = inputs): Choice[] {
  const all = choices(key, inputs)
  if (!hasKinds(key)) return all
  const list = versions(key, inputs, all),
    path = pathOf(key, seen)
  return [...new Set(list.map(item => item.path[0]))].map(kind => {
    const item = closest(
        list.filter(other => other.path[0] === kind),
        path
      ),
      after = { ...inputs, ...item.patch },
      version = questionsOf(key, inputs, after).map(({ answers }) => answers.find(({ on }) => on)!.name)
    return {
      ...item,
      id: kind,
      words: [
        version.length ? kindNames()[key + ' ' + kind] : item.words[0],
        // A version that nobody chose says which one its figures are of.
        kind === path[0] || !version.length ? item.words[1] : version.join(', ')
      ]
    }
  })
}
/** The setting of this house as one phrase: its kind, what was said about it, and what is assumed. */
export function phraseOf(key: Offered, inputs: Inputs): { kind: string; said: string; assumed: string } | undefined {
  if (!hasKinds(key)) return undefined
  const questions = questionsOf(key, inputs)
  if (!questions.length) return undefined
  const words = (assumed: boolean) =>
    questions
      .filter(item => item.assumed === assumed)
      .map(({ answers }) => answers.find(({ on }) => on)!.name)
      .join(', ')
  return { kind: kindNames()[key + ' ' + pathOf(key, inputs)[0]], said: words(false), assumed: words(true) }
}

// ---- What was said of a described house
const everything = [0, 1, 2, 3]
/** Whether an answer can be left open: only in a house that the visitor describes. The example is known in full. */
export const canAssume = (inputs: Inputs) => isDescribed(inputs) && !isExample(inputs)
/** The places in the path that are known. */
export function knownOf(key: Offered, inputs: Inputs): readonly number[] {
  if (!canAssume(inputs)) return everything
  const { decided, partly } = describedBy(inputs).own
  return decided?.includes(key as Decision) ? everything : (partly?.[key as Decision] ?? [])
}
/** The description once the question at `at` is answered with `after`. Another kind starts with none of its questions answered. */
export function answered(key: TwoSteps, seen: Inputs, after: Inputs, at: number): string {
  const [from, to] = [pathOf(key, seen), pathOf(key, after)],
    kept = at ? knownOf(key, seen).filter(i => from[i] === to[i]) : [],
    known = [...new Set([0, at, ...kept])].filter(i => i < to.length).toSorted(),
    open = questionsOf(key, after).some(question => !known.includes(question.at)),
    own = read(decide(seen.own, key, !open))
  return write(open ? { ...own, partly: { ...own.partly, [key]: known } } : own)
}
/** The choices that a described house can still turn out to have: those that go with what is known of it. */
export function stillOpen(key: Offered, inputs: Inputs): Choice[] {
  const list = possible(key, inputs)
  if (!hasKinds(key)) return list
  const path = pathOf(key, inputs),
    known = knownOf(key, inputs)
  return versions(key, inputs, list).filter(item => known.every(i => item.path[i] === path[i]))
}
