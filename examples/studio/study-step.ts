// « Ce qui a été lu dans l'étude »: the step between a file and its figures. It says which figures of our own can be
// calculated, asks for what the file does not hold, and lists what is supposed or made otherwise. The same sheet opens
// again from the page of the study.
import { flatsOf } from './home-words.ts'
import { useState } from 'preact/hooks'
import { h, part } from './live.ts'
import { fold } from './controls.ts'
import { L, longDate, n } from './i18n.ts'
import { names } from './figures.ts'
import { fileNeeded, readFrom, reportBox, takeBuilding } from './rsee.ts'
import { onScreen } from './house-list.ts'
import { go } from './store.ts'
import { otherwise, reasonsFor } from './study-notes.ts'
import {
  assumedPermit,
  isOpen,
  obstacles,
  permitDays,
  questionsOf,
  standingOf,
  supposedSettings,
  temperaturesUsed,
  withTemperatures
} from './study-read.ts'
import { rules } from './rules.ts'
import { divisionOf, numbersOf, partNames, partOfStudy } from './parts.ts'
import type { Attrs, Child } from './dom.ts'
import type { RseeAutomaticProtection } from '../../dist/index.js'
import type { Figure, OpenedStudy, Supplied } from './types.ts'

type Field = Exclude<keyof RseeAutomaticProtection, 'temperaturesAssumed'> | 'permit'
type Typed = Partial<Record<Field, string>>

// ---- Which figures can be had
function canBe(study: OpenedStudy, fig: Figure): Child {
  const standing = standingOf(study, fig),
    each = numbersOf(study.parts).map(part => partOfStudy(study, part))
  // Of a building in parts DH is said of each, where they do not stand alike.
  if (fig === 'dh' && new Set(each.map(part => standingOf(part, fig))).size > 1)
    return each.map((own, part) =>
      h('div', partNames(part, divisionOf(study.last.declaration)).title, L(' : ', ': '), canBe(own, fig))
    )
  if (standing === 'ready') return L('calculé ici aussi', 'calculated here too')
  if (standing === 'asks') return L('calculé avec les valeurs ci-dessous', 'calculated with the values below')
  return [
    h('b', L('pas calculé ici', 'not calculated here')),
    L(' : ', ': ') +
      reasonsFor(study, fig as Exclude<Figure, 'bbio'>)
        .map(({ short }) => short)
        .join(L(' ; ', '; '))
  ]
}
const figuresBox = (study: OpenedStudy) => [
  h(
    'p',
    L(
      'Les chiffres de l’étude s’affichent tels que le fichier les donne. À côté, les nôtres :',
      'The figures of the study are shown as the file gives them. Beside them, ours:'
    )
  ),
  h(
    'dl.canBe',
    (['bbio', 'dh', 'cep'] as const).map(fig => [h('dt', names()[fig].short), h('dd', canBe(study, fig))])
  )
]

// ---- What the visitor can supply
const wrong = (warmth: boolean) =>
  !warmth
    ? L('Indiquez un éclairement de 0 lux ou plus.', 'Give an illuminance of 0 lux or more.')
    : L(
        'Indiquez un éclairement de 0 lux ou plus et deux températures, la limite haute n’étant pas sous la limite basse.',
        'Give an illuminance of 0 lux or more and two temperatures, the upper limit not below the lower one.'
      )
/** The settings as typed, or what is wrong with them. */
function settingsFrom(
  read: (key: Field) => string,
  { wind, warmth }: { wind: boolean; warmth: boolean }
): RseeAutomaticProtection | string {
  const number = (key: Field) => (read(key).trim() ? Number(read(key)) : NaN),
    settings = {
      eclimAutoLux: number('eclimAutoLux'),
      tophLimHighC: number('tophLimHighC'),
      tophLimLowC: number('tophLimLowC')
    }
  if (
    !Object.values(settings).every(Number.isFinite) ||
    settings.eclimAutoLux < 0 ||
    settings.tophLimHighC < settings.tophLimLowC
  )
    return wrong(warmth)
  const typed = withTemperatures(settings)
  if (!wind || !read('vventlimAutoMs').trim()) return typed
  const vventlimAutoMs = number('vventlimAutoMs')
  return vventlimAutoMs >= 0
    ? { ...typed, vventlimAutoMs }
    : L('Indiquez une vitesse de vent de 0 m/s ou plus.', 'Give a wind speed of 0 m/s or more.')
}
/** What the fields start from: the answer that was given, or a value that the page names as supposed. */
const startOf = (study: OpenedStudy, key: Field) => {
  if (key === 'permit') return study.permit ?? assumedPermit
  const settings: RseeAutomaticProtection = study.settings ?? supposedSettings(study)
  return String({ ...settings, ...temperaturesUsed(settings) }[key] ?? '')
}

/** What is missing without the settings of the shutters. A figure that something else stops as well does not wait for them. */
export function withoutSettings(study: OpenedStudy) {
  const figures = ['dh', 'cep'] as const,
    waiting = figures.filter(fig => !obstacles(study, fig).length),
    stopped = figures.filter(fig => !waiting.includes(fig)),
    byHand = L(
      'Sans ces valeurs, les volets sont calculés comme des volets manuels pour le Bbio',
      'Without these values the shutters are calculated as worked by hand for Bbio'
    )
  if (!stopped.length)
    return byHand + L(', et notre calcul ne donne ni DH ni Cep.', ', and our calculation gives no DH and no Cep.')
  // Whatever stops the DH stops the Cep too, and is said once.
  const reasons = [...new Set(stopped.flatMap(fig => reasonsFor(study, fig).map(({ short }) => short)))].join(
      L(' ; ', '; ')
    ),
    first = waiting.length
      ? L(', et notre calcul ne donne pas de DH. ', ', and our calculation gives no DH. ')
      : L('. ', '. '),
    also = waiting.length
      ? L('Même avec elles, il ne donne pas de Cep : ', 'Even with them it gives no Cep: ')
      : L(
          'Même avec elles, notre calcul ne donne ni DH ni Cep : ',
          'Even with them our calculation gives no DH and no Cep: '
        )
  return byHand + first + also + reasons + '.'
}

const Step = ({ study }: { study: OpenedStudy }) => {
  const [typed, type] = useState<Typed>({}),
    [message, tell] = useState(''),
    { shutters, pending, warmth, venetian, wind, windWaits, permit } = questionsOf(study),
    open = isOpen(study),
    asks = shutters > 0 || permit,
    indoors =
      flatsOf(study.last.declaration) === undefined
        ? L('dans la maison', 'in the house')
        : L('dans le logement', 'in the flat'),
    here = study.text !== undefined,
    value = (key: Field) => typed[key] ?? startOf(study, key),
    changed = (Object.keys(typed) as Field[]).some(key => typed[key] !== startOf(study, key))
  const apply = (supplied: Supplied) => {
    try {
      takeBuilding(study.position, supplied)
      go({ sheet: '' })
    } catch (error) {
      tell((error as Error).message)
    }
  }
  const answer = () => {
    if (!here || !asks || !(open || changed)) return go({ sheet: '' })
    const settings = shutters ? settingsFrom(value, { wind, warmth }) : undefined,
      date = value('permit')
    if (typeof settings === 'string') return tell(settings)
    if (permit && !(date >= permitDays[0] && date <= permitDays[1]))
      return tell(
        L(
          `Indiquez une date du ${longDate(permitDays[0])} au ${longDate(permitDays[1])}.`,
          `Give a date from ${longDate(permitDays[0])} to ${longDate(permitDays[1])}.`
        )
      )
    // What this house does not ask stays as it was given for another one.
    return apply({ ...study.answer, ...(shutters ? { settings } : {}), ...(permit ? { permit: date } : {}) })
  }
  const field = (key: Field, label: string, unit: string, attrs: Attrs = {}) =>
    h(
      'label',
      label,
      h('input', {
        type: 'number',
        step: 'any',
        name: key,
        inputMode: 'decimal',
        disabled: !here,
        ...attrs,
        value: value(key),
        oninput: (event: { target: HTMLInputElement }) => {
          type({ ...typed, [key]: event.target.value })
          tell('')
        }
      }),
      h('span', unit)
    )
  const closing = () =>
    !warmth
      ? L('Ils se ferment selon le soleil.', 'They close by the sun.')
      : L('Ils se ferment selon le soleil et la température.', 'They close by sun and temperature.') +
        (venetian ? L(' Un store vénitien ne suit que le soleil.', ' A Venetian blind follows the sun only.') : '')
  const shutterBox = () =>
    h(
      'fieldset.rseeAuto',
      h(
        'legend',
        warmth
          ? L('Réglages des volets automatiques', 'Settings of the automatic shutters')
          : L('Réglages des stores vénitiens automatiques', 'Settings of the automatic Venetian blinds')
      ),
      h(
        'p',
        open
          ? L(
              `${closing()} Le fichier ne contient pas leurs réglages, pour ${n(shutters, 0)} fenêtre${shutters > 1 ? 's' : ''}. Ces valeurs sont supposées. Corrigez-les si vous connaissez les vôtres.`,
              `${closing()} The file does not hold their settings, for ${n(shutters, 0)} window${shutters > 1 ? 's' : ''}. These values are assumed. Correct them if you know yours.`
            )
          : L(
              'Nos chiffres sont calculés avec ces valeurs, qui ne viennent pas du fichier.',
              'Our figures are calculated with these values, which do not come from the file.'
            )
      ),
      field('eclimAutoLux', L('Soleil sur la fenêtre, à partir de', 'Sun on the window, from'), 'lux', { min: 0 }),
      warmth
        ? field('tophLimHighC', L(`Il fait chaud ${indoors} au-dessus de`, `It is warm ${indoors} above`), '°C')
        : null,
      warmth
        ? field('tophLimLowC', L(`Il fait frais ${indoors} en dessous de`, `It is cool ${indoors} below`), '°C')
        : null,
      wind
        ? field(
            'vventlimAutoMs',
            L('Vent qui relève les stores extérieurs', 'Wind that raises outdoor blinds'),
            'm/s',
            {
              min: 0
            }
          )
        : null,
      windWaits
        ? h(
            'small',
            L(
              'Nous n’avons pas de valeur à supposer pour le vent. Sans elle, les stores enroulables extérieurs restent calculés comme des stores manuels.',
              'We have no value to assume for the wind. Without it, outdoor roller blinds stay calculated as worked by hand.'
            )
          )
        : null,
      wind && venetian
        ? h(
            'small',
            L(
              'Sans valeur, le vent ne relève jamais les stores vénitiens. C’est une hypothèse.',
              'Without a value the wind never raises the Venetian blinds. That is an assumption.'
            )
          )
        : null,
      fold('rsee-why-values', L('D’où viennent ces valeurs', 'Where these values come from'), () =>
        h(
          'p',
          !warmth
            ? L(
                'La méthode ne donne pas de valeur conventionnelle à ces réglages (annexe III, tableau 33). 15 000 lux est celle des stores vénitiens manuels. Elle convient aux stores automatiques d’une étude de quatre bâtiments, et aux résultats horaires d’un autre immeuble. Pour votre étude, c’est une hypothèse.',
                'The method gives these settings no conventional value (Annexe III, Tableau 33). 15,000 lux is the one for Venetian blinds worked by hand. It fits the automatic blinds of one study with four buildings, and the hourly results of another building. For your study it is an assumption.'
              )
            : L(
                'La méthode ne donne pas de valeur conventionnelle à ces réglages (annexe III, tableau 33). 20 000 lux a été trouvé en faisant correspondre un chiffre d’éclairage naturel imprimé dans des fichiers réels. ',
                'The method gives these settings no conventional value (Annexe III, Tableau 33). 20,000 lux was found by matching a daylight figure printed in real files. '
              ) +
                (rules() === 'closest'
                  ? L(
                      'Avec les règles proches de l’officiel, nous supposons 25 °C et 24 °C : elles ont été ajustées sur une étude, puis vérifiées sur d’autres. Selon le texte, nous supposons 26 °C et 25 °C.',
                      'With the rules close to official results we assume 25 °C and 24 °C: they were fitted to one study and then checked on others. By the text we assume 26 °C and 25 °C.'
                    )
                  : L(
                      'Selon le texte, nous supposons 26 °C et 25 °C, qui viennent de la même recherche. Avec les règles proches de l’officiel, nous supposons 25 °C et 24 °C.',
                      'By the text we assume 26 °C and 25 °C, from the same search. With the rules close to official results we assume 25 °C and 24 °C.'
                    )) +
                L(
                  ' Ce ne sont ni des valeurs réglementaires, ni celles de votre étude.',
                  ' They are neither regulatory values nor those of your study.'
                ) +
                (venetian
                  ? L(
                      ' Le seuil donné ici vaut aussi pour les stores vénitiens automatiques.',
                      ' The light limit given here also holds for automatic Venetian blinds.'
                    )
                  : '')
        )
      )
    )
  const permitBox = () =>
    h(
      'fieldset.rseeAuto',
      h('legend', L('Date du permis', 'Date of the permit')),
      h(
        'p',
        study.permit
          ? L(
              'Notre Cep suit les règles de cette date, qui ne vient pas du fichier.',
              'Our Cep follows the rules of this date, which does not come from the file.'
            )
          : L(
              'Le fichier ne la donne pas. Elle décide des règles du Cep. Celle-ci est supposée : les mêmes règles valent jusqu’à avril 2026.',
              'The file does not give it. It decides the rules of Cep. This one is assumed: the same rules hold until April 2026.'
            )
      ),
      field('permit', L('Permis déposé le', 'Permit filed on'), '', {
        type: 'date',
        min: permitDays[0],
        max: permitDays[1]
      })
    )
  const actions = h(
    'div.stepActs',
    h(
      'button.primary',
      { 'data-key': 'go-on' },
      here && asks && (open || changed)
        ? L('Calculer avec ces valeurs', 'Calculate with these values')
        : L('Voir les chiffres', 'See the figures')
    ),
    here && open
      ? h(
          'button.second',
          { type: 'button', 'data-key': 'go-on-without', onclick: () => go({ sheet: '' }) },
          L('Continuer sans', 'Go on without')
        )
      : null,
    here && !open && (study.settings || study.permit)
      ? h('button.link', { type: 'button', onclick: () => apply({}) }, L('Retirer ces valeurs', 'Remove these values'))
      : null
  )
  return h(
    'form.rsee',
    {
      novalidate: true,
      onsubmit: (event: Event) => {
        event.preventDefault()
        answer()
      }
    },
    shutters ? shutterBox() : null,
    permit ? permitBox() : null,
    asks && !here ? h('small', fileNeeded()) : null,
    h('p.bad', { role: 'status' }, message),
    open && here
      ? h(
          'small',
          pending
            ? withoutSettings(study)
            : L('Sans cette date, notre calcul ne donne pas de Cep.', 'Without this date our calculation gives no Cep.')
        )
      : null,
    actions
  )
}

// ---- What is supposed or made otherwise
/** So many are in sight. The others are one step away. */
const few = 4
function otherwiseBox(study: OpenedStudy) {
  const open = isOpen(study),
    // The question over the list says it already.
    items = otherwise(study).filter(({ code }) => !(open && code === 'AUTOMATIC_PROTECTION'))
  const judged = (figures: Figure[]) =>
    figures
      .filter(fig => standingOf(study, fig) !== 'blocked')
      .map(fig => names()[fig].short)
      .join(', ')
  const rows = items.map(item => ({ ...item, on: judged(item.figures) })).filter(({ on }) => on)
  if (!rows.length) return null
  const list = (some: typeof rows) =>
    h(
      'ul.otherwise',
      some.map(({ what, how, on }) => h('li', h('b', what), h('span', how), h('small', on)))
    )
  return [
    h('h3', L('Supposé, ou calculé autrement que dans l’étude', 'Assumed, or calculated otherwise than in the study')),
    list(rows.slice(0, few)),
    rows.length > few
      ? fold('rsee-otherwise', L(`${rows.length - few} de plus`, `${rows.length - few} more`), () =>
          list(rows.slice(few))
        )
      : null
  ]
}

export function studySheet() {
  const { name, study } = onScreen()
  if (!study) return h('p', L('Aucune étude n’est à l’écran.', 'No study is on screen.'))
  return [
    h('p', readFrom(name, study)),
    figuresBox(study),
    part(Step, { key: 'step' + study.position + study.json.length, study }),
    otherwiseBox(study),
    fold('rsee-report', L('Le rapport complet', 'The whole report'), () => h('div.rsee.rseeReport', reportBox(study)), {
      late: true
    }),
    h(
      'p.note',
      L(
        'Le fichier reste sur cet appareil. Aucun nom ni adresse n’est repris.',
        'The file stays on this device. No name or address is kept.'
      )
    )
  ]
}
