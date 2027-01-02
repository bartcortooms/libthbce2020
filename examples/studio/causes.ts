// Why a figure moved, in two or three sentences written from the two years. The lesson of the setting comes first, when
// these years show it. Otherwise the sentences give what was measured on the way of the change, and no other cause.
import { buildingWords } from './offices.ts'
import { saidOf } from './home-words.ts'
import { describedBy } from './own.ts'
import { L, lower, n, signed, upper } from './i18n.ts'
import { annual, sourceOf } from './energy.ts'
import type { Flows } from './energy.ts'
import { digits, figuresOf, mains, names, visible } from './figures.ts'
import { equipmentKeys } from './equipment.ts'
import { cepParts, hoursTooHot, lessonFor, needs, peak, putAside, through } from './lessons.ts'
import { legal, monthOfDay } from './tools.ts'
import { stepWords } from './lowered-weather.ts'
import type { EquipmentKey } from './equipment.ts'
import type { FullRun, Look } from './lessons.ts'
import type { Path } from './budget.ts'
import { isDescribed, isOffices } from './house-kind.ts'
import type { Carrier, EnergyRun, Figure, HeatRun, NeedRun, Run, Series, Setting } from './types.ts'

const instead = (b: number, a: number, unit: string, d = 0) =>
  L(`**${n(b, d)} ${unit}** au lieu de ${n(a, d)}`, `**${n(b, d)} ${unit}** instead of ${n(a, d)}`)
/** Worth a sentence: more than four thousandths of the quantity. */
const moved = (a: number, b: number) => Math.abs(b - a) > 0.004 * Math.max(Math.abs(a), Math.abs(b), 1)
const sunny: Setting[] = [
  ...(['bay', 'width', 'turn', 'shutters', 'size', 'example'] as const),
  ...(['bays', 'blinds', 'officeGlass', 'officeSize', 'storeys'] as const)
]
/** What the insulation of described offices changes. */
export const skinOfOffices: Path[] = ['walls', 'roof', 'floor']
const elsewhere = (key: Setting, home = saidOf('homes')) =>
  key === 'zone' || key === 'future'
    ? [
        L(
          `C’est ${home.e ? 'la même maison' : 'le même bâtiment'} sous une autre météo.`,
          `It is the same ${home.e ? 'house' : 'building'} under other weather.`
        )
      ]
    : []

/** What the need for heat and for cold became. */
function needWords(a: NeedRun, b: NeedRun) {
  const way = (delta: number) => (Math.abs(delta) < 0.05 ? 0 : Math.sign(delta)),
    heat = way(needs(b).heatingNeeds - needs(a).heatingNeeds),
    cold = way(needs(b).coolingNeeds - needs(a).coolingNeeds)
  if (heat && heat === cold)
    return heat > 0
      ? L('Il faut chauffer et rafraîchir davantage.', 'More heating and more cooling are needed.')
      : L('Il faut moins chauffer et moins rafraîchir.', 'Less heating and less cooling are needed.')
  if (heat && cold)
    return heat < 0
      ? L(
          'Il faut moins chauffer l’hiver, mais rafraîchir davantage l’été.',
          'Less heating is needed in winter, but more cooling in summer.'
        )
      : L(
          'Il faut chauffer davantage l’hiver, mais moins rafraîchir l’été.',
          'More heating is needed in winter, but less cooling in summer.'
        )
  if (heat)
    return heat > 0
      ? L('Il faut chauffer davantage.', 'More heating is needed.')
      : L('Il faut moins chauffer.', 'Less heating is needed.')
  if (cold)
    return cold > 0
      ? L('Il faut rafraîchir davantage.', 'More cooling is needed.')
      : L('Il faut moins rafraîchir.', 'Less cooling is needed.')
  return ''
}
/** The same in the middle of a sentence. */
export const needsOf = (a: NeedRun, b: NeedRun) => lower(needWords(a, b))
/** The side of the wall insulation: what the junctions and the edges of the windows let out, and what the masonry keeps. */
function sideCauses(a: NeedRun, b: NeedRun) {
  const out: string[] = [],
    [bridges, walls] = (['bridges', 'walls'] as const).map(path =>
      moved(through(a, path), through(b, path)) ? instead(through(b, path), through(a, path), 'kWh') : ''
    ),
    parts = [
      bridges && L('les jonctions laissent partir ', 'the junctions let out ') + bridges,
      walls &&
        L(
          'les murs, avec le bord des fenêtres, laissent partir ',
          'the walls, with the edges of the windows, let out '
        ) + walls
    ].filter(Boolean)
  if (parts.length) out.push(L('En hiver, ', 'In winter ') + parts.join(L(', et ', ', and ')) + '.')
  if (a.inputs.inertia !== b.inputs.inertia && moved(putAside(a), putAside(b)))
    out.push(
      (b.inputs.wallSide === 'outside'
        ? L(
            'La maçonnerie est du côté des pièces : elle met de côté ',
            'The masonry is on the side of the rooms: it puts aside '
          )
        : L(
            'La maçonnerie n’est plus du côté des pièces : la maison met de côté ',
            'The masonry is no longer on the side of the rooms: the house puts aside '
          )) +
        instead(putAside(b), putAside(a), 'kWh') +
        L(' par an pour plus tard.', ' a year for later.')
    )
  return out
}
function ofNeed(key: Setting, a: NeedRun, b: NeedRun) {
  const out = elsewhere(key, buildingWords(b.inputs)),
    skins: Partial<Record<Setting, [Path | Path[], string]>> = {
      fabric: [skinOfOffices, L('les murs, le toit et le sol laissent partir', 'walls, roof and floor let out')],
      officeGlass: ['windows', L('les fenêtres laissent partir', 'the windows let out')],
      wall: ['walls', L('les murs laissent partir', 'the walls let out')],
      roof: ['roof', L('le toit laisse partir', 'the roof lets out')],
      glass: ['windows', L('les fenêtres laissent partir', 'the windows let out')],
      shutters: ['windows', L('les fenêtres laissent partir', 'the windows let out')],
      q4: ['air', L('l’air emporte', 'the air takes away')],
      slab: ['floor', L('le sol laisse partir', 'the ground floor lets out')],
      joint: ['bridges', L('les jonctions laissent partir', 'the junctions let out')],
      psi: ['bridges', L('les jonctions laissent partir', 'the junctions let out')]
    }
  const [path, words] = skins[key] ?? [],
    [x, y] = [a, b].map(run => (path ? through(run, ...[path].flat()) : 0))
  if (moved(x, y)) out.push(L('En hiver, ', 'In winter ') + words + ' ' + instead(y, x, 'kWh') + '.')
  if (['size', 'example', 'width', 'officeSize', 'storeys'].includes(key)) {
    const skin = (run: NeedRun) => through(run, 'walls', 'roof', 'floor', 'windows', 'bridges') / areaOf(run)
    if (moved(skin(a), skin(b)))
      out.push(
        (isOffices(b.inputs)
          ? L('Chaque m² perd ', 'Each m² loses ')
          : L('Chaque m² habitable perd ', 'Each m² of living area loses ')) +
          // Two amounts that read the same would explain nothing: they get a decimal more.
          instead(skin(b), skin(a), 'kWh', n(skin(a), 0) === n(skin(b), 0) ? 1 : 0) +
          L(
            ' l’hiver par les murs, le toit, le sol et les fenêtres.',
            ' in winter through walls, roof, floor and windows.'
          )
      )
  } else if (sunny.includes(key) && moved(through(a, 'sun'), through(b, 'sun')))
    out.push(
      L('En hiver, le soleil apporte ', 'In winter the sun brings ') +
        instead(through(b, 'sun'), through(a, 'sun'), 'kWh') +
        L(' par les fenêtres.', ' through the windows.')
    )
  if (key === 'wallSide') out.push(...sideCauses(a, b))
  if (key === 'inertia')
    out.push(
      b.inputs.inertia < a.inputs.inertia
        ? L(
            'Une construction légère garde moins la chaleur d’une heure à l’autre.',
            'A light construction keeps less heat from one hour to the next.'
          )
        : L(
            'Une construction lourde garde la chaleur du soleil pour les heures froides, et la fraîcheur pour les heures chaudes.',
            'A heavy construction keeps the heat of the sun for the cold hours, and the cool for the hot ones.'
          )
    )
  return [...out, needWords(a, b)]
}
/** The useful area a run was made for. The drawn houses have one of their own. */
const areaOf = ({ inputs }: Run) =>
  isDescribed(inputs)
    ? describedBy(inputs).answers.area
    : isOffices(inputs)
      ? inputs.officeSize
      : ['rectangle', 'shell'].includes(inputs.example)
        ? inputs.size
        : 76

export const inSummer = (hour: number) => {
  const month = monthOfDay(legal(hour)[0])
  return month >= 5 && month <= 8
}
export const atNight = (hour: number) => {
  const clock = legal(hour)[1]
  return clock >= 22 || clock < 7
}
function ofSummer(key: Setting, a: HeatRun, b: HeatRun) {
  const A = a.curves.summer,
    B = b.curves.summer,
    home = buildingWords(b.inputs),
    out = elsewhere(key, home)
  const total = (series: Series, keep: (hour: number) => boolean) =>
    series.reduce((sum, x, hour) => (keep(hour) ? sum + x : sum), 0)
  if (key === 'wallSide' && a.inputs.inertia !== b.inputs.inertia)
    out.push(
      b.inputs.inertia > a.inputs.inertia
        ? L(
            'Du côté des pièces, la maçonnerie absorbe mieux la chaleur du jour.',
            'On the side of the rooms the masonry absorbs more of the heat of the day.'
          )
        : L(
            'Loin des pièces, la maçonnerie absorbe moins la chaleur du jour.',
            'Away from the rooms the masonry absorbs less of the heat of the day.'
          )
    )
  if (sunny.includes(key) || key === 'glass' || key === 'wallSide') {
    const [x, y] = [A, B].map(({ sun }) => total(sun, inSummer) / 1000)
    // More sun does not explain fewer degrees too many: then something else weighed more.
    if (moved(x, y) && (y - x) * (b.report.dh.value - a.report.dh.value) > 0)
      out.push(
        L('De juin à septembre, le soleil apporte ', 'From June to September the sun brings ') +
          instead(y, x, 'kWh') +
          L(' par les vitres.', ' through the glass.')
      )
  }
  if (key === 'open') {
    const night = (hour: number) => inSummer(hour) && atNight(hour),
      hours = A.flow.reduce((count, _, hour) => count + (night(hour) ? 1 : 0), 0),
      [x, y] = [A, B].map(({ flow }) => total(flow, night) / hours)
    if (moved(x, y))
      out.push(
        L('Les nuits d’été, les fenêtres laissent passer ', 'On summer nights the windows let through ') +
          instead(y, x, L('m³ d’air par heure', 'm³ of air an hour')) +
          '.'
      )
  }
  const [x, y] = [peak(A.felt), peak(B.felt)],
    [p, q] = [hoursTooHot(a), hoursTooHot(b)]
  if (n(x, 1) !== n(y, 1))
    out.push(L('Au plus chaud, on ressent ', 'At the hottest it feels like ') + instead(y, x, '°C', 1) + '.')
  if (Math.abs(p - q) > 0.02 * Math.max(p, q))
    out.push(
      upper(home.the) +
        (home.e
          ? L(' est trop chaude pendant ', ' is too hot for ')
          : L(' est trop chaud pendant ', ' is too hot for ')) +
        instead(q, p, L('heures', 'hours')) +
        '.'
    )
  return out.length
    ? out
    : [
        L(
          'L’heure la plus chaude et le nombre d’heures trop chaudes ne changent presque pas.',
          'The hottest hour and the number of hours too hot hardly change.'
        )
      ]
}

type Bought = Exclude<Carrier, 'sun'>
const carrierWords = (): Record<Bought, string> => ({
  grid: L('d’électricité', 'of electricity'),
  gas: L('de gaz', 'of gas'),
  wood: L('de bois', 'of wood'),
  network: L('de chaleur du réseau', 'of heat from the network')
})
/** The purchases and the summer allowance pull Cep in opposite ways: how much each does, and which wins. */
function twoWays(a: EnergyRun, b: EnergyRun, bought: [before: number, after: number]) {
  const [before, after] = [cepParts(a), cepParts(b)],
    byPurchases = visible('cep', after.bought - before.bought),
    byAllowance = visible('cep', after.allowance - before.allowance)
  if (byPurchases * byAllowance >= 0 || (bought[1] - bought[0]) * byPurchases <= 0) return ''
  const wins = (after.allowance + after.bought - before.allowance - before.bought) * byAllowance > 0,
    [from, to] = [a, b].map(run => figuresOf(run.report).values.dh)
  return L(
    `On achète ${instead(bought[1], bought[0], 'kWh')} par an : ${signed(byPurchases, 1)} dans le Cep. Le forfait d’été suit le DH, qui passe de ${n(from, 0)} à ${n(to, 0)} : ${signed(byAllowance, 1)}. **Ici, ${wins ? 'le forfait l’emporte' : 'les achats l’emportent'}.**`,
    `${instead(bought[1], bought[0], 'kWh')} are bought a year: ${signed(byPurchases, 1)} in Cep. The summer allowance follows DH, which goes from ${n(from, 0)} to ${n(to, 0)}: ${signed(byAllowance, 1)}. **Here ${wins ? 'the allowance wins' : 'the purchases win'}.**`
  )
}
/** What a heat pump takes from outside, before and after: from the air, or from the ground. */
function fromOutside(A: Flows, B: Flows, collected: boolean) {
  // What a water heater takes from the air of the house has a sentence of its own.
  const [x, y] = [A.air + A.ground - (B.houseAir && A.houseAir), B.air + B.ground - B.houseAir]
  if (x >= 500 && y >= 500 && A.ground > 0 !== B.ground > 0)
    return B.ground
      ? L(
          `La chaleur qui ne s’achète pas vient du sol, **${n(y / 1000, 0)} kWh**, et non plus de l’air, ${n(x / 1000, 0)} kWh. Le Cep ne la compte pas.`,
          `The heat that nobody buys comes from the ground, **${n(y / 1000, 0)} kWh**, and no longer from the air, ${n(x / 1000, 0)} kWh. Cep does not count it.`
        )
      : L(
          `La chaleur qui ne s’achète pas vient de l’air, **${n(y / 1000, 0)} kWh**, et non plus du sol, ${n(x / 1000, 0)} kWh. Le Cep ne la compte pas.`,
          `The heat that nobody buys comes from the air, **${n(y / 1000, 0)} kWh**, and no longer from the ground, ${n(x / 1000, 0)} kWh. Cep does not count it.`
        )
  if (Math.abs(x - y) <= 100_000 || ((collected || B.houseAir) && y < 500)) return ''
  if (y < 500)
    return A.ground
      ? L(
          'Plus rien n’est pris au sol : toute la chaleur est achetée.',
          'Nothing is taken from the ground any more: all the heat is bought.'
        )
      : L(
          'Plus rien n’est pris à l’air : toute la chaleur est achetée.',
          'Nothing is taken from the air any more: all the heat is bought.'
        )
  return (
    L('Elle prend ', 'It takes ') +
    instead(y / 1000, x / 1000, 'kWh') +
    (B.ground
      ? L(' au sol, que le Cep ne compte pas.', ' from the ground, which Cep does not count.')
      : A.houseAir && !B.houseAir
        ? L(' à l’air, que le Cep ne compte pas.', ' from the air, which Cep does not count.')
        : L(' à l’air du dehors, que le Cep ne compte pas.', ' from the outside air, which Cep does not count.'))
  )
}
/** What another heating or water heater takes from the sun, the air and the ground, which nobody buys. */
function unbought(key: Setting, A: Flows, B: Flows) {
  if (key !== 'heat' && key !== 'water' && key !== 'plant') return []
  const out: string[] = [],
    collected = B.sunHeat >= 500
  if (collected && Math.abs(A.sunHeat - B.sunHeat) > 100_000)
    out.push(
      L(
        `Les capteurs apportent **${n(B.sunHeat / 1000, 0)} kWh** de chaleur du soleil à l’eau, que le Cep ne compte pas.`,
        `The collectors bring **${n(B.sunHeat / 1000, 0)} kWh** of heat from the sun to the water, which Cep does not count.`
      )
    )
  if (B.houseAir >= 500 && Math.abs(A.houseAir - B.houseAir) > 100_000)
    out.push(
      L(
        `La machine prend **${n(B.houseAir / 1000, 0)} kWh** à l’air que la ventilation sort de la maison, que le Cep ne compte pas.`,
        `The machine takes **${n(B.houseAir / 1000, 0)} kWh** from the air that the ventilation takes out of the house, which Cep does not count.`
      )
    )
  out.push(fromOutside(A, B, collected))
  return out.filter(Boolean)
}
function ofEnergy(key: Setting, a: EnergyRun, b: EnergyRun) {
  const A = annual(a),
    B = annual(b),
    out = elsewhere(key),
    words = carrierWords(),
    buys = ({ sources }: typeof A) => (Object.keys(words) as Bought[]).filter(id => sources[id] >= 500),
    total = (flows: typeof A) => buys(flows).reduce((sum, id) => sum + flows.sources[id], 0) / 1000
  // Another area divides the purchases by another number of m², which is said below.
  const opposed = areaOf(a) === areaOf(b) && key !== 'cooling' ? twoWays(a, b, [total(A), total(B)]) : ''
  if (opposed) return [...out, opposed, ...(B.sunHeat ? unbought(key, A, B) : [])]
  const list = (flows: typeof A, strong: boolean) =>
    buys(flows)
      .map(
        id =>
          (strong ? `**${n(flows.sources[id] / 1000, 0)} kWh**` : n(flows.sources[id] / 1000, 0) + ' kWh') +
          ' ' +
          words[id]
      )
      .join(L(' et ', ' and '))
  if (A.pv && !B.pv)
    out.push(
      L(
        `Sans panneaux, les ${n(A.pv.counted! / 1000, 0)} kWh qu’ils donnaient aux usages comptés ici doivent être achetés.`,
        `Without panels, the ${n(A.pv.counted! / 1000, 0)} kWh they gave to the uses counted here have to be bought.`
      )
    )
  if (buys(A).join() !== buys(B).join()) {
    out.push(
      L(
        `On achète ${list(B, true)} par an, au lieu de ${list(A, false)}.`,
        `${list(B, true)} are bought a year, instead of ${list(A, false)}.`
      )
    )
    const factors = new Map(
      [a, b].flatMap(run =>
        (Object.entries(run.report.cep.detail.byCarrier) as [string, { factor: number }][]).map(
          ([name, { factor }]) => [sourceOf(name), factor]
        )
      )
    ) as Map<Bought, number>
    const used = [...new Set([...buys(A), ...buys(B)])]
    out.push(
      L('Dans le Cep, un kWh ', 'In Cep a kWh ') +
        used.map(id => words[id] + L(' compte ', ' counts ') + n(factors.get(id), 1)).join(L(', un kWh ', ', a kWh ')) +
        '.'
    )
  } else if (moved(total(A), total(B)))
    out.push(
      L('On achète ', 'Bought: ') +
        instead(total(B), total(A), 'kWh') +
        (areaOf(a) === areaOf(b)
          ? L(' par an.', ' a year.')
          : L(' par an. Le Cep les divise par la surface : ', ' a year. Cep divides them by the area: ') +
            instead(total(B) / areaOf(b), total(A) / areaOf(a), L('kWh par m²', 'kWh per m²'), 1) +
            '.')
    )
  out.push(...unbought(key, A, B))
  const allowance = (run: EnergyRun) => run.report.cep.detail.coolingForfait?.finalKwhPerM2 ?? 0,
    [p, q] = [allowance(a), allowance(b)]
  if (key === 'cooling' && b.inputs.cooling && p > 0.05 && q < 0.05)
    out.push(
      L(
        'Le climatiseur compte pour ce qu’il consomme, à la place du forfait d’été.',
        'The air conditioner counts for what it uses, in place of the summer allowance.'
      )
    )
  else if (Math.abs(p - q) > 0.05)
    out.push(
      q < p
        ? L('Le forfait d’été ajouté au Cep diminue.', 'The summer allowance added to Cep falls.')
        : L('Le forfait d’été ajouté au Cep augmente.', 'The summer allowance added to Cep rises.')
    )
  return out
}

/** Why a figure stays although something changed: what it does not look at. */
function unmoved(key: Setting, fig: Figure) {
  if (fig === 'bbio' && ['air', 'plant', 'lamps'].includes(key))
    return L(
      'Le Bbio juge le bâtiment avec une ventilation et un éclairage conventionnels, pas avec ses appareils.',
      'Bbio judges the building with a conventional ventilation and lighting, not with its equipment.'
    )
  if (fig === 'dh' && key === 'plant')
    return L(
      'Le DH se calcule climatisation éteinte, pour juger le bâtiment lui-même.',
      'DH is calculated with the cooling off, to judge the building itself.'
    )
  if (!equipmentKeys.includes(key as EquipmentKey)) return ''
  if (fig === 'bbio')
    return L(
      'Le Bbio juge les murs, les fenêtres et la forme de la maison, pas ses machines.',
      'Bbio judges the walls, the windows and the shape of the house, not its machines.'
    )
  if (fig === 'dh' && key === 'cooling')
    return L(
      'Le DH se calcule climatiseur éteint, pour juger la maison elle-même.',
      'DH is calculated with the air conditioner off, to judge the house itself.'
    )
  return ''
}
export interface Cause {
  words: string
  look?: Look | undefined
  /** What the page itself adds to the change. It is in the words too, and stands beside the steps where those are folded. */
  also?: string
}
/** The cause of a change of `key` on one figure, with what the page itself adds to it. */
export function causeOf(key: Setting, a: Run, b: Run, fig: Figure): Cause {
  const cause = ownCause(key, a, b, fig),
    also = fig === 'bbio' ? '' : stepWords(a, b)
  return also ? { ...cause, words: cause.words + ' ' + also, also } : cause
}
/** When the figure stays, where the change is seen instead. */
function ownCause(key: Setting, a: Run, b: Run, fig: Figure): Cause {
  const lesson = lessonFor(key, fig, a, b)
  if (lesson) return { words: lesson.why(a as FullRun, b as FullRun), look: lesson.look }
  const before = figuresOf(a.report).values,
    after = figuresOf(b.report).values,
    went = (item: Figure) =>
      before[item] === undefined || after[item] === undefined ? 0 : visible(item, after[item] - before[item])
  if (!went(fig)) {
    const other = mains.filter(item => item !== fig && went(item)),
      { short } = names()[other[0] ?? fig],
      // With or without its equipment, a house gains or loses these figures.
      only = mains.filter(item => (before[item] === undefined) !== (after[item] === undefined))
    return {
      words: [
        unmoved(key, fig),
        other.length
          ? L('L’effet se voit ailleurs : ', 'The effect shows elsewhere: ') +
            other
              .map(item =>
                L(
                  `le ${names()[item].short} passe de ${n(before[item], digits[item])} à **${n(after[item], digits[item])}**`,
                  `${names()[item].short} goes from ${n(before[item], digits[item])} to **${n(after[item], digits[item])}**`
                )
              )
              .join(', ') +
            '.'
          : only.length
            ? L(
                `Sans équipements, pas de ${only.map(item => names()[item].short).join(' ni de ')}.`,
                `Without equipment there is no ${only.map(item => names()[item].short).join(' or ')}.`
              )
            : L('Aucun des chiffres ne bouge.', 'None of the figures moves.')
      ]
        .filter(Boolean)
        .join(' '),
      look: other.length ? [L('Voir le ', 'See ') + short, { fig: other[0], near: 0 }] : undefined
    }
  }
  const words =
    fig === 'bbio'
      ? ofNeed(key, a as NeedRun, b as NeedRun)
      : fig === 'dh'
        ? ofSummer(key, a as HeatRun, b as HeatRun)
        : ofEnergy(key, a as EnergyRun, b as EnergyRun)
  return { words: words.filter(Boolean).slice(0, 3).join(' ') }
}
