# What the numbers establish

The purpose of this library is to inspect and reproduce a calculation. The results are **not certified RE2020 assessments**. There are material differences from the official tool, particularly in summer discomfort.

## Reproducible checks in this repository

Run `npm run check` after `npm ci`. The tests use deliberately constructed teaching data. No paid tool, login, climate download or private reference file is required.

- The small network is checked against independent balances, response columns and limiting cases. The three-node solver in the annual engine also handles signed or isolated cases that the small teaching network rejects.
- The electric example is solved over all 8,760 hours. Each Th-B hour is replayed with the separate small solver. Air, surface and mass temperatures at the mean and endpoint agree within 10⁻⁸ K. The absolute heat balance residual stays below 10⁻⁶ W. The checks include setpoint control, physical gains, radiative losses and storage.
- For three kinds of [water cylinder](storage.md), every hour's change in stored heat is reconstructed from all four water temperatures. Energy flows also reconcile with each month and the year. Instantaneous equipment has no cylinder record.
- The Th-D test reconstructs DH from occupancy, the adaptive-period flag, the corrected operative endpoint and the corrected comfort limit. It also checks the count at and above the threshold.
- Hourly imports are summed independently. The equipment examples check monthly against annual quantities, fuel factors, the cooling addition and the split of photovoltaic output across regulated uses, household appliances and exports. The heated-floor tests compare otherwise identical declarations with and without separate cooling or PV.
- Exercises for pitched roofs, collective housing and separate building parts check geometric identities, occupant and ventilation inputs, group ownership and area-weighted results. The synthetic exercises have no independent official end-to-end comparison.
- The plan, climate and installation tests check valid declarations alongside rejected combinations. A zero value, a missing input and a refused computation have different meanings.

These checks establish internal consistency and protect known examples against unintended changes. Two implementations of the same interpretation can share an error.

## Public tenders

The [case list](../tests/tenders.json) identifies 27 public procurement studies by anonymous ID. These are the only external test cases in this repository. Ordinary unit tests and teaching examples use constructed inputs. The tender documents contain project identities and must stay private. Keep working files, extracted values and derived reports under the ignored `.local/` directory.

- Three studies have PDF reports only. Review their displayed results manually and record missing declarations before attempting a simulation.
- The other 24 have 33 distinct RE2020 XML files with 114 detailed group records. Some dossiers contain several editions or repeated exports of a project. File and group counts do not measure independent buildings. Each list item records the engine version followed by the number of detailed groups.
- The optional check reads only the installed files. It checks input and output edition, group count, finite nonnegative DH, ordered hour counts and agreement with any repeated project summary. A summary can list only some groups. A PDF check verifies its header only.

### Check the local files

Use Python 3 and `defusedxml`. For each XML use `.local/tenders/<case>/<sha256>.xml` with the lowercase digest of the original bytes. For a report use `.local/tenders/<case>/report.pdf`. The digest detects a file changing under its existing name. The case list contains no original file hashes or result values.

```sh
python3 tests/tenders.py rset-e
python3 tests/tenders.py
```

A missing file fails this explicit check. Running `npm run check` alone requires no tender documents. Passing the local check establishes internal consistency of the records only. **No tender case has a verified end-to-end comparison in this library yet.**

For a numerical comparison, map the declarations independently of their outputs. Preserve the study edition, site, group boundaries and installation. Use the matching conventional years. Report missing inputs and unsupported systems explicitly. Compare the same groups and periods, keeping case identities and raw results private.

## Imported study files

[Importing a study](rsee.md#agreement-with-the-official-engine) compares this library with the results stored in study files, using conventional weather held locally. For about 100 constructed single-family inputs without automatic shutters, Bbio is within 1 % of the stored result for most and within about 3 % for all. The largest gaps are a zone 10 m high and a roof pitched at 35°. Monthly cooling is a little higher in May and lower in July and August. Houses with automatic shutters differ more: their files hold no controller settings, so the shutters are imported as manual ones unless the settings are supplied. The import report says for each file whether every input of the Th-B calculation was read, and otherwise what is computed differently and in which direction. The same page gives the table of cases, the real-house comparison and what remains unexplained.

The comparison covers Th-B only, since the import carries no equipment. The study files, their results and the weather stay outside this repository.

## Known differences from the regulatory engine

Each row is a place where this library is known or suspected to compute differently from the regulatory engine. In each row the library follows the printed method and comparisons point to another behaviour in the engine. The [reading guide](decisions.md#where-the-model-and-observed-results-differ) lists them by local key.

| Where | What this library does | Results affected | Size recorded here |
| --- | --- | --- | --- |
| Start of the cooling season, Annexe III §4.5.3.3, Eqs. 60–61 | Counts half of the occupied excess above the cooling setpoint, as printed. Comparisons suggest the engine counts all of it. `SeasonAuthorizationThB.pushHour` in [season-authorization-thb.ts](../src/method/core/seasonal/season-authorization-thb.ts) | The day cooling starts, so spring cooling need and Bbio | Not measured |
| Th-B window opening outside the cooling season, §5.13.3.1.2 | Keeps manual windows closed whenever cooling is not authorised, as printed. Comparisons are consistent with an engine that lets them open. `computeModExtManualThB` in [bay-opening.ts](../src/method/core/ventilation/bay-opening.ts) | Cooling need in spring and the start of the cooling season | The imported cases show 0.1 to 0.4 kWh/m² more cooling in May. This rule is a candidate cause. It has not been isolated |
| Air transfer between storeys, §5.6.3.1.4, Eq. 138 | Gives housing no vertical air transfer at any zone height, as printed. Some results are consistent with transfer from 3 m. `resolveVerticalPermeabilityIndicator` in [infiltration-calculator.ts](../src/method/core/ventilation/infiltration-calculator.ts) | Infiltration, so heating need | The imported case with a zone 10 m high: Bbio −3.0 %, heating −9.1 % |
| Roof pressure coefficient, §5.6.3.1.3, Table 23 | Uses the conventional roof column whatever the slope. Comparisons suggest the engine reads the actual slope. `TABLE_23_PRESSURE_COEFFICIENTS_H_MOY_BELOW_15_M` in the same file | Infiltration under a pitched roof | The imported case with a 35° roof: Bbio +1.0 %, heating +4.2 %. The [import page](rsee.md) attributes that case to radiation exchange. This column is a second candidate. Neither has been isolated |
| Night closure of automatic shutters, §5.9.3.2.7.1 and Figure 44 | Closes an automatic shutter with a twilight clock fully on winter nights, as printed. The results of ten houses of one dossier (engine 2025.E1) show no such closure. Five houses of another (2022.E3) are inconclusive. `computeAutoRprot` in [gpm-control.ts](../src/method/core/solar/gpm-control.ts) | Heating need of a house with automatic shutters | Heating −2 to −7 % on those ten houses once the controller settings are supplied to the [importer](rsee.md#automatic-shutters). Not isolated: the reading of the file's clock type is a second candidate |
| Opening height for window airing, §5.13.3.2.3 | Applies the 1.5 m general rule and its exceptions to a declared house. A study file can carry another height, which the [importer](rsee.md) keeps. [opening-stack-height.ts](../src/method/core/ventilation/opening-stack-height.ts) | Airflow through open windows, so cooling need and DH | Not measured |
| Summer solar factor of opaque walls in Th-D, §5.17.3.3, Eqs. 291–292 | Uses the summer factor during the adaptive comfort period, as printed. Displayed engine results match the winter factor all year. [dh-comparison.ts](../src/method/simulation/dh-comparison.ts) | DH, and the cooling addition in Cep | Varies with the house. The `2025.E1.0.0:opaque` [profile](comfort-comparison.md) isolates it |
| Sun on simplified thermal bridges in Th-D, §5.18 | Splits the length into four vertical quarters. Displayed engine results match the full length under horizontal irradiance. [thermal-bridge-radiation.ts](../src/method/core/solar/thermal-bridge-radiation.ts) | DH | Varies with the house. The `2025.E1.0.0:solar` profile isolates it |
| Ventilation air mass and tank surroundings in Th-D | Uses humidity-dependent air densities and the 23 °C indoor convention for a dedicated heat-pump water heater | DH | The full `2025.E1.0.0` profile isolates both |

In two places the library departs from the printed method and agrees with observed results instead. The default standby loss of a condensing boiler uses the 2012 correlation, because the printed expression (Eq. 1074) gives implausible losses. A heat pump that is the only heating generator keeps its restart electricity in the total. The [equipment choices](choices-equipment.md) and the reading guide describe both.

These rows come from comparisons on a limited set of cases. They are not a complete list, and none has been confirmed against the engine's own code.

## Summer comfort

Earlier experiments showed substantial disagreement in DH. The [comparison profiles](comfort-comparison.md) help isolate the effect of opaque solar factors, bridge exposure, ventilation mass flows and tank ambient. They can improve one design and worsen another. The tender checks do not yet establish whether these differences recur in real projects.

The workbook itself can also matter. In H1c the conventional Th-D outdoor temperature is 1.095 K lower than Th-BC outside the heatwave interval. Keep the original values and apply the documented [site correction](climate.md) once.

## Additional equipment cases

Instantaneous gas water heaters can show material differences in standby fuel. Inspect the [hourly accounts](gas-water.md) before interpreting a total. Integrated backup uses the §9.9.3.2.1 initial temperature of 50 °C at h−1. The earlier reading needed at h−2 by Eq. 1814 uses the same temperature under the library's conventional start. This assumption can affect the first thermostat decision.

## Boundaries

The all-indicator house calculation covers the implemented single-house, single-group service combinations. An unsupported installation, missing product, unmapped service stock or unestablished regulatory election should produce a refusal. Individual equipment support does not imply every possible combination. In particular a reversible air/water machine shared between heating, cooling and domestic hot water has no admitted Th-C calculation here. The selected permit-date scope is documented in [editions.md](editions.md).

The [calculation notes](decisions.md) distinguish source requirements, interpretation choices and measured discrepancies. An equation reference indicates the intended rule. Agreement with a regulatory product requires separate evidence.
