// The table of contents: which parts the document has, and how to go to one.
import { el } from './dom.js'
import { L } from './i18n.js'
import { state, emit } from './store.js'

export const chapters = () => [
  { id: 'house', title: L('La maison étudiée', 'The house studied') },
  { id: 'balance', mark: '1', figure: 'bbio', title: L('Ce que la maison demande', 'What the house asks for') },
  { id: 'summer', mark: '2', figure: 'dh', title: L('L’été dans la maison', 'Summer in the house') },
  { id: 'energy', mark: '3', figure: 'cep', title: L('Ce que la maison consomme', 'What the house consumes') },
  { id: 'compare', mark: '4', title: L('Qu’est-ce qui compte le plus ?', 'What matters most?') },
  { id: 'elsewhere', mark: '5', title: L('Ailleurs, et dans trente ans', 'Elsewhere, and in thirty years') }
]
export const annexes = () => [
  { id: 'hour', mark: 'A', title: L('Une heure du calcul', 'One hour of the calculation'), hint: L('trois températures, les flux et les équations', 'three temperatures, the flows and the equations') },
  { id: 'year', mark: 'B', title: L('L’année, 8 760 heures', 'The year, 8,760 hours'), hint: L('chaque heure calculée, d’un seul regard', 'every hour computed, at a glance') },
  { id: 'origin', mark: 'C', title: L('Origine et limites', 'Origin and limits'), hint: L('météo, hypothèses, écarts avec le moteur officiel', 'weather, assumptions, differences from the official engine') },
  { id: 'glossary', mark: 'D', title: L('Glossaire', 'Glossary'), hint: L('les mots de la RE2020', 'the words of RE2020') }
]
const folded = ['hour', 'year', 'origin', 'glossary']
/** The parts a saved study can reopen on. */
export const sectionIds = ['house', 'balance', 'summer', 'energy', 'compare', 'elsewhere', ...folded]

/** Folded parts the reader has opened, by key. They stay open when the page is written again. */
export const opened = new Set()

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'

/** Scroll to a part of the document, opening it first if it is folded. `detail` names a folded piece inside it. */
export function goTo(id, detail) {
  if (folded.includes(id)) opened.add(id)
  if (detail) opened.add(detail)
  document.body.dataset.contents = ''
  state.section = id
  emit('open', id)
  const root = el(id), target = detail && root.querySelector(`[data-fold="${detail}"]`) || root
  target.scrollIntoView({ block: 'start', behavior: calm() })
  target.querySelector('h2, summary')?.focus({ preventScroll: true })
}
