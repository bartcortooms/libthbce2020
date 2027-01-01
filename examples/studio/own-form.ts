// The visitor's own house, asked in a few questions. Three come first, and each has an answer from the start: what is
// assumed says so, until it is answered or decided. Nothing is asked twice, and nothing has to be answered.
import { isExample } from './example-house.ts'
import { relevant } from './changes.ts'
import {
  cardOf,
  colourChoices,
  colourKeys,
  colourWords,
  hasColour,
  tonesOf,
  type ColourChoice,
  type ColourKey
} from './colours.ts'
import { field } from './field.ts'
import { drawn, h, show } from './live.ts'
import { fold } from './controls.ts'
import { L, language, n, upper } from './i18n.ts'
import { abandon, accept, adopt, isBlank, onScreen } from './house-list.ts'
import { describe, draw, fromHere, go, state } from './store.ts'
import { correctHouse, described as close, variantHere, variantsNow, varyPlan } from './variant-acts.ts'
import { titleOf } from './variants.ts'
import { palette } from './color.ts'
import { standHouse } from './standing.ts'
import { departments } from './departments.ts'
import {
  allowed,
  asksFloors,
  asksLiving,
  equipmentKeys,
  equipmentWords,
  hasGarage,
  refusal,
  waterBy,
  waterWord
} from './equipment.ts'
import { asksBuffer, bufferOf, hasBuffer } from './buffer.ts'
import { radiatorWater, upstairsOf } from './heated-floors.ts'
import { describedInputs } from './model.ts'
import { titles } from './options.ts'
import {
  answerKeys,
  askedInForm,
  controlRange,
  decide,
  decisions,
  describedBy,
  glassKeys,
  heights,
  lengthKeys,
  limits,
  mostGlass,
  newOwn,
  objection,
  onCompass,
  rounded,
  read,
  sideNames,
  typicalBox,
  typicalDoor,
  typicalGlazing,
  words,
  write,
  zoneFor
} from './own.ts'
import { describedMassing } from './own-massing.ts'
import { howFar } from './estimate.ts'
import { setBackOf } from './own-glass.ts'
import { outsideOf } from './wall-side.ts'
import { shifted, shiftKey, shiftQuestion, wayChoice } from './own-neighbour.ts'
import { planOf, sideWords } from './own-plan.ts'
import { overGarage } from './plan-upper.ts'
import { nearest, Refused } from './plan-house.ts'
import { brought, partOf, withoutPlan, withPart } from './plan-own.ts'
import { garageLine, guessesOf, lostWords, placesWindows, wallsLine, windowsLine } from './plan-summary.ts'
import { tooLowWords } from './figures.ts'
import { chosenFigures } from './results.ts'
import { panesOf } from './pane-words.ts'
import { rangeBox, undecided } from './own-range.ts'
import { asksRecharge, hasTank, hoursOpen, rechargeable, rechargeHours } from './own-water.ts'
import { airLimits } from './air-living.ts'
import { groundQuestions, groundTrouble } from './ground-values.ts'
import { openProducts, productQuestions } from './own-machine.ts'
import { noiseQuestion } from './noise-form.ts'
import { coldOf, garageWords, unitWords } from './equipment-notes.ts'
import { inGarage } from './garage-water.ts'
import { extractWords, onExtract } from './extract-water.ts'
import { mostLiving, reach, wetRooms } from './rooms.ts'
import { openFiles } from './open.ts'
import { phone } from './screen.ts'
import type { WaterWord } from './equipment.ts'
import type { Answer, Answers, Beside, Corner, Decision, Described, Own, SideName, Wet } from './own.ts'
import type { Child } from './dom.ts'
import { isDescribed } from './house-kind.ts'
import type { Inputs, Shutters } from './types.ts'

/** The questions of the house on screen again. */
/** The description: to correct the house, or for the example, which stays what it is, to try another plan. */
export function openMine() {
  if (isExample(state.inputs)) varyPlan()
  else correctHouse()
  scrollTo(0, 0)
}

/** The same, at what is said there of how far an estimate can be from a study. */
export function openMargins() {
  document.querySelector('.exactly')?.removeAttribute('open')
  openMine()
  requestAnimationFrame(() => document.querySelector('.honest')?.scrollIntoView({ block: 'center' }))
}

/** Another house to describe, from the start. */
export function describeNew() {
  adopt({
    origin: 'described',
    name: '',
    content: 'described',
    inputs: describedInputs(newOwn),
    files: {},
    blank: true
  })
  go({ describing: true, drawing: false, panel: '', sheet: '' })
  scrollTo(0, 0)
}

// ---- What an answer does
/** What the last answer moved besides itself, and an answer that was not taken. */
let moved: string[] = [],
  /** A plan that gave way to the short questions, for as long as nothing else is answered. */
  dropped: Own | undefined,
  fault: { key: Answer; words: string } | undefined
/** The equipment that an answer made impossible gives way, and the page says why. */
function follow(before: Inputs, after: Inputs) {
  moved = equipmentKeys
    .filter(key => before[key] !== after[key])
    .map(key => titles(after)[key] + L(' : ', ': ') + equipmentWords(key, after)[0] + '.')
  const why = moved.length && refusal(before)
  if (why) moved.push(why)
}
/** What an answer moved besides itself, in one line. */
export const gaveWay = () => moved.join(' ')
/** A house after an answer, before any equipment gives way. */
function answeredBy(inputs: Inputs, change: (own: Own, inputs: Inputs) => Own, also: Partial<Inputs>) {
  const before = describedBy(inputs).own,
    { own, words } = brought(before, change({ ...before }, inputs)),
    zone = zoneFor(own) === zoneFor(before) ? inputs.zone : zoneFor(own)
  return { inputs: { ...inputs, ...also, zone, own: write(own) }, words }
}
/** The house on screen as it will be once such an answer is given. */
export const wouldGive = (change: (own: Own) => Own) => allowed(answeredBy(state.inputs, change, {}).inputs)
/** Every answer goes this way, from a question or from the plan: into the description, and to the calculation. */
export function give(change: (own: Own, inputs: Inputs) => Own, also: Partial<Inputs> = {}, said?: string) {
  const next = (inputs: Inputs): Inputs => {
    const { inputs: after, words } = answeredBy(inputs, change, also)
    said ??= words
    return after
  }
  // A house that the page cannot calculate is refused here, before anything changes.
  describedBy(next(state.inputs))
  if (state.trial) fromHere()
  fault = undefined
  dropped = undefined
  follow(next(state.inputs), allowed(next(state.inputs)))
  if (said) moved.push(said)
  // The answer on hot water can bring its heating along.
  if (also.heat && also.heat !== state.inputs.heat)
    moved.unshift(titles(state.inputs).heat + L(' : ', ': ') + equipmentWords('heat', next(state.inputs))[0] + '.')
  describe(inputs => allowed(next(inputs)))
}
/** Shows the last answer that was possible again, and why the new one is not taken. */
function refuse(key: Answer, words: string) {
  fault = { key, words }
  draw()
}
/** What `more` adds to a refusal. The reason itself is said even when this fails. */
function added(more: () => string) {
  try {
    return more()
  } catch (error) {
    console.error(error)
    return ''
  }
}
/** Gives an answer, or says at its field why it cannot be, also when the reason is an error that nobody foresaw. */
function orSay(key: Answer, change: (own: Own) => Own, more: () => string = () => '') {
  const before = state.inputs
  try {
    give(change)
  } catch (error) {
    if (error instanceof Refused) return refuse(key, error.message + added(more))
    // Once the answer is taken, what fails is something else than the answer.
    if (state.inputs !== before) throw error
    console.error(error)
    refuse(
      key,
      L(
        'La page n’a pas su prendre cette réponse : l’erreur est de notre côté. La précédente reste.',
        'The page could not take this answer: the error is on our side. The one before stays.'
      )
    )
  }
}
export const answer = (patch: Partial<Answers>) => orSay(Object.keys(patch)[0] as Answer, own => ({ ...own, ...patch }))
/** Back to what the page assumes. */
export const forget = (keys: readonly Answer[]) =>
  orSay(keys[0], own => Object.fromEntries(Object.entries(own).filter(([key]) => !keys.includes(key as Answer))) as Own)

/** An answer that is a setting of the page as well, or that setting back at what the page assumes. */
const settle = (key: Decision, patch: Partial<Inputs>, known: boolean) =>
  give(own => read(decide(write(own), key, known)), patch)

// ---- The questions
type NumberAnswer = Exclude<keyof typeof limits, never>
/** Says that an answer is assumed. One that was given needs no word: an emptied number is assumed again. */
export const assumedMark = () => h('span.assumed', L('supposé', 'assumed'))
export const mark = (own: Own, ...keys: Answer[]) => (keys.some(key => own[key] !== undefined) ? null : assumedMark())
export const question = (label: Child, id: string, field: Child, tag: Child, note?: Child) =>
  h('div.ask', h('label', { for: id }, label), tag, h('span.field', field), note ? h('small', note) : null)
export function number(key: NumberAnswer, answers: Answers, name?: string) {
  const [min, max, step] = limits[key]
  return field(
    'own-' + key,
    {
      type: 'number',
      inputmode: 'decimal',
      min,
      max,
      step,
      'aria-label': name,
      'aria-invalid': fault?.key === key ? 'true' : undefined
    },
    {
      value: answers[key],
      take(_, input) {
        const value = input.valueAsNumber
        if (!input.value && !input.validity.badInput) return forget([key])
        if (!(value >= min && value <= max))
          return refuse(key, L(`De ${n(min, 1)} à ${n(max, 1)}.`, `From ${n(min, 1)} to ${n(max, 1)}.`))
        const wanted = rounded(key, value),
          now = answers[key],
          { own } = describedBy(state.inputs)
        orSay(
          key,
          before => {
            const next = { ...before, [key]: wanted }
            checks[key]?.(next, state.inputs)
            return next
          },
          () => {
            // These say how far it goes themselves.
            if (checks[key]) return ''
            const near = n(
              nearest(now, wanted, to => !objection({ ...own, [key]: rounded(key, to) }), step),
              2
            )
            return wanted > now ? L(` Au plus ${near} ici.`, ` At most ${near} here.`) : L(` Au moins ${near} ici.`, ` At least ${near} here.`) // prettier-ignore
          }
        )
      }
    }
  )
}
export const wrong = (...keys: Answer[]) =>
  fault && keys.includes(fault.key) ? h('small.bad', { role: 'alert' }, fault.words) : null
/** What the plan has answered: words in the place of the field. */
const answered = (label: string, words: Child, note?: Child) =>
  h('div.ask', h('b', label), h('span'), h('span.field', words), note ? h('small', note) : null)
export type Option<Value> = readonly [value: Value, words: string]
export const select = <Key extends Answer>(
  key: Key,
  answers: Answers,
  options: readonly Option<Answers[Key]>[],
  name?: string
) =>
  h(
    'select',
    {
      id: 'own-' + key,
      value: String(answers[key]),
      'aria-label': name,
      onchange: event => answer({ [key]: options[(event.target as unknown as HTMLSelectElement).selectedIndex][0] })
    },
    options.map(([value, words]) => h('option', { value: String(value) }, words))
  )

const openPlan = () => {
  go({ drawing: true, sheet: '' })
  scrollTo(0, 0)
}
/** Back to the short questions. What they cannot say goes with the plan, so the plan can be taken back. */
function dropPlan() {
  const { own } = describedBy(state.inputs)
  give(withoutPlan)
  dropped = own
  draw()
}
/** Chooses the file of a plan. What is wrong with it is said where every file is opened. */
const chooseHome = () => {
  const input = document.createElement('input')
  Object.assign(input, { type: 'file', accept: '.sh3d,.xml', onchange: () => void openFiles([...input.files!]) })
  input.click()
}
/** The way to the plan, beside the questions it takes over. */
const planEntry = ({ plan }: Described) => [
  h(
    'p.withNote.toPlan',
    h(
      'button.second',
      { type: 'button', 'data-key': 'draw-plan', onclick: openPlan },
      plan ? L('Modifier le plan', 'Edit the plan') : L('Dessiner le plan', 'Draw the plan')
    ),
    ' ',
    h('small', L('murs, fenêtres et porte à leur place', 'walls, windows and door in their place'))
  ),
  h(
    'p.withNote.toPlan',
    h(
      'button.second',
      { type: 'button', 'data-key': 'open-plan', onclick: chooseHome },
      L('Ouvrir un plan Sweet Home 3D ou gbXML', 'Open a Sweet Home 3D or gbXML plan')
    ),
    ' ',
    h(
      'small',
      L(
        'fichier .sh3d, ou .xml exporté de Revit ou d’un autre programme, qui reste chez vous',
        '.sh3d file, or .xml exported from Revit or another program, which stays with you'
      )
    )
  ),
  plan
    ? h(
        'p.fromPlan',
        h(
          'button.link',
          { type: 'button', 'data-key': 'drop-plan', onclick: dropPlan },
          L('Revenir aux questions courtes', 'Back to the short questions')
        ),
        lostWords(plan)
      )
    : dropped
      ? h(
          'p.fromPlan',
          L('Le plan est retiré. ', 'The plan is gone. '),
          h(
            'button.link',
            {
              type: 'button',
              'data-key': 'plan-back',
              onclick: () => {
                const kept = partOf(dropped!)
                give(own => withPart(own, kept))
              }
            },
            L('Le reprendre', 'Take it back')
          )
        )
      : null
]
function firstQuestions(described: Described) {
  const { own, answers, plan } = described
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
    plan
      ? answered(L('Murs', 'Walls'), wallsLine(described), L('dehors, selon le plan', 'outside, from the plan'))
      : question(
          L('Largeur × profondeur', 'Width × depth'),
          'own-width',
          [
            number('width', answers),
            ' × ',
            number('depth', answers, L('Profondeur, en mètres', 'Depth, in metres')),
            ' m'
          ],
          mark(own, 'width', 'depth'),
          wrong('width', 'depth') ?? L('dehors, murs compris', 'outside, walls included')
        ),
    question(
      L('Niveaux', 'Storeys'),
      'own-storeys',
      select('storeys', answers, [
        ['one', L('de plain-pied', 'one level')],
        [
          'two',
          plan?.upper
            ? overGarage(plan)
              ? L(
                  'avec un étage qui va sur le garage, selon le plan',
                  'an upper floor that goes over the garage, from the plan'
                )
              : L('avec un étage plus petit, selon le plan', 'a smaller upper floor, from the plan')
            : L('avec un étage', 'a full upper floor')
        ],
        // The page calculates rooms under the slopes for a rectangle only.
        ...(plan && answers.corner !== 'none'
          ? []
          : [['slopes', L('chambres sous les pentes', 'rooms under the slopes')] as const])
      ]),
      mark(own, 'storeys'),
      wrong('storeys')
    ),
    plan?.garage ? answered(L('Garage', 'Garage'), garageLine(plan.garage)) : null,
    plan?.sunspace ? answered(L('Véranda', 'Sunspace'), garageLine(plan.sunspace)) : null,
    ...(plan?.pergolas ?? []).map((item, i) => answered('Pergola' + (i ? ' ' + (i + 1) : ''), garageLine(item)))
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
function shapeQuestions({ own, answers, plan }: Described) {
  const { storeys, corner, roof, front } = answers,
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
          // The plan turns by smaller steps.
          .concat(front % 45 ? [[front, `${bearings()[Math.round(front / 45) % 8]}, ${n(onCompass(front), 1)}°`]] : [])
      ),
      mark(own, 'front')
    ),
    slopes || plan
      ? null
      : question(L('Forme', 'Shape'), 'own-corner', select('corner', answers, corners), mark(own, 'corner')),
    corner === 'none' || plan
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
          mark(own, 'roof'),
          wrong('roof')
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
/** How far the house stands from the joined one on this side: 0 until somebody says so. */
function shiftField(name: SideName, { own, answers }: Described) {
  const key = shiftKey(name),
    now = answers[key]
  return question(
    shiftQuestion(),
    'own-' + key,
    [
      field(
        'own-' + key,
        {
          type: 'number',
          inputmode: 'decimal',
          min: 0,
          max: limits[key][1],
          step: 0.1,
          'aria-invalid': fault?.key === key ? 'true' : undefined
        },
        {
          value: Math.abs(now),
          take(_, input) {
            const value = input.valueAsNumber
            if (!(value >= 0 && value <= limits[key][1]))
              return refuse(key, L(`De 0 à ${limits[key][1]}.`, `From 0 to ${limits[key][1]}.`))
            answer({ [key]: shifted(name, answers, value) })
          }
        }
      ),
      ' m',
      wayChoice(name, answers, `own-${key}-way`, shift => answer({ [key]: shift }))
    ],
    mark(own, key),
    wrong(key)
  )
}
function sideQuestions(described: Described) {
  const { own, answers, plan } = described,
    placed = placesWindows(described),
    names = sideWords(),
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
      most = mostGlass(answers, name, plan)
    return h(
      'fieldset.sideAsk',
      h('legend', upper(names[name])),
      placed
        ? answered(L('Fenêtres', 'Windows'), h('span', windowsLine(name, described)))
        : question(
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
        wrong(beside, away)
      ),
      joined ? shiftField(name, described) : null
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
        ? L(' Les fenêtres de toit se placent sur le plan.', ' Roof windows are placed on the plan.')
        : ''
    )
  ]
}
/** Refuses a living room that these rooms or this stove cannot have. */
function checkLiving(own: Own, inputs: Inputs) {
  const next = { ...inputs, own: write(own) },
    {
      floors,
      answers: { rooms, wet }
    } = describedBy(next),
    most = mostLiving({ rooms, wet, floors })
  if (own.living! > most)
    throw new Refused(
      most === reach
        ? L(`Au plus ${reach} m² : la méthode ne donne pas plus à un seul appareil.`, `At most ${reach} m²: the method gives one appliance no more.`)
        : L(`Au plus ${most} m² ici : il faut de la place pour les autres pièces.`, `At most ${most} m² here: the other rooms need their space.`) // prettier-ignore
    )
  const why = refusal(inputs) ? undefined : refusal(next)
  if (why) throw new Refused(why)
}
const airOf = (own: Own, inputs: Inputs) => {
  const { floors, answers } = describedBy({ ...inputs, own: write(own) })
  return airLimits({ ...answers, floors }, own.baths)
}
/** Refuses bathrooms that this house cannot have beside its living room. The rooms out of reach then give way. */
function checkBaths(own: Own, inputs: Inputs) {
  const { baths } = airOf(own, inputs)
  if ((own.baths ?? 0) > baths.most)
    throw new Refused(
      L(`Au plus ${n(baths.most, 1)} m² ici, à côté du séjour.`, `At most ${n(baths.most, 1)} m² here, beside the living room.`) // prettier-ignore
    )
}
/** Refuses rooms out of reach that this house cannot have, or that leave the unit too many. */
function checkApart(own: Own, inputs: Inputs) {
  const { apart } = airOf(own, inputs)
  if ((own.apart ?? 0) > apart.most)
    throw new Refused(
      L(`Au plus ${n(apart.most, 1)} m² : le reste est le séjour et les salles de bains.`, `At most ${n(apart.most, 1)} m²: the rest is the living room and the bathrooms.`) // prettier-ignore
    )
  if ((own.apart ?? Infinity) < apart.least)
    throw new Refused(
      L(`Au moins ${n(apart.least, 1)} m² : la zone de l’unité a ${reach} m² au plus.`, `At least ${n(apart.least, 1)} m²: the unit can serve ${reach} m² at most.`) // prettier-ignore
    )
}
/** Refuses temperatures that do not go together. */
function checkGround(own: Own) {
  const why = groundTrouble(own)
  if (why) throw new Refused(why)
}
const checks: Partial<Record<NumberAnswer, (own: Own, inputs: Inputs) => void>> = {
  living: checkLiving,
  baths: checkBaths,
  apart: checkApart,
  ...Object.fromEntries(groundQuestions.map(key => [key, checkGround]))
}
/** The rooms around an air unit in the living room, and the heat that this room needs in the cold. */
function airQuestions({ own, answers }: Described, inputs: Inputs) {
  const cold = coldOf(inputs)
  if (!cold) return null
  return [
    question(
      L('Surface des salles de bains', 'Area of the bathrooms'),
      'own-baths',
      [number('baths', answers), ' m²'],
      mark(own, 'baths'),
      wrong('baths') ?? L('leurs radiateurs les chauffent toujours seuls', 'their heaters always heat them alone')
    ),
    question(
      L('Autres pièces chauffées par leurs seuls radiateurs', 'Other rooms heated by their heaters alone'),
      'own-apart',
      [number('apart', answers), ' m²'],
      mark(own, 'apart'),
      wrong('apart') ??
        L(
          `par exemple des chambres loin du séjour ; l’unité sert ${reach} m² au plus`,
          `such as bedrooms far from the living room; the unit serves ${reach} m² at most`
        )
    ),
    question(
      L('Puissance qu’il faut au séjour par grand froid', 'Power the living room needs in deep cold'),
      'own-cold',
      [number('cold', { ...answers, cold: cold.needW }), ' W'],
      mark(own, 'cold'),
      wrong('cold') ??
        (own.cold === undefined
          ? L(
              `sa part, en surface, de ce que la maison perd à ${n(cold.outdoorC, 1)} °C dehors`,
              `its share, by area, of what the house loses at ${n(cold.outdoorC, 1)} °C outside`
            )
          : L(`pour ${n(cold.outdoorC, 1)} °C dehors`, `for ${n(cold.outdoorC, 1)} °C outside`))
    ),
    h('p.withNote', h('small', unitWords(cold)))
  ]
}
/** What the stove or the air unit heats alone. */
const livingQuestion = ({ own, answers, floors }: Described) =>
  question(
    L(
      'Quelle surface fait le séjour, cuisine ouverte comprise ?',
      'How large is the living room, with an open kitchen?'
    ),
    'own-living',
    [number('living', answers), ' m²'],
    mark(own, 'living'),
    wrong('living') ??
      ((own.living ?? 0) > answers.living
        ? L(
            `il reste ${n(mostLiving({ ...answers, floors }), 0)} m² au plus à côté des autres pièces`,
            `beside the other rooms there are ${n(mostLiving({ ...answers, floors }), 0)} m² at most`
          )
        : null)
  )
/** The bathrooms and WCs of a choice, counted. */
function wetWords(wet: Wet) {
  const [withWc, withoutWc, wcs] = wetRooms[wet],
    both = withWc + withoutWc > 1,
    baths = !both
      ? L('une salle de bains', 'one bathroom') + (withWc ? L(' avec WC', ' with a WC') : '')
      : withWc === 2
        ? L('deux salles de bains avec WC', 'two bathrooms with a WC each')
        : L('deux salles de bains', 'two bathrooms') + (withWc ? L(' dont une avec WC', ', one with a WC') : ''),
    // Beside a bathroom that has one, a WC says that it is another.
    apart = withWc ? (wcs > 1 ? L(' séparés', ' apart') : L(' séparé', ' apart')) : ''
  if (!wcs) return baths
  return baths + ', ' + (wcs > 1 ? L('deux WC', 'two WCs') : L('un WC', 'one WC')) + apart
}
/** What heats upstairs beside a heated floor. Where the ground cools it in summer, the calculation knows no radiators. */
function floorsQuestion({ own, answers }: Described, inputs: Inputs) {
  const cooled = inputs.heat === 'ground-cooled',
    heatedFloors = upstairsOf(inputs),
    { departureC } = radiatorWater,
    choices: [Answers['heatedFloors'], string][] = [
      ['radiators', L('par des radiateurs', 'through radiators')],
      ['both', L('par un plancher chauffant', 'through a heated floor')],
      ['slab', L('rien à l’étage, la dalle chauffe tout', 'nothing upstairs, the slab heats all')]
    ]
  return question(
    L('Comment la chaleur arrive-t-elle à l’étage ?', 'How does the heat get upstairs?'),
    'own-heatedFloors',
    select(
      'heatedFloors',
      { ...answers, heatedFloors },
      choices.filter(([choice]) => !cooled || choice !== 'radiators')
    ),
    mark(own, 'heatedFloors'),
    cooled && heatedFloors === 'slab'
      ? L(
          'Avec un plancher rafraîchi l’été, le calcul ne compte pas de radiateurs à l’étage : la dalle donne toute la chaleur.',
          'With a floor cooled in summer the calculation counts no radiators upstairs: the slab gives all the heat.'
        )
      : heatedFloors === 'radiators'
        ? L(
            `L’eau part à ${n(departureC, 1)} °C vers les radiateurs et à 35 °C vers la dalle. La pompe à chaleur fait la plus chaude des deux, donc elle consomme plus qu’avec des planchers partout.`,
            `The water leaves at ${n(departureC, 1)} °C for the radiators and at 35 °C for the slab. The heat pump makes the warmer of the two, so it uses more than with floors everywhere.`
          )
        : null
  )
}
/** What the place and the temperature of the buffer tank change, in words that hold for every house. */
function bufferWords({ setpointC, leastC, place, waterC }: NonNullable<ReturnType<typeof bufferOf>>, own: Own) {
  const floor = waterC < 40
  return [
    (own.bufferC ?? leastC) < leastC
      ? L(
          `Il faut au moins ${leastC} °C : l’eau part à ${n(waterC, 1)} °C vers les pièces. `,
          `It takes at least ${leastC} °C: the water leaves for the rooms at ${n(waterC, 1)} °C. `
        )
      : null,
    setpointC <= waterC + 6
      ? floor
        ? L(
            'Près de la température du plancher, il coûte le moins. À 55 °C, il coûterait beaucoup plus : la pompe à chaleur consommerait plus et le ballon perdrait plus.',
            'Near the temperature of the floor it costs least. At 55 °C it would cost much more: the heat pump would use more and the tank would lose more.'
          )
        : L(
            'Plus il est chaud, plus il coûte : la pompe à chaleur consomme plus et le ballon perd plus.',
            'The warmer it is, the more it costs: the heat pump uses more and the tank loses more.'
          )
      : L(
          `L’eau part à ${n(waterC, 1)} °C vers les pièces. La garder à ${setpointC} °C fait consommer plus à la pompe à chaleur.`,
          `The water leaves for the rooms at ${n(waterC, 1)} °C. Keeping it at ${setpointC} °C makes the heat pump use more.`
        ),
    place === 'outside'
      ? L(
          ' La méthode place la pompe à chaleur et le ballon d’eau chaude au même endroit : leurs pertes ne chauffent plus les pièces.',
          ' The method puts the heat pump and the hot water tank in the same place: their losses no longer warm the rooms.'
        )
      : null
  ]
}
function bufferQuestions({ own, answers }: Described, inputs: Inputs) {
  const buffer = bufferOf(inputs)
  return [
    question(
      L('Un ballon tampon sur le chauffage ?', 'A buffer tank on the heating?'),
      'own-buffer',
      select('buffer', answers, [
        ['none', L('non', 'no')],
        ['inside', L('oui, en zone chauffée', 'yes, in heated rooms')],
        ['outside', L('oui, hors zone chauffée', 'yes, in an unheated space')]
      ]),
      saysBuffer(own) ? null : assumedMark()
    ),
    buffer && [
      question(
        L('Volume du ballon tampon', 'Volume of the buffer tank'),
        'own-bufferLitres',
        [number('bufferLitres', answers), ' L'],
        mark(own, 'bufferLitres'),
        wrong('bufferLitres') ??
          // Only a calculated year tells it. Until then nothing is said.
          (chosenFigures(inputs, state.files, 'cep')?.tooLow ? h('b', tooLowWords()) : null)
      ),
      question(
        L('Température du ballon tampon', 'Temperature of the buffer tank'),
        'own-bufferC',
        [number('bufferC', { ...answers, bufferC: buffer.setpointC }), ' °C'],
        mark(own, 'bufferC'),
        wrong('bufferC') ?? bufferWords(buffer, own)
      )
    ]
  ]
}
function insideQuestions(described: Described, inputs: Inputs) {
  const { own, answers } = described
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
    asksLiving(inputs) ? livingQuestion(described) : null,
    airQuestions(described, inputs),
    asksFloors(inputs) ? floorsQuestion(described, inputs) : null,
    asksBuffer(inputs) ? bufferQuestions(described, inputs) : null,
    question(
      L('Pièces d’eau', 'Wet rooms'),
      'own-wet',
      select(
        'wet',
        answers,
        words.wet.map(wet => [wet, wetWords(wet)])
      ),
      mark(own, 'wet'),
      // The longer ones do not fit in the field: they stand under it in full.
      wetWords(answers.wet).length > 28 ? wetWords(answers.wet) : null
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

/** The same mark for a setting. */
const markSetting = (own: Own, key: Decision) => (own.decided?.includes(key) ? null : assumedMark())
/** The choices of such a setting. Taking one decides it. */
const pick = <Value extends string | boolean>(
  key: Decision,
  now: Value,
  options: readonly Option<Value>[],
  patchOf: (value: Value) => Partial<Inputs>
) =>
  h(
    'select',
    {
      id: 'own-' + key,
      value: String(now),
      onchange: event =>
        settle(key, patchOf(options[(event.target as unknown as HTMLSelectElement).selectedIndex][0]), true)
    },
    options.map(([value, words]) => h('option', { value: String(value) }, words))
  )
function shutterQuestion(own: Own, inputs: Inputs) {
  const { closesOften: often, closesSeldom: seldom } = controlRange,
    lux = (value: number) => n(value, 0)
  return question(
    L('Volets roulants', 'Roller shutters'),
    'own-shutters',
    pick<Shutters>(
      'shutters',
      inputs.shutters,
      [
        [false, L('aucun', 'none')],
        [true, L('à la main', 'by hand')],
        ['motor', L('motorisés', 'motorised')],
        ['auto', L('automatiques', 'automatic')]
      ],
      shutters => ({ shutters })
    ),
    markSetting(own, 'shutters'),
    inputs.shutters === 'auto'
      ? L(
          `Tout dépend de leur réglage. Chaque chiffre est donc donné deux fois : s’ils se ferment souvent (${lux(often.eclimAutoLux)}\u00a0lux, ${often.tophLimHighC}\u00a0°C) et s’ils se ferment rarement (${lux(seldom.eclimAutoLux)}\u00a0lux, ${seldom.tophLimHighC}\u00a0°C).`,
          `It all depends on their setting. So each figure is given twice: if they close often (${lux(often.eclimAutoLux)}\u00a0lux, ${often.tophLimHighC}\u00a0°C) and if they seldom close (${lux(seldom.eclimAutoLux)}\u00a0lux, ${seldom.tophLimHighC}\u00a0°C).`
        )
      : null
  )
}
const colourQuestion = (key: ColourKey, own: Own, inputs: Inputs) =>
  question(
    key === 'wallColour' ? L('Couleur des murs', 'Colour of the walls') : L('Couleur du toit', 'Colour of the roof'),
    'own-' + key,
    pick<ColourChoice>(
      key,
      inputs[key],
      colourChoices(key, inputs).map(choice => [choice, colourWords(key, { ...inputs, [key]: choice })[0]]),
      choice => ({ [key]: choice })
    ),
    markSetting(own, key)
  )
function waterQuestion(own: Own, inputs: Inputs) {
  const free = !own.decided?.includes('heat') && !own.partly?.heat,
    now = waterWord(inputs),
    garage = hasGarage(inputs),
    all: Option<WaterWord>[] = [
      ['same', L('la pompe du chauffage', 'the heating heat pump')],
      ['heat-pump', L('ballon thermodynamique', 'heat pump water heater')],
      ['heat-pump-extract', L('thermodynamique, sur l’air extrait', 'heat pump, on extracted air')],
      ...(garage ? [['heat-pump-garage', L('au garage, thermodynamique', 'in the garage, heat pump')] as const] : []),
      ['tank', L('ballon électrique', 'electric tank')],
      ...(garage ? [['tank-garage', L('au garage, électrique', 'in the garage, electric')] as const] : []),
      ['solar', L('chauffe-eau solaire', 'solar water heater')],
      ['gas', L('gaz', 'gas')]
    ],
    options = all.filter(([word]) => waterBy(word, inputs, free))
  return question(
    L('Eau chaude', 'Hot water'),
    'own-water',
    pick('water', now, options, word => waterBy(word, inputs, free)!),
    markSetting(own, 'water'),
    [
      now === 'gas'
        ? L('sans ballon, supposé', 'no tank, assumed')
        : now === 'solar'
          ? L(
              '4 m² de capteurs vers le sud et ballon de 300 L, supposés',
              '4 m² of collectors facing south and a 300 L tank, assumed'
            )
          : L('ballon de 200 L supposé', '200 L tank, assumed'),
      now !== 'solar' && hasTank(inputs) && !rechargeable(inputs)
        ? L(
            ', chauffé à toute heure : la nuit peut être trop courte',
            ', heated at any time: the night can be too short'
          )
        : null,
      options.length < all.length ? L(' ; selon le chauffage décidé', '; as the decided heating allows') : null,
      inGarage(now) ? ['. ', garageWords(now)] : onExtract(now) ? ['. ', extractWords(inputs.vent, true)] : null
    ]
  )
}
function rechargeQuestion(own: Own, answers: Answers) {
  const { night, day } = rechargeHours
  return question(
    L('Quand le ballon chauffe-t-il ?', 'When does the tank heat?'),
    'own-recharge',
    select('recharge', answers, [
      ['any', L('à toute heure', 'at any time')],
      ['night', L(`la nuit, de ${night[0]} h à ${night[1]} h`, `at night, from ${night[0]}:00 to ${night[1]}:00`)],
      ['day', L(`l’après-midi, de ${day[0]} h à ${day[1]} h`, `in the afternoon, from ${day[0]}:00 to ${day[1]}:00`)]
    ]),
    mark(own, 'recharge'),
    own.recharge === undefined
      ? L(
          'Les images montrent « à toute heure ». La fourchette compte aussi la nuit et l’après-midi.',
          'The pictures show “at any time”. The range counts the night and the afternoon as well.'
        )
      : null
  )
}
/** What the form counts and does not ask, in words. */
const productWords = (inputs: Inputs) => {
  const { solar, light } = typicalGlazing,
    { doorM2, shape } = describedBy(inputs),
    // A kind of glazing on the plan can have values of its own.
    given = Object.values(panesOf(inputs) ?? {}).some(({ solar: sun, light: day }) => sun ?? day),
    back = setBackOf(shape.wallThicknessM, outsideOf(inputs))
  return L(
    `Supposés aussi : un vitrage courant${given ? ' là où le plan ne dit rien d’autre' : ''} (Sw ${n(solar, 2)}, TLw ${n(light, 2)}), placé ${n(back * 100, 0)} cm derrière la face du mur, qui lui fait de l’ombre. Une porte d’entrée de ${n(doorM2, 1)} m² (Ud ${n(typicalDoor.uValue, 1)})${inputs.shutters ? ` et un coffre de volet dans le mur au-dessus de chaque fenêtre (Uc ${n(typicalBox.uValue.inWall, 1)})` : ''}. La porte${inputs.shutters ? ' et les coffres comptent' : ' compte'} avec les murs. Les jonctions entre murs, sols, toit et fenêtres sont supposées courantes.`,
    `Assumed as well: common glazing${given ? ' where the plan says nothing else' : ''} (Sw ${n(solar, 2)}, TLw ${n(light, 2)}), set ${n(back * 100, 0)} cm behind the face of the wall, which shades it. An entrance door of ${n(doorM2, 1)} m² (Ud ${n(typicalDoor.uValue, 1)})${inputs.shutters ? ` and a shutter box in the wall above each window (Uc ${n(typicalBox.uValue.inWall, 1)})` : ''}. The door${inputs.shutters ? ' and the boxes count' : ' counts'} with the walls. The junctions between walls, floors, roof and windows are assumed to be usual ones.`
  )
}

// ---- The form
const roomsOfUnit = ({ heat }: Inputs) => heat === 'air-living'
/** The questions that go with some equipment only. */
const ofEquipment: Partial<Record<Answer, (inputs: Inputs) => boolean>> = {
  living: asksLiving,
  baths: roomsOfUnit,
  apart: roomsOfUnit,
  cold: roomsOfUnit,
  recharge: asksRecharge,
  heatedFloors: asksFloors,
  buffer: inputs => asksBuffer(inputs) && !saysBuffer(describedBy(inputs).own),
  bufferLitres: hasBuffer,
  bufferC: hasBuffer
}
/** The example has no buffer tank, also where a file or a link holds it from before the question. */
const saysBuffer = (own: Own) => own.buffer !== undefined || own.example === true
/** How many values of this house are assumed: answers that nobody gave, and settings that are not decided. */
export function assumed(inputs: Inputs) {
  const described = describedBy(inputs),
    { own, answers, plan } = described,
    // Counted apart: what the plan says, on the plan, and the questions about a product, under its setting.
    elsewhere: readonly string[] = [
      ...productQuestions,
      ...(plan ? lengthKeys : []),
      ...(placesWindows(described) ? glassKeys : [])
    ],
    slopes = answers.storeys === 'slopes'
  const asked = answerKeys.filter(key => {
    // How the roof ends is no question of the form: only the plan offers it, and gables are the usual answer.
    if (key === 'ends' || elsewhere.includes(key)) return false
    const side = sideNames.find(name => key.startsWith(name) && key !== 'front')
    if (side && key.endsWith('Away')) return ['house', 'trees'].includes(answers[`${side}Beside`])
    if (side && key.endsWith('Shift')) return answers[`${side}Beside`] === 'joined'
    if (key in ofEquipment) return ofEquipment[key]!(inputs)
    if (side && key.endsWith('Glass')) return answers[`${side}Beside`] !== 'joined'
    if (key === 'cutWidth' || key === 'cutDepth') return answers.corner !== 'none'
    if (key === 'corner' || key === 'roof') return !slopes
    return key !== 'pitch' || slopes || answers.roof === 'attic'
  })
  return (
    asked.filter(key => own[key] === undefined).length +
    guessesOf(described) +
    openProducts(inputs) +
    decisions.filter(key => relevant(key, inputs) && !own.decided?.includes(key)).length
  )
}
/** Whether the figures of this house are an estimate: it is described, and not the example, whose values are all given. */
export const isEstimate = (inputs: Inputs | undefined) =>
  inputs !== undefined && isDescribed(inputs) && (!isExample(inputs) || assumed(inputs) > 0)
export const assumedWords = (inputs: Inputs) => {
  const count = assumed(inputs)
  return count
    ? L(
        `${count} valeur${count > 1 ? 's' : ''} supposée${count > 1 ? 's' : ''}`,
        `${count} assumed value${count > 1 ? 's' : ''}`
      )
    : L('rien de supposé', 'nothing assumed')
}
const openSettings = (inputs: Inputs) => {
  const count = undecided(inputs).filter(key => !askedInForm.includes(key)).length
  return count
    ? L(`${count} encore supposé${count > 1 ? 's' : ''}.`, `${count} still assumed.`)
    : L('Tout est décidé.', 'All decided.')
}
/** What it is not, said once where the figures are read. The comparison is in docs/any-shape.md. */
const honest = (drawn: boolean, hours: boolean) =>
  h(
    'p.honest',
    L(
      'Une estimation, pas un résultat certifié. Près d’un plafond, elle ne dit pas si la maison passe. ',
      'An estimate, not a certified result. Near a ceiling it does not say whether the house passes. '
    ),
    howFar(drawn, hours),
    L(
      ' Une maison ancienne est jugée ici selon les règles du neuf : ce n’est pas son DPE.',
      ' An older house is judged here by the rules for new ones: this is not its DPE.'
    )
  )
/** The described house standing up, drawn from the answers alone: its storeys, its roof and its windows. */
let facing = -34
export function viewOf(described: Described, inputs: Inputs) {
  const shape = { ...describedMassing(described), shutters: Boolean(inputs.shutters), ...tonesOf(inputs) },
    guess = shape.guess?.windows,
    [width, height] = [480, 300],
    house = standHouse(shape, {
      azimuth: facing,
      // An afternoon between the seasons: it lights the front and one side.
      sun: [50, 28],
      label: L(
        'La maison décrite, vue de l’extérieur. Flèches gauche et droite pour la tourner.',
        'The described house, seen from outside. Left and right arrows turn it.'
      ),
      paint: id => ({
        label: '',
        colour:
          palette[
            id.startsWith('window') ? (guess?.has(Number(id.split(':')[1])) ? 'void' : 'pane') : cardOf(id, shape)
          ]
      }),
      onTurn: next => (facing = next)
    })
  house.size(width, height, { x: 24, y: 8, width: width - 48, height: height - 20 })
  return house.node
}
/** Under a drawn house: what grey means. */
export const greyWords = (described: Described) =>
  Object.values(describedMassing(described).guess ?? {}).some(what => (typeof what === 'boolean' ? what : what.size))
    ? h('p.greyWords', L('En gris : supposé.', 'In grey: assumed.'))
    : null
/** What a change here reaches: the house with all its variants, or one variant. */
function reachOf() {
  const here = variantHere()
  if (here)
    return h(
      'p.ofVariant',
      L('Ce que vous changez ici ne vaut que pour « ', 'What you change here holds for “') +
        (here.given ?? titleOf(state.start!.inputs, state.inputs)) +
        L(' ». La maison reste comme elle est.', '” only. The house stays as it is.')
    )
  const count = variantsNow().length
  if (!count) return null
  return h(
    'p.ofVariant',
    count > 1
      ? L(
          `Vous corrigez la maison elle-même. Ses ${count} variantes suivent.`,
          `You are correcting the house itself. Its ${count} variants follow.`
        )
      : L(
          'Vous corrigez la maison elle-même. Sa variante suit.',
          'You are correcting the house itself. Its variant follows.'
        )
  )
}
/** One element that stays, made when it is first asked for: the tests read this file without a page. */
let form: HTMLElement | undefined
/** The questions, in the place of the picture. */
export function renderForm(root: HTMLElement) {
  form ??= Object.assign(document.createElement('section'), { className: 'house own' })
  const { inputs, files, fig } = state,
    described = describedBy(inputs),
    { own, answers } = described,
    small = phone(),
    sketch = JSON.stringify([write(own), inputs.shutters, inputs.wallColour, inputs.roofColour, language(), small])
  const done = (words: string) =>
    h(
      'button.primary.toYear',
      {
        type: 'button',
        'data-key': 'described',
        onclick: () => {
          accept()
          close()
          go({ describing: false, sheet: '' })
          scrollTo(0, 0)
        }
      },
      words
    )
  show(
    form,
    h(
      'div.ownHead',
      h(
        'h2',
        isExample(inputs)
          ? L('La maison d’exemple', 'The example house')
          : isBlank(onScreen())
            ? L('Décrire votre maison', 'Describe your house')
            : state.variant === undefined
              ? L('Corriger la maison', 'Correct the house')
              : L('Plan et fenêtres de la variante', 'Plan and windows of the variant')
      ),
      h(
        'p',
        isExample(inputs)
          ? L(
              'Changez ce que vous voulez : les trois chiffres suivent.',
              'Change what you like: the three figures follow.'
            )
          : L(
              'Tout a déjà une réponse. Corrigez ce que vous savez : les trois chiffres suivent.',
              'Everything has an answer already. Correct what you know: the three figures follow.'
            ),
        ' ',
        isEstimate(inputs) || !isExample(inputs) ? h('span.assumedCount', assumedWords(inputs) + '.') : null
      ),
      reachOf(),
      isBlank(onScreen())
        ? h(
            'button.link',
            {
              type: 'button',
              'data-key': 'abandon',
              title: L(
                'Rien n’est encore donné : il ne reste rien de cette maison.',
                'Nothing is given yet: nothing stays of this house.'
              ),
              onclick: () => {
                abandon()
                scrollTo(0, 0)
              }
            },
            L('Abandonner', 'Give up')
          )
        : null,
      done(L('Voir les résultats', 'See the results'))
    ),
    h(
      'div.ownPlan',
      h(
        'div.ownViews',
        drawn('plan' + sketch, () => planOf(described)),
        small ? null : drawn('view' + sketch, () => viewOf(described, inputs)),
        greyWords(described)
      ),
      rangeBox({ inputs, files }, fig)
    ),
    h(
      'div.ownAsk',
      moved.length ? h('p.follows', { role: 'status' }, moved.join(' ')) : null,
      h('h3', L('Lieu et taille', 'Place and size')),
      firstQuestions(described),
      planEntry(described),
      fold('more-shape', L('Orientation, forme et toit', 'Orientation, shape and roof'), () =>
        shapeQuestions(described)
      ),
      fold('more-sides', L('Fenêtres et voisins', 'Windows and neighbours'), () => [
        sideQuestions(described),
        noiseQuestion(described, inputs),
        h('small', productWords(inputs))
      ]),
      fold('more-daily', L('Volets, couleurs et eau chaude', 'Shutters, colours and hot water'), () => [
        shutterQuestion(own, inputs),
        colourKeys.filter(key => hasColour(key, inputs)).map(key => colourQuestion(key, own, inputs)),
        waterQuestion(own, inputs),
        asksRecharge(inputs) ? rechargeQuestion(own, answers) : null
      ]),
      fold('more-inside', L('Surface, pièces et altitude', 'Area, rooms and altitude'), () =>
        insideQuestions(described, inputs)
      ),
      small
        ? h(
            'p.withNote.decide',
            h(
              'button.second',
              {
                type: 'button',
                'data-key': 'decide',
                onclick: () => go({ panel: '', sheet: 'house' })
              },
              L('Isolation et équipements', 'Insulation and equipment')
            ),
            ' ',
            h('small', openSettings(inputs))
          )
        : h(
            'p.decide',
            h('b', L('Isolation et équipements', 'Insulation and equipment')),
            L(' : à gauche, dans les réglages. ', ': on the left, in the settings. '),
            openSettings(inputs)
          ),
      isEstimate(inputs) ? honest(Boolean(described.plan), hoursOpen(inputs)) : null
    )
  )
  if (!form.isConnected) root.replaceChildren(form)
}
/** Over the settings of a house with a plan: another one, or other windows, are a change to try like the others. */
export const planActs = () =>
  h(
    'p.exampleActs',
    h(
      'button.second',
      {
        type: 'button',
        'data-key': 'vary-plan',
        onclick: () => {
          varyPlan()
          scrollTo(0, 0)
        }
      },
      L('Plan et fenêtres', 'Plan and windows')
    )
  )
/** In the list of settings: how far what is still assumed can take the figure. */
export const ownSummary = () => h('div.ownHouse', rangeBox({ inputs: state.inputs, files: state.files }, state.fig))
