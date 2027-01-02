# What the numbers establish

The purpose of this library is to inspect and reproduce a calculation. The results are **not certified RE2020 assessments**. There are material differences from the official tool, particularly in summer discomfort.

## Reproducible checks in this repository

Run `npm run check` after `npm ci`. The tests use deliberately constructed teaching data. No paid tool, login, climate download or private reference file is required.

- The small network is checked against independent balances, response columns and limiting cases. The three-node solver in the annual engine also handles signed or isolated cases that the small teaching network rejects.
- The electric example is solved over all 8,760 hours. Each Th-B hour is replayed with the separate small solver. Air, surface and mass temperatures at the mean and endpoint agree within 10⁻⁸ K. The absolute heat balance residual stays below 10⁻⁶ W. The checks include setpoint control, physical gains, radiative losses and storage.
- The hour of a [solar water heater](solar-water.md) follows the test cases of the [specification](../spec), and three hours and the year of its building with a solar tank. Without sun its tank equals the existing tank with a backup in every hour of a year. No result of another source for a house with such a kit has been compared.
- For three kinds of [water cylinder](storage.md), every hour's change in stored heat is reconstructed from all four water temperatures. Energy flows also reconcile with each month and the year. Instantaneous equipment has no cylinder record.
- The Th-D test reconstructs DH from occupancy, the adaptive-period flag, the corrected operative endpoint and the corrected comfort limit. It also checks the count at and above the threshold.
- Hourly imports are summed independently. The equipment examples check monthly against annual quantities, fuel factors, the cooling addition and the split of photovoltaic output across regulated uses, household appliances and exports. The heated-floor tests compare otherwise identical declarations with and without separate cooling or PV.
- Exercises for pitched roofs, collective housing and separate building parts check geometric identities, occupant and ventilation inputs, group ownership and area-weighted results. The synthetic exercises have no independent official end-to-end comparison.
- The plan, climate and installation tests check valid declarations alongside rejected combinations. A zero value, a missing input and a refused computation have different meanings.

These checks establish internal consistency and protect known examples against unintended changes. Two implementations of the same interpretation can share an error.

## Public tenders

The [case list](../tests/tenders.json) identifies 36 public procurement studies by anonymous ID. Unit tests and teaching examples use constructed inputs only. The tender documents contain project identities and must stay private. Keep working files, extracted values and derived reports under the ignored `.local/` directory.

- Three studies have PDF reports only. Review their displayed results manually and record missing declarations before attempting a simulation.
- The other 33 have 48 distinct RE2020 XML files with 133 detailed group records. Some dossiers contain several editions or repeated exports of a project. File and group counts do not measure independent buildings. Each list item records the engine version followed by the number of detailed groups.
- Studies under the older rules (RT2012) are not in the list. They use another method, and the import refuses them.
- The optional check reads only the installed files. It checks input and output edition, group count, finite nonnegative DH, ordered hour counts and agreement with any repeated project summary. A summary can list only some groups. A PDF check verifies its header only.

### Check the local files

Use Python 3 and `defusedxml`. For each XML use `.local/tenders/<case>/<sha256>.xml` with the lowercase digest of the original bytes. For a report use `.local/tenders/<case>/report.pdf`. The digest detects a file changing under its existing name. The case list contains no original file hashes or result values.

```sh
python3 tests/tenders.py rset-e
python3 tests/tenders.py
```

A missing file fails this explicit check. Running `npm run check` alone requires no tender documents. Passing the local check establishes internal consistency of the records only. It does not compare this library with the studies.

[Fifteen houses from two dossiers](rsee/compare.md#houses-from-two-public-tender-dossiers) were compared first, for Bbio only. By default it is 9 to 13 % above the public study, because the files hold no settings for the automatic shutters. With settings found by a search it is within 1.3 %. Later comparisons also cover DH and Cep: the [studies kept aside](#studies-kept-aside), and [a block of flats](#a-block-of-flats-predicted-first) whose prediction was written first. The [form of the Atelier](any-shape/accuracy.md#how-close-the-form-of-the-atelier-comes-to-a-real-study) was compared with 34 buildings of the first two dossiers. That measures the simple description, not the calculation.

For a numerical comparison, map the declarations independently of their outputs. Preserve the study edition, site, group boundaries and installation. Use the matching conventional years. Report missing inputs and unsupported systems explicitly. Compare the same groups and periods, keeping case identities and raw results private.

### Studies kept aside

Studies that helped to find a mistake cannot show that no mistake is left. Six were kept for a last comparison: `rset-h`, `rset-i`, `rset-m`, `rset-q`, `rset-v` and `rset-y`. They hold houses in rows, houses in several thermal groups and flats, from four editions of the official engine.

They were compared once, on 27 December 2026. What counts as close, the settings and the script were fixed before any result was seen. Some equipment in these files was refused until shortly before. It was added from the text and tested on invented files, with no result known.

The files hold 26 buildings. Two projects are there twice, so 21 are different. Of those, 17 open for Bbio, 16 for DH and 14 for Cep. The two buildings of `rset-y` have two zones each, so there are 18 values of DH. The table counts each building once.

| Figure | Close | Near | Far |
| --- | --- | --- | --- |
| Bbio (17) | 12, up to 2 % | 3, up to 5 % | 2, both in `rset-q`, 8 % lower here |
| DH, published calculation (18) | 8, up to 3 % | 2, up to 5 % | 8, higher here: two in `rset-m` by 6 %, two in `rset-q` by 9 %, four in `rset-y` by 36 to 45 % |
| DH with the two sun rules [below](#known-differences-from-the-regulatory-engine) (18) | 9, up to 3 % | 5, up to 5 % | 4, all in `rset-y`, 10 to 28 % higher here |
| Cep (14) and its non-renewable part | 14, all within 3 % | 0 | 0 |

- **The Cep holds**, for the two projects that open. In the 12 rows of houses of `rset-m` it is within 0.4 %.
- **The good Cep of `rset-q` hides two differences** that partly cancel out, as was found afterwards. Our heating is a little low, because Eq. 138 gives homes no air between storeys. We also count the [light of halls and stairs](interpretations/flats.md) (AMB-182), which its file does not print. A close Cep does not show that each use is right.
- **The Bbio of `rset-q` does not.** The cause was found afterwards: the text gives homes no [air transfer between storeys](#air-between-storeys). These are flats in one tall zone. With our own hypothesis that air can move, both buildings are within 1 %. The text is explicit, so the calculation stays, and this remains a known difference.
- **The DH of `rset-y` does not.** The main cause was found afterwards. Its file gives a class of slow heat storage for summer (sequential inertia) together with an exchange area that belongs to another class in the Th-Bat rules. The extra storage then does nothing. In those rules the class decides the area, and the import now takes that one ([AMB-099](interpretations/heat-balance.md)). With the windows of version 0.11.0 ([AMB-217](interpretations/openings.md)), DH is then 4 to 11 % higher here in the four zones. With our [hypotheses](comfort-comparison.md) for the sun and for windows it is within about 5 %. Since version 0.20.0 the mean that this storage follows has 24 temperatures instead of 25 ([AMB-047](interpretations/heat-balance.md#heat-storage)), and with the closest rules all four zones are within 1.3 %. DH here also hangs on one choice. People close their shutters more after a day of 26.5 °C or warmer indoors (Eq. 175). On the eve of the hottest days three of the zones are within 0.1 °C of that limit, and the other choice changes their DH by 8 to 10 %. In four other studies such a choice changes it by 1.5 % at most.
- **These two studies are now used to look for causes**, so they are no longer kept aside.
- **What does not open:** a building beside a sunlit buffer space (`rset-i`, not tried again since such a space can be read), windows higher than the text allows (`rset-v`), and two buildings of `rset-q` with several groups in one zone. `rset-h` opens for Bbio only, and `rset-y` not for Cep.
- **Assumed:** the permit date for every Cep, and the settings of the automatic shutters for three buildings of `rset-m`.

`rset-h`, `rset-i`, `rset-m` and `rset-v` stay aside. Do not use them to look for a cause. A study whose difference then leads to a change is no longer kept aside. Say so here.

### A block of flats, predicted first

This is a block of flats in two zones, with a shared heat pump, a loop of hot water and ceiling fans. Air can cross the flats of the first zone and not those of the second. Before any year of it was calculated, the version of the library, the script and a written prediction were fixed. The results in the file were read only after that. The comparison was run once, on 27 December 2026.

| Figure | Predicted, ours against the file | Came out | |
| --- | --- | --- | --- |
| Cep | within 6 % | 10 % higher | Missed |
| Cep without the light of halls and stairs | 1 to 9 % lower | 5 % higher | Missed, wrong sign |
| Bbio | 1 to 6 % lower | 0.3 % lower | Just missed |
| DH | within 12 %, probably lower | 13 and 18 % higher | Missed, wrong sign |
| DH with the two rules for the sun | within 7 % | 12 and 13 % higher | Missed |
| Heating, electricity | 5 to 20 % lower | equal in the first zone, 4 % higher in the second | Missed |
| Hot water, electricity | within 8 % | 8.5 and 8.1 % higher | Just missed |
| Ventilation fans | within 3 % | first zone within it, second about 8 % lower than a rounded figure | Missed in the second |
| Light of the rooms, pumps | within 5 and 10 % | within both | Met |

**Most of the prediction failed.** This study does not confirm the DH or the Cep of such a building.

What follows was **found afterwards**, with the results known. No calculation was changed. In the parts that we checked, nothing was found where the code differs from the text without a recorded reason.

- **Cep.** Half of the difference is the light of halls and stairs ([AMB-182](interpretations/flats.md)), which the file does not print. A quarter is the cooling that is added for a high DH. A fifth is hot water.
- **DH: the prediction started from a mistake.** It said that the thermal bridges of this file have no orientation, so that the rule for such bridges would make DH lower here. In fact all of them have one. That rule does nothing here, and only the rules that make DH higher are left.
- **DH: the sun and the windows explain less than half.** With our four [hypotheses](comfort-comparison.md), for the sun and for windows, it is still 7 and 11 % higher here. The hours far above the comfort limit then agree. Those less than one degree above it are half as many again here in the first zone, and three quarters more in the second. The ceiling fans explain most of that, as the next point shows.
- **DH: when the fans start.** Somebody turns a fan on 1 °C above the comfort limit. On hot days that limit rises to 28 °C, and Eqs. 1646 and 1647 (p. 998) let the start rise with it. If the fans here always started at 27 °C instead, DH would be 6 % above the file in both zones. With the four hypotheses as well it would be 0.7 % above it in the first zone and 1.4 % below it in the second. The text leaves no doubt here, so the library keeps its formula. This is one study, and we tried it with the results known, so it does not test the idea.
- **DH: an idea that did not hold.** Bridges with an orientation take the summer factor in the adaptive comfort period (Eq. 302). With the winter factor instead, the second zone comes close to its file. We tried this on 25 results of eight other studies. With the four hypotheses on, 21 of them move away from their files. So it is not a cause, and we do not offer it as a hypothesis.
- **Hot water.** The need agrees within about 0.5 %, and so does all the heat that the heat pump makes in a year. What differs is the electricity for that heat. By the text the water that comes back from the loop, at 48 °C, mixes with the cold water before both enter the tank (Eq. 1951), so the heat pump works in warmer water. If only cold water enters, our electricity for hot water is that of the file, within its rounding. An earlier version of this page named the exchanger between heat pump and tank as half of the cause ([AMB-060](interpretations/hot-water.md)). That was wrong: with cold water alone nothing is left for the exchanger to explain. The text is clear about the mix, so the library keeps it, and offers the other way as [a hypothesis](comfort-comparison.md#the-same-for-cep).
- **Heating.** For the whole building the heat agrees within 1 % and its electricity within 2 %. The heat is 3 % lower here in the first zone and 3 % higher in the second, which we cannot explain. The missing [air between storeys](#air-between-storeys) weighs less in this year than was expected.
- **The Bbio is close by chance.** Its heating need is about 6 % lower here and its cooling need about 27 % higher. Two hypotheses that are older than this file explain most of it. With air between storeys the heating need is within 0.1 % in both zones. With windows that can open all year the cooling need is 1 to 3 % lower here. They were tried one at a time.
- **Ceiling fans in Cep, since version 0.12.0.** The fans now use electricity in this building ([AMB-049](interpretations/fans.md)). That was decided from the text, and the study was calculated again afterwards. The table above keeps the figures from before. With [the rules that official results seem to follow](official-results.md#cep), Cep goes from 0.9 % to 0.2 % below the file. It is the only one of 35 buildings that moves.

This study is now used to look for causes, so it no longer counts as unseen.

### Another block of flats, DH predicted with the closest rules

This is one block of 63 flats in one zone, without ceiling fans. Its DH was predicted before the value in the file was read, on 27 December 2026. Two files describe the same envelope, so they count as one value.

| Figure | Predicted, ours against the file | Came out | |
| --- | --- | --- | --- |
| DH with the [rules closest to official results](official-results.md) | within 5 %, and closer than the published rules | 1.2 % higher | Met |
| DH as published | about 7 % lower | 6 % lower | |

This is the first value that those rules predict instead of describe. One value does not prove them. The Cep of this study cannot be compared: its file gives the heating water one temperature below what the radiators need, which the text does not allow.

### A block of flats in two zones, DH and Cep predicted

The same was done for 20 flats in two zones, with electric tanks for some and heat pump tanks for others. Both predictions were written down on 28 December 2026, before the values in the file were read.

| Figure | Predicted, ours against the file | Came out, first and second zone | |
| --- | --- | --- | --- |
| DH as published | 7 % higher, between 0 and 13 % | 11 and 6 % higher | Met |
| DH with the closest rules | 1 % higher, between −5 and 7 % | 5 and 0.1 % higher | Met |
| The closest rules come nearer to the file | In both zones | In both zones | Met |

The file marks the loss of the electric tanks as a default, and which default was our choice ([AMB-236](interpretations/hot-water.md)). It was made before the comparison and changes DH by about 1 %.

**Its Cep came later.** Heat pumps heat its floors and cool them in summer, which the library calculates since version 0.16.0 ([AMB-351](interpretations/shared-heat-pumps.md)). The Cep was calculated and predicted on 29 December 2026, with a range for each part, before the values in the file were read. Only the Bbio and DH were known.

| Figure | Predicted, ours against the file | Came out | |
| --- | --- | --- | --- |
| Cep with the closest rules | 0.5 % lower, between 5 % lower and 5 % higher | 0.4 % higher | Met |
| Cep as published | 4 % lower, between 9 % lower and 1 % higher | 3.4 % lower | Met |
| The closest rules come nearer to the file | Yes | Yes | Met |
| Heating, electricity, each zone, closest | Within 8 % | Equal in both | Met |
| Cooling, electricity | Within 12 % | 2 and 3 % lower | Met |
| Hot water, electricity | Within 6 % | 2 % higher and 1 % lower | Met |
| Needs for heat and for cold | Within 5 and 6 % | Within 1 % | Met |

- **Light and the movement of people are divided differently.** The light is about a third higher here and the movement of people lower, and together they agree within 1 %. The text counts the light of the car park as lighting, and the file as movement of people ([AMB-092](interpretations/flats.md)). Without the car park our light is that of the file in both zones. We knew this from other studies and should have written it in the prediction.
- **The electricity of the fans was too high here**, 0.39 and 1.09 kWh/m² against 0.3 and 0.8 in the file. We had not predicted that either. The cause was [the hours of the fans](#hours-of-the-fans), found in another study. With that correction it is 0.28 and 0.76. Cep is then 0.2 % below the file with the closest rules and 4.0 % below as published. The table keeps what came out first.
- **It is one building.** The file has one decimal, which is about 1 % of the electricity for cooling. The ranges were wide, because a small change in the loss of the electric tanks moves the Cep by almost 3 %.

### Three new projects, predicted first

On 28 December 2026 eight buildings of three projects (`rset-ag`, `rset-ah` and `rset-ai`) were calculated for the first time. They hold rows of houses and flats. For each figure a range was written down before the results in the files were read. All 20 figures came out within their range. The ranges for DH were wide.

| Figure, with the closest rules of version 0.12.0 | Within 1 % | Within 2 % | Furthest |
| --- | ---: | ---: | ---: |
| Bbio (8) | 8 | 8 | 0.8 % |
| DH (8) | 5 | 7 | 6 % |
| Cep (4) | 4 | 4 | 0.7 % |

- **The Cep is one case.** Its four buildings are houses of one design, and as published they are closer still, within 0.3 %. Their hot water was 2 to 3 % too high then. We found two causes afterwards, a second test of the thermostat that the text does not ask for (AMB-312) and the code of the bath in the file (AMB-313). It is now within 1 %.
- **As published** Bbio is within 3 % and DH up to 30 % off.
- **What does not open:** Cep of a block of flats with hot-water pipes outside the heated volume (its DH opens since version 0.13.0 with AMB-266, and is 0.5 % high with the closest rules), Cep of two flats that share a machine between their groups, and Cep of two buildings with air heating beside radiant panels.
- **What it corrected.** One roof has a slope of exactly 10°. The rule for the wind on a roof counted it as sloped, and the file fits a flat one. Since version 0.13.0 the rule begins above 10°.

### The insulation class of a substation

A study file gives the insulation class of a substation as a number, and its format does not say what the number means. Until version 0.25.0 we took it as the class. We now take it as the column of Tableau 247, which prints class 4 first ([AMB-252](interpretations/shared-boilers.md#heat-networks)). All files that we have hold a 1. On 1 January 2027 the Cep of ten buildings was calculated with both, after a prediction that it would fall by 0.1 to 0.5 kWh/m².

| Study | Closest rules, before | After | As published, before | After |
| --- | ---: | ---: | ---: | ---: |
| `rset-s` | +0.3 % | +0.2 % | −1.2 % | −1.3 % |
| `rset-x`, four buildings | +0.2 to +0.4 % | −0.1 to +0.1 % | +2.2 to +5.0 % | +1.9 to +4.7 % |
| `rset-ak`, two buildings | +0.8, +0.7 % | +0.5, +0.2 % | −4.3, +4.4 % | −4.6, +3.9 % |
| `rset-f` | 0.0 % | −0.3 % | −2.0 % | −2.2 % |
| `rset-g`, two offices | −8.5, −8.8 % | −9.1, −9.3 % | −7.2, −7.4 % | −7.7, −8.0 % |

- **What decides is `rset-f`, not its Cep.** Hour by hour, the substation for its hot water loses what class 4 loses. Its Cep was right by chance: other parts that are too high and too low made up for each other.
- **`rset-g` was too low already,** because of [its exchanger](#frost-in-the-exchanger-of-rset-g), so smaller losses move it further away.
- **`rset-g` moved once more before the release.** These figures were measured before the last changes of version 0.25.0 came in. With all of them its two offices are 9.9 and 10.2 % too low with the closest rules, and 7.7 and 7.9 % as published. Version 0.25.0 itself refused the heating of these files, and 0.26.0 reads it again.

### Fifteen buildings, Cep calculated first

Version 0.14.0 opens the Cep of many studies that were refused before. For fifteen buildings of ten studies the Cep was calculated and written down on 28 December 2026, before the one in the file was read. Nothing in the rules was fitted to them before that.

| Study | Heating and hot water | With the closest rules | As published |
| --- | --- | ---: | ---: |
| `rset-ae` | Heat pumps with a gas boiler, one tank | +1.2 % | +19.2 % |
| `rset-af`, two buildings | One outdoor unit for rooms and hot water | +1.9, +2.5 % | +1.0, +5.4 % |
| `rset-ag` | Hot-water pipes outside the heated volume | −1.4 % | +1.1 % |
| `rset-ah` | Air conditioning | −0.3 % | −0.9 % |
| `rset-ai`, two buildings | Air-to-air heating | 0.0, +0.2 % | −2.8, +1.2 % |
| `rset-c`, two buildings | A heat pump, radiators and electric heaters | +0.4, +0.6 % | −4.3, −4.2 % |
| `rset-o` | Electric heaters and heat pump water heaters, two groups of flats | +0.2 % | +3.9 % |
| `rset-x`, two buildings | A heat network | +0.5, +0.3 % | +2.5, +5.4 % |
| `rset-y`, two buildings | Heat pumps and a gas boiler, each with a tank | +5.4, +5.9 % | +12.7, +14.5 % |
| `rset-z` | Electric heaters and heat pump water heaters on the air of other rooms | +0.9 % | +2.7 % |

- **With the closest rules** nine are within 1 %, 12 within 2 % and 13 within 3 %. As published they are two, four and seven.
- **The closest rules come nearer to the file in 13 of the 15.** In `rset-ag` and one building of `rset-af` the published method was nearer.
- **The figures of today differ a little.** Three causes in the hot water were corrected afterwards ([AMB-311, 312 and 313](interpretations/hot-water.md)). They follow from the text, but we looked for them because of these differences. [The counts](official-results.md#cep) are those after the correction.
- **`rset-y` is now within 0.3 %**, with [a rule found on it](#hot-water-of-boilers-and-of-two-tanks).
- **`rset-ah` changed again in version 0.15.0**, with the [rule for the standby of air conditioning](#standby-of-air-conditioning).
- **What went wrong.** In `rset-p`, two buildings on wood boilers, Cep came out 75 and 82 % too high with the closest rules of then. They are not in the table. [What we know of them](#wood-boilers-with-a-default-loss) stands apart.

### Wood boilers with a default loss

One study, `rset-p`, has wood boilers whose loss at rest is a default. The default of the text makes Cep far too high. The calculation closest to official results takes that of the 2012 method instead ([AMB-339](interpretations/shared-boilers.md)). We found this rule on `rset-p` itself. A building of offices with a wood boiler, compared since, had no part in that, and its loss at rest fits in every hour.

Those offices also showed that a wood boiler at work follows the method of 2012, with a higher heating value of 1.3 times the lower in place of 1.08 ([AMB-651](interpretations/shared-boilers.md)). There `rset-p` is the test, as it had no part in finding it. We had written down that its wood would fall, by less than it did.

| Ours against the file | Building 1 | Building 2 |
| --- | ---: | ---: |
| Cep by the text | +73 % | +80 % |
| Cep, closest, without `wood-boiler-work` | +0.5 % | +0.5 % |
| Cep with the closest rules | 0.0 % | 0.0 % |
| Cep,nr with the closest rules | +0.1 % | −0.5 % |
| Wood for heating, closest | 0.0 % | −0.5 % |
| Wood for hot water, closest | 0.0 % | +0.4 % |

`rset-p` is not in [the counts of Cep](official-results.md#cep), neither by the text nor with the rules, because two of the rules were found on it.

**The first agreement was partly chance.** When we found the rule for the loss, Cep was 0.0 and +0.4 % off, and Cep,nr +7 and +11 %. The electricity was 0.4 to 0.5 kWh/m² too high, and too little wood for hot water made up for it. We then found a cause for the electricity in [the fans](#hours-of-the-fans) and in [the boilers](#electricity-of-boilers). With both corrected Cep,nr agrees, and Cep was 1.2 % too low. What was left was the hot water, about 6 % low in summer. [The rule for a boiler at rest](#hot-water-of-boilers-and-of-two-tanks) explains it.

### Boilers of offices

Offices and teaching may have gas or wood boilers since version 0.25.0 ([AMB-650](interpretations/offices.md)). We compared one building of offices with a gas boiler and one with a wood boiler, each for the rooms and the hot water. With the rules of homes for boilers every hour fits in both. So these rules hold for offices and teaching too. Tanks, several boilers and teaching were not compared. A gas boiler whose efficiency or loss is a default gets that of the text here. What we compared fits that of the method of 2012, which is lower.

### Hot water of boilers and of two tanks

Two causes were found in the hot water of `rset-y` and `rset-p`.

- **Two tanks in a row** ([AMB-380](interpretations/shared-heat-pumps.md)). In `rset-y` the heat pumps and the gas boiler have a tank each. Hot water leaves in steps, and the text limits a step to a quarter of the smaller tank. The results fit a quarter of the second tank. Only two studies have two tanks. In the other, `rset-u`, the rule changes nothing.
- **A boiler at rest** ([AMB-381](interpretations/boilers.md)). Outside the heating season the boiler works at full load for part of the hour. What it loses in the rest counts as fuel as it is. The rule held for gas boilers in each home and now also for wood boilers and for boilers behind heat pumps. We wrote down beforehand that `rset-k`, which had no part in finding it, would use about 6 kWh more gas in each home, in summer only. It is 6.4.

| Cep against the file, closest | Before | With both rules |
| --- | ---: | ---: |
| `rset-y`, two buildings | +4.78, +5.19 % | +0.06, +0.21 % |
| `rset-p`, two buildings on wood | −1.19, −1.17 % | +0.31, +0.64 % |
| `rset-k`, two buildings | −0.25, −0.22 % | −0.06, −0.03 % |
| `rset-u` | −0.95 % | −0.91 % |
| `rset-aa`, two buildings | −0.93, −0.64 % | −0.92, −0.64 % |
| `rset-ae` | +1.12 % | +1.12 % |

No other of the 71 buildings changes, and none as published. `rset-y` and `rset-p` had a part in finding the rules, so they do not test them.

### Hours of the fans

Some files give 28 hours a week at the high power of a ventilation unit. Those hours are of hybrid ventilation, and these units are not hybrid. Since version 0.16.0 the control of the outlets decides, with a timer 7 hours ([AMB-198](interpretations/ventilation.md)). We found this in `rset-p`. `rset-ag` had no part in it. For [the block of flats with cooled floors](#a-block-of-flats-in-two-zones-dh-and-cep-predicted) the new values, 0.27 and 0.77, were written down before they were calculated.

| Electricity of the fans, kWh/m² | With 28 hours | With 7 hours | In the file |
| --- | ---: | ---: | ---: |
| `rset-p`, two buildings | 0.68, 0.84 | 0.51, 0.55 | 0.5, 0.5 |
| `rset-ag`, one building | 0.90 | 0.79 | 0.8 |
| The block with cooled floors, two zones | 0.39, 1.09 | 0.28, 0.76 | 0.3, 0.8 |

Cep of that building of `rset-ag` went from 0.3 % above its file to 0.1 % below. Bbio and DH do not change. In the other files with these hours, the rest of `rset-ag` and `rset-x`, the fans have one power, so nothing changes.

### Electricity of boilers

The rule `boiler-electricity` ([AMB-353](interpretations/boilers.md)) came with version 0.16.0. The electricity of a boiler follows one line from rest to full load. We found it in `rset-p`. `rset-k` had no part in it. Its electricity for heating goes from 0.28 and 0.30 to 0.23 and 0.23 kWh/m², and the file has 0.2 in both buildings. For the four studies with a gas boiler behind heat pumps we wrote down beforehand that Cep would change by less than 0.1 %, down in three and up in `rset-y`. It did, but no such file shows the electricity of the boiler by itself, so they do not test the rule.

| Cep against the file, closest | Before | With the rule |
| --- | ---: | ---: |
| `rset-k`, two buildings | −0.04, 0.00 % | −0.25, −0.22 % |
| `rset-aa`, two buildings | −0.91, −0.61 % | −0.93, −0.64 % |
| `rset-ae` | +1.14 % | +1.12 % |
| `rset-u` | −0.93 % | −0.95 % |
| `rset-y`, two buildings | +4.77, +5.18 % | +4.78, +5.19 % |

Most of them move away from the file, `rset-k` the most, by 0.2 %. The rule stays, because the electricity itself agrees better.

### The heat and the efficiency of gas boilers

The rules `boiler-heat` and `boiler-efficiency` ([AMB-638 and AMB-639](interpretations/boilers.md)) came with version 0.25.0. When a boiler in the home makes hot water, more of what it loses warms the rooms, and its efficiency follows the water and the load a little differently. Together they fit every hour that we compared, in two buildings. DH now takes the rule for hot water at full load too.

`rset-r` had a part in finding the rules for the Cep. The DH of no study had, and neither had `rset-k` and `rset-j`. We wrote down beforehand that DH would rise in `rset-r` and `rset-k`, and what both rules would do to the Cep. `rset-j` was kept until the rules were fixed.

| Against the file, closest | Cep before | Cep with the rules | DH before | DH with the rules |
| --- | ---: | ---: | ---: | ---: |
| `rset-k`, two buildings | −0.07, −0.16 % | +0.01, −0.03 % | −1.8, −2.0 % | 0.0, 0.0 % |
| `rset-r` | +0.29 % | −0.06 % | −2.6 % | −0.3 % |
| `rset-j` | +0.42 % | −0.05 % | +7.6 % | +4.1 % |
| `rset-ae` | +0.64 % | +0.40 % | 0.0 % | 0.0 % |
| `rset-aa`, two buildings | −0.75, −0.37 % | −0.88, −0.49 % | no change | no change |
| `rset-u` | −0.71 % | −0.75 % | no change | no change |
| `rset-y`, two buildings | +0.20, +0.41 % | +0.22, +0.42 % | no change | no change |

- **Boilers in the homes** are the first four. The mean size of the difference of their Cep goes from 0.23 to 0.04 %. Their gas for heating was 0.3 kWh/m² too high in `rset-k` and `rset-r`, and is now right to the rounding of the file.
- **One boiler for the building**, outside the heated rooms, is in the other six. Only the efficiency counts there. `rset-ae` comes closer, and the others move away by at most 0.13 %. Something else is in them.
- **Where we were wrong.** We expected the efficiency to lower the Cep of `rset-k` and `rset-r`. It raises it by 0.1 %. We also expected a larger rise of the DH of `rset-r`: it is 2.3 %, and we had written 3 to 10 %.
- **`rset-j`** has a small DH that falls with more heat from the boilers. A tiny change [moves it between two values](#homes-with-different-equipment-in-one-group-predicted-first), so it says little.

### The trips of lifts

The rule `lift-trips` ([AMB-641](interpretations/flats.md)) came with version 0.25.0. A mean trip of a lift then gets shorter when it serves more floors, and people in flats make 1,582.4 trips a year whatever the date of the permit. It fits every hour that we compared, in one building. What we expected of the studies was written down before they ran with it, and `rset-ak` and `rset-x` were kept for the end.

| 24 results of flats with a lift, closest, against their files | Before | With the rule |
| --- | ---: | ---: |
| Electricity of lifts and car parks, mean difference | +0.11 kWh/m² | +0.05 kWh/m² |
| The same after the rounding of the file | 9 of 24 | 17 of 24 |
| Cep, mean difference | +0.21 % | +0.02 % |
| Cep, mean size of the difference | 0.53 % | 0.44 % |

- **Every one of these Cep falls**, by 0.01 to 0.52 %. 18 come closer to their file. Six move away, because their Cep was already too low, or nearly right.
- **What stays.** In `rset-x` this electricity is about 0.5 kWh/m² too high in a building where the rule changes nothing too, so it is probably not the trips. In `rset-ae` it was 0.4 kWh/m² too low and is now 0.5 too low. `rset-ad`, `rset-z` and `rset-l` stay 0.08 to 0.15 kWh/m² too high.
- **Where we were wrong.** The lifts of `rset-l` and `rset-j` fell by less than we expected, and the Cep of `rset-ae` by more.
- **Offices and teaching** have two studies with a lift. Both lifts serve two floors above the lowest stop, where the rule changes nothing. So nothing confirms it there.

### Standby of air conditioning

The rule `cooling-standby` ([AMB-318](interpretations/air-to-air.md)) came with version 0.15.0. A reversible machine then takes in cooling the power at rest of its cooling mode. These are the studies with such machines that the library can calculate, with the closest rules, against their files:

| Study | Electricity for cooling, without the rule | With it | Cep, without | With it |
| --- | ---: | ---: | ---: | ---: |
| `rset-ab` | −13 % | +0.4 % | −3.2 % | +0.1 % |
| `rset-ah`, two groups on shared machines | −7 % | +1.6 % | −0.2 % | +0.4 % |
| `rset-af`, the building with cooling | +20 % | −1 % | +1.8 % | +1.4 % |

- **The files print the electricity with one decimal**, so 2 % is within the rounding in `rset-ah`, and 6 % in `rset-af`. With the rule all three round to the figure in the file, and without it none does.
- **The first two had a part in finding the rule**, so they do not test it. In `rset-ah` one group stayed 3 % too low, and the other was 2 % too high. Since 0.25.0 the standby of shared machines is divided by the floor that they cool in each group ([AMB-271](interpretations/air-to-air.md)), as the text says. The groups are now 1 and 2 % too low, and both round to the figure in the file.
- **`rset-af` had no part in it.** What we expected was written down before the cooling in the file was read. It is a weak test: we knew from an earlier comparison that our figure was too high, so only the size was predicted.
- **As published nothing changes.**

### Three more studies, predicted first

Version 0.15.0 opens three studies that were refused before, in whole or in part. Each came in as a blind test: a prediction was written down on 29 December 2026, before the results named here were read. Nothing in the calculation was changed because of them.

| Study | Figure | With the closest rules | As published |
| --- | --- | ---: | ---: |
| `rset-ak`, two buildings on one heat network substation | Bbio, DH and Cep | all within 1 % | Bbio −13 and −2 %, DH +4 and +11 %, Cep −4 and +4 % |
| `rset-aj`, homes with [radiators that heat with computers](choices-equipment.md) (AMB-332 to AMB-335) | Cep | −2.1 % | −20 % |
| `rset-e`, flats in two zones on a substation without a tank (AMB-337) | DH | +3 and +4 % | +20 and +5 % |

- **`rset-ak` is new.** Nothing of its results was known, so its six figures are the cleanest test here.
- **`rset-aj`: only the Cep was unknown.** We expected it within 3 %, with even odds. The heat that the heaters give agrees within 0.3 %. The electricity for it is 4 % too low, so what is left lies in how these radiators turn electricity into heat, or in how they share the demand with the ordinary heaters (AMB-333). The published calculation has too little heating in this building, as in others without [air between storeys](#air-between-storeys).
- **`rset-e` has no Cep to compare.** Its results count no hot water, although the file describes the taps (AMB-338). We had predicted a Cep with hot water and found this afterwards, so that prediction failed. The heating is 3 % lower here in one zone and 1 % higher in the other.
- **Its DH misses for the same reason.** Hot-water pipes warm the rooms, and a file that counts no hot water has no such heat. Without the pipes in the heated rooms, our DH is 0.1 and 0.8 % above the file instead of 3 and 4 %, and the heating of the building 0.2 % below it instead of 3 %. We looked at this after we had seen the difference, so it is an explanation and not a test. One detail does not fit: the heating of the small zone falls from 1 % above the file to 1 % below, where we expected it to rise. The calculation keeps the pipes, and both values stay in the [count](official-results.md#dh).

### A glazed hall between two zones, predicted first

`rset-r` is a building of 26 flats in two zones, with a glazed hall that touches both and one record for the gas boilers of all homes. Its Bbio was compared before and is 0.2 % below the file with the closest rules. DH and Cep were predicted on 29 December 2026, before those in its file were read. No rule was found on it.

| Figure | With the closest rules | As published | Predicted for the closest rules | |
| --- | ---: | ---: | --- | --- |
| Cep | −0.3 % | +4.6 % | within 1 %, with even odds | Met |
| DH, first zone | −2.3 % | +10.8 % | within 5 % | Met |
| DH, second zone | −4.0 % | +1.6 % | within 5 %, with less than even odds | Met |

- **Each use of energy** agrees with the file within its rounding of 0.1 kWh/m², and the Cep of each zone within 0.4 %.
- **The table has what came out first.** With the rules of version 0.17.0 Cep is 0.1 % below the file.
- **The hall counts.** Had it been calculated as the outdoors, Bbio would be 3 % and Cep 1.6 % above the file.
- **As published the DH of the second zone hangs on small things.** A study for DH alone represents the heating by another. The rooms are then a little warmer in winter, windows open differently in June, and DH is 5.6 % above the file in place of 1.6 %. With the closest rules the two studies agree within 0.1 %.
- **What is left:** both DH are low with the closest rules, and we do not know why. Since version 0.20.0 ([AMB-047](interpretations/heat-balance.md#heat-storage)) they are 2.5 and 3.0 % below the file, and 11.7 and 6.5 % above as published.

### Homes with different equipment in one group, predicted first

`rset-j` is a building of 19 flats in one group, with solar panels. Fourteen flats have a gas boiler, of two sorts, and five have electric heaters and an electric tank ([AMB-372](interpretations/boilers.md)). Its Bbio was compared before. DH and Cep were predicted on 29 December 2026, before those in its file were read. No rule was found on it.

| Figure | With the closest rules | As published | Predicted for the closest rules | |
| --- | ---: | ---: | --- | --- |
| Cep | −0.2 % | −1.1 % | within 1 %, with less than even odds | Met |
| DH | +8 %, 6 °C·h | +41 % | within 5 %, 45 %; within 10 %, 70 % | Only the wider one |
| Made by the solar panels | +3 % | +4 % | within 2 %, 65 % | Missed |
| Electricity for hot water | −3 % | – | within 2 %, 60 % | Missed |

- **The table has what came out first.** With the rules of version 0.17.0 Cep is 0.1 % below the file.
- **By use of energy.** Gas for heating is 2 % above the file and gas for hot water 0.4 % below it. The electricity for hot water is about 3 % below it, where the rounding of the file is 0.8 %. The others agree within the rounding of 0.1 kWh/m².
- **The 8 % is within what rounding can do here.** When the U-values change by one part in 100 million, DH with the closest rules falls in one of two heaps: 0.4 % below to 9 % above the file, or 15 to 25 % above it. One day in August decides which, and the file looks like the low one ([One study with two answers](small-changes.md#one-study-with-two-answers)).
- **What is left.** We do not know why the panels make more here, nor why the electricity for hot water is lower.

### Heat pumps on extracted air in seven groups, DH predicted first

A housing file of `rset-aa` has 12 homes in two zones, with one zone in six groups. Each home has a [heat pump on extracted air](extract-heat-pump.md) with a tank. Its DH was predicted on 30 December 2026, before that in the file was read. No rule was found on it. The table has ours against the file.

| Group | With the closest rules | As published | Predicted for the closest rules | |
| --- | ---: | ---: | --- | --- |
| 1 | +3.2 % | +14.7 % | within 5 %, 60 % | Met |
| 2 | +2.6 % | +1.2 % | within 5 %, 60 % | Met |
| 3 | +2.5 % | +18.4 % | within 5 %, 60 % | Met |
| 4 | +1.3 % | +21.6 % | within 5 %, 60 % | Met |
| 5 | +1.3 % | +2.0 % | within 5 %, 60 % | Met |
| 6 | −3.4 % | −3.7 % | within 5 %, 60 % | Met |
| 7, the second zone | −0.3 % | +16.0 % | within 5 %, 60 % | Met |
| Median of the seven | 2.5 % | 14.7 % | at most 3 %, 55 % | Met |

- **Two things changed after this comparison**, and neither was made for this file. The closest rules now let air pass between storeys ([AMB-366](interpretations/openings.md)). DH now comes from the study for DH and Cep, with the real machines and tanks instead of simple equipment. The predictions stay as they were written. In version 0.19.0:

| Group | 1 | 2 | 3 | 4 | 5 | 6 | 7 | Median |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| With the closest rules | +0.8 % | +2.0 % | −0.3 % | +0.9 % | +1.7 % | −4.1 % | −1.8 % | 1.7 % |
| As published | +14.2 % | +0.7 % | +15.9 % | +19.7 % | +1.3 % | −5.3 % | +13.8 % | 13.8 % |

- **Groups 6 and 7 store heat over two weeks.** Since version 0.20.0 the mean behind that storage has 24 temperatures instead of 25 ([AMB-047](interpretations/heat-balance.md#heat-storage)). With the closest rules they are now 1.5 % below the file and 0.1 % above. The second group is the furthest, at +2.5 %.

- **The tanks lose by floor area** since then too ([AMB-367](interpretations/water-heaters.md)). That moves the heat of a tank by at most 1.4 % here, because the homes that share a generation are nearly of one size. Cep and its uses stay as in the table below.
- **DH says little of the heat pump.** It only depends on what the tank loses indoors.
- **Cep was compared later, and not blind.** The total in the file was seen when its DH was read. The uses of energy were predicted on 30 December 2026, before they were read:

| Use | With the closest rules | As published | Predicted for the closest rules | |
| --- | ---: | ---: | --- | --- |
| Cep, not blind | +7 % | +11 % | within 5 %, 50 % | Outside |
| Heating | +9 % | +8 % | within 5 %, 40 %; within 10 %, 60 % | Within 10 % |
| Hot water | −1 % | −1 % | within 3 %, 40 % | Met |
| Light, with the car parks | +25 % | +64 % | within 2 %, 70 % | **Missed** |
| Ventilation | −2 % | −2 % | within 3 %, 75 % | Met |

- **Light: a closed car park.** The light of the homes agrees within 6 %, and the file rounds it to 5 %. One of the four car parks is for offices, and its light stays on while it is closed. It then burns at full power (Eq. 2353), which is about a fifth of our light. The light in the file fits car parks that go dark then. Since version 0.27.0 it does here too: the cause was how we read a code of the file ([AMB-091](interpretations/flats.md)). The light of the car parks is now that of the file, and the Cep is 5 % too high instead of 7. The table above is as it was then.
- **Heating: after the need.** What the rooms need agrees within 0.5 % for the building, with groups from 11 % below to 5 % above the file. For the same need the machines use 6 to 14 % more electricity here. The hot water of the same machines agrees within 2 % in six of the seven groups and is 4 % low in the other, so it is not in what both services share. A likely cause is a doubt that was recorded before: we lower the COP at part load by a tenth, also when it is certified ([AMB-376](interpretations/heat-pumps.md#a-heat-pump-on-extracted-air)). Without that, heating is within 0.5 % of the file. This was tried after the result was read, so it proves nothing by itself, and the calculation was not changed. It is the first comparison of this chapter of the method, with one study.
- **Automatic shutters without settings** are in this file too, with 20,000 lux, 26 and 25 °C assumed.

### Extraction and a balanced unit in one group, DH and Cep predicted first

`rset-f` is a building of flats in one group. The flats have humidity-controlled extraction, and a common room has a balanced ventilation unit with a heat exchanger ([AMB-434](interpretations/ventilation.md#balanced-ventilation-in-a-study-file)). Its Bbio was compared before. Its DH was predicted on 30 December 2026, before that in the file was read. No rule was found on it. Its Cep [followed a day later](#heat-pumps-before-a-substation-cep-predicted-first).

| DH | Against the file | Predicted | |
| --- | ---: | --- | --- |
| With the closest rules | −2.1 % | within 5 %, 70 %; within 10 %, 90 % | Met |
| As published | +10.7 % | higher than the file, 85 % | Met |
| Which is nearer | the closest rules | the closest rules, 85 % | Met |

**Since then the closest rules let air pass between storeys in DH too** ([AMB-366](interpretations/openings.md)). DH was then 2.2 % below the file, and 10.7 % above as published. This building stores heat over two weeks, and since version 0.20.0 ([AMB-047](interpretations/heat-balance.md#heat-storage)) DH is 0.6 % below with the closest rules. With its real heating and hot water, which the counts now use, it is 0.4 % below, and 12 % above as published.

**This does not prove how the balanced unit is read.** The unit changes the DH of this building by about 1 % only, and its heat exchanger by 2 %. The result says that the building as a whole is read well enough. A study with such a unit in each home is still needed ([AMB-432](interpretations/ventilation.md#balanced-ventilation-in-a-study-file)).

<a id="heat-pumps-before-a-substation-cep-predicted-first"></a>**Its Cep, predicted on 31 December 2026.** A substation of a heat network heats the rooms. Two heat pumps on the extracted air make the hot water, with a second substation behind them, through a tank of heating water that has an exchanger beside it ([AMB-497 to AMB-499](interpretations/shared-boilers.md#heat-networks)). It is the only study with such a plant. The building has two files, `rset-f` and `rset-al`, with the same results, and they are one check. The Cep, each use and every doubt with an effect of about 1 % or more were written down with their sizes before a figure was read. The hash of the prediction starts with `e409a520`.

| | Against the file | Predicted | |
| --- | ---: | --- | --- |
| Cep, with the closest rules | +1.5 % | within 5 %, 45 %; within 10 %, 75 % | Met |
| Cep, as published | −1.6 % | | |
| Cep,nr, with the closest rules | +2.7 % | its range | Met |
| Heating, heat from the network | +0.4 % | its range | Met |
| Hot water, heat pumps and network together | +9 % | its range | Met |
| – its electricity | about +12 % | | |
| – its heat from the network | about −26 % | | |
| Light and pumps | the same after rounding | their ranges | Met |
| Fans | about −2 % | its range | Met |
| Cooling | about +11 %, a very small use | | |
| Heating, electricity of the coil in the balanced unit | less than half | its range | Missed |
| Lift | about +11 % | its range | Missed |

- **The close total is partly a balance.** The electricity for hot water is about 12 % too high and the lift about 11 %. The coil of the balanced unit is less than half of what the file has, and the heat from the network for hot water is about a quarter too low. These errors go against each other. As published, more light and less heating also partly cancel out.
- **The hot water, hour by hour.** The table shows the prediction. We then compared this tank hour by hour, and two things were different. The heat for the loop does not start the heat pumps in the same hour. The text allows that, so the library now reads it so in both calculations ([AMB-499](interpretations/shared-boilers.md#heat-networks)). And what the tank owes counts in another way than in the text, which is one rule closest to official results (AMB-645). With both it fits nearly every hour, in one building. The heat pumps start or rest as they should in all but 14 hours of the year. Over two weeks their heat, their electricity and the heat owed are within about 0.5 %. What does not fit: the heat from the substation is 1 % too high in a week of January, and a quarter too high in a week of July, when it is almost nothing. The Cep closest to official results, +1.5 % in the table, is now within 0.5 % of the file, and as published it is about 2 % below it.
- **The tank is kept at 60 °C** in the file, as Tableau 288 has it. At 55 °C our calculation stopped, because the tank then owed heat for more than 12 hours on end (p. 1140).
- **The coil fits only if the exchanger stops for frost**, as Eq. 509 says (p. 379), with the 5 °C of Tableau 62. The hours of the coil by load then agree within 2 hours in each class. The result in the file comes from the version of 2024 of the official program. Studies written by later versions do not show that stop: the Cep of `rset-am`, for example, is close now and would rise by 8 % with it. Closest to official results we follow the later versions: no exchanger stops there. By the text it stops, since version 0.25.0 ([AMB-168](interpretations/ventilation.md#air-that-is-only-blown-in)). The Cep by the text is then within 0.1 % of the file, where it was 2 % below it. The total in the file is therefore higher than it would be with the later behaviour, and ours would be further above it.
- **The lift** was compared alone in ten buildings without a car park. In six it is the same after rounding, in three it is 3 to 7 % too high, and here it is 11 %. The power at rest is most of it elsewhere. Here many small flats share one lift, so its motion counts for more. In the eight buildings that we could take apart, about a fifth less motion would fit all of them. Since version 0.25.0 a [rule for the trips](#the-trips-of-lifts) does most of that closest to official results, and the lift here is then 3 % too high.

### Offices, Bbio predicted first

The first offices were calculated on 29 December 2026: five files of four projects, each one zone with one group. Every figure and its range was written down before a result in the files was read. The rules had been checked against an [invented office](parts.md#offices-alone) of the specification only. The table has ours against the file, as predicted.

| Study | Bbio, closest | Heating | Cooling | Lighting | Bbio, as published | |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `rset-aa` | 0 % | −2 % | 0 % | +2 % | +2 % | Met |
| `rset-an` | +0.6 % | −1 % | +5 % | 0 % | +3 % | Met |
| `rset-n` | +6 % | −2 % | +18 % | +21 % | +7 % | Missed: Bbio and lighting are outside their ranges |
| `rset-g`, two files | +4 % | −19 % | +83 % | +18 % | +9 % | Missed: the three needs are outside their ranges |

- **`rset-g` has a good Bbio by chance.** Too little heating stands against too much cooling and light.
- **The airflow is that of the text.** `rset-aa` and `rset-g` hold smaller flows for Bbio than Annexe III gives. We had predicted both cases and expected the flows of the file, with 60 %. That was wrong: `rset-aa` fits the text only (AMB-361). The ventilation loss in both files is that of the text too.
- **The closest rules come nearer to the file in all five**, although they were found in homes.
- **The two files of `rset-g` have the same results**, as predicted. They differ in the heights of their horizons, so they count as one.

**The misses had no cause that we could name.** We looked for one on the same day, after reading the results. Each candidate was written down first, with the files it should change and in which direction.

- **What agrees.** The heat lost through walls, windows and thermal bridges agrees within 1.3 % in `rset-g`, and the conventional airflow in all four studies. So does the number of occupied hours with 300 lux of daylight: exactly in `rset-aa` and `rset-n`, within 0.5 % in the other two.
- **The light differs in rooms without daylight.** Daylight is right, and so is the light of `rset-an`, where it reaches every room. The other studies have rooms that it does not reach, and their files hold less light than Annexe III gives. It lets the lamps of such a room burn in full (C2 = 1, p. 495). Leaving out the light of those rooms brings `rset-g` within 2 %, but `rset-n` then has 20 % too little. The other lamps and controls in the files, and 50 lux in meeting rooms, do not explain both studies either.
- **In `rset-g` less heat from the sun seemed to enter.** With about a third less, heating followed the file month by month. No class of inertia does that. On 30 December 2026 we found most of the cause in our import: [the trees](#the-trees-of-rset-g).
- **No rule was added.** The text is clear on the light, and no single reading fits the two studies with too much of it. It remains a known difference, and more offices are needed to find out.

#### The trees of `rset-g`

Trees stand before all windows of `rset-g`. Its files give them leaves all year. Our importer left such trees out and said so in its report only. It now [reads them](interpretations/windows.md#obstacles-and-overhangs) (AMB-414). We found this after we had seen the results of the study, so the figures below are no prediction, and the tables of the predictions keep their misses.

| `rset-g`, against its file | Without the trees | With them |
| --- | ---: | ---: |
| Bbio, closest | +4 % | +6 % |
| Heating need, closest | −19 % | −7 % |
| Cooling need, closest | +83 % | +21 % |
| Light, closest | +18 % | +18 % |
| Bbio, as published | +9 % | +11 % |
| DH, as published | almost none | almost none |
| Need for heat in the Cep | −25 % | −9 % |
| Heat of the network | −32 % | −18 % |
| Cep | −17 % | −8 % |
| Cep,nr | +8 % | +9 % |

The needs come much closer. The Bbio itself moves away, because its errors no longer hide each other: the light is still too high. No other study that we have has such trees.

On 2 January 2027 someone who did not know this difference read the pages about trees again and worked out an hour of January and one of July by hand. That reading, the engine of the fast calculation and the library agree: a tree stops the direct sun while it has leaves, and never the diffuse light. So the trees, as the text has them, do not explain the cooling that is still 19 % too high.

#### A fifth office, and light where daylight hardly reaches

`rset-ao` holds new offices with laboratories, in one zone with one group. Its Bbio was predicted on 30 December 2026, with a range for each need, before its results were read. The library had not been changed for it. The table has ours against the file.

| Figure | Closest | As published | Prediction for the file |
| --- | ---: | ---: | --- |
| Bbio | +10 % | +13 % | Met |
| Heating | −5 % | −5 % | Met |
| Cooling | +8 % | +28 % | Met |
| Light | +22 % | +26 % | Met, because its range was wide. None of our explanations gave the figure |

Our own light is a miss, for the third time. Only 0.9 % of this floor has no daylight at all, but 40 % is a hall with a daylight share of 8 %. Annexe III lets the lamps burn in full up to a share of 20 % (p. 495). So the difference is not limited to rooms with a share of 0, as `rset-n` and `rset-g` had let us think.

We then looked at the light month by month in all five studies, with the rooms of each file. No calculation was changed.

- **The import is not the cause.** Rooms, shares and kinds stand in the files as we use them. Where daylight reaches every room, in `rset-an`, the light agrees in every month.
- **The excess hardly changes with the season** in `rset-n` and `rset-g`: about as much in July as in January for each hour with people. In `rset-ao` it is there in every month too, with more in July, where our settings of the automatic blinds are assumed. So most of it lies in lamps that daylight does not touch, and not in the daylight that we calculate.
- **It goes with the hardly lit rooms** (a share of 20 % or less). The halls among them seem to have almost no light in the files, and the toilets of `rset-n` half of ours.
- **One formula comes close to all five, but we found no text for it.** In a hardly lit room it counts the light as if 100 lux were there already: no lamps in a hall that needs 100 lux, and half in toilets that need 200. The light is then within 2 % of the file in four studies and 4 % too low in `rset-g`. In the Cep of `rset-n` and `rset-g` the same formula takes away about twice too much.
- **The texts say otherwise.** Annexe III (pp. 486 to 497) and the method of 2012 let the lamps burn in full in a room without daylight. The report of expert group GE7 says nothing about it. We found no step that we skip.

So no rule was added then. That formula was found after the results were read, and [a building for higher education](#a-building-for-higher-education-bbio-predicted-first) speaks against it. It is given up: the next section has a better one.

#### Daylight that is divided twice

A sentence on p. 484 divides the daylight by the floor that it reaches a second time, although each of its parts was divided already. The units do not close, so the calculation by the text keeps one division ([AMB-510](interpretations/offices.md#bbio-of-offices)). On 30 December 2026 we tried what the second division does. We wrote down first which way each study should move, but we knew the results of all of them. This shows how well a rule describes them and is no test of it.

The rule divides the illuminance once more by the share of the floor that daylight reaches, and multiplies it by the share of the room itself. The steps for rooms with little daylight follow as published. The table has the Bbio with the closest rules against the file, without this rule and with it.

| Study | Floor with daylight | Light | Heating | Cooling | Bbio |
| --- | ---: | ---: | ---: | ---: | ---: |
| `rset-ao` | 44 % | +22 → 0 % | −5 → −2 % | +6 → +1 % | +10 → −1 % |
| `rset-n` | 53 % | +20 → 0 % | −2 → −1 % | +9 → +7 % | +5 → 0 % |
| `rset-g`, two files | 60 % | +18 → −3 % | −7 → −5 % | +21 → +18 % | +6 → −2 % |
| `rset-aa` | 94 % | +1 → 0 % | −2 → −2 % | −1 → −1 % | 0 → −1 % |
| `rset-an` | 100 % | −1 → −1 % | −1 → −1 % | +3 → +3 % | 0 → 0 % |
| `rset-am`, higher education | | +2 → −1 % | −4 → −3 % | +13 → +12 % | +0.2 → −0.6 % |

- **The three studies with too much light come close, in every month.** The twelve months of `rset-n` and `rset-ao` are each within about 0.01 kWh/m² of the file.
- **The other two hardly move.** The Bbio of `rset-aa` goes from 0.1 to 0.9 % below its file, while its light comes closer.
- **Higher education agrees.** The light and the Bbio of [`rset-am`](#a-building-for-higher-education-bbio-predicted-first) stay within 1 or 2 % of the file. We did not read its results again. The second figures in its row are the first ones with the change in our own results, so they may be 0.5 % off.
- **The second division alone does not fit.** Without the share of the room the light is 10 % too low in `rset-g` and 12 % in `rset-ao`. In place of the steps of p. 495 the rule takes away far too much. So we need a factor that no page has, and we do not know why it is there.
- **What stays unexplained** is the cooling of `rset-g`, 18 % too high, and its heating, 5 % too low.
- **It is one of the closest rules only.** The calculation by the text does not change. The [DH and the Cep](#offices-and-higher-education-dh-and-cep-with-the-closest-rules) took the rule later.

The [DH](#the-dh-of-a-fifth-office) of `rset-ao` followed. While we read the light of its Bbio by month, a script also showed us the light of its Cep, so the prediction of [that Cep](#an-office-with-fan-coils-and-a-lift-cep-predicted-first) was not blind for light.

### A building for higher education, Bbio predicted first

`rset-am` is the first building of use 7 that was compared, and the only one: one zone with two groups that share their air. A small group has passage rooms and toilets, a large one the teaching rooms. Its Bbio was predicted on 30 December 2026, with a range for each need, before its results were read. The table has ours against the file, before the rule for [daylight that is divided twice](#daylight-that-is-divided-twice).

| Figure | Closest | As published | Prediction for the file |
| --- | ---: | ---: | --- |
| Bbio | +0.2 % | +1.5 % | Met |
| Heating | −4 % | −4 % | Met |
| Cooling | +13 % | +26 % | Met |
| Light | +2 % | +2 % | Met |
| Highest Bbio allowed | 0 % | 0 % | Met |

- **Part of the good Bbio is chance.** Too little heating stands against too much cooling, in every month in which there is any. No cause is known, and no rule was changed for it.
- **Both groups are close.** Their Bbio is 0.5 and 0.3 % above the file. The cooling is 8 % too high in the small group and 13 % in the large one. This is also the first check of [groups with rooms that share their air](interpretations/zones.md).
- **The order of the kinds of rooms was chosen from the inputs.** The file has a number for each kind, which the format does not explain. The light that its records ask for fits one order and not the other ([AMB-473](interpretations/teaching.md#bbio-of-teaching)). We chose before the results were read. The other order gives a Bbio 5 % below the file and 11 % less light. So the light fits our choice, but it does not prove it: another error in the light could hide a wrong order.
- **The opening height is 8.75 m, as entered** ([AMB-442](interpretations/openings.md)). With 1.5 m the cooling would be about 30 % too high. One building decides nothing here.
- **Toilets with hardly any daylight count in full here.** That is not what [the offices](#a-fifth-office-and-light-where-daylight-hardly-reaches) seemed to say. They give 88 % of our light in the small group, whose light is 5 % above the file. The formula that came close to the five offices would take away almost half of it. So it is no general rule. The text has the same rule for toilets in both uses, and the difference stays open ([AMB-477](interpretations/teaching.md#bbio-of-teaching)).

One building says little about other buildings of this use. It has no library, lecture hall or computer room, and schools (uses 4 and 5) have not been compared at all.

### A building for higher education, DH predicted first

The DH of both groups of `rset-am` was predicted on 30 December 2026, with a range for each, before it was read. The two groups share the air of their zone and one ventilation unit. The table has ours against the file.

| Figure | Small group | Large group | Prediction |
| --- | ---: | ---: | --- |
| DH, as published | +8 % | +14 % | |
| DH, our best guess for the file | +4 % | +8 % | Met |
| DH, with the winter solar factor on walls and roofs | +4 % | +6 % | |
| Hours above the limit, as published | +17 % | +16 % | Met |
| Highest DH allowed | 0 % | 0 % | Met |

- **Our DH is too high, as in most offices.** No cause is known for what remains, and no rule was changed.
- **Since then heat stored over two weeks follows a mean of 24 temperatures** ([AMB-047](interpretations/heat-balance.md#heat-storage)). This building stores heat that way. Its DH as published was then 8 and 15 % too high, and 4 and 6 % with the winter solar factor. The table has the figures of the prediction.
- **The hot water tank and its pipes warm the rooms too.** Both groups share one tank, which was not counted at first. With it ([AMB-492](interpretations/zones.md)) our DH as published is now 9 and 16 % too high, and 6 and 8 % with the winter solar factor. The DH of the file was known when this was added. The reason for it is the text, and it does not bring us closer.
- **The winter solar factor helps here too.** This is weak support, because it is one building. Teaching [took the closest rules of offices](#offices-and-higher-education-dh-and-cep-with-the-closest-rules) later.
- **The file contradicts itself about some outlets of the large group.** They have the code of a control by the number of people, and beside it the factor 1 of outlets without one. We chose the code before the DH was read ([AMB-488](interpretations/offices.md)). The factor 1 would lower our DH by about 2 % there. That was less than the other differences, so the result did not decide it, and we keep the code. With the rules of version 0.25.0 it is about half of what is left.
- **What is left in the large group, with the rules of version 0.28.0, is 4 %.** The overhangs that the file puts over four walls were not read before, and the DH was then 5.4 % too high there and right in the small group. With them it is 4.2 % too high and 1.2 % too low ([AMB-721](interpretations/windows.md)). The factor 1 for the outlets, instead of the code, would leave 1.6 %. If the program had used it, the heating and the cooling should fit better too. They do not: before the panels the electricity for heating goes from 3 % below the file to 4 % above it, its need from 2 % below to 5 % above, and cooling from 3 to 2 % above. So this does not decide it, and the code stays. Two smaller things do not explain the rest either: without the common tank the DH is 2.7 % too high, and without sun through the roof windows 1.6 %, but the file has both. We found no cause for the rest. The windows that open, their share, the blinds and the noise class are read as the file has them.
- **The opening height is 8.75 m, as entered.** With 1.5 m the DH would be 34 and 47 % too high. In the Bbio the entered height came closer too ([AMB-442](interpretations/openings.md)).
- **The result does not test the shared unit.** A unit for each group would change our DH by less than 1 % ([AMB-486](interpretations/zones.md)).
- **It was not blind in every way.** The Bbio of this file was known. The one who opened the results had seen some needs calculated with equipment by accident, and told the one who made the prediction so, but not the values.

### A building for higher education, Cep predicted first

The Cep of `rset-am` was predicted on 30 December 2026, with a range for the zone, each group and each use, before it was read. The hash of the prediction starts with `3253c30f`. We knew the Bbio and the DH of this building. One of us had seen some needs calculated with equipment by accident, and told the one who made the prediction so, without the values. An electric heater, a hot water tank, a lift, solar panels and a ventilation unit serve both groups. The large group also has three sets of indoor units on one machine that heats and cools. The table has ours as published against the file.

| Figure | Against the file | Prediction |
| --- | ---: | --- |
| Heating | −2 % | Met |
| Cooling | +7 % | Met |
| Hot water | −2 % | Met |
| Lamps | +2 % | Met |
| Fans, with those of the indoor units | −1 % | Met |
| Pumps | none, as in the file | Met |
| Lift | 0 % | Met |
| Cep and Cep,nr of the zone | +0.2 % | Met |
| Small group, before the panels and without the lift | +1 % | |
| Large group, before the panels and without the lift | +1 % | |

- **The figures of the groups count other things.** The file gives a Cep for each group too. At first ours was 11 % higher in the small group and 2 % lower in the large one. The figures of the file are the sum of heating, cooling, hot water, lamps and fans before the panels, and leave out the lift. The text does not give a group more: lifts belong to a zone (Eq. 2513), and panels are deducted for a building and its zones (Eqs. 2535 and 2536). Ours carry [a part of both](interpretations/zones.md) (AMB-493). Compared in the same way, both agree. The ranges were set for the other figures, so their results are not called met.
- **Three doubtful readings fit.** We took the code of the default length of the hot water pipes and not the length beside it, which would have made the Cep 8 % too high (AMB-194). We also took the code of the outlets controlled by the number of people (AMB-488) and the fans of the indoor units.
- **Cooling is the largest difference.** The lump sum of the small group is higher because our DH is too high there. In the large group cooling is 5 % too high before the panels.
- **What it does not show.** It is one building, with one machine and one kind of plant. Its power at rest is entered, so the default of the text is not tested, and that of cooling is the same as that of heating. It does not show how the use of the shared heaters and tank should be divided, because no other way was calculated. Schools and offices in several groups remain unchecked.
- No rule was added.

### Offices, DH predicted first

The DH of the same five files was calculated and predicted on 29 December 2026, with a range for each, before a result was read. The ranges were wide, because no DH of an office had been compared before. The closest calculation has one rule here, the winter solar factor on walls and roofs. The table has ours against the file.

| Study | DH, as published | DH, closest | Prediction, made for the published calculation |
| --- | ---: | ---: | --- |
| `rset-n` | +8 % | 0 % | Met |
| `rset-aa` | −1 % | −9 % | Met |
| `rset-an` | +45 % | +13 % | Met, only because the range was wide |
| `rset-g`, two files | almost none, as in the files | almost none | Missed: a hundred times too high at first |

- **`rset-g` was our mistake.** All its windows open automatically, and we calculated them as opened by hand. The text has default settings for such a control, which also opens windows at night and in empty offices (§5.13.3.1.3, [AMB-394](interpretations/offices.md#dh-of-offices)). With them almost no DH is left. The cause was found after reading the result, but it needs no rule of ours. It does not explain the Bbio of this study, where the text counts every window as opened by hand.
- **The winter solar factor rested on two of these four studies.** `rset-an` and `rset-n` come much closer with it. `rset-aa` moves away, and `rset-g` says nothing. We take it because the equation is the same for every use, and homes support it well. Other rules [followed later](#offices-and-higher-education-dh-and-cep-with-the-closest-rules).
- **`rset-an` remained 13 % too high.** Its windows towards an unheated space explain most of it, as we [found later](#offices-and-higher-education-dh-and-cep-with-the-closest-rules). At first we knew no cause. The heat of its lamps on desks and that of its fans would explain the difference together. The text counts both (pp. 481 and 482, Eqs. 474 and 519), and no other study here can test them. No rule was added.
- **The hot water of `rset-an` came later.** On 30 December 2026 the [tank of its machine](interpretations/offices.md#cep-of-offices) (AMB-417) was added. The heat of the pipes to the taps raises its DH by 0.7 %: 46 % above the file as published, and 14 % with the closest rule. The table keeps the figures of the prediction.
- **The adaptive comfort period agrees to the hour** in all four studies, and so does the highest DH allowed.
- **The horizon says nothing here.** Without its shade on walls and roofs, the Bbio of `rset-aa` and `rset-g` changes by at most 0.01 % and the DH of `rset-aa` by about 1 %. The other two studies do not change.

#### The DH of a fifth office

The DH of `rset-ao` was predicted on 30 December 2026, before its DH was read. The file has 317.7 °C·h, and at most 1,150 are allowed. The table has ours against the file.

| | DH | Against the file |
| --- | ---: | ---: |
| As published | 379.9 °C·h | +19.6 % |
| Closest | 337.0 °C·h | +6.1 % |
| Our best guess for the file | 325 °C·h | +2.3 % |

- **The prediction is met.** Its range was 240 to 420 °C·h. The highest DH allowed was predicted too.
- **It was not fully blind.** A script had shown us the light of the Cep of this file, month by month. Another script had shown three of its needs (heating, cooling and light) to the one of us who later opened the results. The one who made the prediction knew that, but not the values.
- **Two inputs were added before it**, both from the text. Supply and extract ducts with different shares in the heated volume count as one duct ([AMB-420](interpretations/offices.md#dh-of-offices)). A hot water tank outside the heated rooms warms them only through its pipes ([AMB-396](interpretations/offices.md#cep-of-offices)).
- **The winter solar factor now has three of five studies behind it.** It takes away two thirds of the difference here.
- **An input was overlooked, and read later.** The ventilation unit names an unheated space for its ducts outside the heated rooms. The import took them as outdoors. With the space, the DH as published is about 1 % lower, and the closest one stays the same within 0.1 %. The table keeps the figures of the prediction.
- **The remaining 6 % had no known cause.** The [rule for daylight](#offices-and-higher-education-dh-and-cep-with-the-closest-rules) takes them away. Lamps that burn less would lower our DH, and [our light](#a-fifth-office-and-light-where-daylight-hardly-reaches) is too high here. But lamps 20 % weaker take away only about 2 %.

### An office, Cep predicted first

The [Cep of offices](parts.md#energy-and-cep) could then be calculated with electric heaters only, which left one of the four studies: `rset-aa`. Every use and its range was written down on 30 December 2026, before its energy results were read. There were no closest rules for the Cep of offices then.

| Figure | As published, against the file | Prediction |
| --- | ---: | --- |
| Heating | −2.4 % | Met |
| Lamps | −4 % | Met |
| Light of the bicycle store | 0 % | Met |
| Hot water | 3.0 kWh/m² of electricity, and none in the file | Missed, but named beforehand as the likeliest other case, with 35 % |
| Cooling, fans and pumps | none, as in the file | Met |
| Cep and Cep,nr | +2.6 % | Met |

- **The hot water is the difference.** The study has no hot water. The text then assumes a small electric tank (§9.24, [AMB-397](interpretations/offices.md#cep-of-offices)), and the file counts none. The text is clear, so the tank stays. No other study here can show whether the official results always leave it out. Since version 0.25.0 the calculation closest to official results leaves it out.
- **Cep comes close by chance.** The hot water, which is too much, outweighs heating and lamps, which are too little. Without hot water Cep would be 2.0 % below the file, with heating 1.7 % below it.
- **Heating and lamps are both too low, and we do not know why.** In the Bbio of this study heating is 2 % too low as well, but its light is 2 % too high. The other readings that we tried raise the one and lower the other.
- **One study says little.** Its fans take no power in the file, and it has no network, machine or cooling.

### More offices, Cep predicted first

The Cep of `rset-n`, with air-to-air machines, and of the two files of `rset-g`, on a heat network and under solar panels, was predicted on 30 December 2026 with a range for each use. The electricity of `rset-g` is what is bought behind its panels. The table has ours as published against the file, without the trees that the import then left out.

| Figure | `rset-n` | Prediction | `rset-g`, two files | Prediction |
| --- | ---: | --- | ---: | --- |
| Heating | 0 % | Met | −32 %, heat of the network | Missed: above its range |
| Cooling | +21 % of a very small lump sum | Met | none, as in the file | Met |
| Hot water | −3 % | Met | −3 % | Met |
| Lamps | +11 % | Met | +15 % | Met |
| Fans | +3 % | Met | +15 % of a very small use | Met |
| Pumps | none, as in the file | Met | within the rounding of the file | Met |
| Cep | +4 % | Met | −17 % | Met, but only because the range was wide |
| Cep,nr | +4 % | Met | +8 % | Met |

- **The heat of `rset-g` is the miss.** [The trees](#the-trees-of-rset-g) explain about two thirds of the need that was missing. With them the need is 9 % too low and the heat of the network 18 %.
- **The rest of that heat had no cause that we could name on that day.** Since then we found that most of it likely comes from [the older version of the official program](#frost-in-the-exchanger-of-rset-g) that wrote the file. The heat that goes into the coil, the pipes and the substation is a third below the file. The number of hours in each step of load says where: hours in which only the coil works agree, and those in which the radiators work have too little. We checked the inputs, the pipes of 490 m and their formulas against the specification, and found no fault. More heat lost from the pipes, or less of it given back to the rooms, would fit. The text is clear on both, so nothing was changed.
- **The lamps have no single cause.** In `rset-n` and `rset-g` they burn too much here and in `rset-aa` too little. The files of the first two seem to count only a part of the light in rooms without daylight, about three quarters in `rset-n` and half in `rset-g`. In their Bbio these parts are other ones, so no one factor fits. In `rset-aa` such rooms give less than 2 % of the light and cannot explain its difference.
- **The panels of `rset-g` agree within 1 %**, in what they make, what the offices use themselves and what is exported.
- **The lump sum for cooling of `rset-n` follows its DH**, which is 8 % too high here as published.

### An office with one machine, Cep predicted first

`rset-an` is the first office with cooling. One air-to-water machine warms and cools its floor and warms its hot water. Its Cep was predicted on 30 December 2026, with a range for each use, before its energy results were read. We already knew its Bbio and its DH. The table has ours as published against the file.

| Figure | Against the file | Prediction |
| --- | ---: | --- |
| Heating | −5 % | Met |
| Cooling | +15 % | Met |
| Hot water | +44 % | Met, because its range was wide |
| Lamps | +1 % | Met |
| Fans | 0 % | Met |
| Pumps | within the rounding of the file | Met |
| Cep and Cep,nr | +2.5 % | Met |

- **The hot water was our mistake.** We let the electric element warm 99 % of the tank, a number that the file holds beside the code of the default. The format of the file allows two codes only, and 0 is that of the default, one half ([AMB-496](interpretations/hot-water.md#tanks-pipes-and-taps-of-a-study-file)). We had named this case beforehand, with 7 %. With one half, hot water is 1 % above the file and Cep 2 % below it, instead of 2.5 % above. DH does not change. The table keeps the figures of the prediction.
- **Cooling differs in June only.** The cooling need of July, August and September agrees within the rounding of the file. In June it is twice as high here, so our season of cooling starts earlier. In the Bbio of this study cooling also starts too early, in May, and the rules closest to official for the Bbio take most of that away. They come from homes and are not used for the Cep. The later start of cooling is not among them: only homes have it.
- **Heating is another cause.** What the rooms need is 6 % too low over the year. It agrees in April and May. Most of the difference is in January and February, by 9 %, and in October 12 % of a small need is missing. In the Bbio heating is 1 % off, so the cause lies in what only the Cep has, such as the ventilation unit, the floor or the restart after a night. We do not know which.
- **Cep is closer than its parts.** Too little heating outweighs too much cooling.

### An office with fan coils and a lift, Cep predicted first

`rset-ao` is the first office with fan coils, a coil against frost, a cold coil for the supplied air and a lift. Two machines on outdoor air heat and cool. Its Cep was predicted on 30 December 2026, with a range for each use, before its energy results were read. The file has 73.6 kWhep/m², ours as published is 81.8 and our best guess was 75.

| Figure | As published, against the file | Prediction |
| --- | ---: | --- |
| Heating | +17 % | Met |
| Cooling | +14 % | Met |
| Hot water | within 2 % | Met |
| Lamps | +31 % | Not blind, no range |
| Fans, with those of the fan coils | −2 % | Met |
| Pumps | within the rounding of the file | Met |
| Lift | −1 % | Met |
| Cep and Cep,nr | +11 % | Met |

- **It was not fully blind.** We knew the light of this Cep by month, and made no prediction of it. We also knew the Bbio and the DH of this study. The one of us who opened the results had seen its heating, cooling and light by accident. The one who made the prediction knew that three needs had been seen, and that light was one of them, but not their values.
- **The ranges were wide**, so that they were met says little. The parts tell more.
- **The rooms ask for nearly the same.** Their heat is 6.7 kWh/m² here and 6.8 in the file, and their cold 9.1 and 9.5, close in every month. Too much light hides a part of the heat that is missing.
- **So the difference in heating and cooling lies behind the rooms**: in the coils of the ventilation unit, the pipes or the machines. The file has the electricity of the machines, but not the heat and cold that they give.
- **A part of the cause was an input that we had overlooked.** The unit names an unheated space for its ducts outside the heated rooms, and the import took them as outdoors. We found it in the code, not by looking for the difference. With the space, heating is within 2 % of the file, cooling is 20 % higher instead of 14 %, and Cep is 8 % higher instead of 11 %. The table keeps the figures of the prediction. The cooling was mostly the power at rest of the machines, [found later](#offices-and-higher-education-dh-and-cep-with-the-closest-rules).
- **Light is the largest part**, 3.8 of the 8.2 points of the prediction. It is too high in the Bbio as well, [where daylight hardly reaches](#a-fifth-office-and-light-where-daylight-hardly-reaches).
- No rule was added.

### A small office with electric heaters behind its heat pump, predicted first

`rset-ap` is a small office in one group. A heat pump on outdoor air warms fan coils, with electric heaters behind it. Other electric heaters without a tank make the hot water, and there are solar panels and a car park of six places outdoors. Version 0.26.0 could not calculate its Cep. That was added on 2 January 2027, and the three figures were written down before any result of the study was read. The file has no settings for its automatic shutters, so they have those of other studies. The table has ours against the file, with the closest rules unless it says otherwise.

| Figure | As published, predicted | Predicted | In 0.27.0 |
| --- | ---: | ---: | ---: |
| Bbio | +6 % | +0.6 % | 0.0 % |
| DH | +41 % | −0.3 % | −0.3 % |
| Cep | −0.8 % | +0.2 % | +0.3 % |

- **That the Cep fitted was partly luck.** Two errors nearly cancelled. The heating was 3 % too high, and the light of the car park, 2 % of the Cep, was almost missing. We found both by comparing the parts, after the results were read. So the last column is no test.
- **The car park.** We had read a code of the file the wrong way round ([AMB-091](interpretations/flats.md)). With that alone the Cep was 2.2 % too high.
- **The heating.** The heat pump, the heaters behind it and the pipes agreed with the file in power, efficiency and hours, and the rooms asked for 2.5 % too much heat. One outlet of each side has its ducts outside the heated volume, and the others have nearly all of theirs inside. We had taken the ducts of a side as one, with a mean share. The text gives each outlet its own loss ([AMB-420](interpretations/offices.md#cep-of-offices)). With that the heat is within 0.2 % of the file, and each month within 0.05 kWh/m². `rset-ao` has such ducts too, but they change its heating by less than 0.1 %, so it does not test this.
- **The Bbio** was too high by the cooling of June, for which offices then got [the rule of homes](#the-first-day-of-cooling-in-offices).
- **Light, fans and pumps** are within the rounding of the file.

### Offices and higher education, DH and Cep with the closest rules

On 31 December 2026 the DH and the Cep of these buildings got more of the [rules closest to official results](official-results.md). [AMB-531](interpretations/offices.md#dh-of-offices) says which, and why. We knew the results of all studies, and some of them helped to find or to choose the rules. So this shows how well the rules describe them, and is no test. Each rule was calculated by itself first. The calculation by the text and the Bbio do not change. The figures are ours of today against the files, with the official weather.

| Study | DH, by the text | DH, closest before | DH, closest | DH, closest in 0.25.0 |
| --- | ---: | ---: | ---: | ---: |
| `rset-n` | +9 % | 0 % | +1 % | 0 % |
| `rset-aa` | +1 % | −6 % | −4 % | 0 % |
| `rset-an` | +46 % | +14 % | +3 % | 0 % |
| `rset-ao` | +20 % | +7 % | 0 % | 0 % |
| `rset-g`, two files | almost none | almost none | almost none | almost none |
| `rset-am`, two groups | +9, +16 % | none | +6, +9 % | 0, +5 % |

<a id="offices-with-the-rules-of-0-25-0"></a>**Version 0.25.0 gave offices the rules that homes already had** for the air, the lamps, the windows and the yearly mass ([AMB-531](interpretations/offices.md#dh-of-offices)). They were chosen on the hours of a building that is not in this table. What to expect in each study was written down first, and `rset-an` and `rset-ao` were kept for the end: both came out within the range. `rset-aa` and the first group of `rset-am` came closer than we had expected, which counts as a miss as well. The second group of `rset-am` stays 5 % too high. About half of that is the [control of its outlets](interpretations/offices.md), and we know no cause for the rest.

The Cep had no closest rules before.

| Study | Light, text → closest | Heating | Cooling | Cep |
| --- | ---: | ---: | ---: | ---: |
| `rset-n` | +11 → 0 % | 0 → +1 % | +21 → +3 %, a small lump sum | +4 → 0 % |
| `rset-aa` | −3 → −4 % | −2 → −2 % | none | +3 → +3 % |
| `rset-an` | +1 → +1 % | −6 → −6 % | +15 → +15 % | −2 → −2 % |
| `rset-ao` | +31 → 0 % | −1 → +4 % | +20 → +2 % | +8 → +1 % |
| `rset-g`, two files | +15 → 0 % | −18 → −17 %, heat of the network | none | −8 → −11 % |
| `rset-am` | +2 → −1 % | −2 → −1 % | +7 → +8 % | 0 → 0 % |

With the rules of version 0.25.0 the mean difference of the Cep goes from 6.7 to 6.4 %, over seven files. We expected the lamps to do less than 0.1 %, and they do up to 0.55 %.

| Study | Cep, closest before | Cep, closest in 0.25.0 |
| --- | ---: | ---: |
| `rset-n` | +0.5 % | +1.2 % |
| `rset-aa` | +3.0 % | −0.8 % |
| `rset-an` | −1.6 % | −1.3 % |
| `rset-ao` | +1.3 % | +1.9 % |
| `rset-g`, two files | −9.0, −9.3 % | −8.5, −8.8 % |
| `rset-am` | +2.1 % | +2.2 % |

The table of uses was made before version 0.23.0. Since then the motor of the heat exchanger also counts in hours without air ([AMB-608](interpretations/offices.md#cep-of-offices)). The Cep is about 1.4 % higher in `rset-am` and 0.5 % in `rset-ao`, with either set of rules.

- **The light agrees in every study with rooms in the dark.** It is the same rule as in the Bbio, on lamps that are installed instead of conventional ones. It was found in the Bbio only, so for the lamps of the Cep it is a check, although we had seen their totals.
- **`rset-g` moves away.** Too much light hid a part of the heat that is missing there. With the right light the Cep is 11 % too low, all of it [heat of the network](#more-offices-cep-predicted-first). Its Cep,nr, in which that heat counts little, goes from 9 % too high to within 1 %.
- <a id="frost-in-the-exchanger-of-rset-g"></a>**Most of the missing heat of `rset-g` likely comes from an older version of the official program.** Its file was written by the version of 2024, and that version seems to stop a heat exchanger for frost, as Eq. 509 says (p. 379). The coil of [`rset-f`](#heat-pumps-before-a-substation-cep-predicted-first), in a file of the same version, fits only with such a stop. Studies written by later versions do not show it. Closest to official results we follow those, so no exchanger stops there ([AMB-168](interpretations/ventilation.md#air-that-is-only-blown-in)), and we do not count this as a gap of ours. With the closest rules of version 0.25.0 the heat of the network is 15 % below the file and the Cep 9 %. Before the rule for an exchanger without a bypass during extra ventilation ([AMB-654](interpretations/offices.md#dh-of-offices)) they were 14 % and 9 %, and with a stop below 5 °C they would then have been 2 % and 1 % below the file. The months then agree much better, and so do the hours of the substation at each step of load above a tenth of its power. The 5 °C is what fits. By the text an exchanger with plates in an office stops at 0 °C (Tableau 62), which changes the Cep of `rset-g` by less than 0.1 %.
- **`rset-an` had windows towards an unheated space.** With the rule for them its DH falls by a tenth. This is the second study that supports it.
- **Slow heat storage did not seem to fit offices, and does.** In `rset-aa`, the only office here with such storage, the rule by itself would have brought the DH from 1 to 30 % above the file. With the rules of version 0.25.0 together it is within 1 %.
- **Some rules are taken without support from these studies.** The sun on thermal bridges raises the DH of three of them by 0.3 to 3 %, a little away from the file in `rset-am`. Equipment that follows the season at once raises Cep by at most 0.5 %. Both are certain in homes and work in the same way here.
- **Cooling was 15 % too high in two offices, for two reasons.** In `rset-ao` the rooms ask for nearly the same cold as in the file, in the same season and in about as many hours. The machines give it with the same power, but used too much at rest. With the [rule for homes](interpretations/air-to-air.md) they take the power at rest of their cooling mode, and the electricity is 2 % too high instead of 15. In `rset-an` only June differed: our season of cooling started three weeks earlier, until [the rule of homes](#the-first-day-of-cooling-in-offices) came to offices. The other months agree, in cold and in electricity. Its file has one entered share of power at rest for all modes, and the machine keeps it (AMB-560), so the rule changes nothing there. It changes nothing in `rset-am` either, where both ways give the same power. We knew all these results, so this is no test.
- <a id="the-planted-roofs-of-rset-am"></a>**`rset-am` is the only study with plants on a roof, and it cannot test them.** It gives them a season from hour 0 to hour 0, which is none, so they count as bare and our results are what they were before plants could be read ([AMB-657](interpretations/walls.md)). With leaves, from April to September or all year, the DH of the large group by the text would go from 16 to 15 % above the file, and with the closest rules from 5 to 6 %, where we had expected it to come closer. That was before the closest rules kept the winter factor of plants too, for which [another study](https://github.com/bartcortooms/libthbce2020/issues/648) speaks. Bbio and Cep move by less than 0.1 %. The other differences in this study are larger, so it does not say which is right.
- **What stays unexplained:** the DH of one group of higher education.

### The first day of cooling in offices

On 2 January 2027 the [rule for the first day of cooling in homes](interpretations/seasons.md#heating-and-cooling-seasons) came to offices and higher education, closest to official results. A home adds 152 occupied hours to its sum, and another use the same share of its own week. We knew the results of these studies, so this shows how well the rule describes them, and is no test. The table has the cooling of the month in which it starts and the Bbio, ours against the file, with the other closest rules.

| Study | Cooling of that month, before → with the rule | Bbio |
| --- | ---: | ---: |
| `rset-an` | May, too much → none, as in the file | +0.6 → −0.1 % |
| `rset-ap` | June, too much → none, as in the file | +0.6 → 0.0 % |
| `rset-ao` | June, a quarter too much → as in the file | −0.1 → −0.6 % |
| `rset-n` | June, a third too much → as in the file | +0.5 → −0.1 % |
| `rset-am`, small group | May, too much → none, as in the file | |
| `rset-am`, large group | May, two thirds too much → as in the file | −0.2 → −0.7 %, both groups |
| `rset-aa`, `rset-g` | no difference | no change |

- **The files round each month to 0.1 kWh/m².** “As in the file” means that ours rounds to the same figure, or to none.
- **In one office we compared the start itself,** and the rule gives the day. With 152 hours as such it is a day late.
- **The Cep has three buildings with cooling.** In `rset-an` its cooling goes from 15 to 3 % too high, and in `rset-ao` from 4 to 2 %. The whole Cep of `rset-ao` and `rset-am` comes closer, from 1.9 to 1.6 and from 2.2 to 1.9 % too high. That of `rset-an` moves away, from 1.3 to 2.4 % too low: the excess of cooling hid a part of the [heating that is missing](#the-heating-of-rset-an) there. These figures are from before the [rule for small heat pumps in frost](#heating-in-the-cold-months).
- **`rset-ao` and `rset-am` move away in the Bbio,** by half a percent, and stay within 1 %. Their heating is a little too low, and the excess of cooling hid that.

### Offices and higher education with version 0.28.0

These are the same studies, part by part, with the closest rules and the official weather on 2 January 2027. Each figure is ours against the file. The Atelier says these differences beside an office that it opens.

| Study | Light, Bbio | Heating, Bbio | Cooling, Bbio | Bbio | Heating, Cep | Cooling, Cep | Cep |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `rset-n` | 0 % | 0 % | +2 % | −0.1 % | 0 % | −1 %, a small lump sum | −0.1 % |
| `rset-aa` | 0 % | 0 % | +1 % | +0.1 % | 0 % | none | −0.8 % |
| `rset-an` | 0 % | 0 % | 0 % | −0.1 % | −5 % | +3 % | −2.6 % |
| `rset-ao` | 0 % | −1 % | +3 % | −0.6 % | +2 % | +2 % | +0.6 % |
| `rset-ap` | 0 % | 0 % | −1 % | 0.0 % | 0 % | none | +0.3 % |
| `rset-g`, two files | −2 % | −4 % | +19 % | −1.2 % | −17 %, heat of the network | none | −9.9, −10.2 % |
| `rset-am`, higher education | −1 % | −2 % | +6 % | −0.7 % | −2 % | +6 % | +1.7 % |

**The electricity for heating was too high in two of these offices and too low in one,** while the rooms asked for about the right heat. There are two causes. The third point below is about the needs of another office.

- <a id="heating-in-the-cold-months"></a>**Small heat pumps below zero, in `rset-n` and `rset-ao`.** Only the cold months were too high. With the share of a large machine at −7 °C ([AMB-720](interpretations/air-to-air.md#cooling)), which homes with a machine on water already had, they fit. In kWh/m² per month:

  | `rset-n` | Jan | Feb | Mar | Apr | May | Oct | Nov | Dec | Year |
  | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
  | Ours | 4.21 | 3.20 | 1.87 | 1.19 | 0.22 | 0.19 | 1.55 | 2.88 | 15.3 |
  | File | 4.2 | 3.2 | 1.9 | 1.2 | 0.2 | 0.2 | 1.6 | 2.9 | 15.3 |

  In `rset-ao` the year goes from 7.8 to 7.5, where the file has 7.4. In `rset-am` the electricity goes from 0 to 2 % below the file, as its rooms ask for 2 % too little heat.
- <a id="the-heating-of-rset-an"></a>**An older version of the official program, in `rset-an`.** Its file was written by the version of 2022. Here the rooms ask for too little heat, in every cold month. If the heat exchanger stops when its stale air would leave it below 5 °C, each month of the need rounds to the file, and the year is 80.1 as in the file. The electricity is then 19.04 against 19.0. A limit of 0 °C or the −5 °C of the text for this exchanger (Tableau 62) changes nothing. This is what [`rset-g` and `rset-f`](#frost-in-the-exchanger-of-rset-g) show too, in files of 2024. Studies written by later versions do not show it, and the closest rules follow those, so nothing changes.
- <a id="the-sun-in-rset-g"></a>**Too much sun, in the Bbio of `rset-g`.** The cooling is 19 % too high, which is 0.5 kWh/m², nearly all in July. The heating is 4 % too low and the light 2 %. We had expected that 5 to 10 % less sun through the windows would bring the heating right in each month, and it does: 10 % less gives 5.25, 3.06, 0.95, 1.66 and 5.70 kWh/m² from January to March and in November and December, where the file has 5.3, 3, 1, 1.6 and 5.7. The cooling then is 2.9 against 2.7, and the light does not move. So less sun is a part of it at most.
  - *Ruled out.* None of the closest rules of the Bbio brings heating and cooling closer together. Nor does the order of the 36 sectors of the horizon. The windows open automatically, but Annexe III treats every window as opened by hand in Th-B (p. 262).
  - *Overhangs and fins* shade 19 windows, and with a fifth to a third more effect all three needs would fit. But many other studies have them, among them offices, and agree.
  - *Trees* stand before every window, and no other study has any. The text lets all diffuse light pass them (p. 50). With 10 % less behind them heating is 16.4, cooling 3.1 and light 5.3, and with 20 % less 16.8, 2.9 and 5.5, where the file has 16.6, 2.7 and 5.3. No share fits all three.
  - One building is too little for a rule against the text, so nothing changes.

### How close all of them are

On 2 January 2027 every study that opens was calculated with version 0.27.0 and the official weather, and set beside the result in its own file. The four studies that stay aside and two that wait for a prediction are left out. The difference in the middle is the median of the differences without their sign.

| Figure | Compared | Rules | In the middle | Within 1 % | Within 5 % | Within 10 % |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Bbio | 83 buildings, 33 studies | Closest | 0.06 % | 80 | 83 | 83 |
| | | As published | 1.8 % | 32 | 58 | 74 |
| DH | 114 groups or zones, 31 studies | Closest | 0.64 % | 76 | 112 | 113 |
| | | As published | 9.6 % | 6 | 32 | 60 |
| Cep | 82 buildings, 32 studies | Closest | 0.30 % | 68 | 80 | 81 |
| | | As published | 1.9 % | 27 | 69 | 77 |

- **This is not a blind test.** Most of these studies helped to find the closest rules, so a new study can be further away. The [studies kept aside](#studies-kept-aside) and the predictions above say more about that.
- **Farthest with the closest rules:** the Cep of the two offices of `rset-g`, 10 % too low, and the DH of `rset-j`, 18 % too high. That DH is small and has [two answers](small-changes.md#one-study-with-two-answers): with its real machines it is 4 % too high, and a tiny change brings it to 22 %.
- **The DH of homes is closer than this table says.** It was calculated as a study for DH alone, with [simple machines in place of the real ones](rsee/dh-cep.md#import-what-summer-comfort-depends-on). The Atelier and [our other counts](official-results.md#dh) take the real machines. We calculated the homes again with those on 2 January 2027, without `rset-ad` and `rset-ae`: 109 groups or zones in 27 studies, with the closest rules. The difference in the middle is 0.21 %. 90 are within 1 %, 104 within 3 % and all within 5 %. With the simple machines 107 of these have 0.68 % in the middle, and 70 are within 1 %. The simple water heater keeps its tank at 55 °C day and night, which warms the rooms more than the real one.
- **Not counted:** the Cep of `rset-e`, whose file leaves out hot water, and a DH below 50 °C·h, where a small difference is a large percentage. The automatic shutters have the settings that were found for a study where its file gives none.
- **The row of the Cep is from before the [rule for small heat pumps in frost](#heating-in-the-cold-months)** of version 0.28.0. With it 72 of these buildings were calculated again. `rset-n` and `rset-ao` come within 1 % of their files, and no building leaves that range. The difference in the middle of these 72 goes from 0.39 to 0.28 %.
- **Mostly homes.** Seven studies have offices or a building for higher education.
- **What version 0.27.0 changed.** In the same count version 0.26.0 has 83, 114 and 81 results. The new one is the Cep of `rset-ap`. One other result moves over a line: the Cep of the building of `rset-aa` whose car park was read the wrong way round comes within 5 % with the closest rules, and within 10 % as published.

## The legal limits, against the national database

On 1 January 2027 we compared the maxima of the annex to article R. 172-4 with those that the ministry publishes for real buildings in the [OPEE database](https://www.data.gouv.fr/datasets/opee-observatoire-des-performances-energetiques-et-environnementales-des-batiments-neufs) (Observatoire des performances énergétiques et environnementales des bâtiments neufs, Licence Ouverte 2.0, edition of August 2026). The comparison covers 113,016 zones with a permit of 2022 to 2025. It tests the limits only, and says nothing about the results that are set against them.

| Use | Zones | Limits | Same within rounding |
| --- | ---: | --- | ---: |
| Houses | 107,945 | Bbio, Cep and Cep,nr, all three | 107,718 (99.8 %) |
| Houses | 107,945 | DH | 107,883 (99.9 %) |
| Flats | 2,963 | Bbio, Cep and Cep,nr, all three | 2,946 (99.4 %) |
| Flats | 2,963 | DH | 2,963 |
| Primary and secondary schools | 285 | Bbio, Cep and Cep,nr, all three | 285 |
| Primary and secondary schools | 285 | DH | 285 |
| Offices | 1,823 | Bbio | 1,780 (97.6 %) |
| Offices | 1,823 | Cep and Cep,nr | 1,821 (99.9 %) |
| Offices | 1,823 | DH | 1,823 |

- **The area is worked back.** The database gives areas as ranges, or leaves them out, so we took the area of houses, flats and offices from the published adjustments for area. The check covers the formula and its tables, and not the choice of the area. Schools have their area in the database: we took the sum over the zones of a building with the same use.
- **What is left.** Of the 227 houses, 86 agree with the other edition of the annex. Most others, and most of the 17 flats, stand in category 2 while their published adjustment for noise or category is zero, which contradicts itself. For 62 houses we give no DH limit: their file states category 2 without the cooling or the climate that it requires, or no category.
- **No limit is a limit too.** Offices in category 3 have no maximum for DH, and the database and the library agree on all 58.
- **Offices.** All three limits agree in 1,778 of the 1,823 zones. Of the other 45, 33 have a permit of 2022 to 2024 and the Bbio limit of a permit from 2025, and agree with it. Ten stand in category 3 with a published term between 0 and 0.4, where the annex has 0.4. In the last two, the adjustments for Bbio and for Cep belong to different areas.
- **Category 2 in schools** raises their Cep limit by 0.05 times the mean, and all 12 such zones have it in their limit, although 11 publish a term of zero.
- **Not compared:** higher education and the other uses that came in 2026. The database has no permits after 2025.

## Imported study files

[Importing a study](rsee/compare.md#comparing-with-the-results-in-a-file) lets you compare this library with the results stored in a study file, using conventional weather held locally. For ordinary houses without automatic shutters the two are close. Houses with automatic shutters differ more: their files hold no controller settings, so the shutters are imported as manual ones unless the settings are supplied. The import report says for each file whether every input of the Th-B calculation was read, and otherwise what is computed differently and in which direction.

The study files, their results and the weather stay outside this repository.

## Known differences from the regulatory engine

Each row is a place where this library is known or suspected to compute differently from the regulatory engine. In each row the library follows the printed method and comparisons point to another behaviour in the engine. Its figures are not published here, so sizes are left out. [Where official results differ from the text](official-results.md) has the best supported ones in a short list, with a way to calculate with them. Each linked issue says how sure we are, how to see the effect, and what would settle it. All of them carry the label [known gap](https://github.com/bartcortooms/libthbce2020/issues/?q=label%3A%22known+gap%22).

| Where | What this library does | Results affected | State |
| --- | --- | --- | --- |
| Air transfer between storeys, §5.6.3.1.4, Eq. 138 | Gives housing no vertical air transfer at any zone height, as printed. `resolveVerticalPermeabilityIndicator` in [infiltration-calculator.ts](../src/method/core/ventilation/infiltration-calculator.ts) | Heating need of a tall zone: lower here | Isolated. It explains nearly all of the heating difference in the Bbio of the studies compared, [in counts below](#air-between-storeys). The effect can be seen with [`withBbioProfile`](comfort-comparison.md#the-same-for-bbio) and [`withComfortProfile`](comfort-comparison.md), [#64](https://github.com/bartcortooms/libthbce2020/issues/64) |
| Leak of the roof in a zone above 15 m where nobody sleeps, §5.6.3.3.1, p. 152 | Puts it at 15 m, as the list says. Tables 28 and 29 print the height of the zone ([AMB-679](interpretations/openings.md#air-inlets-and-leaks)). `resolveDefectHeights` in [infiltration-calculator.ts](../src/method/core/ventilation/infiltration-calculator.ts) | Bbio, DH and Cep of tall offices: the Bbio is 1.7 to 3.2 % lower here in six of them | The rules closest to official results put it at the top (`ROOF_LEAK_AT_ZONE_HEIGHT`), [#644](https://github.com/bartcortooms/libthbce2020/issues/644) |
| Wind pressure on the roof, §5.6.3.1.3, Table 23 | Uses the column of a flat roof whatever the slope, as the note under the table says. `TABLE_23_PRESSURE_COEFFICIENTS_H_MOY_BELOW_15_M` in the same file | Heating need under a roof with a mean slope above 10°: slightly higher here | Isolated. The mean slope of all roof surfaces decides, not each slope. The effect can be seen with [`withBbioProfile`](comfort-comparison.md#the-words), [#65](https://github.com/bartcortooms/libthbce2020/issues/65) |
| Sun on simplified thermal bridges, §5.18.3, Eq. 298 | Splits the length into four vertical quarters. [thermal-bridge-radiation.ts](../src/method/core/solar/thermal-bridge-radiation.ts) | Cooling need and DH: lower here | Isolated in Th-B, less complete in Th-D. The effect can be seen with [`withBbioProfile`](comfort-comparison.md#the-same-for-bbio) and [`withComfortProfile`](comfort-comparison.md), [#66](https://github.com/bartcortooms/libthbce2020/issues/66) |
| Window opening outside the cooling season, §5.13.3.1.2, Eq. 244 | Keeps manual windows closed whenever cooling is not authorised, as printed. The house can then overheat in spring and autumn without any cooling being counted. It also reaches the start of its cooling season weeks earlier, because the heat stays in. `computeModExtManualThB` in [bay-opening.ts](../src/method/core/ventilation/bay-opening.ts) | Cooling need in spring: higher here | Isolated for spring. The effect of the rule can be seen with [`withBbioProfile`](comfort-comparison.md#the-same-for-bbio), [#67](https://github.com/bartcortooms/libthbce2020/issues/67) |
| Windows when people come home, §5.13.3.1, Figure 62, and Eq. 245 | Bbio: starts from shut windows after an absence, as the text gives them. DH and Cep: starts from the position before it (AMB-055). The text has no rule for the return ([AMB-364](interpretations/openings.md)) | Bbio, DH and Cep, in either direction | Certain in the hours: Eq. 345 of the 2012 method fits every hour that we compared, in seven buildings for DH and three for the Bbio. First seen by somebody else, [#443](https://github.com/bartcortooms/libthbce2020/issues/443). The effect can be seen with [`withBbioProfile` and `withComfortProfile`](comfort-comparison.md) |
| Windows opened by hand in the heating season, §5.13.3.1, Eqs. 240 and 243 | DH and Cep: fully open at 27 °C, by a part of the people, as printed ([AMB-530](interpretations/openings.md)) | Cep: about 0.1 % lower here in the electric example house. DH: hardly anything | Likely, from every hour that we compared in one house |
| Start of the cooling season, §4.5.3.3, Eqs. 58–61, §4.6.3.2.1 and Eqs. 82–84 | Counts the whole occupied excess ([AMB-036](interpretations/heat-balance.md)) above the comfort limit of category 1 ([AMB-052](interpretations/seasons.md)). Equation 61 prints a factor that halves it, and Eqs. 82–84 print the excess above the setpoint. `SeasonAuthorizationThB.pushHour` in [season-authorization-thb.ts](../src/method/core/seasonal/season-authorization-thb.ts) | The day cooling starts, so the cooling need and the Cep of cooled homes, in either direction | Chosen from the text alone. For the Bbio, a threshold of 50 °C·h and the excess of the hour before come close to official results, and [`withBbioProfile`](comfort-comparison.md#the-words) can use them. The day can still differ in a home near the limit. The figure of 50 has no source in the text. Version 0.8.0 counted the whole excess above the setpoint, and cooling then started up to weeks too early. Version 0.9.0 counted half of it, [#68](https://github.com/bartcortooms/libthbce2020/issues/68) and [#69](https://github.com/bartcortooms/libthbce2020/issues/69) |
| Window on the limit of two wind sectors, §5.13.3.2.6, Eq. 253 | As printed: it counts in the sector that starts there ([AMB-520](interpretations/openings.md#how-far-a-window-can-open)) | Air through open windows, so DH and cooling need, in a home that air crosses with façades that are not all at right angles | The rules closest to official results turn the limits round. That was reported for one building ([issue 500](https://github.com/bartcortooms/libthbce2020/issues/500)) and fits the hours of two others. It moves the DH of `rset-ad` from 0.2 to 1.5 % below its file, so another difference remains there that we do not know |
| Heat of the lamps, §7.1.3.7 | It warms the rooms in the hour in which the lamps burn. The text names no delay ([AMB-540](interpretations/heat-balance.md#heat-of-the-lamps)) | Temperatures by up to 0.06 K in an hour in which the light changes. It can decide whether windows open or shutters close | The rules closest to official results give this heat one hour later. That is exact in every hour that we compared in one house, and closer in 91 % of the hours in which the light changes in four other buildings |
| Solar factor of windows in DH, §5.10, Eq. 224 | The summer factor all year, as printed ([AMB-541](interpretations/windows.md)) | Sun outside the summer, in homes whose windows have another factor in winter. DH counts in the summer only, so little is left of it | The rules closest to official results take the winter factor outside the adaptive comfort period. It fits 12,067 of the 12,076 hours that decide, in three buildings |
| Hour at which the season changes, §4.6.3 | 9 h legal time, as printed: 7 h UTC in summer time ([AMB-542](interpretations/seasons.md)) | Heating, cooling, shutters and windows for one hour on the day of a change, so hardly anything over the year | The rules closest to official results take 8 h UTC all year. That fits all 247 changes in summer time that we compared |
| Opening height for window airing, §5.13.3.2.3 | Applies the 1.5 m general rule and its exceptions to a declared house, and to a study file ([AMB-238](interpretations/openings.md)). [opening-stack-height.ts](../src/method/core/ventilation/opening-stack-height.ts) | Airflow through open windows, so cooling need and DH | Partly settled. With the rules closest to official results, 1.5 m brings DH closer to the file in four of five groups of flats, in two studies that mark another height as default (the fifth hardly moves). With the published rules DH was already too high there, and gets further away in four of the five. The one study that marks its height as entered follows that height. A third study with a default height gets further away, by 10 to 16 % of DH. It has windows that open towards an unheated space, which the method leaves out: only those on the outdoors count (p. 255). Houses follow the file at every height, against the text at 4 m or less. [Two of our hypotheses](official-results.md) show both effects. A described house takes 1.5 m or the real height from its windows |
| Summer solar factor of opaque walls in Th-D, §5.17.3.3, Eqs. 290–292 | Uses the summer factor during the adaptive comfort period, as printed. [dh-comparison.ts](../src/method/simulation/dh-comparison.ts) | DH, and the cooling addition in Cep: higher here | Isolated, [#70](https://github.com/bartcortooms/libthbce2020/issues/70). One of [our hypotheses](comfort-comparison.md) shows how much this rule weighs, not what the engine does |
| Density of ventilation air, §5.6.3.4, Eqs. 132, 133 and 154–157 (pp. 142 and 155) | Uses the densities that this sheet gives for the air balance, which depend on humidity. The density without humidity of §6.3.3.4.3 (pp. 364–371) serves the fans, ducts and coils of a ventilation unit | DH slightly higher, heating and Cep slightly lower here | Isolated. The text is clear, see [#71](https://github.com/bartcortooms/libthbce2020/issues/71). For homes the calculation closest to official results leaves the humidity out in the Bbio and DH ([AMB-626](interpretations/openings.md#air-inlets-and-leaks)) |
| Shutters worked by hand in summer, Th-D, §5.9.3.6, Table 34 | Applies the table as printed. Since every group has a cooling season in Th-D (the next row), shutters take their summer rows | DH of nine comparisons in four climates, with the [hypotheses](comfort-comparison.md) for the sun on walls and thermal bridges (#66, #70) switched on, in their earlier form with the winter factor for bridges: six within 2 %, with and without airing. Three, one of them without shutters, are 3 to 6 % lower here | Explained by the season. An earlier version of this row used other summer weather than the official series and gave larger differences, [#72](https://github.com/bartcortooms/libthbce2020/issues/72) |
| Cooling season in Th-D, §4.6.3.2, Eqs. 87–90 | Opens it for every group, cooled or not, without any cooling ([AMB-088](interpretations/seasons.md#every-group-has-a-cooling-season-in-th-d-amb-088)). Without it the DH of an automatic control was more than twice as high, and that of manual shutters up to 9 % higher | DH: lower than by the sentence of p. 90 on groups without cooling | Our reading: the text contradicts itself, no official answer known. In the Cep we follow that sentence, and closest to official results homes without cooling have the season there too |
| Windows opened by hand in summer, Th-D, §5.13.3.1, Eqs. 242 and 243, Figure 62, and §13.5.3.4, Eq. 2546 | Raises the temperatures at which windows open and shut with the comfort limit, on the days of the adaptive comfort period ([AMB-048](interpretations/openings.md)). At night windows keep their last position, because the figure holds in the hours 8 to 22 (AMB-042) | DH, in either direction | Certain in the hours: windows follow the setpoint alone, also at night, in every hour that we compared, in seven buildings. The effect can be seen with [`withComfortProfile`](comfort-comparison.md), and [the counts are below](#summer-comfort) |
| Start of ceiling fans on hot days, Th-D, §8.32.3.2.4, Eqs. 1646 and 1647 (p. 998) | Raises the temperature at which a fan starts with the comfort limit, as printed. `prepareDhCeilingFan` in [dh-ceiling-fan.ts](../src/method/core/thermal-model/dh-ceiling-fan.ts) | DH with ceiling fans: higher here | Likely, from [one block of flats](#a-block-of-flats-predicted-first) with fans worked by hand. For a thermostat only somebody else's comparison shows it ([AMB-402](interpretations/fans.md#ceiling-fans)). The text is clear |
| Automatic shutters after a hot day, Th-D, §5.9.3.6, Table 34 | Keeps Figure 44 for the automatic share ([AMB-087](interpretations/shutters.md)). Applying the table to it would lower the DH by 4 to 7 % on our default house | DH: higher here than with the other reading | Open: the text can be read otherwise, no official answer known |
| Automatic Venetian blinds in summer, Th-D, §§5.9.3.6 and 5.10.3.6.2, Figure 46 and Table 34 | Keeps Figure 46 for the automatic share, with closed slats in every hour ([AMB-212](interpretations/shutters.md)). With the summer rows of the season above, such a blind is nearly always down by day | DH lower here than in the files of the one study that we could compare, in all four of its buildings, by 12 to 19 % with windows 1.5 m high. The files leave out the light and wind limits, so ours are assumed | Likely, from one study and from the hourly results of one group in another building ([issue 446](https://github.com/bartcortooms/libthbce2020/issues/446)): slats at 45° and no share of people by Table 34 (`BLIND_AS_IN_BBIO` in the [register](official-results.md#the-differences)). The pages were read again by someone who did not know of the difference, with the same result as here |
| U-value of a window with an automatic Venetian blind, §5.10.3.5.2, Eq. 211 | Gives the window the U-value of a covered one while the blind is down altogether | Bbio: slightly lower here, by about half a percent | Likely, from the same study: the blind does not change the U-value (`BLIND_KEEPS_U_VALUE`) |
| Offices without hot water, §9.24 | Assumes small electric tanks, as printed ([AMB-397](interpretations/offices.md#cep-of-offices)) | Cep of an office without hot water: higher here, by 5 % in the one study | Likely: the file of [one study](#an-office-cep-predicted-first) counts no electricity for hot water, and the heat is not there in DH either (`NO_ASSUMED_HOT_WATER`) |
| Offices on a heat network, §§8.7 to 8.12 | Calculates the pipes, the coil and their heat in the rooms as printed ([AMB-412](interpretations/offices.md#cep-of-offices)) | Heat of the network and Cep of an office: lower here | Suspected from [one study](#more-offices-cep-predicted-first). Its heating need is a little lower here too |
| Rooms of offices that daylight does not reach, or hardly, §7.1.3 | Lets their lamps burn in full while people are there (C2 = 1, p. 495), and divides the daylight of the other rooms once ([AMB-510](interpretations/offices.md#bbio-of-offices)) | Light in the Bbio and the Cep: higher here | Suspected from [three studies](#a-fifth-office-and-light-where-daylight-hardly-reaches), by 18 to 22 % of the light in the Bbio. [Daylight that is divided twice](#daylight-that-is-divided-twice) explains it, in the Bbio, the DH and the Cep, but only half of that rule has a sentence in the text |
| Default standby loss of gas water heaters, Eq. 1123, Table 127 | Applies the default as printed. An entered value replaces it | Hot-water consumption: higher here | Isolated above 10 kW: they count no loss, as [`withEnergyProfile`](comfort-comparison.md#the-words) can do. Entered values give a difference too, of which we do not know the rule, [#74](https://github.com/bartcortooms/libthbce2020/issues/74) |
| Hot water of a gas or wood boiler outside the heating season, §8.19.3.3, Eqs. 1090 and 1092–1098 | As printed: the boiler works on and off at part load, where it loses less ([AMB-314](interpretations/boilers.md)) | Fuel for hot water: 2 to 5 % lower here over the year, all of it outside the heating season | Likely, from [official results](official-results.md): in four studies they fit a boiler at full load for a part of the hour, whose loss for the rest counts as it is ([AMB-381](interpretations/boilers.md)). The effect can be seen with [`withEnergyProfile`](comfort-comparison.md#the-words) |
| Gas boiler behind a shared heat pump, in the same tank, §§8.19.3.3 and 9.14 | As printed: outside the heating season the boiler loses heat only in an hour of work and the one after it ([AMB-227](interpretations/shared-heat-pumps.md)) | Gas for hot water: lower here in two studies, by 10 to 40 % | Open. In one study a boiler that rests warm in every summer hour would explain it, and in the other it would not |
| Two hot water tanks in a row, §9.14, Eqs. 1949–1951 | As printed: a step draws at most a quarter of the smaller tank ([AMB-282](interpretations/shared-heat-pumps.md)) | Cep: about 7 % higher here in the two buildings of one study, whose second tank is the larger one | Likely, from [official results](official-results.md): they fit a quarter of the second tank ([AMB-380](interpretations/shared-heat-pumps.md)). The effect can be seen with [`withEnergyProfile`](comfort-comparison.md#the-words) |
| Annual heat storage with a capacity of its own, §5.21.3.10.2, Eqs. 357–360 | Calculates it as printed, for a capacity that is entered and for the classes light and medium of a study file ([AMB-284](interpretations/heat-balance.md)) | DH: about half in the two zones of one study, with the class medium | Partly explained. With the rule `slow-storage` ([AMB-319](interpretations/heat-balance.md)), which *closest to official results* takes, DH is 0.6 % lower here in one zone, and in the other 95 °C·h against 90. It was found on that study. The mean fits every hour that we compared there. Versions 0.17.0 to 0.20.0 used another one, which fits none. Leaving the storage out gives about a fifth more than the official results |
| Default loss at rest of wood boilers, Eqs. 1074 and 1080, Table 118 | Applies the default as printed, for water 30 K above the air ([AMB-280](interpretations/shared-boilers.md)). A measured value replaces it. A study file with the default gets a note ([AMB-281](interpretations/shared-boilers.md)) | Cep: 75 and 82 % higher here in two buildings of one study | Possible, from [one study](official-results.md): it fits the default of the 2012 method for boilers loaded by hand, at 70 °C. The file may say automatic loading. The effect can be seen with [`withEnergyProfile`](comfort-comparison.md#the-words) ([AMB-339](interpretations/shared-boilers.md)) |
| Room around the tank of a heat-pump water heater, §8.17.3.5.8, Eq. 1770 | Takes 23 °C, as printed | Cep: slightly lower here | Isolated, [#75](https://github.com/bartcortooms/libthbce2020/issues/75) |
| Photovoltaic production, Eqs. 2366–2374 | As printed | Production: slightly higher here | Isolated for one tilt, from [two rules](official-results.md#solar-panels), [#76](https://github.com/bartcortooms/libthbce2020/issues/76) |
| Several equal heat pumps on one tank, §8.23.3, Eq. 1293 | The heating gets the rest of the hour after the hot water, as printed | Cep: the heat pumps heat more here and what stands behind them less. Lower here by 1 to 4 % with gas boilers behind them | Likely, from [official results](official-results.md): they multiply the time of the hot water by the number of machines. Predicted for a building that had no part in finding it, and mostly met |
| Heat pump on outdoor air without a measured value at −7 °C, §8.23.3.3.1.3, Table 151 (p. 763), and §8.23.3.3.2.3, Table 154 | As printed: at −7 °C a machine below 100 kW has 0.50 of its COP at 7 °C | Cep: slightly higher here when it is cold | Likely, from [official results](official-results.md): they fit 0.60, which the tables give for machines above 100 kW ([AMB-720](interpretations/air-to-air.md#cooling)). The effect can be seen with [`withEnergyProfile`](comfort-comparison.md#the-words), [#77](https://github.com/bartcortooms/libthbce2020/issues/77) |
| First day of the heating season, §8.4.3 | As printed: the equipment follows at the start of the next day ([AMB-207](interpretations/seasons.md)) | October heating: slightly lower here | Isolated: they let it follow in the same hour. The effect can be seen with [`withEnergyProfile`](comfort-comparison.md#the-words), [#78](https://github.com/bartcortooms/libthbce2020/issues/78) |
| Heating that restarts before people come back, in DH, §8.5, p. 556, Eqs. 844–846 | No restart in DH. The page applies it only to a calculation of energy use, and DH is none. Cep has it | DH, in either direction: at most 0.02 % in nine cases of offices and teaching. At most 0.3 % in the homes of eleven studies, but 2 % in `rset-j`, whose DH any tiny change moves | Certain in the hours: in four offices and in two groups of flats the heating of DH also starts 2 or 4 hours before people return, as in Cep. We do not follow it, not even closest to official results, because it changes so little and the text is clear |

The cold delivered by an air conditioner is well above the cooling need in the Bbio. That is not a row of this table: the two calculations prescribe different conditions, and [Following a Th-C hour](energy.md#why-is-more-cold-delivered-than-the-bbio-asks-for) shows what each of them adds.

In a few places the library departs from the printed method. The default standby loss of a condensing boiler uses the 2012 correlation, because the printed expression (Eq. 1074) gives implausible losses. A boiler for heating and hot water rests once in an hour, not twice (AMB-098), and gives no more heat than its gas holds (AMB-100). A heat pump that is the only heater keeps the electricity of a restart in the total (AMB-081). The [equipment choices](interpretations/heat-pumps.md) and the reading guide describe both.

These rows come from comparisons on a limited set of cases. They are not a complete list, and none has been confirmed against the engine's own code.

[Which readings do official results fit?](readings-and-results.md) sets the readings of the specification in `spec/` beside this evidence.

## Rules followed as printed, with a doubtful result

In these three places the library does what a printed rule says, or takes one of two readings, and the result is physically doubtful or the text contradicts itself. The library stays as it is until there is enough evidence for a change. The issues have an example, how sure we are, and possible corrections.

| Where | What this library does | Why it is doubtful | Who meets it |
| --- | --- | --- | --- |
| Heat recovery with unequal flows, §6.3.3.4.6.5, Eqs. 512 and 513 | Applies one efficiency to both air streams, whatever their flows. Same file | The fresh air can gain more heat than the stale air contains | Units that supply more air than they extract, by more than 1 / efficiency. Heating and Cep may be too low. [#127](https://github.com/bartcortooms/libthbce2020/issues/127) Official results agree with what the library does |
| Water heater on extracted air, §§8.23 and 8.26, Eqs. 1291 and 1298–1301 | When the air limits the heat, the electricity of full load stays whole. [ecs-only-air-heat-pump.ts](../src/method/core/generation/ecs-only-air-heat-pump.ts) | A machine that takes less heat from the air also uses less electricity. The equations of 2012 let it fall too ([AMB-174](interpretations/water-heaters.md#water-heater-on-extracted-air)) | Machines with little air or a high lowest temperature behind them. In our example the Cep is 0.1 % higher, and 5 % with a lowest temperature of 10 °C. [#261](https://github.com/bartcortooms/libthbce2020/issues/261) |
| Several water heaters on one ventilation unit, §8.26.3.5, Eq. 1453 | Each machine gets all the air of the unit. [extracted-air.ts](../src/method/core/ventilation/extracted-air.ts) | The same air gives its heat more than once. The equation divides the air over the equal machines of one generator only ([AMB-213](interpretations/water-heaters.md#water-heater-on-extracted-air)) | Flats with several of these machines on one unit. In four invented flats the Cep is 1 to 14 % lower than with an equal part of the air for each machine |

### Air between storeys

Equation 138 gives homes no air transfer between storeys, however tall the zone. We compared 47 buildings of 16 studies with their files, among them `rset-q` and `rset-y`. All have a heated zone taller than 3 m.

- **Heating in the Bbio** is lower here in all 47, by 1 to 19 %. With our [hypothesis](comfort-comparison.md#the-same-for-bbio) that air can move between storeys, 44 are within 2 %. The other three are the tallest, above 20 m, and stayed 4 to 5 % lower. The text gives two heights for the leak of the roof above 15 m: Tables 28 and 29 the real one, and the list under them (p. 152) at most 15 m. Since version 0.12.0 the hypothesis takes the real one, and these three are within 1 %. They are of two projects, so this is no test on others.
- **The Bbio** is within 2 % in 24 buildings as published and in 37 with the hypothesis. It gets worse in some. In one study the cooling need is already too high here, and the lower heating need hid part of that.
- **DH** hardly changes on average. The closest calculation takes the rule since version 0.19.0, because the [hourly air flows](https://github.com/bartcortooms/libthbce2020/issues/452) that somebody else calculated for three tall blocks of flats fit it. The counts are not the reason, and below 10 m our studies show no gain ([AMB-366](interpretations/openings.md)).
- **Cep.** Heating in the year of the equipment is a little low by Eq. 138 too, by 1 to 7 % in an earlier trial. In flats the light of halls and stairs hides that in the total. With [the rules that official results seem to follow](official-results.md#cep) each use comes closer, and Cep is within 2 % in all 35 buildings of nine studies.

Somebody else confirmed the hypothesis in the hourly air flows of six groups in three blocks of flats, for the Bbio, Cep and DH ([issue 452](https://github.com/bartcortooms/libthbce2020/issues/452)). All zones there are taller than 14 m, so houses and the start at 3 m are not tested.

Seven more files came later, of five projects that did not help to find this hypothesis. As published, heating is 4 to 13 % lower here. With the hypothesis it is within 2 % in all seven. The Bbio is then within 2.2 % in six. In the seventh it is 4 % higher, because the cooling need is too high here.

The calculation stays as published, because the text is explicit.

## Summer comfort

The count over all studies is in [official results](official-results.md#dh). It takes DH from the study for DH and Cep, but for `rset-f`, and holds 107 values. The counts below are older and stay as they were on their day.

Earlier experiments showed substantial disagreement in DH. The [comparison profiles](comfort-comparison.md) show how much DH depends on opaque solar factors, bridge exposure, ventilation mass flows and tank ambient. Their rules are our own hypotheses and prove nothing about the engine. The summer factor of opaque walls and the sun on thermal bridges work against each other, so a DH that agrees can hide both.

We compared 27 values of DH, from 12 studies, with their files on 27 December 2026. The studies kept aside are not among them. Some helped to find the rules, so this shows how much the rules weigh and does not prove them.

| Calculation | Within 3 % | Within 5 % |
| --- | --- | --- |
| Published | 4 | 9 |
| With the two rules for the sun | 15 | 18 |
| With those and the two for windows | 18 | 23 |

Eight more values belong to a row of houses in four thermal groups, in two editions of one file. They were not used to find the rules for windows. As published all eight are 5 to 9 % higher here. With the two rules for the sun four are within 3 %, and with those for windows too all eight are within 2 %.

Two later projects did not help to find any of these rules. They give four more values: two flats in one zone, and two editions of a block of flats.

| Calculation | Two flats | Block of flats, two editions |
| --- | --- | --- |
| Published | 20 and 30 % higher here | 11 % higher in both |
| With the two rules for the sun | 2 and 5 % lower | within 1 % in both |
| With those and the two for windows | within 3 % in both | 3 and 6 % higher |

So the rules for the sun hold in these files as well. The rules for windows bring the two flats closer and move the block of flats away, so they are less certain than the table above suggests.

Of the 27 values, four stay further than 5 % from their file with all four rules. Two of them are the buildings of the study with automatic Venetian blinds. In several of these studies the settings of the automatic shutters are assumed.

**In real studies two rules explain the difference in DH.** The DH of 29 results in six development studies, houses and flats, was compared with the one in their files. As published, it is 3 to 19 % higher here in four studies, within 3 % in one and 5 to 7 % lower in one. With the [hypotheses](comfort-comparison.md) for the sun on walls and thermal bridges together (`hypotheses:opaque-sun+bridge-sun`), all 29 are within 7 % and 20 within 2 %. The first rule lowers DH in every house. The second raises it, and applies only to bridges that a file describes without an orientation. Automatic shutters of the houses use assumed settings.

The calculation stays as published. Eqs. 291 and 292 give walls the summer factor in the adaptive comfort period, and Eq. 298 shares a bridge without an orientation over four vertical directions. An earlier form of the second hypothesis also gave such bridges the winter factor. Real studies contradict that, so it was taken out. Four of these studies helped to find both rules, so they do not test them. The other two, with one building each, could be read only later. Both are within 2 %, which is a first test and a small one. The [studies kept aside](#studies-kept-aside) can.

The workbook itself can also matter. In H1c the conventional Th-D outdoor temperature is 1.095 K lower than Th-BC outside the heatwave interval. Keep the original values and apply the documented [site correction](climate.md) once.

## Car parks

The light and the fans of a car park follow Annexe III §§10.3 and 10.4 as printed ([AMB-091 and AMB-092](interpretations/flats.md)). **No real study with a ventilated car park has been available**, so the fans rest on the text and on tests with values worked out by hand. The import report says so for such a file.

**Presence detection.** When a file gives hours of detection for a part of the day, the light it prints is that of detection at every hour. A [rule of our own](official-results.md) follows that. The published calculation keeps to the given hours.

## Additional equipment cases

Instantaneous gas water heaters can show material differences in standby fuel. Inspect the [hourly accounts](gas-water.md) before interpreting a total. Integrated backup uses the §9.9.3.2.1 initial temperature of 50 °C at h−1. The earlier reading needed at h−2 by Eq. 1813 uses the same temperature under the library's conventional start. This assumption can affect the first thermostat decision.

## Boundaries

The all-indicator house calculation covers the implemented single-house, single-group service combinations. An unsupported installation, missing product, unmapped service stock or unestablished regulatory election should produce a refusal. Individual equipment support does not imply every possible combination. In particular a reversible air/water machine shared between heating, cooling and domestic hot water has no admitted Th-C calculation here. The selected permit-date scope is documented in [editions.md](editions.md).

The [calculation notes](decisions.md) distinguish source requirements, interpretation choices and measured discrepancies. An equation reference indicates the intended rule. Agreement with a regulatory product requires separate evidence.
