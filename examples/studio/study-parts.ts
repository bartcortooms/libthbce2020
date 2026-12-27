// A building in two parts on screen: the DH of each part in words, which of them the figures at the side show, and the
// choice of the part that the picture and the calculation are of.
import { flatsOf } from './home-words.ts'
import { h } from './live.ts'
import { L, n } from './i18n.ts'
import { placeOf } from './study-figures.ts'
import { onScreen } from './house-list.ts'
import { go, partHere, shown, state } from './store.ts'
import { standingOf } from './study-read.ts'
import { bothParts, nearestOf, partNames, partOfStudy, printedParts } from './two-parts.ts'
import type { Nearest, Printed } from './two-parts.ts'
import type { OpenedStudy, Part, Run } from './types.ts'

/** The study on screen, when it is of a building in two parts. */
const studyHere = () => {
  const { study } = onScreen()
  return study?.parts && study.json === state.inputs.json ? study : undefined
}
/** The part whose summer is on screen, where a building has two and one of them at least has a DH of ours. */
export function partShown(): Part | undefined {
  if (state.fig !== 'dh') return
  const study = studyHere()
  return (study ? standingOf(study, 'dh') === 'ready' : shown()?.part !== undefined) ? partHere() : undefined
}
/** The study on screen, as the figure on screen takes it: that of the chosen part, where a building has two. */
export const inView = (study: OpenedStudy) => {
  const now = partShown()
  return now === undefined ? study : partOfStudy(study, now)
}
/** The choice over the picture of DH. */
export function partSwitch() {
  const now = partShown()
  if (now === undefined) return null
  const choices = bothParts.map(part =>
    h(
      'button',
      {
        type: 'button',
        'data-key': 'part-' + part,
        'aria-pressed': String(part === now),
        onclick: () => go({ part })
      },
      partNames(part).title
    )
  )
  return h(
    'div.partSwitch',
    h('div.seg', { role: 'group', 'aria-label': L('Partie du bâtiment', 'Part of the building') }, choices)
  )
}

// ---- Beside the picture and at the top of a phone: one DH for both
const setApart = (why: Nearest['why'], calculated: boolean) =>
  ({
    highest: L(', la plus haute des deux', ', the higher of the two'),
    share: L(', la plus haute par rapport à son plafond', ', the higher one against its ceiling'),
    same: L(', avec le même DH que l’autre', ', with the same DH as the other'),
    only: calculated
      ? L(', la seule calculée', ', the only one calculated')
      : L(', la seule dans ce fichier', ', the only one in this file')
  })[why]
/** The part that the figure at the side is of, and its ceiling. Nothing for a building without parts. */
export function nearestPart(run: Run | undefined) {
  const study = studyHere(),
    years = (run?.whole ?? run)?.parts,
    given = study && printedParts(study),
    // Without a DH in its file, a study has that of our calculation, like any other house.
    printed = given?.some(({ value }) => value !== undefined),
    list: Printed[] | undefined = printed
      ? given
      : years?.map(part => ({ value: (part?.report.dh as { value?: number } | undefined)?.value, limit: undefined })),
    found = list && nearestOf(list)
  if (!found) return
  const { value, limit } = list[found.part],
    { title, short } = partNames(found.part),
    over = limit !== undefined && placeOf(value!, limit) === 'above'
  return { short, limit, over, words: title + setApart(found.why, !printed) + '. ' }
}

// ---- Over the picture
const zoneOf = (study: OpenedStudy, part: Part) => partOfStudy(study, part).last.declaration.building.zones[0]
const homesIn = (study: OpenedStudy, part: Part) => zoneOf(study, part).dwellingInfo?.numberOfDwellings ?? 1
/** « 2 logements, 200 m² », beside the name of a part. */
export function sizeOfPart(study: OpenedStudy, part: Part) {
  const count = homesIn(study, part)
  return (
    n(count, 0) +
    L(count > 1 ? ' logements, ' : ' logement, ', count > 1 ? ' flats, ' : ' flat, ') +
    n(zoneOf(study, part).groups[0].area, 0) +
    '\u00a0m²'
  )
}
/** What the two parts are, for who sees two figures of one building. */
export function twoPartsWords(study: OpenedStudy) {
  const [a, b] = bothParts.map(part => homesIn(study, part)),
    all = flatsOf(study.last.declaration),
    some = L(a > 1 ? a + ' logements' : 'un logement', a > 1 ? a + ' flats' : 'one flat'),
    others = L(b > 1 ? `les ${b} autres` : 'l’autre', b > 1 ? `the ${b} others` : 'the other one'),
    // With the windows open air can cross flats that it does not cross in winter.
    inSummer = zoneOf(study, 1).groups[0].surventilationTraversant === true
  return [
    h('b', L(`Un bâtiment de ${all} logements, en deux parties.`, `A building of ${all} flats, in two parts.`)),
    inSummer
      ? L(
          ` L’air traverse ${some} toute l’année, et ${others} seulement fenêtres ouvertes.`,
          ` Air crosses ${some} all year, and ${others} only with the windows open.`
        )
      : L(` L’air traverse ${some}, et pas ${others}.`, ` Air crosses ${some}, and not ${others}.`),
    L(
      ' Chaque partie a son DH, qui est celui d’un logement moyen.',
      ' Each part has its own DH, which is that of an average flat.'
    )
  ]
}
