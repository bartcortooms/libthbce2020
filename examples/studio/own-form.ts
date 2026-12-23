// The visitor's own house, asked in a few questions. Three come first, and each has an answer from the start: what is
// assumed says so, until it is answered or decided. Nothing is asked twice, and nothing has to be answered.
import { h } from './dom.ts'
import { L, language, n, upper } from './i18n.ts'
import { add, describe, draw, go, show, state } from './store.ts'
import { departments } from './departments.ts'
import { allowed, equipmentKeys, equipmentWords, refusal } from './equipment.ts'
import { describedInputs } from './model.ts'
import { choices, titles } from './options.ts'
import {
  answerKeys,
  decisions,
  describedBy,
  heights,
  limits,
  mostGlass,
  rounded,
  sideNames,
  write,
  zoneFor
} from './own.ts'
import { planOf, sideWords } from './own-plan.ts'
import { rangeBox } from './own-range.ts'
import { phone } from './screen.ts'
import type { Answer, Answers, Beside, Corner, Decision, Own, SideName } from './own.ts'
import type { Child } from './dom.ts'
import type { Inputs } from './types.ts'

/** Opens the described house, the one of before or a new one, with its questions beside the picture. */
export function openMine() {
  const known = state.houses.find(({ origin }) => origin === 'described'),
    id =
      known?.id ?? add({ origin: 'described', name: '', content: 'described', inputs: describedInputs({}), files: {} })
  show(id)
  go({ panel: 'own', sheet: phone() ? 'house' : '' })
}

// ---- What an answer does
/** What the last answer moved besides itself, and an answer that was not taken. */
let moved: string[] = [],
  fault: { key: Answer; words: string } | undefined
/** The equipment that an answer made impossible gives way, and the page says why. */
function follow(before: Inputs, after: Inputs) {
  moved = equipmentKeys
    .filter(key => before[key] !== after[key])
    .map(key => titles(after)[key] + L(' : ', ': ') + equipmentWords(key, after)[0] + '.')
  const why = moved.length && refusal(before)
  if (why) moved.push(why)
}
function give(change: (own: Own, inputs: Inputs) => Own, also: Partial<Inputs> = {}) {
  fault = undefined
  const next = (inputs: Inputs): Inputs => {
    const own = change({ ...describedBy(inputs).own }, inputs),
      zone = zoneFor(own) === zoneFor(describedBy(inputs).own) ? inputs.zone : zoneFor(own)
    return { ...inputs, ...also, zone, own: write(own) }
  }
  follow(next(state.inputs), allowed(next(state.inputs)))
  describe(inputs => allowed(next(inputs)))
}
const answer = (patch: Partial<Answers>) => give(own => ({ ...own, ...patch }))
/** Back to what the page assumes. */
const forget = (keys: readonly Answer[]) =>
  give(own => Object.fromEntries(Object.entries(own).filter(([key]) => !keys.includes(key as Answer))) as Own)

// ---- The questions
type NumberAnswer = Exclude<keyof typeof limits, never>
/** Says that an answer is assumed, or takes a given one back. Both keep the same place. */
const mark = (own: Own, ...keys: Answer[]) =>
  keys.some(key => own[key] !== undefined)
    ? h(
        'button.link.given',
        {
          type: 'button',
          'data-key': 'forget-' + keys[0],
          title: L('Reprendre la valeur supposée', 'Take the assumed value again'),
          'aria-label': L('Reprendre la valeur supposée', 'Take the assumed value again'),
          onclick: () => forget(keys)
        },
        L('supposer', 'assume')
      )
    : h('span.assumed', L('supposé', 'assumed'))
const question = (label: Child, id: string, field: Child, tag: Child, note?: Child) =>
  h('div.ask', h('label', { for: id }, label), tag, h('span.field', field), note ? h('small', note) : null)
function number(key: NumberAnswer, answers: Answers, name?: string) {
  const [min, max, step] = limits[key]
  return h('input', {
    id: 'own-' + key,
    type: 'number',
    inputmode: 'decimal',
    min,
    max,
    step,
    value: answers[key],
    'aria-label': name,
    'aria-invalid': fault?.key === key ? 'true' : undefined,
    onchange: event => {
      const value = event.target.valueAsNumber
      if (value >= min && value <= max) return answer({ [key]: rounded(key, value) })
      fault = { key, words: L(`De ${n(min, 1)} à ${n(max, 1)}.`, `From ${n(min, 1)} to ${n(max, 1)}.`) }
      draw()
    }
  })
}
const wrong = (...keys: Answer[]) =>
  fault && keys.includes(fault.key) ? h('small.bad', { role: 'alert' }, fault.words) : null
type Option<Value> = readonly [value: Value, words: string]
const select = <Key extends Answer>(
  key: Key,
  answers: Answers,
  options: readonly Option<Answers[Key]>[],
  name?: string
) =>
  h(
    'select',
    {
      id: 'own-' + key,
      'aria-label': name,
      onchange: event => answer({ [key]: options[(event.target as unknown as HTMLSelectElement).selectedIndex][0] })
    },
    options.map(([value, words]) => h('option', { value: String(value), selected: value === answers[key] }, words))
  )

function firstQuestions(own: Own, answers: Answers) {
  return [
    question(
      L('Département', 'Department'),
      'own-place',
      select(
        'place',
        answers,
        [...departments].map(([code, name]) => [code, code + ' · ' + name])
      ),
      mark(own, 'place')
    ),
    question(
      L('Largeur × profondeur', 'Width × depth'),
      'own-width',
      [number('width', answers), ' × ', number('depth', answers, L('Profondeur, en mètres', 'Depth, in metres')), ' m'],
      mark(own, 'width', 'depth'),
      wrong('width', 'depth') ?? L('dehors, murs compris', 'outside, walls included')
    ),
    question(
      L('Niveaux', 'Storeys'),
      'own-storeys',
      select('storeys', answers, [
        ['one', L('de plain-pied', 'one level')],
        ['two', L('avec un étage', 'a full upper floor')],
        ['slopes', L('chambres sous les pentes', 'rooms under the slopes')]
      ]),
      mark(own, 'storeys')
    )
  ]
}

const bearings = (): string[] => [
  L('au sud', 'south'),
  L('au sud-ouest', 'south-west'),
  L('à l’ouest', 'west'),
  L('au nord-ouest', 'north-west'),
  L('au nord', 'north'),
  L('au nord-est', 'north-east'),
  L('à l’est', 'east'),
  L('au sud-est', 'south-east')
]
function shapeQuestions(own: Own, answers: Answers) {
  const { storeys, corner, roof } = answers,
    slopes = storeys === 'slopes',
    corners: Option<Corner>[] = [
      ['none', L('rectangle', 'rectangle')],
      ['front-right', L('en L, coin devant à droite en moins', 'L, front right corner missing')],
      ['front-left', L('en L, coin devant à gauche en moins', 'L, front left corner missing')],
      ['back-right', L('en L, coin derrière à droite en moins', 'L, back right corner missing')],
      ['back-left', L('en L, coin derrière à gauche en moins', 'L, back left corner missing')]
    ]
  return [
    question(
      L('Le devant regarde', 'The front faces'),
      'own-front',
      select(
        'front',
        answers,
        bearings()
          .map((words, i): Option<number> => [i * 45, words])
          .filter(([angle]) => !slopes || angle % 90 === 0)
      ),
      mark(own, 'front')
    ),
    slopes
      ? null
      : question(L('Forme', 'Shape'), 'own-corner', select('corner', answers, corners), mark(own, 'corner')),
    corner === 'none'
      ? null
      : question(
          L('Coin en moins', 'Missing corner'),
          'own-cutWidth',
          [
            number('cutWidth', answers),
            ' × ',
            number('cutDepth', answers, L('Profondeur du coin, en mètres', 'Depth of the corner, in metres')),
            ' m'
          ],
          mark(own, 'cutWidth', 'cutDepth'),
          wrong('cutWidth', 'cutDepth')
        ),
    slopes
      ? null
      : question(
          L('Toit', 'Roof'),
          'own-roof',
          select('roof', answers, [
            ['attic', L('en pente, combles perdus', 'pitched, unheated attic')],
            ['flat', L('plat', 'flat')]
          ]),
          mark(own, 'roof')
        ),
    slopes || roof === 'attic'
      ? question(
          L('Pente du toit', 'Roof pitch'),
          'own-pitch',
          [number('pitch', answers), ' °'],
          mark(own, 'pitch'),
          wrong('pitch')
        )
      : null,
    question(
      L('Hauteur sous plafond', 'Ceiling height'),
      'own-ceiling',
      [number('ceiling', answers), ' m'],
      mark(own, 'ceiling'),
      wrong('ceiling')
    )
  ]
}
function sideQuestions(own: Own, answers: Answers) {
  const names = sideWords(),
    kinds: Option<Beside>[] = [
      ['open', L('rien de proche', 'nothing near')],
      ['joined', L('maison accolée', 'joined house')],
      ['house', L('maison à…', 'house at…')],
      ['trees', L('arbres à…', 'trees at…')]
    ]
  const row = (name: SideName) => {
    const [glass, beside, away] = [`${name}Glass`, `${name}Beside`, `${name}Away`] as const,
      kind = answers[beside],
      joined = kind === 'joined',
      most = mostGlass(answers, name)
    return h(
      'fieldset.sideAsk',
      h('legend', upper(names[name])),
      question(
        L('Fenêtres', 'Windows'),
        'own-' + glass,
        joined ? L('aucune', 'none') : [number(glass, answers), ' m²'],
        joined ? null : mark(own, glass),
        wrong(glass) ??
          (!joined && (own[glass] ?? 0) > most
            ? L(`ce mur en prend ${n(most, 1)} m² au plus`, `this wall takes ${n(most, 1)} m² at most`)
            : null)
      ),
      question(
        L('À côté', 'Beside it'),
        'own-' + beside,
        [
          select(beside, answers, kinds),
          kind === 'house' || kind === 'trees'
            ? [' ', number(away, answers, L('Distance, en mètres', 'Distance, in metres')), ' m']
            : null
        ],
        mark(own, beside),
        wrong(away)
      )
    )
  }
  return [
    sideNames.map(row),
    h(
      'small',
      L(
        `Une maison voisine est comptée à ${heights.house} m de haut, des arbres à ${heights.trees} m, sans feuilles l’hiver.`,
        `A neighbouring house counts as ${heights.house} m high, trees as ${heights.trees} m, bare in winter.`
      ),
      answers.storeys === 'slopes'
        ? L(' Les fenêtres de toit ne sont pas comptées.', ' Roof windows are not counted.')
        : ''
    )
  ]
}
function insideQuestions(own: Own, answers: Answers) {
  return [
    question(
      L('Surface habitable', 'Living area'),
      'own-area',
      [number('area', answers), ' m²'],
      mark(own, 'area'),
      wrong('area') ??
        ((own.area ?? 0) > answers.area
          ? L(`ces murs en contiennent ${n(answers.area, 0)} au plus`, `these walls hold ${n(answers.area, 0)} at most`)
          : null)
    ),
    question(
      L('Pièces principales', 'Main rooms'),
      'own-rooms',
      select(
        'rooms',
        answers,
        [2, 3, 4, 5, 6, 7].map(count => [count, String(count)])
      ),
      mark(own, 'rooms'),
      L('séjour et chambres', 'living room and bedrooms')
    ),
    question(
      L('Pièces d’eau', 'Wet rooms'),
      'own-wet',
      select('wet', answers, [
        ['shared', L('une salle de bains avec WC', 'one bathroom with a WC')],
        ['one', L('une salle de bains, un WC', 'one bathroom, one WC')],
        ['two', L('deux salles de bains, un WC', 'two bathrooms, one WC')],
        ['two-two', L('deux salles de bains, deux WC', 'two bathrooms, two WCs')]
      ]),
      mark(own, 'wet')
    ),
    question(
      L('Altitude', 'Altitude'),
      'own-altitude',
      select('altitude', answers, [
        ['low', L('jusqu’à 400 m', 'up to 400 m')],
        ['middle', L('de 400 à 800 m', '400 to 800 m')],
        ['high', L('plus de 800 m', 'above 800 m')]
      ]),
      mark(own, 'altitude')
    )
  ]
}

// ---- What is decided
/** The same settings as those of the list. Here they say whether the visitor knows them. */
function decision(key: Decision, own: Own, inputs: Inputs) {
  const list = choices(key, inputs),
    known = own.decided?.includes(key),
    now = list.find(item => item.now)!
  const decide = (at: number) =>
    give(
      ({ decided = [], ...rest }) => ({
        ...rest,
        decided: at < 0 ? decided.filter(item => item !== key) : [...new Set([...decided, key])]
      }),
      at < 0 ? {} : list[at].patch
    )
  return h(
    'div.ask.wide',
    h('label', { for: 'own-is-' + key }, titles(inputs)[key]),
    h(
      'select',
      {
        id: 'own-is-' + key,
        class: known ? '' : 'open',
        onchange: event => decide((event.target as unknown as HTMLSelectElement).selectedIndex - 1)
      },
      h('option', { value: '', selected: !known }, L('supposé : ', 'assumed: ') + now.words[0]),
      list.map(item =>
        h('option', { value: item.id, selected: known && item.now, disabled: Boolean(item.blocked) }, item.words[0])
      )
    )
  )
}

// ---- The form
/** How many values of this house are assumed: answers that nobody gave, and settings that are not decided. */
export function assumed(inputs: Inputs) {
  const { own, answers } = describedBy(inputs),
    slopes = answers.storeys === 'slopes'
  const asked = answerKeys.filter(key => {
    const side = sideNames.find(name => key.startsWith(name) && key !== 'front')
    if (side && key.endsWith('Away')) return ['house', 'trees'].includes(answers[`${side}Beside`])
    if (side && key.endsWith('Glass')) return answers[`${side}Beside`] !== 'joined'
    if (key === 'cutWidth' || key === 'cutDepth') return answers.corner !== 'none'
    if (key === 'corner' || key === 'roof') return !slopes
    return key !== 'pitch' || slopes || answers.roof === 'attic'
  })
  return (
    asked.filter(key => own[key] === undefined).length + decisions.filter(key => !own.decided?.includes(key)).length
  )
}
export const assumedWords = (inputs: Inputs) => {
  const count = assumed(inputs)
  return count
    ? L(
        `${count} valeur${count > 1 ? 's' : ''} supposée${count > 1 ? 's' : ''}`,
        `${count} assumed value${count > 1 ? 's' : ''}`
      )
    : L('rien de supposé', 'nothing assumed')
}
const unfolded = new Set<string>()
const more = (key: string, title: string, body: Child) =>
  h(
    'details.more',
    {
      open: unfolded.has(key),
      // The answer of a question can draw the form again before the browser tells that this part was opened.
      onclick: event => {
        if (!(event.target as Element).closest('summary')) return
        if (!unfolded.delete(key)) unfolded.add(key)
      }
    },
    h('summary', { 'data-key': 'more-' + key }, title),
    body
  )
/** What it is not, said once where the figures are read. The comparison is in docs/any-shape.md. */
const honest = () =>
  h(
    'p.honest',
    L(
      'Une estimation, pas un résultat certifié. Pour les maisons neuves de cinq dossiers réels, décrites de cette façon, le Bbio s’est écarté de celui de l’étude jusqu’à 30 % environ, vers le haut ou vers le bas : près d’un plafond, il ne dit pas si la maison passe. Une maison ancienne est jugée ici selon les règles du neuf d’aujourd’hui : ce n’est pas son DPE.',
      'An estimate, not a certified result. For the new houses of five real projects, described this way, the Bbio was up to about 30% away from the one in the study, above or below: near a ceiling, it does not say whether the house passes. An older house is judged here by today’s rules for new ones: this is not its DPE.'
    )
  )
let last: { name: string; node: HTMLElement } | undefined
/**
 * The questions. New figures only draw the range again: a field that is being filled in, or a list that is open, stays.
 */
export function ownForm() {
  const { inputs, files, fig } = state,
    { own, answers, shape } = describedBy(inputs),
    small = phone(),
    range = rangeBox({ inputs, files }, fig),
    name = JSON.stringify([inputs, language(), small, fault, moved, unfolded.size === 0 && !last])
  if (last?.name === name && last.node.isConnected) {
    last.node.querySelector('.reach')!.replaceWith(range)
    return last.node
  }
  const node = h(
    'section.house.own',
    h(
      'button.back',
      { type: 'button', onclick: () => go({ panel: '' }) },
      '‹ ' + L('Tous les réglages', 'All settings')
    ),
    h('h2', L('Décrire ma maison', 'Describe my house')),
    // The sheet of a phone is low: the questions come first there.
    small ? null : planOf(answers, shape),
    firstQuestions(own, answers),
    small ? planOf(answers, shape) : null,
    moved.length ? h('p.follows', { role: 'status' }, moved.join(' ')) : null,
    range,
    more('shape', L('Orientation, forme et toit', 'Orientation, shape and roof'), shapeQuestions(own, answers)),
    more('sides', L('Fenêtres et voisins', 'Windows and neighbours'), sideQuestions(own, answers)),
    more('inside', L('Surface, pièces et altitude', 'Area, rooms and altitude'), insideQuestions(own, answers)),
    more(
      'decided',
      L('Isolation et équipements', 'Insulation and equipment'),
      decisions.map(key => decision(key, own, inputs))
    ),
    honest()
  )
  last = { name, node }
  return node
}
/** In the list of settings: what is still assumed, the range, and the way back to the questions. */
export const ownSummary = () =>
  h(
    'div.ownHouse',
    rangeBox({ inputs: state.inputs, files: state.files }, state.fig),
    h(
      'button.second.wide',
      { type: 'button', 'data-key': 'own', onclick: () => go({ panel: 'own' }) },
      L('Modifier la description', 'Edit the description'),
      h('small', assumedWords(state.inputs))
    )
  )
export const describeButton = () =>
  h(
    'button.second.wide',
    { type: 'button', 'data-key': 'own', onclick: openMine },
    L('Décrire ma maison', 'Describe my house')
  )
