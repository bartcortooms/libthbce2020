// A building in parts on screen: the DH of each part in words, which of them the figures at the side show, and the
// choice of the part that the picture and the calculation are of.
import { flatsOf } from './home-words.ts'
import { h } from './live.ts'
import { L, n } from './i18n.ts'
import { placeOf } from './study-figures.ts'
import { onScreen } from './house-list.ts'
import { go, partHere, shown, state } from './store.ts'
import { takeBuilding } from './rsee.ts'
import { useNames, useOf, usesOf } from './uses.ts'
import { howDhCounts } from './offices.ts'
import { comparedOf, useWords, withoutHomes } from './use-words.ts'
import type { Use } from './uses.ts'
import { hasNews, standingOf } from './study-read.ts'
import {
  divisionOf,
  isCrossed,
  nearestOf,
  numbersOf,
  partNames,
  partOfStudy,
  partsInZones,
  printedParts
} from './parts.ts'
import type { Division, InParts, Nearest, Printed } from './parts.ts'
import type { OpenedStudy, Part, Run } from './types.ts'

/** The study on screen, when it is of a building in parts. */
const studyHere = () => {
  const { study } = onScreen()
  return study?.parts && study.json === state.inputs.json ? study : undefined
}
/** The part whose summer is on screen, where a building has some and one of them at least has a DH of ours. */
export function partShown(): Part | undefined {
  if (state.fig !== 'dh') return
  const study = studyHere()
  return (study ? standingOf(study, 'dh') === 'ready' : shown()?.part !== undefined) ? partHere() : undefined
}
/** The study on screen, as the figure on screen takes it: that of the chosen part, where a building has some. */
export const inView = (study: OpenedStudy) => {
  const now = partShown()
  return now === undefined ? study : partOfStudy(study, now)
}
/** The parts of the building on screen, by its study or by its calculated year. */
function divided(run: Run | undefined = shown()) {
  const study = studyHere(),
    year = run?.whole ?? run
  if (study) return { parts: numbersOf(study.parts), division: divisionOf(study.last.declaration) }
  return year?.parts && { parts: numbersOf(year.parts), division: divisionOf(year.house as InParts) }
}
/** The choice over the picture of DH. */
export function partSwitch() {
  const now = partShown()
  if (now === undefined) return null
  const { parts, division } = divided()!
  const choices = parts.map(part =>
    h(
      'button',
      {
        type: 'button',
        'data-key': 'part-' + part,
        'aria-pressed': String(part === now),
        onclick: () => go({ part })
      },
      partNames(part, division).title
    )
  )
  return h(
    'div.partSwitch',
    h('div.seg', { role: 'group', 'aria-label': L('Partie du bâtiment', 'Part of the building') }, choices)
  )
}

/** The choice over the pictures of a building with several uses. Another one is read from the file again. */
export function useSwitch() {
  const { study } = onScreen(),
    now = study && study.json === state.inputs.json ? useOf(study.last.declaration) : undefined
  if (!now) return null
  const here = study!.text !== undefined,
    show = (use: Use) => {
      takeBuilding(study!.position, undefined, use)
      // As with another building: the step comes first only where this part has something new to ask or to tell.
      if (hasNews(onScreen().study!)) go({ sheet: 'study' })
    }
  const choices = usesOf(study!.last.declaration).map(use =>
    h(
      'button',
      {
        type: 'button',
        'data-key': 'use-' + use,
        'aria-pressed': String(use === now),
        disabled: !here && use !== now,
        onclick: () => use !== now && show(use)
      },
      useNames(use).title
    )
  )
  return h(
    'div.partSwitch',
    h('div.seg', { role: 'group', 'aria-label': L('Partie du bâtiment', 'Part of the building') }, choices),
    here
      ? null
      : h(
          'small',
          L(
            ' La page a été rechargée. Ouvrez de nouveau le fichier pour voir une autre partie.',
            ' The page was reloaded. Open the file again to see another part.'
          )
        )
  )
}

// ---- Beside the picture and at the top of a phone: one DH for all
const setApart = (why: Nearest['why'], calculated: boolean, division: Division, count: number) =>
  division === 'groups'
    ? {
        highest:
          count === 2
            ? L(', le DH le plus haut des deux', ', the higher DH of the two')
            : L(`, le DH le plus haut des ${count}`, `, the highest DH of the ${count}`),
        share: L(', le DH le plus haut par rapport à son plafond', ', the highest DH against its ceiling'),
        same: L(', avec le même DH qu’un autre', ', with the same DH as another'),
        only: calculated
          ? L(', le seul calculé', ', the only one calculated')
          : L(', le seul dans ce fichier', ', the only one in this file')
      }[why]
    : {
        highest: L(', la plus haute des deux', ', the higher of the two'),
        share: L(', la plus haute par rapport à son plafond', ', the higher one against its ceiling'),
        same: L(', avec le même DH que l’autre', ', with the same DH as the other'),
        only: calculated
          ? L(', la seule calculée', ', the only one calculated')
          : L(', la seule dans ce fichier', ', the only one in this file')
      }[why]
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
    { division } = divided(run)!,
    { title, short } = partNames(found.part, division),
    over = limit !== undefined && placeOf(value!, limit) === 'above'
  return { short, limit, over, words: title + setApart(found.why, !printed, division, list.length) + '. ' }
}

// ---- Over the picture
const zoneOf = (study: OpenedStudy, part: Part) => partOfStudy(study, part).last.declaration.building.zones[0]
const homesIn = (study: OpenedStudy, part: Part) => zoneOf(study, part).dwellingInfo?.numberOfDwellings ?? 1
/** « 2 logements, 200 m² », beside the name of a part. */
export function sizeOfPart(study: OpenedStudy, part: Part) {
  const count = homesIn(study, part),
    home = flatsOf(study.last.declaration) === undefined ? 'home' : 'flat',
    area = n(zoneOf(study, part).groups[0].area, 0) + '\u00a0m²'
  if (withoutHomes(study.last.declaration)) return area
  return n(count, 0) + L(count > 1 ? ' logements, ' : ' logement, ', count > 1 ? ` ${home}s, ` : ` ${home}, `) + area
}
/** « des groupes 1 et 2 ». They follow each other, because the file has them zone by zone. */
const groupsNamed = (parts: readonly Part[]) => {
  const [first, last] = [parts[0] + 1, parts.at(-1)! + 1]
  if (parts.length === 1) return L(`du groupe ${first}`, `of group ${first}`)
  return parts.length === 2
    ? L(`des groupes ${first} et ${last}`, `of groups ${first} and ${last}`)
    : L(`des groupes ${first} à ${last}`, `of groups ${first} to ${last}`)
}
/** Which groups air crosses, where a building has two zones. With the windows open that can be otherwise. */
function crossingWords(study: OpenedStudy) {
  const zones = partsInZones(study.last.declaration)
  if (zones.length < 2) return ''
  const [crossed, others] = zones.toSorted(
    ([a], [b]) =>
      Number(isCrossed(study.parts![b].last.declaration)) - Number(isCrossed(study.parts![a].last.declaration))
  )
  return L(
    ` En hiver, l’air traverse les logements ${groupsNamed(crossed)}, et pas ceux ${groupsNamed(others)}.`,
    ` In winter, air crosses the flats ${groupsNamed(crossed)}, and not those ${groupsNamed(others)}.`
  )
}
/** The groups of a study, for who sees several figures of one building. */
function groupsWords(study: OpenedStudy) {
  const { last, parts } = study,
    flats = flatsOf(last.declaration),
    count = parts!.length
  return [
    h(
      'b',
      flats === undefined || useOf(last.declaration)
        ? L(`Des logements en ${count} groupes.`, `Homes in ${count} groups.`)
        : L(
            `Un bâtiment de ${flats} logements, en ${count} groupes.`,
            `A building of ${flats} flats, in ${count} groups.`
          )
    ),
    L(
      ' Ces groupes sont ceux de l’étude. Chacun a ses températures et son DH, qui est celui d’un logement moyen.',
      ' The groups are those of the study. Each has its own temperatures and its own DH, which is that of an average home.'
    ),
    crossingWords(study)
  ]
}
/** Said beside a Cep that rests on more than this building: its plant serves others too. */
export function plantWords({ equipment }: OpenedStudy) {
  const others = (equipment?.onePlant?.buildings.length ?? 1) - 1
  if (!others) return ''
  return others === 1
    ? L(
        'Sa production de chaleur sert aussi un autre bâtiment du fichier. Nous calculons les deux ensemble, et chacun garde son Cep.',
        'Its heating plant also serves another building of the file. We calculate both together, and each keeps its own Cep.'
      )
    : L(
        `Sa production de chaleur sert aussi ${others} autres bâtiments du fichier. Nous les calculons tous ensemble, et chacun garde son Cep.`,
        `Its heating plant also serves ${others} other buildings of the file. We calculate them all together, and each keeps its own Cep.`
      )
}
/** The groups of a building without homes, and with our DH beside it how that counts and on how little it rests. */
function groupsWithoutHomes({ last: { declaration }, parts, equipment }: OpenedStudy) {
  const { title } = useWords(declaration)!,
    count = parts!.length
  return [
    h('b', title.slice(0, -1) + L(`, en ${count} groupes.`, `, in ${count} groups.`)),
    L(
      ' Ces groupes sont ceux de l’étude. Chacun a ses températures et son DH. ',
      ' The groups are those of the study. Each has its own temperatures and its own DH. '
    ),
    equipment?.blocked.dh.length ? '' : `${howDhCounts(declaration)} ${comparedOf(declaration, 'dh')?.few}`
  ]
}
/** What the parts are, for who sees several figures of one building. */
export function partsWords(study: OpenedStudy) {
  if (withoutHomes(study.last.declaration)) return groupsWithoutHomes(study)
  if (divisionOf(study.last.declaration) === 'groups') return groupsWords(study)
  const [a, b] = [homesIn(study, 0), homesIn(study, 1)],
    all = flatsOf(study.last.declaration),
    some = L(a > 1 ? a + ' logements' : 'un logement', a > 1 ? a + ' flats' : 'one flat'),
    others = L(b > 1 ? `les ${b} autres` : 'l’autre', b > 1 ? `the ${b} others` : 'the other one'),
    // With the windows open air can cross flats that it does not cross in winter.
    inSummer = zoneOf(study, 1).groups[0].surventilationTraversant === true
  return [
    h(
      'b',
      useOf(study.last.declaration)
        ? L(`${all} logements, en deux parties.`, `${all} flats, in two parts.`)
        : L(`Un bâtiment de ${all} logements, en deux parties.`, `A building of ${all} flats, in two parts.`)
    ),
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
