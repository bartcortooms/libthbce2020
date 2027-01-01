// What a visitor sees of a plan that was read from a Sweet Home 3D or gbXML file, beside that plan: in a few lines what was simplified or
// left out, and what the file does not say and only they can know. An answer that changes what counts as the house reads the file
// again. The file itself is never kept: only its walls, rooms, doors and windows, with the house, so that a reload finds them.
import { cross, fold } from './controls.ts'
import type { Child } from './dom.ts'
import { h } from './live.ts'
import { L, language } from './i18n.ts'
import { describedInputs } from './model.ts'
import { describedBy, limits, newOwn, objection, write } from './own.ts'
import { give } from './own-form.ts'
import { boxOf, cm, Refused, refuse } from './plan-house.ts'
import { readHome } from './plan-import-home.ts'
import { planOfDrawing } from './plan-import.ts'
import { homeOfShape } from './plan-import-gbxml.ts'
import { programOf } from './plan-import-spaces.ts'
import { withPlan } from './plan-own.ts'
import { goTo } from './plan-state.ts'
import { onScreen } from './house-list.ts'
import { draw, state } from './store.ts'
import type { GbxmlBuilding } from '../../dist/gbxml/index.js'
import type { Home3D } from './plan-import-home.ts'
import type { PlanImport } from './plan-import.ts'
import type { ImportAnswers, Question } from './plan-import-spaces.ts'
import type { Own, SideName } from './own.ts'
import type { Plan, XY } from './plan-house.ts'

/** Kept with the house, so nothing here is a sentence: those are made again in the language of the page. */
export interface Brief {
  drawing: Home3D
  answers: ImportAnswers
  /** Questions that only lead to a word of advice. */
  noted: Record<string, boolean>
  /** The side of the drawing that is the front. Nobody said so while it is not given. */
  front?: SideName | undefined
  /** What the page was given: a plan that was changed since is not read again. */
  given: Own
  more?: boolean
  closed?: boolean
}
/** Why the last answer was not taken, for this house and in this language. */
let refused: { key: string; words: string; of: Brief; as: string } | undefined
const faultNow = () => (refused && refused.of === here() && refused.as === language() ? refused : undefined)

// ---- From the file to a description
const quarter: Record<SideName, { bearing: number; turn: (p: XY) => XY }> = {
  front: { bearing: 0, turn: p => p },
  right: { bearing: 270, turn: ([x, y]) => [y, -x] },
  back: { bearing: 180, turn: ([x, y]) => [-x, -y] },
  left: { bearing: 90, turn: ([x, y]) => [-y, x] }
}
/** Turns the drawing so that this side is at the bottom, where the page has the front. */
export function turnTo(plan: Plan, side: SideName): Plan {
  if (side === 'front') return plan
  const next = structuredClone(plan),
    floors = [next, ...(next.upper ? [next.upper] : [])]
  for (const floor of floors) floor.pts = floor.pts.map(quarter[side].turn)
  const { x0, y0 } = boxOf(next.pts)
  for (const floor of floors) floor.pts = floor.pts.map(([x, y]) => [cm(x - x0) || 0, cm(y - y0) || 0])
  return next
}
const facingOf = (front: number, from: SideName, to: SideName) =>
  (front + quarter[to].bearing - quarter[from].bearing + 360) % 360
/** The answers that the file gives. The others stay assumed. */
export function ownOf({ plan, facts }: PlanImport, side: SideName = 'front'): Own {
  const { storeys, ceiling, front, roomsM2 } = facts,
    area = roomsM2 === undefined ? 0 : Math.round(roomsM2),
    own = withPlan(
      {
        ...{ storeys, ceiling },
        ...(area >= limits.area[0] && area <= limits.area[1] ? { area } : {}),
        ...(front === undefined ? {} : { front: facingOf(front, 'front', side) })
      },
      turnTo(plan, side)
    ),
    why = objection(own)
  return why ? refuse(why) : own
}
function calculable(drawing: Home3D) {
  try {
    return ownOf(planOfDrawing(drawing))
  } catch (error) {
    // Some reasons say already what to do in the program that drew it.
    if (!(error instanceof Refused) || error.message.includes(programOf(drawing).name)) throw error
    return refuse(
      error.message +
        L(
          ' Vous pouvez la décrire ici en quelques questions, ou dessiner un plan plus simple.',
          ' You can describe it here in a few questions, or draw a simpler plan.'
        )
    )
  }
}
function houseOf(drawing: Home3D, kind: string) {
  const given = calculable(drawing),
    brief: Brief = { drawing, given, answers: {}, noted: {} }
  return { brief, content: kind + ' ' + write(given), inputs: describedInputs({ ...newOwn, ...given }) }
}
/** The house of a `Home.xml`, for the page to open. Throws `Refused` with the reason. */
export const houseOfHome = (xml: string) => houseOf(readHome(xml), 'sweet home')
/** The same for a building read from a gbXML file. */
export const houseOfShape = (building: GbxmlBuilding) => houseOf(homeOfShape(building), 'gbxml')
const here = () => onScreen().brief
/** The house on screen began as a file. */
export const fromFile = () => Boolean(here())
let told: { drawing: Home3D; as: string; result: PlanImport } | undefined
/** What is to be said of the file, read once for each language and answer. */
function resultOf({ drawing, answers }: Brief) {
  const as = language() + JSON.stringify(answers)
  if (told?.drawing !== drawing || told.as !== as) told = { drawing, as, result: planOfDrawing(drawing, answers) }
  return told.result
}

// ---- The answers
const outline = ({ plan, width, depth, corner, cutWidth, cutDepth, storeys }: Own) =>
  JSON.stringify([plan, width, depth, corner, cutWidth, cutDepth, storeys])
const without = (own: Own, keys: readonly string[]) =>
  Object.fromEntries(Object.entries(own).filter(([key]) => !keys.includes(key))) as Own
/** Reads the file again with one more answer. What was said elsewhere on the page stays. */
function again(key: string, patch: Partial<Brief>) {
  const was = here()!,
    { own } = describedBy(state.inputs)
  try {
    if (outline(own) !== outline(was.given))
      refuse(
        L(
          'Le plan a changé depuis. Annulez vos changements, ou rouvrez le fichier, pour répondre ici.',
          'The plan was changed since. Undo your changes, or open the file again, to answer here.'
        )
      )
    const next = { ...was, ...patch },
      given = ownOf(planOfDrawing(next.drawing, next.answers), next.front),
      kept = without(own, [
        ...['plan', 'width', 'depth', 'corner', 'cutWidth', 'cutDepth', 'storeys'],
        ...(own.area === was.given.area ? ['area'] : [])
      ]),
      front =
        own.front === undefined ? {} : { front: facingOf(own.front, was.front ?? 'front', next.front ?? 'front') },
      whole = { ...given, ...kept, ...front },
      why = objection(whole)
    if (why) refuse(why)
    give(() => whole)
    onScreen().brief = { ...next, given: whole }
    refused = undefined
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    refused = { key, words: error.message, of: was, as: language() }
  }
  draw()
}
const note = (patch: Partial<Brief>) => {
  refused = undefined
  Object.assign(here()!, patch)
  draw()
}

// ---- What is on screen
const row = (key: string, words: Child, control: Child, more?: Child) => [
  h('div.planLine', h('span', words), control),
  faultNow()?.key === key ? h('p.bad', { role: 'alert' }, faultNow()!.words) : more ? h('p.planNote', more) : null
]
const yesNo = (key: string, words: string, now: boolean | undefined, act: (yes: boolean) => void) =>
  h(
    'div.seg',
    { role: 'group', 'aria-label': words },
    [true, false].map(yes =>
      h(
        'button',
        {
          type: 'button',
          'data-key': `import-${key}-${yes ? 'yes' : 'no'}`,
          'aria-pressed': String(now === yes),
          onclick: () => act(yes)
        },
        yes ? L('Oui', 'Yes') : L('Non', 'No')
      )
    )
  )
/** A question that the file cannot be read again for: the answer leads to what can be done. */
function advised(key: string, words: string, bad: boolean, advice: string) {
  const now = here()!.noted[key]
  return row(
    key,
    words,
    yesNo(key, words, now, yes => note({ noted: { ...here()!.noted, [key]: yes } })),
    now === bad ? advice : undefined
  )
}
function named() {
  const { name, save } = programOf(here()!.drawing)
  return L(
    `Dans ${name}, dessinez les pièces et nommez-les (« terrasse », « garage »…), ${save}, puis rouvrez le fichier.`,
    `In ${name}, draw the rooms and name them (“terrace”, “garage”…), ${save}, then open the file again.`
  )
}
function asked(question: Question): Child {
  const { answers, drawing } = here()!,
    { name: program, save } = programOf(drawing)
  if (question.kind === 'space') {
    const { key, areaM2, where, counted } = question,
      said = answers.spaces?.[key],
      floor = key.startsWith('up') ? L('à l’étage, ', 'upstairs, ') : '',
      words = L(
        `${areaM2} fermés, sans pièce, ${floor}${where} de votre dessin : dans la maison ?`,
        `${areaM2} closed, without a room, ${floor}${where} of your drawing: in the house?`
      )
    return row(
      key,
      words,
      yesNo(key, words, said, yes =>
        again(key, { answers: { ...answers, spaces: { ...answers.spaces, [key]: yes } } })
      ),
      said !== undefined
        ? undefined
        : counted
          ? L('Comptés en attendant.', 'Counted for now.')
          : L('Pas comptés en attendant : des fenêtres y donnent.', 'Not counted for now: windows look onto them.')
    )
  }
  if (question.kind === 'slopes') {
    const words = L('L’étage est-il sous les pentes du toit ?', 'Is the upper floor under the slopes of the roof?')
    return row(
      'slopes',
      words,
      yesNo('slopes', words, answers.slopes, yes => again('slopes', { answers: { ...answers, slopes: yes } }))
    )
  }
  if (question.kind === 'whole')
    return advised(
      question.key,
      L(
        `Aucune pièce n’est dessinée. Ces ${question.areaM2} sont-ils tous dans la maison ?`,
        `No room is drawn. Are these ${question.areaM2} all in the house?`
      ),
      false,
      named()
    )
  return question.drawn
    ? row(
        'garage',
        L('Le garage est-il isolé, et quel est son toit ?', 'Is the garage insulated, and what is its roof?'),
        h(
          'button.second',
          { type: 'button', 'data-key': 'import-garage', onclick: () => goTo({ chosen: { kind: 'garage' } }) },
          L('Le dire', 'Say it')
        )
      )
    : advised(
        'garage',
        L('Un garage est-il compris dans ces murs ?', 'Is there a garage within these walls?'),
        true,
        L(
          `Il est compté comme chauffé. Dans ${program}, nommez sa pièce « garage », ${save}, puis rouvrez le fichier.`,
          `It is counted as heated. In ${program}, name its room “garage”, ${save}, then open the file again.`
        )
      )
}
function frontRow() {
  const { front } = here()!,
    { own } = describedBy(state.inputs)
  // The neighbours that were given for a side would have to turn too.
  if ((['front', 'back', 'left', 'right'] as const).some(name => own[`${name}Beside`] !== undefined)) return null
  const sides: [SideName, string][] = [
    ['front', L('en bas', 'bottom')],
    ['right', L('à droite', 'right')],
    ['back', L('en haut', 'top')],
    ['left', L('à gauche', 'left')]
  ]
  return row(
    'front',
    h('label', { for: 'import-front' }, L('Dans votre fichier, le devant est', 'In your file, the front is at the')),
    h(
      'select',
      {
        id: 'import-front',
        value: front ?? 'front',
        class: front ? '' : 'guess',
        onchange: event => again('front', { front: event.target.value as SideName })
      },
      sides.map(([value, words], i) =>
        h('option', { value }, words + (i || front ? '' : L(' ? (supposé)', '? (assumed)')))
      )
    )
  )
}
const list = (title: string, lines: readonly string[]) =>
  lines.length
    ? [
        h('h4', title),
        h(
          'ul.plainList',
          lines.map(line => h('li', line))
        )
      ]
    : null
/** Above the rest of the panel, until it is closed. `north` is the line of the panel that asks where the front looks. */
export function importBrief(north: Child): Child[] | undefined {
  const now = here()
  if (!now || now.closed) return
  const { short, questions, simplified, unused, rest } = resultOf(now)
  return [
    h(
      'section.planBrief',
      { 'aria-label': L('Lu dans votre fichier', 'Read from your file') },
      h(
        'div.planHead',
        h('h3', L('Lu dans votre fichier', 'Read from your file')),
        cross(() => note({ closed: true }), 'import-close')
      ),
      short.length
        ? h(
            'ul.plainList',
            short.map(line => h('li', line))
          )
        : null,
      frontRow(),
      north,
      questions.map(asked),
      fold('import-more', L('Tout ce qui a changé ou manque', 'All that changed or is missing'), () => [
        list(L('Simplifié', 'Simplified'), simplified),
        list(L('Laissé de côté', 'Left out'), unused),
        list(L('Supposé', 'Assumed'), rest)
      ])
    )
  ]
}
