// A figure of ours once more, with the rules that official results seem to follow where they differ from the published text.
// They are our own hypotheses (docs/comfort-comparison.md), and the published figure stays the first. It is calculated when its part of the page is opened, by a worker of its own.
import { useEffect, useState } from 'preact/hooks'
import { createWorker } from '../studio-worker-factory.ts'
import { h, part } from './live.ts'
import { L, fixed } from './i18n.ts'
import { digits, names } from './figures.ts'
import { signature } from './options.ts'
import { request } from './worker.ts'
import { UsageType } from '../../dist/method/core/building/types.js'
import type { CarPark } from '../../dist/method/core/car-park.js'
import type { Answer, Figure, Figures, Inputs, OpenedStudy, Part, WeatherFiles } from './types.ts'

const studiesOf = ({ equipment, parts = [] }: OpenedStudy) =>
  [equipment, ...parts.map(part => part.equipment)].flatMap(each => each?.declaration ?? [])
const componentsOf = (study: OpenedStudy) => studiesOf(study).flatMap(({ installation }) => installation.components)
const hasFans = (study: OpenedStudy) => componentsOf(study).some(({ kind }) => kind.startsWith('CEILING_FAN'))
/** A loop of hot water with a pump behind tanks, wherever the equipment declares it. */
const hasLoop = (study: OpenedStudy) => JSON.stringify(componentsOf(study)).includes('"kind":"LOOP"')
/** A heat pump that heats water alone, with its tank in the heated volume. */
const hasHeaterIndoors = (study: OpenedStudy) =>
  componentsOf(study).some(
    component =>
      component.kind === 'THERMODYNAMIC_WATER_HEATER' &&
      [component.system, ...(component.system.others ?? [])].some(
        ({ location }) => location === undefined || location === 'HEATED_VOLUME'
      )
  )
/** Several equal heat pumps on one tank, which also heat the rooms. */
const sharesHour = (study: OpenedStudy) =>
  componentsOf(study).some(component => {
    const { system } = component as {
      system?: { tanks?: number; heatPump?: { heating?: { identicalMachines?: number } } }
    }
    return (system?.heatPump?.heating?.identicalMachines ?? 1) > (system?.tanks ?? 1)
  })
/** A car park with presence detection for a part of the day or of the week. */
const detectsInPart = (study: OpenedStudy) =>
  studiesOf(study).some(({ installation }) => {
    const { thc } = installation.house as {
      thc?: { installedUses: { carParks?: { parks: readonly CarPark[] } } }
    }
    return thc?.installedUses.carParks?.parks.some(({ lighting: { presenceDetection: hours } }) => {
      if (hours === 'NONE') return false
      const given = [hours.weekdays, hours.weekend].map(ranges =>
        ranges.reduce((sum, [start, end]) => sum + end - start, 0)
      )
      return Math.max(...given) > 0 && Math.min(...given) < 24
    })
  })
const rule = (there: boolean, words: string) => (there ? [words] : [])
type Zones = OpenedStudy['last']['declaration']['building']['zones']
const betweenStoreys = (zones: Zones) =>
  rule(
    zones.some(({ infiltrationGeometry: air }) => (air?.hZone ?? 0) >= 3),
    L(
      'L’air passe d’un étage à l’autre d’un logement. Dans le texte, il ne passe pas.',
      'Air moves from one storey of a home to another. In the text it does not.'
    )
  )
/** Its roof counts as sloped: 10° or more on average, in a zone that air crosses. */
const underSlope = ({ zones, envelope: { roofs, windows } }: OpenedStudy['last']['declaration']['building']) =>
  zones.some(({ groups, infiltrationGeometry: air }) => {
    const own = [...roofs, ...windows].filter(
        ({ groupId, inclination }) => inclination < 60 && groups.some(({ id }) => id === groupId)
      ),
      area = own.reduce((sum, each) => sum + each.area, 0)
    return (
      air?.winterTraversant && own.reduce((sum, each) => sum + each.area * each.inclination, 0) >= 10 * area && area > 0
    )
  })
type Surface = Pick<
  OpenedStudy['last']['declaration']['building']['envelope']['walls'][number],
  'declaredEffectiveBoundary' | 'opaqueSolar'
>
const hasHorizon = (surface: Surface) =>
  [surface.declaredEffectiveBoundary, surface.opaqueSolar].some(
    each =>
      each &&
      'azimuthalMasks' in each &&
      each.azimuthalMasks.some(({ horizon }) => horizon.some(degrees => degrees > 0))
  )
const rulesOfCep = (study: OpenedStudy, zones: Zones) => [
  ...rule(
    zones.some(({ usage }) => usage === UsageType.COLLECTIVE_HOUSING),
    L(
      'L’éclairage des couloirs et des escaliers n’est pas compté. Le texte le compte.',
      'The light of halls and stairs is not counted. The text counts it.'
    )
  ),
  ...betweenStoreys(zones),
  ...rule(
    hasLoop(study),
    L(
      'Seule l’eau froide remplace l’eau chaude puisée dans le ballon. Dans le texte, elle se mélange au retour de la boucle.',
      'Only cold water replaces the hot water drawn from the tank. In the text it mixes with what comes back from the loop.'
    )
  ),
  ...rule(
    hasHeaterIndoors(study),
    L(
      'L’air autour du ballon d’un chauffe-eau thermodynamique est à 20 °C. Dans le texte, il est à 23 °C.',
      'The air around the tank of a heat pump water heater is at 20 °C. In the text it is at 23 °C.'
    )
  ),
  ...rule(
    sharesHour(study),
    L(
      'Le temps que les pompes à chaleur passent à l’eau chaude est multiplié par leur nombre, et le chauffage a le reste de l’heure. Dans le texte, ce temps compte une fois.',
      'The time that the heat pumps spend on hot water is multiplied by their number, and the heating gets the rest of the hour. In the text that time counts once.'
    )
  ),
  ...rule(
    detectsInPart(study),
    L(
      'La détection de présence règle l’éclairage du parking à toute heure. Dans le texte, elle ne le règle qu’aux heures données.',
      'Presence detection controls the light of the car park at every hour. In the text it does so in the given hours only.'
    )
  ),
  ...rule(
    zones.some(({ isCooled }) => !isCooled),
    L(
      'Un DH de plus de 350 °C·h ajoute du froid au Cep. Ce DH est calculé ici au plus près, lui aussi.',
      'A DH above 350 °C·h adds cooling to Cep. That DH is the closest one here too.'
    )
  )
]
/** The rules that change something in this building, each with what the text says. */
export function rulesFor(fig: Figure, study: OpenedStudy): readonly string[] {
  const { zones, envelope } = study.last.declaration.building,
    opens = envelope.windows.length > 0,
    bridges = envelope.linearThermalBridges.some(({ radiation }) => radiation?.mode === 'SIMPLIFIED')
  if (fig === 'cep') return rulesOfCep(study, zones)
  const sun = rule(
    bridges,
    L(
      'Les ponts thermiques sans orientation reçoivent le soleil d’une surface horizontale. Le texte les répartit entre quatre façades.',
      'Thermal bridges without an orientation get the sun of a horizontal surface. The text spreads them over four façades.'
    )
  )
  if (fig === 'bbio')
    return [
      ...betweenStoreys(zones),
      ...rule(
        opens,
        L(
          'Les fenêtres peuvent s’ouvrir toute l’année contre la chaleur. Dans le texte, seulement en saison de refroidissement.',
          'Windows can be opened against the heat all year. In the text, only in the cooling season.'
        )
      ),
      ...sun,
      ...rule(
        underSlope(study.last.declaration.building),
        L(
          'Le vent agit sur le toit selon sa pente. Dans le texte, tout toit compte comme plat.',
          'The wind acts on the roof by its slope. In the text every roof counts as flat.'
        )
      )
    ]
  const { walls, roofs } = envelope
  return [
    L(
      'Les murs et le toit gardent en été leur facteur solaire d’hiver. Le texte leur donne celui d’été.',
      'Walls and roof keep their winter solar factor in summer. The text gives them that of summer.'
    ),
    ...sun,
    ...rule(
      [...walls, ...roofs].some(hasHorizon),
      L(
        'L’horizon ne fait de l’ombre qu’aux fenêtres. Dans le texte, il en fait aussi aux murs et au toit.',
        'The horizon shades the windows only. In the text it also shades walls and roof.'
      )
    ),
    ...rule(
      envelope.windows.some(({ pmType }) => pmType !== undefined),
      L(
        'Pour les volets, la journée se termine à 22 h, ou à 23 h en été. Dans le texte, elle se termine à minuit.',
        'For the shutters the day ends at 22:00, or at 23:00 in summer. In the text it ends at midnight.'
      )
    ),
    ...rule(
      opens,
      L(
        'Les fenêtres s’ouvrent à la même température après des jours chauds, la nuit aussi. Dans le texte, cette température monte.',
        'Windows open at the same temperature after hot days, also at night. In the text that temperature rises.'
      )
    ),
    ...rule(
      hasFans(study),
      L(
        'Les brasseurs d’air démarrent à la même température après des jours chauds. Dans le texte, elle monte aussi.',
        'Ceiling fans start at the same temperature after hot days. In the text it rises as well.'
      )
    )
  ]
}

/** Without the settings of automatic shutters no rule brings Bbio close (docs/official-results.md). */
export const lacksShutters = (fig: Figure, { last }: OpenedStudy) =>
  fig === 'bbio' && last.report.approximated.some(({ code }) => code === 'AUTOMATIC_PROTECTION')

/** What was found, also that there is nothing: some surfaces have no such rule. */
const found = new Map<string, number | 'none'>()
/** The figure, or the DH of one part of a building in parts. */
export const figureHere = ({ values, dhOf }: Figures, fig: Figure, part: Part | undefined) =>
  part !== undefined && fig === 'dh' && dhOf ? dhOf[part] : values[fig]
/** Gives the way to stop it. */
function calculate(
  { name, inputs, files, fig, part: own }: Omit<Asked, 'mine' | 'rules' | 'unsure'>,
  then: () => void
) {
  let worker: Worker | undefined,
    over = false
  const end = (value?: number | 'none') => {
    if (over) return
    over = true
    worker?.terminate()
    if (value === undefined) return
    found.set(name, value)
    then()
  }
  request(inputs, files).then(
    order => {
      if (over) return
      if (order.missing !== undefined) return end('none')
      worker = createWorker()
      worker.onerror = () => end('none')
      worker.onmessage = ({ data }: MessageEvent<Answer>) =>
        end(data.type === 'probe' ? (figureHere(data.figures, fig, own) ?? 'none') : 'none')
      const only = order.shell ? undefined : fig
      // Both parts of a building go together, because one boiler can serve both.
      worker.postMessage({ type: 'probe', house: order.house, fig: only, assumed: fig, ...order.weather })
    },
    () => end('none')
  )
  return () => end()
}

interface Asked {
  name: string
  inputs: Inputs
  files: WeatherFiles
  fig: Figure
  mine: number | undefined
  part?: Part | undefined
  rules: readonly string[]
  unsure: boolean
}
const Other = ({ name, inputs, files, fig, mine, part, rules, unsure }: Asked) => {
  const [, again] = useState({}),
    value = found.get(name),
    { short } = names()[fig]
  useEffect(
    () => (found.has(name) ? undefined : calculate({ name, inputs, files, fig, part }, () => again({}))),
    [name]
  )
  if (value === 'none')
    return h(
      'p',
      L(
        `Ce calcul n’est pas possible pour ${part === undefined ? 'ce bâtiment' : 'cette partie'}.`,
        `This calculation is not possible for this ${part === undefined ? 'building' : 'part'}.`
      )
    )
  const shown = (number: number | undefined) => (number === undefined ? '…' : fixed(number, digits[fig]))
  return [
    h(
      'p',
      { 'aria-live': 'polite' },
      L(
        `D’après les études que nous avons comparées, le calcul officiel semble s’écarter du texte publié sur quelques règles. En les suivant, notre ${short} est de `,
        `In the studies that we compared, the official calculation seems to depart from the published text on a few rules. With those, our ${short} is `
      ),
      h('b', shown(value)),
      mine === undefined ? '.' : L(` au lieu de ${shown(mine)}.`, ` instead of ${shown(mine)}.`)
    ),
    h('ul.reasons', ...rules.map(words => h('li', words))),
    unsure
      ? h(
          'p',
          L(
            'Le fichier ne donne pas les réglages des volets automatiques. Ici, l’estimation peut donc s’éloigner de l’étude.',
            'The file does not give the settings of the automatic shutters. The estimate can be further from the study here.'
          )
        )
      : null,
    h(
      'p',
      L(
        'C’est notre estimation, et non un résultat officiel. Notre calcul principal suit le texte.',
        'This is our estimate, and not an official result. Our main calculation follows the text.'
      )
    )
  ]
}
/** The sentence, for the house as it is on screen. `mine` is our published figure, once it is there, and `part` the part of a
 * building in parts that it is of. */
export const otherAssumption = (asked: Omit<Asked, 'name'>) => {
  const { inputs, files, fig, part: own } = asked,
    name = fig + (own ?? '') + ' ' + signature(inputs, files)
  return part(Other, { ...asked, key: name, name })
}
