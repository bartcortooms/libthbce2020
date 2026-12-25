// How the page stands on this screen: every width and every wish of the visitor that the drawing depends on. The
// stylesheet has the same widths.
import { el } from './dom.ts'

const small = '(max-width: 959px)'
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
/** The picture of the whole year, which leaves room for its sum and for the year under it. */
const ofYear = () => document.body.dataset.near === '0'
/** The least room in which a picture is laid out across: with less it stands upright, and none is ever scaled down. */
const across = () => (ofYear() ? 600 : 740)
/** The picture is drawn narrow on a phone, and wherever its column is no wider than one. */
export const isNarrow = () => (phone() ? el('stage').clientWidth < wide : el('image').clientWidth < across())
/** The width a picture is drawn at: the width it has, so that its words keep one size and its shapes take the rest. */
export const breadth = (narrow: boolean) => {
  const has = el('image').clientWidth
  return narrow ? Math.max(330, Math.min(840, has)) : Math.max(across(), Math.min(1720, has))
}
/** On a high screen there is room for all that belongs to the year. */
const high = 1200
/** The other series over the year take two rows, or one that scrolls on a low screen. The stylesheet has the same heights. */
const seriesRoom = () => (innerHeight >= 860 ? 61 : 29)
/** A high screen draws the hours of the year larger, and has room for their key. */
const largerYear = () => (innerHeight >= high ? within(0, (innerHeight - high) * 0.62, 380) + 46 : 0)
/** The three figures stand over the picture. The stylesheet has the same heights. */
const figuresRoom = () => (innerHeight > 830 ? 78 : 60)
/** So little room that the pictures give some of theirs to what is said of them. */
const given = () => (innerHeight < 760 ? 2 : innerHeight < 830 && el('stage').clientWidth < 760 ? 12 : 0)
/** The sum of the energy bought has two rows of names with a change beside it: on a low screen its picture leaves them room. */
export const givenToSum = () => (innerHeight < 760 ? 24 : innerHeight < 830 && el('stage').clientWidth < 760 ? 40 : 0)
/** The height of a picture of the year. On a computer its sum and the year under it stay on the first screen: `least` is what it has at any height. */
export const roomFor = (least: number, wanted: number, forSum = 0) =>
  phone()
    ? wanted
    : within(
        least - given() - forSum,
        innerHeight - given() - forSum - figuresRoom() - (innerHeight > 890 ? 410 : 366) - seriesRoom() - largerYear(),
        wanted
      )
/** A picture can be higher for its width where the screen has the height for it. */
export const ofWidth = (W: number, share: number) => W * share * (innerHeight >= high ? 1.3 : 1)
/** What stands at the foot of the first screen of a computer: the year, with its key where the screen is high. */
export const footOfScreen = () => document.querySelector(innerHeight >= high ? '.stripFoot' : '.strip')
/** `value` when it lies between two bounds, the nearest bound otherwise. */
export const within = (low: number, value: number, high: number) => Math.max(low, Math.min(high, value))
/** The two pictures of one hour share a width: the first is the larger, up to where it gains nothing more. */
export function twoColumns(W: number, gap = 26): [number, number] {
  const first = Math.round(within(470, Math.min((W - gap) * 0.63, W - gap - 318), 900))
  return [first, Math.min(640, W - gap - first)]
}
