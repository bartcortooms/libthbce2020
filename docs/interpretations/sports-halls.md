# Sports halls

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md).

The Bbio is calculated for municipal and school sports halls (use 25). **No study has checked them.** They have no DH and no Cep here. A sports hall is declared, by itself or as another [part](../parts.md#sports-halls) of a school, or read from a [study file](../rsee/import.md#canteens-and-sports-halls). Private sports buildings (28) and changing rooms alone (18) are uses of their own, and not here yet.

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

## Sports halls and canteens in a study file

We have seen no study file with a sports hall or a canteen. What follows rests on the published format and on the text. The tests use invented files.

- **AMB-504 · Kinds of rooms of sports halls and canteens in a study file** (chapter 15 and Tableau 78). A lighting record has a number for the kind of room, which the format does not explain. We read it in the order of chapter 15, as for teaching ([AMB-473](teaching.md)). Any other number is refused.
  - *Sports halls* (`Locaux_Gymnase_municipal_scolaire`, 0 to 4): circulation, sports hall, service room, toilets and changing rooms, showers. The format has another field for private sports buildings.
  - *Canteens* (0 to 2): dining room, kitchen, service room. Tableau 78 has the same order. The format has no field with the word school. `Locaux_Restaurant_1_Repas_5_7` has the name of the timetable of use 26, one meal a day on five days, and `Locaux_Restaurant_3_Repas_jour_5_7` that of use 27. Use 14, a restaurant with one meal a day, has the same rooms.
  - *Another order is possible for sports halls.* In Tableau 78 (p. 490) the order is hall, circulation, toilets, showers, service room. Then 0 and 1 change places, and 2, 3 and 4 are toilets, showers and the service room. The one file for higher education that we have seen follows chapter 15. As a check, a file is refused when it asks for more light (`Eiproj`) in circulation than in the hall, because the text gives the hall three times as much.
  - *How a real file would settle it.* These signs say that it follows Tableau 78. The first two are enough together, and the first real file should be checked for all of them.
    - Room 0 has most of the floor (`Rat_local`). Chapter 15 counts 65 % for the hall and 10 % for circulation.
    - Room 0 has about 300 lux (`Eiproj`) and room 1 about 100. This is the case that is refused.
    - Windows light the hall (`Type_volume` 0), but room 1 has no daylight (`Ratio_ecl_nat` 0) and room 0 does.
    - Room 4 has the weak or rarely used lamps of a service room, and room 2 has not.
    - The light of our Bbio is about half of that in the results of the file. With the floor shares of chapter 15 and no daylight, the wrong order gives 1.8 W/m² for the lamps in place of 4.0.
  - *Doubt:* small for canteens, medium for sports halls until a real file has shown its numbers. *Effect:* large if the order is wrong, because the hall is most of the building.
- **AMB-505 · Which rooms a window lights in a study file** (Tableau 35, pp. 229, 230 and 242). `Baie/Type_volume` and `Baie/Type_Baie` have the names and the codes of Tableau 35, and the format allows exactly those numbers. Type_volume 1 is another room, and the text then sets Type_baie to 2 whatever was entered, so we do not read it. With Type_volume 0 the window belongs to the hall: Type_Baie 0 is `LARGE_ROOM` and 1 is `LARGE_ROOM_EVENLY` (AMB-501 and AMB-502).
  - *Refused:* a missing or unknown Type_volume, and a window of the hall whose Type_Baie is missing or 2. So is what a declaration refuses, such as a wall window that lights the hall evenly.
  - *A hall that no window lights* is read as written, with the note `HALL_WITHOUT_DAYLIGHT`. It can be true, but also a field that somebody left at its default.
  - *Misprint.* Page 229 says « Vol-local = 1 » for a large volume, the reverse of Type_volume in Tableau 35 and on p. 242. We follow the last two, which speak of the window.
  - *Doubt:* small.
- **AMB-506 · Several uses in one building of a study file** (§4.2.3, p. 65, §5.5, p. 161, and Eqs. 2375 to 2378). `importRseeUses` reads each use as if it were alone, and `simulateBbioParts` adds their needs up over all floor areas, as for homes beside offices ([AMB-460](zones.md)). Each use is one zone, and homes can be two zones of flats.
  - *Refused:* several zones of one use beside other uses, a sunlit space that touches two uses (AMB-461), and any use that is not calculated. The date of the permit has to suit every part, so a school of 2023 with a canteen is refused: the rules for canteens began on 1 May 2026.
  - *No DH and no Cep.* They depend on equipment that the uses may share (AMB-462 and AMB-463).
  - *Doubt:* small for the sum, the same as for homes and offices.
