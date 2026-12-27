# Engineering choices for comfort, ventilation and seasonal controls

Th-B calculates [bioclimatic needs](bbio.md), Th-C follows [installed equipment](energy.md) and Th-D evaluates [summer discomfort](comfort.md) with active cooling disabled. These modes can give different answers for the same room and hour.

Each AMB key identifies a library interpretation or a limit on supported inputs. Section and equation numbers refer to Annexe III of the arrêté du 4 août 2021, in the edition named in [sources](sources.md). Hours below use local legal time unless marked UTC.

## Windows and solar gains

- **AMB-043 · Overhang clearance** (§3.2.3.12, Eqs. 20–21). For a horizontal overhang above a vertical surface, the library reads the undefined `d_hg` in the direct shadow equation as the gap `d_hp` shown in Figure 8. The overhang calculation needs the surface height, while a lateral mask also needs its width (Eq. 19).
- **AMB-042 · Occupied nights** (§5.13.3.1, Figure 62). Th-B updates the temperature-dependent opening ratio every occupied hour, including at night. Th-C and Th-D hold that ratio outside hours 8 through 22, while weather, noise and shading can still change the [actual opening area](bays.md).
  - *Why.* The sentence above Figure 62 (p. 262) lets people adapt the opening while the zone is occupied and « 7 < hleg(h) < 23 ». It does not say what holds at night. For Th-B, p. 263 has a rule of its own: 0 when nobody is there, « sinon » the algorithm for manual windows. The library reads « sinon » as every occupied hour. Table 42 has a value for occupied nights, so windows are not simply shut then.
  - *The other reading.* « Sinon » can also mean that algorithm with its hours, so that Th-B keeps the last opening through the night as Th-C and Th-D do. The text does not decide it.
- **AMB-055 · Absence** (§5.13.3.1, Eq. 240). Manual windows close when occupants leave, but only Th-B resets the temperature-dependent ratio to zero. Th-C and Th-D retain it for the occupants’ return, and Th-D rejects an uncertain starting ratio if its possible values lead to different physical openings.
- **AMB-048 · Adaptive opening threshold** (§13.5.3.4 and §5.13.3.1, Eqs. 242–243). Every Th-D hour uses the positive part of the uncorrected comfort limit minus the normal occupied cooling setpoint as the adaptive offset. This can shift window controls outside the adaptive period, even though those hours contribute no discomfort degree-hours (DH).
- **AMB-162 · Exactly as warm outside as the limit** (§5.13.3.1, Figure 61, p. 261, and p. 263). Above a certain temperature outside, people shut the windows. When it is exactly that warm, the library already counts them as shut, in Bbio, Cep and DH.
  - *The other reading.* The windows are still open at the limit and shut only above it. Figure 61 draws a vertical line there and does not say which end counts. The words lean to this reading: on p. 263 the windows stay shut when the temperature « dépasse » the setpoint minus 1 °C, and on p. 261 when it is « trop haute ».
  - *Doubt: medium.* The other reading is a little better supported. It matters only in hours that fall exactly on the limit. On a house of 108 m² the library gives 0.02 points more Bbio than with the other reading.
- **AMB-166 · Between the two lines of Figure 62** (§5.13.3.1, p. 262). The figure has one line for windows that open as it gets warmer indoors, and one for windows that close as it cools. Between the lines the library keeps the share of the hour before. It changes only when a line is reached, and then follows that line.
  - *The other readings.* The page has a figure and no formula. Windows that are half open could also go on opening or closing between the lines, or jump to the line of the new direction.
  - *Doubt: small.* The figure has two lines with arrows, and nothing between them that would move the windows. On a house of 108 m² another path gives 0.2 °C·h less DH.
- **AMB-217 · Where a window starts to open** (§5.13.3.1, Eqs. 242 and 243 against Figure 62, p. 262). A window opens over 1 °C: outside the heating season it starts at 24 °C indoors and is fully open at 25 °C, with the normal setpoint of 26 °C. It starts to shut when the room falls below 23 °C, and is shut at 22 °C. Bbio, DH and Cep use the same rule.
  - *Why.* The page contradicts itself. The equations print « – 2 °C » for the start of opening and for the start of closing, so both would be at 23 °C. Figure 62 draws them well apart, and both lines as steep as each other. Tableau 18 (p. 115) has 1 °C for the windows of buffer spaces, which follow the same figure. The edition of 2012 also opens over 1 °C (Table 36, p. 241, and Eqs. 341 and 342, p. 243). A 2 for a 1 on the second line of the equations explains all of this.
  - *The other reading.* Both equations print 2 °C, and the calculation works with it. The [specification](../spec/README.md) keeps it, and records this doubt.
  - *Doubt: medium.* On the example house the figure gives 0.4 to 0.6 points more Bbio, 5 to 7 °C·h more DH (0.2 to 0.4 %) and up to 0.3 less Cep.
  - *A side effect on single hours.* The opening follows the temperature of the hour before. Over 1 °C it answers twice as strongly, and in spring and autumn a tiny difference between two houses can then grow. When a U-value changes by one part in a billion, a single hour in those weeks can shift by about 1 °C. The results of the year hardly notice: less than 0.001 in Cep, and less than 0.000001 in Bbio and DH, on five example houses. So compare two houses by the year, or by days in summer and winter, and not by one hour in spring.
  - *Before version 0.11.0* the library took 2 °C.

## Automatic shutters and roller blinds

What the control remembers (AMB-083, AMB-086) and what it does after a hot day (AMB-087) stand in the [choices for the envelope](choices-envelope.md).

- **AMB-158 · Hour of a clock with set times** (§5.9.3.2.7.1, Eq. 182, p. 191). By day means `Hj_debut < Hleg ≤ Hj_fin`. The library takes for `Hleg` the legal time at the end of the hour, so a day from 8 to 20 runs from 8:00 to 20:00. Decided on 25 December 2026.
  - *Why.* Only with the end does the printed condition give the hours between the two times. The formula of p. 31 adds the offset to the number of the hour, which counts ends, and Table 33 (p. 180) counts from 1 to 24, as ends do.
  - *What speaks against it.* Page 31 wants the hour below 24, and p. 462 uses the start of the hour. No official answer is known.
  - *Midnight.* The hour before midnight is hour 24, as Table 33 counts, so an end at 24 lasts until midnight. The times go from 1 to 24 (p. 182), so a day cannot start at 0 and is refused. The hour from midnight to 1:00 is therefore always night.
  - *A day over midnight*, for example from 22 to 6, never meets the condition: it is always night, as printed. It is accepted, because no page forbids it. The same holds for two equal times.
  - *What it changes.* Before 0.8.0 the library took the start of the hour, so the day ran one hour late. On the example with shutters, with 32,000 lux, 25 °C and 24 °C, a day from 8 to 20 gave Bbio 80.0 and now gives 78.2. A clock of type 0 or 1 is not affected.
- **AMB-159 · Temperature of the control** (§5.9.3.2.8, p. 193). It is the operative temperature at the end of the previous hour, as p. 193 says and Table 33 (p. 180) and Figure 44 (p. 205) print. Page 206 speaks of the mean temperature of the current hour, which the shutter itself changes and which is not known yet.

## Heating and cooling seasons

- **AMB-054 · First spring restart test** (§4.6.3.1, Eqs. 68 and 78). The first test counts cold discomfort during the first complete 09:00-to-09:00 interval with heating effectively off. Th-B can therefore restart the next morning, while Th-C waits for the shutdown to reach the equipment at the next UTC day boundary before counting a complete interval. The text also supports a start one day later ([below](#when-heating-may-restart-in-spring-amb-054)).
- **AMB-044 · Heating demand after a restart** (§4.6.3.1.2, Eqs. 73–75). One week after the group restarts, the model sums heating needs over seven local days and divides by area and 168 hours, resolving the conflict with Eq. 73’s printed one-day sum. The divisor stays at 168 even if the spring clock change leaves only 167 simulated hours.
- **AMB-052 · The limit for the start of the cooling season** (§4.6.3.2.1, Tables 9 and 10, p. 91, against Eqs. 82–84, pp. 91 and 92). An occupied hour counts from the comfort limit of category 1 upwards: 0.33 × θrm + 20.8 °C, and never less than the cooling setpoint (Eq. 58, p. 76). θrm is the running mean of the outdoor temperature. The limit leaves the setpoint of 26 °C when θrm passes 15.8 °C. The temperature of the rooms is the one without heating or cooling in that hour.
  - *Why.* Section 4.6.3.2.1 has one purpose: to say which excess to take. Table 9 gives the one of category 1 for `Cat_amb` = 1, and Table 10 gives every use 1. Table 8 (pp. 81 and 83) names the excess to add up without « cons ». Equations 82 to 84 print the excess above the setpoint, `Δθop_inc_cons,fr`. With that, both tables and `Cat_amb` would do nothing.
  - *The edition of 2012* prints the general symbol in the same three equations (Eqs. 70 to 72) and has category 3 for homes in Table 10. The edition of 2020 changed that 3 into a 1, so the table was still meant to count. Its equations were typed again, beside those for cold, which do have « cons ».
  - *Against it.* Three equations agree on the setpoint, and p. 71 ties it to cooled rooms. *Doubt: medium.*
  - *Together with AMB-036.* The two are separate questions. The whole excess brings the start forward, and this limit puts it back in warm weather.
  - *Before version 0.10.0* the library took the setpoint. The [specification](../spec/README.md) has the limit of category 1.
- **AMB-207 · When the equipment follows the season of the group** (§8.4.3, Eqs. 839–841, p. 554, against pp. 86–93). In Cep a group decides on its heating and cooling season at 9 h legal time. The heaters, coolers, pipes and generators follow at the first hour of the next day in UTC, 16 hours later in winter time and 17 in summer time. In the Bbio they follow at once (Eq. 91).
  - *Why.* Page 554 says when its step runs: « à chaque début de jour de simulation, tel que IHJ(h) = 1 ». The group has then not yet decided on that day, so the decision of the day before holds.
  - *The other reading.* The equipment follows at 9 h on the same day. Equations 839 to 841 print the same day `j` on both sides, p. 554 puts the step after that of the groups, and p. 551 keeps a generator on for as long as one group is in its season. Page 80 also says that the groups decide at the start of a day, though their own section says 9 h. So the words on p. 554 may be left from a version in which both happened at the same hour.
  - *Why we keep the first.* The other reading explains how the words may have come about. No passage says that the equipment starts at 9 h, and the printed rule can be carried out as it stands. The text does not settle it.
  - *Doubt: high.* The [specification](../spec/README.md) makes the same choice with the same doubt. In the example houses the other reading changes Cep by 0.3 at most: +0.05 to +0.25 with electric heaters, −0.01 to +0.32 with air conditioning or floor cooling. The cooling then starts one day earlier. Bbio and DH do not change.
- **AMB-214 · A water heater with another connection than the heating** (§8.4.2 and §8.4.3, Eqs. 839–841, pp. 551–555). A generation has a connection to the pipes that is permanent or isolated outside its season. A study file can give the electric heaters one kind and the water heaters the other.
  - *What we do.* The connection of the generation that heats the rooms counts. That of a generation that only heats water is not used.
  - *Why.* Equations 839 to 841 take the connection of each generation together with the groups that it serves with heating or cooling. A water heater serves none, so its connection never enters them.
  - *Doubt: small.*
- **AMB-160 · The hours of the night in the comfort limit** (§13.5.3.3, Eq. 2544, p. 1401). In a dwelling the limit rises with the weather by day only, « si 6 < hleg ≤ 22 ». The library takes the legal time at the start of the hour, so the day runs from 7:00 to 23:00.
  - *Why.* Page 462 defines hleg as the legal time « au début [du] pas de temps », from 0 to 23. Page 31 says that it stays below 24, which fits a start better than an end. The table of variables of this sheet does not say which it is.
  - *The other reading.* The time at the end of the hour gives a day from 6:00 to 22:00. Some tables count that way, such as the one for the light of car parks (Tableau 323).
  - *Doubt: medium.* The start is better supported. On a house of 108 m² the end of the hour gives 14.5 °C·h (3.1 %) more DH and 0.16 more Cep.
- **AMB-088 · Cooling season in Th-D** (§4.6.3.2, Eqs. 87–90). Every group has one, cooled or not. The reasons follow below.

### When heating may restart in spring (AMB-054)

In spring, heating stops when the mean need of four weeks falls to 2 Wh/m². It may restart once, when the hours that are too cold add up. The next stop is final. Annexe III gives two days for the first test:

- **One day after the stop.** Eq. 78 (p. 88) tests when `Aut_ch,eff(j−1) = 0`, once « une journée de coupure effective est passée ». Page 86 also says that the sum is calculated when the restart is examined. **We follow this one**, so that the test has a sum on its first day.
- **Two days after the stop.** Page 86 starts the sum on the second day, when `Aut_ch,eff(j−2) = 0`. This is a possible reading too.

**What follows for a reader.** A small change in a house can move the restart, or the last stop, by days or weeks. The Bbio can then step by a point or two, also downwards when an outdoor wall is added. An invented house of 8 × 10 m on two levels, between two neighbours, shows it when it stands in front of one of them:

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

**Th-C is not part of the decision.** The same sentence of p. 90 stands there, and an uncooled house still has no cooling season in Cep. Point 4 speaks for one there too, but the rules marked « en mode Th-D » do not. On the same house, uncooled and with manual shutters, the season would move Cep by +0.03 % in H1a and −0.11 % in H3.

**Table 34 and automatic control (AMB-087)** stays open, about even. For reaching the automatic share: Eqs. 202–204 keep « Mêmes valeurs qu’au paragraphe 5.9.3.3.2 » on other days, which is the paragraph on automatic control, and send to Table 34 on hot days without excluding it. The aims name the presence detector, which only an automatic control has, and lower solar gains in empty rooms. Against it: every row of the table for shutters and blinds is named `manu`. The detector acts only on the share that people operate by hand (p. 190), which the table does reach here. And p. 216 says that only the values Rprot0 change, which Figure 44 does not have. With the season, applying the table to the automatic share would give DH 572 in H1a and 1,011 in H3 for the automatic control above.

**The specification has the same choice.** The question [`cooling-season-in-summer-comfort`](../spec/components/season-of-the-day.yaml) of `season-of-the-day` lists the three possible answers. Both follow `every-group`. On `comfort-period-outside-the-starting-time` both choose `days-8-to-182-only`, which has an effect here.

**A question for the ministry**, drafted for whoever wants to put it:

> **Objet : RE2020, annexe III de l’arrêté du 4 août 2021, saison de refroidissement et protections mobiles en mode Th-D**
>
> 1. En mode Th-D, un groupe a-t-il une saison de refroidissement propre (Aut_fr,pro(j) = 1, donc Saison(j) = 1 au tableau 11) ? Le §4.6.3.2 (p. 90) et les équations 88 et 90 fixent son début et sa fin en période de confort adaptatif. Mais la même page rend Aut_fr,pro nulle toute l’année si iclim = 0, et le §13.5.3.1 (p. 1399) passe un groupe climatisé en non climatisé.
>    a) Pour un groupe climatisé en Th-C, quelle valeur de iclim faut-il retenir au §4.6.3.2 en Th-D ?
>    b) Pour un groupe sans système de refroidissement, Aut_fr,pro est-elle nulle toute l’année en Th-D ? Et en Th-C, alors que l’équation 411 (p. 363), l’équation 762 (p. 466) et le §8.32.3.1 (p. 993) l’utilisent pour des groupes non climatisés ?
> 2. En conséquence, quelles lignes des figures 35, 38 et 44 (hiver, mi-saison ou été) s’appliquent en Th-D pendant la période de confort adaptatif ?
> 3. Pour une gestion automatique (Type_GPM = 1), lorsque Isconf_adapt = 1 et Topj-1max ≥ 26,5 °C, le tableau 34 remplace-t-il aussi les ratios automatiques de la figure 44 (Rprot1_1-partGPM), ou seulement ceux de la dérogation manuelle (Rprot1_partGPM) ? Ses lignes ne portent que des noms « manu ».
> 4. Le tableau 33 ne donne pas de valeur conventionnelle pour Eclim_auto, Toph-1limh_auto et Toph-1limb_auto. Quelles valeurs retenir quand le produit n’est pas encore choisi ?

## Heat storage and mechanical ventilation

- **AMB-047 · Slow thermal response** (§5.21.3.10, Eqs. 353–360). Both extra Th-D mass nodes start at 18 °C, with a history input of 18 °C for the first 24 hours for sequential inertia and 19 °C for the first 336 hours for annual inertia. The printed sums include both endpoints in Celsius (25 samples divided by 24 and 337 by 336), so a constant daily mass temperature of 20 °C then gives about 20.83 °C and 20.06 °C respectively.
- **AMB-099 · Classes of the slow heat storage** (§5.21.3.3–4, Table 54, Eqs. 329 and 330). The two-week class light has 260 kJ/(K·m²), as the Th-Bat rules in force print twice (Tables 89 and 110), where Table 54 prints 250. With 250 it would store less than the daily class heavy, and p. 314 says that the extra capacity is never negative. A slow storage that has extra capacity and a larger exchange area than the daily one is refused. The resistance between the two would be negative, and heat would flow from cold to warm.
  - *The exchange area of a class in a study file.* A file can name the class light, medium or heavy and write another exchange area beside it than the 2, 2.5 or 3 m²/m² of that class. Annexe III has the area entered in every case (p. 313). The Th-Bat rules say what to enter: the class determines both the capacity and the area (pp. 317 and 318, Tables 89 and 110). The import therefore takes the area of the class, and says so (`SEQUENTIAL_AREA`). Before 0.11.0 it took the number in the file. With 2.5 beside the class light, the daily area, the storage of the class then did nothing (note under Eq. 329).
  - *Doubt: small.* The class and the area contradict each other, and the file does not say which of the two is the mistake. The capacity comes from the class as well, and an area worked out in detail (Th-Bat §6.3) belongs to an entered capacity, code 0. There, and in a declaration, the area is used as given.
- **AMB-046 · Ventilation in Th-D** (§§6.3, 6.5 and 6.12). The room balance uses the installed residential system for supported single-flow extraction and fixed type 1 double-flow ventilation. The double-flow calculation includes heat recovery, while extraction alone draws replacement air through the pressure balance and adds no exhaust fan heat to the room.
- **AMB-045 · Base and boost flows** (§6.2.3.2.2.2, Eqs. 403–405, correction of 6 April 2022). The weekly weighting and hourly control equations give the same flow when independently specified base and boost rates are equal, so ordinary installed terminals require equal rates. A [list of several systems](#several-extraction-systems) takes two rates (AMB-156). Assessed humidity-controlled extraction uses the energy-equivalent flow prescribed by note 4.
- **AMB-130 · Assessed values of a humidity-controlled system** (§6.2.3.1.1.2, p. 332; Tables 57 and 58, pp. 336 and 338; note 4, p. 337). The text takes four things from the evaluation: the equivalent flow Qvarepspec, Qtemp of the mouths in the kitchen and the WCs, Cdep, and, if it gives them, the hours of linked controls. A [declaration](ventilation.md) with values of its own must give these and name the document, version, table and page.
  - **Peak flow.** It is the sum of Qtemp for the kitchen and every WC, also a bathroom with a WC, and of the hygiene flow of the other wet rooms. It must reach the sum of Article 3 of the order of 24 March 1982 for the declared rooms. That article asks this of every system. The reduction for controlled systems in Article 4 concerns the normal flow only. In a house the peak changes no result, since the hourly flow is the equivalent flow. The check finds values taken from another layout.
  - **Normal flow.** The formula on p. 332 must leave a flow of 0 or more (Table 56), so the hours at the peak may not move more air than the equivalent flow does in a week. The equivalent flow may not exceed the peak.
  - **Cdep** multiplies the equivalent flow (Table 58 and Eq. 412). The text gives no bound for it, so any value above 0 is accepted.
- **AMB-131 · Air inlets of a humidity-controlled system** (§5.6.3.2, pp. 147–150, Table 21 and Eqs. 150–151). The inlets count as one fixed inlet with the module and the r of the evaluation, all year. The text sets no minimum. A module below the extracted flow is normal: Table 31b of the Avis Technique lowers the module and raises the flow with every extra wet room, and its F3 with four wet rooms is below. So the library only asks that at 20 Pa, the pressure of a module, the inlets and the leaks of the envelope together let in the mean flow. This check is ours. For a [described shape](any-shape.md) the leaks are those of the rectangle around it, which are never fewer.
- **AMB-132 · Extra wet rooms in the BAHIA table** (Avis Technique 14.5/17-2266_V12, pp. 45, 54 and 55). Table 31b adds to the flow and the module of a starting layout, and Cdep stays. Two starting layouts can seem to lead to the same rooms. The table decides by its grey cells: “1 SdB/WC” has one line that takes more bathrooms and one that takes more WCs, and neither takes both. So a bathroom with WC, a bathroom and a WC start from “1 SdB, 1 WC”. With five main rooms that gives 63.7 + 11.0 = **74.7 m³/h**, Cdep 1.08 and a module of 123.7. The other way would give 62.9 + 5.4 + 5.4 = 73.7 m³/h, 1.04 and 125.0. The way taken also has the higher flow, so it cannot flatter the house.
- **AMB-053 · Duct leaks inside the heated volume** (§6.2.3.4, Table 60). With conventional duct area in an individual house, explicitly select the declared leakage fraction, including zero, or the table value of 25%. Conventional collective extraction uses 50%, while collective double-flow circuits require both their actual duct area and leakage fraction.

### Several extraction systems

A home can have [two or more extraction systems](ventilation.md#two-or-more-extraction-systems) that work apart. Pages are those of Annexe III.

- **AMB-155 · Systems beside each other** (§6.2.3, Eqs. 387–430, pp. 331–341; §6.5.3, Eqs. 640–646, pp. 407–408; Eq. 167, p. 157). The formulas carry the index s of a system, so each has its own outlets, Cdep, duct class and fan. The air balance asks that all mass flows of the zone add up to zero, so the flows of the systems add up. So does the electricity of their fans.
  - **Default ducts are shared.** By the note on p. 340, the ducts of one « circuit (reprise/soufflage) » in one group are divided by base flow. We read the two words as the two circuits: all extraction, and all supply. So the systems together have the 0.05 m² per m² of the house, each in proportion to its base flow. *Doubt: high.* Eq. 421 (p. 339) is written for one system and could give each the whole area. The report of expert group 7 of 11 March 2019 (p. 17), from before the text, asks for the area to hold for the house as a whole. A house split in two systems then has the result of the whole.
  - **A fan in the wall without a duct, and no test.** It takes its share of the default ducts. Page 339 knows two cases only: the area is given by the user, or it is the default. Note 6 on that page allows the first in a house only with an airtightness test at completion, and makes no exception for a small area or none. With a test, declare an area of 0. The other systems do not get its share. *Doubt: medium.* A test of ducts that do not exist has little sense, and one can say that note 6 is not meant for them. The default cannot flatter the house, and it is small: a fan with a sixth of the flow in a house of 76 m² gets 0.63 m², which leaks 2.9 m³/h in the default class, 0.7 of it in the rooms.
  - **No humidity-controlled system in the list.** Its evaluation gives one flow and one set of air inlets for all wet rooms of the dwelling (p. 332 and note 4, p. 337). No page says what remains of them if another fan serves one of these rooms.
- **AMB-156 · Two flows in a list** (Eq. 403, p. 336, against Eqs. 404 and 405, p. 337). A system of a list may have a high flow above its normal flow. Every hour then has the mean of the week, with the hours of the second Table 57. Eqs. 404 and 405 choose one of the two flows with an indicator `CTRLvent,granddebit` that no page defines, so they cannot be calculated. The power of the fan is a weekly mean in the same way (Eq. 641, p. 407), and Annexe II, « La gestion des débits de ventilation dans l'habitat », speaks of a conventional number of hours a week. *Doubt: medium*, because the formulas stand side by side and no sentence says when each applies. One system declared alone keeps the rule of AMB-045.
- **AMB-189 · Homes with different extract ventilation in a study file** (§6.2.3, Eqs. 387–430, pp. 331–341; §6.5.3, Eqs. 640–646, pp. 407 and 408; sentence above Eq. 2504, p. 1390). A group of several homes can have several units, or outlets that differ. `importRseeSummer` and `importRseeEnergy` give the mean home the sum of all, divided by the number of homes.
  - This is exact. Each outlet has a mean flow over the week with the hours of its unit (Eq. 403) and its own excess (Eq. 412). The leaks of the ducts follow their class and area at a fixed pressure (Eq. 419). Each fan has a mean power (Eq. 641). None of them changes from hour to hour, and the air balance and the electricity take their sums. High flows, hours, classes, ducts and fans may therefore all differ.
  - One equivalent outlet carries the mean: the same air through the outlets, the same leaks inside the heated volume and in all, and the same fan power. A test compares it in every hour of the year with two units calculated each on its own (AMB-155, AMB-156), for houses and for flats.
  - Default ducts of houses share 0.05 m² for each m² of the group by normal flow, as in AMB-155.
  - **One home with several units** stays refused: the evaluation of a humidity-controlled system holds for a whole home (AMB-155). In a group of several homes each outlet has the coefficients of its own evaluation.
  - **A water heater on extracted air** cools the air of its own unit down to a limit. A mean unit would reach that limit in other hours, so the machine keeps the flow, ducts and fan of its own unit (AMB-213). A unit whose own ducts differ in class or insulation stays refused for Cep (`EXTRACTED_AIR_UNITS`). DH does not depend on it and is calculated.
- **AMB-198 · Outlets without an evaluation in a study file** (§6.2.3.2.2.2, Table 58 and Eq. 412, p. 338; Eq. 403, p. 336; Eq. 641, p. 407). Table 58 has three lines for Cdep: 1.30 by default, 1.15 for certified self-regulating outlets, and the value of the evaluation for a certified humidity-controlled system. The field `Cdep` of a study file has the codes 0, 1 and 2, and nothing in the file says what they mean. The library reads them in the printed order.
  - *What supports it.* In the development files a coefficient is written beside code 2 and never beside 0 or 1. So 2 is the third line, the only one without a printed value. The default as the lowest code is also what the fields `Valeur_…_Defaut` have (AMB-185).
  - *Doubt: medium.* No file shows which of 0 and 1 is the default. The other way round, the air through these outlets would be 12% less or 13% more. The note `OVERRUN_LINE` names the reading for every study with one of the two.
  - *Calculation.* Both flows and both fan powers are the mean of the week, as for the outlets of several systems (AMB-156). The default ducts of flats keep the area that follows from the high flow (Eq. 424).
  - *Refused.* A coefficient beside 0 or 1 that is not the printed one, code 2 without a coefficient, and homes in one group whose outlets stand in different lines.
- **AMB-200 · Self-regulating air inlets in a study file** (§5.6.3.2, Table 21, p. 137, and Eqs. 141–146, pp. 147 and 148). The text gives such an inlet a module M up to ΔP1, a module M′ above ΔP2 and a straight line between them. A study file has `Type_entree_air` 0 with one `Module`, or 1 with `Module_1`, `Module_2` and the two pressures. It does not explain the codes.
  - Type 1 is read as self-regulating, `Module_1` as M and `Module_2` as M′. The names could also mean that `Module_2` is the flow at ΔP2. But the text has two modules, both at the same reference pressure, and asks that the flow never falls when the pressure rises (p. 148). In the study file with such inlets the second number is below the first. As a flow it would break that rule, and as a module it does not.
  - Several inlets of one sort count as one with the sum of their modules, because the flow is proportional to M and M′ in each part of the curve. Inlets of both sorts together, with other pressures or with another r are refused, and so is a curve that goes down.
  - *Doubt: low.*
- **AMB-157 · A fan with a humidity switch and no evaluation** (second Table 57, p. 336, with notes 3 and 4, p. 337). It gets **14 hours a week** at the high speed. It is not a humidity-controlled system of p. 332, because that takes its flows from an evaluation. For mechanical ventilation the table has two lines: « Dispositifs à gestion manuelle (par défaut) », 14 hours, and « Dispositifs avec temporisation », 7 hours. A switch on humidity ends the high speed when the air is dry, not after a set time, so it is not in the second line, and the first is the default. *Doubt: medium.* Such a switch is not operated by hand either, and in a damp room it can run for longer than 14 hours. Annexe II describes the high flow as something the occupant chooses while cooking. If an evaluation gives other hours, declare that number with its source.

### Air that is only blown in

A home can have [ventilation that only blows air in](ventilation.md#air-that-is-only-blown-in), without extraction. Sheet §6.5 of Annexe III covers it (« simple flux par insufflation », pp. 400–410). The pages are those of Annexe III.

- **AMB-141 · Flows of blown-in air** (§6.1, pp. 321–324; §6.2, Table 56, pp. 327–328, and p. 332; Eqs. 403, 413, 420, 429 and 431, pp. 336–341). The caller gives the normal and the high flow of the supply vents, with their source.
  - **No figure in the method.** Table 56 takes both flows as inputs, and no table gives a value for a home. For consumption p. 331 speaks of hygiene flows. The order of 24 March 1982 sets those as air extracted from kitchens, bathrooms and WCs, and says nothing of blowing in. To take its sum for the supply would be a rule of our own, so the library has no default and makes no comparison with the order.
  - **From there as with extraction.** The two flows make a mean over the week (Eq. 403), as in AMB-156 and with the same doubt. Then come Cdep of Table 58 and the leaks of the ducts at 80 Pa: p. 340 names « simple flux (extraction et insufflation) » for high pressure. The supply has the whole default duct area of the house, as its only circuit.
  - **Bbio does not change.** For every home it takes a conventional system with equal supply and extraction, an exchanger of 50 % and fans without power (§6.1.3, p. 324). So it needs the wet rooms only, and it is the Bbio of the same house with extraction.
  - *Doubt: low* for Bbio and for the flow as an input. A legal opinion on which flow a home with supply must have is outside the method.
- **AMB-142 · Outlets for blown-in air** (§5.6.3.2, Table 21, pp. 137–138, and Eq. 146, p. 148; Eqs. 155, 161 and 167, pp. 155–157). The method describes air inlets and no outlets, but its formula has both directions. An outlet is the same opening with the air going the other way: the sum of the modules at 20 Pa, spread over the outside walls. The factor r of Eq. 146 reduces the flow outwards for a device against backflow. « En l’absence d’anti-retour, il est égal à 1 », so r is 1 here. The balance of Eq. 167 has the supply on one side and the outlets and leaks on the other, each with the density of the air where it comes from.
  - **What this cannot say.** An outlet with a flap that lets air out but not in would need a factor for the inward flow, which the method does not have. Air then also comes in through the outlets in strong wind. An outlet at the top of a vertical duct belongs to another sheet and is not offered.
  - *Doubt: medium.* The text never says that an air inlet may serve as an outlet.
- **AMB-143 · Fan, filter and preheating of blown-in air** (§6.5, pp. 400–410; §6.3.3.4.9, p. 380). The power is the mean of the week (Eq. 643). 80 % of it warms the air (Eq. 663, with 0.8 from p. 403), and the ducts outside the heated volume then lose or gain heat (Eqs. 664–668). The moisture is that of outdoor air (Eq. 669). Eqs. 663 and 664 take the density of the hour before, dry and at 19 °C (Eq. 670), where the double-flow sheet has 20 °C.
  - **Filter.** The ventilation sheets do not mention one. It raises the power that the fan needs, so the declared power must be the one with the filter in place.
  - **Preheating.** §6.5 has no coil. The electric preheating coil is in §6.3, and p. 380 limits it to « systèmes de ventilation double flux et aux CTA ». To carry it over would add a rule that the text does not have, so a preheater is refused. Without it such a house cannot be calculated here. Leaving its electricity out in silence could flatter the house.
  - *Doubt: low* for the fan, *medium* for the preheater: the sentence is clear, but it leaves a common product without a method. Applying §6.5 in Th-D follows AMB-046.
- **AMB-168 · Frost in a heat exchanger without a protection** (§6.3.3.4.6.4, p. 379, Eqs. 506–511). In a double-flow unit without active frost protection (`Is_antigel = 0`), the exchanger keeps recovering heat however cold it is outside. The declared frost limit changes nothing.
  - *Why.* The section is headed « Prise en compte de la sécurité antigel de l’échangeur (Is_antigel = 1) », and the 2012 edition has no such check for these systems. Comparisons support it. A unit with active protection is refused.
  - *The other reading.* A sentence in the same section names the case without protection: « on considère alors que lorsqu’un risque de givrage est identifié, l’échangeur est bypassé ». Equation 509 then sets the efficiency to 0. The heating need would be clearly higher in cold regions. The specification in `spec/` takes this reading from the text alone.

## Ceiling fans

- **AMB-056 · Air conditioning and fans together** (§§8.32.3.1 and 13.5.3.1). For supported installations Th-D disables air conditioning before checking whether the fan can operate. Th-C retains both installed devices but excludes the fan from operation in an air-conditioned group.
- **AMB-049 · Permitted hours** (§8.32.3.1). Th-D allows fan operation throughout the adaptive comfort period, subject to occupancy, room use and controller settings. Th-C requires the group’s cooling season, which never opens for an uncooled group.
- **AMB-051 · Night operation** (§8.32.3.3, Eqs. 1653 and 1660–1661). The night comfort correction applies at 23:00 and from midnight through 06:00, resolving the impossible printed interval across midnight. Eligible residential night fans are capped at intermediate speed, and manual controls hold the previous hour’s setting from midnight through 06:00 unless operation is prohibited.
- **AMB-050 · Several fans of one type** (§8.32, Eqs. 1656 and 1662–1665). The library multiplies individual airflow and selected motor power by the actual fan count once, although the printed power equations omit that multiplier. The resulting motor heat enters the room as a convective gain in the following hour.

- **AMB-106 · Fans in several rooms** (§8.32.1 and §8.32.3.2, pp. 989–997, Eqs. 1656–1661 and 1665–1666). A house can have any number of types, each in one or more enclosed rooms.
  - *What the text says.* A component describes one type, and an enclosed room admits one type only (p. 989). The user gives for each type « la surface des pièces fermées dans lesquelles ils sont installés » (p. 996), in the plural. The tests of p. 997 and Eq. 1660 add up the types of one activity. So bedrooms with the same model are one type, and bedrooms with different models are several.
  - *15 m² per fan.* The limit on p. 997 compares 15 m² times the number of fans with all rooms of the type together. Two fans in bedrooms of 20 and 9 m² count for 29 m², not for 15 + 9 = 24. We follow the formula, because the sum room by room is not printed.
  - *How many rooms.* The rooms with fans must cover less than 60 % of the floor area by day and less than 40 % by night (Table 257 and p. 997). The tests use the area after the limit of 15 m² per fan and print « < », so exactly 40 % is refused. The specification reads both points otherwise, in [`which-share-is-tested` and `fans-in-every-occupied-room`](../spec/components/ceiling-fans.yaml).
  - *One fan per room.* The declaration needs at least as many fans as rooms, since only rooms in which fans are installed count (p. 996).
  - *Which houses.* §8.32 asks for a group without air conditioning in that calculation (p. 993) and says nothing on heating or hot water. Fans in several rooms are therefore admitted wherever a single fan is. A house with a pellet or log stove, a towel radiator beside panels, a cooled heat pump that also makes hot water, or a heat pump that only heats a floor still has no fans at all. That is a limit of this library, not of the text.
- **AMB-229 · Fans of flats** (§8.32.3.2.3, Table 257 and pp. 989–997). The method describes the fans of a whole group. This library calculates the mean flat (AMB-180), so the fans of all flats and their rooms are declared together, with `homes`, the number of flats. The mean flat has an equal part of their electricity and heat.
  - The share of the floor area with fans and the speed of the air are those of the group. They do not change when the group is divided by its flats, and a flat need not have a whole number of fans.
  - Table 257 gives flats 54 % of the area by day and 36 % at night, where a house has 60 and 40 %. The tests of p. 997 use them.
  - The test cases of the specification for a group of flats are calculated whole and as one of three flats.

## Annual energy and hot water

- **AMB-057 · Cooling allowance at exactly 400 or 800 m** (§13.3.3.1, Eq. 2493 and Table 336). At those elevations the altitude bands overlap, so an uncooled house with raw DH above 350 °C·h has no supported Cep or Cep,nr result. DH and physical energy remain available, and no band choice is needed for lower or equal DH or an air-conditioned group.
- **AMB-058 · Shared heat pump and hot water** (§8.23.3.7, Eqs. 1321–1322 and 1333). For a shared air/water unit producing domestic hot water, full-load compressor and cycling power together equal absorbed power minus the common auxiliary power at zero load, and must be positive. The source heat balance weights that difference by the [fraction of the hour spent on hot water](air-water-hour.md) and excludes additional idle power.
