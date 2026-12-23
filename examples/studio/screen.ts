// How the page stands on this screen: every width and every wish of the visitor that the drawing depends on. The
// stylesheet has the same widths.
import { el } from './dom.ts'

const small = '(max-width: 1180px)'
/** The page is that of a phone or a tablet: settings and questions open as a sheet from the foot. */
export const phone = () => matchMedia(small).matches
export const onPhoneChange = (act: () => void) => matchMedia(small).addEventListener('change', act)
/** The width of a phone: a row of buttons holds two groups and no third. */
export const slim = () => matchMedia('(max-width: 700px)').matches
/** A finger: nothing can be pointed at before it is chosen. */
export const touch = () => matchMedia('(hover: none)').matches
/** How many years can be calculated side by side: one on a phone or where memory or processors are few, else two or three. */
export function spareWorkers() {
  const { deviceMemory = 8, hardwareConcurrency = 1 } = navigator as Navigator & { deviceMemory?: number }
  return phone() || touch() || deviceMemory < 8 || hardwareConcurrency < 4 ? 1 : hardwareConcurrency < 8 ? 2 : 3
}
/**
 * The year of Bbio is drawn on the opened house. A candidate beside the closed one, with no control on the page:
 * `?maison=ouverte` shows it, `?maison=fermee` the closed one. A copy of the page can carry a wish of its own.
 */
export const opened = () =>
  (new URLSearchParams(location.search).get('maison') ?? document.documentElement.dataset.maison) === 'ouverte'
/** The visitor asked for less motion. */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** After another house came on screen, the keyboard and the reader's eye go to what the page says of it. */
export const toHeadline = () =>
  // The page is drawn, and a sheet over it closed, after the gesture that led here.
  setTimeout(() => {
    if (phone()) scrollTo(0, 0)
    el('headline')?.focus({ preventScroll: true })
  })

/** Below this width of its column a picture can be drawn narrow. */
const wide = 880
/** The picture is drawn narrow on a phone, and wherever its column is no wider than one. */
export const isNarrow = () => el('stage').clientWidth < (phone() ? wide : 840)
/** The width a picture is drawn at: the width it has, so that its words keep one size and its shapes take the rest. */
export const breadth = (narrow: boolean) => {
  const has = el('image').clientWidth
  return narrow ? Math.max(330, Math.min(840, has)) : Math.max(790, Math.min(1720, has))
}
/** `value` when it lies between two bounds, the nearest bound otherwise. */
export const within = (low: number, value: number, high: number) => Math.max(low, Math.min(high, value))
/** The two pictures of one hour share a width: the first is the larger, up to where it gains nothing more. */
export function twoColumns(W: number, gap = 26): [number, number] {
  const first = Math.round(within(470, Math.min((W - gap) * 0.63, W - gap - 318), 900))
  return [first, Math.min(640, W - gap - first)]
}
