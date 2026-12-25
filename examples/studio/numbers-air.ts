// The calculation behind the ventilation: the air of each fan and its electricity, as the report of the library gives them.
import { L, n, p, upper } from './i18n.ts'
import { fold, row, table, totalRow } from './ledger.ts'
import type { SupplyReport } from '../../dist/index.js'
import type { EnergyRun } from './types.ts'

interface Listed {
  ventilation?: { systems?: { id: string; serves: string[] }[] }
}
const roomNames = (): Record<string, string> => ({
  KITCHEN: L('cuisine', 'kitchen'),
  BATHROOM_WITH_WC: L('salle de bains', 'bathroom'),
  BATHROOM_WITHOUT_WC: L('salle de bains', 'bathroom'),
  SEPARATE_WC: L('WC', 'WC'),
  OTHER_WET_ROOM: L('autre pièce d’eau', 'other wet room')
})
/** Each fan with the rooms that it serves. A full declaration does not say them: its fans have a number. */
export function fansOf({ house, report }: Pick<EnergyRun, 'house' | 'report'>) {
  const listed = (house as Listed).ventilation?.systems,
    names = roomNames()
  return (report.extractions ?? []).map(({ systemId, roomsM3PerHour, electricityKWh }, i) => {
    const serves = listed?.find(({ id }) => systemId.endsWith(id))?.serves
    return {
      name: serves
        ? upper([...new Set(serves.map(room => names[room]))].join(', '))
        : L(`Ventilateur ${i + 1}`, `Fan ${i + 1}`),
      roomsM3PerHour,
      electricityKWh
    }
  })
}
const means = () =>
  p(
    'Ce sont des moyennes de la semaine, avec les fuites des conduits. L’électricité est comptée avec les ventilateurs et les pompes.',
    'These are means of the week, with the leaks of the ducts. The electricity is counted with the fans and pumps.'
  )
const total = (list: number[]) => list.reduce((sum, value) => sum + value, 0)
const figure = (value: number) => [n(value, 0), '.res'] as const,
  headings = () => ['', L('m³ d’air par heure', 'm³ of air an hour'), L('kWh par an', 'kWh a year')]
/** A house that only blows air in. It has no inlets: its air leaves through outlets, which only a declaration can have. */
const blownIn = ({ roomsM3PerHour, electricityKWh }: SupplyReport) =>
  fold(
    'air',
    L('L’air insufflé', 'The air blown in'),
    L(`${n(electricityKWh, 0)} kWh d’électricité par an`, `${n(electricityKWh, 0)} kWh of electricity a year`),
    () => [
      p(
        'Un ventilateur souffle l’air du dehors dans la maison, et rien n’est extrait. L’air sort par des bouches dans les murs extérieurs et par les fuites.',
        'A fan blows outside air into the house, and nothing is extracted. The air leaves through outlets in the outside walls and through the leaks.'
      ),
      table(
        undefined,
        headings(),
        [
          row([
            L('Air soufflé dans les pièces', 'Air blown into the rooms'),
            figure(roomsM3PerHour),
            figure(electricityKWh)
          ])
        ],
        { cls: 'narrow' }
      ),
      means()
    ]
  )
/** A house that takes air out, by one fan or by several. Balanced ventilation has an account of its own. */
export function air(run: EnergyRun) {
  const fans = fansOf(run),
    several = fans.length > 1,
    used = total(fans.map(({ electricityKWh }) => electricityKWh))
  if (run.report.supply) return blownIn(run.report.supply)
  if (!fans.length) return null
  return fold(
    'air',
    several ? L('L’air de chaque ventilateur', 'The air of each fan') : L('L’air du ventilateur', 'The air of the fan'),
    L(`${n(used, 0)} kWh d’électricité par an`, `${n(used, 0)} kWh of electricity a year`),
    () => [
      p(
        'L’air est pris dans les pièces d’eau. L’air neuf arrive du dehors par les entrées d’air et par les fuites.',
        'Air is taken out of the wet rooms. Fresh air comes from outside through the air inlets and the leaks.'
      ),
      table(
        undefined,
        headings(),
        [
          fans.map(({ name, roomsM3PerHour, electricityKWh }) =>
            row([
              several ? name : L('Air pris aux pièces', 'Air taken from the rooms'),
              figure(roomsM3PerHour),
              figure(electricityKWh)
            ])
          ),
          several
            ? totalRow([
                L('Ensemble', 'Together'),
                figure(total(fans.map(({ roomsM3PerHour }) => roomsM3PerHour))),
                figure(used)
              ])
            : null
        ],
        { cls: 'narrow' }
      ),
      means()
    ]
  )
}
