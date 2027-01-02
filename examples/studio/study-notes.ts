// The import of a study in words: what was read of the equipment, what was made otherwise or supposed, with its value,
// and why a figure cannot be calculated. The codes are those of the library. A code without words here has its own message.
import { L, n } from './i18n.ts'
import { assumedBlinds, obstacles, questionsOf, temperaturesUsed } from './study-read.ts'
import { divisionOf, numbersOf, partNames, partOfStudy } from './parts.ts'
import { isOffice } from './home-words.ts'
import { withoutHomes } from './use-words.ts'
import { leftOpenWords, useNames } from './uses.ts'
import type { RseeEnergyCode, RseeOfficeCode, RseeSummerCode } from '../../dist/index.js'
import type { EquipmentNote, Figure, Machine, OpenedStudy, Part } from './types.ts'
import type { Use } from './uses.ts'

type Code = RseeEnergyCode | RseeOfficeCode | RseeSummerCode | EquipmentNote['code']
type Said = { readonly code: string; readonly message: string; readonly count?: number }

// ---- The machines
const machineNames: Record<Machine, () => string> = {
  joule: () => L('des radiateurs électriques', 'electric heaters'),
  stove: () => L('un poêle ou un insert', 'a stove or an insert'),
  combustion: () => L('une chaudière', 'a boiler'),
  network: () => L('un réseau de chaleur', 'a heat network'),
  pump: () => L('une pompe à chaleur pour le chauffage', 'a heat pump for heating'),
  'pump-air': () => L('une pompe à chaleur air/air', 'an air-to-air heat pump'),
  'pump-both': () =>
    L('une pompe à chaleur pour le chauffage et l’eau chaude', 'a heat pump for heating and hot water'),
  'water-joule': () => L('un ballon d’eau chaude électrique', 'an electric hot-water tank'),
  'water-combustion': () => L('un ballon d’eau chaude à combustion', 'a hot-water tank with a burner'),
  'water-network': () => L('un ballon d’eau chaude sur réseau de chaleur', 'a hot-water tank on a heat network'),
  'water-outdoor': () =>
    L('un chauffe-eau thermodynamique sur air extérieur', 'a heat pump water heater on outdoor air'),
  'water-extract': () =>
    L('un chauffe-eau thermodynamique sur air extrait', 'a heat pump water heater on extracted air'),
  'water-pump': () => L('un chauffe-eau thermodynamique', 'a heat pump water heater'),
  solar: () => L('des panneaux photovoltaïques', 'solar panels')
}
export const listed = (words: readonly string[]) =>
  words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + L(' et ', ' and ') + words.at(-1)
/** What the file says heats this house and its water. */
export const machinesIn = ({ equipment }: OpenedStudy) =>
  listed((equipment?.machines ?? []).map(machine => machineNames[machine]()))

// ---- Read as written, for the whole report
const read: Partial<Record<Code, string>> = {
  VENTILATION:
    'Ventilation par extraction : débits, coefficient de dépassement de son avis technique (annexe III, tableau 58) et conduits.',
  BALANCED_VENTILATION:
    'Ventilation double flux : débits extraits et soufflés, conduits, ventilateurs, échangeur et by-pass (annexe III, § 6.2.3 et 6.3).',
  ELECTRIC_AIR_COIL:
    'Batterie électrique de la ventilation double flux : elle réchauffe l’air neuf ou protège l’échangeur du gel, pendant la saison de chauffage (annexe III, § 6.3.3.4.6.4, 6.3.3.4.9.1 et 8.11). Son électricité compte dans le chauffage (AMB-435).',
  AIR_INLETS: 'Entrées d’air : module total et coefficient en débit inverse (annexe III, éq. 141 et 146).',
  INERTIA: 'Inerties quotidienne, séquentielle et annuelle (annexe III, § 5.21.3.3).',
  CEILING_FANS_READ:
    'Brasseurs d’air : commande, nombre, débit, puissance et part de la surface qu’ils couvrent (annexe III, § 8.32).',
  HOT_WATER_STORAGE: 'Stockage d’eau chaude : volume, coefficient de pertes et tuyaux dans le volume chauffé.',
  WATER_HEATERS_OF_HOMES:
    'Des chauffe-eau de plusieurs sortes, chacun pour ses logements. Chaque sorte est calculée avec ses robinets et ses tuyaux, et le bâtiment en a la somme.',
  HOT_WATER_LOOP:
    'Boucle d’eau chaude entre la production commune et les logements : longueur, pertes des tuyaux et pompe. Elle perd de la chaleur jour et nuit, et les logements récupèrent une partie de ce qu’elle perd dans le volume chauffé (annexe III, § 9.8.3.2).',
  GAS_BOILER:
    'Chaudière gaz à condensation de chaque logement, pour le chauffage et l’eau chaude : puissance, rendements, pertes à l’arrêt et auxiliaires (annexe III, § 8.19), avec les tuyaux d’eau chaude dans le volume chauffé.',
  SHARED_GAS_BOILER:
    'Chaudières gaz communes à condensation, hors du volume chauffé, pour les radiateurs et un ballon d’eau chaude : nombre, puissance, rendements, pertes à l’arrêt et auxiliaires (annexe III, § 8.19 et 9.14).',
  SHARED_WOOD_BOILER:
    'Chaudières à bois communes, hors du volume chauffé, pour les radiateurs et un ballon d’eau chaude : nombre, puissance, rendements, pertes à l’arrêt et auxiliaires (annexe III, § 8.19 et 9.14).',
  SUBSTATION_WITHOUT_TANK:
    'Sous-station d’un réseau de chaleur qui chauffe l’eau au moment du puisage, sans ballon. Elle ne réchauffe aucune pièce (annexe III, éq. 1480).',
  HEAT_NETWORK:
    'Sous-station d’un réseau de chaleur, pour les radiateurs et l’eau chaude du bâtiment, avec un ballon ou au moment du puisage : nombre, puissance et pertes, avec la part de chaleur renouvelable du réseau (annexe III, § 8.28 et tableau 333).',
  SHARED_HEAT_PUMP:
    'Pompes à chaleur communes sur air extérieur, pour les radiateurs du bâtiment et un ballon d’eau chaude : nombre, performance, limites, compresseur et auxiliaires (annexe III, § 8.23 et 9.14).',
  BOILER_BEHIND_PUMP:
    'Chaudières gaz à condensation derrière les pompes à chaleur, pour le même ballon ou un second, et pour les radiateurs : nombre, puissance, rendements, pertes à l’arrêt et auxiliaires (annexe III, § 8.19 et 9.14).',
  HOT_WATER_SUBSTATION:
    'Seconde sous-station du réseau de chaleur, pour l’eau chaude seule : nombre, puissance et pertes. Elle perd de la chaleur toute l’année, et la première ne chauffe que les pièces (annexe III, § 8.28).',
  HEAT_PUMP_BEFORE_SUBSTATION:
    'Pompes à chaleur sur l’air extrait, qui chauffent d’abord le ballon d’eau chaude commun, et la sous-station du réseau de chaleur après elles : nombre, performance, limites, compresseur et auxiliaires, et leur place dans le ballon (annexe III, § 8.23 et 9.14, AMB-498).',
  EXCHANGER_BESIDE_TANK:
    'Ballon commun d’eau de chauffage, avec un échangeur à côté qui produit l’eau chaude : puissance, débit et pompe. Il est tenu à 60 °C s’il sert plusieurs logements, et sinon à 55 °C (annexe III, § 9.12 et tableau 288, AMB-499).',
  SHARED_HEATING_PIPES:
    'Tuyaux de chauffage entre la production commune et les logements : longueur, pertes et circulateur (annexe III, § 8.9 et 8.10).',
  HEAT_PUMP:
    'Pompe à chaleur air/eau pour le chauffage et l’eau chaude : matrices de performance, compresseur et auxiliaires (annexe III, § 8.23).',
  EXTRACT_AIR_HEAT_PUMP:
    'Pompe à chaleur de chaque logement qui prend sa chaleur dans l’air de la ventilation, pour le chauffage et l’eau chaude : performance, compresseur et auxiliaires (annexe III, § 16.6, AMB-374).',
  RADIATORS:
    'Radiateurs : variations spatiale et temporelle, loi d’eau, débit, circulateur et tuyaux (annexe III, § 8.1, 8.7 et 8.8).',
  HEATING_PUMP:
    'Pompes à chaleur sur air extérieur qui chauffent de l’eau pour les pièces seulement : nombre, performance, limites, compresseur et auxiliaires (annexe III, § 8.23, AMB-348 et AMB-350).',
  HEATED_FLOOR:
    'Planchers chauffants : variation temporelle, loi d’eau, débit, circulateur et tuyaux, aussi à côté de radiateurs avec leur propre circuit (annexe III, § 8.1, 8.7 et 8.8, AMB-350 et AMB-635).',
  COOLED_FLOOR:
    'Planchers que la pompe à chaleur rafraîchit aussi : performance, limites, compresseur et auxiliaires dans ce mode, variation temporelle, débit, circulateurs et tuyaux de l’eau froide. Des températures de départ et de retour, seule celle que la régulation maintient est utilisée (annexe III, § 8.2, 8.7 à 8.10 et 8.23, AMB-352).',
  ELECTRIC_EMITTER:
    'Un émetteur électrique avec son propre générateur, pour sa part de la surface (annexe III, § 8.1.3.2).',
  ELECTRIC_HEATERS: 'Radiateurs électriques : variations spatiale et temporelle, et puissance (annexe III, § 8.1).',
  PRESENCE_DETECTION:
    'Radiateurs électriques avec détection de présence pièce par pièce : 0,15 K de moins dans la consigne, pour leur part de la surface (annexe III, tableau 81 et éq. 799).',
  AIR_UNITS:
    'Pompe à chaleur air/air réversible et ses unités intérieures : performance en chaud et en froid, limites, compresseur et auxiliaires (annexe III, § 8.23).',
  SHARED_AIR_MACHINES:
    'Pompes à chaleur air/air réversibles pour tous les logements du bâtiment, et leurs unités intérieures : nombre, performance en chaud et en froid, limites, compresseur et auxiliaires (annexe III, § 8.17.3.7.2 et 8.23, AMB-261).',
  WOOD_STOVE:
    'Poêle à bois avec thermostat, et radiateurs électriques dans les pièces autour et dans les salles de bains : parts de la surface et de la chaleur, puissances, rendement et auxiliaires du poêle (annexe III, § 8.2.4.1 et 8.22).',
  ELECTRIC_TANK:
    'Ballon d’eau chaude chauffé par une résistance électrique seule : puissance, thermostat et heures de fonctionnement (annexe III, § 8.18 et 9.14).',
  WATER_HEATER:
    'Chauffe-eau thermodynamique sur air extérieur ou extrait : performance, limites et auxiliaires (annexe III, § 8.23).',
  HEATING_BACKUP: 'Appoint électrique du chauffage, après la pompe à chaleur (annexe III, § 8.18).',
  TANK: 'Stockage d’eau chaude : thermostat, heures de fonctionnement et résistance électrique s’il en a une (annexe III, § 9.14).',
  SOLAR_PANELS:
    'Panneaux solaires du bâtiment et leurs onduleurs : nombre, puissance, effet de la température, inclinaison et orientation. Leur électricité va à tous les logements du bâtiment (annexe III, chapitre 12).',
  LIFTS:
    'Les ascenseurs du bâtiment : type, charge, vitesse, course, étages, équilibrage et veille. Leur électricité compte dans le Cep (annexe III, § 10.1).',
  CAR_PARK:
    'Parkings du projet : leur éclairage, et leurs ventilateurs s’ils en ont. Le bâtiment en porte sa part selon la surface (annexe III, § 10.3 et 10.4).',
  // Carried with a stated reading or convention.
  SUBSTATION_RADIATORS_REPRESENTED:
    'Pour le DH, le chauffage est remplacé par des radiateurs à 40 °C sur le réseau de chaleur, sans tuyaux ni pompe. Ils ne fonctionnent jamais pendant la période où le DH se compte (annexe III, § 4.6.3 et 13.5).',
  RADIATORS_REPRESENTED:
    'Pour le DH, les radiateurs de la chaudière sont remplacés par d’autres, à 40 °C, sans tuyaux ni pompe. Ils ne fonctionnent jamais pendant la période où le DH se compte (annexe III, § 4.6.3 et 13.5).',
  BOILER_READING:
    'Le fichier donne les rendements de la chaudière sur le pouvoir calorifique inférieur. Ils sont divisés par 1,11 (annexe III, tableau 116). Un rendement de plus de 100 % à charge partielle montre qu’elle est à condensation.',
  HEATING_REPRESENTED:
    'Pour le DH, le chauffage est remplacé par un émetteur électrique. Il ne fonctionne jamais pendant la période où le DH se compte (annexe III, § 4.6.3 et 13.5).',
  COOLING_REPRESENTED:
    'Pour le DH, la climatisation est éteinte, comme la méthode le demande (annexe III, § 13.5.3.1).',
  AIR_UNIT_ROOMS:
    'Le fichier donne la part de surface des unités intérieures et des radiateurs électriques, mais ni leurs pièces ni le nombre d’unités. Chacun chauffe seul ses pièces, les radiateurs sont ceux des salles de bains, et une unité dessert au plus 100 m² (annexe III, § 8.2.3).',
  AIR_MACHINES_SHARED:
    'Les machines sur air extérieur servent tous les logements. Chacun reçoit une part égale de leur puissance, et les machines se partagent chaque demande selon leur puissance nominale (annexe III, éq. 1017 à 1028). Les logements sont calculés comme un seul groupe : la chaleur ne passe jamais d’un logement refroidi à un logement chauffé (AMB-261).',
  INDOOR_FANS:
    'Les unités intérieures à gaines ont leurs propres ventilateurs. La puissance du fichier est lue comme celle de toutes les unités de la ligne. Les batteries froides sont à 9 °C et sèchent aussi l’air, ce qui demande plus de froid (annexe III, § 8.1.3.8 et 8.3.3, AMB-262).',
  AUXILIARY_ZERO:
    'Le fichier donne à la pompe à chaleur une puissance d’auxiliaires certifiée de 0 : selon le texte, aucune consommation en veille n’est comptée. Son mode froid utilise le code 2 pour une valeur par défaut, donc 0 n’est pas lu comme un défaut (AMB-263). En froid, le calcul au plus proche des résultats officiels compte bien une veille, celle du mode froid (AMB-318).',
  HOT_WATER_REPRESENTED:
    'Pour le DH, la machine qui chauffe l’eau est remplacée par une autre, sur air extérieur, qui garde l’eau stockée à 55 °C jour et nuit. Le DH dépend de la chaleur que perdent les ballons et les tuyaux, et leurs pertes viennent du fichier.',
  BOILER_LEFT_OUT:
    'Une chaudière gaz se trouve dans le volume chauffé, derrière les pompes à chaleur. Calculé seul, le DH compte les pertes des ballons, dont l’eau reste à 55 °C, mais pas celles de la chaudière (AMB-307).',
  ELECTRIC_TANK_REPRESENTED:
    'Pour le DH, la résistance d’un ballon électrique est remplacée par une machine sur air extérieur au moins aussi puissante. Le thermostat et ses heures viennent du fichier (AMB-236).',
  ELECTRIC_TANK_DEFAULT:
    'Le fichier dit que les pertes du ballon sont celles par défaut, et que c’est un ballon électrique, debout ou couché. Nous prenons la ligne de ce ballon (annexe III, tableau 282, p. 1091), aussi quand une pompe à chaleur le chauffe. Si le fichier écrit une autre valeur à côté, elle ne sert pas. Le format publié n’explique pas ses numéros : 1 pour couché et 2 pour debout, c’est notre lecture (AMB-236 et AMB-311).',
  TANKS_OUTSIDE:
    'Les ballons communs sont hors du volume chauffé. Ni eux ni ce qui les chauffe ne réchauffent les logements : le DH n’en dépend pas (annexe III, § 9.14.3.2.6).',
  WATER_PIPES_OUTSIDE:
    'Des tuyaux d’eau chaude vers les robinets passent en partie hors du volume chauffé. Ce qu’ils y perdent ne réchauffe aucune pièce : le DH est calculé sans cette partie (annexe III, éq. 1732 et 1733). Le Cep compte ces pertes derrière une pompe à chaleur qui fait aussi l’eau chaude. Derrière un autre équipement, il n’est pas calculé (AMB-266).',
  TANKS_OF_GROUPS:
    'Des ballons d’eau chaude servent plusieurs groupes ou les deux zones. Chacun en a une part selon sa surface, avec sa propre eau chaude (annexe III, éq. 988 et 2362).',
  LOOP_OF_BUILDINGS:
    'La boucle d’eau chaude dessert plusieurs bâtiments, zones ou groupes. Celui-ci en a sa part selon la surface (annexe III, éq. 1737).',
  FILE_WITHOUT_HOT_WATER:
    'Les résultats du fichier ne comptent pas l’eau chaude, alors qu’il décrit des robinets. Notre calcul la compte : son Cep ne se compare pas à celui du fichier.',
  HOT_WATER_NETWORK_MISSING:
    'Les robinets renvoient à un réseau d’eau chaude que le fichier ne contient pas. Seule la sous-station peut chauffer cette eau : nous les y relions directement, sans tuyaux entre les deux (annexe III, § 9.7.3). Si ces tuyaux existent, ils perdent de la chaleur que nous ne comptons pas, et le Cep est trop favorable.',
  LOOP_WITHOUT_LOSS:
    'Le fichier donne des pertes nulles aux tuyaux de la boucle d’eau chaude. Nous les prenons telles quelles, mais tout tuyau perd de la chaleur : le Cep peut être trop favorable.',
  WOOD_BOILER_READING:
    'Le fichier donne les rendements des chaudières à bois sans la chaleur de la vapeur d’eau. Ils sont divisés par 1,08 (annexe III, tableau 116). L’eau des chaudières est à 70 °C au moins, comme le texte le fixe.',
  WOOD_BOILER_DEFAULT_LOSS:
    'Le fichier donne aux pertes à l’arrêt des chaudières à bois une valeur par défaut. Avec celle du texte (annexe III, éq. 1074 et tableau 118), le Cep selon le texte est sans doute beaucoup trop élevé : il l’était de 72 et 80 % dans les deux bâtiments de la seule étude comparée. Le calcul proche de l’officiel prend la valeur par défaut de la méthode de 2012 pour un chargement manuel. Elle a été trouvée sur cette même étude. Un Cep proche de celui du fichier ne confirme donc rien, et le fichier indique peut-être un chargement automatique.',
  HEAT_NETWORK_READING:
    'Le fichier donne le type de réseau de chaleur et la classe d’isolation de la sous-station par des nombres qu’il n’explique pas. Ils sont lus dans l’ordre du tableau 247 de l’annexe III. Ils ne changent que les pertes de la sous-station.',
  TANKS_AND_HOMES:
    'Le nombre de ballons identiques n’est pas celui des logements qu’ils servent. Chaque ballon reçoit une part égale de leur eau chaude (annexe III, éq. 1952).',
  MEAN_HOME:
    'Plusieurs logements décrits ensemble. Un logement moyen est calculé : son DH et ses consommations par m² sont ceux de l’ensemble.',
  CONDENSER:
    'Le fichier ne décrit pas l’échange entre la pompe à chaleur et l’eau du ballon. Il a la valeur conventionnelle d’un chauffe-eau.',
  EXTRACT_AIR_WITHOUT_LIMIT:
    'La méthode ne donne pas de température minimale à l’air extrait après une pompe à chaleur qui chauffe les pièces et l’eau : le débit d’air ne limite donc pas sa chaleur. Une limite dans le fichier est sans effet. Le Cep peut être un peu trop favorable (AMB-375). Des conduits pour lesquels le fichier ne nomme pas de local non chauffé passent dehors.',
  EXTRACT_AIR_PUMP_AT_REST:
    'D’après le fichier, la pompe à chaleur sur air extrait ne consomme rien à l’arrêt. C’est repris tel quel, car la méthode permet une part de 0. Sa valeur par défaut serait de 2 % de la puissance de la machine (annexe III, p. 1451 et 1471, AMB-379).',
  EXTRACTED_AIR_ELSEWHERE:
    'Une pompe à chaleur ou un chauffe-eau thermodynamique prend sa chaleur, d’après le fichier, dans le caisson de ventilation d’autres logements du bâtiment. La machine reçoit l’air, les conduits et le ventilateur de ce caisson. Cet air est supposé aussi chaud que celui de ses propres logements, car chaque partie du bâtiment est calculée seule (AMB-286). Si le numéro du caisson est une erreur de l’étude, le Cep change un peu.',
  EMITTER_CLASS_CORRECTED:
    'Le fichier donne à la pompe à chaleur une classe d’émetteurs qui n’est pas celle des radiateurs qu’elle chauffe : 1 est pour des planchers lourds et 4 pour l’air (annexe III, p. 752 et 809). Le texte définit la classe par les émetteurs : nous prenons 2, celle des radiateurs (AMB-287).',
  WATER_BELOW_NEED:
    'La pompe à chaleur produit une eau à température constante, plus basse que celle dont les radiateurs ont besoin au dimensionnement. Le texte juge une telle installation incohérente (annexe III, éq. 983, p. 665). Elle est calculée à la température du fichier, comme le dit l’éq. 1010. Son COP, et donc le Cep, peuvent être trop favorables. Vérifiez les deux températures dans l’étude (AMB-287).',
  ROOM_AND_WATER_MACHINE:
    'Dans chaque logement, une seule unité extérieure chauffe l’air des pièces et le ballon, et rafraîchit les pièces si le fichier le dit. Ses performances pour chaque usage, ses limites, son compresseur et ses auxiliaires viennent du fichier. À chaque heure, l’eau chaude passe en premier (annexe III, § 8.23.3.7, AMB-300 à AMB-302).',
  AIR_HEATING:
    'Dans chaque logement, une machine air/air chauffe seulement, par ses unités intérieures. Ses performances, ses limites, son compresseur et ses auxiliaires viennent du fichier (annexe III, § 8.23, AMB-278).',
  AIR_UNIT_CLASS:
    'Le fichier donne à une machine air/air la classe d’émetteurs des ventilo-convecteurs (3), et non celle des systèmes à air (4). Elle est calculée ainsi : après un arrêt, elle met 6 minutes à monter en température au lieu de 2 (annexe III, tableau 216, p. 809, AMB-278).',
  INDOOR_FANS_MODULATED:
    'Les unités intérieures gainables ont leurs propres ventilateurs. La puissance et le débit du fichier sont lus comme ceux de toutes les unités décrites ensemble. La batterie froide n’est froide qu’autant que le besoin de l’heure le demande, 9 °C au moins, et elle assèche l’air quand elle est assez froide (annexe III, éq. 819 et 820, AMB-270).',
  AIR_GENERATIONS:
    'Les unités intérieures dépendent de plusieurs machines, ou d’une machine qui sert aussi un autre groupe de la zone. Chaque machine reçoit le besoin de ses unités, selon leur part de la surface. Les groupes se partagent sa consommation selon ce qu’ils demandent (AMB-271).',
  SORTS_OF_HEATERS:
    'Les pièces sans unité intérieure ont deux sortes d’émetteurs électriques. Chacune chauffe sa part de la surface (AMB-272).',
  WRITTEN_SHARES:
    'Des unités intérieures et des émetteurs électriques chauffent les mêmes pièces. Chacun donne la part de chaleur écrite dans le fichier, divisée par la somme de toutes les parts (annexe III, éq. 796 à 799, AMB-303).',
  SHARES_NOT_OF_TABLE:
    'Les parts de chaleur écrites dans le fichier pour les unités intérieures et les émetteurs électriques ne sont pas celles du tableau pour cette zone climatique (annexe III, p. 532), ou leur somme n’est pas un. Elles sont calculées comme elles sont écrites (AMB-304).',
  PART_COOLED:
    'D’après le fichier, une partie seulement de la surface est climatisée. La méthode rafraîchit quand même tout le groupe, et les unités présentes donnent tout le froid (annexe III, éq. 797 et 798, AMB-305).',
  COOLING_NOT_USED:
    'La machine peut rafraîchir, mais le bâtiment n’est pas climatisé d’après le fichier. Elle ne chauffe donc que les pièces et l’eau (AMB-306).',
  AUXILIARY_DEFAULT:
    'Le fichier marque la puissance des auxiliaires de la machine air/air comme une valeur par défaut, et donne aussi une part. Nous prenons la valeur par défaut de 2 %, et non cette part (AMB-273). Si la machine rafraîchit aussi, le calcul au plus proche des résultats officiels prend en froid la veille du mode froid (AMB-318).',
  TANK_SHARE_ZERO:
    'Le fichier donne à l’appoint électrique ou à la chaudière derrière la pompe à chaleur une part nulle du ballon. Le haut du ballon n’aurait alors pas d’eau : il est calculé avec quatre couches égales (AMB-275).',
  WATER_HEATERS_BY_HOMES:
    'Le fichier compte un chauffe-eau, ou une pompe à chaleur avec son ballon, par logement dans une génération qui sert plusieurs groupes. Chaque groupe reçoit ceux de ses logements, et non une part de tous selon la demande (AMB-286). La chaleur que perdent tous les ballons est partagée selon la surface (AMB-367).',
  EXTRACTED_AIR_SHARED:
    'Plusieurs chauffe-eau prennent leur chaleur dans l’air d’un même caisson de ventilation. Chacun est calculé avec tout l’air de ce caisson, comme l’équation est écrite (annexe III, éq. 1453). Le même air peut donc donner sa chaleur plusieurs fois : le Cep peut être un peu trop favorable.',
  WATER_COMPRESSOR:
    'Le fichier donne au chauffe-eau thermodynamique un compresseur à vitesse variable, et il est calculé ainsi (annexe III, § 8.23.3.7.4.2). Le texte suppose qu’une machine mesurée par l’essai habituel fonctionne en marche-arrêt (éq. 2260, p. 1288). Nous suivons le fichier (AMB-243).',
  EXTRACTED_AIR_PATH:
    'La température la plus basse de l’air extrait après le chauffe-eau est reprise telle quelle, même à 0 °C. Des conduits pour lesquels le fichier ne nomme pas de local non chauffé passent dehors.',
  HOMES_ON_TAPS:
    'Les nombres de logements des émetteurs d’eau chaude ne donnent pas ensemble celui du bâtiment. Chaque émetteur garde le sien, comme au § 9.6.3.2.2.2 de l’annexe III : un logement peut en avoir plusieurs.',
  BALANCED_CODES:
    'Le fichier n’explique pas ses codes pour la ventilation double flux. Une bouche de code 1 souffle l’air, et l’efficacité de l’échangeur est déclarée, justifiée ou certifiée pour 0, 1 et 2, dans l’ordre de l’annexe III (p. 346). Les conduits hors du volume chauffé sont dans le local non chauffé que le fichier nomme pour le caisson, sinon à l’air libre. Aucune étude réelle avec une telle ventilation dans chaque logement n’a encore été comparée à nos résultats (AMB-432).',
  BALANCED_UNITS_OF_HOMES:
    'Des caissons double flux avec des débits, des conduits ou des ventilateurs différents, tous avec le même échangeur. Chaque logement reçoit leur moyenne, très proche de la somme de tous sans être la même (AMB-432).',
  BALANCED_BESIDE_EXTRACTION:
    'Des logements en simple extraction, et une ventilation double flux pour d’autres pièces du même groupe, comme une salle commune. La méthode n’a qu’une température d’air pour tout le groupe : les débits des deux s’additionnent (AMB-434).',
  AIR_UNIT_IN_WINTER:
    'La ventilation double flux a une batterie à eau chaude, une batterie dont il manque des valeurs ou un humidificateur. Cela n’est pas compté pour le DH, car tout s’arrête avec le chauffage (AMB-433).',
  FROST_LIMIT_ZERO:
    'L’échangeur de la ventilation double flux est protégé du gel avec une température limite de 0 °C pour l’air rejeté. Dans le fichier, 0 peut aussi vouloir dire qu’aucune valeur n’est donnée. L’annexe III retient 5 °C par défaut pour les logements (tableau 62, p. 379), et la batterie consomme alors davantage (AMB-436).',
  OUTLETS_OF_HOME:
    'Un logement a plusieurs bouches ou caissons de ventilation. Leurs débits, les fuites de leurs conduits et la puissance des ventilateurs sont additionnés. Ces valeurs sont les mêmes à chaque heure : une seule bouche avec la somme donne donc le même air (annexe III, éq. 403, 412 et 641, AMB-607).',
  VENTILATION_OF_MEAN_HOME:
    'Plusieurs caissons de ventilation, ou des réseaux qui diffèrent. Chaque logement reçoit la moyenne de leurs débits, de leurs fuites et de la puissance des ventilateurs. Ces valeurs sont les mêmes à chaque heure : les résultats sont donc ceux du bâtiment (annexe III, § 6.2 et 6.5).',
  ANNUAL_INERTIA_CLASS:
    'Le fichier a le code 3 ou 4 pour l’inertie annuelle, que l’annexe III (p. 313) ne connaît pas. À côté, il donne la capacité et la surface d’échange d’une classe des règles Th-Bat : 2000 kJ/(K·m²) pour légère ou 6000 pour moyenne, avec 1 m²/m². Nous les lisons comme des valeurs saisies (AMB-284).',
  ANNUAL_INERTIA_CODE:
    'Le fichier a pour l’inertie annuelle un code que l’annexe III (p. 313) ne connaît pas. Sa capacité est celle de l’inertie séquentielle, que le défaut reprend aussi : les deux lectures donnent la même valeur.',
  SEQUENTIAL_AREA:
    'Le fichier donne une classe d’inertie séquentielle avec une autre surface d’échange que celle des règles Th-Bat (tableaux 89 et 110). Dans ces règles, la classe détermine la surface : nous prenons celle-ci, et non celle du fichier.',
  LATER_PERMIT:
    'Le permis est postérieur au 30 avril 2026. Les valeurs U, les ponts thermiques et l’inertie sont pris tels quels : le fichier ne dit pas s’ils suivent les règles Th-Bat du 29 avril 2026, et nous ne l’avons pas vérifié.',
  LEAKAGE_CLASS:
    'La classe d’étanchéité des conduits est lue dans l’ordre du tableau 59 de l’annexe III : 0 à 3 pour A, B, C et le défaut. Le fichier n’explique pas ses codes.',
  OVERRUN_LINE:
    'Des bouches n’ont pas d’évaluation propre. Si d’autres en ont une, chaque bouche garde son coefficient, pondéré par son débit. Le code du coefficient de dépassement est lu dans l’ordre du tableau 58 de l’annexe III : 0 pour le défaut, 1,30, et 1 pour des bouches autoréglables certifiées, 1,15. Le fichier n’explique pas ses codes.',
  PEAK_DURATION_CODE:
    'La durée du grand débit de ventilation suit la commande des bouches, lue dans l’ordre du tableau 57 de l’annexe III : 0 pour une commande à la main, 14 h par semaine, et 1 pour une temporisation, 7 h. Le fichier n’explique pas ses codes.',
  PEAK_DURATION:
    'La durée du grand débit de ventilation n’est pas dans le fichier. Elle est de 14 h par semaine, le défaut du tableau 57 de l’annexe III.',
  CEILING_FAN_CODES:
    'Le fichier n’explique pas ses codes pour le réglage des brasseurs d’air et pour le statut de leur débit et de leur puissance. Ils sont lus à partir de 0, dans l’ordre du § 8.32 de l’annexe III : 0 pour un réglage à la main, 1 pour un thermostat et 2 pour une commande tout automatique, et de 0 à 2 pour des valeurs certifiées, justifiées et déclarées. La hauteur des pièces concernées est la moyenne du groupe.',
  CEILING_FAN_SHARE:
    'Des brasseurs d’air pour lesquels le fichier donne 0, ou rien, comme part de la surface occupée (Rat_Us). Nous le lisons comme un champ non rempli : la valeur du tableau 257 de l’annexe III pour cet usage du bâtiment compte (AMB-443).',
  CEILING_FAN_CONTROLS:
    'Des brasseurs d’air ont un thermostat ou une commande tout automatique. Leurs trois écarts de température sont lus dans l’ordre du § 8.32.3.2.4 de l’annexe III : arrêt, vitesse maximale et démarrage. Les fichiers qui ont servi à vérifier cette lecture n’ont pas de tels brasseurs (AMB-401).',
  SHUTTER_SOLAR_FACTORS:
    'Le fichier donne un seul jeu de facteurs solaires pour une baie volet fermé. Il sert en hiver et en été.',
  CHARGE_EXCHANGER:
    'Le fichier ne décrit pas l’échangeur entre la pompe à chaleur et le ballon. Il est de 6 W/K par litre de ballon.',
  WATER_LAW:
    'La température de départ la plus basse et la limite extérieure de la loi d’eau ne sont pas dans le fichier. Elles sont de 20 °C et 15 °C, les défauts du tableau 95 de l’annexe III.',
  AUXILIARY_STATUS:
    'Le statut 0 de la puissance des auxiliaires de la pompe à chaleur est lu comme une valeur certifiée (annexe III, § 8.23.3.6.1), alors qu’un tableau de nomenclature donne 0 pour le défaut.',
  SHARED_ELECTRIC_GENERATOR:
    'Le fichier rattache le générateur de l’émetteur électrique à un autre bâtiment. Celui-ci en reçoit un à lui, avec toute la puissance du générateur partagé. Il garde aussi sa propre saison de chauffage. Avec un raccordement permanent, la méthode chauffe tous les bâtiments reliés tant que l’un d’eux est dans sa saison (annexe III, éq. 839 et 840) : le Cep peut alors être trop bas ici, jusqu’à 1 % environ.',
  BUILDINGS_ON_ONE_PLANT:
    'La production de chaleur sert aussi d’autres bâtiments du fichier. Ce qu’elle consomme à chaque heure dépend de ce que tous demandent : nous les calculons ensemble, et chacun garde son Cep (annexe III, éq. 993 à 1004, AMB-256).',
  ROOMS_WITHOUT_EMITTER:
    'Les émetteurs du fichier ne desservent pas toute la surface. La méthode chauffe quand même tout le groupe : les émetteurs présents donnent toute la chaleur (annexe III, éq. 797, p. 520, AMB-258).',
  HEATERS_JOINED:
    'Le fichier donne plusieurs générateurs aux radiateurs électriques, par exemple un pour les salles de bains. Nous en calculons un seul, avec la somme des puissances. L’écart ne vient que des heures où l’un d’eux est trop faible.',
  ZONES_SHARE_HEATERS:
    'Les radiateurs électriques des deux zones ont un générateur commun. Chaque zone a sa part de la puissance selon la surface. S’il reste raccordé toute l’année, les deux zones ont la même saison de chauffage (annexe III, éq. 839 et 840).',
  UNLIKE_HOMES:
    'Les logements n’ont pas tous le même équipement : des chaudières gaz de plusieurs sortes, ou des chaudières dans une partie des logements et des radiateurs électriques avec des ballons électriques dans les autres. La méthode calcule une seule température pour tous. Chaque équipement chauffe sa part de la surface et l’eau de ses propres logements (annexe III, éq. 797 et 810, AMB-372).',
  HEAT_PUMPS_OF_HOMES:
    'Les logements d’un même groupe ont des pompes à chaleur de plusieurs sortes, chacune avec son ballon. La méthode calcule une seule température pour tous. Chaque pompe à chaleur chauffe sa part de la surface et l’eau de ses propres logements (annexe III, éq. 797 et 810, AMB-431).',
  SOLAR_PANEL_LOSS_SIGN:
    'Le fichier donne un coefficient de température négatif aux panneaux solaires, comme les fiches techniques. La méthode l’attend positif : c’est ce qu’un panneau perd par degré. Nous le prenons sans son signe (annexe III, tableau 327, AMB-373).',
  BOILERS_OF_BOTH_ZONES:
    'Le fichier réunit les chaudières gaz de tous les logements des deux zones en une seule production. Chaque chaudière y a la même part de la demande (annexe III, éq. 1081), et ce qu’elles perdent chauffe les deux zones selon la surface (AMB-370). L’autre lecture, où chaque zone n’a que ses propres chaudières, donne presque le même Cep au bâtiment, mais un DH et un Cep un peu différents à chaque zone.',
  RADIATORS_WITH_COMPUTERS:
    'Des radiateurs chauffés par des ordinateurs (annexe III, § 16.14). La plus grande partie de l’électricité des ordinateurs ne compte dans aucun poste, comme le dit la méthode. Deux lectures du texte comptent : en veille, ces radiateurs ne donnent pas de chaleur que personne n’a demandée (AMB-332), et chaque génération chauffe sa propre part de la surface (AMB-333).',
  RADIATOR_CLASS:
    'Le fichier donne aux radiateurs une classe de variation spatiale que le texte réserve à l’air soufflé. C’est un choix de l’étude : nous la prenons telle quelle. Sous un plafond de moins de 4 m, elle compte 0 K, contre 0,2 K pour la classe des émetteurs rayonnants. Le Cep peut donc être un peu trop favorable (annexe III, tableau 82, p. 514, AMB-331).',
  CAR_PARK_VENTILATION:
    'Un parking ventilé. Ses ventilateurs suivent le § 10.3 de l’annexe III tel qu’il est imprimé, sans comparaison avec une vraie étude.',
  CAR_PARK_CLOSED:
    'L’éclairage d’un parking de bureaux ou de commerces quand il est fermé. Le fichier a un code pour cela : nous lisons 1 comme un éclairage éteint. Le tableau 322 de l’annexe III donne les codes dans l’autre sens, mais les résultats écrits dans deux études ne s’accordent qu’avec cette lecture (AMB-091).',
  CAR_PARK_DETECTION:
    'Les heures de détection de présence du parking sont lues comme une première et une dernière heure, comme dans le texte (annexe III, p. 1331). Le fichier ne le dit pas.',
  LIGHTING_POWER:
    'Le fichier donne une puissance d’éclairage qui n’est pas le 1 W/m² que la méthode fixe pour un logement (annexe III, § 7.1.3). L’éclairage est celui de la méthode.',
  // Offices.
  OFFICE_LAMPS:
    'Les lampes installées dans chaque type de local : leur puissance, leur commande selon la présence et la lumière du jour, et l’éclairement que le projet demande sur les bureaux (annexe III, § 7.1.3.2).',
  OFFICE_VENTILATION:
    'La ventilation installée : les débits quand le bâtiment est occupé et quand il est vide, les conduits, les ventilateurs et l’échangeur (annexe III, § 6.2.3 et 6.3).',
  EXTRA_VENTILATION:
    'La surventilation contre la chaleur, avec ses heures, ses températures et son débit (annexe III, § 6.12).',
  EVAPORATIVE_COOLING:
    'De l’eau qui s’évapore dans l’air extrait avant l’échangeur, au-dessus de la température intérieure donnée par le fichier (annexe III, § 6.3.3.4).',
  AIRING_BY_HAND:
    'L’air neuf par des fenêtres que les occupants ouvrent, pour les locaux sans système (annexe III, § 6.2.3).',
  OFFICE_CODES:
    'Le fichier n’explique pas ses codes pour les lampes, les bouches et les conduits. Ils sont lus dans l’ordre des tableaux 57, 58, 59, 78 et 79 de l’annexe III (AMB-392).',
  DUCT_AREA_DEFAULT:
    'Le fichier ne donne pas la surface des conduits. Elle est de 0,05 m² par m³/h, le défaut du texte (annexe III, éq. 424 et tableau 60, AMB-392).',
  COOLING_SWITCHED_OFF:
    'Il y a une climatisation. Le DH se calcule comme si elle était éteinte (annexe III, § 13.5.3.1).',
  WINTER_AIR_TREATMENT:
    'En hiver, la centrale de ventilation chauffe l’air neuf sans dire à quelles températures, ou l’humidifie sans dire jusqu’où. Cela n’est pas compté, car tout s’arrête bien avant la période du DH (AMB-393).',
  OFFICE_HUMIDIFIER_UNUSED:
    'Une centrale de ventilation qui chauffe ou refroidit les locaux selon leur besoin a un humidificateur d’hiver. Dans l’annexe III, une telle centrale n’humidifie jamais l’air en hiver (p. 380 et Éq. 600, AMB-661). Il n’est donc pas compté.',
  SUPPLY_COOLING_OFF:
    'La centrale de ventilation peut refroidir l’air neuf. C’est de la climatisation, éteinte pour le DH (annexe III, § 13.5.3.1).',
  AUTOMATIC_WINDOWS:
    'Des fenêtres qui s’ouvrent automatiquement, selon les réglages par défaut de l’annexe III : jour et nuit, aussi quand il n’y a personne (§ 5.13.3.1.3, AMB-394).',
  AUTOMATIC_WINDOWS_OWN:
    'Des fenêtres qui s’ouvrent automatiquement selon les réglages du fichier pour chaque saison (§ 5.13.3.1.3). Les six nombres sont lus dans l’ordre du tableau 37 de la méthode de 2012. Aucune étude avec de telles fenêtres n’a été comparée (AMB-584).',
  AUTOMATIC_WINDOWS_CODE:
    'Le fichier demande les réglages par défaut des fenêtres qui s’ouvrent automatiquement, avec d’autres nombres à côté de ce code. Les réglages par défaut de l’annexe III comptent (AMB-584).',
  EXTRACTION_KEEPS_ITS_FLOW:
    'Un système qui ne fait qu’extraire l’air a des réglages de surventilation. Il garde son débit habituel (AMB-395).',
  OFFICE_WATER_HEATERS:
    'L’eau chaude de chauffe-eau électriques instantanés, sans ballon. Ses tuyaux chauffent les locaux (annexe III, § 8.18 et 9.7, AMB-681).',
  OFFICE_HOT_WATER:
    'L’eau chaude de ballons électriques dans le volume chauffé. Les ballons et leurs tuyaux chauffent les locaux (annexe III, § 9.5 à 9.10, AMB-396).',
  OFFICE_HEATERS:
    'Des émetteurs électriques, avec leur régulation et ce qui les relance après une nuit ou un week-end (annexe III, § 8.1, 8.5 et 8.18, AMB-398, AMB-410).',
  OFFICE_AIR_MACHINES:
    'Des machines air/air qui ne font que chauffer, avec les ventilateurs de leurs unités intérieures (annexe III, § 8.23.3 et 8.1.3.8, AMB-411). Le statut de la puissance des auxiliaires est lu comme dans les logements (AMB-090).',
  OFFICE_HEAT_NETWORK:
    'Un réseau de chaleur : la sous-station, les canalisations et les pompes des radiateurs, et la batterie qui préchauffe l’air soufflé (annexe III, § 8.7 à 8.12 et 8.28, AMB-251 et AMB-412).',
  OFFICE_BOILER:
    'Des chaudières gaz à condensation ou des chaudières bois, avec les radiateurs, leurs canalisations et leurs pompes, et la batterie qui préchauffe l’air soufflé. Elles peuvent aussi faire l’eau chaude, avec ou sans ballon (annexe III, § 8.7 à 8.12, 8.19 et 9.14, AMB-650).',
  OFFICE_MACHINE:
    'Une seule machine sur l’air extérieur chauffe l’eau d’un plancher et l’eau chaude, et rafraîchit le plancher l’été si le bâtiment est climatisé (annexe III, § 8.7 à 8.10, 8.23.3 et 9.14, AMB-415 à AMB-419).',
  OFFICE_CIRCUITS:
    'Des machines sur l’air extérieur chauffent l’eau de radiateurs, de ventilo-convecteurs, de planchers ou de la centrale de ventilation, et rafraîchissent celle des ventilo-convecteurs et de la centrale, avec leurs canalisations et leurs pompes. Elles peuvent aussi chauffer le ballon d’eau chaude, et des émetteurs électriques peuvent les compléter (annexe III, § 8.1.3, 8.7 à 8.12, 8.23 et 9.14, AMB-422 à AMB-425 et AMB-676).',
  SEVERAL_UNITS:
    'Plusieurs centrales double flux servent les mêmes locaux. Chacune est calculée séparément, puis leur air et leur électricité s’additionnent. Aucune étude avec de telles centrales n’a encore été comparée (AMB-573).',
  SHARED_EXTRACTION:
    'Un système qui ne fait qu’extraire l’air sert plusieurs groupes. Chacun a ses bouches et ses conduits, et une part du ventilateur selon l’air qu’il donne (annexe III, éq. 642). Aucune étude avec un tel système n’a encore été comparée (AMB-586).',
  OFFICE_RECIRCULATION:
    'Une centrale à débit constant qui souffle de nouveau une partie de l’air repris (type 2, annexe III, § 6.3.3.4.3). La part d’air neuf dépend de l’heure et des températures (éq. 432 à 441). Aucune étude avec une telle centrale n’a encore été comparée (AMB-587).',
  OFFICE_UNIT_BY_NEED:
    'Une centrale qui chauffe ou refroidit les locaux selon leur besoin, par la température de son air (type 3) ou par son débit (type 4). L’heure est calculée une seconde fois quand ses batteries chauffent ou refroidissent (annexe III, § 6.3.3.1.5 et 6.3.3.5). Aucune étude avec une telle centrale n’a encore été comparée (AMB-595 et AMB-658).',
  FRESH_SHARE_CONTRADICTED:
    'La part d’air neuf écrite pour la centrale (T_aux_AN) n’est pas celle de ses débits. Le texte de 2020 n’utilise pas ce champ : ses débits comptent (annexe III, éq. 393, AMB-587).',
  OFFICE_UNIT_CODE_UNUSED:
    'Une centrale double flux tout air neuf (type 1) avec un code (Type_CTA_DAC) que le format publié n’explique pas. L’annexe III parle de « CTA DAC » pour une centrale qui recycle l’air, et n’a rien de plus à calculer pour le type 1. Le code n’est donc pas utilisé (AMB-601).',
  OFFICE_AIR_INLETS:
    'Entrées d’air : module total et coefficient en débit inverse (annexe III, éq. 141 à 149). Aucune étude sans logements qui en a n’a encore été comparée (AMB-585).',
  SHARED_UNIT:
    'Une même centrale double flux sert plusieurs groupes. Chacun a ses bouches et ses conduits, et les ventilateurs sont ceux de la centrale entière (AMB-486).',
  CONTROL_CONTRADICTED:
    'Des bouches ont le code d’une commande selon la présence ou le nombre de personnes, et à côté le facteur 1 des bouches sans commande. Le code compte : leur débit est de 0,9 ou 0,8 fois celui du projet. Avec le facteur 1, il y aurait plus d’air neuf à chaque heure d’occupation (annexe III, tableau 57, AMB-488).',
  RUN_OPTION:
    'Le fichier demande à son logiciel une option (Simu/Option_Sensibilite) que ni le format publié ni l’annexe III n’expliquent. Elle n’est pas utilisée (AMB-488).',
  TEACHING_DH_ONE_STUDY: 'Le DH d’un seul bâtiment d’enseignement supérieur a été comparé avec ce calcul (AMB-485).',
  SCHOOL_YEAR_NOT_COMPARED:
    'Aucun DH ni Cep d’une école, d’un collège ou d’un lycée n’a encore été comparé avec ce calcul (AMB-570).',
  OFFICE_FANS_NOT_COMPARED:
    'Des brasseurs d’air dans un bâtiment sans logements. Ils suivent le texte, et aucune étude avec de tels brasseurs n’a encore été comparée (AMB-659).',
  CANTEEN_YEAR_NOT_COMPARED: 'Aucun DH ni Cep d’une cantine scolaire n’a encore été comparé avec ce calcul (AMB-642).',
  RESTAURANT_YEAR_NOT_COMPARED: 'Aucun DH ni Cep d’un restaurant n’a encore été comparé avec ce calcul (AMB-662).',
  USE_YEAR_NOT_COMPARED:
    'Aucun DH ni Cep de cet usage n’a encore été comparé avec ce calcul (AMB-664, AMB-666, AMB-668 et AMB-670).',
  SPORTS_HALL_YEAR_NOT_COMPARED: 'Aucun DH ni Cep d’un gymnase n’a encore été comparé avec ce calcul (AMB-644).',
  NO_NOISE_CATEGORY:
    'Le fichier ne donne pas la catégorie de contraintes extérieures (Categorie_CE) : le DH maximal n’est donc pas connu. La date du permis sert quand même (AMB-571).',
  NO_CEP_OF_GROUPS:
    'Un autre groupe de la zone a des équipements dont l’énergie n’est pas calculée. Les groupes partagent leur air et peut-être leurs équipements : aucun d’eux n’a donc de Cep.',
  PLANT_OF_SEVERAL_USES:
    'La chaufferie, la pompe à chaleur ou la sous-station sert plusieurs usages du bâtiment. Ce qu’elle consomme à chaque heure dépend de ce que tous demandent : nous les calculons ensemble. Chacun compte selon ce qu’il demande, et la chaleur que l’équipement perd dans les locaux se partage selon les surfaces, ce que le texte ne dit pas clairement (annexe III, éq. 988 à 998, AMB-462, AMB-677, AMB-683 et AMB-690 à AMB-692). Une pompe à chaleur commune qui refroidit aussi fait d’abord l’eau chaude, puis le froid, et ne chauffe que si personne ne demande de froid (p. 667). Des résistances électriques ou des chaudières gaz placées derrière elle donnent à tous ce qui manque (p. 678). Aucune étude avec une telle production n’a encore été comparée.',
  SHARED_PLANT:
    'Des émetteurs électriques ou un ballon d’eau chaude servent plusieurs groupes. Chaque groupe reçoit sa part de l’électricité selon ce qu’il demande dans l’heure, et de la chaleur que perd un ballon selon sa surface (annexe III, éq. 988 à 998, AMB-492).',
  WATER_PIPE_LENGTHS:
    'Les tuyaux d’eau chaude ont le code de la longueur par défaut, et une autre longueur à côté. Le code compte : 0,05 m par m² de surface (annexe III, éq. 1729, AMB-194).',
  OFFICE_AIR_UNITS:
    'Une machine réversible sur l’air extérieur, avec les ventilateurs et les batteries de ses unités intérieures, et des émetteurs électriques dans les locaux sans unité (annexe III, § 8.1.3, § 8.3.3 et § 8.23.3, AMB-494).',
  OFFICE_LIFTS_COUNTED:
    'Les ascenseurs du bâtiment, avec les trajets des personnes qui y travaillent (annexe III, § 10.1, AMB-421).',
  FROST_COIL:
    'La batterie qui réchauffe l’air neuf avant l’échangeur pour que celui-ci ne gèle pas (annexe III, § 6.3.3.4.6.4, AMB-425).',
  OFFICE_COOLING_CELLS:
    'Le fichier donne les valeurs de froid de la machine à d’autres températures que celles qu’il dit avoir choisies. Elles servent aux températures où elles se trouvent. Les autres s’en déduisent par les rapports par défaut (annexe III, § 8.23.3.5.1 et tableau 195, AMB-418).',
  OFFICE_PANELS:
    'Des panneaux solaires sur le bâtiment. Ils couvrent une part de chaque usage de l’électricité pendant l’heure où ils la produisent (annexe III, § 13.4.3, AMB-413).',
  OFFICE_ELECTRIC_COIL:
    'De l’électricité réchauffe l’air neuf dans une batterie de la centrale de ventilation. Elle compte dans le chauffage. Aucune étude avec une telle batterie n’a été comparée (annexe III, § 8.11 et 8.18, AMB-660).',
  OFFICE_HUMIDIFIER:
    'Un humidificateur humidifie l’air soufflé pendant la saison de chauffage. La chaleur de sa vapeur compte dans le chauffage. L’eau qui s’évapore refroidit l’air, et sa pompe compte avec les ventilateurs. Aucune étude avec un tel humidificateur n’a été comparée (annexe III, § 6.3.3.4.9.2, AMB-661).',
  PREHEATING_COIL:
    'La batterie qui préchauffe l’air soufflé pendant la saison de chauffage (annexe III, § 6.3.3.4.9.1).',
  OFFICE_CAR_PARKS:
    'L’éclairage et les ventilateurs des parkings et des locaux à vélos, au prorata de la surface (annexe III, § 10.3 et 10.4).',
  OFFICE_ENERGY_NOT_COUNTED:
    'Le bâtiment a des équipements dont l’énergie n’est pas encore calculée : un chauffage ou une climatisation autres que des émetteurs électriques, des machines air/air, un réseau de chaleur, une machine pour un plancher et l’eau chaude ou des machines à circuits d’eau, un humidificateur dont une valeur manque, un escalier mécanique, des panneaux solaires dont une valeur manque, ou une eau chaude qui n’est pas calculée. Il n’a pas de Cep.',
  HOT_WATER_ASSUMED:
    'Le fichier n’a pas d’eau chaude. Le texte suppose alors des ballons électriques de 15 litres, avec leurs tuyaux (annexe III, § 9.24, AMB-397).',
  HOT_WATER_NOT_COUNTED:
    'L’eau chaude ne vient pas de ballons électriques dans le volume chauffé ni de la machine du chauffage, ou elle sert plusieurs groupes, ou il manque des valeurs. La chaleur qu’elle donne aux locaux n’est pas comptée, ce qui donne un DH un peu trop bas (AMB-390).'
}
/** The same in English, where the library speaks of a house or of offices. */
const readInEnglish: Partial<Record<Code, string>> = {
  OFFICE_VENTILATION:
    'The installed ventilation: the airflows while the building is in use and while it is empty, the ducts, the fans and the heat exchanger (Annexe III §6.2.3 and §6.3).',
  OFFICE_MACHINE:
    'One machine on outdoor air that warms the water of a floor and that of the taps, and cools the floor in summer if the building is cooled (Annexe III §8.7 to §8.10, §8.23.3 and §9.14, AMB-415 to AMB-419).',
  DUCT_AREA_DEFAULT:
    'The file has no area for the ducts. It is 0.05 m² for each m³/h, the default of the text (Annexe III Eq. 424 and Tableau 60, AMB-392).',
  COOLING_SWITCHED_OFF: 'There is cooling. DH is calculated as if it were off (Annexe III §13.5.3.1).',
  CAR_PARK:
    'The car parks of the project: their light, and their fans when they have any. The building carries its part by floor area (Annexe III §§10.3 and 10.4).',
  HEATING_REPRESENTED:
    'For DH the heating is replaced by one electric emitter. It never runs in the period in which DH is counted (Annexe III §4.6.3 and §13.5).',
  MEAN_HOME:
    'Several homes described together. An average home is calculated: its DH and its consumption per m² are those of the whole.',
  PLANT_OF_SEVERAL_USES:
    'The boiler room, the heat pump or the substation serves several uses of the building. What it uses in each hour depends on what all of them ask for: we calculate them together. Each counts by what it asks for, and the heat that the equipment loses in the rooms is divided by floor area, which the text does not say clearly (Annexe III, Eqs. 988 to 998, AMB-462, AMB-677, AMB-683 and AMB-690 to AMB-692). A common heat pump that also cools first makes hot water, then cold, and heats only when nobody asks for cold (p. 667). Electric heaters or gas boilers behind it give everybody what is missing (p. 678). No study with such a plant has been compared yet.',
  BUILDINGS_ON_ONE_PLANT:
    'The heating plant also serves other buildings of the file. What it uses in each hour depends on what all of them ask for: we calculate them together, and each keeps its own Cep (Annexe III, Eqs. 993 to 1004, AMB-256).',
  SHARED_ELECTRIC_GENERATOR:
    'The file attaches the generator of the electric emitter to another building. This one gets a generator of its own, with the whole power of the shared one. It also keeps its own heating season. With a permanent connection, the method heats every building on the generator for as long as one of them is in its season (Annexe III, Eqs. 839 and 840), so the Cep can be too low here, by up to about 1 %.'
}
/** A lamp on a desk counts in offices alone (Annexe III, § 7.1.3.2.3). */
const lampsElsewhere = () =>
  L(
    'Les lampes installées dans chaque type de local : leur puissance et leur commande selon la présence et la lumière du jour (annexe III, § 7.1.3.2).',
    'The installed lamps of each kind of room: their power and their control by presence and by daylight (Annexe III §7.1.3.2).'
  )
/** A line of the report on the equipment of a building, in full. */
export function noteWords({ code, message, count }: Said, house: unknown) {
  const words =
    code === 'OFFICE_LAMPS' && !isOffice(house)
      ? lampsElsewhere()
      : L(read[code as Code] ?? message, readInEnglish[code as Code] ?? message)
  return count! > 1 ? words + ' (× ' + count + ')' : words
}

// ---- Made otherwise or supposed: what, and with which value
type Line = [what: string, how: string]
const lines: Record<string, ((study: OpenedStudy) => Line) | undefined> = {
  // The envelope.
  AUTOMATIC_PROTECTION: () => [
    L('Volets automatiques', 'Automatic shutters'),
    L('calculés comme des volets manuels', 'calculated as worked by hand')
  ],
  VENETIAN_SETTINGS: () => [
    L('Stores vénitiens automatiques', 'Automatic Venetian blinds'),
    L('commande illisible : calculés comme des stores manuels', 'control not readable: calculated as worked by hand')
  ],
  VENETIAN_LIMITS_ASSUMED: ({ last, settings }) => {
    const limits = last.declaration.building.envelope.windows.flatMap(({ pmType, gpmAutoController: own }) =>
      pmType === 'store_venitien' && own ? [own] : []
    )
    return [
      L('Stores vénitiens automatiques', 'Automatic Venetian blinds'),
      [
        ...(!settings && limits.some(({ eclimAutoLux }) => eclimAutoLux === assumedBlinds.eclimAutoLux)
          ? [
              L(
                `fermés à partir de ${n(assumedBlinds.eclimAutoLux, 0)} lux`,
                `closed from ${n(assumedBlinds.eclimAutoLux, 0)} lux`
              )
            ]
          : []),
        ...(limits.some(({ vventlimAutoMs }) => vventlimAutoMs === assumedBlinds.vventlimAutoMs)
          ? [L('jamais relevés par le vent', 'never raised by the wind')]
          : [])
      ].join(', ')
    ]
  },
  AUTOMATIC_SETTINGS_SUPPLIED: study => {
    const { settings } = study,
      { warmth } = questionsOf(study),
      used = settings && temperaturesUsed(settings)
    return [
      warmth
        ? L('Volets automatiques', 'Automatic shutters')
        : L('Stores vénitiens automatiques', 'Automatic Venetian blinds'),
      settings
        ? [
            n(settings.eclimAutoLux, 0) + ' lux',
            ...(warmth && used ? [n(used.tophLimHighC, 1) + ' °C', n(used.tophLimLowC, 1) + ' °C'] : []),
            ...(settings.vventlimAutoMs === undefined ? [] : [n(settings.vventlimAutoMs, 1) + ' m/s'])
          ].join(', ')
        : L('réglages donnés ici', 'settings given here')
    ]
  },
  AUTOMATIC_MATRIX: () => [
    L('Horaires des volets automatiques', 'Hours of the automatic shutters'),
    L('ceux de la méthode, pas ceux du fichier', 'those of the method, not of the file')
  ],
  AUTOMATIC_OPENING: () => [
    L('Fenêtres à ouverture automatique', 'Windows that open by themselves'),
    L('ouvertes par les occupants', 'opened by the occupants')
  ],
  GREEN_SURFACE: () => [
    L('Parois végétalisées', 'Planted roofs and walls'),
    L(
      'même effet du soleil toute l’année, sans saison dans le fichier',
      'the same effect of the sun all year, with no season in the file'
    )
  ],
  OFFICE_AIRFLOW_DIFFERS: () => [
    L('Ventilation conventionnelle', 'Conventional ventilation'),
    L('débits de la méthode, pas ceux du fichier', 'flows of the method, not of the file')
  ],
  NO_LARGE_ROOM: () => [
    L('Fenêtres rangées dans un « grand volume »', 'Windows given to a room of « large volume »'),
    L(
      'comptées pour les autres locaux : aucune aire de vente de plus de 300 m² ni aire de production',
      'counted for the other rooms: no sales area above 300 m² or production hall'
    )
  ],
  HALL_WITHOUT_DAYLIGHT: () => [
    L('Lumière du jour dans le plus grand local', 'Daylight in the largest room'),
    L('aucune, d’après les fenêtres du fichier', 'none, by the windows of the file')
  ],
  LIGHT_SHARES: () => [
    L('Parts de surface des locaux éclairés', 'Parts of the floor in the lighting records'),
    L('prises telles quelles, sans atteindre exactement 100 %', 'taken as written, not exactly 100 % together')
  ],
  MEETING_ROOM_LIGHT: () => [
    L('Lumière des salles de réunion', 'Light in the meeting rooms'),
    L('500 lux, comme avant l’édition de 2026', '500 lux, as before the edition of 2026')
  ],
  SEVERAL_UNITS: () => [
    L('Centrales de ventilation', 'Ventilation units'),
    L(
      'plusieurs pour les mêmes locaux : aucune étude semblable n’a été comparée',
      'several for the same rooms: no study like this was compared'
    )
  ],
  SHARED_EXTRACTION: () => [
    L('Extraction d’air commune à plusieurs groupes', 'One extraction of air for several groups'),
    L(
      'ventilateur partagé selon l’air de chacun : aucune étude semblable n’a été comparée',
      'its fan is divided by the air of each: no study like this was compared'
    )
  ],
  OFFICE_RECIRCULATION: () => [
    L('Centrale qui souffle de nouveau l’air des locaux', 'A unit that blows air from the rooms in again'),
    L('calculée : aucune étude semblable n’a été comparée', 'calculated: no study like this was compared')
  ],
  OFFICE_UNIT_BY_NEED: () => [
    L('Centrale d’air qui suit le besoin des locaux', 'An air handling unit that follows the need of the rooms'),
    L('calculée : aucune étude semblable n’a été comparée', 'calculated: no study like this was compared')
  ],
  FRESH_SHARE_CONTRADICTED: () => [
    L('Part d’air neuf de la centrale', 'Share of fresh air of the unit'),
    L('le fichier se contredit : ses débits comptent', 'the file contradicts itself: its flows count')
  ],
  OFFICE_UNIT_CODE_UNUSED: () => [
    L('Code de la centrale d’air', 'A code of the air handling unit'),
    L('non utilisé : rien à calculer de plus pour ce type', 'not used: nothing more to calculate for this type')
  ],
  OFFICE_AIR_INLETS: () => [
    L('Entrées d’air, dans le DH et le Cep', 'Air inlets, in the DH and the Cep'),
    L('comptées : aucune étude semblable n’a été comparée', 'counted: no study like this was compared')
  ],
  SHARED_UNIT: () => [
    L('Centrale de ventilation', 'Ventilation unit'),
    L('une seule pour plusieurs groupes, chacun avec ses conduits', 'one for several groups, each with its own ducts')
  ],
  RUN_OPTION: () => [
    L('Une option du logiciel de l’étude', 'An option of the program of the study'),
    L('non prise en compte : la méthode ne l’explique pas', 'not used: the method does not explain it')
  ],
  CONTROL_CONTRADICTED: () => [
    L('Débit d’air de certaines bouches', 'Airflow of some outlets'),
    L(
      'réduit selon la présence, comme le dit leur type ; le coefficient 1 écrit à côté dit le contraire',
      'lowered by presence, as their type says; the factor 1 beside it says otherwise'
    )
  ],
  MEETING_ROOM_50_LUX: () => [
    L('Lumière des salles de réunion', 'Light in the meeting rooms'),
    L(
      '50 lux selon le texte depuis mai 2026, probablement une coquille ; 500 dans le calcul proche de l’officiel',
      '50 lux by the text since May 2026, probably a misprint; 500 in the calculation close to official'
    )
  ],
  PASSING_ROOM_BAY: () => [
    L('Fenêtres d’escalier ou de passage', 'Windows of stairs or passages'),
    L('comptées comme les autres', 'counted like the others')
  ],
  SUNLIT_SPACE_AIR: () => [
    L('Air de la véranda ou de l’espace vitré', 'Air of the veranda or glazed space'),
    L('1 m³/h par m² de sol, défaut de la méthode', '1 m³/h for each m² of floor, default of the method')
  ],
  SUNLIT_SPACE_FLOOR: () => [
    L('Véranda ou espace vitré sans sol', 'Veranda or glazed space without a floor'),
    L(
      'aucune chaleur stockée, température du bilan de chaque heure',
      'no heat stored, temperature of the balance of each hour'
    )
  ],
  SUNLIT_SPACE_FACE_DOWN: () => [
    L('Paroi d’un espace vitré tournée vers le bas', 'Surface of a glazed space that looks down'),
    L('perd de la chaleur et ne reçoit pas de soleil', 'loses heat and gets no sun')
  ],
  SUNLIT_SPACE_BLINDS: () => [
    L('Stores de la véranda ou de l’espace vitré', 'Blinds of the veranda or glazed space'),
    L('aucun, comme l’indique le fichier', 'none, as the file says')
  ],
  BUFFER_BAY: () => [
    L('Portes et fenêtres vers un local non chauffé', 'Doors and windows to an unheated space'),
    L('comptées comme des murs', 'counted as walls')
  ],
  BRIDGE_SPACE_MISSING: () => [
    L('Ponts thermiques vers un local absent du fichier', 'Thermal bridges to a space that the file does not have'),
    L('comptés comme donnant sur l’extérieur', 'counted as bridges to the outside')
  ],
  AIRTIGHTNESS_MEAN: () => [
    L('Plusieurs valeurs d’étanchéité à l’air dans une zone', 'Several values of airtightness in one zone'),
    L('leur moyenne selon la surface des murs, toits et fenêtres', 'their mean by the area of walls, roofs and windows')
  ],
  TILT_ROUNDED: () => [
    L('Inclinaison à un demi-degré près', 'Tilt within half a degree'),
    L('0°, 90° ou 180°', '0°, 90° or 180°')
  ],
  OPENING_HEIGHT_LIMIT: () => [
    L('Hauteur d’ouverture des fenêtres au-dessus de 15 m', 'Opening height of the windows above 15 m'),
    L('15 m, la limite de la méthode', '15 m, the limit of the method')
  ],
  PERMEABILITY_FLAGS: () => [
    L('Étanchéité à l’air', 'Airtightness'),
    L('valeur du fichier, sans majoration', 'value of the file, not raised')
  ],
  OPENING_RATIO_DEFAULT: () => [
    L('Part ouvrante des fenêtres', 'Share of the windows that opens'),
    L('défaut de la méthode selon leur type', 'default of the method for their type')
  ],
  AIR_INLETS: () => [
    L('Entrées d’air des fenêtres', 'Air inlets'),
    L('non comptées dans le Bbio', 'not counted in Bbio')
  ],
  CEILING_FANS: () => [L('Brasseurs d’air', 'Ceiling fans'), L('non comptés dans le Bbio', 'not counted in the Bbio')],
  DECIDUOUS_MASK: () => [
    L('Arbres devant le bâtiment', 'Trees before the building'),
    L('sans saison de feuilles lisible, non comptés', 'without a readable season of leaves, not counted')
  ],
  FAR_VERTICAL_MASK: () => [
    L('Bâtiment en face', 'Building opposite'),
    L('son ombre n’est pas comptée', 'its shade is not counted')
  ],
  OPAQUE_NEAR_MASK: () => [
    L('Débords hors des baies', 'Overhangs away from the windows'),
    L('leur ombre n’est pas comptée', 'their shade is not counted')
  ],
  VENETIAN_BLIND: () => [
    L('Stores vénitiens automatiques', 'Automatic Venetian blinds'),
    L(
      'commande illisible, non comptés : le besoin de froid est trop élevé',
      'control not readable, not counted: the cooling need is too high'
    )
  ],
  VENETIAN_SLATS: () => [
    L('Stores vénitiens', 'Venetian blinds'),
    L('non comptés : lames mal décrites ou fenêtre inclinée', 'not counted: slats badly described, or a sloping window')
  ],
  UNKNOWN_PROTECTION: () => [
    L('Volets de type inconnu', 'Shutters of an unknown type'),
    L('non comptés', 'not counted')
  ],
  SECOND_PROTECTION: () => [
    L('Écran contre l’éblouissement, sans volet', 'Screen against glare, without a shutter'),
    L('non compté', 'not counted')
  ],
  INITIAL_STATE: () => [
    L('Température de départ, le 1er janvier', 'Temperature at the start, on 1 January'),
    L('murs à 18 °C', 'walls at 18 °C')
  ],
  // The equipment.
  HOT_WATER_REPRESENTED: () => [
    L('Eau chaude stockée, pour le DH', 'Stored hot water, for DH'),
    L('gardée à 55 °C jour et nuit', 'kept at 55 °C day and night')
  ],
  BOILER_LEFT_OUT: () => [
    L('Chaudière dans le volume chauffé, pour le DH', 'Boiler among the heated rooms, for DH'),
    L('ses pertes ne sont pas comptées', 'its losses are not counted')
  ],
  ELECTRIC_TANK_REPRESENTED: () => [
    L('Ballon électrique, pour le DH', 'Electric tank, for DH'),
    L('thermostat du fichier', 'thermostat of the file')
  ],
  ELECTRIC_TANK_DEFAULT: () => [
    L('Pertes du ballon', 'Losses of the tank'),
    L('par défaut, selon le type de ballon du fichier', 'default, by the kind of tank in the file')
  ],
  TANKS_OUTSIDE: () => [
    L('Ballons communs hors du volume chauffé', 'Shared tanks outside the heated volume'),
    L('sans effet sur le DH', 'no effect on DH')
  ],
  WATER_PIPES_OUTSIDE: () => [
    L('Tuyaux d’eau chaude hors du volume chauffé', 'Hot-water pipes outside the heated volume'),
    L('sans effet sur le DH', 'no effect on DH')
  ],
  TANKS_OF_GROUPS: () => [
    L('Ballons de plusieurs groupes ou zones', 'Tanks of several groups or zones'),
    L('partagés selon la surface', 'shared by floor area')
  ],
  LOOP_OF_BUILDINGS: () => [
    L(
      'Boucle d’eau chaude de plusieurs bâtiments, zones ou groupes',
      'Hot-water loop of several buildings, zones or groups'
    ),
    L('partagée selon la surface', 'shared by floor area')
  ],
  FILE_WITHOUT_HOT_WATER: () => [
    L('Eau chaude absente des résultats du fichier', 'No hot water in the results of the file'),
    L('comptée ici : les deux Cep ne se comparent pas', 'counted here: the two Cep are not comparable')
  ],
  HOT_WATER_NETWORK_MISSING: () => [
    L('Réseau d’eau chaude absent du fichier', 'Hot-water network missing in the file'),
    L('compté sans tuyaux ni pertes : le Cep peut être trop bas', 'counted without pipes or losses: Cep may be too low')
  ],
  LOOP_WITHOUT_LOSS: () => [
    L('Pertes de la boucle d’eau chaude', 'Losses of the hot-water loop'),
    L('nulles dans le fichier, prises telles quelles', 'zero in the file, taken as written')
  ],
  HEAT_NETWORK_READING: () => [
    L('Codes du réseau de chaleur', 'Codes of the heat network'),
    L('lus dans l’ordre de la méthode', 'read in the order of the method')
  ],
  TANKS_AND_HOMES: () => [
    L('Ballons et logements en nombres différents', 'Tanks and homes in different numbers'),
    L('eau chaude partagée également entre les ballons identiques', 'hot water shared equally between the equal tanks')
  ],
  MEAN_HOME: () => [
    L('Logements décrits ensemble', 'Homes described together'),
    L('calculés comme un logement moyen', 'calculated as one mean home')
  ],
  BOILER_READING: () => [
    L('Rendements de la chaudière', 'Efficiencies of the boiler'),
    L('divisés par 1,11 pour compter toute l’énergie du gaz', 'divided by 1.11 to count all the energy of the gas')
  ],
  SHARED_BOILER_READING: () => [
    L('Rendements des chaudières communes', 'Efficiencies of the shared boilers'),
    L('divisés par 1,11 pour compter toute l’énergie du gaz', 'divided by 1.11 to count all the energy of the gas')
  ],
  WOOD_BOILER_READING: () => [
    L('Rendements des chaudières à bois', 'Efficiencies of the wood boilers'),
    L('divisés par 1,08 pour compter toute l’énergie du bois', 'divided by 1.08 to count all the energy of the wood')
  ],
  WOOD_BOILER_DEFAULT_LOSS: () => [
    L('Pertes à l’arrêt des chaudières à bois', 'Loss at rest of the wood boilers'),
    L(
      'valeur par défaut. Avec elle, le Cep selon le texte est sans doute beaucoup trop élevé. Le calcul proche de l’officiel en prend une plus petite, trouvée sur une seule étude : un Cep proche ne confirme rien',
      'a default. With it the Cep by the text is probably far too high. The calculation close to official takes a smaller one, found on a single study: a close Cep confirms nothing'
    )
  ],
  HEATER_ORDER: () => [
    L('Ordre des pompes à chaleur et des chaudières', 'Order of the heat pumps and the boilers'),
    L(
      'le fichier leur donne le même rang pour le chauffage : les pompes à chaleur passent en premier',
      'the file gives them the same rank for the heating: the heat pumps come first'
    )
  ],
  SOLAR_PANEL_READING: () => [
    L('Codes des panneaux solaires', 'Codes of the solar panels'),
    L('lus dans l’ordre de la méthode', 'read in the order of the method')
  ],
  OUTDOOR_PLANT: () => [
    L('Production commune ou tuyaux hors du volume chauffé', 'Shared plant or pipes outside the heated volume'),
    L(
      'le fichier ne nomme pas de local autour d’eux : ils sont comptés à l’air extérieur',
      'the file names no space around them: they are counted as outdoors'
    )
  ],
  AIR_UNIT_ROOMS: () => [
    L('Pièces des unités intérieures', 'Rooms of the indoor units'),
    L(
      'pas dans le fichier : radiateurs supposés dans les salles de bains, 100 m² au plus par unité',
      'not in the file: heaters assumed in the bathrooms, at most 100 m² for a unit'
    )
  ],
  AIR_MACHINES_SHARED: () => [
    L('Climatisation commune du bâtiment', 'Shared air conditioning of the building'),
    L(
      'une part égale de la puissance pour chaque logement, sans échange de chaleur entre eux',
      'an equal part of the power for each home, with no heat passed between them'
    )
  ],
  INDOOR_FANS: () => [
    L('Unités intérieures à gaines', 'Indoor units with ducts'),
    L(
      'ventilateurs comptés pour toutes les unités, batteries froides à 9 °C qui sèchent l’air',
      'fans counted for all units, cold coils at 9 °C that dry the air'
    )
  ],
  AUXILIARY_ZERO: () => [
    L('Veille de la climatisation réversible', 'Standby of the reversible air conditioning'),
    L('0 W en chaud, lu comme une valeur certifiée', '0 W in heating, read as a certified value')
  ],
  STOVE_LEVELS: () => [
    L('Niveaux chauffés par le poêle', 'Levels heated by the stove'),
    L(
      'le fichier écrit un niveau à un endroit et deux à un autre : deux sont comptés, soit 1,4 °C de variation entre les pièces',
      'the file writes one level in one place and two in another: two are counted, so 1.4 °C of variation between rooms'
    )
  ],
  CONDENSER: () => [
    L(
      'Échange entre la pompe à chaleur et l’eau du ballon',
      'Exchange between the heat pump and the water of the tank'
    ),
    L('valeur conventionnelle d’un chauffe-eau', 'conventional value of a water heater')
  ],
  EXTRACT_AIR_WITHOUT_LIMIT: () => [
    L('Air extrait de la pompe à chaleur', 'Extracted air of the heat pump'),
    L(
      'son débit ne limite pas la chaleur, le Cep peut être un peu trop favorable',
      'its flow does not limit the heat, Cep may be a little too favourable'
    )
  ],
  EXTRACT_AIR_PUMP_AT_REST: () => [
    L('Pompe à chaleur à l’arrêt', 'Heat pump at rest'),
    L('0 W, comme dans le fichier', '0 W, as in the file')
  ],
  EXTRACTED_AIR_ELSEWHERE: () => [
    L('Air extrait d’autres logements', 'Extracted air of other flats'),
    L('pris comme le fichier le dit', 'taken as the file says')
  ],
  EMITTER_CLASS_CORRECTED: () => [
    L('Classe d’émetteurs de la pompe à chaleur', 'Emitter class of the heat pump'),
    L('celle des radiateurs, contre le fichier', 'that of the radiators, against the file')
  ],
  WATER_BELOW_NEED: () => [
    L('Eau trop froide pour les radiateurs', 'Water too cool for the radiators'),
    L(
      'calculée comme dans le fichier, le Cep peut être trop favorable',
      'calculated as in the file, Cep may be too favourable'
    )
  ],
  ROOM_AND_WATER_MACHINE: () => [
    L('Une machine pour l’air et l’eau chaude', 'One machine for the air and the hot water'),
    L('l’eau chaude passe en premier à chaque heure', 'hot water comes first in each hour')
  ],
  AIR_HEATING: () => [
    L('Chauffage air/air', 'Air-to-air heating'),
    L('une machine par logement, selon le fichier', 'one machine in each home, by the file')
  ],
  AIR_UNIT_CLASS: () => [
    L('Classe des unités intérieures', 'Class of the indoor units'),
    L('ventilo-convecteurs, comme dans le fichier', 'fan coils, as in the file')
  ],
  INDOOR_FANS_MODULATED: () => [
    L('Ventilateurs des unités gainables', 'Fans of the units with ducts'),
    L(
      'la puissance écrite vaut pour toutes, le froid suit le besoin',
      'the written power is that of all, the cold follows the need'
    )
  ],
  AIR_GENERATIONS: () => [
    L('Plusieurs machines air/air', 'Several air-to-air machines'),
    L('chacune reçoit le besoin de ses unités', 'each gets the need of its own units')
  ],
  SORTS_OF_HEATERS: () => [
    L('Deux sortes d’émetteurs électriques', 'Two sorts of electric heaters'),
    L('chacune chauffe sa part de la surface', 'each heats its part of the floor')
  ],
  WRITTEN_SHARES: () => [
    L('Unités et émetteurs dans les mêmes pièces', 'Units and heaters in the same rooms'),
    L('chacun donne la part écrite dans le fichier', 'each gives the part written in the file')
  ],
  SHARES_NOT_OF_TABLE: () => [
    L('Parts de chaleur hors du tableau', 'Parts of the heat not those of the table'),
    L('calculées comme dans le fichier', 'calculated as in the file')
  ],
  PART_COOLED: () => [
    L('Une partie climatisée', 'A part is cooled'),
    L('la méthode rafraîchit tout le groupe', 'the method cools the whole group')
  ],
  COOLING_NOT_USED: () => [
    L('Froid de la machine', 'Cooling by the machine'),
    L(
      'non compté, le bâtiment n’est pas climatisé dans le fichier',
      'not counted, the building has no air conditioning in the file'
    )
  ],
  AUXILIARY_DEFAULT: () => [
    L('Auxiliaires de la machine air/air', 'Auxiliaries of the air-to-air machine'),
    L('valeur par défaut de 2 % en chaud', 'default of 2% in heating')
  ],
  TANK_SHARE_ZERO: () => [
    L('Part de l’appoint dans le ballon', 'Part of the backup in the tank'),
    L('nulle dans le fichier, quatre couches égales à la place', 'zero in the file, four equal layers instead')
  ],
  WATER_HEATERS_BY_HOMES: () => [
    L('Une machine par logement', 'One machine for each flat'),
    L('comptés ensemble dans le fichier', 'counted together in the file')
  ],
  EXTRACTED_AIR_SHARED: () => [
    L('Air extrait pour plusieurs chauffe-eau', 'Extracted air for several water heaters'),
    L(
      'tout l’air du caisson pour chacun, le Cep peut être un peu trop favorable',
      'all the air of the unit for each, Cep may be a little too favourable'
    )
  ],
  WATER_COMPRESSOR: () => [
    L('Compresseur du chauffe-eau', 'Compressor of the water heater'),
    L('à vitesse variable, comme le dit le fichier', 'of variable speed, as the file says')
  ],
  EXTRACTED_AIR_PATH: () => [
    L('Air extrait du chauffe-eau', 'Extracted air of the water heater'),
    L(
      'température la plus basse du fichier, conduits dehors si rien n’est dit',
      'lowest temperature of the file, ducts outdoors where nothing is said'
    )
  ],
  HOMES_ON_TAPS: () => [
    L('Logements par point d’eau chaude', 'Homes on the hot-water taps'),
    L('nombres du fichier, autres que celui du bâtiment', 'numbers of the file, other than that of the building')
  ],
  BALANCED_CODES: () => [
    L('Ventilation double flux', 'Balanced ventilation'),
    L(
      'codes lus dans l’ordre de la méthode, pas encore comparés à une étude réelle',
      'codes read in the order of the method, not compared with a real study yet'
    )
  ],
  BALANCED_UNITS_OF_HOMES: () => [
    L('Caissons double flux différents', 'Different balanced ventilation units'),
    L('moyenne de tous les logements', 'mean of all homes')
  ],
  BALANCED_BESIDE_EXTRACTION: () => [
    L('Double flux à côté d’une extraction', 'Balanced ventilation beside extraction'),
    L('débits additionnés dans le même groupe', 'airflows added in the same group')
  ],
  AIR_UNIT_IN_WINTER: () => [
    L('Batterie de la ventilation double flux', 'Coil of the balanced ventilation'),
    L(
      'non comptée pour le DH, car elle s’arrête avec le chauffage',
      'not counted for DH, because it stops with the heating'
    )
  ],
  FROST_LIMIT_ZERO: () => [
    L('Protection de l’échangeur contre le gel', 'Protection of the heat exchanger from frost'),
    L(
      'limite de 0 °C lue dans le fichier ; 5 °C par défaut dans la méthode',
      'limit of 0 °C read from the file; 5 °C is the default of the method'
    )
  ],
  OUTLETS_OF_HOME: () => [
    L('Plusieurs bouches ou caissons dans un logement', 'Several outlets or units in one home'),
    L('débits, fuites et ventilateurs additionnés', 'airflows, leaks and fans added up')
  ],
  VENTILATION_OF_MEAN_HOME: () => [
    L('Ventilations différentes', 'Different ventilation units'),
    L('moyenne de tous les logements', 'mean of all homes')
  ],
  ANNUAL_INERTIA_CLASS: () => [
    L('Inertie annuelle', 'Annual inertia'),
    L(
      'valeurs de la classe Th-Bat, telles qu’elles sont dans le fichier',
      'values of the Th-Bat class, as they are in the file'
    )
  ],
  ANNUAL_INERTIA_CODE: () => [
    L('Inertie annuelle', 'Annual inertia'),
    L('même capacité que l’inertie séquentielle', 'same capacity as the sequential inertia')
  ],
  SEQUENTIAL_AREA: () => [
    L('Inertie séquentielle', 'Sequential inertia'),
    L('surface d’échange de sa classe, et non celle du fichier', 'exchange area of its class, not that of the file')
  ],
  LATER_PERMIT: () => [
    L('Valeurs U, ponts thermiques et inertie', 'U-values, thermal bridges and inertia'),
    L(
      'pris tels quels : le fichier ne dit pas s’ils suivent les règles Th-Bat du 29 avril 2026, et nous ne l’avons pas vérifié',
      'taken as they stand: the file does not say whether they follow the Th-Bat rules of 29 April 2026, and we have not checked it'
    )
  ],
  LEAKAGE_CLASS: () => [
    L('Étanchéité des conduits de ventilation', 'Airtightness of the ventilation ducts'),
    L('code du fichier lu dans l’ordre A, B, C, défaut', 'code of the file read in the order A, B, C, default')
  ],
  OVERRUN_LINE: () => [
    L('Dépassement du débit de ventilation', 'Excess of the ventilation airflow'),
    L('code du fichier lu dans l’ordre du tableau 58', 'code of the file read in the order of Table 58')
  ],
  PEAK_DURATION_CODE: () => [
    L('Grand débit de ventilation', 'High ventilation airflow'),
    L('durée selon la commande des bouches, tableau 57', 'time by the control of the outlets, Table 57')
  ],
  PEAK_DURATION: () => [
    L('Grand débit de ventilation', 'High ventilation airflow'),
    L('14 h par semaine, défaut de la méthode', '14 h a week, default of the method')
  ],
  CEILING_FAN_CODES: () => [
    L('Brasseurs d’air', 'Ceiling fans'),
    L(
      'codes du fichier lus dans l’ordre du texte, hauteur moyenne des pièces',
      'codes of the file read in the order of the text, mean height of the rooms'
    )
  ],
  OFFICE_FANS_NOT_COMPARED: () => [
    L('Brasseurs d’air', 'Ceiling fans'),
    L('aucune étude sans logements comparée', 'no study without homes compared')
  ],
  CEILING_FAN_SHARE: () => [
    L('Part de la surface occupée, pour les brasseurs d’air', 'Part of the floor area in use, for the ceiling fans'),
    L('absente du fichier, valeur du tableau 257', 'missing in the file, value of Table 257')
  ],
  CEILING_FAN_CONTROLS: () => [
    L('Commande des brasseurs d’air', 'Control of the ceiling fans'),
    L(
      'thermostat ou automatique, températures lues dans l’ordre du texte',
      'thermostat or automatic, temperatures read in the order of the text'
    )
  ],
  SHUTTER_SOLAR_FACTORS: () => [
    L('Soleil à travers un volet fermé', 'Sun through a closed shutter'),
    L('même valeur en hiver et en été', 'the same value in winter and in summer')
  ],
  CHARGE_EXCHANGER: () => [
    L('Échangeur du ballon', 'Heat exchanger of the tank'),
    L('6 W/K par litre', '6 W/K per litre')
  ],
  WATER_LAW: () => [
    L('Eau des radiateurs', 'Water of the radiators'),
    L('20 °C au plus bas, limite à 15 °C dehors', '20 °C at the lowest, limit at 15 °C outside')
  ],
  AUXILIARY_STATUS: () => [
    L('Auxiliaires de la pompe à chaleur', 'Auxiliaries of the heat pump'),
    L('valeur lue comme certifiée', 'value read as certified')
  ],
  SHARED_ELECTRIC_GENERATOR: () => [
    L('Chauffage électrique partagé dans le fichier', 'Electric heating shared in the file'),
    L(
      'un générateur et une saison de chauffage propres à ce bâtiment',
      'a generator and a heating season of its own for this building'
    )
  ],
  ROOMS_WITHOUT_EMITTER: () => [
    L('Pièces sans émetteur de chauffage', 'Rooms without a heat emitter'),
    L(
      'toute la chaleur vient des émetteurs présents, comme le veut la méthode',
      'all the heat comes from the emitters that are there, as the method asks'
    )
  ],
  BUILDINGS_ON_ONE_PLANT: () => [
    L('Production de chaleur commune à plusieurs bâtiments', 'Heating plant that serves several buildings'),
    L('calculés ensemble, chacun avec son Cep', 'calculated together, each with its own Cep')
  ],
  HEATERS_JOINED: () => [
    L('Générateurs des radiateurs électriques', 'Generators of the electric heaters'),
    L('un seul, avec la somme des puissances', 'one, with the sum of the powers')
  ],
  MACHINES_OF_HOUSES: () => [
    L('Une pompe à chaleur et un ballon par maison', 'One heat pump and tank for each house'),
    L('comptés ensemble dans le fichier', 'counted together in the file')
  ],
  ZONES_SHARE_HEATERS: () => [
    L('Radiateurs électriques communs aux deux zones', 'Electric heaters shared by both zones'),
    L('puissance partagée selon la surface', 'power shared by floor area')
  ],
  HEAT_PUMPS_OF_HOMES: () => [
    L('Pompes à chaleur de plusieurs sortes', 'Heat pumps of several sorts'),
    L(
      'chacune chauffe sa part de la surface et l’eau de ses logements',
      'each heats its part of the floor area and the water of its homes'
    )
  ],
  UNLIKE_HOMES: () => [
    L('Logements avec des équipements différents', 'Homes with different equipment'),
    L(
      'chacun chauffe sa part de la surface et sa propre eau',
      'each heats its part of the floor area and its own water'
    )
  ],
  SOLAR_PANEL_LOSS_SIGN: () => [
    L('Perte des panneaux solaires quand ils chauffent', 'Loss of the solar panels as they heat up'),
    L(
      'écrite avec un signe moins dans le fichier, prise sans ce signe',
      'written with a minus sign in the file, taken without it'
    )
  ],
  BOILERS_OF_BOTH_ZONES: () => [
    L('Chaudières gaz des logements des deux zones', 'Gas boilers of the homes of both zones'),
    L('une part égale de la demande pour chacune', 'an equal part of the demand for each')
  ],
  RADIATORS_WITH_COMPUTERS: () => [
    L('Radiateurs chauffés par des ordinateurs', 'Radiators that heat with computers'),
    L(
      'l’essentiel de l’électricité des ordinateurs ne compte pas, selon la méthode',
      'most of the electricity of the computers does not count, by the method'
    )
  ],
  RADIATOR_CLASS: () => [
    L('Variation spatiale des radiateurs', 'Variation in space of the radiators'),
    L('classe de l’air soufflé, telle qu’elle est dans le fichier', 'class for blown air, as it is in the file')
  ],
  PLANT_OF_SEVERAL_USES: () => [
    L('Chauffage commun à plusieurs usages', 'Heating shared by several uses'),
    L('calcul jamais comparé à une étude', 'calculation never compared with a study')
  ],
  CAR_PARK_VENTILATION: () => [
    L('Ventilateurs du parking', 'Fans of the car park'),
    L('calcul jamais comparé à une étude', 'calculation never compared with a study')
  ],
  CAR_PARK_CLOSED: () => [
    L('Éclairage du parking fermé', 'Light of the closed car park'),
    L('code 1 lu comme éteint', 'code 1 read as off')
  ],
  CAR_PARK_DETECTION: () => [
    L('Détection de présence du parking', 'Presence detection in the car park'),
    L('heures lues comme première et dernière', 'hours read as a first and a last')
  ],
  LIGHTING_POWER: () => [L('Éclairage', 'Lighting'), L('1 W/m², fixé par la méthode', '1 W/m², fixed by the method')],
  // The equipment of offices.
  OFFICE_CODES: () => [
    L('Lampes, bouches et conduits', 'Lamps, outlets and ducts'),
    L('codes du fichier lus dans l’ordre des tableaux', 'codes of the file read in the order of the tables')
  ],
  DUCT_AREA_DEFAULT: () => [
    L('Surface des conduits', 'Area of the ducts'),
    L('0,05 m² par m³/h, le défaut du texte', '0.05 m² for each m³/h, the default of the text')
  ],
  OFFICE_HUMIDIFIER_UNUSED: () => [
    L('Humidificateur d’hiver', 'Humidifier for winter'),
    L(
      'non compté : selon le texte, une centrale qui suit le besoin des locaux n’humidifie pas en hiver',
      'not counted: by the text, a unit that follows the need of the rooms does not moisten in winter'
    )
  ],
  WINTER_AIR_TREATMENT: () => [
    L('Air neuf traité en hiver', 'Fresh air treated in winter'),
    L('non compté, il s’arrête avant la période du DH', 'not counted, it stops before the period of DH')
  ],
  AUTOMATIC_WINDOWS_OWN: () => [
    L('Fenêtres automatiques', 'Automatic windows'),
    L(
      'réglages du fichier, dont l’ordre vient de la méthode de 2012 ; rien n’a été comparé',
      'settings of the file, whose order comes from the method of 2012; nothing has been compared'
    )
  ],
  AUTOMATIC_WINDOWS_CODE: () => [
    L('Fenêtres automatiques', 'Automatic windows'),
    L(
      'réglages par défaut de la méthode, comme le demande le code ; le fichier a d’autres nombres à côté',
      'default settings of the method, as the code asks; the file has other numbers beside it'
    )
  ],
  EXTRACTION_KEEPS_ITS_FLOW: () => [
    L('Surventilation par extraction', 'Extra ventilation by drawing air out'),
    L('non comptée : le débit reste celui d’habitude', 'not counted: the airflow stays the usual one')
  ],
  OFFICE_COOLING_CELLS: () => [
    L('Froid de la machine', 'Cooling of the machine'),
    L('valeurs prises aux températures où elles se trouvent', 'values used at the temperatures where they stand')
  ],
  HOT_WATER_ASSUMED: () => [
    L('Eau chaude absente du fichier', 'No hot water in the file'),
    L('petit ballon électrique, comme le texte le suppose', 'a small electric tank, as the text assumes')
  ],
  HOT_WATER_NOT_COUNTED: () => [
    L('Chaleur de l’eau chaude', 'Heat of the hot water'),
    L('non comptée dans les locaux', 'not counted in the rooms')
  ]
}
/** These change no figure that can be calculated: they stay in the whole report. */
const silent = new Set([
  'HEATING_REPRESENTED',
  'COOLING_REPRESENTED',
  'COOLING_SWITCHED_OFF',
  'SUPPLY_COOLING_OFF',
  'OFFICE_ENERGY_NOT_COUNTED',
  // Said where the figure would be.
  'NO_CEP_OF_GROUPS',
  // What was compared stands beside the figures.
  'OFFICE_GROUPS_NOT_COMPARED',
  'SCHOOL_NOT_COMPARED',
  'RESTAURANT_NOT_COMPARED',
  'USE_NOT_COMPARED',
  'CANTEEN_NOT_COMPARED',
  'SPORTS_HALL_NOT_COMPARED',
  'TEACHING_ONE_STUDY',
  'TEACHING_DH_ONE_STUDY',
  'SCHOOL_YEAR_NOT_COMPARED',
  'RESTAURANT_YEAR_NOT_COMPARED',
  'USE_YEAR_NOT_COMPARED',
  'CANTEEN_YEAR_NOT_COMPARED',
  'SPORTS_HALL_YEAR_NOT_COMPARED'
])
/** Without homes these only stand for the conventional building of Bbio. DH and Cep have what is installed. */
const conventional = new Set([
  'OFFICE_AIRFLOW_DIFFERS',
  'MEETING_ROOM_LIGHT',
  'MEETING_ROOM_50_LUX',
  'AUTOMATIC_OPENING'
])
/** What every figure rests on, whether the file gives the date of the permit or the visitor. It is said once. */
const laterPermit = ({ last, equipment }: OpenedStudy) =>
  [...last.report.approximated, ...(equipment?.approximated ?? [])]
    .filter(({ code }) => code === 'LATER_PERMIT')
    .slice(0, 1)
export interface Otherwise {
  code: string
  what: string
  how: string
  /** The figures of our own that rest on it. */
  figures: Figure[]
}
const worded =
  (study: OpenedStudy) =>
  ({ code, message }: Said, figures: Figure[]): Otherwise => {
    const [what, how] = lines[code]?.(study) ?? [message, '']
    return { code, what, how, figures }
  }
/** The same of the equipment alone. What only holds for one part of a building says which. */
function ofEquipment(study: OpenedStudy): Otherwise[] {
  // Of a part without a DH nothing is calculated here.
  if (obstacles(study, 'dh').length) return []
  if (!study.parts)
    return (study.equipment?.approximated ?? [])
      .filter(({ code }) => !silent.has(code) && code !== 'LATER_PERMIT')
      .map(item => worded(study)(item, onlyCep.has(item.code) ? ['cep'] : ['dh', 'cep']))
  const lists = numbersOf(study.parts).map(part => ofEquipment(partOfStudy(study, part))),
    keyOf = ({ code, how }: Otherwise) => code + how,
    all = lists.flat().filter((item, i, list) => list.findIndex(other => keyOf(other) === keyOf(item)) === i),
    holders = all.map(item => numbersOf(lists).filter(part => lists[part].some(other => keyOf(other) === keyOf(item)))),
    names = (parts: readonly Part[]) =>
      parts.map(part => partNames(part, divisionOf(study.last.declaration)).the).join(', ')
  return [
    ...all.filter((_, i) => holders[i].length === lists.length),
    ...all.flatMap((item, i) =>
      holders[i].length < lists.length ? [{ ...item, what: `${item.what} (${names(holders[i])})` }] : []
    )
  ]
}
const bbioAlone = new Set<string>(['AIR_INLETS', 'CEILING_FANS'])
/** Everything that is calculated otherwise than the file has it, or that it does not say. */
export function otherwise(study: OpenedStudy): Otherwise[] {
  const { last, equipment, permit } = study,
    { differences, assumed } = last.report.verdict,
    unknown = differences.filter(({ code }) => code.startsWith('UNRECOGNISED_')),
    say = worded(study),
    waits = (code: string) =>
      (code === 'AUTOMATIC_PROTECTION' && Boolean(equipment)) ||
      (withoutHomes(last.declaration) && conventional.has(code))
  return [
    ...laterPermit(study).map(item => say(item, ['bbio', 'dh', 'cep'])),
    ...differences
      .filter(item => !unknown.includes(item) && !silent.has(item.code))
      // DH and Cep have the inlets and the ceiling fans, and are not calculated with shutters worked by hand in the place of automatic ones.
      .map(item => say(item, bbioAlone.has(item.code) || waits(item.code) ? ['bbio'] : ['bbio', 'dh', 'cep'])),
    ...(unknown.length
      ? [
          {
            code: 'UNRECOGNISED',
            what: L('Contenu non reconnu', 'Content that is not recognised'),
            how: L(
              `${n(unknown.length, 0)} élément${unknown.length > 1 ? 's' : ''}, non lu${unknown.length > 1 ? 's' : ''}`,
              `${n(unknown.length, 0)} item${unknown.length > 1 ? 's' : ''}, not read`
            ),
            figures: ['bbio', 'dh', 'cep'] as Figure[]
          }
        ]
      : []),
    ...(permit
      ? [
          {
            code: 'PERMIT',
            what: L('Date du permis', 'Date of the permit'),
            how: permit.split('-').reverse().join('/'),
            figures: ['cep'] as Figure[]
          }
        ]
      : []),
    ...ofEquipment(study),
    ...assumed.map(item => say(item, ['bbio', 'dh', 'cep']))
  ]
}
const onlyCep = new Set<string>([
  'FILE_WITHOUT_HOT_WATER',
  'HOT_WATER_NETWORK_MISSING',
  'AIR_UNIT_ROOMS',
  'AIR_MACHINES_SHARED',
  'INDOOR_FANS',
  'AUXILIARY_ZERO',
  'EXTRACT_AIR_WITHOUT_LIMIT',
  'EXTRACT_AIR_PUMP_AT_REST',
  'STOVE_LEVELS',
  'CONDENSER',
  'EXTRACTED_AIR_SHARED',
  'EXTRACTED_AIR_ELSEWHERE',
  'EMITTER_CLASS_CORRECTED',
  'WATER_BELOW_NEED',
  'WATER_HEATERS_BY_HOMES',
  'ROOM_AND_WATER_MACHINE',
  'AIR_HEATING',
  'AIR_UNIT_CLASS',
  'INDOOR_FANS_MODULATED',
  'AIR_GENERATIONS',
  'SORTS_OF_HEATERS',
  'WRITTEN_SHARES',
  'SHARES_NOT_OF_TABLE',
  'PART_COOLED',
  'COOLING_NOT_USED',
  'AUXILIARY_DEFAULT',
  'TANK_SHARE_ZERO',
  'EXTRACTED_AIR_PATH',
  'WATER_COMPRESSOR',
  'CHARGE_EXCHANGER',
  'WATER_LAW',
  'AUXILIARY_STATUS',
  'SHARED_ELECTRIC_GENERATOR',
  'BUILDINGS_ON_ONE_PLANT',
  'ROOMS_WITHOUT_EMITTER',
  'HEATERS_JOINED',
  'MACHINES_OF_HOUSES',
  'ZONES_SHARE_HEATERS',
  'UNLIKE_HOMES',
  'HEAT_PUMPS_OF_HOMES',
  'BOILERS_OF_BOTH_ZONES',
  'SHARED_BOILER_READING',
  'WOOD_BOILER_READING',
  'WOOD_BOILER_DEFAULT_LOSS',
  'HEAT_NETWORK_READING',
  'HEATER_ORDER',
  'SOLAR_PANEL_LOSS_SIGN',
  'SOLAR_PANEL_READING',
  'OUTDOOR_PLANT',
  'RADIATORS_WITH_COMPUTERS',
  'RADIATOR_CLASS',
  'CAR_PARK_VENTILATION',
  'CAR_PARK_CLOSED',
  'CAR_PARK_DETECTION',
  'LIGHTING_POWER'
] satisfies Code[])

// ---- Why there is no figure
/** The installations that the library reads whole: see docs/rsee.md. */
const wholePlant = () =>
  L(
    'Pour le Cep d’une étude, nous savons calculer neuf installations. Une pompe à chaleur air/eau, sur air extérieur ou extrait, qui alimente des radiateurs et le ballon d’eau chaude, seule ou avec un radiateur électrique. Une chaudière gaz à condensation par logement, qui alimente des radiateurs et chauffe l’eau sans ballon, aussi à côté de logements avec des radiateurs et des ballons électriques. Des chaudières gaz communes à condensation, hors du volume chauffé, pour les radiateurs et un ballon d’eau chaude. Des chaudières à bois communes, placées et raccordées de la même façon. La sous-station d’un réseau de chaleur, pour les radiateurs et un ballon d’eau chaude. Des pompes à chaleur air/eau communes pour les radiateurs et un ballon d’eau chaude, seules, avec un appoint électrique, ou, hors du volume chauffé, avec des chaudières gaz à condensation. Des radiateurs électriques avec des chauffe-eau thermodynamiques, sur air extérieur ou extrait. Avec ces mêmes chauffe-eau, une pompe à chaleur air/air réversible dans toutes les pièces, ou partout sauf dans les salles de bains, chauffées par des radiateurs électriques. Ou, encore avec ces chauffe-eau, un poêle à bois avec thermostat dans une maison, aidé par des radiateurs électriques.',
    'For the Cep of a study we can calculate nine installations. An air-to-water heat pump, on outdoor or extracted air, that feeds radiators and the hot-water tank, alone or with one electric heater. One gas condensing boiler in each home, which feeds radiators and heats the water without a tank, also beside homes with electric heaters and electric tanks. Shared gas condensing boilers outside the heated volume, for the radiators and a hot-water tank. Shared wood boilers, placed and connected in the same way. The substation of a heat network, for the radiators and a hot-water tank. Shared air-to-water heat pumps for the radiators and a hot-water tank, alone, with an electric backup, or, outside the heated volume, with gas condensing boilers. Electric heaters with heat pump water heaters, on outdoor or extracted air. With those same water heaters, a reversible air-to-air heat pump in every room, or in all but the bathrooms, which have electric heaters. Or, again with those water heaters, a wood stove with a thermostat in a house, helped by electric heaters.'
  )
const why: Partial<Record<Code, (note: { readonly spaces?: readonly number[] }) => Line>> = {
  TWO_ZONES: () => [
    L('un bâtiment en deux zones', 'a building in two zones'),
    L(
      'Cette étude a été ouverte avec une version de la page qui ne calculait que le Bbio d’un bâtiment en deux zones. Ouvrez de nouveau son fichier.',
      'This study was opened with a version of the page that only calculated the Bbio of a building in two zones. Open its file again.'
    )
  ],
  USE_WITHOUT_CEP: () => [
    L('les équipements n’ont pas été lus pour le Cep', 'the equipment was not read for Cep'),
    L(
      'Cette étude a été ouverte avec une version de la page qui ne calculait pas encore le Cep de ce bâtiment. Ouvrez de nouveau son fichier.',
      'This study was opened with a version of the page that did not calculate the Cep of this building yet. Open its file again.'
    )
  ],
  SEVERAL_GROUPS: () => [
    L('des logements en plusieurs groupes', 'homes in several groups'),
    L(
      'Cette étude a été ouverte avec une version de la page qui ne calculait que le Bbio de plusieurs groupes dans deux zones. Ouvrez de nouveau son fichier.',
      'This study was opened with a version of the page that only calculated the Bbio of several groups in two zones. Open its file again.'
    )
  ],
  SHARED_GENERATION_ELSEWHERE: () => [
    L('un équipement commun avec une autre zone', 'equipment shared with another zone'),
    L(
      'Un ballon, une chaudière ou une autre machine dans le volume chauffé sert aussi une autre zone. Ses pertes dépendent des deux, et nous calculons chaque zone à part.',
      'A tank, a boiler or another machine among the heated rooms also serves another zone. Its losses depend on both, and we calculate each zone by itself.'
    )
  ],
  HOMES_OF_GROUPS: () => [
    L('le nombre de logements de chaque groupe', 'the number of homes in each group'),
    L(
      'Le fichier ne dit pas combien de logements a chaque groupe, ou leur somme n’est pas celle du bâtiment. Les groupes partagent leur air : sans ces nombres, aucun n’a de DH.',
      'The file does not say how many homes each group has, or they do not add up to those of the building. The groups share their air: without these numbers none has a DH.'
    )
  ],
  ZONES_SHARE_GENERATION: () => [
    L('un équipement commun aux deux zones', 'equipment shared by both zones'),
    L(
      'Une chaudière seule, ou une autre machine sans ballon, sert les deux zones du bâtiment dans le volume chauffé. Ses pertes dépendent des deux à la fois. Nous ne savons le calculer que pour des chaudières gaz, une dans chaque logement.',
      'A boiler alone, or another machine without a tank, serves both zones of the building from among the heated rooms. Its losses depend on both together. We can only calculate that for gas boilers, one in each home.'
    )
  ],
  ZONES_SHARE_PLANT: () => [
    L('une production commune aux deux zones', 'a plant shared by both zones'),
    L(
      'Un ballon, une chaudière ou une pompe à chaleur sert les deux zones du bâtiment. Nous ne savons calculer que des chaudières gaz à condensation ou à bois hors du volume chauffé, ou des pompes à chaleur sur air extérieur, avec un ballon.',
      'A tank, a boiler or a heat pump serves both zones of the building. We can only calculate gas condensing boilers or wood boilers outside the heated volume, or heat pumps on outdoor air, with a tank.'
    )
  ],
  PROTECTION: () => [
    L('des volets ou stores non pris en charge', 'shutters or blinds that are not supported'),
    L(
      'Store vénitien aux lames mal décrites ou à la commande illisible, seconde protection sur une même baie ou type non reconnu : nous ne savons pas les calculer en été.',
      'A Venetian blind whose slats are badly described or whose control cannot be read, a second protection on one bay or a type that is not recognised: we cannot calculate them in summer.'
    )
  ],
  AUTOMATIC_OPENING: () => [
    L('des fenêtres à ouverture automatique', 'windows that open by themselves'),
    L('Des fenêtres qui s’ouvrent automatiquement.', 'Windows that open by themselves.')
  ],
  AIR_CONDITIONED: () => [
    L('une climatisation non prise en charge', 'air conditioning that is not supported'),
    L(
      'Nous savons calculer des unités intérieures toutes pareilles, qui ne partagent aucune pièce avec un radiateur et dont les ventilateurs se règlent seuls. Celles du fichier sont autres, ou des valeurs manquent ou sont laissées à un défaut.',
      'We can calculate indoor units that are all alike, share no room with a heater and set their own fans. Those of the file are different, or values are missing or left at a default.'
    )
  ],
  CEILING_FANS: () => [
    L('des brasseurs d’air non pris en charge', 'ceiling fans that are not supported'),
    L(
      'Nous ne savons calculer que des brasseurs d’air pour le jour ou pour la nuit, sans climatisation et dans des pièces de moins de 3 m de haut. Ceux du fichier sont autres, couvrent trop de surface, ou une valeur manque.',
      'We can only calculate ceiling fans for the day or for the night, without air conditioning and in rooms less than 3 m high. Those of the file are different, cover too much of the floor, or a value is missing.'
    )
  ],
  FANS_BESIDE_HEATING: () => [
    L('des brasseurs d’air avec ce chauffage', 'ceiling fans with this heating'),
    L(
      'Nous ne savons pas encore calculer des brasseurs d’air avec ce chauffage, par exemple un poêle.',
      'We cannot calculate ceiling fans with this heating yet, for example a stove.'
    )
  ],
  SUNLIT_SPACE_SHARED: () => [
    L('une véranda commune à plusieurs maisons', 'a veranda shared by several houses'),
    L(
      'Une véranda ou un autre espace vitré non chauffé touche plusieurs maisons. Sa température dépend de tous à la fois. Nous le calculons pour le Bbio, pas encore pour le DH et le Cep.',
      'A veranda or another glazed unheated space touches several houses. Its temperature depends on all of them together. We calculate that for Bbio, not yet for DH and Cep.'
    )
  ],
  UNRECOGNISED_CONTENT: () => [
    L('du contenu non reconnu', 'content that is not recognised'),
    L(
      'Le fichier contient des données que nous ne reconnaissons pas. Leur liste est dans le rapport complet.',
      'The file holds data that we do not recognise. They are listed in the whole report.'
    )
  ],
  VENTILATION_SYSTEM: () => [
    L('une ventilation non prise en charge', 'ventilation that is not supported'),
    L(
      'La ventilation n’est ni une simple extraction mécanique ni un double flux : les deux ensemble dans une maison, ventilation naturelle ou hybride, surventilation nocturne, ouverture des fenêtres ou puits climatique.',
      'The ventilation is neither one simple mechanical extraction nor balanced ventilation: both together in a house, natural or hybrid ventilation, night overventilation, window airing or a ground heat exchanger.'
    )
  ],
  BALANCED_PART: () => [
    L('une partie de la ventilation double flux', 'a part of the balanced ventilation'),
    L(
      'La ventilation double flux a une fonction que nous ne savons pas encore calculer pour des logements : surventilation contre la chaleur, refroidissement de l’air neuf, puits climatique, échangeur décrit en détail, batterie à une bouche ou entrées d’air à côté. Ou un seul caisson sert plusieurs groupes.',
      'The balanced ventilation has a function that we cannot calculate for homes yet: extra ventilation against heat, cooling of the fresh air, a ground heat exchanger, a heat exchanger described in detail, a coil at an outlet or air inlets beside it. Or one unit serves several groups.'
    )
  ],
  BALANCED_VALUES: () => [
    L('des valeurs de la ventilation double flux', 'values of the balanced ventilation'),
    L(
      'Des débits, des conduits, des ventilateurs ou un échangeur manquent ou se contredisent, ou les échangeurs, l’étanchéité ou l’isolation des conduits ne sont pas les mêmes partout.',
      'Airflows, ducts, fans or a heat exchanger are missing or contradict each other, or the exchangers, the airtightness or the insulation of the ducts are not the same everywhere.'
    )
  ],
  VENTILATION_SPACE_MISSING: ({ spaces = [] }) => {
    const which = spaces.join(', '),
      several = spaces.length > 1
    return [
      L('un local non chauffé absent du fichier', 'an unheated space that is not in the file'),
      several
        ? L(
            `La ventilation double flux renvoie aux locaux non chauffés n° ${which}, que le bâtiment ne décrit pas. La température autour des conduits en dépend, et nous ne supposons aucune valeur. Il faut décrire ces locaux dans le logiciel d’origine, ou corriger leurs numéros (Id_Et).`,
            `The balanced ventilation refers to unheated spaces no. ${which}, which the building does not describe. The temperature around the ducts depends on them, and we assume no value. Describe these spaces in the software that wrote the file, or correct their numbers (Id_Et).`
          )
        : L(
            `La ventilation double flux renvoie au local non chauffé n° ${which}, que le bâtiment ne décrit pas. La température autour des conduits en dépend, et nous ne supposons aucune valeur. Il faut décrire ce local dans le logiciel d’origine, ou corriger son numéro (Id_Et).`,
            `The balanced ventilation refers to unheated space no. ${which}, which the building does not describe. The temperature around the ducts depends on it, and we assume no value. Describe this space in the software that wrote the file, or correct its number (Id_Et).`
          )
    ]
  },
  AIR_UNIT_COIL: () => [
    L('une batterie dans la ventilation double flux', 'a coil in the balanced ventilation'),
    L(
      'La ventilation double flux a une batterie à eau chaude ou un humidificateur, ou il manque des valeurs de sa batterie. Nous ne savons calculer que les batteries électriques pour des logements. Le DH n’en dépend pas.',
      'The balanced ventilation has a coil on hot water or a humidifier, or values of its coil are missing. For homes we can calculate electric coils only. DH does not depend on it.'
    )
  ],
  VENTILATION_UNITS: () => [
    L('plusieurs réseaux de ventilation', 'several ventilation circuits'),
    L(
      'Un seul logement a plusieurs caissons de ventilation, et l’un d’eux au moins suit l’humidité. La méthode ne dit pas comment les additionner.',
      'One home has several ventilation units, and at least one of them follows humidity. The method does not say how to add them up.'
    )
  ],
  EXTRACTED_AIR_BALANCED: () => [
    L('une machine sur l’air d’une ventilation double flux', 'a machine on the air of balanced ventilation'),
    L(
      'La machine prend la chaleur de l’air extrait par une ventilation double flux. Qu’elle le reçoive avant ou après l’échangeur change le résultat, et ni le texte ni le fichier ne le dit.',
      'The machine takes heat from the stale air of balanced ventilation. Whether it gets that air before or behind the heat exchanger changes the result, and neither the text nor the file says which.'
    )
  ],
  EXTRACTED_AIR_UNITS: () => [
    L('une machine sur des conduits d’air différents', 'a machine on different air ducts'),
    L(
      'La machine prend la chaleur de l’air extrait, et les conduits de son caisson de ventilation n’ont pas tous la même étanchéité ou la même isolation. Une moyenne ne suffit pas.',
      'The machine takes heat from the extracted air, and the ducts of its ventilation unit differ in airtightness or insulation. A mean is not enough.'
    )
  ],
  VENTILATION_VALUES: () => [
    L('des valeurs de la ventilation', 'values of the ventilation'),
    L(
      'Débits, puissance des ventilateurs ou conduits absents, ou qui se contredisent.',
      'Airflows, fan powers or ducts that are missing or contradict each other.'
    )
  ],
  OVERRUN_CODE: () => [
    L('le dépassement du débit de ventilation', 'the excess of the ventilation airflow'),
    L(
      'Le coefficient de dépassement de la ventilation est absent ou contredit son code, ou des bouches par défaut et des bouches autoréglables certifiées sont mêlées sans aucune bouche évaluée.',
      'The overrun coefficient of the ventilation is missing or contradicts its code, or default and certified self-regulating outlets stand together without any outlet that has an evaluation.'
    )
  ],
  AIR_INLET_TYPE: () => [
    L('des entrées d’air non prises en charge', 'air inlets that are not supported'),
    L(
      'Des entrées d’air qui ne sont ni fixes ni autoréglables, dont les valeurs manquent ou se contredisent, ou de sortes différentes dans le même logement ou bâtiment.',
      'Air inlets that are neither fixed nor self-regulating, whose values are missing or contradict each other, or of different sorts in the same home or building.'
    )
  ],
  INERTIA_VALUES: () => [
    L('l’inertie séquentielle ou annuelle', 'the sequential or annual inertia'),
    L(
      'L’inertie séquentielle ou annuelle est absente, elle stocke de la chaleur avec une surface d’échange nulle, ou son code n’existe pas dans la méthode. Les codes 3 et 4 de l’inertie annuelle ne sont lus qu’avec les valeurs des classes légère et moyenne des règles Th-Bat.',
      'The sequential or annual inertia is missing, it stores heat with an exchange area of zero, or the method does not know its code. The codes 3 and 4 of the annual inertia are read only with the values of the classes light and medium of the Th-Bat rules.'
    )
  ],
  HOT_WATER_SYSTEM: () => [
    L('une production d’eau chaude non prise en charge', 'hot water that is not supported'),
    L(
      'L’eau chaude ne vient ni de ballons thermodynamiques ou électriques, chacun avec ses robinets, ni d’une boucle avec des ballons communs, ni d’une sous-station de réseau de chaleur sans ballon, ni d’une chaudière gaz à condensation par logement, sans ballon, qui chauffe aussi le logement. Sans boucle, les ballons ou la chaudière doivent être dans le volume chauffé.',
      'The hot water comes neither from heat-pump or electric tanks, each with its own taps, nor from a loop with shared tanks, nor from the substation of a heat network without a tank, nor from one gas condensing boiler for each home, without a tank, that also heats the home. Without a loop, the tanks or the boiler must be in the heated volume.'
    )
  ],
  HOT_WATER_LOOP_VALUES: () => [
    L('des valeurs de la boucle d’eau chaude', 'values of the hot-water loop'),
    L(
      'La longueur ou les pertes de la boucle manquent, un réchauffeur électrique la maintient en température, ou un autre réseau dessert les mêmes logements.',
      'The length or the losses of the loop are missing, an electric heater keeps it warm, or another network serves the same homes.'
    )
  ],
  BOILER_VALUES: () => [
    L('des valeurs de la chaudière', 'values of the boiler'),
    L(
      'Puissance, rendement, pertes ou auxiliaires de la chaudière absents, ou écrits sous une forme que nous ne savons pas lire.',
      'The power, efficiency, losses or auxiliaries of the boiler are missing, or in a form that we cannot read.'
    )
  ],
  SHARED_BOILER_VALUES: () => [
    L('des valeurs de la production commune', 'values of the shared plant'),
    L(
      'Des valeurs des chaudières, pompes à chaleur ou sous-stations communes, de leurs tuyaux ou de leur boucle d’eau chaude manquent, ou ces tuyaux desservent aussi un autre bâtiment.',
      'Values of the shared boilers, heat pumps or substations, of their pipes or of their hot-water loop are missing, or those pipes also serve another building.'
    )
  ],
  SHARED_GENERATION: () => [
    L('un équipement commun à plusieurs usages', 'equipment shared by several uses'),
    L(
      'Ce qui chauffe cette partie du bâtiment en sert aussi une autre. Nous savons le calculer pour des chaudières, des réseaux de chaleur et des pompes à chaleur sur l’air extérieur, si le fichier donne tout ce qu’il faut pour chaque partie. Ici, des valeurs manquent ou l’équipement est d’une autre sorte. Le Bbio n’en dépend pas.',
      'What heats this part of the building also serves another. We can calculate that for boilers, heat networks and heat pumps on outdoor air, if the file gives all that is needed for each part. Here values are missing, or the equipment is of another kind. Bbio does not depend on it.'
    )
  ],
  SHARED_PIPES: () => [
    L('des canalisations communes à plusieurs usages', 'pipes shared by several uses'),
    L(
      'Les mêmes canalisations de chauffage ou d’eau chaude mènent à cette partie du bâtiment et à une autre. Nous ne savons pas encore partager leurs pertes. Le Bbio n’en dépend pas.',
      'The same pipes for heating or hot water lead to this part of the building and to another. We cannot divide their losses yet. Bbio does not depend on them.'
    )
  ],
  PLANT_WITHOUT_CEP: () => [
    L('un chauffage commun à plusieurs usages', 'heating shared by several uses'),
    L(
      'Ce qui chauffe cette partie du bâtiment en sert aussi une autre. Nous les calculons avec le bâtiment entier, pour lequel il manque quelque chose. Le Bbio n’en dépend pas.',
      'What heats this part of the building also serves another. We calculate them with the whole building, for which something is missing. Bbio does not depend on it.'
    )
  ],
  SHARED_WITH_OTHER_BUILDING: () => [
    L('un équipement commun à un autre bâtiment', 'equipment shared with another building'),
    L(
      'Une chaudière, une pompe à chaleur, une sous-station ou un ballon sert ce bâtiment et un autre du fichier. Nous ne savons pas encore le calculer pour un tel bâtiment. Le Bbio n’en dépend pas.',
      'A boiler, a heat pump, a substation or a tank serves this building and another one of the file. We cannot calculate that for such a building yet. Bbio does not depend on it.'
    )
  ],
  UNCLEAR_GENERATION: () => [
    L('un équipement dont l’usage n’est pas dit', 'equipment whose use is not given'),
    L(
      'Le fichier ne dit pas ce que sert une chaudière, une pompe à chaleur ou un ballon du bâtiment. Il peut servir chaque partie. Le DH dépend de ses pertes, le Bbio non.',
      'The file does not say what a boiler, a heat pump or a tank of the building serves. It may serve every part. DH depends on its losses, Bbio does not.'
    )
  ],
  SHARED_VENTILATION: () => [
    L('une ventilation commune à plusieurs usages', 'ventilation shared by several uses'),
    L(
      'Une même ventilation sert cette partie du bâtiment et une autre. Nous ne savons pas encore le calculer. Le Bbio n’en dépend pas.',
      'One ventilation system serves this part of the building and another. We cannot calculate that yet. Bbio does not depend on it.'
    )
  ],
  CEP_NOT_CALCULATED: () => [
    L('les équipements n’ont pas été lus pour le Cep', 'the equipment was not read for Cep'),
    L(
      'Cette étude a été ouverte avec une version de la page qui ne calculait pas encore le Cep d’un bâtiment avec plusieurs usages. Ouvrez de nouveau son fichier.',
      'This study was opened with a version of the page that did not calculate the Cep of a building with several uses yet. Open its file again.'
    )
  ],
  SHARED_LIFTS: () => [
    L('un ascenseur commun à plusieurs usages', 'a lift shared by several uses'),
    L(
      'Un ascenseur sert plusieurs usages du bâtiment, et il manque une valeur pour le calculer, ou elle sort de ce que nous acceptons. Le Bbio et le DH n’en dépendent pas.',
      'A lift serves several uses of the building, and a value that its calculation needs is missing, or is not one that we accept. Bbio and DH do not depend on it.'
    )
  ],
  CAR_PARK_AREAS: () => [
    L('les surfaces du projet', 'the areas of the project'),
    L(
      'Un parking se partage selon les surfaces des bâtiments du fichier, et il en manque.',
      'A car park is shared by the areas of the buildings in the file, and some are missing.'
    )
  ],
  HOT_WATER_OF_ONE_USE: () => [L('une partie sans eau chaude', 'a part without hot water'), leftOpenWords()],
  OTHER_BUILDING: () => [
    L('un autre bâtiment sur la même production', 'another building on the same plant'),
    L(
      'La production de chaleur sert aussi un autre bâtiment du fichier, dont des valeurs manquent ou que nous ne savons pas calculer. La consommation de ce bâtiment-ci dépend de ce que l’autre demande.',
      'The heating plant also serves another building of the file, for which values are missing or which we cannot calculate. The energy of this building depends on what the other one asks for.'
    )
  ],
  HOT_WATER_VALUES: () => [
    L('des valeurs de l’eau chaude', 'values of the hot water'),
    L(
      'Robinets, tuyaux ou ballon absents ou qui se contredisent, ou tuyaux hors du volume chauffé derrière une chaudière du logement. Ou un ballon électrique aux pertes par défaut, dont nous ne savons pas lire s’il est debout ou couché : ces pertes en dépendent.',
      'Taps, pipes or a tank that are missing or contradict each other, or pipes outside the heated volume behind a boiler in the home. Or an electric tank with default losses, for which we cannot read whether it stands or lies: these losses depend on that.'
    )
  ],
  PERMIT_DATE: () => [
    L('un permis d’après 2023', 'a permit from after 2023'),
    L(
      'La date du permis écrite dans le fichier n’est pas lisible, ou elle est antérieure à 2022. La RE2020 vaut pour les logements dont le permis a été déposé depuis janvier 2022.',
      'The date of the permit in the file cannot be read, or is before 2022. The RE2020 holds for homes with a permit filed since January 2022.'
    )
  ],
  HEATING_SYSTEM: () => [L('un chauffage non pris en charge', 'heating that is not supported'), wholePlant()],
  UNLIKE_HEAT_PUMPS: () => [
    L('des pompes à chaleur différentes dans un groupe', 'different heat pumps in one group'),
    L(
      'Les logements d’un même groupe ont des pompes à chaleur différentes pour le chauffage et l’eau chaude. Nous ne savons les calculer que si chaque logement a sa propre pompe à chaleur, son ballon et ses radiateurs, sans autre émetteur.',
      'The homes of one group have different heat pumps for heating and hot water. We can only calculate them when each home has its own heat pump, tank and radiators, and no other emitter.'
    )
  ],
  HEATING_EMITTERS: () => [
    L('des émetteurs de chaleur non pris en charge', 'heat emitters that are not supported'),
    wholePlant()
  ],
  HEATING_CIRCUIT: () => [
    L('le circuit de chauffage', 'the heating circuit'),
    L(
      'Le circuit de chauffage dessert plusieurs groupes, ses valeurs manquent ou se contredisent, ou des logements de tailles différentes ont chacun un débit minimal.',
      'The heating circuit serves several groups, its values are missing or contradict each other, or homes of different sizes each have a minimum flow.'
    )
  ],
  HEATING_PROGRAMME: () => [
    L('la programmation du chauffage ou du froid', 'the programme for heating or cooling'),
    L('Une programmation ou une régulation non reconnue.', 'A programme or control that is not recognised.')
  ],
  WATER_TOO_COOL: () => [
    L('une eau trop froide pour les radiateurs', 'water that is too cool for the radiators'),
    L(
      'La chaudière produit une eau à température constante, plus basse que celle dont les radiateurs ont besoin. La méthode ne le permet pas (annexe III, éq. 983, p. 665).',
      'The boiler makes water at one constant temperature, below what the radiators need. The method does not allow this (Annexe III, Eq. 983, p. 665).'
    )
  ],
  EMITTER_CLASS: () => [
    L('une pompe à chaleur prévue pour d’autres émetteurs', 'a heat pump set for other emitters'),
    L(
      'Le type d’émetteurs indiqué pour la pompe à chaleur n’est pas celui des émetteurs décrits dans le fichier (annexe III, tableau 216, p. 809).',
      'The type of emitters given for the heat pump is not that of the emitters described in the file (Annexe III, Tableau 216, p. 809).'
    )
  ],
  HEAT_PUMP_VALUES: () => [
    L('des valeurs de la pompe à chaleur', 'values of the heat pump'),
    L(
      'Performances, limites, compresseur ou auxiliaires de la pompe à chaleur absents, ou écrits sous une forme non prise en charge. Une table de performance doit avoir les lignes et les colonnes que l’annexe III imprime pour son usage et son air.',
      'Performances, limits, compressor or auxiliaries of the heat pump that are missing or written in a form that is not supported. A table of performance must have the rows and columns that Annexe III prints for its use and its air.'
    )
  ],
  WATER_HEATER_VALUES: () => [
    L('des valeurs du chauffe-eau thermodynamique', 'values of the heat pump water heater'),
    L(
      'Performance, limites, compresseur, auxiliaires ou air du chauffe-eau thermodynamique absents, ou écrits sous une forme non prise en charge. Sa table de performance doit avoir 7 lignes, et 5 colonnes pour l’air extérieur ou 6 pour l’air extrait.',
      'Performance, limits, compressor, auxiliaries or air of the heat pump water heater that are missing or written in a form that is not supported. Its table of performance must have 7 rows, and 5 columns for outdoor air or 6 for extracted air.'
    )
  ],
  TANK_CONTROL: () => [
    L('la régulation du ballon', 'the control of the tank'),
    L(
      'La régulation ou l’appoint du ballon est incomplet, ou sa consigne n’est pas de 55 °C.',
      'The control or the second heater of the tank is incomplete, or its setpoint is not 55 °C.'
    )
  ],
  HOT_WATER_NETWORK: () => [
    L('un réseau d’eau chaude commun', 'a shared hot-water network'),
    L(
      'L’eau chaude passe par une boucle ou un autre réseau commun, ou vient d’une sous-station qui ne chauffe pas les pièces. Pour le Cep d’une étude, nous ne calculons ce réseau que derrière des chaudières gaz ou à bois, un réseau de chaleur ou des pompes à chaleur qui donnent le chauffage et l’eau chaude de tout le bâtiment.',
      'The hot water runs through a loop or another shared network, or comes from a substation that does not heat the rooms. For the Cep of a study we only calculate that network behind gas or wood boilers, a heat network or heat pumps for the heating and hot water of the whole building.'
    )
  ],
  HOT_WATER_PIPES_OUTSIDE: () => [
    L('des tuyaux d’eau chaude hors du volume chauffé', 'hot-water pipes outside the heated volume'),
    L(
      'Des tuyaux entre le ballon et les robinets passent hors du volume chauffé. Le DH n’en dépend pas. Pour le Cep d’une étude, nous ne calculons leurs pertes que derrière une pompe à chaleur qui chauffe aussi les pièces, et si toutes leurs valeurs sont là.',
      'Pipes between the tank and the taps run outside the heated volume. DH does not depend on them. For the Cep of a study we only calculate their losses behind a heat pump that also heats the rooms, and when all their values are there.'
    )
  ],
  ELECTRICITY_PRODUCTION: () => [
    L('la production d’électricité', 'the production of electricity'),
    L(
      'Des panneaux solaires communs à plusieurs bâtiments, ou ceux d’une rangée de maisons. Nous ne savons pas encore partager leur production.',
      'Solar panels that several buildings share, or those of a row of houses. We cannot share out what they make yet.'
    )
  ],
  SOLAR_PANEL_VALUES: () => [
    L('les panneaux solaires', 'the solar panels'),
    L(
      'Une valeur des panneaux ou de leur onduleur manque dans le fichier, ou est donnée sous une forme que nous ne lisons pas.',
      'A value of the panels or of their inverter is missing in the file, or given in a form that we do not read.'
    )
  ],
  SHARED_SERVICES: () => [
    L('un escalier mécanique', 'an escalator'),
    L(
      'Un escalier mécanique, dont l’électricité compte dans le Cep. Nous ne le calculons pas.',
      'An escalator, whose electricity counts in Cep. We do not calculate it.'
    )
  ],
  LIFT_VALUES: () => [
    L('un ascenseur', 'a lift'),
    L(
      'Un ascenseur dont des valeurs manquent ou ne sont pas reconnues, ou que la méthode ne chiffre pas : dans une maison, ou entre deux niveaux seulement.',
      'A lift with values that are missing or not recognised, or for which the method has no numbers: in a house, or between two levels only.'
    )
  ],
  CAR_PARK_VALUES: () => [
    L('des valeurs du parking', 'values of the car park'),
    L(
      'Un parking dont des valeurs manquent ou ne sont pas reconnues.',
      'A car park with values that are missing or not recognised.'
    )
  ],
  PROJECT_AREAS: () => [
    L('les surfaces du projet', 'the areas of the project'),
    L(
      'Un parking se partage selon les surfaces du projet, et il en manque.',
      'A car park is shared by the areas of the project, and some are missing.'
    )
  ],
  OFFICES: () => [
    L('les équipements n’ont pas été lus', 'the equipment was not read'),
    L(
      'Cette étude a été ouverte avec une version de la page qui ne calculait pas le Cep des bureaux. Ouvrez de nouveau son fichier.',
      'This study was opened with a version of the page that did not calculate the Cep of offices. Open its file again.'
    )
  ],
  OFFICE_GROUPS: () => [
    L('les équipements n’ont pas été lus', 'the equipment was not read'),
    L(
      'Cette étude a été ouverte avec une version de la page qui ne lisait pas les équipements de bureaux en plusieurs groupes. Ouvrez de nouveau son fichier.',
      'This study was opened with a version of the page that did not read the equipment of offices in several groups. Open its file again.'
    )
  ],
  OFFICE_HEATING: () => [
    L('le chauffage', 'the heating'),
    L(
      'Pour le chauffage d’un tel bâtiment, nous savons calculer une seule sorte de radiateurs électriques, des machines air/air, dont celles qui refroidissent aussi, des radiateurs sur un réseau de chaleur, sur des chaudières gaz à condensation ou sur des chaudières bois, une seule machine sur l’air extérieur pour un plancher et l’eau chaude, ou des machines sur l’air extérieur pour des radiateurs, des ventilo-convecteurs et des planchers, si toutes leurs valeurs sont dans le fichier. Ici le chauffage est autre, ou des valeurs manquent.',
      'For the heating of such a building we can calculate one sort of electric heaters, air-to-air machines, also those that cool, radiators on a heat network, on condensing gas boilers or on wood boilers, one machine on outdoor air for a floor and the hot water, or machines on outdoor air for radiators, fan coils and floors, if all of their values are in the file. Here the heating is different, or values are missing.'
    )
  ],
  OFFICE_PREHEATING: () => [
    L('le préchauffage de l’air soufflé', 'the preheating of the supplied air'),
    L(
      'Une batterie réchauffe l’air soufflé. Nous ne savons la calculer que si elle est électrique ou sur un réseau de chaleur, sur des chaudières ou sur des machines à circuits d’eau, avec ses températures et son circuit d’eau dans le fichier. Une batterie à eau ne peut être que dans une centrale qui sert un seul groupe de locaux.',
      'A coil warms the supplied air. We can only calculate it if it is electric, or on a heat network, on boilers or on machines with water circuits, with its temperatures and its water circuit in the file. A coil on water can only be in a unit that serves one group of rooms.'
    )
  ],
  OFFICE_WATER: () => [
    L('l’eau chaude', 'the hot water'),
    L(
      'Pour l’eau chaude d’un tel bâtiment, nous savons calculer des ballons électriques dans le volume chauffé, celui de la machine du chauffage, ou l’eau que les chaudières du chauffage réchauffent avec ou sans ballon, si toutes leurs valeurs sont dans le fichier. Ici elle vient d’un autre équipement, des valeurs manquent, ou le fichier n’en a pas.',
      'For the hot water of such a building we can calculate electric tanks in the heated volume, that of the machine of the heating, or water that the boilers of the heating warm with or without a tank, if all of their values are in the file. Here it comes from other equipment, values are missing, or the file has none.'
    )
  ],
  OFFICE_COOLING: () => [
    L('la climatisation', 'the cooling'),
    L(
      'Ce bâtiment a une climatisation, ou sa ventilation refroidit l’air. Nous ne savons calculer que le froid d’un plancher, de ventilo-convecteurs ou d’unités intérieures, et celui de l’air soufflé, avec les machines sur l’air extérieur qui le chauffent aussi.',
      'This building has cooling, or its ventilation cools the air. We can only calculate the cooling of a floor, of fan coils or of indoor units, and that of the supplied air, by machines on outdoor air that also heat it.'
    )
  ],
  OFFICE_AIR_TREATMENT: () => [
    L('le traitement de l’air soufflé', 'the treatment of the supplied air'),
    L(
      'En hiver, la ventilation humidifie l’air sans que le fichier dise jusqu’où, ou son humidificateur à vapeur ou sa protection contre le gel n’a pas de circuit d’eau que nous sachions calculer.',
      'In winter the ventilation moistens the air and the file does not say how much, or its steam humidifier or its protection against frost has no water circuit that we can calculate.'
    )
  ],
  OFFICE_UNIT_COILS: () => [
    L('la centrale d’air', 'the air handling unit'),
    L(
      'La centrale chauffe ou refroidit les locaux selon leur besoin. Nous ne calculons l’énergie de ses batteries que pour un seul groupe, avec l’eau de machines sur l’air extérieur et toutes leurs valeurs.',
      'The unit heats or cools the rooms by their need. We calculate the energy of its coils only for a single group, with water from machines on outdoor air and with all their values.'
    )
  ],
  OFFICE_LIFTS: () => [
    L('un ascenseur ou un escalier mécanique', 'a lift or an escalator'),
    L(
      'Un escalier mécanique, dont nous ne calculons pas encore l’énergie, ou un ascenseur dont une valeur manque.',
      'An escalator, whose energy we do not calculate yet, or a lift with a value that is missing.'
    )
  ],
  OFFICE_SOLAR_VALUES: () => [
    L('des valeurs des panneaux solaires', 'values of the solar panels'),
    L(
      'Des panneaux solaires dont une valeur manque ou n’est pas reconnue.',
      'Solar panels with a value that is missing or not recognised.'
    )
  ],
  OFFICE_CAR_PARK_VALUES: () => [
    L('des valeurs des parkings', 'values of the car parks'),
    L(
      'Des parkings dont une valeur manque ou n’est pas reconnue.',
      'Car parks with a value that is missing or not recognised.'
    )
  ],
  OFFICE_OTHER_PLANT: () => [
    L('une autre production d’énergie', 'another plant'),
    L(
      'Le fichier décrit une production d’énergie d’une autre sorte (PCAD), que nous ne calculons pas.',
      'The file describes a plant of another sort (PCAD), which we do not calculate.'
    )
  ],
  OFFICE_LAMP_VALUES: () => [
    L('des valeurs de l’éclairage', 'values of the lamps'),
    L(
      'Des lampes dont la puissance manque, ou dont la commande n’est pas reconnue.',
      'Lamps whose power is missing, or whose control is not recognised.'
    )
  ],
  OFFICE_VENTILATION_SYSTEM: () => [
    L('la ventilation', 'the ventilation'),
    L(
      'Dans un bâtiment sans logements, nous savons calculer des centrales double flux, des centrales de traitement d’air, des systèmes qui ne font qu’extraire l’air et l’aération par les fenêtres. Ce fichier décrit une autre ventilation.',
      'In a building without homes we can calculate balanced units, air handling units, systems that only draw air out and airing through windows. This file describes other ventilation.'
    )
  ],
  OFFICE_UNIT_CODE: () => [
    L('un code de la centrale d’air sans explication', 'a code of the air handling unit without an explanation'),
    L(
      'Le fichier donne à une centrale d’air un code (Type_CTA_DAC) que le format publié n’explique pas. Nous ne savons pas ce qu’il change, donc nous ne la calculons pas.',
      'The file gives an air handling unit a code (Type_CTA_DAC) that the published format does not explain. We do not know what it changes, so we do not calculate the unit.'
    )
  ],
  OFFICE_VENTILATION_VALUES: () => [
    L('des valeurs de la ventilation', 'values of the ventilation'),
    L(
      'Des débits, des conduits, des ventilateurs, un échangeur ou des réglages de la ventilation manquent ou se contredisent.',
      'Airflows, ducts, fans, an exchanger or settings of the ventilation are missing or contradict each other.'
    )
  ],
  OFFICE_WINDOW_SETTINGS: () => [
    L('les réglages des fenêtres automatiques', 'the settings of the automatic windows'),
    L(
      'Des fenêtres s’ouvrent automatiquement, et leurs réglages ne sont pas utilisables : le fichier ne dit pas s’ils sont propres ou par défaut, il en manque, ou leurs températures se contredisent.',
      'Windows open automatically, and their settings cannot be used: the file does not say whether they are its own or the default ones, some are missing, or their temperatures contradict each other.'
    )
  ],
  OFFICE_CEILING_FANS: () => [
    L('des brasseurs d’air', 'ceiling fans'),
    L(
      'Des brasseurs d’air que nous ne calculons pas : dans des locaux climatisés, pour le jour et la nuit à la fois ou à un moment où l’annexe III ne compte personne, sans valeurs lisibles, dans des pièces d’au moins 3 m de haut en moyenne, ou dans plus de pièces que l’annexe III n’en compte d’occupées.',
      'Ceiling fans that we do not calculate: in cooled rooms, for day and night together or at a time when the method has nobody there, without readable values, in rooms of 3 m or more on average, or in more rooms than Annexe III counts as in use.'
    )
  ],
  OFFICE_SUNLIT_SPACE: () => [
    L('un espace tampon solarisé', 'a sunlit unheated space'),
    L(
      'Un espace non chauffé et ensoleillé, comme un hall vitré. Notre Bbio en tient compte. Dans un bâtiment sans logements, notre DH et notre Cep ne le calculent pas encore.',
      'An unheated space in the sun, such as a glazed hall. Our Bbio counts it. In a building without homes our DH and Cep do not calculate it yet.'
    )
  ],
  OFFICE_PROTECTION: () => [
    L('des protections solaires', 'sun protection'),
    L(
      'Des fenêtres avec une protection automatique sans réglages lisibles, une seconde protection, ou une protection non reconnue.',
      'Windows with an automatic protection without readable settings, a second protection, or one that is not recognised.'
    )
  ],
  OFFICE_CONTENT: () => [
    L('un contenu non reconnu', 'content that is not recognised'),
    L(
      'L’entrée thermique contient des éléments que nous ne reconnaissons pas. Ils pourraient changer le DH et le Cep.',
      'The thermal input holds elements that we do not recognise. They could change DH and Cep.'
    )
  ],
  OFFICE_GLAZED_SPACE: () => [
    L('un espace vitré non chauffé', 'an unheated glazed space'),
    L(
      'Le bâtiment donne sur un espace vitré non chauffé, que nous ne calculons pas encore.',
      'The building adjoins an unheated glazed space, which we do not calculate yet.'
    )
  ],
  EQUIPMENT_VALUES: () => [
    L('des équipements incompatibles entre eux', 'equipment that does not fit together'),
    L(
      'Prises ensemble, les valeurs des équipements sont refusées par notre calcul.',
      'Taken together, the values of the equipment are refused by our calculation.'
    )
  ]
}
const plant = ['HEATING_SYSTEM', 'HEATING_EMITTERS', 'HOT_WATER_SYSTEM']
/** Whether a code of the import has words of its own here, in both languages. */
export const hasWords = (code: string) => code in read || code in lines || code in why
/** The machines that the import reads in some installation. */
const readable: readonly Machine[] = [
  'joule',
  'stove',
  'pump-air',
  'pump-both',
  'water-outdoor',
  'water-extract',
  'solar',
  'combustion'
]
/** Machines that make up an installation which the import reads: then what stops it is how they are written. */
const isWhole = (machines: readonly Machine[]) =>
  (machines.length === 1 && machines[0] === 'combustion') ||
  (machines.every(
    machine => (machine !== 'combustion' || machines.includes('pump-both')) && readable.includes(machine)
  ) &&
    (machines.includes('pump-both')
      ? !machines.includes('pump-air') &&
        !machines.includes('stove') &&
        !machines.some(machine => machine.startsWith('water-'))
      : machines.some(machine => machine.startsWith('water-')) &&
        (machines.includes('stove')
          ? machines.includes('joule') && !machines.includes('pump-air')
          : machines.includes('pump-air') || machines.includes('joule'))))
const asWritten: Record<string, () => string> = {
  HEATING_EMITTERS: () =>
    L(
      'Les radiateurs, les unités intérieures ou le poêle ont des valeurs absentes ou laissées à un défaut, ou ont une autre forme que celle que nous savons lire.',
      'The heaters, indoor units or stove have values that are missing or left at a default, or have another form than the one we can read.'
    ),
  HEATING_SYSTEM: () =>
    L(
      'L’installation est écrite sous une forme que nous ne savons pas lire.',
      'The installation is written in a form that we cannot read.'
    )
}
export interface Reason {
  /** A few words, for a row. */
  short: string
  long: string
}
/** What another use of the building lacks for the Cep that is that of all. */
function ofOtherUse(use: Use, notes: readonly EquipmentNote[]): Reason {
  const { the, own } = useNames(use),
    said = notes.map(note => {
      // The question is asked where its shutters are.
      if (note.code === 'AUTOMATIC_SETTINGS')
        return {
          short: L('réglages des volets', 'shutter settings'),
          long: L(
            'Le fichier ne contient pas les réglages de ses volets automatiques. Affichez cette partie pour les donner.',
            'The file does not hold the settings of its automatic shutters. Show that part to give them.'
          )
        }
      const [short, long] = why[note.code]?.(note) ?? [note.message, note.message]
      return { short, long }
    })
  return {
    short: `${the} (${listed(said.map(({ short }) => short))})`,
    long:
      L(
        `Le Cep est celui du bâtiment entier, et l’énergie ${own} manque. `,
        `Cep is that of the whole building, and the energy ${own} is missing. `
      ) + said.map(({ long }) => long).join(' ')
  }
}
/** Why our calculation gives no figure, with the machines that the file names where they are the reason. */
export function reasonsFor(study: OpenedStudy, fig: Exclude<Figure, 'bbio'>): Reason[] {
  if (!study.equipment)
    return [
      {
        short: L('les équipements n’ont pas été lus', 'the equipment was not read'),
        long: L(
          'Cette étude a été ouverte avec une version de la page qui ne lisait pas les équipements. Ouvrez de nouveau son fichier.',
          'This study was opened with a version of the page that did not read the equipment. Open its file again.'
        )
      }
    ]
  if (study.parts) {
    const all = numbersOf(study.parts).flatMap(part => reasonsFor(partOfStudy(study, part), fig))
    return all.filter(({ long }, i) => all.findIndex(item => item.long === long) === i)
  }
  const found = obstacles(study, fig),
    known = machinesIn(study)
  return found.map(note => {
    const { code, message } = note
    if (note.use) return ofOtherUse(note.use, note.notes!)
    // Kept from a version that did not read the equipment of schools, or that of offices.
    if (code === 'BBIO_ALONE' || (code === 'OFFICES' && fig === 'dh'))
      return {
        short: L('les équipements n’ont pas été lus', 'the equipment was not read'),
        long: L(
          'Cette étude a été ouverte avec une version de la page qui ne calculait que le Bbio de ce bâtiment. Ouvrez de nouveau son fichier.',
          'This study was opened with a version of the page that only calculated the Bbio of this building. Open its file again.'
        )
      }
    const [short, long] = why[code]?.(note) ?? [message, message]
    if (code === 'OFFICE_HEATING') {
      const heating = study
        .equipment!.machines.filter(machine => !machine.startsWith('water-') && machine !== 'solar')
        .map(machine => machineNames[machine]())
      return heating.length
        ? {
            short: short + ` (${listed(heating)})`,
            long: L(`Le fichier décrit ${listed(heating)}. `, `The file describes ${listed(heating)}. `) + long
          }
        : { short, long }
    }
    if (!known || !plant.includes(code)) return { short, long }
    const { machines } = study.equipment!,
      foreign = listed(machines.filter(machine => !readable.includes(machine)).map(machine => machineNames[machine]())),
      described = L(`Le fichier décrit ${known}. `, `The file describes ${known}. `)
    if (isWhole(machines)) return { short, long: described + (asWritten[code]?.() ?? long) }
    const named = foreign || known
    return {
      short: L(`équipements non pris en charge (${named})`, `equipment that is not supported (${named})`),
      long:
        described +
        (foreign
          ? L(`Dans une étude, nous ne savons pas calculer ${foreign}. `, `In a study we cannot calculate ${foreign}. `)
          : '') +
        long
    }
  })
}
