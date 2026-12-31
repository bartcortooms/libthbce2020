// French is the language of the method and the default. English is an equal second reading.
// Call sites carry both wordings so a sentence is always translated next to its numbers.
import { h } from './live.ts'
import type { Child } from './dom.ts'

export type Language = 'fr' | 'en'

let lang: Language = 'fr'
try {
  const saved = localStorage.getItem('studio.lang')
  if (saved === 'fr' || saved === 'en') lang = saved
} catch {
  /* storage can be unavailable from disk */
}

export const language = () => lang
/** An ISO date as a reader writes it: 1 juillet 2026. */
export const longDate = (iso: string) =>
  new Date(String(iso).slice(0, 10) + 'T12:00:00Z').toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  })
export function setLanguage(value: string) {
  lang = value === 'en' ? 'en' : 'fr'
  document.documentElement.lang = lang
  try {
    localStorage.setItem('studio.lang', lang)
  } catch {
    /* optional */
  }
}
// French punctuation takes a no-break space, so a question mark never starts a line on its own.
const french = <Text>(text: Text) =>
  typeof text === 'string' ? text.replace(/ ([?!;:»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : text
/** The wording of the page's language. Lists of words have two wordings too. */
export const L = <Text>(fr: Text, en: Text) => (lang === 'fr' ? french(fr) : en) as Text extends string ? string : Text

const formats = new Map<string, Intl.NumberFormat>()
function format(digits: number, sign: boolean, least = 0) {
  const key = [lang, digits, sign, least].join()
  if (!formats.has(key))
    formats.set(
      key,
      new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', {
        maximumFractionDigits: digits,
        minimumFractionDigits: least,
        signDisplay: sign ? 'exceptZero' : 'auto'
      })
    )
  return formats.get(key)!
}
// The minus sign, as wide as the +, in place of the hyphen of the browser.
const write = (value: number, digits: number, sign: boolean, least?: number) =>
  format(digits, sign, least)
    .format(Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value)
    .replace('-', '−')
/** Rounded for reading. Exports keep the unrounded values. */
export function n(value: number | null | undefined, digits = 1) {
  if (value === undefined || value === null || Number.isNaN(value)) return '–'
  return write(value, digits, false)
}
/** A setting as the calculation takes it: with more decimals than usual where it has them. */
export const inFull = (value: number, digits: number) =>
  n(value, Math.abs(value - Number(value.toFixed(digits))) < 1e-9 ? digits : 6)
export function signed(value: number | null | undefined, digits = 1) {
  if (value === undefined || value === null || Number.isNaN(value)) return '–'
  return write(value, digits, true)
}
/** With every decimal written, so that the figures of a column line up. `sign` writes the + as well. */
export function fixed(value: number | null | undefined, digits = 2, sign = false) {
  if (value === undefined || value === null || Number.isNaN(value)) return '–'
  return write(value, digits, sign, digits)
}
export const percent = (value: number, digits = 0, sign = false) => write(value, digits, sign) + L(' %', '%')
/** A residual in scientific notation, with the decimal mark of the language. */
export const sci = (value: number, digits = 1) =>
  lang === 'fr'
    ? value.toExponential(digits).replace('.', ',').replaceAll('-', '−')
    : value.toExponential(digits).replaceAll('-', '−')
/** Three significant figures or so, for powers and energies of very different sizes. */
export function auto(value: number) {
  const size = Math.abs(value)
  return n(value, size >= 100 ? 0 : size >= 10 ? 1 : 2)
}
export const months = () =>
  lang === 'fr'
    ? ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
    : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthNames = () =>
  lang === 'fr'
    ? [
        'janvier',
        'février',
        'mars',
        'avril',
        'mai',
        'juin',
        'juillet',
        'août',
        'septembre',
        'octobre',
        'novembre',
        'décembre'
      ]
    : [
        'January',
        'February',
        'March',
        'April',
        'May',
        'June',
        'July',
        'August',
        'September',
        'October',
        'November',
        'December'
      ]

const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
export const monthStart = (month: number) => monthDays.slice(0, month).reduce((a, b) => a + b, 0) * 24
function monthOf(hour: number) {
  let month = 0
  while (month < 11 && hour >= monthStart(month + 1)) month++
  return month
}
// The method counts UTC rows. People read legal time: UTC+1 in winter, UTC+2 in summer (Annexe III §4.1.3.1).
export const legalOffset = (hour: number) => (hour >= 1896 && hour <= 7031 ? 2 : 1)
export function stamp(hour: number, long = false) {
  const legal = (hour + legalOffset(hour)) % 8760
  const month = monthOf(legal)
  const day = 1 + Math.floor((legal - monthStart(month)) / 24)
  const names = long ? monthNames() : months()
  const date = lang === 'fr' ? (day === 1 ? '1er' : day) + ' ' + names[month] : day + ' ' + names[month]
  const clock = lang === 'fr' ? (legal % 24) + ' h' : String(legal % 24).padStart(2, '0') + ':00'
  return date + ' · ' + clock
}
export function dayLabel(day: number) {
  const hour = day * 24
  const month = monthOf(hour)
  const date = 1 + Math.floor((hour - monthStart(month)) / 24)
  return lang === 'fr' ? (date === 1 ? '1er' : date) + ' ' + monthNames()[month] : date + ' ' + monthNames()[month]
}

/**
 * Inline markup for prose: **strong**, _emphasis_, [[term|label]] for a glossary entry
 * and {x} for a quantity set in the mathematical face.
 */
export function rich(text: string) {
  const out: Child[] = []
  const pattern = /\*\*(.+?)\*\*|\[\[([\w-]+)\|(.+?)\]\]|\{(.+?)\}|_(.+?)_/g
  let last = 0
  for (const match of text.matchAll(pattern)) {
    out.push(text.slice(last, match.index))
    if (match[1] !== undefined) out.push(h('strong', match[1]))
    else if (match[2] !== undefined) {
      // The punctuation after a term stays on its line.
      const after = /^[.,;)]+/.exec(text.slice(match.index + match[0].length))?.[0] ?? '',
        term = h('button.term', { type: 'button', 'data-term': match[2] }, match[3])
      out.push(after ? h('span.nowrap', term, after) : term)
      last = match.index + match[0].length + after.length
      continue
    } else if (match[4] !== undefined) out.push(h('var', { html: math(match[4]) }))
    else out.push(h('em', match[5]))
    last = match.index + match[0].length
  }
  out.push(text.slice(last))
  return out
}
export const p = (fr: string, en: string, cls?: string) => h('p' + (cls ? '.' + cls : ''), rich(L(fr, en)))

/** a_b becomes a subscript and a^b a superscript. Input is always authored text, never user data. */
function math(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/_\(([^)]+)\)|_([A-Za-z0-9,]+)/g, (_, a, b) => '<sub>' + (a ?? b) + '</sub>')
    .replace(/\^\(([^)]+)\)|\^([A-Za-z0-9−-]+)/g, (_, a, b) => '<sup>' + (a ?? b) + '</sup>')
}
/** A sentence or a title starts with a capital. */
export const upper = (text: string) => text[0].toUpperCase() + text.slice(1)
export const lower = (text: string) => text[0].toLowerCase() + text.slice(1)
