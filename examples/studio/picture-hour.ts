// A figure seen as one hour: its picture, and its day beside it.
import { h } from './dom.ts'
import { L, n, stamp } from './i18n.ts'
import { go, state } from './store.ts'
import { energyPicture } from './energy-flow.ts'
import { hourly } from './energy.ts'
import { standIn } from './jumps.ts'
import { heatLanes, needLanes } from './lanes-by-figure.ts'
import { lanesChart } from './lanes.ts'
import { network, thermometer } from './moment.ts'
import { distance, head, steps } from './picture-words.ts'
import { breadth } from './screen.ts'
import { legal, rowOf } from './tools.ts'
import type { Lane } from './lanes.ts'
import type { Curves, EnergyRun, HeatRun, NeedRun, ShownRun } from './types.ts'

export function oneHour(run: ShownRun, before: ShownRun | undefined, narrow: boolean) {
  const { hour } = state as { hour: number },
    s = run.curves as Required<Curves>,
    title = stamp(hour, true).replace(' · ', ', '),
    tools = [distance(), steps(run)]
  const day = (lanes: Lane[]) =>
    lanesChart({
      W: narrow ? Math.min(480, breadth(true)) : 400,
      from: rowOf(legal(hour)[0], 0),
      count: 24,
      hour,
      narrow: true,
      lanes,
      off: state.fig === 'dh' ? (r: number) => !s.summer.counted[r] : undefined,
      onPick: at => go({ hour: at })
    })
  if (state.fig === 'bbio') {
    const { need } = s,
      hot = need.heating[hour],
      cool = need.cooling[hour]
    const words =
      hot > 0
        ? L(
            `Pour tenir ${n(need.heatTo[hour], 0)} °C ressentis, il faut **${n(hot, 0)} W** de chauffage.`,
            `Holding a felt temperature of ${n(need.heatTo[hour], 0)} °C takes **${n(hot, 0)} W** of heating.`
          )
        : cool > 0
          ? L(
              `Pour rester à ${n(need.coolTo[hour], 0)} °C ressentis, il faut retirer **${n(cool, 0)} W**.`,
              `Staying at a felt temperature of ${n(need.coolTo[hour], 0)} °C means removing **${n(cool, 0)} W**.`
            )
          : L('**Aucun besoin** à cette heure.', '**No need** at this hour.')
    return [
      head(
        title,
        L(
          `Le calcul réduit la maison à [[nodes|trois températures]] reliées entre elles. Seule, elle serait à ${n(need.alone[hour], 1)} °C pendant cette heure. ${words}`,
          `The calculation reduces the house to [[nodes|three linked temperatures]]. On its own it would be at ${n(need.alone[hour], 1)} °C during this hour. ${words}`
        ),
        tools
      ),
      h('div.frame.two', network(run as NeedRun, hour, narrow), day(needLanes(need, before?.curves.need, true, false)))
    ]
  }
  if (state.fig === 'dh') {
    const { summer } = s,
      excess = summer.excess[hour],
      counted = summer.counted[hour],
      open = summer.opening[hour] > 0.05
    const lead =
      standIn() +
      L('Année avec canicule. ', 'Heatwave year. ') +
      (counted
        ? excess > 0
          ? L(`Cette heure ajoute **${n(excess, 2)} °C·h** au DH.`, `This hour adds **${n(excess, 2)} °C·h** to DH.`)
          : L(
              'La maison reste sous la limite : cette heure n’ajoute rien.',
              'The house stays below the limit: this hour adds nothing.'
            )
        : L(
            'Cette heure n’est pas comptée : logement supposé vide, ou hors saison.',
            'This hour is not counted: the dwelling is assumed empty, or it is out of season.'
          ))
    const windows = !open
      ? L(' Les fenêtres sont fermées.', ' The windows are closed.')
      : L(
          ` Les fenêtres ouvertes échangent ${n(summer.flow[hour], 0)} m³ d’air par heure, à ${n(summer.out[hour], 1)} °C dehors contre ${n(summer.air[hour], 1)} °C dans la maison.`,
          ` The open windows exchange ${n(summer.flow[hour], 0)} m³ of air an hour, at ${n(summer.out[hour], 1)} °C outside against ${n(summer.air[hour], 1)} °C in the house.`
        )
    return [
      head(title, lead + windows, tools),
      h(
        'div.frame.two',
        thermometer(run as HeatRun, hour, narrow, before as HeatRun | undefined),
        day(heatLanes(summer, before?.curves.summer, true, false))
      )
    ]
  }
  const f = hourly(run as EnergyRun, hour)
  let lead = L(
    `Il fait ${n(s.energy.out[hour], 1)} °C dehors. La maison achète **${n(f.bought, 0)} Wh** pendant cette heure.`,
    `It is ${n(s.energy.out[hour], 1)} °C outside. The house buys **${n(f.bought, 0)} Wh** during this hour.`
  )
  if ((f.pv?.produced as number) > 1)
    lead += L(` Les panneaux produisent ${n(f.pv!.produced, 0)} Wh.`, ` The panels produce ${n(f.pv!.produced, 0)} Wh.`)
  if (f.owed > 50)
    lead += L(
      ` Le chauffage ne suffit pas à cette heure : ${n(f.owed, 0)} Wh sont reportés sur l’heure suivante.`,
      ` Heating falls short in this hour: ${n(f.owed, 0)} Wh are carried over to the next one.`
    )
  else if (f.carried > 50)
    lead += L(
      ` Le chauffage rattrape aussi ${n(f.carried, 0)} Wh qui manquaient à l’heure d’avant.`,
      ` Heating also makes up ${n(f.carried, 0)} Wh that were missing the hour before.`
    )
  return [head(title, lead, tools), h('div.frame', energyPicture({ run: run as EnergyRun, flows: f, narrow }))]
}
