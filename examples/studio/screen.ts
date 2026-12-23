// How the page stands on this screen: every width and every wish of the visitor that the drawing depends on. The
// stylesheet has the same widths.
import { el } from './dom.ts'

const small = '(max-width: 1180px)'
/** The page is that of a phone or a tablet: settings and questions open as a sheet from the foot. */
export const phone = () => matchMedia(small).matches
export const onPhoneChange = (act: () => void) => matchMedia(small).addEventListener('change', act)
/** A finger: nothing can be pointed at before it is chosen. */
export const touch = () => matchMedia('(hover: none)').matches
/** How many years can be calculated side by side: one on a phone or where memory or processors are few. */
export function spareWorkers() {
  const { deviceMemory = 8, hardwareConcurrency = 1 } = navigator as Navigator & { deviceMemory?: number }
  return phone() || touch() || deviceMemory < 8 || hardwareConcurrency < 4 ? 1 : 2
}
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
/** A chart over time takes the width there is, so its words keep their size. The other upright pictures have one size. */
export const breadth = (narrow: boolean) => (narrow ? Math.max(330, Math.min(840, el('stage').clientWidth - 28)) : 1100)
/** Whether a picture has to be drawn again when its column goes from one width to another. */
export const reflows = (from: number, to: number) => from !== to && (from < wide || to < wide)
