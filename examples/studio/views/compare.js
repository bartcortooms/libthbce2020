import { compare } from '../../../dist/index.js'
import { h, fill } from '../dom.js'
import { L, n, signed, months, monthStart, stamp } from '../i18n.js'
import { houses, systems } from '../model.js'
import { state, pin, setReference, selectHour, setView } from '../store.js'

// A run includes its original declaration, report and hourly curves. Keep a small, in-memory
// collection, independent of the current form edits. Only the current run has worker observations.
const saved = new Map()
const limit = 6
let seriesKey = 'heating'

function identity(run) {
  const { example, system } = run.inputs
  const label = houses().find(([key]) => key === example)?.[1]
  const detail = example === 'custom' ? run.house.id : run.shell ? '' : systems()[system][0]
  return [saved.get(run), '#' + run.number, label, detail].filter(Boolean).join(' · ')
}

function collection(root, current, ref) {
  const name = h('input#compareName', { type:'text', maxLength:48, required:true, value:saved.get(current) ?? '',
    placeholder:L('Ex. Mur isolé', 'e.g. Insulated wall'), oninput:event => event.target.setCustomValidity('') })
  const full = saved.size >= limit && !saved.has(current)
  const form = h('form.cmpTools', { onsubmit:event => {
    event.preventDefault()
    const text = name.value.trim()
    if (!text || [...saved].some(([run,label]) => run !== current && label === text)) {
      name.setCustomValidity(L('Choisissez un nom distinct.', 'Enter a distinct name.'))
      name.reportValidity()
      return
    }
    if (full) return
    saved.set(current,text)
    if (!ref) pin()
    else render(root)
  } }, h('label', L('Nom du calcul actuel', 'Current run name'),name),
  h('button#compareSave.primary',{type:'submit',disabled:full},saved.has(current) ? L('Renommer','Rename')
    : ref ? L('Mémoriser','Save run') : L('Mémoriser et épingler','Save and pin')))
  const choices = [...saved.keys()]
  if (ref && !saved.has(ref)) choices.push(ref)
  const picker = h('select#compareReference', { onchange:event => setReference(choices[event.target.selectedIndex]) },
    choices.map(run => h('option',{ selected:run===ref, value:String(run.number) },identity(run))))
  if (!ref) picker.selectedIndex = -1
  const forget = () => {
    saved.delete(ref)
    render(root)
  }
  return h('section.plate',
    h('h2',L('Calcul actuel','Current run') + ' · ' + identity(current)),
    !ref && h('button.ghost',{type:'button',onclick:pin},L('Épingler comme référence','Pin as reference')),
    form,
    choices.length ? h('div.cmpTools',
      h('label', L('Référence de comparaison','Comparison reference'),picker),
      saved.has(ref) && h('button.ghost',{type:'button',onclick:forget},L('Oublier le nom','Forget name'))) : null,
    h('p.hint',L('Jusqu’à six calculs dans cet onglet. Le rechargement efface la liste. Changer de référence conserve les réglages actuels.',
      'Keep up to six runs in this tab. Reloading clears the list. Switching references keeps the current settings.')),
    full && h('p.note',L('Liste pleine. Sélectionnez une référence et oubliez son nom pour libérer une place.',
      'List full. Choose a reference and forget its name to make space.')))
}

// Compare the effective declarations rather than hidden controls. Retain the exact source
// paths, including arrays and metadata, for studies supplied as custom JSON.
function differences(a,b) {
  const rows = []
  function visit(x,y,path) {
    if (x === y) return
    const object = value => value !== null && typeof value === 'object'
    if (object(x) && object(y) && Array.isArray(x) === Array.isArray(y)) {
      for (const key of new Set([...Object.keys(x),...Object.keys(y)])) {
        const next = Array.isArray(x) ? path + '[' + key + ']' : path ? path + '.' + key : key
        visit(Object.hasOwn(x,key) ? x[key] : undefined,Object.hasOwn(y,key) ? y[key] : undefined,next)
      }
    } else rows.push([path,x,y])
  }
  visit(a,b,'')
  return rows
}

function table(title, headings, rows, css = '') {
  return h('table.cmpTable' + css, h('caption',title),
    h('thead',h('tr',headings.map(label => h('th',{scope:'col'},label)))),
    h('tbody',rows.map(([key,...values]) => h('tr',h('th',{scope:'row'},key),values.map(value => h('td',value))))))
}

function inputs(before,after) {
  const rows = differences(before.house,after.house)
  const labels = {
    'envelope.wall.uValue':L('Mur','Wall') + ' U · W/(m²·K)',
    'envelope.roof.uValue':L('Toiture','Roof') + ' U · W/(m²·K)',
    'envelope.windowTypes.clear.uValue':L('Baie','Window') + ' U · W/(m²·K)',
    'geometry.widthM':L('Largeur · m','Width · m'), 'geometry.depthM':L('Profondeur · m','Depth · m'),
    'inertia.daily.inertiaClass':L('Classe d’inertie','Inertia class'),
    'envelope.windowTypes.clear.aouvMaxFraction':L('Fraction ouvrable', 'Openable share'),
    'envelope.windowTypes.clear.uValueWithPM':L('Fenêtre avec volet', 'Shuttered window') + ' U · W/(m²·K)',
    'q4PaSurf':'Q4Pa-surf · m³/(h·m²)'
  }
  for (const [index, bay] of (before.house.envelope?.windows ?? []).entries()) {
    if (bay.facade !== after.house.envelope?.windows?.[index]?.facade) continue
    const direction = { SOUTH:'sud', WEST:'ouest', NORTH:'nord', EAST:'est' }[bay.facade]
    if (direction) labels['envelope.windows[' + index + '].areaM2'] =
      L('Baie ' + direction, bay.facade.toLowerCase() + ' window') + ' · m²'
  }
  const quick = rows.filter(([key,a,b]) => Object.hasOwn(labels,key) && Number.isFinite(a) && Number.isFinite(b)).map(([key,a,b]) =>
    h('p', h('b',labels[key]),' · ',n(a,4),' → ',n(b,4)))
  const format = value => value === undefined ? '—' : JSON.stringify(value)
  const detail = h('details.cmpInputs', h('summary',rows.length === 1 ? L('1 champ modifié', '1 changed field') : n(rows.length,0) + L(' champs modifiés',' changed fields')))
  detail.ontoggle = () => {
    if (!detail.open || detail.childElementCount > 1) return
    detail.append(table(L('Valeurs JSON, sources comprises. Le tiret signale une absence.', 'JSON values, including sources. A dash means absent.'),
      [L('Champ','Field'),L('Référence','Reference'),L('Actuel','Current')],
      rows.map(([path,a,b]) => [path,format(a),format(b)])))
  }
  return h('section.plate.wide', h('h2',L('Ce qui change','What changed')),
    h('p.note',identity(before),' → ',identity(after)), quick,
    rows.length ? detail : h('p.note',L('Déclarations identiques.','Identical declarations.')))
}

function warning(note) {
  if (note.includes('was not computed')) return L('Calcul absent dans au moins une variante', 'Unavailable in at least one run') + ' · ' + note.split(' ')[0]
  if (note.startsWith('Sites')) return L('Les sites diffèrent. Vérifiez le climat, l’altitude et l’heure locale.',note)
  if (note.startsWith('Reference surfaces')) return L('Les surfaces de référence diffèrent. Comparez les kWh et les kWh/m².',note)
  if (note.startsWith('DH profiles')) return L('Les profils de confort diffèrent. Le Cep peut aussi changer.',note)
  if (note.startsWith('Primary energy')) return L('Les éditions de calcul de l’énergie primaire diffèrent.',note)
  if (note.startsWith('Library')) return L('Les versions de la bibliothèque diffèrent.',note)
  if (note.includes('CSV identity')) return L('Identité du fichier météo non vérifiée', 'Weather file identity unverified') + ' · ' + note.split(' ')[0]
  if (note.includes('CSV contents')) return L('Les contenus météo diffèrent', 'Weather contents differ') + ' · ' + note.split(' ')[0]
  if (note.startsWith('Weather provenance')) return L('Les sources météo diffèrent. Les écarts peuvent inclure un effet climatique.',note)
  return note
}

function effects(before, after, diff) {
  const change = diff.changes
  if (!change.bbio) return null
  const lines = [
    ['heating', L('Chauffage', 'Heating')],
    ['cooling', L('Froid', 'Cooling')],
    ['lighting', L('Éclairage', 'Lighting')]
  ].map(([key, label]) => {
    const delta = after.bbio.detail.weightedComponents[key] - before.bbio.detail.weightedComponents[key]
    return [label, delta]
  })
  const purchases = change.finalEnergy?.delta
  const discomfort = change.dh?.delta
  const headline = []
  if (Number.isFinite(purchases)) headline.push(L('Achats ', 'Purchases ') + signed(purchases, 1) + ' kWh')
  if (Number.isFinite(discomfort)) headline.push(L('Inconfort ', 'Discomfort ') + signed(discomfort, 1) + ' °C·h')
  const opposite = discomfort * purchases < 0 && Math.abs(discomfort) >= 0.05 && Math.abs(purchases) >= 0.05
  return h('section.plate.wide',
    h('h2', headline.length ? headline.join(' · ') : L('Variation du Bbio', 'Bbio change')),
    opposite ? h('p.note', L('Les achats et l’inconfort évoluent en sens opposés. Les achats portent sur les équipements installés. Les DH mesurent la surchauffe sans refroidissement actif.',
      'Purchases and discomfort move in opposite directions. Purchases reflect installed equipment. DH measures overheating with active cooling switched off.')) : null,
    h('p.note', L('Contribution au changement de Bbio, en points pondérés', 'Contribution to the Bbio change in weighted points')),
    h('div.cmpTerms', [...lines, ['Δ Bbio', change.bbio.delta]].map(([label, value]) =>
      h('div', label, h('strong', signed(value, 2))))))
}

function annual(before,after,diff) {
  const labels = {
    bbio:['Bbio','points'], dh:['DH','°C·h'], finalEnergy:[L('Achats','Imports'),L('kWh/an','kWh/year')],
    cep:['Cep',L('kWhep/m²/an','kWhep/m²/year')],cepNr:['Cep,nr',L('kWhep/m²/an','kWhep/m²/year')]
  }
  const rows = []
  for (const [key,[label,unit]] of Object.entries(labels)) {
    const a = before[key], b = after[key], d = diff.changes[key]
    if (!a && !b) continue
    const show = item => item?.status === 'computed' ? n(item.value,2) : '—'
    rows.push([h('span',label,h('small',unit)),show(a),show(b),
      d ? h('b',signed(d.delta,2),d.percent !== null && h('small',signed(d.percent)+' %')) : '—'])
  }
  return h('section.plate.wide',
    table(L('Résultats annuels','Annual results'),[L('Indicateur','Measure'),L('Référence','Reference'),L('Actuel','Current'),'Δ'],rows),
    h('p.note',L('Δ = actuel − référence. Les écarts sont calculés avant arrondi.', 'Δ = current − reference. Differences use unrounded results.')),
    diff.notes.map(note => h('p.cmpWarn',warning(note))))
}

function physical(before,after) {
  const a = before.heatBudget?.annual, b = after.heatBudget?.annual
  if (!a || !b) return null
  const change = key => b[key] - a[key]
  const net = change('heatingKWh') - change('coolingKWh')
  return h('section.plate.wide',
    h('h2',L('D’où vient l’écart de besoin net ?','What explains the change in net need?')),
    h('p.note',L('En Th-B, le besoin net est le chauffage moins le refroidissement. Les pertes et le stockage augmentent le besoin net. Les apports le réduisent.',
      'In Th-B, net need is heating minus cooling. Losses and heat stored raise net need. Gains reduce it.')),
    h('div.cmpTerms',[
      [L('Δ Pertes','Δ Losses'),change('lossesKWh')],
      [L('Δ Stockage','Δ Storage'),change('storageKWh')],
      [L('−Δ Apports','−Δ Gains'),-change('gainsKWh')],
      [L('≈ Δ Besoin net','≈ Δ Net need'),net]
    ].map(([label,value]) => h('div',label,h('strong',signed(value,2)+' kWh')))),
    h('p.note',L('Ce bilan porte sur les flux thermiques. Le Bbio pondère séparément chauffage, refroidissement et éclairage.',
      'This balance accounts for heat flows. Bbio weights heating, cooling and lighting separately.')),
    h('button.link',{type:'button',onclick:()=>setView('balance')},L('Décomposer les flux','Break down the flows')))
}

function monthly(before,after,diff) {
  const available = [
    ['heating',L('Chauffage','Heating'),'bbio',m=>m.bbio?.heatingKWh],
    ['cooling',L('Refroidissement','Cooling'),'bbio',m=>m.bbio?.coolingKWh],
    ['lighting',L('Éclairage','Lighting'),'bbio',m=>m.bbio?.lightingKWh],
    ['excess',L('Inconfort','Discomfort'),'comfort',m=>m.dh],
    ['imports',L('Énergie achetée','Energy imports'),'energy',m=>m.finalEnergy?.importedKWh]
  ].filter(([, , ,read]) => diff.months.every(m => Number.isFinite(read(m))))
  if (!available.length) return null
  if (!available.some(([key])=>key===seriesKey)) seriesKey = available[0][0]
  const chart = h('div')
  const select = h('select#compareSeries',{'aria-label':L('Grandeur mensuelle','Monthly quantity'),
    onchange:()=>{ seriesKey = select.value; draw() }},
    available.map(([key,label]) => h('option',{value:key,selected:key===seriesKey},label)))
  function draw() {
    const [key,label,mode,read] = available.find(([k])=>k===seriesKey)
    const unit = mode==='comfort' ? '°C·h' : 'kWh'
    const deltas = diff.months.map(read)
    const largest = Math.max(...deltas.map(Math.abs))
    const peak = deltas.findIndex(value => Math.abs(value)===largest)
    const source = before.curves[mode]?.[key], target = after.curves[mode]?.[key]
    function hourLink(month) {
      if (!source || !target) return months()[month]
      let best = monthStart(month)
      const change = hour => Math.abs(target[hour]-source[hour])
      for (let h=best+1;h<monthStart(month+1);h++) if (change(h)>change(best)) best=h
      if (change(best)===0) return months()[month]
      const text = L('Examiner le plus grand écart horaire','Inspect largest hourly difference')+' · '+stamp(best)
      return h('button.link',{ type:'button', title:text,'aria-label':text,onclick:()=>{
        selectHour(best)
        setView(mode==='bbio'?'hour':mode==='comfort'?'summer':'energy')
      }},months()[month])
    }
    const rows = deltas.map((d,i)=>[hourLink(i),n(read(before.report.months[i]),2),n(read(after.report.months[i]),2),
      h('div.cmpDelta',h('i',{'aria-hidden':'true'},h('span',{style:{
        width:(largest ? 50*Math.abs(d)/largest : 0)+'%',
        [d<0?'right':'left']:'50%',background:d<0?'var(--clair)':'var(--flamme)'
      }})),h('b',signed(d,2)))])
    fill(chart,
      largest ? h('p.note',L('Écart mensuel le plus marqué','Largest monthly difference'),' · ',months()[peak],' · ',signed(deltas[peak],2)+' '+unit) :
        h('p.note',L('Aucun écart mensuel pour cette grandeur.','No monthly change in this quantity.')),
      table(label+' · '+unit,[L('Mois','Month'),L('Référence','Reference'),L('Actuel','Current'),'Δ'],rows,'.cmpMonths'),
      source && target && h('p.hint',L('Un mois souligné ouvre l’heure du plus grand écart absolu pour ce mois.',
        'An underlined month opens the hour with the largest absolute difference that month.')))
  }
  draw()
  return h('section.plate.wide', h('div.cmpTools',h('h2',L('Quand les écarts apparaissent-ils ?','When do the differences occur?')),select),chart)
}

export function render(root) {
  const {run,reference} = state
  const comparing = reference && reference !== run
  const diff = comparing ? compare(reference.report,run.report) : null
  const intro = comparing ? L('Chaque écart mesure le calcul actuel moins la référence. Si plusieurs paramètres ont changé, leur effet est combiné.',
    'Every difference is the current run minus the reference. If several inputs changed, their effects are combined.')
    : reference ? L('La référence est le calcul actuel. Modifiez une seule donnée, par exemple le coefficient U du mur, puis laissez le calcul se terminer.',
      'The reference is the current run. Change one value, such as the wall U-value, and wait for the calculation to finish.')
      : L('Épinglez un premier calcul, puis changez une donnée de la maison. Les deux années seront comparées ici.',
        'Pin a first run, then change one house input. The two years will be compared here.')
  fill(root,h('div.cmp',
    h('header.vHead',h('div',h('h1',L('Comparer deux variantes','Compare two designs')),h('p.lede',intro))),
    comparing && effects(reference.report,run.report,diff),
    comparing && inputs(reference,run),
    collection(root,run,reference),
    comparing && annual(reference.report,run.report,diff),
    comparing && monthly(reference,run,diff),
    comparing && physical(reference.report,run.report),
    h('div.cmpTools',h('button.ghost',{type:'button',onclick:()=>setView('house')},L('Voir la maison','View house')),
      h('button.ghost',{type:'button',onclick:()=>setView('year')},L('Explorer les heures','Explore hours')))))
}
