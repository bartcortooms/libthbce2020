// What each rule of the calculation closest to official results changes, in one sentence, and the buildings in which it can.
// The rules are our own hypotheses (docs/official-results.md).
import { L } from './i18n.ts'
import { assumedShutterLimits } from '../../dist/method/core/solar/assumed-shutter-limits.js'
import { orientationToRepositoryAzimuth } from '../../dist/method/core/solar/orientation-conventions.js'
import { hasLargeRoom } from '../../dist/method/core/lighting/room-lighting.js'
import { isSportsUse, Orientation, peopleSleepIn, UsageType } from '../../dist/method/core/building/types.js'
import { resolveDhGroupInertia } from '../../dist/method/core/thermal-model/dh-inertia.js'
import { isCoolingStartCompared } from '../../dist/method/simulation/bbio-comparison.js'
import { hasSummer } from '../../dist/method/core/internal-gains/use-scenarios.js'
import { isAlwaysCrossed } from '../../dist/method/core/ventilation/surventilation-traversance.js'
import { unitsOf } from '../../dist/method/core/ventilation/office-ventilation.js'
import { isForOffices, type officialDifferences } from '../../dist/method/simulation/official-differences.js'
import type { CarPark } from '../../dist/method/core/car-park.js'
import type { BioclimaticDeclaration, StudyDeclaration } from '../../dist/index.js'
import type { Figure } from './types.ts'

type Building = BioclimaticDeclaration['building']
/** What a rule can apply to: the surfaces of a building, and its machines. */
export interface Ruled {
  building: Building
  installations: readonly StudyDeclaration['installation'][]
  /** The equipment of offices and teaching, group by group. */
  offices?: readonly OfficeEquipment[]
}
type OfficeEquipment = NonNullable<BioclimaticDeclaration['officeEquipment']>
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
        ({ location, generator }) =>
          (location === undefined || location === 'HEATED_VOLUME') &&
          // The machine of the rooms follows the seasons in both calculations (AMB-300).
          (generator as { idleRatio?: { status: string } } | undefined)?.idleRatio?.status !==
            'THAT_OF_THE_ROOM_MACHINE'
      )
  )
/** A tank in the heated volume that only an electric element heats: alone, beside the boilers of other homes, or in offices. */
const hasElectricTankIndoors = (study: Ruled) =>
  hasPart(
    study,
    ({ kind, generator, tank, location }) =>
      location === 'HEATED_VOLUME' &&
      kind !== 'SINGLE_HOUSE_SOLAR_TANK' &&
      tank !== undefined &&
      (generator as { kind?: string } | undefined)?.kind === 'DIRECT_JOULE'
  ) ||
  (study.offices ?? []).some(
    ({ hotWater }) =>
      hotWater?.kind === 'NONE_IN_THE_PROJECT' ||
      (hotWater?.kind === 'ELECTRIC_TANKS' && hotWater.outsideBufferFactor === undefined)
  )
/** Several equal heat pumps on one tank, which also heat the rooms. */
const sharesHour = (study: Ruled) =>
  componentsOf(study).some(component => {
    const { system } = component as {
      system?: { tanks?: number; heatPump?: { heating?: { identicalMachines?: number } } }
    }
    return (system?.heatPump?.heating?.identicalMachines ?? 1) > (system?.tanks ?? 1)
  }) ||
  (study.offices ?? []).some(
    ({ heating }) =>
      heating?.kind === 'AIR_TO_WATER_CIRCUITS' &&
      heating.machine.hotWater !== undefined &&
      heating.machine.identicalMachines > 1
  )
/** A lift with more than two floors above its lowest stop. */
const hasLift = ({ installations, offices = [] }: Ruled) =>
  [
    ...installations.map(
      ({ house }) =>
        (house as { thc?: { installedUses: { lifts?: { lifts: readonly { floors: number }[] } } } }).thc?.installedUses
          .lifts?.lifts
    ),
    ...offices.map(({ lifts }) => (lifts && 'lifts' in lifts ? lifts.lifts : lifts))
  ].some(lifts => lifts?.some(({ floors }) => floors > 2))
/** A car park with presence detection for a part of the day or of the week. */
const detectsInPart = ({ installations, offices = [] }: Ruled) =>
  [
    ...installations.map(
      ({ house }) =>
        (house as { thc?: { installedUses: { carParks?: { parks: readonly CarPark[] } } } }).thc?.installedUses.carParks
    ),
    ...offices.map(({ carParks }) => carParks)
  ].some(carParks =>
    carParks?.parks.some(({ lighting: { presenceDetection: hours } }) => {
      if (hours === 'NONE') return false
      const given = [hours.weekdays, hours.weekend].map(ranges =>
        ranges.reduce((sum, [start, end]) => sum + end - start, 0)
      )
      return Math.max(...given) > 0 && Math.min(...given) < 24
    })
  )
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
const hasPanels = (study: Ruled) =>
  componentsOf(study).some(({ kind }) => kind === 'BUILDING_PHOTOVOLTAIC') ||
  (study.offices ?? []).some(({ photovoltaic }) => photovoltaic)
/** What holds for some part of the equipment, however deep it is declared. */
const anywhere = (value: unknown, fits: (part: Record<string, unknown>) => boolean): boolean =>
  typeof value === 'object' &&
  value !== null &&
  ((!Array.isArray(value) && fits(value as Record<string, unknown>)) ||
    Object.values(value).some(each => anywhere(each, fits)))
const hasPart = (study: Ruled, fits: (part: Record<string, unknown>) => boolean) =>
  anywhere([...componentsOf(study), ...boilersOfOffices(study)], fits)
/** One entered share for all modes, so that the power at rest is the same with the rule. */
const hasOneShare = (part: unknown) => anywhere(part, ({ status }) => status === 'THAT_OF_THE_MACHINE')
/** A machine that heats and cools, with a power at rest of its own in cooling. */
const restsByCooling = (study: Ruled) =>
  hasPart(
    study,
    part =>
      (part.kind === 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE' || part.kind === 'REVERSIBLE_AIR_WATER_HP_COOLING') &&
      !hasOneShare(part)
  ) ||
  (study.offices ?? []).some(
    ({ heating }) => heating && 'cooling' in heating && heating.cooling !== undefined && !hasOneShare(heating)
  )
/** One kind of boiler for the heating of offices, in the words of the library. */
const boilersOfOffices = ({ offices = [] }: Ruled) =>
  offices.flatMap(({ heating, hotWater }) =>
    heating?.kind === 'BOILER'
      ? [
          {
            ...heating.boiler,
            service:
              hotWater?.kind === 'TANK_OF_THE_BOILER' || hotWater?.kind === 'FROM_THE_BOILER'
                ? 'HEATING_AND_ECS'
                : 'HEATING_ONLY'
          }
        ]
      : []
  )
const boilers: readonly unknown[] = ['NATURAL_GAS_CONDENSING_BOILER', 'NATURAL_GAS_BOILER', 'WOOD_BOILER']
/** A tank of heating water, with an exchanger beside it that makes the hot water. */
const hasTankWithExchanger = (study: Ruled) => hasPart(study, part => part.exchangerForHotWater !== undefined)
/** Two tanks, of which the second is larger than the first and at most twice as large. */
const hasLargerSecondTank = (study: Ruled) =>
  hasPart(study, ({ volume, backup }) => {
    const second = backup as { kind?: string; volume?: number } | undefined
    return (
      second?.kind === 'SECOND_TANK_WITH_BOILER' &&
      second.volume! > (volume as number) &&
      second.volume! <= 2 * (volume as number)
    )
  })
const storesInOffice = (slow: OfficeEquipment['slowInertia'], group: Zones[number]['groups'][number] | undefined) =>
  group !== undefined &&
  resolveDhGroupInertia({
    ...slow,
    area: group.area,
    daily: {
      inertiaClass: group.inertiaClass,
      ...(group.customInertia ? { customInertia: group.customInertia } : {})
    }
  } as Parameters<typeof resolveDhGroupInertia>[0]).annual.capacityDifference > 0
/** More heat stored over the year than over two weeks (Annexe III, equations 316 and 332). */
const storesOverYear = ({ installations, offices = [], building }: Ruled) =>
  offices.some(({ slowInertia }, at) => storesInOffice(slowInertia, groupsOf(building.zones)[at]?.group)) ||
  installations.some(({ house }) => {
    const { inertia } =
      (house as unknown as { dh?: { inertia?: Parameters<typeof resolveDhGroupInertia>[0] } }).dh ?? {}
    return inertia !== undefined && resolveDhGroupInertia(inertia).annual.capacityDifference > 0
  })
const rule = (there: boolean, words: string) => (there ? [words] : [])
type Zones = Building['zones']
const isOfHomes = ({ usage }: Zones[number]) =>
  usage === UsageType.SINGLE_FAMILY_HOUSE || usage === UsageType.COLLECTIVE_HOUSING
/** Homes have `betweenStoreys`, and in hotels, care homes and hospitals the heights stay within the lowest 3 m. */
const roofLeak = ({ building: { zones } }: Ruled) =>
  rule(
    zones.some(({ usage, infiltrationGeometry }) => !peopleSleepIn(usage) && (infiltrationGeometry?.hZone ?? 0) > 15),
    L(
      'La fuite d’air du toit est placée tout en haut de la zone. Le texte donne aussi une limite de 15 m, que suit le calcul selon le texte.',
      'The air leak of the roof stands at the very top of the zone. The text also gives a limit of 15 m, which the calculation by the text follows.'
    )
  )
const betweenStoreys = ({ building: { zones } }: Ruled) =>
  rule(
    // Hotels, care homes and hospitals follow the text, and where nobody sleeps the text lets it pass as well.
    zones.some(zone => isOfHomes(zone) && (zone.infiltrationGeometry?.hZone ?? 0) >= 3),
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
const blindKeepsU = ({
  building: {
    envelope: { windows }
  }
}: Ruled) =>
  rule(
    windows.some(isAutomaticBlind),
    L(
      'Un store vénitien automatique fermé ne retient pas la chaleur. Dans le texte, il isole un peu la fenêtre.',
      'An automatic Venetian blind that is down keeps no heat in. In the text it insulates the window a little.'
    )
  )
/** The two limits of automatic shutters that the file does not have. */
const shutterLimits = ({
  building: {
    zones,
    envelope: { windows }
  }
}: Ruled) =>
  windows
    .filter(({ gpmAutoController }) => gpmAutoController?.temperaturesAssumed)
    .slice(0, 1)
    .map(({ gpmAutoController: assumed }) => {
      const pair = (joint: string, { tophLimHighC, tophLimLowC }: { tophLimHighC?: number; tophLimLowC?: number }) =>
          `${tophLimHighC}\u00a0°C${joint}${tophLimLowC}\u00a0°C`,
        words = (joint: string) => [pair(joint, assumedShutterLimits), pair(joint, assumed!)]
      const [ours, text] = words(L(' et ', ' and ')),
        warm = !zones.some(isOfHomes)
          ? L(
              'le bâtiment compte comme chaud tant qu’il se rafraîchit',
              'the building counts as warm while it cools down'
            )
          : L('le logement compte comme chaud tant qu’il se rafraîchit', 'the home counts as warm while it cools down')
      return L(
        `Les limites des volets automatiques, que le fichier ne donne pas, sont supposées à ${ours}, sur la température de deux heures avant. Entre les deux, ${warm}. Le calcul selon le texte suppose ${text}, et l’état change seulement quand une limite est franchie.`,
        `The limits of the automatic shutters, which the file does not give, are assumed at ${ours}, on the temperature of two hours before. Between the two ${warm}. The calculation by the text assumes ${text}, and the state only changes when a limit is crossed.`
      )
    })
const isAutomaticBlind = ({ pmType, gpmControl }: Building['envelope']['windows'][number]) =>
  pmType === 'store_venitien' && gpmControl === 'auto'
const groupsOf = (zones: Zones) =>
  zones.flatMap(({ usage, groups: own }) => own?.map(group => ({ usage, group })) ?? [])
const heightOfFile = ({ building: { zones } }: Ruled) =>
  rule(
    groupsOf(zones).some(
      ({ usage, group: { openingStackHeight: height } }) =>
        usage === UsageType.SINGLE_FAMILY_HOUSE && height?.kind === 'GENERAL' && height.heightInFile !== undefined
    ),
    L(
      'La hauteur entre le bas et le haut des fenêtres ouvertes est celle du fichier. Dans le texte, elle est de 1,5 m jusqu’à 4 m.',
      'The height from the bottom to the top of the open windows is that of the file. In the text it is 1.5 m up to 4 m.'
    )
  )
/** Flats of a study file that says 1 for winter and 0 for summer. */
const crossedInFile = ({ building: { zones } }: Ruled) =>
  rule(
    zones.some(({ infiltrationGeometry }) => infiltrationGeometry?.crossedInFile),
    L(
      'Le vent traverse ces logements par les fuites d’air, comme le dit le fichier. Dans le texte, il ne les traverse pas, puisque le fichier dit aussi que l’air ne les traverse pas en été.',
      'The wind blows through these flats by the leaks, as the file says. In the text it does not, because the file also says that air cannot cross them in summer.'
    )
  )
/** Every building has lamps. */
const lampsNextHour = () => [
  L(
    'La chaleur des lampes arrive dans les pièces une heure plus tard. Le texte ne parle d’aucun retard.',
    'The heat of the lamps reaches the rooms one hour later. The text names no delay.'
  )
]
/** Every building has seasons. */
const seasonHour = () => [
  L(
    'Pendant l’heure d’été, les saisons de chauffage et de refroidissement commencent et finissent à 10 h. Le texte les fait changer à 9 h toute l’année.',
    'In summer time the heating and cooling seasons start and end at 10 h. The text has 9 h all year.'
  )
]
/** Whether a direction stands on a limit of a wind sector, as near as the calculation looks. */
const onSectorLimit = (direction: number) => Math.abs(direction / 45 - Math.round(direction / 45)) * 45 < 1e-4
/** A group that air crosses, with a window below 60° that opens and has a direction. */
const roofWindowsInWind = ({ building: { zones, envelope } }: Ruled) =>
  rule(
    groupsOf(zones).some(
      ({ usage, group }) =>
        (usage === UsageType.COLLECTIVE_HOUSING ? group.surventilationTraversant : isAlwaysCrossed(usage)) &&
        [
          ...envelope.windows.filter(({ groupId, type }) => groupId === group.id && type !== 'door'),
          ...(group.windowsToUnheatedSpaces ?? [])
        ].some(
          ({ aouvMaxFraction, inclination, orientation }) =>
            aouvMaxFraction! > 0 && inclination < 60 && orientation !== Orientation.HORIZONTAL
        )
    ),
    L(
      'Pour le vent, une fenêtre de toit compte du côté vers lequel elle est tournée. Dans le texte, elle est toujours à l’abri du vent.',
      'For the wind, a roof window counts on the side that it faces. In the text it is always sheltered from the wind.'
    )
  )
/** A group that air crosses, with a window on the limit of two wind sectors and one that does not stand at right angles to it. */
const sectorLimit = ({ building: { zones, envelope } }: Ruled) =>
  rule(
    groupsOf(zones).some(({ usage, group }) => {
      const crossed = usage === UsageType.COLLECTIVE_HOUSING ? group.surventilationTraversant : isAlwaysCrossed(usage)
      if (!crossed) return false
      const directions = [
        ...envelope.windows,
        ...(group.windowsToUnheatedSpaces ?? []).map(each => ({ ...each, groupId: group.id, type: undefined }))
      ].flatMap(({ groupId, type, aouvMaxFraction, inclination, orientation }) =>
        groupId === group.id &&
        type !== 'door' &&
        aouvMaxFraction! > 0 &&
        inclination >= 60 &&
        orientation !== Orientation.HORIZONTAL
          ? [
              orientationToRepositoryAzimuth(
                orientation as Parameters<typeof orientationToRepositoryAzimuth>[0]
              ) as number
            ]
          : []
      )
      return directions
        .filter(onSectorLimit)
        .some(limit => directions.some(other => Math.abs(Math.sin((2 * (other - limit) * Math.PI) / 180)) > 1e-5))
    }),
    L(
      'Pour le vent, une fenêtre orientée juste à la limite de deux secteurs compte avec les fenêtres de l’autre secteur que dans le texte.',
      'For the wind, a window that faces exactly the limit between two sectors counts with the windows of the other sector than in the text.'
    )
  )
const towardsUnheated = ({ building: { zones } }: Ruled) =>
  rule(
    groupsOf(zones).some(({ group }) => Boolean(group.windowsToUnheatedSpaces?.length)),
    L(
      'Les fenêtres qui s’ouvrent vers un local non chauffé rafraîchissent aussi. Dans le texte, seules celles qui donnent dehors comptent.',
      `Windows that open towards an unheated space cool ${zones.some(isOfHomes) ? 'the home' : 'the building'} too. In the text only those on the outdoors count.`
    )
  )
type Surface = Pick<Building['envelope']['walls'][number], 'declaredEffectiveBoundary' | 'opaqueSolar'>
/** Plants on a wall or roof, which then keeps the solar factors of the text. */
const planted = ({ building: { envelope } }: Ruled) =>
  [...envelope.walls, ...envelope.roofs].some(
    ({ declaredEffectiveBoundary, opaqueSolar }: Surface) =>
      declaredEffectiveBoundary?.factorSource === 'VEGETATED' ||
      (opaqueSolar?.exposure === 'EXTERIOR' && opaqueSolar.factorSource === 'VEGETATED')
  )
/** Trees do not count: the rule leaves them before the walls (AMB-365). */
const hasHorizon = (surface: Surface) =>
  [surface.declaredEffectiveBoundary, surface.opaqueSolar].some(
    each =>
      each &&
      'azimuthalMasks' in each &&
      each.azimuthalMasks.some(({ kind, horizon }) => kind !== 'deciduous' && horizon.some(degrees => degrees > 0))
  )
const sunOnBridges = ({ building: { envelope } }: Ruled) =>
  rule(
    envelope.linearThermalBridges.some(({ radiation }) => radiation?.mode === 'SIMPLIFIED'),
    L(
      'Les ponts thermiques sans orientation reçoivent le soleil d’une surface horizontale. Le texte les répartit entre quatre façades.',
      'Thermal bridges without an orientation get the sun of a horizontal surface. The text spreads them over four façades.'
    )
  )
const noHorizonOnWalls = ({ building: { envelope } }: Ruled) =>
  rule(
    [...envelope.walls, ...envelope.roofs].some(hasHorizon),
    L(
      'L’horizon ne fait de l’ombre qu’aux fenêtres et aux ponts thermiques. Dans le texte, il en fait aussi aux murs et au toit.',
      'The horizon shades only the windows and the thermal bridges. In the text it also shades walls and roof.'
    )
  )
const meetingRooms = ({ building: { zones } }: Ruled) =>
  rule(
    groupsOf(zones).some(
      ({ usage, group: { roomLighting } }) =>
        usage === UsageType.OFFICE &&
        roomLighting?.edition === 'FROM_MAY_2026' &&
        roomLighting.locals.some(({ type }) => type === 'MEETING_ROOM')
    ),
    L(
      'Une salle de réunion demande 500 lux, comme avant mai 2026. Le texte en imprime 50 depuis, probablement par erreur.',
      'A meeting room needs 500 lux, as before May 2026. The text prints 50 since then, probably by mistake.'
    )
  )
/** Rooms that daylight does not reach altogether, beside others that it does. A sports hall keeps the text, and so does a group with another room of large volume. */
const hasRoomsInTheDark = ({ building: { zones } }: Ruled) =>
  groupsOf(zones).some(({ usage, group: { roomLighting } }) => {
    const shares = roomLighting?.locals.map(({ daylightAccessRatio }) => daylightAccessRatio) ?? []
    return (
      !isSportsUse(usage) &&
      !hasLargeRoom(roomLighting?.locals ?? []) &&
      shares.some(share => share < 1) &&
      shares.some(share => share > 0)
    )
  })
const lightOfRooms = (study: Ruled) =>
  rule(
    hasRoomsInTheDark(study),
    L(
      'Quand le jour n’atteint qu’une partie des locaux, ceux qu’il éclaire en reçoivent davantage. Le texte partage la lumière une seule fois entre eux.',
      'Where daylight reaches only some of the rooms, those that it lights get more of it. The text shares the light among them only once.'
    )
  )
const hasShutters = ({ building: { envelope } }: Ruled) => envelope.windows.some(({ pmType }) => pmType !== undefined)
/** Offices often have fixed windows only. */
const hasOpenings = ({ building: { zones, envelope } }: Ruled) =>
  envelope.windows.some(({ type, aouvMaxFraction }) => type !== 'door' && (aouvMaxFraction ?? 0) > 0) ||
  groupsOf(zones).some(({ group }) => group.windowsToUnheatedSpaces?.some(each => each.aouvMaxFraction > 0))

const returnHome = (study: Ruled) =>
  rule(
    hasOpenings(study),
    L(
      'Au retour des occupants, si l’air intérieur se rafraîchit, les fenêtres s’ouvrent à moitié dès 23 °C et en grand dès 25 °C. Le texte ne dit rien du retour.',
      'When people come back and it is cooling down indoors, windows open halfway from 23 °C and fully from 25 °C. The text says nothing about the return.'
    )
  )
const windowsWhileHeating = (study: Ruled) =>
  rule(
    hasOpenings(study),
    L(
      'Pendant la saison de chauffage, tous les occupants ouvrent les fenêtres, dès 25 °C à l’intérieur. Dans le texte, une partie d’entre eux, dès 26 °C.',
      'In the heating season everybody who is there opens the windows, from 25 °C indoors. In the text some of them do, from 26 °C.'
    )
  )
/** In Bbio every building has both seasons. In Cep only a home with cooling. */
const windowsInBothSeasons = (study: Ruled, counts: boolean) =>
  rule(
    counts && hasOpenings(study),
    L(
      'Tant que le chauffage est permis, les fenêtres s’ouvrent comme en saison de chauffage, même si le refroidissement l’est aussi. Dans le texte, ce n’est le cas que sans refroidissement.',
      'As long as heating is allowed, windows open as in the heating season, even when cooling is allowed too. In the text they do so only without cooling.'
    )
  )

/** Homes, offices and higher education: other buildings keep the start of the text (bbio-comparison.ts). In Cep only a group with cooling or ceiling fans has that season. */
const startOfCooling = ({ building }: Ruled) =>
  rule(
    building.zones.some(({ usage }) => isCoolingStartCompared(usage)),
    L(
      'Il faut environ 50 °C·h de chaleur en trop en 27 jours pour que la saison de refroidissement commence. Dans le texte, 40 °C·h en quatre semaines suffisent.',
      'It takes about 50 °C·h of excess heat in 27 days for the cooling season to start. In the text 40 °C·h in four weeks are enough.'
    )
  )

/** Homes and the uses with rooms: those that take these two rules. */
const takesBoth = (zone: Zones[number]) => isOfHomes(zone) || hasSummer(zone.usage)
const startOfHeating = ({ building }: Ruled) =>
  rule(
    building.zones.some(takesBoth),
    L(
      'Pour remettre le chauffage en automne ou au printemps, chaque heure compte avec la température de l’heure d’avant. La somme garde ses deux premiers jours. Dans le texte, elle porte sur quatre semaines, et chaque heure compte avec sa propre température.',
      'To bring the heating back in autumn or in spring, each hour counts with the temperature of the hour before. The sum keeps its first two days. In the text it takes four weeks, and each hour counts with its own temperature.'
    )
  )

const densityOfAir = ({ building }: Ruled) =>
  rule(
    building.zones.some(takesBoth),
    L(
      'Le poids de l’air dehors et dans les pièces dépend de sa seule température. Dans le texte, il dépend aussi de son humidité : l’air humide est un peu plus léger.',
      'The weight of the air outdoors and in the rooms depends on its temperature alone. In the text it also depends on its humidity: moist air is a little lighter.'
    )
  )

/** A unit that blows air in and draws it out, in a home or in offices and teaching. */
const hasBalancedUnit = (study: Ruled) =>
  componentsOf(study).some(component => JSON.stringify(component).includes('"FIXED_RESIDENTIAL_DOUBLE_FLOW"')) ||
  (study.offices ?? []).some(({ ventilation }) => ventilation.unit !== 'NONE')
const blownAir = (study: Ruled) =>
  rule(
    hasBalancedUnit(study),
    L(
      'L’air soufflé par la centrale double flux garde le poids que la centrale lui donne. Dans le texte, les pièces le comptent avec un autre poids, un peu plus faible.',
      'Air that the balanced unit blows in keeps the weight that the unit gives it. In the text the rooms count it with another weight, a little lower.'
    )
  )
const evaporation = ({ offices = [] }: Ruled) =>
  rule(
    offices.some(({ ventilation }) => unitsOf(ventilation).some(unit => unit.evaporativeCooling !== 'NONE')),
    L(
      'L’eau qui s’évapore dans l’air extrait refroidit beaucoup plus que dans la réalité : cet air contiendrait plus d’eau que l’air ne peut en porter. Le DH est donc souvent bien plus bas que dans le texte. Ne comptez pas sur ce confort dans le bâtiment.',
      'Water that evaporates in the stale air cools far more than in reality: this air would hold more water than air can carry. So the DH is often far lower than in the text. Do not count on this comfort in the building.'
    )
  )
const exchangerInFrost = (study: Ruled) =>
  rule(
    componentsOf(study).some(
      component =>
        /"kind":"FIXED_RESIDENTIAL_DOUBLE_FLOW"/.test(JSON.stringify(component)) &&
        /"frostProtection":"NONE"/.test(JSON.stringify(component))
    ) ||
      (study.offices ?? []).some(({ ventilation }) =>
        unitsOf(ventilation).some(
          ({ exchanger, frostProtection }) => exchanger !== 'NONE' && frostProtection === undefined
        )
      ),
    L(
      'Même par grand froid, l’échangeur de la ventilation double flux continue de récupérer la chaleur. Dans le texte, un échangeur sans protection contre le gel s’arrête dès qu’il risque de givrer, et l’air neuf entre alors sans être préchauffé.',
      'The heat exchanger of the balanced ventilation goes on recovering heat however cold it is. In the text one without protection against frost stops as soon as it could freeze, and the fresh air then comes in without that heat.'
    )
  )
const extraAir = ({ offices = [] }: Ruled, holds: (unit: ReturnType<typeof unitsOf>[number]) => boolean) =>
  offices.some(({ ventilation }) => unitsOf(ventilation).some(unit => unit.extraVentilation !== 'NONE' && holds(unit)))
const exchangerStaysOn = (study: Ruled) =>
  rule(
    extraAir(study, ({ exchanger }) => exchanger !== 'NONE' && exchanger.bypass === 'NONE'),
    L(
      'L’échangeur de la centrale n’a pas de bypass : il continue pendant la surventilation et réchauffe l’air frais de la nuit. Dans le texte, la surventilation le met hors service.',
      'The heat exchanger of the unit has no bypass: it goes on during extra ventilation and warms the cool night air. In the text extra ventilation puts it out of use.'
    )
  )
const extraLeaks = (study: Ruled) =>
  rule(
    extraAir(study, ({ supply, extract }) =>
      [supply, extract].some(({ terminals }) => terminals.every(one => one.flowWhenEmpty === 0))
    ),
    L(
      'Pendant la surventilation, les conduits fuient aussi quand les pièces sont vides. Dans le texte, ils ne fuient pas quand la centrale serait sinon à l’arrêt.',
      'During extra ventilation the ducts also leak while the rooms are empty. In the text they do not leak when the unit would stand still otherwise.'
    )
  )
const noAssumedWater = ({ offices = [] }: Ruled) =>
  rule(
    offices.some(({ hotWater }) => hotWater?.kind === 'NONE_IN_THE_PROJECT'),
    L(
      'Le projet n’a pas d’eau chaude, et rien n’est compté pour elle. Le texte suppose de petits ballons électriques, qui chauffent aussi les pièces.',
      'The project has no hot water, and nothing is counted for it. The text assumes small electric tanks, which also warm the rooms.'
    )
  )

type Parts = typeof hasPart
/** What warms the rooms in the DH: in the heated volume, and no boiler behind a heat pump, which follows the text there. */
const warmsInDh: Parts = (study, fits) =>
  anywhere(
    [
      ...componentsOf(study).filter(part => !anywhere(part, ({ boilerBackup }) => boilerBackup !== undefined)),
      ...boilersOfOffices(study)
    ],
    part => part.location === 'HEATED_VOLUME' && fits(part)
  )
const waterAtFullLoad = (has: Parts) => (study: Ruled) =>
  rule(
    has(study, ({ kind, service }) => boilers.includes(kind) && service === 'HEATING_AND_ECS'),
    L(
      'Hors saison de chauffage, la chaudière fait l’eau chaude à pleine puissance, puis s’arrête. Dans le texte, elle tourne à puissance réduite et perd moins de chaleur.',
      'Outside the heating season the boiler makes hot water at full power and then rests. In the text it runs at part load and loses less heat.'
    )
  )
/** In the DH, `summer` says what it does to the figure: usually more, because that heat comes in warm weeks too. */
const heatOfBoiler = (has: Parts, summer?: 'IN_SUMMER') => (study: Ruled) =>
  rule(
    has(
      study,
      ({ kind, service, location }) =>
        (kind === 'NATURAL_GAS_CONDENSING_BOILER' || kind === 'WOOD_BOILER') &&
        service === 'HEATING_AND_ECS' &&
        location === 'HEATED_VOLUME'
    ),
    summer === undefined
      ? L(
          'Quand la chaudière fait l’eau chaude, une plus grande part de ses pertes réchauffe les pièces. Dans le texte, cette part est la même que pour le chauffage.',
          'When the boiler makes hot water, a larger part of its losses warms the rooms. In the text that part is the same as for the heating.'
        )
      : L(
          'Quand la chaudière fait l’eau chaude, même en été, une plus grande part de ses pertes réchauffe les pièces. Dans le texte, cette part est la même que pour le chauffage. Le DH est donc le plus souvent plus élevé que sans cette règle.',
          'When the boiler makes hot water, in summer too, a larger part of its losses warms the rooms. In the text that part is the same as for the heating. So the DH is usually higher than without this rule.'
        )
  )
const efficiencyOfBoiler = (has: Parts) => (study: Ruled) =>
  rule(
    has(study, ({ kind }) => kind === 'NATURAL_GAS_CONDENSING_BOILER'),
    L(
      'Le rendement de la chaudière suit un peu autrement la température de l’eau et la puissance. L’eau peut être aussi peu chaude que le fabricant l’indique. Dans le texte, elle a au moins 30 °C.',
      'The efficiency of the boiler follows the temperature of the water and the load a little differently. The water may be as cool as the maker states. In the text it has at least 30 °C.'
    )
  )

type Id = keyof typeof officialDifferences
/** The sentence of a rule, for a building in which it can change something, or the rule whose sentence says it too. */
type Said = ((study: Ruled) => readonly string[]) | { readonly saidWith: Id }
/**
 * Every rule of the calculation closest to official results, in the order of the page: first what tends to weigh most.
 * A test compares it with the register (official-differences.ts), so a new rule needs its sentence here.
 */
export const saidOf: Readonly<Record<Figure, Readonly<Partial<Record<Id, Said>>>>> = {
  bbio: {
    AIR_DENSITY_WITHOUT_HUMIDITY: densityOfAir,
    CROSSING_AS_ENTERED: crossedInFile,
    WINDOWS_ALL_YEAR: study =>
      rule(
        hasOpenings(study),
        L(
          'Les fenêtres peuvent s’ouvrir toute l’année contre la chaleur. Dans le texte, seulement en saison de refroidissement.',
          'Windows can be opened against the heat all year. In the text, only in the cooling season.'
        )
      ),
    WINDOWS_ON_RETURN: study =>
      rule(
        hasOpenings(study),
        L(
          'Au retour des occupants, si l’air intérieur se rafraîchit, les fenêtres s’ouvrent à moitié dès 23 °C et en grand dès 25 °C. Dans le texte, elles partent fermées.',
          'When people come back and it is cooling down indoors, windows open halfway from 23 °C and fully from 25 °C. In the text they start shut.'
        )
      ),
    WINDOWS_WITH_BOTH_SEASONS: study => windowsInBothSeasons(study, true),
    AIR_BETWEEN_STOREYS: betweenStoreys,
    ROOF_LEAK_AT_ZONE_HEIGHT: roofLeak,
    BRIDGE_HORIZONTAL_SUN: sunOnBridges,
    NO_HORIZON_ON_WALLS: noHorizonOnWalls,
    COOLING_START_THRESHOLD: startOfCooling,
    HEATING_START_SUM: startOfHeating,
    ASSUMED_SHUTTER_LIMITS: shutterLimits,
    ROOM_DAYLIGHT_DIVIDED_TWICE: lightOfRooms,
    MEETING_ROOM_AT_500_LUX: meetingRooms,
    BLIND_KEEPS_U_VALUE: blindKeepsU,
    ROOF_BY_SLOPE: study =>
      rule(
        underSlope(study.building),
        L(
          'Le vent agit sur le toit selon sa pente. Dans le texte, tout toit compte comme plat.',
          'The wind acts on the roof by its slope. In the text every roof counts as flat.'
        )
      ),
    HOUSE_HEIGHT_AS_ENTERED: heightOfFile,
    WINDOWS_TO_UNHEATED_SPACES: towardsUnheated,
    WIND_SECTOR_LIMIT: sectorLimit,
    ROOF_WINDOWS_IN_WIND_SECTORS: roofWindowsInWind,
    LAMPS_WARM_NEXT_HOUR: lampsNextHour,
    SEASON_AT_8_UTC: seasonHour
  },
  dh: {
    AIR_DENSITY_WITHOUT_HUMIDITY: densityOfAir,
    DOUBLE_FLOW_AIR_MASS: blownAir,
    EVAPORATION_AS_PRINTED: evaporation,
    EXCHANGER_WITHOUT_BYPASS_STAYS_ON: exchangerStaysOn,
    DUCTS_LEAK_IN_EXTRA_VENTILATION: extraLeaks,
    EXCHANGER_RUNS_IN_FROST: exchangerInFrost,
    NO_ASSUMED_HOT_WATER: noAssumedWater,
    CROSSING_AS_ENTERED: crossedInFile,
    AIR_BETWEEN_STOREYS: betweenStoreys,
    ROOF_LEAK_AT_ZONE_HEIGHT: roofLeak,
    OPAQUE_WINTER_FACTOR: study =>
      planted(study)
        ? [
            L(
              'Les murs et les toits sans plantes gardent en été leur facteur solaire d’hiver. Le texte leur donne celui d’été.',
              'Walls and roofs without plants keep their winter solar factor in summer. The text gives them that of summer.'
            )
          ]
        : [
            L(
              'Les murs et le toit gardent en été leur facteur solaire d’hiver. Le texte leur donne celui d’été.',
              'Walls and roof keep their winter solar factor in summer. The text gives them that of summer.'
            )
          ],
    WINDOW_FACTORS_BY_SEASON: study =>
      rule(
        study.building.envelope.windows.some(({ assembledSolarFactors: factors }) =>
          (['sw1', 'sw2', 'sw3'] as const).some(part => factors?.c?.[part] !== factors?.e?.[part])
        ),
        L(
          'Hors de l’été, les fenêtres gardent leur facteur solaire d’hiver. Le texte leur donne toute l’année celui d’été.',
          'Outside the summer, windows keep their winter solar factor. The text gives them that of summer all year.'
        )
      ),
    WINDOWS_AT_SETPOINT: study =>
      rule(
        hasOpenings(study),
        L(
          'Les fenêtres s’ouvrent à la même température après des jours chauds, la nuit aussi. Dans le texte, cette température monte.',
          'Windows open at the same temperature after hot days, also at night. In the text that temperature rises.'
        )
      ),
    WINDOWS_FOLLOW_NIGHT: { saidWith: 'WINDOWS_AT_SETPOINT' },
    WINDOWS_ON_RETURN: returnHome,
    WINDOWS_IN_HEATING_SEASON: windowsWhileHeating,
    SLOW_STORAGE_STANDS_STILL: study =>
      rule(
        storesOverYear(study),
        L(
          'La masse qui stocke la chaleur sur l’année suit une température presque fixe dès la fin de janvier. Dans le texte, elle suit la moyenne des deux dernières semaines.',
          'What stores heat over the year follows a temperature that hardly moves from late January on. In the text it follows the mean of the last two weeks.'
        )
      ),
    BRIDGE_HORIZONTAL_SUN: sunOnBridges,
    NO_HORIZON_ON_WALLS: noHorizonOnWalls,
    FANS_AT_SETPOINT: study =>
      rule(
        hasFans(study),
        L(
          'Les brasseurs d’air réglés à la main ou par un thermostat démarrent à la même température après des jours chauds. Dans le texte, elle monte aussi.',
          'Ceiling fans worked by hand or by a thermostat start at the same temperature after hot days. In the text it rises as well.'
        )
      ),
    SHUTTER_DAY_ENDS_AT_21_UTC: study =>
      rule(
        hasShutters(study),
        L(
          'Pour les volets, la journée se termine à 22 h, ou à 23 h en été. Dans le texte, elle se termine à minuit.',
          'For the shutters the day ends at 22:00, or at 23:00 in summer. In the text it ends at midnight.'
        )
      ),
    ASSUMED_SHUTTER_LIMITS: shutterLimits,
    BLIND_AS_IN_BBIO: study =>
      rule(
        study.building.envelope.windows.some(isAutomaticBlind),
        L(
          'En été, les stores vénitiens automatiques marchent comme pour le Bbio, lames à 45° ou selon le soleil. Dans le texte, les lames sont fermées, et les occupants baissent plus de stores au soleil.',
          'In summer automatic Venetian blinds work as for Bbio, with slats at 45° or following the sun. In the text the slats are closed, and people lower more blinds in the sun.'
        )
      ),
    ROOM_DAYLIGHT_DIVIDED_TWICE: lightOfRooms,
    MEETING_ROOM_AT_500_LUX: meetingRooms,
    BLIND_KEEPS_U_VALUE: blindKeepsU,
    HOUSE_HEIGHT_AS_ENTERED: heightOfFile,
    WINDOWS_TO_UNHEATED_SPACES: towardsUnheated,
    WIND_SECTOR_LIMIT: sectorLimit,
    ROOF_WINDOWS_IN_WIND_SECTORS: roofWindowsInWind,
    LAMPS_WARM_NEXT_HOUR: lampsNextHour,
    HOT_WATER_AT_FULL_LOAD: waterAtFullLoad(warmsInDh),
    BOILER_HEAT_BY_SERVICE: heatOfBoiler(warmsInDh, 'IN_SUMMER'),
    BOILER_EFFICIENCY_IN_USE: efficiencyOfBoiler(warmsInDh),
    SEASON_AT_8_UTC: seasonHour
  },
  cep: {
    NO_ASSUMED_HOT_WATER: noAssumedWater,
    AIR_BETWEEN_STOREYS: betweenStoreys,
    ROOF_LEAK_AT_ZONE_HEIGHT: roofLeak,
    AIR_DENSITY_WITHOUT_HUMIDITY: densityOfAir,
    DOUBLE_FLOW_AIR_MASS: blownAir,
    EVAPORATION_AS_PRINTED: evaporation,
    EXCHANGER_WITHOUT_BYPASS_STAYS_ON: exchangerStaysOn,
    DUCTS_LEAK_IN_EXTRA_VENTILATION: extraLeaks,
    EXCHANGER_RUNS_IN_FROST: exchangerInFrost,
    WINDOWS_FOLLOW_NIGHT: study =>
      rule(
        hasOpenings(study),
        L(
          'La nuit aussi, les fenêtres suivent la température intérieure. Dans le texte, elles gardent leur position du soir.',
          'Windows follow the indoor temperature at night too. In the text they keep their position of the evening.'
        )
      ),
    BRIDGE_HORIZONTAL_SUN: sunOnBridges,
    COOLING_START_THRESHOLD: startOfCooling,
    HEATING_START_SUM: startOfHeating,
    SUMMER_SEASON_WITHOUT_COOLING: study =>
      rule(
        study.building.zones.some(zone => isOfHomes(zone) && !zone.isCooled) && hasShutters(study),
        L(
          'Un logement sans climatisation a lui aussi une saison d’été, où ses volets et stores servent comme en été. Dans le texte, il n’en a pas.',
          'A home without cooling has a summer season too, in which its shutters and blinds are used as in summer. In the text it has none.'
        )
      ),
    WINDOWS_ON_RETURN: returnHome,
    WINDOWS_IN_HEATING_SEASON: windowsWhileHeating,
    WINDOWS_WITH_BOTH_SEASONS: study =>
      windowsInBothSeasons(
        study,
        study.building.zones.some(zone => isOfHomes(zone) && zone.isCooled)
      ),
    NO_HALL_LIGHT: study =>
      rule(
        study.building.zones.some(({ usage }) => usage === UsageType.COLLECTIVE_HOUSING),
        L(
          'L’éclairage des couloirs et des escaliers n’est pas compté. Le texte le compte.',
          'The light of halls and stairs is not counted. The text counts it.'
        )
      ),
    EQUIPMENT_FOLLOWS_AT_ONCE: () => [
      L(
        'Le chauffage suit le début et la fin de la saison dans l’heure. Dans le texte, il attend le lendemain.',
        'The heating follows the start and the end of the season within the hour. In the text it waits for the next day.'
      )
    ],
    HOT_WATER_AT_FULL_LOAD: waterAtFullLoad(hasPart),
    BOILER_HEAT_BY_SERVICE: heatOfBoiler(hasPart),
    BOILER_EFFICIENCY_IN_USE: efficiencyOfBoiler(hasPart),
    BOILER_ELECTRICITY_ON_ONE_LINE: study =>
      rule(
        hasPart(study, ({ kind }) => boilers.includes(kind)),
        L(
          'L’électricité de la chaudière suit une seule droite, du repos à la pleine puissance. Dans le texte, elle suit deux droites, qui se rejoignent à charge partielle.',
          'The electricity of the boiler follows one line, from rest to full power. In the text it follows two, which meet at part load.'
        )
      ),
    WOOD_BOILER_LOSS_OF_2012: study =>
      rule(
        hasPart(
          study,
          ({ kind, standbyLoss }) =>
            kind === 'WOOD_BOILER' && (standbyLoss as { status?: string } | undefined)?.status === 'SOURCE_DEFAULT'
        ),
        L(
          'Une chaudière bois sans perte déclarée au repos prend celle de la méthode de 2012. Dans le texte, cette perte est nettement plus grande.',
          'A wood boiler without a declared loss at rest takes that of the method of 2012. In the text this loss is much larger.'
        )
      ),
    WOOD_BOILER_IN_USE_OF_2012: study =>
      rule(
        hasPart(study, ({ kind }) => kind === 'WOOD_BOILER'),
        L(
          'Les pertes d’une chaudière bois et le bois qu’elle brûle se calculent comme dans la méthode de 2012. Il lui faut le plus souvent un peu moins de bois que dans le texte.',
          'The losses of a wood boiler and the wood that it burns are calculated as in the method of 2012. It usually needs a little less wood than in the text.'
        )
      ),
    GAS_HEATER_WITHOUT_DEFAULT_LOSS: study =>
      rule(
        hasUnknownLoss(study),
        L(
          'Un chauffe-eau à gaz sans donnée du fabricant ne perd rien au repos. Dans le texte, il perd 1,5 % de sa puissance.',
          'A gas water heater without data of its maker loses nothing at rest. In the text it loses 1.5 % of its power.'
        )
      ),
    TANK_REFILLED_COLD: study =>
      rule(
        hasLoop(study),
        L(
          'Seule l’eau froide remplace l’eau chaude puisée dans le ballon. Dans le texte, elle se mélange au retour de la boucle.',
          'Only cold water replaces the hot water drawn from the tank. In the text it mixes with what comes back from the loop.'
        )
      ),
    TANK_EXCHANGER_BY_WHAT_IS_OWED: study =>
      rule(
        hasTankWithExchanger(study),
        L(
          'La chaleur que le ballon doit encore compte comme de l’eau puisée, et la boucle prend ce qu’il peut donner. Dans le texte, elle reçoit tout ou rien.',
          'The heat that the tank still owes counts as water drawn, and the loop takes what the tank can give. In the text the loop gets all of its heat or none.'
        )
      ),
    DRAW_BY_THE_SECOND_TANK: study =>
      rule(
        hasLargerSecondTank(study),
        L(
          'L’eau chaude sort des deux ballons par quarts du second. Dans le texte, elle sort par quarts du plus petit.',
          'Hot water leaves the two tanks in steps of a quarter of the second one. In the text a step is a quarter of the smaller one.'
        )
      ),
    TANK_ROOM_20C: study =>
      rule(
        hasHeaterIndoors(study) || hasElectricTankIndoors(study),
        L(
          'L’air autour du ballon d’eau chaude est à 20 °C. Dans le texte, il est à 23 °C.',
          'The air around the hot water tank is at 20 °C. In the text it is at 23 °C.'
        )
      ),
    HOT_WATER_TIME_PER_MACHINE: study =>
      rule(
        sharesHour(study),
        L(
          'Le temps que les pompes à chaleur passent à l’eau chaude est multiplié par leur nombre, et le chauffage a le reste de l’heure. Dans le texte, ce temps compte une fois.',
          'The time that the heat pumps spend on hot water is multiplied by their number, and the heating gets the rest of the hour. In the text that time counts once.'
        )
      ),
    SMALL_HEAT_PUMP_IN_FROST: study =>
      rule(
        hasUnknownFrost(study),
        L(
          'À −7 °C, une pompe à chaleur aux performances inconnues garde 60 % de son COP à 7 °C. Dans le texte, elle en garde 50 %.',
          'At −7 °C a heat pump of unknown performance keeps 60 % of its COP at 7 °C. In the text it keeps 50 %.'
        )
      ),
    STANDBY_OF_COOLING_MODE: study =>
      rule(
        restsByCooling(study),
        L(
          'Au repos en saison de refroidissement, la pompe à chaleur réversible consomme selon sa puissance en froid. Dans le texte, selon sa puissance en chaud.',
          'At rest in the cooling season the reversible heat pump uses electricity by its cooling power. In the text, by its heating power.'
        )
      ),
    PANEL_TILT_AS_RADIANS: study =>
      rule(
        hasPanels(study),
        L(
          'Les panneaux solaires sont un peu plus chauds et leur onduleur donne un peu moins à faible charge que dans le texte.',
          'The solar panels are a little warmer, and their inverter gives a little less at low load, than in the text.'
        )
      ),
    INVERTER_CURVE_POINTS: { saidWith: 'PANEL_TILT_AS_RADIANS' },
    LIFT_TRIPS: study =>
      rule(
        hasLift(study),
        L(
          'Les trajets d’un ascenseur sont plus courts quand il dessert plus de deux étages au-dessus du niveau le plus bas. Dans le texte, ils s’allongent avec le nombre d’étages.',
          'The trips of a lift are shorter when it serves more than two floors above the lowest stop. In the text they become longer with the number of floors.'
        )
      ),
    CAR_PARK_DETECTED_ALL_DAY: study =>
      rule(
        detectsInPart(study),
        L(
          'La détection de présence règle l’éclairage du parking à toute heure. Dans le texte, elle ne le règle qu’aux heures données.',
          'Presence detection controls the light of the car park at every hour. In the text it does so in the given hours only.'
        )
      ),
    ROOM_DAYLIGHT_DIVIDED_TWICE: lightOfRooms,
    MEETING_ROOM_AT_500_LUX: meetingRooms,
    ASSUMED_SHUTTER_LIMITS: shutterLimits,
    HOUSE_HEIGHT_AS_ENTERED: heightOfFile,
    WINDOWS_TO_UNHEATED_SPACES: towardsUnheated,
    WIND_SECTOR_LIMIT: sectorLimit,
    ROOF_WINDOWS_IN_WIND_SECTORS: roofWindowsInWind,
    LAMPS_WARM_NEXT_HOUR: lampsNextHour,
    SEASON_AT_8_UTC: seasonHour
  }
}
/** The rules that change something in this building, each with what the text says. */
export function rulesFor(fig: Figure, study: Ruled): readonly string[] {
  const { zones } = study.building,
    // The DH and the Cep of offices and teaching take only the rules that are marked for them.
    without = fig !== 'bbio' && !zones.some(isOfHomes),
    taken = (id: Id) => !without || isForOffices(id, fig),
    said = (Object.entries(saidOf[fig]) as [Id, Said][]).flatMap(([id, words]) =>
      'saidWith' in words || !taken(id) ? [] : words(study)
    )
  return fig === 'cep'
    ? [
        ...said,
        ...rule(
          zones.some(({ isCooled }) => !isCooled),
          L(
            'Un DH de plus de 350 °C·h ajoute du froid au Cep, et ce DH change avec les règles lui aussi.',
            'A DH above 350 °C·h adds cooling to Cep, and that DH changes with the rules too.'
          )
        )
      ]
    : said
}
