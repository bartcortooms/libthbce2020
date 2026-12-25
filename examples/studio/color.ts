// Every colour of the Atelier, once. `build.js` writes them into the stylesheet as variables, so a chart and the
// page around it cannot drift apart. They are matte, like chalk on a sheet in the shade: nothing is pure white, nothing
// is pure black, and no surface is saturated, because the page is looked at for a long time. Only words are dark.
// The data hues were checked for colour-vision separation, and a hue never stands without its label.
/** Red, green and blue, from 0 to 255. */
export type Rgb = number[]
const hex = (value: string): Rgb => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16))

export const palette = {
  // Paper and ink
  ink: '#30374a',
  soft: '#4f5769',
  faint: '#596172',
  paper: '#f9f9f9',
  ground: '#dcdfe4',
  raised: '#e6e8ec',
  tab: '#dcdfe4',
  hair: '#dbdee4',
  rule: '#cdd1d9',
  edge: '#b5bbc7',
  mark: '#8c94a5',
  // What can be pressed. The visitor's own prediction takes the same blue: its shape and its label tell it apart.
  accent: '#465578',
  'accent-dark': '#3c4a6d',
  'accent-off': '#b3bbcc',
  tint: '#dfe3eb',
  track: '#d5d9e0',
  'track-fill': '#b8bfcc',
  // Against a ceiling
  good: '#3a6856',
  over: '#944040',
  // From one house to another: every figure is better when it is lower
  less: '#3a6858',
  more: '#73557a',
  // The same four as a bar: a surface can be paler than a word
  'good-fill': '#8fb5a1',
  'over-fill': '#cf9190',
  'less-fill': '#a6c6b7',
  'more-fill': '#c5b7cc',
  // Needs of the fabric. The two darker ones are for words in the colour of a band
  'heating-word': '#8f4a39',
  'cooling-word': '#456292',
  heating: '#d49c8b',
  cooling: '#93abce',
  sun: '#e3cc96',
  people: '#c3bbd0',
  felt: '#b67260',
  'felt-dark': '#8a4c3d',
  mass: '#9a93b3',
  'heating-pale': '#ecd6cd',
  'cooling-pale': '#d7e0ec',
  excess: '#ddb089',
  'excess-pale': '#eedac5',
  // What comes in and what leaves by itself
  'flow-sun': '#e9d7a9',
  'flow-opaque': '#e8dbb9',
  'flow-people': '#cdc6d7',
  'flow-mass': '#d0d1de',
  'flow-loss': '#c1d2dc',
  'flow-loss-most': '#abc3d1',
  // The air a picture stands in: that of its season, or of none in particular
  winter: '#e6ebf1',
  summer: '#f1ecdf',
  air: '#e8eaee',
  // The sheet that all of it lies on
  scene: '#f0f1f3',
  'scene-line': '#ced4dd',
  // Uses of energy, and where it comes from. Heating is the red of the needs; orange is kept for heat that is too much.
  'use-heating': '#d49c8b',
  'use-water': '#b9a6c4',
  'use-light': '#e3cc96',
  'use-fans': '#97baab',
  'use-cooling': '#93abce',
  'made-heating': '#e6c3b7',
  'made-water': '#d9cde0',
  'made-lost': '#d3d7df',
  'made-pipes': '#dadde4',
  'from-air': '#abc3d1',
  'from-air-pale': '#d3dfe7',
  'from-grid': '#5d6885',
  'from-sun': '#dabb78',
  'from-gas': '#929bb0',
  'from-wood': '#b19a82',
  opening: '#a9bfd3',
  // The house in section, and arrows of heat
  shell: '#f9f9f9',
  'shell-edge': '#bec4d0',
  'arrow-cold': '#adc4d5',
  'arrow-warm': '#dfb9aa',
  // The scale model: white card, cooler and darker where the sun does not reach. The shade multiplies a colour.
  card: '#f8f8f7',
  'card-plain': '#f0f1f4',
  'card-deep': '#e0e3e9',
  'card-shutter': '#cfd4dd',
  pane: '#b4c7d6',
  shade: '#cbd0dc',
  void: '#dfe2e8',
  reveal: '#d0d5de'
}
export type Colour = keyof typeof palette
export const cssVariables = () =>
  ':root{' +
  Object.entries(palette)
    .map(([name, value]) => '--' + name + ':' + value)
    .join(';') +
  '}'

function ramp(stops: string[]) {
  const colours = stops.map(hex)
  return (t: number): Rgb => {
    const x = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (colours.length - 1)
    const i = Math.min(colours.length - 2, Math.floor(x))
    return colours[i].map((value, k) => value + (colours[i + 1][k] - value) * (x - i))
  }
}
/** Magnitudes climb from the white page to a dark tone of one hue. */
export const heat = ramp(['#f7f3ef', '#f0e2d9', '#e6cdbf', '#dbb3a1', '#cb9583', '#b07465', '#8b584e', '#643f3a'])
export const cold = ramp(['#f3f6f9', '#e2e9f1', '#cad6e5', '#aebfd7', '#90a7c8', '#7089b0', '#556c92', '#3e5072'])
const warmArm = ramp(['#eff1f4', '#ecd9d0', '#deb8a9', '#c48a79', '#8f5750'])
const coolArm = ramp(['#eff1f4', '#d8e1ec', '#b6c7dc', '#88a2c5', '#566e98'])
/** Signed quantities: t in [-1, 1], zero recedes into the page. */
export const diverging = (t: number) => (t >= 0 ? warmArm(t) : coolArm(-t))
/** Temperature on one continuous scale, cold blue through neutral to hot. */
export const temperature = (celsius: number, low = -5, high = 35) => diverging((2 * (celsius - low)) / (high - low) - 1)
/** From the blank cell to one colour of the palette. */
export const towards = (name: Colour) => {
  const end = hex(palette[name])
  return (t: number): Rgb => blank.map((value, i) => value + (end[i] - value) * Math.min(1, Math.max(0, t)))
}
/** Cells of the year in which nothing happens, and cells that cannot count. */
export const blank = hex('#e9ebee'),
  uncounted = hex('#dadde3')

export const css = ([r, g, b]: Rgb) => 'rgb(' + Math.round(r) + ' ' + Math.round(g) + ' ' + Math.round(b) + ')'
const luminance = (rgb: Rgb) =>
  rgb
    .map(value => {
      const c = value / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    .reduce((acc, value, i) => acc + value * [0.2126, 0.7152, 0.0722][i], 0)
/** Dark or light ink, whichever has the higher contrast on a ramp colour. */
export const inkOn = (rgb: Rgb) => {
  const on = luminance(rgb),
    dark = luminance(hex(palette.ink))
  return (on + 0.05) / (dark + 0.05) > 1.05 / (on + 0.05) ? palette.ink : palette.paper
}
