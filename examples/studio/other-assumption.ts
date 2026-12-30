// The figure on screen once more by the other rules: those that official results seem to follow, or those of the published
// text. The first are our own hypotheses (docs/official-results.md).
import { useEffect, useState } from 'preact/hooks'
import { createWorker } from '../studio-worker-factory.ts'
import { h, part } from './live.ts'
import { L, fixed } from './i18n.ts'
import { digits, names } from './figures.ts'
import { signature } from './options.ts'
import { otherRules } from './rules.ts'
import { request } from './worker.ts'
import { assumedShutterLimits } from '../../dist/method/core/solar/assumed-shutter-limits.js'
import { UsageType } from '../../dist/method/core/building/types.js'
import type { CarPark } from '../../dist/method/core/car-park.js'
import type { BioclimaticDeclaration, StudyDeclaration } from '../../dist/index.js'
import type { Answer, Figure, Figures, Inputs, Part, Run, WeatherFiles } from './types.ts'

type Building = BioclimaticDeclaration['building']
/** What a rule can apply to: the surfaces of a building, and its machines. */
export interface Ruled {
  building: Building
  installations: readonly StudyDeclaration['installation'][]
}
const componentsOf = ({ installations }: Ruled) => installations.flatMap(({ components }) => components)
interface FanControls {
  fan?: { control?: string; types?: readonly { control?: string }[] }
}
/** Fans that start at a temperature which follows the comfort limit. A fully automatic control has a fixed one. */
const hasFans = (study: Ruled) =>
  componentsOf(study).some(component => {
    const { fan } = component as FanControls
    return (
      component.kind.startsWith('CEILING_FAN') &&
      (fan?.types ?? [fan]).some(type => type?.control !== 'FULLY_AUTOMATIC')
    )
  })
/** A loop of hot water with a pump behind tanks, wherever the equipment declares it. */
const hasLoop = (study: Ruled) => JSON.stringify(componentsOf(study)).includes('"kind":"LOOP"')
/** A heat pump that heats water alone, with its tank in the heated volume. */
const hasHeaterIndoors = (study: Ruled) =>
  componentsOf(study).some(
    component =>
      component.kind === 'THERMODYNAMIC_WATER_HEATER' &&
      [component.system, ...(component.system.others ?? [])].some(
        ({ location }) => location === undefined || location === 'HEATED_VOLUME'
      )
  )
/** Several equal heat pumps on one tank, which also heat the rooms. */
const sharesHour = (study: Ruled) =>
  componentsOf(study).some(component => {
    const { system } = component as {
      system?: { tanks?: number; heatPump?: { heating?: { identicalMachines?: number } } }
    }
    return (system?.heatPump?.heating?.identicalMachines ?? 1) > (system?.tanks ?? 1)
  })
/** A car park with presence detection for a part of the day or of the week. */
const detectsInPart = (study: Ruled) =>
  study.installations.some(({ house }) => {
    const { thc } = house as {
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
/** A gas water heater whose loss at rest nobody declared. */
const hasUnknownLoss = (study: Ruled) =>
  componentsOf(study).some(
    component =>
      component.kind === 'STANDALONE_GAS_WATER_HEATER' &&
      component.installation.generator.standbyLossAt30.status === 'SOURCE_DEFAULT'
  )
/** A heat pump on outdoor air that warms water for heating, without the measured value at −7 °C. */
const hasUnknownFrost = (study: Ruled) =>
  componentsOf(study).some(component => {
    const { system, installation } = component as {
        system?: { heatPump?: { heating?: Machine } }
        installation?: { generator?: Machine }
      },
      machine = system?.heatPump?.heating ?? installation?.generator
    return machine?.kind === 'AIR_OUTDOOR_WATER_HEATING' && machine.performance !== undefined
  })
type Machine = { kind?: string; performance?: object }
const hasPanels = (study: Ruled) => componentsOf(study).some(({ kind }) => kind === 'BUILDING_PHOTOVOLTAIC')
const rule = (there: boolean, words: string) => (there ? [words] : [])
type Zones = Building['zones']
const betweenStoreys = (zones: Zones) =>
  rule(
    // In offices the text lets it pass as well.
    zones.some(({ usage, infiltrationGeometry: air }) => usage !== UsageType.OFFICE && (air?.hZone ?? 0) >= 3),
    L(
      'L’air passe d’un étage à l’autre d’un logement. Dans le texte, il ne passe pas.',
      'Air moves from one storey of a home to another. In the text it does not.'
    )
  )
/** Its roof counts as sloped: more than 10° on average, in a zone that air crosses. */
const underSlope = ({ zones, envelope: { roofs, windows } }: Building) =>
  zones.some(({ groups, infiltrationGeometry: air }) => {
    const own = [...roofs, ...windows].filter(
        ({ groupId, inclination }) => inclination < 60 && groups.some(({ id }) => id === groupId)
      ),
      area = own.reduce((sum, each) => sum + each.area, 0)
    return (
      air?.winterTraversant &&
      own.reduce((sum, each) => sum + each.area * each.inclination, 0) > 10.000001 * area &&
      area > 0
    )
  })
const blindKeepsU = ({ envelope: { windows } }: Building) =>
  rule(
    windows.some(isAutomaticBlind),
    L(
      'Un store vénitien automatique fermé ne retient pas la chaleur. Dans le texte, il isole un peu la fenêtre.',
      'An automatic Venetian blind that is down keeps no heat in. In the text it insulates the window a little.'
    )
  )
/** The two limits of automatic shutters that the file does not have. */
const shutterLimits = ({ zones, envelope: { windows } }: Building) =>
  windows
    .filter(({ gpmAutoController }) => gpmAutoController?.temperaturesAssumed)
    .slice(0, 1)
    .map(({ gpmAutoController: assumed }) => {
      const pair = (joint: string, { tophLimHighC, tophLimLowC }: { tophLimHighC?: number; tophLimLowC?: number }) =>
          `${tophLimHighC}\u00a0°C${joint}${tophLimLowC}\u00a0°C`,
        words = (joint: string) => [pair(joint, assumedShutterLimits), pair(joint, assumed!)]
      const [ours, text] = words(L(' et ', ' and ')),
        warm = zones.every(({ usage }) => usage === UsageType.OFFICE)
          ? L(
              'les bureaux comptent comme chauds tant qu’ils se rafraîchissent',
              'the offices count as warm while they cool down'
            )
          : L('le logement compte comme chaud tant qu’il se rafraîchit', 'the home counts as warm while it cools down')
      return L(
        `Les limites des volets automatiques, que le fichier ne donne pas, sont supposées à ${ours}, sur la température de deux heures avant. Entre les deux, ${warm}. Le calcul selon le texte suppose ${text}, et l’état change seulement quand une limite est franchie.`,
        `The limits of the automatic shutters, which the file does not give, are assumed at ${ours}, on the temperature of two hours before. Between the two ${warm}. The calculation by the text assumes ${text}, and the state only changes when a limit is crossed.`
      )
    })
const isAutomaticBlind = ({ pmType, gpmControl }: Building['envelope']['windows'][number]) =>
  pmType === 'store_venitien' && gpmControl === 'auto'
/** What the file says of windows that the text leaves out, in all three figures. */
const openings = (zones: Zones) => {
  const groups = zones.flatMap(({ usage, groups: own }) => own?.map(group => ({ usage, group })) ?? [])
  return [
    ...rule(
      groups.some(
        ({ usage, group: { openingStackHeight: height } }) =>
          usage === UsageType.SINGLE_FAMILY_HOUSE && height?.kind === 'GENERAL' && height.heightInFile !== undefined
      ),
      L(
        'La hauteur entre le bas et le haut des fenêtres ouvertes est celle du fichier. Dans le texte, elle est de 1,5 m jusqu’à 4 m.',
        'The height from the bottom to the top of the open windows is that of the file. In the text it is 1.5 m up to 4 m.'
      )
    ),
    ...rule(
      groups.some(({ group }) => Boolean(group.windowsToUnheatedSpaces?.length)),
      L(
        'Les fenêtres qui s’ouvrent vers un local non chauffé rafraîchissent aussi. Dans le texte, seules celles qui donnent dehors comptent.',
        `Windows that open towards an unheated space cool ${zones.every(({ usage }) => usage === UsageType.OFFICE) ? 'the offices' : 'the home'} too. In the text only those on the outdoors count.`
      )
    )
  ]
}
type Surface = Pick<Building['envelope']['walls'][number], 'declaredEffectiveBoundary' | 'opaqueSolar'>
const hasHorizon = (surface: Surface) =>
  [surface.declaredEffectiveBoundary, surface.opaqueSolar].some(
    each =>
      each &&
      'azimuthalMasks' in each &&
      each.azimuthalMasks.some(({ horizon }) => horizon.some(degrees => degrees > 0))
  )
const rulesOfCep = (study: Ruled, zones: Zones) => [
  ...rule(
    zones.some(({ usage }) => usage === UsageType.COLLECTIVE_HOUSING),
    L(
      'L’éclairage des couloirs et des escaliers n’est pas compté. Le texte le compte.',
      'The light of halls and stairs is not counted. The text counts it.'
    )
  ),
  ...betweenStoreys(zones),
  ...openings(zones),
  ...shutterLimits(study.building),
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
    hasUnknownLoss(study),
    L(
      'Un chauffe-eau à gaz sans donnée du fabricant ne perd rien au repos. Dans le texte, il perd 1,5 % de sa puissance.',
      'A gas water heater without data of its maker loses nothing at rest. In the text it loses 1.5 % of its power.'
    )
  ),
  ...rule(
    hasUnknownFrost(study),
    L(
      'À −7 °C, une pompe à chaleur aux performances inconnues garde 60 % de son COP à 7 °C. Dans le texte, elle en garde 50 %.',
      'At −7 °C a heat pump of unknown performance keeps 60 % of its COP at 7 °C. In the text it keeps 50 %.'
    )
  ),
  ...rule(
    hasPanels(study),
    L(
      'Les panneaux solaires sont un peu plus chauds et leur onduleur donne un peu moins à faible charge que dans le texte.',
      'The solar panels are a little warmer, and their inverter gives a little less at low load, than in the text.'
    )
  ),
  L(
    'Le chauffage suit le début et la fin de la saison dans l’heure. Dans le texte, il attend le lendemain.',
    'The heating follows the start and the end of the season within the hour. In the text it waits for the next day.'
  ),
  ...rule(
    zones.some(({ isCooled }) => !isCooled),
    L(
      'Un DH de plus de 350 °C·h ajoute du froid au Cep, et ce DH change avec les règles lui aussi.',
      'A DH above 350 °C·h adds cooling to Cep, and that DH changes with the rules too.'
    )
  )
]
/** The rules that change something in this building, each with what the text says. */
export function rulesFor(fig: Figure, study: Ruled): readonly string[] {
  const { zones, envelope } = study.building,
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
  const horizon = rule(
    [...envelope.walls, ...envelope.roofs].some(hasHorizon),
    L(
      'L’horizon ne fait de l’ombre qu’aux fenêtres et aux ponts thermiques. Dans le texte, il en fait aussi aux murs et au toit.',
      'The horizon shades only the windows and the thermal bridges. In the text it also shades walls and roof.'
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
      ...openings(zones),
      ...sun,
      ...horizon,
      ...rule(
        underSlope(study.building),
        L(
          'Le vent agit sur le toit selon sa pente. Dans le texte, tout toit compte comme plat.',
          'The wind acts on the roof by its slope. In the text every roof counts as flat.'
        )
      ),
      ...blindKeepsU(study.building),
      ...shutterLimits(study.building),
      // Every study of homes or offices has a first day of cooling in the Bbio.
      L(
        'La saison de refroidissement commence à 50 °C·h de chaleur en trop sur quatre semaines. Dans le texte, 40 °C·h suffisent.',
        'The cooling season starts at 50 °C·h of excess heat over four weeks. In the text 40 °C·h are enough.'
      )
    ]
  const ofWalls = L(
    'Les murs et le toit gardent en été leur facteur solaire d’hiver. Le texte leur donne celui d’été.',
    'Walls and roof keep their winter solar factor in summer. The text gives them that of summer.'
  )
  // The other rules were found in homes, and the DH of offices does not take them (dhOfOffices in the register).
  if (zones.every(({ usage }) => usage === UsageType.OFFICE)) return [ofWalls]
  return [
    ofWalls,
    ...sun,
    ...horizon,
    ...rule(
      envelope.windows.some(({ pmType }) => pmType !== undefined),
      L(
        'Pour les volets, la journée se termine à 22 h, ou à 23 h en été. Dans le texte, elle se termine à minuit.',
        'For the shutters the day ends at 22:00, or at 23:00 in summer. In the text it ends at midnight.'
      )
    ),
    ...shutterLimits(study.building),
    ...blindKeepsU(study.building),
    ...rule(
      envelope.windows.some(isAutomaticBlind),
      L(
        'En été, les stores vénitiens automatiques marchent comme pour le Bbio, lames à 45° ou selon le soleil. Dans le texte, les lames sont fermées, et les occupants baissent plus de stores au soleil.',
        'In summer automatic Venetian blinds work as for Bbio, with slats at 45° or following the sun. In the text the slats are closed, and people lower more blinds in the sun.'
      )
    ),
    ...rule(
      opens,
      L(
        'Les fenêtres s’ouvrent à la même température après des jours chauds, la nuit aussi. Dans le texte, cette température monte.',
        'Windows open at the same temperature after hot days, also at night. In the text that temperature rises.'
      )
    ),
    ...openings(zones),
    ...rule(
      hasFans(study),
      L(
        'Les brasseurs d’air réglés à la main ou par un thermostat démarrent à la même température après des jours chauds. Dans le texte, elle monte aussi.',
        'Ceiling fans worked by hand or by a thermostat start at the same temperature after hot days. In the text it rises as well.'
      )
    )
  ]
}

/** What was found, also that there is nothing: some surfaces have no such rule. */
const found = new Map<string, number | 'none'>()
/** The figure, or the DH of one part of a building in parts. */
export const figureHere = ({ values, dhOf }: Figures, fig: Figure, part: Part | undefined) =>
  part !== undefined && fig === 'dh' && dhOf ? dhOf[part] : values[fig]
/** The figure of a year on screen. */
export const figureOf = ({ report }: Run, fig: Figure) => {
  const measure = report[fig]
  return measure?.status === 'computed' ? measure.value : undefined
}
/** Gives the way to stop it. */
function calculate({ name, inputs, files, fig, part: own }: Omit<Asked, 'mine' | 'rules'>, then: () => void) {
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
      worker.postMessage({ type: 'probe', house: order.house, fig: only, ...order.weather, rules: otherRules() })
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
}
const Other = ({ name, inputs, files, fig, mine, part, rules }: Asked) => {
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
  const shown = (number: number | undefined) => (number === undefined ? '…' : fixed(number, digits[fig])),
    byText = otherRules() === 'closest',
    [near, text] = byText ? [value, mine] : [mine, value]
  return [
    h(
      'p',
      L(
        'Dans les études que nous avons comparées, le calcul officiel semble s’écarter du texte publié sur quelques règles.',
        'In the studies that we compared, the official calculation seems to depart from the published text on a few rules.'
      )
    ),
    h(
      'p',
      L(`${short} proche de l’officiel : `, `${short} close to official: `),
      h('b', shown(near)),
      L('. Selon le texte : ', '. By the text: '),
      h('b', shown(text)),
      '.'
    ),
    rules.length
      ? [
          h('p', L('Près de l’officiel, pour ce bâtiment :', 'Close to official, for this building:')),
          h('ul.reasons', ...rules.map(words => h('li', words)))
        ]
      : null,
    h(
      'p',
      L(
        'Les deux sont nos calculs, et aucun n’est un résultat officiel.',
        'Both are our calculations, and neither is an official result.'
      )
    )
  ]
}
/** The sentence, for the house as it is on screen. `mine` is the figure on screen, once it is there, and `part` the part of a
 * building in parts that it is of. */
export const otherAssumption = (asked: Omit<Asked, 'name'>) => {
  const { inputs, files, fig, part: own } = asked,
    name = fig + (own ?? '') + ' ' + signature(inputs, files, otherRules())
  return part(Other, { ...asked, key: name, name })
}
