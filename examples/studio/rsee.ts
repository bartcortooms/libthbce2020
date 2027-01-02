// Open a study exported by an RE2020 tool (RSEE, XML). The file is read on this device, one
// house of it becomes a declaration, and the import report says what was kept.
import { howDhCounts } from './offices.ts'
import { comparedOf, isUncompared, useWords, withoutHomes, wordsOfUsage } from './use-words.ts'
import { flatsOf, groupsIn, hasLift, inParts, isHouse } from './home-words.ts'
import { nearestOf, printedParts } from './parts.ts'
import {
  bioclimaticDeclaration,
  exportRsee,
  inspectRsee,
  RseeExportError,
  siteOf,
  teachingClimate
} from '../../dist/index.js'
import { useState } from 'preact/hooks'
import { h, part } from './live.ts'
import { fold } from './controls.ts'
import { L, fixed, n, upper } from './i18n.ts'
import { rules } from './rules.ts'
import { lowering } from './weather.ts'
import { loweredIn, loweredWords, toTheError } from './lowered-weather.ts'
import { refusedValue } from './messages.ts'
import { onScreen } from './house-list.ts'
import { describe, state } from './store.ts'
import { isExpanded, prepare } from './compile.ts'
import { computed } from './figures.ts'
import { noteWords } from './study-notes.ts'
import { assumedBlinds, isMixed, readHouse, readNext, standingOf, usesIn, withMixed } from './study-read.ts'
import { amongUses, areaOfPart, bbioOfBuilding, besideOf, listOf, useNames, useOf, usesOf } from './uses.ts'
import type { CalculatedBbio, Use } from './uses.ts'
import type {
  BioclimaticDeclaration,
  RseeBuilding,
  RseeExportNote,
  RseeFileResults,
  RseeImportReport,
  RseeNote,
  RseeUnrecognised
} from '../../dist/index.js'
import { airCrossesInWinter } from '../../dist/method/core/ventilation/infiltration-calculator.js'
import type { Child } from './dom.ts'
import { isDeclaration } from './house-kind.ts'
import type { Declared, Figure, Inputs, OpenedStudy, Rules, Supplied } from './types.ts'
import type { Need } from './accounts.ts'

/** The study of the house on screen. Each opened house keeps its own. */
const current = () => onScreen().study

type Building = BioclimaticDeclaration['building']
/** A line of the report. What its wording needs is taken from the building it was made into. */
type Note = Pick<RseeNote, 'code' | 'count' | 'message'>
type Effect = Pick<RseeNote, 'effect' | 'direction'>

const floorOf = (groups: Building['zones'][number]['groups']) => groups.reduce((sum, { area }) => sum + area, 0)
/** What is said of each zone, one after another. */
const ofZones =
  (words: (zone: Building['zones'][number]) => string) =>
  ({ zones }: Building) =>
    zones.map((zone, i) => (zones.length > 1 ? `Zone ${i + 1} : ` : '') + words(zone)).join(' ')
// French wording of the library's report lines, by code. Values come from the declaration.
const french: Record<string, ((building: Building) => string) | undefined> = {
  SITE: ({ location }) => `Département ${location.department}, donc zone climatique ${location.climateZone}.`,
  TWO_ZONES: () =>
    'Le bâtiment est décrit en deux zones. Le calcul Th-B donne à chacune ses températures, son air et ses saisons, car rien ne les relie (AMB-197). Le Bbio du bâtiment est la somme de leurs besoins sur toute la surface habitable.',
  ZONES_JOINED: () =>
    'Le fichier décrit deux zones que l’air traverse de la même façon. La méthode ne met des logements collectifs en deux zones que si l’air peut traverser l’une et pas l’autre en hiver (annexe III, p. 69 et 143). Elles sont donc calculées comme les groupes d’une seule zone, qui partagent leur air. Les résultats du fichier ne le font pas : un petit écart est attendu (AMB-235).',
  GROUP: ofZones(({ groups, usage, ...zone }) =>
    groups
      .map(
        (group, i) =>
          (groups.length > 1 ? `Groupe ${i + 1} : ` : '') +
          `Surface ${wordsOfUsage(usage) ? 'utile' : 'habitable'} ${n(group.area, 2)} m², volume ${n(group.volume, 1)} m³, inertie quotidienne, perméabilité Q4Pa-surf de la zone ${n(zone.effectiveQ4PaSurf, 2)} m³/(h·m²), débit d’hygiène conventionnel, hauteur d’ouverture et hauteur de zone.`
      )
      .join(' ')
  ),
  SEVERAL_GROUPS: ofZones(({ groups }) =>
    groups.length < 2
      ? 'un seul groupe.'
      : `${groups.length} groupes, chacun avec ses températures, partagent l’air d’une zone. Elle a une seule pression intérieure, et l’air passe d’un groupe à l’autre par un hall (annexe III, § 5.5.3).`
  ),
  HALL_GROUP: building =>
    withoutHomes({ building })
      ? 'Un groupe est marqué dans le fichier comme le hall de la zone, et l’air des autres groupes passe par lui. Le texte parle d’un espace de circulation (annexe III, § 5.5.3.1). Ses occupants, ses lampes et son débit suivent l’usage de la zone, comme pour les autres groupes (AMB-470).'
      : 'Un groupe est marqué dans le fichier comme le hall de la zone, et l’air des autres groupes passe par lui. Le texte parle d’un espace de circulation (annexe III, § 5.5.3.1). Si ce groupe contient des logements, c’est peut-être une erreur de l’étude (AMB-215).',
  SEVERAL_DWELLINGS: ofZones(
    ({ dwellingInfo, usage, groups }) =>
      `${dwellingInfo!.numberOfDwellings} logements décrits ensemble, en une zone et ${groups.length > 1 ? `${groups.length} groupes` : 'un groupe'}. Ils sont calculés ensemble : les résultats sont ceux de l’ensemble et non d’un logement. L’occupation vient de leur nombre et de leur surface moyenne, ${n(floorOf(groups) / dwellingInfo!.numberOfDwellings, 1)} m² (annexe III, ${usage === 2 ? 'éq. 33 à 36, dont un dixième pour la circulation' : 'éq. 32'}).`
  ),
  FLATS: ofZones(
    ({ groups, infiltrationGeometry }) =>
      `Logements collectifs. Le fichier dit s’ils ont des ouvertures sur plusieurs côtés : ${infiltrationGeometry!.winterTraversant ? 'oui' : 'non'} en hiver, ${[...new Set(groups.map(group => (group.surventilationTraversant ? 'oui' : 'non')))].join(' ou ')} pour aérer en été. La méthode laisse ce choix à l’étude (annexe III, tableaux 22 et 43).`
  ),
  PERMEABILITY_DEFAULT: () =>
    'Le fichier demande la perméabilité par défaut de la méthode, et non une valeur mesurée : 0,6 m³/(h·m²) pour une maison, 1 pour des logements collectifs, 3 pour un commerce, une aérogare ou une industrie et 1,7 pour les autres usages lus ici (annexe III, § 5.6.3.3.3, tableau 30, AMB-572). Une valeur écrite à côté n’est pas utilisée.',
  PROTECTION_AIR_CLASS: () =>
    'Volets ou stores dont le fichier donne la classe de passage d’air 5, celle d’une fenêtre sans protection. Ils sont calculés avec la classe la plus ouverte d’une protection, qui laisse passer 75 % de l’air une fois fermée (annexe III, tableau 40, AMB-600).',
  PERMEABILITY_SAMPLING: () =>
    'Perméabilité mesurée par échantillonnage : la valeur saisie est multipliée par 1,2, comme le fait la méthode (annexe III, § 5.6.3.3.3).',
  FAR_MASKS: () =>
    'Masques lointains : les 36 hauteurs des secteurs de la figure 10 (annexe III). Les arbres font de l’ombre tant qu’ils ont des feuilles.',
  FLAT_BAY_HORIZON: () =>
    'Fenêtres à plat avec un horizon qui n’est pas le même tout autour : ses 36 secteurs se comptent à partir de l’orientation que le fichier donne à la fenêtre, comme pour les toits plats (annexe III, figure 10 et p. 233, note 2, AMB-440).',
  OPAQUE: () =>
    'Murs, toitures et planchers : surface, orientation, inclinaison, U et facteurs solaires d’été et d’hiver. Un plancher sur terre-plein est porté par son U équivalent, comme dans le fichier.',
  NO_AREA: () =>
    'Murs, toitures, planchers ou fenêtres de 0 m². Ils ne perdent pas de chaleur et ne laissent entrer ni soleil, ni lumière, ni air : les laisser de côté ne change aucun résultat (AMB-441).',
  NOISE_CLASS_UNUSED: () =>
    'Fenêtres qui ne s’ouvrent pas, sans classe de bruit 1, 2 ou 3. Cette classe décide seulement jusqu’où les occupants ouvrent une fenêtre (annexe III, tableau 42) : elle ne change donc rien ici (AMB-446).',
  TILT_ROUNDED: () =>
    'Parois ou fenêtres dont l’inclinaison dépasse d’un demi-degré au plus la verticale ou l’horizontale. Nous le lisons comme un arrondi et prenons 0°, 90° ou 180° (AMB-448).',
  BUFFER_SURFACES: () => 'Parois donnant sur un local non chauffé, avec son coefficient de réduction b et sans soleil.',
  BAYS: () =>
    'Baies : surface, orientation, inclinaison, U (annexe III, éq. 207 entre 30° et 60°), facteurs solaires d’hiver et d’été, transmission lumineuse, part ouvrable et classe de bruit.',
  PROTECTIONS: () =>
    'Volets et stores enroulables : U fermé, facteurs solaires, transmission lumineuse et classe de passage d’air.',
  VENETIAN_BLINDS: () =>
    'Stores vénitiens manuels : U fermé, classe de passage d’air, et facteurs solaires et lumineux des lames à 45° pour le Bbio et le Cep, et fermées pour le DH (annexe III, § 5.10.3.6.2).',
  AUTOMATIC_VENETIAN_BLINDS: () =>
    'Stores vénitiens automatiques : U fermé, classe de passage d’air, horloge et seuils de lumière et de vent, avec la matrice de fermeture de la figure 46 (annexe III), et facteurs solaires et lumineux des lames qui suivent le soleil ou restent à 45° pour le Bbio et le Cep, et fermées pour le DH (§ 5.9.3.4.3.1 et 5.10.3.6.2).',
  AUTOMATIC_PROTECTIONS: () =>
    'Gestion automatique des volets et stores enroulables : type d’horloge, détecteur de présence de la dérogation manuelle et réglages de l’automate, avec la matrice de fermeture conventionnelle (annexe III, figure 44).',
  NEAR_MASKS: () => 'Débords et joues des baies et des murs.',
  GLARE_SCREENS: () =>
    'Écrans intérieurs contre l’éblouissement, derrière un volet ou un store : ils ne changent que la lumière (annexe III, § 5.9.3.5).',
  SUNLIT_SPACE: () =>
    'Un local non chauffé où le soleil entre, comme une véranda : son sol, ses parois extérieures avec leur vitrage, leurs masques et leurs ouvertures, et ce qui donne sur lui dans le bâtiment. Il a sa propre température à chaque heure et part de 10 °C (annexe III, § 5.3 et 5.4). Ce qui donne sur lui perd sa chaleur vers lui et reçoit le soleil à travers son vitrage. Les baies qui donnent sur lui ne sont pas parmi celles que les occupants ouvrent sur l’extérieur (§ 5.13.1).',
  SUNLIT_SPACE_AIR: () =>
    'Le fichier ne donne pas de débit d’air supérieur à 0 pour un local non chauffé où le soleil entre, ouvertures fermées. Il a le débit par défaut de la méthode : 1 m³/h par m² de son sol (annexe III, p. 126, AMB-246).',
  SUNLIT_SPACE_BLINDS: () =>
    'Un local non chauffé où le soleil entre, sans stores d’après le fichier (Is_Protected 0, annexe III, tableau 15), bien que son vitrage ait d’autres facteurs avec stores. Il est calculé sans stores et ces facteurs ne servent pas.',
  SUNLIT_SPACE_FLOOR: () =>
    'Un local non chauffé où le soleil entre, avec un sol de 0 m² (A_et). Il ne perd rien par un sol et ne stocke pas de chaleur, car la méthode compte sa capacité thermique par m² de sol (annexe III, éq. 115, 116 et 125, AMB-605). Sa température est celle du bilan de chaque heure. Si le fichier ne lui donne pas non plus de débit d’air, aucun air n’entre quand ses ouvertures sont fermées.',
  SUNLIT_SPACE_FACE_DOWN: () =>
    'Des parois extérieures d’un local non chauffé où le soleil entre sont tournées vers le bas, au-dessus de l’air libre. La méthode ne leur donne ni soleil direct, ni diffus, ni réfléchi (annexe III, éq. 7 à 10) : elles ne font que perdre de la chaleur. Le tableau 14 s’arrête à 90°, et le calcul du soleil à 180° (AMB-605).',
  SUNLIT_SPACE_UNUSED: () =>
    'Champs d’un local non chauffé où le soleil entre dont la méthode ne se sert pas : son volume, et la place et la limite de vent de stores qu’il n’a pas.',
  BRIDGES: () =>
    'Ponts thermiques linéiques : longueur, ψ, facteurs solaires et, s’ils sont donnés, orientation et inclinaison.',
  ALTITUDE_CLASS: ({ location }) =>
    `Le fichier ne donne qu’une classe d’altitude. La déclaration utilise ${location.altitude} m, la hauteur à laquelle la méthode corrige cette classe.`,
  LATER_PERMIT: () =>
    'Le permis est postérieur au 30 avril 2026. Les valeurs U, les ponts thermiques et l’inertie sont pris tels quels : le fichier ne dit pas s’ils suivent les règles Th-Bat du 29 avril 2026, et nous ne l’avons pas vérifié.',
  GREEN_SURFACE: () =>
    'Parois végétalisées dont le fichier ne donne pas la saison : portées toute l’année avec leur facteur solaire ordinaire. La méthode en utilise un autre pendant la période de végétation (annexe III, éq. 292-293).',
  WINTER_TRAVERSANCE: ({ zones: [{ usage }] }) =>
    `${airCrossesInWinter(usage) ? `Le fichier déclare la zone non traversante en hiver. La méthode fixe ${wordsOfUsage(usage) ? 'ce bâtiment comme traversant' : 'une maison individuelle comme traversante'}` : 'Le fichier déclare la zone traversante en hiver. La méthode fixe ce bâtiment comme non traversant'} (annexe III, tableau 22) : c’est ce que porte la déclaration.`,
  WINTER_CROSSING_CONTRADICTED: () =>
    'Le fichier dit que l’air traverse ces logements en hiver (Is_Traversant 1) mais pas en été (Delta_trav_surv 0). La méthode ne permet le premier qu’avec le second, et prend 0 sinon (annexe III, § 5.6.3.1.3, p. 143). L’air ne les traverse donc en aucune saison (AMB-285). Le Bbio et le DH au plus près des résultats officiels gardent le 1 du fichier pour l’hiver (AMB-627).',
  BRIDGE_SPACE_MISSING: () =>
    'Ponts thermiques qui nomment un local non chauffé que le bâtiment n’a pas. Seul un tel local réduit la perte d’un pont thermique (annexe III, § 5.18.2, p. 295) : ils comptent donc comme donnant sur l’extérieur, avec b = 1. Si le local existe, ils perdent moins de chaleur que dans ce calcul (AMB-241).',
  AIRTIGHTNESS_MEAN: ofZones(
    zone =>
      `Perméabilité ${n(zone.effectiveQ4PaSurf, 2)} m³/(h·m²). La méthode en veut une seule par zone (annexe III, tableau 21, p. 138). Quand les groupes d’une zone en ont plusieurs dans le fichier, c’est leur moyenne selon la surface des murs, toitures et fenêtres (éq. 2400, p. 1361, AMB-242).`
  ),
  OPENING_HEIGHT_LIMIT: () =>
    'La hauteur entre le bas de l’ouverture la plus basse et le haut de la plus haute dépasse 15 m dans le fichier. La méthode ne laisse pas saisir plus de 15 m (annexe III, § 5.13.3.2.3, p. 266) : c’est la valeur utilisée. Il s’agit de la hauteur dans un même logement, ou dans un même local de grande hauteur. Celle d’un bâtiment a pu être saisie par erreur (AMB-442).',
  PERMEABILITY_FLAGS: () =>
    'La perméabilité est marquée comme mesurée avant des travaux restant à faire. La méthode l’augmente alors de 0,3 m³/(h·m²) (annexe III, § 5.6.3.3.3). Ce n’est pas appliqué : le Q4Pa-surf est repris tel que saisi.',
  OPENING_RATIO_DEFAULT: () =>
    'Baies dont le ratio d’ouverture est marqué comme un défaut : le ratio du tableau 44 de l’annexe III pour leur type d’ouvrant est utilisé, et non celui écrit à côté (AMB-179). Le tableau ne compte pas une partie fixe de la baie.',
  OFFICE_ROOMS: ({ zones: [{ usage }] }) =>
    `Les locaux du bâtiment, parmi ceux que la méthode donne à son usage (${wordsOfUsage(usage)!.rooms}), avec leur part de la surface et celle qui reçoit la lumière du jour. Le Bbio est calculé avec un éclairage conventionnel : les lampes et les commandes du projet n’y comptent pas (annexe III, § 7.1.3.1, p. 481).`,
  OFFICE_AIRFLOW: () =>
    'La ventilation conventionnelle du Bbio suit la surface utile (annexe III, éq. 399, 402, 405 et 408 et tableau 56-1, p. 334). Le fichier a les mêmes débits.',
  OFFICE_AIRFLOW_DIFFERS: () =>
    'La ventilation conventionnelle du Bbio suit la surface utile (annexe III, éq. 399, 402, 405 et 408 et tableau 56-1, p. 334). Le fichier a d’autres débits, qui ne sont pas utilisés (AMB-361).',
  HALL_WINDOWS: () =>
    'Ce que chaque fenêtre éclaire, d’après le fichier : la salle de sport, l’aire de vente de plus de 300 m² ou l’aire de production, de façon uniforme ou non, ou les autres locaux. La lumière du jour ne passe pas de l’une aux autres (annexe III, tableau 35 et éq. 783 et 784, AMB-501 et AMB-505).',
  NO_LARGE_ROOM: () =>
    'Des fenêtres que le fichier donne à un grand volume, dans un groupe sans aire de vente de plus de 300 m² ni aire de production. Elles éclairent ici ses autres locaux : seules de telles aires sont un grand volume dans un commerce ou une industrie (annexe III, p. 482, AMB-665 et AMB-671).',
  HALL_WITHOUT_DAYLIGHT: () =>
    'Une salle de sport, une aire de vente de plus de 300 m² ou une aire de production qu’aucune fenêtre n’éclaire, d’après le fichier. Ses lampes restent donc allumées tant qu’il y a du monde. Si elle a des fenêtres, le fichier les a mal rangées et ce Bbio est trop haut (AMB-505).',
  LIGHT_SHARES: () =>
    'La somme des parts de surface des locaux éclairés n’est pas exactement 100 %. Chaque part est prise telle quelle. La méthode additionne les locaux et ne dit pas quoi faire d’un écart (annexe III, éq. 787, AMB-362).',
  // The comparisons with other studies are told in the words that stand beside the figures.
  OFFICE_GROUPS_NOT_COMPARED: building => comparedOf({ building }, 'bbio')?.few ?? '',
  TEACHING_ONE_STUDY: building => comparedOf({ building }, 'bbio')?.few ?? '',
  SCHOOL_NOT_COMPARED: building =>
    (comparedOf({ building }, 'bbio')?.few ?? '') +
    ' Les numéros de ses locaux sont lus dans l’ordre des scénarios conventionnels, qu’aucun fichier n’a encore confirmé (AMB-471 et AMB-473).',
  USE_NOT_COMPARED: building =>
    (comparedOf({ building }, 'bbio')?.few ?? '') +
    ' Aucun fichier n’a donc confirmé les numéros de ses locaux (AMB-664, AMB-666, AMB-668 et AMB-670).',
  RESTAURANT_NOT_COMPARED: building =>
    (comparedOf({ building }, 'bbio')?.few ?? '') +
    ' Aucun fichier n’a donc confirmé les numéros de ses locaux (AMB-662 et AMB-663).',
  CANTEEN_NOT_COMPARED: building =>
    (comparedOf({ building }, 'bbio')?.few ?? '') +
    ' Aucun fichier n’a donc confirmé les numéros de ses locaux (AMB-483 et AMB-504).',
  SPORTS_HALL_NOT_COMPARED: building =>
    (comparedOf({ building }, 'bbio')?.few ?? '') +
    ' Les numéros de ses locaux sont lus dans l’ordre des scénarios conventionnels, qu’aucun fichier n’a donc confirmé (AMB-500 et AMB-504).',
  MEETING_ROOM_LIGHT: () =>
    'Les salles de réunion ont 500 lux, comme dans les éditions de l’annexe III antérieures à 2026. Pour un permis déposé à partir du 1er mai 2026, le texte imprime 50 lux (tableau 78), ce qui donne moins d’éclairage et plus de chauffage (AMB-363).',
  MEETING_ROOM_50_LUX: () =>
    'Les salles de réunion ont 50 lux, comme l’imprime l’annexe III depuis le 1er mai 2026 (tableau 78, p. 488). C’est probablement une coquille pour 500 lux, la valeur des éditions précédentes : avec 500 lux, il y aurait plus d’éclairage et moins de chauffage. Le calcul au plus proche des résultats officiels garde 500 lux (AMB-363).',
  PASSING_ROOM_BAY: () =>
    'Baies de locaux à occupation passagère, comme une cage d’escalier (Loc_Occ_Pass 1, un oui ou non dans ce format : le tableau 35 de l’annexe III le numérote à l’inverse). Aucune règle qui l’utilise n’est portée.',
  BUFFER_BAY: () =>
    'Baies donnant sur un local non chauffé : portées comme une paroi U × A × b, sans soleil, lumière, volet ni ouverture.',
  AUTOMATIC_PROTECTION: () =>
    'Volets ou stores à gestion automatique sans réglages d’automate utilisables : la méthode ne donne pas de valeur conventionnelle à leurs seuils de lumière, de température et de vent (annexe III, tableau 33) et le fichier ne les contient pas. Portés comme des protections manuelles motorisées.',
  VENETIAN_SETTINGS: () =>
    'Stores vénitiens automatiques dont l’horloge ou les seuils du fichier sont inutilisables. Portés comme des stores manuels, lames à 45°.',
  VENETIAN_LIMITS_ASSUMED: () =>
    `Stores vénitiens automatiques sans tous les seuils de leur commande : la méthode ne donne pas de valeur conventionnelle à ceux de lumière et de vent (annexe III, tableau 33, p. 181) et le fichier ne les contient pas. Ce qui manque est supposé : ils se ferment à partir de ${n(assumedBlinds.eclimAutoLux, 0)} lux, la valeur de la méthode pour un store manuel, et le vent ne les relève jamais (${assumedBlinds.vventlimAutoMs} m/s dans la déclaration). Ces hypothèses sont les nôtres. Elles viennent d’une seule étude, de quatre bâtiments (AMB-212).`,
  AUTOMATIC_MATRIX: () =>
    'Volets ou stores à gestion automatique dont le fichier donne sa propre matrice de fermeture : la matrice conventionnelle (annexe III, figure 44, ou 46 pour un store vénitien) est utilisée à la place.',
  AUTOMATIC_OPENING: () => 'Baies à ouverture automatique : portées comme des baies ouvertes par les occupants.',
  ZONE_BASE_HEIGHT: () =>
    'Hauteur de la zone au-dessus du sol. Elle ne compte que dans le choix de la pression du vent, par la hauteur du milieu de la zone (annexe III, tableau 23). Pour le reste, c’est un décalage commun, sans effet sur un groupe unique.',
  LONG_INERTIA: () =>
    'Inerties séquentielle et annuelle : elles ne sont pas prises en compte en Th-B (annexe III, § 5.21.3).',
  SUNLESS_MASK: () =>
    'Masques attachés à un élément qui ne reçoit pas de soleil dans la méthode : il donne sur un local non chauffé, ou c’est un pont thermique sans orientation (annexe III, § 5.18.3).',
  OPAQUE_NEAR_MASK: () =>
    'Débords et joues attachés à une toiture, un plancher ou un pont thermique, ou plusieurs du même genre sur un mur. Ces éléments reçoivent plus de soleil.',
  AIR_INLETS: () =>
    'Entrées d’air. Elles font partie de la ventilation du projet, et le Bbio se calcule avec une ventilation conventionnelle qui n’en a pas besoin (annexe II, p. 36, 93 et 94). Elles comptent dans le DH et le Cep. Le texte ne le dit pas en toutes lettres : un calcul qui les garde dans le Bbio trouve un besoin de chauffage plus élevé (AMB-165).',
  CEILING_FANS: () =>
    'Brasseurs d’air, qui décalent la consigne de refroidissement (annexe III, éq. 800). Ils ne sont pas repris dans le Bbio. Le DH et le Cep en tiennent compte.',
  CEP_ONLY: () =>
    'Champs du calcul des consommations : facteurs d’énergie et réseaux, programmation des relances (annexe III, § 8.5.1 : consommations seulement), climatisation fictive, hauteur sous plafond des émetteurs.',
  RUN_OPTIONS: () => 'Options du calcul qui a écrit le fichier : les calculs demandés et ce qu’il a enregistré.',
  RUN_SWITCHES: () =>
    'Réglages d’un calcul avec résultats horaires, laissés à 0 : une autre source météo, une température de base, des scénarios propres et des valeurs propres d’inertie séquentielle et annuelle. Le fichier ne les explique pas. Nous lisons 0 comme non utilisé, et toute autre valeur est signalée comme non reconnue (AMB-445).',
  RUN_PATHS: () =>
    'Emplacements de fichiers sur l’ordinateur qui a fait le calcul : son dossier météo et un fichier de scénarios. Ils ne servent pas, et nous ne les affichons pas car ils peuvent contenir des noms (AMB-445).',
  WATER_PIPE_TEMPERATURE: () =>
    'Température des tuyaux d’eau chaude dans les logements : 53 °C. C’est la valeur du tableau 278 de l’annexe III (p. 1069), que le DH et le Cep utilisent ici de toute façon. Le Bbio n’en a pas besoin. Une autre température est signalée comme non reconnue (AMB-445).',
  NOT_AN_OPERAND: ({ zones: [{ usage }] }) =>
    wordsOfUsage(usage)
      ? `Champs qui n’entrent pas dans le calcul Th-B ${wordsOfUsage(usage)!.ofOne} : nombre d’occupants, classe de bruit du groupe (chaque baie a la sienne), caractère traversant d’été (fixé par le tableau 43 de l’annexe III), mode de choix de la hauteur d’ouverture et type d’ouvrant d’une baie.`
      : usage === 2
        ? 'Champs qui n’entrent pas dans le calcul Th-B de logements collectifs : débit en inoccupation (§ 6.1.3 : débit constant), nombre d’occupants, surface utile, classe de bruit du groupe (chaque baie a la sienne), zone d’été, mode de choix de la hauteur d’ouverture et type d’ouvrant d’une baie.'
        : 'Champs qui n’entrent pas dans le calcul Th-B d’une maison individuelle : caractère traversant d’été (fixé par le tableau 43 de l’annexe III), débit en inoccupation (§ 6.1.3 : débit constant), nombre d’occupants, surface utile, classe de bruit du groupe (chaque baie a la sienne), zone d’été, mode de choix de la hauteur d’ouverture et type d’ouvrant d’une baie.',
  UNUSED_VALUES: () =>
    'Valeurs de ce que l’élément n’a pas : un volet sur une baie qui n’en a pas, les lames d’un store vénitien sur une baie qui a une autre protection ou aucune, une gestion automatique sur un volet manuel, une ouverture automatique sur une baie ouverte à la main, une végétation sur une paroi ou un masque ordinaire, une inertie saisie à côté d’une classe d’inertie.',
  NEUTRAL_VALUES: () =>
    'Options laissées à la valeur qui ne change rien ici : un local ordinaire pour l’éclairage naturel, un groupe qui n’est pas un hall, une perméabilité saisie sans travaux restant à faire, un ratio d’ouverture saisi.',
  DECIDUOUS_MASK: () =>
    'Arbres à l’horizon dont la saison des feuilles est vide, passe le nouvel an ou est illisible. Ces parois reçoivent plus de soleil.',
  FAR_VERTICAL_MASK: () =>
    'Masques lointains verticaux (un bâtiment en vis-à-vis, par sa distance et sa hauteur). Ces parois reçoivent plus de soleil.',
  VENETIAN_BLIND: () =>
    'Stores vénitiens automatiques dont les lames suivent le soleil et dont l’horloge ou les seuils du fichier sont inutilisables. Le fichier ne décrit pas de lames à 45° pour les porter comme des stores manuels : ces fenêtres n’ont donc pas de store et plus de soleil entre. Le besoin de froid est trop élevé.',
  VENETIAN_SLATS: () =>
    'Stores vénitiens dont les tableaux de lames manquent, sont vides ou impossibles, ou sur une baie non verticale, où la méthode n’a pas de tel store (annexe III, p. 234). Ces baies sont portées sans protection.',
  UNKNOWN_PROTECTION: () =>
    'Protections mobiles de type ou de classe de passage d’air non reconnus. Ces baies sont portées sans protection.',
  SECOND_PROTECTION: () =>
    'Écran contre l’éblouissement sur une baie sans volet ni store. L’annexe III n’a pas de seuil de lumière pour lui dans ce cas (p. 215).',
  EQUIPMENT: () =>
    'Tous les équipements : générateurs, distribution, émetteurs, eau chaude, caissons et conduits de ventilation, photovoltaïque, ascenseurs, parkings. Le Bbio se calcule avec la ventilation et l’émetteur conventionnels de la méthode (annexe III, § 6.1.3 et § 8.1.3.1.1). Ce qui sert au DH et au Cep est lu à part.',
  ARTIFICIAL_LIGHTING: () => 'Les fiches d’éclairage : Th-B utilise l’éclairage conventionnel du logement.',
  BBIO_CEILING: () => 'Le Bbio_max n’est pas recalculé. Celui du fichier est affiché s’il existe.',
  IDENTITY: () =>
    'Noms, descriptions, commentaires, dates et numéros des éléments. Les éléments sont numérotés dans l’ordre du fichier.',
  LIFE_CYCLE: () =>
    'Les données administratives du projet et la partie analyse de cycle de vie (carbone) de l’étude. Elles sont hors de l’entrée thermique et ne sont pas examinées.',
  COORDINATES: ({ location }) =>
    `Pas de coordonnées dans le fichier. Utilisé ${n(location.latitude, 2)}°, ${n(location.longitude, 2)}° (la station de la zone ${location.climateZone}) et UTC+1. Elles ne servent qu’à placer le soleil d’un climat d’étude.`,
  INITIAL_STATE: () =>
    'Pas d’état initial dans le fichier. La masse thermique part de 18 °C et l’air intérieur de 6 g d’eau par kg, à la fin de l’heure zéro.'
}

const only = () =>
  L(
    'L’Atelier sait lire une maison ou des logements collectifs décrits en une seule zone. Il lit aussi deux zones de logements collectifs, si l’air traverse les logements d’une seule en hiver ou si elles ont la même hauteur. Il lit aussi des bureaux, une école, un collège, un lycée, un bâtiment d’enseignement supérieur, un restaurant, un commerce, une médiathèque, une crèche, des vestiaires, un hôtel, un établissement de santé, avec ou sans hébergement, une aérogare, un bâtiment industriel, une cantine scolaire, un gymnase ou un établissement sportif privé. Un bâtiment peut réunir plusieurs de ces usages et des logements, avec une zone par usage.',
    'The Atelier can read a house or flats that are described as a single zone. It also reads two zones of flats, if air crosses the flats of only one of them in winter or if they have the same height. It also reads offices, a school, a building for higher education, a restaurant, a shop, a library, a crèche, changing rooms, the day part of a hotel or a health establishment, an airport terminal, an industrial building, a school canteen, or a municipal, school or private sports hall. One building can have several of these uses and homes, with one zone for each use.'
  )
type Refusal = () => [short: string, sentence: string]
/** Why a building of a study cannot be opened: in a few words beside its row, and as the first sentence of a refusal. */
const refusals: Record<string, Refusal | undefined> = {
  NOT_A_HOUSE: () => [
    L('un usage que nous ne lisons pas', 'a use that we do not read'),
    L(
      'Cette étude décrit un usage, ou plusieurs dans un bâtiment, que l’Atelier ne sait pas lire.',
      'This study describes a use, or several in one building, that the Atelier cannot read.'
    )
  ],
  SEVERAL_ZONES: () => [
    L('décrit en plusieurs zones', 'described as several zones'),
    L(
      'Le fichier partage ce bâtiment en plusieurs zones, chacune avec son calcul.',
      'The file divides this building into several zones, each with its own calculation.'
    )
  ]
}
/** The refusals that the library only tells apart in their message. Nothing else of the file is wrong. */
const byMessage: [test: RegExp, words: Refusal][] = [
  [
    /touches the homes and the offices/,
    () => [
      L('véranda commune aux logements et aux bureaux', 'veranda shared by the homes and the offices'),
      L(
        'Une véranda ou un autre espace vitré touche les logements et les bureaux. Sa température dépend des deux à chaque heure, et nous les calculons l’un après l’autre.',
        'A veranda or another glazed space touches the homes and the offices. Its temperature depends on both in every hour, and we calculate one after the other.'
      )
    ]
  ],
  [
    /touches several uses/,
    () => [
      L('véranda commune à plusieurs usages', 'veranda shared by several uses'),
      L(
        'Une véranda ou un autre espace vitré touche plusieurs usages du bâtiment. Sa température dépend de tous à chaque heure, et nous les calculons l’un après l’autre.',
        'A veranda or another glazed space touches several uses of the building. Its temperature depends on all of them in every hour, and we calculate one after the other.'
      )
    ]
  ],
  [
    /several zones of the same use/,
    () => [
      L('plusieurs zones pour un même usage', 'several zones for one use'),
      L(
        'Le fichier partage un même usage de ce bâtiment en plusieurs zones. À côté d’autres usages, nous ne savons lire qu’une zone par usage, ou deux de logements collectifs.',
        'The file divides one use of this building into several zones. Beside other uses we can only read one zone for each use, or two of flats.'
      )
    ]
  ],
  [
    /decides which rooms the window lights|windows of a large room and the rooms of its group contradict/,
    () => [
      L('fenêtres non rangées par local', 'windows not sorted by room'),
      L(
        'Le fichier ne dit pas, ou dit d’une façon qui ne peut pas être juste, si une fenêtre éclaire la salle de sport, l’aire de vente de plus de 300 m² ou l’aire de production, ou les autres locaux. Le calcul de l’éclairage en a besoin.',
        'The file does not say whether a window lights the sports hall, the sales area above 300 m² or the production hall, or the other rooms, or says it in a way that cannot be right. The calculation of light needs it.'
      )
    ]
  ],
  [
    /numbers of the rooms cannot be read as here/,
    () => [
      L('locaux du gymnase numérotés autrement', 'rooms of the sports hall numbered in another way'),
      L(
        'Le fichier demande plus de lumière dans les circulations que dans la salle de sport. Il numérote donc sans doute ses locaux dans un autre ordre que celui que nous lisons.',
        'The file asks for more light in the circulation than in the sports hall. So it probably numbers its rooms in another order than the one we read.'
      )
    ]
  ],
  [
    /gives no permit date from/,
    () => [
      L('permis d’avant la RE2020 pour cet usage', 'permit from before RE2020 for this use'),
      L(
        'La RE2020 s’applique aux écoles, collèges et lycées dont le permis est demandé à partir du 1er juillet 2022, et aux autres usages sans logement que nous lisons à partir du 1er mai 2026, sauf les bureaux, soumis dès juillet 2022. Le fichier donne une date antérieure, ou n’en donne pas.',
        'RE2020 applies to schools whose permit was asked for from 1 July 2022, and to the other uses without homes that we read from 1 May 2026, except offices, which have been covered since July 2022. The file gives an earlier date, or none.'
      )
    ]
  ],
  [
    /is not one of the rooms/,
    () => [
      L('locaux non reconnus', 'rooms that are not recognised'),
      L(
        'Le fichier donne à un local un numéro que nous ne savons pas lire pour cet usage. L’éclairage et les occupants dépendent de la sorte de local.',
        'The file gives a room a number that we cannot read for this use. The light depends on the kind of room.'
      )
    ]
  ],
  [
    /no lighting records for a group/,
    () => [
      L('locaux absents', 'rooms missing'),
      L(
        'Le fichier ne dit pas quels locaux a ce bâtiment ni lesquels reçoivent la lumière du jour. Le calcul de l’éclairage en a besoin.',
        'The file does not say which rooms this building has, nor which of them get daylight. The calculation of light needs it.'
      )
    ]
  ],
  [
    /marked as the Hall/,
    () => [
      L('plusieurs halls dans une zone', 'several halls in one zone'),
      L(
        'Le fichier nomme plusieurs groupes comme le hall par lequel l’air passe d’un groupe à l’autre. La méthode n’en admet qu’un.',
        'The file names several groups as the hall through which air passes from one group to another. The method allows only one.'
      )
    ]
  ],
  [
    /different values of airtightness/,
    () => [
      L('étanchéités à l’air différentes dans une zone', 'different airtightness within one zone'),
      L(
        'Le fichier donne plusieurs valeurs de l’étanchéité à l’air pour des logements qui partagent le même air. La méthode n’en admet qu’une. Une mesure par échantillonnage compte pour 1,2 fois sa valeur.',
        'The file gives several values of airtightness for homes that share the same air. The method allows only one. A measurement by sampling counts as 1.2 times its value.'
      )
    ]
  ],
  [
    /Both zones have the same/,
    () => [
      L('deux zones semblables', 'two zones of the same kind'),
      L(
        'Le fichier partage ces logements en deux zones que l’air traverse de la même façon. La méthode en fait une seule zone, mais leurs hauteurs diffèrent et le texte ne dit pas comment les réunir.',
        'The file divides these flats into two zones that air crosses in the same way. The method makes one zone of them, but their heights differ and the text does not say how to join them.'
      )
    ]
  ],
  [
    /Is_Traversant is 1, and Groupe\/Delta_trav_surv is 0 for some/,
    () => [
      L('ouvertures des logements contradictoires', 'openings of the flats contradict each other'),
      L(
        'Le fichier dit que l’air traverse ces logements en hiver, fenêtres fermées, mais pour une partie d’entre eux pas en été, fenêtres ouvertes. La méthode ne permet pas les deux dans une même zone.',
        'The file says that air crosses these flats in winter, with the windows shut, but for some of them not in summer, with the windows open. The method does not allow both in one zone.'
      )
    ]
  ],
  [
    /NB_logement/,
    () => [
      L('nombre de logements absent', 'number of homes missing'),
      L(
        'Le fichier ne dit pas combien de logements a ce bâtiment. Le calcul en déduit le nombre d’occupants.',
        'The file does not say how many homes this building has. The calculation takes the number of occupants from it.'
      )
    ]
  ],
  [
    /Is_Traversant|Delta_trav_surv/,
    () => [
      L('ouvertures des logements non décrites', 'openings of the flats not described'),
      L(
        'Le fichier ne dit pas si les logements ont des fenêtres sur plusieurs côtés. Le calcul en a besoin, car l’air les traverse alors.',
        'The file does not say whether the flats have windows on several sides. The calculation needs it, because air then crosses them.'
      )
    ]
  ],
  [
    /more than 50 m above the ground/,
    () => [
      L('à plus de 50 m du sol', 'more than 50 m above the ground'),
      L(
        'Le milieu de ce bâtiment est à plus de 50 m du sol. La méthode n’y donne pas la pression du vent dont le calcul a besoin.',
        'The middle of this building is more than 50 m above the ground. The method does not give the wind pressure that the calculation needs there.'
      )
    ]
  ],
  [
    /Groupe\/Httf/,
    () => [
      L('hauteur d’aération négative', 'negative airing height'),
      L(
        'Le fichier donne pour l’aération par les fenêtres une hauteur négative. C’est la hauteur du bas de l’ouverture la plus basse au haut de la plus haute.',
        'The file gives a negative height for airing through the windows. It is the height from the bottom of the lowest opening to the top of the highest.'
      )
    ]
  ],
  [
    /Espace_Tampon_Solarise|Paroi_Ext_ET/,
    () => [
      L('véranda ou autre espace vitré non chauffé', 'veranda or other glazed unheated space'),
      L(
        'Ce bâtiment donne sur une véranda ou un autre espace vitré non chauffé. Dans le fichier, il manque une valeur à cet espace, ou il a une partie que nous ne savons pas calculer.',
        'This building faces a veranda or another glazed unheated space. In the file a value of that space is missing, or it has a part that we cannot calculate.'
      )
    ]
  ]
]
const refusalOf = (code: string | undefined, message = '') =>
  (byMessage.find(([test]) => test.test(message))?.[1] ?? refusals[code ?? ''])?.()
export const whyNot = (building: RseeBuilding) =>
  refusalOf(building.refusal?.code, building.refusal?.message)?.[0] ?? building.refusal?.message ?? ''
/** An import error in the language of the page. */
function reason(error: Error & { code?: string }) {
  const known = refusalOf(error.code, error.message)
  if (known) return known[1] + (known[1] === refusals[error.code!]?.()[1] ? ' ' + only() : '')
  if (error.code === 'NOT_A_STUDY')
    return L(
      'Ce fichier .xml ne contient pas les données thermiques d’une étude RE2020.',
      'This .xml file does not hold the thermal data of an RE2020 study.'
    )
  if (error.code === 'UNSUPPORTED_VERSION')
    return L(
      'Cette étude ne suit pas la RE2020. Une étude RT2012 repose sur une autre méthode.',
      'This study does not follow RE2020. An RT2012 study uses another method.'
    )
  return refusedValue(error.message, L('de ce fichier', 'of this file'))
}

/** The library says of flats too what holds for a house only: summer cross-ventilation is read from the file for them. */
const inEnglish = ({ code, message }: Note, { zones: [{ usage }] }: Building) =>
  code === 'NOT_AN_OPERAND' && usage === 2
    ? 'Fields which are not operands of the Th-B calculation of flats: airflow when unoccupied (§6.1.3: constant), occupant count, useful area, noise class of the group (each bay has its own), summer zone, the way the opening height was chosen and the type of opening of a bay.'
    : message
const sentence = (note: Note, building: Building) => {
  const text = L(french[note.code]?.(building) ?? note.message, inEnglish(note, building))
  return note.count! > 1 ? text + ' (× ' + note.count + ')' : text
}

const needs = {
  heating: () => L('chauffage', 'heating'),
  cooling: () => L('refroidissement', 'cooling'),
  lighting: () => L('éclairage', 'lighting')
}
const signs = { higher: () => L('plus élevé', 'higher'), lower: () => L('plus faible', 'lower') }
/** What a report line can do to the Th-B results, in a few words. */
function effectOf(item: Effect) {
  if (item.effect === 'none') return L('Sans effet sur les résultats Th-B.', 'No effect on the Th-B results.')
  if (item.effect === 'direction-unknown')
    return L(
      'Peut changer les résultats Th-B, dans un sens qui n’est pas établi.',
      'Can change the Th-B results, in a direction which is not established.'
    )
  return (
    L(
      'Change les résultats Th-B. Effet attendu, à lui seul : ',
      'Changes the Th-B results. Expected effect on its own: '
    ) +
    (Object.entries(item.direction!) as [keyof typeof needs, keyof typeof signs][])
      .map(([need, sign]) => needs[need]() + ' ' + signs[sign]())
      .join(', ') +
    L(' que dans le fichier.', ' than in the file.')
  )
}

const unknownNames: Record<RseeUnrecognised['kind'], (name: string) => string> = {
  element: name =>
    L(
      `Élément ${name}, que l’import ne connaît pas. Il n’est pas lu.`,
      `Element ${name}, which the import does not know. It is not read.`
    ),
  attribute: name =>
    L(
      `Attribut ${name}, que l’import ne connaît pas. Il n’est pas lu.`,
      `Attribute ${name}, which the import does not know. It is not read.`
    ),
  value: name =>
    L(
      `Valeur ${name}, qui n’est pas une valeur connue de ce champ.`,
      `Value ${name}, which is not one the import knows for this field.`
    )
}
const unknownLine = (item: RseeUnrecognised) =>
  unknownNames[item.kind](item.name) + (item.count > 1 ? ' (× ' + item.count + ')' : '')

/** All that the import says, line by line: the envelope with its effect on the Bbio, then the equipment. */
export function reportBox(study: OpenedStudy) {
  const {
    last: { report, declaration },
    equipment
  } = study
  const line = (text: string, item: Effect) =>
    h('li', text, ' ', h('span.effect', { 'data-effect': item.effect }, effectOf(item)))
  const group = (id: string, title: string, items: Child[]) =>
    items.length ? fold('rsee-' + id, title + ' · ' + items.length, () => h('ul', items)) : null
  const lines = (notes: readonly RseeNote[]) => notes.map(note => line(sentence(note, declaration.building), note)),
    plain = (notes: readonly { code: string; message: string }[]) =>
      notes.map(note => h('li', noteWords(note, declaration)))
  const { read, unused, unrecognised } = report.coverage
  return [
    h('h4', L('L’enveloppe', 'The envelope')),
    h(
      'small',
      L(
        `Bâtiment ${report.building.position + 1} sur ${report.building.of}, format du moteur ${report.engineVersion}. `,
        `Building ${report.building.position + 1} of ${report.building.of}, engine format ${report.engineVersion}. `
      ) +
        L(
          `Chaque élément de l’entrée thermique de ce bâtiment est compté : ${n(read, 0)} lus, ${n(unused, 0)} connus et laissés de côté pour une raison donnée ci-dessous, ${n(unrecognised, 0)} non reconnus.`,
          `Every element of this building’s thermal input is counted: ${n(read, 0)} read, ${n(unused, 0)} known and left out for a reason given below, ${n(unrecognised, 0)} not recognised.`
        )
    ),
    group(
      'unknown',
      L('Non reconnu', 'Not recognised'),
      report.unrecognised.map(item => line(unknownLine(item), { effect: 'direction-unknown' }))
    ),
    group('near', L('Approché', 'Approximated'), lines(report.approximated)),
    group('absent', L('Valeurs absentes du fichier', 'Values the file does not hold'), lines(report.defaults)),
    group('dropped', L('Laissé de côté', 'Dropped'), lines(report.dropped)),
    group('mapped', L('Repris du fichier', 'Read from the file'), lines(report.mapped)),
    equipment
      ? [
          h(
            'h4',
            withoutHomes(declaration) && standingOf(study, 'cep') === 'blocked'
              ? L('Les équipements, pour le DH', 'The equipment, for DH')
              : L('Les équipements, pour le DH et le Cep', 'The equipment, for DH and Cep')
          ),
          group('own-near', L('Approché ou supposé', 'Approximated or assumed'), plain(equipment.approximated)),
          group('own-mapped', L('Repris du fichier', 'Read from the file'), plain(equipment.mapped))
        ]
      : null
  ]
}

/**
 * How much our open year alone moved each figure, in the studies that were calculated with it and with the
 * conventional year of their zone, by the closest rules and by the text. DH moves far more in two zones. In H1c the two
 * differ, because the page lowers its summer year for the closest rules. A DH under 1 °C·h is left out: the page shows
 * it as 0.
 */
export function shiftOfWeather(fig: Figure, zone: string, by: Rules = rules(), house?: unknown) {
  // None of them has a use that was never compared.
  const others = isUncompared(house) ? { fr: ' d’autres usages', en: ' of other uses' } : { fr: '', en: '' }
  const dh: Record<string, () => string> = {
    H1c: () => {
      const less = lowering('H1c', 'now', by)
      return less
        ? loweredWords(zone, less) +
            L(
              ` Avec cette météo abaissée, les DH étaient plus bas de 1 à 14 % qu’avec la météo officielle dans les six études${others.fr} que nous avons comparées.`,
              ` With this lowered weather DH was 1 to 14 % lower than with the official weather in the six studies${others.en} that we compared.`
            )
        : L(
            `Dans cette zone, elle augmente beaucoup les DH : de 31 à 97 % dans les six études${others.fr} que nous avons comparées.`,
            `In this zone it raises DH a lot: by 31 to 97 % in the six studies${others.en} that we compared.`
          )
    },
    H2d: () =>
      L(
        `Dans cette zone, elle réduit les DH : de 10 à 28 % dans les deux études${others.fr} que nous avons comparées.`,
        `In this zone it lowers DH: by 10 to 28 % in the two studies${others.en} that we compared.`
      )
  }
  const moved = {
    bbio: () =>
      L(
        `À elle seule, elle a changé le Bbio de 11 % au plus dans les études${others.fr} que nous avons comparées.`,
        `By itself it changed the Bbio by at most 11 % in the studies${others.en} that we compared.`
      ),
    dh:
      dh[zone] ??
      (() =>
        L(
          `À elle seule, elle a changé les DH de 18 % au plus dans les études${others.fr} que nous avons comparées dans les zones autres que H1c et H2d.`,
          `By itself it changed DH by at most 18 % in the studies${others.en} that we compared in zones other than H1c and H2d.`
        )),
    cep: () =>
      L(
        `À elle seule, elle a changé le Cep de 10 % au plus dans les études${others.fr} que nous avons comparées.`,
        `By itself it changed the Cep by at most 10 % in the studies${others.en} that we compared.`
      )
  }[fig]()
  // Among those studies this year put some Bbio and DH above their maximum, and no Cep.
  return fig === 'cep'
    ? moved
    : moved +
        L(
          ' Ne jugez donc pas le respect du maximum avec cette météo.',
          ' So do not judge with this weather whether the maximum is met.'
        )
}

/**
 * What the two columns can be compared for. Nothing in a weather file says which zone or year it is, so with the
 * visitor's own file (`own`, its name) the statement stays conditional.
 */
export function statement({ verdict }: RseeImportReport, own: string | undefined, future = false) {
  const zone = verdict.weather.climateZone,
    count = verdict.differences.length
  if (!own)
    return (
      L(
        `À lire sans les comparer : une étude RE2020 utilise l’année météo conventionnelle de la zone ${zone}, que l’Atelier ne peut pas fournir. `,
        `Not to be compared yet: an RE2020 study uses the conventional weather year of zone ${zone}, which the Atelier may not supply. `
      ) +
      (future
        ? L('Ici, la météo est celle d’un climat futur.', 'Here the weather is that of a future climate.')
        : L(
            'Ici, la météo est une année ouverte de la même zone.',
            'Here the weather is an open year for the same zone.'
          ))
    )
  return (
    L(
      `Ici, la météo est votre fichier ${own}. Si c’est bien l’année conventionnelle de la zone ${zone}, `,
      `Here the weather is your file ${own}. If it is the conventional year of zone ${zone}, `
    ) +
    (verdict.complete
      ? L('un écart est un écart entre les deux calculs.', 'a difference is a difference between the two calculations.')
      : count > 1
        ? L(
            `un écart reste attendu : ${count} éléments sont calculés autrement.`,
            `a difference is still expected: ${count} things are calculated differently.`
          )
        : L(
            'un écart reste attendu : un élément est calculé autrement.',
            'a difference is still expected: one thing is calculated differently.'
          ))
  )
}

/** Whether this house is still the one read from the file. */
export const isStudy = (inputs: Inputs) => isDeclaration(inputs) && inputs.json === current()?.json

/** Without homes a DH or a Cep that is written as 0, without a ceiling, is not shown as if it were a result. */
function withoutEmpty(file: RseeFileResults): RseeFileResults {
  const { dh, cep, cepNr, ...rest } = file,
    held = (value: number | undefined, limit: number | undefined) => value !== undefined && (value > 0 || limit! > 0)
  return {
    ...rest,
    ...(held(dh, file.dhMax) ? { dh: dh! } : {}),
    ...(held(cep, file.cepMax) ? { cep: cep! } : {}),
    ...(held(cepNr, file.cepNrMax) ? { cepNr: cepNr! } : {})
  }
}
/** What the study itself says of its figures, while its house is on screen. */
export const ofStudy = (inputs: Inputs) => (isStudy(inputs) ? resultsOf(current()!) : undefined)
/** Of a building in parts the DH is that of the part that comes closest to its own ceiling. */
export function resultsOf(study: OpenedStudy): RseeFileResults {
  const results = withoutHomes(study.last.declaration)
      ? withoutEmpty(study.last.report.fileResults ?? {})
      : (study.last.report.fileResults ?? {}),
    parts = printedParts(study),
    near = nearestOf(parts)
  if (!near) return results
  const { value, limit } = parts[near.part]
  return { ...results, dh: value!, ...(limit === undefined ? {} : { dhMax: limit }) }
}

/** "The study says X, this calculation gives Y", once the imported house has been calculated. */
export function comparison({ last }: OpenedStudy) {
  const { fileResults: file } = last.report,
    { run } = state
  if (!file)
    return h(
      'p',
      L(
        'Cette étude ne contient pas de résultats : il n’y a rien à comparer.',
        'This study holds no results: there is nothing to compare.'
      )
    )
  if (!isStudy(state.inputs))
    return h(
      'p',
      L(
        'Ce qui est affiché n’est plus ce que décrit l’étude : les deux ne se comparent plus.',
        'What is on screen is no longer what the study describes: the two are not compared.'
      )
    )
  const year = run && isStudy(run.inputs) && computed(run.report.bbio) ? run.report : undefined,
    // The study gives the needs of the whole building.
    mine = useOf(last.declaration) ? year?.ofBuilding : year && bbioOfBuilding([year.bbio as CalculatedBbio]),
    per = (key: Need) => mine?.kWhM2[key]
  const rows = (
    [
      ['Bbio', file.bbio, mine?.value, L('points', 'points')],
      [L('Chauffage', 'Heating'), file.heatingKWhM2, per('heating'), 'kWh/m²'],
      [L('Froid', 'Cooling'), file.coolingKWhM2, per('cooling'), 'kWh/m²'],
      [L('Éclairage', 'Lighting'), file.lightingKWhM2, per('lighting'), 'kWh/m²']
    ] as [name: string, theirs: number | undefined, ours: number | undefined, unit: string][]
  ).filter(row => row[1] !== undefined)
  return h(
    'div.scroll',
    h(
      'table',
      h('thead', h('tr', h('th'), h('th', L('L’étude', 'The study')), h('th', L('Ici', 'Here')))),
      h(
        'tbody',
        rows.map(([name, theirs, ours, unit]) =>
          h(
            'tr',
            h('th', { scope: 'row' }, name),
            h('td', fixed(theirs, 1)),
            h('td', (ours === undefined ? '…' : fixed(ours, 1)) + ' ' + unit)
          )
        )
      )
    )
  )
}
/** The name of the visitor's own weather file, when that is what the house on screen is calculated with. */
export const ownWeather = () => (state.inputs.climate === 'csv' ? (state.files.bc?.name ?? 'Th-BC') : undefined)

/** After a reload the text of the study is gone. */
export const fileNeeded = () =>
  L(
    'Depuis le rechargement de la page, le fichier de l’étude n’est plus en mémoire. Ouvrez-le de nouveau pour choisir un autre bâtiment ou changer une réponse.',
    'Since the page was reloaded, the file of the study is no longer in memory. Open it again to choose another building or change an answer.'
  )

/**
 * Reads a study file. `choose` is asked when several of its buildings can be opened, and may give none. The errors are
 * in the language of the page.
 */
export async function openStudy(
  text: string,
  choose: (buildings: readonly RseeBuilding[]) => Promise<number | undefined>
) {
  try {
    const buildings = withMixed(text, inspectRsee(text).buildings),
      usable = buildings.filter(item => item.importable)
    if (!usable.length) {
      const { refusal } = buildings[0]
      throw Object.assign(new Error(refusal?.message), { code: refusal?.code })
    }
    const position = usable.length > 1 ? await choose(buildings) : usable[0].position
    return position === undefined ? undefined : readHouse(text, buildings, position)
  } catch (error) {
    throw new Error(reason(error as Error), { cause: error })
  }
}

const inFuture = () => state.inputs.climate === 'open' && state.inputs.future !== 'now'
/** What the weather does to the comparison of a figure. That of the example study is known: the page wrote it. */
export const reasonOfWeather = ({ last, example }: OpenedStudy, fig: Figure) =>
  example && !ownWeather() && !inFuture()
    ? L(
        'Cet exemple a été écrit par l’Atelier. Ses deux chiffres viennent du même calcul, sous la même météo. Avec une vraie étude, la météo serait une autre.',
        'This example was written by the Atelier. Its two figures come from the same calculation, with the same weather. With a real study the weather would be another one.'
      )
    : statement(last.report, ownWeather(), inFuture()) +
      (example || ownWeather() || inFuture()
        ? ''
        : ' ' + shiftOfWeather(fig, last.report.verdict.weather.climateZone, rules(), last.declaration))
/** Under the DH of a study whose summer year the page lowers: where that is explained. */
export const linkOfWeather = ({ last, example }: OpenedStudy, fig: Figure) =>
  fig === 'dh' && !example && loweredIn(last.report.verdict.weather.climateZone, state.inputs)
    ? [' ', toTheError()]
    : null
export const readTitle = () => L('Ce qui a été lu dans l’étude', 'What was read from the study')
/** Homes which a study describes together, and so 1 for one house. */
const homesIn = ({ last }: OpenedStudy) =>
  last.declaration.building.zones.reduce((sum, { dwellingInfo }) => sum + (dwellingInfo?.numberOfDwellings ?? 1), 0)
const areaOf = ({ last }: OpenedStudy) =>
  last.declaration.building.zones.reduce((sum, { groups }) => sum + floorOf(groups), 0)
/** Of what the kWh or the temperatures of our picture are. The three figures are those of the whole. */
function drawnFor(study: OpenedStudy, fig: Figure) {
  const flats = flatsOf(study.last.declaration),
    each =
      (flats === undefined
        ? L('d’un logement moyen de ', 'of an average home of ')
        : L('d’un logement moyen de ', 'of an average flat of ')) +
      n(areaOf(study) / homesIn(study), 0) +
      ' m²'
  const groups = groupsIn(study.last.declaration)
  if (groups !== undefined && fig === 'bbio')
    return L(
      ` Les kWh de l’image aussi. L’ensemble est calculé en ${groups} groupes, chacun avec ses températures. Celles de l’image sont leur moyenne.`,
      ` So are the kWh of the picture. The whole is calculated in ${groups} groups, each with its own temperatures. Those of the picture are their mean.`
    )
  if (fig === 'bbio' || !study.equipment?.declaration)
    return flats === undefined
      ? L(' Les kWh de l’image sont ceux de l’ensemble.', ' The kWh of the picture are those of the whole.')
      : inParts(study.last.declaration)
        ? L(
            ' Les kWh de l’image aussi. Le bâtiment est calculé en deux parties, car l’air traverse les logements de l’une et non ceux de l’autre. Les températures de l’image sont leur moyenne.',
            ' So are the kWh of the picture. The building is calculated in two parts, because air crosses the flats of one and not those of the other. The temperatures of the picture are their mean.'
          )
        : L(' Les kWh de l’image aussi.', ' So are the kWh of the picture.')
  if (fig === 'dh')
    return L(` Les températures de l’image sont celles ${each}.`, ` The temperatures of the picture are those ${each}.`)
  return (
    L(` Les kWh de l’image sont ceux ${each}`, ` The kWh of the picture are those ${each}`) +
    (flats === undefined
      ? '.'
      : hasLift(study.equipment.declaration)
        ? L(
            ', avec sa part de l’ascenseur et de l’éclairage des halls et des escaliers.',
            ', with its share of the lift and of the light of halls and stairs.'
          )
        : L(
            ', avec sa part de l’éclairage des halls et des escaliers.',
            ', with its share of the light of halls and stairs.'
          ))
  )
}
/** Of a building with several uses: what the figures of the study are of, and what is on screen. */
function mixedWords(study: OpenedStudy, use: Use, fig: Figure, drawn: boolean) {
  const offices = use === 'offices',
    some = drawn || resultsOf(study).dh !== undefined
  return h(
    'p.homes',
    h('b', upper(amongUses(usesOf(study.last.declaration))) + L(' dans un même bâtiment.', ' in one building.')),
    ' ',
    fig === 'bbio'
      ? L(
          `Le Bbio de l’étude est celui du bâtiment entier. L’image montre seulement ${useNames(use).the}. `,
          `The Bbio of the study is that of the whole building. The picture shows only ${useNames(use).the}. `
        )
      : fig === 'cep'
        ? L('Le Cep est celui du bâtiment entier. ', 'Cep is that of the whole building. ') +
          (drawn
            ? L(`L’image montre seulement ${useNames(use).the}. `, `The picture shows only ${useNames(use).the}. `)
            : '')
        : (some
            ? L(
                `Chaque partie a son DH. Voici celui ${useNames(use).own}. `,
                `Each part has its own DH. This is that ${useNames(use).own}. `
              )
            : L('Chaque partie a son DH. ', 'Each part has its own DH. ')) +
          (offices && some ? howDhCounts(study.last.declaration) + ' ' : ''),
    // Without a figure of ours there is nothing that could be compared.
    fig !== 'bbio' && !drawn
      ? null
      : L('Nous n’avons encore comparé aucune étude de ce genre.', 'We have not compared any study of this kind yet.')
  )
}
/** Beside the title of the picture, for homes among other uses: of what it is. Of several groups the picture of Cep has the whole. */
export const averageInPicture = (study: OpenedStudy, fig: Figure) =>
  useOf(study.last.declaration) === 'homes' && homesIn(study) > 1 && (fig === 'dh' || (fig === 'cep' && !study.parts))
    ? '.' + drawnFor(study, fig)
    : null
/** Said beside the figures of a study when they are not those of one home: of several together, or of a building without homes. `drawn` is whether a picture of ours stands there. */
export const homesTogether = (study: OpenedStudy, fig: Figure, drawn: boolean) => {
  const use = useOf(study.last.declaration)
  if (use) return mixedWords(study, use, fig, drawn)
  const words = useWords(study.last.declaration),
    groups = groupsIn(study.last.declaration)
  if (words)
    return fig !== 'bbio' && !drawn
      ? null
      : h(
          'p.homes',
          h('b', words.title),
          ' ',
          groups
            ? L(
                `Le fichier a ${groups} groupes, chacun avec ses températures. L’image les montre ensemble. `,
                `The file has ${groups} groups, each with its own temperatures. The picture shows them together. `
              )
            : '',
          groups && fig === 'cep'
            ? L('Le Cep est celui du bâtiment entier. ', 'Cep is that of the whole building. ')
            : '',
          fig === 'dh' ? howDhCounts(study.last.declaration) + ' ' : '',
          comparedOf(study.last.declaration, fig)?.few
        )
  const count = homesIn(study),
    flats = flatsOf(study.last.declaration)
  if (count < 2) return null
  return h(
    'p.homes',
    flats === undefined
      ? L(
          `Ce fichier décrit ${count} logements ensemble. Chaque chiffre est celui de l’ensemble, et non d’un logement.`,
          `This file describes ${count} homes together. Every figure is that of the whole, not of one home.`
        )
      : [
          h('b', L(`Un bâtiment de ${count} logements.`, `A building of ${count} flats.`)),
          // Each part of a building has a DH of its own.
          inParts(study.last.declaration)
            ? fig === 'dh'
              ? null
              : L(
                  ' Ce chiffre est celui du bâtiment entier, et non celui de votre logement.',
                  ' This figure is that of the whole building, not that of your flat.'
                )
            : L(
                ' Chaque chiffre est celui du bâtiment entier, et non celui de votre logement.',
                ' Every figure is that of the whole building, not that of your flat.'
              )
        ],
    drawn ? drawnFor(study, fig) : null
  )
}
const inM2 = (area: number) => n(area, 0) + ' m²'
/** The size and zone of a study, which name it better than its file does. */
export const studySize = (study: OpenedStudy) => {
  const { location } = study.last.declaration.building,
    beside = besideOf(study.last.declaration)
  if (beside) {
    const own = { use: useOf(study.last.declaration)!, declaration: study.last.declaration },
      areas = usesOf(study.last.declaration).map(use => {
        const { declaration } = [own, ...beside].find(part => part.use === use)!
        return useNames(use).sized(inM2(areaOfPart(declaration)))
      })
    return listOf(areas) + ', zone ' + location.climateZone
  }
  const count = homesIn(study),
    flats = flatsOf(study.last.declaration) !== undefined,
    area = inM2(areaOf(study))
  return (
    (useWords(study.last.declaration)?.sized(area) ?? area) +
    (count > 1 ? L(`, ${count} logements`, `, ${count} ${flats ? 'flats' : 'homes'}`) : '') +
    ', zone ' +
    location.climateZone
  )
}
export const readFrom = (name: string, study: OpenedStudy) => [
  isHouse(study.last.declaration) && !useOf(study.last.declaration)
    ? L('Maison lue dans ', 'House read from ')
    : L('Bâtiment lu dans ', 'Building read from '),
  h('span.fileName', name),
  L(' : ', ': ') + studySize(study) + '.'
]

/**
 * Puts another building of the same file on screen, with the answers so far, or the same one with others. A climate that is
 * tried stays a change: the house it is compared with gets the same answers. Throws what the file refuses.
 */
export function takeBuilding(position: number, supplied?: Supplied, use?: Use) {
  const house = onScreen()
  // Which part is looked at is of this building.
  if (position !== house.study!.position || use) state.part = undefined
  try {
    house.study = readNext(house.study!, position, supplied, use)
  } catch (error) {
    throw new Error(reason(error as Error), { cause: error })
  }
  const { json } = house.study
  house.content = contentOf(house.study)
  describe(inputs => ({ ...inputs, example: 'custom', json }))
}
interface Buildings {
  study: OpenedStudy
  pick: (position: number) => void
}
const Buildings = ({ study: { buildings, position, text }, pick }: Buildings) => {
  const usable = buildings.filter(item => item.importable).length,
    [fault, blame] = useState('')
  return buildings.length < 2
    ? null
    : h(
        'label.buildings',
        L(
          `Ce fichier décrit ${buildings.length} bâtiments, dont ${usable} qui ${usable > 1 ? 's’ouvrent' : 's’ouvre'} ici.`,
          `This file describes ${buildings.length} buildings, ${usable} of which can be opened here.`
        ),
        h(
          'select',
          {
            'data-key': 'building',
            value: position,
            disabled: text === undefined,
            onchange: event => {
              try {
                pick(Number(event.target.value))
                blame('')
              } catch (error) {
                blame((error as Error).message)
              }
            }
          },
          buildings.map(item =>
            h(
              'option',
              { value: item.position, disabled: !item.importable },
              buildingName(item) + (item.importable ? '' : ' · ' + whyNot(item))
            )
          )
        ),
        text === undefined ? h('small', fileNeeded()) : null,
        h('small.bad', { role: 'status' }, fault)
      )
}
/** The buildings of a file that holds several, to go from one to another. The file itself is not kept over a reload. */
export const buildingChoice = (study: OpenedStudy, pick: Buildings['pick']) => part(Buildings, { study, pick })

export const buildingName = (building: RseeBuilding) =>
  L('Bâtiment ', 'Building ') +
  (building.position + 1) +
  // The areas of the file are those of all its zones together.
  (isMixed(building) ? ' · ' + kindOf(building) : sizeIn(building))
const sizeIn = ({ shabM2, usefulM2, usages, dwellings }: RseeBuilding) =>
  ' · ' +
  n(wordsOfUsage(usages[0]) ? (usefulM2 ?? 0) : shabM2, 0) +
  ' m²' +
  (usages[0] === 2 && dwellings > 1 ? L(` · ${dwellings} logements`, ` · ${dwellings} flats`) : '')
/** What a building of a file is, for the list that asks which one to open. */
export function kindOf(building: RseeBuilding) {
  const { usages, dwellings } = building
  if (isMixed(building)) return listOf(usesIn(building).map(use => useNames(use).title.toLowerCase()))
  const words = wordsOfUsage(usages[0])
  if (words) return words.kind
  if (usages[0] === 2) return L('logements collectifs', 'flats')
  return dwellings > 1
    ? L(`${dwellings} maisons décrites ensemble`, `${dwellings} houses described together`)
    : L('maison individuelle', 'single-family house')
}
/** What tells one opened study from another: the building, and what was read of it. */
export const contentOf = ({ position, json, last }: OpenedStudy) =>
  position + json + JSON.stringify(last.report.fileResults ?? null)

// French wording of the export report, by code. The English comes from the library.
const exported: Record<string, string | undefined> = {
  ALTITUDE_CLASS: 'L’altitude : le fichier ne tient qu’une classe (jusqu’à 400 m, jusqu’à 800 m, au-delà).',
  COLOUR_CLASS:
    'Les teintes des murs et du toit : écrites par les facteurs solaires que le calcul en tire (annexe IV, formules 259-260).',
  REQUIRED_BY_THE_SCHEMA:
    'Les champs que le format exige et que le calcul du Bbio n’utilise pas : aucun équipement, aucun réseau, le nombre d’occupants de la méthode, et le premier type d’ouverture pour toutes les baies.',
  LONG_INERTIA:
    'L’inertie sur plusieurs semaines et sur l’année : pas plus que l’inertie quotidienne. Elle compte pour le DH, que ce fichier ne permet pas de calculer.',
  SUMMER_ZONE: 'La zone d’été : à plus de 10 km de la mer. La page ne le demande pas, et le calcul ne l’utilise pas.',
  FINISHED_ATTIC: 'Les combles aménagés sous 1,80 m : aucun. Ils ne comptent que pour les plafonds du Bbio et du Cep.',
  GROUND_FLOOR: 'Le plancher sur terre-plein : écrit par son U équivalent, sans soleil, comme dans les études.',
  EQUIPMENT:
    'Tous les équipements. Le Bbio ne les utilise pas. Le Cep, le Cep,nr et le DH ne peuvent pas se calculer depuis ce fichier.',
  RESULTS: 'Les résultats. Dans une étude, ce sont ceux du moteur officiel, et cet outil n’est pas ce moteur.',
  ADMINISTRATION:
    'Les parties, l’adresse, la date de permis et l’analyse de cycle de vie. Ce fichier n’est pas un dépôt réglementaire.',
  COORDINATES:
    'La latitude et la longitude, qui n’ont pas de champ dans le fichier. Elles ne placent que le soleil de la météo fournie.',
  INITIAL_STATE:
    'L’état de départ de l’année, qui n’a pas de champ dans le fichier. Il peut changer un peu le résultat.',
  SHAPE: 'Les noms, le plan et les positions. Le fichier est un inventaire de parois et ne se dessine pas.'
}

/** The envelope of a house as the text of a study file, and the report of what that file holds. */
export function writeStudy(house: Declared) {
  // An expanded envelope needs no weather: the place alone is checked.
  const declaration = isExpanded(house) ? house : bioclimaticDeclaration(prepare(house, teachingClimate(siteOf(house))))
  try {
    return exportRsee(declaration)
  } catch (error) {
    if (!(error instanceof RseeExportError)) throw error
    // The one refusal that a house of the page can meet: windows beside an inside corner, under an overhang or beside a fin.
    const why = error.path.endsWith('bareLight.kind')
      ? L(
          'Ce format n’a pas de place pour la lumière d’une fenêtre sous une avancée ou une pergola, ou à côté d’une joue ou d’un angle rentrant.',
          'This format has no place for the light of a window under an overhang or a pergola, or beside a fin or an inside corner.'
        )
      : error.message
    throw new Error(
      L('Cette maison ne peut pas être écrite en RSEE. ', 'This house cannot be written as an RSEE. ') + why,
      { cause: error }
    )
  }
}

/** Writes results beside the envelope, as the file of a study holds them. Only for the example of the page. */
export function withResults(xml: string, results: RseeFileResults) {
  const field = (name: string, value: number | undefined) => (value === undefined ? '' : `<${name}>${value}</${name}>`),
    record = (letter: string, inside: string) =>
      `<Sortie_Batiment_${letter}_Collection><Sortie_Batiment_${letter}><Index>1</Index>${inside}</Sortie_Batiment_${letter}></Sortie_Batiment_${letter}_Collection>`
  const { bbio, bbioMax, heatingKWhM2, coolingKWhM2, lightingKWhM2, cep, cepMax, cepNr, cepNrMax, dh, dhMax } = results
  const output =
    record(
      'B',
      field('O_B_Ch_annuel', heatingKWhM2) +
        field('O_B_Fr_annuel', coolingKWhM2) +
        field('O_B_Ecl_annuel', lightingKWhM2) +
        field('O_Bbio_pts_annuel', bbio) +
        field('O_Bbio_Max', bbioMax)
    ) +
    record(
      'C',
      field('O_Cep_annuel', cep) +
        field('O_Cep_Max', cepMax) +
        field('O_Cep_nr_annuel', cepNr) +
        field('O_Cep_nr_Max', cepNrMax)
    ) +
    record(
      'D',
      '<Sortie_Zone_D_Collection><Sortie_Zone_D><Index>1</Index><Sortie_Groupe_D_Collection><Sortie_Groupe_D><Index>1</Index>' +
        field('O_NbDegresHeures', dh) +
        field('O_NbDegresHeures_max', dhMax) +
        '</Sortie_Groupe_D></Sortie_Groupe_D_Collection></Sortie_Zone_D></Sortie_Zone_D_Collection>'
    )
  return xml.replace('</RSET>', `<Sortie_Projet>${output}</Sortie_Projet></RSET>`)
}

/** What the saved file holds in another form, and what it leaves out. */
export const exportNotes = ({ approximated, omitted }: ReturnType<typeof exportRsee>['report']) => {
  const list = (lines: readonly RseeExportNote[]) =>
    h(
      'ul',
      lines.map(line => h('li', L(exported[line.code] ?? line.message, line.message)))
    )
  return [
    h(
      'p',
      L(
        'Ce fichier contient l’enveloppe : parois, fenêtres, ponts thermiques, étanchéité et inertie. Vous pouvez le rouvrir ici. Aucun autre logiciel n’a encore été essayé.',
        'This file holds the envelope: surfaces, windows, thermal bridges, airtightness and inertia. You can open it here again. No other software has been tried yet.'
      )
    ),
    h('h4', L('Écrit autrement', 'Written in another form')),
    list(approximated),
    h('h4', L('Absent du fichier', 'Not in the file')),
    list(omitted)
  ]
}
