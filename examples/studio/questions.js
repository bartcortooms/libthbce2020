// "What if…?" Each question changes one thing on a house and becomes a column. The same single changes are
// what the search "what matters most" measures, so an answer is always computed and never assumed.
import { L, n } from './i18n.js'
import { systems, defaults } from './model.js'
import { withEdit, withGlass, settingOf } from './settings.js'

const uUnit = 'W/(m²·K)'
const less = (value, floor) => Math.max(floor, Math.round(value * 65) / 100)

/** Single changes worth trying on a house: { id, ask, label, detail, change }. Each stays inside the range of its line. */
export function candidates(inputs) {
  const list = []
  const add = (id, ask, label, detail, change) => list.push({ id, ask, label, detail, change })
  if (inputs.example === 'custom') {
    if (!settingOf('wall').applies(inputs)) return list
    const edit = (key, value) => withEdit(inputs, key, value)
    const wall = (inputs.edits?.wall ?? 1) * 0.65, roof = (inputs.edits?.roof ?? 1) * 0.65
    if (settingOf('glass').read(inputs)?.value > 0.95) add('glass', L('…elle avait du triple vitrage ?', '…it had triple glazing?'), L('Passer au triple vitrage', 'Switch to triple glazing'), L('Uw ramené à 0,9 au plus', 'Uw brought down to 0.9 at most'), edit('glass', 0.9))
    if (wall > 0.3) add('wall', L('…ses murs étaient mieux isolés ?', '…its walls were better insulated?'), L('Mieux isoler les murs', 'Insulate the walls more'), L('U de chaque mur × 0,65', 'U of each wall × 0.65'), edit('wall', wall))
    if (settingOf('roof').read(inputs) && roof > 0.3) add('roof', L('…son toit était mieux isolé ?', '…its roof was better insulated?'), L('Mieux isoler le toit', 'Insulate the roof more'), L('U de chaque toiture × 0,65', 'U of each roof × 0.65'), edit('roof', roof))
    if (settingOf('q4').read(inputs)?.value > 0.3) add('q4', L('…elle était plus étanche à l’air ?', '…it were more airtight?'), L('Soigner l’étanchéité à l’air', 'Make the envelope more airtight'), 'Q4Pa-surf ' + n(settingOf('q4').read(inputs).value, 2) + ' → ' + n(0.3, 1), edit('q4', 0.3))
    return list
  }
  if (inputs.glass > 0.95) add('glass', L('…elle avait du triple vitrage ?', '…it had triple glazing?'), L('Passer au triple vitrage', 'Switch to triple glazing'), 'Uw ' + n(inputs.glass, 2) + ' → ' + n(0.9, 1) + ' ' + uUnit + (withGlass(inputs, 0.9).protectedU ? L(', volet fermé ', ', shutter closed ') + n(inputs.protectedU, 2) + ' → ' + n(withGlass(inputs, 0.9).protectedU, 2) : ''), withGlass(inputs, 0.9))
  if (inputs.wall > 0.1) { const to = less(inputs.wall, 0.08); add('wall', L('…ses murs étaient mieux isolés ?', '…its walls were better insulated?'), L('Mieux isoler les murs', 'Insulate the walls more'), 'U ' + n(inputs.wall, 2) + ' → ' + n(to, 2) + ' ' + uUnit, { wall: to }) }
  if (inputs.inertia < 5) { const to = Math.min(5, inputs.inertia + 2); add('inertia', L('…elle était construite plus lourd ?', '…it were built heavier?'), L('Construire plus lourd', 'Build heavier'), L('classe d’inertie ', 'inertia class ') + inputs.inertia + ' → ' + to, { inertia: to }) }
  if (inputs.bay > 3) add('bay', L('…sa grande baie était plus petite ?', '…its large window were smaller?'), L('Réduire la grande baie', 'Make the large window smaller'), n(inputs.bay, 1) + ' → ' + n(Math.round(inputs.bay) / 2, 1) + ' m²', { bay: Math.max(1, Math.round(inputs.bay) / 2) })
  if (inputs.roof > 0.08) { const to = less(inputs.roof, 0.06); add('roof', L('…son toit était mieux isolé ?', '…its roof was better insulated?'), L('Mieux isoler le toit', 'Insulate the roof more'), 'U ' + n(inputs.roof, 2) + ' → ' + n(to, 2) + ' ' + uUnit, { roof: to }) }
  if (inputs.q4 > 0.3) add('q4', L('…elle était plus étanche à l’air ?', '…it were more airtight?'), L('Soigner l’étanchéité à l’air', 'Make the envelope more airtight'), 'Q4Pa-surf ' + n(inputs.q4, 2) + ' → ' + n(0.3, 1) + ' m³/(h·m²)', { q4: 0.3 })
  if (inputs.open < 80 || inputs.side < 80) add('open', L('…toutes ses fenêtres s’ouvraient en grand ?', '…all its windows opened wide?'), L('Des fenêtres qui s’ouvrent en grand partout', 'Windows that open wide everywhere'), L('ratio d’ouverture ', 'opening ratio ') + n(inputs.open, 0) + ' / ' + n(inputs.side, 0) + ' → 80 %', { open: 80, side: 80 })
  if (inputs.example === 'rectangle' && inputs.system === 'electric') {
    const catalogue = systems()
    for (const [system, ask, label] of [['air-water', L('…elle avait une pompe à chaleur ?', '…it had a heat pump?'), L('Chauffer avec une pompe à chaleur air/eau', 'Heat with an air-to-water heat pump')],
      ['shutters', L('…elle avait des volets roulants ?', '…it had roller shutters?'), L('Ajouter des volets roulants', 'Add roller shutters')],
      ['double-flow', L('…elle récupérait la chaleur de l’air ?', '…it recovered heat from the air?'), L('Ventiler en double flux', 'Add heat-recovery ventilation')],
      ['electric-pv', L('…elle avait des panneaux solaires ?', '…it had solar panels?'), L('Poser du photovoltaïque', 'Add photovoltaics')]])
      add(system, ask, label, catalogue[system][1], { system })
  }
  return list
}

/** Another place, another climate: they change the ceilings or the weather, so the search leaves them out. */
export function elsewhere(inputs) {
  const list = []
  if (inputs.example !== 'custom' && inputs.zone !== 'H3') list.push({ id: 'zone', ask: L('…elle était à Marseille ?', '…it stood in Marseille?'), detail: L('zone H3 · les plafonds changent aussi', 'zone H3 · the ceilings change too'), change: { zone: 'H3' } })
  if (inputs.climate === 'open' && inputs.future !== '27c') list.push({ id: 'future', ask: L('…on était vers 2050 ?', '…it were around 2050?'), detail: L('climat de la France à +2,7 °C', 'climate of France at +2.7 °C'), change: { future: '27c' } })
  return list
}

/** The questions printed in the sheet: the most telling ones, from the building to the place. */
export function questions(inputs) {
  const building = candidates(inputs), away = elsewhere(inputs)
  return [...building.slice(0, 3), ...away, ...building.slice(3)]
}

// ---- Ready-made comparisons -------------------------------------------------------------------

// They start from a plain house rather than the typical one: electric panels, no shutters and ordinary insulation,
// so that each change has room to show its effect.
const plain = Object.freeze({ ...defaults, system: 'electric', wall: 0.23, roof: 0.16, glass: 1.35, bay: 6, protectedU: 1.12, side: 40 })

/** Two houses that raise a question the lines of the example house do not. `row` is the figure to look at first. */
export const pairs = () => [
  { id: 'shutters', row: 'dh', title: L('Des volets : seulement pour l’été ?', 'Shutters: only for summer?'),
    question: L('Une maison électrique, sans puis avec volets roulants. Comparez l’inconfort d’été et le besoin de chauffage.', 'An electric house, without then with roller shutters. Compare summer discomfort and the heating need.'), base: plain, change: { system: 'shutters' } },
  { id: 'recovery', row: 'bbio', title: L('Récupérer la chaleur de l’air extrait', 'Recovering heat from extract air'),
    question: L('Ventilation simple flux, puis double flux. Le Bbio juge le bâti, le Cep la maison équipée : lequel voit la différence ?', 'Single-flow, then heat-recovery ventilation. Bbio judges the fabric, Cep the equipped house: which one sees the difference?'), base: plain, change: { system: 'double-flow' } },
  { id: 'pump', row: 'cep', title: L('Panneaux électriques ou pompe à chaleur', 'Electric panels or a heat pump'),
    question: L('La même enveloppe, un autre chauffage. Que devient le besoin, et que devient l’achat ?', 'The same envelope, another heating system. What happens to the need, and to the purchase?'), base: plain, change: { system: 'air-water' } },
  { id: 'pv', row: 'cep', title: L('Le soleil de midi et les achats du soir', 'Midday sun and evening purchases'),
    question: L('Sans puis avec 3,2 kWc de photovoltaïque. La production est répartie heure par heure.', 'Without then with 3.2 kWp of photovoltaics. Production is allocated hour by hour.'), base: plain, change: { system: 'electric-pv' } },
  { id: 'wood', row: 'cepNr', title: L('Le bois, en Cep et en Cep,nr', 'Wood, in Cep and in Cep,nr'),
    question: L('Panneaux électriques, puis poêle à granulés. Les deux énergies primaires ne comptent pas le bois de la même façon.', 'Electric panels, then a pellet stove. The two primary energies do not count wood the same way.'), base: plain, change: { system: 'pellet' } },
  { id: 'opening', row: 'dh', title: L('Fenêtres fixes, fenêtres ouvrables', 'Fixed windows, openable windows'),
    question: L('Le ratio d’ouverture passe de 0 à 40 %. Suivez une nuit fraîche après une journée chaude.', 'The opening ratio goes from 0 to 40%. Follow a cool night after a hot day.'), base: { ...plain, open: 0, side: 0 }, change: { open: 40, side: 40 } },
  { id: 'orientation', row: 'bbio', title: L('Tourner le plan en L', 'Turn the L-shaped house'),
    question: L('Les mêmes fenêtres, un quart de tour plus loin.', 'The same windows, a quarter turn away.'), base: { ...plain, example: 'drawing' }, change: { turn: 90 } },
  { id: 'active', row: 'dh', title: L('Une climatisation et des DH', 'Air conditioning and DH'),
    question: L('Panneaux et ballon électriques, puis split réversible et chauffe-eau thermodynamique. Le calcul des DH coupe la climatisation.', 'Electric panels and tank, then a reversible split and a heat pump water heater. The DH calculation switches the cooling off.'), base: plain, change: { system: 'air-air' } }
]
