// The first screen of a computer holds the picture, its sum and the whole year under them. On a low screen the words
// between them give way, one after the other, and stand over the accounts, in « Le calcul ». The picture never does.
import { h } from './dom.ts'
import { phone } from './screen.ts'
import { state } from './store.ts'

/** Up to this height the year stands at the foot of the first screen. On a higher one it follows the picture. */
const low = 950
/** What stands over the accounts for now, each with the place it came from. */
let moved: { node: HTMLElement; place: Comment }[] = []

/** The words that gave way, for the top of the accounts. */
export const fromPicture = () => (moved.length ? h('div.fromPicture', ...moved.map(({ node }) => node)) : null)
/** Everything back in its place, for the year that adds up. */
export function giveWordsBack() {
  for (const { node, place } of moved) place.replaceWith(node)
  moved = []
}
export const forgetWords = () => (moved = [])

/** What gives way, in this order. The link to the accounts and what the bar covers stay beside the bar. */
const words = ['.sum > p', '.largest', '.stageHead p:not(.ours)', '.flowLead', '.studySays p', '.caveat']
const last = ['.sum']
/** Fits the year on the first screen and says so, or leaves all as it is where it cannot fit. */
export function fitFirstScreen(root: HTMLElement) {
  const strip = document.querySelector<HTMLElement>('.strip')
  if (phone() || !strip) return false
  root.style.minHeight = ''
  const over = () => strip.getBoundingClientRect().bottom + scrollY - innerHeight
  const study = root.querySelector('.studyLead'),
    // In a small column the names under the bar can take a second row with a change on trial: its room is kept, so that
    // the change moves nothing.
    spare = root.clientWidth < 700 ? 24 : 0
  // With the accounts open the largest loss stands right beside the picture, and leaves it first.
  const order = state.beside === 'calc' ? ['.largest', ...words] : words
  for (const name of study ? [...order, ...last] : order) {
    if (over() <= -spare) break
    const node = root.querySelector<HTMLElement>(name)
    if (!node) continue
    const place = document.createComment('')
    if (name === '.sum > p')
      root.querySelector('.sumFoot')?.append(...node.querySelectorAll(':scope > :is(strong:first-child, .toNumbers)'))
    node.replaceWith(place)
    moved.push({ node, place })
  }
  // What gave way after the largest loss can have left room enough for it.
  const at = moved.findIndex(({ node }) => node.matches('.largest')),
    back = state.beside !== 'calc' && at < moved.length - 1 ? moved[at] : undefined
  if (back) {
    back.place.replaceWith(back.node)
    if (over() > -spare) back.node.replaceWith(back.place)
    else moved.splice(at, 1)
  }
  if (over() > 0) {
    giveWordsBack()
    return false
  }
  if (innerHeight > low) return false
  root.style.minHeight = Math.floor(root.getBoundingClientRect().height - over()) + 'px'
  return true
}
