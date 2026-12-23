// What is seen while a year is calculated: that year going by. The calculation works through 8,760 hours, once for the
// needs, once for the summer and once for the equipment. The light of those hours comes over the band of the year, day by
// day as they are calculated, with the sun in front. The nights are as long as they are at that place. When the figures
// are there, the sun crosses once more and leaves the new year behind it.
import { h } from './dom.ts'
import { L, dayLabel } from './i18n.ts'
import { daylight, palette } from './color.ts'
import { declare, siteOfDeclaration } from './model.ts'
import { still, within } from './screen.ts'
import { state } from './store.ts'
import { ease, rowOf } from './tools.ts'
import type { Site } from './types.ts'

/** The place for the sky in a picture, and the date that goes with the sun. It takes no click from what lies under it. */
export const skyOver = (cls = '') => h('div.sky', { class: cls, 'aria-hidden': 'true' }, h('canvas'), h('b.sunDate'))

/** What the house goes through in the pass under way. */
export function passWords() {
  const words = {
    'Th-B': L(
      'L’année entière : combien de chaleur et de froid lui faut-il ?',
      'The whole year: how much heating and cooling does it need?'
    ),
    'Th-D': L(
      'L’été, sans climatisation : combien de temps y fait-il trop chaud ?',
      'The summer, with no air conditioning: how long is it too hot?'
    ),
    'Th-C': L(
      'Ses équipements, heure par heure : que faut-il acheter ?',
      'Its equipment, hour by hour: what has to be bought?'
    )
  }
  return words[state.phase as keyof typeof words] ?? words['Th-B']
}

// ---- The sun over a place
const rad = Math.PI / 180
interface Light {
  /** One column a day and four rows an hour of legal time. */
  image: HTMLCanvasElement
  /** The height of the sun at its highest, by day: 0 at the winter solstice, 1 at the summer one. */
  rise: (day: number) => number
  /** When it is highest, as a share of the day. */
  noon: (day: number) => number
  /** Points of the night that shine: day, share of the day, and a moment of their own. */
  stars: [day: number, at: number, phase: number][]
}
const declination = (day: number) => -23.45 * Math.cos(((day + 10.5) * 2 * Math.PI) / 365)
/** Legal time minus solar time at a place, in hours. */
const aheadOfSun = (day: number, longitude: number) => {
  const noon = Math.floor(within(0, day, 364))
  return 12 - (rowOf(noon, 12) % 24) - longitude / 15
}
function lightOver(latitude: number, longitude: number): Light {
  const rows = 96,
    image = h('canvas', { width: 365, height: rows }),
    pen = image.getContext('2d')!,
    pixels = pen.createImageData(365, rows),
    height = (day: number, clock: number) => {
      const tilt = declination(day) * rad,
        turn = (clock - aheadOfSun(day, longitude) - 12) * 15 * rad
      return (
        Math.asin(
          Math.sin(latitude * rad) * Math.sin(tilt) + Math.cos(latitude * rad) * Math.cos(tilt) * Math.cos(turn)
        ) / rad
      )
    }
  for (let day = 0; day < 365; day++)
    for (let row = 0; row < rows; row++)
      pixels.data.set([...daylight(height(day, (24 * (row + 0.5)) / rows)), 255], 4 * (row * 365 + day))
  pen.putImageData(pixels, 0, 0)
  const stars: Light['stars'] = []
  // Always the same ones: a golden step spreads them without a pattern.
  for (let i = 1; stars.length < 70 && i < 600; i++) {
    const day = (i * 0.61803 * 365) % 365,
      at = (i * 0.75488) % 1
    if (height(day, 24 * at) < -15) stars.push([day, at, i])
  }
  return {
    image,
    rise: day => (declination(day) + 23.45) / 46.9,
    // The clock goes forward in one night. The sun takes a few days over it.
    noon: day => [-6, -3, 0, 3, 6].reduce((acc, by) => acc + (12 + aheadOfSun(day + by, longitude)) / 24, 0) / 5,
    stars
  }
}

// ---- One picture of it
/** How much of what lies under it the sky covers after a number of passes. */
const cover = (passes: number, all: number) =>
  passes <= 0 ? 0 : all < 2 ? 1 : 0.6 + (0.4 * (Math.min(passes, all) - 1)) / (all - 1)

interface Moment {
  /** Passes done, with the part of the one under way. */
  at: number
  all: number
  /** The share of the year that is uncovered again, at the end. */
  open: number | undefined
  /** Seconds, for what moves by itself. */
  time: number
  calm: boolean
}
function drawSun(pen: CanvasRenderingContext2D, x: number, y: number, r: number, time: number) {
  const glow = pen.createRadialGradient(x, y, r * 0.6, x, y, r * 3)
  glow.addColorStop(0, palette['sun-glow'] + 'cc')
  glow.addColorStop(1, palette['sun-glow'] + '00')
  pen.fillStyle = glow
  pen.beginPath()
  pen.arc(x, y, r * 3, 0, 7)
  pen.fill()
  pen.strokeStyle = palette['sun-edge']
  pen.lineWidth = Math.max(1.2, r * 0.13)
  pen.lineCap = 'round'
  pen.beginPath()
  for (let i = 0; i < 12; i++) {
    const turn = time * 0.6 + (i * Math.PI) / 6,
      // Every other ray breathes.
      out = r * (1.62 + (i % 2 ? 0.14 : -0.02) * Math.sin(time * 5))
    pen.moveTo(x + Math.cos(turn) * r * 1.3, y + Math.sin(turn) * r * 1.3)
    pen.lineTo(x + Math.cos(turn) * out, y + Math.sin(turn) * out)
  }
  pen.stroke()
  const disc = pen.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r)
  disc.addColorStop(0, palette['sun-heart'])
  disc.addColorStop(1, palette['sun-disc'])
  pen.fillStyle = disc
  pen.beginPath()
  pen.arc(x, y, r, 0, 7)
  pen.fill()
}
function drawSky(root: HTMLElement, light: Light, { at, all, open, time, calm }: Moment) {
  const canvas = root.firstElementChild as HTMLCanvasElement,
    date = root.lastElementChild as HTMLElement,
    { clientWidth: w, clientHeight: tall } = root
  if (!w || !tall) return
  const fine = Math.min(2, devicePixelRatio || 1),
    [wide, high] = [Math.round(w * fine), Math.round(tall * fine)]
  if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high })
  const pen = canvas.getContext('2d')!
  pen.setTransform(fine, 0, 0, fine, 0, 0)
  pen.clearRect(0, 0, w, tall)
  const pass = Math.min(all - 1, Math.floor(at)),
    share = open ?? Math.min(1, at - pass),
    x = share * w,
    [done, next] = open === undefined ? [cover(pass, all), cover(pass + 1, all)] : [1, 0],
    // The light comes in over a few days, and not along an edge.
    soft = w * 0.05,
    steps = Math.ceil(soft / 1.5)
  const band = (from: number, to: number, alpha: number) => {
    if (to <= from || alpha <= 0) return
    pen.globalAlpha = alpha
    pen.drawImage(light.image, (365 * from) / w, 0, (365 * (to - from)) / w, 96, from, 0, to - from, tall)
  }
  band(0, x - soft, next)
  for (let i = 0; i < steps; i++) {
    const from = x - soft + (soft * i) / steps
    band(Math.max(0, from), from + soft / steps, next + ((done - next) * (i + 0.5)) / steps)
  }
  band(Math.max(0, x), w, done)
  pen.fillStyle = palette.paper
  for (const [day, clock, phase] of light.stars) {
    const place = (day / 365) * w,
      shown = place < x ? next : done
    if (!shown) continue
    pen.globalAlpha = shown * (calm ? 0.6 : 0.45 + 0.4 * Math.sin(time * 2.2 + phase * 2.4))
    pen.beginPath()
    pen.arc(place, clock * tall, 0.6 + (phase % 3) * 0.25, 0, 7)
    pen.fill()
  }
  // The year is a ring: the sun leaves at one end and comes back at the other.
  const near = within(0, (Math.min(share, 1 - share) * 365) / 9, 1),
    day = share * 365,
    y = light.noon(day) * tall
  date.style.opacity = calm || open !== undefined ? '0' : String(near)
  pen.globalAlpha = calm ? 0 : near
  if (calm) return
  drawSun(pen, x, y, within(6, tall * (0.1 + 0.055 * light.rise(day)), 26), time)
  pen.globalAlpha = 1
  const words = dayLabel(Math.min(364, Math.floor(day)))
  if (date.textContent !== words) date.textContent = words
  const room = within(14, tall * 0.3, 52),
    // Beside the sun, on the side it goes to while there is room.
    after = x + room + date.offsetWidth + 6 < w
  date.style.transform =
    `translate(${(after ? x + room : x - room).toFixed(1)}px, ${y.toFixed(1)}px) ` +
    `translate(${after ? 0 : -100}%, -50%)`
}

// ---- The time it takes
let light: Light | undefined,
  lightFor = '',
  frame: number | undefined,
  /** Where the sun is, in passes, and where the calculation is. */
  at = 0,
  goal = 0,
  goalSince = 0,
  /** Passes a second, as measured. */
  pace = 0.8,
  last = 0,
  ending: number | undefined
const crossing = 900

function lightHere() {
  const site = siteOfDeclaration(declare(state.inputs)) as Partial<Site>,
    { latitude = 47, longitude = 2 } = site,
    name = latitude + ' ' + longitude
  if (name !== lightFor || !light) [light, lightFor] = [lightOver(latitude, longitude), name]
  return light
}
function paint(now: number) {
  frame = undefined
  const calm = still(),
    past = Math.min(0.1, (now - last) / 1000)
  last = now
  if (ending === undefined) {
    // News comes once a month of the year. In between the sun goes on at its pace, never further than the next month.
    const ahead = goal + Math.min(1 / 12, (pace * (now - goalSince)) / 1000)
    at = calm ? goal : at + Math.max(0, ahead - at) * (1 - Math.exp(-past / 0.09))
  }
  const share = ending === undefined ? undefined : within(0, (now - ending) / crossing, 1)
  if (share === 1) return clear()
  for (const root of document.querySelectorAll<HTMLElement>('.sky'))
    drawSky(root, lightHere(), {
      at: Math.min(at, state.passes),
      all: state.passes,
      open: share === undefined ? undefined : ease(share),
      time: now / 1000,
      calm
    })
  if (!calm) frame = requestAnimationFrame(paint)
}
function clear() {
  cancelAnimationFrame(frame!)
  frame = ending = undefined
  delete document.body.dataset.sky
}
/** Follows the calculation: called when it starts, moves on and ends. */
export function followSky() {
  const now = performance.now(),
    { sky } = document.body.dataset
  if (state.busy) {
    const next = state.progress * state.passes
    // Another house was asked for on the way, or this is the start.
    if (sky !== 'on' || next < goal) [at, goal, goalSince, last] = [next, next, now, now]
    else if (next > goal) {
      pace = within(0.1, 0.7 * pace + (300 * (next - goal)) / Math.max(1, now - goalSince), 4)
      goal = next
      goalSince = now
    }
    ending = undefined
    document.body.dataset.sky = 'on'
    frame ??= requestAnimationFrame(paint)
  } else if (sky === 'on') {
    if (still() || !state.run || state.error || state.notice) return clear()
    document.body.dataset.sky = 'end'
    ending = now
    frame ??= requestAnimationFrame(paint)
  }
}
