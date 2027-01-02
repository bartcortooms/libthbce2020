# The values of the example offices

The [Atelier](studio.md) has offices as well as a house. Nobody declared them: each choice of the nine settings stands for a value that is usual for a small new office in France. This page says where each value comes from. The values themselves are in [`office-values.ts`](../examples/studio/office-values.ts).

The main source is [OPEE](https://www.data.gouv.fr/datasets/opee-observatoire-des-performances-energetiques-et-environnementales-des-batiments-neufs), the open data of the State on finished RE2020 buildings (Licence Ouverte 2.0, updated 6 August 2026, extract of 30 July 2026). We took the 1,213 new offices with a permit of 2022 to 2025, 100 to 800 m² of facade and a zone 2 to 12 m high. OPEE does not give the floor area of offices, so the facade says what is small. “Usual” is the building in the middle. The other choices are near the lowest and the best tenth or quarter.

## The values

The offices that the page opens with have the values in bold.

| Setting | Values | From |
| --- | --- | --- |
| Floor area | 150, **300**, 1,000 m² | A size, not a quality. **300** m² on two levels has as much facade in our box as the middle office of two levels in OPEE |
| Storeys | 1, **2**, 3 of 3 m, with 2.7 m under the ceiling | OPEE: 47 % have one level, 45 % two and 8 % three, judged from the height |
| Windows | 15, **25**, 45 % of the long sides, half of that on the short ones | OPEE: 12, 21 and 35 % of all facades |
| Glazing, Uw | 1.5, **1.4**, 1.4 (solar control), 0.8 W/(m²·K) (triple) | OPEE |
| Glazing, Sw and TLw | 0.45 and 0.58, **0.32 and 0.46**, 0.23 and 0.37, 0.30 and 0.48 | OPEE. See [below](#with-or-without-the-reveal) |
| Blinds outside, down | none, **Sw 0.10 by hand**, 0.07 automatic | [Luxembourg energy regulation, annex III](https://cc.lu/fileadmin/user_upload/tx_ccavis/5586_PRGD_Performance_energetique_des_batiments_-_Annexe_III_PRGD_5586MLE.pdf) (draft) and a [fabric data sheet](https://www.storetoile.fr/src/assets/plaquette/Soltis-92-2020.pdf) of 2020. OPEE does not say clearly how usual blinds are |
| U of walls, roof, floor | 0.25, 0.18, 0.21; **0.21, 0.14, 0.18**; 0.15, 0.10, 0.13 W/(m²·K) | OPEE |
| Ventilation | extract only, **balanced with 80 % of the heat recovered**, balanced day and night | OPEE: 55 % have extract only and 42 % balanced. The exchanger: [EU regulation 1253/2014](https://eur-lex.europa.eu/eli/reg/2014/1253/oj) asks 73 %, and the sheet [BAT-TH-126](https://aida.ineris.fr/sites/default/files/2026-12/BAT-TH-126%2Bannexe_20261120.pdf) (November 2026) 75 % |
| Fresh air | 4 m³/(h·m²) in use, 0.4 when empty | The conventional flows of the method, Annexe III p. 334. The [Labour code](https://code.travail.gouv.fr/code-du-travail/r4222-6) asks 2.8 with the people of the method |
| Fans | 0.35 W per m³/h for each of two, 0.30 for extract only | The most that the sheets [BAT-TH-126](https://aida.ineris.fr/sites/default/files/2026-12/BAT-TH-126%2Bannexe_20261120.pdf) and [BAT-TH-125](https://aida.ineris.fr/sites/default/files/2026-12/BAT-TH-125%2Bannexe_20261120.pdf) allow |
| Heat pump, COP at 7 °C and EER at 35 °C | 2.8 and 2.2, **3.8 and 3.0**, 4.5 and 4.0 | The default values of the method (pp. 766 and 796), then ten machines of the [Eurovent directory](https://www.eurovent-certification.com/en/third-party-certification/certification-programmes/ac), read on 2 January 2027. They are entered as certified: the method would reduce declared values (p. 763) |
| Light in offices | 10, **7**, 5 W/m² | For 500 lux. 10 is what Bbio takes (p. 481). The others: [SwissEnergy guide](https://pubdb.bfe.admin.ch/fr/publication/download/9966), after SIA 387/4:2023, and the [RE2020 guide](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/guide_re_2020_16mai2025.pdf), p. 83 |
| Light in corridors | 4, **2.5**, 2 W/m² | The SwissEnergy guide. The [Order of 4 August 2021](https://aida.ineris.fr/reglementation/arrete-040821-relatif-exigences-performance-energetique-environnementale), articles 35 and 36, asks automatic light there |

## What the page assumes

- **Airtightness 1.0 m³/(h·m²), measured.** It is the middle of the offices in OPEE that declare a better value than the 1.7 of the method without a measurement (p. 153). 62 % have that 1.7. With 1.7 and the usual values the Bbio in Tours is 103, over its limit of 101. With 1.0 it is 94.
- **The rooms** have the shares of the method for offices: 60.5 % offices, 10.5 % meeting rooms, 25.6 % corridors and 3.5 % toilets (p. 24).
- **Ours, without a source:** the daylight in each kind of room, the light behind a blind, the power of the machines and what they use at rest, the thermal bridges, the hot water tank and medium inertia.

## With or without the reveal

Sw and TLw of the method take in the reveal of the window (Annexe IV §3.3.2 and §3.3.3, [AMB-095](interpretations/windows.md)). OPEE has the values that the studies hold for the method, so they take it in too. The offices therefore have no reveal beside them: that would count it twice.

## Does it look like real offices?

These are the page's figures with the usual values, beside the middle 90 % of the cooled offices in OPEE. This shows that the offices are not strange. It does not show that our calculation is right.

| | Bbio | DH (°C·h) | Cep |
| --- | --- | --- | --- |
| H1a, page | 96 | 385 | 69 |
| H1a, OPEE | 73–114 | 265–840 | 49–89 |
| H2b, page | 94 | 529 | 69 |
| H2b, OPEE | 72–109 | 348–1,016 | 46–86 |
| H3, page | 113 | 2,050 | 77 |
| H3, OPEE | 67–140 | 928–2,313 | 40–95 |

The choices are not in order from bad to good for each figure. A ventilation that runs at night cools the building in summer and costs heat and electricity in winter. So the page says better or less good only of one figure at a time, and shows all three beside each choice.
