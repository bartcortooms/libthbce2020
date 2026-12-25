// Every colour of the Atelier, once. `build.js` writes them into the stylesheet as variables, so a chart and the
// page around it cannot drift apart. The tones are quiet on purpose: a picture is read, it does not shout.
// The data hues were checked for colour-vision separation, and a hue never stands without its label.
/** Red, green and blue, from 0 to 255. */
export type Rgb = number[]
const hex = (value: string): Rgb => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16))

export const palette = {
  // Paper and ink
  ink: '#1b2226',
  soft: '#545e65',
  faint: '#626c73',
  paper: '#ffffff',
  ground: '#eef0f1',
  raised: '#f7f8f9',
  tab: '#e5e8e9',
  hair: '#e7eaeb',
  rule: '#dadee0',
  edge: '#b9c1c5',
  mark: '#87929a',
  // What can be pressed. The visitor's own prediction takes the same blue: its shape and its label tell it apart.
  accent: '#2b627c',
  'accent-dark': '#23546b',
  'accent-off': '#a6b8c1',
  tint: '#e9f1f5',
  track: '#e2e6e8',
  'track-fill': '#b4bfcc',
  // Against a ceiling: the bar of a figure, the verdict in words, and the hatching of what lies over the ceiling
  level: '#5f8ea3',
  hatch: '#aeb7bb',
  good: '#1b7259',
  over: '#a5483c',
  // From one house to another: every figure is better when it is lower
  less: '#1b7259',
  more: '#545e65',
  // Needs of the fabric
  heating: '#b5563f',
  cooling: '#4174ad',
  sun: '#d6ab4c',
  people: '#ab98a7',
  felt: '#9c5238',
  'felt-dark': '#84402a',
  mass: '#7d7297',
  'heating-pale': '#e6c6bc',
  'cooling-pale': '#cbdae8',
  excess: '#d0854f',
  'excess-pale': '#e6c0a5',
  // What comes in and what leaves by itself
  'flow-sun': '#efcf7c',
  'flow-opaque': '#f2dfae',
  'flow-people': '#d3c2cd',
  'flow-mass': '#c9c5d3',
  'flow-loss': '#b9cddb',
  'flow-loss-most': '#8fb0c6',
  // The table the model stands on
  scene: '#eef0f1',
  'scene-line': '#d3d8da',
  // Uses of energy, and where it comes from. Heating is the red of the needs; orange is kept for heat that is too much.
  'use-heating': '#b5563f',
  'use-water': '#935f91',
  'use-light': '#d6ab4c',
  'use-fans': '#35997e',
  'use-cooling': '#4174ad',
  'made-heating': '#dda99a',
  'made-water': '#cdb3cc',
  'made-lost': '#c8ced2',
  'made-pipes': '#d5dadc',
  'from-air': '#9db6cc',
  'from-air-pale': '#c9dae5',
  'from-grid': '#17202b',
  'from-sun': '#c9a24a',
  'from-gas': '#6f7f95',
  'from-wood': '#8d7355',
  opening: '#8fadc9',
  // The house in section, and arrows of heat
  shell: '#f3f5f5',
  'shell-edge': '#aeb8c4',
  'arrow-cold': '#93afc9',
  'arrow-warm': '#d9a88a',
  // The scale model: white card, cooler and darker where the sun does not reach. The shade multiplies a colour.
  card: '#fbfbf9',
  'card-plain': '#f1f2f1',
  'card-deep': '#dfe3e4',
  'card-shutter': '#cfd5d9',
  pane: '#a9c0cd',
  shade: '#c3cdd9',
  void: '#e6e9ec',
  reveal: '#cdd2d9'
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
export const heat = ramp(['#faf6f0', '#f2e2cf', '#e6c8a9', '#d6a681', '#c18462', '#a3634a', '#7c4634', '#523024'])
export const cold = ramp(['#f4f7fa', '#dce6ef', '#bacddf', '#95b1cc', '#7295b8', '#55789f', '#3e5d81', '#2a425f'])
const warmArm = ramp(['#f0f0f0', '#ecd6cc', '#d9a892', '#bb6f57', '#8a4030'])
const coolArm = ramp(['#f0f0f0', '#cddceb', '#9dbbd8', '#5d89b5', '#335a86'])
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
export const blank = hex('#f6f7f9'),
  uncounted = hex('#e8ebef')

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
