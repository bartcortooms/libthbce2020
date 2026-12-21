# Reading Th-BCE 2020 alongside the code

The energy method is in **[Annexe III, Partie I · Méthode de calcul Énergie](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf)**. The ministry's consolidated PDF used here has 1,854 pages. Its opening legend identifies changes through 19 March 2026. The [ministry index](https://rt-re-batiment.developpement-durable.gouv.fr/textes-en-version-consolidee-a617.html) lists the consolidated documents. [Légifrance](https://www.legifrance.gouv.fr/eli/arrete/2021/8/4/LOGL2107359A/jo/texte) publishes the order of 4 August 2021, NOR LOGL2107359A.

The table uses **PDF page numbers** in the ministry file. Search by equation if a viewer opens the first page. The filing date controls the applicable [requirements and maxima](editions.md). A newer PDF alone does not determine the limits for a particular project. [Sources](sources.md) lists every official text the library relies on, with its edition and address.

| Question | Open the method | Reproduce it |
| --- | --- | --- |
| How does a hot hour count towards season control? | [p. 77 · Eq. 61](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=77) | [Comfort decisions](choices-comfort.md) |
| Which solar factor applies to an opaque wall? | [p. 291 · Eqs. 291–292](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=291) | [Summer comparison](comfort-comparison.md) |
| Which temperatures enter the three-node balance? | [pp. 318–319 · Eqs. 362–370](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=318) | [Hand calculation](method.md) and [hour replay](replay.md) |
| How much heat flows out the back of a heating floor? | [p. 519 · Eq. 796](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=519) | [Emitter and room](heating-need.md) |
| How do I get flow from water-side energy? | [p. 575 · Eqs. 855–856](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=575) | [Radiator calculation](variable-flow.md) |
| Which temperature sets the distribution design maximum? | [p. 597 · Eq. 901](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=597) | [Hydraulic network](air-water-hour.md) |
| Where does the full-load COP come from? | [p. 763 · Eq. 1239](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=763) | [Heat pumps](air-water-hour.md) |
| How much time remains for heating after hot water? | [p. 814 · Eq. 1294](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=814) | [One mixed hour](air-water-hour.md) |
| Why does a tank lose heat with closed taps? | [p. 1092 · Eq. 1771](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=1092) | [Cylinder heat balance](storage.md) |
| What does the thermostat remember? | [p. 1110 · Eq. 1814](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=1110) | [Initial state in the comparison](validation.md#additional-equipment-cases) |
| Why can Cep include cooling when there is no machine? | [p. 1385 · Eq. 2494](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf#page=1385) | [Energy conversion](energy.md) |

## How to read the annotations

A numbered **REQ** groups the code for one calculation. **AMB** identifies a choice where interpretation, missing information or the treatment of a boundary matters. **DIV** distinguishes differences observed in comparisons. These are local labels for navigating the library. Only the section, equation, figure and table identifiers belong to the method.

A check mark in a code comment marks a source rule, a clipboard a clarification, and a wrench an engineering choice. Where a note includes an A or J locator, A denotes the consolidated annex and J the Journal officiel text. The following numbers are text-extraction lines and can vary by conversion. Prefer the cited chapter, table or equation.

- [Envelope, heat balance, loads and windows](choices-envelope.md) covers AMB-004 through AMB-040, and AMB-083.
- [Controls, seasons and comfort](choices-comfort.md) covers AMB-042 through AMB-058.
- [Equipment, energy accounting and reporting](choices-equipment.md) covers AMB-059 through AMB-082.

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

### Where the model and observed results differ

| Key | Treatment in the library |
| --- | --- |
| DIV-004 | Simplified linear bridges use four vertical quarters. The [solar comparison](comfort-comparison.md) uses full-length horizontal incidence in Th-D. |
| DIV-005 | Use the general opening height rule for ordinary studies. A submitted-file diagnostic can retain the entered height even when the file's category disagrees. |
| DIV-006 | For housing, §5.6.3.1.4 gives a zero vertical permeability indicator even at and above 3 m. Some observed results are consistent with one. |
| DIV-008 | Ordinary Th-D follows the seasonal opaque solar factors. A [diagnostic profile](comfort-comparison.md) isolates a different observed choice. |
| DIV-009 | The through-zone roof pressure column follows the convention in Table 23. Comparisons suggest a dependence on actual slope in the reference tool. |
| DIV-010 | The default condensing boiler standby loss uses the documented [2012 correlation](gas-water.md). The printed 2020 expression gives implausible losses. Measured values are required outside the selected scope. |
| DIV-011 | With one heat pump, electricity consumed during heating restart remains in the total. See AMB-081 for the distinction from a backup cascade. |
| DIV-012 | The season test in Eq. 61 uses half the occupied hot excess on the applicable branch. Experiments suggest the reference tool uses the full excess. |

The [validation notes](validation.md#known-differences-from-the-regulatory-engine) say where each of these lives in the code and what it changes, and describe the limits of the external evidence. Input and weather data used for private comparisons are excluded from the software.

For reproducible page references, the SHA-256 of the linked ministry PDF checked on 21 December 2026 is `13c1aad3b103a67217aebdbe420a4072a328fac3274331f9565761b402b35eb5`.
