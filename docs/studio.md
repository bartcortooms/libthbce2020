# The Atelier

Run `npm run studio` and open the first address it prints, or open `dist/studio.html` in a current browser after `npm run lab`. The page is one self-contained file. It runs locally, including from disk, with no account and no weather download. The teaching climate, controls, constructions and products are examples. They do not establish compliance.

The page opens in French. Choose **EN** in the header for English. The choice is remembered on the device.

## One sheet, one column per house

The page is a comparison sheet. A column is a house. A line is a figure or a characteristic of the house. Every house is calculated over a whole year, hour by hour, in a web worker.

| Part | What it holds |
| --- | --- |
| Headline | The verdict in one sentence: whether the house stays under its ceilings, or how many of the compared houses do. The line under it says what the result is not, and opens **Origine et limites · Origin and limits**: weather source, assumptions, validation limits. |
| Ce que la RE2020 juge · What RE2020 judges | Bbio, DH and Cep, each with a plain name, what it measures, its unit and its ceiling. All columns of a line share one scale. The black tick is the ceiling, the ring is the first house. **Cep,nr** joins the three as soon as a house exceeds that ceiling. |
| Et si… ? · What if…? | Questions such as "…it had triple glazing?". Each one prints the physical values it changes and adds a column: the same house, one thing changed, the year recalculated. |
| La maison · The house | One line per characteristic: type, equipment, place, climate, insulation, glazing, large window, opening, airtightness, weight, width. Each cell gives the plain word and the value the calculation uses. An equals sign means the same as in the first house. |

The house you first see is a typical new house in Tours: an air-to-water heat pump with a certified rating, humidity-controlled ventilation, roller shutters and median insulation. It respects its ceilings with little margin.

### Where a number comes from

A line with a chevron opens on its operands: Bbio on its three weighted needs, then on the heat each wall, window and air flow loses or brings; DH on its months; Cep on its uses. Choose any cell to have it explained beside the sheet: what it judges, what moved it since the first house, the formula with its numbers, the legal reference, the months, and links to the close views. On a narrow page the explanation opens under the chosen line.

Dotted terms open a short definition in place. **Glossaire · Glossary** in the header lists all of them.

### Change something and take it back

Choose a characteristic to see its possible values, each with its physical value, and an exact value where there is one. Then choose between two buttons: add a column with this choice, or change this house itself.

- **Retirer · Remove**, in a column's heading, takes the change back. **Annuler · Undo**, above the sheet, takes back the last action, whatever it was.
- **En faire la référence · Compare from this one** makes a variant the first column. Differences are read from the first column.
- With several houses, **À partir de · Starting from** says which one the questions change, so that changes can be combined.

The sheet holds five columns. Beyond that the lines no longer read at a glance, and each result takes memory.

How the windows open is a choice of window type, with the method's opening ratio for each (free area once open over window area; Annexe III, Table 44): 20 % tilted, 40 % sliding, 80 % casement. The typical house has a sliding south bay and casements elsewhere.

When the glazing changes behind a roller shutter, the shutter keeps the thermal resistance it adds, so the U-value with the shutter closed changes too. The line **Fenêtre volet fermé · Window with shutter closed** shows it and lets you set another.

### What matters most

**Chercher ce qui compte le plus · Find what matters most** tests every single change it knows for a house: seven for the example, eleven for the electric rectangle, four for an imported study, none for a declaration of your own. Each one reruns the whole year. They are ranked by their effect on the indicator you choose, with the effect on the others, and each can become a column.

### Ready-made comparisons

**Comparaisons toutes prêtes · Ready-made comparisons** replaces the sheet with two houses that ask a question: shutters in summer and in winter, heat recovery, electric panels or a heat pump, photovoltaics hour by hour, wood in Cep and in Cep,nr, fixed or opening windows, a rotated plan, and air conditioning against DH. One click brings the previous sheet back.

A difference between two equipment packages combines every difference between them. To isolate one parameter, keep the package and change one line.

## The close views

The explanation of a figure links to views that fill the page. They show one column at a time, with a switch between columns, and mark the first house.

1. **Suivre un jour · Follow a day.** One change followed from cause to effect over three days. Each lane is a step of the chain, from the weather outside to the figure, with a curve for the column and one for the first house, and all lanes share the hour. The view opens on the day the two houses differ most and names the first lane where the curves part.
2. **La chaleur · The heat.** An axonometric drawing coloured by heat lost per square metre: drag to turn it, choose a wall or window. The losses ranked for the heating season, the summer or the year and the gains that offset them. The three needs by month, and a flow diagram of the [annual heat budget](budget.md). On a phone the diagram is two lists of bars.
3. **L’été · Summer.** Where DH sits against the 350 and 1,250 °C·h thresholds, the warm season day by day, and three days hour by hour with the counted excess shaded. Hours that cannot count are greyed. The view states what the cooling allowance adds to Cep.
4. **L’énergie · Energy.** Carriers and regulated uses, the chain from useful heat to purchased energy for heating and hot water, PV production, the conversion to primary energy, and the equipment record of the selected hour: generator demand, heat pump run time and COP, the four tank layers.
5. **L’année · The year.** Any hourly series as a carpet: one column per day, one row per hour, or the difference from the first house. Click a cell to choose that hour.
6. **Une heure · One hour.** The [three thermal nodes](method.md) of Th-B for the selected hour, the power at each node, and the three balance equations with the hour's numbers. The hour can be [replayed](replay.md).

A shell has no summer comfort and no consumption: its summer and energy views are disabled.

## Files

Everything that enters or leaves the page is in one menu, **Fichier · File**.

| Entry | What it does |
| --- | --- |
| Open a file | An RE2020 study (`.xml`), a saved sheet or a declaration (`.json`). The page recognises which. See [the RSEE import](rsee.md#in-the-atelier). |
| Write a declaration | The JSON the calculation reads for the chosen column. Edit it, or paste a complete `House`, `Drawing`, `Shell` or `ShellDrawing`. The compiler checks the whole input and reports the first problem. |
| Use your weather files | Your own Th-BC and Th-D years. |
| Copy the link to this sheet | Every column, recalculated when the link is opened. Available when no column holds a declaration of yours or local weather. From disk, only the fragment is copied: append it to the address of the page. |
| Save the sheet | Every column with its inputs, custom declarations included, without weather files or results. |
| Export the figures | The comparison table (`.csv`, unrounded), the declaration of a column, its annual report, and the record of the selected hour. |

Links and studies saved by earlier versions still open: the starting house becomes the first column and the current house the second. The figures of an imported study file are not kept in a saved sheet: open the study again to see them.

Reloading without a link clears the sheet.

## Houses that can be chosen

The first line of the house, **Maison · House**, offers the rectangle, the shell, an L-shaped plan and two houses with two storeys.

Changing the width keeps the rectangular 80 m² interior floor area. The page recomputes the depth and the perimeter lengths. The window marks on the rectangle represent façade shares: the declared areas do not fix positions.

The [L-shaped example](drawing.md) uses drawn corners and positioned openings, and can be rotated. The [heated gable and unheated attic](pitched.md) have two storeys. Drawn houses keep the electric panels.

**Enveloppe seule · Shell only** studies an envelope before choosing equipment. This 76 m² SHAB rectangle uses `exampleShell()`. Th-B applies conventional controls without requiring a ventilation product, a heating system or a permit date. Enter a permit date on its line to obtain a Bbio ceiling, or supply [a Bbio filing](shell.md#add-a-bbio-ceiling) in a declaration.

All example constructions and edited U-values are hypotheses for study.

## Weather and records

**Place.** Choose one of the eight climate zones on the line **Lieu · Place**. The house is then declared at that zone's reference weather station (Trappes, Nancy, Mâcon, Rennes, Tours, Agen, Carpentras, Marignane) and runs on its year. Ceilings follow the zone.

**Today's weather** is an open typical year per station, built by ISO 15927-4 from Météo-France hourly records 2000–2018. The summer-comfort year is the same year with the 2003 heatwave recorded at that station. The conventional RE2020 files may not be redistributed, so they are not bundled; a Bbio computed with the open years differs from one computed with them by about 4 % on average.

**Future climates.** The line **Climat · Climate** offers France at +2 °C (around 2030), +2.7 °C (around 2050) and +4 °C (around 2100), the levels of the French reference warming trajectory for adaptation (TRACC), close to the IPCC intermediate scenario SSP2-4.5. The hourly years are the prospective files published by ADEME, Météo-France, CSTB and DHUP. Read them with three cautions:

- They come from a single climate model, and steps between levels are uneven. Some heatwave years contain temperatures that are hard to believe (54.8 °C at Rennes at +4 °C). Hours above 50 °C or 25 g/kg are computed at those limits, which are the method's; the panel says how many.
- Today's year and the future years come from different sources and methods, so part of the step from "today" to +2 °C is a difference of method.
- The ceilings shown stay today's. A future climate shows how sensitive a house is. It is never a compliance result.

Sources, licences and how each file was converted are in [examples/weather](../examples/weather/README.md).

**Your own files.** Choose **Fichier → Utiliser vos fichiers météo · File → Use your weather files** and pick two CSV files: the raw Th-BC file, and for an equipped house the Th-D file as well. They can serve one column or all of them. Files stay on the device. Check their provenance yourself: a filename does not establish a climate zone. See the [weather guide](climate.md).

The method counts zero-based UTC rows of the weather year, starting at midnight on 1 January. The page shows legal time, which schedules and the summer comfort limit use: UTC+1 in winter and UTC+2 in summer. **Une heure · One hour** adds the UTC hour and the row number. The year carpet keeps its rows in UTC.

## Fonts

The page embeds IBM Plex Sans and Source Serif 4, both under the SIL Open Font License 1.1. The licence texts are in `examples/studio/fonts`.
