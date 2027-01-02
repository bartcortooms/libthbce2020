/**
 * The register of differences: every place where official results seem to follow another rule than the printed one, once,
 * and the rules with which a comparison shows how much something weighs. Those without a word cannot be calculated yet.
 * Most of these rules bring results closer to those of study files that certified software wrote. We derived them from
 * results. None is in the published method, and we have not seen the code of any other tool.
 *
 * The profiles of Bbio, DH and Cep, the reports and the tables in docs/ follow from this list. Run `npm run differences` after a change.
 */
export type ComparedIndicator = 'bbio' | 'dh' | 'cep';

export interface OfficialDifference {
  readonly subject: string;
  readonly status: 'OWN_HYPOTHESIS';
  /** What the rule does instead. */
  readonly changes: string;
  readonly published: string;
  /** Where the published rule is written. */
  readonly source: string;
  /** The rule changes nothing in a building without this. */
  readonly appliesTo: string;
  /** The word that asks for it in the name of a profile, for each calculation that knows it. Rules with one word go together. */
  readonly words: Readonly<Partial<Record<ComparedIndicator, string>>>;
  /** The calculations that take it in the profile `closest`. */
  readonly closest: readonly ComparedIndicator[];
  /** The calculations of offices and teaching that may take the rule too. The others are refused there, and the Bbio takes all of its rules for every use. */
  readonly offices?: readonly ('dh' | 'cep')[];
  /** How sure we are that official results follow it. `UNTESTED`: it only shows how much a rule weighs. */
  readonly confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNTESTED';
  readonly evidence: string;
  /** On the electric example house with the teaching climate, where nothing else is said. */
  readonly effect: string;
}

/** In the order in which profiles name them and reports list them. */
export const officialDifferences = {
  TANK_REFILLED_COLD: {
    subject: 'Tanks behind a hot water loop, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'Only cold water enters a tank when its hot water is drawn. What comes back from a loop with a pump still counts as heat asked of the tank, but not in the temperature of the water that enters.',
    published: 'The water that comes back from the loop mixes with the cold water by flow, before both enter the tank.',
    source: 'Annexe III §9.14, equation 1951',
    appliesTo: 'Tanks behind a hot water loop with a pump',
    words: { cep: 'cold-water-in-tank' }, closest: ['cep'], confidence: 'MEDIUM',
    evidence: 'It explains the electricity for hot water in one block of flats, the only one with such a loop that we compared.',
    effect: 'None: it has no loop'
  },
  NO_HALL_LIGHT: {
    subject: 'Light of halls and stairs in flats, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The light of halls and stairs is left out of the consumption.',
    published: 'It is part of the lighting: 2.19 W for each m² while people move about.',
    source: 'Annexe III §7.2, equations 791 to 794, and §13.3.3, equation 2510',
    appliesTo: 'Flats',
    words: { cep: 'no-hall-light' }, closest: ['cep'], confidence: 'HIGH',
    evidence: 'The files print the light of car parks with the lifts. What they print as lighting leaves no room for halls and stairs in any block of flats we compared.',
    effect: 'None: it is a house. In flats about 1.15 kWh less for each m² and year'
  },
  OPAQUE_WINTER_FACTOR: {
    subject: 'Sun on walls and roof, DH',
    status: 'OWN_HYPOTHESIS',
    changes: 'Opaque surfaces keep the winter solar factor Sf-c all year. Those with plants keep that of the plants, Sf-v,c, in the season of the plants.',
    published: 'The summer factor Sf-e applies during the adaptive comfort period.',
    source: 'Annexe III §5.17.3.3, equations 289–293',
    appliesTo: 'Opaque surfaces in the sun',
    words: { dh: 'opaque-sun' }, closest: ['dh'], offices: ['dh'], confidence: 'HIGH',
    evidence: 'It fits every hour that we compared, in four buildings. With plants on a wall and a roof it fits every hour with sun that we compared, in two invented houses. Somebody else compared the DH of four groups of homes under planted roofs, in one study. With the summer factor it was up to 11.5 % too high, and with the rule it is within 1.0 %, three of the four within 0.3 % ([issue 648](https://github.com/bartcortooms/libthbce2020/issues/648)). With the rule for the sun on bridges it brings most DH values of the studies close to their files, also in studies that had no part in finding it. Walls and roofs without plants were compared by somebody else with hourly results too, for six groups in three blocks of flats ([issue 449](https://github.com/bartcortooms/libthbce2020/issues/449)). Walls and roofs receive the same sun as in the Bbio in all 9,432 hours read within the adaptive comfort period, where the text gives up to 1.74 times as much. Thermal bridges do take the summer factor there, as in the text and here. Hours with other weather in DH than in the Bbio were left out, the heat wave among them. In offices and higher education it rests on few files: of the six studies four come much closer with it, one moves from 1 % above its file to 6 % below, and one has almost no DH.',
    effect: 'DH 7 % lower'
  },
  WINDOW_FACTORS_BY_SEASON: {
    subject: 'Sun through windows outside the summer, DH',
    status: 'OWN_HYPOTHESIS',
    changes: 'A window has its summer solar factor in the adaptive comfort period only. In the rest of the year it has the winter factor, as in Bbio and Cep.',
    published: 'It has its summer factor all year.',
    source: 'Annexe III §5.10, equation 224, p. 241',
    appliesTo: 'Windows with another solar factor in winter than in summer',
    words: { dh: 'window-sun' }, closest: ['dh'], confidence: 'HIGH',
    evidence: 'In five groups of homes in three buildings (rset-y, rset-u and rset-af) we compared the sun through the windows in every hour in which the two factors give another result. Outside the adaptive comfort period that is 12,076 hours: the winter factor fits 12,067, to 0.1 %, and the summer factor none. Within the period the summer factor fits 6,391 of 6,404 hours and the winter factor none. The factor changes at midnight, with the period and not with the cooling season. In offices and teaching we could not compare hours, and their DH does not take it.',
    effect: 'None: DH counts within the period only'
  },
  WINDOWS_ALL_YEAR: {
    subject: 'Windows opened by hand, Bbio',
    status: 'OWN_HYPOTHESIS',
    changes: 'Windows that open by hand can be opened all year to cool the house. Outside the cooling season the general rule holds: until it is 3 °C warmer outside than inside. In the heating season they start to open at 25 °C indoors and are fully open at 26 °C, and everybody who is at home opens them. They shut from 25 °C down to 24 °C, as printed.',
    published: 'They stay shut on every day without the authorisation to cool.',
    source: 'Annexe III §5.13.3.1.2, equation 244',
    appliesTo: 'Windows that open',
    words: { bbio: 'windows-all-year' }, closest: ['bbio'], confidence: 'HIGH',
    evidence: 'It explains the cooling need of spring in homes with windows that open. It fits every hour that we compared, in three buildings. The part on the heating season rests on one house, because windows open so rarely then. Up to version 0.20.0 windows shut 1 °C lower in the heating season, which fits none of the hours that decide. Somebody else compared our rules with hourly results for three blocks of flats ([issue 443](https://github.com/bartcortooms/libthbce2020/issues/443)). There they fit in 97.2 % of the 26,007 hours read outside the heating season, and in 65.5 % with windows that stay shut until cooling is authorised.',
    effect: 'Bbio 8.0 points lower'
  },
  WINDOWS_ON_RETURN: {
    subject: 'Windows when people come home',
    status: 'OWN_HYPOTHESIS',
    changes: 'In the first hour in which somebody is home again, and if the room cools down, windows are half open from 23 °C indoors and fully open from 25 °C. Below 23 °C they are no more open than they were. If the room does not cool down, they start from where they were. In the Bbio that is shut. In DH and Cep the position runs on by the same rules while nobody is home, although the windows are shut then.',
    published: 'The text has no rule for the return. In the Bbio windows start from shut, because an absence shuts them. In DH and Cep the library keeps the position from before the absence.',
    source: 'Annexe III §5.13.3.1, figure 62, and §5.13.3.1.2, equation 245',
    appliesTo: 'Windows that open',
    words: { bbio: 'windows-on-return', dh: 'windows-on-return', cep: 'windows-on-return' }, closest: ['bbio', 'dh', 'cep'], offices: ['dh', 'cep'], confidence: 'HIGH',
    evidence: 'The method of 2012 prints this rule (equation 345). It fits every hour that we compared: the Bbio in three buildings, DH in seven of homes and one of offices, Cep in one house. Somebody else saw the half open windows first, in hourly results for three blocks of flats ([issue 443](https://github.com/bartcortooms/libthbce2020/issues/443)). Versions 0.17.0 to 0.20.0 had it for the Bbio alone, half open between two lines from 22 to 25 °C. That does not fit below 23 °C and above 24.5 °C. No return in the heating season tests it.',
    effect: 'None on the Bbio of the electric example house, nor on its DH and Cep, with teaching weather. In real studies, together with the two other rules for windows in DH: Bbio by up to 0.4 %, Cep by up to 0.3 %, and DH mostly by less than 1 %, but by up to 7 %'
  },
  NO_HORIZON_ON_WALLS: {
    subject: 'Shade of the horizon on walls and roofs',
    status: 'OWN_HYPOTHESIS',
    changes: 'The horizon shades windows and thermal bridges. Walls and roofs get the sun as if it were free. Trees that lose their leaves still shade them.',
    published: 'The horizon shades windows, walls, roofs and thermal bridges.',
    source: 'Annexe III §3.2.1, p. 34',
    appliesTo: 'Walls and roofs with a horizon that gives shade',
    words: { bbio: 'no-horizon-on-walls', dh: 'no-horizon-on-walls', cep: 'no-horizon-on-walls' }, closest: ['bbio', 'dh'], offices: ['dh'], confidence: 'HIGH',
    evidence: 'It fits every hour that we compared, in the Bbio of one block of flats and the DH of two: more than 2,000 sunny hours decide for each group, and none is right with the horizon. Somebody else calculated that sun again from hourly results, for four groups in two blocks of flats ([issue 453](https://github.com/bartcortooms/libthbce2020/issues/453)). Without the horizon it is right in all of the more than 4,100 sunny hours of each group, in the Bbio and in DH, and with it in 23 to 40 %. The sun on thermal bridges is right with the horizon in 99.3 % of the hours or more. Our studies do not decide it. In 49 buildings the Bbio changes by at most 0.6 points of a percent. Their heating comes a little closer on average, and the Bbio moves a little further below the files. DH does not come closer on average either. For Cep nothing hourly is compared, and its closest calculation keeps the horizon: in our studies 18 of 47 values come closer without it and 29 move away.',
    effect: 'None: it has a free horizon'
  },
  SHUTTER_DAY_ENDS_AT_21_UTC: {
    subject: 'Heat of the day before, for shutters and blinds, DH',
    status: 'OWN_HYPOTHESIS',
    changes: 'The day whose highest temperature decides whether shutters stay open on the next night and day ends at 21 UTC: at 22:00 in winter and at 23:00 in summer.',
    published: 'The highest temperature is that of the day before, and the day ends at midnight.',
    source: 'Annexe III §5.9.3.2.1, equation 175',
    appliesTo: 'Shutters and blinds after a hot day',
    words: { dh: 'shutter-day' }, closest: ['dh'], offices: ['dh'], confidence: 'HIGH',
    evidence: 'It fits every night hour that we compared in the adaptive comfort period, for ten groups in six buildings. That is summer time only, so 22:00 in winter is not tested. Over 20 values of DH it brings as many closer as it moves away. The hourly check of somebody else says the same, for six groups in three blocks of flats ([issue 449](https://github.com/bartcortooms/libthbce2020/issues/449)). With a day that ends at 21 UTC the shutters are right in all 8,828 night hours of the adaptive comfort period, with one that ends at 20 or 22 UTC in 99 %, and at midnight UTC in 97.2 %. It compares positions of shutters, not the effect on DH.',
    effect: 'None'
  },
  BRIDGE_HORIZONTAL_SUN: {
    subject: 'Sun on thermal bridges without an orientation',
    status: 'OWN_HYPOTHESIS',
    changes: 'The whole length of a simplified linear bridge receives the sun that falls on a horizontal surface. The solar factor stays as published.',
    published: 'The length is shared equally between four vertical bridges facing the four cardinal directions.',
    source: 'Annexe III §5.18.3, equation 298',
    appliesTo: 'Thermal bridges declared without an orientation',
    words: { bbio: 'bridge-sun', dh: 'bridge-sun', cep: 'bridge-sun' }, closest: ['bbio', 'dh', 'cep'], offices: ['dh'], confidence: 'HIGH',
    evidence: 'Isolated in the Bbio. It fits every hour that we compared, in two buildings. In DH it holds in studies that had no part in finding it. In the Cep of homes our confidence is medium. There it fits the days and temperatures that we compared in 14 homes better than the text, but not everywhere: the last day of the heating season is right in nine of eleven houses, against five without it, and in two of these and in three houses that we invented the rooms are closer from January to April. Against it: the heating need of those two is then about 0.01 kWh/m² too low in each winter month, and the Cep of the studies does not decide while each home has its own heating season. In 11 homes that share a generator, and so their season, all come closer with it ([AMB-591](interpretations/walls.md)). The Cep of offices and teaching does not take it. Somebody else calculated the sun on the bridges again from hourly results, for two groups in one block of flats in zone H3 with 34 simplified bridges of 163 and 5 of 46 ([issue 456](https://github.com/bartcortooms/libthbce2020/issues/456)). With the rule it is right in all of the more than 4,100 sunny hours of each group, in the Bbio and in DH, and by the text in 3 to 4 %. These bridges have no horizon in the file, and the same solar factor in winter and summer. So it does not test the shade on such a bridge, nor which factor counts in summer.',
    effect: 'Bbio 2.4 points higher, DH 4 % higher. In studies of homes the Cep changes by −0.6 to +0.1 %'
  },
  DOUBLE_FLOW_AIR_MASS: {
    subject: 'Mass of the air that a balanced ventilation unit blows in, DH and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The air that a unit with supply and extraction blows into the rooms has the density that the unit itself counts with: dry air of 1.2 kg/m³ at 20 °C, at its own temperature of the same hour. The extracted air keeps the density of the air of the rooms.',
    published: 'The balance of the air in the rooms gives the same volume the density of equation 133: 1.2 kg/m³ at 19 °C, and a little less with water vapour.',
    source: 'Annexe III §5.6.3.1.1, equation 133 (p. 142), and §6.3, equation 564',
    appliesTo: 'A ventilation unit with supply and extraction, in every building',
    words: { dh: 'blown-air', cep: 'blown-air' }, closest: ['dh', 'cep'], offices: ['dh', 'cep'], confidence: 'MEDIUM',
    evidence: 'It fits every hour that we compared: the DH of one building of offices, and the Cep of two houses of the same design. Without it the exchange of air in these houses is 0.15 % too small in the middle hour, and with the extracted air at 20 °C too it is 0.08 % too large. The unit and the rooms then count one mass for the same air, which is the reason to take one rule for all uses ([AMB-628](interpretations/ventilation.md#heat-storage-and-mechanical-ventilation)).',
    effect: 'None: it has no such unit. In the example house with one, DH is 0.1 °C·h lower and Cep 0.03 lower'
  },
  AIR_DENSITY_WITHOUT_HUMIDITY: {
    subject: 'Density of the air',
    status: 'OWN_HYPOTHESIS',
    changes: 'The density of the air outdoors, in the rooms and of the air that a ventilation unit blows in depends on its temperature alone, as for the air through open windows (equation 255).',
    published: 'Moist air is a little lighter, by the factor (1 + ω) / (1 + ω × 28.976 / 18).',
    source: 'Annexe III §5.6.3.1.1, equations 131 to 133 (p. 142)',
    appliesTo: 'Every building',
    words: { bbio: 'air-density', dh: 'air-density', cep: 'air-density' }, closest: ['bbio', 'dh', 'cep'], offices: ['dh', 'cep'], confidence: 'HIGH',
    evidence: 'The exchange with the air outdoors while the windows are shut fits in every building that we compared: 21 for the Bbio, 7 of homes and one of offices for DH. On average it is within 0.05 %. With the density as printed it is 0.1 to 0.6 % too small. Three of the 21 had no part in finding the rule. In the Cep it is within 0.04 % on average, but in houses with extraction only a part that grows with the humidity stays, and we do not know why. The yearly Cep of homes comes no closer: over 65 buildings the mean difference grows from 0.46 to 0.49 %. We take the rule for its hours ([AMB-626](interpretations/openings.md#air-inlets-and-leaks)).',
    effect: 'The Bbio goes from 104.74 to 104.82 points, DH from 1702.6 to 1702.3 °C·h and the Cep from 184.9 to 185.1 kWh/m². In our studies the Bbio of homes rises by 0.06 to 0.33 %. With the start of heating as well, 62 of 84 buildings are within 0.1 % of their file, against 25 before.'
  },
  TANK_ROOM_20C: {
    subject: 'Room around a hot water tank',
    status: 'OWN_HYPOTHESIS',
    changes: 'The room around the tank of a heat pump water heater, or of a tank in the heated volume that only an electric element heats, is at 20 °C for the heat that the tank loses (equation 1770). This holds from the first hour on.',
    published: 'The room is at 20 °C in the heating season and at 26 °C in the cooling season, otherwise at 23 °C. Equipment that heats water only has no season, so 23 °C (AMB-062).',
    source: 'Annexe III §8.17.3.5.8',
    appliesTo: 'A separate heat pump water heater. In the Cep also a tank in the heated volume with only an electric element, in every use of a building. Not a solar tank. A machine that also heats the rooms follows the seasons (AMB-300)',
    words: { dh: 'tank-room', cep: 'tank-room' }, closest: ['cep'], offices: ['cep'], confidence: 'HIGH',
    evidence: 'In 19 buildings of seven studies, calculated in 2022 to 2026, the heat that such tanks take in a year is within 0.2 % with it, and 2 to 4 % too low without. For tanks with only an electric element three studies can tell: in homes beside heat pump water heaters, in homes beside gas boilers and in offices the heat is 0.2 to 0.5 % above the file with it, and 2.0 to 2.5 % below without. Two other studies of offices do not decide: the heat differs by 17 and 36 % for another reason. The Cep as a whole does not show it: of six buildings that change two come closer and four move away, by 0.6 points of a percent at most. No study has homes with such tanks alone, and there our confidence is medium. No study shows it for a tank outside the heated volume. There a tank with only an element keeps the 23 °C of the text for the indoor part of its air. A heat pump water heater has 20 °C there too, which is not tested: all the tanks in these counts stand in the heated volume. In DH the effect is small, and the studies do not show it by itself.',
    effect: 'Not measured'
  },
  AIR_BETWEEN_STOREYS: {
    subject: 'Air between the storeys of a home',
    status: 'OWN_HYPOTHESIS',
    changes: 'Air can move between the storeys of a home from 3 m of zone height, so the leaks of the walls stand at a quarter and three quarters of the zone height, counted up to 15 m, and the leak of the roof at its top. Air inlets keep one height of at most 2.76 m.',
    published: 'In homes no air moves between storeys. The heights are counted within the lowest 3 m of the zone.',
    source: 'Annexe III §5.6.3.1.4, equation 138, and §5.6.3.3.1',
    appliesTo: 'Heated zones of 3 m or more',
    words: { bbio: 'air-between-storeys', dh: 'air-between-storeys', cep: 'air-between-storeys' }, closest: ['bbio', 'dh', 'cep'], confidence: 'HIGH',
    evidence: 'It explains nearly all of the difference in the heating of the Bbio. In a building with two zones of 10.9 m, half of the hours that we compared are within 0.9 and 1.8 % in the Bbio and within 0.5 % in DH. By the text that is 9 and 29 %, and 8 and 6 %. Above 15 m the text gives two heights for the leak of the roof (p. 152). The real one fits, in the three buildings that tall. Somebody else calculated the air flows from hourly results for six groups in three blocks of flats with zones of 14 to 34 m ([issue 452](https://github.com/bartcortooms/libthbce2020/issues/452)). With the rule the air of the year is within 0.5 % in the Bbio and 0.2 % in Cep and DH, and by the text 10 to 65 % and 4 to 26 % too low. All three heights fit. That does not test houses, nor that it starts at 3 m. In our studies heating in Cep comes closer in most and moves away in a few, so the cause there is probably another. DH takes the rule for those hourly flows, and our studies with zones of 10 m or more support it. The counts are not the reason: they hardly change. Lower zones come no closer in DH, and nobody has compared their hours (AMB-366).',
    effect: 'None: it has one storey. The house that the Atelier opens with has two, and its DH goes from 215 to 217 °C·h. In 47 real buildings our heating was 1 to 19 % too low'
  },
  ROOF_LEAK_AT_ZONE_HEIGHT: {
    subject: 'Leak of the roof in a tall zone where nobody sleeps',
    status: 'OWN_HYPOTHESIS',
    changes: 'The leak of the roof stands at the full height of the zone, also above 15 m. The leaks of the walls stay at a quarter and three quarters of at most 15 m.',
    published: 'The text gives two heights. The list on p. 152 stops at 15 m, and tables 28 and 29 print the height of the zone. We follow the list.',
    source: 'Annexe III §5.6.3.3.1, p. 152, tables 28 and 29',
    appliesTo: 'Zones above 15 m of uses where nobody sleeps, such as offices and teaching. Homes have AIR_BETWEEN_STOREYS',
    words: { bbio: 'roof-leak', dh: 'roof-leak', cep: 'roof-leak' }, closest: ['bbio', 'dh', 'cep'], offices: ['dh', 'cep'], confidence: 'HIGH',
    evidence: 'For six offices with zones of 20 to 34 m somebody else compared our Bbio with the files ([issue 644](https://github.com/bartcortooms/libthbce2020/issues/644)). With the leak at 15 m it is 1.7 to 3.2 % too low, and with the leak at the top within 1.1 %. Two offices just above 15 m were already 1.3 and 2.3 % too high and move 0.3 and 0.5 points further away. In DH and Cep it fits every hour that we compared, in one office of 24 m. Teaching and the other uses are not compared (AMB-679).',
    effect: 'None: it is a house'
  },
  CROSSING_AS_ENTERED: {
    subject: 'Flats that a study file says air crosses in winter and not in summer',
    status: 'OWN_HYPOTHESIS',
    changes: 'Wind blows through these flats as the file says for winter. For the windows that are opened in summer, air does not cross them.',
    published: 'Air crosses flats in winter only when it can also cross them in summer. Where the file contradicts that, it does not cross them in either season.',
    source: 'Annexe III §5.6.3.1.3 (p. 143)',
    appliesTo: 'Flats in a study file with Zone/Is_Traversant 1 beside Groupe/Delta_trav_surv 0',
    words: { bbio: 'crossing', dh: 'crossing', cep: 'crossing' }, closest: ['bbio', 'dh'], confidence: 'HIGH',
    evidence: 'Two files have this contradiction and hours to compare, one for the Bbio and one for DH. With shut windows and the value of the file the exchange with the air outdoors fits: in the Bbio to 0.01 % on average, and in DH to within 1 % in all but 2 of 6,043 hours. By the text it is up to 57 % too small in strong wind. We have no such hours of the Cep, so it keeps the text ([AMB-627](interpretations/zones.md#two-zones-of-flats)).',
    effect: 'None: it is a house'
  },
  ROOF_BY_SLOPE: {
    subject: 'Wind on a sloped roof',
    status: 'OWN_HYPOTHESIS',
    changes: 'The pressure on the roof follows its slope: the mean slope of all roof surfaces of the zone, by area. It changes above 10° from the horizontal, and again from 30°.',
    published: 'Every roof counts as a flat one, whatever its slope.',
    source: 'Annexe III §5.6.3.1.3, table 23 and the note under it',
    appliesTo: 'Homes that air crosses under a roof with a mean slope above 10°',
    words: { bbio: 'roof-by-slope', dh: 'roof-by-slope', cep: 'roof-by-slope' }, closest: ['bbio'], confidence: 'MEDIUM',
    evidence: 'It brings the heating of the buildings with such a roof to within 0.5 % of their files. Buildings with a flatter one fit the published rule. There are few with slopes well above 10°.',
    effect: 'None: its roof is flat'
  },
  ROOM_DAYLIGHT_DIVIDED_TWICE: {
    subject: 'Daylight in rooms, where it does not reach the whole floor',
    status: 'OWN_HYPOTHESIS',
    changes: 'The daylight is divided a second time by the share of the floor that it reaches, and multiplied by the share of the room itself. The steps for rooms with little daylight follow as published.',
    published: 'The light of the windows is divided once by the floor that daylight reaches. A sentence on p. 484 prints a second division, but its units do not close and the formula after it has one. Nothing multiplies by the share of the room.',
    source: 'Annexe III §7.1.3.4, equation 784, pp. 483 and 484, and §7.1.3.6.6, p. 495',
    appliesTo: 'Offices, teaching and canteens with rooms that daylight does not reach altogether',
    words: { bbio: 'room-daylight', dh: 'room-daylight', cep: 'room-daylight' }, closest: ['bbio', 'dh', 'cep'], offices: ['dh', 'cep'], confidence: 'MEDIUM',
    evidence: 'In three studies of offices daylight reaches 44 to 60 % of the floor, and our light was 18 to 22 % too high. With the rule it is within 3 % over the year and closer in every month, and their Bbio is within 2 % where it was 5 to 10 % too high. In two others it reaches 94 % and all of the floor, and the light is within 1 %. In the one study of higher education it goes from 2 % too high to about 1 % too low. The results of all six were known before we tried it, so none is a test. The second division alone, as printed, takes away too much: the light is then 10 and 12 % too low in two studies. In the Cep the light of the lamps that are installed comes from 11 and 31 % too high to within 1 % in two of the three offices. In the third, a building with a heat network, it comes from 15 % too high to within 1 % as well, and its Cep moves away from the file, because its need for heat is too low.',
    effect: 'None: homes have no rooms in this sense'
  },
  MEETING_ROOM_AT_500_LUX: {
    subject: 'Light of meeting rooms in offices',
    status: 'OWN_HYPOTHESIS',
    changes: 'A meeting room needs 500 lux whatever the date of the permit, as in the editions before 2026.',
    published: 'It needs 500 lux for a permit before 1 May 2026, and 50 lux from that day on.',
    source: 'Annexe III §7.1.3.6.3, table 78, p. 488',
    appliesTo: 'Offices with a meeting room and a permit from 1 May 2026',
    words: { bbio: 'meeting-room-light', dh: 'meeting-room-light', cep: 'meeting-room-light' }, closest: ['bbio', 'dh', 'cep'], offices: ['dh', 'cep'], confidence: 'LOW',
    evidence: 'No result shows it. All studies of offices that we compared have an earlier permit, and those with a meeting room fit 500 lux. The 50 lux are probably a misprint, so we keep 500 until a study with a newer permit shows otherwise.',
    effect: 'None: it has no meeting rooms'
  },
  BLIND_KEEPS_U_VALUE: {
    subject: 'Heat through windows with an automatic Venetian blind',
    status: 'OWN_HYPOTHESIS',
    changes: 'The blind does not change the U-value of its window, also when it is down.',
    published: 'The window has the U-value of a covered one while the control has the blind down altogether, and for the part that people lower.',
    source: 'Annexe III §5.10.3.5.2, equation 211, p. 232',
    appliesTo: 'Automatic Venetian blinds',
    words: { bbio: 'blind-u-value', dh: 'blind-u-value' }, closest: ['bbio', 'dh'], offices: ['dh'], confidence: 'HIGH',
    evidence: 'The heat loss of the windows fits every hour that we compared, for two groups in one building, in the Bbio and in DH. It stays the same all year, while the blinds go up and down, and by the text it would be up to 11 % lower. DH and the Bbio also fit in one study with four buildings, the only one with such blinds that we compared. All have slats at 45°. Somebody else compared it with hourly results for one group of homes in zone H3, with fixed slats ([issue 446](https://github.com/bartcortooms/libthbce2020/issues/446)). The heat loss of the windows fits in all 15,579 hours read with the blind down, and by the text in 9 % of them for the Bbio and 2 % for DH. For Cep nothing is compared. One study of offices has such blinds, with slats that follow the sun. With this rule and the next its DH rounds to that of the file, and without both it is 0.3 % higher.',
    effect: 'None: it has no such blind'
  },
  BLIND_AS_IN_BBIO: {
    subject: 'Automatic Venetian blinds, DH',
    status: 'OWN_HYPOTHESIS',
    changes: 'The blinds work as in the Bbio. Slats that are fixed stand at 45° when the blind is down, and people who overrule the control lower as much as in the Bbio.',
    published: 'The slats are closed, at 90°. In the adaptive comfort period people at home lower 90 % in bright light.',
    source: 'Annexe III §5.10.3.6.2, p. 234 and equation 213, p. 237, and §5.9.3.6, equation 205 and table 34, p. 218',
    appliesTo: 'Automatic Venetian blinds',
    words: { dh: 'blind-as-in-bbio' }, closest: ['dh'], offices: ['dh'], confidence: 'MEDIUM',
    evidence: 'The position and the slats at 45° fit every hour that we compared, in one building. DH fits in one study with four buildings, the only one with such blinds that we compared. Somebody else compared it with hourly results for one group of homes in zone H3, with fixed slats ([issue 446](https://github.com/bartcortooms/libthbce2020/issues/446)). In summer sun with somebody home the position fits in all 12,984 values, and by the text in none. The light through the lowered blind fits slats at 45° exactly when no direct sun reaches the window, and is 40 % off with closed ones. With direct sun about 4.5 % is unexplained. Slats that follow the sun are compared in one study of offices only, by the DH of the year.',
    effect: 'None: it has no such blind'
  },
  ASSUMED_SHUTTER_LIMITS: {
    subject: 'Automatic shutters without settings in the study file',
    status: 'OWN_HYPOTHESIS',
    changes: 'The room counts as warm above 25 °C and as cool below 24 °C, by the temperature of two hours before. Between the two it counts as warm while the temperature falls, and as cool while it rises.',
    published: 'The text has no value for the two limits, so the caller assumes them. The control goes by the temperature of the hour before. Between the limits the room stays what it last was, warm or cool.',
    source: 'Annexe III §5.9.2, table 33, p. 181, and §5.9.3.2.8, figure 31, p. 193',
    appliesTo: 'Automatic shutters and roller blinds whose temperature limits are assumed',
    words: { bbio: 'shutter-limits', dh: 'shutter-limits', cep: 'shutter-limits' }, closest: ['bbio', 'dh', 'cep'], offices: ['dh', 'cep'], confidence: 'HIGH',
    evidence: 'Found by fitting to the summer of one study, rset-w. Then tested on 30 groups in five studies that had no part in it. DH was 2.8 % too high there on average, and in none within 1 %. With the rule it is 0.3 % too high, and 23 are within 1 %. One group gets further off. Bbio and Cep change by less than 1 %. Bbio comes a little closer on average, and Cep gets a little further off. It fits every hour that we compared in one house with no part in it, where 106 decide and none is right by the text. Somebody else compared the rule with hourly results for two blocks of flats in zone H3, which are in none of our studies ([issue 412](https://github.com/bartcortooms/libthbce2020/issues/412)). In summer it fits in all 14,014 hours read, and the rule of the text in 89 to 96.5 %. No study gives the settings of its control, and no written source is known for the values',
    effect: 'None: its shutters are worked by hand'
  },
  COOLING_START_THRESHOLD: {
    subject: 'First day of cooling, Bbio and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The heat above the comfort limit is added up over 27 days, and an hour with somebody home counts the temperature of the hour before. Cooling starts at 40 °C·h × (occupied hours of those days + 152) / (occupied hours of four weeks), and at 20 °C·h at least. The heat and the hours count from 9 h on the seventh day of the year, as in the text. That is about 50 °C·h in a home, and less before 3 February. Offices and higher education add the same share of their own week, 57.6 hours in offices, so their limit is about 50 °C·h too.',
    published: 'The sum takes four weeks from the seventh day on, and an hour with somebody home counts its own temperature. The limit is 40 °C·h × (occupied hours of the sum) / (occupied hours of four weeks), and 20 °C·h at least.',
    source: 'Annexe III §4.6.2, table 8, and §4.6.3.2, equations 82 to 84 and 88',
    appliesTo: 'Homes, offices and higher education that are too warm before 2 July',
    words: { bbio: 'cooling-start', cep: 'cooling-start' }, closest: ['bbio', 'cep'], offices: ['cep'], confidence: 'MEDIUM',
    evidence: 'The 152 hours have no source in the text: they were found by fitting, and lie between 151.9 and 152.5. That is also the number of hours from the start of the year to 9 h on the seventh day, where the sum of the text begins. That is only a hint. The 27 days can come from equation 84, which as printed also takes away the day after the oldest one. The rule was found in the Bbio, where it gives the first day of cooling in all 31 cases that we compared: 23 forms of one invented house and eight of one building of a study. The text gives it in 11, and 50 °C·h over four weeks, our rule before, in 25. It then also gave the first day in the Cep of three cooled houses in the south, which had no part in finding it, and in one light house without cooling. In a second light house, warm enough on 12 January, it started 20 days late: up to version 0.22.0 the rule added the 152 hours to the count of the first weeks from 1 January on. Counted from the seventh day it gives all 36 starts. We invented these five houses. Only one of them tests the first weeks, and a count from day 8, 9 or 10 would fit too. All this is with the temperatures of the rooms given. Where our own temperatures differ a little, a home close to the limit can start on another day: with them one of the three does, a day early. Somebody else calculated the sum from hourly results of six groups in three blocks of flats ([issue 444](https://github.com/bartcortooms/libthbce2020/issues/444)). Over four weeks the limit lies between 47.6 and 51.2 °C·h there. For offices the scaling by their own week is ours: 152 hours as such would be about 68 °C·h, and a day too late where we know the day. In one office we compared the start itself, and it is right. In four studies of offices and one of higher education we compared the cooling by month, in the Bbio. With the rule the month in which it starts is that of the file after rounding in all five, and in both groups of the last one. By the text it is too high in each. Three of them have cooling in the Cep, and it comes closer in all three. In two other offices both rules give the same. For the other uses we have nothing to compare, so they keep the text. DH keeps it too ([AMB-590](interpretations/seasons.md#heating-and-cooling-seasons)).',
    effect: 'None: it warms up fast enough for both. Against the text it changes the Bbio of 21 of 84 buildings in our studies, by less than 0.8 % and all but one downwards: 13 come closer to the file and eight move away. The Cep of two cooled houses in the south is 4 and 7 % lower with it. In the Bbio of homes in the south without shutters, cooling can start later than in 0.21.0: in 5 of 180 calculations of invented houses in H3 the Bbio is 0.1 to 2.2 points lower, where a user reports up to 4.3, and in one it is 0.2 points higher. We have no comparison of the Bbio of such a house in which the two rules differ.'
  },
  HEATING_START_SUM: {
    subject: 'First day of heating in autumn, and again in spring, Bbio and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'An hour with somebody home counts with the temperature of the hour before, and the sum of the cold ends an hour before the decision. From the thirtieth day on, the day leaves the sum that equation 70 prints, so the first two days stay in it.',
    published: 'The sum has the last four weeks, and an hour with somebody home counts with its own temperature. We read the day that equation 70 prints as an error in the text.',
    source: 'Annexe III §4.6.3.1.1, equations 68 to 70, and §4.5, equation 60',
    appliesTo: 'Every building',
    words: { bbio: 'heating-start', cep: 'heating-start' }, closest: ['bbio', 'cep'], offices: ['cep'], confidence: 'HIGH',
    evidence: 'It gives the right day in all 96 starts that we compared, 63 in autumn and 33 in spring. The text gives it in 57 and is one to six days early in the other 39. Ten of the 96 are in three houses that had no part in finding the rule. That the cold ends an hour early has no source in the text. In one building of offices it gives the right day too, in autumn in three calculations, and the text does not. Over our six studies of offices and higher education Bbio and Cep come no further from the files with it ([AMB-625](interpretations/seasons.md#heating-and-cooling-seasons)).',
    effect: 'The Bbio goes from 104.8 to 104.7 points and the Cep from 185.1 to 184.9 kWh/m². In our studies the Bbio of 31 of 84 buildings changes, by at most 0.45 %, and most of these move a little away from their file. The density of the air makes up for most of that.'
  },
  HOT_WATER_TIME_PER_MACHINE: {
    subject: 'Several equal heat pumps on one tank, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'With several equal heat pumps on a tank, the time they take for hot water is multiplied by their number before the rest of the hour goes to the heating. Two machines that are busy for half an hour leave no time.',
    published: 'The heating gets the rest of the hour of each machine.',
    source: 'Annexe III §8.23.3, equation 1293',
    appliesTo: 'Several equal heat pumps that heat the rooms and one tank',
    words: { cep: 'hot-water-time-per-machine' }, closest: ['cep'], offices: ['cep'], confidence: 'HIGH',
    evidence: 'It fits exactly where we compared it, for two machines. Two other buildings with gas boilers behind the machines come much closer to their files.',
    effect: 'None: it is electric. With several machines the heat pumps heat less and the backup more'
  },
  EVAPORATION_AS_PRINTED: {
    subject: 'Water that evaporates in the stale air of a ventilation unit, DH and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The equations count as printed, with grams of water added to kilograms. The stale air always leaves the humidifier with 80 % of the water that saturated air holds at its temperature before. Its temperature falls by all that water. Such air cannot exist: it holds more water than air can at that temperature, and can be below freezing in summer.',
    published: 'The grams count as grams. The air takes up 80 % of the water that makes it saturated, and cools by that.',
    source: 'Annexe III §6.3.3.4.5.3, equations 476 to 483, pp. 375 and 376',
    appliesTo: 'Offices and teaching with water that evaporates in the stale air of a ventilation unit',
    words: { dh: 'evaporation', cep: 'evaporation' }, closest: ['dh', 'cep'], offices: ['dh', 'cep'], confidence: 'HIGH',
    evidence: 'It fits every hour that we compared, in two buildings.',
    effect: 'None: it is a house. The DH is usually far lower with it, by more than half in an invented office. That comfort comes from air that cannot exist, so do not expect it in the building'
  },
  EXCHANGER_WITHOUT_BYPASS_STAYS_ON: {
    subject: 'The heat exchanger of a ventilation unit without a bypass, during extra ventilation, DH and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'During extra ventilation a heat exchanger without a bypass goes on as in any other hour. It warms the cool night air and uses its electricity. With a bypass the air goes past it.',
    published: 'Extra ventilation puts every heat exchanger out of use, with or without a bypass. Page 377 has the same rule in a section for exchangers with a bypass only.',
    source: 'Annexe III §6.12, equation 776, p. 469, and §6.3.3.4.6.2, equation 492, p. 377',
    appliesTo: 'Offices and teaching with extra ventilation against heat, through a unit whose heat exchanger has no bypass',
    words: { dh: 'exchanger-without-bypass', cep: 'exchanger-without-bypass' }, closest: ['dh', 'cep'], offices: ['dh', 'cep'], confidence: 'HIGH',
    evidence: 'It fits every hour that we compared, in two buildings.',
    effect: 'None: it is a house. In an invented office with extra ventilation on summer nights the DH goes from 470 to 704 °C·h'
  },
  DUCTS_LEAK_IN_EXTRA_VENTILATION: {
    subject: 'Leaks of the ducts of a ventilation unit during extra ventilation, DH and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'During extra ventilation the ducts leak as in hours of use, also in a unit that stands still in empty hours otherwise.',
    published: 'The leaks are those of the usual flow of the hour. Where that flow is 0 there are none. The text does not settle this: p. 468 says that the leaks count, and pp. 464 and 465 calculate the area of the ducts again from the extra flow for them.',
    source: 'Annexe III §6.12, equations 760, 761 and 775, pp. 464, 465 and 468, and §6.2.3.2, p. 339',
    appliesTo: 'Offices and teaching with extra ventilation against heat, through a unit that stands still in empty hours',
    words: { dh: 'extra-ventilation-leaks', cep: 'extra-ventilation-leaks' }, closest: ['dh', 'cep'], offices: ['dh', 'cep'], confidence: 'HIGH',
    evidence: 'It fits every hour that we compared, in one building.',
    effect: 'None: it is a house. More air passes, so the DH falls: in an invented office with a bypass from 399 to 349 °C·h'
  },
  EXCHANGER_RUNS_IN_FROST: {
    subject: 'Heat exchangers of ventilation units in frost, DH and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'A heat exchanger without a coil against frost goes on however cold it is outdoors.',
    published: 'It stops in every hour in which its stale air would leave it below a limit, in every season. The fresh air then comes in without its heat. The limit is the one of the project, or else 5 °C in homes and 0 °C for plates or −5 °C for a rotary exchanger elsewhere.',
    source: 'Annexe III §6.3.3.4.6.4, equations 506 and 509 to 511, and table 62, p. 379',
    appliesTo: 'Homes, offices and teaching with balanced ventilation through a heat exchanger that no coil keeps from freezing',
    words: { dh: 'frost', cep: 'frost' }, closest: ['dh', 'cep'], offices: ['dh', 'cep'], confidence: 'MEDIUM',
    evidence: 'Studies written by later versions of the official program do not show the stop.',
    effect: 'None: its exchanger of 50 % would stop only below −10 °C. With one of 85 % the Cep by the text is 10 % higher than with the rule'
  },
  LIFT_TRIPS: {
    subject: 'How far and how often a lift moves, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'A mean trip has 1.1 × (N + 1) / 2N of the height of the lift, with N floors above the lowest stop. People in flats make 1,582.4 trips a year, whatever the date of the permit.',
    published: 'A mean trip has 1.1 × (N + 1) / (N + 2) of the height. In flats with a permit from before May 2026 people make 1,600 trips.',
    source: 'Annexe III §10.1, equation 2286 and table 310, pp. 1300 and 1305',
    appliesTo: 'Lifts. With two floors above the lowest stop the trip stays the same',
    words: { cep: 'lift-trips' }, closest: ['cep'], offices: ['cep'], confidence: 'HIGH',
    evidence: 'It fits every hour that we compared, in one building of flats. Of 24 results of flats with a lift, 17 then have the electricity of the file after rounding, against 9 before. Above nine floors the text makes a mean trip longer than the height of the lift. The two studies of offices and teaching with a lift have two floors, where nothing changes.',
    effect: 'None: it has no lift. In flats with a lift the Cep is up to 0.5 % lower with it'
  },
  CAR_PARK_DETECTED_ALL_DAY: {
    subject: 'Presence detection in a car park, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'Presence detection controls the light of a car park at every hour, as soon as hours are given for it.',
    published: 'It does so in the given hours only. In the others the light burns at full power.',
    source: 'Annexe III §10.4.3, equations 2351 to 2353',
    appliesTo: 'Car parks with presence detection for a part of the day or of the week',
    words: { cep: 'car-park-detection' }, closest: ['cep'], offices: ['cep'], confidence: 'HIGH',
    evidence: 'The files print a building with its car park and without. That difference fits in every building of two studies, which give the same short hours for every day. Perhaps the hours in the file mean something else than those of the text.',
    effect: 'None: it has no car park. In the two studies Cep is 2 to 5 % lower with it'
  },
  WINDOWS_AT_SETPOINT: {
    subject: 'Windows opened by hand after hot days, DH',
    status: 'OWN_HYPOTHESIS',
    changes: 'The indoor temperatures at which windows open and shut stay those of the cooling setpoint, also after hot days.',
    published: 'They rise with the comfort limit, by what it is above the cooling setpoint.',
    source: 'Annexe III §5.13.3.1, equations 242 and 243, and §13.5.3.4, equation 2546',
    appliesTo: 'Windows that open',
    words: { dh: 'windows' }, closest: ['dh'], offices: ['dh'], confidence: 'HIGH',
    evidence: 'With the rules for the night, the return and the heating season it fits every hour that we compared, in seven buildings: 15,389 hours decide between the two, and none is right if the temperatures rise with the comfort limit. In one building of offices it fits every hour that we compared as well. Somebody else compared it with hourly results for three blocks of flats ([issue 443](https://github.com/bartcortooms/libthbce2020/issues/443)). There 93.1 % of the 24,591 hours of the DH fit without the rule for the return, and 65.6 % if the temperatures rise.',
    effect: 'With the next rule, DH 0.5 % higher. In other homes it can be lower'
  },
  WINDOWS_FOLLOW_NIGHT: {
    subject: 'Windows opened by hand at night, DH and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'People at home also open and shut windows by the indoor temperature at night, by the same figure as in the day.',
    published: 'The figure holds in the hours 8 to 22. The library then keeps the last position until the morning (AMB-042).',
    source: 'Annexe III §5.13.3.1, figure 62',
    appliesTo: 'Windows that open',
    words: { dh: 'windows', cep: 'windows' }, closest: ['dh', 'cep'], offices: ['dh', 'cep'], confidence: 'HIGH',
    evidence: 'With the rules for the setpoint, the return and the heating season it fits every hour that we compared, for DH in seven buildings and for Cep in one house. In DH 14,029 hours decide, and none is right if the windows keep their position at night. In the hourly results of [issue 443](https://github.com/bartcortooms/libthbce2020/issues/443) 93.1 % of the hours fit, and 76.4 % if they keep it. It also fits every hour before the cooling season in the Cep of three air-conditioned houses in the south, which we invented.',
    effect: 'With the rule before. In an air-conditioned house in the south rooms stay warmer at night, so cooling starts earlier. With the first day of cooling of the text that raised Cep by some 4 points ([issue 533](https://github.com/bartcortooms/libthbce2020/issues/533)). `COOLING_START_THRESHOLD` puts that day later'
  },
  WINDOWS_IN_HEATING_SEASON: {
    subject: 'Windows opened by hand in the heating season, DH and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'In the heating season windows start to open at 25 °C indoors and are fully open at 26 °C, and everybody who is at home opens them. They shut from 25 °C down to 24 °C, as printed.',
    published: 'They are fully open at 27 °C and start at 26 °C (AMB-217). Half of the people in a house and 70 % of those in flats open them, as in the rest of the year.',
    source: 'Annexe III §5.13.3.1, equations 240 and 243',
    appliesTo: 'Windows that open',
    words: { dh: 'windows-heating-season', cep: 'windows-heating-season' }, closest: ['dh', 'cep'], offices: ['dh', 'cep'], confidence: 'MEDIUM',
    evidence: 'It fits every hour that we compared, in one house. In that season few hours are warm enough: 103 decide in DH and 78 in Cep, and the text is right in none. In one building of offices it fits every hour that we compared in DH.',
    effect: 'DH the same, Cep 0.1 % higher'
  },
  HOUSE_HEIGHT_AS_ENTERED: {
    subject: 'Opening height of a house, 4 m or less',
    status: 'OWN_HYPOTHESIS',
    changes: 'A house keeps the opening height of its study file, also at 4 m or less.',
    published: 'The height is 1.5 m, unless it is above 4 m in each dwelling.',
    source: 'Annexe III §5.13.3.2.3, p. 266',
    appliesTo: 'Houses in a study file with an opening height of 4 m or less, other than 1.5 m',
    words: { bbio: 'opening-height', dh: 'opening-height', cep: 'opening-height' }, closest: ['bbio', 'dh', 'cep'], confidence: 'MEDIUM',
    evidence: 'In four rows of houses of one project DH comes within 0.2 % of the file with it, and is 2 % too high without. In 11 houses of another study it changes DH by less than 1 %, and nine come a little closer. The first houses have the flag for a default height, the 11 others do not.',
    effect: 'None: it is no study file'
  },
  WINDOWS_TO_UNHEATED_SPACES: {
    subject: 'Windows that open towards an unheated space',
    status: 'OWN_HYPOTHESIS',
    changes: 'Windows that open towards an unheated space count in the open area, as if they gave on the outdoors.',
    published: 'Only windows on the outdoors can air a home against the heat.',
    source: 'Annexe III §5.13.1, p. 255',
    appliesTo: 'Windows of a study file that open towards an unheated space',
    words: { bbio: 'buffer-windows', dh: 'buffer-windows', cep: 'buffer-windows' }, closest: ['bbio', 'dh', 'cep'], offices: ['dh', 'cep'], confidence: 'MEDIUM',
    evidence: 'One study with two groups: DH comes within 2 % of the file with it, and is about 16 % too high without. The only other study with such windows is one of offices. Its DH comes from 14 to 3 % above the file with it, and its Cep hardly changes.',
    effect: 'None: it has none'
  },
  WIND_SECTOR_LIMIT: {
    subject: 'Wind through a home: a window on the limit of two sectors',
    status: 'OWN_HYPOTHESIS',
    changes: 'A window whose direction stands exactly on the limit of two wind sectors counts in the sector before it, clockwise. At 270°, between the sectors 180 to 270° and 270 to 360°, that is the first.',
    published: 'It counts in the sector that starts there: a sector has its lower limit and not its upper one.',
    source: 'Annexe III §5.13.3.2.6, equation 253, pp. 269 and 270',
    appliesTo: 'Groups that air can cross, with an open window at a multiple of 45° from the north and others that do not stand at right angles to it',
    words: { bbio: 'wind-sector-limit', dh: 'wind-sector-limit', cep: 'wind-sector-limit' }, closest: ['bbio', 'dh', 'cep'], confidence: 'HIGH',
    evidence: 'Reported by somebody else for one building, from hourly results of a group of flats in zone H3 with windows at 270° ([issue 500](https://github.com/bartcortooms/libthbce2020/issues/500)). In a second building, rset-u, the rule fits the air through the windows in every hour that we compared in DH, and in all but one in the Bbio. The text fits in almost none of the hours in which the two differ. In a third, rset-ad, the rule fits 95 % of the hours that we could compare in DH, and the text one hour, although the DH of the year gets further from the file: 1.5 % below, where it was 0.2 %. Cep takes the rule because it calculates this air in the same way. It was not compared by itself.',
    effect: 'None: its walls stand at right angles'
  },
  ROOF_WINDOWS_IN_WIND_SECTORS: {
    subject: 'Wind through a home with roof windows',
    status: 'OWN_HYPOTHESIS',
    changes: 'A window below 60° counts in the wind sector of its direction, like one in a façade. A window that lies flat has the direction that the study file gives it. Without one it stays as published.',
    published: 'Windows below 60° have no sector. They count as sheltered from the wind, as the text says and equation 252 has it. Equation 253 prints the opposite.',
    source: 'Annexe III §5.13.3.2.6, equations 252 and 253, pp. 269 and 270',
    appliesTo: 'Groups that air can cross, with a window below 60° that opens and has a direction',
    words: { bbio: 'roof-windows-in-wind', dh: 'roof-windows-in-wind', cep: 'roof-windows-in-wind' }, closest: ['bbio', 'dh', 'cep'], confidence: 'HIGH',
    evidence: 'The text contradicts itself: the sentence and equation 252 leave windows below 60° out of the sectors, and equation 253 prints the opposite condition. In one building of a study, every hour in which it makes a difference fits the direction that the file gives the window, 3,076 hours of the Bbio and the DH. In one house that we invented to tell the readings apart, with a flat window and sloping ones, all 2,870 such hours fit it too, and no other reading that we tried fits any. We wrote down what each reading predicts before we compared that house. In our studies the Bbio of 11 of 13 buildings comes closer to the file, from 0.27 to 0.17 % on average, and the DH of nine of ten homes, from 0.8 to 0.2 %. Reported in [issue 565](https://github.com/bartcortooms/libthbce2020/issues/565). Cep takes the rule because it calculates this air in the same way. It was not compared by itself ([AMB-622](interpretations/openings.md#how-far-a-window-can-open)).',
    effect: 'None: it has no roof windows'
  },
  LAMPS_WARM_NEXT_HOUR: {
    subject: 'Heat of the lamps in the rooms',
    status: 'OWN_HYPOTHESIS',
    changes: 'The heat of the lamps reaches the rooms one hour later, like that of pipes and tanks. The electricity stays in its hour.',
    published: 'It is added to the heat of people and appliances. The text names no delay, so it counts in the same hour.',
    source: 'Annexe III §7.1.3.7, p. 501, and §5.21.3.9, equations 346 to 348, p. 316',
    appliesTo: 'Every building',
    words: { bbio: 'lamps-next-hour', dh: 'lamps-next-hour', cep: 'lamps-next-hour' }, closest: ['bbio', 'dh', 'cep'], offices: ['dh', 'cep'], confidence: 'HIGH',
    evidence: 'In one house it gives the heat of people, appliances and lamps exactly, in every hour that we compared, in Bbio, DH and Cep. In seven groups of homes in four buildings (rset-y, rset-u, rset-af and rset-ad) we compared the DH temperature after each hour in which the light changes. With the rule it is closer in 91 % of those hours, and the typical error then is as small as in the hours in which nothing changes. In real studies the Bbio of 61 of 76 buildings with homes comes closer to the file, and that of 14 moves away. DH as a whole comes no closer. In one building of offices it fits every hour that we compared in DH. The Bbio of five of seven office studies comes closer, and their Cep rises by up to 0.55 %.',
    effect: 'Bbio 0.07 points lower, DH 0.6 °C·h lower, Cep 0.02 higher'
  },
  WINDOWS_WITH_BOTH_SEASONS: {
    subject: 'Windows while the heating and the cooling season run together, Bbio and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'While heating is allowed, windows are used as in the heating season, also when the cooling season has begun. In an air-conditioned home they stay shut only once the heating season is over.',
    published: 'The limits of the heating season hold only for a heating season without cooling. In the Bbio windows then open from a lower temperature indoors. In the Cep those of an air-conditioned home stay shut all through its cooling season.',
    source: 'Annexe III §5.13.1, p. 255, §5.13.3.1, Table 42 and equations 242 and 243',
    appliesTo: 'Windows that open, while both seasons run together. In the Cep only those of homes with cooling',
    words: { bbio: 'windows-both-seasons', cep: 'windows-both-seasons' }, closest: ['bbio', 'cep'], confidence: 'MEDIUM',
    evidence: 'Compared hour by hour in four homes that we invented, two of them in the Bbio and three in the Cep. In 1008 hours the text and the rule open the windows differently: the rule is right in 1007 and the text in none. We wrote down what each predicts before we looked. Part of the rule for the Cep can be read in the text, because Table 11 has a mixed season beside that of cooling (AMB-620). Against the rule: all four homes are invented, and our studies do not test it. In none of 84 buildings do both seasons run together in the Bbio, and the Cep of the four buildings of homes with cooling does not change. In 200 random houses that we invented the Bbio of 18 changes, by −0.7 to +1.2 %. In 185 with cooling the Cep of 50 changes, by −3.6 to +4.3 %, by more than 1 % in four, and more often down than up. Only windows opened by hand were compared.',
    effect: 'None: windows are not used on the days with both seasons'
  },
  SUMMER_SEASON_WITHOUT_COOLING: {
    subject: 'Summer season of a home without cooling, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'A home without cooling has the cooling season that it would have with it. Nothing cools in it, but its shutters and blinds are used as in summer. Windows follow the text. The DH gives such a season to every building.',
    published: 'A group without cooling has no cooling season, all year. Outside the heating season its shutters stay as between two seasons.',
    source: 'Annexe III §4.6.3.2, p. 90',
    appliesTo: 'Homes without cooling',
    words: { cep: 'summer-season' }, closest: ['cep'], confidence: 'MEDIUM',
    evidence: 'Page 90 says: « Dans le cas où le groupe ne dispose pas de système de refroidissement (iclim=0), la variable Aut_fr,pro est nulle toute l’année ». In seven homes without cooling, compared hour by hour, the rooms are far closer in July and August with the rule: the median difference falls from between 0.3 and 1.4 °C to 0.06 °C at most. Two are of one study and five we invented. For those five we wrote down what the rule predicts before we compared. In the last two this season begins while the heating still runs. The windows then keep the limits of the heating season, as the text has them without cooling. Our first form of the rule opened them as in summer. It was not published, and these two homes refuted it. Of 17 homes whose days we compared all have this season, and it ends on the right day in all. The first day is right in 16, and a day late in one: there the sum that opens the season is close to its limit. The yearly Cep does not decide. Of 65 buildings with homes 61 change, 30 come closer to the file and 31 move away. The mean difference goes from 0.51 to 0.47 %, without one building whose file leaves the hot water out of the Cep, and within 1 % are 57 instead of 59. Counts before version 0.24.0 left out the rule for assumed shutter limits, by mistake. In 186 random houses that we invented the Cep changes by −0.05 to +1.9 %, by 0.1 % in the middle one, and by more than 0.5 % in 13. The largest changes are in homes with little glass, where only the lamps burn longer. For offices and teaching without cooling we have no hours to compare, so their Cep keeps the text ([AMB-088](interpretations/seasons.md#every-group-has-a-cooling-season-in-th-d-amb-088)).',
    effect: 'None: this house has no shutters. In the house with which the Atelier opens, which has them, the Cep falls by 0.3 %: its lamps burn longer, and its ceiling fans run less because the rooms stay cooler. In studies of homes the Cep changes by −0.2 to +0.6 %, mostly upwards: closed shutters ask for more light'
  },
  SEASON_AT_8_UTC: {
    subject: 'Hour at which the season changes',
    status: 'OWN_HYPOTHESIS',
    changes: 'A heating or cooling season starts and ends at 8 h UTC all year: at 9:00 in winter time and at 10:00 in summer time. The sums over four weeks end at that hour too.',
    published: 'It starts and ends at 9 h legal time, so at 9:00 by the clock all year.',
    source: 'Annexe III §4.6.3.1.1 to §4.6.3.2.5, pp. 86 to 93, and §3.1.3.3, p. 31',
    appliesTo: 'Every building',
    words: { bbio: 'season-hour', dh: 'season-hour', cep: 'season-hour' }, closest: ['bbio', 'dh', 'cep'], offices: ['dh', 'cep'], confidence: 'HIGH',
    evidence: 'We looked at every hour in which the season changes, in homes and in one building of offices. In summer time that is 247 changes: 162 in Bbio, 59 in DH and 26 in Cep. All are at 8 h UTC and none at 9:00 by the clock. Many are of variants of the same few houses. In winter time the rule and the text agree, and all 69 changes fit both. The offices were compared in Bbio only, and their DH and Cep take the rule because they decide on the season in the same way. Over the year the rule hardly shows: the Bbio of 32 of 76 buildings with homes comes closer to the file and that of 22 moves away, and of 107 values of DH 44 come closer and 23 move away.',
    effect: 'DH 0.8 °C·h lower'
  },
  NO_ASSUMED_HOT_WATER: {
    subject: 'Offices and teaching without hot water, DH and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'A project without hot water has none. No tank and no pipes warm the rooms, and no electricity is counted for them.',
    published: 'A new building without hot water gets small electric tanks of 15 litres, with their pipes.',
    source: 'Annexe III §9.24, p. 1294',
    appliesTo: 'Offices and teaching without hot water',
    words: { dh: 'no-assumed-water', cep: 'no-assumed-water' }, closest: ['dh', 'cep'], offices: ['dh', 'cep'], confidence: 'MEDIUM',
    evidence: 'In DH it fits every hour that we compared, in one building of offices. For the Cep there is one study: its file counts no electricity for hot water. With the other rules its Cep is about 4 % above the file with the tanks, and 0.8 % below it without. We have seen no study of teaching without hot water, and the same sheet of the text applies there ([AMB-397](interpretations/offices.md#cep-of-offices)).',
    effect: 'None: it is a home. In the study the Cep is 4 % lower'
  },
  SLOW_STORAGE_STANDS_STILL: {
    subject: 'Heat stored over the year, DH',
    status: 'OWN_HYPOTHESIS',
    changes: 'From the third week of January the mass follows a mean that almost stands still. Only its last 14 hours move. The other 322 stay those of hours 15 to 336 of the year.',
    published: 'The mass that stores heat over the year follows the mean temperature of the last two weeks.',
    source: 'Annexe III §5.21.3.10, equations 357 to 360, pp. 317 and 318',
    appliesTo: 'Buildings that store more heat over the year than over two weeks, such as those on a floor against the ground',
    words: { dh: 'slow-storage' }, closest: ['dh'], offices: ['dh'], confidence: 'HIGH',
    evidence: 'Found on one study of homes with two zones. DH was less than half of the file, and is within about 1 % with the rule in the zone that has more than 100 °C·h. Tiny disturbances alone move it by up to 5 % there, so DH does not show which hours the mean keeps. The mean by the hour does: in both zones the rule fits every hour that we compared, and the text fits none. Versions 0.17.0 to 0.20.0 kept 322 times the temperature of hour 336 instead, after a report on other buildings ([issue 447](https://github.com/bartcortooms/libthbce2020/issues/447)). That fits none of these hours. The report read a list of temperatures, which is not the mean that the mass follows, and none of its groups stores heat over the year. In a building of offices the rule fits every hour that we compared as well. In the one study of offices with such storage DH is within 1 % of the file with all rules together. With the rules of version 0.24.0 it would have been 30 % above, so offices did not take this one then.',
    effect: 'None: it stores no more heat over the year. In the study DH is about twice as high with it'
  },
  FANS_AT_SETPOINT: {
    subject: 'Ceiling fans, DH',
    status: 'OWN_HYPOTHESIS',
    changes: 'The temperatures at which a ceiling fan starts, speeds up and stops stay those of the cooling setpoint, also after hot days.',
    published: 'They rise with the comfort limit, by what it is above the cooling setpoint.',
    source: 'Annexe III §8.32.3.2.4, equations 1646 and 1647',
    appliesTo: 'Ceiling fans worked by hand or by a thermostat',
    words: { dh: 'fans' }, closest: ['dh'], confidence: 'MEDIUM',
    evidence: 'Our own studies have fans in one building only, worked by hand, and it fits every hour that we compared there: 677 hours decide, and the text is right in none. The rule was found there too. The rest was reported by somebody else, from hourly results for two blocks of flats in zone H3 ([issue 442](https://github.com/bartcortooms/libthbce2020/issues/442)). The temperatures stay the same in all 3,333 hours read there, and with the rule of the text 1,411 would be right. In one of the two, fans worked by hand by day have the right speed in all 6,680 hours, and by the text in 5,922. The other has fans with a thermostat ([issue 455](https://github.com/bartcortooms/libthbce2020/issues/455)). For them only the temperatures show it: they run at night only, when both rules give the same. A fully automatic control starts at a temperature of its own, so both rules give the same for it.',
    effect: 'DH 4 % lower, with one fan'
  },
  SMALL_HEAT_PUMP_IN_FROST: {
    subject: 'Heat pump on outdoor air with unknown performance, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'At −7 °C a machine below 100 kW has 0.60 of its COP at 7 °C, as the table gives for larger ones.',
    published: 'It has 0.50 of it.',
    source: 'Annexe III §8.23.3.3.1.3, table 151, and §8.23.3.3.2.3, table 154',
    appliesTo: 'Heat pumps on outdoor air that heat with water or with air, without a measured value at −7 °C, also in offices',
    words: { cep: 'heat-pump-in-frost' }, closest: ['cep'], offices: ['cep'], confidence: 'MEDIUM',
    evidence: 'It fits closely for one machine on water in two sizes, and a third size comes closer. In two offices, `rset-n` with machines on air and `rset-ao` with machines on water, only the cold months used too much electricity for heating, and with the rule the year goes from 3 to 0 % and from 6 to 2 % above the file. What to expect in each month was written down first. Three studies with one or two small machines on air, two of homes and one of higher education, come closer too. The table for hot water keeps its 0.50.',
    effect: 'None: it is electric'
  },
  GAS_HEATER_WITHOUT_DEFAULT_LOSS: {
    subject: 'Gas water heater with an unknown loss at rest, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The default loss at rest is zero.',
    published: 'It is 1.5 % of the nominal power.',
    source: 'Annexe III §8.20.3.3, equation 1123 and table 127',
    appliesTo: 'Gas water heaters without a declared loss at rest',
    words: { cep: 'no-gas-default-loss' }, closest: ['cep'], confidence: 'HIGH',
    evidence: 'It fits closely above 10 kW, for one house. Smaller heaters are not compared. A loss that is declared does count.',
    effect: 'None: it is electric. Our example with such a heater would have a Cep about a tenth lower'
  },
  HOT_WATER_AT_FULL_LOAD: {
    subject: 'Gas or wood boiler that makes hot water outside the heating season, DH and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The boiler works at full load for the part of the hour that the hot water needs, and rests for the other part. That is what it does in the heating season. What it loses at rest counts as fuel as it is, as in an hour without work.',
    published: 'It works on and off at part load, where it loses less heat, unless the hot water asks for more than that. The losses of an hour of work are divided by the ratio of the two heating values, 1.11 for gas and 1.08 for wood.',
    source: 'Annexe III §8.19.3.3, equations 1090 and 1092 to 1098',
    appliesTo: 'Gas and wood boilers that make hot water, also behind a heat pump. In DH not behind a heat pump',
    words: { dh: 'hot-water-at-full-load', cep: 'hot-water-at-full-load' }, closest: ['dh', 'cep'], offices: ['dh', 'cep'], confidence: 'MEDIUM',
    evidence: 'In three blocks of flats with a boiler in each home it closes a gap of 3 to 4 % in the gas of the summer months, and changes nothing in winter, which fitted already. One was calculated in full. For the other two we compared summer with winter. In rset-p, with wood boilers, 23 of the 24 months of hot water then round to the figures of the file. With the next rules it fits every hour that we compared with a boiler in offices, one for gas and one for wood. Behind a heat pump the change is too small for a file to show.',
    effect: 'None: it is electric. With a boiler, 2 to 5 % more fuel for hot water'
  },
  DRAW_BY_THE_SECOND_TANK: {
    subject: 'Two hot water tanks one behind the other, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The water of an hour leaves in steps of at most one quarter of the second tank, the one that it leaves.',
    published: 'A step is at most a quarter of the smaller of the two tanks.',
    source: 'Annexe III §9.14, equation 1949, against §9.9, equations 1794 and 1797',
    appliesTo: 'A heat pump and a boiler with a tank each, where the second tank is larger than the first and at most twice as large',
    words: { cep: 'draw-by-second-tank' }, closest: ['cep'], confidence: 'MEDIUM',
    evidence: 'We found it on rset-y. With it the electricity for hot water and the energy for heating agree with the file, and Cep goes from 5 % too high to within 0.3 % in both buildings. rset-u, whose second tank is the smaller one, does not change, and its energy for hot water agreed already. That speaks against steps of the larger tank. No other study has two tanks.',
    effect: 'None: it has one tank'
  },
  TANK_EXCHANGER_BY_WHAT_IS_OWED: {
    subject: 'Tank of heating water with an exchanger for the hot water beside it, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'What the tank owes from the hour before counts as draws with the hot water of the hour, apart from what it owes to the loop. Draws last 8 minutes and their number goes to the nearest whole number. The tank gives water as long as its top is warm enough. The loop takes what one zone can give, and the pump of the draws rests in an hour without one. The water in the exchanger of the heat pumps is warmer than the tank by the heat asked, or by the most that they could give in the hour before if that is less.',
    published: 'The number of draws follows from the hot water of the hour alone and is rounded up. A single draw counts for 0.26 h. At most four passes leave the tank. The loop gets all of its heat or none, and what it misses is asked again as hot water. The text gives no limit for the heat that makes the water in the exchanger warmer, and by the text we take the most of the same hour (AMB-060).',
    source: 'Annexe III §9.12, pp. 1129 to 1140, Eqs. 1868 to 1873, 1883 and 1909 to 1911, with §9.14',
    appliesTo: 'A tank of heating water with an exchanger beside it that makes the hot water (AMB-499)',
    words: { cep: 'tank-exchanger' }, closest: ['cep'], confidence: 'MEDIUM',
    evidence: 'It fits nearly every hour, in one building, rset-al: when the heat pumps start, the water of the tank, the draws and what is owed. The heat pumps start otherwise in 14 hours of the year. The substation gives 1 % too much in a week of January, and a quarter too much in a week of July, when that is almost nothing. Nothing else tests it.',
    effect: 'None on the example house: it has no such tank'
  },
  BOILER_ELECTRICITY_ON_ONE_LINE: {
    subject: 'Electricity of a gas or wood boiler, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The electric power of the boiler follows one line, from its power at rest to that at full load, by the heat that it gives. Its power at part load is not used.',
    published: 'It follows two lines, from rest to the power at part load and from there to full load. The two equations name a power that the text does not explain, and we take that at part load.',
    source: 'Annexe III §8.19.3.3, equations 1093 and 1096',
    appliesTo: 'Gas and wood boilers, also behind a heat pump',
    words: { cep: 'boiler-electricity' }, closest: ['cep'], offices: ['cep'], confidence: 'MEDIUM',
    evidence: 'Two studies whose files show it. rset-p, with wood boilers, is where we found it. rset-k, with a gas boiler in each home, had no part in that. With one line the electricity for heating and hot water rounds to the figures of the files in all four buildings. With three other readings it does not. It also fits every hour that we compared with a gas boiler in offices. The equation is that of the other combustion heaters (1137), and of the method of 2012 for these.',
    effect: 'None: it is electric. With a gas boiler, up to 0.2 % less in the studies compared'
  },
  BOILER_HEAT_BY_SERVICE: {
    subject: 'Where the heat of a gas or wood boiler among the rooms goes, DH and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'Only what the boiler loses while it heats the rooms counts for the share at work: 30 % for gas and 25 % for wood. What it loses for hot water counts for the share of a boiler at rest: 50, 75 or 100 %, by its fan and its damper. So hot water warms the rooms more, in summer too.',
    published: 'In every hour in which the boiler works, 30 % of all its losses warms the air around it, and 25 % with wood. The share of a boiler at rest holds only in an hour without work.',
    source: 'Annexe III §8.19.3.4, equation 1118 and tables 121 and 122, p. 708',
    appliesTo: 'Condensing gas boilers and wood boilers that make hot water and stand in the heated rooms. In DH not behind a heat pump',
    words: { dh: 'boiler-heat', cep: 'boiler-heat' }, closest: ['dh', 'cep'], offices: ['dh', 'cep'], confidence: 'HIGH',
    evidence: 'With the next rule it fits every hour that we compared, in two buildings of homes, and in offices with a gas and with a wood boiler. By the text less than half of this heat arrives in an hour with hot water alone. All have a boiler with a fan. In three studies of flats with a boiler in each home the two rules bring the DH and the Cep of all four buildings closer. For two of these studies we had written down that the DH would rise before we looked. The third was kept until the rules were fixed. The gas for heating was 1 to 2 % too high there, and rounds to the figure of the file now, or is 0.1 kWh/m² from it.',
    effect: 'None: it is electric. Alone it lowers the Cep of the four buildings by 0.1 to 0.5 %, and raises the DH of three by 1.3 to 1.8 %'
  },
  BOILER_EFFICIENCY_IN_USE: {
    subject: 'Efficiency of a gas boiler in use, DH and Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The efficiency changes by 0.2 points a degree on the lower heating value, and the power at part load stays as entered. Above part load the efficiency follows a straight line with the heat that the boiler gives. The loss at rest is divided by the efficiency at full load. Water may be as cool as the maker states.',
    published: 'The 0.2 points are on the higher heating value, and the power at part load changes with them. Above part load the losses follow a straight line, not the efficiency. The loss at rest stays as entered, and the water has at least 30 °C.',
    source: 'Annexe III §8.19.3.1 to §8.19.3.3, equations 1078 to 1080, 1086 to 1088, 1092 and 1095, pp. 699 to 706',
    appliesTo: 'Condensing gas boilers. In DH not behind a heat pump',
    words: { dh: 'boiler-efficiency', cep: 'boiler-efficiency' }, closest: ['dh', 'cep'], offices: ['dh', 'cep'], confidence: 'MEDIUM',
    evidence: 'Up to part load it fits the gas in every hour that we compared, in two buildings of homes and one of offices, and by the text it fits none. Above part load it fits every hour of those offices. The 44 hours that we saw in two other buildings fitted to within 0.1 % of the gas before the line was made exact, and were not compared again. Water below 30 °C was there in one building only. We expected less gas and found 0.1 % more in the blocks of flats with a boiler in each home.',
    effect: 'None: it is electric. Alone it changes the Cep of ten buildings with such a boiler by −0.3 to +0.2 %'
  },
  WOOD_BOILER_LOSS_OF_2012: {
    subject: 'Wood boiler with an unknown loss at rest, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The default is that of the method of 2012 for boilers loaded by hand: 8.5 % × P^−0.4 of the nominal power P in kW, which is 1.9 % at 40 kW. It holds for water at 70 °C and does not follow the temperatures.',
    published: 'The default is 14 % × P^−0.28 of the nominal power P in kW, which is 5 % at 40 kW, for water 30 °C warmer than the air. At 70 °C it is about twice as large.',
    source: 'Annexe III §8.19.3.1.4, equation 1074 and table 118, and equation 1080',
    appliesTo: 'Wood boilers without a declared loss at rest',
    words: { cep: 'wood-boiler-loss' }, closest: ['cep'], offices: ['cep'], confidence: 'MEDIUM',
    evidence: 'Found on one study, rset-p, with boilers of two sizes. Without the rule its Cep is 77 and 85 % too high in the two buildings. Since then we compared offices with a wood boiler of a third size, which had no part in finding it: the loss fits every hour, and it is the same in all of them. The file of rset-p may say that its boilers load themselves. The default for those was another one in 2012, and gives 8 % too much.',
    effect: 'None: it is electric'
  },
  WOOD_BOILER_IN_USE_OF_2012: {
    subject: 'Wood boiler at work, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The higher heating value counts as 1.3 times the lower one, in what the boiler loses and in what it burns. Above part load the efficiency follows a straight line with the heat that the boiler gives.',
    published: 'The higher heating value is 1.08 times the lower one. Above part load the losses follow a straight line, not the efficiency.',
    source: 'Annexe III §8.19.3.1 to §8.19.3.3, table 116 and equations 1092 and 1095',
    appliesTo: 'Wood boilers',
    words: { cep: 'wood-boiler-work' }, closest: ['cep'], offices: ['cep'], confidence: 'MEDIUM',
    evidence: 'Both are those of the method of 2012, and the text in force changed them. Found on offices with one wood boiler, where it fits every hour that we compared. By the text only the hours without work fit. rset-p, flats with wood boilers, had no part in that: its Cep goes from 0.5 % too high in both buildings to the figures of the file, 71.4 and 76.4 kWh/m². All these boilers burn pellets and have less than 70 kW.',
    effect: 'None: it is electric'
  },
  EQUIPMENT_FOLLOWS_AT_ONCE: {
    subject: 'First day of the heating and of the cooling season, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'The equipment follows the season of the group in the hour in which it changes.',
    published: 'It follows at the start of the next day.',
    source: 'Annexe III §8.4.3, equations 839 to 841',
    appliesTo: 'Every building',
    words: { cep: 'season-at-once' }, closest: ['cep'], offices: ['cep'], confidence: 'HIGH',
    evidence: 'It fits in every home that we compared, with and without cooling, at the start and at the end of the season. The Cep of offices and teaching takes it because their equipment follows the same equations. It changes that by 0.5 % at most, so their files do not test it.',
    effect: 'Cep at most 0.3 higher'
  },
  STANDBY_OF_COOLING_MODE: {
    subject: 'Reversible heat pump: power at rest in cooling, Cep',
    status: 'OWN_HYPOTHESIS',
    changes: 'In cooling the machine takes the share of its own cooling mode, 1 % by default, of the power that it absorbs in cooling at its rating point. A machine whose study file gives one share for all its modes keeps that one.',
    published: 'It takes the power at rest of its heating mode in cooling too: 2 % by default of the power that it absorbs in heating.',
    source: 'Annexe III §8.23.3.6.1, equations 1277 to 1279, p. 808',
    appliesTo: 'Air-to-air machines on outdoor air that heat and cool, and heat pumps that warm and cool water, also in offices',
    words: { cep: 'cooling-standby' }, closest: ['cep'], offices: ['cep'], confidence: 'MEDIUM',
    evidence: 'In two studies the electricity for cooling was 7 and 13 % below the file while the need for cold agreed. With the rule both totals round to the figure in the file, which has one decimal. Both studies had a part in finding it. In one of two groups that share a machine it stays 3 % low. In a third study, which had no part in it, the rule moves the electricity for cooling the other way, down, and closer to the file. We knew the direction of that difference before the test. In an office with fan coils, `rset-ao`, the electricity for cooling goes from 15 to 2 % above the file. We knew its results. In `rset-an`, whose file has one entered share for all modes, it stays the same, and agrees in three months of four.',
    effect: 'None: it has no air conditioning. Our example with an air conditioner that heats and cools uses 2 % less electricity for cooling, and its Cep is 0.6 % lower'
  },
  INVERTER_CURVE_POINTS: {
    subject: 'Solar panels: efficiency of an inverter without a known curve',
    status: 'OWN_HYPOTHESIS',
    changes: 'The efficiency is read at the loads that the text lists for a measured curve (5, 10, 25, 50, 75 and 100 %), with straight lines between them. That gives less between 10 and 25 % of load.',
    published: 'It rises in a straight line to 90 % at a load of 20 %, and stays there.',
    source: 'Annexe III §12.4.3, case 1',
    appliesTo: 'Solar panels behind an inverter with default values',
    words: { cep: 'inverter-points' }, closest: ['cep'], offices: ['cep'], confidence: 'HIGH',
    evidence: 'With the next rule it explains the electricity of panels to within about 0.3 % of the year.',
    effect: 'None: it has no panels. Panels give 1 to 2 % less with both rules'
  },
  PANEL_TILT_AS_RADIANS: {
    subject: 'Solar panels: heat that a panel sends to the sky',
    status: 'OWN_HYPOTHESIS',
    changes: 'The number of degrees of the tilt is taken as radians in both cosines. At 30° the panels then send less heat to the sky, so they are warmer and give less.',
    published: 'The factor for the sky is half of one plus the cosine of the tilt in degrees, for the panel and for the test at 30°.',
    source: 'Annexe III §12.3.3.1, equations 2369 and 2370',
    appliesTo: 'Solar panels',
    words: { cep: 'panel-sky' }, closest: ['cep'], offices: ['cep'], confidence: 'HIGH',
    evidence: 'With it the production fits closely, at a tilt of 30°. Other tilts are not compared.',
    effect: 'None: it has no panels. Panels give 1 to 2 % less with both rules'
  }
} as const satisfies Record<string, OfficialDifference>;

export type DifferenceId = keyof typeof officialDifferences;
/** The rules that a calculation knows. */
export type DifferenceOf<Indicator extends ComparedIndicator> = {
  [Id in DifferenceId]: (typeof officialDifferences)[Id]['words'] extends Readonly<Record<Indicator, string>> ? Id : never
}[DifferenceId];

/** One rule, beside the published rule it replaces, as a report has it. */
export interface Hypothesis<Id extends DifferenceId = DifferenceId> {
  readonly id: Id;
  readonly status: 'OWN_HYPOTHESIS';
  readonly changes: string;
  readonly published: string;
  /** Where the published rule is written. */
  readonly source: string;
  /** The rule changes nothing in a building without this. */
  readonly appliesTo: string;
}

/**
 * How a calculation is asked for other rules than the published ones. `closest` takes those that official results seem to
 * follow, as this version knows them. The other names say each rule by a word: `hypotheses:opaque-sun+bridge-sun`.
 */
export type ComparisonProfile = 'closest' | `hypotheses:${string}`;
const PREFIX = 'hypotheses:', CLOSEST = 'closest';

/** Asked in every hour of a year, so each answer is kept. */
const answers = new Map<string, readonly DifferenceId[]>();
/** The rules that this name asks for, or nothing when it is no name. The words may stand in any order. */
export function rulesOfProfile(indicator: ComparedIndicator, profile: unknown): readonly DifferenceId[] | undefined {
  if (typeof profile !== 'string') return undefined;
  const key = `${indicator} ${profile}`;
  if (!answers.has(key)) {
    const found = readProfile(indicator, profile);
    // Only names are kept: what a caller can invent has no end.
    if (found === undefined) return undefined;
    answers.set(key, found);
  }
  return answers.get(key);
}
function readProfile(indicator: ComparedIndicator, profile: string): readonly DifferenceId[] | undefined {
  const entries = Object.entries(officialDifferences) as [DifferenceId, OfficialDifference][];
  if (profile === CLOSEST) return entries.filter(([, rule]) => rule.closest.includes(indicator)).map(([id]) => id);
  if (!profile.startsWith(PREFIX)) return undefined;
  const words = profile.slice(PREFIX.length).split('+'), known = new Set(profileWords(indicator));
  if (new Set(words).size !== words.length || words.some(word => !known.has(word))) return undefined;
  return entries.filter(([, { words: own }]) => own[indicator] !== undefined && words.includes(own[indicator])).map(([id]) => id);
}

/** The words that the names of a calculation can have, each once. */
export const profileWords = (indicator: ComparedIndicator): readonly string[] =>
  [...new Set(Object.values(officialDifferences as Record<string, OfficialDifference>).flatMap(({ words }) => words[indicator] ?? []))];

/** Whether the DH or the Cep of offices and teaching takes this rule (AMB-531). */
export const isForOffices = (id: DifferenceId, indicator: 'dh' | 'cep'): boolean => (officialDifferences[id] as OfficialDifference).offices?.includes(indicator) === true;

/**
 * The rules that the DH or the Cep of offices and teaching takes from a profile. `closest` keeps those that are marked for it.
 * A profile that names another rule gives nothing, because that rule is about homes or was found in homes only.
 */
export function officeProfile(indicator: 'dh' | 'cep', profile: unknown): ComparisonProfile | undefined {
  const rules = rulesOfProfile(indicator, profile), known = rules?.filter(id => isForOffices(id, indicator));
  if (!rules || !known?.length || (profile !== CLOSEST && known.length !== rules.length)) return undefined;
  return `${PREFIX}${[...new Set(known.map(id => (officialDifferences[id] as OfficialDifference).words[indicator]))].join('+')}`;
}
/** The words that such a profile can have. */
export const officeProfileWords = (indicator: 'dh' | 'cep'): readonly string[] => profileWords(indicator).filter(word => officeProfile(indicator, PREFIX + word) !== undefined);

export const unknownProfile = (indicator: ComparedIndicator, name: string, value: unknown): string =>
  `Unknown ${name} profile ${JSON.stringify(value) ?? String(value)}. Choose published, closest, or "hypotheses:" and one or more of these words with a + between them: ` +
  profileWords(indicator).join(', ') + '. In a saved declaration, omit the field for the published method.';

/** The reader of a report owns it, so it gets a copy of the rules. */
export function describeRules<Id extends DifferenceId>(ids: readonly Id[]): readonly Hypothesis<Id>[] {
  return ids.map(id => {
    const { status, changes, published, source, appliesTo } = officialDifferences[id];
    return { id, status, changes, published, source, appliesTo };
  });
}
