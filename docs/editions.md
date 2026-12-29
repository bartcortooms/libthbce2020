# Permit dates and limits

`compile` selects the edition from the actual filing date in `permitDepositDate`. Call `residentialEdition(date)` to preview the selection. It returns `undefined` for malformed or unsupported dates. Supply a real calendar date as `YYYY-MM-DD`. The selection applies to [compact houses](houses.md) and [drawings](drawing.md).

| Filing date, inclusive | Edition | `limits.maxima.ceilingHeight` when requesting limits |
| --- | --- | --- |
| 1 January 2022 through 31 December 2024 | `BEFORE_RETEX_2024` | Omit |
| 1 January 2025 through 30 April 2026 | `RETEX_2024` | Omit |
| 1 May through 30 June 2026 | `GTM_2026` | Omit |
| From 1 July 2026 under the implemented edition | `RIVATON_2026` | Supply a sourced value in metres |

These are the filing intervals supported by the library’s residential Cep calculation. RE2020 applies to homes from 1 January 2022 (arrêté of 4 August 2021, art. 51 II), and an earlier date is refused. Annexe III was corrected in 2022, and the library uses the corrected text for every date ([AMB-288](interpretations/results.md)). A later date selects the latest edition implemented here. Check the applicable text for subsequent amendments and the actual project’s eligibility.

## Try a different filing date

The electric example supplies a September 2026 date and an explicit uniform ceiling height. To study a filing in May, change the date and remove the ceiling-height declaration from the limit calculation. Keep the physical height in the geometry.

```js
import { compile, declaration, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
house.permitDepositDate = '2026-05-01'
delete house.limits.maxima.ceilingHeight

const model = compile(house, teachingClimate(siteOf(house)))
const input = declaration(model)
console.log(input.cep.edition, input.limits.dh.usage)

const { limits } = await simulate(model, { indicators: ['bbio'] })
if (limits.maxima?.status === 'computed') {
  const { bbio, cep, cepNr } = limits.maxima.value
  console.log(bbio.raw, cep.raw, cepNr.raw)
}
if (limits.dh?.status === 'computed') {
  console.log(limits.dh.value.row, limits.dh.value.dhMaxRaw)
}
```

The four raw limits depend on the declarations and can be evaluated independently of the selected annual indicators. The example uses synthetic weather and assumed equipment. The limits carry no project compliance verdict.

## Ceilings without a simulation

`houseCeilings` gives the maxima of a single house from its filing facts alone, for a table by floor area or a first estimate. It uses the calculation of a simulated report, so both agree for the same facts. The names are those of `limits.maxima`, and `...house.limits.maxima` can supply them.

```js
import { houseCeilings } from 'libthbce2020'

const { edition, bbio, cep, cepNr, icEnergie } = houseCeilings({
  permitDepositDate: '2026-07-01', climateZone: 'H2b', altitude: 120, habitableArea: 76,
  noiseZone: 'BR1', noiseBasis: 'CHAPTER_V_ESTABLISHED', airConditioned: false,
  constraint: { basis: 'CHAPTER_V_ESTABLISHED', category: 1 },
  applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
  finishedAtticFloorAreaBelow1p8: 0,
  ceilingHeight: { basis: 'UNIFORM_HABITABLE_CEILING_HEIGHT', meters: 2.9, source: 'Plans' }
})
console.log(edition, bbio.maximum, cep.maximum, cepNr.maximum, icEnergie.maximum)
// RIVATON_2026, then about 84.84, 91.5, 67.1 and 195.2
```

Each ceiling has its `unit`, the `base` of an average house and the `coefficients` that modulate it. `maximum` is unrounded and equals `base × (1 + the sum of the coefficients)`. For Bbio it is the `maximum` of `distancesToMaxima`.

**Ic énergie** is available here only. Chapter II.II gives it the same modulation as Cep,nr in all four editions, including the ceiling-height term from July 2026. Chapter III.II sets its base at 160 kg CO₂e/m² for a house without a district heating network, whatever the filing year. Until 31 December 2023 a house on a plot that was already prepared for gas has a base of 280. `houseCeilings` has no place for that fact and gives the 160 of the ordinary case, which is lower. Décret 2024-1258 added another base for a house on such a network, which this function does not cover. The library does not calculate the Ic énergie of a house, so a report has no such ceiling.

## Ceilings of flats

`flatCeilings` does the same for a building of flats. The facts are those of the whole building, never of one flat.

```js
import { flatCeilings } from 'libthbce2020'

const { bbio, cep, cepNr } = flatCeilings({
  permitDepositDate: '2025-06-01', climateZone: 'H2b', altitude: 120, habitableArea: 1000, dwellings: 20,
  airConditioned: false, constraint: { basis: 'CHAPTER_V_ESTABLISHED', category: 1 },
  applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4', heatNetwork: 'NONE'
})
console.log(bbio.maximum, cep.maximum, cepNr.maximum) // 68.5, then about 91.68 and 75.5
console.log(cep.coefficients) // geo, combles, surfaceMoy, surfaceTot and category, and hsp from July 2026
```

| Coefficient | Bbio, in points of 65 | Cep and Cep,nr, in points of 70 |
| --- | --- | --- |
| `geo` | Mbgéo, by zone and altitude | Mcgéo, by zone and altitude |
| `combles` | 0 | 0 |
| `surfaceMoy`, S being the mean flat in m² | −6 + 0.1 S to 80 m², −2 + 0.05 S to 120 m², then 4 | 45 − S to 40 m², 15 − 0.25 S to 80 m², 3 − 0.1 S to 120 m², then −9 |
| `surfaceTot`, A being all flats in m² | 19.5 − 0.015 A to 1,300 m², then 0 | 13 − 0.01 A to 1,300 m², then 0 |
| `bruit`, `category` | 0.1 in H1c and H2c and 0.2 in H2d and H3, for BR2 and BR3 | 0.1 in category 2 |
| `hsp`, from July 2026, h being min(height; 2.9) / 2.5 − 1 above 2.5 m | h / 1.5 | h / 4 |

- **Several zones.** Give the area and the flats of each in `zones`. The mean flat is then that of each zone ([AMB-299](interpretations/results.md)).
- **Noise class.** `noiseZone` and `noiseBasis` are required in H1c, H2c, H2d and H3. Elsewhere no ceiling of flats depends on them.
- **Heat network.** Only Ic énergie depends on `heatNetwork`: `NONE`, `CONNECTED` or `CLASSED` (article L. 712-1 of the Code de l'énergie). Without it `icEnergie` is absent for permits from 2025 through 2027.
- **In a report.** A complete study of flats in one zone can declare the same facts in `limits.maxima`, with `usage: 'LOGEMENT_COLLECTIF'` and `dwellingCount`. `distancesToMaxima` then uses them.

`importRsee` reads the facts of a study file. `report.ceilings` has the ceilings of the house or the flats, or says which fact is [missing](rsee/import.md#import-a-house) ([AMB-289 and AMB-298](interpretations/results.md)).

## What to declare

For a single dwelling, `limits.maxima` opts into all four limits. It requires the caller to establish ordinary new metropolitan residential applicability under R172-4, the Chapter V noise classification and constraint category, and the finished attic floor area below 1.8 m. Declare zero for a house without a finished attic. The method uses the same part ID, habitable reference area (SHAB), site, filing date and equipment as the house. The expanded declaration includes `limits.dh` automatically. The compact input rejects a second, competing DH declaration.

- **Ceiling height.** From July 2026, provide the habitable-area-weighted mean (`SREF_WEIGHTED_HABITABLE_MEAN`) or an explicitly uniform height over that area (`UNIFORM_HABITABLE_CEILING_HEIGHT`), with `meters` and `source`. A group height or ridge height cannot establish this value. In the 76 m² lesson, changing the uniform height from 2.5 to 2.9 m increases the July Bbio maximum by 10.08 points, Cep by 6 and Cep,nr by 4.4 kWhep/(m²·year). Changing the physical dimensions can also affect the simulated needs.
- **Cooling and DH.** Category 2 requires installed cooling, H2d or H3, altitude strictly below 400 m, and BR2 or BR3 exposure. Where all four hold, the caller must establish the actual category. In other supported cases only category 1 is possible and the compact limits block is optional. The single-house DH maximum is 1,250 °C·h in category 1 and 1,850 °C·h in category 2. The classification retains the installed cooling even though [Th-D](comfort.md) disables cooling while evaluating discomfort.
- **Envelope attribution.** GTM and Rivaton use the 29 April 2026 Th-Bat assembled-envelope declarations, including the selected ground-floor calculation and its inputs. Both earlier editions require numeric soil conductivity in W/(m·K). It cannot use the later route’s explicit `SOURCE_NO_SOIL_INFORMATION` selection. Ordinary declarations before May 2026 omit `cep.thermalInputRoute`. If a thermal bridge uses a calculated planar solar factor or the explicit small-junction exclusion, that field still carries the association with its actual exterior wall for the independent Cep ownership check. A result before May 2026 does not report a later-edition envelope audit.
- **Finished values, not checked.** A declaration from another source, such as a study file, has only finished U-values, thermal bridges, solar factors and inertia. It does not say which edition of the Th-Bat rules they follow. For a permit from May 2026 you can take them as given. Name where they come from:

  ```js
  study.cep.thermalInputRoute = {
    kind: 'FINISHED_VALUES_NOT_CHECKED_2026', appliesToPartId: study.building.id, source: 'Values of the study file'
  }
  ```

  Cep is then calculated with these values, and its report repeats this statement in `cep.detail.thermalInputRoute`. The library judges none of them ([AMB-232](interpretations/walls.md)). Without the statement, or with a part of the other declarations beside it, Cep is refused. A permit before May 2026 may not have it.

## What changed at the start of 2025?

Consider a 90 m² air-conditioned house in H3 at 399 m, BR2, fully established category 2 with no finished attic. Keep the house constant. Filing it on 31 December 2024 gives raw maxima of 67 Bbio points, 67.5 Cep, 49.5 Cep,nr and 1,850 °C·h. On 1 January 2025 these are 67.9, 71.25, 52.25 and 1,850.

Two changes explain the difference. See the [earlier R.172-4 tables, pp. 6–7 and 10–12](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/chapitre1a3_annexe_r172-4_avant-retex2024.pdf), [décret 2024-1258, art. 2 II 1° and 4°, art. 3](https://www.legifrance.gouv.fr/eli/decret/2024/12/30/ATDL2426650D/jo/texte) and FAQ RE2020 212, whose ministry address no longer answered on 21 December 2026.

| MI input | 2022 to 2024 | 2025 |
| --- | ---: | ---: |
| Bbio surface points up to 100 m² | 49 − 0.50 S | 49 − 0.49 S |
| Above 100 through 150 m² | 19 − 0.20 S | 18 − 0.18 S |
| Above 150 m² | −11 | −9 |
| Mcgéo below 400 m in H2d | −0.15 | −0.10 |
| Mcgéo below 400 m in H3 | −0.20 | −0.15 |

S is mean habitable area per dwelling in m². Divide the points by 63 to obtain the Bbio modulation. The energy modulation uses the same denominator of 55 for the surface term in both Cep maxima. At 400 m the geography table moves to the second row in both editions. The independent cooling allowance table has overlapping printed columns at 400 and 800 m. At those exact altitudes a positive allowance remains unsupported.

The established category follows [R.172-4 Chapter V](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000045292987/2024-12-12). Category 2 requires every non-transient room to qualify. A whole-house noise class alone is insufficient. The category 1 and 2 single-house DH limits remain unchanged (III.IV.1).

The [ministry consolidated texts](https://rt-re-batiment.developpement-durable.gouv.fr/textes-en-version-consolidee-a617.html) split the requirements at the filing date. The ordinary residential calculation on either side of this boundary uses the same arrêté of 4 August 2021. The [August 2024 amendment](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000050145618) concerns light recreational accommodation. The thermal calculation retains the [April 2022 correction to ventilation](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000045571217) and the [December 2022 amendment](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000046829490) as applicable to this scope. See also the [1 February 2023 text](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000047358526).

Annexe II §5.2.2, equations 127–128 and Table 11 convert imported final energy by carrier. Annexe III §13.2.3 accounts for the posts. Under §13.3.3, the cooling addition for an uncooled group is annual only. Equation 2493 caps this house's DH at 1,250, subtracts 350 with a zero floor, and multiplies by 0.011 and the climate and altitude factor. Divide by 2.3 for the final electricity equivalent. Equation 2494 adds the result to the annual total. A cooled group gets no addition. An actual hydraulic pump's electricity remains in the physical imports.

## Method references

The [edition selection](../src/method/core/regulatory/residential-edition.ts) follows the supported windows of décrets 2024-1258 art. 3, 2026-16 art. 6 and 2026-200 art. 3. See the [single-house maxima](../src/method/core/regulatory/calculators/residential-mi-maxima-raw.ts) for Annexe R172-4 chapters I.X–XI, I.XIII, II.I–II and III.I–II, and the [DH maximum](../src/method/core/regulatory/calculators/dh-maximum-raw.ts) for chapters II.IV and III.IV.1. Those of [flats](../src/method/core/regulatory/calculators/residential-collective-maxima-raw.ts) follow III.I.2 and III.II.2. The [edition tests](../tests/editions.test.js) exercise the boundary dates, attribution checks and both DH categories.
