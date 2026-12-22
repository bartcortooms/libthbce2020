// What the calculation wrote down for one hour, as it is. It comes from the worker, a day at a time.
import { h } from './dom.ts'
import { L, stamp } from './i18n.ts'
import { fold, loading } from './ledger.ts'
import type { Child } from './dom.ts'

/** Builds from a part of the record, or says that it is on its way. */
export const recordOf =
  <Part>(part: Part | undefined, build: (part: Part) => Child) =>
  () =>
    part ? build(part) : loading()
export const fullRecord = (hour: number, part: object | undefined, name: string) =>
  fold(
    'record',
    L('Enregistrement complet de cette heure', 'Full record of this hour'),
    L(
      `ligne ${hour} de l’année météo, ${hour % 24} h en temps universel, ${stamp(hour).replace(/.*· /, '').replace(' ', '\u00a0')} à l’heure légale`,
      `row ${hour} of the weather year, ${hour % 24}:00 universal time, ${stamp(hour).replace(/.*· /, '')} legal time`
    ),
    recordOf(part, () => h('pre', { tabindex: 0, 'aria-label': name }, JSON.stringify(part, null, 1)))
  )
