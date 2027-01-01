# Your own house in the Atelier

Part of [Residential studio](../studio.md).

## Describe your own house

**Votre maison · Your house**, next to the example, opens **Décrire votre maison · Describe your house**. Its plan and its questions take the place of the picture, with the settings beside them. **Voir les résultats · See the results** ends it, and **Modifier la description · Edit the description** behind the arrow beside the houses opens it again, as does the number of assumed values under a headline that concludes. On a computer the house stands under its plan, drawn from the answers alone, so a storey, a roof or a window is seen before its year is calculated. It serves someone who has decided the shape and not the insulation or the equipment, and someone who has finished.

- **A figure is there before the first answer.** Every question has an assumed value and says so. An answer replaces it, and the word goes. An emptied number is assumed again. The top of the description and the list count what is still assumed.
- **Three questions come first**: department, outside dimensions, storeys. Four folded parts hold the rest: orientation, shape and roof; windows, neighbours on each side and noise; shutters and hot water; area, rooms and altitude. Insulation and the other equipment are the settings beside them, and are asked nowhere else: each row says whether its value is assumed, and a choice decides it.
- **The plan can be drawn.** See [Draw the plan](plan.md#draw-the-plan).
- **What is not decided gives a range.** Each open setting is calculated at every choice, then the best of all together and the worst of all together. Both ends are calculated years. The hours of the hot water tank count in the same way ([the hot water of a described house](equipment.md#the-hot-water-of-a-described-house)).
- **Automatic shutters give a range, never one figure.** They close by a light and a temperature that somebody sets, the method has no usual value for them, and a visitor rarely knows them. The house is calculated at both ends of what products offer: 10 000 lux and 24 °C, or 80 000 lux and 26 °C. The tabs, the list of choices and the answer to a trial give the lowest and the highest. The headline says so when the setting decides whether a ceiling is exceeded. The pictures and the accounts can only show one year: they show shutters that close often, and say it.
- **How far it can be is said under the figures.** Against [real studies](../any-shape/accuracy.md#how-close-the-form-of-the-atelier-comes-to-a-real-study) of houses described this way, the Bbio was from 31 % too low to 18 % too high, the DH from 11 % too low to 123 % too high, and the Cep,nr from 19 % too low to 59 % too high. That covers [both calculations](page.md#two-calculations) of the page. All of them meet their Bbio ceiling, and the page put 3 to 6 of them above it. The page reads these figures from `compared` in `own.ts`.
- **The headline concludes by the same numbers.** The study of the house could be anywhere in that gap. A ceiling is passed or met only when every calculated year of the house, and every study in reach of those years, is on the same side of it. Otherwise the headline says **trop proche du plafond pour conclure · too close to the ceiling to conclude**, or **trop tôt pour dire si la maison respecte ses plafonds · too early to say if the house stays under its ceilings** while the open settings alone put the house on both sides. **Préciser l’estimation · Improve the estimate** then opens the open setting that moves those ceilings most, and after it the next one. A question that is left without an answer comes back at the end. Beside its choices one line gives the range (under them on a computer, above them on a phone), and after the answer the range before it as well. It says so when the answer did not make it narrower. Its figure is the one on screen where the question moves that one, and otherwise the undecided figure that it moves most. **Je ne sais pas, question suivante · I don’t know, next question** keeps the assumed value, which still counts as assumed. Near a ceiling there is no such button, because more answers would not settle it. The tabs say the same of each figure. While the open settings can still move the house across a ceiling, or their years are not all calculated, a tab says where it stands as described: **pour l’instant au-dessus du plafond · for now above the ceiling**, or under it. **Sous ou au-dessus du plafond · Under or above the ceiling** is left for a figure too close to say even that. A house far from its ceiling is never called close to it because one that it could still become is: that is undecided too. Cep is taken to be as far as Cep,nr, which is the one that was compared.
- **An answer is not a trial.** It changes the house and the one it is compared with. While the house is described, a setting is an answer too. Beside the pictures it makes [a variant](changes.md#variants-of-a-house).

| Question | What it can be | What the calculation does with it |
| --- | --- | --- |
| Department | The 96 of mainland France | Its zone, with the weather and the site of that zone's station |
| Altitude | Up to 400 m, 400 to 800 m, above 800 m | The three classes of the method |
| A noisy road, railway or airport nearby | No (BR1), at a distance (BR2), very near (BR3) | How far people open the windows, and some ceilings ([below](#a-noisy-road-railway-or-airport)). Until it is answered BR1 is assumed |
| Shape | A rectangle or an L here, any outline with right angles on the plan. Sides of 5 to 20 m outside | Walls of 35 cm until the [plan](plan.md#draw-the-plan) says otherwise, areas and junctions from [`measureShape`](../any-shape.md) |
| Storeys | One, a full upper floor, or rooms under the slopes | Rooms under the slopes: a rectangle, a front that faces a cardinal point, a knee wall of 1 m. Roof windows are placed on the plan |
| Roof | Flat, or pitched over an unheated attic | |
| Windows | An area for each side, or drawn on the plan | Spread evenly over the walls and floors of that side, and never more than they take |
| Setback, for each side with a joined house | 0 m at first, up to the length of that side less 1 m, and then **en retrait · set back** or **en avant · in front** | The wall past the other house is an outdoor wall, and the part of that house that stands out shades the windows beside it ([below](#a-joined-house-that-is-not-in-line)) |
| Beside each side | Nothing, a joined house, a house or trees at a distance | A party wall loses nothing, only its edges do. A house of 7 m or trees of 8 m, bare in winter, hide part of the sky |
| Shutters | None, by hand, motorised, automatic | A motor changes how often people close them. Automatic ones are calculated at both ends of their setting |
| Hot water | The heat pump of the heating, a heat pump water heater on outside or extracted air, an electric tank, gas | Tanks of 200 L. While the heating is only assumed, it follows the answer: gas is then a boiler for both |
| Colour of the walls, and of the roof over heated rooms | Light, medium, dark, black | Medium walls and a light roof |
| When the tank heats | At any time, at night from 0 to 5 h, in the afternoon from 11 to 17 h | The three programmes of the method (Annexe III, Eqs. 1810 to 1812). Not asked for the heat pump water heater, nor for an electric tank above 100 m²: a few hours a day may leave them cold, and the calculation then stops ([the hot water of a described house](equipment.md#the-hot-water-of-a-described-house)) |
| Not asked, and said in the form | | Glazing with Sw 0.54 and TLw 0.67, reduced by the wall around it ([below](#the-windows-of-a-described-house)), an entrance door of 1.94 m² with Ud 1.1, and a box of 30 cm with Uc 0.8 above each window that has a shutter. Usual junctions ([below](#the-junctions-of-a-described-house)). The door, the boxes and the edges of the windows are averaged into the U of the walls |
| Rooms | Two to seven main rooms, one or two bathrooms, up to two separate WCs | The air flow, the assessed ventilation, the rooms around a stove |
| Living room, only with a stove or [one air unit](equipment.md#one-unit-in-the-living-room) | From 10 m² to what the other rooms leave of the ground floor, 100 m² at most | The stove heats this room alone, and the others with the electric panels ([the living room around a stove](equipment.md#the-living-room-around-a-stove)) |
| Bathrooms, rooms with their heaters alone, power the living room needs in the cold: only with one air unit | In m² and in W, within what the floors hold | The rooms around the unit, and whether it helps to heat them ([one unit in the living room](equipment.md#one-unit-in-the-living-room)) |

### The windows of a described house

A catalogue gives Sw and TLw of a window by itself. The example houses declare theirs as installed, so they need no correction. The form takes catalogue values, and [`own-glass.ts`](../../examples/studio/own-glass.ts) reduces them for each size and orientation of window, as Annexe IV asks: Formulas 173 to 176 with Tables 28 to 30 and 39 for the sun, Formulas 210, 211 and 216 with Tables 43 to 45 and 52 for the light. The glazing is assumed 0.20 m behind the face of the wall, and in proportion in a wall of less than 35 cm. In winter a window of 1.3 × 1.2 m keeps 75 % of its Sw to the south and 65 % to the north, one of 3.2 × 2.1 m keeps 89 % and 81 %. Beside an inside corner the library puts the reveal in the hourly shade ([AMB-095](../interpretations/windows.md)). One limit: every size has the Sw and TLw of one catalogue window, because no source gives the share of the frame by size.

**Old windows.** Uw goes up to 6.2 W/(m²·K), bare and behind a closed shutter. That is a casement window with single glazing (Ug 5.8) in a metal frame without a thermal break, the highest value of Table IV in booklet 3 of the [rules Th-U Ex](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/thu-ex_5_fascicules.pdf) for existing buildings (28 March 2008). Under the exact value three old windows can be taken with one click: this one, single glazing in wood (4.7, Table VIII, wood of 0.18 W/(m·K)) and old double glazing in metal (4.5, Table IV, Ug 2.8). They are no choices of the list, because the list also gives the ends of what somebody does not know yet about a house. The booklet gives no share of the sun or of the light for them, so those stay the ones of recent double glazing, and the page says so there. Single glazing lets in a little more, so the sun of winter and the heat of summer are then a little too low. A shutter adds the same resistance as before, 0.14 m²·K/W.

**Windows of several kinds.** A house in which some windows were replaced has old and new ones. The plan takes [up to three kinds](plan.md), so that somebody can ask what replacing only the worst ones would bring. The setting for the glazing changes A, says so, and has the Uw of B and C under its exact values. Another Uw for B is a change like any other: it makes a variant and is compared. Each kind has its own closed value, from the same resistance of the shutter. Without an Sw or a TLw a kind has those of A, and the plan says which. A Uw goes from 0.7 to 6.2, as for A. An Sw or a TLw goes from 0.1 to 0.9, which are limits of our own.

A variant that only has another Uw for B keeps that alone, so a wall that is corrected in the house reaches it. In the comparison each kind has a line, and the windows that have another kind than in the house have one too. The kinds are written in the text of the plan ([`panes.ts`](../../examples/studio/panes.ts)). A house without them is written as before. The gbXML and RSEE files get the values of each window.

**Roof windows** are placed on the plan only. They take the values of one ordinary product, by the Th-Bat rules, from the [Document Technique d'Application 6/13-2118](https://cdn.chausson.fr/catalog-document/7e17994d-1d33-46c3-9304-eaec51322f20/dta-ggu-6-13-2118.pdf) of the VELUX GGU (Tables 5 to 8, glazing 76, standard installation, for 1.14 × 1.40 m).

| | Bare | With a roller shutter |
| --- | --- | --- |
| Uw upright and laid flat, W/(m²·K) | 1.3 and 1.8 | 1.1 and 1.4 |
| Sw1 and Sw2 in winter | 0.14 and 0.07 | 0.01 and 0.01 |
| Sw1 and Sw2 in summer | 0.14 and 0.08 | 0.01 and 0.03 |
| TLw | 0.43 | 0 |

The document is older than the product sold today. The [price list of July 2026](https://contenthub.velux.com/api/public/content/5fad4-b4b99-45468_downloadOriginal) gives this glazing Uw from 1.1 to 1.3 and Sw from 0.20 to 0.23, so the values still hold. The first size, 0.78 × 0.98 m, comes from its list. The values stay the same when the glazing of the other windows is changed.

The roof takes nothing from the sun of such a window, and its thickness takes light ([AMB-097](../interpretations/windows.md)). Three things are **assumptions of the form**: a roof as thick as the walls, 0.35 m; an opening of 40 % of the window, which Table 44 of Annexe III gives for one that tilts by 15°, because it has no pivoting window; and no thermal bridge around it, because no published value was found.

### The floors of a described house

A new house has insulation under its slab, and thermal breaks where the floor between its levels meets the outer walls. An older one often has neither, and then loses much more. So the list asks both, of a described house only:

- **Isolation du sol · Ground floor insulation** is the thermal resistance R of what lies under the floor on the ground: none (0.1 m²·K/W, the concrete itself), low (2), usual (4.49, as in the example houses) or high (6.5), or any value from 0.1 to 8. Below 0.5 the junction with the walls is that of a floor without insulation. A floor over the garage is taken as well insulated as the slab. The three words other than usual stand for **values of our own**.
- **Ponts thermiques · Thermal bridges** has a choice for the edge of the floor between two levels: with thermal breaks or without. It is asked of a house of two levels, unless its construction is light: its floor is then of timber. [Every junction](#the-junctions-of-a-described-house) stands under that choice with its own value.

Both count as assumed until somebody answers. A file of before these settings opens with the values that every house had then, 4.49 and 0.26, and with two assumed values more.

### The junctions of a described house

Heat escapes where walls, floors and roof meet. The form does not ask how these places are built. It takes a usual detail for each, and [`own-junctions.ts`](../../examples/studio/own-junctions.ts) holds the values with their sources.

The setting **Ponts thermiques · Thermal bridges** gives their losses together, in W/K, for every described house. Under *Valeur exacte · Exact value* each junction has its length, its ψ, its loss and its source, and below them stands the ratio ψ of Annexe IV: the total over the living area. A ψ can be typed, from 0 to 1.5, and from 0.1 to 1 for the edge of a heavy upper floor. An empty field gives the usual value back. The lengths follow the plan. Under a light floor that somebody gave a ψ, the edges that take their value from it follow. A saved house holds only the values that differ from the usual ones, so an older file or link gives the same figures.

The page also says what article 22 of the [order of 4 August 2021](https://aida.ineris.fr/reglementation/arrete-040821-relatif-exigences-performance-energetique-environnementale) asks: more than 15 °C in winter on every inside face, or a ratio ψ of at most 0.33 W/(m²·K) together with a mean ψ of at most 0.6 W/(m·K) at the edges of upper floors. It does not judge the house by it.

The values below are for insulation inside. [Walls insulated on the outside](#walls-insulated-on-the-outside) have others.

| Junction | ψ, W/(m·K) | Detail | Source |
| --- | ---: | --- | --- |
| Wall and ground slab | 0.16 | Insulation at the edge of a slab of 15 cm: 0.12 to 0.20 | Th-U 5/5, p. 11 |
| The same, with a slab that has no insulation | 0.31 | Walls insulated inside, nothing under the slab | 3CL-DPE 2021, §3.4.1 |
| Wall and floor between levels | 0.26 | Beams and blocks with thermal breaks: 0.22 to 0.30 | Avis Technique 3.1/16-886_V3, tables 1 and 2 |
| The same, without thermal breaks | 0.75 | A concrete floor that runs into the walls: 0.72 to 0.78 | Th-U 5/5, p. 47 |
| The same, light or very light construction | 0.16 | Light floor of 20 to 30 cm: 0.13 to 0.19 | Th-U 5/5, p. 48 |
| Wall and light ceiling or slope | 0.04 and 0.07 | Along the eaves and along a gable, averaged by length | Th-U 5/5, p. 58 |
| Outside corner | 0.02 | Any wall insulated inside | Th-U 5/5, p. 70 |
| Inside corner | 0.16 | By the insulation of the wall: 0.14 to 0.18 | Th-U 5/5, p. 70 |
| Window sill | 0.10 | All details of the page for masonry, by the fixing and the insulation behind the sill: 0 to 0.20. Until 31 December 2026 the form took 0.04, one good detail, by mistake | Th-U 5/5, p. 78 |
| Lintel and jambs | 0 | Window in line with the insulation | Th-U 5/5, p. 79 |
| Shared wall and front | 0.195 | Half of 0.39, masonry of 20 cm on masonry: 0.36 to 0.41 | Th-U 5/5, p. 72 |
| Shared wall and light ceiling under an attic | 0.11 | Half of 0.215, between a wall that stops under the ceiling (0.05) and one that rises into the attic (0.38) | Th-U 5/5, p. 67 |
| Shared wall and slope, or flat roof | 0.025 and 0.01 | Half of 0.05 and 0.02, the wall stops under it | Th-U 5/5, pp. 67 and 66 |
| Shared wall that goes on past the other house | 0.13 | The house of that wall: 55 % of 0.36 where its insulation stops, 20 % of 0.33 where it goes on for 40 cm, the middle | Th-U 5/5, p. 74 |
| Front that ends against the other house | 0.21 | The house of that front: 45 % and 80 % of the same | Th-U 5/5, p. 74 |
| Shared wall and ground slab | 0.16 | That of an outdoor wall, **no source used** for this place | |
| Ridge | 0.05 | **Our own teaching value**, no source found | |
| Edge of a flat roof | 0.18 | **Our own teaching value**, that of the example house | |
| Drawn house: wall and lower roof | 0.04 and 0.07, or 0.18 | As for the main roof, by the eaves and the ends of the lower slopes, or a flat roof | As above |
| Drawn house: foot of an upper wall on the ceiling below | 0.26 or 0.16 | Taken like the floor between the levels, no source found for this place | As above |
| Drawn house: top and foot of the wall between open rooms and the attic | 0.07 | **Our own choice**, taken like a gable | |
| Drawn house: edge of the garage on the wall | 0.05 | **Our own teaching value**, no source found | |
| Drawn house: edge of the sunspace on the wall | 0.05 | **Our own choice**, taken like the edge of the garage | |
| Drawn house: sunspace | U 2.0. Solar and light factors 0.50 and 0.60 for the sides, 0.45 and 0.55 for the roof, and 0.10 with outside blinds. 30 % of the sides opens, over a height of 1.50 m. Floor U 0.50, roof 8° | **Our own values** for double glazing in frames with a thermal break, no source found | |
| Drawn house: pergola | What its cover lets through of the sun and of the light, and the share that is holes: slats 0.40 and 0.40, a cloth 0.15 and 0.05, plants in leaf 0.10 and 0.10. The tables of the method end at 0.20, so slats count as that | **Our own values**, no source found | |
| Drawn house: edge of the floor over the garage | That of the wall and the ground slab | **Our own choice**, no source found for this place | |

The lengths of eaves and gables come from the floor under each roof as it is drawn: an upper floor of its own shape has its own gables.

**How they were chosen.** The details come from the [solution for single houses](https://www.ecologie.gouv.fr/sites/default/files/documents/dgaln_solution_technique_maison_individuelle-2.pdf) that the ministry approved in 2008 (pp. 6 and 7), without those it gives no points. Where the form does not know a dimension, the value is the middle of the published range. A legal limit is never taken as a usual value, nor are the defaults of Annexe IV §5.3, which the text calls unfavourable. No study of a real house was used to choose.

**A wall shared with a joined house** is taken as one wall of masonry, 20 cm thick, and each house counts half of its junctions, as Annexe IV §5.3 divides them (ψ1 = ψ2 = 0.5 ψ). The ministry's [examples of acoustic solutions](https://www.ecologie.gouv.fr/sites/default/files/documents/dgaln_exemples_de_solutions_acoustiques_janvier_2014.pdf) of 2014 show a single wall in solutions 12, 13 and 15 for terraced houses, and two leaves with 3 cm of soft material between them in solution 14. We found no source that says which is more common, and Th-U gives no coefficient for two leaves. For the slab on the ground it has no cross wall. Only the default of Annexe IV §5.3 exists there (0.24, so 0.12 for each house), and defaults are not used here. The floor between the levels loses nothing along the shared wall.

**What the sources are worth.** Th-U 5/5 is an older edition of the rules (*Règles Th-U, fascicule 5/5, Ponts thermiques*, 2001, for the regulation of 2000), read in an [unofficial copy](http://goldfinger.007.free.fr/RT2000/Th-U/Regles%20TH-U%205_5.pdf). Its values are defaults too, but one for each detail and thickness. The [Avis Technique](https://www.rector.fr/wp-inside/uploads/2022/12/atec-rupteurs-thermomax-thermosten-3-1-16-8868_v3.pdf) covers the products of one maker. The ministry's list says which details are accepted and not how common they are. A floor between levels without thermal breaks (0.72 to 0.78, Th-U 5/5, p. 47) would exceed the 0.6 that [article 22](https://aida.ineris.fr/reglementation/arrete-040821-relatif-exigences-performance-energetique-environnementale) allows on average.

### Walls insulated on the outside

**Place de l’isolant des murs · Place of the wall insulation** stands under the insulation of the walls, for a described house of masonry: *côté intérieur · on the inside*, which is assumed, or *côté extérieur · on the outside*. The U of the walls, their thickness and colour, the outer dimensions and so the living area stay. A ψ that the visitor gave stays too. A file of before this setting opens with the inside, as one assumed value more. What changes ([wall-side.ts](../../examples/studio/wall-side.ts)):

| What | Inside | Outside | Detail outside | Source |
| --- | ---: | ---: | --- | --- |
| Wall and ground slab | 0.16 | 0.28 | Insulating break at the edge of the slab, near ground level, masonry below: 0.16 to 0.40 by how far down the insulation goes | Th-U 5/5, p. 13 |
| Wall and floor between levels | 0.26 or 0.75 | 0.07 | Floor of 16 to 20 cm: 0.06 to 0.07. The insulation passes in front, so nobody is asked about thermal breaks | Th-U 5/5, p. 48 |
| Eaves and gable, light ceiling | 0.04 and 0.07 | 0.05 and 0.30 | The masonry of the gable goes on into the attic: 0.29 to 0.31 | Th-U 5/5, p. 60 |
| Outside corner | 0.02 | 0.11 | 0.15 at R 2, less 0.04 at R 3. It stays above zero | Th-U 5/5, p. 71 |
| Inside corner | 0.16 | 0.03 | | Th-U 5/5, p. 71 |
| Foot of an upper wall on the ceiling below | 0.26 | 0.03 | Heavy floor | Th-U 5/5, p. 65 |
| Shared wall and front, each house | 0.195 | 0.03 | Half of 0.06, shared wall of 20 cm | Th-U 5/5, p. 73 |
| The same, where one house stands out | 0.13 and 0.21 | 0.03 | **Our own choice**: that of two houses in line, p. 74 has insulation inside only | |
| Edge of a flat roof | 0.18 | 0.18 | **Our own teaching value**, for a parapet insulated all round. A bare one has 0.77 | (Th-U 5/5, p. 59) |
| Window sill | 0.10 | 0.20 | All details for masonry at R 3: 0.10 to 0.29 | Th-U 5/5, p. 80 |
| Lintel, jambs | 0 | 0.05, 0.03 | Window at the outer face of the masonry. All positions: 0 to 0.11, and 0 to 0.09 | Th-U 5/5, p. 81 |
| From the outer face to the glass | 20 cm | 15 cm | **Our assumption**, in a wall of 35 cm: the same window behind the insulation and its render | |
| Inertia | class 3 | class 4 | 5 points for the wall in place of 1 | Annexe IV §6.4.1.2.4 |

The ridge, the edges of a garage and a sunspace and the wall towards the attic keep the values above. For a garage that supposes that the insulation goes on behind its wall, and we have no source. An uninsulated slab keeps 0.31. The tables go by the resistance of the insulation up to R 3 and end there, so a better insulated wall has the value of R 3. Below R 2 in the walls or 1.4 under the slab the list of junctions says that the values are less certain, for either side. No value is below zero: the method gives ψ from zero up (Annexe III §5.19.2), and the page refuses another.

**The inertia follows while it is assumed.** A wall of masonry has 5 points on the side of the rooms and 1 behind insulation, where there is more than 0.9 m² of wall for each m² of floor (Annexe IV, Table 97). Medium is 9 to 12 points and heavy 13 to 18 (Table 100), so those 4 points make every medium class a heavy one. With less wall the difference is 3 points, and a house of 9 points stays medium. The page says that the class changes and can put it back. An inertia that the visitor chose stays, and the page says that one class more is usual.

**It is not always better.** In our house of two storeys with the usual answers, the junctions and the edges of the windows let out more than with insulation inside and thermal breaks. The heavier construction then lowers the DH, and whether the Bbio falls depends on the climate:

| Zone, closest to official results | Bbio inside | Bbio outside | DH inside | DH outside |
| --- | ---: | ---: | ---: | ---: |
| H1a | 66.7 | 68.3 | 652 | 556 |
| H2b | 64.7 | 63.9 | 685 | 513 |
| H3 | 73.4 | 62.7 | 1342 | 1136 |

**With one storey it is usually worse in winter.** The edge of the floor between levels is the junction where insulation outside saves most, and such a house has none. Its slab, gables, corners and windows all lose more. A drawn plan of 68 m² with 8 corners (H2b) loses 18 W/K along its junctions in place of 9, and 2.5 W/K more at the edges of its windows. Its Bbio goes from 87.6 to 96.6 with the heavier construction. The slab counts for most, and its value depends on how far down the insulation goes: 0.16 to 0.40.

**The page says why**, with the setting and under the [table of changes](changes.md#the-effect-of-each-change) ([side-reason.ts](../../examples/studio/side-reason.ts)): what the junctions lose on either side and where the difference is largest, when they lose more outside, and that there is no upper floor, when there is none. It also gives the Bbio at both ends of the range for the slab, by the fast calculation, and says whether that can turn the result. Closest to official results, in H2b with the usual answers:

| House | Bbio inside | Outside, slab at 0.16 | Outside, slab at 0.40 |
| --- | ---: | ---: | ---: |
| Two storeys, 115 m² | 64.7 | 61.1 | 66.4 |
| One storey, 89 m² | 67.1 | 68.3 | 77.8 |
| The drawn plan of 68 m² | 87.6 | 90.5 | 103.1 |

So one storey loses at either end here, and for two storeys this detail decides.

Without thermal breaks the same house has a Bbio of 76.7 in H2b. The sentence beside the choice is written from the two years on screen.

**A light construction is not asked.** Its insulation is in the frame, and these values are those of masonry. If a house becomes light later, the answer stays without effect, and the page says so. Walls of concrete, insulation on both sides and the position of the window are not there yet, and the model does not draw the insulation.

### A noisy road, railway or airport

**Une route, une voie ferrée ou un aéroport bruyants à côté ? · A noisy road, railway or airport nearby?** stands with the windows and the neighbours. Its three answers are the noise classes of the method (Annexe III §5.11). The thermal study of the house gives the class. Without a study it follows from two public documents, which the préfecture has: the noise classes of roads and railways (classement sonore des infrastructures de transport terrestre), and the noise plan of the airport (plan d'exposition au bruit).

- **How the class follows.** A road or railway has a category from 1, the loudest, to 5. A window with a direct view of one of category 1 is in BR3 up to 400 m and in BR2 up to 700 m. For category 5 that is 10 m and 30 m. Zones A, B and C of an airport give BR3, and zone D gives BR2. The form asks for the class only, in plain words, and does not work it out.
- **What it changes.** Outside the heating season people open their windows to 70 % of what they would in BR1 by day, and to 30 % at night (Table 42). The house cools down less. BR2 and BR3 have the same row, so they give the same figures. The text describes BR2 as a place where bedrooms are not aired at night, but the table lets some air in. The calculation follows the table.
- **What it does to the ceilings.** In H2d and H3 the Bbio ceiling is higher, in the other zones it is not. In those two zones, with air conditioning and below 400 m, the house is of category 2: its ceilings of Cep and Cep,nr are higher and that of DH is 1 850 instead of 1 250 (annex to article R. 172-4, chapter V). The question says which of these holds for the house on screen.

| House, closest to official results, nothing else said | DH in BR1 | DH in BR2 or BR3 | DH ceiling |
| --- | ---: | ---: | ---: |
| Two storeys, H2b | 685 | 859 | 1 250 |
| One storey, H3 | 1381 | 1866 | 1 250 |
| One storey, H3, cooled by a split | 1381 | 1866 | 1 250, and 1 850 in BR2 or BR3 |

The Bbio of these houses moves by 1 at most. Their Cep moves by 2 at most, through the allowance for summer in H2b.

- **One class for the whole house is our simplification.** The method gives one to each window, and a façade at the back of a house is often quieter. A house with a quiet side therefore cools down better than the page shows.
- Older descriptions have no answer and keep BR1, and so their figures. The rules are in [`noise.ts`](../../examples/studio/noise.ts).

### A joined house that is not in line

**De combien votre maison est-elle décalée de sa voisine ? · How far is your house set back from its neighbour?** stands under the joined house of each side. In the plan it stands with the wall that this house is against. Zero, the first value, is two houses in line.

The other house is assumed as deep as this one, 7 m wide and 7 m high. So the same length of wall is free, and the same heat is lost, whether this house stands back or in front. The shade is not the same: the other house stands out before the front windows or before those at the back. That is why a second answer follows once the first is not zero, and why the plan can draw what is true. A window in the roof gets none of this shade ([AMB-097](../interpretations/windows.md)). No window is assumed in the free part of the wall. Two houses that share less than 1 m of wall are refused with that reason.

### Shade from what is nearby

The calculation takes a house or trees at a distance as a wall without end, parallel to the side they stand before, and counts its shade for that side only ([AMB-085](../interpretations/windows.md)). The model does the same, with the same distance and height, and [a test](../../tests/atelier-model.test.js) compares both. The line of shade on a wall is therefore where the calculation has it. An ordinary block beside the house would show another one, also on sides where nothing is counted.

What gives the shade stands too far off for the picture. In three days and in one hour the horizon has a mark in its place: an arc for a house, dots for trees. Trees have leaves from mid-April to the end of October. The rest of the year their dots are open and they give no shade, as in the calculation. A joined house that is not in line is drawn by the lines it begins with, and casts the shadow of the whole. In the pictures of a year, a season or a month there is no horizon: a sentence under them says that this shade is in them.

Two differences remain. The calculation takes the height of the obstacle in steps of 10° around the house and from the middle of a window or wall, the drawing at every point. And the drawing also shows shade on the tiles, where the calculation counts it for the windows in the roof only, and not at all when it comes from a joined house.
