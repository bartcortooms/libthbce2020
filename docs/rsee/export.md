# Write a study file

Part of [Open a study exported by an RE2020 tool](../rsee.md).

## Write a house as an RSEE

`exportRsee` writes the envelope of one single-family house as the thermal input of a study file. `importRsee` reads it back.

```js
import { bioclimaticDeclaration, compile, exampleHouse, exportRsee, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const { xml, report } = exportRsee(bioclimaticDeclaration(compile(house, teachingClimate(siteOf(house)))))
```

**It is not a regulatory filing**, and the file says so in its first lines. It holds `RSET/Entree_Projet` only, in the edition 2025.E1 of the engine input. That part is valid by the schema `RSET.xsd` 2025E100, which RE2020 software carries. We have not found the schema on a site of the ministry, so it is not in this repository. Only this library is known to read the file: no RE2020 tool and not the official engine has been tried, and they may ask for the equipment.

| In the declaration | In the file |
| --- | --- |
| Surfaces, bays, shutters, linear thermal bridges, masks, airtightness, inertia, hygiene airflow | Written with the values the calculation uses |
| Altitude | Its class: up to 400 m, up to 800 m, above |
| Colour of walls and roofs | The solar factors derived from it (Annexe IV Formulas 259–260) |
| Floor on the ground | Its equivalent U, facing down, without sun |
| Surface facing an unheated space | An unheated space with the same factor b |
| Department | 1 to 9 without a zero, and Corsica as the format numbers it: 99 for 2A and 100 for 2B |
| Fields that the schema requires and the Bbio does not use | “None” or “not applicable” where the format has such a value: no equipment, no heat network, no plants on walls. The [list](#fields-that-only-the-schema-asks-for) has the others |
| Equipment | Left out. Cep, Cep,nr and DH cannot be computed from the file |
| Results | Left out. In a study file they are those of the official engine |
| Coordinates, starting state, names, plan, address, permit date | Left out |

`report` lists these lines as `written`, `approximated` and `omitted`, each with a `code`, a `message` and an `effect`. A property the writer does not know, or a building which the format cannot say in this form, throws an `RseeExportError` with its `path`. Nothing is dropped in silence.

Tests open the exported file again and compare. With the same coordinates and starting state, at 100 m, Bbio is the same for the rectangular house, the heated gable, the unheated attic and the house with shutters. The L-shaped house shades its own walls: the file holds those masks, the importer does not read masks on walls and says so, and Bbio differs by about 0.01 point.

In the Atelier, open **Enregistrer · Save**, then **Données et formats techniques · Data and technical formats**, and save **L’enveloppe au format RSEE · The envelope in RSEE format**. The page then lists what the file holds in another form and what it leaves out.

### Fields that only the schema asks for

They change nothing in the Bbio. `report.approximated` has a line for each thing that the declaration does not say.

| Field | Value | Why |
| --- | --- | --- |
| `Mode` | 0 | Only the Th-B calculation: the file has no equipment for the others |
| `Statut_PEF_Projet`, `PEF_bois`, `PEF_rdch` | 0, 1, 1 | The project asks for no factors of its own. 1 is the factor of the decree for wood and for heat networks |
| `Zone_Ete_Int_Lit` | 1 | More than 10 km from the sea. The declaration does not say it (`SUMMER_ZONE`) |
| `Nocc` | The adults of the method | Annexe III §4.1.3.6.3.1 has no other number of people |
| `Qv_inocc_BBIO` | That of the occupied hours | The conventional airflow of a home is constant (§6.1.3) |
| `Delta_trav_surv` | 1 | Air can cross a house |
| `Exp_BR_Groupe` | The noisiest class of its bays | |
| `S_combles` | That of `bbioFiling`, or 0 | The finished attic floor below 1.8 m counts for the maximum only (`FINISHED_ATTIC`) |
| `Type_Ouvrant` | 0 | The first type for every bay. The ratio that opens is written beside it, and that one counts |
| `Amq_surf`, `Cmq_surf` | Those of the inertia class | Annexe III §5.21 |
| Sequential and annual inertia | Class 1 | No more than the daily inertia, because the declaration says nothing of it (`LONG_INERTIA`) |
| `Uap_*`, `Sw*_ap`, `Tl*_ap` of a bare bay | Those of the open bay | Nothing closes before it |
