// The large picture: the chosen figure seen as a year, as three days or as one hour. The sum under it leads to the
// figure, and the band of the year under both says when.
import { buildingWords, heldWithoutHomes, lacksCepHere, noCepOfUses, noYearHere } from './offices.ts'
import { withoutHomes } from './use-words.ts'
import { notCalculated, wholeOf } from './home-words.ts'
import { columnsNow } from './comparison.ts'
import { renderComparison } from './comparison-view.ts'
import { isExample } from './example-house.ts'
import { canVary, correctHouse, removeVariant } from './variant-acts.ts'
import { fitTabs, hasTabs, houseTabs } from './variant-bar.ts'
import { el, fill, h, tooltip } from './dom.ts'
import { isValid, made, show } from './live.ts'
import { L, monthNames } from './i18n.ts'
import { backToShown, houseBefore } from './house-list.ts'
import { followed } from './hand.ts'
import { ahead, change, go, reference, retry, shown, stale, state } from './store.ts'
import { backTo } from './houses.ts'
import { beforeAfter, beforeNote } from './before-after.ts'
import { changeOver } from './changed.ts'
import { caveats } from './changes.ts'
import { drawnEnd } from './ends.ts'
import { asOne, available, figuresOf, judges, mains, names, tightest } from './figures.ts'
import { jumps } from './jumps.ts'
import { threeDays } from './picture-days.ts'
import { oneHour } from './picture-hour.ts'
import { leave, yearOfEnergy, yearOfHeat, yearOfNeed } from './picture-year.ts'
import { fitFirstScreen, forgetWords } from './first-screen.ts'
import { renderForm } from './own-form.ts'
import { drawPlan } from './plan-editor.ts'
import { markRows } from './light.ts'
import { accounts, renderNumbers } from './numbers.ts'
import { whyNodes } from './reasons.ts'
import { endReplay } from './replay.ts'
import { breadth, footOfScreen, isNarrow, phone, touch, within } from './screen.ts'
import { fold } from './controls.ts'
import { detailsUnder, uncounted } from './head.ts'
import { isOurs, lacksPart, partPicture, studyLead, studyOnScreen, studyPicture, whosePicture } from './study.ts'
import { hasWeek, renderWeek, showsWeek } from './week.ts'
import { partSwitch, useSwitch } from './study-parts.ts'
import { hasCommonPlant, listOf, useNames, useOf, usesOf } from './uses.ts'
import { adds } from './sum.ts'
import { answerOver, changedHere } from './trial.ts'
import { movedNote } from './uncounted.ts'
import { hasOfficeCep, hasOfficeDh } from './compile.ts'
import { hasChanges, renderChanges, showsChanges } from './each-change-door.ts'
import { toTable, viewSwitch } from './view.ts'
import { renderYear } from './year.ts'
import { plantOf } from './plant-year.ts'
import type { Unavailable } from './reasons.ts'
import type { Run, ShownRun } from './types.ts'

/** A building whose parts, or whose plant with that of others, could not be calculated together: it has no Cep. */
const lacksCep = (run: Run | undefined) =>
  Boolean(run && (run.parts ?? plantOf(run.house)) && !available(run, 'cep')) &&
  // Of a building without homes the missing equipment is the reason.
  !(withoutHomes(run!.house) && !hasOfficeCep(run!.house))
const withoutCep = ({ house }: Run) =>
  h(
    'div.absent',
    h('h2', L('Cep : pas calculé pour ce bâtiment', 'Cep: not calculated for this building')),
    h(
      'p',
      plantOf(house)
        ? L(
            'Nous ne pouvons pas calculer ensemble les bâtiments que sert sa production de chaleur.',
            'We cannot calculate the buildings that its heating plant serves together.'
          )
        : L(
            'Nous ne pouvons pas calculer ensemble l’énergie de ses parties.',
            'We cannot calculate the energy of its parts together.'
          )
    )
  )
/** What stands in the place of a picture that cannot be drawn. */
function absent(run: Run) {
  const { name } = names()[state.fig]
  const ofUses = state.fig === 'cep' ? noCepOfUses(run.house) : undefined
  if (state.fig === 'cep' && !ofUses && lacksCep(run)) return withoutCep(run)
  return h(
    'div.absent',
    h(
      'h2',
      name +
        L(' : pas calculé pour ', ': not calculated for ') +
        (ofUses ? L('ce bâtiment', 'this building') : wholeOf(run.house).this)
    ),
    ofUses
      ? h('p', ofUses)
      : withoutHomes(run.house) && (state.fig === 'cep' || !hasOfficeDh(run.house))
        ? h('p', noYearHere(run.house, state.fig))
        : whyNodes(run.report[state.fig] as Unavailable | undefined, run.shell),
    run.inputs.example === 'shell'
      ? h(
          'button.primary',
          { type: 'button', onclick: () => change({ example: 'rectangle' }) },
          L('Équiper cette maison', 'Give this house its equipment')
        )
      : null
  )
}
const chooseWeather = () =>
  h(
    'button.primary',
    { type: 'button', onclick: () => go({ sheet: 'weather' }) },
    L('Choisir vos années météo…', 'Choose your weather years…')
  )
/** Where the site has changed since, only the page of today knows its files. */
const again = (cls = 'button.primary') =>
  state.unloaded?.gone
    ? h(cls, { type: 'button', onclick: () => location.reload() }, L('Recharger la page', 'Reload the page'))
    : h(cls, { type: 'button', onclick: retry }, L('Réessayer', 'Try again'))
/** Where a house without a year of its own could not be calculated: to the one that was on screen before it. */
const toEarlier = () => {
  const earlier = state.busy ? undefined : houseBefore()
  return earlier ? h('button.second', { type: 'button', onclick: backToShown }, backTo(earlier)) : null
}
const waitingWords = () =>
  state.notice ||
  (lacksCepHere(state.inputs)
    ? L(
        '8 760 heures, deux calculs : le premier demande quelques secondes.',
        '8,760 hours, two calculations: the first one takes a few seconds.'
      )
    : L(
        '8 760 heures, trois calculs : le premier demande quelques secondes.',
        '8,760 hours, three calculations: the first one takes a few seconds.'
      ))

// The year under the picture stays where it is when the picture gives way to a shorter one.
let tallest = 0,
  tallestAt = 0
/** What is free under the foot of the first screen. */
function spare() {
  const foot = footOfScreen()?.getBoundingClientRect()
  return foot ? innerHeight - scrollY - foot.bottom : 0
}
function steady(root: HTMLElement) {
  const width = root.clientWidth,
    narrow = isNarrow(),
    // Its year lies right under the picture of the year: no room is kept there for the pictures of a day.
    at = width + (state.near ? 0.5 : 0)
  if (at !== tallestAt || narrow) {
    tallest = 0
    tallestAt = at
  }
  root.style.minHeight = ''
  if (narrow) return
  // The year stands at the foot of the screen under every picture, also under one that leaves room.
  tallest = Math.max(tallest, root.offsetHeight + Math.max(0, Math.floor(spare())))
  root.style.minHeight = tallest + 'px'
}

/** What the figure on screen judges stands over its picture: the tabs keep to the figures. */
function judgesHere() {
  const figures = shown() && figuresOf(shown()!.report),
    key = state.fig === 'cep' && figures && asOne(figures) ? tightest(figures, 'cep').key : state.fig
  return h(
    'p.judgesHere',
    L('Le ', ''),
    h('b', names()[key].short),
    ' ',
    judges(heldWithoutHomes(state.inputs))[key].join(''),
    '.'
  )
}
/** On a phone what is said of a picture is one step away, under its sum: the picture and what it adds up to come first. */
function wordsAway(root: HTMLElement) {
  const nodes = [...root.querySelectorAll<HTMLElement>('.stageHead p:not(.ours), .flowLead, .largest')]
  if (!nodes.length) return
  // The day of the shadows has no room over the picture either.
  const light = [...root.querySelectorAll<HTMLElement>('.lightWords')]
    .filter(node => !node.hidden)
    .map((node, i) => (i ? node.textContent.replace(/^.*? ?: /, '') : node.textContent))
    .join(L(' et ', ' and '))
  const place = document.createComment('')
  ;(root.querySelector('.sum') ?? root.querySelector('.adds') ?? nodes.at(-1)!).after(place)
  for (const node of nodes) node.remove()
  place.replaceWith(
    ...made(
      fold('reading', L('Lire cette image', 'How to read this picture'), () => [
        ...nodes,
        light ? h('p.flowLead', light + '.') : null
      ])
    )
  )
}
/** The figure seen as close as was asked: the picture and what is said of it, in the order of the page. */
function pictureOf(run: Run, other: Run | undefined, narrow: boolean, W: number, more = 0): Node[] {
  if (state.near === 2) return oneHour(run as never, other as never, narrow, W)
  if (state.near === 1) return threeDays(run as never, other as never, narrow, W, more)
  return { bbio: yearOfNeed, dh: yearOfHeat, cep: yearOfEnergy }[state.fig](run as never, other as never, narrow, W)
}
/** What the charts of some days have more or less than their own height. It is kept, so that another hour is drawn once. */
let grown = 0
/** The same for the screen as it is now: on a computer they take the room above the year, and give way where it is short. */
function growth(root: HTMLElement) {
  const charts = root.querySelector('.withModel.beside')?.getBoundingClientRect(),
    lanes = root.querySelector('.withModel.beside > svg.lanes')?.getBoundingClientRect(),
    foot = footOfScreen()?.getBoundingClientRect(),
    top = document.querySelector('.strip')?.getBoundingClientRect().top,
    end = root.lastElementChild?.getBoundingClientRect().bottom
  // Over their model they have the whole width, and the page scrolls.
  if (!charts || !lanes || !foot || !top || !end || phone() || lanes.width > charts.width * 0.8) return 0
  const own = lanes.height - grown,
    // The year is as high wherever it stands; 14 px part it from the picture.
    free = innerHeight - (foot.bottom - top) - 14 - (end + scrollY),
    // The model beside them can be the taller of the two.
    wanted = Math.round(charts.height + free - own)
  return within(-Math.round(own * 0.3), wanted, Math.round(own * 1.2))
}
/** The calculation takes the place of the picture. That stays behind it: its rows lead there, and its sum stands over them. */
function showCalculation(root: HTMLElement) {
  const { fig } = state,
    [head] = root.getElementsByClassName('stageHead'),
    notes = [...(head?.querySelectorAll('.ours') ?? [])],
    sum = root.querySelector('.sum') ?? root.querySelector('.adds')
  renderNumbers()
  for (const node of root.children)
    (node as HTMLElement).hidden = !node.matches('.stageTop, .trial, .changeOver, .studyLead, .partSwitch')
  const title = h('h2', L('Le calcul du ', 'How ') + names()[fig].short + L('', ' is calculated')),
    how = h('p')
  root.append(...([h('header.stageHead.ofCalc', h('div', title, how, notes)), sum, accounts].filter(Boolean) as Node[]))
  if (sum) (sum as HTMLElement).hidden = false
  if (markRows())
    how.textContent = touch()
      ? L(
          'Touchez une ligne colorée pour voir sa part dans l’image.',
          'Tap a coloured row to see its part in the picture.'
        )
      : L('Cliquez une ligne pour voir sa part dans l’image.', 'Click a row to see its part in the picture.')
}
let underPicture: Node[] = []
export function renderStage() {
  drawStage()
  passOn()
  // An open plan is not drawn anew, so what stood under it goes first.
  for (const old of underPicture) old.parentNode?.removeChild(old)
  underPicture = []
  if (!phone()) return
  if (state.comparing || showsChanges()) return
  for (const under of [uncounted(), state.describing ? null : detailsUnder()])
    if (under) underPicture.push(...made(under))
  el('image').append(...underPicture)
}
/** In the place of the picture until a house has a year of its own. */
function firstYear(root: HTMLElement) {
  fill(
    root,
    // The row over a study has nothing to switch yet, and keeps its room so that the study stays where it is.
    houseTabs() ? topRow() : studyOnScreen() ? h('div.stageTop', judgesHere()) : null,
    studyLead(),
    useSwitch(),
    partSwitch(),
    h(
      'div.absent.first',
      h(
        'h2',
        state.error
          ? L('La première année n’a pas pu être calculée', 'The first year could not be calculated')
          : state.notice
            ? L('Il manque un fichier météo', 'A weather file is missing')
            : L('L’année se calcule', 'The year is being calculated')
      ),
      h('p', state.error || waitingWords()),
      state.busy ? h('p#month-now', { 'aria-hidden': 'true' }, monthNow()) : null,
      state.notice ? chooseWeather() : state.error ? again() : h('progress.unseen', { max: 1, value: state.progress }),
      toEarlier()
    )
  )
}
function drawStage() {
  const root = el('image'),
    run = shown(),
    before = reference()
  // Another house can have no such list: its picture is there.
  if ((state.view === 'changes' && !hasChanges()) || (state.view === 'week' && (state.near || !hasWeek())))
    state.view = 'image'
  endReplay()
  forgetWords()
  tooltip()
  el('stage').setAttribute('aria-labelledby', 'tab-' + state.fig)
  root.dataset.near = String(state.near)
  document.body.dataset.near = String(state.near)
  document.body.dataset.fig = state.fig
  document.body.dataset.view = state.view
  root.dataset.narrow = isNarrow() as unknown as string
  document.body.dataset.describing = String(state.describing)
  document.body.dataset.drawing = String(state.describing && state.drawing)
  document.body.dataset.comparing = String(state.comparing)
  if (state.comparing) {
    leave()
    root.style.minHeight = ''
    renderComparison(root, topRow())
    fitTabs()
    return renderYear()
  }
  if (state.describing && state.drawing) {
    leave()
    root.style.minHeight = ''
    drawPlan(root)
    return renderYear()
  }
  if (state.describing) {
    leave()
    root.style.minHeight = ''
    renderForm(root)
    return renderYear()
  }
  const study = studyOnScreen()
  if (study && state.fig !== 'bbio' && !isOurs(state.fig)) {
    leave()
    // Another part can have this figure, or the question that it waits for.
    fill(root, useSwitch(), studyPicture(state.fig))
    steady(root)
    return renderYear()
  }
  if (study && lacksPart()) {
    leave()
    fill(root, topRow(), studyLead(), useSwitch(), partSwitch(), partPicture())
    steady(root)
    return renderYear()
  }
  if (state.broken !== undefined) {
    leave()
    root.style.minHeight = ''
    fill(root, topRow(), gone())
    fitTabs()
    return renderYear()
  }
  if (!run) {
    firstYear(root)
    fitTabs()
    return renderYear()
  }
  if (showsChanges()) {
    leave()
    root.style.minHeight = ''
    renderChanges(root, topRow())
    fitTabs()
    return renderYear()
  }
  if (showsWeek() && available(run, state.fig)) {
    leave()
    root.style.minHeight = ''
    renderWeek(root, [topRow(), ...drawn(answerOver())])
    fitTabs()
    return renderYear()
  }
  if (!available(run, state.fig)) {
    leave()
    fill(root, topRow(), ...drawn(answerOver()), changeOver(), studyLead(), useSwitch(), partSwitch(), absent(run))
    fitTabs()
    return renderYear(run)
  }
  if (state.near && state.hour === undefined) state.hour = jumps(run)[0][1]
  const narrow = isNarrow(),
    W = breadth(narrow),
    other = before && available(before, state.fig) ? before : undefined
  if (state.fig !== 'bbio' || state.near) leave()
  const draw = (more = 0) => {
    fill(root, ...stand(run, other, study, pictureOf(run, other, narrow, W, more)))
    fitTabs()
  }
  draw(state.near === 1 ? grown : 0)
  renderYear(run, other)
  const more = state.near === 1 ? growth(root) : grown
  if (Math.abs(more - grown) > 3) {
    grown = more
    draw(grown)
  }
  // The calculation pins the year to the foot of the screen. The picture behind it is fitted as it stands on its own, so
  // that the words that give way are the same in both.
  document.body.dataset.view = 'image'
  if (state.near || !fitFirstScreen(root)) steady(root)
  document.body.dataset.view = state.view
  if (state.view === 'calc') showCalculation(root)
  else if (phone()) wordsAway(root)
}
/** What is written with Preact as nodes of the picture, or what stands in its place when there is nothing. */
const drawn = (node: ReturnType<typeof answerOver>, otherwise?: Node): Node[] =>
  node ? made(node) : otherwise ? [otherwise] : []
/** Over the picture: the house and its variants, or what the figure judges, and the ways to see it. */
const topRow = () =>
  h(
    'div.stageTop',
    houseTabs() ?? drawn(changedHere(), judgesHere()),
    hasTabs() && phone() ? toTable() : null,
    h(
      'div.stageSwitches',
      ...drawn(phone() || state.describing || state.comparing || canVary() ? null : beforeAfter()),
      state.fig === 'cep' && lacksCep(shown()) ? null : viewSwitch()
    )
  )
/** A variant that does not go with the house any more: why, and the two ways on. It is kept as it is. */
function gone() {
  const column = columnsNow().find(({ here }) => here)!,
    { name, why, place } = column
  return h(
    'div.absent.gone',
    h('h2', L('Pas de calcul pour « ', 'No calculation for “') + name + L(' »', '”')),
    h('p', why),
    h(
      'p',
      L(
        'La maison a changé après cette variante. La variante est gardée telle quelle.',
        'The house changed after this variant. The variant is kept as it is.'
      )
    ),
    h(
      'div.absentActs',
      isExample(state.inputs)
        ? null
        : h(
            'button.primary',
            { type: 'button', 'data-key': 'correct-house', onclick: correctHouse },
            L('Corriger la maison', 'Correct the house')
          ),
      h(
        'button.second',
        {
          type: 'button',
          'data-key': 'remove-gone',
          onclick: () => removeVariant(place as number, L('Variante retirée : ', 'Variant removed: ') + name + '.')
        },
        L('Retirer la variante', 'Remove the variant')
      )
    )
  )
}
/** A study says over its picture that it shows one part of a building. Its declaration alone, from a saved file, says it here. */
export function ofOnePart({ house }: Pick<Run, 'house'>) {
  const use = useOf(house)
  if (!use || state.fig === 'dh') return ''
  const { short } = names()[state.fig],
    all = listOf(usesOf(house).map(own => useNames(own).the))
  return L(
    `Le ${short} du bâtiment réunit ${all}. L’image montre seulement ${useNames(use).the}.`,
    `The ${short} of the building is that of ${all} together. The picture shows only ${useNames(use).the}.`
  )
}
/** All that the page says and shows of a figure, from the switch down to what stands under the picture. */
function stand(run: Run, other: Run | undefined, study: unknown, parts: Node[]) {
  const [first] = parts as Element[]
  if (isNarrow() || study) {
    // Let the reader see the whole picture before the explanation on a small screen, and under the words of a study.
    const lead = first.querySelector('.stageHead p')
    if (lead) {
      lead.className = 'flowLead'
      parts.splice(2, 0, lead)
    }
    if (study) first.querySelector('h2')?.after(...made(whosePicture()))
  }
  first
    .querySelector('div')
    ?.append(...[movedNote(), beforeNote()].flatMap(note => (note === null ? [] : isValid(note) ? made(note) : [note])))
  const answer = answerOver()
  // The answer takes the place of the words over the picture: they come back with the list of settings.
  if (answer) for (const node of first.querySelectorAll('h2, p:not(.ours)')) node.remove()
  // What a difference also includes is said under the picture it is read in.
  const under = [
    study ? '' : ofOnePart(run),
    ...(other ? caveats(other, run) : []),
    drawnEnd(run.inputs) || (other ? drawnEnd(other.inputs) : '')
  ].filter(Boolean)
  return [
    topRow(),
    ...drawn(answer),
    changeOver(),
    studyLead(),
    useSwitch(),
    partSwitch(),
    parts,
    state.near ? adds(run as ShownRun) : null,
    under.length ? h('p.caveat', under.join(' ')) : null
  ]
}

let leaving: ReturnType<typeof setTimeout> | undefined, coming: ReturnType<typeof setTimeout> | undefined
/** A year that is there within this time changes the picture without a flicker. */
const patience = 500
/** What the bars show, when the last step came, and how long the last ones took, in ms. */
let filled = 0,
  stepped = 0,
  lately: number[] = []
/**
 * How long a bar takes to what was calculated: a little longer than the last steps took, so that it has not stopped when
 * the next one comes.
 */
function pace() {
  const now = performance.now(),
    full = mains.reduce((sum, key) => sum + (state.done[key] ?? 0), 0)
  if (full < filled || !state.doing) lately = []
  else if (full > filled) lately = [...lately, now - stepped].slice(-4)
  else return
  // Back to the start it goes at once.
  const time = lately.length ? (1.3 * lately.reduce((sum, step) => sum + step, 0)) / lately.length : 0
  el('tabs').style.setProperty('--pace', Math.round(Math.min(2000, time)) + 'ms')
  filled = full
  stepped = now
}
/** The worker has the order, and no day is calculated yet. */
const isStarting = () => state.busy && !state.doing && !calmly()
/** Who asks the browser for less motion sees the bars in a few steps. */
const calmly = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const reached = (share: number) => (calmly() ? Math.floor(share * 4 + 1e-9) / 4 : share)
/** The month that is being calculated, and of which figure. */
const monthNow = () => {
  const { doing } = state
  return doing ? `${names()[doing.fig].short}, ${monthNames()[doing.month]}` : L('Début du calcul', 'Starting')
}
/** The figures of a building with several uses come together, at the end of all years. Without a common plant its DH comes before. */
const comesLast = () => {
  const declared = studyOnScreen()?.study.last.declaration
  return Boolean(useOf(declared)) && (state.fig !== 'dh' || hasCommonPlant(declared))
}
/** The same in the place of a first picture: the bars of a study fill with the tabs, and the month stands in words. */
function passOn() {
  if (!state.busy) return
  const { style } = el('tabs'),
    words = document.getElementById('month-now'),
    done = comesLast() ? String(reached(state.progress)) : style.getPropertyValue('--' + state.fig)
  for (const bars of document.querySelectorAll<HTMLElement>('.studyLead .twoBars')) {
    bars.style.setProperty('--done', done)
    bars.style.setProperty('--pace', style.getPropertyValue('--pace'))
  }
  if (words) words.textContent = monthNow()
}
/** Each figure is a calculation of its own: the bar in its tab fills while it is made. See `filling` in head.ts. */
function showWork() {
  const { dataset } = document.body
  if (state.busy) pace()
  for (const key of mains)
    el('tabs').style.setProperty('--' + key, String(state.busy ? reached(state.done[key] ?? 0) : 1))
  passOn()
  el('tabs').classList.toggle('starting', isStarting())
  if (state.busy) {
    clearTimeout(leaving)
    leaving = undefined
    if (dataset.work !== 'on') coming ??= setTimeout(renderSlow, patience)
    return
  }
  clearTimeout(coming)
  coming = undefined
  if (dataset.work === 'on') {
    dataset.work = 'done'
    leaving = setTimeout(() => delete dataset.work, 600)
  }
}
function renderSlow() {
  coming = undefined
  if (!state.busy) return
  document.body.dataset.work = 'on'
  renderBusy()
}
/** Why the house has no year, and the ways on. `first`: it never had one, so nothing of another house is on screen. */
function showFailure(root: HTMLElement, first: boolean) {
  const earlier = houseBefore(),
    home = buildingWords(state.inputs)
  show(
    root,
    h(
      'b',
      { class: state.error ? 'bad' : '' },
      state.error ? notCalculated(home) : L('Il manque un fichier météo', 'A weather file is missing')
    ),
    h(
      'span',
      state.error || state.notice,
      first ? '' : L(` L’image est celle ${home.of} d’avant.`, ` The picture is that of ${home.previous}.`)
    ),
    state.notice
      ? h('button.link', { type: 'button', onclick: () => go({ sheet: 'weather' }) }, L('Choisir…', 'Choose…'))
      : null,
    state.error && (first || state.unloaded) ? again('button.link') : null,
    earlier || !first
      ? h(
          'button.link',
          { type: 'button', onclick: backToShown },
          earlier
            ? backTo(earlier)
            : L(`Revenir ${home.e ? 'à la maison' : 'au bâtiment'} d’avant`, `Go back to ${home.previous}`)
        )
      : null
  )
}
/** The strip over the picture while it does not match the settings beside it. */
export function renderBusy() {
  showWork()
  const root = el('busy'),
    // The description has no other place to say that the first year of its house failed.
    first = !state.run && state.describing && Boolean(state.error || state.notice),
    late = stale() || first,
    known = Boolean(ahead())
  document.body.dataset.ahead = String(known)
  document.body.dataset.stale = String(late || state.busy)
  document.body.dataset.pale = String(late && (!state.busy || document.body.dataset.work === 'on'))
  root.hidden = !late
  root.classList.toggle('still', !state.busy)
  if (!late) return show(root)
  if (state.busy) {
    const { changed } = buildingWords(state.inputs)
    const picture = state.describing
        ? known || followed()
          ? ''
          : L('Les chiffres arrivent un par un.', 'The figures come one by one.')
        : known || followed()
          ? L(
              `Les chiffres sont ceux ${changed}, l’image est encore celle d’avant.`,
              `The figures are those ${changed}, the picture is still the previous one.`
            )
          : mains.some(key => ahead(key))
            ? L(
                `Les premiers chiffres sont ceux ${changed}, l’image est encore celle d’avant.`,
                `The first figures are those ${changed}, the picture is still the previous one.`
              )
            : L(
                'Les chiffres arrivent un par un, l’image est encore celle d’avant.',
                'The figures come one by one, the picture is still the previous one.'
              ),
      words = L('Calcul de l’année…', 'Calculating the year…')
    // Said once, and again when the figures come before the picture. The page shows it by what is pale.
    return show(root, h('b', words), h('span', picture))
  }
  showFailure(root, first)
}
