// What stands over a picture: its title and lead, how close it looks, and the way to other hours.
import { h } from './dom.ts'
import { L, rich } from './i18n.ts'
import { go, state } from './store.ts'
import { askedHere, questionPanel, questionRow } from './asking.ts'
import { jumps } from './jumps.ts'
import { computed } from './figures.ts'
import { phone, slim } from './screen.ts'
import { around } from './tools.ts'
import type { Child } from './dom.ts'
import type { Near, NeedCurves, Run } from './types.ts'

/** Why a house that is too hot counts no need: the season, and the windows if they stay shut over these hours. */
export const outOfSeason = (need: NeedCurves, hours: number[]) =>
  L(
    'hors de la saison de refroidissement, la méthode **ne compte pas de froid**',
    'outside the cooling season the method **counts no cooling**'
  ) + (hours.every(r => !need.opening[r]) ? L(' et garde les fenêtres fermées', ' and keeps the windows shut') : '')

/** The weather of Bbio and Cep in a sentence. DH names its own year, with a heatwave: the same date is not as hot in both. */
export const inTypical = (run: Run, part = '') =>
  run.inputs.climate === 'csv'
    ? part
      ? part + L(' de votre année météo', ' of your weather year')
      : L('Sur votre année météo', 'In your weather year')
    : part
      ? part + L(' d’une année type', ' of a typical year')
      : L('En une année type', 'In a typical year')
/** The same beside a date, where the two pictures are read one after the other. */
export const typicalYear = (run: Run) =>
  run.inputs.climate === 'csv'
    ? L('votre année météo', 'your weather year')
    : computed(run.report.dh)
      ? L('année type, sans la canicule du DH', 'typical year, without the heatwave of DH')
      : L('année type', 'typical year')
export const sentenceCase = (words: string) => words[0].toUpperCase() + words.slice(1)

/** The words over a picture. A question on this figure takes their place over the year, and stands above them when closer. */
export function head(title: string, lead: string, tools: Child) {
  const panel = askedHere() ? questionPanel(state.near ? [] : tools) : undefined
  if (panel && !state.near) return panel
  const words = h('header.stageHead', h('div', h('h2', title), h('p', rich(lead))), h('div.tools', tools))
  return panel ? h('div', panel, words) : state.near ? words : h('div', words, questionRow())
}
/** `short` is what a phone shows of it. */
export type Segment = [text: string, pressed: boolean, act: () => void, short?: string]
export const segment = (label: string, items: Segment[], cls = '') =>
  h(
    'div.seg' + cls,
    { role: 'group', 'aria-label': label },
    items.map(([text, pressed, act, short]) =>
      h(
        'button',
        { type: 'button', 'aria-pressed': String(pressed), 'aria-label': text, onclick: act },
        phone() && short ? short : text
      )
    )
  )
export const distance = () =>
  h(
    'div.distance',
    h('span', L('Durée affichée', 'Time shown')),
    segment(
      L('Distance', 'Distance'),
      [
        [L('L’année', 'The year'), L('L’année', 'Year')],
        [L('Trois jours', 'Three days'), L('3 jours', '3 days')],
        [L('Une heure', 'One hour'), L('1 heure', '1 hour')]
      ].map(([text, short], near): Segment => [text, state.near === near, () => go({ near: near as Near }), short])
    )
  )
export function steps(run: Run) {
  const by = state.near === 1 ? 24 : 1
  const step = (way: 1 | -1) =>
    h(
      'button.round',
      {
        type: 'button',
        'aria-label':
          (way > 0 ? L('Avancer d’', 'Forward one ') : L('Reculer d’', 'Back one ')) +
          (by === 24 ? L('un jour', 'day') : L('une heure', 'hour')),
        onclick: () => go({ hour: around(state.hour! + way * by) })
      },
      way > 0 ? '›' : '‹'
    )
  return h(
    'div.jumps',
    step(-1),
    step(1),
    // On a phone the peaks stand with the year under the picture, and leave this row to the picture.
    slim()
      ? null
      : jumps(run).map(([label, hour]) =>
          h(
            'button.chip',
            { type: 'button', 'aria-pressed': String(state.hour === hour), onclick: () => go({ hour }) },
            label
          )
        )
  )
}
