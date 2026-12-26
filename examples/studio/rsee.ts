// Open a study exported by an RE2020 tool (RSEE, XML). The file is read on this device, one
// house of it becomes an envelope-only declaration, and the import report says what was kept.
import {
  bioclimaticDeclaration,
  exportRsee,
  importRsee,
  inspectRsee,
  RseeExportError,
  siteOf,
  teachingClimate
} from '../../dist/index.js'
import { useState } from 'preact/hooks'
import { h, part } from './live.ts'
import { fold } from './controls.ts'
import { L, fixed, n } from './i18n.ts'
import { refusedValue } from './messages.ts'
import { onScreen } from './house-list.ts'
import { state, replace } from './store.ts'
import { prepare } from './compile.ts'
import { computed } from './figures.ts'
import type {
  BioclimaticDeclaration,
  DesignInput,
  RseeAutomaticProtection,
  RseeBuilding,
  RseeDifference,
  RseeExportNote,
  RseeFileResults,
  RseeImportReport,
  RseeNote,
  RseeUnrecognised
} from '../../dist/index.js'
import { isDeclaration } from './house-kind.ts'
import type { Declared, Inputs, OpenedStudy } from './types.ts'
import type { Need } from './accounts.ts'
import type { Attrs } from './dom.ts'

/** The study of the house on screen. Each opened house keeps its own. */
const current = () => onScreen().study

type Building = BioclimaticDeclaration['building']
/** A line of the report. What its wording needs is taken from the building it was made into. */
type Note = Pick<RseeNote, 'code' | 'count' | 'message'>
type Effect = Pick<RseeNote, 'effect' | 'direction'>

// French wording of the library's report lines, by code. Values come from the declaration.
const french: Record<string, ((building: Building) => string) | undefined> = {
  SITE: ({ location }) => `Département ${location.department}, donc zone climatique ${location.climateZone}.`,
  GROUP: ({ zones: [zone] }) =>
    `Surface habitable ${n(zone.groups[0].area, 2)} m², volume ${n(zone.groups[0].volume, 1)} m³, inertie quotidienne, perméabilité Q4Pa-surf ${n(zone.effectiveQ4PaSurf, 2)} m³/(h·m²), débit d’hygiène conventionnel, hauteur d’ouverture et hauteur de zone.`,
  SEVERAL_DWELLINGS: ({ zones: [{ dwellingInfo }] }) =>
    `${dwellingInfo!.numberOfDwellings} logements décrits ensemble, en une zone et un groupe. Ils sont calculés ensemble : les résultats sont ceux de l’ensemble et non d’un logement. L’occupation vient de leur nombre et de leur surface moyenne, ${n(dwellingInfo!.averageDwellingArea, 1)} m² (annexe III, éq. 32).`,
  PERMEABILITY_SAMPLING: ({ zones: [zone] }) =>
    `Perméabilité mesurée par échantillonnage : la valeur saisie est multipliée par 1,2, comme le fait la méthode (annexe III, § 5.6.3.3.3), soit ${n(zone.effectiveQ4PaSurf, 2)} m³/(h·m²).`,
  FAR_MASKS_UNIFORM: () => 'Masques lointains de même hauteur sur tout l’horizon.',
  OPAQUE: () =>
    'Murs, toitures et planchers : surface, orientation, inclinaison, U et facteurs solaires d’été et d’hiver. Un plancher sur terre-plein est porté par son U équivalent, comme dans le fichier.',
  BUFFER_SURFACES: () => 'Parois donnant sur un local non chauffé, avec son coefficient de réduction b et sans soleil.',
  BAYS: () =>
    'Baies : surface, orientation, inclinaison, U (annexe III, éq. 207 entre 30° et 60°), facteurs solaires d’hiver et d’été, transmission lumineuse, part ouvrable et classe de bruit.',
  PROTECTIONS: () =>
    'Volets et stores enroulables : U fermé, facteurs solaires, transmission lumineuse et classe de passage d’air.',
  AUTOMATIC_PROTECTIONS: () =>
    'Gestion automatique des volets et stores enroulables : type d’horloge, détecteur de présence de la dérogation manuelle et réglages de l’automate, avec la matrice de fermeture conventionnelle (annexe III, figure 44).',
  NEAR_MASKS: () => 'Débords et joues des baies.',
  BRIDGES: () =>
    'Ponts thermiques linéiques : longueur, ψ, facteurs solaires et, s’ils sont donnés, orientation et inclinaison.',
  ALTITUDE_CLASS: ({ location }) =>
    `Le fichier ne donne qu’une classe d’altitude. La déclaration utilise ${location.altitude} m, la hauteur à laquelle la méthode corrige cette classe.`,
  FAR_MASKS: () =>
    'Masques lointains : les 36 hauteurs sont prises dans l’ordre du fichier comme les secteurs 1 à 36 autour de la normale (annexe III, figure 10). Le fichier ne précise pas cet ordre.',
  GREEN_SURFACE: () =>
    'Parois végétalisées : portées toute l’année avec leur facteur solaire ordinaire. La méthode en utilise un autre pendant la période de végétation (annexe III, éq. 291-292).',
  WINTER_TRAVERSANCE: () =>
    'Le fichier déclare la zone non traversante en hiver. La méthode fixe une maison individuelle comme traversante (annexe III, tableau 22) : c’est ce que porte la déclaration.',
  PERMEABILITY_FLAGS: () =>
    'La perméabilité est marquée comme une valeur par défaut, ou mesurée avant des travaux restant à faire. La méthode remplace alors la valeur saisie par un défaut ou l’augmente de 0,3 m³/(h·m²) (annexe III, § 5.6.3.3.3). Rien de cela n’est appliqué : le Q4Pa-surf est repris tel que saisi.',
  OPENING_RATIO_DEFAULT: () =>
    'Baies dont le ratio d’ouverture est marqué comme un défaut : le ratio du tableau 44 de l’annexe III pour leur type d’ouvrant est utilisé, et non celui écrit à côté (AMB-179). Le tableau ne compte pas une partie fixe de la baie.',
  PASSING_ROOM_BAY: () =>
    'Baies de locaux à occupation passagère, comme une cage d’escalier (Loc_Occ_Pass 1, un oui ou non dans ce format : le tableau 35 de l’annexe III le numérote à l’inverse). Aucune règle qui l’utilise n’est portée.',
  BUFFER_BAY: () =>
    'Baies donnant sur un local non chauffé : portées comme une paroi U × A × b, sans soleil, lumière, volet ni ouverture.',
  AUTOMATIC_PROTECTION: () =>
    'Volets ou stores à gestion automatique sans réglages d’automate utilisables : la méthode ne donne pas de valeur conventionnelle aux seuils d’éclairement et de température (annexe III, tableau 33) et le fichier ne les contient pas. Portés comme des protections manuelles motorisées.',
  AUTOMATIC_MATRIX: () =>
    'Volets ou stores à gestion automatique dont le fichier donne sa propre matrice de fermeture : la matrice conventionnelle (annexe III, figure 44) est utilisée à la place.',
  AUTOMATIC_OPENING: () => 'Baies à ouverture automatique : portées comme des baies ouvertes par les occupants.',
  ZONE_BASE_HEIGHT: () => 'Hauteur de la zone au-dessus du sol : un décalage commun, sans effet sur un groupe unique.',
  LONG_INERTIA: () =>
    'Inerties séquentielle et annuelle : elles ne sont pas prises en compte en Th-B (annexe III, § 5.21.3).',
  SUNLESS_MASK: () =>
    'Masques attachés à un élément qui ne reçoit pas de soleil dans la méthode : il donne sur un local non chauffé, ou c’est un pont thermique sans orientation (annexe III, § 5.18.3).',
  OPAQUE_NEAR_MASK: () =>
    'Débords et joues attachés à un mur, une toiture ou un pont thermique. Ces éléments reçoivent plus de soleil.',
  AIR_INLETS: () =>
    'Entrées d’air. Elles font partie de la ventilation du projet, et le Bbio se calcule avec une ventilation conventionnelle qui n’en a pas besoin (annexe II, p. 36, 93 et 94). Elles comptent dans le DH et le Cep. Le texte ne le dit pas en toutes lettres : un calcul qui les garde dans le Bbio trouve un besoin de chauffage plus élevé (AMB-165).',
  CEILING_FANS: () =>
    'Brasseurs d’air, qui décalent la consigne de refroidissement (annexe III, éq. 800). Ils ne sont pas repris.',
  CEP_ONLY: () =>
    'Champs du calcul des consommations : facteurs d’énergie et réseaux, programmation des relances (annexe III, § 8.5.1 : consommations seulement), climatisation fictive, hauteur sous plafond des émetteurs.',
  RUN_OPTIONS: () => 'Options du calcul qui a écrit le fichier : les calculs demandés et ce qu’il a enregistré.',
  NOT_AN_OPERAND: () =>
    'Champs qui n’entrent pas dans le calcul Th-B d’une maison individuelle : caractère traversant d’été (fixé par le tableau 43 de l’annexe III), débit en inoccupation (§ 6.1.3 : débit constant), nombre d’occupants, surface utile, classe de bruit du groupe (chaque baie a la sienne), zone d’été, mode de choix de la hauteur d’ouverture et type d’ouvrant d’une baie.',
  UNUSED_VALUES: () =>
    'Valeurs de ce que l’élément n’a pas : un volet sur une baie qui n’en a pas, les lames d’un store vénitien sur une baie qui a une autre protection ou aucune, une gestion automatique sur un volet manuel, une ouverture automatique sur une baie ouverte à la main, une végétation sur une paroi ou un masque ordinaire, une inertie saisie à côté d’une classe d’inertie.',
  NEUTRAL_VALUES: () =>
    'Options laissées à la valeur qui ne change rien ici : un local ordinaire pour l’éclairage naturel, un groupe qui n’est pas un hall, une perméabilité saisie sans travaux restant à faire, un ratio d’ouverture saisi.',
  DECIDUOUS_MASK: () =>
    'Masques lointains de végétation caduque : les champs de saison ne sont pas lus. Ces parois reçoivent plus de soleil.',
  FAR_VERTICAL_MASK: () =>
    'Masques lointains verticaux (un bâtiment en vis-à-vis, par sa distance et sa hauteur). Ces parois reçoivent plus de soleil.',
  VENETIAN_BLIND: () =>
    'Stores vénitiens : l’optique des lames n’est pas dans le fichier. Ces baies sont portées sans protection.',
  UNKNOWN_PROTECTION: () =>
    'Protections mobiles de type ou de classe de passage d’air non reconnus. Ces baies sont portées sans protection.',
  SECOND_PROTECTION: () => 'Seconde protection mobile sur une même baie.',
  SLAT_MATRICES: () => 'Matrices solaires et lumineuses des lames de stores vénitiens.',
  EQUIPMENT: () =>
    'Tous les équipements : générateurs, distribution, émetteurs, eau chaude, caissons et conduits de ventilation, photovoltaïque, ascenseurs, parkings. Le Bbio se calcule avec la ventilation et l’émetteur conventionnels de la méthode (annexe III, § 6.1.3 et § 8.1.3.1.1). Le Cep, le Cep,nr et les DH ne peuvent pas être calculés à partir d’un import.',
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
    'L’Atelier ne sait lire que l’enveloppe de maisons décrites en une seule zone et un seul groupe.',
    'The Atelier can only read the envelope of houses described as a single zone and a single group.'
  )
/** Why a building of a study cannot be opened: in a few words beside its row, and as the first sentence of a refusal. */
const refusals: Record<string, (() => [short: string, sentence: string]) | undefined> = {
  NOT_A_HOUSE: () => [
    L('ce n’est pas une maison individuelle', 'it is not a single-family house'),
    L('Cette étude ne décrit pas une maison individuelle.', 'This study does not describe a single-family house.')
  ],
  SEVERAL_ZONES: () => [
    L('plusieurs zones', 'several zones'),
    L('Cette maison a plusieurs zones.', 'This house has several zones.')
  ],
  SEVERAL_GROUPS: () => [
    L('plusieurs groupes', 'several groups'),
    L('Cette maison a plusieurs groupes.', 'This house has several groups.')
  ]
}
export const whyNot = (building: RseeBuilding) =>
  refusals[building.refusal?.code ?? '']?.()[0] ?? building.refusal?.message ?? ''
/** An import error in the language of the page. */
function reason(error: Error & { code?: string }) {
  const known = refusals[error.code!]?.()
  if (known) return known[1] + ' ' + only()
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
  return refusedValue(error.message)
}

const sentence = (note: Note, building: Building) => {
  const text = L(french[note.code]?.(building) ?? note.message, note.message)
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

function reportBox({ last: { report, declaration } }: OpenedStudy) {
  const line = (text: string, item: Effect) =>
    h('li', text, ' ', h('span.effect', { 'data-effect': item.effect }, effectOf(item)))
  const group = (id: string, title: string, notes: readonly RseeNote[], open: boolean) =>
    notes.length
      ? fold(
          'rsee-' + id,
          title + ' · ' + notes.length,
          () =>
            h(
              'ul',
              notes.map(note => line(sentence(note, declaration.building), note))
            ),
          { open }
        )
      : null
  const { read, unused, unrecognised } = report.coverage
  return [
    h(
      'small',
      L(
        `Bâtiment ${report.building.position + 1} sur ${report.building.of}, format du moteur ${report.engineVersion}. Enveloppe seule : `,
        `Building ${report.building.position + 1} of ${report.building.of}, engine format ${report.engineVersion}. Envelope only: `
      ) + L('les équipements ne sont pas importés.', 'installed equipment is not imported.')
    ),
    h(
      'small',
      L(
        `Chaque élément de l’entrée thermique de ce bâtiment est compté : ${n(read, 0)} lus, ${n(unused, 0)} connus et laissés de côté pour une raison donnée ci-dessous, ${n(unrecognised, 0)} non reconnus.`,
        `Every element of this building’s thermal input is counted: ${n(read, 0)} read, ${n(unused, 0)} known and left out for a reason given below, ${n(unrecognised, 0)} not recognised.`
      )
    ),
    report.unrecognised.length
      ? fold(
          'rsee-unknown',
          L('Non reconnu', 'Not recognised') + ' · ' + report.unrecognised.length,
          () =>
            h(
              'ul',
              report.unrecognised.map(item => line(unknownLine(item), { effect: 'direction-unknown' }))
            ),
          { open: true }
        )
      : null,
    group('near', L('Approché', 'Approximated'), report.approximated, true),
    group('absent', L('Valeurs absentes du fichier', 'Values the file does not hold'), report.defaults, true),
    group('dropped', L('Laissé de côté', 'Dropped'), report.dropped, false),
    group('mapped', L('Repris du fichier', 'Read from the file'), report.mapped, false)
  ]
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

const difference = (item: RseeDifference, report: RseeImportReport, building: Building) => {
  const note = [...report.approximated, ...report.dropped, ...report.defaults].find(line => line.code === item.code)
  const text = note
    ? sentence(note, building)
    : unknownLine(
        report.unrecognised.find(
          line => 'UNRECOGNISED_' + line.kind.toUpperCase() === item.code && line.name === item.name
        )!
      )
  return h('li', text, ' ', h('span.effect', { 'data-effect': item.effect }, effectOf(item)))
}

/** Whether this house is still the one read from the file. */
export const isStudy = (inputs: Inputs) => isDeclaration(inputs) && inputs.json === current()?.json

/** What the study itself says of its Bbio, while its house is on screen. */
export const ofStudy = (inputs: Inputs) => (isStudy(inputs) ? (current()!.last.report.fileResults ?? {}) : undefined)

/** "The study says X, this calculation gives Y", once the imported house has been calculated. */
export function comparison({ last }: OpenedStudy, ceiling = false) {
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
        'La maison affichée n’est plus celle de l’étude : elle ne se compare plus à elle.',
        'The house on screen is no longer the one of the study: it is not compared with it.'
      )
    )
  const mine = run && isStudy(run.inputs) && computed(run.report.bbio) ? run.report.bbio : undefined
  const energy = mine?.detail.annualEnergy,
    area = mine?.detail.referenceSurface.value,
    per = (key: Need) => energy && energy[key] / 1000 / area!
  const rows = (
    [
      ['Bbio', file.bbio, mine?.value, L('points', 'points')],
      [L('Chauffage', 'Heating'), file.heatingKWhM2, per('heating'), 'kWh/m²'],
      [L('Froid', 'Cooling'), file.coolingKWhM2, per('cooling'), 'kWh/m²'],
      [L('Éclairage', 'Lighting'), file.lightingKWhM2, per('lighting'), 'kWh/m²']
    ] as [name: string, theirs: number | undefined, ours: number | undefined, unit: string][]
  ).filter(row => row[1] !== undefined)
  return [
    h(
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
    ),
    !ceiling || file.bbioMax === undefined
      ? null
      : h(
          'p.note',
          L(
            `Plafond écrit dans l’étude (Bbio_max) : ${n(file.bbioMax, 1)} points. Il n’est pas recalculé.`,
            `Ceiling written in the study (Bbio_max): ${n(file.bbioMax, 1)} points. It is not calculated again.`
          )
        )
  ]
}
/** The name of the visitor's own weather file, when that is what the house on screen is calculated with. */
export const ownWeather = () => (state.inputs.climate === 'csv' ? (state.files.bc?.name ?? 'Th-BC') : undefined)

// Found by matching a daylight figure printed in real files: see docs/rsee.md. Never applied unasked.
const suggestion = { eclimAutoLux: 20000, tophLimHighC: 26, tophLimLowC: 25 }

const shutters = () => L('Volets à gestion automatique', 'Automatically managed shutters')
/** After a reload the text of the study is gone. */
const fileNeeded = () =>
  L(
    'Depuis le rechargement de la page, le fichier de l’étude n’est plus en mémoire. Ouvrez-le de nouveau pour choisir un autre bâtiment ou changer les réglages des volets.',
    'Since the page was reloaded, the file of the study is no longer in memory. Open it again to choose another building or change the shutter settings.'
  )

/**
 * Controller settings of automatic shutters which the file does not hold. Nothing is filled in
 * or applied until the visitor asks: the method gives these settings no conventional value.
 */
interface Automatic {
  study: OpenedStudy
  reload: (settings: RseeAutomaticProtection | undefined) => void
}
const Automatic = ({ study, reload }: Automatic) => {
  const { last } = study,
    [typed, type] = useState<Partial<Record<keyof RseeAutomaticProtection, string>>>({}),
    [message, tell] = useState('')
  const valueOf = (key: keyof RseeAutomaticProtection) => typed[key] ?? String(study.settings?.[key] ?? '')
  const pending = last.report.approximated.find(note => note.code === 'AUTOMATIC_PROTECTION')
  const used = last.report.approximated.find(note => note.code === 'AUTOMATIC_SETTINGS_SUPPLIED')
  if (!pending && !used && !study.settings) return null
  // The settings are applied by reading the file again.
  if (study.text === undefined) return h('fieldset.rseeAuto', h('legend', shutters()), h('small', fileNeeded()))
  const field = (key: keyof RseeAutomaticProtection, label: string, unit: string, attrs: Attrs) =>
    h(
      'label',
      label,
      h('input', {
        type: 'number',
        name: key,
        inputMode: 'decimal',
        ...attrs,
        value: valueOf(key),
        oninput: event => type({ ...typed, [key]: event.target.value })
      }),
      h('span', unit)
    )
  const lux = field('eclimAutoLux', L('Seuil d’éclairement sur la baie', 'Illuminance threshold on the bay'), 'lux', {
    min: 0,
    step: 1000
  })
  const high = field(
    'tophLimHighC',
    L('Limite haute de température opérative', 'Upper operative-temperature limit'),
    '°C',
    { step: 0.5 }
  )
  const low = field(
    'tophLimLowC',
    L('Limite basse de température opérative', 'Lower operative-temperature limit'),
    '°C',
    { step: 0.5 }
  )
  // An exterior roller blind is raised by wind: it stays approximated until that limit is known too.
  const wind =
    (study.settings && pending) || study.settings?.vventlimAutoMs !== undefined
      ? field(
          'vventlimAutoMs',
          L('Vitesse de vent limite d’un store enroulable extérieur', 'Wind limit of an exterior roller blind'),
          'm/s',
          { min: 0, step: 0.5 }
        )
      : null
  const read = (key: keyof RseeAutomaticProtection) => (valueOf(key) === '' ? undefined : Number(valueOf(key)))
  const apply = () => {
    const settings = {
      eclimAutoLux: read('eclimAutoLux'),
      tophLimHighC: read('tophLimHighC'),
      tophLimLowC: read('tophLimLowC'),
      ...(wind && read('vventlimAutoMs') !== undefined ? { vventlimAutoMs: read('vventlimAutoMs') } : {})
    }
    if (
      [settings.eclimAutoLux, settings.tophLimHighC, settings.tophLimLowC].some(
        value => value === undefined || !Number.isFinite(value)
      ) ||
      settings.eclimAutoLux! < 0 ||
      settings.tophLimHighC! < settings.tophLimLowC! ||
      settings.vventlimAutoMs! < 0
    ) {
      return tell(
        L(
          'Indiquez un éclairement de 0 lux ou plus et deux températures, la limite haute n’étant pas sous la limite basse.',
          'Give an illuminance of 0 lux or more and two temperatures, the upper limit not below the lower one.'
        )
      )
    }
    reload(settings as RseeAutomaticProtection)
    type({})
    tell('')
  }
  const count = (pending?.count ?? 0) + (used?.count ?? 0)
  return h(
    'fieldset.rseeAuto',
    h('legend', shutters()),
    h(
      'small',
      L(
        `${count > 1 ? count + ' baies de cette maison ont' : 'Une baie de cette maison a'} un volet ou un store à gestion automatique, et le fichier ne contient pas les réglages de l’automate. La méthode ne leur donne pas de valeur conventionnelle (annexe III, tableau 33). `,
        `${count > 1 ? count + ' bays of this house have' : 'One bay of this house has'} an automatically managed shutter or blind, and the file does not hold the controller settings. The method gives them no conventional value (Annexe III, Tableau 33). `
      ) +
        (used && !pending
          ? L(
              'Ils sont calculés en gestion automatique avec les réglages ci-dessous, qui ne sont pas ceux du fichier.',
              'They are computed as automatic with the settings below, which are not the file’s.'
            )
          : L(
              'Sans réglages, ils sont calculés comme des volets manuels motorisés : le chauffage et le refroidissement sont alors surestimés. Indiquez les réglages de l’automate installé pour les calculer en gestion automatique.',
              'Without settings they are computed as manual motorised shutters, which overstates heating and cooling. Give the settings of the installed controller to compute them as automatic.'
            ))
    ),
    lux,
    high,
    low,
    wind,
    h(
      'div.row',
      h(
        'button.second',
        { type: 'button', onclick: apply },
        used
          ? L('Réimporter avec ces réglages', 'Import again with these settings')
          : L('Importer avec ces réglages', 'Import with these settings')
      ),
      study.settings
        ? h(
            'button.link',
            { type: 'button', onclick: () => (reload(undefined), type({}), tell('')) },
            L('Retirer ces réglages', 'Remove these settings')
          )
        : null
    ),
    h('small.warn', { role: 'status' }, message),
    h(
      'small',
      L(
        'Si vous ne connaissez pas l’automate : 20 000 lux, 26 °C et 25 °C ont été trouvés en faisant correspondre un chiffre d’éclairage naturel imprimé dans des fichiers réels. Ces valeurs ne viennent ni de la méthode ni des fichiers, et ne sont pas une valeur réglementaire. ',
        'If you do not know the controller: 20,000 lux, 26 °C and 25 °C were found by matching a daylight figure printed in real files. These values come from neither the method nor the files, and are not a regulatory value. '
      ),
      h(
        'button.link',
        {
          type: 'button',
          onclick: () => {
            type({
              ...typed,
              ...Object.fromEntries(Object.entries(suggestion).map(([key, value]) => [key, String(value)]))
            })
            tell(
              L(
                'Valeurs proposées placées dans les champs. Elles ne sont utilisées que si vous importez avec ces réglages.',
                'Suggested values placed in the fields. They are used only if you import with these settings.'
              )
            )
          }
        },
        L('Placer ces valeurs dans les champs', 'Put these values in the fields')
      )
    )
  )
}

/** One building of a study file. Throws when it cannot be read. */
function take(
  text: string,
  buildings: readonly RseeBuilding[],
  position: number,
  settings?: RseeAutomaticProtection
): OpenedStudy {
  const last = importRsee(text, { building: position, ...(settings ? { automaticProtection: settings } : {}) })
  return { text, buildings, position, settings, last, json: jsonOf(last.declaration) }
}
export const jsonOf = (declaration: BioclimaticDeclaration) => JSON.stringify(declaration, null, 1)
/** The page speaks of a house in every sentence, so it does not open flats, although the library can import their Bbio. */
const onlyHouses = (building: RseeBuilding): RseeBuilding =>
  building.importable && building.usages[0] !== 1
    ? { ...building, importable: false, refusal: { code: 'NOT_A_HOUSE', message: '' } }
    : building
/**
 * Reads a study file. `choose` is asked when several of its buildings can be opened, and may give none. The errors are
 * in the language of the page.
 */
export async function openStudy(
  text: string,
  choose: (buildings: readonly RseeBuilding[]) => Promise<number | undefined>
) {
  try {
    const buildings = inspectRsee(text).buildings.map(onlyHouses),
      usable = buildings.filter(item => item.importable)
    if (!usable.length) {
      const { refusal } = buildings[0]
      throw Object.assign(new Error(refusal?.message), { code: refusal?.code })
    }
    const position = usable.length > 1 ? await choose(buildings) : usable[0].position
    return position === undefined ? undefined : take(text, buildings, position)
  } catch (error) {
    throw new Error(reason(error as Error), { cause: error })
  }
}

const inFuture = () => state.inputs.climate === 'open' && state.inputs.future !== 'now'
/** What the weather does to the comparison. That of the example study is known: the page wrote it. */
export const reasonOfWeather = ({ last, example }: OpenedStudy) =>
  example && !ownWeather() && !inFuture()
    ? L(
        'Cet exemple a été écrit par l’Atelier. Ses deux chiffres viennent du même calcul, sous la même météo. Avec une vraie étude, la météo serait une autre.',
        'This example was written by the Atelier. Its two figures come from the same calculation, with the same weather. With a real study the weather would be another one.'
      )
    : statement(last.report, ownWeather(), inFuture())
export const readTitle = () => L('Ce qui a été lu dans l’étude', 'What was read from the study')
/** Homes which a study describes together, and so 1 for one house. */
const homesIn = ({ last }: OpenedStudy) => last.declaration.building.zones[0].dwellingInfo?.numberOfDwellings ?? 1
/** Said beside the figures of a study when they are not those of one house. */
export const homesTogether = (study: OpenedStudy) => {
  const count = homesIn(study)
  return count > 1
    ? h(
        'p.homes',
        L(
          `Ce fichier décrit ${count} logements ensemble. Chaque chiffre est celui de l’ensemble, et non d’un logement.`,
          `This file describes ${count} homes together. Every figure is that of the whole, not of one home.`
        )
      )
    : null
}
/** The size and zone of a study, which name it better than its file does. */
export const studySize = (study: OpenedStudy) => {
  const { location, zones } = study.last.declaration.building,
    count = homesIn(study)
  return (
    n(zones[0].groups[0].area, 0) +
    ' m²' +
    (count > 1 ? L(`, ${count} logements`, `, ${count} homes`) : '') +
    ', zone ' +
    location.climateZone
  )
}
export const readFrom = (name: string, study: OpenedStudy) => [
  L('Enveloppe lue dans ', 'Envelope read from '),
  h('span.fileName', name),
  L(' : ', ': ') + studySize(study) + '. ',
  L('Ses équipements ne sont pas repris.', 'Its equipment is not included.')
]

/** Puts another building of the same file on screen, or the same one with other settings. Throws what the file refuses. */
export function takeBuilding(position: number, settings?: RseeAutomaticProtection) {
  const house = onScreen(),
    { text, buildings, example } = house.study!
  house.study = { ...take(text!, buildings, position, settings), example }
  house.content = contentOf(house.study)
  replace({ ...state.inputs, example: 'custom', json: house.study.json }, undefined, { files: state.files })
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
                blame(reason(error as Error))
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

/** The sheet of an opened study: what was read, what was not, and what the comparison can and cannot show. */
export function studySheet() {
  const { name, study } = onScreen(),
    [fault, blame] = useState('')
  if (!study) return h('p', L('Aucune étude n’est à l’écran.', 'No study is on screen.'))
  const {
      last: { report, declaration }
    } = study,
    { verdict } = report
  const reload = (next: number, settings?: RseeAutomaticProtection) => {
    try {
      takeBuilding(next, settings)
    } catch (error) {
      return blame(reason(error as Error))
    }
    blame('')
  }
  return h(
    'div.rsee',
    h('p', readFrom(name, study)),
    // Another building of the same file starts without settings: they describe one house's controller.
    buildingChoice(study, next => reload(next)),
    h('p.bad', { role: 'status' }, fault),
    h('h3', L('L’étude et ce calcul', 'The study and this calculation')),
    h('div', comparison(study, true)),
    report.fileResults ? h('p.rseeStatement', reasonOfWeather(study)) : null,
    report.fileResults && verdict.complete
      ? h(
          'p.note',
          L(
            'Toutes les données de l’étude qui entrent dans le calcul du Bbio ont été lues.',
            'Every input of the study which enters the Bbio calculation was read.'
          )
        )
      : null,
    report.fileResults && verdict.differences.length
      ? [
          h(
            'p',
            L(
              'Quelle que soit la météo, ceci est calculé autrement que dans l’étude :',
              'Whatever the weather, this is calculated differently from the study:'
            )
          ),
          h(
            'ul.rseeDifferences',
            verdict.differences.map(item => difference(item, report, declaration.building))
          )
        ]
      : null,
    verdict.assumed.length
      ? h(
          'p.note',
          L(
            'Ce calcul suppose aussi ce que le fichier ne contient pas : ',
            'This run also assumes what the file does not hold: '
          ) + verdict.assumed.map(item => sentence(item, declaration.building)).join(' ')
        )
      : null,
    part(Automatic, { key: 'auto' + study.position, study, reload: settings => reload(study.position, settings) }),
    h('h3', L('Le rapport d’import', 'The import report')),
    h('div.rseeReport', reportBox(study)),
    h(
      'p.note',
      L(
        'Seule l’enveloppe est reprise, pour calculer le Bbio. Le fichier reste sur cet appareil et aucun nom ni adresse n’est repris.',
        'Only the envelope is read, to compute Bbio. The file stays on this device and no name or address is kept.'
      )
    )
  )
}
export const buildingName = ({ position, shabM2 }: RseeBuilding) =>
  L('Bâtiment ', 'Building ') + (position + 1) + ' · ' + n(shabM2, 0) + ' m²'
/** What tells one opened study from another: the building, and what was read of it. */
export const contentOf = ({ position, json, last }: OpenedStudy) =>
  position + json + JSON.stringify(last.report.fileResults ?? null)

// French wording of the export report, by code. The English comes from the library.
const exported: Record<string, string | undefined> = {
  ALTITUDE_CLASS: 'L’altitude : le fichier ne tient qu’une classe (jusqu’à 400 m, jusqu’à 800 m, au-delà).',
  COLOUR_CLASS:
    'Les teintes des murs et du toit : écrites par les facteurs solaires que le calcul en tire (annexe IV, formules 259-260).',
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
  const declaration =
    (house as Partial<BioclimaticDeclaration>).building && !(house as Partial<DesignInput>).site
      ? (house as BioclimaticDeclaration)
      : bioclimaticDeclaration(prepare(house, teachingClimate(siteOf(house))))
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
