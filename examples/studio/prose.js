// Sentences that state a result. Each one is put together from the computed values of the runs it is about, and
// says only what those values say: which figure moved, by how much, what crossed a line. No cause is asserted.
import { L, n, signed, way, lower } from './i18n.js'
import { indicators, shownKeys, figure, computed } from './indicators.js'
import { climateShort } from './climates.js'
import { tally, periods } from './budget.js'
import { pair } from './parts.js'

const and = list => list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + L(' et ', ' and ') + list.at(-1)

/** The verdict in one sentence: which ceilings, if any, the house is above. */
export function verdict(run, example) {
  const items = shownKeys(run).map(key => figure(run, key)).filter(item => item?.maximum !== undefined)
  const shell = run.inputs.example === 'shell'
  const who = shell ? L('Cette enveloppe', 'This shell') : example ? L('Cette maison d’exemple', 'This example house') : L('Cette maison', 'This house')
  const future = run.inputs.climate === 'csv' ? '' : climateShort()[run.inputs.future]
  const start = future ? L('Avec le ' + future + ', ' + lower(who), 'With the ' + future + ', ' + lower(who)) : who
  const many = shownKeys(run).length
  if (!items.length) return L(`${who} n’a pas de plafond auquel se comparer`, `${who} has no ceiling to compare with`)
  const over = items.filter(item => item.over), names = { bbio: L('besoin du bâti', 'building need'), dh: L('inconfort d’été', 'summer discomfort'), cep: L('énergie primaire', 'primary energy') }
  const today = future ? L(' d’aujourd’hui', ' of today') : ''
  if (!over.length) return items.length < many ? L(`${start} est sous ${items.length > 1 ? 'les plafonds calculés' : 'le seul plafond calculé'}${today}`, `${start} is under the ${items.length > 1 ? 'ceilings computed' : 'only ceiling computed'}${today}`)
    : items.length > 1 ? L(`${start} passe sous ses trois plafonds RE2020${today}`, `${start} comes under its three RE2020 ceilings${today}`)
      : L(`${start} passe sous son plafond RE2020${today}`, `${start} comes under its RE2020 ceiling${today}`)
  if (over.length === items.length && items.length > 1) return L(`${start} dépasse ses ${items.length === 3 ? 'trois' : 'deux'} plafonds RE2020${today}`, `${start} is above its ${items.length === 3 ? 'three' : 'two'} RE2020 ceilings${today}`)
  const list = over.map(item => names[item.key])
  return L(`${start} dépasse ${over.length > 1 ? 'ses plafonds' : 'son plafond'}${today} : ${and(list)}`, `${start} is above its ${over.length > 1 ? 'ceilings' : 'ceiling'}${today}: ${and(list)}`)
}

/** Which figure is nearest its ceiling, or furthest above it. */
export function tightest(run) {
  const items = shownKeys(run).map(key => figure(run, key)).filter(item => item?.maximum)
  if (items.length < 2) return ''
  const worst = items.reduce((a, b) => b.value / b.maximum > a.value / a.maximum ? b : a)
  const name = indicators()[worst.key], share = n(100 * worst.value / worst.maximum, 0)
  return worst.above ? L(`Le plus loin au-dessus : ${name.short}, à ${share} % de son plafond.`, `Furthest above: ${name.short}, at ${share}% of its ceiling.`)
    : L(`Le plus près de son plafond : ${name.short}, à ${share} %.`, `Closest to its ceiling: ${name.short}, at ${share}%.`)
}

const lossNames = () => ({ air: L('pertes par l’air (ventilation, fuites, fenêtres ouvertes)', 'losses by air (ventilation, leaks, open windows)'), walls: L('pertes par les murs', 'losses through the walls'), roof: L('pertes par la toiture ou le plafond', 'losses through the roof or ceiling'),
  floor: L('pertes par le plancher bas', 'losses through the ground floor'), windows: L('pertes par les fenêtres', 'losses through the windows'), bridges: L('pertes par les ponts thermiques', 'losses through the thermal bridges'), sun: L('soleil par les fenêtres', 'sun through the windows') })

const needs = run => computed(run.report.bbio) ? run.report.bbio.detail.annualEnergy : undefined

/** What separates two runs, as a few sentences. */
export function difference(before, after) {
  const out = [], meta = indicators()
  const a = needs(before), b = needs(after)
  if (a && b) {
    const text = key => [n(a[key] / 1000, 0), n(b[key] / 1000, 0)], [h0, h1] = text('heating'), [c0, c1] = text('cooling')
    const heat = L(`le besoin de chauffage passe de **${h0}** à **${h1} kWh** par an`, `the heating need goes from **${h0}** to **${h1} kWh** a year`)
    const cold = L(`le besoin de refroidissement passe de **${c0}** à **${c1} kWh** par an`, `the cooling need goes from **${c0}** to **${c1} kWh** a year`)
    const text1 = h0 === h1 && c0 === c1 ? L('les besoins de chauffage et de refroidissement ne changent pas', 'the heating and cooling needs do not change')
      : h0 === h1 ? cold + L(', celui de chauffage ne change pas', ', the heating need does not change') : c0 === c1 ? heat + L(', celui de refroidissement ne change pas', ', the cooling need does not change')
        : heat + L(`, celui de refroidissement de **${c0}** à **${c1} kWh**`, `, the cooling need from **${c0}** to **${c1} kWh**`)
    out.push(text1[0].toUpperCase() + text1.slice(1) + '.')
  }
  if (before.report.heatBudget && after.report.heatBudget) {
    const months = periods()[0][2], names = lossNames()
    const amounts = run => new Map(tally(run.report.heatBudget, months).map(path => [path.id, path.id === 'sun' ? path.value : -path.value]))
    const was = amounts(before), is = amounts(after)
    const top = Object.keys(names).map(id => [id, is.get(id) - was.get(id)]).filter(item => Math.abs(item[1]) >= 5).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 2)
    if (top.length) out.push(L('Ce qui change le plus dans la chaleur de la saison de chauffe : ', 'What changes most in the heat of the heating season: ') + top.map(([id, delta]) => names[id] + ' **' + signed(delta, 0) + ' kWh**').join(L(' ; ', '; ')) + '.')
  }
  const dh = pair(before, after, 'dh')
  if (dh && computed(before.report.dh)) {
    const x = n(before.report.dh.detail.hoursAtOrAboveComfort, 0), y = n(after.report.dh.detail.hoursAtOrAboveComfort, 0)
    if (x !== y) out.push(L(`L’été, les heures à la limite de confort ou au-dessus passent de **${x}** à **${y}**.`, `In summer, the hours at or above the comfort limit go from **${x}** to **${y}**.`))
  }
  if (computed(before.report.finalEnergy) && computed(after.report.finalEnergy)) {
    const x = n(before.report.finalEnergy.value, 0), y = n(after.report.finalEnergy.value, 0)
    if (x !== y) out.push(L(`L’énergie achetée passe de **${x}** à **${y} kWh** par an.`, `The energy bought goes from **${x}** to **${y} kWh** a year.`))
  }
  for (const key of shownKeys(after)) {
    const both = pair(before, after, key)
    if (!both) continue
    const { short, digits } = meta[key], { before: x, after: y } = both
    if (x.maximum !== undefined && y.maximum !== undefined) {
      if (way(y.maximum - x.maximum, digits) !== 'same') out.push(L(`Le plafond change aussi pour le ${short} : ${n(x.maximum, digits)} → ${n(y.maximum, digits)}.`, `The ceiling changes too for ${short}: ${n(x.maximum, digits)} → ${n(y.maximum, digits)}.`))
      if (x.above !== y.above) out.push(y.above ? L(`**Le ${short} passe au-dessus de son plafond.**`, `**${short} goes above its ceiling.**`) : L(`**Le ${short} passe sous son plafond.**`, `**${short} comes under its ceiling.**`))
    }
  }
  return out
}
