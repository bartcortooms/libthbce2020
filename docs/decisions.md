# Reading Th-BCE 2020 alongside the code

The energy method is in **[Annexe III, Partie I · Méthode de calcul Énergie](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf)**. The ministry's consolidated PDF used here has 1,854 pages. Its opening legend identifies changes through 19 March 2026. The [ministry index](https://rt-re-batiment.developpement-durable.gouv.fr/textes-en-version-consolidee-a617.html) lists the consolidated documents. [Légifrance](https://www.legifrance.gouv.fr/eli/arrete/2021/8/4/LOGL2107359A/jo/texte) publishes the order of 4 August 2021, NOR LOGL2107359A.

The table uses **PDF page numbers** in the ministry file. Search by equation if a viewer opens the first page. The filing date controls the applicable [requirements and maxima](editions.md). A newer PDF alone does not determine the limits for a particular project. [Sources](sources.md) lists every official text the library relies on, with its edition and address.

| Question | Open the method | Reproduce it |
| --- | --- | --- |
| How does a hot hour count towards season control? | [p. 77 · Eq. 61](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=77) | [Comfort decisions](choices-comfort.md) |
| Which solar factor applies to an opaque wall? | [p. 291 · Eqs. 291–292](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=291) | [Summer comparison](comfort-comparison.md) |
| Which temperatures enter the three-node balance? | [pp. 318–319 · Eqs. 362–370](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=318) | [Hand calculation](method.md) and [hour replay](replay.md) |
| How much heat flows out the back of a heating floor? | [p. 517 · Eq. 795](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=517) | [Emitter and room](heating-need.md) |
| How do I get flow from water-side energy? | [p. 575 · Eqs. 855–856](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=575) | [Radiator calculation](variable-flow.md) |
| Which temperature sets the distribution design maximum? | [p. 597 · Eq. 900](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=597) | [Hydraulic network](air-water-hour.md) |
| Where does the full-load COP come from? | [p. 763 · Eq. 1238](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=763) | [Heat pumps](air-water-hour.md) |
| How cold is the water that comes from probes in the ground? | [p. 920 · Eq. 1410](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=920) | [Ground-source heat pump](ground-heat-pump.md) |
| How much time remains for heating after hot water? | [p. 813 · Eq. 1293](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=813) | [One mixed hour](air-water-hour.md) |
| Why does a tank lose heat with closed taps? | [p. 1092 · Eq. 1770](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=1092) | [Cylinder heat balance](storage.md) |
| When does the pump of solar collectors run? | [p. 1169 · Eqs. 1966–1970](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=1169) | [Solar water heater](solar-water.md) |
| What does the thermostat remember? | [p. 1110 · Eq. 1813](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=1110) | [Initial state in the comparison](validation.md#additional-equipment-cases) |
| Why can Cep include cooling when there is no machine? | [p. 1385 · Eq. 2494](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=1385) | [Energy conversion](energy.md) |

## How to read the annotations

A numbered **REQ** groups the code for one calculation. **AMB** identifies a choice where interpretation, missing information or the treatment of a boundary matters. **DIV** distinguishes differences observed in comparisons. These are local labels for navigating the library. Only the section, equation, figure and table identifiers belong to the method.

A check mark in a code comment marks a source rule, a clipboard a clarification, and a wrench an engineering choice. Where a note includes an A or J locator, A denotes the consolidated annex and J the Journal officiel text. The following numbers are text-extraction lines and can vary by conversion. Prefer the cited chapter, table or equation.

- [Envelope, heat balance, loads and windows](choices-envelope.md) covers AMB-004 through AMB-040, AMB-083 through AMB-087, AMB-093 through AMB-095, AMB-097, AMB-101 through AMB-105, AMB-144 through AMB-154, AMB-165, AMB-179, AMB-191, AMB-196, AMB-197, AMB-206, AMB-209 through AMB-212, AMB-215, AMB-219, AMB-232, AMB-235, AMB-238, AMB-241, AMB-242, AMB-246, AMB-267, AMB-284, AMB-285, and AMB-295 through AMB-297.
- [Controls, seasons and comfort](choices-comfort.md) covers AMB-042 through AMB-058, AMB-099, AMB-106, AMB-130 through AMB-132, AMB-141 through AMB-143, AMB-155 through AMB-160, AMB-162, AMB-166, AMB-168, AMB-189, AMB-200, AMB-198, AMB-207, AMB-214, AMB-217, AMB-229, AMB-317, AMB-319, AMB-336, and AMB-088: [every group has a cooling season in Th-D](choices-comfort.md#every-group-has-a-cooling-season-in-th-d-amb-088), decided on 23 December 2026.
- [Equipment, energy accounting and reporting](choices-equipment.md) covers AMB-059 through AMB-082, AMB-089 through AMB-092, AMB-096, AMB-098, AMB-100, AMB-110 through AMB-129, AMB-133 through AMB-140, AMB-161, AMB-163, AMB-164, AMB-167, AMB-169, AMB-170 through AMB-178, AMB-180 through AMB-188, AMB-190, AMB-192 through AMB-195, AMB-199, AMB-201 through AMB-205, AMB-208, AMB-213, AMB-218, AMB-220 through AMB-228, AMB-230, AMB-231, AMB-233, AMB-234, AMB-236, AMB-243, AMB-251, AMB-252, AMB-256 through AMB-258, AMB-261 through AMB-263, AMB-266, AMB-270 through AMB-273, AMB-275 through AMB-283, AMB-286 through AMB-291, AMB-298 through AMB-307, AMB-311 through AMB-316, AMB-318, AMB-330 through AMB-335, AMB-337 through AMB-339, and AMB-345 through AMB-353.

### Requirement index

Look for `REQ-xxx` in the relevant module to see the physical operands, units and checks. A group can include several independent calculations. A requirement applying to a component does not imply support for every building that contains it.

| Keys | Calculations |
| --- | --- |
| 002–009, 011–018 | Bbio coefficients, external heat transfer, setpoints, gains, conventional ventilation and lighting, control response, thermal state |
| 020–029, 031–041 | Air density, operative temperature, attic buffers, infiltration, shutters, openings, daylight, calendar, climate, radiation and masks |
| 045–056 | Degree-hour aggregation, installed emitters, group controls, air change, moisture, secondary distribution and ceiling fans |
| 057–062 | Residential tap demand, storage, DH limits, hourly Th-C, humidity-sensitive ventilation and physical annual totals |
| 063–070 | Heating and shared air-to-water machines, hydraulic circuits, indirect tanks, single-dwelling Th-C, Th-D and Cep |
| 071–079 | Envelope and slab inputs, edition limits, reversible cooling in Th-D, stored water, heat recovery and ceiling fans |
| 080–085 | Thermodynamic water heaters, split-system heating and two-storey geometry |
| 086–090 | Photovoltaic production and allocation, air-to-air cooling, group cooling and reversible operation |
| 093–098 | Backup heaters, radiator circuits, paired electric emitters and heating-only installations |
| 099–107 | Condensing boilers, pellet and log stoves, solar buffers, gas hot water, certified controls and separate cooling |

### Where the library departs from the printed text or from a file

| Subject | Treatment in the library |
| --- | --- |
| Boiler standby | The default standby loss of a condensing boiler uses the documented [2012 correlation](gas-water.md). The printed 2020 expression (Eq. 1074) gives implausible losses. Measured values are required outside the selected scope. |
| Restart of a heat pump | A second heater behind it rests, as the text says. A heat pump that heats alone works, and its heat and electricity count (AMB-081). |
| Boiler for heating and hot water | Each hour at rest counts once (AMB-098). The efficiency is at most 100 % of the higher heating value (AMB-100). |
| Pump of a ground source | The share of heating in its electricity is printed as that of cooling (AMB-135). |
| Floor cooled with the ground | Slips in units, signs and names of §8.31 are corrected by the balance of heat, and the set temperature is 26 °C, not the 28 °C of p. 978 (AMB-138). |
| Two-week heat storage | Class light takes the 260 of the Th-Bat rules (AMB-099). |
| Opening height | Ordinary studies use the general rule. A submitted-file diagnostic can retain the entered height even when the file's category disagrees. |

Two rules on heat recovery and two on water heaters on extracted air are followed although their result is [doubtful](validation.md#rules-followed-as-printed-with-a-doubtful-result).

The [validation notes](validation.md#known-differences-from-the-regulatory-engine) list every known or suspected difference, where it lives in the code and what it changes, and describe the limits of the external evidence. Input and weather data used for private comparisons are excluded from the software.

For reproducible page references, the SHA-256 of the linked ministry PDF checked on 21 December 2026 is `13c1aad3b103a67217aebdbe420a4072a328fac3274331f9565761b402b35eb5`.
