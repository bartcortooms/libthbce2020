// The guided experiments: one question, one change, a prediction, then the whole year calculated twice.
// An explanation is written from the two runs. When they do not show what it says, `why` states the figures and no cause.
import { L, n } from './i18n.js'
import { defaults } from './model.js'
import { figuresOf, names, digits, visible } from './figures.js'
import { tally } from './budget.js'
import { annual } from './energy.js'

// A plain electric house, without shutters and with ordinary insulation, so that a change has room to show its effect.
const plain = Object.freeze({ ...defaults, system: 'electric', wall: 0.23, roof: 0.16, glass: 1.35, bay: 6, protectedU: 1.12, side: 40 })

const winter = [0, 1, 2, 3, 9, 10, 11]
const needs = run => run.report.bbio.detail.components
const lost = (run, id, months = winter) => Math.abs(tally(run.report.heatBudget, months).find(path => path.id === id).value)
const value = (run, key) => run.report[key].value
/** Largest value of a yearly curve. */
const peak = series => series.reduce((most, x) => Math.max(most, x), -Infinity)
const share = (a, b) => n(100 * Math.abs(b - a) / a, 0) + (L(' %', '%'))
const from = (a, b, d = 0) => L(`de ${n(a, d)} à ${n(b, d)}`, `from ${n(a, d)} to ${n(b, d)}`)

/** What every figure did, with no cause given. */
export function moved(a, b) {
  const before = figuresOf(a.report).values, after = figuresOf(b.report).values, meta = names()
  const parts = ['bbio', 'dh', 'cep', 'cepNr'].filter(key => before[key] !== undefined && after[key] !== undefined).map(key => visible(key, after[key] - before[key])
    ? L(`le ${meta[key].short} passe ${from(before[key], after[key], digits[key])}`, `${meta[key].short} goes ${from(before[key], after[key], digits[key])}`)
    : L(`le ${meta[key].short} reste à ${n(after[key], digits[key])}`, `${meta[key].short} stays at ${n(after[key], digits[key])}`))
  const text = parts.join(', ')
  return text[0].toUpperCase() + text.slice(1) + '.'
}
const same = (a, b, key) => !visible(key, value(b, key) - value(a, key))

export const experiments = () => [
  { id: 'glazing', fig: 'bbio', metric: 'bbio', base: { ...defaults }, change: { bay: 16 },
    title: L('Une baie au sud deux fois plus grande', 'A south window twice as large'),
    ask: L('La grande baie passe de 8,5 à 16 m². L’hiver, elle fait entrer du soleil gratuit. Que devient le besoin de la maison ?', 'The large window goes from 8.5 to 16 m². In winter it lets in free sun. What happens to the need of the house?'),
    holds: (a, b) => needs(b).heatingNeeds < needs(a).heatingNeeds && needs(b).coolingNeeds > needs(a).coolingNeeds,
    why: (a, b) => L(`Le soleil d’hiver remplace bien du chauffage : ${n(needs(b).heatingNeeds, 1)} kWh/m² au lieu de ${n(needs(a).heatingNeeds, 1)}. Mais la même vitre chauffe la maison l’été : le froid nécessaire passe ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}. Les deux comptent double dans le Bbio.`,
      `Winter sun does replace some heating: ${n(needs(b).heatingNeeds, 1)} kWh/m² instead of ${n(needs(a).heatingNeeds, 1)}. But the same glass heats the house in summer: the cooling needed goes ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}. Both count double in Bbio.`),
    look: [L('Voir l’hiver et l’été sur l’année', 'See winter and summer over the year'), { fig: 'bbio', near: 0, delta: true }] },

  { id: 'wall', fig: 'bbio', metric: 'bbio', base: { ...plain }, change: { wall: 0.15 },
    title: L('Isoler les murs : combien d’économie ?', 'Insulating the walls: how much saving?'),
    ask: L('Les murs passent de U = 0,23 à 0,15 W/(m²·K) : un tiers de chaleur en moins à travers eux. Que devient le Bbio ?', 'The walls go from U = 0.23 to 0.15 W/(m²·K): a third less heat through them. What happens to Bbio?'),
    holds: (a, b) => { const w = 1 - lost(b, 'walls') / lost(a, 'walls'), h = 1 - needs(b).heatingNeeds / needs(a).heatingNeeds; return w > h && h > 0 },
    why: (a, b) => L(`En saison de chauffe, les murs perdent ${share(lost(a, 'walls'), lost(b, 'walls'))} de chaleur en moins, mais le chauffage nécessaire ne baisse que de ${share(needs(a).heatingNeeds, needs(b).heatingNeeds)}. Les murs ne sont qu’une des pertes : l’air, les fenêtres, le toit et le sol n’ont pas changé.`,
      `In the heating season the walls lose ${share(lost(a, 'walls'), lost(b, 'walls'))} less heat, yet the heating needed falls by only ${share(needs(a).heatingNeeds, needs(b).heatingNeeds)}. Walls are only one of the losses: air, windows, roof and floor have not changed.`),
    look: [L('Voir les pertes de l’hiver', 'See the winter losses'), { fig: 'bbio', near: 0, period: 'winter' }] },

  { id: 'airtight', fig: 'bbio', metric: 'bbio', base: { ...plain, q4: 1.2 }, change: { q4: 0.3 },
    title: L('Une enveloppe qui fuit', 'A leaky envelope'),
    ask: L('Les fuites d’air sont divisées par quatre : de 1,2 à 0,3 m³/(h·m²). Que devient le Bbio ?', 'Air leaks are divided by four: from 1.2 to 0.3 m³/(h·m²). What happens to Bbio?'),
    holds: (a, b) => lost(b, 'air') < lost(a, 'air') && needs(b).heatingNeeds < needs(a).heatingNeeds,
    why: (a, b) => L(`L’air froid qui entre par les fuites doit être chauffé. Les pertes par l’air passent ${from(lost(a, 'air'), lost(b, 'air'))} kWh en saison de chauffe, et le chauffage nécessaire ${from(needs(a).heatingNeeds, needs(b).heatingNeeds, 1)} kWh/m². Le froid nécessaire l’été passe ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}.`,
      `Cold air coming in through leaks has to be heated. Losses with the air go ${from(lost(a, 'air'), lost(b, 'air'))} kWh in the heating season, and the heating needed ${from(needs(a).heatingNeeds, needs(b).heatingNeeds, 1)} kWh/m². The cooling needed in summer goes ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}.`),
    look: [L('Voir les pertes de l’hiver', 'See the winter losses'), { fig: 'bbio', near: 0, period: 'winter' }] },

  { id: 'orientation', fig: 'bbio', metric: 'bbio', base: { ...plain, example: 'drawing' }, change: { turn: 90 },
    title: L('Tourner le plan en L', 'Turning the L-shaped house'),
    ask: L('La maison tourne d’un quart de tour. Mêmes murs, mêmes fenêtres : la baie du séjour ne regarde plus le sud. Que devient le Bbio ?', 'The house makes a quarter turn. Same walls, same windows: the living-room window no longer faces south. What happens to Bbio?'),
    holds: (a, b) => lost(b, 'sun') < lost(a, 'sun') && needs(b).heatingNeeds > needs(a).heatingNeeds,
    why: (a, b) => L(`En saison de chauffe, les fenêtres reçoivent moins de soleil : ${n(lost(b, 'sun'), 0)} kWh au lieu de ${n(lost(a, 'sun'), 0)}. Le chauffage nécessaire passe ${from(needs(a).heatingNeeds, needs(b).heatingNeeds, 1)} kWh/m², le froid nécessaire ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}.`,
      `In the heating season the windows get less sun: ${n(lost(b, 'sun'), 0)} kWh instead of ${n(lost(a, 'sun'), 0)}. The heating needed goes ${from(needs(a).heatingNeeds, needs(b).heatingNeeds, 1)} kWh/m², the cooling needed ${from(needs(a).coolingNeeds, needs(b).coolingNeeds, 1)}.`),
    look: [L('Voir le soleil de l’hiver', 'See the winter sun'), { fig: 'bbio', near: 0, period: 'winter' }] },

  { id: 'recovery', fig: 'bbio', metric: 'bbio', base: { ...plain }, change: { system: 'double-flow' },
    title: L('Récupérer la chaleur de l’air extrait', 'Recovering heat from the extracted air'),
    ask: L('Une ventilation double flux réchauffe l’air neuf avec l’air qui sort. Que devient le Bbio ?', 'Heat-recovery ventilation warms the fresh air with the air going out. What happens to Bbio?'),
    holds: (a, b) => same(a, b, 'bbio') && annual(b).used.heating < annual(a).used.heating,
    why: (a, b) => L(`Le Bbio ne bouge pas : il juge le bâti avec une ventilation conventionnelle, la même pour toutes les maisons. Le double flux apparaît dans l’énergie achetée : le chauffage passe ${from(annual(a).used.heating / 1000, annual(b).used.heating / 1000)} kWh, les ventilateurs ${from(annual(a).used.fans / 1000, annual(b).used.fans / 1000)}. Le Cep passe ${from(value(a, 'cep'), value(b, 'cep'), 1)}.`,
      `Bbio does not move: it judges the fabric with conventional ventilation, the same for every house. Heat recovery shows in the energy bought: heating goes ${from(annual(a).used.heating / 1000, annual(b).used.heating / 1000)} kWh, the fans ${from(annual(a).used.fans / 1000, annual(b).used.fans / 1000)}. Cep goes ${from(value(a, 'cep'), value(b, 'cep'), 1)}.`),
    look: [L('Voir où le gain apparaît', 'See where the gain shows'), { fig: 'cep', near: 0 }] },

  { id: 'inertia', fig: 'dh', metric: 'dh', base: { ...defaults }, change: { inertia: 5 },
    title: L('La même maison, en lourd', 'The same house, built heavy'),
    ask: L('Dalle, murs et refends en béton : la construction passe de moyenne à très lourde. Même canicule, mêmes fenêtres. Que devient l’inconfort ?', 'Concrete slab, walls and partitions: the construction goes from medium to very heavy. Same heatwave, same windows. What happens to discomfort?'),
    holds: (a, b) => peak(b.curves.summer.felt) < peak(a.curves.summer.felt) && value(b, 'dh') < value(a, 'dh') && value(b, 'dh') > 0,
    why: (a, b) => L(`La masse absorbe une partie de la chaleur de l’après-midi et la rend quand la maison se rafraîchit. La température ressentie la plus haute passe ${from(peak(a.curves.summer.felt), peak(b.curves.summer.felt), 1)} °C. L’inconfort baisse, il ne disparaît pas : une canicule longue finit par réchauffer aussi le béton.`,
      `The mass absorbs part of the afternoon heat and gives it back when the house cools down. The highest felt temperature goes ${from(peak(a.curves.summer.felt), peak(b.curves.summer.felt), 1)} °C. Discomfort falls, it does not vanish: a long heatwave ends up warming the concrete too.`),
    look: [L('Comparer les trois jours les plus chauds', 'Compare the three hottest days'), { fig: 'dh', near: 1, jump: 'first' }] },

  { id: 'opening', fig: 'dh', metric: 'dh', base: { ...plain, open: 0, side: 0 }, change: { open: 40, side: 40 },
    title: L('Des fenêtres fixes, puis ouvrables', 'Fixed windows, then openable ones'),
    ask: L('Toutes les fenêtres étaient fixes. Elles deviennent coulissantes : 40 % de leur surface peut s’ouvrir. Que devient l’inconfort ?', 'Every window was fixed. They become sliding ones: 40% of their area can open. What happens to discomfort?'),
    holds: (a, b) => value(b, 'dh') < value(a, 'dh') && peak(b.curves.summer.opening) > peak(a.curves.summer.opening),
    why: (a, b) => L(`Sans fenêtre à ouvrir, la chaleur entrée dans la journée ne repart presque pas. Avec des fenêtres ouvrables, l’air frais la chasse dès qu’il fait plus frais dehors. Le DH passe ${from(value(a, 'dh'), value(b, 'dh'))} °C·h, et la température ressentie la plus haute ${from(peak(a.curves.summer.felt), peak(b.curves.summer.felt), 1)} °C.`,
      `With no window to open, the heat that came in during the day hardly leaves. With openable windows, cool air drives it out as soon as it is cooler outside. DH goes ${from(value(a, 'dh'), value(b, 'dh'))} °C·h, and the highest felt temperature ${from(peak(a.curves.summer.felt), peak(b.curves.summer.felt), 1)} °C.`),
    look: [L('Voir quand les fenêtres s’ouvrent', 'See when the windows open'), { fig: 'dh', near: 1, jump: 'first' }] },

  { id: 'active', fig: 'dh', metric: 'dh', base: { ...plain }, change: { system: 'air-air' },
    title: L('Du DH malgré une climatisation ?', 'DH in spite of air conditioning?'),
    ask: L('Un climatiseur réversible remplace les panneaux électriques, et un chauffe-eau thermodynamique le ballon. Que devient le DH ?', 'A reversible air conditioner replaces the electric panels, and a heat pump water heater the tank. What happens to DH?'),
    holds: (a, b) => value(b, 'dh') > 0.9 * value(a, 'dh') && annual(b).used.cooling > 0 && annual(a).used.cooling === 0,
    why: (a, b) => L(`Le DH se calcule climatiseur éteint, pour juger la maison elle-même : ${n(value(b, 'dh'), 0)} °C·h après, ${n(value(a, 'dh'), 0)} avant. Le petit écart vient des pertes du ballon, qui a changé. Le froid du climatiseur, lui, est payé dans le Cep : ${n(annual(b).used.cooling / 1000, 0)} kWh achetés par an.`,
      `DH is calculated with the air conditioner off, to judge the house itself: ${n(value(b, 'dh'), 0)} °C·h after, ${n(value(a, 'dh'), 0)} before. The small difference comes from the losses of the tank, which changed. The cooling of the unit is paid for in Cep: ${n(annual(b).used.cooling / 1000, 0)} kWh bought a year.`),
    look: [L('Voir le froid acheté', 'See the cooling bought'), { fig: 'cep', near: 0 }] },

  { id: 'pump', fig: 'cep', metric: 'cep', base: { ...defaults }, change: { system: 'shutters' },
    title: L('Sans pompe à chaleur', 'Without the heat pump'),
    ask: L('Des panneaux et un ballon électriques remplacent la pompe à chaleur, avec une ventilation à débit fixe. Murs, fenêtres et volets ne changent pas. Que devient l’énergie primaire ?', 'Electric panels and an electric tank replace the heat pump, with fixed-rate ventilation. Walls, windows and shutters stay the same. What happens to primary energy?'),
    holds: (a, b) => same(a, b, 'bbio') && annual(a).air > 0 && annual(b).air < 1 && value(b, 'finalEnergy') > value(a, 'finalEnergy'),
    why: (a, b) => L(`Le bâti n’a pas changé : le Bbio reste à ${n(value(b, 'bbio'), 1)}. Mais plus rien n’est pris à l’air : chaque kWh de chaleur doit être acheté. Les achats passent ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh par an.`,
      `The fabric has not changed: Bbio stays at ${n(value(b, 'bbio'), 1)}. But nothing is taken from the air any more: every kWh of heat has to be bought. Purchases go ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh a year.`),
    look: [L('Comparer trois jours d’hiver', 'Compare three winter days'), { fig: 'cep', near: 1, jump: 'first' }] },

  { id: 'shutters', fig: 'cep', metric: 'cep', base: { ...plain }, change: { system: 'shutters' },
    title: L('Des volets : mieux l’été, pas gratuit l’hiver', 'Shutters: better in summer, not free in winter'),
    ask: L('Une maison électrique sans volets en reçoit sur toutes ses fenêtres. L’été sera meilleur. Que devient l’énergie primaire ?', 'An electric house without shutters gets them on every window. Summer will be better. What happens to primary energy?'),
    holds: (a, b) => value(b, 'dh') < value(a, 'dh') && lost(b, 'sun') < lost(a, 'sun') && annual(b).used.heating > annual(a).used.heating && value(b, 'cep') > value(a, 'cep'),
    why: (a, b) => L(`Les volets coupent le soleil d’été : le DH passe ${from(value(a, 'dh'), value(b, 'dh'))} °C·h. Ils coupent aussi celui de l’hiver, ${n(lost(b, 'sun'), 0)} kWh au lieu de ${n(lost(a, 'sun'), 0)} en saison de chauffe. Il faut donc chauffer plus : ${n(annual(b).used.heating / 1000, 0)} kWh achetés au lieu de ${n(annual(a).used.heating / 1000, 0)}.`,
      `Shutters cut the summer sun: DH goes ${from(value(a, 'dh'), value(b, 'dh'))} °C·h. They cut the winter sun too, ${n(lost(b, 'sun'), 0)} kWh instead of ${n(lost(a, 'sun'), 0)} in the heating season. More heating is needed: ${n(annual(b).used.heating / 1000, 0)} kWh bought instead of ${n(annual(a).used.heating / 1000, 0)}.`),
    look: [L('Voir le soleil perdu l’hiver', 'See the sun lost in winter'), { fig: 'bbio', near: 0, period: 'winter' }] },

  { id: 'pv', fig: 'cep', metric: 'cep', base: { ...plain }, change: { system: 'electric-pv' },
    title: L('Le soleil de midi ne paie pas la nuit', 'Midday sun does not pay for the night'),
    ask: L('3,2 kWc de panneaux photovoltaïques sont posés sur la maison électrique. Que devient l’énergie primaire ?', '3.2 kWp of photovoltaic panels are fitted to the electric house. What happens to primary energy?'),
    holds: (a, b) => { const { pv } = annual(b); return pv && pv.exported > 0 && pv.counted < pv.produced && value(b, 'cep') < value(a, 'cep') },
    why: (a, b) => { const { pv } = annual(b), k = wh => n(wh / 1000, 0); return L(`Les panneaux produisent ${k(pv.produced)} kWh par an, mais seuls ${k(pv.counted)} servent au moment même aux usages comptés dans le Cep. ${k(pv.others)} vont aux autres appareils et ${k(pv.exported)} partent au réseau : un surplus de midi n’efface pas un achat du soir.`,
      `The panels produce ${k(pv.produced)} kWh a year, but only ${k(pv.counted)} serve the uses counted in Cep at that very moment. ${k(pv.others)} go to other appliances and ${k(pv.exported)} to the grid: a midday surplus does not cancel an evening purchase.`) },
    look: [L('Voir un jour d’été', 'See a summer day'), { fig: 'cep', near: 1, jump: 'last' }] },

  { id: 'wood', fig: 'cep', metric: 'cepNr', base: { ...plain }, change: { system: 'pellet' },
    title: L('Le bois : Cep et Cep,nr se séparent', 'Wood: Cep and Cep,nr part ways'),
    ask: L('Un poêle à granulés prend le relais des panneaux électriques. Que devient le Cep,nr, qui ne compte que l’énergie non renouvelable ?', 'A pellet stove takes over from the electric panels. What happens to Cep,nr, which only counts non-renewable energy?'),
    holds: (a, b) => value(b, 'cepNr') < value(b, 'cep') && value(b, 'finalEnergy') > value(a, 'finalEnergy') && value(b, 'cepNr') < value(a, 'cepNr'),
    why: (a, b) => L(`Un kWh de bois compte pour 1 dans le Cep et pour 0 dans le Cep,nr, un kWh d’électricité pour 2,3 dans les deux. Les deux chiffres se séparent : ${n(value(b, 'cep'), 1)} et ${n(value(b, 'cepNr'), 1)}. L’énergie achetée augmente pourtant, ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh.`,
      `A kWh of wood counts as 1 in Cep and 0 in Cep,nr, a kWh of electricity as 2.3 in both. The two figures part ways: ${n(value(b, 'cep'), 1)} and ${n(value(b, 'cepNr'), 1)}. Yet the energy bought rises, ${from(value(a, 'finalEnergy'), value(b, 'finalEnergy'))} kWh.`),
    look: [L('Voir ce que le poêle brûle', 'See what the stove burns'), { fig: 'cep', near: 0 }] },

  { id: 'meter', fig: 'cep', metric: 'finalEnergy', base: { ...plain, system: 'floor-cet' }, change: { system: 'floor-pv' },
    title: L('Qu’est-ce qui passe par le compteur ?', 'What crosses the meter?'),
    ask: L('Une maison à plancher chauffant et chauffe-eau thermodynamique reçoit 3,2 kWc de panneaux photovoltaïques. Que deviennent ses achats de l’année ?', 'A house with a heated floor and a heat pump water heater gets 3.2 kWp of photovoltaic panels. What happens to its purchases over the year?'),
    holds: (a, b) => { const { pv } = annual(b); return pv && value(b, 'finalEnergy') < value(a, 'finalEnergy') && pv.produced > value(a, 'finalEnergy') * 500 },
    why: (a, b) => { const { pv } = annual(b), k = wh => n(wh / 1000, 0); return L(`Les panneaux produisent ${k(pv.produced)} kWh, mais les achats ne baissent que de ${n(value(a, 'finalEnergy') - value(b, 'finalEnergy'), 0)}. Le compteur ne voit que ce qui manque heure par heure : ${k(pv.exported)} kWh partent au réseau quand la maison n’en a pas besoin. Une facture dépend aussi des appareils, du tarif et de l’abonnement.`,
      `The panels produce ${k(pv.produced)} kWh, but purchases only fall by ${n(value(a, 'finalEnergy') - value(b, 'finalEnergy'), 0)}. The meter only sees what is missing hour by hour: ${k(pv.exported)} kWh go to the grid when the house does not need them. A bill also depends on appliances, tariff and standing charge.`) },
    look: [L('Voir un jour d’été', 'See a summer day'), { fig: 'cep', near: 1, jump: 'last' }] }
]

/** Which house an experiment runs on, in words. */
export const houseOf = ({ id, base }) => {
  if (Object.keys(defaults).every(key => base[key] === defaults[key])) return L('la maison d’exemple', 'the example house')
  return ({ orientation: L('un plan en L tout électrique, sans volets', 'an all-electric L-shaped house without shutters'), airtight: L('une maison tout électrique, sans volets et peu étanche', 'an all-electric house, leaky and without shutters'),
    opening: L('une maison tout électrique, sans volets, aux fenêtres fixes', 'an all-electric house without shutters, with fixed windows'), meter: L('une maison à plancher chauffant, sans volets', 'a house with a heated floor and no shutters') })[id] ?? L('une maison tout électrique, sans volets', 'an all-electric house without shutters')
}
export const explain = (test, a, b) => test.holds(a, b) ? test.why(a, b) : moved(a, b)
/** Every house the experiments need, for the runs made when the page is built. */
export const houses = () => experiments().flatMap(({ base, change }) => [base, { ...base, ...change }])
