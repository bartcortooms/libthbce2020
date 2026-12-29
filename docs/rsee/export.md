# Write a study file

Part of [Open a study exported by an RE2020 tool](../rsee.md).

## Write a house as an RSEE

`exportRsee` writes the envelope of one single-family house as the thermal input of a study file. `importRsee` reads it back.

```js
import { bioclimaticDeclaration, compile, exampleHouse, exportRsee, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const { xml, report } = exportRsee(bioclimaticDeclaration(compile(house, teachingClimate(siteOf(house)))))
```

**It is not a regulatory filing**, and the file says so in its first lines. It holds `RSET/Entree_Projet` only, with the fields of engine input edition 2025.E1. Only this library is known to read it: no RE2020 tool and not the official engine has been tried. They may ask for the equipment or for fields which the Th-B calculation of a house does not use.

| In the declaration | In the file |
| --- | --- |
| Surfaces, bays, shutters, linear thermal bridges, masks, airtightness, inertia, hygiene airflow | Written with the values the calculation uses |
| Altitude | Its class: up to 400 m, up to 800 m, above |
| Colour of walls and roofs | The solar factors derived from it (Annexe IV Formulas 259–260) |
| Floor on the ground | Its equivalent U, facing down, without sun |
| Surface facing an unheated space | An unheated space with the same factor b |
| Equipment | Left out. Cep, Cep,nr and DH cannot be computed from the file |
| Results | Left out. In a study file they are those of the official engine |
| Coordinates, starting state, names, plan, address, permit date | Left out |

`report` lists these lines as `written`, `approximated` and `omitted`, each with a `code`, a `message` and an `effect`. A property the writer does not know, or a building which the format cannot say in this form, throws an `RseeExportError` with its `path`. Nothing is dropped in silence.

Tests open the exported file again and compare. With the same coordinates and starting state, at 100 m, Bbio is the same for the rectangular house, the heated gable, the unheated attic and the house with shutters. The L-shaped house shades its own walls: the file holds those masks, the importer does not read masks on walls and says so, and Bbio differs by about 0.01 point.

In the Atelier, open **Enregistrer · Save**, then **Données et formats techniques · Data and technical formats**, and save **L’enveloppe au format RSEE · The envelope in RSEE format**. The page then lists what the file holds in another form and what it leaves out.
