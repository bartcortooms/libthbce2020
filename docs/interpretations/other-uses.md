# Restaurants, private sports buildings and shops

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md).

The Bbio, DH, Cep and Cep,nr are calculated for the four kinds of restaurants (uses 13 to 16 of Annexe III Tableau 4), for private sports buildings (use 28) and for shops (use 17). **No study has checked them.** A restaurant goes the same way as a [school canteen](teaching.md#dh-and-cep-of-school-canteens), and a private sports building the same way as a [school sports hall](sports-halls.md). A shop goes the way of [offices](offices.md), and its large sales area that of a sports hall. What is said there holds here too, with the numbers of this page. They are declared as in the guide ([restaurants](../parts.md#restaurants), [shops](../parts.md#shops)), or read from a [study file](../rsee/import.md#canteens-restaurants-and-sports-halls).

## Bbio, DH and Cep

- **AMB-662 · Restaurants and private sports buildings** (§4.1.3, chapter 15, and the tables below). Each use has a timetable of its own from the same [workbook](../sources.md) as teaching (AMB-471), its own maxima and its own row in each table.

  | | 13: all day, 18 h | 14: 1 meal, 5 days | 15: 2 meals, 7 days | 16: 2 meals, 6 days | 28: private sports | Source |
  | --- | --- | --- | --- | --- | --- | --- |
  | People, on an open day | 6 to 24 h | 9 to 15 h | 10 to 15 and 17 to 23 h | 10 to 15 and 17 to 23 h | 8 to 21 h, Sunday to 18 h | chapter 15 |
  | Air, light and setpoints | from 5 h | 8 to 14 h | 8 to 14 and 16 to 22 h | 9 to 14 and 16 to 22 h | as the people | chapter 15 |
  | Closed weeks | none | last of December | none | none | first of January, last of December | chapter 15 |
  | Fresh air with and without people, m³/h per m² | 10 and 0.5 | 10 and 0.5 | 10 and 0.5 | 10 and 0.5 | 3 and 0 | Tableau 56-1, pp. 334 and 335 |
  | Highest Bbio before the term for the place | 245 | 100 | 206 | 177 | 94 | II.I |
  | Highest DH in category 1, °C·h | 2500 | 250 | 1600 | 1250 | 2000 | III.III |
  | The same with cooling in H2d and H3 | 5000 | 650 | 3500 | 2500 | 4600 | III.III |
  | The same in category 2 | 5000 | 650 | 3500 | 2500 | 5000 | III.IV |
  | Cep and Cep,nr before the term for the place | 578 and 282 | 275 and 132 | 446 and 219 | 412 and 214 | 148 and 112 | II.II |
  | Hot water at 40 °C, litres per m² and week | 19.5 | 2.2 | 5.3 | 4.7 | 33.9 | Tableau 277, p. 1054, and chapter 15 |
  | Cold plugs in an hour with a draw | 2 | 2 | 2 | 3 | 2 | Tableau 279, p. 1072 |
  | Trips in a lift for each person in a year | 2190 | 510 | 1460 | 1248 | 2680 | Tableau 310, p. 1301 |
  | Part of the floor with people by day, for ceiling fans | 0.7 | 0.7 | 0.7 | 0.7 | 0.75 | Tableau 257, pp. 994 to 997 |

  - *Hot water of a restaurant with two meals on six days.* The text contradicts itself. Tableau 277 (p. 1054) and the summary on p. 25 print **19.5** litres, and the sheet of this use in the workbook has **4.7**. We take 4.7. Page 1055 says that the conventional scenarios fix this amount, and p. 1409 names the workbook as those scenarios. The same restaurant on seven days needs 5.3 litres, and six sevenths of that is 4.5. And 19.5 is the number of use 13, so it looks like a slip of copying. The [specification](../../spec/components/hot-water-needs-of-other-uses.yaml) came to the same answer from the text alone. *Doubt:* medium, as the method prints 19.5 twice. *Effect:* with 19.5 the Cep of an invented restaurant goes from 80 to 93.
  - *Maxima.* They hold for permits from 1 May 2026 (annex to article R. 172-4), and the edition from 1 July 2026 has the same values. Only the place counts, with a term for Bbio and another for Cep and Cep,nr (III.I and III.II, numbers 13 to 16 and 28). `bbioCeilingOf` and `cepCeilingsOf` give them. In category 3 there is no highest DH: the annexe says so for restaurants, and has no column for private sports, as for school halls (AMB-643).
  - *No hot water.* §9.24.2 (p. 1294) names none of these uses among those that get small electric heaters in a project without hot water. So such a project is refused, as for canteens.
  - *Cooling allowance.* 0.009 for each °C·h from 350 up to the highest DH (Tableau 335, pp. 1383 and 1384). In category 1 a restaurant with one meal a day stays below 350, so it never has one.
  - *Light, shutters and air through the windows.* The rooms of a restaurant are those of a canteen in Tableau 78 (p. 489), and those of private sports are those of a school hall (p. 491), also with a room of large volume (pp. 229 and 482). Restaurants have the shutters of « restauration » and private sports those of « autres usages » (Figure 34, pp. 195 and 196). Air crosses a sports building through open windows and not a restaurant (Tableau 43, p. 266).
  - *Shutters in the afternoon.* With two meals a day nobody is there from 15 to 17 h. That is a short absence, in which the shutters stay as by day (Eq. 52), as for a canteen with three meals.
  - *Ceiling fans by night.* Tableau 257 lets a restaurant that is open all day have them in 0.7 of its floor at night too. Its people are there from 6 to 7 h and from 23 to 24 h. The library has fans by day alone in buildings without homes (AMB-659), and refuses others.
  - *Closest rules* are those of canteens and sports halls. The physics is the same. Nothing supports or contradicts them in these uses.
  - *Not calculated:* heat taken back from cold rooms (chapter 16.23, p. 1825), which is made for restaurants.
  - *Doubt:* small, but for the hot water of use 16.

- **AMB-664 · Shops** (§4.1.3, chapter 15, §7.1.3, and the tables below). Use 17 has its timetable from the same workbook.

  | | Shop (17) | Source |
  | --- | --- | --- |
  | People | Monday to Saturday, 7 to 22 h, at most 0.15, 0.25 and 0.2 per m² in large and small sales areas and the reception | chapter 15 |
  | Setpoints, air and light | 6 to 21 h, no closed weeks | chapter 15 |
  | Fresh air with and without people, m³/h per m² | 3.7 and 0, so 60 m³/h for a group | Tableau 56-1, p. 334 |
  | Highest Bbio before the other terms | 170 | II.I and III.I.17 |
  | Highest DH in category 1, with cooling in H2d and H3, and in category 2 | 3300, 8000 and 9500 °C·h. None in category 3 | III.III and III.IV |
  | Cep and Cep,nr before the other terms | 182 and 163 | II.II and III.II.17 |
  | Hot water at 40 °C | 0.24 L per m² and week, 2 cold plugs | Tableaux 277 and 279, pp. 1054 and 1072 |
  | Trips in a lift for each person in a year | 4158 | Tableau 310, p. 1301 |
  | Part of the floor with people by day, for ceiling fans | 0.93 | Tableau 257, pp. 995 and 996 |
  | Default airtightness | 3 m³/(h·m²), 1.7 in all other uses calculated here without homes | Tableau 30, p. 154 |

  - *Half an hour.* From 6 to 7 h the workbook has 0.5 for air and light. Eqs. 45 and 54 multiply, so that hour has an index of 0.5, while Table 3 (pp. 52 and 53) knows only yes and no. We count half of the light, and the whole flow of air, because pages 331 and 336 know only two flows. The specification has the same answers for the [air](../../spec/components/bbio-ventilation-flows.yaml) and the [light](../../spec/components/artificial-lighting-of-other-uses.yaml). *Doubt:* medium for the light, high for the air.
  - *Lamps of sales areas* count for at least 4.5 W/m² in the DH and the Cep, whatever the project has (§7.1.3.2.2, p. 481). Page 474 still has 20 W/m² below which a shop needs more lamps, and 50 W/m² for those of a small shop, but no formula uses them. Page 481 names Th-C alone. That its rule holds for the DH too is our reading, as for the desk lamps of offices.
  - *Large volume.* Page 229 counts any sales area as a room of large volume, and page 482 only one of more than 300 m². We follow page 482, which lists the rooms by the names of Tableau 78. Such a room has the type `LARGE_SALES_AREA`, and the windows of its group say in `lights` which rooms they light. A group without one leaves `lights` out. *Doubt:* small.
  - *Maxima.* They hold for permits from 1 May 2026. Beside the term for the place, a shop of up to 500 m² may have 47.5 − 0.095 × area more points of Bbio. Its Cep and Cep,nr have the term (113 − 0.226 × area) / 163. The area is that of all shops in the building (Chapter II.I). In category 3 both have a term more: 0.2 for Bbio and 0.05 for Cep and Cep,nr. `bbioCeilingOf` and `cepCeilingsOf` ask for `referenceArea` and `category`.
  - *No hot water* in the project: small electric heaters are assumed, as in offices (§9.24.2, p. 1294).
  - *Cooling allowance.* 0.009 for each °C·h from 350 up to the highest DH (Tableau 335, p. 1383).
  - *Shutters* are those of « autres usages », with Pocc 0.7 and Pderog 0.1 (Figure 34, p. 196). Air crosses the building through open windows (Tableau 43, p. 266).
  - *Closest rules* are those of offices, teaching and sports halls. The rule for the daylight of rooms (AMB-510) leaves out a group with a large sales area, as it does a sports hall. Nothing supports or contradicts them in a shop.
  - *Not calculated:* chilled cabinets and cold rooms. The method has no electricity for them, and nothing of what they do to the rooms.
  - *Doubt:* small, but for the half hour.

## In a study file

- **AMB-663 · Restaurants and private sports buildings in a study file** (Tableau 78 and chapter 15). The format has a field of its own for the rooms of each use: `Locaux_Restauration_Continue` (13), `Locaux_Restaurant_1_Repas_5_7` (14), `Locaux_Restaurant_2_Repas_jour_7_7` (15), `Locaux_Restaurant_2_Repas_jour_6_7` (16) and `Locaux_Gymnase_salle_de_sport_prive` (28). It gives three numbers for a restaurant and five for a sports building. We read them in the order of chapter 15, as for canteens and school halls (AMB-504).
  - *One field for two uses.* A canteen with one meal a day has the same field as use 14, because the format has none with « scolaire ». The usage of the zone tells them apart.
  - *Windows of a private sports building* say which rooms they light, as those of a school hall (AMB-505).
  - *Doubt:* medium. We have seen no file with these uses.
- **AMB-665 · Shops in a study file** (Tableau 78, chapter 15 and Tableau 35). `Locaux_Commerce_Magazin_ZI` numbers the rooms from 0 to 5. We read them in the order of chapter 15: toilets, showers, sales areas above and up to 300 m², circulation and reception, and service rooms.
  - *Windows.* In a group with a large sales area, `Type_volume` and `Type_Baie` say which rooms each window lights, as in a sports hall (AMB-505). In a group without one, a window that the file gives to a large volume lights the other rooms, with the note `NO_LARGE_ROOM`. Otherwise its light would be lost.
  - *Default airtightness* (`Valeur_Saisie_Defaut_Q4PaSurf` 0) is 3 m³/(h·m²) (AMB-572).
  - *Doubt:* medium. We have seen no file with a shop.
