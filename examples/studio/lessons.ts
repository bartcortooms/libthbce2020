// What a change teaches: the known cause of a figure that moved, or that stayed, with the numbers of these two houses.
// A lesson is only given when the two years show what it says. Otherwise causes.ts gives what was measured.
import { L, n, signed } from './i18n.ts'
import { figuresOf, visible } from './figures.ts'
import { tally } from './budget.ts'
import { annual, type Panels } from './energy.ts'
import type { AnyFigure, Computed, EnergyRun, Figure, HeatRun, NeedRun, Run, Series, Setting, View } from './types.ts'
import type { Path } from './budget.ts'

/** Where a cause can be seen: the words of the button, and the view. `jump` is one of the peaks of the year. */
export type Look = [words: string, view: Partial<View> & { jump?: 'first' | 'last' }]
/** A year with everything a cause may read. A house with equipment has it; an envelope is asked about its Bbio only. */
export type FullRun = NeedRun & HeatRun & EnergyRun
export interface Lesson {
  id: string
  /** The setting it explains, and the figure it is about. */
  key: Setting
  fig: Figure
  /** Whether the two years show the cause that `why` gives. */
  holds: (a: FullRun, b: FullRun) => unknown
  why: (a: FullRun, b: FullRun) => string
  look?: Look
}

const winter = [0, 1, 2, 3, 9, 10, 11]
export const needs = (run: NeedRun) => run.report.bbio.detail.components
/** What goes through the paths in the heating season, in kWh. */
export const through = (run: NeedRun, ...ids: Path[]) =>
  tally(run.report.heatBudget, winter)
    .filter(path => ids.includes(path.id))
    .reduce((sum, path) => sum + Math.abs(path.value), 0)
const value = (run: Run, key: AnyFigure) => (run.report[key] as Computed<AnyFigure>).value
/** Largest value of a yearly curve. */
export const peak = (series: Series) => series.reduce((most, x) => Math.max(most, x), -Infinity)
export const hoursTooHot = (run: HeatRun) => run.curves.summer.excess.reduce((count, x) => count + (x > 0 ? 1 : 0), 0)
const share = (a: number, b: number) => n((100 * Math.abs(b - a)) / a, 0) + L(' %', '%')
const from = (a: number, b: number, d = 0) => L(`de ${n(a, d)} à ${n(b, d)}`, `from ${n(a, d)} to ${n(b, d)}`)
const kwh = (wh: number) => n(wh / 1000, 0)
const same = (a: Run, b: Run, key: AnyFigure) => !visible(key, value(b, key) - value(a, key))
const heat = (a: NeedRun, b: NeedRun) => from(needs(a).heatingNeeds, needs(b).heatingNeeds, 1)
const cold = (a: NeedRun, b: NeedRun) => from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)
/** Which way the needs went: 1 is more. */
const warmer = (a: NeedRun, b: NeedRun) => Math.sign(needs(b).heatingNeeds - needs(a).heatingNeeds)
const cooler = (a: NeedRun, b: NeedRun) => Math.sign(needs(b).coolingNeeds - needs(a).coolingNeeds)
/** Where heating and cooling nearly cancel, light can turn Bbio the other way or keep it still. Then neither of them wins. */
const nearlyEven = (a: NeedRun, b: NeedRun) => {
  const [before, after] = [needs(a), needs(b)],
    both = 2 * (after.heatingNeeds - before.heatingNeeds + after.coolingNeeds - before.coolingNeeds),
    light = 5 * (after.lightingNeeds - before.lightingNeeds),
    [was, is] = [value(a, 'bbio'), value(b, 'bbio')]
  if (visible('bbio', is - was) * both > 0) return
  return L(
    `**Dans cette maison, ils se compensent presque** : ${signed(both, 1)} point ensemble, et ${signed(light, 1)} pour l’éclairage. Le Bbio ${same(a, b, 'bbio') ? 'ne bouge presque pas' : 'passe ' + from(was, is, 1)}.`,
    `**In this house they nearly cancel**: ${signed(both, 1)} points together, and ${signed(light, 1)} for lighting. Bbio ${same(a, b, 'bbio') ? 'hardly moves' : 'goes ' + from(was, is, 1)}.`
  )
}

/** Cep in two parts: what is bought, and the allowance that a house without air conditioning gets for a hot summer. */
export const cepParts = ({ report }: EnergyRun) => {
  const { coolingForfait, byCarrier } = report.cep.detail,
    allowance =
      (coolingForfait && 'finalKwhPerM2' in coolingForfait ? coolingForfait.finalKwhPerM2 : 0) *
      byCarrier.electricity.factor
  return { allowance, bought: report.cep.value - allowance }
}
/** The heat that the mass of the house puts aside over a year, in kWh. It gives as much back. */
export const putAside = (run: NeedRun) => run.curves.need.store.reduce((sum, w) => sum + Math.max(0, w), 0) / 1000

const winterLosses = (): Look => [
  L('Voir les pertes de l’hiver', 'See the winter losses'),
  { near: 0, period: 'winter' }
]
const hottestDays = (): Look => [
  L('Comparer les trois jours les plus chauds', 'Compare the three hottest days'),
  { near: 1, jump: 'first' }
]
/** One part of the envelope that lets less or more heat through: the figure follows it by a smaller share. */
const part = (key: 'wall' | 'roof', path: Path, fr: [name: string, others: string], en: [string, string]): Lesson => ({
  id: key,
  key,
  fig: 'bbio',
  holds: (a, b) => {
    const lost = through(b, path) / through(a, path) - 1,
      heated = needs(b).heatingNeeds / needs(a).heatingNeeds - 1
    return lost * heated > 0 && Math.abs(lost) > Math.abs(heated)
  },
  why: (a, b) => {
    const less = through(b, path) < through(a, path),
      [lost, heated] = [share(through(a, path), through(b, path)), share(needs(a).heatingNeeds, needs(b).heatingNeeds)]
    return L(
      `En saison de chauffe, ${fr[0]} ${lost} de chaleur en ${less ? 'moins' : 'plus'}, mais le chauffage nécessaire ne ${less ? 'baisse' : 'monte'} que de ${heated}. Les autres pertes restent : ${fr[1]}.`,
      `In the heating season ${en[0]} ${lost} ${less ? 'less' : 'more'} heat, yet the heating needed ${less ? 'falls' : 'rises'} by only ${heated}. The other losses remain: ${en[1]}.`
    )
  },
  look: winterLosses()
})

export const lessons = (): Lesson[] => [
  {
    id: 'glazing',
    key: 'bay',
    fig: 'bbio',
    // Heating and cooling pull against each other: one of them wins.
    holds: (a, b) => warmer(a, b) * cooler(a, b) < 0,
    why: (a, b) => {
      const larger = needs(b).coolingNeeds > needs(a).coolingNeeds,
        rises = needs(b).heatingNeeds + needs(b).coolingNeeds > needs(a).heatingNeeds + needs(a).coolingNeeds
      return (
        (larger
          ? L(
              `Le soleil d’hiver remplace du chauffage : ${n(needs(b).heatingNeeds, 1)} kWh/m² au lieu de ${n(needs(a).heatingNeeds, 1)}. La même vitre chauffe aussi la maison l’été : le froid nécessaire passe ${cold(a, b)}.`,
              `Winter sun replaces some heating: ${n(needs(b).heatingNeeds, 1)} kWh/m² instead of ${n(needs(a).heatingNeeds, 1)}. The same glass also heats the house in summer: the cooling needed goes ${cold(a, b)}.`
            )
          : L(
              `Il entre moins de soleil d’hiver, et il faut chauffer davantage : ${n(needs(b).heatingNeeds, 1)} kWh/m² au lieu de ${n(needs(a).heatingNeeds, 1)}. L’été, la maison chauffe moins : le froid nécessaire passe ${cold(a, b)}.`,
              `Less winter sun comes in, so more heating is needed: ${n(needs(b).heatingNeeds, 1)} kWh/m² instead of ${n(needs(a).heatingNeeds, 1)}. In summer the house heats up less: the cooling needed goes ${cold(a, b)}.`
            )) +
        L(' Les deux comptent double. ', ' Both count double. ') +
        (nearlyEven(a, b) ??
          (larger
            ? rises
              ? L('**Dans cette maison, le froid en plus l’emporte.**', '**In this house the extra cooling wins.**')
              : L(
                  '**Dans cette maison, le chauffage en moins l’emporte.**',
                  '**In this house the saved heating wins.**'
                )
            : rises
              ? L('**Dans cette maison, le chauffage en plus l’emporte.**', '**In this house the extra heating wins.**')
              : L('**Dans cette maison, le froid en moins l’emporte.**', '**In this house the saved cooling wins.**')))
      )
    },
    look: [L('Voir l’été seul', 'See summer alone'), { near: 0, period: 'summer' }]
  },
  {
    // Bbio counts a need for cooling that nobody buys: the two figures can go opposite ways.
    id: 'apart',
    key: 'bay',
    fig: 'cep',
    holds: (a, b) => {
      const [bbio, cep] = (['bbio', 'cep'] as const).map(key => visible(key, value(b, key) - value(a, key))),
        bought = visible('cep', cepParts(b).bought - cepParts(a).bought)
      return (
        !a.inputs.cooling &&
        !b.inputs.cooling &&
        bbio * cep < 0 &&
        bbio * cooler(a, b) > 0 &&
        bought * cep > 0 &&
        cepParts(b).allowance > 0
      )
    },
    why: (a, b) => {
      const [before, after] = [cepParts(a), cepParts(b)],
        up = value(b, 'bbio') > value(a, 'bbio'),
        bought = signed(after.bought - before.bought, 1),
        allowance = signed(after.allowance - before.allowance, 1)
      return L(
        `Le Bbio ${up ? 'monte' : 'baisse'}, ${from(value(a, 'bbio'), value(b, 'bbio'), 1)}, mais le Cep ne suit pas. Le Bbio compte double le besoin de froid, qui passe ${cold(a, b)} kWh/m². Sans climatiseur, ce froid n’est pas acheté : le Cep ne compte qu’un forfait d’été (${allowance}) à côté des achats (${bought}).`,
        `Bbio ${up ? 'rises' : 'falls'}, ${from(value(a, 'bbio'), value(b, 'bbio'), 1)}, but Cep does not follow. Bbio counts the need for cooling double, and it goes ${cold(a, b)} kWh/m². Without an air conditioner this cooling is not bought: Cep only counts a summer allowance (${allowance}) beside the purchases (${bought}).`
      )
    },
    look: [L('Voir le besoin de froid', 'See the need for cooling'), { fig: 'bbio', near: 0, period: 'summer' }]
  },
  {
    id: 'mass',
    key: 'inertia',
    fig: 'bbio',
    holds: (a, b) => {
      const heavier = b.inputs.inertia - a.inputs.inertia
      return heavier * (putAside(b) - putAside(a)) > 0 && heavier * warmer(a, b) <= 0 && heavier * cooler(a, b) < 0
    },
    why: (a, b) => {
      const heavier = b.inputs.inertia > a.inputs.inertia,
        [ofHeat, ofCold] = (['heatingNeeds', 'coolingNeeds'] as const).map(key =>
          Math.abs(needs(b)[key] - needs(a)[key])
        )
      return (
        L(
          `La masse de la maison absorbe la chaleur quand il y en a trop et la rend plus tard : ${n(putAside(b), 0)} kWh par an au lieu de ${n(putAside(a), 0)}. Le besoin de froid passe ${cold(a, b)} kWh/m², celui de chauffage ${heat(a, b)}.`,
          `The mass of the house absorbs heat when there is too much and gives it back later: ${n(putAside(b), 0)} kWh a year instead of ${n(putAside(a), 0)}. The need for cooling goes ${cold(a, b)} kWh/m², that for heating ${heat(a, b)}.`
        ) +
        (ofCold > 2 * ofHeat
          ? L(
              ` **Dans cette maison, c’est surtout le froid qui ${heavier ? 'baisse' : 'monte'}.**`,
              ` **In this house it is mostly the cooling that ${heavier ? 'falls' : 'rises'}.**`
            )
          : ofHeat > 2 * ofCold
            ? L(
                ` **Dans cette maison, c’est surtout le chauffage qui ${heavier ? 'baisse' : 'monte'}.**`,
                ` **In this house it is mostly the heating that ${heavier ? 'falls' : 'rises'}.**`
              )
            : '')
      )
    },
    look: [
      L('Voir la température de la masse', 'See the temperature of the mass'),
      { near: 0, layers: ['', 'need.mass'] }
    ]
  },
  part(
    'wall',
    'walls',
    ['les murs perdent', 'l’air, les fenêtres, le toit et le sol'],
    ['the walls lose', 'air, windows, roof and floor']
  ),
  part(
    'roof',
    'roof',
    ['le toit perd', 'l’air, les fenêtres, les murs et le sol'],
    ['the roof loses', 'air, windows, walls and floor']
  ),
  {
    id: 'triple',
    key: 'glass',
    fig: 'bbio',
    holds: (a, b) => (through(b, 'windows') - through(a, 'windows')) * warmer(a, b) > 0,
    why: (a, b) => {
      const less = warmer(a, b) < 0,
        still = n(needs(a).coolingNeeds, 1) === n(needs(b).coolingNeeds, 1)
      return L(
        `Les fenêtres perdent ${less ? 'moins' : 'plus'} de chaleur : le chauffage nécessaire passe ${heat(a, b)} kWh/m². Le froid nécessaire ${still ? 'reste à ' + n(needs(b).coolingNeeds, 1) : 'passe ' + cold(a, b)}.`,
        `The windows lose ${less ? 'less' : 'more'} heat: the heating needed goes ${heat(a, b)} kWh/m². The cooling needed ${still ? 'stays at ' + n(needs(b).coolingNeeds, 1) : 'goes ' + cold(a, b)}.`
      )
    },
    look: winterLosses()
  },
  {
    id: 'airtight',
    key: 'q4',
    fig: 'bbio',
    holds: (a, b) => (through(b, 'air') - through(a, 'air')) * warmer(a, b) > 0,
    why: (a, b) =>
      L(
        `L’air froid qui entre par les fuites doit être chauffé. Les pertes par l’air passent ${from(through(a, 'air'), through(b, 'air'))} kWh en saison de chauffe, et le chauffage nécessaire ${heat(a, b)} kWh/m².`,
        `Cold air coming in through leaks has to be heated. Losses with the air go ${from(through(a, 'air'), through(b, 'air'))} kWh in the heating season, and the heating needed ${heat(a, b)} kWh/m².`
      ),
    look: winterLosses()
  },
  {
    id: 'orientation',
    key: 'turn',
    fig: 'bbio',
    holds: (a, b) => (through(b, 'sun') - through(a, 'sun')) * warmer(a, b) < 0,
    why: (a, b) => {
      const less = through(b, 'sun') < through(a, 'sun')
      return L(
        `Mêmes murs, mêmes fenêtres, mais elles reçoivent ${less ? 'moins' : 'plus'} de soleil en saison de chauffe : ${n(through(b, 'sun'), 0)} kWh au lieu de ${n(through(a, 'sun'), 0)}. Le chauffage nécessaire passe ${heat(a, b)} kWh/m², le froid nécessaire ${cold(a, b)}.`,
        `Same walls, same windows, but they get ${less ? 'less' : 'more'} sun in the heating season: ${n(through(b, 'sun'), 0)} kWh instead of ${n(through(a, 'sun'), 0)}. The heating needed goes ${heat(a, b)} kWh/m², the cooling needed ${cold(a, b)}.`
      )
    },
    look: [L('Voir le soleil de l’hiver', 'See the winter sun'), { near: 0, period: 'winter' }]
  },
  {
    id: 'recovery',
    key: 'vent',
    fig: 'bbio',
    holds: (a, b) =>
      b.inputs.vent === 'recovery' && same(a, b, 'bbio') && annual(b).used.heating < annual(a).used.heating,
    why: (a, b) =>
      L(
        `Le Bbio ne bouge pas : il juge le bâti avec une ventilation conventionnelle, la même pour toutes les maisons. Le double flux apparaît dans l’énergie achetée : le chauffage passe ${from(annual(a).used.heating / 1000, annual(b).used.heating / 1000)} kWh, les ventilateurs et les pompes ${from(annual(a).used.fans / 1000, annual(b).used.fans / 1000)}. Le Cep passe ${from(value(a, 'cep'), value(b, 'cep'), 1)}.`,
        `Bbio does not move: it judges the fabric with conventional ventilation, the same for every house. Heat recovery shows in the energy bought: heating goes ${from(annual(a).used.heating / 1000, annual(b).used.heating / 1000)} kWh, fans and pumps ${from(annual(a).used.fans / 1000, annual(b).used.fans / 1000)}. Cep goes ${from(value(a, 'cep'), value(b, 'cep'), 1)}.`
      ),
    look: [L('Voir où l’effet apparaît', 'See where the effect shows'), { fig: 'cep', near: 0 }]
  },
  {
    id: 'recovered',
    key: 'vent',
    fig: 'cep',
    holds: (a, b) =>
      b.inputs.vent === 'recovery' &&
      annual(b).used.heating < annual(a).used.heating &&
      annual(b).used.fans > annual(a).used.fans,
    why: (a, b) => {
      const saved = annual(a).used.heating - annual(b).used.heating,
        spent = annual(b).used.fans - annual(a).used.fans
      return L(
        `L’air qui sort réchauffe l’air neuf : il faut acheter ${kwh(saved)} kWh de moins par an pour chauffer. Mais le double flux a deux ventilateurs, qui en prennent ${kwh(spent)} de plus. ${saved > spent ? '**Ici, le chauffage en moins l’emporte.**' : '**Ici, les ventilateurs l’emportent.**'}`,
        `The air going out warms the fresh air: heating takes ${kwh(saved)} kWh less bought a year. But heat recovery has two fans, which take ${kwh(spent)} more. ${saved > spent ? '**Here the saved heating wins.**' : '**Here the fans win.**'}`
      )
    },
    look: [L('Comparer trois jours d’hiver', 'Compare three winter days'), { near: 1, jump: 'first' }]
  },
  {
    // Extraction that follows humidity has a smaller assessed flow (61 m³/h in the example, against 90), so heat recovery
    // may save no heating at all, and its fans remain.
    id: 'unrecovered',
    key: 'vent',
    fig: 'cep',
    holds: (a, b) =>
      a.inputs.vent === 'hygro' &&
      b.inputs.vent === 'recovery' &&
      annual(b).used.heating >= annual(a).used.heating &&
      annual(b).used.fans > annual(a).used.fans &&
      value(b, 'cep') > value(a, 'cep'),
    why: (a, b) =>
      L(
        `Dans le calcul, la ventilation hygroréglable renouvelle moins d’air que le double flux. Elle perd donc déjà peu de chaleur, et le double flux n’en économise pas ici : le chauffage demande ${kwh(annual(b).used.heating)} kWh par an au lieu de ${kwh(annual(a).used.heating)}. Les ventilateurs et les pompes en prennent ${kwh(annual(b).used.fans)} au lieu de ${kwh(annual(a).used.fans)}. **Ici, les ventilateurs l’emportent.**`,
        `In the calculation, extraction that follows humidity renews less air than heat recovery does. It already loses little heat, so heat recovery saves none here: heating takes ${kwh(annual(b).used.heating)} kWh a year instead of ${kwh(annual(a).used.heating)}. Fans and pumps take ${kwh(annual(b).used.fans)} instead of ${kwh(annual(a).used.fans)}. **Here the fans win.**`
      ),
    look: [
      L('Voir l’électricité des ventilateurs', 'See the electricity of the fans'),
      { near: 0, layers: ['', 'use.fans'] }
    ]
  },
  {
    id: 'inertia',
    key: 'inertia',
    fig: 'dh',
    holds: (a, b) => {
      const heavier = b.inputs.inertia - a.inputs.inertia,
        felt = peak(b.curves.summer.felt) - peak(a.curves.summer.felt),
        dh = value(b, 'dh') - value(a, 'dh')
      return heavier * felt < 0 && heavier * dh < 0 && value(b, 'dh') > 0
    },
    why: (a, b) => {
      const felt = from(peak(a.curves.summer.felt), peak(b.curves.summer.felt), 1)
      return b.inputs.inertia > a.inputs.inertia
        ? L(
            `La masse absorbe une partie de la chaleur de l’après-midi et la rend quand la maison se rafraîchit. La température ressentie la plus haute passe ${felt} °C. L’inconfort baisse, il ne disparaît pas : une canicule longue finit par réchauffer aussi le béton.`,
            `The mass absorbs part of the afternoon heat and gives it back when the house cools down. The highest felt temperature goes ${felt} °C. Discomfort falls, it does not vanish: a long heatwave ends up warming the concrete too.`
          )
        : L(
            `Une construction plus légère absorbe moins la chaleur de l’après-midi : la maison monte plus vite. La température ressentie la plus haute passe ${felt} °C.`,
            `A lighter construction absorbs less of the afternoon heat: the house warms up faster. The highest felt temperature goes ${felt} °C.`
          )
    },
    look: hottestDays()
  },
  {
    id: 'shutters',
    key: 'shutters',
    fig: 'dh',
    holds: (a, b) => {
      const [shut, bare] = a.inputs.shutters ? [a, b] : [b, a]
      return (
        Boolean(a.inputs.shutters) !== Boolean(b.inputs.shutters) &&
        value(shut, 'dh') < value(bare, 'dh') &&
        through(shut, 'sun') < through(bare, 'sun') &&
        annual(shut).used.heating > annual(bare).used.heating
      )
    },
    why: (a, b) => {
      const [shut, bare] = a.inputs.shutters ? [a, b] : [b, a],
        sun = [shut, bare].map(run => n(through(run, 'sun'), 0)),
        bought = [shut, bare].map(run => kwh(annual(run).used.heating))
      return (
        (b.inputs.shutters
          ? L('Les volets arrêtent le soleil d’été.', 'Shutters stop the summer sun.')
          : L(
              'Plus rien n’arrête le soleil d’été devant les vitres.',
              'Nothing stops the summer sun in front of the glass any more.'
            )) +
        L(
          ` L’hiver, les volets ont un prix. Ils laissent entrer moins de soleil, ${sun[0]} kWh au lieu de ${sun[1]} en saison de chauffe, et il faut acheter ${bought[0]} kWh par an pour chauffer au lieu de ${bought[1]}.`,
          ` In winter shutters have a price. They let in less sun, ${sun[0]} kWh instead of ${sun[1]} in the heating season, and heating takes ${bought[0]} kWh bought a year instead of ${bought[1]}.`
        )
      )
    },
    look: hottestDays()
  },
  {
    id: 'opening',
    key: 'open',
    fig: 'dh',
    holds: (a, b) =>
      (peak(b.curves.summer.opening) - peak(a.curves.summer.opening)) * (value(b, 'dh') - value(a, 'dh')) < 0,
    why: (a, b) => {
      const less = peak(b.curves.summer.opening) < peak(a.curves.summer.opening),
        felt = from(peak(a.curves.summer.felt), peak(b.curves.summer.felt), 1)
      return L(
        `${less ? 'Avec des fenêtres moins ouvertes, la chaleur entrée dans la journée repart mal' : 'Avec des fenêtres plus ouvertes, l’air chasse la chaleur dès qu’il fait plus frais dehors'}. La température ressentie la plus haute passe ${felt} °C, et la maison est trop chaude pendant ${n(hoursTooHot(b), 0)} heures au lieu de ${n(hoursTooHot(a), 0)}.`,
        `${less ? 'With windows less open, the heat that came in during the day leaves poorly' : 'With windows more open, the air drives the heat out as soon as it is cooler outside'}. The highest felt temperature goes ${felt} °C, and the house is too hot for ${n(hoursTooHot(b), 0)} hours instead of ${n(hoursTooHot(a), 0)}.`
      )
    },
    look: [
      L('Voir quand les fenêtres s’ouvrent', 'See when the windows open'),
      { near: 1, jump: 'first', layers: ['', 'summer.opening'] }
    ]
  },
  {
    id: 'future',
    key: 'future',
    fig: 'dh',
    holds: (a, b) => peak(b.curves.summer.out) > peak(a.curves.summer.out) && value(b, 'dh') > value(a, 'dh'),
    why: (a, b) =>
      L(
        `Dehors, l’heure la plus chaude passe ${from(peak(a.curves.summer.out), peak(b.curves.summer.out), 1)} °C. Dans la maison, on ressent jusqu’à ${n(peak(b.curves.summer.felt), 1)} °C au lieu de ${n(peak(a.curves.summer.felt), 1)}, et ${n(hoursTooHot(b), 0)} heures sont trop chaudes au lieu de ${n(hoursTooHot(a), 0)}. Le plafond reste celui d’aujourd’hui. Les années viennent de sources différentes : c’est un ordre de grandeur.`,
        `Outside, the hottest hour goes ${from(peak(a.curves.summer.out), peak(b.curves.summer.out), 1)} °C. In the house it feels up to ${n(peak(b.curves.summer.felt), 1)} °C instead of ${n(peak(a.curves.summer.felt), 1)}, and ${n(hoursTooHot(b), 0)} hours are too hot instead of ${n(hoursTooHot(a), 0)}. The ceiling stays today’s. The years come from different sources: read this as an order of magnitude.`
      ),
    look: hottestDays()
  },
  {
    id: 'active',
    key: 'cooling',
    fig: 'dh',
    holds: (a, b) => same(a, b, 'dh') && annual(b).used.cooling > 0 && annual(a).used.cooling === 0,
    why: (_a, b) =>
      L(
        `Le DH se calcule climatiseur éteint, pour juger la maison elle-même. Le froid du climatiseur, lui, est payé dans le Cep : ${kwh(annual(b).used.cooling)} kWh achetés par an.`,
        `DH is calculated with the air conditioner off, to judge the house itself. The cooling of the unit is paid for in Cep: ${kwh(annual(b).used.cooling)} kWh bought a year.`
      ),
    look: [L('Voir le froid acheté', 'See the cooling bought'), { fig: 'cep', near: 0 }]
  },
  {
    id: 'wood',
    key: 'heat',
    fig: 'cep',
    holds: (a, b) => annual(a).sources.wood < 1 && annual(b).sources.wood > 0 && value(b, 'cepNr') < value(b, 'cep'),
    why: (a, b) =>
      L(
        `Un kWh de bois compte pour 1 dans le Cep et pour 0 dans le Cep,nr, un kWh d’électricité pour 2,3 dans les deux. Les deux chiffres se séparent : ${n(value(b, 'cep'), 1)} et ${n(value(b, 'cepNr'), 1)}. L’énergie achetée passe ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh par an.`,
        `A kWh of wood counts as 1 in Cep and 0 in Cep,nr, a kWh of electricity as 2.3 in both. The two figures part ways: ${n(value(b, 'cep'), 1)} and ${n(value(b, 'cepNr'), 1)}. The energy bought goes ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh a year.`
      ),
    look: [L('Voir ce que le poêle brûle', 'See what the stove burns'), { near: 0 }]
  },
  {
    id: 'pump',
    key: 'heat',
    fig: 'cep',
    holds: (a, b) =>
      same(a, b, 'bbio') &&
      annual(a).air + annual(a).ground > 0 &&
      annual(b).air + annual(b).ground < 1 &&
      !annual(b).sunHeat &&
      value(b, 'finalEnergy') > value(a, 'finalEnergy'),
    why: (a, b) =>
      L(
        `Le bâti n’a pas changé : le Bbio reste à ${n(value(b, 'bbio'), 1)}. Mais plus rien n’est pris ${annual(a).ground ? 'au sol' : 'à l’air'} : chaque kWh de chaleur doit être acheté. Les achats passent ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh par an.`,
        `The fabric has not changed: Bbio stays at ${n(value(b, 'bbio'), 1)}. But nothing is taken from the ${annual(a).ground ? 'ground' : 'air'} any more: every kWh of heat has to be bought. Purchases go ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh a year.`
      ),
    look: [L('Comparer trois jours d’hiver', 'Compare three winter days'), { near: 1, jump: 'first' }]
  },
  {
    id: 'pv',
    key: 'solar',
    fig: 'cep',
    holds: (a, b) => {
      const { pv } = annual(b)
      return pv && pv.exported > 0 && pv.counted! < pv.produced && value(b, 'cep') < value(a, 'cep')
    },
    why: (_a, b) => {
      const { pv } = annual(b) as { pv: Required<Panels> }
      return L(
        `Les panneaux produisent ${kwh(pv.produced)} kWh par an, mais seuls ${kwh(pv.counted)} servent au moment même aux usages comptés dans le Cep. ${kwh(pv.others)} vont aux autres appareils et ${kwh(pv.exported)} partent au réseau : **un surplus de midi n’efface pas un achat du soir.**`,
        `The panels produce ${kwh(pv.produced)} kWh a year, but only ${kwh(pv.counted)} serve the uses counted in Cep at that very moment. ${kwh(pv.others)} go to other appliances and ${kwh(pv.exported)} to the grid: **a midday surplus does not cancel an evening purchase.**`
      )
    },
    look: [L('Voir un jour d’été', 'See a summer day'), { near: 1, jump: 'last' }]
  }
]
/** The lesson of a change on one figure, when the two years show it. */
export function lessonFor(key: Setting, fig: Figure, a: Run, b: Run) {
  const has = (run: Run) => figuresOf(run.report).values
  // A cause that reads the energy or the summer needs both years to have them.
  if ([a, b].some(run => run.shell) && fig !== 'bbio') return
  if (has(a)[fig] === undefined || has(b)[fig] === undefined) return
  return lessons().find(item => item.key === key && item.fig === fig && item.holds(a as FullRun, b as FullRun))
}
/** -1, 0 or 1: whether a figure fell, hardly moved or rose. Hardly means at most 2 % of where it started. */
export const direction = (a: number, b: number) => (Math.abs(b - a) <= 0.02 * Math.abs(a) ? 0 : Math.sign(b - a))
