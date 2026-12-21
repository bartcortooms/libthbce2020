// Reading the Th-B heat budget: signed lines grouped into the paths a designer recognises.
import { L } from './i18n.js'

/** sign +1 supplies heat to the rooms, −1 removes it. Loss and storage lines are stored positive. */
export const paths = () => [
  { id: 'heating', sign: 1, components: ['heating-system'], label: L('Chauffage', 'Heating'), note: L('Le besoin que le Bbio compte', 'The need Bbio counts') },
  { id: 'sun', sign: 1, components: ['solar-gain-air', 'solar-gain-surface', 'solar-gain-mass', 'glazing-reemission-credit'], label: L('Soleil par les baies', 'Sun through windows') },
  { id: 'opaque', sign: 1, components: ['solar-gain-opaque'], label: L('Soleil et ciel sur les parois opaques', 'Sun and sky on opaque elements') },
  { id: 'internal', sign: 1, components: ['internal-gain-convective', 'internal-gain-radiative-surface', 'internal-gain-radiative-mass'], label: L('Occupants, appareils, éclairage', 'Occupants, appliances, lighting') },
  { id: 'air', sign: -1, components: ['ventilation'], label: L('Renouvellement d’air', 'Air renewal') },
  { id: 'walls', sign: -1, components: ['wall'], label: L('Murs', 'Walls') },
  { id: 'roof', sign: -1, components: ['roof'], label: L('Toiture ou plafond', 'Roof or ceiling') },
  { id: 'floor', sign: -1, components: ['floor'], label: L('Plancher bas', 'Ground floor') },
  { id: 'windows', sign: -1, components: ['window', 'vr-box'], label: L('Fenêtres', 'Windows') },
  { id: 'bridges', sign: -1, components: ['thermal-bridge'], label: L('Ponts thermiques', 'Thermal bridges') },
  { id: 'bays', sign: -1, components: ['internal-gain-radiative-bay-loss', 'system-radiative-bay-loss'], label: L('Rayonnement perdu par les baies', 'Radiation lost through bays') },
  { id: 'cooling', sign: -1, components: ['cooling-system'], label: L('Refroidissement', 'Cooling'), note: L('Le besoin que le Bbio compte', 'The need Bbio counts') },
  { id: 'storage', sign: -1, components: ['mass-storage'], label: L('Stockage dans la masse', 'Storage in the mass') }
]

export const periods = () => [
  ['winter', L('Saison de chauffe', 'Heating season'), [0, 1, 2, 3, 9, 10, 11]],
  ['summer', L('Été', 'Summer'), [5, 6, 7, 8]],
  ['year', L('Année', 'Year'), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]]
]

// The inward re-emission of glazing is recorded as a negative loss. It is solar heat, so it is read with the sun.
const weight = line => line.component === 'glazing-reemission-credit' ? -1 : 1
export const over = (line, months) => weight(line) * months.reduce((sum, month) => sum + line.monthlyKWh[month], 0)

/** Signed kWh per path over a set of months, with the contributing lines. */
export function tally(budget, months) {
  return paths().map(path => {
    const lines = budget.lines.filter(line => path.components.includes(line.component))
    return { ...path, lines, value: path.sign * lines.reduce((sum, line) => sum + over(line, months), 0) }
  })
}

/** A readable name for a declared part. Identifiers of the declaration never reach the page as such. */
export function partName(id) {
  const words = { south: L('sud', 'south'), east: L('est', 'east'), north: L('nord', 'north'), west: L('ouest', 'west'),
    'return-north': L('retour nord', 'north return'), 'return-east': L('retour est', 'east return'),
    slab: L('dalle sur terre-plein', 'ground slab'), floor: L('plancher bas', 'ground floor'), 'flat-roof': L('toit terrasse', 'flat roof'),
    roof: L('toiture', 'roof'), ceiling: L('plafond', 'ceiling'), ventilation: L('ventilation', 'ventilation'), infiltration: L('infiltrations', 'air leaks'),
    wall: L('mur', 'wall'), window: L('toutes les baies ensemble', 'all windows together'), 'vr-box': L('coffres de volets', 'shutter boxes'), gable: L('pignon', 'gable'), tiles: L('toiture en tuiles', 'tiled roof'), masonry: L('maçonnerie', 'masonry') }
  const tail = id.replace(/^.*?-part-/, '').replace(/^wall-/, '')
  return tail.split(':').map(part => {
    const bridge = /^bridge-(\d+)$/.exec(part)
    if (bridge) return L('pont thermique ', 'thermal bridge ') + bridge[1]
    return words[part] ?? part.replace(/-/g, ' ')
  }).join(' · ')
}

export function lineName(line) {
  const facing = () => typeof line.orientation === 'number' ? Math.round(line.orientation) + '°' : ({ S: L('sud', 'south'), N: L('nord', 'north'), E: L('est', 'east'), W: L('ouest', 'west') })[line.orientation] ?? line.orientation
  if (line.bayIndex !== undefined) return L('Baie ', 'Bay ') + (line.bayIndex + 1) + (line.orientation !== undefined ? ' · ' + facing() : '')
  if (line.componentId) return partName(line.componentId)
  const whole = L('en tout', 'in all')
  return ({ 'heating-system': whole, 'cooling-system': whole, 'solar-gain-opaque': whole, 'mass-storage': whole, ventilation: L('ventilation, fuites et fenêtres ouvertes', 'ventilation, leaks and open windows'),
    window: L('toutes les baies ensemble', 'all windows together'), 'internal-gain-radiative-bay-loss': L('venant des apports internes', 'from internal gains'), 'system-radiative-bay-loss': L('venant du chauffage et du refroidissement', 'from heating and cooling'),
    'glazing-reemission-credit': L('Réémission des vitrages vers l’intérieur', 'Glazing re-emission inwards'), 'solar-gain-air': L('vers l’air', 'to the air'), 'solar-gain-surface': L('vers les surfaces', 'to the surfaces'), 'solar-gain-mass': L('vers la masse', 'to the mass'), 'internal-gain-convective': L('part convective, vers l’air', 'convective share, to the air'), 'internal-gain-radiative-surface': L('part radiative, vers les surfaces', 'radiative share, to the surfaces'), 'internal-gain-radiative-mass': L('part radiative, vers la masse', 'radiative share, to the mass') })[line.component] ?? line.component
}
