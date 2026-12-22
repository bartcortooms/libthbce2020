// What opens over the page: the glossary, the origin and limits of the results, files, a declaration, an import report.
import { h, el, fill } from './dom.js'
import { L, n, longDate, language } from './i18n.js'
import { state, go } from './store.js'
import { stationOf, figuresOf } from './weather.js'
import { climateNames } from './climates.js'
import { define, termKeys } from './glossary.js'
import { filesSheet, jsonSheet } from './files.js'
import { studySheet } from './rsee.js'

const glossary = () => ({
  body: [
    h(
      'dl.glossary',
      termKeys.map(term => {
        const entry = define(term)
        return [h('dt#term-' + term, entry.title), h('dd', entry.body)]
      })
    )
  ]
})

function origin() {
  const { run } = state,
    { report } = run ?? {},
    future = run?.inputs.future ?? 'now',
    local = run?.inputs.climate === 'csv',
    station = report && !local ? stationOf(report.climate.location.zone) : undefined
  const warmer = station && future !== 'now' ? figuresOf(report.climate.location.zone, future) : undefined
  return {
    body: [
      h(
        'p',
        L(
          'Un outil d’étude indépendant, pour comprendre le calcul. Aucun résultat affiché ici n’atteste une conformité à la RE2020.',
          'An independent study tool, made to understand the calculation. No result shown here certifies RE2020 compliance.'
        )
      ),
      h(
        'p',
        L(
          'Des écarts connus subsistent avec la méthode officielle, en particulier pour le confort d’été. Aucun des 27 dossiers de marchés publics n’a encore été reproduit de bout en bout.',
          'Known differences from the official method remain, particularly for summer comfort. None of the 27 public tender cases has yet been reproduced end to end.'
        )
      ),
      !report
        ? null
        : [
            h('h3', L('La météo', 'The weather')),
            h(
              'p',
              local
                ? L(
                    'Vos fichiers. Leur origine et leur zone restent à vérifier par vous.',
                    'Your files. Their source and region are for you to check.'
                  )
                : warmer
                  ? L(
                      `${climateNames()[future]}. Fichiers « Données climatiques prospectives pour le bâtiment » de l’ADEME, Météo-France, le CSTB et la DHUP, station ${station.station} : année type (moyenne ${n(warmer.meanC, 1)} °C, maximum ${n(warmer.maxC, 1)} °C) et année avec canicule (maximum ${n(warmer.heatwaveMaxC, 1)} °C). Un seul modèle climatique ; certaines canicules atteignent des températures peu vraisemblables. Colonnes converties, eau froide et position du soleil recalculées. Ce ne sont pas les fichiers réglementaires.`,
                      `${climateNames()[future]}. Files “Données climatiques prospectives pour le bâtiment” by ADEME, Météo-France, CSTB and DHUP, ${station.station} station: typical year (mean ${n(warmer.meanC, 1)} °C, peak ${n(warmer.maxC, 1)} °C) and year with a heatwave (peak ${n(warmer.heatwaveMaxC, 1)} °C). A single climate model; some heatwaves reach temperatures that are hard to believe. Columns converted, cold water and sun position recomputed. These are not the regulatory files.`
                    )
                  : L(
                      `Année type de la station ${station.station}, mois retenus : ${station.months.join(', ')}. Année de confort d’été : la même, avec ${station.heatwaveHours} heures de la canicule relevée à partir du ${longDate(station.heatwaveFrom)}. Ce ne sont pas les fichiers réglementaires.`,
                      `Typical year of the ${station.station} station, months taken from: ${station.months.join(', ')}. Summer-comfort year: the same, with ${station.heatwaveHours} hours of the heatwave recorded from ${longDate(station.heatwaveFrom)}. These are not the regulatory files.`
                    )
            ),
            warmer?.cappedHours?.heatwave.hot
              ? h(
                  'p',
                  L(
                    `${warmer.cappedHours.heatwave.hot} heures de cette canicule dépassent 50 °C, limite de la méthode : elles sont calculées à 50 °C.`,
                    `${warmer.cappedHours.heatwave.hot} hours of this heatwave exceed 50 °C, the limit of the method: they are calculated at 50 °C.`
                  )
                )
              : null,
            warmer
              ? h(
                  'p.note',
                  L(
                    'Données ADEME, Météo-France, CSTB, DHUP (Licence Ouverte 2.0), modifiées.',
                    'Data ADEME, Météo-France, CSTB, DHUP (Licence Ouverte 2.0), modified.'
                  )
                )
              : station
                ? h('p.note', station.attribution)
                : null,
            [
              ['Th-BC', report.climate.sources.thBC],
              ['Th-D', report.climate.sources.thD]
            ].map(([mode, source]) =>
              source
                ? h(
                    'p.note',
                    h('b', mode + ' · '),
                    source.id,
                    ' ',
                    source.csvSha256 ? h('code', 'SHA-256 ' + source.csvSha256) : null
                  )
                : null
            ),
            h('h3', L('La méthode', 'The method')),
            h(
              'p',
              L(
                'Annexe III de l’arrêté du 4 août 2021, calculée par ',
                'Annexe III of the order of 4 August 2021, calculated by '
              ),
              'libthbce2020 ' +
                report.version +
                (report.cep?.detail?.edition?.id ? ' · Cep ' + report.cep.detail.edition.id : '') +
                '.'
            ),
            [
              ['CALLER_ASSUMPTION', L('Hypothèses de cette maison', 'Assumptions of this house')],
              ['SOURCE_DECLARATION', L('Déclarations de cette maison', 'Declarations of this house')]
            ].map(([basis, title]) => {
              const rows = report.assumptions.filter(item => item.basis === basis)
              return rows.length
                ? h(
                    'details.fold',
                    h('summary', title + ' · ' + rows.length),
                    h(
                      'div',
                      { lang: 'en' },
                      rows.map(row => h('p', h('code', row.inputPath), ' ', row.description))
                    )
                  )
                : null
            })
          ]
    ]
  }
}

const sheets = {
  glossary: [() => L('Glossaire', 'Glossary'), glossary],
  origin: [() => L('Origine et limites', 'Origin and limits'), origin],
  files: [() => L('Fichiers', 'Files'), filesSheet],
  json: [() => L('La déclaration, en texte', 'The declaration, as text'), jsonSheet],
  study: [() => L('Ce qui a été lu dans le fichier', 'What was read from the file'), studySheet]
}
let current = '',
  update
/** Opens the sheet the state names, once: what the reader typed in it stays while the page is drawn again. */
export function renderSheet() {
  const dialog = el('sheet'),
    entry = sheets[state.sheet],
    key = entry ? state.sheet + language() : ''
  if (key === current) return update?.()
  current = key
  update = undefined
  if (!entry) {
    if (dialog.open) dialog.close()
    return
  }
  let made
  try {
    made = entry[1]()
  } catch (error) {
    made = { body: [h('p.bad', error.message)] }
  }
  update = made.update
  fill(
    dialog,
    h(
      'div.sheetHead',
      h('h2#sheet-title', entry[0]()),
      h('button.close', { type: 'button', onclick: () => go({ sheet: '' }) }, L('Fermer', 'Close'))
    ),
    ...made.body
  )
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
export function bindSheet() {
  const dialog = el('sheet')
  dialog.addEventListener('close', () => {
    if (sheets[state.sheet]) go({ sheet: '' })
  })
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close()
  })
}

// ---- A word of the method explains itself where it stands
let bubble, opener
export function closeTerm(back) {
  if (!bubble) return
  bubble.remove()
  bubble = undefined
  if (back) opener?.focus()
}
function showTerm(button) {
  const entry = define(button.dataset.term),
    again = bubble && opener === button
  closeTerm()
  if (!entry || again) return
  opener = button
  bubble = h(
    'div.bubble',
    { role: 'dialog', 'aria-label': entry.title, tabindex: -1 },
    h('b', entry.title),
    h('p', entry.body),
    h('button.link', { type: 'button', onclick: () => closeTerm(true) }, L('Fermer', 'Close'))
  )
  // Inside a sheet the bubble belongs to the sheet: anything outside it is out of reach.
  const host = button.closest('dialog') ?? document.body,
    box = button.getBoundingClientRect(),
    base =
      host === document.body
        ? { left: -scrollX, top: -scrollY }
        : {
            left: host.getBoundingClientRect().left - host.scrollLeft,
            top: host.getBoundingClientRect().top - host.scrollTop
          }
  host.append(bubble)
  const { width, height } = bubble.getBoundingClientRect(),
    x = Math.max(8, Math.min(innerWidth - width - 8, box.left)),
    y = box.bottom + 6 + height > innerHeight && box.top > height + 10 ? box.top - height - 6 : box.bottom + 6
  bubble.style.left = x - base.left + 'px'
  bubble.style.top = y - base.top + 'px'
  bubble.focus({ preventScroll: true })
}
export function bindTerms() {
  document.addEventListener('click', event => {
    const term = event.target.closest?.('.term[data-term]')
    if (term) return showTerm(term)
    if (bubble && !bubble.contains(event.target)) closeTerm()
  })
  document.addEventListener(
    'keydown',
    event => {
      if (event.key === 'Escape' && bubble) {
        event.preventDefault()
        event.stopPropagation()
        closeTerm(true)
      }
    },
    true
  )
}
