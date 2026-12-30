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
| **3. A difference grows by itself** | The windows follow the temperature of the hour before. So a difference as small as a rounding can grow from hour to hour in spring, to about 1 °C | The windows between April and June (DH). The same windows, just before the start of the cooling season (Bbio) | DH: mostly nothing, up to 8 %. Bbio: about 4 points, in few houses |

The first kind has an answer that can be explained in one sentence. In the third, the size of the change says nothing about the size of the effect: one part in ten billion can do as much as one in a thousand.

## A hot day, step by step

We added a hot-water loop to one of the studies that we compare (`rset-e`, 16 flats in two zones). Its pipes give about 22 W to each flat, which makes the rooms up to 0.1 °C warmer. More heat should give more discomfort. By the published rules the DH of the first zone went *down*, from 423 to 418 °C·h.

This is 1 August, the day on which it shows best:

| | Without the loop | With the loop |
| --- | --- | --- |
| At 20:00 it is 29.3 °C outside. People shut the windows when it is 3 °C warmer outside than inside (Annexe III, Table 41, pp. 255 to 257) | 3.06 °C warmer: they stay shut | 2.96 °C warmer: they open |
| Highest temperature of the rooms that day | 26.48 °C | 27.5 °C, from the air that comes in |
| Does the day count as hot, from 26.5 °C ([Table 33, p. 181](shading.md))? | No | Yes |
| The day after, 34 °C outside | The shutters are used as usual | They are at least 70 % closed by day, and the rooms stay up to 2 °C cooler |

To check that this is the whole cause, we calculated the building with the loop once more and gave it the hot days of the building without. DH was then 444 °C·h: 21 more than without the loop, as one expects of extra heat. With the rules [closest to official results](official-results.md) no such limit was in the way, and the loop added 18.

We also varied the heat that the loop loses, in eleven steps. With the closest rules DH rose at each step. By the published rules it went up and down: 402, 400, 403, 410, 412, 416, 418, 407, 431, 447, 450.

## The five cases

- **The shutters after a hot day** (DH, kind 2). The example above. [Shutters by the hour](shading.md) shows the temperature that decides.
- **The windows in spring** (DH, kind 3). Of 99 values of DH in studies, half moved by less than 0.1 % when a U-value changed by one part in ten million. But 17 moved by more than 0.5 %, and 3 by more than 2 %, up to 8 % ([AMB-217](interpretations/openings.md)). Heavy houses are often among them, but not only those ([How sure a DH is](fast.md)).
- **The start of the cooling season** (Bbio, kinds 2 and 3 together). The windows let a difference grow, and in a house that is close to 50 °C·h it decides whether cooling starts now or weeks later. It was 11 plain houses in 896, ten of them in zone H3 without shutters, and only with the rules closest to official results ([Bbio](official-results.md#bbio)).
- **The restart of heating in spring** (Bbio, kind 1). A small change moves the restart or the last stop by days or weeks. In the example, a house that moves from 2.0 to 2.2 m in front of its neighbour goes from 38.2 to 40.0 ([AMB-054](interpretations/seasons.md)).
- **An air-to-air unit that is just too small** (Cep, kind 1). Below 1.3 times the need of the main rooms it counts for those rooms only, and electric heaters do the rest ([AMB-112](interpretations/air-to-air.md)).

## What to do with it

- **Comparing two houses.** A difference of a few °C·h of DH, or of less than 1 %, says nothing by itself. Look at the hours: if the two differ on a few days only, a limit was crossed.
- **Checking one house.** Calculate it a few times with a floor area that differs by 0.1 %. If the results stay together, a small difference means what it says. If they spread, the spread is how sure the figure is.
- **Close to a ceiling.** A result just under a ceiling is not safely under it. That is true of any calculation with this method, and not only of ours.
- **Comparing us with another program.** Two programs that follow the same text can still differ in such a house, because they round differently or read one detail in another way. A rule can only be judged on values that stay put, or on hourly results. So we do not change a rule for one house that moved.

We do not know whether the official calculation jumps in the same houses as ours. It has the same limits, so it can be expected to jump somewhere.
