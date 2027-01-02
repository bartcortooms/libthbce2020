// The uses of a building without homes that the page shows, from a study: offices, schools, restaurants, shops, libraries, crèches, changing rooms, hotels and health establishments by day, airports, industry, canteens, sports halls and higher education. All that
// is said of one use and not of the others stands in this record: a new use needs its words here and nothing else. What
// holds for each of them says « le bâtiment » and stands where it is said.
import { L } from './i18n.ts'
import type { Figure } from './types.ts'

/** Annexe III, Tableau 4. */
export type UseWithoutHomes =
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18
  | 19
  | 20
  | 21
  | 22
  | 23
  | 24
  | 25
  | 26
  | 27
  | 28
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
  /** With its area: « 100 m² de commerce ». */
  sized: (area: string) => string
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
  /** What is said of its other appliances, where it is not what holds for offices. */
  appliances?: string
  compared: Partial<Record<Figure, Compared>>
}
/** No study of either kind of school was compared, and no file has shown how the kinds of rooms are numbered (AMB-471 and AMB-473). */
const noSchool = (): Compared => ({
  few: L(
    'Nous n’avons encore comparé notre calcul avec aucune étude d’école, de collège ou de lycée.',
    'We have not compared our calculation with any study of a school yet.'
  )
})
/** No file of a canteen has been seen at all (AMB-483, AMB-504, AMB-646 and AMB-642). */
const noCanteen = (): Compared => ({
  few: L(
    'Nous n’avons encore ouvert ni comparé aucune étude de cantine.',
    'We have not opened or compared any study of a canteen yet.'
  )
})
/** Nor of a restaurant (AMB-662 and AMB-663). */
const noRestaurant = (): Compared => ({
  few: L(
    'Nous n’avons encore ouvert ni comparé aucune étude de restaurant.',
    'We have not opened or compared any study of a restaurant yet.'
  )
})
/** Nor of a sports hall (AMB-500, AMB-504, AMB-643, AMB-644 and AMB-662). */
const noHall = (): Compared => ({
  few: L(
    'Nous n’avons encore ouvert ni comparé aucune étude de gymnase.',
    'We have not opened or compared any study of a sports hall yet.'
  )
})
/** Nor of a use that stands in the text alone (AMB-664, AMB-666, AMB-668 and AMB-670). */
const noStudyOf = (fr: string, en: string): UseWords['compared'] => {
  const found = {
    few: L(
      `Nous n’avons encore ouvert ni comparé aucune étude ${fr}.`,
      `We have not opened or compared any study of ${en} yet.`
    )
  }
  return { bbio: found, dh: found, cep: found }
}
/** What both kinds of canteens have in common. */
const canteen = (): Omit<UseWords, 'title' | 'kind'> => ({
  sized: area => L(`${area} de cantine scolaire`, `a school canteen of ${area}`),
  ofOne: L('d’une cantine scolaire', 'of a school canteen'),
  the: L('la cantine', 'the canteen'),
  of: L('de la cantine', 'of the canteen'),
  inside: L('dans la cantine', 'in the canteen'),
  this: L('cette cantine', 'this canteen'),
  assumedEmpty: L('cantine supposée vide', 'canteen assumed empty'),
  empty: L('cantine vide', 'empty canteen'),
  occupied: L('cantine occupée', 'canteen in use'),
  rooms: L('salle de restaurant, cuisine, locaux de service', 'dining room, kitchen, service rooms'),
  appliances: L(
    'Fours, plaques, frigos et lave-vaisselle ne sont comptés ni ici ni dans le Cep. La méthode ne compte pas non plus leur chaleur.',
    'Ovens, hobs, fridges and dishwashers are counted neither here nor in Cep. The method does not count their heat either.'
  ),
  compared: { bbio: noCanteen(), dh: noCanteen(), cep: noCanteen() }
})
/** What the four kinds of restaurants have in common. Their rooms and appliances are those of a canteen. */
const restaurant = (): Omit<UseWords, 'title' | 'kind'> => ({
  ...canteen(),
  sized: area => L(`${area} de restaurant`, `a restaurant of ${area}`),
  ofOne: L('d’un restaurant', 'of a restaurant'),
  the: L('le restaurant', 'the restaurant'),
  of: L('du restaurant', 'of the restaurant'),
  inside: L('dans le restaurant', 'in the restaurant'),
  this: L('ce restaurant', 'this restaurant'),
  assumedEmpty: L('restaurant supposé vide', 'restaurant assumed empty'),
  empty: L('restaurant vide', 'empty restaurant'),
  occupied: L('restaurant occupé', 'restaurant in use'),
  compared: { bbio: noRestaurant(), dh: noRestaurant(), cep: noRestaurant() }
})
/** What both kinds of sports halls have in common: their rooms. */
const hall = (): Pick<UseWords, 'rooms' | 'appliances' | 'compared'> => ({
  rooms: L(
    'circulations, salle de sport, locaux de service, sanitaires et vestiaires, douches',
    'circulation, sports hall, service rooms, toilets and changing rooms, showers'
  ),
  appliances: L(
    'Le tableau de score, la sonorisation et les autres appareils ne sont comptés ni ici ni dans le Cep. La méthode ne compte pas non plus leur chaleur.',
    'The scoreboard, the sound system and other appliances are counted neither here nor in Cep. The method does not count their heat either.'
  ),
  compared: { bbio: noHall(), dh: noHall(), cep: noHall() }
})
const words: Record<UseWithoutHomes, () => UseWords> = {
  3: () => ({
    title: L('Des bureaux.', 'Offices.'),
    kind: L('bureaux', 'offices'),
    sized: area => L(`${area} de bureaux`, `${area} of offices`),
    ofOne: L('de bureaux', 'of offices'),
    the: L('les bureaux', 'the offices'),
    of: L('des bureaux', 'of the offices'),
    inside: L('dans les bureaux', 'in the offices'),
    this: L('ces bureaux', 'these offices'),
    assumedEmpty: L('bureaux supposés vides', 'offices assumed empty'),
    empty: L('bureaux vides', 'empty offices'),
    occupied: L('bureaux occupés', 'offices in use'),
    rooms: L('bureaux, salles de réunion, circulations, sanitaires', 'offices, meeting rooms, circulation, toilets'),
    // The studies and their differences stand in docs/validation.md, "Offices, Bbio predicted first", "Offices, DH
    // predicted first", "An office, Cep predicted first", "More offices, Cep predicted first" and "An office with one machine, Cep predicted first".
    // Those of today stand in "Offices and higher education with version 0.27.0".
    compared: {
      bbio: {
        few: L(
          'Nous n’avons comparé notre calcul qu’avec six études de bureaux. Dans l’une d’entre elles, un écart de froid de 19 % reste inexpliqué.',
          'We have compared our calculation with only six studies of offices. In one of them, a difference of 19% in cooling remains unexplained.'
        ),
        far: L(
          'Avec la météo officielle et les règles proches de l’officiel, notre Bbio est à moins de 2 % de celui des six études, et notre éclairage à moins de 3 %. Notre chauffage est jusqu’à 4 % plus bas. Notre froid est à moins de 3 % du leur dans cinq études, et 19 % plus haut dans la sixième. Les règles sur la lumière du jour et sur le début du froid ont été retenues après la lecture de leurs résultats. Selon le texte, l’éclairage de trois études est environ 20 % trop haut.',
          'With the official weather and the rules close to official, our Bbio is within 2% of that of the six studies, and our light within 3%. Our heating is up to 4% lower. Our cooling is within 3% of theirs in five studies, and 19% higher in the sixth. The rules for daylight and for the start of cooling were taken after their results were read. By the text, the light of three studies is about 20% too high.'
        )
      },
      dh: {
        few: L(
          'Nous n’avons comparé notre DH qu’avec six études de bureaux. Avec la météo officielle et les règles proches de l’officiel, il est à moins de 1 % du leur, mais ces règles ont été retenues après la lecture des résultats de cinq d’entre elles.',
          'We have compared our DH with only six studies of offices. With the official weather and the rules close to official, ours is within 1% of theirs, but these rules were taken after the results of five of them were read.'
        ),
        far: L(
          'Notre DH est à moins de 1 % de celui de cinq des six études. Dans la sixième, il n’y a presque pas de DH, chez nous comme dans ses fichiers. Selon le texte, l’écart le plus grand est de 46 %.',
          'Our DH is within 1% of that of five of the six studies. The sixth has almost no DH, in our calculation as in its files. By the text the largest difference is 46%.'
        )
      },
      cep: {
        few: L(
          'Nous n’avons comparé notre Cep qu’avec six études de bureaux. Même avec la météo officielle, il reste 10 % trop bas dans l’une d’entre elles, qui est sur un réseau de chaleur.',
          'We have compared our Cep with only six studies of offices. Even with the official weather, it is still 10% too low in one of them, which is on a heat network.'
        ),
        far: L(
          'Avec la météo officielle et les règles proches de l’officiel, notre Cep est à moins de 3 % de celui de cinq des six études. Dans la sixième, nous comptons 17 % de chaleur du réseau en moins. Son fichier vient d’une version plus ancienne du logiciel officiel, qui semble arrêter la récupération de chaleur quand elle gèle : cela expliquerait la plus grande partie de l’écart. Selon le texte, l’écart de son Cep n’est que de 8 %, parce qu’un éclairage trop haut cache une partie de cette chaleur manquante. Là où il y a du froid, nous en comptons jusqu’à 3 % de plus. Les règles sur la lumière du jour et sur le début du froid ont été retenues après la lecture de ces résultats.',
          'With the official weather and the rules close to official, our Cep is within 3% of that of five of the six studies. In the sixth we count 17% less heat from the network. Its file comes from an older version of the official program, which seems to stop the heat recovery when it freezes: this would explain most of the difference. By the text its Cep is only 8% too low, because too much light hides a part of that missing heat. Where there is cooling, we count up to 3% more of it. The rules for daylight and for the start of cooling were taken after these results were read.'
        )
      }
    }
  }),
  4: () => ({
    title: L('Une école primaire.', 'A primary school.'),
    kind: L('école primaire', 'primary school'),
    sized: area => L(`${area} d’école primaire`, `a primary school of ${area}`),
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
    compared: { bbio: noSchool(), dh: noSchool(), cep: noSchool() }
  }),
  5: () => ({
    title: L('Un collège ou un lycée.', 'A secondary school.'),
    kind: L('collège ou lycée', 'secondary school'),
    sized: area => L(`${area} de collège ou de lycée`, `a secondary school of ${area}`),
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
    compared: { bbio: noSchool(), dh: noSchool(), cep: noSchool() }
  }),
  7: () => ({
    title: L('Un bâtiment d’enseignement supérieur ou de recherche.', 'A building for higher education or research.'),
    kind: L('enseignement supérieur', 'higher education'),
    sized: area => L(`${area} d’enseignement supérieur`, `a building of ${area} for higher education`),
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
    // docs/validation.md, "A building for higher education, Bbio predicted first" "… DH predicted first" and "… Cep predicted first".
    compared: {
      bbio: {
        few: L(
          'Nous n’avons comparé notre calcul qu’avec une seule étude d’enseignement supérieur. Le Bbio y est presque égal, en partie par hasard : le chauffage y est trop bas et le froid trop haut.',
          'We have compared our calculation with only one study of higher education. The Bbio is almost equal there, partly by chance: the heating is too low and the cooling too high.'
        ),
        far: L(
          'Avec la météo officielle et les règles proches de l’officiel, notre Bbio et notre éclairage sont à environ 1 % de ceux de la seule étude d’enseignement supérieur que nous avons comparée. Notre chauffage y est 2 % plus bas et notre froid 6 % plus haut.',
          'With the official weather and the rules close to official, our Bbio and our light are within about 1% of those of the only study of higher education that we have compared. Our heating is 2% lower there and our cooling 6% higher.'
        )
      },
      dh: {
        few: L(
          'Nous n’avons comparé notre DH qu’avec une seule étude d’enseignement supérieur. Avec la météo officielle et les règles proches de l’officiel, il est à moins de 1 % du sien dans un groupe et 5 % au-dessus dans l’autre. Cet écart n’est expliqué qu’en partie.',
          'We have compared our DH with only one study of higher education. With the official weather and the rules close to official, ours is within 1% in one group and 5% higher in the other. This difference is explained only in part.'
        ),
        far: L(
          'Selon le texte, notre DH est 9 % au-dessus de celui de la seule étude d’enseignement supérieur que nous avons comparée dans un groupe, et 16 % au-dessus dans l’autre.',
          'By the text, our DH is 9% above that of the only study of higher education that we have compared in one group, and 16% above it in the other.'
        )
      },
      cep: {
        few: L(
          'Nous n’avons comparé notre Cep qu’avec une seule étude d’enseignement supérieur. Avec la météo officielle et les règles proches de l’officiel, il est 2 % au-dessus du sien.',
          'We have compared our Cep with only one study of higher education. With the official weather and the rules close to official, ours is 2% higher.'
        ),
        far: L(
          'Avec la météo officielle et les règles proches de l’officiel, notre chauffage, notre eau chaude et notre éclairage sont à environ 2 % de ceux de la seule étude d’enseignement supérieur que nous avons comparée, et notre froid est 6 % plus haut. Elle n’a qu’un bâtiment et une seule machine : elle ne dit rien des autres équipements.',
          'With the official weather and the rules close to official, our heating, hot water and light are within about 2% of those of the only study of higher education that we have compared, and our cooling is 6% higher. It has only one building and one machine: it says nothing about other equipment.'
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
    sized: area => L(`${area} de gymnase`, `a sports hall of ${area}`),
    ofOne: L('d’un gymnase', 'of a sports hall'),
    the: L('le gymnase', 'the sports hall'),
    of: L('du gymnase', 'of the sports hall'),
    inside: L('dans le gymnase', 'in the sports hall'),
    this: L('ce gymnase', 'this sports hall'),
    assumedEmpty: L('gymnase supposé vide', 'sports hall assumed empty'),
    empty: L('gymnase vide', 'empty sports hall'),
    occupied: L('gymnase occupé', 'sports hall in use'),
    ...hall()
  }),
  13: () => ({
    title: L('Un restaurant ouvert en continu.', 'A restaurant that is open all day.'),
    kind: L('restaurant en continu, 18 heures par jour', 'restaurant, open 18 hours a day'),
    ...restaurant()
  }),
  14: () => ({
    title: L(
      'Un restaurant d’un repas par jour, cinq jours sur sept.',
      'A restaurant with one meal a day, five days a week.'
    ),
    kind: L('restaurant, 1 repas par jour, 5 jours sur 7', 'restaurant, 1 meal a day, 5 days a week'),
    ...restaurant()
  }),
  15: () => ({
    title: L('Un restaurant de deux repas par jour, tous les jours.', 'A restaurant with two meals a day, every day.'),
    kind: L('restaurant, 2 repas par jour, 7 jours sur 7', 'restaurant, 2 meals a day, 7 days a week'),
    ...restaurant()
  }),
  16: () => ({
    title: L(
      'Un restaurant de deux repas par jour, six jours sur sept.',
      'A restaurant with two meals a day, six days a week.'
    ),
    kind: L('restaurant, 2 repas par jour, 6 jours sur 7', 'restaurant, 2 meals a day, 6 days a week'),
    ...restaurant()
  }),
  17: () => ({
    title: L('Un commerce.', 'A shop.'),
    kind: L('commerce', 'shop'),
    sized: area => L(`${area} de commerce`, `a shop of ${area}`),
    ofOne: L('d’un commerce', 'of a shop'),
    the: L('le commerce', 'the shop'),
    of: L('du commerce', 'of the shop'),
    inside: L('dans le commerce', 'in the shop'),
    this: L('ce commerce', 'this shop'),
    assumedEmpty: L('commerce supposé vide', 'shop assumed empty'),
    empty: L('commerce vide', 'empty shop'),
    occupied: L('commerce occupé', 'shop in use'),
    rooms: L(
      'aires de vente de plus et de moins de 300 m², circulations et accueil, locaux de service, sanitaires, douches',
      'sales areas above and below 300 m², circulation and reception, service rooms, toilets, showers'
    ),
    appliances: L(
      'Caisses, vitrines, meubles froids et autres appareils ne sont comptés ni ici ni dans le Cep. La méthode suppose seulement leur chaleur : 8 W/m² dans les aires de vente et l’accueil aux heures d’ouverture.',
      'Tills, display cases, chilled cabinets and other appliances are counted neither here nor in Cep. The method only assumes their heat: 8 W/m² in the sales areas and the reception in opening hours.'
    ),
    compared: noStudyOf('de commerce', 'a shop')
  }),
  6: () => ({
    title: L('Une médiathèque.', 'A library.'),
    kind: L('médiathèque', 'library'),
    sized: area => L(`${area} de médiathèque`, `a library of ${area}`),
    ofOne: L('d’une médiathèque', 'of a library'),
    the: L('la médiathèque', 'the library'),
    of: L('de la médiathèque', 'of the library'),
    inside: L('dans la médiathèque', 'in the library'),
    this: L('cette médiathèque', 'this library'),
    assumedEmpty: L('médiathèque supposée vide', 'library assumed empty'),
    empty: L('médiathèque vide', 'empty library'),
    occupied: L('médiathèque occupée', 'library in use'),
    rooms: L(
      'centre de documentation, bureaux, salles de réunion, salles multifonctions, circulations, locaux de service, sanitaires',
      'reading rooms, offices, meeting rooms, multi-purpose rooms, circulation, service rooms, toilets'
    ),
    compared: noStudyOf('de médiathèque', 'a library')
  }),
  12: () => ({
    title: L('Une crèche.', 'A crèche.'),
    kind: L('crèche', 'crèche'),
    sized: area => L(`${area} de crèche`, `a crèche of ${area}`),
    ofOne: L('d’une crèche', 'of a crèche'),
    the: L('la crèche', 'the crèche'),
    of: L('de la crèche', 'of the crèche'),
    inside: L('dans la crèche', 'in the crèche'),
    this: L('cette crèche', 'this crèche'),
    assumedEmpty: L('crèche supposée vide', 'crèche assumed empty'),
    empty: L('crèche vide', 'empty crèche'),
    occupied: L('crèche occupée', 'crèche in use'),
    rooms: L(
      'salles de jeux, salles de repos, bureaux, salles de réunion, circulations, sanitaires',
      'playrooms, rest rooms, offices, meeting rooms, circulation, toilets'
    ),
    compared: noStudyOf('de crèche', 'a crèche')
  }),
  8: () => ({
    title: L('Un hôtel de 0 à 2 étoiles, partie nuit.', 'A hotel of 0 to 2 stars, its night part.'),
    kind: L('hôtel de 0 à 2 étoiles, partie nuit', 'hotel of 0 to 2 stars, night part'),
    sized: area => L(`${area} d’hôtel, partie nuit`, `the night part of a hotel (${area})`),
    ofOne: L('d’un hôtel', 'of a hotel'),
    the: L('l’hôtel', 'the hotel'),
    of: L('de l’hôtel', 'of the hotel'),
    inside: L('dans l’hôtel', 'in the hotel'),
    this: L('cet hôtel', 'this hotel'),
    assumedEmpty: L('hôtel supposé vide', 'hotel assumed empty'),
    empty: L('hôtel vide', 'empty hotel'),
    occupied: L('hôtel occupé', 'hotel in use'),
    rooms: L('chambres, circulations, sanitaires, locaux de service', 'bedrooms, circulation, toilets, service rooms'),
    compared: noStudyOf('d’hôtel', 'a hotel')
  }),
  9: () => ({
    title: L('Un hôtel de 3 à 5 étoiles, partie nuit.', 'A hotel of 3 to 5 stars, its night part.'),
    kind: L('hôtel de 3 à 5 étoiles, partie nuit', 'hotel of 3 to 5 stars, night part'),
    sized: area => L(`${area} d’hôtel, partie nuit`, `the night part of a hotel (${area})`),
    ofOne: L('d’un hôtel', 'of a hotel'),
    the: L('l’hôtel', 'the hotel'),
    of: L('de l’hôtel', 'of the hotel'),
    inside: L('dans l’hôtel', 'in the hotel'),
    this: L('cet hôtel', 'this hotel'),
    assumedEmpty: L('hôtel supposé vide', 'hotel assumed empty'),
    empty: L('hôtel vide', 'empty hotel'),
    occupied: L('hôtel occupé', 'hotel in use'),
    rooms: L('chambres, circulations, sanitaires, locaux de service', 'bedrooms, circulation, toilets, service rooms'),
    compared: noStudyOf('d’hôtel', 'a hotel')
  }),
  10: () => ({
    title: L('Un hôtel de 0 à 2 étoiles, partie jour.', 'A hotel of 0 to 2 stars, its day part.'),
    kind: L('hôtel de 0 à 2 étoiles, partie jour', 'hotel of 0 to 2 stars, day part'),
    sized: area => L(`${area} d’hôtel, partie jour`, `the day part of a hotel (${area})`),
    ofOne: L('d’un hôtel', 'of a hotel'),
    the: L('l’hôtel', 'the hotel'),
    of: L('de l’hôtel', 'of the hotel'),
    inside: L('dans l’hôtel', 'in the hotel'),
    this: L('cet hôtel', 'this hotel'),
    assumedEmpty: L('hôtel supposé vide', 'hotel assumed empty'),
    empty: L('hôtel vide', 'empty hotel'),
    occupied: L('hôtel occupé', 'hotel in use'),
    rooms: L(
      'bureaux, circulations, sanitaires, salle des petits déjeuners',
      'offices, circulation, toilets, breakfast room'
    ),
    compared: noStudyOf('d’hôtel', 'a hotel')
  }),
  11: () => ({
    title: L('Un hôtel de 3 à 5 étoiles, partie jour.', 'A hotel of 3 to 5 stars, its day part.'),
    kind: L('hôtel de 3 à 5 étoiles, partie jour', 'hotel of 3 to 5 stars, day part'),
    sized: area => L(`${area} d’hôtel, partie jour`, `the day part of a hotel (${area})`),
    ofOne: L('d’un hôtel', 'of a hotel'),
    the: L('l’hôtel', 'the hotel'),
    of: L('de l’hôtel', 'of the hotel'),
    inside: L('dans l’hôtel', 'in the hotel'),
    this: L('cet hôtel', 'this hotel'),
    assumedEmpty: L('hôtel supposé vide', 'hotel assumed empty'),
    empty: L('hôtel vide', 'empty hotel'),
    occupied: L('hôtel occupé', 'hotel in use'),
    rooms: L(
      'bureaux, circulations, sanitaires, salle des petits déjeuners, salles de séminaires, bar',
      'offices, circulation, toilets, breakfast room, seminar rooms, bar'
    ),
    compared: noStudyOf('d’hôtel', 'a hotel')
  }),
  19: () => ({
    title: L('Un établissement sanitaire avec hébergement.', 'A care home.'),
    kind: L('établissement sanitaire avec hébergement', 'care home'),
    sized: area => L(`${area} d’établissement sanitaire avec hébergement`, `a care home of ${area}`),
    ofOne: L('d’un établissement sanitaire avec hébergement', 'of a care home'),
    the: L('l’établissement', 'the care home'),
    of: L('de l’établissement', 'of the care home'),
    inside: L('dans l’établissement', 'in the care home'),
    this: L('cet établissement', 'this care home'),
    assumedEmpty: L('établissement supposé vide', 'building assumed empty'),
    empty: L('établissement vide', 'empty building'),
    occupied: L('établissement occupé', 'building in use'),
    rooms: L(
      'chambres, salles communes, bureaux, circulations, sanitaires, locaux de service',
      'bedrooms, common rooms, offices, circulation, toilets, service rooms'
    ),
    compared: noStudyOf('d’établissement sanitaire avec hébergement', 'a care home')
  }),
  20: () => ({
    title: L('Un établissement de santé, partie nuit.', 'A health establishment, its night part.'),
    kind: L('établissement de santé, partie nuit', 'health establishment, night part'),
    sized: area =>
      L(`${area} d’établissement de santé, partie nuit`, `the night part of a health establishment (${area})`),
    ofOne: L('d’un établissement de santé', 'of a health establishment'),
    the: L('l’établissement de santé', 'the health establishment'),
    of: L('de l’établissement de santé', 'of the health establishment'),
    inside: L('dans l’établissement de santé', 'in the health establishment'),
    this: L('cet établissement de santé', 'this health establishment'),
    assumedEmpty: L('établissement supposé vide', 'building assumed empty'),
    empty: L('établissement vide', 'empty building'),
    occupied: L('établissement occupé', 'building in use'),
    rooms: L(
      'chambres, salles de soins, salles d’attente et de consultation, bureaux, aire de production, circulations, sanitaires, douches',
      'bedrooms, care rooms, waiting and consulting rooms, offices, production area, circulation, toilets, showers'
    ),
    compared: noStudyOf('d’établissement de santé', 'a health establishment')
  }),
  21: () => ({
    title: L('Un établissement de santé, partie jour.', 'A health establishment, its day part.'),
    kind: L('établissement de santé, partie jour', 'health establishment, day part'),
    sized: area =>
      L(`${area} d’établissement de santé, partie jour`, `the day part of a health establishment (${area})`),
    ofOne: L('d’un établissement de santé', 'of a health establishment'),
    the: L('l’établissement de santé', 'the health establishment'),
    of: L('de l’établissement de santé', 'of the health establishment'),
    inside: L('dans l’établissement de santé', 'in the health establishment'),
    this: L('cet établissement de santé', 'this health establishment'),
    assumedEmpty: L('établissement supposé vide', 'building assumed empty'),
    empty: L('établissement vide', 'empty building'),
    occupied: L('établissement occupé', 'building in use'),
    rooms: L(
      'salles d’attente et de consultation, bureaux, salles de réunion, aire de production, circulations, sanitaires, douches',
      'waiting and consulting rooms, offices, meeting rooms, production area, circulation, toilets, showers'
    ),
    compared: noStudyOf('d’établissement de santé', 'a health establishment')
  }),
  22: () => ({
    title: L('Une aérogare.', 'An airport terminal.'),
    kind: L('aérogare', 'airport terminal'),
    sized: area => L(`${area} d’aérogare`, `an airport terminal of ${area}`),
    ofOne: L('d’une aérogare', 'of an airport terminal'),
    the: L('l’aérogare', 'the airport terminal'),
    of: L('de l’aérogare', 'of the airport terminal'),
    inside: L('dans l’aérogare', 'in the airport terminal'),
    this: L('cette aérogare', 'this airport terminal'),
    assumedEmpty: L('aérogare supposée vide', 'airport terminal assumed empty'),
    empty: L('aérogare vide', 'empty airport terminal'),
    occupied: L('aérogare occupée', 'airport terminal in use'),
    rooms: L(
      'espaces voyageurs, circulations, commerces, bureaux, sanitaires, inspection filtrage',
      'passenger areas, circulation, shops, offices, toilets, security check'
    ),
    compared: noStudyOf('d’aérogare', 'an airport terminal')
  }),
  23: () => ({
    title: L('Un bâtiment industriel ou artisanal, en 3 × 8 h.', 'An industrial building that works in three shifts.'),
    kind: L('industrie ou artisanat, 3 × 8 h', 'industry, three shifts'),
    sized: area => L(`${area} d’industrie en 3 × 8 h`, `an industrial building of ${area} that works in three shifts`),
    ofOne: L('d’un bâtiment industriel ou artisanal', 'of an industrial building'),
    the: L('le bâtiment industriel', 'the industrial building'),
    of: L('du bâtiment industriel', 'of the industrial building'),
    inside: L('dans le bâtiment industriel', 'in the industrial building'),
    this: L('ce bâtiment industriel', 'this industrial building'),
    assumedEmpty: L('bâtiment supposé vide', 'building assumed empty'),
    empty: L('bâtiment vide', 'empty building'),
    occupied: L('bâtiment occupé', 'building in use'),
    rooms: L(
      'aire de production, bureaux, circulations, sanitaires et vestiaires, douches, locaux de service',
      'production hall, offices, circulation, toilets and changing rooms, showers, service rooms'
    ),
    compared: noStudyOf('de bâtiment industriel', 'an industrial building')
  }),
  24: () => ({
    title: L(
      'Un bâtiment industriel ou artisanal, ouvert de 8 h à 18 h.',
      'An industrial building, open from 8 to 18 h.'
    ),
    kind: L('industrie ou artisanat, 8 h à 18 h', 'industry, 8 to 18 h'),
    sized: area =>
      L(`${area} d’industrie, de 8 h à 18 h`, `an industrial building of ${area} that works from 8 to 18 h`),
    ofOne: L('d’un bâtiment industriel ou artisanal', 'of an industrial building'),
    the: L('le bâtiment industriel', 'the industrial building'),
    of: L('du bâtiment industriel', 'of the industrial building'),
    inside: L('dans le bâtiment industriel', 'in the industrial building'),
    this: L('ce bâtiment industriel', 'this industrial building'),
    assumedEmpty: L('bâtiment supposé vide', 'building assumed empty'),
    empty: L('bâtiment vide', 'empty building'),
    occupied: L('bâtiment occupé', 'building in use'),
    rooms: L(
      'aire de production, bureaux, circulations, sanitaires et vestiaires, douches, locaux de service',
      'production hall, offices, circulation, toilets and changing rooms, showers, service rooms'
    ),
    compared: noStudyOf('de bâtiment industriel', 'an industrial building')
  }),
  18: () => ({
    title: L('Des vestiaires seuls.', 'Changing rooms on their own.'),
    kind: L('vestiaires', 'changing rooms'),
    sized: area => L(`${area} de vestiaires`, `changing rooms of ${area}`),
    ofOne: L('d’un bâtiment de vestiaires', 'of a building of changing rooms'),
    the: L('le vestiaire', 'the changing room'),
    of: L('du vestiaire', 'of the changing room'),
    inside: L('dans le vestiaire', 'in the changing room'),
    this: L('ce vestiaire', 'this changing room'),
    assumedEmpty: L('vestiaire supposé vide', 'changing room assumed empty'),
    empty: L('vestiaire vide', 'empty changing room'),
    occupied: L('vestiaire occupé', 'changing room in use'),
    rooms: L('vestiaires et sanitaires, douches, circulations', 'changing rooms and toilets, showers, circulation'),
    appliances: L(
      'Les autres appareils ne sont comptés ni ici ni dans le Cep. La méthode ne compte pas non plus leur chaleur.',
      'Other appliances are counted neither here nor in Cep. The method does not count their heat either.'
    ),
    compared: noStudyOf('de vestiaires', 'changing rooms')
  }),
  28: () => ({
    title: L('Un établissement sportif privé.', 'A private sports building.'),
    kind: L('établissement sportif privé', 'private sports building'),
    sized: area => L(`${area} d’établissement sportif privé`, `a private sports building of ${area}`),
    ofOne: L('d’un établissement sportif privé', 'of a private sports building'),
    the: L('l’établissement', 'the building'),
    of: L('de l’établissement', 'of the building'),
    inside: L('dans l’établissement', 'in the building'),
    this: L('cet établissement', 'this building'),
    assumedEmpty: L('établissement supposé vide', 'building assumed empty'),
    empty: L('établissement vide', 'empty building'),
    occupied: L('établissement occupé', 'building in use'),
    ...hall()
  })
}
interface Zoned {
  building?: { zones?: readonly { usage?: number; groups?: readonly unknown[] }[] }
}
const isKnown = (usage: number | undefined): usage is UseWithoutHomes => usage !== undefined && usage in words
/** The words for a usage code. Nothing for homes. */
export const wordsOfUsage = (usage: number | undefined) => (isKnown(usage) ? words[usage]() : undefined)
const zonesOf = (house: unknown) => (house as Zoned | undefined)?.building?.zones
/** The words for a building without homes. Nothing for a house or flats. */
export const useWords = (house: unknown) => wordsOfUsage(zonesOf(house)?.[0]?.usage)
/** Uses for whose appliances the method has no heat in any of their rooms: restaurants, canteens, sports buildings and changing rooms. */
const withoutApplianceHeat = [13, 14, 15, 16, 18, 25, 26, 27, 28]
export const hasApplianceHeat = (house: unknown) => !withoutApplianceHeat.includes(zonesOf(house)?.[0]?.usage ?? 0)
/** What gives heat inside, beside the sun and the heating. The lamps are always in it, and named where there are no appliances. */
export const insideHeat = (house: unknown) =>
  hasApplianceHeat(house)
    ? L('Occupants et appareils', 'People and appliances')
    : L('Occupants et éclairage', 'People and lighting')
/** Offices and teaching, whose appliances are mostly computers. */
export const hasComputers = (house: unknown) => [3, 4, 5, 7].includes(zonesOf(house)?.[0]?.usage ?? 0)
/** Whether no study of its use was compared, for any figure. */
export const isUncompared = (house: unknown) => {
  const own = useWords(house)
  return own !== undefined && !Object.values(own.compared).some(({ far }) => far)
}
/** Whether a declaration has no homes. Nothing of a home may be said of it. */
export const withoutHomes = (house: unknown) => isKnown(zonesOf(house)?.[0]?.usage)
const inGroups = (house: unknown) => zonesOf(house)?.some(({ groups }) => (groups?.length ?? 1) > 1) === true
const isOffices = (house: unknown) => zonesOf(house)?.[0]?.usage === 3
/** No study of offices in several groups was compared, for any figure (AMB-470, AMB-481 and AMB-490). */
const noGroups = (): Compared => ({
  few: L(
    'Nous n’avons encore comparé notre calcul avec aucune étude de bureaux en plusieurs groupes.',
    'We have not compared our calculation with any study of offices in several groups yet.'
  )
})
/** On how little the figures of a building without homes rest. */
export const comparedOf = (house: unknown, fig: Figure): Compared | undefined => {
  if (isOffices(house) && inGroups(house)) return noGroups()
  return useWords(house)?.compared[fig]
}
