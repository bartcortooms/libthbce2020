# State of each component

Edition read: the official PDF of Annexe III, consolidated to 19 March 2026, SHA-256 `13c1aad3…`. On 23 December 2026 it was byte for byte the file on the ministry's site. Every formula was read from images of its pages.

**It is not the whole law.** The [order of 4 November 2026](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000055088913) amends Annexe III too, and the ministry's PDF does not contain it yet. According to its title and the trade press it concerns digital radiators, in part 16. We have not read its text, so we cannot confirm that the components below are unaffected.

| Component | Equations | Read blind | Reviewed | Planted errors missed | Implemented blind | Library |
| --- | --- | --- | --- | --- | --- | --- |
| [air-inlets](components/air-inlets.yaml) | 141–146 | One reader, 23 cases | Yes, then corrected | 0 of 216 | Python, agrees | Agrees, except that it refuses a fixed inlet of size 0 |
| [artificial-lighting](components/artificial-lighting.yaml), dwellings only | 781, 784, 786, 789, 790 | One reader, 22 cases | Yes, then corrected | 0 of 1,460 | Python, agrees | Agrees |
| [group-exchanges](components/group-exchanges.yaml) | 311–314, 317, 320, 323–326, 333–345 | One reader, 24 cases | Yes, then corrected | 0 of 366 | Python, agrees (a second program, written from the final version) | Agrees where both calculate; differences in what each refuses |
| [group-gains](components/group-gains.yaml) | 346–352, 372 | One reader, 74 cases | Yes, then corrected | 0 of 553 | Python, agrees | Agrees where both calculate; stricter in three places |
| [group-heat-balance](components/group-heat-balance.yaml) | 361–371 | Two readers | Yes, then corrected | 3 of 1,253 | Rust and Python, agree | Agrees |
| [group-windows](components/group-windows.yaml) | 257–282 | One reader, 14 cases | Yes, then corrected | 0 of 1,003 | Python, agrees | Agrees, but its area of windows by direction follows the print, where the component takes the vertical windows only |
| [hot-water-needs](components/hot-water-needs.yaml), dwellings only | 46, 1682–1694 | One reader, 13 cases | Yes, then corrected | 0 of 401 | Python, agrees | Agrees where both calculate: one house with one emitter |
| [long-heat-storage](components/long-heat-storage.yaml) | 316–332, 353–360 | One reader, 25 cases | Yes, then corrected | 19 of 747 | Python, agrees | Agrees where both calculate. It calculates groups that the component refuses, because the printed formula makes their temperatures run away |
| [opaque-walls](components/opaque-walls.yaml) | 283–297 | One reader, 34 cases | Yes, then corrected | 1 of 1,295 | Python, agrees (a second program, written from the final version) | Agrees on the walls. It counts the hours of the year from 0, so its season of planted walls is one hour later |
| [outdoor-climate](components/outdoor-climate.yaml) | Site values in §3.1.3 (pp. 31–32) and the wind (p. 41), which number no equation | One reader, 20 cases | Yes, then corrected | 0 of 179 | Python, agrees | Agrees within the limits of Table 1, and refuses values outside them, which the component calculates |
| [shading-by-horizon](components/shading-by-horizon.yaml) | §3.2.3.14 and 15, which number no equation | Two readers, 28 cases | Yes, then corrected | 0 of 280 | Python, agrees | Agrees, except that it accepts hour 0 and parts of an hour |
| [shading-by-masks](components/shading-by-masks.yaml), without the horizon by sectors | 19–26 | One reader, 21 cases | Yes, then corrected | 1 of 1,725 | Python, agrees | Agrees where both calculate |
| [sun-and-sky-on-a-surface](components/sun-and-sky-on-a-surface.yaml) | 3–18 | One reader, 43 cases | Yes, then corrected | 0 of 1,120 | Python, agrees | Agrees where both calculate. It refuses negative azimuths, a sun azimuth beyond one turn and any sun below the horizon |
| [thermal-bridges](components/thermal-bridges.yaml) | 299–310 | One reader, 14 cases | Yes, then corrected | 0 of 127 | Python, agrees | Agrees on what it calculates; it has no `H_Th_set_l` or total length |
| [window-heat-and-light](components/window-heat-and-light.yaml) | 206–211, 219–222, 225–237 | One reader, 22 cases | Yes, then corrected | 0 of 4,682 | Python, agrees | Agrees where one function covers the step. A closing ratio of its own for the automatic share is worked out inside its hourly loop, so those cases are not compared. It refuses a window without area |

*Planted errors* are single small changes to a formula or number that change a result. Errors of meaning are harder. See the [journal](JOURNAL.md).