# Problems in the official text: Greenhouse gas of the energy

Sheets: Annexe II. [Contradictions](#contradictions): 2, [Gaps](#gaps): 2, [Unclear wording](#unclear-wording): 3.

[All chapters](../ISSUES.md), with what the kinds mean and how far to trust this list. Written by `tools/issues.py`: change the component, not this file.

## Contradictions

### Is the energy that enters the equations that of the whole building or that of one square metre?

[Greenhouse gas of the energy that a building uses](../components/greenhouse-gas-of-energy.yaml), `energy-per-square-metre` · Eqs. 72, 74 and 75, pages numbered 71 and 72, against Eqs. 128 and 130, pages numbered 94 and 95, and Table 332 of Annexe III, p. 1368 there

- `whole-building` **(chosen)**: That of the whole building. The division by the area in the equations then gives a result per m².
- `as-delivered`: The number that Annexe III delivers, which is already per m². It is then divided by the area twice.

Status: Shown from the units. No official answer known.

### Does energy that the building exports change this result?

[Greenhouse gas of the energy that a building uses](../components/greenhouse-gas-of-energy.yaml), `export-of-energy` · Section 4.3, page numbered 71, against Table 1, page numbered 8

- `not-counted` **(chosen)**: No. Section 4.3 gives this contribution an impact in the operation phase only, and has no term for export.
- `counted`: Yes. Table 1 ticks the benefits and burdens of export for the contribution of energy. Not calculated here.

Status: Settled by the pages numbered 51 and 96.

## Gaps

### Is a kilowatt-hour of fuel counted on the lower or on the higher heating value?

[Greenhouse gas of the energy that a building uses](../components/greenhouse-gas-of-energy.yaml), `heating-value-of-the-kilowatt-hour` · Section 4.3, pages numbered 71 and 72, and Annexe III, p. 721

- `lower` **(chosen)**: On the lower one, as Annexe III delivers it. DE must be for the same kilowatt-hour.
- `higher`: On the higher one. Then multiply the energy by the ratio of the two values first. Not calculated here.

Status: No official answer known.

### In a building with several uses, by which area is the energy of one part divided?

[Greenhouse gas of the energy that a building uses](../components/greenhouse-gas-of-energy.yaml), `area-of-a-part-of-a-building` · Section 4.3, page numbered 72, the paragraph on such buildings

- `area-of-the-part` **(chosen)**: By its own. The result of the building is then the mean of the parts, weighted by their areas.
- `area-of-the-building`: By that of the whole building. The results of the parts then add up to that of the building. Give the whole area as SREF, and the energy per m² of the whole building, to calculate it.

Status: No official answer known.

## Unclear wording

### Does the lump sum for cooling of an uncooled building give off greenhouse gas?

[Greenhouse gas of the energy that a building uses](../components/greenhouse-gas-of-energy.yaml), `lump-sum-for-cooling` · Eqs. 72 and 74, page numbered 71, and Annexe III, p. 1385

- `not-counted`: The text does not name it, and it is not counted.
- `counted` **(chosen)**: Count it as electricity for cooling.

Status: Eqs. 72 and 74 with p. 1385 settle it together.

### Does the energy of plug loads count?

[Greenhouse gas of the energy that a building uses](../components/greenhouse-gas-of-energy.yaml), `plug-loads` · Eq. 72, page numbered 71, which adds all uses, against section 1.1, page numbered 6

- `not-counted` **(chosen)**: No.
- `counted`: Yes, like any other use.

Status: Settled by section 1.1.

### Which year does the yearly dynamic result stand for?

[Greenhouse gas of the energy that a building uses](../components/greenhouse-gas-of-energy.yaml), `year-of-the-yearly-result` · Eq. 75, page numbered 72

- `as-printed` **(chosen)**: Year a. There is one result for each year, and together they give Eq. 74.
- `mean`: The mean of the period, as Eq. 73 does for the static result. It is then the same for every year.

Status: Eq. 75 settles it as printed: it has the weight of year a and no sum.
