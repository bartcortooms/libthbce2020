// The first page: the verdict in one sentence, the three figures it rests on, then the house itself.
import { inspectDrawing } from '../../dist/index.js'
import { h } from './dom.js'
import { L, n, rich, lower } from './i18n.js'
import { state, reference, same } from './store.js'
import { houses, massing, declare, defaults } from './model.js'
import { cityOf } from './weather.js'
import { drawHouse } from './house3d.js'
import { indicators, shownKeys, figure } from './indicators.js'
import { gaugeOf, standing, move, pair, note, row, heading, jump, missing } from './parts.js'
import { verdict, tightest } from './prose.js'
import { fiche, openFiche, foresee } from './fiche.js'
import { rseeVerdict } from './rsee.js'

/** True while the house is one of the page's own examples. */
const example = inputs => inputs.example !== 'custom'

export function title(files) {
  const { run } = state, meta = indicators()
  if (!run) return row([h('p.kicker', L('Étude d’exemple · ne vaut pas attestation', 'Example study · certifies nothing')),
    h('h1', !state.error && !state.notice ? L('Calcul de la première année…', 'Calculating the first year…') : L('Aucun résultat à afficher', 'No result to show')),
    !state.error && !state.notice ? h('p.lede', L('8 760 heures, trois calculs. Quelques secondes.', '8,760 hours, three calculations. A few seconds.')) : null, h('div.meter', h('i'))])
  const mine = example(run.inputs), was = reference()
  const statement = h('ul.statement', shownKeys(run).map(key => {
    const item = figure(run, key), { name, short, unit, digits, judges, chapter } = meta[key], both = was && pair(was, run, key)
    return h('li', h('div.what', h('strong', name, ' ', h('span.sign', short)), h('span', judges)),
      h('div.value', h('b.live', item ? n(item.value, digits) : '–'), h('small', ' ' + unit), both ? h('span', move(both.delta, digits)) : null),
      h('div.against', item ? [gaugeOf(item, both?.before.value), h('p', standing(item))] : missing(run.report[key])),
      jump(chapter, L('D’où il vient', 'Where it comes from')))
  }))
  const imported = rseeVerdict(run)
  return row([h('p.kicker', mine ? L('Étude d’exemple · ne vaut pas attestation', 'Example study · certifies nothing') : L('Étude non officielle · ne vaut pas attestation', 'Unofficial study · certifies nothing')),
    h('h1', verdict(run, mine && same(run.inputs, defaults))),
    h('p.lede', run.shell ? L('Sans équipement, un seul chiffre se calcule : ce que le bâti demande.', 'Without equipment, one figure can be computed: what the building asks for.') + (run.inputs.example === 'shell' && !run.inputs.filing ? L(' Donnez une date de permis dans la fiche pour avoir son plafond.', ' Give a permit date in the sheet below to get its ceiling.') : '')
      : L('Côté thermique, la RE2020 juge une maison neuve sur trois chiffres : ce que le bâti demande, la chaleur de l’été, l’énergie consommée. ', 'On the thermal side, RE2020 judges a new house on three figures: what the building asks for, the heat of summer, the energy used. ') + tightest(run)),
    statement, imported ?? null],
  [h('div.warning', h('p', (mine ? L('La maison est un exemple', 'The house is an example') : L('La maison vient de votre fichier', 'The house comes from your file')) +
      (run.inputs.climate === 'csv' ? L(', la météo vient de vos fichiers', ', the weather comes from your files') : L(', la météo n’est pas le fichier réglementaire', ', the weather is not the regulatory file')) +
      L(' et le moteur de calcul n’est pas officiel. Rien ici n’atteste d’une conformité. La RE2020 juge aussi le carbone, qui n’est pas calculé ici. ', ' and the calculation engine is unofficial. Nothing here certifies compliance. RE2020 also judges carbon, which is not calculated here. '), jump('origin', L('Origine et limites', 'Origin and limits')))),
  mine ? note(L('Vous avez déjà votre étude ?', 'Do you have your own study?'), h('p', L('Reportez son DH sur l’échelle du ', 'Place its DH on the scale of '), jump('summer', L('chapitre 2', 'chapter 2')), L(', ou ', ', or '),
    h('button.link', { type: 'button', onclick: files }, L('ouvrez le fichier de l’étude', 'open the study file')), L(' pour la lire ici.', ' to read it here.'))) : null])
}

let azimuth = -34
/** The house as it is described, drawn to scale. Its parts lead to the line that changes them. */
function portrait(redraw) {
  let house, shape
  try { house = declare(state.inputs); shape = massing(house) } catch { return null }
  if (!shape || (!shape.schematic && inspectDrawing(house).status !== 'ready')) return null
  const line = id => id.startsWith('wall') ? 'wall' : id.startsWith('roof') ? 'roof' : id.startsWith('window') ? 'bay' : 'example'
  const names = { wall: L('Murs : ouvrir la ligne', 'Walls: open the line'), roof: L('Toiture : ouvrir la ligne', 'Roof: open the line'), bay: L('Fenêtres : ouvrir la ligne', 'Windows: open the line'), example: L('Type de maison : ouvrir la ligne', 'House type: open the line') }
  const drawing = drawHouse(shape, { azimuth, label: L('La maison dessinée. Tournez-la avec les flèches.', 'The house, drawn. Turn it with the arrow keys.'),
    paint: id => ({ colour: id.startsWith('window') ? '#cfe0f3' : id.startsWith('roof') ? '#e4e7ec' : '#ffffff', label: names[line(id)], selected: false }),
    onHover() {}, onTurn: next => { azimuth = next },
    onSelect(id) {
      openFiche(line(id))
      foresee()
      redraw()
      document.getElementById('line-' + line(id))?.scrollIntoView({ block: 'center' })
    } })
  return h('figure.portrait', drawing.svg, h('figcaption', shape.schematic ? L('La maison décrite, à l’échelle. Position des fenêtres indicative. ', 'The house described, to scale. Window positions are indicative. ') : L('La maison décrite, à l’échelle. ', 'The house described, to scale. '),
    L('Cliquez un mur, une fenêtre ou le toit pour changer sa ligne ; faites glisser pour tourner.', 'Click a wall, a window or the roof to change its line; drag to turn.')))
}

export function house(redraw, files) {
  const { inputs } = state
  const [, name, about] = houses().find(([id]) => id === inputs.example)
  const intro = inputs.example === 'custom'
    ? rich(L('Cette maison vient de votre fichier. Ses valeurs se lisent et se changent dans sa déclaration ; le climat se change ici.', 'This house comes from your file. Its values are read and changed in its declaration; the climate is changed here.'))
    : rich(L(`${name}, ${about}, à ${cityOf(inputs.zone)}. Chaque ligne entre dans le calcul. **Changez-en une** : le document se recalcule et dit ce que le changement a fait.`,
      `${name}, ${lower(about)}, in ${cityOf(inputs.zone)}. Every line enters the calculation. **Change one**: the document is calculated again and says what the change did.`))
  return row([heading('', L('La maison étudiée', 'The house studied')), h('p', intro), fiche(redraw, files)], [portrait(redraw),
    inputs.example === 'custom' ? null : note(L('Mot simple, valeur réelle', 'Plain word, real value'), L('Chaque choix est suivi de la valeur physique que le calcul utilise. C’est elle qui fait foi.', 'Each choice is followed by the physical value the calculation uses. That value is the one that counts.')),
    note(L('Ce que vous ne pouvez pas changer', 'What you cannot change'), L('Les occupants et leurs horaires sont ceux de la convention, les mêmes pour toutes les maisons. Une facture réelle dépend de ceux qui y vivent.', 'The occupants and their schedule are those of the convention, the same for every house. A real bill depends on the people who live there.'))])
}
