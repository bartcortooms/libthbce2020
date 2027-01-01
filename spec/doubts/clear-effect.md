# Doubts with a clear effect

The [first page](../DOUBTS.md) explains the words and the levels. Written by `tools/doubts.py`: change the component, not this file.

## Strong evidence for another answer, and a clear effect

The effect is 1% of a yearly result or more in at least one building. The largest come first.

<a id="sun-and-sky-on-a-surface.unit-of-the-sun-height-in-the-illuminance"></a>

### 1. How much light comes with a watt of direct sunshine depends on the height of the sun. Does that formula take the height in radians or in degrees?

**We follow:** In degrees. A watt then gives up to 109 lumens, which is about what real sunshine does.

**The other answer:** In radians, the unit that the list of symbols gives. A watt then gives 2 to 20 lumens.

**What speaks for it:** Table 1 (pp. 28 and 29) gives the height of the sun in radians, and the formula (p. 32) names no other unit. One of three readers who saw only the pages chose radians.

**Doubt:** high: another passage in force says otherwise about the same thing, and at most one says what we follow.

**Effect:** Bbio −0.04 on 69 (+0.84 on 67 in the house large-windows); Cep −0.09 on 81 (−0.49 on 82 in the house large-windows); Cep with a heat pump for hot water −0.09 on 55 (−0.49 on 56 in the house large-windows); DH +15 on 461 (+53 on 426 in the house large-windows); Cep with a stove and solar hot water −0.54 on 90 (−1.14 on 94 in the house large-windows); DH with a stove and solar hot water +16 on 487; Cep of a cooled home +0.46 on 88; DH of a cooled home +16 on 469; Cep with a tank for the heating −0.16 on 92; DH with a tank for the heating +16 on 481; Cep of flats +0.06 on 89; DH of flats +1.63 on 505; DH of the second group of flats +62 on 825; Bbio of an office +3.64 on 91; DH of an office +31 on 420; Cep of an office −0.89 on 66.

**Where:** [Sun and sky on an unshaded surface](../components/sun-and-sky-on-a-surface.yaml), `unit-of-the-sun-height-in-the-illuminance` = `radians`.

<a id="rooms-and-lamps-of-other-uses.meeting-room-in-an-office-building"></a>

### 2. How much light does a meeting room in an office building need?

**We follow:** 50 lux.

**The other answer:** 500 lux, as in the table of 2012.

**What speaks for it:** The table of 2012 has 500 lux, and 50 looks like 500 without its last zero. Meeting rooms need 300 or 500 lux in all other uses of Table 78. By pp. 478 and 492 the values come from the standard NF EN 12464-1, which we have not read.

**Doubt:** high: we follow the print, but something else was probably meant.

**Effect:** Bbio of an office +7.03 on 91; DH of an office +9.89 on 420; Cep of an office +0.83 on 66.

**Where:** [Rooms and lamps of a group in a building that is no home](../components/rooms-and-lamps-of-other-uses.yaml), `meeting-room-in-an-office-building` = `like-other-meeting-rooms`.

<a id="zone-air-balance.origin-of-the-altitudes"></a>

### 3. The balance of the air flows finds one pressure for the building. Does it hold at sea level, or at the floor of the building?

**We follow:** At sea level, because the equations count heights with the altitude of the site.

**The other answer:** At the floor, as the sentences and the table say.

**What speaks for it:** Page 136 and Table 21 place the inside pressure at the floor of the zone. As printed, small temperature differences drive air between groups without a physical cause, more so at high sites. One of two judges who saw only the pages chose the floor.

**Doubt:** high: a second reader chose otherwise, or we call our own choice uncertain.

**Effect:** Cep of flats −0.44 on 89; DH of flats +14 on 505; DH of the second group of flats −21 on 825. No change in Bbio, Cep, Cep with a heat pump for hot water, DH, Cep with a stove and solar hot water, DH with a stove and solar hot water, Cep of a cooled home, DH of a cooled home, Cep with a tank for the heating, DH with a tank for the heating, Bbio of an office, DH of an office, Cep of an office.

**Changes together** (`height-at-which-the-indoor-pressure-holds` in questions.yaml):

- [The pressure inside a zone and the air it drives through leaks and inlets](../components/zone-air-balance.yaml), `origin-of-the-altitudes`
- [Air that rises through a ventilation duct without a fan](../components/natural-draught-in-a-duct.yaml), `origin-of-the-pressure`

<a id="cooling-pipes-between-groups.sign-in-the-lowest-temperature"></a>

### 4. Water leaves a heater at one temperature and comes back at another. Which is the design temperature of the network for the shared pipes?

**We follow:** The average of the two.

**The other answer:** The temperature at which the water leaves.

**What speaks for it:** The words above the equation (p. 600) name the departure temperature as the reference. The same words for the networks of air handling units (p. 618) lead to an equation that gives the departure.

**Doubt:** high: another passage in force says otherwise about the same thing, and at most one says what we follow.

**Effect:** Cep +1.32 on 81; Cep with a heat pump for hot water +1.32 on 55; Cep of a cooled home +1.34 on 88; Cep of flats +0.78 on 89. No change in Cep with a stove and solar hot water, DH with a stove and solar hot water, DH of a cooled home, Cep with a tank for the heating, DH with a tank for the heating, DH of flats, DH of the second group of flats. Measured with cooling-pipes-between-groups 0.1.0, pipes-between-groups 0.3.2, which has changed since.

**Changes together** (`average-or-departure-temperature-of-a-network` in questions.yaml):

- [What the heating networks of the groups pass on to the generation](../components/pipes-between-groups.yaml), `mean-or-departure`
- [What the cooling networks of the groups pass on to the generation](../components/cooling-pipes-between-groups.yaml), `sign-in-the-lowest-temperature`

<a id="heat-of-several-heaters.only-heater-in-a-restart"></a>

### 5. Does the rule for the restart also hold for a cascade with only one heater for the rooms?

**We follow:** Yes. The only heater has the highest number, so its heat does not count while the heating restarts. It is asked again in the next hour.

**The other answer:** No. The only heater for the rooms always counts, also in a restart.

**What speaks for it:** During a restart, the heat of the heater with the highest number does not count (p. 670). Highest compares heaters, so the rule was probably written for a backup. Page 672 also asks for the hottest water then, pointless if no heat counts. One of two judges who saw only the pages chose this.

**Doubt:** high: a second reader chose otherwise, or we call our own choice uncertain.

**Effect:** Cep with a tank for the heating +1.54 on 92; Cep with a boiler +1.59 on 83; Cep with a reversible heat pump +1.15 on 59. No change in Cep with a stove and solar hot water, DH with a stove and solar hot water.

**Where:** [Heat that several heaters gave together, and what is left](../components/heat-of-several-heaters.yaml), `only-heater-in-a-restart` = `not-for-a-single-heater`.

<a id="long-heat-storage.capacity-of-the-class-light"></a>

### 6. How much heat does a building of the class light store over two weeks?

**We follow:** 260 kJ, as the official rules for the input data (Th-Bat) print.

**The other answer:** 250 kJ for each m² and each degree, as this method prints.

**What speaks for it:** Table 54 (p. 313) is the table of this calculation. It prints 250 clearly, and 250 can be used beside the daily classes up to medium. One of two judges who saw only the pages chose it.

**Doubt:** high: a second reader chose otherwise, or we call our own choice uncertain.

**Effect:** DH +2.85 on 461; DH with a stove and solar hot water +2.93 on 487; DH of a cooled home +2.86 on 469; DH with a tank for the heating +2.97 on 481; DH of flats +4.73 on 505; DH of the second group of flats +9.67 on 825; DH of an office +7.17 on 420; Cep of an office +0.06 on 66.

**Where:** [Heat stored over two weeks and over the year](../components/long-heat-storage.yaml), `capacity-of-the-class-light` = `annexe-iii`.

<a id="tank-draw.energy-left-over"></a>

### 7. A tank could not give all the hot water in an hour. Who asks for the rest in the next hour?

**We follow:** The sheet that controls the heaters.

**The other answer:** The sheet of the tank.

**What speaks for it:** Table 284 (p. 1101) lists the energy left over from the previous hour among the inputs of the tank, and p. 1106 says that it is carried over there. One of two judges who saw only the pages chose the tank.

**Doubt:** high: a second reader chose otherwise, or we call our own choice uncertain.

**Effect:** Cep +0.13 on 81; Cep with a heat pump for hot water +0.77 on 55; Cep of a cooled home +0.13 on 88; Cep with a tank for the heating +0.12 on 92. No change in Cep with a stove and solar hot water, DH with a stove and solar hot water, DH of a cooled home, DH with a tank for the heating, Cep of flats, DH of flats, DH of the second group of flats. The calculation stops (DH of an office, Cep of an office).

**Changes together** (`hot-water-that-a-tank-could-not-give` in questions.yaml):

- [Hot water or heating water drawn from a storage tank](../components/tank-draw.yaml), `energy-left-over`
- [Hot water drawn from a tank with a changing level](../components/variable-tank-draw.yaml), `energy-left-over`
- [What a heater is asked for in one hour](../components/generation-control.yaml), `hot-water-that-a-tank-could-not-give`

<a id="air-entering-a-group.dry-or-moist-air"></a>

### 8. Are the flows turned into dry air before they enter the balances?

**We follow:** No. They are used as zone-air-balance and the ventilation give them.

**The other answer:** Yes. Each is divided by 1 + omega, because those components multiply by the density of moist air. The flow through windows stays as it is, because the density of Eq. 255 (p. 271) has no water in it. This is not exact when fresh air by windows is the larger term of Eq. 256, because Eq. 162 takes that one with moist air.

**What speaks for it:** Page 136 says that all mass flows are flows of dry air. The densities on page 142 give moist air, so the flows would have to be converted to match that sentence.

**Doubt:** high: another passage in force says otherwise about the same thing, and at most one says what we follow.

**Effect:** Bbio −0.11 on 69 (−0.84 on 67 in the house large-windows); Cep −0.08 on 81 (−0.15 on 82 in the house large-windows); Cep with a heat pump for hot water −0.08 on 55 (−0.15 on 56 in the house large-windows); DH +0.03 on 461 (−0.16 on 242 in the house heavy); Cep with a stove and solar hot water −0.21 on 90; DH with a stove and solar hot water +0.10 on 487 (−1.74 on 475 in the house large-windows); Cep of a cooled home −0.05 on 88; DH of a cooled home +0.02 on 469; Cep with a tank for the heating −0.13 on 92; DH with a tank for the heating +0.06 on 481; Cep of flats −0.16 on 89; DH of flats +0.47 on 505; DH of the second group of flats +1.53 on 825; Bbio of an office −0.11 on 91; DH of an office +2.00 on 420; Cep of an office −0.10 on 66.

**Where:** [Air that enters a group](../components/air-entering-a-group.yaml), `dry-or-moist-air` = `divided`.

## Weaker evidence, and a clear effect

<a id="summer-comfort-limit.same-as-the-comfort-indicators"></a>

### 9. Page 1400 says that the summer comfort limit is strictly identical to an earlier sheet (4.5), but the two print different rules. Which holds?

**We follow:** What the sheet on summer comfort itself prints.

**The other answer:** What the earlier sheet prints.

**What speaks for it:** The note on p. 1400 says that these calculations are strictly identical to those of the sheet on comfort indicators. The limit there (p. 76) has neither a maximum nor a rule for the night.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** DH −286 on 461; DH with a stove and solar hot water −294 on 487; DH of a cooled home −288 on 469; DH with a tank for the heating −292 on 481; DH of flats −327 on 505; DH of the second group of flats −464 on 825; DH of an office −32 on 420; Cep of an office −0.28 on 66.

**Changes together** (`same-comfort-rules-in-two-sheets` in questions.yaml):

- [Summer comfort limit of one hour](../components/summer-comfort-limit.yaml), `same-as-the-comfort-indicators`
- [Degree-hours of summer discomfort](../components/summer-degree-hours.yaml), `end-or-mean`

<a id="long-heat-storage.step-of-the-slow-masses"></a>

### 10. Heavy walls store heat over two weeks and over the year. Is this stored heat calculated anew every hour, or once a day and once every 14 days?

**We follow:** Every hour, as the hours and the units in the equations say.

**The other answer:** Once a day for the storage over two weeks, and once every 14 days for that over the year.

**What speaks for it:** The text above the equations speaks of a time step of one day (p. 317) and of solving on average over 24 hours and over 14 days (pp. 317 and 318), not of a step every hour.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** DH +27 on 461 (+103 on 242 in the house heavy); DH with a stove and solar hot water +31 on 487 (+109 on 272 in the house heavy); DH of a cooled home +29 on 469; DH with a tank for the heating +31 on 481; DH of flats +37 on 505; DH of the second group of flats +118 on 825; DH of an office +72 on 420; Cep of an office +0.65 on 66.

**Where:** [Heat stored over two weeks and over the year](../components/long-heat-storage.yaml), `step-of-the-slow-masses` = `once-per-period`.

<a id="window-airflow.sors-in-table-41"></a>

### 11. Air blows through a home when windows are open on several sides. How do their open areas together give the area that counts for this draught?

**We follow:** As the two equations on pp. 269 and 270 say, like openings one behind the other.

**The other answer:** As the table of symbols says: the square root of the sum of the products of the areas, two by two.

**What speaks for it:** Table 41 (p. 258) describes this area as the square root of the sum of the products of the open areas, two by two, which is another formula.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Bbio −1.04 on 69 (+26 on 67 in the house large-windows); Cep +1.79 on 81; Cep with a heat pump for hot water +1.80 on 55; DH −144 on 461; Cep with a stove and solar hot water +4.43 on 90; DH with a stove and solar hot water −146 on 487; Cep of a cooled home +0.33 on 88; DH of a cooled home −145 on 469; Cep with a tank for the heating +1.87 on 92; DH with a tank for the heating −143 on 481; Cep of flats +0.96 on 89; DH of flats −180 on 505; DH of the second group of flats −54 on 825.

**Where:** [Outdoor air through open windows](../components/window-airflow.yaml), `sors-in-table-41` = `table-41`.

<a id="long-heat-storage.which-mean-drives-which-mass"></a>

### 12. Heat stored over two weeks and heat stored over the year each follow an average of the past. Which average belongs to which?

**We follow:** The average of 24 hours drives the storage over two weeks, that of 14 days the storage over the year.

**The other answer:** The other way round, as the figure draws it.

**What speaks for it:** Figure 66 (p. 317) draws the 14-day mean beside the two-week storage and the 24-hour mean beside the yearly one. The sentence above Eq. 315 (p. 312) also ties the 14 days to the two-week storage.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** DH +13 on 461 (+37 on 242 in the house heavy); DH with a stove and solar hot water +16 on 487 (+47 on 272 in the house heavy); DH of a cooled home +15 on 469; DH with a tank for the heating +16 on 481; DH of flats +18 on 505; DH of the second group of flats +54 on 825; DH of an office +52 on 420; Cep of an office +0.47 on 66.

**Where:** [Heat stored over two weeks and over the year](../components/long-heat-storage.yaml), `which-mean-drives-which-mass` = `figure`.

<a id="venetian-blinds.empty-rooms-of-an-occupied-zone"></a>

### 13. People are in a part of the building only. Do the blinds of the empty rooms follow the light outside?

**We follow:** Yes, as the equations print.

**The other answer:** No. They keep their day position.

**What speaks for it:** Page 192 says that the blinds must stay in a fixed position during absence and not follow the change between day and night. Page 213 also calls the empty rooms unoccupied.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Bbio +0.65 on 69 (+1.82 on 67 in the house large-windows); Cep +0.63 on 81 (+1.11 on 82 in the house large-windows); Cep with a heat pump for hot water +0.63 on 55 (+1.09 on 56 in the house large-windows); DH +3.96 on 461 (+36 on 426 in the house large-windows); Cep with a stove and solar hot water +1.74 on 90 (+2.95 on 94 in the house large-windows); DH with a stove and solar hot water +9.48 on 487; Cep of a cooled home +0.56 on 88; DH of a cooled home +7.44 on 469; Cep with a tank for the heating +0.78 on 92; DH with a tank for the heating +9.21 on 481; Cep of flats +0.44 on 89; DH of flats +0.58 on 505; DH of the second group of flats +15 on 825.

**Changes together** (`blinds-of-empty-rooms-when-others-are-in-use` in questions.yaml):

- [How far shutters and roller blinds are closed](../components/shutter-closing.yaml), `empty-rooms-of-an-occupied-zone`
- [How far venetian blinds are lowered](../components/venetian-blinds.yaml), `empty-rooms-of-an-occupied-zone`

<a id="group-heat-balance.operative-temperature-weight"></a>

### 14. The temperature that people feel is a mix of the air and of the surfaces around them. Which temperature stands for the surfaces?

**We follow:** The radiant temperature, as the equation prints.

**The other answer:** The surface temperature, as the table of symbols describes it.

**What speaks for it:** Table 52 (p. 309) describes this weight as applying to the surface temperature, not to the radiant temperature that Eq. 371 (p. 319) prints.

**Doubt:** medium: it was a high doubt, and a judge who saw only the pages chose as we do, at least 80 % sure.

**Effect:** Bbio −0.10 on 69 (−0.72 on 67 in the house large-windows); Cep −0.10 on 81 (−0.82 on 82 in the house large-windows); Cep with a heat pump for hot water −0.10 on 55 (−0.82 on 56 in the house large-windows); DH −12 on 461 (−20 on 242 in the house heavy); Cep with a stove and solar hot water −0.77 on 90 (−2.73 on 94 in the house large-windows); DH with a stove and solar hot water −11 on 487 (−19 on 272 in the house heavy); Cep of a cooled home −0.05 on 88; DH of a cooled home −11 on 469; Cep with a tank for the heating −0.14 on 92; DH with a tank for the heating −11 on 481; Cep of flats −0.05 on 89; DH of flats −15 on 505; DH of the second group of flats +10 on 825; Bbio of an office +0.03 on 91; DH of an office +1.30 on 420; Cep of an office +0.01 on 66.

**Where:** [Hourly heat balance of a group](../components/group-heat-balance.yaml), `operative-temperature-weight` = `surface-temperature`.

<a id="occupants-and-internal-gains.formula-of-houses-and-of-flats"></a>

### 15. The number of people follows from the living area by two formulas. Which one is for houses and which for flats?

**We follow:** As the headings above the equations say: a house of 90 m² has 1.9 adults.

**The other answer:** The other way round, as the legend of a figure says: that house has 2.17 adults.

**What speaks for it:** The legend of Figure 3 (p. 19) puts the names the other way round. Its points for houses follow the formula printed for flats, and its points for flats follow the formula printed for houses.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Bbio −1.33 on 69; Cep −0.46 on 81; Cep with a heat pump for hot water −0.46 on 55; DH +5.66 on 461 (+33 on 426 in the house large-windows); Cep with a stove and solar hot water −1.81 on 90; DH with a stove and solar hot water +5.67 on 487 (−8.95 on 272 in the house heavy); Cep of a cooled home −0.22 on 88; DH of a cooled home +5.60 on 469; Cep with a tank for the heating −0.61 on 92; DH with a tank for the heating +5.79 on 481; Cep of flats +1.19 on 89; DH of flats −23 on 505; DH of the second group of flats −11 on 825.

**Where:** [People, heat and moisture inside a group in one hour](../components/occupants-and-internal-gains.yaml), `formula-of-houses-and-of-flats` = `as-in-the-figure`.

<a id="artificial-lighting.curve-for-dwellings"></a>

### 16. In a home with ordinary switches, at how much daylight do people stop using the lamps?

**We follow:** At little: from 200 lux on, 5 % of the lamps are in use. The section on dwellings prints this.

**The other answer:** At more: at 700 lux still 30 %. The general table for manual switches prints this.

**What speaks for it:** The heading above the points for dwellings on page 501 refers to the general table on page 496, which has another point for a manual switch: 700 lux and 0.3 in place of 200 lux and 0.05.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Bbio +3.33 on 69; Cep +1.48 on 81; Cep with a heat pump for hot water +1.48 on 55; DH +1.74 on 461 (+30 on 426 in the house large-windows); Cep with a stove and solar hot water −0.07 on 90 (+0.42 on 94 in the house large-windows); DH with a stove and solar hot water +1.67 on 487 (−15 on 272 in the house heavy); Cep of a cooled home +1.72 on 88; DH of a cooled home +1.77 on 469; Cep with a tank for the heating +1.46 on 92; DH with a tank for the heating +1.77 on 481; Cep of flats +1.61 on 89; DH of flats +0.28 on 505; DH of the second group of flats +28 on 825.

**Where:** [Artificial lighting of a group of dwelling rooms](../components/artificial-lighting.yaml), `curve-for-dwellings` = `table-79`.

<a id="long-heat-storage.slow-mass-with-more-exchange-area"></a>

### 17. What is the resistance between the daily mass and a slow mass, when the printed difference can be 0 or negative?

**We follow:** The printed difference where it is positive. Otherwise no exchange, as the notes on p. 314 say for a difference of 0.

**The other answer:** Do not subtract R_mqs, in any group. The conductance of a slow mass is h_is × A_ms or h_is × A_ma.

**What speaks for it:** The Th-Bat rules now calculate the exchange area of a slow storage from its extra capacity alone (p. 338). Their formula on p. 366 also puts that capacity behind a surface resistance without subtracting the area of the daily storage.

**Doubt:** medium: no passage says it directly, and one elsewhere points the other way.

**Effect:** DH +0.01 on 461 (+29 on 426 in the house large-windows); DH with a stove and solar hot water −0.13 on 487 (−17 on 475 in the house large-windows); DH of a cooled home +0.69 on 469; DH with a tank for the heating +0.01 on 481; DH of flats −0.70 on 505; DH of the second group of flats +22 on 825; DH of an office −0.06 on 420. No change in Cep of an office.

**Where:** [Heat stored over two weeks and over the year](../components/long-heat-storage.yaml), `slow-mass-with-more-exchange-area` = `own-exchange-area`.

<a id="temperature-of-a-generation.new-demand-with-a-rest"></a>

### 18. A heater could not give all the heat in the hour before, and now there is new demand too. Does it work at the water temperature of this hour or at that of the hour before?

**We follow:** That of this hour, for all the heat.

**The other answer:** That of the hour before, as soon as any heat is left over.

**What speaks for it:** The sentence at the end of p. 671 keeps the temperature of the hour before when heat is left over. It does not add the condition that there is no new demand.

**Doubt:** medium: it was a high doubt, and a judge who saw only the pages chose as we do, at least 80 % sure.

**Effect:** Cep +0.83 on 81 (+1.41 on 82 in the house large-windows); Cep with a heat pump for hot water +0.84 on 55 (+1.41 on 56 in the house large-windows); Cep of a cooled home +0.38 on 88; Cep of flats +5.98 on 89. No change in Cep with a stove and solar hot water, DH with a stove and solar hot water, DH of a cooled home, Cep with a tank for the heating, DH with a tank for the heating, DH of flats, DH of the second group of flats.

**Where:** [Temperature at which the heaters must work](../components/temperature-of-a-generation.yaml), `new-demand-with-a-rest` = `with-any-rest`.

<a id="season-of-the-day.cooling-season-in-summer-comfort"></a>

### 19. When it is only the summer comfort that is judged, or when a home has no cooling system, does the home still have a cooling season?

**We follow:** Yes. It has the season that it would have with cooling.

**The other answer:** No. Without a cooling system in use there is no cooling season.

**What speaks for it:** Page 1399 changes a group with cooling into one without for this calculation, and p. 90 says that such a group has no cooling season all year. It makes no exception for summer comfort.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** DH +11 on 461 (+23 on 426 in the house large-windows); DH with a stove and solar hot water +12 on 487; DH of a cooled home +12 on 469; DH with a tank for the heating +12 on 481; DH of flats +3.26 on 505; DH of the second group of flats +52 on 825; DH of an office +4.47 on 420; Cep of an office +0.04 on 66. No change in Bbio, Cep, Cep with a heat pump for hot water, Cep with a stove and solar hot water.

**Changes together** (`cooling-season-of-a-group-without-cooling` in questions.yaml):

- [Heating season, cooling season or neither](../components/season-of-the-day.yaml), `cooling-season-in-summer-comfort`
- [When ventilation runs faster to cool the rooms](../components/extra-ventilation.yaml), `season-of-an-uncooled-group`
- [Ceiling fans of a group in one hour](../components/ceiling-fans.yaml), `energy-use-without-a-cooling-season`
- [Days on which a network of pipes or an air handling unit runs](../components/season-of-a-network.yaml), `unit-without-a-cooled-group`
- [When an air handling unit may cool the air, with a coil or with water that evaporates](../components/cooling-season-of-an-air-unit.yaml), `season-without-cooling`

<a id="exchanger-of-a-tank-heater.heater-without-an-exchanger"></a>

### 20. At which temperature does a heater work that is connected to the tank by pipes?

**We follow:** At the mean of the water that it takes out of the bottom and the water that it sends into the top.

**The other answer:** At the temperature of the lowest zone.

**What speaks for it:** Page 1161 takes the temperature of the zone of the heater and adds only the correction for an exchanger. Page 671 exempts the heaters of tanks from its rule of one temperature.

**Doubt:** medium: no passage says it directly, and one elsewhere points the other way.

**Effect:** Cep with a tank for the heating −5.77 on 92. No change in Cep with a heat pump for hot water, DH with a tank for the heating.

**Where:** [Temperature that a heater meets when it warms a tank through an exchanger](../components/exchanger-of-a-tank-heater.yaml), `heater-without-an-exchanger` = `bottom-of-the-tank`.

<a id="extract-ventilation-of-a-dwelling.area-of-the-ducts"></a>

### 21. If nobody has measured the ducts of the extract ventilation, how much duct does a house have for each m² of living area? Ducts leak, so more duct means more air to move.

**We follow:** 0.05 m².

**The other answer:** 0.1 m².

**What speaks for it:** Page 1774 of the same method calls 0.1 m² of duct per m² of living area the conventional value of the Th-BCE method. It says so while describing a product that blows in solar heated air.

**Doubt:** medium: it was a high doubt, and a judge who saw only the pages chose as we do, at least 80 % sure.

**Effect:** Cep +0.79 on 81; Cep with a heat pump for hot water +0.79 on 55; DH −0.43 on 461 (+27 on 426 in the house large-windows); Cep with a stove and solar hot water +2.44 on 90; DH with a stove and solar hot water −0.27 on 487 (−17 on 475 in the house large-windows); Cep of a cooled home +0.76 on 88; DH of a cooled home −0.11 on 469; Cep with a tank for the heating +1.07 on 92; DH with a tank for the heating −0.27 on 481.

**Where:** [Air that the installed extract ventilation draws out of a dwelling](../components/extract-ventilation-of-a-dwelling.yaml), `area-of-the-ducts` = `page-1774`.

<a id="window-opening.start-of-opening"></a>

### 22. People open a window more and more as the room gets warmer. How far below the temperature of a fully open window do they start?

**We follow:** 2 °C below it, as the equations print.

**The other answer:** 1 °C below it, as the figure suggests.

**What speaks for it:** Figure 62 (p. 262) draws the start of closing well below the start of opening, and Table 18 (p. 115) has 1 °C beside the same figure. A slip of 2 for 1 is possible.

**Doubt:** medium: it was a high doubt, and a judge who saw only the pages chose as we do, at least 80 % sure.

**Effect:** Bbio +0.01 on 69 (−1.08 on 67 in the house large-windows); Cep −0.56 on 81; Cep with a heat pump for hot water −0.56 on 55; DH −0.54 on 461 (+25 on 426 in the house large-windows); Cep with a stove and solar hot water −2.17 on 90; DH with a stove and solar hot water +0.85 on 487 (−20 on 475 in the house large-windows); Cep of a cooled home −0.23 on 88; DH of a cooled home +0.91 on 469; Cep with a tank for the heating −0.54 on 92; DH with a tank for the heating +0.72 on 481; Cep of flats −0.30 on 89; DH of flats +4.86 on 505; DH of the second group of flats +12 on 825; Bbio of an office +0.11 on 91; DH of an office +0.98 on 420; Cep of an office +0.01 on 66.

**Where:** [How far a window is opened against the heat](../components/window-opening.yaml), `start-of-opening` = `one-degree`.

<a id="occupancy-for-shutters.words-or-loops"></a>

### 23. Which empty hours count as an absence by day?

**We follow:** Those of an absence that starts in hour 7 or later and ends in hour 22 or earlier, as the program finds them. All other empty hours are −1.

**The other answer:** All empty hours of the day, as Table 3 describes them. No page says when the day starts and ends, so this option takes the hours 7 to 22 of Eq. 52.

**What speaks for it:** Table 3 (p. 54) describes the value 0 as an absence by day and -1 as one at night or in holidays. It says nothing of an early start or late end that turns a whole absence into night.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Bbio of an office −0.19 on 91; DH of an office −24 on 420; Cep of an office −0.21 on 66. No change in Bbio, Cep, Cep with a heat pump for hot water, DH, Cep with a stove and solar hot water, DH with a stove and solar hot water. Measured with occupancy-for-shutters 0.1.4, which has changed since.

**Where:** [Whether an empty zone counts as empty by day or by night](../components/occupancy-for-shutters.yaml), `words-or-loops` = `words`.

<a id="wood-stove.heat-of-the-fan"></a>

### 24. Does the electricity of the fan, or a part of the losses, warm the room?

**We follow:** No. phi_vc is 0, as printed.

**The other answer:** Both do, as the description in the table can be read.

**What speaks for it:** Table 141 (p. 745) describes this result as the losses and the power of auxiliaries that reach the heated rooms, which would not be zero.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Cep with a stove and solar hot water −3.98 on 90; DH with a stove and solar hot water 0 on 487 (+0.06 on 475 in the house large-windows).

**Where:** [Wood stove or insert that heats a house](../components/wood-stove.yaml), `heat-of-the-fan` = `losses-and-fan`.

<a id="combustion-boiler.figure-of-the-correction"></a>

### 25. Does warmer water make the boiler better or worse?

**We follow:** Worse, as the equations say.

**The other answer:** Better, as the rising line of the figure shows. The sign of the correction changes.

**What speaks for it:** The line in the figure on page 703 rises, so warmer water would make the boiler better.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Cep with a boiler −3.28 on 83.

**Where:** [Gas, oil or wood boiler for heating and hot water](../components/combustion-boiler.yaml), `figure-of-the-correction` = `better`.

<a id="group-gains.window-loss-of-the-light-walls"></a>

### 26. Does heat on the light walls lose a part through the windows, as heat on the windows does?

**We follow:** Keep it apart from phi_l. Only the heat on the windows is reduced by Eq. 361.

**The other answer:** Treat windows and light walls as one surface of area A_tparois − A_mq, and divide by that area in Eq. 361. For all radiant heat but sunlight the result is that of no-loss, provided that the light walls receive the-remainder. Sunlight on the light walls then loses a part, taken off here. It has no value if A_mq = A_tparois.

**What speaks for it:** Page 306 and Table 52 (pp. 309 and 310) treat windows and light walls together, with one joint area and one heat flow. The formula on p. 318 takes the window loss off that heat flow.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Bbio +0.09 on 69; Cep 0 on 81 (+0.10 on 82 in the house large-windows); Cep with a heat pump for hot water +0.03 on 55 (+0.08 on 56 in the house large-windows); DH −0.35 on 461; Cep with a stove and solar hot water +0.49 on 90; DH with a stove and solar hot water −0.38 on 487 (−18 on 475 in the house large-windows); Cep of a cooled home +0.09 on 88; DH of a cooled home −0.32 on 469; Cep with a tank for the heating +0.05 on 92; DH with a tank for the heating −0.38 on 481; Cep of flats +0.02 on 89; DH of flats −0.09 on 505; DH of the second group of flats −0.52 on 825; Bbio of an office +0.04 on 91; DH of an office −0.89 on 420; Cep of an office +0.06 on 66.

**Where:** [Where the heat gains of a group go](../components/group-gains.yaml), `window-loss-of-the-light-walls` = `a-loss-spread-over-both`.

<a id="supply-fan.calculations-that-use-it"></a>

### 27. Which ventilation does the summer comfort calculation use, the one that is installed or the imaginary one of the calculation of needs (Bbio)?

**We follow:** The installed one, as for energy use.

**The other answer:** The imaginary one of the Bbio.

**What speaks for it:** Page 400 introduces this sheet for the calculation of consumption only. No page says outright that it also serves the summer comfort calculation.

**Doubt:** medium: it was a high doubt, and a judge who saw only the pages chose as we do, at least 80 % sure.

**Effect:** DH +4.30 on 461 (+15 on 426 in the house large-windows). The calculation stops (DH with a stove and solar hot water, DH of a cooled home, DH with a tank for the heating, DH of flats, DH of the second group of flats).

**Changes together** (`ventilation-in-the-summer-comfort-calculation` in questions.yaml):

- [Air that the installed extract ventilation draws out of a dwelling](../components/extract-ventilation-of-a-dwelling.yaml), `system-in-th-d`
- [Fan of an extract ventilation system in dwellings, and the air it throws out](../components/extract-fan.yaml), `calculations-that-use-it`
- [Fan that blows fresh air into dwellings, and the air it brings](../components/supply-fan.yaml), `calculations-that-use-it`
- [Air of a group that is ventilated by opening its windows](../components/ventilation-by-opening-windows.yaml), `calculations-that-use-it`
- [Outdoor air that passes through a buried duct](../components/ground-duct.yaml), `duct-in-summer-comfort`

<a id="hot-water-pipes-of-a-group.default-length-of-several-networks"></a>

### 28. If a group has several identical networks, is the default length that of each one or of all together?

**We follow:** Of all together. Divide it by the number of networks, because Eq. 1732 multiplies by that number.

**The other answer:** As the equations print. Every network has the full default length, and the losses grow with the number of networks.

**What speaks for it:** The printed equation for the losses (p. 1073) multiplies the length by the number of networks in every case, and the equation for the default length (p. 1071) divides by nothing.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Cep of flats +0.50 on 89; DH of flats +1.91 on 505; DH of the second group of flats +27 on 825. No change in Cep, Cep with a heat pump for hot water, DH, Cep with a stove and solar hot water, DH with a stove and solar hot water.

**Where:** [Heat lost by the hot water pipes inside a group](../components/hot-water-pipes-of-a-group.yaml), `default-length-of-several-networks` = `each-one`.

<a id="hot-water-pipes-of-a-group.hour-after-a-draw"></a>

### 29. Hot water stays behind in the pipes after a tap closes. Do the pipes also lose heat in the next hour, when nobody draws water?

**We follow:** No. Only hours in which water is drawn count.

**The other answer:** Yes, in every hour that follows a draw.

**What speaks for it:** The second item of the list on pp. 1071 and 1072 speaks of every hour that follows a draw, and does not ask for a new draw in that hour.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Cep +1.13 on 81; Cep with a heat pump for hot water +0.27 on 55; DH +1.27 on 461; Cep with a stove and solar hot water +0.88 on 90; DH with a stove and solar hot water +1.13 on 487; Cep of a cooled home +1.23 on 88; DH of a cooled home +1.16 on 469; Cep with a tank for the heating +1.17 on 92; DH with a tank for the heating +1.21 on 481; Cep of flats +0.46 on 89; DH of flats +1.16 on 505; DH of the second group of flats +25 on 825; DH of an office +0.28 on 420; Cep of an office +0.13 on 66.

**Where:** [Heat lost by the hot water pipes inside a group](../components/hot-water-pipes-of-a-group.yaml), `hour-after-a-draw` = `one-plug-fewer`.

<a id="window-opening.cooled-groups"></a>

### 30. Do the windows of a cooled group open during the cooling season?

**We follow:** No, on no day of the cooling season of the group, except in Th-B.

**The other answer:** Yes. No equation looks at it.

**What speaks for it:** Equations 240 and 246 (pp. 260 and 264) calculate the opening of the windows without any condition on cooling or on the cooling season.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Cep of a cooled home +0.76 on 88; Cep with a reversible heat pump −1.77 on 59. No change in Bbio, Cep, Cep with a heat pump for hot water, DH, Cep with a stove and solar hot water, DH with a stove and solar hot water.

**Where:** [How far a window is opened against the heat](../components/window-opening.yaml), `cooled-groups` = `as-the-equations`.

<a id="demand-on-one-of-several-heaters.heater-without-demand"></a>

### 31. A heater is in service, but nothing is asked of it in this hour. Is it still calculated, with its losses at rest?

**We follow:** Yes.

**The other answer:** No, only when something is asked.

**What speaks for it:** The words in brackets on p. 680 say that the heater is available and is asked for heat. Without a demand it would then not be calculated.

**Doubt:** medium: one passage in force says otherwise about the same thing, two or more say what we follow.

**Effect:** Cep of flats −1.26 on 89; Cep with a reversible heat pump −0.92 on 59. No change in DH of flats, DH of the second group of flats.

**Changes together** (`heater-that-is-asked-for-nothing` in questions.yaml):

- [What one of several heaters is asked for in one hour](../components/demand-on-one-of-several-heaters.yaml), `heater-without-demand`
- [Substation that takes heat or cold from a district network](../components/district-network-substation.yaml), `loss-without-demand`

<a id="heat-pump-hot-water-before-heating.season-for-hot-water-only"></a>

### 32. Does a machine that also cools count as one that only makes hot water in its cooling season?

**We follow:** No. It counts so only when it is neither the heating nor the cooling season. In the cooling season its power at rest comes with the cooling.

**The other answer:** Yes, whenever it is not the heating season. Hot water then has the power at rest of the rest of the hour in summer.

**What speaks for it:** Page 675 works out the indicator for every heater and gives 1 when Autch is 0, whatever the cooling does.

**Doubt:** medium: only the method of 2012 or the preparatory report of 2019 points to an answer, and to the other one.

**Effect:** Cep with a reversible heat pump +0.69 on 59.

**Where:** [Hot water in one hour from a heat pump that also heats the rooms](../components/heat-pump-hot-water-before-heating.yaml), `season-for-hot-water-only` = `not-the-heating-season`.
