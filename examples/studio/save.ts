// « Enregistrer »: keep the house on screen or send it. The link comes first, then the file, then the formats for those
// who work with the data. What was done is said on the row of the button that did it.
import { isHouse, wholeOf } from './home-words.ts'
import { compare } from '../../dist/index.js'
import { download } from './dom.ts'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { h, part, named } from './live.ts'
import { fold } from './controls.ts'
import { L } from './i18n.ts'
import { markSaved, onScreen, openHouses } from './house-list.ts'
import { isInParts } from './parts.ts'
import { state, go, shown, yearBefore } from './store.ts'
import { declare } from './model.ts'
import { exportNotes, writeStudy } from './rsee.ts'
import { gbxmlNotes, gbxmlOf, hasVolumes } from './gbxml-write.ts'
import { fileNameOf, nameOf, natureOf } from './houses.ts'
import { touch } from './screen.ts'
import { fileText, linkOf, shareable } from './studies.ts'
import type { Child } from './dom.ts'
import type { HeatBudget, Report } from '../../dist/index.js'
import type { Run } from './types.ts'

/** The results without the daily sums of the heat budget, which only the choice of days needs and which weigh the most. */
function withoutDays(report: object) {
  if (!('heatBudget' in report) || !report.heatBudget) return report
  const budget = report.heatBudget as HeatBudget
  return { ...report, heatBudget: { ...budget, lines: budget.lines.map(line => ({ ...line, dailyKWh: undefined })) } }
}

/** Where the page is published, for a link made from a copy on disk: a file address holds a private local path. */
const online = 'https://bartcortooms.github.io/libthbce2020/'
const address = () => (location.protocol === 'file:' ? online : location.origin + location.pathname) + linkOf()

type Say = (...words: Child[]) => void
interface Way {
  title: string
  note: Child
  buttons: (say: Say) => Child
  small?: boolean
}
/** One way out: what it is, its buttons, and the place where it answers. */
const Way = ({ title, note, buttons, small }: Way) => {
  const [answer, tell] = useState<Child[]>([]),
    text = [h(small ? 'b' : 'h3', title), h(small ? 'small' : 'p', note)]
  return h(
    small ? 'li.way.small' : 'div.way',
    h('div.wayText', text),
    h(
      'div.wayButtons',
      buttons((...words) => tell(words))
    ),
    h('div.answer', { role: 'status' }, answer)
  )
}
const way = (title: string, note: Child, buttons: Way['buttons'], small = false) =>
  part(Way, { key: title, title, note, buttons, small })
/** A text to copy by hand, selected once. */
const Selected = ({ text, label }: { text: string; label: string }) => {
  const area = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => area.current?.select(), [])
  return h('textarea', { ref: area, rows: 3, readOnly: true, value: text, 'aria-label': label })
}
const button = (kind: 'primary' | 'second', text: string, about: string, act: () => unknown, disabled = false) =>
  h(
    'button',
    {
      class: kind,
      type: 'button',
      disabled,
      'aria-label': text === about ? undefined : text + ' · ' + about,
      onclick: act
    },
    text
  )
const done = (...words: Child[]) => h('p.kept', words)
const failed = (error: unknown) => h('p.bad', (error as Error).message)
/** The page cannot know whether the browser wrote the file, and does not claim it. */
export const handed = (name: string) =>
  done(
    named(
      L(
        '{} confié à votre navigateur, en général dans Téléchargements.',
        '{} handed to your browser, usually in Downloads.'
      ),
      name
    )
  )
/** The visitor closed the share menu: that is no fault. */
const shared = async (data: ShareData, say: Say) => {
  try {
    await navigator.share(data)
  } catch (error) {
    if ((error as Error).name !== 'AbortError') say(failed(error))
  }
}
/** Only a phone or a tablet has a share menu that people know. */
const canShare = (data: ShareData) => touch() && Boolean(navigator.canShare?.(data))

const volumes = (house: Parameters<typeof gbxmlOf>[0], base: string) => {
  const title = L('La maison au format gbXML', 'The house in gbXML format')
  return way(
    title,
    L(
      '.xml, pour un logiciel de dessin ou de calcul d’énergie : volumes, parois et fenêtres, sans équipements ni résultats. L’Atelier relit la forme ; le fichier n’a été essayé avec aucun autre logiciel.',
      '.xml, for a program that draws or calculates energy: volumes, surfaces and windows, without equipment or results. The Atelier reads the shape back; the file has not been tried in any other software.'
    ),
    say =>
      button('second', L('Enregistrer', 'Save'), title, () => {
        try {
          const { xml, notes } = gbxmlOf(house),
            name = base + '-gbxml.xml'
          download(name, xml, 'application/xml')
          say(handed(name), h('div.exportNotes', gbxmlNotes(notes, state.inputs)))
        } catch (error) {
          say(failed(error))
        }
      }),
    true
  )
}

export function saveSheet() {
  const house = openHouses().find(({ id }) => id === state.house)!,
    // The house on screen, with the change of a question that is being asked about it.
    present = { ...house, inputs: state.inputs, start: state.start },
    ownWeather = state.inputs.climate === 'csv' || state.start?.inputs.climate === 'csv',
    linkable = shareable(state.inputs) && (!state.start || shareable(state.start.inputs)),
    declared = declare(state.inputs),
    base = fileNameOf(present),
    save = L('Enregistrer', 'Save'),
    unsafe = state.unsafe.includes(state.house)
  const linkTitle = L('Un lien', 'A link')
  const link = () =>
    way(
      linkTitle,
      linkable
        ? L(
            'Ouvre cette maison dans l’Atelier en ligne, avec vos changements et cette image. Les résultats sont recalculés à l’ouverture.',
            'Opens this house in the online Atelier, with your changes and this picture. Results are calculated again when it opens.'
          )
        : ownWeather
          ? L(
              'Pas de lien avec vos années météo : elles ne peuvent pas voyager dans une adresse.',
              'No link with your weather years: they cannot travel in an address.'
            )
          : L(
              'Pas de lien pour ce qui vient d’un fichier : tout son contenu serait écrit dans l’adresse. Enregistrez plutôt un fichier.',
              'No link for what comes from a file: all its content would be written in the address. Save a file instead.'
            ),
      say => {
        if (!linkable) return null
        const copy = async () => {
          try {
            const text = address()
            try {
              await navigator.clipboard.writeText(text)
              say(done(L('Lien copié. Collez-le dans un message.', 'Link copied. Paste it in a message.')))
            } catch {
              say(
                h(
                  'p',
                  L(
                    'Votre navigateur n’a pas copié le lien. Il est sélectionné ci-dessous : copiez-le.',
                    'Your browser did not copy the link. It is selected below: copy it.'
                  )
                ),
                part(Selected, { text, label: linkTitle })
              )
            }
          } catch (error) {
            say(failed(error))
          }
        }
        const sent = { title: 'Atelier Th-BCE', url: address() }
        return canShare(sent)
          ? [
              button('primary', L('Envoyer…', 'Send…'), linkTitle, () => shared(sent, say)),
              button('second', L('Copier le lien', 'Copy the link'), L('Copier le lien', 'Copy the link'), copy)
            ]
          : button(
              unsafe ? 'second' : 'primary',
              L('Copier le lien', 'Copy the link'),
              L('Copier le lien', 'Copy the link'),
              copy
            )
      }
    )
  const fileTitle = L('Un fichier', 'A file')
  const file = () =>
    way(
      fileTitle,
      [
        present.study
          ? named(
              equipped
                ? L(
                    `Pour rouvrir ${home} ici plus tard. Les résultats de l’étude n’y sont pas : gardez aussi {}.`,
                    `To open ${home} here again later. The results of the study are not in it: keep {} too.`
                  )
                : L(
                    'Pour rouvrir l’enveloppe ici plus tard, sans ses équipements. Les résultats de l’étude n’y sont pas : gardez aussi {}.',
                    'To open the envelope here again later, without its equipment. The results of the study are not in it: keep {} too.'
                  ),
              house.name
            )
          : L(
              `Pour rouvrir ${home} ici plus tard, ou l’envoyer dans un message.`,
              `To open ${home} here again later, or attach it to a message.`
            ),
        ownWeather ? ' ' + L('Vos années météo n’y sont pas.', 'Your weather years are not in it.') : null
      ],
      say => {
        const name = base + '.json',
          keep = () => {
            try {
              download(name, fileText())
              markSaved()
              say(handed(name))
            } catch (error) {
              say(failed(error))
            }
          },
          text = L('Enregistrer le fichier', 'Save the file'),
          plain = button(linkable && !unsafe ? 'second' : 'primary', text, text, keep)
        let sent: ShareData
        try {
          sent = {
            title: 'Atelier Th-BCE',
            files: [new File([fileText()], name, { type: 'application/json' })]
          }
        } catch {
          return plain
        }
        return canShare(sent)
          ? [plain, button('second', L('Envoyer…', 'Send…'), fileTitle, () => shared(sent, say))]
          : plain
      }
    )

  const resultsTitle = L('Les résultats de l’année', 'The results of the year')
  const { of, this: home } = wholeOf(declared),
    // A study is saved with the equipment that was read of it.
    equipped = isInParts(declared) || 'installation' in (declared as object),
    declarationTitle = L(`La déclaration ${of}`, `The declaration ${of}`)
  const waiting = () => !shown() || state.busy
  const data = [
    way(
      resultsTitle,
      L(
        '.json, non arrondis, avec la déclaration et la comparaison',
        '.json, unrounded, with the declaration and the comparison'
      ),
      say =>
        button(
          'second',
          save,
          resultsTitle,
          () => {
            const here = shown()!,
              // The file has the whole building, whichever of its parts is on screen.
              run = here.whole ?? here,
              before = yearBefore() && yearBefore() !== run ? yearBefore() : undefined,
              name = base + L('-resultats', '-results') + '.json'
            download(name, {
              house: run.house,
              report: withoutDays(run.report),
              ...(run.parts ? { parts: run.parts.map(part => part && withoutDays(part.report as Run['report'])) } : {}),
              ...(before
                ? {
                    reference: { house: before.house, report: withoutDays(before.report) },
                    changes: compare(before.report as Report, run.report as Report)
                  }
                : {})
            })
            say(handed(name))
          },
          waiting()
        ),
      true
    ),
    way(
      declarationTitle,
      L(
        'tout ce que le calcul utilise, en texte à lire, modifier ou enregistrer',
        'everything the calculation uses, as text to read, edit or save'
      ),
      () => button('second', L('Voir', 'View'), declarationTitle, () => go({ sheet: 'json' })),
      true
    ),
    // The envelope of flats or offices cannot be written yet.
    isHouse(declared)
      ? way(
          L('L’enveloppe au format RSEE', 'The envelope in RSEE format'),
          L(
            '.xml, sans équipements ni résultats. L’Atelier sait le relire ; il n’a été essayé avec aucun autre logiciel. Ce n’est pas un dépôt réglementaire.',
            '.xml, without equipment or results. The Atelier can read it back; it has not been tried in any other software. It is not a regulatory filing.'
          ),
          say =>
            button('second', save, L('L’enveloppe au format RSEE', 'The envelope in RSEE format'), () => {
              try {
                const { xml, report } = writeStudy(declared),
                  name = base + L('-enveloppe', '-envelope') + '.xml'
                download(name, xml, 'application/xml')
                say(handed(name), h('div.exportNotes', exportNotes(report)))
              } catch (error) {
                say(failed(error))
              }
            }),
          true
        )
      : null,
    hasVolumes(declared) ? volumes(declared, base) : null
  ]
  return [
    h('p.which', h('b.fileName', nameOf({ ...onScreen(), ...present })), ' · ', natureOf(present)),
    // What the browser does not keep has to go to a file first.
    ...(unsafe ? [file(), link()] : [link(), file()]),
    fold('formats', L('Données et formats techniques', 'Data and technical formats'), () => h('ul', data))
  ]
}
