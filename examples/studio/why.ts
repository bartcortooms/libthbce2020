// The way from a change to a figure, for someone who made the change a moment ago: one sentence that begins with it, and
// the quantities in the order in which one moves the next. A quantity between the two is only named when it moved the way
// the figure did. The full account, with every amount, is in causes.ts and opens beside it.
import { buildingWords } from './offices.ts'
import { colourOf, type Colour } from './colours.ts'
import { L, n } from './i18n.ts'
import { annual } from './energy.ts'
import { digits, figuresOf, names, visible } from './figures.ts'
import { needsOf, atNight, inSummer, skinOfOffices } from './causes.ts'
import { cepParts, hoursTooHot, lessonFor, needs, peak, putAside, through } from './lessons.ts'
import { cityOf } from './weather.ts'
import { climateNames } from './climates.ts'
import { wordsFor } from './options.ts'
import { houses } from './model.ts'
import { placeName } from './own.ts'
import { glazingChanged } from './pane-words.ts'
import type { Path } from './budget.ts'
import { isDescribed } from './house-kind.ts'
import type { EnergyRun, Figure, HeatRun, Inputs, NeedRun, Run, Series, Setting, Use } from './types.ts'

export interface Step {
  name: string
  from: string
  to: string
  unit: string
}
export interface Way {
  /** The change, as the beginning of the sentence. */
  change: string
  then: string
  steps: Step[]
}
const step = (name: string, a: number, b: number, unit: string, d = 0): Step => ({
  name,
  from: n(a, d),
  to: n(b, d),
  unit
})
const moves = ({ from, to }: Step) => from !== to
/** A quantity that hardly moved is no cause. */
const clear = ({ from, delta }: Between) => Math.abs(delta) > 0.01 * Math.abs(from)

type Pair = [less: string, more: string]
/** The change in words, by whether its number fell or rose. */
const byNumber = (): Partial<Record<Setting, Pair>> => ({
  bay: [
    L('Avec une baie plus petite', 'With a smaller window'),
    L('Avec une baie plus grande', 'With a larger window')
  ],
  wall: [
    L('Avec des murs mieux isolés', 'With better insulated walls'),
    L('Avec des murs moins bien isolés', 'With less insulated walls')
  ],
  roof: [
    L('Avec un toit mieux isolé', 'With a better insulated roof'),
    L('Avec un toit moins bien isolé', 'With a less insulated roof')
  ],
  q4: [
    L('Avec une maison plus étanche', 'With a more airtight house'),
    L('Avec une maison moins étanche', 'With a less airtight house')
  ],
  slab: [
    L('Avec un sol moins bien isolé', 'With a less insulated ground floor'),
    L('Avec un sol mieux isolé', 'With a better insulated ground floor')
  ],
  joint: [
    L('Avec un plancher d’étage qui fuit moins à son bord', 'With an upper floor that leaks less at its edge'),
    L('Avec un plancher d’étage qui fuit davantage à son bord', 'With an upper floor that leaks more at its edge')
  ],
  inertia: [
    L('Avec une construction plus légère', 'With a lighter construction'),
    L('Avec une construction plus lourde', 'With a heavier construction')
  ],
  size: [
    L('Avec une maison plus petite', 'With a smaller house'),
    L('Avec une maison plus grande', 'With a larger house')
  ],
  officeSize: [
    L('Avec des bureaux plus petits', 'With smaller offices'),
    L('Avec des bureaux plus grands', 'With larger offices')
  ],
  storeys: [L('Avec moins de niveaux', 'With fewer storeys'), L('Avec plus de niveaux', 'With more storeys')],
  bays: [L('Avec moins de fenêtres', 'With fewer windows'), L('Avec plus de fenêtres', 'With more windows')]
})
const wallTones: Record<Colour, [string, string]> = {
  CLAIR: ['clairs', 'light'],
  MOYEN: ['de couleur moyenne', 'medium-coloured'],
  SOMBRE: ['foncés', 'dark'],
  NOIR: ['noirs', 'black']
}
const roofTones: Record<Colour, [string, string]> = {
  CLAIR: ['clair', 'light'],
  MOYEN: ['de couleur moyenne', 'medium-coloured'],
  SOMBRE: ['foncé', 'dark'],
  NOIR: ['noir', 'black']
}
type Said = (a: Inputs, b: Inputs) => string
const bySetting: Partial<Record<Setting, Said>> = {
  open: (a, b) =>
    b.open + b.side > a.open + a.side
      ? L('Avec des fenêtres qui s’ouvrent davantage', 'With windows that open wider')
      : L('Avec des fenêtres qui s’ouvrent moins', 'With windows that open less'),
  shutters: (a, b) =>
    !b.shutters
      ? L('Sans volets', 'Without shutters')
      : a.shutters
        ? L('Avec cette commande des volets', 'With this control of the shutters')
        : L('Avec des volets', 'With shutters'),
  wallSide: (_, b) =>
    b.wallSide === 'outside'
      ? L('Avec l’isolant des murs côté extérieur', 'With the wall insulation on the outside')
      : L('Avec l’isolant des murs côté intérieur', 'With the wall insulation on the inside'),
  wallColour: (_, b) => {
    const [fr, en] = wallTones[colourOf('wallColour', b)]
    return L(`Avec des murs ${fr}`, `With ${en} walls`)
  },
  roofColour: (_, b) => {
    const [fr, en] = roofTones[colourOf('roofColour', b)]
    return L(`Avec un toit ${fr}`, `With a ${en} roof`)
  },
  turn: () => L('Avec la maison tournée ainsi', 'With the house turned this way'),
  width: (a, b) =>
    b.width < a.width
      ? L('Avec une maison moins large', 'With a narrower house')
      : L('Avec une maison plus large', 'With a wider house'),
  zone: (_, b) => {
    const place = (isDescribed(b) && placeName(b)) || cityOf(b.zone) || b.zone
    return L(
      `Avec la météo ${/^[aeiouyhàâéèêëîïôœ]/i.test(place) ? 'd’' : 'de '}${place}`,
      `With the weather of ${place}`
    )
  },
  future: (_, b) => L('Avec le climat ', 'With the climate ') + climateNames()[b.future].split(' · ')[0],
  vent: (_, b) => L('Avec la ventilation ', 'With the ventilation ') + wordsFor('vent', b)[0],
  cooling: (_, b) =>
    b.cooling
      ? L('Avec un climatiseur', 'With an air conditioner')
      : L('Sans climatiseur', 'Without an air conditioner'),
  fans: (_, b) =>
    b.fans === 'none'
      ? L('Sans ventilateurs de plafond', 'Without ceiling fans')
      : L('Avec ces ventilateurs de plafond', 'With these ceiling fans'),
  solar: (_, b) =>
    b.solar
      ? L('Avec des panneaux solaires', 'With solar panels')
      : L('Sans panneaux solaires', 'Without solar panels'),
  example: (_, b) => {
    const name = houses().find(([id]) => id === b.example)?.[1]
    return name
      ? L(`Avec la maison « ${name} »`, `With the house “${name}”`)
      : L('Avec ', 'With ') + buildingWords(b).this
  },
  glass: glazingChanged,
  officeGlass: () => L('Avec ce vitrage', 'With this glazing'),
  blinds: (_, { blinds }) =>
    blinds === 'none'
      ? L('Sans stores', 'Without blinds')
      : blinds === 'auto'
        ? L('Avec des stores automatiques', 'With automatic blinds')
        : L('Avec des stores à la main', 'With blinds worked by hand'),
  fabric: () => L('Avec cette isolation', 'With this insulation'),
  air: () => L('Avec cette ventilation', 'With this ventilation'),
  plant: () => L('Avec ces machines', 'With these machines'),
  lamps: () => L('Avec cet éclairage', 'With this lighting'),
  heat: () => L('Avec ce chauffage', 'With this heating'),
  water: () => L('Avec cette production d’eau chaude', 'With this hot-water system')
}
const changeWords = (key: Setting, a: Inputs, b: Inputs): string =>
  // Under the same setting a visitor can change the ψ of other junctions and leave the upper floor as it is.
  (key === 'psi' || (key === 'joint' && a.joint === b.joint)
    ? L('Avec ces ponts thermiques', 'With these thermal bridges')
    : undefined) ??
  byNumber()[key]?.[Number(b[key as 'bay'] > a[key as 'bay'])] ??
  bySetting[key]?.(a, b) ??
  L('Avec ce changement', 'With this change')

/** A quantity between the change and the figure: what it says when it falls and when it rises, and its two amounts. */
interface Between {
  words: Pair
  step: Step
  from: number
  delta: number
}
const between = (words: Pair, name: string, a: number, b: number, unit: string): Between => ({
  words,
  step: step(name, a, b, unit),
  from: a,
  delta: b - a
})
const escapes = (): Pair => [
  L('il s’échappe moins de chaleur', 'less heat escapes'),
  L('il s’échappe plus de chaleur', 'more heat escapes')
]
/** In Bbio: heat that escapes, sun that comes in, or heat that the mass puts aside. */
function inWinter(key: Setting, a: NeedRun, b: NeedRun): Between | undefined {
  const skins: Partial<Record<Setting, [Path, string, Pair]>> = {
    wall: ['walls', L('pertes des murs', 'losses of the walls'), escapes()],
    roof: ['roof', L('pertes du toit', 'losses of the roof'), escapes()],
    glass: ['windows', L('pertes des fenêtres', 'losses of the windows'), escapes()],
    officeGlass: ['windows', L('pertes des fenêtres', 'losses of the windows'), escapes()],
    slab: ['floor', L('pertes du sol', 'losses of the ground floor'), escapes()],
    joint: ['bridges', L('pertes des jonctions', 'losses of the junctions'), escapes()],
    psi: ['bridges', L('pertes des jonctions', 'losses of the junctions'), escapes()],
    q4: [
      'air',
      L('pertes par l’air', 'losses with the air'),
      [
        L('il y a moins d’air froid à réchauffer', 'there is less cold air to warm'),
        L('il y a plus d’air froid à réchauffer', 'there is more cold air to warm')
      ]
    ]
  }
  const sun = (): [Path, string, Pair] => [
    'sun',
    L('soleil d’hiver', 'winter sun'),
    key === 'blinds'
      ? [
          L('il entre moins de soleil l’hiver', 'less sun comes in during winter'),
          L('il entre plus de soleil l’hiver', 'more sun comes in during winter')
        ]
      : [L('il entre moins de soleil', 'less sun comes in'), L('il entre plus de soleil', 'more sun comes in')]
  ]
  if (key === 'fabric')
    return between(
      escapes(),
      L('pertes, murs, toit et sol', 'losses, walls, roof and floor'),
      through(a, ...skinOfOffices),
      through(b, ...skinOfOffices),
      'kWh'
    )
  if (key === 'wallSide')
    return between(
      escapes(),
      L('pertes, murs et jonctions', 'losses, walls and junctions'),
      through(a, 'walls', 'bridges'),
      through(b, 'walls', 'bridges'),
      'kWh'
    )
  const found = skins[key] ?? (['bay', 'turn', 'shutters', 'bays', 'blinds'].includes(key) ? sun() : undefined)
  if (found) return between(found[2], found[1], through(a, found[0]), through(b, found[0]), 'kWh')
  if (key === 'inertia')
    return between(
      [
        L('la maison met moins de chaleur de côté pour plus tard', 'the house puts less heat aside for later'),
        L('la maison met plus de chaleur de côté pour plus tard', 'the house puts more heat aside for later')
      ],
      L('chaleur mise de côté', 'heat put aside'),
      putAside(a),
      putAside(b),
      'kWh'
    )
}
/** Which of two opposite needs decided, or which one did nearly everything. */
function weighed(a: NeedRun, b: NeedRun) {
  const heat = needs(b).heatingNeeds - needs(a).heatingNeeds,
    cold = needs(b).coolingNeeds - needs(a).coolingNeeds,
    rises = b.report.bbio.value > a.report.bbio.value
  if (Math.abs(heat) < 0.05 || Math.abs(cold) < 0.05) return ''
  if (heat * cold > 0)
    return Math.abs(cold) > 2 * Math.abs(heat)
      ? L(' C’est surtout le froid qui compte ici.', ' Here it is mostly the cooling that counts.')
      : Math.abs(heat) > 2 * Math.abs(cold)
        ? L(' C’est surtout le chauffage qui compte ici.', ' Here it is mostly the heating that counts.')
        : ''
  const cooling = cold > 0 === rises,
    name = cooling ? L('le froid', 'the cooling') : L('le chauffage', 'the heating')
  return L(
    ` Ici, ${name} en ${rises ? 'plus' : 'moins'} l’emporte.`,
    ` Here ${name} ${rises ? 'added' : 'saved'} wins.`
  )
}
/** The side of the insulation can change the inertia as well: then heat escapes and heat is put aside, each its own way. */
function causesOf(key: Setting, a: NeedRun, b: NeedRun): Between[] {
  const all = [
    inWinter(key, a, b),
    // A blind keeps out the sun of both seasons, and an automatic one can do so in summer only.
    key === 'blinds' ? summerSun(a.curves.need.sun, b.curves.need.sun) : undefined,
    key === 'wallSide' && a.inputs.inertia !== b.inputs.inertia ? inWinter('inertia', a, b) : undefined
  ]
  return all.filter(item => item !== undefined).filter(item => moves(item.step) && clear(item))
}
const summerSun = (A: Series, B: Series): Between =>
  between(
    [
      L('il entre moins de soleil l’été', 'less sun comes in during summer'),
      L('il entre plus de soleil l’été', 'more sun comes in during summer')
    ],
    L('soleil d’été', 'summer sun'),
    ...([A, B].map(sun => sun.reduce((sum, x, hour) => (inSummer(hour) ? sum + x : sum), 0) / 1000) as [
      number,
      number
    ]),
    'kWh'
  )
/** Both causes in one clause. More heat escaping and more heat put aside pull the need apart. */
const joined = (known: Between[], apart = true) =>
  known
    .map(({ words, delta }) => words[Number(delta > 0)])
    .join(
      apart && known.length > 1 && known[0].delta > 0 === known[1].delta > 0
        ? L(', mais ', ', but ')
        : L(', et ', ', and ')
    )
function toBbio(key: Setting, a: NeedRun, b: NeedRun): Omit<Way, 'change'> {
  const known = causesOf(key, a, b),
    need = needsOf(a, b)
  return {
    then: joined(known, key !== 'blinds') + (known.length ? (need ? L(' : ', ': ') : '.') : '') + need + weighed(a, b),
    steps: [
      ...known.map(item => item.step),
      step(L('besoin de chauffage', 'heating needed'), needs(a).heatingNeeds, needs(b).heatingNeeds, 'kWh/m²', 1),
      step(L('besoin de froid', 'cooling needed'), needs(a).coolingNeeds, needs(b).coolingNeeds, 'kWh/m²', 1)
    ]
  }
}

/** In DH: the sun of the summer, the air of its nights, the heat outside, or what the mass does to the hottest hour. */
function beforeHot(key: Setting, a: HeatRun, b: HeatRun): Between | undefined {
  const [A, B] = [a.curves.summer, b.curves.summer],
    total = (series: Series, keep: (hour: number) => boolean) =>
      series.reduce((sum, x, hour) => (keep(hour) ? sum + x : sum), 0)
  if (
    ['bay', 'turn', 'shutters', 'glass', 'bays', 'blinds', 'officeGlass'].includes(key) ||
    (key === 'wallSide' && a.inputs.inertia === b.inputs.inertia)
  )
    return summerSun(A.sun, B.sun)
  if (key === 'open') {
    const night = (hour: number) => inSummer(hour) && atNight(hour),
      hours = total(new Float32Array(A.flow.length).fill(1), night)
    // More air is less heat: the pair is turned, and so is the difference.
    const air = between(
      [
        L('la chaleur du jour repart mieux la nuit', 'the heat of the day leaves better at night'),
        L('la chaleur du jour repart moins bien la nuit', 'the heat of the day leaves less well at night')
      ],
      L('air des nuits d’été', 'air on summer nights'),
      total(A.flow, night) / hours,
      total(B.flow, night) / hours,
      'm³/h'
    )
    return { ...air, delta: -air.delta }
  }
  if (key === 'zone' || key === 'future') {
    const days = total(new Float32Array(A.out.length).fill(1), inSummer),
      [x, y] = [total(A.out, inSummer) / days, total(B.out, inSummer) / days]
    return {
      words: [
        L('l’été est moins chaud dehors', 'the summer is less hot outside'),
        L('l’été est plus chaud dehors', 'the summer is hotter outside')
      ],
      step: step(L('été dehors, en moyenne', 'summer outside, on average'), x, y, '°C', 1),
      from: x,
      delta: y - x
    }
  }
  if (key === 'inertia' || (key === 'wallSide' && a.inputs.inertia !== b.inputs.inertia))
    return {
      words: [
        L('la chaleur de l’après-midi est mieux absorbée', 'the heat of the afternoon is better absorbed'),
        L('la chaleur de l’après-midi est moins bien absorbée', 'the heat of the afternoon is less well absorbed')
      ],
      step: step(L('au plus chaud', 'at the hottest'), peak(A.felt), peak(B.felt), '°C', 1),
      from: peak(A.felt),
      delta: peak(B.felt) - peak(A.felt)
    }
}
/** Hours too hot, and how much too hot: DH holds both, and they can go opposite ways. */
function hoursWords(way: number, p: number, q: number, { the, e }: ReturnType<typeof buildingWords>) {
  const more = Math.abs(q - p) > 0.02 * Math.max(p, q) ? Math.sign(q - p) : 0
  if (more === way)
    return way > 0
      ? L(`${the} est trop chaud${e} plus longtemps.`, `${the} is too hot for longer.`)
      : L(`${the} est trop chaud${e} moins longtemps.`, `${the} is too hot for less long.`)
  if (more)
    return way > 0
      ? L(
          'moins d’heures sont trop chaudes, mais elles le sont davantage.',
          'fewer hours are too hot, but they are hotter.'
        )
      : L(
          'plus d’heures sont trop chaudes, mais elles le sont moins.',
          'more hours are too hot, but they are less hot.'
        )
  return way > 0
    ? L('les heures trop chaudes le sont un peu plus.', 'the hours that are too hot are a little hotter.')
    : L('les heures trop chaudes le sont un peu moins.', 'the hours that are too hot are a little less hot.')
}
function toDh(key: Setting, a: HeatRun, b: HeatRun): Omit<Way, 'change'> {
  const way = Math.sign(b.report.dh.value - a.report.dh.value),
    first = beforeHot(key, a, b),
    known = first && moves(first.step) && clear(first) && first.delta * way > 0 ? first : undefined,
    [p, q] = [hoursTooHot(a), hoursTooHot(b)]
  return {
    then:
      (known ? known.words[Number(known.delta > 0)] + L(' : ', ': ') : '') +
      hoursWords(way, p, q, buildingWords(b.inputs)),
    steps: [...(known ? [known.step] : []), step(L('heures trop chaudes', 'hours too hot'), p, q, '')]
  }
}

const useWords = (): Record<Use, [name: string, less: string, more: string]> => ({
  heating: [
    L('énergie du chauffage', 'energy for heating'),
    L('le chauffage consomme moins', 'heating uses less'),
    L('le chauffage consomme plus', 'heating uses more')
  ],
  water: [
    L('énergie de l’eau chaude', 'energy for hot water'),
    L('l’eau chaude consomme moins', 'hot water uses less'),
    L('l’eau chaude consomme plus', 'hot water uses more')
  ],
  cooling: [
    L('énergie du climatiseur', 'energy for cooling'),
    L('le climatiseur consomme moins', 'the air conditioner uses less'),
    L('le climatiseur consomme', 'the air conditioner uses energy')
  ],
  light: [
    L('énergie de l’éclairage', 'energy for lighting'),
    L('l’éclairage consomme moins', 'lighting uses less'),
    L('l’éclairage consomme plus', 'lighting uses more')
  ],
  fans: [
    L('ventilateurs et pompes', 'fans and pumps'),
    L('les ventilateurs et les pompes consomment moins', 'fans and pumps use less'),
    L('les ventilateurs et les pompes consomment plus', 'fans and pumps use more')
  ]
})
const summerRow = (a: EnergyRun, b: EnergyRun) =>
  step(L('forfait d’été', 'summer allowance'), cepParts(a).allowance, cepParts(b).allowance, '', 1)
/** The cases of Cep with a story of their own. */
function ofItsOwn(key: Setting, a: EnergyRun, b: EnergyRun): Omit<Way, 'change'> | undefined {
  const lesson = lessonFor(key, 'cep', a, b)?.id,
    [A, B] = [annual(a), annual(b)]
  if (lesson === 'apart') {
    const [x, y] = [a, b].map(run => needs(run as EnergyRun & NeedRun).coolingNeeds)
    return {
      then:
        y > x
          ? L(
              'il faut plus de froid, mais sans climatiseur personne ne l’achète. Le Bbio le compte, le Cep presque pas.',
              'more cooling is needed, but without an air conditioner nobody buys it. Bbio counts it, Cep hardly does.'
            )
          : L(
              'il faut moins de froid, mais sans climatiseur personne ne l’achetait. Le Bbio le compte, le Cep presque pas.',
              'less cooling is needed, but without an air conditioner nobody bought it. Bbio counts it, Cep hardly does.'
            ),
      steps: [
        step(L('besoin de froid', 'cooling needed'), x, y, 'kWh/m²', 1),
        step('Bbio', figuresOf(a.report).values.bbio!, figuresOf(b.report).values.bbio!, '', 1)
      ]
    }
  }
  if (lesson === 'unrecovered')
    return {
      then: L(
        'le chauffage ne consomme pas moins, et il y a deux ventilateurs à faire tourner.',
        'heating does not use less, and there are two fans to run.'
      ),
      steps: (['heating', 'fans'] as const).map(use =>
        step(useWords()[use][0], A.used[use] / 1000, B.used[use] / 1000, 'kWh')
      )
    }
  const pv = B.pv ?? A.pv
  if (key === 'solar' && pv)
    return {
      then: B.pv
        ? L('une partie de l’électricité n’est plus achetée.', 'part of the electricity is no longer bought.')
        : L('toute l’électricité doit être achetée.', 'all the electricity has to be bought.'),
      steps: [
        step(
          L('solaire utilisé sur le moment', 'solar power used at once'),
          (A.pv?.counted ?? 0) / 1000,
          (B.pv?.counted ?? 0) / 1000,
          'kWh'
        )
      ]
    }
}
function toCep(key: Setting, a: EnergyRun, b: EnergyRun): Omit<Way, 'change'> {
  const own = ofItsOwn(key, a, b)
  if (own) return own
  const [A, B] = [annual(a).used, annual(b).used],
    bought = visible('cep', cepParts(b).bought - cepParts(a).bought),
    allowance = visible('cep', cepParts(b).allowance - cepParts(a).allowance),
    summer = allowance ? [summerRow(a, b)] : [],
    larger = b.inputs.size > a.inputs.size || b.inputs.officeSize > a.inputs.officeSize
  if (key === 'size' || key === 'officeSize')
    return {
      then: L(
        `ce qui est acheté se partage entre ${larger ? 'plus' : 'moins'} de m².`,
        `what is bought is shared between ${larger ? 'more' : 'fewer'} m².`
      ),
      steps: [
        step(L('achats dans le Cep', 'purchases in Cep'), cepParts(a).bought, cepParts(b).bought, '', 1),
        ...summer
      ]
    }
  // The uses that went the way of the purchases, the largest first.
  const uses = (Object.keys(useWords()) as Use[])
      .map(use => ({ use, delta: (B[use] - A[use]) / 1000 }))
      .filter(({ delta }) => Math.abs(delta) >= 5 && delta * bought > 0)
      .toSorted((x, y) => Math.abs(y.delta) - Math.abs(x.delta))
      .slice(0, 2),
    used = uses.map(({ use }) => step(useWords()[use][0], A[use] / 1000, B[use] / 1000, 'kWh')),
    main = uses[0] && useWords()[uses[0].use][bought > 0 ? 2 : 1]
  return { then: cepWords(main, bought, allowance, withDh(a, b, allowance), b), steps: [...used, ...summer] }
}
/** The allowance follows DH, but each climate has its own: across climates the two can part. */
const withDh = (a: EnergyRun, b: EnergyRun, allowance: number) => {
  const [p, q] = [a, b].map(run => figuresOf(run.report).values.dh ?? 0),
    along = (q - p) * allowance > 0
  return allowance > 0
    ? L('le forfait d’été augmente', 'the summer allowance rises') + (along ? L(' avec le DH', ' with DH') : '')
    : L('le forfait d’été baisse', 'the summer allowance falls') + (along ? L(' avec le DH', ' with DH') : '')
}
/** Purchases and allowance: the larger part first, and the smaller one where it counts. */
function cepWords(main: string | undefined, bought: number, allowance: number, summer: string, b: EnergyRun) {
  if (!main)
    return allowance
      ? summer + '.'
      : L('ce qui est acheté compte autrement dans le Cep.', 'what is bought counts differently in Cep.')
  // An air conditioner takes the place of the allowance.
  if (b.inputs.cooling && allowance < 0 && !cepParts(b).allowance)
    return main + L(', et cela remplace le forfait d’été.', ', and that replaces the summer allowance.')
  if (bought * allowance < 0)
    return (
      main +
      L(', mais ', ', but ') +
      summer +
      (Math.abs(bought) > Math.abs(allowance)
        ? L('. Ici, les achats l’emportent.', '. Here the purchases win.')
        : L('. Ici, le forfait l’emporte.', '. Here the allowance wins.'))
    )
  if (Math.abs(allowance) < 0.25 * Math.abs(bought)) return main + '.'
  const [first, second] = Math.abs(allowance) > Math.abs(bought) ? [summer, main] : [main, summer]
  return first + L(', et ', ', and ') + second + '.'
}

/** The way from a change of `key` to one figure, or nothing where the figure stays. */
export function wayTo(key: Setting, a: Run, b: Run, fig: Figure): Way | undefined {
  const [before, after] = [a, b].map(run => figuresOf(run.report).values[fig])
  if (before === undefined || after === undefined || !visible(fig, after - before)) return
  const { then, steps } =
    fig === 'bbio'
      ? toBbio(key, a as NeedRun, b as NeedRun)
      : fig === 'dh'
        ? toDh(key, a as HeatRun, b as HeatRun)
        : toCep(key, a as EnergyRun, b as EnergyRun)
  return {
    change: changeWords(key, a.inputs, b.inputs),
    then,
    steps: [...steps.filter(moves), step(names()[fig].short, before, after, '', digits[fig])]
  }
}
