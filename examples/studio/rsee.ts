// Open a study exported by an RE2020 tool (RSEE, XML). The file is read on this device, one
// house of it becomes an envelope-only declaration, and the import report says what was kept.
import {
  bioclimaticDeclaration,
  compile,
  exportRsee,
  importRsee,
  inspectRsee,
  RseeExportError,
  siteOf,
  teachingClimate
} from '../../dist/index.js'
import { h } from './dom.ts'
import { L, n } from './i18n.ts'
import { state, go, replace } from './store.ts'
import { computed } from './figures.ts'
import type {
  BioclimaticDeclaration,
  DesignInput,
  RseeAutomaticProtection,
  RseeBuilding,
  RseeDifference,
  RseeExportNote,
  RseeImport,
  RseeImportReport,
  RseeNote,
  RseeUnrecognised
} from '../../dist/index.js'
import type { Declared, Inputs } from './types.ts'
import type { Need } from './accounts.ts'
import type { Attrs } from './dom.ts'

// The study being read: { text, buildings, position, settings, last, json }. It lives in memory for this session only,
// and the declaration made from it carries no trace of the results written in the file.
interface Opened {
  text: string
  buildings: readonly RseeBuilding[]
  position: number
  settings: RseeAutomaticProtection | undefined
  last: RseeImport
  json: string
}
let study: Opened | undefined

type Building = BioclimaticDeclaration['building']
/** A line of the report. What its wording needs is taken from the building it was made into. */
type Note = Pick<RseeNote, 'code' | 'count' | 'message'>
type Effect = Pick<RseeNote, 'effect' | 'direction'>

// French wording of the library's report lines, by code. Values come from the declaration.
const french: Record<string, ((building: Building) => string) | undefined> = {
  SITE: ({ location }) => `Département ${location.department}, donc zone climatique ${location.climateZone}.`,
  GROUP: ({ zones: [zone] }) =>
    `Surface habitable ${n(zone.groups[0].area, 2)} m², volume ${n(zone.groups[0].volume, 1)} m³, inertie quotidienne, perméabilité Q4Pa-surf ${n(zone.effectiveQ4PaSurf, 2)} m³/(h·m²), débit d’hygiène conventionnel, hauteur d’ouverture et hauteur de zone.`,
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
    'Baies dont le ratio d’ouverture est marqué comme un défaut selon le type d’ouvrant (annexe III, tableau 44). Le ratio écrit dans le fichier est repris. Il n’est pas établi que le moteur du fichier utilise ce ratio plutôt que le tableau.',
  PASSING_ROOM_BAY: () =>
    'Baies repérées par leur position vis-à-vis des locaux à occupation passagère (Loc_Occ_Pass 1). Le tableau 35 de l’annexe III cite cette variable. Aucune règle qui l’utilise n’est portée.',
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
    'Entrées d’air. La méthode calcule l’air qui les traverse avec les fuites de l’enveloppe (annexe III, § 5.6) et ne dit pas si elles restent dans le calcul du Bbio, dont la ventilation est conventionnelle (§ 6.1). Elles ne sont pas reprises.',
  CEILING_FANS: () =>
    'Brasseurs d’air, qui décalent la consigne de refroidissement (annexe III, éq. 801). Ils ne sont pas repris.',
  CEP_ONLY: () =>
    'Champs du calcul des consommations : facteurs d’énergie et réseaux, programmation des relances (annexe III, § 8.5.1 : consommations seulement), climatisation fictive, hauteur sous plafond des émetteurs.',
  RUN_OPTIONS: () => 'Options du calcul qui a écrit le fichier : les calculs demandés et ce qu’il a enregistré.',
  NOT_AN_OPERAND: () =>
    'Champs qui n’entrent pas dans le calcul Th-B d’une maison individuelle : caractère traversant d’été (fixé par le tableau 43 de l’annexe III), débit en inoccupation (§ 6.1.3 : débit constant), nombre d’occupants, surface utile, classe de bruit du groupe (chaque baie a la sienne), zone d’été, mode de choix de la hauteur d’ouverture et type d’ouvrant d’une baie.',
  UNUSED_VALUES: () =>
    'Valeurs de ce que l’élément n’a pas : un volet sur une baie qui n’en a pas, une gestion automatique sur un volet manuel, une ouverture automatique sur une baie ouverte à la main, une végétation sur une paroi ou un masque ordinaire, une inertie saisie à côté d’une classe d’inertie.',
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
  SLAT_MATRICES: () => 'Matrices solaires et lumineuses des lames fixes ou orientables.',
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

const refusals: Record<string, (() => string) | undefined> = {
  NOT_A_STUDY: () =>
    L(
      'Ce fichier ne contient pas d’entrée thermique RE2020 (Entree_Projet).',
      'This file holds no RE2020 thermal input (Entree_Projet).'
    ),
  UNSUPPORTED_VERSION: () =>
    L(
      'Ce fichier n’est pas une étude RE2020 (une étude RT2012 suit une autre méthode).',
      'This file is not an RE2020 study (an RT2012 study follows another method).'
    ),
  NOT_A_HOUSE: () =>
    L(
      'Ce bâtiment n’est pas une maison individuelle. Les logements collectifs et les autres usages ne sont pas importés.',
      'This building is not a single-family house. Collective housing and other uses are not imported.'
    ),
  SEVERAL_ZONES: () =>
    L(
      'Ce bâtiment a plusieurs zones. Une seule zone est importée.',
      'This building has several zones. One zone is imported.'
    ),
  SEVERAL_GROUPS: () =>
    L(
      'Ce bâtiment a plusieurs groupes thermiques. Un seul groupe est importé.',
      'This building has several thermal groups. One group is imported.'
    ),
  SEVERAL_DWELLINGS: () =>
    L(
      'Ce bâtiment décrit plusieurs logements dans une même zone : ils ne peuvent pas être séparés.',
      'This building describes several dwellings in one zone: they cannot be separated.'
    )
}
const reason = (error: Error & { code?: string }) =>
  refusals[error.code!]?.() ?? L('Import impossible : ', 'Cannot import: ') + error.message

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

function reportBox() {
  const { report, declaration } = study!.last
  const line = (text: string, item: Effect) =>
    h('li', text, ' ', h('span.effect', { 'data-effect': item.effect }, effectOf(item)))
  const group = (title: string, notes: readonly RseeNote[], open: boolean) =>
    notes.length
      ? h(
          'details',
          { open },
          h('summary', title + ' · ' + notes.length),
          h(
            'ul',
            notes.map(note => line(sentence(note, declaration.building), note))
          )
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
      ? h(
          'details',
          { open: true },
          h('summary', L('Non reconnu', 'Not recognised') + ' · ' + report.unrecognised.length),
          h(
            'ul',
            report.unrecognised.map(item => line(unknownLine(item), { effect: 'direction-unknown' }))
          )
        )
      : null,
    group(L('Approché', 'Approximated'), report.approximated, true),
    group(L('Valeurs absentes du fichier', 'Values the file does not hold'), report.defaults, true),
    group(L('Laissé de côté', 'Dropped'), report.dropped, false),
    group(L('Repris du fichier', 'Read from the file'), report.mapped, false)
  ]
}

/**
 * One statement of what the two columns can be compared for, weather included. Nothing in a weather file says which
 * zone or year it is, so with the visitor's own file (`own`, its name) the statement stays conditional.
 */
export function statement(report: RseeImportReport, own: string | undefined) {
  const { verdict } = report,
    count = verdict.differences.length,
    zone = verdict.weather.climateZone
  const read = verdict.complete
    ? L(
        'Toutes les données de ce fichier qui entrent dans le calcul Th-B ont été lues. ',
        'Every input of this file which enters the Th-B calculation was read. '
      )
    : ''
  const weather = own
    ? L(
        `Ici, la météo est votre fichier ${own}. Si c’est bien l’année conventionnelle de la zone ${zone}, `,
        `Here the weather is your file ${own}. If it is the conventional year of zone ${zone}, `
      )
    : L(
        `Les deux colonnes ne sont pas comparables : ce calcul n’utilise pas l’année météo conventionnelle de la zone ${zone}, avec laquelle une étude RE2020 est calculée. Chargez le fichier Th-BC de cette zone pour comparer. Avec elle, `,
        `The two columns are not comparable: this run does not use the conventional weather year of zone ${zone}, with which an RE2020 study is computed. Load the Th-BC file of that zone to compare. With it, `
      )
  if (verdict.complete)
    return (
      read +
      weather +
      L(
        'un écart avec les résultats du fichier est un écart entre les deux calculs.',
        'a difference from the file’s results is a difference between the two calculations.'
      )
    )
  return (
    weather +
    L(
      'un écart avec les résultats du fichier reste attendu. ',
      'a difference from the file’s results is still expected. '
    ) +
    (count > 1
      ? L(
          `${count} éléments de ce fichier ne sont pas calculés comme le fait le moteur du fichier :`,
          `${count} things in this file are not computed as the file’s engine computes them:`
        )
      : L(
          'Un élément de ce fichier n’est pas calculé comme le fait le moteur du fichier :',
          'One thing in this file is not computed as the file’s engine computes it:'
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

/** Whether the house on screen is still the one read from the file. */
const isStudy = (inputs: Inputs) => Boolean(study) && inputs.example === 'custom' && inputs.json === study!.json

/** What the study itself says of its Bbio, while its house is on screen. */
export const ofStudy = (inputs: Inputs) => (isStudy(inputs) ? (study!.last.report.fileResults ?? {}) : undefined)

/** "The file says X, this calculation gives Y", once the imported house has been calculated. */
function comparison() {
  const { report } = study!.last,
    file = report.fileResults,
    { run } = state
  if (!file)
    return h(
      'p',
      L(
        'Ce fichier ne contient pas de résultats Th-B : il n’y a rien à comparer.',
        'This file holds no Th-B results: there is nothing to compare.'
      )
    )
  if (!isStudy(state.inputs))
    return h(
      'p',
      L(
        'La maison affichée n’est plus celle du fichier : elle ne se compare plus à lui.',
        'The house on screen is no longer the one in the file: it is not compared with it.'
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
        h('thead', h('tr', h('th'), h('th', L('Fichier', 'File')), h('th', L('Ce calcul', 'This run')))),
        h(
          'tbody',
          rows.map(([name, theirs, ours, unit]) =>
            h(
              'tr',
              h('th', { scope: 'row' }, name),
              h('td', n(theirs, 1)),
              h('td', (ours === undefined ? '…' : n(ours, 1)) + ' ' + unit)
            )
          )
        )
      )
    ),
    file.bbioMax === undefined
      ? null
      : h(
          'p.note',
          L(
            `Bbio_max du fichier : ${n(file.bbioMax, 1)} points (non recalculé).`,
            `Bbio_max in the file: ${n(file.bbioMax, 1)} points (not recomputed).`
          )
        )
  ]
}
/** The name of the visitor's own weather file, when that is what the house on screen is calculated with. */
const ownWeather = () => (state.inputs.climate === 'csv' ? (state.files.bc?.name ?? 'Th-BC') : undefined)

// Found by matching a daylight figure printed in real files: see docs/rsee.md. Never applied unasked.
const suggestion = { eclimAutoLux: 20000, tophLimHighC: 26, tophLimLowC: 25 }

/**
 * Controller settings of automatic shutters which the file does not hold. Nothing is filled in
 * or applied until the visitor asks: the method gives these settings no conventional value.
 */
function automaticBox(reload: (settings: RseeAutomaticProtection | undefined) => void) {
  const { last } = study!
  const pending = last.report.approximated.find(note => note.code === 'AUTOMATIC_PROTECTION')
  const used = last.report.approximated.find(note => note.code === 'AUTOMATIC_SETTINGS_SUPPLIED')
  if (!pending && !used && !study!.settings) return null
  const field = (key: keyof RseeAutomaticProtection, label: string, unit: string, attrs: Attrs) =>
    h(
      'label',
      label,
      h('input', { type: 'number', name: key, inputMode: 'decimal', ...attrs, value: study!.settings?.[key] ?? '' }),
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
    (study!.settings && pending) || study!.settings?.vventlimAutoMs !== undefined
      ? field(
          'vventlimAutoMs',
          L('Vitesse de vent limite d’un store enroulable extérieur', 'Wind limit of an exterior roller blind'),
          'm/s',
          { min: 0, step: 0.5 }
        )
      : null
  const message = h('small.warn', { role: 'status' })
  const read = (label: HTMLElement) =>
    label.querySelector('input')!.value === '' ? undefined : Number(label.querySelector('input')!.value)
  const apply = () => {
    const settings = {
      eclimAutoLux: read(lux),
      tophLimHighC: read(high),
      tophLimLowC: read(low),
      ...(wind && read(wind) !== undefined ? { vventlimAutoMs: read(wind) } : {})
    }
    if (
      [settings.eclimAutoLux, settings.tophLimHighC, settings.tophLimLowC].some(
        value => value === undefined || !Number.isFinite(value)
      ) ||
      settings.eclimAutoLux! < 0 ||
      settings.tophLimHighC! < settings.tophLimLowC! ||
      settings.vventlimAutoMs! < 0
    ) {
      message.textContent = L(
        'Indiquez un éclairement de 0 lux ou plus et deux températures, la limite haute n’étant pas sous la limite basse.',
        'Give an illuminance of 0 lux or more and two temperatures, the upper limit not below the lower one.'
      )
      return
    }
    reload(settings as RseeAutomaticProtection)
  }
  const count = (pending?.count ?? 0) + (used?.count ?? 0)
  return h(
    'fieldset.rseeAuto',
    h('legend', L('Volets à gestion automatique', 'Automatically managed shutters')),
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
      study!.settings
        ? h(
            'button.link',
            { type: 'button', onclick: () => reload(undefined) },
            L('Retirer ces réglages', 'Remove these settings')
          )
        : null
    ),
    message,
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
            for (const [label, key] of [
              [lux, 'eclimAutoLux'],
              [high, 'tophLimHighC'],
              [low, 'tophLimLowC']
            ] as const)
              label.querySelector('input')!.value = suggestion[key] as number & string
            message.textContent = L(
              'Valeurs proposées placées dans les champs. Elles ne sont utilisées que si vous importez avec ces réglages.',
              'Suggested values placed in the fields. They are used only if you import with these settings.'
            )
          }
        },
        L('Placer ces valeurs dans les champs', 'Put these values in the fields')
      )
    )
  )
}

/** One building of a study file. Throws when it cannot be read. */
function take(from: Pick<Opened, 'text' | 'buildings'>, position: number, settings?: RseeAutomaticProtection): Opened {
  const last = importRsee(from.text, { building: position, ...(settings ? { automaticProtection: settings } : {}) })
  return {
    text: from.text,
    buildings: from.buildings,
    position,
    settings,
    last,
    json: JSON.stringify(last.declaration, null, 1)
  }
}
/** Reads a study file and its first importable house, and returns its declaration. Its errors are in the page's language. */
export function openStudy(text: string) {
  try {
    const { buildings } = inspectRsee(text),
      usable = buildings.find(item => item.importable)
    if (!usable)
      throw buildings[0]?.refusal
        ? Object.assign(new Error(buildings[0].refusal.message), { code: buildings[0].refusal.code })
        : new Error('No building')
    study = take({ text, buildings }, usable.position)
    return study.json
  } catch (error) {
    throw new Error(reason(error as Error), { cause: error })
  }
}

/** Beside an imported house: the figures of its file, and the way to the import report. */
export function importedBox() {
  if (!isStudy(state.inputs)) return null
  return h(
    'div.imported',
    h('h3', L('Le fichier et ce calcul', 'The file and this calculation')),
    comparison(),
    study!.last.report.fileResults
      ? h(
          'p.note',
          ownWeather()
            ? L(
                `Comparables seulement si votre fichier météo est l’année conventionnelle de la zone ${study!.last.report.verdict.weather.climateZone}.`,
                `Comparable only if your weather file is the conventional year of zone ${study!.last.report.verdict.weather.climateZone}.`
              )
            : L(
                'Pas comparables : l’année météo n’est pas la même.',
                'Not comparable: the weather year is not the same.'
              )
        )
      : null,
    h(
      'button.second',
      { type: 'button', onclick: () => go({ sheet: 'study' }) },
      L('Ce qui a été lu dans le fichier', 'What was read from the file')
    )
  )
}

/** The sheet of an opened study: what was read, what was not, and what the comparison can and cannot show. */
export function studySheet() {
  if (!study) return { body: [h('p', L('Aucune étude n’est ouverte.', 'No study is open.'))] }
  const root = h('div.rsee'),
    figures = h('div')
  const show = () => {
    const {
        last: { report, declaration },
        buildings,
        position
      } = study!,
      { verdict } = report,
      usable = buildings.filter(item => item.importable).length
    const status = h('p.bad', { role: 'status' })
    const reload = (next: number, settings?: RseeAutomaticProtection) => {
      try {
        study = take(study!, next, settings)
      } catch (error) {
        status.textContent = reason(error as Error)
        return
      }
      replace({ ...state.inputs, example: 'custom', json: study!.json }, undefined, { files: state.files })
      show()
    }
    root.replaceChildren(
      ...([
        // Another building of the same file starts without settings: they describe one house's controller.
        buildings.length > 1
          ? h(
              'label',
              L(
                `Ce fichier décrit ${buildings.length} bâtiments, dont ${usable} importable${usable > 1 ? 's' : ''}.`,
                `This file describes ${buildings.length} buildings, ${usable} of them importable.`
              ),
              h(
                'select',
                { onchange: event => reload(Number(event.target.value)) },
                buildings.map(item =>
                  h(
                    'option',
                    { value: item.position, disabled: !item.importable, selected: item.position === position },
                    L('Bâtiment ', 'Building ') +
                      (item.position + 1) +
                      ' · ' +
                      n(item.shabM2, 0) +
                      ' m²' +
                      (item.importable ? '' : ' · ' + L('non importable', 'not importable'))
                  )
                )
              )
            )
          : null,
        status,
        h('h3', L('Le fichier et ce calcul', 'The file and this calculation')),
        figures,
        report.fileResults ? h('p.rseeStatement', statement(report, ownWeather())) : null,
        report.fileResults && verdict.differences.length
          ? h(
              'ul.rseeDifferences',
              verdict.differences.map(item => difference(item, report, declaration.building))
            )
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
        automaticBox(settings => reload(study!.position, settings)),
        h('h3', L('Le rapport d’import', 'The import report')),
        h('div.rseeReport', reportBox()),
        h(
          'p.note',
          L(
            'Seule l’enveloppe d’une maison individuelle est reprise, pour calculer le Bbio. Le fichier reste sur cet appareil et aucun nom ni adresse n’est repris.',
            'Only the envelope of a single-family house is read, to compute Bbio. The file stays on this device and no name or address is kept.'
          )
        )
      ].filter(Boolean) as HTMLElement[])
    )
    update()
  }
  const update = () => figures.replaceChildren(...([comparison()].flat().filter(Boolean) as HTMLElement[]))
  show()
  return { body: [root], update }
}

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
      : bioclimaticDeclaration(compile(house as DesignInput, teachingClimate(siteOf(house as DesignInput))))
  try {
    return exportRsee(declaration)
  } catch (error) {
    if (!(error instanceof RseeExportError)) throw error
    throw new Error(
      L('Cette maison ne peut pas être écrite en RSEE. ', 'This house cannot be written as an RSEE. ') + error.message,
      { cause: error }
    )
  }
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
