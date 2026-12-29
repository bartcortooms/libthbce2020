# Doubts without a clear effect: Greenhouse gas of the energy

Sheets: Annexe II. The [first page](../DOUBTS.md) explains the words and the levels. Written by `tools/doubts.py`: change the component, not this file.

## Weaker evidence, effect unknown

| Question | We follow | What speaks for the other answer | Doubt | Effect |
| --- | --- | --- | --- | --- |
| Does energy that the building exports change this result?<br>[greenhouse-gas-of-energy.export-of-energy](../components/greenhouse-gas-of-energy.yaml) = `counted` | No. Section 4.3 gives this contribution an impact in the operation phase only, and has no term for export. | Table 1 (page numbered 8) ticks the benefits and burdens of exported energy for the energy contribution. | medium, `outvoted` | Not calculated: this option has no formula. Its effect is unknown, not zero. |
| In a building with several uses, by which area is the energy of one part divided?<br>[greenhouse-gas-of-energy.area-of-a-part-of-a-building](../components/greenhouse-gas-of-energy.yaml) = `area-of-the-building` | By its own. The result of the building is then the mean of the parts, weighted by their areas. | The list of symbols describes the area in the equations as that of the building. For materials, Eq. 29 (page numbered 62) divides the sum of all parts by the area of the whole building. | medium, `inferred-both-ways` | No number: this is about an input. The difference lies in what the project or the program gives. |
