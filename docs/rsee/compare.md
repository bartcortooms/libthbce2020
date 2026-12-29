# Our results beside those of a study

Part of [Open a study exported by an RE2020 tool](../rsee.md).

## Comparing with the results in a file

`benchmarks/rsee.js` imports study files, computes them with conventional weather files you hold locally and prints the file's values beside the computed ones. Neither the studies nor the weather are in this repository, nor any figure of the official engine for a constructed case.

```sh
npm run build
node benchmarks/rsee.js path/to/weather path/to/study.xml path/to/case-directory
```

### What differs, in words

For ordinary houses without automatic shutters the two calculations are close. The importer and its defaults were not adjusted to that comparison. Four causes are isolated, and in each this library follows the printed text:

- **A tall heated zone** loses less air here, because the text gives housing no air transfer between storeys ([#64](https://github.com/bartcortooms/libthbce2020/issues/64)). [A comparison](../comfort-comparison.md#the-same-for-bbio) shows how much.
- **A pitched roof** lets more air through here, because the roof pressure column does not follow the slope ([#65](https://github.com/bartcortooms/libthbce2020/issues/65)). It is infiltration, not radiation.
- **Thermal bridges without an orientation** receive less sun here, so cooling is lower ([#66](https://github.com/bartcortooms/libthbce2020/issues/66)).
- **Windows stay shut outside the cooling season**, so cooling is higher in spring ([#67](https://github.com/bartcortooms/libthbce2020/issues/67)).

In a house with openable windows Bbio can count more cooling in spring than the file. The text keeps the windows shut before the cooling season, so the house gets warm and that season starts earlier ([known differences](../validation.md#known-differences-from-the-regulatory-engine)).

### Rows of houses

Two rows of houses, each written as one zone and one group, were compared with their files for Bbio, DH and Cep. The studies are not public, so this is in words.

- **Bbio, Cep and lighting are close.** Heating is slightly below the file in every winter month. Air transfer between storeys accounts for it: with it the winter months of the Bbio agree ([#64](https://github.com/bartcortooms/libthbce2020/issues/64)).
- **The cooling surplus of the Bbio sits in May and June**, in which the files need no cooling at all. It goes away when windows may also open outside the cooling season ([#67](https://github.com/bartcortooms/libthbce2020/issues/67)).
- **Air inlets do not count in these files.** In a rough trial that counts them in the Bbio, heating is far above the file. That supports [AMB-165](../interpretations/openings.md) and does not replace the reasons from the text.
- **DH depends strongly on how far the windows open.** These files mark the opening ratio as a default. With the number written beside that mark DH is clearly higher here, and with the value of Tableau 44 it is close ([#270](https://github.com/bartcortooms/libthbce2020/pull/270)). With our [hypotheses](../comfort-comparison.md) for the sun on walls and thermal bridges added, it is lower than the files.
- **Hot water needs slightly more energy here.** The electric element in the tank does more of the work, and the heat pump less. Whether the hours of its programme are named after their start or their end has an effect of that size. The library takes the start, as p. 1112 says. One row fits the end and the other lies between, so this does not settle it.

### Houses from two public tender dossiers

Fifteen houses of two dossiers were imported: A1 to A5 (engine 2022.E3) and B2 to B12 (engine 2025.E1), all in zone H2b. Every shutter of these houses is automatically managed, with a twilight clock and without presence detector, and neither file holds controller settings. The comparison is with the results printed in each file, which are part of the public tender.

| Import | Houses | Bbio Δ | Heating Δ | Cooling in file | Computed |
| --- | --- | ---: | ---: | ---: | ---: |
| Default: manual motorised | A | +9 to +13 % | +5 to +8 % | 0.3 | 1.8 to 2.0 |
| | B | +9 to +11 % | +3 to +6 % | 0.6 to 1.1 | 2.3 to 3.3 |
| Automatic, settings supplied | A | −0.8 to −0.3 % | −2 % | 0.3 | 0.7 |
| | B | −1.3 to 0.0 % | −2 % | 0.6 to 1.1 | 1.0 to 1.3 |
| Same, clock type replaced by 0 | A | +2.6 to +3.2 % | +2 to +3 % | 0.3 | 0.6 to 0.7 |
| | B | +3.6 to +5.5 % | +4 to +6 % | 0.6 to 1.1 | 1.0 to 1.3 |

The supplied settings were 20 000 lux, 26 °C and 25 °C. They come from neither the method nor the files and are not a default of this library. They were found by a search, described below, and are given here so that the figures can be reproduced:

```sh
node benchmarks/rsee.js --automatic=20000,26,25 path/to/weather path/to/study.xml
node benchmarks/rsee.js --automatic=20000,26,25 --clock=0 path/to/weather path/to/study.xml
```

What these runs establish:

- **The cooling surplus of the default import is the manual approximation.** Without any shutter these houses need 4.0 to 6.5 kWh/m² of cooling, as manual shutters 1.8 to 3.3, as automatic ones 0.6 to 1.3, against 0.3 to 1.1 in the files. Automatic management closes an empty house by day in summer (75 or 100 %, Figure 44), which a manual shutter does not.
- **The remaining cooling surplus, 0.1 to 0.4 kWh/m², is not specific to shutters.** It has the character of the spring surplus described above ([#67](https://github.com/bartcortooms/libthbce2020/issues/67)).
- **The settings can be recognised from a result the Bbio does not use.** Each file prints the number of occupied daylight hours with at least 300 lux of daylight indoors (Annexe III §7.1.3.5, Eq. 785). On the 15 houses it is 7 to 58 hours off with manual shutters, 120 to 226 without shutters, and 0 to 22 with automatic ones at 20 000 lux and 26 °C. At 15 000 or 25 000 lux, or with the high limit at 25 or 27 °C, the mean gap is two to five times larger. A low limit of 24 or 25 °C gives the same count. Within that neighbourhood the computed Bbio moves by about 0.5 point at most.
- **The night closure of Figure 44 fits both dossiers.** Figure 44 closes an automatic shutter fully on winter nights, and both files declare a twilight clock, which tells day from night. Computed that way, heating is about 2 % below the files in both dossiers, and its worst month is 0.10 to 0.17 kWh/m² off. With no day and night distinction (clock type 0) heating is 2 to 6 % above the files and the worst month 0.12 to 0.32 kWh/m² off.
- **Nine houses of dossier B declare an airtightness measured by sampling.** The method multiplies such a value by 1.2 (§5.6.3.3.3). Carried as entered, their heating is 6 to 7 % below the file, while the tenth house of the dossier, which is not sampled, is 2 % below like those of dossier A. With the multiplier all ten are 1.6 to 2.1 % below.
- **These houses also hold what the import leaves out or reads in its own way.** All fifteen have air inlets and bays marked for rooms with passing occupancy, and several have a horizon mask or a bay facing an unheated space. The effect of each on these figures has not been measured.

Lighting needs are equal in all variants. The loss coefficients rebuilt from the imported walls and bridges equal those printed in dossier A to two decimals, so the envelope is carried exactly.

Read the default Bbio of a house whose automatic shutters have no settings in the file as an upper estimate, some 9 to 13 % above the figure in the file.
