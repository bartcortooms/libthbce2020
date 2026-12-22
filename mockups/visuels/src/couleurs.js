// The application's scales in quieter tones: same light-to-dark order, less saturation.
export { css, inkOn } from '../../../examples/studio/color.js'
const hex = value => [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16))
const scale = stops => { const c = stops.map(hex); return t => { const x = Math.min(1, Math.max(0, t)) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(x)); return c[i].map((v, k) => v + (c[i + 1][k] - v) * (x - i)) } }
export const heat = scale(['#faf6f0', '#f2e2cf', '#e6c8a9', '#d6a681', '#c18462', '#a3634a', '#7c4634', '#523024'])
export const cold = scale(['#f4f7fa', '#dce6ef', '#bacddf', '#95b1cc', '#7295b8', '#55789f', '#3e5d81', '#2a425f'])
const warm = scale(['#f0f0f0', '#ecd6cc', '#d9a892', '#bb6f57', '#8a4030']), cool = scale(['#f0f0f0', '#cddceb', '#9dbbd8', '#5d89b5', '#335a86'])
export const temperature = (celsius, low = -5, high = 35) => { const t = 2 * (celsius - low) / (high - low) - 1; return t >= 0 ? warm(t) : cool(-t) }
