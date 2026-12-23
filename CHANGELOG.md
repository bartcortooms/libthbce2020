# Changelog

Each version says what it changes in **calculated results** and in **declarations and the interface**. [Releases](docs/releases.md) explains when the version changes. The newest version comes first, and a version is released when its [tag](https://github.com/bartcortooms/libthbce2020/tags) exists.

**Since 0.3.0, not released yet.** No calculated result changes. `importRsee` and `rseeResults` also return the DH, Cep and Cep,nr of a study with their ceilings, when the file holds them ([what is read](docs/rsee.md#import-a-house)).

## 0.3.0

The first version to be tagged. It is compared with the first commit of this repository (`b13bc3c`). Every commit between the two also calls itself 0.2.0, so a report that says 0.2.0 does not identify one calculation.

### Calculated results

- **Air moisture:** the ratio of the molar masses of air and water uses 28.976 g/mol, as Table 21 prints it, instead of 28.97. Every indicator of an unchanged declaration can move. On the 21 examples the change stays below 0.0001 %, with one exception. The water heater of `floor-pv` charges at other hours: its final energy falls by 0.04 % (1.1 kWh a year) and its Cep by 0.03 kWhep/m². (#86)
- **Examples start the mass at 18 °C** in Th-B instead of 19 °C. Bbio of the 76 m² example goes from 109.20 to 109.29 points. A declaration that gives its own starting temperature is not affected. (#81)
- **Automatic shutters and roller blinds** keep the last temperature limit passed when the season, the light, the wind or the occupancy changes. Many studies that stopped with an error for lack of this now give a result. A study that already gave one keeps it. (AMB-083)

Nothing else moves a result. With the former molar mass put back, all 8,760 hours of the 18 example houses and the results of the three Th-B examples equal those of `b13bc3c` to the last bit, for the same declarations.

### Declarations and interface

Changed, and may need an edit:

- A `StudyDeclaration` saved by 0.2.0 with an electric tank must have `"DEC-005:CONVENTIONAL_START"` replaced by `"AMB-062:CONVENTIONAL_START"` in `start.thc.directJouleTank.origin`. Otherwise final energy, Cep and Cep,nr return `execution_error`. Compact houses are not affected. (#87)
- A text in the detail of a report: `controllerConvention` is now `AMB-062:PROGRAMMING_AND_EQ1814_AND_EQ1815`. Some error messages have new wording. (#87, #94)
- The [comparison profiles for summer comfort](docs/comfort-comparison.md) have new names that say they are our own hypotheses. `2025.E1.0.0:opaque`, `2025.E1.0.0:solar` and `2025.E1.0.0` are now `hypotheses:opaque-sun`, `hypotheses:opaque-sun+bridge-sun` and `hypotheses:opaque-sun+bridge-sun+vent-air+tank-room`. The old names are refused, also in a saved declaration. `report.dh.detail.calculationBasis` lists the rules in `rules`. Their results are the same.
- `ledger: true` accepts `dh` as well as `bbio`. A run that requests both returns more lines. (#84)

Added:

- `importRsee`, `inspectRsee` and `rseeResults` read the envelope of a house from an [RSEE study](docs/rsee.md). `exportRsee` writes one.
- `houseCeilings`, `slabOnGround`, `buriedWall`, `hygieneFlows`, `dryAirDensity` and `departmentClimateZones` give an application the [inputs of its own building](docs/api.md#calculate-the-inputs-of-your-own-building) and its ceilings without a simulation. (#98)
- `heatBudgetDays` gives the [heat budget](docs/budget.md) by day as well as by month.
- `hours.comfortLedger` gives the [heat account of the Th-D hours](docs/comfort.md#see-where-the-heat-of-an-hour-comes-from). (#84)
