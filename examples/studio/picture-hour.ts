// A figure seen as one hour: its picture, and its day beside it.
import { inParts, isOffice, shownIn, supposedEmpty } from './home-words.ts'
import { h } from './dom.ts'
import { L, n, stamp, upper } from './i18n.ts'
import { go, state } from './store.ts'
import { tooHot } from './curves.ts'
import { energyPicture } from './energy-flow.ts'
import { hourly } from './energy.ts'
import { dayRows, heliodon } from './heliodon.ts'
import { heatLanes, needLanes } from './lanes-by-figure.ts'
import { lanesChart } from './lanes.ts'
import { network, thermometer } from './moment.ts'
import { head, outOfSeason, sentenceCase, typicalYear } from './picture-words.ts'
import { twoColumns, within } from './screen.ts'
import { legal, startOf } from './tools.ts'
import type { Lane } from './lanes.ts'
import type { Curves, EnergyRun, HeatRun, NeedRun, ShownRun } from './types.ts'

/** What a service had left from the hour before, and what it leaves to the next one. */
function late(service: string, carried: number, owed: number) {
  if (owed > 50 && carried > 50)
    return L(
      ` ${service} avait ${n(carried, 0)} Wh de retard : ${n(owed, 0)} Wh restent à fournir l’heure suivante.`,
      ` ${service} was ${n(carried, 0)} Wh behind: ${n(owed, 0)} Wh are left for the next hour.`
    )
  if (owed > 50)
    return L(
      ` ${service} ne suffit pas à cette heure : ${n(owed, 0)} Wh sont reportés sur l’heure suivante.`,
      ` ${service} falls short in this hour: ${n(owed, 0)} Wh are carried over to the next one.`
    )
  return carried > 50
    ? L(
        ` ${service} rattrape aussi ${n(carried, 0)} Wh qui manquaient à l’heure d’avant.`,
        ` ${service} also makes up ${n(carried, 0)} Wh that were missing the hour before.`
      )
    : ''
}

export function oneHour(run: ShownRun, before: ShownRun | undefined, narrow: boolean, W: number) {
  const { hour } = state as { hour: number },
    home = shownIn(run.house, state.fig),
    s = run.curves as Required<Curves>,
    title = stamp(hour, true).replace(' · ', ', '),
    upright = Math.min(560, W),
    [first, second] = narrow ? [upright, upright] : twoColumns(W)
  const pair = (...pictures: Element[]) =>
    h(
      'div.frame.two',
      { style: narrow ? {} : { 'grid-template-columns': `minmax(0, ${first}fr) minmax(0, ${second}fr)` } },
      pictures
    )
  /** The day of the hour, and the house under the sun of it. */
  function day(lanes: Lane[]) {
    const linked: { point?: (row: number | undefined) => void } = {}
    // On a low screen both take less, so that the model stands above the year.
    const room = narrow ? 1 : within(0, (innerHeight - 720) / 280, 1),
      share = 0.46 + 0.54 * room
    const drawn = lanesChart({
      W: second,
      from: startOf(legal(hour)[0]),
      count: 24,
      hour,
      narrow: true,
      lanes: lanes.map(lane => ({ ...lane, height: Math.round(lane.height * share) })),
      off: state.fig === 'dh' ? (r: number) => !s.summer.counted[r] : undefined,
      onPick: at => go({ hour: at }),
      onPoint: row => linked.point?.(row)
    })
    const model = heliodon({
      run,
      W: second,
      H: Math.round(Math.min(124 + 156 * room ** 2, second * 0.62)),
      hour,
      warm: state.fig === 'dh',
      rows: dayRows(hour),
      onHour: drawn.point
    })
    if (model) linked.point = model.point
    return h('div.dayOf', drawn, model?.node)
  }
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
          : tooHot(need, hour)
            ? L(
                `**C’est trop chaud** : la limite est de ${n(need.coolTo[hour], 0)} °C. Mais ${outOfSeason(need, [hour])}.`,
                `**That is too hot**: the limit is ${n(need.coolTo[hour], 0)} °C. But ${outOfSeason(need, [hour])}.`
              )
            : L('**Aucun besoin** à cette heure.', '**No need** at this hour.')
    return [
      head(
        title,
        sentenceCase(typicalYear(run)) +
          '. ' +
          (inParts(run.house)
            ? L(
                `Le calcul fait cette heure pour chaque partie ${home.of}, avec ses propres [[nodes|températures]]. Celles-ci sont leur moyenne. Seul${home.e}, ${home.it} serait à ${n(need.alone[hour], 1)} °C pendant cette heure. ${words}`,
                `The calculation makes this hour for each part ${home.of}, with its own [[nodes|temperatures]]. These are their mean. On its own it would be at ${n(need.alone[hour], 1)} °C during this hour. ${words}`
              )
            : L(
                `Le calcul réduit ${home.the} à [[nodes|trois températures]] reliées entre elles. Seul${home.e}, ${home.it} serait à ${n(need.alone[hour], 1)} °C pendant cette heure. ${words}`,
                `The calculation reduces ${home.the} to [[nodes|three linked temperatures]]. On its own it would be at ${n(need.alone[hour], 1)} °C during this hour. ${words}`
              ))
      ),
      // The three temperatures of a part balance, and their mean over two parts does not. The equations under the picture are those of each.
      inParts(run.house)
        ? h('div.frame', day(needLanes(need, before?.curves.need, true, false)))
        : pair(network(run as NeedRun, hour, narrow, first), day(needLanes(need, before?.curves.need, true, false)))
    ]
  }
  if (state.fig === 'dh') {
    const { summer } = s,
      excess = summer.excess[hour],
      counted = summer.counted[hour],
      open = summer.opening[hour] > 0.05
    const lead =
      L('Année avec canicule. ', 'Heatwave year. ') +
      (counted
        ? excess > 0
          ? L(`Cette heure ajoute **${n(excess, 2)} °C·h** au DH.`, `This hour adds **${n(excess, 2)} °C·h** to DH.`)
          : L(
              `${upper(home.the)} reste sous la limite : cette heure n’ajoute rien.`,
              `${upper(home.the)} stays below the limit: this hour adds nothing.`
            )
        : L(
            `Cette heure n’est pas comptée : ${supposedEmpty(run.house)}, ou hors saison.`,
            isOffice(run.house)
              ? 'This hour is not counted: the offices are assumed empty, or it is out of season.'
              : 'This hour is not counted: the dwelling is assumed empty, or it is out of season.'
          ))
    const windows = !open
      ? L(' Les fenêtres sont fermées.', ' The windows are closed.')
      : L(
          ` Les fenêtres ouvertes échangent ${n(summer.flow[hour], 0)} m³ d’air par heure, à ${n(summer.out[hour], 1)} °C dehors contre ${n(summer.air[hour], 1)} °C ${home.inside}.`,
          ` The open windows exchange ${n(summer.flow[hour], 0)} m³ of air an hour, at ${n(summer.out[hour], 1)} °C outside against ${n(summer.air[hour], 1)} °C ${home.inside}.`
        )
    // Outside the season of DH the heating can run, and the felt temperature then stands below the air and the walls.
    const taken = summer.drift[hour],
      heated =
        taken > 0.05
          ? L(
              ` Le chauffage marche : la méthode retire ${n(taken, 1)} °C à la moyenne de l’air et des parois, car il ne chauffe ni partout ni toujours pareil.`,
              ` The heating is running: the method takes ${n(taken, 1)} °C off the mean of air and walls, because it does not heat evenly or steadily.`
            )
          : ''
    return [
      head(title, lead + windows + heated),
      pair(
        thermometer(run as HeatRun, hour, narrow, before as HeatRun | undefined, first),
        day(heatLanes(summer, before?.curves.summer, true, false))
      )
    ]
  }
  const f = hourly(run as EnergyRun, hour)
  let lead =
    sentenceCase(typicalYear(run)) +
    '. ' +
    L(
      `Il fait ${n(s.energy.out[hour], 1)} °C dehors. ${upper(home.the)} achète **${n(f.bought, 0)} Wh** pendant cette heure.`,
      `It is ${n(s.energy.out[hour], 1)} °C outside. ${upper(home.the)} buys **${n(f.bought, 0)} Wh** during this hour.`
    )
  if ((f.pv?.produced as number) > 1)
    lead += L(` Les panneaux produisent ${n(f.pv!.produced, 0)} Wh.`, ` The panels produce ${n(f.pv!.produced, 0)} Wh.`)
  lead +=
    late(L('Le chauffage', 'Heating'), f.carried, f.owed) +
    late(L('La climatisation', 'Air conditioning'), f.coldCarried, f.coldOwed)
  return [
    head(title, lead),
    h('div.frame', energyPicture({ W: narrow ? upright : W, run: run as EnergyRun, flows: f, narrow }))
  ]
}
