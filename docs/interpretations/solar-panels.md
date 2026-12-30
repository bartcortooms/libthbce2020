# Solar panels

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md).

## Panels of a building and of a study file

- **AMB-224 · The solar panels of a building of flats cover a fraction of all its uses** (§13.4.3, Eqs. 2517–2519, 2523, 2524, 2527–2529, 2535 and 2536, pp. 1392–1394). The method adds up what all panels of the building make in an hour, and covers the same fraction of every use of electricity in the building with it. The library calculates the mean home, so it has to know how many homes the panels serve.
  - *`homes`* says so. It is required from two homes up. Each home then gets an equal part of the electricity. In version 0.10.0, the first with flats in Cep, the panels were set against the use of one mean home, so a building of four flats seemed to have its panels four times.
  - *Two zones.* The same fraction of every use in the building is covered (Eq. 2536), so each zone gets its part by what it uses in that hour. `simulateZones` takes the use of the other zone from its year. What a zone uses does not depend on the panels.
  - *An hour in which nobody uses electricity* has all of it exported. The text gives no part for each zone, and the library takes the floor area. Cep does not depend on it.
  - *Limits.* Panels on the ground or on another building, which the project shares out (Eq. 2525), are not calculated.
- **AMB-225 · Solar panels of a study file** (§§12.3, 12.4 and 16.22.3). `importRseeEnergy` and `importRseeZones` read the panels on a building, with one kind of panel behind each inverter. The chapter on panels does not list the codes of a file. For the panels of a solar water heater, Tableau 418 (pp. 1819 and 1820) gives fields with the same names and their codes. The library reads them like this:
  - *Kind of cells.* The codes count from 0 to 5 (p. 1347), in the order of the text (p. 1349).
  - *Space behind the panels.* 0 free, 1 confined, 2 other (p. 1820). This is also the order of p. 1351.
  - *Status of the values.* 0 default, 1 declared, 2 justified, 3 certified (p. 1819). Certified values count as they are entered. For the others the text takes a margin: 0.9 of a justified peak power, and 0.8 of a declared or default one (p. 1349). *Doubt: small.* The table belongs to another component, but the name of the field, the four statuses and their margins are the same. For some other components 0 is certified. With that order the power of certified panels would be a fifth lower.
  - *Limits.* Refused: a measured efficiency curve of the inverter, because the file does not say at which loads (offices read one, [AMB-413](offices.md#cep-of-offices)), obstacles around the panels, panels that the project shares out (Eq. 2525), and those of a row of houses.
- **AMB-373 · A negative temperature coefficient of solar panels in a study file** (§12.3, Tableau 327, p. 1347). The text wants the loss of power for each kelvin, from 0 to 0.006. Data sheets print the change of power, which is negative, and a file can hold that number, such as −0.0029.
  - *What we do.* We take it without its sign and give the note `SOLAR_PANEL_LOSS_SIGN`. The number is then in the range of the text.
  - *The other reading.* With the sign, panels would give more as they get warmer. No panel does, and the text does not allow the value.
  - *Doubt: small.* In the one study that has this, `rset-j`, the panels make 3 % more here than in the file. With the sign they would make still more.
- **AMB-237 · The power of an inverter that nobody declared** (§12.4.3, p. 1354, against p. 1349). By default it is 0.8 × N × Pc. The text takes Pc from the settings of the panels: « hérité du paramétrage du champs photovoltaïque ». On p. 1349 the peak power that was entered is lowered by a margin of 0.9 or 0.8 when it is not certified.
  - *What we do.* Pc is the value that was entered, before the margin. An inverter is chosen for the panels on the roof, and the margin is about how well their power is proven.
  - *The other reading.* The lowered value, which has the same symbol. The library took it before version 0.13.0, and the [specification](../../spec/README.md) chooses it with this doubt. The inverter is then smaller by the margin, and it switches off in some hours of strong sun.
  - *Doubt: medium.* Official results with panels that are not certified fit the entered value. The difference is small: nothing for certified panels, and about 0.4 % of Cep in a house with declared ones.
