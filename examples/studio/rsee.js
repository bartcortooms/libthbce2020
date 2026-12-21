// Open a study exported by an RE2020 tool (RSEE, XML). The file is read on this device, one
// house of it becomes an envelope-only declaration, and the import report says what was kept.
import { importRsee, inspectRsee } from '../../dist/index.js'
import { h } from './dom.js'
import { L, n } from './i18n.js'
import { state, setInput } from './store.js'
import { computed } from './indicators.js'

// The last import of this session. The declaration carries no trace of the file's own results.
let last

// French wording of the library's report lines, by code. Values come from the declaration.
const french = {
  SITE: ({ location }) => `Département ${location.department}, donc zone climatique ${location.climateZone}.`,
  GROUP: ({ zones: [zone] }) => `Surface habitable ${n(zone.groups[0].area, 2)} m², volume ${n(zone.groups[0].volume, 1)} m³, inertie quotidienne, perméabilité Q4Pa-surf ${n(zone.effectiveQ4PaSurf, 2)} m³/(h·m²), débit d’hygiène conventionnel, hauteur d’ouverture et hauteur de zone.`,
  OPAQUE: () => 'Murs, toitures et planchers : surface, orientation, inclinaison, U et facteurs solaires d’été et d’hiver. Un plancher sur terre-plein est porté par son U équivalent, comme dans le fichier.',
  BUFFER_SURFACES: () => 'Parois donnant sur un local non chauffé, avec son coefficient de réduction b et sans soleil.',
  BAYS: () => 'Baies : surface, orientation, inclinaison, U (annexe III, éq. 207 entre 30° et 60°), facteurs solaires d’hiver et d’été, transmission lumineuse, part ouvrable et classe de bruit.',
  PROTECTIONS: () => 'Volets et stores enroulables : U fermé, facteurs solaires, transmission lumineuse et classe de passage d’air.',
  AUTOMATIC_PROTECTIONS: () => 'Gestion automatique des volets et stores enroulables : type d’horloge, détecteur de présence de la dérogation manuelle et réglages de l’automate, avec la matrice de fermeture conventionnelle (annexe III, figure 44).',
  NEAR_MASKS: () => 'Débords et joues des baies.',
  BRIDGES: () => 'Ponts thermiques linéiques : longueur, ψ, facteurs solaires et, s’ils sont donnés, orientation et inclinaison.',
  ALTITUDE_CLASS: ({ location }) => `Le fichier ne donne qu’une classe d’altitude. La déclaration utilise ${location.altitude} m, la hauteur à laquelle la méthode corrige cette classe.`,
  FAR_MASKS: () => 'Masques lointains : les 36 hauteurs sont prises dans l’ordre du fichier comme les secteurs 1 à 36 autour de la normale (annexe III, figure 10). Le fichier ne précise pas cet ordre.',
  GREEN_SURFACE: () => 'Parois végétalisées : portées toute l’année avec leur facteur solaire ordinaire.',
  BUFFER_BAY: () => 'Baies donnant sur un local non chauffé : portées comme une paroi U × A × b, sans soleil, lumière, volet ni ouverture.',
  AUTOMATIC_PROTECTION: () => 'Volets ou stores à gestion automatique sans réglages d’automate utilisables : la méthode ne donne pas de valeur conventionnelle aux seuils d’éclairement et de température (annexe III, tableau 33) et le fichier ne les contient pas. Portés comme des protections manuelles motorisées.',
  AUTOMATIC_MATRIX: () => 'Volets ou stores à gestion automatique dont le fichier donne sa propre matrice de fermeture : la matrice conventionnelle (annexe III, figure 44) est utilisée à la place.',
  AUTOMATIC_OPENING: () => 'Baies à ouverture automatique : portées comme des baies ouvertes par les occupants.',
  ZONE_BASE_HEIGHT: () => 'Hauteur de la zone au-dessus du sol : un décalage commun, sans effet sur un groupe unique.',
  LONG_INERTIA: () => 'Inerties séquentielle et annuelle : ce calcul Th-B ne lit que la classe quotidienne.',
  DECIDUOUS_MASK: () => 'Masques lointains de végétation caduque : les champs de saison ne sont pas lus. Ces parois reçoivent plus de soleil.',
  FAR_VERTICAL_MASK: () => 'Masques lointains verticaux (un bâtiment en vis-à-vis, par sa distance et sa hauteur). Ces parois reçoivent plus de soleil.',
  VENETIAN_BLIND: () => 'Stores vénitiens : l’optique des lames n’est pas dans le fichier. Ces baies sont portées sans protection.',
  UNKNOWN_PROTECTION: () => 'Protections mobiles de type ou de classe de passage d’air non reconnus. Ces baies sont portées sans protection.',
  SECOND_PROTECTION: () => 'Seconde protection mobile sur une même baie.',
  SLAT_MATRICES: () => 'Matrices solaires et lumineuses des lames fixes ou orientables.',
  EQUIPMENT: () => 'Tous les équipements : générateurs, émetteurs, eau chaude, caissons et conduits de ventilation, photovoltaïque. Seuls les besoins Th-B (Bbio) sont calculés, pas le Cep, le Cep,nr ni les DH.',
  ARTIFICIAL_LIGHTING: () => 'Les fiches d’éclairage : Th-B utilise l’éclairage conventionnel du logement.',
  BBIO_CEILING: () => 'Le Bbio_max n’est pas recalculé : l’entrée thermique ne contient pas la date du permis. Celui du fichier est affiché s’il existe.',
  UNREAD_FIELDS: () => 'Champs sans rôle dans ce calcul Th-B : indicateur de surventilation traversante, classe de bruit du groupe, nombres d’occupants, entrées d’air, plages d’ouverture des baies.',
  IDENTITY: () => 'Noms, descriptions, intervenants et adresses. Les éléments sont numérotés dans l’ordre du fichier.',
  LIFE_CYCLE: () => 'La partie analyse de cycle de vie (carbone) de l’étude.',
  COORDINATES: ({ location }) => `Pas de coordonnées dans le fichier. Utilisé ${n(location.latitude, 2)}°, ${n(location.longitude, 2)}° (la station de la zone ${location.climateZone}) et UTC+1. Elles ne servent qu’à placer le soleil d’un climat d’étude.`,
  INITIAL_STATE: () => 'Pas d’état initial dans le fichier. La masse thermique part de 19 °C et l’air intérieur de 6 g d’eau par kg, à la fin de l’heure zéro.'
}

const refusals = {
  NOT_A_STUDY: () => L('Ce fichier ne contient pas d’entrée thermique RE2020 (Entree_Projet).', 'This file holds no RE2020 thermal input (Entree_Projet).'),
  UNSUPPORTED_VERSION: () => L('Ce fichier n’est pas une étude RE2020 (une étude RT2012 suit une autre méthode).', 'This file is not an RE2020 study (an RT2012 study follows another method).'),
  NOT_A_HOUSE: () => L('Ce bâtiment n’est pas une maison individuelle. Les logements collectifs et les autres usages ne sont pas importés.', 'This building is not a single-family house. Collective housing and other uses are not imported.'),
  SEVERAL_ZONES: () => L('Ce bâtiment a plusieurs zones. Une seule zone est importée.', 'This building has several zones. One zone is imported.'),
  SEVERAL_GROUPS: () => L('Ce bâtiment a plusieurs groupes thermiques. Un seul groupe est importé.', 'This building has several thermal groups. One group is imported.'),
  SEVERAL_DWELLINGS: () => L('Ce bâtiment décrit plusieurs logements dans une même zone : ils ne peuvent pas être séparés.', 'This building describes several dwellings in one zone: they cannot be separated.')
}
const reason = error => (refusals[error.code]?.() ?? L('Import impossible : ', 'Cannot import: ') + error.message)

const sentence = (note, building) => {
  const text = L(french[note.code]?.(building) ?? note.message, note.message)
  return note.count > 1 ? text + ' (× ' + note.count + ')' : text
}

function reportBox() {
  if (!last) return []
  const { report, declaration } = last
  const group = (title, notes, open) => notes.length ? h('details', { open },
    h('summary', title + ' · ' + notes.length), h('ul', notes.map(note => h('li', sentence(note, declaration.building))))) : null
  return [
    h('small', L(`Bâtiment ${report.building.position + 1} sur ${report.building.of}, moteur ${report.engineVersion}. Enveloppe seule : `,
      `Building ${report.building.position + 1} of ${report.building.of}, engine ${report.engineVersion}. Envelope only: `) +
      L('les équipements ne sont pas importés.', 'installed equipment is not imported.')),
    group(L('Approché', 'Approximated'), report.approximated, true),
    group(L('Valeurs absentes du fichier', 'Values the file does not hold'), report.defaults, true),
    group(L('Laissé de côté', 'Dropped'), report.dropped, false),
    group(L('Repris du fichier', 'Read from the file'), report.mapped, false)
  ]
}

/** "The file says X, this calculation gives Y", once the imported house has been computed. */
export function rseeVerdict(run = state.run) {
  const box = document.getElementById('rseeVerdict')
  if (!box) return
  const file = last?.report.fileResults
  if (!file || !run || run.house?.id !== last.declaration.id || !computed(run.report?.bbio)) return box.replaceChildren()
  const bbio = run.report.bbio
  const energy = bbio.detail.annualEnergy, area = bbio.detail.referenceSurface.value
  const rows = [['Bbio', file.bbio, bbio.value, L('points', 'points')],
    [L('Chauffage', 'Heating'), file.heatingKWhM2, energy.heating / 1000 / area, 'kWh/m²'],
    [L('Refroidissement', 'Cooling'), file.coolingKWhM2, energy.cooling / 1000 / area, 'kWh/m²'],
    [L('Éclairage', 'Lighting'), file.lightingKWhM2, energy.lighting / 1000 / area, 'kWh/m²']].filter(row => row[1] !== undefined)
  box.replaceChildren(
    h('h3', L('Le fichier et ce calcul', 'The file and this calculation')),
    h('table.rsee', h('thead', h('tr', h('th'), h('th', L('Fichier', 'File')), h('th', L('Ce calcul', 'This run')))),
      h('tbody', rows.map(([name, theirs, ours, unit]) => h('tr', h('th', name), h('td', n(theirs, 1)), h('td', n(ours, 1) + ' ' + unit))))),
    file.bbioMax === undefined ? null : h('small', L(`Bbio_max du fichier : ${n(file.bbioMax, 1)} points (non recalculé).`, `Bbio_max in the file: ${n(file.bbioMax, 1)} points (not recomputed).`)),
    h('small.warn', run.inputs.climate === 'csv'
      ? L('L’écart vient des éléments approchés ou laissés de côté, et des différences entre cette bibliothèque et le moteur officiel.',
        'The gap comes from what was approximated or dropped, and from differences between this library and the official engine.')
      : L('Ce calcul n’utilise pas l’année météo conventionnelle du fichier : les deux colonnes ne sont pas comparables. Chargez le fichier Th-BC de la zone pour comparer.',
        'This run does not use the file’s conventional weather year: the two columns are not comparable. Load the zone’s Th-BC file to compare.')))
}

/** The field shown under "Custom JSON": pick a study file, choose a house, read the report. */
export function rseeField(area) {
  const status = h('small', { role: 'status' })
  const choice = h('select', { hidden: true, 'aria-label': L('Bâtiment de l’étude', 'Building of the study') })
  const report = h('div.rseeReport', reportBox())
  let text
  function load(position) {
    try {
      last = importRsee(text, { building: position })
      // The declaration is a few dozen kilobytes. The study file itself never enters the page.
      area.value = JSON.stringify(last.declaration, null, 1)
      setInput('json', area.value)
      status.textContent = ''
    } catch (error) {
      last = undefined
      status.textContent = reason(error)
    }
    report.replaceChildren(...reportBox().filter(Boolean))
    rseeVerdict()
  }
  choice.addEventListener('change', () => load(Number(choice.value)))
  const input = h('input', { type: 'file', accept: '.xml,text/xml,application/xml', onchange: async event => {
    const file = event.target.files[0]
    if (!file) return
    status.textContent = L('Lecture du fichier…', 'Reading the file…')
    try {
      text = await file.text()
      const { buildings } = inspectRsee(text)
      const usable = buildings.filter(item => item.importable)
      choice.replaceChildren(...buildings.map(item => h('option', { value: item.position, disabled: !item.importable },
        L('Bâtiment ', 'Building ') + (item.position + 1) + ' · ' + n(item.shabM2, 0) + ' m²' +
        (item.importable ? '' : ' · ' + L('non importable', 'not importable')))))
      choice.hidden = buildings.length < 2
      if (!usable.length) throw buildings[0].refusal ? Object.assign(new Error(buildings[0].refusal.message), { code: buildings[0].refusal.code }) : new Error('No building')
      choice.value = String(usable[0].position)
      load(usable[0].position)
      if (buildings.length > 1) status.textContent = L(`Ce fichier décrit ${buildings.length} bâtiments, dont ${usable.length} maisons importables. Choisissez-en une.`,
        `This file describes ${buildings.length} buildings, ${usable.length} of them importable houses. Choose one.`)
    } catch (error) {
      last = undefined
      choice.hidden = true
      report.replaceChildren()
      status.textContent = reason(error)
    }
  } })
  return h('div.field',
    h('label', L('Ouvrir une étude RE2020 exportée par un logiciel (RSEE, fichier XML)', 'Open an RE2020 study exported by a tool (RSEE, XML file)'), input),
    choice, status, report,
    h('small', L('Seule l’enveloppe d’une maison individuelle est reprise, pour calculer le Bbio. Le fichier reste sur cet appareil et aucun nom ni adresse n’est repris.',
      'Only the envelope of a single-family house is read, to compute Bbio. The file stays on this device and no name or address is kept.')),
    h('div#rseeVerdict'))
}
