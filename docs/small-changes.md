# When a tiny change moves a result

A wall gets very slightly better, and the DH of the house moves by several percent, perhaps in the wrong direction. This page says why that can happen, in which figures, and how to find out whether it happened to you.

**In short:** the method is full of limits. People open the windows above a certain temperature, a day counts as hot from 26.5 °C, heating stops for good on a certain day. Just below a limit one thing happens, just above it another. Most changes in a house cross no limit, and then the result moves as little as the change. When one is crossed the result jumps, up or down.

It is no error of the calculation, and nothing in it is random: the same house always gives the same result. But a small difference between two houses can be this alone.

## Three kinds

We met this five times, and it was not always the same thing.

| | What happens | Where we met it | How far a result moved |
| --- | --- | --- | --- |
| **1. A limit is crossed once** | A small but real change puts a house on the other side of one limit. The result takes one step | A heat pump that becomes just too small for all rooms (Cep). The day on which heating may restart in spring (Bbio) | Bbio: a point or two |
| **2. A limit is crossed, and the next days follow** | One hour or day on the other side changes what people do afterwards, which changes the temperatures, which crosses other limits | A hot day, and the shutters of the day after (DH) | DH: about 5 % in one building |
| **3. A difference grows by itself** | The windows follow the temperature of the hour before. So a difference as small as a rounding can grow from hour to hour in spring, to about 1 °C | The windows between April and June (DH). The same windows, just before the start of the cooling season (Bbio) | DH: mostly nothing, up to 12 %. Bbio: about 4 points, in few houses |

The last two often come together in one house, and a result alone does not tell them apart. The first kind has an answer that can be explained in one sentence. In the third, the size of the change says nothing about the size of the effect: one part in ten billion can do as much as one in a thousand.

## A hot day, step by step

We added a hot-water loop to one of the studies that we compare (`rset-e`, 16 flats in two zones). Its pipes give about 22 W to each flat, which makes the rooms up to 0.1 °C warmer. More heat should give more discomfort. By the published rules the DH of the first zone went *down*, from 423 to 418 °C·h.

This is 1 August, the day on which it shows best:

| | Without the loop | With the loop |
| --- | --- | --- |
| At 20:00 it is 29.3 °C outside. People shut the windows when it is 3 °C warmer outside than inside (Annexe III, Table 41, pp. 255 to 257) | 3.06 °C warmer: they stay shut | 2.96 °C warmer: they open |
| Highest temperature of the rooms that day | 26.48 °C | 27.5 °C, from the air that comes in |
| Does the day count as hot, from 26.5 °C ([Table 33, p. 181](shading.md))? | No | Yes |
| The day after, 34 °C outside | The shutters are used as usual | They are at least 70 % closed by day, and the rooms stay up to 2 °C cooler |

To check that this is the whole cause, we calculated the building with the loop once more and gave it the hot days of the building without. DH was then 444 °C·h: 21 more than without the loop, as one expects of extra heat. With the rules [closest to official results](official-results.md) the loop added 18.

We also varied the heat that the loop loses, in eleven steps. With the closest rules DH rose at each step. By the published rules it went up and down: 402, 400, 403, 410, 412, 416, 418, 407, 431, 447, 450.

That does not make the closest rules free of jumps, not even here. Without a loop, changes of 0.1 % in the walls, the sun or the airtightness, and of 1 % in the pipes, move the DH of this zone from 406 to 424 by the published rules, and from 363 to 371 with the closest ones. So the step from 423 to 418 is smaller than what such a change can do by itself.

## The five cases

- **The shutters after a hot day** (DH, kind 2). The example above. [Shutters by the hour](shading.md) shows the temperature that decides.
- **The windows in spring** (DH, kind 3). Of 99 values of DH in studies, half moved by less than 0.1 % when a U-value changed by one part in ten million. But 17 moved by more than 0.5 %, and 3 by more than 2 %, up to 8 % ([AMB-217](interpretations/openings.md)). Heavy houses are often among them, but not only those ([How sure a DH is](fast.md)).
- **The start of the cooling season** (Bbio, kinds 2 and 3 together). The windows let a difference grow, and in a house that is close to the limit it decides whether cooling starts now or weeks later. It was 11 plain houses in 896, ten of them in zone H3 without shutters, and only with the rules closest to official results ([Bbio](official-results.md#bbio)). The example of a house of your own in the Atelier stands there too: when the [hour of the season](interpretations/seasons.md#heating-and-cooling-seasons) moved by one, cooling started earlier and its Bbio went from 65.9 to 66.3.
- **The restart of heating in spring** (Bbio, kind 1). A small change moves the restart or the last stop by days or weeks. In the example, a house that moves from 2.0 to 2.2 m in front of its neighbour goes from 38.2 to 40.0 ([AMB-054](interpretations/seasons.md)).
- **An air-to-air unit that is just too small** (Cep, kind 1). Below 1.3 times the need of the main rooms it counts for those rooms only, and electric heaters do the rest ([AMB-112](interpretations/air-to-air.md)).

## How much DH moves in real studies

These figures are of version 0.20.0. Version 0.21.0 changed three rules for windows and the hour in which lamps warm the rooms, and one value of `rset-y` moved by 7 % with the first and back with the second. The trials were not repeated.

We took the 107 values of DH that we [compare with studies](official-results.md#dh) and calculated each again with up to 12 changes, one at a time. No engineer could defend them as different inputs: one U-value by one part in ten million, all U-values of walls, floors and roofs by 0.1 %, and in the same way the sun through the windows, the airtightness and the heat storage, where the file gives it in numbers. The pipes of hot water changed by 1 %. The spread is the highest result less the lowest, as a share of the unchanged one.

| Spread of DH | Published rules | Closest rules |
| --- | ---: | ---: |
| Up to 0.5 % | 62 | 70 |
| 0.5 to 1 % | 20 | 16 |
| 1 to 3 % | 17 | 18 |
| More than 3 % | 8 | 3 |
| Half of the values stay within | 0.4 % | 0.3 % |
| The furthest | 11 % | 7 % |

So DH is steady in most buildings. A few jump, and the closest rules do not prevent it: three values move by more than 3 % with both sets of rules, and five more with the published ones only. The two furthest are in the buildings of `rset-y`.

**Jumps do not explain most of our differences.** With the closest rules, 34 of the 107 values are more than 1 % from their file. In 29 of them the difference is larger than the spread. In the other five a jump could be the cause, but that is no proof: if the spreads are dealt to the buildings at random, about three fit as well. The 29 need another cause, in the rules, in the reading of the files or in what the files do not say. In some studies nearly all values differ in the same direction, which jumps would not do. By the published rules, 98 of the 100 differences over 1 % are larger than the spread.

The spread is what these few changes showed. Others could show more. The figures are those of version 0.20.0. One cause had shown before: heat stored over two weeks followed a wrong mean ([AMB-047](interpretations/heat-balance.md#heat-storage)), and 47 values were then more than 1 % away.

## One study with two answers

`rset-j` is a block of 19 flats with a low DH. In [the count of version 0.27.0](validation.md#how-close-all-of-them-are) it was our largest difference of all homes, 18 % above its file. On 2 January 2027 we calculated it 120 times with the closest rules, once as it is and 119 times with each U-value of the walls changed by at most one part in 100 million. We had written down first what we expected. The results fall in two heaps, with nothing between them. The library can read this file in two ways: with its real machines, and as a study for [DH alone](rsee/dh-cep.md), with simple ones in their place. The first gives 4 % and is what the Atelier shows. The second gave the 18 %. Copies of both fall in the same heaps, so the machines are not the cause. The hours in the table are those of 60 of the 120:

| | The low heap | The high heap | The file |
| --- | --- | --- | --- |
| Results | 22 | 98 | |
| DH against the file | 0.4 % below to 9 % above | 15 to 25 % above | |
| Hours 2 °C or more above the comfort limit | 11 | 13 | 11 |
| Hours 1 °C or more above it | 28 to 32 | 32 to 36 | 28 |
| Hours at or above it | 72 to 78 | 81 to 86 | 67 |

- **One day decides.** On 2 August the rooms reach 26.51 to 26.59 °C in the low heap, and 26.05 to 26.11 °C in the high one. A day is hot from 26.5 °C. So only in the low heap do people close their shutters well the day after: 80 % in the hours when nobody is home, and not 30 %. In the two years that we compared hour by hour, the rooms are then up to 2.4 °C cooler in the evening. DH is lower for three days, and that is nearly all of the distance between the heaps.
- **Two days in June** do the same on a smaller scale, and spread each heap by some points.
- **Where it starts.** The differences grow in the windows from spring on, as in the third kind. In the night before 2 August the windows are then shut in one result and a little open in another.
- **The file looks like the low heap**, in its DH and in its hours 1 and 2 °C above the limit. We checked the site, the heat storage, the windows, their shutters and the ventilation against the file and found no wrong input. Its Bbio agrees. This does not prove that the official program closed the shutters that day.
- **What is left** against the low heap is about 6 % of DH in the middle, and at least five hours just above the limit that the file does not have. We do not know why. Most studies show a few such hours too many.

In which heap a version puts the study says nothing about that version. So do not count this value for or against a rule.

## What to do with it

- **Comparing two houses.** A small difference in DH is real in most houses, and nothing but a jump in some. In four of five values above, tiny changes moved DH by 1 % at most. To know which house you have, do the check below. Or look at the hours: if the two houses differ on a few days only, a limit was crossed.
- **Checking one house.** Calculate it a few times with U-values that differ by 0.1 %. If the results stay together, a small difference means what it says. If they spread, the spread is how sure the figure is.
- **Close to a ceiling.** A result just under a ceiling is not safely under it. That is true of any calculation with this method, and not only of ours.
- **Comparing us with another program.** Two programs that follow the same text can still differ in such a house, because they round differently or read one detail in another way. A rule can only be judged on values that stay put, or on hourly results. So we do not change a rule for one house that moved. Nor is a jump an excuse: [most of our differences](#how-much-dh-moves-in-real-studies) are larger than what a tiny change does.

We do not know whether the official calculation jumps in the same houses as ours. It has the same limits, so it can be expected to jump somewhere.
