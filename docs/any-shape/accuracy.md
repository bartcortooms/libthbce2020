# How close the form of the Atelier is

Part of [A house described by its shape](../any-shape.md). The code adds to the example house there.

## How close the form of the Atelier comes to a real study

[Décrire votre maison](../studio/own-house.md#describe-your-own-house) was tried on the new houses of five public tender dossiers, all in mainland France: 16 single houses (A1 to A5 and B2 to B12 of the [imported studies](../rsee/compare.md#houses-from-two-public-tender-dossiers), and one from a printed report) and 18 rows of three or four houses. The answers follow a rule written before any result was calculated: outside dimensions, windows per side, orientation to 45°, rooms, neighbours, and the nearest choice the form offers for insulation, glazing, airtightness and equipment. No answer was changed afterwards. A pair of unlike houses in one zone and five rows with a printed report only were left out. The 16 single houses come from three projects and the 18 rows from three, one of which has both: five in all. The buildings of one project resemble each other, so a median says less than the number of buildings suggests. These are ranges seen, not a margin of error.

The gap is the form less the study, as a share of the study: median, then lowest and highest. The weather is the conventional years. All was calculated again on 24 December 2026, with the shade of the wall around each window, usual junctions, those of a shared wall among them, and usual hot water. The 16 single houses and 7 of the rows have automatic shutters. Their setting is not in the answers, so they have two results, one at each end of what products offer.

| Houses | Bbio | DH | Cep,nr |
| --- | ---: | ---: | ---: |
| 16 single, shutters that close often | −1 % (−15 to +14) | +4 % (−10 to +16) | +18 % (+5 to +30) |
| 16 single, shutters that seldom close | +3 % (−12 to +17) | +51 % (+27 to +70) | +24 % (+11 to +35) |
| 18 rows, automatic ones close often | −15 % (−25 to 0) | +23 % (−6 to +120) | −5 % (−15 to +56) |
| 18 rows, automatic ones seldom close | −14 % (−21 to +2) | +31 % (+15 to +120) | −4 % (−11 to +58) |
| 16 single, only department, dimensions and storeys | +3 % (−14 to +18) | +48 % (+36 to +95) | +15 % (+3 to +39) |

**The range between the two shutter settings is not a guarantee that the study lies inside it.** For DH it held 7 of the 16 single houses and 2 of the 7 rows with automatic shutters, for Bbio 3 and 0, for Cep,nr 0 and 1. Other differences are larger than the setting of the shutters.

**Values were chosen because they are better founded, and not because they come closer.** The door, the shutter boxes and catalogue glazing came first. Then the wall around each window began to shade it, because the method asks for that ([studio](../studio/own-house.md#the-windows-of-a-described-house)). That brought DH closer in the median. For Cep,nr it moved the single houses away, from +18 to +25 % and from +27 to +31 %. Then came the usual junctions. They lose a little less than the former teaching values: every median fell by 1 to 4 points. That is closer for the single houses, except for Bbio when their shutters close often, and further away for the Bbio of the rows. Last came the [usual hot water](../studio/equipment.md#the-hot-water-of-a-described-house) and the pellet stove in houses above 100 m². With them the Cep,nr of the single houses went from +23 to +18 % and from +30 to +24 %. That of the rows went from +1 to −8 %, further away. Each rule was written down before it was calculated. Nothing was changed after a result, with one exception.

**A mistake in the test answers was corrected.** Entrance doors without glass had been counted as windows: 2 m² in most single houses and in the 12 rows of one dossier. Without that mistake alone, the median DH of the rows went from +3 to +22 % when automatic shutters close often and from +18 to +31 % when they seldom do. Their Bbio went from −17 to −18 % and stayed at −17 %, their Cep,nr from −8 to −6 and −5 %. So the earlier DH of the rows looked closer than it was. The table above is without the mistake.

**Then the shared walls of the rows were corrected in two steps, by rules written before.** The library had counted the edge of the floor between the levels along a shared wall, where the method counts none ([AMB-084](../interpretations/walls.md)). Without it the Bbio of a row is lower by 5 % of the study in the median (4 to 6), which is further away. The edges of a shared wall that do count then got [their own coefficients](../studio/own-house.md#the-junctions-of-a-described-house) in place of those of an outdoor wall, which adds 6 % (4 to 6). Together the two change little: 0 to 1 % of Bbio, DH and Cep,nr. The right total came out of two errors that cancelled.

**Then two questions were added.** The table has their answers in it. Left open, they give this:

- **The living room**, for the 5 single houses with a stove. [Published sizes](../studio/equipment.md#the-living-room-around-a-stove) in place of a fixed share lower their Cep,nr by 7 % of the study. Answering lowers it by 1 % more. It stays +20 to +36 % too high.
- **The setback from a joined house**, for the 11 rows that do not stand in line. Answering adds 2 % to their Bbio in the median (1 to 7) and 1 % to their Cep,nr. Their Bbio goes from −19 to −17 %. The furthest one goes from −31 to −25 %. The plans of these rows do not show which house stands in front of which, so a staircase was assumed.

The gap that the page states covers both, answered and left open.

**The same 34 buildings were calculated again on 25 December 2026, before version 0.8.0**, with the same answers. Only Bbio moved, by less than 1 % for each house, because in 0.8.0 [the cooling season could start earlier](../../CHANGELOG.md) (AMB-036). Version 0.9.0 takes that change back, so the table and the page show the figures from before it again. They were not calculated a third time.

**On 28 December 2026 they were calculated in both ways**, by the text and with [the rules closest to official results](../official-results.md), because the page now opens with the second. The answers and the script are the same. The 12 rows of `rset-m` were left out, because that study is [kept aside](../validation.md#studies-kept-aside) now, so 22 buildings remain. With every answer given:

| Houses | Rules | Bbio | DH | Cep,nr |
| --- | --- | ---: | ---: | ---: |
| 16 single, shutters that close often | text | 0 % (−15 to +14) | +6 % (−9 to +18) | +18 % (+5 to +29) |
| | closest | 0 % (−14 to +14) | +6 % (−11 to +19) | +21 % (+6 to +32) |
| 16 single, shutters that seldom close | text | +4 % (−12 to +17) | +53 % (+27 to +72) | +24 % (+11 to +36) |
| | closest | +5 % (−11 to +18) | +57 % (+21 to +78) | +27 % (+13 to +39) |
| 6 rows, both settings | text | −3 % (−10 to +2) | +30 to +123 % | +1 to +59 % |
| | closest | −4 % (−11 to +1) | +30 to +116 % | +2 to +59 % |

A described house does not come closer with the closest rules: what the form does not know of a house weighs more than the rules. The same 3 or 6 houses are above their Bbio ceiling. The page states the widest range of everything measured, these results and the table above together. The closest rules were not measured on the 12 rows, of which some have the lowest Bbio.

**The exception: the status of the hot water machines was corrected after a first measurement had been seen.** At first the median pump counted as one that nobody certified, so the method took 80 % of its COP, and every loss was raised by 10 %. That measurement moved the Cep,nr of the single houses away, to +27 % (+13 to +48) and +34 % (+20 to +54), and left the rows at +1 % (−10 to +69 over both settings). The reason for the correction is in the texts and not in that result: the form describes a house with a usual product, the values are those of certified products, and their certificates are of the kind that the method asks for ([why](../studio/equipment.md#the-hot-water-of-a-described-house)). The corrected rule was written down before the second measurement, which gave the table above, and no value was changed after it. A reader should still know that the first result was known.

**The coefficients of the junctions are published values of usual details**, window sills included ([list and sources](../studio/own-house.md#the-junctions-of-a-described-house)). Most come from an older edition of the Th-U rules, read in an unofficial copy, where they are defaults for each detail. The ridge and the edge of a flat roof keep teaching values of our own. The sills had 0.04 W/(m·K) in all results on this page. Since 31 December 2026, after 0.23.0, they have 0.10, the middle of the published range. That adds 0.5 to 0.9 points of Bbio to three houses of the form, and the 34 buildings were not calculated again: the form is then a little further above the studies that it was above, and closer to the others. The defaults of Annexe IV §5.3 are not used: the text calls them unfavourable, for someone who proves nothing.

- **Under or over the ceiling.** Every study is under all its ceilings. With every answer given, the form agrees for Bbio in 13 or 10 of the 16 single houses, by the setting of the shutters, and in all 18 rows, for DH in all 34, and for Cep,nr in 10 or 9 single houses and 14 rows. Every disagreement is the form saying “over”. Ten of the 16 single studies are within 5 % of their Bbio ceiling, so a small gap changes the verdict.
- **The open weather of the page** changed the Bbio gap little when it was tried, before the door and all that followed, by 2 to 3 points in the median.
- **The three first questions** seem about as close for Bbio as all of them. That is chance: the ceilings also move by 11 % in the median, because the assumed area is larger than the real one.

### Where the Bbio gap comes from

The 15 importable single houses were changed from the study to the form one group of values at a time. The form was then still without a door, shutter boxes, catalogue glazing, the shade of the wall around a window, usual junctions and automatic shutters, so these steps do not add up to the gaps above. Each step is a share of the Bbio of the study. The order matters, since the effects are not independent.

| Step | Change of Bbio, median and range |
| --- | ---: |
| The import itself, with the shutter settings of [that comparison](../rsee/compare.md#houses-from-two-public-tender-dossiers) | 0 % (−1 to 0) from the study |
| The shape of the form: a full upper floor, no garage, no roof window, a shutter on every window | +13 % (0 to +19) |
| Walls at the nearest choice, without doors and shutter boxes | −11 % (−17 to −7) |
| Assumed thermal bridges | +7 % (+3 to +11) |
| Assumed solar factors and daylight of the glazing | −17 % (−20 to −16) |
| Manual shutters in place of automatic ones | +25 % (+20 to +30) |
| Airtightness at the nearest choice | −4 % (−4 to +5) |
| U-value of the glazing, airflow, roof and slab, inertia | 1 % or less in the median; roof and slab −11 to +6 |

**The total is small because large differences cancel.** Correcting one alone can make the result worse: with the true shutters only, the median went from +8 % to −16 %. With every value true except the shape, 11 % remains (0 to +15), and it is largest where the real upper floor is smaller than the ground floor.

**The rows were taken apart in the same way on 25 December 2026**, with version 0.7.0 and the form as it is now. That could be done for 16 of the 18. The library agrees with these studies within about 1 % of their Bbio when it calculates what they declare, so the gap lies in the description.

Those that stand in line are 3 % too low in the median and those that do not 17 %, also with their setback answered. But all 11 that do not stand in line belong to one project, and its one row in line is much too low as well. So standing in line is not what separates them: the project is. For the rows of that project:

- **The junctions** are the largest part, 12 % of the Bbio of the study in the median, and most of that lies along the shared walls. The study declares coefficients there of two to three times ours, for the houses on both sides of the wall. We do not know whether its walls are built in a way that asks for them. The form keeps its [published values](../studio/own-house.md#the-junctions-of-a-described-house).
- **The windows with the entrance doors, the airtightness and the airflow** also make the form too low, each by less.
- **The slab and the outdoor walls** work the other way: the form loses more through them than the study.

### What is not known

- **DH and Cep were not split in steps.** The import carries no equipment. With the glazing of the study the DH gap falls from +59 to +39 % (A) and from +72 to +42 % (B). The setting of automatic shutters alone moves DH by 78 % of the study in the median of the single houses, so without it no closer figure can be given.
- **Hot water** alone still adds 8 to 14 % of the Cep,nr of the study to the imported single houses. The form has a usual certified machine. What is left of this gap was not split further.
- **When the tank heats** matters as much. The gaps above have the answer of the study, and 28 of the 34 studies restrict the hours. Left at the assumed “at any time”, the median Cep,nr is +28 or +33 % for the single houses and +2 or +3 % for the rows, and one row reaches +70 %. That is why hours nobody gave stay open on the page: it calculates the night and the afternoon as well, and its precision only holds for hours that are given.
- **The five houses with a pellet stove** now keep it in the form. Their electric panels do more of the heating than in the studies: that adds 20 to 29 % of the Cep,nr of the study.
- **The rows** are too low mainly in one project ([above](#where-the-bbio-gap-comes-from)). Whether other rows whose houses do not stand in line would be as far cannot be said from it. The junctions of its shared walls are the open question.
- **A drawn plan** came after these comparisons, which use the areas by side. The plan takes the lengths, the size and the place of each window, the door, a smaller upper floor and a garage. How much closer it comes to the studies is not measured yet.
- **What the form lacks** for these 34 buildings: an upper floor smaller than the ground floor (19, judged by the areas; the plan has it since, the questions do not ask it), an unheated space against a wall (12; the plan has a garage since), roof windows (7; the plan has them since).
