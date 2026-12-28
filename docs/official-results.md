# Where official results differ from the text

The calculation of this library follows the published text. In some places the results in real study files, which certified software wrote, point to another rule. This page lists those places. It says what the text says, what the results suggest, and how sure we are.

**These are our conclusions from results.** We have not seen the code of the official engine. A difference can be a mistake there, a choice that was made on purpose and never reached the text, or a passage that we read wrongly. Results alone cannot tell which.

## The rules with the most support

| Subject | The text, and this library | What official results suggest | How sure | Effect on our example house |
| --- | --- | --- | --- | --- |
| Air between the storeys of a home. §5.6.3.1.4, Eq. 138 | None, however tall the zone | Some, from about 3 m of zone height | High. It explains nearly all of the difference in heating of the Bbio | None: it has one storey. In 47 real buildings our heating was 1 to 19 % too low |
| Windows opened by hand, Bbio. §5.13.3.1.2, Eq. 244 | Only on days in the cooling season | All year | High | Bbio 2.6 points lower |
| Sun on thermal bridges without an orientation. §5.18.3, Eq. 298 | Spread over four vertical directions | As on a horizontal surface | High | Bbio 2.4 points higher, DH 4 % higher |
| Sun on walls and roof, DH. §5.17.3.3, Eqs. 289–292 | Summer solar factor in the adaptive comfort period | Winter solar factor all year | High | DH 7 % lower |
| Windows opened by hand, DH. §5.13.3.1, Eqs. 242 and 243 | They open at a higher temperature after hot days. At night they keep their position | The same temperature all summer, also at night | Medium. Most studies come closer, one block of flats moves away | DH 0.5 % higher. In other homes it can be lower |
| Light of halls and stairs in flats, Cep. §7.2, Eqs. 791–794, and Eq. 2510 | Counted as lighting: about 1.15 kWh for each m² and year | Not counted | High. The files print the light of car parks with the lifts. What they print as lighting leaves no room for halls and stairs in any block of flats we compared | None: it is a house |
| Air between the storeys of a home, Cep. Eq. 138 | None, as for Bbio | The same as for Bbio | Medium. Heating comes closer in most studies and moves away in a few | None: it has one storey |
| Tanks behind a hot water loop, Cep. §9.14, Eq. 1951 | What comes back from the loop mixes with the cold water before both enter the tank | Only the cold water enters. The heat that the loop loses counts as before | Medium. It explains the electricity for hot water in one block of flats, the only one with such a loop that we compared | None: it has no loop |
| Several equal heat pumps on one tank, Cep. §8.23.3, Eq. 1293 | They make hot water first. The heating gets the rest of the hour | The time for hot water is multiplied by the number of machines. Two that are busy for half an hour leave no time for the heating | High. It fits exactly in every hour that we compared, for two machines. In two other buildings, with gas boilers behind two and four machines, the heat pumps then heat less and the boilers more, much closer to the files. For one machine both rules are the same | None: it is electric. The backup heats more, and what is missing comes later |
| Presence detection in a car park, Cep. §10.4.3, Eqs. 2351–2353 | It controls the light in the hours that are given for it. In the others the light burns at full power | It controls the light at every hour, as soon as hours are given | High, for a file that gives the same short hours for every day of the week. The files print the building with its car park and without. That difference fits in every building of two studies. Perhaps the hours in the file mean something else than those of the text | None: it has no car park. In the two studies Cep is 2 to 5 % lower with it |
| Heat pump on outdoor air with unknown performance, Cep. §8.23.3.3.1.3, Table 151 | At −7 °C, a machine below 100 kW has 0.50 of its COP at 7 °C. A larger one has 0.60 | 0.60 for a small machine too | Medium. It fits closely, for one machine in two sizes | None: it is electric. Only homes without measured values for their heat pump are concerned |
| Ceiling fans, DH. §8.32.3.2.4, Eqs. 1646 and 1647 | They start at a higher temperature after hot days | The same temperature all summer | Medium. It fits well, in one building | DH 4 % lower, with one fan |

The rules for windows and fans in DH look alike. In both, the comfort limit that rises after hot days seems to be used to count the discomfort and not to control the equipment.

The effects are for the electric example house with the teaching climate. They do not add up exactly.

[Validation](validation.md#known-differences-from-the-regulatory-engine) has the full list, with smaller differences and those where we see that results differ and do not know the rule.

### Solar panels

Official results have about 1 to 2 % less electricity from panels than this library. Two rules together explain it to within about 0.3 % of the year, for each status of the values and with and without an effect of temperature. We offer no calculation with them, because Cep only counts the part that the building uses itself and hardly changes.

| Subject | The text, and this library | What official results suggest | How sure |
| --- | --- | --- | --- |
| Efficiency of an inverter without a known curve. §12.4.3, case 1 | It rises in a straight line to 90 % at a load of 20 %, and stays there | It is read at the loads that the text lists for a measured curve (5, 10, 25, 50, 75 and 100 %), with straight lines between them. That gives less between 10 and 25 % of load | High |
| Heat that the panel sends to the sky. §12.3.3.1, Eqs. 2369 and 2370 | It depends on the cosine of the tilt in degrees | As if the number of degrees were an angle in radians. The panels then cool less, and give less in warm hours | Medium. Every panel that we could compare has the same tilt |

## Calculate with these rules

`closestToOfficialResults(study)` gives the same study with all these rules. The published method stays the default.

```js
import { closestToOfficialResults, compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const study = compile(house, teachingClimate(siteOf(house)))
const published = await simulate(study)
const closest = await simulate(closestToOfficialResults(study))
```

- **Bbio** takes the first three rules. **DH** takes the bridges, the sun on walls and roof, windows and fans. The report names every rule it used.
- **Cep** takes the first five rules that name it, not the one for a heat pump with unknown performance. It also changes through the cooling that a high DH adds.
- It is an estimate, and never proof of compliance.
- It is made of [the comparison profiles](comfort-comparison.md) and refuses what they refuse, such as vegetated walls.

## How close it comes

### Bbio

We compared 59 buildings of 20 studies with their files on 27 December 2026. The [studies kept aside](validation.md#studies-kept-aside) are not among them. Several editions of one building count more than once.

| 34 buildings of 15 studies | Within 1 % | Within 2 % | Within 5 % |
| --- | ---: | ---: | ---: |
| Published | 4 | 10 | 20 |
| Air between storeys alone | 10 | 23 | 30 |
| All three rules | 27 | 27 | 30 |

Seven of these buildings, of five studies, came after the rules were written down. All seven are within 0.6 % with the three rules, and two of them are within 2 % as published.

**It does not work where a file leaves out the settings of automatic shutters.** These are the other 25 buildings, of five studies. The import then calculates the shutters as if people worked them. With the three rules Bbio is 5 to 14 % too high in all of them. As published, three are within 2 %, because two differences partly cancel out.

### DH

With the rules for the sun and for windows, 18 of 27 values are within 3 % of their file and 23 within 5 %. As published these are 4 and 9. [Validation](validation.md#summer-comfort) has the details, and [the block of flats](validation.md#a-block-of-flats-predicted-first) with ceiling fans.

Many of these studies helped to find the rules, so the counts for DH show how well the rules describe them and not how well they predict another study. New studies can test that: the prediction is made with these rules before their results are read. The [first one](validation.md#another-block-of-flats-dh-predicted-with-the-closest-rules) came out 1.2 % above its file, and 6 % below it as published.

### Cep

We compared 35 buildings of nine studies with their files on 28 December 2026, all that the library can calculate from the file and that are not kept aside. Several editions of one building count more than once.

| 35 buildings of nine studies | Within 1 % | Within 2 % | Within 3 % | Furthest |
| --- | ---: | ---: | ---: | ---: |
| Published | 12 | 22 | 30 | 10 % |
| With the rules for DH and Cep | 24 | 30 | 35 | 3 % |

**A close Cep as published often hides two differences.** In flats the light of halls and stairs makes it higher, and the missing air between storeys makes it lower. In 11 houses of one study our heating was too low and the light of their car park too high.

These studies helped to find the rules, so the counts show how well the rules describe them and not how well they predict another study.
