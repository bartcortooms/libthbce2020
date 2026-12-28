// Every colour of the Atelier, once, in two looks: by day and in the evening. `build.js` writes them into the stylesheet as
// variables, so a chart and the page around it cannot drift apart. They are matte, like chalk on a sheet in the shade: by
// day nothing is pure white, in the evening nothing is pure black, and no surface is saturated, because the page is looked
// at for a long time. A quantity keeps its hue from one look to the other.
// The data hues were checked for colour-vision separation, and a hue never stands without its label.
/** Red, green and blue, from 0 to 255. */
export type Rgb = number[]
const hex = (value: string): Rgb => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16))

const day = {
  // Paper and ink
  ink: '#282e42',
  soft: '#474f62',
  faint: '#525a6c',
  paper: '#f9f9f9',
  ground: '#dcdfe4',
  raised: '#e6e8ec',
  tab: '#dcdfe4',
  hair: '#dbdee4',
  rule: '#cdd1d9',
  edge: '#b5bbc7',
  mark: '#848c9e',
  // What can be pressed. The visitor's own prediction takes the same blue: its shape and its label tell it apart.
  accent: '#3d4e79',
  'accent-dark': '#32426a',
  'accent-off': '#b3bbcc',
  tint: '#dfe3eb',
  track: '#d5d9e0',
  'track-fill': '#b8bfcc',
  // Words on a colour of the data, and what a shadow is made of
  'on-fill': '#282e42',
  cast: '#30374a',
  // Against a ceiling: the bar of a figure, the verdict in words, and the hatching of what lies over the ceiling
  level: '#62869c',
  hatch: '#aab2c0',
  good: '#326450',
  over: '#923838',
  // From one house to another: every figure is better when it is lower
  less: '#326452',
  more: '#73557a',
  // Needs of the fabric
  heating: '#d29380',
  // The same two as words
  'heating-word': '#8c4432',
  'cooling-word': '#3c5c8e',
  cooling: '#89a4cc',
  sun: '#e2c78b',
  people: '#c3bbd0',
  felt: '#b26854',
  'felt-dark': '#8a4c3d',
  mass: '#9a93b3',
  'heating-pale': '#ecd6cd',
  'cooling-pale': '#d7e0ec',
  excess: '#dba679',
  'excess-pale': '#eedac5',
  // What comes in and what leaves by itself
  'flow-sun': '#e8d39e',
  'flow-opaque': '#e8dbb9',
  'flow-people': '#c8c0d4',
  'flow-mass': '#d0d1de',
  'flow-loss': '#b8cdd9',
  'flow-loss-most': '#a0bccc',
  // The air of a picture: that of winter, that of summer, and that of neither
  winter: '#e6ebf1',
  summer: '#f1ecdf',
  air: '#e8eaee',
  // The table the model stands on
  scene: '#f0f1f3',
  'scene-line': '#ced4dd',
  // Uses of energy, and where it comes from. Heating is the red of the needs; orange is kept for heat that is too much.
  'use-heating': '#d29380',
  'use-water': '#b9a6c4',
  'use-light': '#e3cc96',
  'use-fans': '#97baab',
  'use-cooling': '#89a4cc',
  'made-heating': '#e6c3b7',
  'made-water': '#d9cde0',
  'made-lost': '#d3d7df',
  'made-pipes': '#dadde4',
  'from-air': '#abc3d1',
  'from-air-pale': '#d3dfe7',
  'from-ground': '#b5a78e',
  'from-ground-pale': '#ddd5c6',
  'from-grid': '#5d6885',
  'from-sun': '#dabb78',
  'from-gas': '#929bb0',
  'from-wood': '#b19a82',
  'from-network': '#b3999d',
  opening: '#a9bfd3',
  // The house in section, and arrows of heat
  shell: '#f9f9f9',
  'shell-edge': '#bec4d0',
  'arrow-cold': '#adc4d5',
  'arrow-warm': '#dfb9aa',
  // The scale model: white card, cooler and darker where the sun does not reach. The shade multiplies a colour.
  card: '#f8f8f7',
  'card-plain': '#f0f1f4',
  'card-soil': '#cfc8b8',
  // The colours of a wall or a roof that somebody chose. A light one is the card itself.
  'card-medium': '#d8d1c3',
  'card-dark': '#a29b91',
  'card-black': '#67676c',
  'card-deep': '#e0e3e9',
  'card-shutter': '#cfd4dd',
  pane: '#b4c7d6',
  shade: '#cbd0dc',
  void: '#dfe2e8',
  reveal: '#d0d5de',
  // The facade of a study: one half on a winter evening, one on a summer day. `lit` is a window with light behind it.
  'dusk-wall': '#c6cedb',
  'dusk-roof': '#8a94a9',
  'dusk-soil': '#cbd3df',
  'day-wall': '#f8f5ec',
  'day-roof': '#cbbdac',
  'day-soil': '#e0d7c2',
  lit: '#f0d6a2',
  'lit-foot': '#dba38a',
  'day-pane': '#aec4d4',
  'day-sky': '#e6edf0',
  // Heat on its way out: warm against the building, and cold where it is lost
  'loss-warm': '#cf9a88',
  'loss-cold': '#a9c1d2'
}
const night: typeof day = {
  ink: '#dfe3ec',
  soft: '#aab2c3',
  faint: '#a7afc0',
  paper: '#323b4d',
  ground: '#161b26',
  raised: '#252c39',
  tab: '#161b26',
  hair: '#333c4d',
  rule: '#3f495c',
  edge: '#4c566a',
  mark: '#7d879c',
  accent: '#a6b9e2',
  'accent-dark': '#bccbea',
  'accent-off': '#56617a',
  tint: '#37435a',
  track: '#171d28',
  'track-fill': '#56617a',
  'on-fill': '#171c27',
  cast: '#06080d',
  level: '#7d9db1',
  hatch: '#566077',
  good: '#8fc4aa',
  over: '#e6a29b',
  less: '#8fc4aa',
  more: '#bdaacb',
  heating: '#cf8d7a',
  'heating-word': '#e3a896',
  'cooling-word': '#a3bde6',
  cooling: '#86a2cc',
  sun: '#d3b878',
  people: '#a79dbd',
  felt: '#dd9a86',
  'felt-dark': '#e8b3a2',
  mass: '#a9a1c6',
  'heating-pale': '#6d4f49',
  'cooling-pale': '#384a66',
  excess: '#d3a077',
  'excess-pale': '#a5836a',
  'flow-sun': '#53492e',
  'flow-opaque': '#4d4735',
  'flow-people': '#474157',
  'flow-mass': '#4b4c64',
  'flow-loss': '#2d4055',
  'flow-loss-most': '#334a62',
  winter: '#1c2432',
  summer: '#2a2725',
  air: '#20262f',
  scene: '#1f252f',
  'scene-line': '#3d4657',
  'use-heating': '#cf8d7a',
  'use-water': '#a994ba',
  'use-light': '#d3b878',
  'use-fans': '#84ad9b',
  'use-cooling': '#86a2cc',
  'made-heating': '#7d5a52',
  'made-water': '#63566f',
  'made-lost': '#465063',
  'made-pipes': '#3d4657',
  'from-air': '#5f7f97',
  'from-air-pale': '#3a5064',
  'from-ground': '#8f8368',
  'from-ground-pale': '#4f4a3d',
  'from-grid': '#a9b4cd',
  'from-sun': '#d3b878',
  'from-gas': '#8d98ae',
  'from-wood': '#b19a82',
  'from-network': '#b3999d',
  opening: '#6f8ba3',
  shell: '#2a3241',
  'shell-edge': '#5b667c',
  'arrow-cold': '#5f7f97',
  'arrow-warm': '#a3705f',
  card: '#8b93a5',
  'card-plain': '#7e8698',
  'card-soil': '#6d6658',
  'card-medium': '#77736d',
  'card-dark': '#595857',
  'card-black': '#3f4047',
  'card-deep': '#697184',
  'card-shutter': '#5b6377',
  pane: '#55708a',
  shade: '#7f8aa3',
  void: '#2b3342',
  reveal: '#5b6377',
  'dusk-wall': '#364158',
  'dusk-roof': '#2c364a',
  'dusk-soil': '#263145',
  'day-wall': '#6b6558',
  'day-roof': '#48423a',
  'day-soil': '#3a352d',
  lit: '#dcbc7c',
  'lit-foot': '#c18670',
  'day-pane': '#6f8ba3',
  'day-sky': '#93a5b1',
  'loss-warm': '#b98070',
  'loss-cold': '#41607a'
}

function ramp(stops: string[]) {
  const colours = stops.map(hex)
  return (t: number): Rgb => {
    const x = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (colours.length - 1)
    const i = Math.min(colours.length - 2, Math.floor(x))
    return colours[i].map((value, k) => value + (colours[i + 1][k] - value) * (x - i))
  }
}
/** Magnitudes climb from what is nearly the page to the strongest tone of one hue: dark by day, bright in the evening. */
const ramps = {
  day: {
    heat: ramp(['#f3eee8', '#eddfd5', '#e4cbbd', '#dbb3a1', '#cb9583', '#b07465', '#8b584e', '#643f3a']),
    cold: ramp(['#eef1f5', '#dfe6ef', '#cad6e5', '#aebfd7', '#90a7c8', '#7089b0', '#556c92', '#3e5072']),
    warmArm: ramp(['#e9ebee', '#ead6cd', '#deb8a9', '#c48a79', '#8f5750']),
    coolArm: ramp(['#e9ebee', '#d5dfea', '#b6c7dc', '#88a2c5', '#566e98']),
    blank: hex('#e9ebee'),
    uncounted: hex('#dadde3')
  },
  night: {
    heat: ramp(['#333240', '#4a3b43', '#664846', '#87584d', '#a96f5e', '#c98a74', '#e2aa90', '#f3cfb4']),
    cold: ramp(['#2b3445', '#33435c', '#3f5577', '#506c94', '#6885b0', '#86a2cc', '#a8c0e2', '#cbdcf3']),
    warmArm: ramp(['#343c4b', '#594843', '#865b50', '#b87c69', '#e0a48e']),
    coolArm: ramp(['#343c4b', '#3a4c66', '#4c6890', '#6f90bf', '#a3bfe6']),
    blank: hex('#272e3b'),
    uncounted: hex('#1e242e')
  }
}
export type Look = keyof typeof ramps
let shown = ramps.day
/** The colours of the look on screen. They change where they stand, so a drawing asks for them when it is made. */
export const palette = { ...day }
export type Colour = keyof typeof palette
export function wear(look: Look) {
  Object.assign(palette, look === 'night' ? night : day)
  shown = ramps[look]
}
const variables = (colours: typeof day) =>
  Object.entries(colours)
    .map(([name, value]) => '--' + name + ':' + value)
    .join(';')
/** Paper is white at any hour: a printed page has the colours of the day. */
export const cssVariables = () =>
  `:root{color-scheme:light;${variables(day)}}` +
  `@media not print{:root[data-look="night"]{color-scheme:dark;${variables(night)}}}`

export const heat = (t: number) => shown.heat(t)
export const cold = (t: number) => shown.cold(t)
/** Signed quantities: t in [-1, 1], zero recedes into the page. */
export const diverging = (t: number) => (t >= 0 ? shown.warmArm(t) : shown.coolArm(-t))
/** Temperature on one continuous scale, cold blue through neutral to hot. */
export const temperature = (celsius: number, low = -5, high = 35) => diverging((2 * (celsius - low)) / (high - low) - 1)
/** From the blank cell to one colour of the palette. */
export const towards =
  (name: Colour) =>
  (t: number): Rgb => {
    const end = hex(palette[name])
    return shown.blank.map((value, i) => value + (end[i] - value) * Math.min(1, Math.max(0, t)))
  }
/** Cells of the year in which nothing happens, and cells that cannot count. */
export const blank = () => shown.blank
export const uncounted = () => shown.uncounted

export const css = ([r, g, b]: Rgb) => 'rgb(' + Math.round(r) + ' ' + Math.round(g) + ' ' + Math.round(b) + ')'
const luminance = (rgb: Rgb) =>
  rgb
    .map(value => {
      const c = value / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    .reduce((acc, value, i) => acc + value * [0.2126, 0.7152, 0.0722][i], 0)
/** Ink or paper, whichever has the higher contrast on a ramp colour. */
export const inkOn = (rgb: Rgb) => {
  const on = luminance(rgb),
    against = (colour: string) => {
      const other = luminance(hex(colour))
      return (Math.max(on, other) + 0.05) / (Math.min(on, other) + 0.05)
    }
  return against(palette.ink) > against(palette.paper) ? palette.ink : palette.paper
}
