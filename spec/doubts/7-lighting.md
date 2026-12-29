# Doubts without a clear effect: Lighting

Sheets: 7.1 and 7.2. The [first page](../DOUBTS.md) explains the words and the levels. Written by `tools/doubts.py`: change the component, not this file.

## Strong evidence, effect unknown

The buildings do not have this, the answer has no formula, or the calculation stops.

| Question | We follow | What speaks for the other answer | Doubt | Effect |
| --- | --- | --- | --- | --- |
| Are the lamps of 7.1 counted over the whole group, circulation areas included?<br>[artificial-lighting.rooms-of-a-dwelling](../components/artificial-lighting.yaml) = `without-the-circulation` | The group counts as one room with the area A_gr. Several rooms with these values give the same results if their shares add up to 1, which the text does not state. | The reading calls this its least certain choice. Page 60 separates dwelling rooms from circulation rooms in collective housing, and sheet 7.2 (page 502) calculates halls and stairs apart, so their lighting may count twice. | high, `second-reader` | Not calculated: this option has no formula. Its effect is unknown, not zero. |
| For which part of the time are the lamps in the rest room of a primary school on, with a switch only?<br>[rooms-and-lamps-of-other-uses.rest-room-of-a-primary-school](../components/rooms-and-lamps-of-other-uses.yaml) = `like-other-rooms` | 0.60. With a switch and a clock it is 0.75. | The table of 2012 has 0.80. In every other row the time falls from one control to the next or stays 1, and here it goes 0.60, 0.75, 0.70, 0.60. | high, `probable-misprint` | Not measured: our buildings do not have this. |
| A room is deeper than daylight reaches, and all its lamps have one common control. Which share of it has access to daylight?<br>[rooms-and-lamps-of-other-uses.deep-room-with-a-common-control](../components/rooms-and-lamps-of-other-uses.yaml) = `none` | The part that lies near enough to the window, whatever the control. The formulas for an undivided control then lower the daylight for the whole room. | Page 491 says that Ratio_ecl_nat is the share with effective access. It gives that access to the part near the window on the condition that its lamps are controlled on their own, and p. 492 repeats the condition. | high, `conflict` | No number: this is about an input. The difference lies in what the project or the program gives. |

## Small effect, or none in our buildings

It can be larger in another building.

| Question | We follow | What speaks for the other answer | Doubt | Effect |
| --- | --- | --- | --- | --- |
| What does a dimmer, or a control that switches off at a threshold, do in a room that needs less than 100 lux?<br>[artificial-lighting-of-other-uses.needs-below-100-lux](../components/artificial-lighting-of-other-uses.yaml) = `not-before-100-lux` | The lamps are on up to the light that the room needs. Above it a dimmer goes to its lowest power, up to twice that light, and the control that switches off switches off. | Table 77 (p. 479) says that artificial light is indispensable below 100 lux, and point B of Table 79 has the lamps fully on up to there. | medium, `outvoted` | DH of an office +2.34 on 420; Cep of an office +0.10 on 66. |
| Does the control add to the lamps in an hour in which they are on for a part of the time?<br>[artificial-lighting-of-other-uses.lamps-and-control-together](../components/artificial-lighting-of-other-uses.yaml) = `each-for-its-time` | No. The larger of the two counts, as Eq. 787 prints. | Page 486 calls the use of a room the sum of two contributions: the lamps for the time that they are on, and the control for the time that they are off. | medium, `outvoted` | DH of an office +1.59 on 420; Cep of an office +0.23 on 66. |
| Does the power of 1 W/m² also hold in Th-C and Th-D?<br>[artificial-lighting.power-outside-Th-B](../components/artificial-lighting.yaml) = `declared-power` | 1 W/m² in Th-B, Th-C and Th-D. | Pages 481 and 482 print the fixed 1 W/m² under the heading for the Bbio only. For the energy calculation, rooms that are not shops or offices have their lighting as input data. | medium, `outvoted` | Measured, but our houses never come where it matters. |

## Weaker evidence, effect unknown

| Question | We follow | What speaks for the other answer | Doubt | Effect |
| --- | --- | --- | --- | --- |
| Does a clock that switches the lamps (Gest_ecl = 2) use electricity while they are off?<br>[rooms-and-lamps-of-other-uses.clock-that-needs-power](../components/rooms-and-lamps-of-other-uses.yaml) = `as-declared` | Pecl_aux is 0 for the controls 0, 1 and 2, if the daylight has no control either. | Page 486 says that Pecl_aux covers all control systems, and names clocks first. | medium, `judged-again` | Not measured: our buildings do not have this. |
| What holds in an hour whose lighting index lies between 0 and 1?<br>[artificial-lighting-of-other-uses.hour-with-light-in-part](../components/artificial-lighting-of-other-uses.yaml) = `a-whole-hour` | The lamps are allowed for that part of the hour. With 0.5 they use half as much as in a whole hour. | Table 3 (p. 53) defines the factor of the light as a yes or no value, and Eq. 788 has a line for 0 and one for 1 only. | medium, `outvoted` | Not measured: our buildings do not have this. |
| Do the correction factors t_occ reduce the light?<br>[light-of-common-parts.factors-without-an-equation](../components/light-of-common-parts.yaml) = `as-further-factors` | No. The equation has only the two values for mobility. | Table 80 (p. 502) lists two factors and calls them corrections for exactly this light. No equation of the sheet uses them, so they serve no purpose if they do not reduce the light. | medium, `outvoted` | Not measured: our buildings do not have this. |
| Which lamps does a bedroom of a hotel or a care home have outside the Bbio?<br>[rooms-and-lamps-of-other-uses.conventional-bedrooms](../components/rooms-and-lamps-of-other-uses.yaml) = `as-declared` | Those that the sheet prints for the Bbio, for every use but homes. A bedroom needs 70 lux, so 1.4 W/m², with a switch and a clock. | Page 482 says that the lighting of all other rooms is an input, and no page prints conventional values for C. | medium, `outvoted` | Not measured: our buildings do not have this. |
