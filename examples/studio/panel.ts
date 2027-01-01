// One setting with its choices: what each gives, why some cannot be taken, and the exact value. A choice is tried at once.
import { rules } from './rules.ts'
import { loweredToday } from './lowered-weather.ts'
import { isExample } from './example-house.ts'
import { placedFans, typicalFan } from './fans.ts'
import { hasColour } from './colours.ts'
import { useEffect, useRef, useState } from 'preact/hooks'
import { h, part } from './live.ts'
import type { VNode } from 'preact'
import { L, fixed, inFull, lower, n, rich, upper } from './i18n.ts'
import { attempt, change, describe, go, goOn, shown, startOf, state, yearBefore } from './store.ts'
import { lossNames, monthsIn } from './budget.ts'
import { changesBetween, inertiaNames, relevant } from './changes.ts'
import { sideReason } from './side-reason.ts'
import { classWith, isLight, outsideOf } from './wall-side.ts'
import { hasJoint, usual } from './own-junctions.ts'
import { readPsi } from './psi.ts'
import { firstOf } from './variants.ts'
import { lossOf } from './losses.ts'
import { sizeOffer } from './equipment.ts'
import { oldWindows } from './glazing.ts'
import { countsOf, countWords, panesOf, withPaneU } from './pane-words.ts'
import { paneKeys } from './panes.ts'
import { groundForm } from './ground-form.ts'
import { exchangerForm } from './exchanger-form.ts'
import { machineForm } from './machine-form.ts'
import { rangeOf } from './ranges.ts'
import { exacts, titles, wordsFor } from './options.ts'
import { answered, canAssume, hasKinds, kindsOf, knownOf, questionsOf } from './kinds.ts'
import { phone } from './screen.ts'
import { computed, digits, mains, names, tightest, tooLowWords } from './figures.ts'
import { between, endsFor } from './ends.ts'
import { drop, dropSoon, hold, letGo } from './hand.ts'
import { shownFigures } from './results.ts'
import { isSection, largestBay } from './model.ts'
import { inCentimetres, resistanceOf, whatRCounts, whichIsBetter } from './insulation.ts'
import { decide, decisions, describedBy, typicalGlazing } from './own.ts'
import { openMine } from './own-form.ts'
import { noteUnder } from './equipment-notes.ts'
import { junctionRows } from './junctions.ts'
import type { Child } from './dom.ts'
import type { Path } from './budget.ts'
import type { Decision } from './own.ts'
import type { Choice, Exact, Offered } from './options.ts'
import { isDeclaration, isDescribed } from './house-kind.ts'
import type { Figure, Figures, Future, Inputs, NeedRun, Patch, Setting, WeatherFiles } from './types.ts'

/** The arrows go from choice to choice, and Enter or the space bar takes one: each is a year to calculate. */
interface Radios {
  name: string
  current: number
  option: (tab: number) => VNode[]
  /** What is chosen and its value, for the row of a phone. */
  chosen: string
  /** Why a choice cannot be taken, or what else it changes. The row has no room for it in the choice itself. */
  notes: readonly (string | undefined)[]
}
/** The names over the three figures of each choice. */
const cellHead = () =>
  h(
    'div.cellHead',
    { 'aria-hidden': 'true' },
    mains.map(k => h('span', { class: k === state.fig ? 'on' : '' }, names()[k].short))
  )
const Radios = ({ name, current, option, chosen, notes }: Radios) => {
  const [at, stand] = useState(current),
    // On a phone the choices stand in one row, with the figure on screen, so that the picture and the answer fit beside.
    [all3, spread] = useState(false),
    row = phone() && !all3,
    // One that cannot be taken says why when it is pressed.
    [pressed, press] = useState<number>(),
    note = row && notes[pressed ?? current],
    group = useRef<HTMLDivElement>(null)
  useEffect(() => {
    stand(current)
    press(undefined)
  }, [current])
  useEffect(() => {
    const box = group.current,
      on = box?.querySelector<HTMLElement>('[aria-checked="true"]')
    if (row && box && on) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2
  }, [current, row])
  const which = (event: MouseEvent) => {
    const all = [...(event.currentTarget as HTMLElement).querySelectorAll('[role="radio"]')],
      at = all.indexOf((event.target as HTMLElement).closest('[role="radio"]')!)
    press(at < 0 ? undefined : at)
  }
  const walk = (event: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key as 'ArrowUp']
    if (!by) return
    event.preventDefault()
    const all = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="radio"]')],
      next = (all.indexOf(document.activeElement as HTMLElement) + by + all.length) % all.length
    stand(next)
    all[next].focus()
  }
  return [
    row ? null : cellHead(),
    h(
      'div',
      {
        ref: group,
        class: row ? 'choiceRow' : '',
        role: 'radiogroup',
        'aria-label': name,
        onkeydown: walk,
        onclick: which
      },
      option(at)
    ),
    phone()
      ? h(
          'div.chosen',
          h('span', row ? chosen : ''),
          h(
            'button.link',
            { type: 'button', 'data-key': 'all3', 'aria-expanded': String(all3), onclick: () => spread(!all3) },
            L('Les trois chiffres', 'All three figures')
          )
        )
      : null,
    note ? h('p.choiceNote', { role: 'status' }, upper(note) + '.') : null
  ]
}
/** What another type of house changes and what it keeps, before one is chosen. */
function withShape(inputs: Inputs) {
  if (isDeclaration(inputs))
    return L(
      'Une maison de la liste prend la place de votre déclaration, avec les équipements de l’exemple.',
      'A house of the list takes the place of your declaration, with the equipment of the example.'
    )
  const floors = !isSection(inputs.example)
  return [
    L(
      'Une autre maison apporte son plan, ses autres fenêtres et l’isolation de son sol. Le reste ne change pas : lieu, isolation, volets, équipements.',
      'Another house brings its plan, its other windows and the insulation of its floor. The rest stays: place, insulation, shutters, equipment.'
    ),
    floors &&
      inputs.bay > largestBay('attic') &&
      L(
        `La baie du séjour y est ramenée à ${largestBay('attic')} m².`,
        `Its living-room window is reduced to ${largestBay('attic')} m².`
      ),
    L('L’enveloppe seule se calcule sans équipements.', 'The shell is calculated without equipment.')
  ]
    .filter(Boolean)
    .join(' ')
}
/** The same for the floors of a described house. */
const aboutFloor = (key: 'slab' | 'joint', inputs: Inputs) =>
  key === 'slab'
    ? L(
        'Ce qui isole le plancher posé sur la terre. Une maison ancienne n’a souvent rien sous sa dalle, et la jonction avec les murs fuit alors davantage aussi.',
        'What insulates the floor that lies on the ground. An older house often has nothing under its slab, and the junction with the walls then leaks more too.'
      )
    : relevant('joint', inputs)
      ? L(
          'Un plancher en béton qui entre dans les murs laisse fuir la chaleur le long des façades. Des rupteurs coupent ce passage : ils sont courants dans le neuf, et absents des maisons plus anciennes. Les autres jonctions ont les valeurs de détails courants, murs isolés par l’intérieur.',
          'A concrete floor that runs into the walls lets heat out along the outer walls. Thermal breaks cut that path: they are usual in new houses, and absent from older ones. The other junctions have the values of usual details, with walls insulated inside.'
        )
      : outsideOf(inputs)
        ? L(
            'La chaleur fuit davantage là où deux parois se rencontrent. Les valeurs sont celles de détails courants, murs isolés par l’extérieur. L’isolant passe alors devant le bord des planchers. Elles se changent une à une.',
            'More heat gets out where two surfaces meet. The values are those of usual details, with walls insulated outside. The insulation then passes in front of the edges of the floors. Each can be changed.'
          )
        : L(
            'La chaleur fuit davantage là où deux parois se rencontrent. Les valeurs sont celles de détails courants, murs isolés par l’intérieur. Elles se changent une à une.',
            'More heat gets out where two surfaces meet. The values are those of usual details, with walls insulated inside. Each can be changed.'
          )
/** With several kinds, the choices are those of one of them. */
function onlyA(inputs: Inputs) {
  if (!panesOf(inputs)) return ''
  const words = countWords(countsOf(inputs).A)
  return L(
    `Ces choix changent le vitrage A seulement : ${words}. Les autres vitrages ont leur valeur exacte plus bas. `,
    `These choices change glazing A only: ${words}. The other kinds have their exact value further down. `
  )
}
/** The glazing of the example houses has its own data, so nothing is said of it there. */
const aboutGlass = (inputs: Inputs) =>
  isDescribed(inputs)
    ? onlyA(inputs) +
      L(
        `Ces vitrages laissent tous entrer la même part du soleil dans ce calcul : [[sw|Sw]] = ${n(typicalGlazing.solar, 2)}. Un vrai triple vitrage en laisse souvent entrer un peu moins.`,
        `In this calculation all of these let in the same share of the sun: [[sw|Sw]] = ${n(typicalGlazing.solar, 2)}. Real triple glazing often lets in a little less.`
      )
    : ''
/** What a dark surface does. In summer the text counts more of its sun than official results seem to. */
const darkWords = () =>
  L(
    'Une surface foncée prend plus de soleil : un peu de chaleur en hiver, et davantage en été.',
    'A dark surface takes in more sun: a little heat in winter, and more of it in summer.'
  ) +
  (rules() === 'text'
    ? L(
        ' L’été, l’effet est sans doute plus fort ici que dans le calcul officiel.',
        ' In summer the effect is probably stronger here than in the official calculation.'
      )
    : '')
/** Where the page lowers its summer year of today, a warmer climate differs by that too. */
const onlyToday = (inputs: Inputs) =>
  loweredToday(inputs)
    ? L(
        ' Ici, seules les températures d’été d’aujourd’hui sont abaissées. Une part de l’écart de DH vient de là, et non du climat.',
        ' Here only the summer temperatures of today are lowered. A part of the difference in DH comes from that, and not from the climate.'
      )
    : ''
/** With insulation inside the edge of the upper floor counts for much, so the comparison says which one it takes. */
export function floorEdgeInside(inputs: Inputs) {
  if (!hasJoint({ ...inputs, wallSide: 'inside' }) || readPsi(inputs.psi).intermediateFloor !== undefined) return ''
  return inputs.joint === usual.heavyFloor.psi
    ? L(
        ' Côté intérieur, le plancher d’étage est compté avec des rupteurs. Sans eux, la maison perdrait plus.',
        ' On the inside, the upper floor counts with thermal breaks. Without them the house would lose more.'
      )
    : L(
        ' Côté intérieur, le plancher d’étage est compté sans rupteurs. Avec eux, la maison perdrait moins.',
        ' On the inside, the upper floor counts without thermal breaks. With them the house would lose less.'
      )
}
/** What the masonry does, and where its insulation is. */
function aboutMass(key: 'inertia' | 'wallSide', inputs: Inputs) {
  if (key === 'wallSide')
    return (
      L(
        'La place de l’isolant change les jonctions, le bord des fenêtres, la profondeur des vitres et souvent l’inertie. L’isolation, l’épaisseur des murs et leur couleur restent.',
        'The place of the insulation changes the junctions, the edges of the windows, the depth of the glass and often the thermal mass. The insulation, the thickness of the walls and their colour stay.'
      ) + (isLight(inputs) ? '' : floorEdgeInside(inputs))
    )
  return (
    L(
      'Dalle, murs et refends : plus ils sont lourds, plus ils absorbent la chaleur avant de la rendre.',
      'Slab, walls and partitions: the heavier they are, the more heat they absorb before giving it back.'
    ) +
    (isDescribed(inputs) && isLight(inputs)
      ? L(
          ' Des murs légers ont leur isolant dans l’ossature : la page n’en demande pas la place.',
          ' Light walls have their insulation in the frame: the page does not ask where it is.'
        )
      : '')
  )
}
/** What a setting is, for those who meet it here for the first time. */
function about(key: Offered, inputs: Inputs, exception: string) {
  switch (key) {
    case 'example':
      return withShape(inputs)
    case 'future':
      return (
        L(
          'Le climat change la météo du calcul. Les plafonds restent ceux d’aujourd’hui. L’année d’aujourd’hui et celles de demain viennent de sources différentes, et celles de demain d’un seul modèle : ce sont des ordres de grandeur.',
          'The climate changes the weather of the calculation. The ceilings stay those of today. Today’s year and the future ones come from different sources, and the future ones from a single model: these are orders of magnitude.'
        ) +
        onlyToday(inputs) +
        exception
      )
    case 'zone':
      return L(
        'Sous chaque chiffre, son plafond, qui change avec le lieu. Celui du Cep est le plus serré de ses deux plafonds.',
        'Below each figure is its ceiling, which changes with the place. That of Cep is the tighter of its two ceilings.'
      )
    case 'turn':
      return L(
        'La maison tourne sur son terrain, plan et fenêtres compris.',
        'The house turns on its plot, plan and windows included.'
      )
    case 'filing':
      return L(
        'Une enveloppe seule n’a pas de plafond sans la date du permis de construire.',
        'A shell has no ceiling without the date of its building permit.'
      )
    case 'q4':
      return L(
        'L’air qui passe par les fentes du bâti, mesuré par un test à la fin du chantier.',
        'The air that passes through the gaps of the building, measured by a test at the end of the works.'
      )
    case 'open':
      return L(
        'La part de leur surface que les fenêtres peuvent ouvrir. L’été, c’est par là que la chaleur repart.',
        'The part of their area that the windows can open. In summer that is how the heat leaves.'
      )
    case 'shutters':
      if (isDescribed(inputs))
        return L(
          'Automatiques : la maison se calcule aux deux bouts de ce que règlent les produits.',
          'Automatic: the house is calculated at both ends of what products can be set to.'
        )
      return L(
        'Des volets roulants sur toutes les fenêtres, ou sur aucune.',
        'Roller shutters on every window, or on none.'
      )
    case 'wallColour':
    case 'roofColour':
      return (
        darkWords() +
        (key === 'wallColour' && !hasColour('roofColour', inputs)
          ? L(
              ' Le toit n’est pas proposé : au-dessus de combles non chauffés, sa couleur ne compte pas dans la méthode.',
              ' The roof is not offered: over an unheated attic its colour does not count in the method.'
            )
          : '')
      )
    case 'fans': {
      const { bedrooms } = placedFans(inputs, 'bedrooms'),
        { flowM3PerHour, powerW } = typicalFan
      return (
        L(
          `Un ventilateur ne rafraîchit pas la pièce : l’air qui bouge la fait paraître moins chaude. Un modèle est supposé : ${n(flowM3PerHour, 0)} m³/h, ${powerW} W, réglé à la main.`,
          `A fan does not cool the room: moving air makes it feel less hot. A model is assumed: ${n(flowM3PerHour, 0)} m³/h, ${powerW} W, set by hand.`
        ) +
        (bedrooms!.rooms.length < bedrooms!.of
          ? L(
              ' La nuit, la méthode en compte sur moins de 40\u00a0% de la surface : ici, pas dans toutes les chambres.',
              ' At night the method counts them over less than 40% of the area: here, not in every bedroom.'
            )
          : '') +
        (inputs.cooling
          ? ''
          : L(
              ' L’été, leur électricité compte dans le Cep, avec la ventilation.',
              ' In summer their electricity counts in Cep, with the ventilation.'
            ))
      )
    }
    case 'vent':
      return L(
        'Une ventilation double flux réchauffe l’air neuf avec l’air qui sort.',
        'Heat-recovery ventilation warms the fresh air with the air going out.'
      )
    case 'heat':
      return L(
        'Les appareils sont des exemples : leurs valeurs sont indicatives.',
        'The products are examples: their values are illustrative.'
      )
  }
  return ''
}
const introOf = (key: Offered, inputs: Inputs, exception: string) =>
  key === 'slab' || key === 'joint'
    ? aboutFloor(key, inputs)
    : key === 'inertia' || key === 'wallSide'
      ? aboutMass(key, inputs)
      : key === 'glass'
        ? aboutGlass(inputs)
        : about(key, inputs, exception)
/** How thick an insulation of this R is. Bare concrete has none. */
function asThickness(key: Offered, { wall, roof, slab }: Inputs) {
  if (key === 'wall' || key === 'roof')
    return h('p', inCentimetres(resistanceOf(key, key === 'wall' ? wall : roof), 'wool') + ' ', rich(whichIsBetter()))
  return key === 'slab' && slab >= 0.5 ? h('p', inCentimetres(slab, 'foam')) : null
}
/** The other kinds of glazing stay as they were tried, while this setting changes A. */
const otherPanes = (key: Offered, inputs: Inputs): Patch =>
  key === 'glass' && panesOf(inputs) ? { own: decide(inputs.own, 'glass') } : {}
/** The Uw of the other kinds of glazing, each on a slider of its own. A stays as it was tried. */
const paneSliders = (inputs: Inputs) =>
  paneKeys.map(kind => {
    const pane = panesOf(inputs)?.[kind],
      [[, min, max, step, unit, places]] = exacts('glass', inputs),
      { glass, protectedU } = inputs,
      same = (value: number) => value,
      patch = ({ glass: u }: Patch) => ({ glass, protectedU, own: withPaneU(inputs, kind, u!) })
    if (!pane) return null
    const label = L(`Uw du vitrage ${kind}`, `Uw of glazing ${kind}`) + ` (${countWords(countsOf(inputs)[kind])})`
    return part(Sliders, {
      key: 'pane' + kind,
      exact: [['glass', min, max, step, unit, places, label, { name: kind, read: same, write: same }]],
      inputs: { ...inputs, glass: pane.u },
      onHold: held => hold('glass', patch(held)),
      onTry: held => {
        attempt('glass', patch(held))
        letGo()
      }
    })
  })
/** The exact values of a setting, each on its own scale. */
function exactly(key: Offered, inputs: Inputs) {
  // Another ψ does not say how the upper floor is built: that stays as it was known.
  if (key === 'joint')
    return junctionRows(inputs, patch =>
      attempt(key, { joint: inputs.joint, psi: inputs.psi, ...patch }, 'joint' in patch ? undefined : inputs.own)
    )
  const exact = exacts(key, inputs)
  if (!exact.length) return null
  // The other values of this setting stay as they were tried.
  const all = {
    ...Object.fromEntries([key, ...exact.map(([field]) => field)].map(field => [field, inputs[field]])),
    ...otherPanes(key, inputs)
  } as Patch
  return h(
    'div.exact',
    h('h3', L('Valeur exacte', 'Exact value')),
    part(Sliders, {
      exact,
      inputs,
      onHold: patch => hold(key, { ...all, ...patch }),
      onTry: patch => {
        attempt(key, { ...all, ...patch })
        letGo()
      }
    }),
    key === 'glass' ? paneSliders(inputs) : null,
    key === 'wall' || key === 'roof' ? h('small', whatRCounts()) : null,
    key === 'glass' ? ofBefore(inputs) : null
  )
}
/** The usual Uw of old windows. They are no choices of the list, which also gives the ends of what is not known yet. */
const ofBefore = (inputs: Inputs) => [
  h('h3', L('Fenêtres anciennes', 'Old windows') + (panesOf(inputs) ? L(', pour A', ', for A') : '')),
  h(
    'ul.oldWindows',
    oldWindows().map(({ key, glass, name }) =>
      h(
        'li',
        h(
          'button.link',
          {
            type: 'button',
            'data-key': key,
            'aria-pressed': String(glass === inputs.glass),
            onclick: () => attempt('glass', { glass, ...otherPanes('glass', inputs) })
          },
          upper(name)
        ),
        h('span', 'Uw ' + n(glass, 1))
      )
    )
  ),
  h(
    'small',
    L(
      'Ces valeurs règlent la chaleur perdue. Le soleil et la lumière restent ceux d’un double vitrage récent. Un simple vitrage en laisse entrer un peu plus.',
      'These values set the heat that is lost. Sun and light stay those of recent double glazing. Single glazing lets in a little more.'
    )
  )
]
/** The part of the picture behind a setting, and what it loses there. */
const partBehind: Partial<Record<Offered, Path>> = {
  wall: 'walls',
  roof: 'roof',
  glass: 'windows',
  q4: 'air',
  slab: 'floor',
  joint: 'bridges'
}
function lossHere(key: Offered) {
  const run = shown(),
    part = partBehind[key]
  if (state.fig !== 'bbio' || !part || !run || !computed(run.report.bbio)) return null
  const { value, share, most, each } = lossOf(run as NeedRun, part, monthsIn('winter'))
  if (!(value >= 1)) return null
  const name = lossNames(false)[part],
    kwh = n(value, 0),
    of = n(100 * share, 0),
    perM2 = each && n(each, 0)
  return h(
    'p.lossHere',
    L('Sur l’image, l’hiver : ', 'In the picture, in winter: '),
    h('b', kwh + ' kWh'),
    L(` partent par ${name}, ${of}\u00a0% de ce qui sort`, ` leave through ${name}, ${of}% of what goes out`),
    perM2 ? L(`, ou ${perM2} kWh par m²`, `, or ${perM2} kWh per m²`) : '',
    '.',
    most ? L(' C’est la plus grosse perte.', ' It is the largest loss.') : ''
  )
}
/** Two future years in a row where the warmer climate gives the lower DH, when the figures of this house show it. */
function coolerWhenWarmer(list: Choice[], inputs: Inputs, dh: (i: number) => Figures | undefined) {
  const degrees: Partial<Record<Future, string>> = { '2c': '+2 °C', '27c': L('+2,7 °C', '+2.7 °C'), '4c': '+4 °C' },
    at = list.findIndex((item, i) => {
      const [less, more] = [dh(i), dh(i + 1)]
      return (
        (item.patch.future ?? inputs.future) !== 'now' && Boolean(less && more) && more!.values.dh! < less!.values.dh!
      )
    })
  if (at < 0) return ''
  const [less, more] = [at, at + 1].map(i => degrees[list[i].patch.future ?? inputs.future])
  return L(` Ici, ${more} donne même moins de DH que ${less}.`, ` Here ${more} even gives less DH than ${less}.`)
}
/** Any useful area, typed. The house keeps its rooms, and the page says so. What is typed stays while figures arrive. */
const AnySize = ({ start, size }: { start: Inputs; size: number }) => {
  const { min, max } = rangeOf('size'),
    [typed, type] = useState(String(size)),
    [fault, blame] = useState('')
  // Another house on trial brings its own.
  useEffect(() => type(String(size)), [size])
  const tryIt = (event: Event) => {
    event.preventDefault()
    const wanted = Number(typed)
    if (!Number.isInteger(wanted) || wanted < min || wanted > max)
      return blame(L(`Un nombre entier de ${min} à ${max} m².`, `A whole number from ${min} to ${max} m².`))
    const { patch, blocked } = sizeOffer(wanted, start)
    blame(blocked ?? '')
    if (!blocked) attempt('size', patch)
  }
  return h(
    'div.exact',
    h('label', { for: 'exact-size' }, L('Une autre surface', 'Another area')),
    h(
      'form.typed',
      { novalidate: '', onsubmit: tryIt },
      h('input#exact-size', {
        type: 'number',
        inputmode: 'numeric',
        min,
        max,
        step: 1,
        value: typed,
        oninput: event => type(event.target.value)
      }),
      'm²',
      h('button.second', { type: 'submit' }, L('Essayer', 'Try'))
    ),
    h('p.bad', { role: 'alert' }, fault),
    h(
      'small',
      L(
        `De ${min} à ${max} m². La maison garde quatre pièces principales et la puissance de ses appareils.`,
        `From ${min} to ${max} m². The house keeps four main rooms and the power of its equipment.`
      )
    )
  )
}
const nameOfScale = ([field, , , , , , , scale]: Exact) => field + (scale ? '-' + scale.name : '')
/** A value in the hand: the slider it is on, what that shows, and what the setting would be. */
interface Held {
  on: string
  shown: number
  field: Exact[0]
  value: number
}
/** The exact values of a setting. Two scales of one value, such as R and U, move together while either is held. */
const Sliders = ({
  exact,
  inputs,
  onHold,
  onTry
}: {
  exact: Exact[]
  inputs: Inputs
  onHold: (patch: Patch) => void
  onTry: (patch: Patch) => void
}) => {
  const [held, carry] = useState<Held>()
  // Nothing stays in the hand when the panel closes.
  useEffect(() => drop, [])
  return exact.map(item =>
    part(Slider, {
      key: nameOfScale(item),
      exact: item,
      now: held?.field === item[0] ? held.value : inputs[item[0]],
      held: held?.on === nameOfScale(item) ? held.shown : undefined,
      onHold: (shown, value) => {
        carry({ on: nameOfScale(item), shown, field: item[0], value })
        onHold({ [item[0]]: value })
      },
      onTry: value => {
        carry(undefined)
        onTry({ [item[0]]: value })
      }
    })
  )
}
/** An exact value on a slider. It follows the hand, and so do the figures. It is tried when it is let go. */
const Slider = ({
  exact,
  now,
  held,
  onHold,
  onTry
}: {
  exact: Exact
  now: number
  held: number | undefined
  onHold: (shown: number, value: number) => void
  onTry: (value: number) => void
}) => {
  const [, min, max, step, unit, places, label, scale] = exact,
    id = 'exact-' + nameOfScale(exact),
    // A value beyond the ends of its scale stands at the end.
    value = held ?? Math.min(max, Math.max(min, scale ? scale.read(now) : now)),
    valueOf = (shown: number) => (scale ? scale.write(shown) : shown),
    // A value between two steps is said as it is. The browser would say the nearest step.
    words = (scale || held !== undefined ? n(value, places) : inFull(now, places)) + ' ' + unit
  return h(
    'div',
    h('label', { for: id }, label),
    h('output', { for: id }, words),
    h('input', {
      id,
      type: 'range',
      min,
      max,
      step,
      value,
      'aria-valuetext': words,
      style: { '--at': (100 * (value - min)) / (max - min) + '%' },
      oninput: event => onHold(event.target.valueAsNumber, valueOf(event.target.valueAsNumber)),
      onchange: event => onTry(valueOf(event.target.valueAsNumber)),
      // Back at the value where it was taken nothing has changed, and the browser says nothing.
      onpointerup: dropSoon,
      onpointercancel: dropSoon
    })
  )
}
/** In a variant a value is that of the house only where the variant leaves it as it is. It is answered in the house. */
function knownOfHouse(key: Offered) {
  const house = firstOf(state)?.inputs
  if (!house || changesBetween(house, state.inputs).some(change => change.key === key)) return null
  return h(
    'p.knownHere',
    describedBy(house).own.decided?.includes(key as Decision)
      ? L('C’est celui de votre maison.', 'This is that of your house.')
      : h('i', L('Supposé.', 'Assumed.'))
  )
}
/** On the visitor's own house: whether this value is known or assumed, said and changed where it is chosen. */
function knownHere(key: Offered) {
  const { inputs, trial, variant } = state
  if (!isDescribed(inputs) || isExample(inputs) || !decisions.includes(key as Decision) || trial?.setting === key)
    return null
  if (!relevant(key, inputs)) return null
  if (variant !== undefined) return knownOfHouse(key)
  const known = describedBy(inputs).own.decided?.includes(key as Decision),
    put = (yes: boolean) => () => describe(now => ({ ...now, own: decide(now.own, key as Decision, yes) }))
  return h(
    'p.knownHere',
    known
      ? [
          L('C’est celui de votre maison. ', 'This is that of your house. '),
          h(
            'button.link',
            { type: 'button', 'data-key': 'known', onclick: put(false) },
            L('Je ne sais plus', 'I am not sure')
          )
        ]
      : [
          h('i', L('Supposé. ', 'Assumed. ')),
          knownOf(key, inputs).length
            ? L('Répondez aux questions sous votre choix, ou ', 'Answer the questions under your choice, or ')
            : L('Choisissez celui de votre maison, ou ', 'Choose that of your house, or '),
          h(
            'button.link',
            { type: 'button', 'data-key': 'known', onclick: put(true) },
            L('gardez celui-ci', 'keep this one')
          ),
          '.'
        ]
  )
}
/** A range in a narrow column stands on two lines. */
const stacked = (range: string) => {
  const [low, high] = range.split('–')
  return high ? [low + '–', h('br'), high] : low
}
/** A choice counts from the moment it is made. */
function leaveChoice() {
  goOn()
  // The list comes back in the order of the new house.
  go({ panel: '' })
}
export const backToList = (words: string) => {
  const name = L('Tous les réglages', 'All settings')
  return h('button.back', { type: 'button', 'aria-label': name, title: name, onclick: leaveChoice }, words)
}
/** What the description of every choice says alike: it is said once, over them. On a phone they stand in a row. */
const sharedBy = (list: Choice[]) => {
  const said = list[0]?.words[1]
  return !phone() && list.length > 1 && said && list.every(({ words }) => words[1] === said) ? said : ''
}
const sharedLine = (words: string) => (words ? h('p.shared', upper(words) + '.') : null)
/** The choices, with what is said of the one in use right under it. A value set by hand is none of them. */
const withReason = (options: VNode[], at: number, ...said: Child[]) =>
  options.flatMap((option, i) => (i === at ? [option, ...said.filter(Boolean).map(words => words as VNode)] : [option]))
/** What red means, where a choice exceeds a ceiling. */
const redNote = (seen: ({ key?: unknown } | undefined)[]) =>
  seen.length
    ? h(
        'small.foot',
        h('span.over', L('En rouge', 'In red')),
        L(' : au-dessus du plafond', ': above the ceiling'),
        seen.some(item => item!.key === 'cepNr')
          ? L(' (pour le Cep, le sien ou celui du Cep,nr).', ' (for Cep, its own or that of Cep,nr).')
          : '.'
      )
    : null
/** Choices with a Cep that is counted too low: it looks better than it is. */
function lowNote(list: readonly Choice[], isLow: (item: Choice) => boolean, tried: boolean) {
  const low = list.filter(isLow)
  // Of them all the reason under the one that was tried says it already.
  if (!low.length || (tried && low.length === list.length)) return null
  return h(
    'small.foot',
    low.length === list.length ? null : low.map(({ words }) => words[0]).join(', ') + L(' : ', ': '),
    low.length === list.length ? tooLowWords() : lower(tooLowWords())
  )
}
/** Takes a choice, or the answer to the question at `at` about its kind. An answer that was assumed can be confirmed. */
function take(key: Offered, item: Choice, inputs: Inputs, seen: Inputs, at = 0) {
  if (key === 'joint') return attempt(key, { ...item.patch, psi: seen.psi })
  if (key === 'glass') return attempt(key, { ...item.patch, ...otherPanes(key, seen) })
  if (!canAssume(seen) || !hasKinds(key)) return attempt(key, item.patch)
  const after = { ...inputs, ...item.patch, own: seen.own },
    own = answered(key, seen, after, at)
  if (after[key] === seen[key] && state.trial?.setting !== key)
    return describe(now => ({ ...now, own: answered(key, now, now, at) }))
  attempt(key, item.patch, own)
}
/** The questions about the kind in use, such as where a heat pump takes its heat, in its box. Each answer has its figures. */
function askKind(
  key: Offered,
  inputs: Inputs,
  seen: Inputs,
  { cells, spoken }: { cells: (item: Choice) => Child; spoken: (item: Choice) => string[] }
) {
  const questions = questionsOf(key, inputs, seen)
  if (!questions.length) return null
  return h(
    'div.kinds',
    questions.map(({ at, question, assumed, answers }) =>
      h(
        'div.forms',
        { role: 'group', 'aria-label': question },
        h('span', question, assumed ? h('i', L(' · supposé', ' · assumed')) : null),
        answers.map(item =>
          h(
            'button.form',
            {
              type: 'button',
              'data-key': key + 'form' + item.id,
              'aria-pressed': String(item.on),
              'aria-disabled': item.blocked ? 'true' : undefined,
              'aria-label': [item.name, item.blocked, item.follows, ...spoken(item)].filter(Boolean).join(', '),
              onclick: () => {
                if (!item.blocked && (!item.on || assumed)) take(key, item, inputs, seen, at)
              }
            },
            h('b', item.name, item.now && !item.on ? h('small', L(' · avant', ' · before')) : null),
            item.blocked ? null : cells(item)
          )
        ),
        [...new Set(answers.flatMap(({ blocked }) => blocked ?? []))].map(words => h('small', words))
      )
    )
  )
}
/** The year on screen, if it is the one of this house: another one can still be on its way. */
const current = (inputs: Inputs) => (state.run?.inputs.heat === inputs.heat ? state.run : undefined)
/** What another side of the insulation does to the inertia, with the way to the other class. */
function massNote(seen: Inputs) {
  if (isLight(seen))
    return L(
      'Sans effet ici : une construction légère a son isolant dans l’ossature.',
      'Without effect here: a light construction has its insulation in the frame.'
    )
  const start = startOf('wallSide').inputs,
    { wallSide } = seen
  if (state.trial?.setting !== 'wallSide' || wallSide === start.wallSide) return null
  const name = ({ inertia }: Pick<Inputs, 'inertia'>) => inertiaNames()[inertia - 1],
    other = { inertia: classWith(start, wallSide) },
    outside = wallSide === 'outside',
    act = (inertia: number, words: string) =>
      h(
        'button.link',
        { type: 'button', 'data-key': 'side-inertia', onclick: () => attempt('wallSide', { wallSide, inertia }) },
        words
      )
  if (start.inertia === other.inertia) return null
  if (seen.inertia !== start.inertia)
    return [
      outside
        ? L(
            `La maçonnerie est alors du côté des pièces : la construction passe de ${name(start)} à ${name(seen)}. `,
            `The masonry is then on the side of the rooms: the construction goes from ${name(start)} to ${name(seen)}. `
          )
        : L(
            `La maçonnerie n’est plus du côté des pièces : la construction passe de ${name(start)} à ${name(seen)}. `,
            `The masonry is no longer on the side of the rooms: the construction goes from ${name(start)} to ${name(seen)}. `
          ),
      act(start.inertia, L(`Garder « ${name(start)} »`, `Keep “${name(start)}”`))
    ]
  return [
    outside
      ? L(
          `La construction reste ${name(start)}. Avec la maçonnerie du côté des pièces, elle compte en général une classe de plus. `,
          `The construction stays ${name(start)}. With the masonry on the side of the rooms it usually counts one class heavier. `
        )
      : L(
          `La construction reste ${name(start)}. Sans la maçonnerie du côté des pièces, elle compte en général une classe de moins. `,
          `The construction stays ${name(start)}. Without the masonry on the side of the rooms it usually counts one class lighter. `
        ),
    act(other.inertia, L(`Prendre « ${name(other)} »`, `Take “${name(other)}”`))
  ]
}
/** Why insulation outside can make this house lose more. */
function sideNote(key: Offered, start: Inputs, files: WeatherFiles, tried: Inputs | undefined) {
  const said = key === 'wallSide' ? sideReason(start, files, tried) : []
  return said.length ? h('p.sideReason', said.join(' ')) : null
}
/** What holds for the choice in use, with the questions about it. They stand in the box of the choice, as the reason of a
 * change does. On a phone the question stands under the row of choices, and what is said under the answer. */
function notesOn(key: Offered, form: Child, inputs: Inputs, small: boolean) {
  const said = key === 'wallSide' ? massNote(inputs) : noteUnder(key, inputs, openMine, yearBefore(), current(inputs))
  if (small) return { form, note: said && h('p.choiceNote', said) }
  return { form: null, note: (form || said) && h('div.noteHere', form, said && h('p', said)) }
}
/** The date of the permit of a shell. A date that is not complete yet stays while the page is drawn again. */
const FilingDate = ({ filing }: { filing: string }) => {
  const [held, hold] = useState<string>()
  return h(
    'div.exact',
    h('label', { for: 'exact-filing' }, L('Dépôt du permis', 'Permit filed on')),
    h('input#exact-filing', {
      type: 'date',
      min: '2022-01-01',
      value: held ?? filing,
      oninput: event => hold(event.target.value),
      onblur: () => hold(undefined),
      onchange: event => {
        const { value } = event.target
        if (value === '' || value >= '2022-01-01') change({ filing: value })
      }
    }),
    filing
      ? h(
          'button.link',
          { type: 'button', onclick: () => change({ filing: '' }) },
          L('Retirer la date', 'Remove the date')
        )
      : null
  )
}
/** The house that the choices start from. The ψ of other junctions stay as they were tried, beside those of the upper floor. */
const beside = (key: Offered, start: Inputs, tried: Inputs | undefined) =>
  !tried
    ? start
    : key === 'joint'
      ? { ...start, psi: tried.psi }
      : key === 'glass'
        ? { ...start, own: tried.own }
        : start
/** The choices of a setting. On a phone they come first, with the answer right under them: what they are about follows. */
export function panel(key: Offered, answer: Child = null, why: Child = null) {
  const { inputs: start, files } = startOf(key),
    { trial, fig } = state,
    tried = trial?.setting === key ? trial.to : undefined,
    inputs = beside(key, start, tried),
    onScreen = tried ?? inputs,
    name = titles(inputs)[key],
    list = kindsOf(key, inputs, tried)
  const after = (item: Choice) => ({ ...inputs, ...item.patch }),
    figures = (item: Choice, k: Figure) => (item.blocked ? undefined : shownFigures(after(item), files, k)),
    /** Whether a choice is the one on screen: the one tried, or the one in use. */
    on = (item: Choice) =>
      tried
        ? (Object.keys(after(item)) as Setting[]).every(
            field =>
              field === 'protectedU' ||
              field === 'own' ||
              // Under the side of the insulation the inertia has a choice of its own.
              (key === 'wallSide' && field === 'inertia') ||
              after(item)[field] === tried[field]
          )
        : item.now
  const ceilings = key === 'zone',
    ends = (item: Choice, k: Figure) => (item.blocked ? [] : endsFor(after(item), files, k)),
    /** The end that comes closest to the ceiling, or exceeds it the most. */
    near = (item: Choice, k: Figure) =>
      ends(item, k)
        .filter(end => end !== undefined)
        .map(end => tightest(end, k))
        .toSorted((a, b) => (b.share ?? 0) - (a.share ?? 0))[0]
  const cell = (item: Choice, k: Figure) => {
    const known = figures(item, k),
      value = known?.values[k],
      over = near(item, k)?.over
    return h(
      'span.cell',
      {
        class: (over ? 'over ' : '') + (k === fig ? 'on' : ''),
        'data-of': names()[k].short,
        title: !over
          ? ''
          : near(item, k)!.key === 'cepNr'
            ? L('au-dessus du plafond Cep,nr', 'above the Cep,nr ceiling')
            : L('au-dessus du plafond', 'above the ceiling')
      },
      !known
        ? '…'
        : value === undefined
          ? '–'
          : ends(item, k).length > 1
            ? stacked(between(ends(item, k), k, 0))
            : fixed(value, digits[k])
    )
  }
  const spoken = (item: Choice) =>
    mains
      .filter(k => near(item, k)?.value !== undefined)
      .map(
        k =>
          names()[k].short +
          ' ' +
          between(ends(item, k), k) +
          (ceilings ? L(', plafond ', ', ceiling ') + n(near(item, k)!.limit, digits[k]) : '')
      )
  const chosenAt = list.findIndex(on),
    current = Math.max(0, chosenAt)
  const shared = sharedBy(list)
  const option = (item: Choice, i: number, tab: number) => {
    const [words, value] = item.words
    return h(
      'button.option',
      {
        type: 'button',
        role: 'radio',
        'data-key': key + item.id,
        class: [ceilings ? 'limits' : '', item.blocked ? 'blocked' : ''].filter(Boolean).join(' '),
        tabindex: i === tab ? 0 : -1,
        'aria-checked': String(on(item)),
        'aria-disabled': item.blocked ? 'true' : undefined,
        'aria-label': [words, value, item.blocked, item.follows, ...spoken(item)].filter(Boolean).join(', '),
        onclick: () => {
          if (!item.blocked && !on(item)) take(key, item, inputs, onScreen)
        }
      },
      h(
        'span.optionWords',
        h(
          'b',
          words,
          item.now && tried ? h('small', phone() ? L(' · actuel', ' · present') : L(' · avant', ' · before')) : null
        ),
        h(
          'small',
          value === shared ? null : value,
          item.blocked
            ? h('span.why', item.blocked)
            : item.follows
              ? h('span.follows', upper(item.follows) + '.')
              : null
        )
      ),
      item.blocked ? h('span.cannot', L('non calculable', 'cannot be calculated')) : mains.map(k => cell(item, k)),
      ceilings
        ? mains.map(k =>
            h('small.cell.max', near(item, k)?.limit === undefined ? '' : n(near(item, k)!.limit, digits[k]))
          )
        : null
    )
  }
  const dh = (i: number) => (list[i] ? figures(list[i], 'dh') : undefined),
    intro = introOf(key, inputs, key === 'future' ? coolerWhenWarmer(list, inputs, dh) : ''),
    seen = list.flatMap(item => mains.map(k => near(item, k))).filter(item => item?.over)
  const words = [intro ? h('p', rich(intro)) : null, asThickness(key, onScreen), lossHere(key), knownHere(key)],
    small = phone(),
    asks = askKind(key, inputs, onScreen, { cells: item => mains.map(k => cell(item, k)), spoken }),
    { form, note } = notesOn(key, asks, onScreen, small)
  return h(
    'section.house.choose',
    small
      ? null
      : [backToList('‹ ' + L('Tous les réglages', 'All settings')), h('h2', name), words, sharedLine(shared)],
    list.length
      ? [
          part(Radios, {
            key,
            name,
            current,
            option: tab =>
              withReason(
                list.map((item, i) => option(item, i, tab)),
                chosenAt,
                small ? null : note,
                why
              ),
            notes: list.map(item => item.blocked ?? item.follows),
            chosen: wordsFor(key, onScreen).filter(Boolean).join(L(' : ', ': '))
          })
        ]
      : null,
    form,
    answer,
    chosenAt < 0 ? why : null,
    small ? [note, words] : null,
    sideNote(key, start, files, tried),
    key === 'future'
      ? h(
          'button.second.under',
          { type: 'button', onclick: () => go({ sheet: 'weather' }) },
          L('Vos années météo…', 'Your weather years…')
        )
      : null,
    redNote(seen),
    lowNote(list, item => Boolean(figures(item, 'cep')?.tooLow), Boolean(tried)),
    exactly(key, onScreen),
    groundForm(key, onScreen),
    machineForm(key, onScreen),
    exchangerForm(key, onScreen),
    key === 'size' ? part(AnySize, { start: inputs, size: onScreen.size }) : null,
    key === 'filing' ? part(FilingDate, { filing: inputs.filing }) : null
  )
}
