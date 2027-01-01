# Restaurants and private sports buildings

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md).

The Bbio, DH, Cep and Cep,nr are calculated for the four kinds of restaurants (uses 13 to 16 of Annexe III Tableau 4) and for private sports buildings (use 28). **No study has checked them.** A restaurant goes the same way as a [school canteen](teaching.md#dh-and-cep-of-school-canteens), and a private sports building the same way as a [school sports hall](sports-halls.md). What is said there holds here too, with the numbers of this page. They are declared as in [the guide](../parts.md#restaurants), or read from a [study file](../rsee/import.md#canteens-restaurants-and-sports-halls).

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

## In a study file

- **AMB-663 · Restaurants and private sports buildings in a study file** (Tableau 78 and chapter 15). The format has a field of its own for the rooms of each use: `Locaux_Restauration_Continue` (13), `Locaux_Restaurant_1_Repas_5_7` (14), `Locaux_Restaurant_2_Repas_jour_7_7` (15), `Locaux_Restaurant_2_Repas_jour_6_7` (16) and `Locaux_Gymnase_salle_de_sport_prive` (28). It gives three numbers for a restaurant and five for a sports building. We read them in the order of chapter 15, as for canteens and school halls (AMB-504).
  - *One field for two uses.* A canteen with one meal a day has the same field as use 14, because the format has none with « scolaire ». The usage of the zone tells them apart.
  - *Windows of a private sports building* say which rooms they light, as those of a school hall (AMB-505).
  - *Doubt:* medium. We have seen no file with these uses.
