# Uses that came in 2026

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md).

The Bbio, DH, Cep and Cep,nr are calculated for the four kinds of restaurants (uses 13 to 16 of Annexe III Tableau 4), for private sports buildings (use 28), for shops (use 17), for libraries (use 6), for crèches (use 12), for changing rooms on their own (use 18), for hotels by night (uses 8 and 9) and by day (uses 10 and 11), for care homes (use 19), for health establishments by night (use 20) and by day (use 21), for airports (use 22) and for industry (uses 23 and 24). **No study has checked them.** A restaurant goes the same way as a [school canteen](teaching.md#dh-and-cep-of-school-canteens), and a private sports building the same way as a [school sports hall](sports-halls.md). A shop goes the way of [offices](offices.md), and its large sales area that of a sports hall. So do libraries, hotels, health establishments and airports, and crèches with the blinds of teaching. Industry does too, with a production hall that is lit as a sports hall. The night part of a hotel and a care home have the blinds of homes. What is said there holds here too, with the numbers of this page. They are declared as in the guide ([restaurants](../parts.md#restaurants), [shops](../parts.md#shops), [libraries, crèches and changing rooms](../parts.md#libraries-crèches-and-changing-rooms), [hotels, health establishments and airports](../parts.md#hotels-health-establishments-and-airports), [industry](../parts.md#industry)), or read from a [study file](../rsee/import.md#canteens-restaurants-and-sports-halls).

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
  - *Ceiling fans by night.* Tableau 257 lets a restaurant that is open all day have them in 0.7 of its floor at night too. Its people are there from 6 to 7 h and from 23 to 24 h. Nobody sleeps there, so such fans may run at full speed (AMB-659).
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

- **AMB-666 · Libraries, crèches and changing rooms** (§4.1.3, chapter 15, and the tables below). Each use has its own timetable from the same workbook, and its own rows of the tables.

  | | Library (6) | Crèche (12) | Changing rooms (18) | Source |
  | --- | --- | --- | --- | --- |
  | People | 9 to 12 and 14 to 19 h, on Friday to 23 h, on Saturday 9 to 12 h | Monday to Friday, 7 to 19 h | 8 to 21 h, on Sunday to 18 h | chapter 15 |
  | Normal and lowered heating | 19, 16 and 7 °C | 21, 18 and 7 °C | 19, 16 and 7 °C | chapter 15 |
  | Fresh air with and without people, m³/h per m² | 5.6 and 0.46 | 4.7 and 0.75 | 6.7 and 6.7 | Tableau 56-1, pp. 334 and 335 |
  | Highest Bbio before the other terms | 117 | 139 | 225 | II.I and III.I.6, 12 and 18 |
  | Highest DH in category 1, with cooling in H2d and H3, and in category 2 | 900, 2200 and 2400 °C·h | 550, 1600 and 1600 °C·h | 1000, 2200 and 2200 °C·h | III.III and III.IV |
  | Cep and Cep,nr before the other terms | 105 and 93 | 182 and 150 | 306 and 242 | II.II and III.II.6, 12 and 18 |
  | Hot water at 40 °C, L per m² and week | 0.2 | 0.714 | 79 | Tableau 277, pp. 1053 and 1054 |
  | Cold plugs | 3 | 2 | 2 | Tableau 279, p. 1072 |
  | Trips in a lift for each person in a year | 1608 | 924 | 402 | Tableau 310, pp. 1300 and 1301 |
  | Part of the floor with people by day, for ceiling fans | 0.75 | 0.728 | 0.75 | Tableau 257, pp. 995 and 996 |
  | Shutters: family, Pocc and Pderog | offices, 0.7 and 0.4 | teaching, 0.7 and 0.4 | « autres usages », 0.9 and 0 | Figure 34, pp. 195 and 196 |
  | Air crosses the building through open windows | no | no | yes | Tableau 43, pp. 265 and 266 |

  - *Maxima.* They hold for permits from 1 May 2026. In category 3 those of libraries and crèches have a term more for Bbio, Cep and Cep,nr, by climate zone, and no use here has a highest DH. `bbioCeilingOf` and `cepCeilingsOf` ask for the category of these two.
  - *A cell without a digit.* The term of a crèche for H2b below 400 m prints « 0, » (III.I.12). We take 0, as in the same cell of every other use. *Doubt:* small.
  - *Hours of changing rooms.* Chapter 15 gives air « idem occupation ». The workbook has it for an hour longer from Monday to Saturday, to 22 h. Without people the flow is the same, so nothing changes in the Bbio. It also closes changing rooms in the first week of January, where chapter 15 names one week in December. We follow the workbook. *Doubt:* small.
  - *A lift beside changing rooms.* Tableau 310 gives each person 402 trips a year, and the workbook has 0 in every hour of « mobilité ». Eq. 2306 (p. 1308) then divides by 0. We let the lift run when people are there. Its energy of the year follows from the trips alone. *Doubt:* small.
  - *A last hour without children.* The workbook has a crèche occupied to 19 h, and nobody in its rooms from 18 h. We follow it.
  - *Holidays of a crèche.* In some weeks of school holidays half of the children come: the rooms have half of the people and appliances, and half of the hot water is drawn. Air and light stay as they are.
  - *Light.* Tableau 78 (p. 489) prints « 0?75 » and « 0?7 » for the circulation of changing rooms. We read 0.75 and 0.7, as for every circulation with 0.80 in the same row.
  - *No hot water* in the project: heaters are assumed in a library, and not in a crèche or in changing rooms, which the list of §9.24.2 (p. 1294) leaves out. Without hot water these two have no Cep.
  - *Closest rules* are those of offices and teaching, as the same physics. Nothing supports or contradicts them here.
  - *Doubt:* small, but for what is said above.

- **AMB-668 · Hotels and health establishments by day, and airports** (§4.1.3, chapter 15, and the tables below). The text splits a hotel and a health establishment into a day part and a night part, each a use of its own. Here are the day parts.

  | | Hotel, 0 to 2 stars (10) | Hotel, 3 to 5 stars (11) | Health (21) | Airport (22) | Source |
  | --- | --- | --- | --- | --- | --- |
  | People | 6 to 20 h, every day | 6 to 20 h, every day | 7 to 18 h, not on Sunday | 6 to 24 h, every day | chapter 15 |
  | Normal and lowered heating | 19, 16 and 7 °C | 19, 16 and 7 °C | 21, 18 and 7 °C | 19, 16 and 16 °C | chapter 15 |
  | Fresh air with and without people, m³/h per m² | 8 and 0 | 7 and 0 | 4.5 and 0 | 4 and 0.3 | Tableau 56-1, pp. 334 and 335 |
  | Highest Bbio before the other terms | 134 | 163 | 133 | 248 | II.I and III.I.10, 11, 21 and 22 |
  | Highest DH in category 1, with cooling in H2d and H3, and in category 2 | 1300, 3300 and 3400 °C·h | 1300, 3300 and 3400 °C·h | 1250, 3000 and 3300 °C·h | 12 100, 21 500 and 21 500 °C·h | III.III and III.IV |
  | Cep and Cep,nr before the other terms | 252 and 235 | 281 and 234 | 180 and 165 | 253 and 191 | II.II and III.II.10, 11, 21 and 22 |
  | Hot water at 40 °C, L per m² and week | 5.694 | 4.76 | 25.2 | 0.24 | Tableau 277, pp. 1053 and 1054 |
  | Cold plugs | 2 | 2 | 2 | 2 | Tableau 279, p. 1072 |
  | Trips in a lift for each person in a year | 2920 | 2920 | 2920 | 7665 | Tableau 310, pp. 1300 and 1301 |
  | Part of the floor with people by day, for ceiling fans | 0.5179 | 0.79 | 0.65 | 1 | Tableau 257, pp. 995 and 996 |
  | Shutters: family, Pocc and Pderog | offices, 0.8 and 0.25 | offices, 0.8 and 0.25 | offices, 0.5 and 0.25 | « autres usages », 0.9 and 0 | Figure 34, pp. 195 and 196 |
  | Air crosses the building through open windows | no | no | no | yes | Tableau 43, pp. 265 and 266 |

  - *Maxima.* They hold for permits from 1 May 2026, and category 3 has no highest DH. In category 3 a hotel gets 0.3 of its Bbio more, and nothing more for its Cep. The maxima of a health establishment depend on its area S. Its Bbio has 22 − 0.008 S points more up to 2000 m². Its Cep,nr has nothing more up to 2000 m², 49 − 0.026 S kWh/m² from there to 5000 m², and 78 less above. At 2000 and at 5000 m² these steps do not meet, by up to 6 points and 3 kWh/m². We follow the print. The Cep has the same share of its own mean.
  - *Nobody stays the night.* Tableau 4 (p. 57) gives the indicator of lodging to the night parts only. So air can move between the storeys, and the windows follow the rules of offices.
  - *People in the circulation of an airport.* Page 26 has 0.08 of them for each m², and so has the workbook, which then multiplies them by 0 in every week of the year. We follow the workbook, as for the hours of the other uses. With page 26 alone, people would give up to 1.1 W/m² more, averaged over the floor. *Doubt:* medium.
  - *Hot water of a health establishment.* Its day part uses 25.2 L, and its night part 1.68 L, which looks exchanged. Chapter 15, Tableau 277 and the workbook agree, so we take it. *Doubt:* medium, and it weighs on the Cep.
  - *The office of a small hotel* has 0.75 in Tableau 78, where every other use has 0.85 for an office. We take it as printed.
  - *The workshop of a health establishment* (« aire de production ») is no room of large volume: the list on p. 482 names those of industry only. Nor do the lamps of shops in an airport count at least 4.5 W/m², which p. 481 says of shops as a building.
  - *No hot water* in the project: heaters are assumed in an airport, and not in the other three, which the list of §9.24.2 (p. 1294) leaves out. Without hot water these have no Cep.
  - *Closest rules* are those of offices, as the same physics. Nothing supports or contradicts them here.
- **AMB-670 · Industry and crafts** (§4.1.3, chapter 15, and the tables below). Use 23 works in three shifts and never empties. Use 24 works from 8 to 18 h.

  | | Three shifts (23) | By day (24) | Source |
  | --- | --- | --- | --- |
  | People, air and light | day and night, every day | Monday to Friday, 8 to 18 h | chapter 15 |
  | Normal and lowered heating | 15, 7 and 7 °C | 15, 7 and 7 °C | chapter 15 |
  | Fresh air with and without people, m³/h per m² | 3.1 and 0 | 3.1 and 0 | Tableau 56-1, p. 335 |
  | Highest Bbio before the other terms | 257 | 69 | II.I and III.I.23 and 24 |
  | Highest DH in category 1, with cooling in H2d and H3, and in category 2 | 3200, 8000 and 8000 °C·h | 900, 2200 and 2200 °C·h | III.III and III.IV |
  | Cep and Cep,nr before the other terms | 365 and 290 | 116 and 94 | II.II and III.II.23 and 24 |
  | Hot water at 40 °C, L per m² and week | 0.24 | 0.24 | Tableau 277, p. 1054 |
  | Cold plugs | 2 | 2 | Tableau 279, p. 1072 |
  | Trips in a lift for each person in a year | 2190 | 1040 | Tableau 310, p. 1301 |
  | Part of the floor with people by day and by night, for ceiling fans | 0.7 and 0.6 | 0.7 and 0 | Tableau 257, p. 996 |
  | Shutters: family, Pocc and Pderog | « autres usages », 0.7 and 0.1 | « autres usages », 0.7 and 0.1 | Figure 34, p. 196 |
  | Air crosses the building through open windows | yes | yes | Tableau 43, p. 266 |

  - *The last week of December.* Chapter 15 says « occupée à 50 % », and the workbook has 0.5 in every table of that week, also in those for people and setpoints, which Tableaux 5 and 6 (p. 58) know as yes or no only. We take half of the people, with half of their heat and appliances, hot water, light and trips in the lift. Somebody is there, so heating and fresh air run as in any week. This is how the workbook itself treats the same words in schools, for July and August. The [specification](../../spec/components/zone-schedules.yaml) reads it the same way (`half-a-week`), from the text and the workbook alone. The half counts once: the workbook prints it for the building and again for its rooms, and multiplied (Eq. 38, p. 61) they would leave a quarter of the people. Holidays fit less well: the workbook writes −1 for heating in holidays and not 0.5, and « occupée à 50 % » says that people come. *Doubt:* medium, for one week of winter.
  - *The production hall* (`PRODUCTION_HALL`) is a room of large volume in these two uses (p. 482). So each window says whether it lights the hall or the other rooms, as in a [sports hall](sports-halls.md) (AMB-501).
  - *Heat of the machines.* The text has 2 W/m² in the hall, whatever is made there. Nothing of the project changes it.
  - *Maxima.* They hold for permits from 1 May 2026, and category 3 has no highest DH. All depend on the area S up to 5000 m². The Bbio has 50 − 0.01 S points more in three shifts and 65 − 0.013 S by day. The Cep,nr has 15 − 0.003 S kWh/m² more in three shifts and 265 − 0.053 S by day, and the Cep the same share of its own mean. So a small workshop that works by day may use almost four times the mean.
  - *A classed heat network* gives a building that works by day 365 − 0.073 S instead, for a permit before 2028 (p. 56). The heads of that table read « Année 2025 à 2028 » and « à partir de l’année 2028 ». We let 2028 belong to the second. `cepCeilingsOf` asks for `heatNetwork`.
  - *No hot water* in the project: heaters are assumed, as in offices (§9.24.2, p. 1294).
  - *Closest rules* are those of offices, as the same physics. Nothing supports or contradicts them here.
- **AMB-672 · Hotels at night** (§4.1.3, chapter 15, and the tables below). These parts hold the bedrooms. They are the first uses here in which people sleep, beside homes.

  | | Hotel, 0 to 2 stars (8) | Hotel, 3 to 5 stars (9) | Source |
  | --- | --- | --- | --- |
  | People | 18 to 9 h, every day | 18 to 9 h, every day | chapter 15 |
  | Normal and lowered heating | 19, 16 and 7 °C | 19, 16 and 7 °C | chapter 15 |
  | Fresh air with and without people, m³/h per m² | 3 and 3 | 2 and 2.2 | Tableau 56-1, p. 334 |
  | Highest Bbio before the other terms | 76 | 76 | II.I and III.I.8 and 9 |
  | Highest DH in category 1, with cooling in H2d and H3, and in category 2 | 300, 700 and 1000 °C·h | 300, 700 and 1000 °C·h | III.III and III.IV |
  | Cep and Cep,nr before the other terms | 144 and 121 | 138 and 118 | II.II and III.II.8 and 9 |
  | Hot water at 40 °C, L per m² and week | 22.873 | 18.98 | Tableau 277, p. 1054 |
  | Cold plugs | 4 | 4 | Tableau 279, p. 1072 |
  | Trips in a lift for each person in a year | 2920 | 2920 | Tableau 310, p. 1301 |
  | Part of the floor with people by day and by night, for ceiling fans | 0.728 and 0.728 | 0.728 and 0.728 | Tableau 257, p. 996 |
  | Shutters: family, Pocc and Pderog | homes, 0.8 and 0.25 | homes, 0.8 and 0.25 | Figure 34, p. 195 |
  | Air crosses the building, in winter and through open windows | no and no | no and no | Tableaux 22 and 43, pp. 144, 265 and 266 |

  - *Lodging.* Tableau 4 (p. 57) gives these uses the indicator of lodging. So air does not pass between storeys (§5.6.3.1.4, p. 146), and ceiling fans follow the rules for the night (AMB-659). The rules closest to official results let air pass between the storeys of homes ([AMB-366](openings.md)). Here they follow the text, because that rule rests on studies of homes alone. *Doubt:* medium, because no study of a hotel shows either.
  - *No limit of comfort for the night.* Page 1401 lowers it while people sleep in uses 1, 2 and 19 only. Here it is that of the day.
  - *More fresh air in an empty hotel than in a full one.* Tableau 56-1 prints 2 and then 2.2 m³/h per m² for use 9. We follow it. *Doubt:* medium.
  - *Lamps of the bedrooms.* Page 473 fixes the lighting of bedrooms in uses 8, 9 and 19 for the Bbio and for the Cep, and gives no numbers for the Cep. We take those of the Bbio (p. 481): 2 W/m² for each 100 of the 70 lux, a switch with a clock, and daylight controlled by hand. So their lamps are not declared. *Doubt:* medium, because page 482 takes the lamps of all other rooms from the project.
  - *Toilets with 3 to 5 stars* need 150 lux and have 0.95 in Tableau 78, where those of use 8 have 200 lux and 0.65. We take them as printed.
  - *Hot water of use 8.* The parts of its week add up to 1.002 in the workbook. We keep them.
  - *Maxima.* They hold for permits from 1 May 2026, and category 3 has no highest DH. In category 3 the Bbio has 0.05 more. The Cep,nr of use 9 has 81 − 0.081 S kWh/m² more up to 1000 m², and its Cep the same share of its own mean. Its Bbio does not depend on the area.
  - *No hot water* in the project: §9.24.2 (p. 1294) names no hotel, so no heaters are assumed, and there is no Cep.
  - *The day part* is another use, with a Cep of its own in the same building.
- **AMB-674 · Care homes and hospitals at night** (§4.1.3, chapter 15, and the tables below). The text calls use 19 « établissements sanitaires avec hébergement », and the sheet of its timetable EHPAD. Use 20 is the night part of a health establishment, whose day part is use 21 (AMB-668).

  | | Care home (19) | Health, night part (20) | Source |
  | --- | --- | --- | --- |
  | People | all hours, every day | all hours, every day | chapter 15 |
  | Heating | 21 °C | 21 °C | chapter 15 |
  | Fresh air, m³/h per m² | 4.5 | 4.5 | Tableau 56-1, p. 335 |
  | Highest Bbio before the other terms | 174 | 164 | II.I and III.I.19 and 20 |
  | Highest DH in category 1, with cooling in H2d and H3, and in category 2 | 900, 2400 and 2600 °C·h | 900, 2400 and 2600 °C·h | III.III and III.IV |
  | Cep and Cep,nr before the other terms | 252 and 190 | 302 and 274 | II.II and III.II.19 and 20 |
  | Hot water at 40 °C, L per m² and week | 2.8 | 1.68 | Tableau 277, p. 1054 |
  | Cold plugs | 2 | 2 | Tableau 279, p. 1072 |
  | Trips in a lift for each person in a year | 2190 | 4380 | Tableau 310, p. 1301 |
  | Part of the floor with people by day and by night, for ceiling fans | 0.6 and 0.5 | 0.75 and 0.45 | Tableau 257, p. 995 |
  | Shutters: family, Pocc and Pderog | homes, 0.8 and 0.25 | « hôpitaux nuit », 0.8 and 0.25 | Figure 34, p. 196 |
  | Air crosses the building, in winter and through open windows | no and no | yes and no | Tableaux 22 and 43, pp. 144 and 266 |

  - *Lodging.* Both have the indicator of lodging (p. 57), with what follows from it in AMB-672: no air between storeys, closest to official results too.
  - *Comfort at night.* Equation 2544 (p. 1401) names the care home beside homes: from 23 to 7 h the limit of comfort is the cooling setpoint. It does not name the hospital, which adapts in all hours. *Doubt:* small.
  - *Air crosses a hospital at night in winter,* and no other building with beds but homes. Tableau 22 prints 1, and nothing on the page shows a misprint. *Doubt:* medium.
  - *Blinds of a hospital at night.* Its shutters have a table of their own (Figure 37-2, p. 199). Its roller blinds have that of offices in every cell (Figure 40-2, p. 202), and its Venetian blinds that of homes (Figure 43-2, p. 204). At night after a hot day both shutters and roller blinds are closed by 50 % at most (Tableau 34, p. 218). Automatic blinds follow Figures 45 and 47, for all buildings but those of homes, hotels and lodgings.
  - *Lamps of the bedrooms.* Those of a care home are fixed, as in a hotel. Pages 18 and 473 do not name the hospital, so its bedrooms have the lamps of the project. *Doubt:* small.
  - *Lamps at night in a hospital.* In the workbook 0.35 of the lamps burn from 21 to 5 h. All three figures multiply by it, as by the half hour of a shop (AMB-664). *Doubt:* medium, because Tableau 3 (pp. 52 and 53) calls this factor a yes or a no.
  - *Hot water pipes of a care home.* Without a length in the project they have 6 m for 80 m² (Eq. 1729, p. 1071), as in homes, and not 0.05 m for each m². The equation says « usage d’habitation », and the only page that lists such uses (p. 1401) names use 19. *Doubt:* medium, because the ministry does not count it there in its answer RE2020 008.
  - *Hot water.* The hospital uses 1.68 L by night and 25.2 L by day, which looks exchanged (AMB-668). We take it as printed. *Doubt:* medium, and it weighs on the Cep.
  - *Maxima.* They hold for permits from 1 May 2026. They depend on the place and the altitude alone, and category 3 has no highest DH.
  - *No hot water* in the project: §9.24.2 (p. 1294) names neither, so no heaters are assumed, and there is no Cep.

## In a study file

- **AMB-663 · Restaurants and private sports buildings in a study file** (Tableau 78 and chapter 15). The format has a field of its own for the rooms of each use: `Locaux_Restauration_Continue` (13), `Locaux_Restaurant_1_Repas_5_7` (14), `Locaux_Restaurant_2_Repas_jour_7_7` (15), `Locaux_Restaurant_2_Repas_jour_6_7` (16) and `Locaux_Gymnase_salle_de_sport_prive` (28). It gives three numbers for a restaurant and five for a sports building. We read them in the order of chapter 15, as for canteens and school halls (AMB-504).
  - *One field for two uses.* A canteen with one meal a day has the same field as use 14, because the format has none with « scolaire ». The usage of the zone tells them apart.
  - *Windows of a private sports building* say which rooms they light, as those of a school hall (AMB-505).
  - *Doubt:* medium. We have seen no file with these uses.
- **AMB-665 · Shops in a study file** (Tableau 78, chapter 15 and Tableau 35). `Locaux_Commerce_Magazin_ZI` numbers the rooms from 0 to 5. We read them in the order of chapter 15: toilets, showers, sales areas above and up to 300 m², circulation and reception, and service rooms.
  - *Windows.* In a group with a large sales area, `Type_volume` and `Type_Baie` say which rooms each window lights, as in a sports hall (AMB-505). In a group without one, a window that the file gives to a large volume lights the other rooms, with the note `NO_LARGE_ROOM`. Otherwise its light would be lost.
  - *Default airtightness* (`Valeur_Saisie_Defaut_Q4PaSurf` 0) is 3 m³/(h·m²) (AMB-572).
  - *Doubt:* medium. We have seen no file with a shop.
- **AMB-667 · Libraries, crèches and changing rooms in a study file** (Tableau 78 and chapter 15). `Locaux_Mediatheque` numbers the rooms of a library from 0 to 6, `Locaux_Creche_Garderie_Pouponieres` those of a crèche from 0 to 5, and `Locaux_Vestiaires` those of changing rooms from 0 to 2. The format does not explain the numbers. We read them in the order of the workbook: circulation, offices, toilets, service rooms, meeting rooms, reading rooms and multi-purpose rooms. In a crèche they are offices, circulation, meeting rooms, playrooms, rest rooms and toilets, and in changing rooms showers, toilets with changing rooms, and circulation.
  - *Doubt:* medium. We have seen no file of these uses.

- **AMB-669 · Hotels and health establishments by day, and airports in a study file** (Tableau 78 and chapter 15). `Locaux_Hotel_1_ou_2etoiles_Jour` numbers the rooms of a small hotel from 0 to 3, `Locaux_Hotel_3_ou_4etoiles_Jour` those of a larger one from 0 to 5, `Locaux_Hopital_partie_jour` those of a health establishment from 0 to 6 and `Locaux_Transport_Aerogare` those of an airport from 0 to 5. The format does not explain the numbers. We read them in the order of the workbook. In a hotel: offices, circulation, toilets, breakfast rooms, and then seminar rooms and bars. In a health establishment: meeting rooms, showers, toilets, circulation, offices, production areas, and waiting and consulting rooms. In an airport: passenger areas, circulation, shops, offices, toilets with changing rooms, and security checks.
  - *Doubt:* medium. We have seen no file of these uses, and Tableau 78 has another order for all four.

- **AMB-671 · Industry in a study file** (Tableau 78 and chapter 15). `Locaux_Industrie_3_8` and `Locaux_Industrie_8h_18` number the rooms from 0 to 5. The format does not explain the numbers. We read them in the order of the workbook: offices, production halls, circulation, toilets with changing rooms, showers, and service rooms.
  - *Windows.* In a group with a production hall, `Type_volume` and `Type_Baie` say which rooms each window lights (AMB-505). In a group without one they light its rooms, whatever the file says, with the note `NO_LARGE_ROOM`, as in a shop (AMB-665).
  - *Doubt:* medium. We have seen no file of these uses, and Tableau 78 has the circulation before the production hall.

- **AMB-673 · Hotels at night in a study file** (Tableau 78 and chapter 15). The format has two fields for each of these uses, by the number of stars: `Locaux_Hotel_1etoile_Nuit` and `Locaux_Hotel_2etoile_Nuit` for use 8, and `Locaux_Hotel_3etoile_Nuit` and `Locaux_Hotel_4etoile_Nuit` for use 9. Each numbers the rooms from 0 to 3, and a file must have them all.
  - *Which field.* We take the one that is not 0 in every room of the group. Where both hold numbers and differ, the file is refused. Where all are 0, every room is the first.
  - *Order.* The format does not explain the numbers. We read them in the order of the workbook: circulation, bedrooms, toilets and service rooms. Tableau 78 begins with the bedrooms. *Doubt:* medium. We have seen no file of these uses.
  - *Lamps of the bedrooms* in a file are not read, because the method fixes them (AMB-672).

- **AMB-675 · Care homes and hospitals at night in a study file** (Tableau 78 and chapter 15). `Locaux_Residence_Medicalisee` numbers the rooms of use 19 from 0 to 5, and `Locaux_Hopital_partie_nuit` those of use 20 from 0 to 7. The format does not explain the numbers. We read them in the order of the workbook.
  - *Use 19:* offices, circulation, bedrooms, toilets, service rooms and common rooms.
  - *Use 20:* bedrooms, showers, toilets, circulation, care rooms, offices, production area, and waiting and consulting rooms.
  - *Doubt:* medium. Tableau 78 has another order, and we have seen no file of these uses.
  - *Lamps of the bedrooms* in a file of use 19 are not read, because the method fixes them (AMB-672).
