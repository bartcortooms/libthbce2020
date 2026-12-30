# Open typical weather years

The Atelier runs on these years. The conventional RE2020 weather files may only be used for
regulatory calculations and may not be redistributed, so they are not here.

| Zone | Station | Typical year | Summer-comfort year |
|---|---|---|---|
| H1a | Trappes | `H1a.csv.gz` | `H1a.summer.csv.gz` |
| H1b | Nancy-Essey | `H1b.csv.gz` | `H1b.summer.csv.gz` |
| H1c | Mâcon | `H1c.csv.gz` | `H1c.summer.csv.gz` |
| H2a | Rennes-Saint-Jacques | `H2a.csv.gz` | `H2a.summer.csv.gz` |
| H2b | Tours | `H2b.csv.gz` | `H2b.summer.csv.gz` |
| H2c | Agen-La Garenne | `H2c.csv.gz` | `H2c.summer.csv.gz` |
| H2d | Carpentras | `H2d.csv.gz` | `H2d.summer.csv.gz` |
| H3 | Marignane | `H3.csv.gz` | `H3.summer.csv.gz` |

The stored files leave out the two sun columns, which the page computes.

**Typical year.** Built by ISO 15927-4 from the hourly records of the zone's reference station,
2000–2018: for each calendar month, the year whose daily temperature, radiation and humidity
distributions are closest to the station's long-run ones.

**Summer-comfort year.** The typical year with 902 hours replaced by the station's own record of the
2003 heatwave. The `.summer` file holds only those hours; `examples/studio/weather.ts` puts them back.

`provenance.json` records, per zone, the station, the year each month comes from, how each column
was built and the sources. `stations.ts` is the part of it the page reads.

**The summer year of H1c.** The official summer-comfort file of this zone is too cold by 0.005 °C for each of
the 219 m of its station, 1.095 °C ([what we found](../../docs/errors-in-the-text.md#an-error-in-the-weather-of-zone-h1c)).
With the rules closest to official results the page lowers the air temperature of `H1c.summer` and the hours
around it by the same amount when it reads the year (`lowering` in `examples/studio/weather.ts`). The files here
stay as they were built, at sea level, and by the text the page uses them so.

**These are estimates, not regulatory weather.** A Bbio computed with them differs from one computed
with the conventional files by about 4 % on average.

**In the page.** The build does not copy these files as they are. `pack.js` writes the steps from hour
to hour as whole numbers, in half the space, and `examples/studio/table.ts` gives the very same text
back, down to the sign of `-0.0`. The build stops if it does not.

## Future climates

`<zone>.2c`, `<zone>.27c` and `<zone>.4c` hold the same pair of years for metropolitan France at
+2 °C, +2.7 °C and +4 °C since pre-industrial times: the levels of the reference warming trajectory
for adaptation (TRACC), expected around 2030, 2050 and 2100. They are the files *Données climatiques
prospectives pour le bâtiment* published by ADEME, Météo-France, CSTB and DHUP: a typical year and the
same year with a heatwave, for the same eight stations, drawn from one bias-corrected climate model.

`import-future.mjs` converts them to the columns `loadClimate` reads:

- air temperature and humidity are brought to sea level, as the library expects;
- humidity is derived from relative humidity, temperature and pressure, because the published
  specific humidity is rounded to 1 g/kg;
- cold water follows the Hendron & Burch mains correlation on the year's daily means, as for today's years;
- values beyond what the method accepts (50 °C, 25 g/kg) are held at the limit. `future.ts` records how
  many hours this touches in each file, with each year's mean and peak temperature. The largest case is
  Rennes at +4 °C: 20 heatwave hours above 50 °C, up to 54.8 °C in the published file.

These files are described by their publishers as non-regulatory. Steps between levels are uneven and
some heatwaves are implausibly hot; the Atelier says so where a future climate is chosen.

No stored year carries the sun's height and azimuth: `sun.ts` computes both in the page, and
`import.mjs` checks that this reproduces today's years exactly.

## Sources and licence

- ADEME, Météo-France, CSTB, DHUP, *Données climatiques prospectives pour le bâtiment* (data.ademe.fr and
  data.gouv.fr, datasets `donnees-climatiques-prospectives-france-2c`, `-27c`, `-4c` and their
  `-vague-de-chaleur` variants), retrieved 21 December 2026. Licence Ouverte 2.0 (Etalab).

- Météo-France, *Données climatologiques de base – horaires et quotidiennes* (data.gouv.fr),
  2000–2018, retrieved 23 September 2026. Licence Ouverte 2.0 (Etalab).
- PVGIS 5.3 hourly series, PVGIS-SARAH3, © European Union (Joint Research Centre), with SARAH-3
  © EUMETSAT CM SAF. CC BY 4.0. Used only where a station has no radiation record.

The data has been modified: months selected and joined, missing radiation rebuilt, columns converted.
`import.mjs` imports the years once built.
