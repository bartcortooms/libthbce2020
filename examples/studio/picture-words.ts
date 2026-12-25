// What stands over a picture: its title and lead, and the questions. How much of the year it shows is chosen on the
// year under it: see strip.ts.
import { h } from './dom.ts'
import { L, rich } from './i18n.ts'
import { computed } from './figures.ts'
import { phone } from './screen.ts'
import type { Child } from './dom.ts'
import type { NeedCurves, Run } from './types.ts'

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

/** The words over a picture. */
/** What is said in two parts has each over its own half of the picture. */
export const head = (title: Child, lead: string | string[]) =>
  h(
    'header.stageHead',
    h(
      'div',
      h('h2', title),
      h('p', typeof lead === 'string' ? rich(lead) : lead.map(part => h('span.season', rich(part))))
    )
  )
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
