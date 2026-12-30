// The uses of a building without homes that the page shows, from a study: offices, schools, canteens, sports halls and higher education. All that
// is said of one use and not of the others stands in this record: a new use needs its words here and nothing else. What
// holds for each of them says « le bâtiment » and stands where it is said.
import { L } from './i18n.ts'
import { besideOf, isHomesAndOffices, usesOf } from './uses.ts'
import type { Figure } from './types.ts'

/** Annexe III, Tableau 4. */
export type UseWithoutHomes = 3 | 4 | 5 | 7 | 25 | 26 | 27
/** On how little the figures rest: `few` stands beside them, `far` has the amounts, for who asks why there are two. */
interface Compared {
  few: string
  far?: string
}
interface UseWords {
  /** The first words beside the figures of a study. */
  title: string
  /** In a list of buildings, and before a category. */
  kind: string
  /** After an area. */
  ofArea: string
  /** « d’une école primaire » */
  ofOne: string
  the: string
  of: string
  inside: string
  this: string
  /** Why an hour does not count, and in few words for the key of a picture. */
  assumedEmpty: string
  empty: string
  occupied: string
  /** Its rooms, as the method names them. */
  rooms: string
  /** Why it has its Bbio alone, whatever is declared. */
  bbioOnly?: string
  /** Why a study of it has its Bbio alone. Nothing for the uses whose equipment is read. */
  noYear?: string
  /** Why it has no Cep at all. Of offices only when they have several groups. Nothing where `bbioOnly` says it. */
  noCep?: string
  compared: Partial<Record<Figure, Compared>>
}
const notYet = (use: string, inEnglish: string) =>
  L(
    `Nous ne calculons encore que le Bbio ${use}. Le DH et le Cep suivent d’autres règles, qui ne sont pas encore dans le calcul.`,
    `We only calculate the Bbio ${inEnglish} so far. DH and Cep follow other rules, which are not in the calculation yet.`
  )
const envelopeAlone = (use: string, inEnglish: string) =>
  L(
    `D’une étude ${use}, l’Atelier ne calcule encore que le Bbio. Il ne lit pas encore les équipements dont dépendent le DH et le Cep.`,
    `Of a study ${inEnglish} the Atelier only calculates the Bbio so far. It does not read the equipment that DH and Cep depend on yet.`
  )
const cepNotYet = (use: string, inEnglish: string) =>
  L(
    `Nous ne calculons pas encore le Cep ${use} à partir d’une étude.`,
    `We do not calculate the Cep ${inEnglish} from a study yet.`
  )
/** No study of either kind of school was compared, and no file has shown how the kinds of rooms are numbered (AMB-471 and AMB-473). */
const noSchool = (): Compared => ({
  few: L(
    'Nous n’avons encore comparé notre calcul avec aucune étude d’école, de collège ou de lycée.',
    'We have not compared our calculation with any study of a school yet.'
  )
})
/** What both kinds of canteens have in common. No file has been seen at all (AMB-483 and AMB-504). */
const canteen = (): Omit<UseWords, 'title' | 'kind'> => ({
  ofArea: L('de cantine scolaire', 'of school canteen'),
  ofOne: L('d’une cantine scolaire', 'of a school canteen'),
  the: L('la cantine', 'the canteen'),
  of: L('de la cantine', 'of the canteen'),
  inside: L('dans la cantine', 'in the canteen'),
  this: L('cette cantine', 'this canteen'),
  assumedEmpty: L('cantine supposée vide', 'canteen assumed empty'),
  empty: L('cantine vide', 'empty canteen'),
  occupied: L('cantine occupée', 'canteen in use'),
  rooms: L('salle de restaurant, cuisine, locaux de service', 'dining room, kitchen, service rooms'),
  bbioOnly: notYet('des cantines scolaires', 'of school canteens'),
  compared: {
    bbio: {
      few: L(
        'Nous n’avons encore ouvert ni comparé aucune étude de cantine.',
        'We have not opened or compared any study of a canteen yet.'
      )
    }
  }
})
const words: Record<UseWithoutHomes, () => UseWords> = {
  3: () => ({
    title: L('Des bureaux.', 'Offices.'),
    kind: L('bureaux', 'offices'),
    ofArea: L('de bureaux', 'of offices'),
    ofOne: L('de bureaux', 'of offices'),
    the: L('les bureaux', 'the offices'),
    of: L('des bureaux', 'of the offices'),
    inside: L('dans les bureaux', 'in the offices'),
    this: L('ces bureaux', 'these offices'),
    assumedEmpty: L('bureaux supposés vides', 'offices assumed empty'),
    empty: L('bureaux vides', 'empty offices'),
    occupied: L('bureaux occupés', 'offices in use'),
    rooms: L('bureaux, salles de réunion, circulations, sanitaires', 'offices, meeting rooms, circulation, toilets'),
    noCep: cepNotYet('de bureaux en plusieurs groupes', 'of offices in several groups'),
    // The studies and their differences stand in docs/validation.md, "Offices, Bbio predicted first", "Offices, DH
    // predicted first", "An office, Cep predicted first", "More offices, Cep predicted first" and "An office with one machine, Cep predicted first".
    compared: {
      bbio: {
        few: L(
          'Nous n’avons comparé notre calcul qu’avec cinq études de bureaux. Dans l’une d’entre elles, un écart de froid de 18 % reste inexpliqué.',
          'We have compared our calculation with only five studies of offices. In one of them, a difference of 18% in cooling remains unexplained.'
        ),
        far: L(
          'Avec la météo officielle et les règles proches de l’officiel, notre Bbio est à moins de 2 % de celui des cinq études, et notre éclairage à moins de 3 %. Notre chauffage est jusqu’à 5 % plus bas, et notre froid jusqu’à 18 % plus haut. La règle sur la lumière du jour a été retenue après la lecture de leurs résultats. Selon le texte, l’éclairage de trois études est environ 20 % trop haut.',
          'With the official weather and the rules close to official, our Bbio is within 2% of that of the five studies, and our light within 3%. Our heating is up to 5% lower, and our cooling up to 18% higher. The rule for daylight was taken after their results were read. By the text, the light of three studies is about 20% too high.'
        )
      },
      dh: {
        few: L(
          'Nous n’avons comparé notre DH qu’avec cinq études de bureaux. Même avec la météo officielle, des écarts de 6 à 14 % restent inexpliqués dans trois d’entre elles.',
          'We have compared our DH with only five studies of offices. Even with the official weather, differences of 6 to 14% remain unexplained in three of them.'
        ),
        far: L(
          'Avec la météo officielle et les règles proches de l’officiel, notre DH est égal à celui d’une des cinq études, 9 % au-dessous dans une autre, et 6 et 14 % au-dessus dans deux autres. Dans la cinquième, il n’y a presque pas de DH, chez nous comme dans ses fichiers. Selon le texte, l’écart le plus grand est de 46 %.',
          'With the official weather and the rules close to official, our DH equals that of one of the five studies, is 9% below it in another, and 6 and 14% above it in two others. The fifth has almost no DH, in our calculation as in its files. By the text the largest difference is 46%.'
        )
      },
      cep: {
        few: L(
          'Nous n’avons comparé notre Cep qu’avec cinq études de bureaux. Même avec la météo officielle, des écarts de 8 % restent inexpliqués dans deux d’entre elles.',
          'We have compared our Cep with only five studies of offices. Even with the official weather, differences of 8% remain unexplained in two of them.'
        ),
        far: L(
          'Avec la météo officielle, notre Cep est de 3 à 4 % au-dessus de celui de deux des cinq études. Dans la troisième, qui a du froid, il est 2 % au-dessous : nous y comptons 6 % de chauffage en moins et 15 % de froid en plus. Dans la quatrième, sur un réseau de chaleur, notre Cep est 8 % au-dessous : nous y comptons 18 % de chaleur du réseau en moins et 15 % d’éclairage en plus, et notre Cep,nr est 9 % au-dessus. Dans la cinquième, avec des ventilo-convecteurs, il est 8 % au-dessus : nous y comptons 31 % d’éclairage et 20 % de froid en plus.',
          'With the official weather, our Cep is 3 to 4% above that of two of the five studies. In the third, which has cooling, it is 2% below: there we count 6% less heating and 15% more cooling. In the fourth, on a heat network, our Cep is 8% below: there we count 18% less heat from the network and 15% more light, and our Cep,nr is 9% above it. In the fifth, with fan coils, it is 8% above: there we count 31% more light and 20% more cooling.'
        )
      }
    }
  }),
  4: () => ({
    title: L('Une école primaire.', 'A primary school.'),
    kind: L('école primaire', 'primary school'),
    ofArea: L('d’école primaire', 'of primary school'),
    ofOne: L('d’une école primaire', 'of a primary school'),
    the: L('l’école', 'the school'),
    of: L('de l’école', 'of the school'),
    inside: L('dans l’école', 'in the school'),
    this: L('cette école', 'this school'),
    assumedEmpty: L('école supposée vide', 'school assumed empty'),
    empty: L('école vide', 'empty school'),
    occupied: L('école occupée', 'school in use'),
    rooms: L(
      'bureaux, circulations, salles de classe, salles de réunion, salles de repos, sanitaires',
      'offices, circulation, classrooms, meeting rooms, rest rooms, toilets'
    ),
    noYear: envelopeAlone('d’école', 'of a school'),
    noCep: cepNotYet('des écoles', 'of schools'),
    compared: { bbio: noSchool() }
  }),
  5: () => ({
    title: L('Un collège ou un lycée.', 'A secondary school.'),
    kind: L('collège ou lycée', 'secondary school'),
    ofArea: L('de collège ou de lycée', 'of secondary school'),
    ofOne: L('d’un collège ou d’un lycée', 'of a secondary school'),
    the: L('l’établissement', 'the school'),
    of: L('de l’établissement', 'of the school'),
    inside: L('dans l’établissement', 'in the school'),
    this: L('cet établissement', 'this school'),
    assumedEmpty: L('établissement supposé vide', 'school assumed empty'),
    empty: L('établissement vide', 'empty school'),
    occupied: L('établissement occupé', 'school in use'),
    rooms: L(
      'bureaux, circulations, salles de classe, salles de réunion, centre de documentation, salles des professeurs, salles informatiques, salles de conférence, sanitaires',
      'offices, circulation, classrooms, meeting rooms, library, staff rooms, computer rooms, conference rooms, toilets'
    ),
    noYear: envelopeAlone('de collège ou de lycée', 'of a secondary school'),
    noCep: cepNotYet('des collèges et des lycées', 'of secondary schools'),
    compared: { bbio: noSchool() }
  }),
  7: () => ({
    title: L('Un bâtiment d’enseignement supérieur ou de recherche.', 'A building for higher education or research.'),
    kind: L('enseignement supérieur', 'higher education'),
    ofArea: L('d’enseignement supérieur', 'of higher education'),
    ofOne: L('d’un bâtiment d’enseignement supérieur', 'of a building for higher education'),
    the: L('le bâtiment', 'the building'),
    of: L('du bâtiment', 'of the building'),
    inside: L('dans le bâtiment', 'in the building'),
    this: L('ce bâtiment', 'this building'),
    assumedEmpty: L('bâtiment supposé vide', 'building assumed empty'),
    empty: L('bâtiment vide', 'empty building'),
    occupied: L('bâtiment occupé', 'building in use'),
    rooms: L(
      'bureaux, circulations, salles de cours, bibliothèque, amphithéâtres, salles informatiques, salles de réunion, sanitaires',
      'offices, circulation, classrooms, library, lecture halls, computer rooms, meeting rooms, toilets'
    ),
    noCep: L(
      'L’Atelier ne calcule pas encore le Cep d’un bâtiment d’enseignement supérieur à partir d’une étude. Dans la seule étude que nous avons comparée, notre bibliothèque de calcul le donne à moins de 1 % de celui du fichier.',
      'The Atelier does not calculate the Cep of a building for higher education from a study yet. In the only study that we compared, our calculation library gives it within 1% of that of the file.'
    ),
    // docs/validation.md, "A building for higher education, Bbio predicted first" and "… DH predicted first".
    compared: {
      bbio: {
        few: L(
          'Nous n’avons comparé notre calcul qu’avec une seule étude d’enseignement supérieur. Le Bbio y est presque égal, en partie par hasard : le chauffage y est trop bas et le froid trop haut.',
          'We have compared our calculation with only one study of higher education. The Bbio is almost equal there, partly by chance: the heating is too low and the cooling too high.'
        ),
        far: L(
          'Avec la météo officielle et les règles proches de l’officiel, notre Bbio et notre éclairage sont à environ 1 % de ceux de cette étude. Notre chauffage y est 3 % plus bas et notre froid 12 % plus haut.',
          'With the official weather and the rules close to official, our Bbio and our light are within about 1% of those of this study. Our heating is 3% lower there and our cooling 12% higher.'
        )
      },
      dh: {
        few: L(
          'Nous n’avons comparé notre DH qu’avec une seule étude d’enseignement supérieur. Avec la météo officielle, il est 9 % au-dessus du sien dans un groupe et 16 % dans l’autre, et ces écarts restent inexpliqués.',
          'We have compared our DH with only one study of higher education. With the official weather, ours is 9% higher in one group and 16% in the other, and these differences remain unexplained.'
        ),
        far: L(
          'Avec la météo officielle, notre DH est 9 % au-dessus de celui de cette étude dans un groupe et 16 % dans l’autre. Ces écarts restent inexpliqués.',
          'With the official weather, our DH is 9% above that of this study in one group and 16% in the other. These differences remain unexplained.'
        )
      }
    }
  }),
  26: () => ({
    title: L('Une cantine scolaire.', 'A school canteen.'),
    kind: L('cantine scolaire', 'school canteen'),
    ...canteen()
  }),
  27: () => ({
    title: L('Une cantine scolaire de trois repas par jour.', 'A school canteen with three meals a day.'),
    kind: L('cantine scolaire, 3 repas par jour', 'school canteen, 3 meals a day'),
    ...canteen()
  }),
  25: () => ({
    title: L('Un gymnase.', 'A sports hall.'),
    kind: L('gymnase', 'sports hall'),
    ofArea: L('de gymnase', 'of sports hall'),
    ofOne: L('d’un gymnase', 'of a sports hall'),
    the: L('le gymnase', 'the sports hall'),
    of: L('du gymnase', 'of the sports hall'),
    inside: L('dans le gymnase', 'in the sports hall'),
    this: L('ce gymnase', 'this sports hall'),
    assumedEmpty: L('gymnase supposé vide', 'sports hall assumed empty'),
    empty: L('gymnase vide', 'empty sports hall'),
    occupied: L('gymnase occupé', 'sports hall in use'),
    rooms: L(
      'circulations, salle de sport, locaux de service, sanitaires et vestiaires, douches',
      'circulation, sports hall, service rooms, toilets and changing rooms, showers'
    ),
    bbioOnly: notYet('des gymnases', 'of sports halls'),
    compared: {
      bbio: {
        few: L(
          'Nous n’avons encore ouvert ni comparé aucune étude de gymnase.',
          'We have not opened or compared any study of a sports hall yet.'
        )
      }
    }
  })
}
interface Zoned {
  officeEquipment?: unknown
  building?: { zones?: readonly { usage?: number; groups?: readonly unknown[] }[] }
}
const isKnown = (usage: number | undefined): usage is UseWithoutHomes => usage !== undefined && usage in words
/** The words for a usage code. Nothing for homes. */
export const wordsOfUsage = (usage: number | undefined) => (isKnown(usage) ? words[usage]() : undefined)
const zonesOf = (house: unknown) => (house as Zoned | undefined)?.building?.zones
/** The words for a building without homes. Nothing for a house or flats. */
export const useWords = (house: unknown) => wordsOfUsage(zonesOf(house)?.[0]?.usage)
/** Whether a declaration has no homes. Nothing of a home may be said of it. */
export const withoutHomes = (house: unknown) => isKnown(zonesOf(house)?.[0]?.usage)
const inGroups = (house: unknown) => zonesOf(house)?.some(({ groups }) => (groups?.length ?? 1) > 1) === true
const isOffices = (house: unknown) => zonesOf(house)?.[0]?.usage === 3
/** Why a building has its Bbio alone, also when its equipment is declared: a canteen, a sports hall, or uses together of which no more is calculated (AMB-506). */
export const whyBbioOnly = (house: unknown) =>
  besideOf(house) && !isHomesAndOffices(usesOf(house))
    ? L(
        'Nous ne calculons encore que le Bbio d’un bâtiment qui réunit ces usages. Son DH et son Cep ne sont pas encore dans le calcul.',
        'We only calculate the Bbio of a building with these uses together so far. Its DH and Cep are not in the calculation yet.'
      )
    : useWords(house)?.bbioOnly
/** Why only the Bbio of a building can be calculated, whatever its study describes. Nothing when that depends on the equipment, or when it is declared. */
export const whyBbioAlone = (house: unknown) =>
  whyBbioOnly(house) ?? ((house as Zoned | undefined)?.officeEquipment ? undefined : useWords(house)?.noYear)
/** Why a building without homes has no Cep, whatever its equipment is. Nothing when that depends on the equipment. */
export const whyNoCep = (house: unknown) =>
  whyBbioOnly(house) ?? (isOffices(house) && !inGroups(house) ? undefined : useWords(house)?.noCep)
/** Whether its DH follows the published text with both choices of the rules (AMB-485). */
export const hasDhByText = (house: unknown) => withoutHomes(house) && !isOffices(house) && !whyBbioOnly(house)
/** No study of offices in several groups was compared, for either figure (AMB-470 and AMB-481). */
const noGroups = (): Compared => ({
  few: L(
    'Nous n’avons encore comparé notre calcul avec aucune étude de bureaux en plusieurs groupes.',
    'We have not compared our calculation with any study of offices in several groups yet.'
  )
})
/** On how little the figures of a building without homes rest. */
export const comparedOf = (house: unknown, fig: Figure): Compared | undefined => {
  if (isOffices(house) && inGroups(house)) return fig === 'cep' ? undefined : noGroups()
  return useWords(house)?.compared[fig]
}
