// What the calculation wrote down for one hour, as it is. It comes from the worker, a day at a time.
import { download } from './dom.ts'
import { useState } from 'preact/hooks'
import { described, h, part } from './live.ts'
import { observation, shown } from './store.ts'
import { handed } from './save.ts'
import { L, stamp } from './i18n.ts'
import { fold, loading } from './ledger.ts'
import type { Child } from './dom.ts'

/** Builds from a part of the record, or says that it is on its way. */
export const recordOf =
  <Part>(part: Part | undefined, build: (part: Part) => Child) =>
  () =>
    part ? build(part) : loading()
/** The record as a file, with the house and the weather it belongs to. */
const Keep = ({ hour }: { hour: number }) => {
  const [kept, tell] = useState('')
  const keep = () => {
    const { report } = shown()!,
      name = L('atelier-heure-', 'atelier-hour-') + hour + '.json'
    download(name, { study: report.id, climate: report.climate, ...observation(hour) })
    tell(name)
  }
  return described([
    h('button.second', { type: 'button', onclick: keep }, L('Enregistrer cette heure', 'Save this hour')),
    h('div', { role: 'status' }, kept ? handed(kept) : null)
  ])
}
export const fullRecord = (hour: number, record: object | undefined, name: string) =>
  fold(
    'record',
    L('Enregistrement complet de cette heure', 'Full record of this hour'),
    L(
      `ligne ${hour} de l’année météo, ${hour % 24} h en temps universel, ${stamp(hour).replace(/.*· /, '').replace(' ', '\u00a0')} à l’heure légale`,
      `row ${hour} of the weather year, ${hour % 24}:00 universal time, ${stamp(hour).replace(/.*· /, '')} legal time`
    ),
    recordOf(record, () => [
      part(Keep, { key: 'keep' + hour, hour }),
      h('pre', { tabindex: 0, 'aria-label': name }, JSON.stringify(record, null, 1))
    ])
  )
