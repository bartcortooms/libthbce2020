# Sports halls

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md).

The Bbio is calculated for municipal and school sports halls (use 25). **No study has checked them.** They have no DH and no Cep here, and `importRsee` does not open their files: a sports hall is declared, by itself or as another [part](../parts.md#sports-halls) of a school. Private sports buildings (28) and changing rooms alone (18) are uses of their own, and not here yet.

## Bbio of sports halls

- **AMB-500 · Sports halls** (§4.1.3, chapter 15, Tableau 56-1, Tableau 78, Tableau 43 and Figures 34, 37-3, 40-3 and 43-3). Use 25 has a timetable from the same [workbook](../sources.md) as teaching (AMB-471), the rows of its own in each table, and the shutters and blinds of the family « autres usages ».
  - *Rooms.* `SPORTS_HALL` is « Salle de sport », `CIRCULATION` « Circulation Accueil », `SHOWERS` « Douches collectives » and `SERVICE_ROOM` « Local service ». `SANITARY` is the toilets and changing rooms: « Sanitaires vestiaires » in chapter 15 and « Sanitaires collectifs » in Tableau 78.
  - *Closed weeks.* The table on p. 24 says one week in December. The sheet is empty in the last week of December and also in the first of January. We follow the sheet, as for schools (AMB-480). In the third and fourth week of August it halves the people and not the zone, so air and light run in full.
  - *A number typed as text.* One of those halves, for the changing rooms (cell J394), is the text « 0;5 ». We read 0.5, as in the other rooms.
  - *Air without people.* Tableau 56-1 gives 0 m³/h per m², but Eqs. 405 and 408 take at least 60 m³/h. So each group has 60 m³/h at night, whatever its area.
  - *Heat.* A person in the hall gives 300 W and one in the changing rooms 90 W, but both give 55 g of water per hour. Nothing else gives heat or water. We keep that as it is.
  - *Doubt:* small for what is printed, medium for the whole until a study has checked it.
- **AMB-501 · Which rooms a window lights** (pp. 229, 230, 277 and 482 to 485, Eqs. 262 to 270, 783 and 784). A sports hall counts as a room of large volume, whatever its real size. Its windows light only the hall, and the others only the other rooms. So every window of the building says in `lights` which rooms it lights: `LARGE_ROOM`, `LARGE_ROOM_EVENLY` or `OTHER_ROOMS`. These are Type_baie 0, 1 and 2 of Tableau 35. There is no default, because a wrong choice moves daylight between rooms without a trace.
  - *Misprints.* The numbers of the three kinds differ between p. 219, Tableau 76 and pp. 229, 230 and 482 to 485, and the sums of pp. 276 to 278 all print the kind 0. We follow Tableau 35 and the equations of §7.1.3.4, as the [specification](../../spec/README.md) does. The hall then agrees with the cases that it calculated apart from the library.
  - *Daylight and lamps.* In both kinds of rooms the light at the lamps follows from the share of the room that daylight reaches by the same steps (pp. 494 and 495). The hall has other reflections: 0.5 for the ceiling, not 0.7, and half as much wall as floor.
  - *Not checked:* that every hall has a window. One without any daylight is allowed, with its lamps on in full (note to Eq. 784).
  - *Doubt:* small.
- **AMB-502 · Roof windows spread evenly over a hall** (pp. 230, 472 and 482). They light the whole hall alike, and more of their light reaches the floor. The text asks for two distances, between the centres of the windows: less than the height of the hall from one to the next, and less than half that height from the outer ones to the edge. A declaration does not hold those distances, so whoever declares `LARGE_ROOM_EVENLY` answers for them.
  - *Refused:* a hall where daylight does not reach all of the floor (p. 482), and a hall with other roof windows that are not spread evenly (p. 472). It may have ordinary windows in its walls too.
  - *Which windows can be.* The text says « horizontales », and gives two limits. Page 230 sorts the windows with « Si βb = 0 alors la baie est horizontale sinon c'est autre ». Page 232 sets a convention « pour la suite des calculs »: horizontal is anything below 60°. We take 60°, because p. 492 names saw-tooth roofs (« sheds ») among the roof windows of this kind, and their glass never lies flat.
  - *Doubt: medium* for roofs with a slope. *Effect:* with the same light through the windows, the floor gets about 1.7 times as much from evenly spread ones. With the limit of p. 230, a hall under a sloping roof would count less daylight and more light from lamps.
- **AMB-503 · Highest Bbio of sports halls** (annex to article R. 172-4, II.I, III.I and III.I.25). `sportsHallBbioCeiling` gives 94 points with the term for the place. In zones H2d and H3 below 400 m that term adds 55 %. Area, noise and the category of external constraints change nothing. The use is in the annex from 1 May 2026 on and not in the one before, so there is no maximum for an earlier permit.
  - *Doubt:* none for the values.
