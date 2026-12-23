// A row of the accounts lights its part of the picture: pointed at, touched or reached with the keyboard.
import { el } from './dom.ts'
import type { Figure } from './types.ts'
import { state } from './store.ts'

/** What a row stands for in the pictures. */
const partOf = (row: HTMLElement) =>
  row.dataset.part ??
  row.querySelector<HTMLElement>('[data-key^="part-path-"]')?.dataset.key!.slice(5) ??
  row.querySelector<HTMLElement>('.sw')?.dataset.tone
/** The accounts of energy count by use, its picture by what each use becomes. */
const same: Record<string, string[]> = {
  heating: ['heating', 'n-system'],
  cooling: ['cooling', 'n-system'],
  'use-heating': ['use-heating', 'made-heating', 'made-pipes'],
  'use-water': ['use-water', 'made-water', 'made-lost']
}
let held: string | undefined
export function light(part: string | undefined) {
  const root = el('stage'),
    // A row of the balance names a flow: « path-sun » is the sun, while « sun » alone is the light bulb.
    keys = part ? (same[part] ?? [part]) : [],
    flow = part?.startsWith('path-') ? [part.slice(5)] : keys,
    { fig } = state as { fig: Figure }
  // Lighting is a part of the sum and no stream of the balance: there, « sun » is that of the sky.
  const streams = fig === 'bbio' && part === 'sun' ? [] : flow
  for (const svg of root.querySelectorAll('#image svg.flow, #image svg.thermo, #image svg.network, #image svg.lanes')) {
    const nodes = [...svg.querySelectorAll<SVGElement>('[data-part]')],
      hit = nodes.some(node => streams.includes(node.dataset.part!))
    svg.classList.toggle('lit', hit)
    for (const node of nodes) node.classList.toggle('on', hit && streams.includes(node.dataset.part!))
  }
  const parts = [...root.querySelectorAll<HTMLElement>('#sum-parts i[data-tone]')],
    hit = parts.some(node => keys.includes(node.dataset.tone!))
  el('sum-parts')?.classList.toggle('lit', hit)
  for (const node of parts) node.classList.toggle('on', hit && keys.includes(node.dataset.tone!))
}
const rowAt = (target: EventTarget | null) => (target as Element | null)?.closest?.<HTMLElement>('#numbers tbody tr')
export function bindLight() {
  let on: HTMLElement | null | undefined
  const show = (target: EventTarget | null) => {
    const row = rowAt(target)
    // Outside the accounts the picture lights what is pointed at in it.
    if (!row && !on) return
    on = row
    light((row && partOf(row)) ?? held)
  }
  document.addEventListener('pointerover', event => show(event.target))
  document.addEventListener('focusin', event => show(event.target))
  // On a touch screen, and for who wants to look away from the table, a click holds it.
  document.addEventListener('click', event => {
    const row = rowAt(event.target)
    if (!row) return
    const part = partOf(row)
    held = part === held ? undefined : part
    for (const other of document.querySelectorAll<HTMLElement>('#numbers tbody tr'))
      other.classList.toggle('held', other === row && Boolean(held))
    light(held)
  })
}
/** Another picture holds nothing. */
export const letGo = () => (held = undefined)
