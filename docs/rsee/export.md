# Write a study file

Part of [Open a study exported by an RE2020 tool](../rsee.md).

## Write a house as an RSEE

`exportRsee` writes the envelope of one single-family house as the thermal input of a study file. `importRsee` reads it back.

```js
import { bioclimaticDeclaration, compile, exampleHouse, exportRsee, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const { xml, report } = exportRsee(bioclimaticDeclaration(compile(house, teachingClimate(siteOf(house)))))
```

**It is not a regulatory filing**, and the file says so in its first lines. It holds the input of the calculation only (`RSET/Entree_Projet`).

| In the declaration | In the file |
| --- | --- |
| Surfaces, bays, shutters, linear thermal bridges, masks, airtightness, inertia, hygiene airflow | Written with the values the calculation uses |
| Altitude | Its class: up to 400 m, up to 800 m, above |
| Colour of walls and roofs | The solar factors derived from it (Annexe IV Formulas 259–260) |
| Floor on the ground | Its equivalent U, facing down, without sun |
| Surface facing an unheated space | An unheated space with the same factor b |
| Department | 1 to 9 without a zero, and Corsica as the format numbers it: 99 for 2A and 100 for 2B |
| Fields that the schema requires and the Bbio does not use | [A neutral value](#fields-that-only-the-schema-asks-for) |
| Equipment | Left out. Cep, Cep,nr and DH cannot be computed from the file |
| Results | Left out. In a study file they are those of the official engine |
| Coordinates, starting state, names, plan, address, permit date | Left out |

`report` lists these lines as `written`, `approximated` and `omitted`, each with a `code`, a `message` and an `effect`. A property the writer does not know, or a building which the format cannot say in this form, throws an `RseeExportError` with its `path`. Nothing is dropped in silence.

Tests open the exported file again and compare. With the same coordinates and starting state, at 100 m, Bbio is the same for the rectangular house, the heated gable, the unheated attic and the house with shutters. The L-shaped house shades its own walls: the file holds those masks, the importer does not read masks on walls and says so, and Bbio differs by about 0.01 point.

In the Atelier, open **Enregistrer · Save**, then **Données et formats techniques · Data and technical formats**, and save **L’enveloppe au format RSEE · The envelope in RSEE format**. The page then lists what the file holds in another form and what it leaves out.

### The edition

The file has the edition **2025.E1**, and is valid by its schema `RSET.xsd` 2025E100. RE2020 software carries that schema. We found it on no site of the ministry, so it is not in this repository.

The edition 2026.E1 is for permits from 1 July 2026. Its schema requires the mean ceiling height of each zone (`HSP_moy`), which the schema of 2025.E1 does not allow, so one file cannot be valid by both. We write 2025.E1 because more programs can read it: those of before the summer of 2026 do not know the newer one, and the list of changes of one program that has the newer one (Pleiades, 2026) speaks of study files from before it. The ceiling height counts for the maximum only, and not for the Bbio.

We have not opened the file in another program. One may still refuse it because it has no equipment.

### Fields that only the schema asks for

They change nothing in the Bbio. `report.approximated` has a line for what the declaration does not say.

| Field | Value |
| --- | --- |
| Equipment, heat networks, plants on walls | None |
| `Mode` | 0: the Bbio only |
| `PEF_bois`, `PEF_rdch` | 1, the factors of the decree |
| `Zone_Ete_Int_Lit` | 1, more than 10 km from the sea (`SUMMER_ZONE`) |
| `Nocc` | The adults of the method (§4.1.3.6.3.1) |
| `Qv_inocc_BBIO` | The airflow of the occupied hours, as a home has one airflow (§6.1.3) |
| `Delta_trav_surv` | 1, as air can cross a house |
| `Exp_BR_Groupe` | The noisiest class of its bays |
| `S_combles` | That of `bbioFiling`, or 0 (`FINISHED_ATTIC`) |
| `Type_Ouvrant` | 0, the first type. The ratio that opens is written beside it, and that one counts |
| Sequential and annual inertia | Class 1, no more than the daily inertia (`LONG_INERTIA`) |
| `Uap_*`, `Sw*_ap`, `Tl*_ap` of a bare bay | Those of the open bay |
