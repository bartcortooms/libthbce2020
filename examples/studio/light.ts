// A row of the accounts lights its part of the sum over them, and leads to its part of the picture. So does a part of the
// sum under the picture: both show the same energy.
import { el } from './dom.ts'
import { state } from './store.ts'
import { toView } from './view.ts'

/** What a row stands for in the pictures. */
const partOf = (row: HTMLElement) =>
  row.dataset.part ??
  row.dataset.tone ??
  row.querySelector<HTMLElement>('[data-key^="part-path-"]')?.dataset.key!.slice(5) ??
  row.querySelector<HTMLElement>('.sw')?.dataset.tone
/** The accounts of energy count by use, its picture by what each use becomes. */
const same: Record<string, string[]> = {
  heating: ['heating', 'n-system'],
  cooling: ['cooling', 'n-system'],
  'use-heating': ['use-heating', 'made-heating', 'made-pipes'],
  'use-water': ['use-water', 'made-water', 'made-lost']
}
/** The names a part has in the picture. A row of the balance names a flow: « path-sun » is the sun, « sun » the light bulb. */
function namesOf(part: string | undefined) {
  if (!part) return []
  if (part.startsWith('path-')) return [part.slice(5)]
  // Lighting is a part of the sum and no stream of the balance: there, « sun » is that of the sky.
  return state.fig === 'bbio' && part === 'sun' ? [] : (same[part] ?? [part])
}
let held: string | undefined
export function light(part: string | undefined) {
  const root = el('stage'),
    keys = part ? (same[part] ?? [part]) : [],
    streams = namesOf(part)
  const has = (svg: Element) => streams.some(name => svg.querySelector(`[data-part="${CSS.escape(name)}"]`)),
    // The streams and their names are drawn apart, and a season can lack the part: the flows are lit as one picture.
    flows = [...root.querySelectorAll('#image svg.flow')].some(has)
  // What makes up for the heat of a season stands under it as a bar.
  root.querySelector('.exchange')?.classList.toggle('lit', flows)
  for (const node of root.querySelectorAll<HTMLElement>('.exchange :is([data-part], [data-parts])'))
    node.classList.toggle(
      'on',
      (node.dataset.part ?? node.dataset.parts!).split(' ').some(name => streams.includes(name))
    )
  for (const svg of root.querySelectorAll('#image svg.flow, #image svg.thermo, #image svg.network, #image svg.lanes')) {
    const nodes = [...svg.querySelectorAll<SVGElement>('[data-part]')],
      hit = svg.classList.contains('flow') ? flows : has(svg)
    svg.classList.toggle('lit', hit)
    for (const node of nodes) node.classList.toggle('on', hit && streams.includes(node.dataset.part!))
  }
  const parts = [...root.querySelectorAll<HTMLElement>('#sum-parts i[data-tone]')],
    hit = parts.some(node => keys.includes(node.dataset.tone!))
  el('sum-parts')?.classList.toggle('lit', hit)
  for (const node of parts) node.classList.toggle('on', hit && keys.includes(node.dataset.tone!))
}
const rowAt = (target: EventTarget | null) => (target as Element | null)?.closest?.<HTMLElement>('#numbers tbody tr')
/** Whether the picture of this moment has the part of a row. It stands behind the accounts, out of sight. */
const drawn = (part: string | undefined) =>
  namesOf(part).some(name => el('image').querySelector(`svg [data-part="${CSS.escape(name)}"]`))
/** A part of the sum under the picture, or its name where it is too thin to hold it. What the picture does not show lights nothing. */
function sumPartAt(target: EventTarget | null) {
  if (state.view !== 'image') return null
  const part = (target as Element | null)?.closest?.<HTMLElement>('#sum-parts [data-tone], .sumKeys [data-tone]')
  return part && drawn(part.dataset.tone) ? part : null
}
/** The rows that lead to their part of the picture. Tells whether there are any. */
export function markRows() {
  let any = false
  for (const row of document.querySelectorAll<HTMLElement>('#numbers tbody tr')) {
    const leads = drawn(partOf(row))
    any ||= leads
    row.classList.toggle('leads', leads)
    if (leads) row.tabIndex = 0
    else row.removeAttribute('tabindex')
  }
  return any
}
export function bindLight() {
  let on: HTMLElement | null | undefined
  const show = (target: EventTarget | null) => {
    const row = rowAt(target) ?? sumPartAt(target)
    // Outside the accounts and the sum the picture lights what is pointed at in it.
    if (!row && !on) return
    on = row
    light((row && partOf(row)) ?? held)
  }
  /** From a row to its part of the picture, which stays lit until a click elsewhere. */
  function follow(target: EventTarget | null) {
    const row = rowAt(target)
    if (!row?.classList.contains('leads') || (target as Element).closest('button, a, summary')) return false
    const part = partOf(row)
    on = undefined
    toView('image')
    // The page is drawn after the gesture.
    queueMicrotask(() => {
      held = part
      light(part)
    })
    return true
  }
  document.addEventListener('pointerover', event => show(event.target))
  document.addEventListener('focusin', event => show(event.target))
  document.addEventListener('keydown', event => {
    if (event.key === 'Enter' && follow(event.target)) el('stage').focus({ preventScroll: true })
  })
  document.addEventListener('click', event => {
    if (follow(event.target) || !held) return
    held = undefined
    light(undefined)
  })
}
/** Another picture holds nothing. */
export const letGo = () => (held = undefined)
