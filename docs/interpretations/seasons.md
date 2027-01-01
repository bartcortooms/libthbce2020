# Heating and cooling seasons

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md). Hours below use local legal time unless marked UTC.

## Heating and cooling seasons

- **AMB-054 · First spring restart test** (§4.6.3.1, Eqs. 68 and 78). The first test counts cold discomfort during the first complete 09:00-to-09:00 interval with heating effectively off. Th-B can therefore restart the next morning, while Th-C waits for the shutdown to reach the equipment at the next UTC day boundary before counting a complete interval. If others on the same generation make it heat again, the test waits for the next stop, and the sum begins afresh. The text also supports a start one day later ([below](#when-heating-may-restart-in-spring-amb-054)).
- **AMB-044 · Heating demand after a restart** (§4.6.3.1.2, Eqs. 73–75). One week after the group restarts, the model sums heating needs over seven local days and divides by area and 168 hours, resolving the conflict with Eq. 73’s printed one-day sum. The divisor stays at 168 even if the spring clock change leaves only 167 simulated hours.
- **AMB-052 · The limit for the start of the cooling season** (§4.6.3.2.1, Tables 9 and 10, p. 91, against Eqs. 82–84, pp. 91 and 92). An occupied hour counts from the comfort limit of category 1 upwards: 0.33 × θrm + 20.8 °C, and never less than the cooling setpoint (Eq. 58, p. 76). θrm is the running mean of the outdoor temperature. The limit leaves the setpoint of 26 °C when θrm passes 15.8 °C. The temperature of the rooms is the one without heating or cooling in that hour.
  - *Why.* Section 4.6.3.2.1 has one purpose: to say which excess to take. Table 9 gives the one of category 1 for `Cat_amb` = 1, and Table 10 gives every use 1. Table 8 (pp. 81 and 83) names the excess to add up without « cons ». Equations 82 to 84 print the excess above the setpoint, `Δθop_inc_cons,fr`. With that, both tables and `Cat_amb` would do nothing.
  - *The edition of 2012* prints the general symbol in the same three equations (Eqs. 70 to 72) and has category 3 for homes in Table 10. The edition of 2020 changed that 3 into a 1, so the table was still meant to count. Its equations were typed again, beside those for cold, which do have « cons ».
  - *Against it.* Three equations agree on the setpoint, and p. 71 ties it to cooled rooms. *Doubt: medium.*
  - *Together with AMB-036.* The two are separate questions. The whole excess brings the start forward, and this limit puts it back in warm weather.
  - *Before version 0.10.0* the library took the setpoint. The [specification](../../spec/README.md) has the limit of category 1.
- **AMB-590 · The first day of cooling, closest to official results** (§4.6.2, Table 8, and §4.6.3.2, Eqs. 82–84 and 88, pp. 91 to 93). The published calculation adds up the excess of four weeks and starts at 40 °C·h, scaled by the hours with somebody home. The closest calculation of Bbio and Cep has one other rule for homes (`COOLING_START_THRESHOLD`).
  - *The rule.* An hour with somebody home counts what the temperature of the hour before is above its own limit, that of category 1 (AMB-052). The sum has the last 27 days, and like that of the text it begins at 9 h on day 7. Cooling starts when it reaches 40 × max(0.5; (occupied hours of those days + 152) / (4 × occupied hours of a reference week)). With 512 occupied hours and a week of 132 that is 50.3 °C·h. In the first weeks there are fewer hours, so the limit is lower: 20 °C·h until 13 January, and about 50 from 3 February on.
  - *The 40 and the floor of 0.5* are those of the text: Table 8, and « MAX(0,5; …) » in Eq. 88, p. 93. Only the 152 is added.
  - *27 days.* Equation 84 takes away the day from j − 28 to j − 27. The sum of the day before began at j − 29, so the oldest day would stay in it and the next one would go. As printed, it can explain why 27 days count. The published calculation keeps the whole four weeks (AMB-037).
  - *152 hours* have no source in the text. To fit all starts the number must lie between 151.86 and 152.52. It is also the number of hours from the start of the year to 9 h on day 7, where the sum of the text begins. That is only a hint.
  - *The first weeks of the year, corrected in version 0.23.0.* Up to 0.22.0 the hours counted from 1 January, by mistake, and not from day 7. The limit was then too high in January. A light house that is warm enough on 12 January started on day 33 and not 13.
  - *Compared.* 36 starts, and the rule gives the right day in all. The form before gave 35. The 31 in the Bbio, where it was found, are 23 forms of one small house that we invented and eight forms of one building of a study, with values changed. In eight of the 31 the season only opens on its fixed day, 2 July, so they test little. Three are in the Cep of cooled houses in the south, and two in the Cep of light houses without cooling, which differ only in the size of their south window. We invented these five too, and they had no part in finding the rule. Only one of them, a light one, starts in the first weeks of the year. A count from day 8, 9 or 10 would give its day too, and the text decided for day 7. No warmth came before day 7 in any. So the 36 starts come from seven different buildings, six of them invented, and none is a study as it was filed. In the studies as filed that we compared hour by hour the day is right too, but no sum comes close enough to the limit to test the number. The text and the rule before, 50 °C·h over four weeks, each fail in both. These counts take the temperatures of the rooms as given. With our own temperatures two of the three in the south start on the right day and one starts a day early, and both light houses start on the right day. Before the Cep had the rule for the sun on thermal bridges (AMB-591) that one started about three weeks late.
  - *Bbio of the studies.* Against the text the rule changes 21 of 84 buildings, by less than 0.8 %, and all but one downwards. 13 come closer to their file and eight move away. On average these 21 are 0.29 % off with it and 0.36 % without. Up to version 0.23.0 this said 20 buildings and 0.43 % without: the closest rule for assumed shutter limits was off in that count.
  - *Bbio in the south.* The rule of version 0.21.0 was 50 °C·h over four weeks. In the Bbio of homes in the south without shutters, cooling can start later than with it: in 5 of 180 calculations of invented houses in H3 the Bbio is 0.1 to 2.2 points lower, where a user reports up to 4.3, and in one it is 0.2 points higher. We have no comparison of the Bbio of such a house in which the two rules differ.
  - *The limit of the hour itself.* In Cep the cooling setpoint is 30 °C while nobody is home. So the hour before people return is compared with the 26 °C of the hour in which they are back. Taking the excess of the hour before with its own limit would leave that hour out, and does not fit.
  - *Ceiling fans in Cep* follow the season that a home would have if it were cooled (AMB-049). In a home without cooling they follow this rule too. The start in two light homes without cooling fits it (AMB-088). They have no fans.
  - *Only homes.* No start of cooling before July was compared in another use, so those keep the text, in Bbio and Cep.
  - *DH keeps the text.* A home has a season of cooling there too, without a machine (AMB-088), and it opens on the first day of the adaptive comfort period at the latest. In every real home that we compared that day comes first, so the sum decides nothing. In a very light house the sum can come first, and windows and shutters then follow the season of cooling some weeks earlier in spring. We compared one such house that tells the two rules apart, by one day. It fits this rule and not the text. One case is too little to change DH.
  - *Doubt: medium.*
- **AMB-581 · The setpoints that decide on the seasons of the Bbio** (§4.5, Eqs. 56 and 58 to 61, pp. 75 to 77). An hour is too cold below the setpoint for heating of that hour, and the limit for a warm hour is at least the setpoint for cooling of that hour. The equations print θiich(h) and θiifr(h), so there is no choice here. Up to version 0.21.0 the Bbio took the setpoints of normal occupation in every hour. That was a mistake of the library: its DH and Cep already followed the hour.
  - *Where it matters.* Only where people are present while the setpoint is reduced. School canteens with three meals a day have two such hours a day. Primary and secondary schools have a few in the year. Homes, offices, higher education, sports halls and canteens with one meal have none.
  - *Closest to official results* the first day of cooling in homes has a rule of its own (AMB-590). It takes the limit of the hour in which somebody is home, and that hour has the setpoint of normal occupation. So nothing changes there.
- **AMB-207 · When the equipment follows the season of the group** (§8.4.3, Eqs. 839–841, p. 554, against pp. 86–93). In Cep a group decides on its heating and cooling season at 9 h legal time. The heaters, coolers, pipes and generators follow at the first hour of the next day in UTC, 16 hours later in winter time and 17 in summer time. In the Bbio they follow at once (Eq. 91).
  - *Why.* Page 554 says when its step runs: « à chaque début de jour de simulation, tel que IHJ(h) = 1 ». The group has then not yet decided on that day, so the decision of the day before holds.
  - *The other reading.* The equipment follows at 9 h on the same day. Equations 839 to 841 print the same day `j` on both sides, p. 554 puts the step after that of the groups, and p. 551 keeps a generator on for as long as one group is in its season. Page 80 also says that the groups decide at the start of a day, though their own section says 9 h. So the words on p. 554 may be left from a version in which both happened at the same hour.
  - *Why we keep the first.* The other reading explains how the words may have come about. No passage says that the equipment starts at 9 h, and the printed rule can be carried out as it stands. The text does not settle it.
  - *Doubt: high.* The [specification](../../spec/README.md) makes the same choice with the same doubt. In the eight open climates the other reading raises the Cep of an example house by 0.04 to 0.31 with electric heaters, and by 0.07 to 0.20 with air conditioning. The cooling then starts one day earlier. The windows of a cooled group follow its own season in both readings (AMB-077). Bbio and DH do not change. [`season-at-once`](../comfort-comparison.md#the-words) calculates with it. Where zones or buildings share a generation that is always connected, the season of one then reaches the others in the same hour: Eqs. 839 and 840 take the seasons of one day `j`, and p. 551 makes them common to all groups of the generation. Until version 0.25.0 it still arrived at the start of the next day, by mistake.
- **AMB-542 · The hour at which the season changes** (§4.6.3.1.1 to §4.6.3.2.5, pp. 86 to 93). A group decides once a day whether it may heat or cool, « à hleg = 9h ».
  - *What the text says.* `hleg` is the legal time (« heure légale »), one hour after the weather files in winter and two hours in summer (§3.1.3.3, p. 31). So the season changes at 8 h UTC in winter time and at 7 h UTC in summer time. The library and the [specification](../../spec/components/season-day-totals.yaml) do that.
  - *Closest to official results* decides at 8 h UTC all year (`SEASON_AT_8_UTC`), so at 10:00 by the clock in summer time. The sums of four weeks and of one day end at that hour too.
  - *Compared.* In summer time 247 changes of the season, 162 in Bbio, 59 in DH and 26 in Cep, for homes and one building of offices. All are at 8 h UTC, none at 7 h. In winter time all 69 are at 8 h UTC, where both agree. Heating, cooling, their starts and their ends do the same.
  - *Not one clock for everything.* The adaptive comfort period begins and ends at midnight UTC, and people and setpoints follow the legal time. The day of the shutters ends at 21 h UTC (`SHUTTER_DAY_ENDS_AT_21_UTC`). A clock that stays on winter time would end that day at 23 h UTC, which fits 96 % of the dark hours where 21 h fits all. So these are two rules, not one.
  - *The first day of cooling* hardly depends on it. In the 31 cases behind `COOLING_START_THRESHOLD` both hours give the same day in every case. All 31 are right with that rule, and 11 with the text. The hour that changes sides is early in the morning, when these homes are at most 0.3 °C above the limit, and most are below it. It can decide in a home that stands right at the limit: the Bbio of the example of a house of your own in the Atelier goes from 65.9 to 66.3, because cooling starts earlier.
  - *Effect.* An hour more or less on the day of a change, but in DH it can decide how windows and shutters stand on the days after. With the closest rules the Bbio of 54 of 76 buildings moves, by at most 0.12 points of a percent: 32 come closer to the file and 22 move away. Of 107 values of DH 44 come closer and 23 move away. Cep moves by at most 0.06 points of a percent. [The counts](../official-results.md#how-close-it-comes) have the details.
  - *Doubt: none about what the text says, small about the rule.* For offices only the Bbio was compared.
- **AMB-214 · A water heater with another connection than the heating** (§8.4.2 and §8.4.3, Eqs. 839–841, pp. 551–555). A generation has a connection to the pipes that is permanent or isolated outside its season. A study file can give the electric heaters one kind and the water heaters the other.
  - *What we do.* The connection of the generation that heats the rooms counts. That of a generation that only heats water is not used.
  - *Why.* Equations 839 to 841 take the connection of each generation together with the groups that it serves with heating or cooling. A water heater serves none, so its connection never enters them.
  - *Doubt: small.*
- **AMB-317 · The heating clock after 31 December** (Table 91, p. 557, and Eqs. 845 and 846, pp. 560 and 561). A clock that starts the heating early looks up to six hours ahead, and the last hours of the year have nothing ahead of them. A declaration gives these six hours itself (`heatingScenarioTail`). Our examples have five hours with the lower setpoint and then a normal one. Imports from study files have the same.
  - *Why it does not matter.* The clock looks ahead only while the setpoint is reduced. In homes the setpoint is normal in the last eight hours of the year, so the hours after them are never used. Results are the same with any values.
  - *The other reading.* The [specification](../../spec/components/restart-of-heating.yaml) takes the first hours of the same year (`end-of-the-year`), which all have the normal setpoint.
  - *Doubt: high* about the values, because the text says nothing. *Effect: none.*
- **AMB-160 · The hours of the night in the comfort limit** (§13.5.3.3, Eq. 2544, p. 1401). In a dwelling the limit rises with the weather by day only, « si 6 < hleg ≤ 22 ». The library takes the legal time at the start of the hour, so the day runs from 7:00 to 23:00.
  - *Why.* Page 462 defines hleg as the legal time « au début [du] pas de temps », from 0 to 23. Page 31 says that it stays below 24, which fits a start better than an end. The table of variables of this sheet does not say which it is.
  - *The other reading.* The time at the end of the hour gives a day from 6:00 to 22:00. Some tables count that way, such as the one for the light of car parks (Tableau 323).
  - *Doubt: medium.* The start is better supported. On a house of 108 m² the end of the hour gives 14.5 °C·h (3.1 %) more DH and 0.16 more Cep.
- **AMB-088 · Cooling season of a group without cooling** (§4.6.3.2, p. 90, and Eqs. 87–90). In Th-D every group has one, cooled or not. In Th-C the text gives it none, and the library follows it. Closest to official results, homes without cooling have it in Th-C too (`SUMMER_SEASON_WITHOUT_COOLING`). The reasons for both follow below.

### When heating may restart in spring (AMB-054)

In spring, heating stops when the mean need of four weeks falls to 2 Wh/m². It may restart once, when the hours that are too cold add up. The next stop is final. Annexe III gives two days for the first test:

- **One day after the stop.** Eq. 78 (p. 88) tests when `Aut_ch,eff(j−1) = 0`, once « une journée de coupure effective est passée ». Page 86 also says that the sum is calculated when the restart is examined. **We follow this one**, so that the test has a sum on its first day.
- **Two days after the stop.** Page 86 starts the sum on the second day, when `Aut_ch,eff(j−2) = 0`. This is a possible reading too.

**Others can heat a group again.** Homes on one generation that is always connected are all heated for as long as one of them is in its season (Eq. 839, AMB-206). Eq. 78 asks every morning whether the heating was off the day before:

- **It was on,** because another zone restarted: the season of this group stays closed. There is no test, and no sum either, since page 86 calculates it only after a stop that takes effect. The other zone heats this one all the same, and its restart does not count as one of this group.
- **It was off:** the group is tested. After the other zone has stopped, the sum begins again with that one day, and this group still has its own restart left.

The day on which the other zone restarts, at 9 h, is still a day without heating for its neighbour, because the heaters follow at the next midnight (AMB-207). Closest to official results they follow at once, so there it is not.

Up to version 0.24.0 the Cep asked this once, after the first stop, by mistake. A second zone could then open its season on a day on which the first one still heated, and kept both warm for some days longer. Bbio and DH have no common season, so they did not have it.

**What follows for a reader.** This is one of the ways in which [a tiny change moves a result](../small-changes.md). A small change in a house can move the restart, or the last stop, by days or weeks. The Bbio can then step by a point or two, also downwards when an outdoor wall is added. An invented house of 8 × 10 m on two levels, between two neighbours, shows it when it stands in front of one of them:

| In front of one neighbour | Bbio |
| --- | ---: |
| 0 m, in line | 38.3 |
| 1.1 m | 37.4 |
| 2 m | 38.2 |
| 2.2 m | 40.0 |

In line, heating restarts on 2 March and stops for good on 23 March. At 2 m it restarts a day earlier, a milder week follows, and the last stop is on 8 March. With the other reading the Bbio at 2 m is 39.7 instead of 38.2.

### Every group has a cooling season in Th-D (AMB-088)

**Decision, 23 December 2026, by the owner of the project.** In Th-D every group, cooled or not, gets the cooling season `Aut_fr,pro` of Eqs. 87–90. It is a season and not a permission to run a machine: cooling stays off and its need stays zero. Before, this library opened the season for no group in Th-D. Shutters were then read in their row between seasons all summer.

This is an interpretation. The text contradicts itself, no official answer is known, and we keep this reading unless an official answer settles it. Pages are those of Annexe III unless said otherwise.

**Why**

1. Page 1399 turns every cooled group into one without cooling for Th-D: « le groupe est passé en non climatisé […] et le système de climatisation est désactivé ». The rules marked « en mode Th-D » (p. 90, Eqs. 88 and 90) can therefore only be meant for groups without cooling. They are the special rule. The sentence that denies the season to such groups is the general one.
2. If only a group that has cooling in the project had the season, two houses that differ in nothing but their equipment would get a different DH, against p. 1399. DH measures the discomfort « si l’on retire le système de climatisation » (p. 1396).
3. Eq. 90 keeps the season open during the adaptive comfort period although the need for cold is low. With the cooling off that need is always zero, and the season would end on day 246. The condition is of use precisely when there is no machine.
4. Other sheets use `Aut_fr,pro` for groups without cooling. Ceiling fans are allowed in uncooled groups only, and in Th-C only while `Aut_fr,pro` = 1 (p. 993). Night ventilation « en période d’été seulement » needs it, in Th-D too and in uncooled rooms (pp. 461 and 466, Eq. 762). Eq. 839 (p. 554) multiplies it by `i_clim`, which would be pointless if it already were zero.
5. The new row of Table 34 enters matrices whose only rows for a hot day before are those of summer (p. 216). Annexe II, Table 2, announces « Utilisation renforcée des protections solaires » for Th-D.
6. The method of 2012 did the same thing openly. Its comfort calculation, Th-E, set season 1 for every group, cooled or not, and the permissions of the equipment to 0 (Eqs. 82 and 83, printed p. 90, p. 92 of the PDF). That season lasted all year. Ours follows Eqs. 87–90, because the text of 2020 prints a start and an end.

**What stands against it**

1. Page 90: « Dans le cas où le groupe ne dispose pas de système de refroidissement (iclim=0), la variable Aut_fr,pro est nulle toute l’année ». Read word for word together with p. 1399, no group has the season in Th-D.
2. Page 363: an air handling unit without a cooled group only gets « une saison de refroidissement équivalente », as if its groups had no real one. Yet Eq. 411 takes that season from their `Aut_fr,pro`.
3. Annexe II, §1.4.1, defines the seasons for shutters « sur la base des autorisations de fonctionnement des équipements », and Table 3 speaks of the season « des générateurs ».

**What would change it:** an official answer or a corrected text that says otherwise.

**How the season runs**

- **Start:** on days 8 to 182, on the first day of the adaptive comfort period or when the warm sum of Eq. 88 is reached, whichever comes first.
- **A misprint in Eq. 88:** it prints « Is_confort_adaptatif(h) ≥ 0 », which is always true for an indicator of 0 or 1 and would open the season on day 8. Eqs. 76 and 77 print the same for the heating. We read « = 1 » in all of them, as p. 90 says: « au cours de la première journée de confort adaptatif rencontrée ». Eq. 90 prints « = 0 » for the end, which is right.
- **Summer:** days 183 to 245 always belong to it (Eq. 89).
- **End:** from day 246 on, the first day outside the adaptive comfort period. The mean need for cold is zero.
- **The comfort period outside the starting time:** Eq. 87 gives the first week the value 0, and Eq. 90 has no new start. So the period opens no season in the first week, nor after the season has ended, although p. 90 names no limit.

**What it changes**

- **Shutters and blinds** take their summer rows (Table 11, Eq. 181, Figures 35, 38 and 44). This is nearly all of the effect. If heating and cooling seasons overlap, the row between seasons applies.
- **Windows opened by hand** distinguish only the heating season without cooling from the rest (Eqs. 242–243, p. 262). They change only where the two seasons overlap, in spring or autumn: the limits for opening are then 2 °C lower, and there is less restraint for noise and safety.
- **A glazed buffer space** takes its season from its groups (Eq. 96, p. 112). In summer its blinds close and its windows open at temperatures 2 °C lower than between seasons.
- **Nothing else.** Ceiling fans follow the adaptive comfort period in Th-D (p. 993). The library has no night ventilation and no air handling unit with passive cooling in Th-D. Heating follows its own rules.

The table is for the house that the Atelier describes by default, with air-to-air heating and the conventional weather. The automatic control closes from 32,000 lux and 25 °C, and lets go at 24 °C. A cooled house gives the same figures as an uncooled one. The hours are those in which somebody is there and it is too hot.

| Zone, shutters | Before, no season | With the season |
| --- | --- | --- |
| H1a, manual | DH 876, 270 h | DH 819, 264 h |
| H1a, automatic | DH 1,461, 357 h | DH 597, 227 h |
| H3, manual | DH 1,590, 801 h | DH 1,540, 777 h |
| H3, automatic | DH 2,909, 1,120 h | DH 1,089, 666 h |

**In Th-C the text stands.** The same sentence of p. 90 applies there: « Dans le cas où le groupe ne dispose pas de système de refroidissement (iclim=0), la variable Aut_fr,pro est nulle toute l’année ». By the text an uncooled house has no cooling season in Cep, except for its ceiling fans (AMB-049). Point 4 speaks for one there too, but the rules marked « en mode Th-D » do not.

**Closest to official results, homes without cooling have the season in Th-C too** (`SUMMER_SEASON_WITHOUT_COOLING`, since version 0.23.0). It is the season that Th-D already has, by Eqs. 87–90 and without the adaptive comfort period, which is for Th-D only. Nothing cools in it. Its shutters and blinds are used as in summer.

- *Windows follow the text.* By p. 90 the group has no season for cooling, so « chauffage sans refroidissement » (Table 42, Eqs. 242–243) holds for its windows whenever it is heated. Between seasons and in summer their limits are the same. So the rule changes no window, also when this season and the heating run together. If the windows followed season 4 of Table 11, they would open 2 °C earlier there.
- *Shutters and blinds* take the season of Table 11 with this one in it: their row of summer, and the row between seasons while the heating runs. For most shutters moved by hand that last row equals the row of the heating season. So our comparisons do not tell the two apart.
- *Compared, in seven homes, hour by hour.* Two are of one study, and five we invented. The rooms are far closer in July and August: the median difference falls from between 0.3 and 1.4 °C to 0.06 °C at most. At 14 h UTC we were 0.9 to 2.6 °C too warm on average, and are now 0.04 °C off at most. In the three with shutters moved by hand the median is 0.003 °C at most. For the five invented houses we wrote down what the rule predicts before we compared.
- *The two that decided about the windows.* They are light houses with much glass to the south, and the season begins while the heating still runs. We had written down what each of three readings predicts. With windows as in summer the first would need a quarter more heat in April than the comparison gives, and twice as much in May. So our first form of this rule, which was never published, was wrong. With the present form the heat of the year is within 0.2 % in both.
- *The days, in 17 homes.* All have this season, though none has cooling. It ends on day 246 in all, as here. The first day is right in 16 of them. In one we start a day late, on day 169 and not 168.
- *That one day.* Its sum of the heat that opens the season stays about 2 °C·h under the limit of 50 here. We could check our sum in two other homes of the same study, and there it is right to within 0.1 and 0.7 °C·h. So the cause is not known. The sum has a rule of its own (AMB-590).
- *The Cep of the studies does not decide.* Of 65 buildings with homes 61 change, by −0.2 to +0.6 %, and 60 of them go up. 30 come closer to the file and 31 move away. The mean difference goes from 0.51 to 0.47 %, without one building whose file leaves the hot water out of the Cep. With the same building left out they were neither too high nor too low on average, and are now 0.14 % too high. Within 0.5 % are 43 instead of 40, and within 1 % are 57 instead of 59. Where the file leaves the limits of automatic shutters open, 20 of 27 come closer, and of the other buildings most move away. The Cep rises because closed shutters let in less light by day, so the lamps burn longer.
- *Against it: the first three invented houses* move 0.05 to 0.3 points of a percent further from their yearly Cep. We calculated them in part with the equipment of another house, so this says little.
- *In random houses.* In 186 random houses that we invented the Cep changes by −0.05 to +1.9 %, by 0.1 % in the middle one, and by more than 0.5 % in 13. The largest changes are in homes with little glass, where only the lamps burn longer.
- *What follows from the shutters.* The season acts on nothing else directly, but closed shutters have two effects on the electricity: the lamps burn longer, and ceiling fans run less because the rooms stay cooler. In the house with which the Atelier opens, which has motorised shutters and ceiling fans, the lamps use 3 % more and the fans 12 % less, and the Cep falls by 0.3 % with the teaching climate. Without its shutters nothing changes, and without its fans the Cep rises by 0.3 %.
- *Corrected in version 0.24.0.* The counts of version 0.23.0 were wrong here: our scripts gave automatic shutters the limits of 26 and 25 °C without saying that they were assumed, so the closest rule for such shutters (25 and 24 °C) was off. Up to then we wrote that the rooms of two homes stay 0.15 to 0.25 °C too warm around 21 h UTC. With the rule on they are within 0.03 °C.
- *Offices and teaching* without cooling keep the text in the Cep. We have no hours of one to compare.
- *Doubt: none about the text. About the rule: medium.*

**Table 34 and automatic control (AMB-087)** stays open, about even. For reaching the automatic share: Eqs. 202–204 keep « Mêmes valeurs qu’au paragraphe 5.9.3.3.2 » on other days, which is the paragraph on automatic control, and send to Table 34 on hot days without excluding it. The aims name the presence detector, which only an automatic control has, and lower solar gains in empty rooms. Against it: every row of the table for shutters and blinds is named `manu`. The detector acts only on the share that people operate by hand (p. 190), which the table does reach here. And p. 216 says that only the values Rprot0 change, which Figure 44 does not have. With the season, applying the table to the automatic share would give DH 572 in H1a and 1,011 in H3 for the automatic control above.

**The specification has the same choice.** The question [`cooling-season-in-summer-comfort`](../../spec/components/season-of-the-day.yaml) of `season-of-the-day` lists the three possible answers. Both follow `every-group`. On `comfort-period-outside-the-starting-time` both choose `days-8-to-182-only`, which has an effect here.

**A question for the ministry**, drafted for whoever wants to put it:

> **Objet : RE2020, annexe III de l’arrêté du 4 août 2021, saison de refroidissement et protections mobiles en mode Th-D**
>
> 1. En mode Th-D, un groupe a-t-il une saison de refroidissement propre (Aut_fr,pro(j) = 1, donc Saison(j) = 1 au tableau 11) ? Le §4.6.3.2 (p. 90) et les équations 88 et 90 fixent son début et sa fin en période de confort adaptatif. Mais la même page rend Aut_fr,pro nulle toute l’année si iclim = 0, et le §13.5.3.1 (p. 1399) passe un groupe climatisé en non climatisé.
>    a) Pour un groupe climatisé en Th-C, quelle valeur de iclim faut-il retenir au §4.6.3.2 en Th-D ?
>    b) Pour un groupe sans système de refroidissement, Aut_fr,pro est-elle nulle toute l’année en Th-D ? Et en Th-C, alors que l’équation 411 (p. 363), l’équation 762 (p. 466) et le §8.32.3.1 (p. 993) l’utilisent pour des groupes non climatisés ?
> 2. En conséquence, quelles lignes des figures 35, 38 et 44 (hiver, mi-saison ou été) s’appliquent en Th-D pendant la période de confort adaptatif ?
> 3. Pour une gestion automatique (Type_GPM = 1), lorsque Isconf_adapt = 1 et Topj-1max ≥ 26,5 °C, le tableau 34 remplace-t-il aussi les ratios automatiques de la figure 44 (Rprot1_1-partGPM), ou seulement ceux de la dérogation manuelle (Rprot1_partGPM) ? Ses lignes ne portent que des noms « manu ».
> 4. Le tableau 33 ne donne pas de valeur conventionnelle pour Eclim_auto, Toph-1limh_auto et Toph-1limb_auto. Quelles valeurs retenir quand le produit n’est pas encore choisi ?
