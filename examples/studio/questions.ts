// The questions under the picture: « Et si… ? ». One change to the house on screen, a guess, then the reason.
// An explanation is written from the two years. When they do not show what it says, `explain` gives the figures and no cause.
import { L, n } from './i18n.ts'
import { declare, defaults, largestBay } from './model.ts'
import { figuresOf, names, digits, visible } from './figures.ts'
import { changesBetween, relevant, steps } from './changes.ts'
import { closedBehind } from './glazing.ts'
import { tally } from './budget.ts'
import { annual, type Panels } from './energy.ts'
import type {
  AnyFigure,
  Computed,
  EnergyRun,
  Figure,
  HeatRun,
  Inputs,
  Judged,
  NeedRun,
  Pair,
  Patch,
  Run,
  Series,
  Setting,
  System,
  Tab,
  View
} from './types.ts'
import type { Path } from './budget.ts'
import type { SteppedSetting } from './changes.ts'
import type { House } from '../../dist/index.js'

/** Where the explanation can be seen: the words of the button, and the view. `jump` is one of the peaks of the year. */
type Look = [words: string, view: Partial<View> & { jump?: 'first' | 'last' }]
/**
 * A year as a question reads it. It is only asked where its own `metric` was calculated, and one that compares
 * equipment is asked on a house that has some, so it finds the figures that it looks at.
 */
type FullRun = NeedRun & HeatRun & EnergyRun
export interface Question {
  id: string
  /** The picture it belongs to, and the figure it asks about. */
  fig: Figure
  metric: Judged
  /** The setting it moves. */
  key: Setting
  /** It starts from electric panels, so a house with other equipment is asked about as if it had these. */
  kit?: boolean
  /** This house has it already, so there is nothing to ask. */
  owned?: (inputs: Inputs) => boolean
  /** Only some houses allow it, so it comes before the others. */
  first?: boolean
  /** What changes in this house, or nothing when the question has no sense there. */
  change: (inputs: Inputs) => Patch | undefined
  title: string | ((inputs: Inputs) => string)
  ask: (from: Inputs, to: Inputs) => string
  keep: (to: Inputs) => string
  /** Whether the two years show the cause that `why` gives. */
  holds: (a: FullRun, b: FullRun) => unknown
  why: (a: FullRun, b: FullRun) => string
  look: Look
}

/** The house of the questions about equipment for a visitor whose own cannot take any: a shell or a declaration. */
export const electric: Readonly<Inputs> = Object.freeze({
  ...defaults,
  system: 'electric',
  wall: 0.23,
  roof: 0.16,
  glass: 1.35,
  bay: 6,
  shutters: false,
  protectedU: 1.12,
  side: 40
})

const winter = [0, 1, 2, 3, 9, 10, 11]
const needs = (run: NeedRun) => run.report.bbio.detail.components
const lost = (run: NeedRun, id: Path, months = winter) =>
  Math.abs(tally(run.report.heatBudget, months).find(path => path.id === id)!.value)
const value = (run: Run, key: AnyFigure) => (run.report[key] as Computed<AnyFigure>).value
/** Largest value of a yearly curve. */
const peak = (series: Series) => series.reduce((most, x) => Math.max(most, x), -Infinity)
const share = (a: number, b: number) => n((100 * Math.abs(b - a)) / a, 0) + L(' %', '%')
const from = (a: number, b: number, d = 0) => L(`de ${n(a, d)} à ${n(b, d)}`, `from ${n(a, d)} to ${n(b, d)}`)

/** What every figure did, with no cause given. */
export function moved(a: Run, b: Run) {
  const before = figuresOf(a.report).values,
    after = figuresOf(b.report).values,
    meta = names()
  const parts = (['bbio', 'dh', 'cep', 'cepNr'] as const)
    .filter(key => before[key] !== undefined && after[key] !== undefined)
    .map(key =>
      visible(key, after[key]! - before[key]!)
        ? L(
            `le ${meta[key].short} passe ${from(before[key]!, after[key]!, digits[key])}`,
            `${meta[key].short} goes ${from(before[key]!, after[key]!, digits[key])}`
          )
        : L(
            `le ${meta[key].short} reste à ${n(after[key], digits[key])}`,
            `${meta[key].short} stays at ${n(after[key], digits[key])}`
          )
    )
  const text = parts.join(', ')
  return text[0].toUpperCase() + text.slice(1) + '.'
}
const same = (a: Run, b: Run, key: AnyFigure) => !visible(key, value(b, key) - value(a, key))

const wins = (a: NeedRun, b: NeedRun) =>
  2 * (needs(b).heatingNeeds + needs(b).coolingNeeds) > 2 * (needs(a).heatingNeeds + needs(a).coolingNeeds)
    ? ['**Dans cette maison, le froid en plus l’emporte.**', '**In this house the extra cooling wins.**']
    : ['**Dans cette maison, le chauffage en moins l’emporte.**', '**In this house the saved heating wins.**']
const same1 = (a: number, b: number) => n(a, 1) === n(b, 1)
const hours = (run: HeatRun) => run.curves.summer.excess.filter(x => x > 0).length

/** The next better step of a setting whose lower values are better, or nothing when the house is there. */
const better = (key: SteppedSetting, inputs: Inputs) => {
  const all = steps()
  return all[key]
    .map(([value]) => value)
    .sort((a, b) => b - a)
    .find(value => value < inputs[key] - 1e-9)
}
const next = (key: SteppedSetting) => (inputs: Inputs) => {
  const value = better(key, inputs)
  return value === undefined ? undefined : { [key]: value }
}
const tilted = (inputs: Inputs) => inputs.open <= 20 && (inputs.side <= 20 || !relevant('side', inputs))
const windows = (share: number, inputs: Inputs) =>
  relevant('side', inputs) ? { open: share, side: share } : { open: share }
const swap = (system: System) => () => ({ system })
const installed =
  (...systems: System[]) =>
  (inputs: Inputs) =>
    relevant('system', inputs) && systems.includes(inputs.system)
/** A declaration of the visitor's own can have panels too. */
function hasPanels(inputs: Inputs) {
  if (inputs.example !== 'custom') return installed('electric-pv', 'floor-pv')(inputs)
  try {
    return Boolean((declare(inputs) as Partial<House>).photovoltaic)
  } catch {
    return false
  }
}
const winterLosses = (): Look => [
  L('Voir les pertes de l’hiver', 'See the winter losses'),
  { near: 0, period: 'winter' }
]

export const questions = (): Question[] => [
  {
    id: 'glazing',
    fig: 'bbio',
    metric: 'bbio',
    key: 'bay',
    change: inputs => {
      const bay = largestBay(inputs.example)
      return inputs.bay <= bay - 2.5 ? { bay } : undefined
    },
    title: L('la baie au sud était plus grande ?', 'the south window were larger?'),
    ask: (a, b) =>
      L(
        `La grande baie passe de ${n(a.bay, 1)} à ${n(b.bay, 1)} m². Elle laisse entrer plus de soleil, l’hiver comme l’été.`,
        `The large window goes from ${n(a.bay, 1)} to ${n(b.bay, 1)} m². It lets in more sun, in winter and in summer.`
      ),
    keep: b => L(`Garder la baie de ${n(b.bay, 1)} m²`, `Keep the ${n(b.bay, 1)} m² window`),
    holds: (a, b) => needs(b).heatingNeeds < needs(a).heatingNeeds && needs(b).coolingNeeds > needs(a).coolingNeeds,
    why: (a, b) =>
      L(
        `Le soleil d’hiver remplace du chauffage : ${n(needs(b).heatingNeeds, 1)} kWh/m² au lieu de ${n(needs(a).heatingNeeds, 1)}. La même vitre chauffe aussi la maison l’été : le froid nécessaire passe ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}. Les deux comptent double. ${wins(a, b)[0]}`,
        `Winter sun replaces some heating: ${n(needs(b).heatingNeeds, 1)} kWh/m² instead of ${n(needs(a).heatingNeeds, 1)}. The same glass also heats the house in summer: the cooling needed goes ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}. Both count double. ${wins(a, b)[1]}`
      ),
    look: [L('Voir l’été seul', 'See summer alone'), { near: 0, period: 'summer' }]
  },

  {
    id: 'wall',
    fig: 'bbio',
    metric: 'bbio',
    key: 'wall',
    change: next('wall'),
    title: L('les murs étaient mieux isolés ?', 'the walls were better insulated?'),
    ask: (a, b) =>
      L(
        `Les murs passent de U = ${n(a.wall, 2)} à ${n(b.wall, 2)} W/(m²·K) : ${share(a.wall, b.wall)} de chaleur en moins à travers eux.`,
        `The walls go from U = ${n(a.wall, 2)} to ${n(b.wall, 2)} W/(m²·K): ${share(a.wall, b.wall)} less heat through them.`
      ),
    keep: () => L('Garder ces murs', 'Keep these walls'),
    holds: (a, b) => {
      const w = 1 - lost(b, 'walls') / lost(a, 'walls'),
        h = 1 - needs(b).heatingNeeds / needs(a).heatingNeeds
      return w > h && h > 0
    },
    why: (a, b) =>
      L(
        `En saison de chauffe, les murs perdent ${share(lost(a, 'walls'), lost(b, 'walls'))} de chaleur en moins, mais le chauffage nécessaire ne baisse que de ${share(needs(a).heatingNeeds, needs(b).heatingNeeds)}. Les murs ne sont qu’une des pertes : l’air, les fenêtres, le toit et le sol n’ont pas changé.`,
        `In the heating season the walls lose ${share(lost(a, 'walls'), lost(b, 'walls'))} less heat, yet the heating needed falls by only ${share(needs(a).heatingNeeds, needs(b).heatingNeeds)}. Walls are only one of the losses: air, windows, roof and floor have not changed.`
      ),
    look: winterLosses()
  },

  {
    id: 'triple',
    fig: 'bbio',
    metric: 'bbio',
    key: 'glass',
    change: inputs => (inputs.glass > 0.95 ? { glass: 0.9, protectedU: closedBehind(inputs, 0.9) } : undefined),
    title: L('on passait au triple vitrage ?', 'you chose triple glazing?'),
    ask: (a, b) =>
      L(
        `Les fenêtres passent de Uw = ${n(a.glass, 2)} à ${n(b.glass, 2)} W/(m²·K).`,
        `The windows go from Uw = ${n(a.glass, 2)} to ${n(b.glass, 2)} W/(m²·K).`
      ),
    keep: () => L('Garder le triple vitrage', 'Keep triple glazing'),
    holds: (a, b) => lost(b, 'windows') < lost(a, 'windows') && needs(b).heatingNeeds < needs(a).heatingNeeds,
    why: (a, b) =>
      L(
        `Les fenêtres perdent moins de chaleur : le chauffage nécessaire passe ${from(needs(a).heatingNeeds, needs(b).heatingNeeds, 1)} kWh/m². ${same1(needs(a).coolingNeeds, needs(b).coolingNeeds) ? `Le froid nécessaire reste à ${n(needs(b).coolingNeeds, 1)}` : `Le froid nécessaire passe ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}`}.`,
        `The windows lose less heat: the heating needed goes ${from(needs(a).heatingNeeds, needs(b).heatingNeeds, 1)} kWh/m². ${same1(needs(a).coolingNeeds, needs(b).coolingNeeds) ? `The cooling needed stays at ${n(needs(b).coolingNeeds, 1)}` : `The cooling needed goes ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}`}.`
      ),
    look: winterLosses()
  },

  {
    id: 'airtight',
    fig: 'bbio',
    metric: 'bbio',
    key: 'q4',
    change: next('q4'),
    title: L('l’air fuyait moins ?', 'less air leaked?'),
    ask: (a, b) =>
      L(
        `Les fuites d’air passent de ${n(a.q4, 2)} à ${n(b.q4, 2)} m³/(h·m²).`,
        `Air leaks go from ${n(a.q4, 2)} to ${n(b.q4, 2)} m³/(h·m²).`
      ),
    keep: () => L('Garder cette étanchéité', 'Keep this airtightness'),
    holds: (a, b) => lost(b, 'air') < lost(a, 'air') && needs(b).heatingNeeds < needs(a).heatingNeeds,
    why: (a, b) =>
      L(
        `L’air froid qui entre par les fuites doit être chauffé. Les pertes par l’air passent ${from(lost(a, 'air'), lost(b, 'air'))} kWh en saison de chauffe, et le chauffage nécessaire ${from(needs(a).heatingNeeds, needs(b).heatingNeeds, 1)} kWh/m². Le froid nécessaire l’été passe ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}.`,
        `Cold air coming in through leaks has to be heated. Losses with the air go ${from(lost(a, 'air'), lost(b, 'air'))} kWh in the heating season, and the heating needed ${from(needs(a).heatingNeeds, needs(b).heatingNeeds, 1)} kWh/m². The cooling needed in summer goes ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}.`
      ),
    look: winterLosses()
  },

  {
    id: 'orientation',
    fig: 'bbio',
    metric: 'bbio',
    key: 'turn',
    first: true,
    change: inputs => (inputs.turn === 0 ? { turn: 90 } : undefined),
    title: L('la maison tournait d’un quart de tour ?', 'the house made a quarter turn?'),
    ask: () =>
      L(
        'Mêmes murs, mêmes fenêtres : la baie du séjour ne regarde plus le sud.',
        'Same walls, same windows: the living-room window no longer faces south.'
      ),
    keep: () => L('Garder cette orientation', 'Keep this orientation'),
    holds: (a, b) => lost(b, 'sun') < lost(a, 'sun') && needs(b).heatingNeeds > needs(a).heatingNeeds,
    why: (a, b) =>
      L(
        `En saison de chauffe, les fenêtres reçoivent moins de soleil : ${n(lost(b, 'sun'), 0)} kWh au lieu de ${n(lost(a, 'sun'), 0)}. Le chauffage nécessaire passe ${from(needs(a).heatingNeeds, needs(b).heatingNeeds, 1)} kWh/m², le froid nécessaire ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}.`,
        `In the heating season the windows get less sun: ${n(lost(b, 'sun'), 0)} kWh instead of ${n(lost(a, 'sun'), 0)}. The heating needed goes ${from(needs(a).heatingNeeds, needs(b).heatingNeeds, 1)} kWh/m², the cooling needed ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}.`
      ),
    look: [L('Voir le soleil de l’hiver', 'See the winter sun'), { near: 0, period: 'winter' }]
  },

  {
    id: 'recovery',
    fig: 'bbio',
    metric: 'bbio',
    key: 'system',
    kit: true,
    change: swap('double-flow'),
    owned: installed('double-flow'),
    title: L('la ventilation récupérait la chaleur ?', 'ventilation recovered heat?'),
    ask: () =>
      L(
        'Une ventilation double flux réchauffe l’air neuf avec l’air qui sort.',
        'Heat-recovery ventilation warms the fresh air with the air going out.'
      ),
    keep: () => L('Garder le double flux', 'Keep heat recovery'),
    holds: (a, b) => same(a, b, 'bbio') && annual(b).used.heating < annual(a).used.heating,
    why: (a, b) =>
      L(
        `Le Bbio ne bouge pas : il juge le bâti avec une ventilation conventionnelle, la même pour toutes les maisons. Le double flux apparaît dans l’énergie achetée : le chauffage passe ${from(annual(a).used.heating / 1000, annual(b).used.heating / 1000)} kWh, les ventilateurs ${from(annual(a).used.fans / 1000, annual(b).used.fans / 1000)}. Le Cep passe ${from(value(a, 'cep'), value(b, 'cep'), 1)}.`,
        `Bbio does not move: it judges the fabric with conventional ventilation, the same for every house. Heat recovery shows in the energy bought: heating goes ${from(annual(a).used.heating / 1000, annual(b).used.heating / 1000)} kWh, the fans ${from(annual(a).used.fans / 1000, annual(b).used.fans / 1000)}. Cep goes ${from(value(a, 'cep'), value(b, 'cep'), 1)}.`
      ),
    look: [L('Voir où le gain apparaît', 'See where the gain shows'), { fig: 'cep', near: 0 }]
  },

  {
    id: 'inertia',
    fig: 'dh',
    metric: 'dh',
    key: 'inertia',
    change: inputs => (inputs.inertia < 5 ? { inertia: 5 } : undefined),
    title: L('elle était construite en béton ?', 'it were built of concrete?'),
    ask: () =>
      L(
        'Dalle, murs et refends en béton : la construction devient très lourde. Même canicule, mêmes fenêtres.',
        'Concrete slab, walls and partitions: the construction becomes very heavy. Same heatwave, same windows.'
      ),
    keep: () => L('Garder le béton', 'Keep the concrete'),
    holds: (a, b) =>
      peak(b.curves.summer.felt) < peak(a.curves.summer.felt) && value(b, 'dh') < value(a, 'dh') && value(b, 'dh') > 0,
    why: (a, b) =>
      L(
        `La masse absorbe une partie de la chaleur de l’après-midi et la rend quand la maison se rafraîchit. La température ressentie la plus haute passe ${from(peak(a.curves.summer.felt), peak(b.curves.summer.felt), 1)} °C. L’inconfort baisse, il ne disparaît pas : une canicule longue finit par réchauffer aussi le béton.`,
        `The mass absorbs part of the afternoon heat and gives it back when the house cools down. The highest felt temperature goes ${from(peak(a.curves.summer.felt), peak(b.curves.summer.felt), 1)} °C. Discomfort falls, it does not vanish: a long heatwave ends up warming the concrete too.`
      ),
    look: [L('Comparer les trois jours les plus chauds', 'Compare the three hottest days'), { near: 1, jump: 'first' }]
  },

  {
    id: 'shutters',
    fig: 'dh',
    metric: 'dh',
    key: 'shutters',
    change: inputs => ({ shutters: !inputs.shutters }),
    title: inputs =>
      inputs.shutters
        ? L('elle n’avait pas de volets ?', 'it had no shutters?')
        : L('elle recevait des volets ?', 'it were given shutters?'),
    ask: a =>
      a.shutters
        ? L(
            'Les volets roulants disparaissent de toutes les fenêtres. Rien d’autre ne change.',
            'The roller shutters go from every window. Nothing else changes.'
          )
        : L(
            'Toutes les fenêtres reçoivent des volets roulants. Rien d’autre ne change.',
            'Every window gets a roller shutter. Nothing else changes.'
          ),
    keep: b =>
      b.shutters ? L('Garder les volets', 'Keep the shutters') : L('Rester sans volets', 'Stay without shutters'),
    holds: (a, b) => {
      const [shut, bare] = a.inputs.shutters ? [a, b] : [b, a]
      return (
        value(shut, 'dh') < value(bare, 'dh') &&
        lost(shut, 'sun') < lost(bare, 'sun') &&
        annual(shut).used.heating > annual(bare).used.heating
      )
    },
    why: (a, b) => {
      const [shut, bare] = a.inputs.shutters ? [a, b] : [b, a],
        dh = from(value(a, 'dh'), value(b, 'dh')),
        sun = [shut, bare].map(run => n(lost(run, 'sun'), 0)),
        bought = [shut, bare].map(run => n(annual(run).used.heating / 1000, 0))
      return (
        (b.inputs.shutters
          ? L(
              `Les volets arrêtent le soleil d’été : le DH passe ${dh} °C·h.`,
              `Shutters stop the summer sun: DH goes ${dh} °C·h.`
            )
          : L(
              `Plus rien n’arrête le soleil d’été devant les vitres : le DH passe ${dh} °C·h.`,
              `Nothing stops the summer sun in front of the glass any more: DH goes ${dh} °C·h.`
            )) +
        L(
          ` L’hiver, les volets ont un prix. Ils laissent entrer moins de soleil, ${sun[0]} kWh au lieu de ${sun[1]} en saison de chauffe, et il faut acheter ${bought[0]} kWh par an pour chauffer au lieu de ${bought[1]}.`,
          ` In winter shutters have a price. They let in less sun, ${sun[0]} kWh instead of ${sun[1]} in the heating season, and heating takes ${bought[0]} kWh bought a year instead of ${bought[1]}.`
        )
      )
    },
    look: [L('Comparer les trois jours les plus chauds', 'Compare the three hottest days'), { near: 1, jump: 'first' }]
  },

  {
    id: 'opening',
    fig: 'dh',
    metric: 'dh',
    key: 'open',
    change: inputs => windows(tilted(inputs) ? 80 : 20, inputs),
    title: inputs =>
      tilted(inputs)
        ? L('les fenêtres s’ouvraient en grand ?', 'the windows opened wide?')
        : L('les fenêtres s’ouvraient à peine ?', 'the windows hardly opened?'),
    ask: (a, b) =>
      L(
        `Les fenêtres peuvent s’ouvrir sur ${n(b.open, 0)} % de leur surface, au lieu de ${n(a.open, 0)} % pour la plus grande.`,
        `The windows can open over ${n(b.open, 0)}% of their area, instead of ${n(a.open, 0)}% for the largest.`
      ),
    keep: () => L('Garder ces fenêtres', 'Keep these windows'),
    holds: (a, b) => {
      const wider = peak(b.curves.summer.opening) - peak(a.curves.summer.opening),
        hotter = value(b, 'dh') - value(a, 'dh')
      return wider * hotter < 0
    },
    why: (a, b) => {
      const less = peak(b.curves.summer.opening) < peak(a.curves.summer.opening),
        ways = [from(value(a, 'dh'), value(b, 'dh')), from(peak(a.curves.summer.felt), peak(b.curves.summer.felt), 1)]
      return L(
        `${less ? 'Avec des fenêtres à peine ouvertes, la chaleur entrée dans la journée repart mal' : 'Avec des fenêtres grandes ouvertes, l’air frais chasse la chaleur dès qu’il fait plus frais dehors'}. Le DH passe ${ways[0]} °C·h, et la température ressentie la plus haute ${ways[1]} °C.`,
        `${less ? 'With windows hardly open, the heat that came in during the day leaves poorly' : 'With windows wide open, cool air drives the heat out as soon as it is cooler outside'}. DH goes ${ways[0]} °C·h, and the highest felt temperature ${ways[1]} °C.`
      )
    },
    look: [
      L('Voir quand les fenêtres s’ouvrent', 'See when the windows open'),
      { near: 1, jump: 'first', layer: 'summer.opening' }
    ]
  },

  {
    id: 'future',
    fig: 'dh',
    metric: 'dh',
    key: 'future',
    change: inputs => (inputs.climate !== 'csv' && inputs.future === 'now' ? { future: '27c' } : undefined),
    title: L('on était en 2050 ?', 'it were 2050?'),
    ask: () =>
      L(
        'La même maison, dans la France à +2,7 °C attendue vers 2050. Le plafond reste celui d’aujourd’hui.',
        'The same house, in the France at +2.7 °C expected around 2050. The ceiling stays today’s.'
      ),
    keep: () => L('Rester en 2050', 'Stay in 2050'),
    holds: (a, b) => peak(b.curves.summer.out) > peak(a.curves.summer.out) && value(b, 'dh') > value(a, 'dh'),
    why: (a, b) =>
      L(
        `Dehors, l’heure la plus chaude passe ${from(peak(a.curves.summer.out), peak(b.curves.summer.out), 1)} °C. Dans la maison, on ressent jusqu’à ${n(peak(b.curves.summer.felt), 1)} °C au lieu de ${n(peak(a.curves.summer.felt), 1)}, et ${n(hours(b), 0)} heures sont trop chaudes au lieu de ${n(hours(a), 0)}. Les deux années viennent de sources différentes : c’est un ordre de grandeur.`,
        `Outside, the hottest hour goes ${from(peak(a.curves.summer.out), peak(b.curves.summer.out), 1)} °C. In the house it feels up to ${n(peak(b.curves.summer.felt), 1)} °C instead of ${n(peak(a.curves.summer.felt), 1)}, and ${n(hours(b), 0)} hours are too hot instead of ${n(hours(a), 0)}. The two years come from different sources: read this as an order of magnitude.`
      ),
    look: [L('Voir les trois jours les plus chauds', 'See the three hottest days'), { near: 1, jump: 'first' }]
  },

  {
    id: 'active',
    fig: 'dh',
    metric: 'dh',
    key: 'system',
    kit: true,
    change: swap('air-air'),
    owned: installed('air-air', 'floor-cooling'),
    title: L('on ajoutait une climatisation ?', 'you added air conditioning?'),
    ask: () =>
      L(
        'Un climatiseur réversible remplace les panneaux électriques, et un chauffe-eau thermodynamique le ballon.',
        'A reversible air conditioner replaces the electric panels, and a heat pump water heater the tank.'
      ),
    keep: () => L('Garder la climatisation', 'Keep the air conditioning'),
    holds: (a, b) =>
      value(b, 'dh') > 0.9 * value(a, 'dh') && annual(b).used.cooling > 0 && annual(a).used.cooling === 0,
    why: (a, b) =>
      L(
        `Le DH se calcule climatiseur éteint, pour juger la maison elle-même : ${n(value(b, 'dh'), 0)} °C·h après, ${n(value(a, 'dh'), 0)} avant. Le petit écart vient des pertes du ballon, qui a changé. Le froid du climatiseur, lui, est payé dans le Cep : ${n(annual(b).used.cooling / 1000, 0)} kWh achetés par an.`,
        `DH is calculated with the air conditioner off, to judge the house itself: ${n(value(b, 'dh'), 0)} °C·h after, ${n(value(a, 'dh'), 0)} before. The small difference comes from the losses of the tank, which changed. The cooling of the unit is paid for in Cep: ${n(annual(b).used.cooling / 1000, 0)} kWh bought a year.`
      ),
    look: [L('Voir le froid acheté', 'See the cooling bought'), { fig: 'cep', near: 0 }]
  },

  {
    id: 'pump',
    fig: 'cep',
    metric: 'cep',
    key: 'system',
    change: inputs => (inputs.system === 'typical' ? { system: 'electric' } : undefined),
    title: L('elle n’avait pas de pompe à chaleur ?', 'it had no heat pump?'),
    ask: a =>
      L(
        `Des panneaux et un ballon électriques remplacent la pompe à chaleur, avec une ventilation à débit fixe. ${a.shutters ? 'Murs, fenêtres et volets' : 'Murs et fenêtres'} ne changent pas.`,
        `Electric panels and an electric tank replace the heat pump, with fixed-rate ventilation. ${a.shutters ? 'Walls, windows and shutters' : 'Walls and windows'} stay the same.`
      ),
    keep: () => L('Garder les panneaux électriques', 'Keep the electric panels'),
    holds: (a, b) =>
      same(a, b, 'bbio') && annual(a).air > 0 && annual(b).air < 1 && value(b, 'finalEnergy') > value(a, 'finalEnergy'),
    why: (a, b) =>
      L(
        `Le bâti n’a pas changé : le Bbio reste à ${n(value(b, 'bbio'), 1)}. Mais plus rien n’est pris à l’air : chaque kWh de chaleur doit être acheté. Les achats passent ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh par an.`,
        `The fabric has not changed: Bbio stays at ${n(value(b, 'bbio'), 1)}. But nothing is taken from the air any more: every kWh of heat has to be bought. Purchases go ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh a year.`
      ),
    look: [L('Comparer trois jours d’hiver', 'Compare three winter days'), { near: 1, jump: 'first' }]
  },

  {
    id: 'pv',
    fig: 'cep',
    metric: 'cep',
    key: 'system',
    kit: true,
    change: swap('electric-pv'),
    owned: hasPanels,
    title: L('on posait des panneaux solaires ?', 'you fitted solar panels?'),
    ask: () =>
      L(
        '3,2 kWc de panneaux photovoltaïques sont posés sur la maison électrique.',
        '3.2 kWp of photovoltaic panels are fitted to the electric house.'
      ),
    keep: () => L('Garder les panneaux', 'Keep the panels'),
    holds: (a, b) => {
      const { pv } = annual(b)
      return pv && pv.exported > 0 && pv.counted! < pv.produced && value(b, 'cep') < value(a, 'cep')
    },
    why: (a, b) => {
      const { pv } = annual(b) as { pv: Required<Panels> },
        k = (wh: number) => n(wh / 1000, 0)
      return L(
        `Les panneaux produisent ${k(pv.produced)} kWh par an, mais seuls ${k(pv.counted)} servent au moment même aux usages comptés dans le Cep. ${k(pv.others)} vont aux autres appareils et ${k(pv.exported)} partent au réseau : **un surplus de midi n’efface pas un achat du soir.**`,
        `The panels produce ${k(pv.produced)} kWh a year, but only ${k(pv.counted)} serve the uses counted in Cep at that very moment. ${k(pv.others)} go to other appliances and ${k(pv.exported)} to the grid: **a midday surplus does not cancel an evening purchase.**`
      )
    },
    look: [L('Voir un jour d’été', 'See a summer day'), { near: 1, jump: 'last' }]
  },

  {
    id: 'wood',
    fig: 'cep',
    metric: 'cepNr',
    key: 'system',
    kit: true,
    change: swap('pellet'),
    owned: installed('pellet'),
    title: L('un poêle à granulés chauffait ?', 'a pellet stove did the heating?'),
    ask: () =>
      L(
        'Un poêle à granulés prend le relais des panneaux électriques. Le Cep,nr ne compte que l’énergie non renouvelable.',
        'A pellet stove takes over from the electric panels. Cep,nr only counts non-renewable energy.'
      ),
    keep: () => L('Garder le poêle', 'Keep the stove'),
    holds: (a, b) =>
      value(b, 'cepNr') < value(b, 'cep') &&
      value(b, 'finalEnergy') > value(a, 'finalEnergy') &&
      value(b, 'cepNr') < value(a, 'cepNr'),
    why: (a, b) =>
      L(
        `Un kWh de bois compte pour 1 dans le Cep et pour 0 dans le Cep,nr, un kWh d’électricité pour 2,3 dans les deux. Les deux chiffres se séparent : ${n(value(b, 'cep'), 1)} et ${n(value(b, 'cepNr'), 1)}. L’énergie achetée augmente pourtant, ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh.`,
        `A kWh of wood counts as 1 in Cep and 0 in Cep,nr, a kWh of electricity as 2.3 in both. The two figures part ways: ${n(value(b, 'cep'), 1)} and ${n(value(b, 'cepNr'), 1)}. Yet the energy bought rises, ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh.`
      ),
    look: [L('Voir ce que le poêle brûle', 'See what the stove burns'), { near: 0 }]
  }
]
export const question = (id: string) => questions().find(item => item.id === id)
/** The house of a question about equipment, for a visitor with the house `own`: theirs with panels, or another one. */
export const guestName = (own: Inputs) =>
  relevant('system', own)
    ? L('votre maison en tout électrique', 'your all-electric house')
    : L('la maison tout électrique', 'the all-electric house')
export const titleOf = (item: Question, inputs: Inputs) =>
  typeof item.title === 'function' ? item.title(inputs) : item.title

/** The two houses of a question: { from, to, guest }. `guest` says that they are not the house on screen. */
export function pairOf(item: Question, inputs: Inputs): Pair | undefined {
  const equippable = relevant('system', inputs),
    guest = Boolean(item.kit) && !(equippable && inputs.system === 'electric')
  if (!guest && !relevant(item.key, inputs)) return
  const base: Inputs = !guest ? inputs : equippable ? { ...inputs, system: 'electric' } : electric,
    patch = item.change(base)
  return patch && { from: base, to: { ...base, ...patch }, guest }
}
/** The questions that make sense for this house, those that only it allows first. Weather files have no other house. */
export const offered = (inputs: Inputs) =>
  questions()
    .filter(item => {
      const pair = pairOf(item, inputs)
      return pair && !item.owned?.(inputs) && !(pair.guest && inputs.climate === 'csv')
    })
    .sort((a, b) => (Boolean(b.first) as unknown as number) - (Boolean(a.first) as unknown as number))

export const explain = (item: Question, a: Run, b: Run) =>
  item.holds(a as FullRun, b as FullRun) ? item.why(a as FullRun, b as FullRun) : moved(a, b)
/** -1, 0 or 1: whether a figure fell, hardly moved or rose. Hardly means at most 2 % of where it started. */
export const direction = (a: number, b: number) => (Math.abs(b - a) <= 0.02 * Math.abs(a) ? 0 : Math.sign(b - a))
/** The question that explains the one change between two houses on this figure, if the two years show its cause. */
export function reasonFor(a: Run, b: Run, fig: Tab) {
  const list = changesBetween(a.inputs, b.inputs),
    keys = new Set(list.map(({ key }) => (key === 'side' ? 'open' : key)))
  if (keys.size !== 1) return
  return questions().find(
    item =>
      item.fig === fig &&
      item.key === [...keys][0] &&
      a.report[item.metric]?.status === 'computed' &&
      b.report[item.metric]?.status === 'computed' &&
      (item.key !== 'system' ||
        (pairOf(item, a.inputs)?.guest === false && pairOf(item, a.inputs)!.to.system === b.inputs.system)) &&
      direction(value(a, item.metric), value(b, item.metric)) !== 0 &&
      item.holds(a as FullRun, b as FullRun)
  )
}
