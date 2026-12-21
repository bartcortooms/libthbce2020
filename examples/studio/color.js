// Colour does one job per ramp. Magnitudes climb from the white page to a dark tone of one hue,
// and signed quantities use two arms around a neutral grey that recedes into the page.
const hex = value => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16))

function ramp(stops) {
  const colours = stops.map(hex)
  return t => {
    const x = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (colours.length - 1)
    const i = Math.min(colours.length - 2, Math.floor(x))
    const f = x - i
    const a = colours[i], b = colours[i + 1]
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
  }
}

export const heat = ramp(['#fdf4e9', '#fbd9b0', '#f8b877', '#f1904a', '#dd6827', '#b9471a', '#8a2e12', '#5c1d0c'])
export const cold = ramp(['#f1f6fd', '#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'])
const warmArm = ramp(['#f0f0f0', '#f5cdbd', '#ea9577', '#d5583c', '#a52a1e'])
const coolArm = ramp(['#f0f0f0', '#bfd9f7', '#7fb4f0', '#2f7fdd', '#12498f'])
/** t in [-1, 1]. Zero is the neutral midpoint. */
export const diverging = t => t >= 0 ? warmArm(t) : coolArm(-t)
/** Temperature on one continuous scale, cold blue through neutral to hot. */
export const temperature = (celsius, low = -5, high = 35) => diverging(2 * (celsius - low) / (high - low) - 1)

export const css = ([r, g, b]) => 'rgb(' + Math.round(r) + ' ' + Math.round(g) + ' ' + Math.round(b) + ')'
/** Dark or light ink that stays legible on a ramp colour. */
export const inkOn = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b > 150 ? '#17202b' : '#ffffff'

// Categorical hues, validated for colour-vision separation on the white surface in this order.
export const uses = {
  heating: '#f47230', cooling: '#257de0', ecs: '#ee7fac', lighting: '#f2a600',
  ventilationAuxiliary: '#00b894', distributionAuxiliary: '#6a4ce2', occupantMobility: '#6a4ce2'
}
export const ink = { gain: '#f47230', loss: '#257de0', reference: '#6b7684', good: '#17703a', over: '#b3261e' }

export const needInk = { heating: '#d9482f', cooling: '#257de0', lighting: '#f2a600' }
