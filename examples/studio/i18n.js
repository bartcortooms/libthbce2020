// French is the language of the method and the default. English is an equal second reading.
// Call sites carry both wordings so a sentence is always translated next to its numbers.
import { h } from './dom.js'

let lang = 'fr'
try {
  const saved = localStorage.getItem('studio.lang')
  if (saved === 'fr' || saved === 'en') lang = saved
} catch { /* storage can be unavailable from disk */ }

export const language = () => lang
/** An ISO date as a reader writes it: 1 juillet 2026. */
export const longDate = iso => new Date(String(iso).slice(0, 10) + 'T12:00:00Z').toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
export function setLanguage(value) {
  lang = value === 'en' ? 'en' : 'fr'
  document.documentElement.lang = lang
  try { localStorage.setItem('studio.lang', lang) } catch { /* optional */ }
}
// French punctuation takes a no-break space, so a question mark never starts a line on its own.
const french = text => typeof text === 'string' ? text.replace(/ ([?!;:»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : text
export const L = (fr, en) => lang === 'fr' ? french(fr) : en

const formats = new Map()
function format(digits, sign) {
  const key = lang + digits + sign
  if (!formats.has(key)) formats.set(key, new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-GB',
    { maximumFractionDigits: digits, minimumFractionDigits: 0, signDisplay: sign ? 'exceptZero' : 'auto' }))
  return formats.get(key)
}
/** Rounded for reading. Exports keep the unrounded values. */
export function n(value, digits = 1) {
  if (value === undefined || value === null || Number.isNaN(value)) return '–'
  return format(digits, false).format(Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value).replace('-', '−')
}
export function signed(value, digits = 1) {
  if (value === undefined || value === null || Number.isNaN(value)) return '–'
  return format(digits, true).format(Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value).replace('-', '−')
}
/** A residual in scientific notation, with the decimal mark of the language. */
export const sci = (value, digits = 1) => lang === 'fr' ? value.toExponential(digits).replace('.', ',') : value.toExponential(digits)
/** A sentence starts with a capital, and a name inside one does not. */
export const capital = text => text ? text[0].toUpperCase() + text.slice(1) : text
export const lower = text => text ? text[0].toLowerCase() + text.slice(1) : text
/** The moves of a figure in words of colour: less is better for every figure of this page. */
export const way = (delta, digits = 1) => Math.abs(delta) < 0.5 * 10 ** -digits ? 'same' : delta < 0 ? 'down' : 'up'
/** Three significant figures or so, for powers and energies of very different sizes. */
export function auto(value) {
  const size = Math.abs(value)
  return n(value, size >= 100 ? 0 : size >= 10 ? 1 : 2)
}
export const months = () => lang === 'fr'
  ? ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
  : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthNames = () => lang === 'fr'
  ? ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
  : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
export const monthStart = month => monthDays.slice(0, month).reduce((a, b) => a + b, 0) * 24
export function monthOf(hour) {
  let month = 0
  while (month < 11 && hour >= monthStart(month + 1)) month++
  return month
}
// The method counts UTC rows. People read legal time: UTC+1 in winter, UTC+2 in summer (Annexe III §4.1.3.1).
export const legalOffset = hour => hour >= 1896 && hour <= 7031 ? 2 : 1
/** A long timestamp also carries the UTC hour and the row of the weather year. */
export function stamp(hour, long = false) {
  const legal = (hour + legalOffset(hour)) % 8760
  const month = monthOf(legal)
  const day = 1 + Math.floor((legal - monthStart(month)) / 24)
  const names = long ? monthNames() : months()
  const date = lang === 'fr' ? (day === 1 ? '1er' : day) + ' ' + names[month] : day + ' ' + names[month]
  const clock = lang === 'fr' ? (legal % 24) + ' h' : String(legal % 24).padStart(2, '0') + ':00'
  const utc = long ? (lang === 'fr' ? ' (' + String(hour % 24).padStart(2, '0') + ' h TU, ligne ' + hour + ')' : ' (' + String(hour % 24).padStart(2, '0') + ':00 UTC, row ' + hour + ')') : ''
  return date + ' · ' + clock + utc
}
export function dayLabel(day) {
  const hour = day * 24
  const month = monthOf(hour)
  const date = 1 + Math.floor((hour - monthStart(month)) / 24)
  return lang === 'fr' ? (date === 1 ? '1er' : date) + ' ' + monthNames()[month] : date + ' ' + monthNames()[month]
}

/**
 * Inline markup for prose: **strong**, _emphasis_, [[term|label]] for a glossary entry
 * and {x} for a quantity set in the mathematical face.
 */
export function rich(text) {
  const out = document.createDocumentFragment()
  const pattern = /\*\*(.+?)\*\*|\[\[([\w-]+)\|(.+?)\]\]|\{(.+?)\}|_(.+?)_/g
  let last = 0
  for (const match of text.matchAll(pattern)) {
    out.append(text.slice(last, match.index))
    if (match[1] !== undefined) out.append(h('strong', match[1]))
    else if (match[2] !== undefined) out.append(h('button.term', { type: 'button', 'data-term': match[2] }, match[3]))
    else if (match[4] !== undefined) out.append(h('var', { html: math(match[4]) }))
    else out.append(h('em', match[5]))
    last = match.index + match[0].length
  }
  out.append(text.slice(last))
  return out
}
export const p = (fr, en, cls) => h('p' + (cls ? '.' + cls : ''), rich(L(fr, en)))

/** a_b becomes a subscript and a^b a superscript. Input is always authored text, never user data. */
export function math(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/_\(([^)]+)\)|_([A-Za-z0-9,]+)/g, (_, a, b) => '<sub>' + (a ?? b) + '</sub>')
    .replace(/\^\(([^)]+)\)|\^([A-Za-z0-9−-]+)/g, (_, a, b) => '<sup>' + (a ?? b) + '</sup>')
}
