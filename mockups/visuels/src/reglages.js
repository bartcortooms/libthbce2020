// The settings of the example house, in words and with the value the calculation uses.
import { L, n } from '../../../examples/studio/i18n.js'
import { steps, inertiaNames } from '../../../examples/studio/changes.js'
import { climateNames } from '../../../examples/studio/climates.js'
import { systems } from '../../../examples/studio/model.js'
import { cityOf, stationOf } from '../../../examples/studio/weather.js'
import { optionOf } from './donnees.js'

const U = ' W/(m²·K)'
export const titres = () => ({ zone: L('Lieu', 'Place'), future: L('Climat', 'Climate'), system: L('Chauffage et eau chaude', 'Heating and hot water'), wall: L('Isolation des murs', 'Wall insulation'), roof: L('Isolation du toit', 'Roof insulation'),
  glass: L('Vitrage', 'Glazing'), bay: L('Grande baie au sud', 'Large south window'), open: L('Ouverture des fenêtres', 'How the windows open'), q4: L('Étanchéité à l’air', 'Airtightness'), inertia: L('Poids de la construction', 'Weight of the construction'), width: L('Largeur de la maison', 'Width of the house') })
/** Beside the house the group says what the word is about, so it can be shorter. */
export const courts = () => ({ open: L('Ouverture', 'Opening'), width: L('Largeur', 'Width') })
export const groupes = () => [[L('Où et quand', 'Where and when'), ['zone', 'future']], [L('Le bâti', 'The fabric'), ['wall', 'roof', 'glass', 'q4', 'inertia']], [L('Forme et fenêtres', 'Shape and windows'), ['width', 'bay', 'open']], [L('Équipements', 'Equipment'), ['system']]]

/** [plain words, physical value] of one option. */
export function mots(key, id) {
  const { patch } = optionOf(key + ':' + id), named = steps()[key]?.find(([value]) => String(value) === id)?.[1]
  switch (key) {
    case 'wall': case 'roof': return [named, 'U = ' + n(patch[key], 2) + U]
    case 'glass': return [named, 'Uw = ' + n(patch.glass, 2) + U + L(', volet fermé ', ', shutter closed ') + n(patch.protectedU, 2)]
    case 'q4': return [named, 'Q4Pa-surf = ' + n(patch.q4, 1) + ' m³/(h·m²)']
    case 'inertia': return [inertiaNames()[patch.inertia - 1], L('classe d’inertie quotidienne ', 'daily inertia class ') + patch.inertia + L(' sur 5', ' of 5')]
    case 'bay': return [n(patch.bay, 1) + ' m²', L('autres fenêtres inchangées, 9,5 m²', 'other windows unchanged, 9.5 m²')]
    case 'width': return [n(patch.width, 0) + ' × ' + n(80 / patch.width, 1) + ' m', L('surface intérieure de 80 m²', '80 m² interior area')]
    case 'open': return [{ '20-20': L('entrebâillées', 'tilted'), '40-40': L('coulissantes', 'sliding'), '40-80': L('coulissante, battantes', 'sliding, casements'), '80-80': L('battantes', 'casements') }[id], L(`surface libre : baie ${patch.open} %, autres ${patch.side} %`, `free area: bay ${patch.open}%, others ${patch.side}%`)]
    case 'zone': return [cityOf(id), L('zone ', 'zone ') + id + ' · ' + stationOf(id).altitude + ' m']
    case 'future': { const [a, b] = climateNames()[id].split(' · '); return [a, b] }
    case 'system': return id === 'typical' ? [L('Pompe à chaleur air/eau', 'Air-to-water heat pump'), L('COP 4,5 à 7/35 °C, volets, ventilation hygro B', 'COP 4.5 at 7/35 °C, shutters, hygro B ventilation')] : systems()[id]
  }
}
export const courant = key => ({ zone: 'H2b', future: 'now', system: 'typical', wall: '0.22', roof: '0.11', glass: '1.25', bay: '8.5', open: '40-80', q4: '0.5', inertia: '3', width: '10' })[key]
export const enCours = (house, key) => house.startsWith(key + ':') ? house.slice(key.length + 1) : courant(key)

/** What the change map shows in winter: hours that need more heating, and hours that need less. */
function detail(a, b, code) {
  let more = 0, less = 0
  for (let i = 0; i < 8760; i++) { const d = b.s.bHeat[i] - a.s.bHeat[i]; if (d > 0) more += d / 1000; else less -= d / 1000 }
  return code === 'fr' ? ` L’hiver a deux faces : ${n(less, 0)} kWh de chauffage en moins à certaines heures (vert), ${n(more, 0)} en plus à d’autres (violet).` : ` Winter cuts both ways: ${n(less, 0)} kWh less heating in some hours (green), ${n(more, 0)} more in others (purple).`
}

/** One question per figure, answered by a run of the real calculation. */
export const experiences = () => ({
  bbio: { house: 'bay:16', unit: 'points', top: 100, step: 0.5,
    title: L('Une baie au sud deux fois plus grande', 'A south window twice as large'),
    ask: L('La grande baie passe de 8,5 à 16 m². L’hiver, elle fait entrer du soleil gratuit. Que devient le besoin de la maison ?', 'The large window goes from 8.5 to 16 m². In winter it lets in free sun. What happens to the need of the house?'),
    why: (a, b) => L(`Le soleil d’hiver remplace bien du chauffage : ${n(b.needs.heatingNeeds, 1)} kWh/m² au lieu de ${n(a.needs.heatingNeeds, 1)}. Mais la même vitre chauffe la maison l’été : le froid nécessaire passe de ${n(a.needs.coolingNeeds, 1)} à ${n(b.needs.coolingNeeds, 1)}. Les deux comptent double, et la maison dépasse son plafond.${detail(a, b, 'fr')}`,
      `Winter sun does replace some heating: ${n(b.needs.heatingNeeds, 1)} kWh/m² instead of ${n(a.needs.heatingNeeds, 1)}. But the same glass heats the house in summer: the cooling needed goes from ${n(a.needs.coolingNeeds, 1)} to ${n(b.needs.coolingNeeds, 1)}. Both count double, and the house exceeds its ceiling.${detail(a, b, 'en')}`),
    look: [L('Voir l’hiver et l’été sur l’année', 'See winter and summer over the year'), { delta: true, near: 0 }] },
  dh: { house: 'inertia:5', unit: '°C·h', top: 1875, step: 5,
    title: L('La même maison, en lourd', 'The same house, built heavy'),
    ask: L('Dalle, murs et refends en béton : la construction passe de moyenne à très lourde. Même canicule, mêmes fenêtres. Que devient l’inconfort ?', 'Concrete slab, walls and partitions: the construction goes from medium to very heavy. Same heatwave, same windows. What happens to discomfort?'),
    why: () => L('La masse absorbe la chaleur de l’après-midi et la rend la nuit, fenêtres ouvertes. La pointe de chaque jour est plus basse. Mais une canicule longue finit par réchauffer aussi le béton : l’inconfort baisse, il ne disparaît pas.', 'The mass absorbs the afternoon heat and gives it back at night, with the windows open. Each day’s peak is lower. But a long heatwave ends up warming the concrete too: discomfort falls, it does not vanish.'),
    look: [L('Comparer les trois jours les plus chauds', 'Compare the three hottest days'), { near: 1, hot: true }] },
  cep: { house: 'system:shutters', unit: 'kWhep/m²·an', top: 200, step: 1,
    title: L('Sans pompe à chaleur', 'Without the heat pump'),
    ask: L('Des panneaux et un ballon électriques remplacent la pompe à chaleur, avec une ventilation à débit fixe. Murs, fenêtres et volets ne changent pas. Que devient l’énergie primaire ?', 'Electric panels and an electric tank replace the heat pump, with fixed-rate ventilation. Walls, windows and shutters stay the same. What happens to primary energy?'),
    why: (a, b) => L(`Le bâti n’a pas changé : le Bbio reste à ${n(b.figures.bbio, 1)}. Mais plus rien n’est pris à l’air extérieur : chaque kWh de chaleur doit être acheté. Les achats passent de ${n(a.figures.final, 0)} à ${n(b.figures.final, 0)} kWh par an.`,
      `The fabric has not changed: Bbio stays at ${n(b.figures.bbio, 1)}. But nothing is taken from the outside air any more: every kWh of heat has to be bought. Purchases go from ${n(a.figures.final, 0)} to ${n(b.figures.final, 0)} kWh a year.`),
    look: [L('Comparer trois jours d’hiver', 'Compare three winter days'), { near: 1 }] }
})
