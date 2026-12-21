# The Atelier

Run `npm run studio` and open the first address it prints, or open `dist/studio.html` in a current browser after `npm run lab`. The page is one self-contained file. It runs locally, including from disk, with no account and no weather download. The example constructions and products are hypotheses for study. They do not establish compliance.

The page opens in French. Choose **EN** in the header for English. The choice is remembered on the device.

## A document about one house

The page reads from top to bottom as a study of one house. The house you first see is a typical new house in Tours: an air-to-water heat pump with a certified rating, humidity-controlled ventilation, roller shutters and median insulation. Everything on the page follows the house: change it and the document is calculated again, in a web worker, with no run button.

| Part | What it holds |
| --- | --- |
| Title | The verdict in one sentence, then Bbio, DH and Cep, each with its unit, its ceiling and a link to the chapter that explains it. The Cep line also states Cep,nr against its own ceiling, because a house can pass one and miss the other. A note says what the result is not. |
| **La maison étudiée** · The house studied | The house in about a dozen lines, each with a plain word and the value the calculation uses. This is where you change it. |
| **1 · Ce que la maison demande** · What the house asks for | Bbio: the three needs and their weights, where the heat escapes, the heat balance month by month, the ceiling and the calculation. |
| **2 · L'été dans la maison** · Summer in the house | DH: the scale with the 350 and 1,250 °C·h thresholds, the warm season day by day, three days hour by hour with the counted excess shaded. |
| **3 · Ce que la maison consomme** · What the house consumes | Cep and Cep,nr: carriers and uses, primary energy against both ceilings, the chain from useful heat to purchased energy. |
| **4 · Qu'est-ce qui compte le plus ?** · What matters most? | Single changes ranked by their computed effect, and several versions of the house side by side. |
| **5 · Ailleurs, et dans trente ans** · Elsewhere, and in thirty years | The same house in another zone and in three future climates. |
| Annexes | **A** one hour of the calculation, **B** the 8,760 hours of the year, **C** origin and limits, **D** the glossary. |

The table of contents stays in view and carries the three figures with their gauges. On a phone they stay in a bar at the bottom, beside a button that opens the contents.

There is no reading level to choose. Detail is folded where it belongs: a line marked **+** opens the breakdown per element, the equations or the raw records under the figure they explain. Side notes answer the questions that come up beside a figure; on a phone they fold under the text. Dotted terms open a short definition in place.

A gauge marks the ceiling with a tick. After a change, a circle marks the value of the starting house.

## Change the house

Press **changer · change** on a line. Its options open under it with their physical values, and each option shows what it would do to the three figures before you choose it. An exact value can be typed below them: U-values, Uw, Q4Pa-surf, window area, opening ratios and width.

Under the changed line the page then says what the change did: the three figures before and after, the heating and cooling needs, the heat flows that moved most, the hours above the comfort limit and the energy purchased. These sentences only report computed values from both runs. The changed line is marked and keeps its former value, struck through.

**Vous avez changé · You changed**, in the contents, lists every change since the starting house. Each can be undone alone. **Revenir à la maison de départ · Back to the starting house** undoes them all, and **Prendre cette maison comme départ · Make this the starting house** measures later differences from the current house.

The lines and what they cover:

- **House type**: the rectangle, the [L-shaped plan](drawing.md), the [heated gable and the unheated attic](pitched.md), and the envelope alone. Drawn houses keep the electric panels; the L-shaped one can be rotated.
- **Shape**: changing the width keeps the 80 m² interior floor area. The depth and the perimeter follow. Window marks on the drawing of the rectangle represent façade shares, not positions.
- **Glazing**: on a house with roller shutters the line shows the Uw with the shutter open and closed. Another glazing keeps the resistance that the closed shutter adds, so the closed value follows: from 1.25 and 1.06 to triple glazing at 0.9 gives 0.80. A closed value you type is kept until you change the glazing again.
- **How the windows open**: a window type with the method's opening ratio (free area once open over window area; Annexe III, Table 44): 20 % tilted, 40 % sliding, 80 % casement.
- **Equipment**: a difference between two packages combines every difference between them. To isolate one parameter, keep the package and change one line.

### The envelope alone

The house type **Enveloppe seule · Shell only** computes Bbio before any equipment is chosen, with `exampleShell()`. Chapters 2 and 3 then say that their figure cannot be computed. Enter a permit date to obtain a ceiling, or supply [a Bbio filing](shell.md#add-a-bbio-ceiling) in the declaration.

## What matters most, and versions side by side

Chapter 4 reruns the whole year for up to eleven single changes to the current house: insulation, triple glazing, airtightness, inertia, window area and opening, and for the electric rectangle shutters, heat recovery, a heat pump or photovoltaics. Rank them by Bbio, DH or Cep. The search starts when the chapter comes into view and covers the example houses.

**Appliquer · Apply** makes the change and reports its effect there. **Comparer · Compare** adds a column to the table of versions instead and leaves the house alone. The table puts up to six houses side by side: the starting house, the versions kept and the house of the document. It shows the three figures and only the lines that differ. **Garder cette version · Keep this version**, under any change, adds the current house. **Lire cette version · Read this version** makes a column the house of the document.

Effects do not add up. When the versions change different things, a button adds the version that has all their changes, calculated like the others.

## Open and save

**Ouvrir · Enregistrer** in the header is the one place where work comes in or goes out. Nothing is sent: files are read on the device.

- **Open** takes one file and recognises it: an RE2020 study exported as RSEE XML ([what is read](rsee.md#in-the-atelier)), a study saved here, or a `House`, `Drawing`, `Shell` or `ShellDrawing` declaration in JSON.
- **Your weather files** and **Edit the declaration** are folded below. The compiler checks the whole declaration and reports the first problem.
- **Save the study** keeps the house, its starting point, the versions, the language and the place in the document. Opening it recalculates everything with the values it holds.
- **Copy a link** puts the same study in an address. It is available for the example houses with the bundled weather. Other studies are saved as a file; weather files are never included and are asked for on opening.
- **Print** prints the document as it is unfolded.
- **Export the data** downloads the declaration, the annual report with its comparison, and the records of the selected hour.

Links and files saved by earlier versions still open. Their view opens the matching chapter or annexe. Reloading without a study link returns to the example house.

## Place and weather

**Place.** Choose one of the eight climate zones on the line **Lieu · Place** or in chapter 5. The house is then declared at that zone's reference weather station (Trappes, Nancy, Mâcon, Rennes, Tours, Agen, Carpentras, Marignane) and runs on its year. Ceilings follow the zone.

**Today's weather** is an open typical year per station, built by ISO 15927-4 from Météo-France hourly records 2000–2018. The summer-comfort year is the same year with the 2003 heatwave recorded at that station. The conventional RE2020 files may not be redistributed, so they are not bundled; a Bbio computed with the open years differs from one computed with them by about 4 % on average.

**Future climates.** The line **Climat · Climate** and chapter 5 offer France at +2 °C (around 2030), +2.7 °C (around 2050) and +4 °C (around 2100), the levels of the French reference warming trajectory for adaptation (TRACC), close to the IPCC intermediate scenario SSP2-4.5. The hourly years are the prospective files published by ADEME, Météo-France, CSTB and DHUP. Read them with three cautions:

- They come from a single climate model, and steps between levels are uneven. Some heatwave years contain temperatures that are hard to believe (54.8 °C at Rennes at +4 °C). Hours above 50 °C or 25 g/kg are computed at those limits, which are the method's; the climate line says how many.
- Today's year and the future years come from different sources and methods, so part of the step from "today" to +2 °C is a difference of method.
- The ceilings shown stay today's. A future climate shows how sensitive a house is. It is never a compliance result.

Sources, licences and how each file was converted are in [examples/weather](../examples/weather/README.md).

**Your own files.** To use your own weather, open **Vos fichiers météo · Your weather files** in **Ouvrir · Enregistrer** and choose the CSV files: the raw Th-BC file, and for an equipped house the Th-D file as well. Files stay on the device. Check their provenance yourself: a filename does not establish a climate zone. See the [weather guide](climate.md).

The method counts zero-based UTC rows of the weather year, starting at midnight on 1 January. The page shows legal time, which schedules and the summer comfort limit use: UTC+1 in winter and UTC+2 in summer. The year map keeps its rows in UTC.

## The annexes

**A · One hour.** The [three thermal nodes](method.md) of Th-B for the selected hour: air, surfaces and mass, with the power injected at each node and the heat exchanged with the outside. The three balance equations are written with the hour's numbers, and the hour can be [replayed](replay.md). Step by an hour or a day, or jump to the peak of heating, cooling or discomfort.

**B · The year.** Any hourly series as a map: one column per day, one row per hour. With a starting house it can show the difference hour by hour. Click a cell to choose that hour for annexe A.

**C · Origin and limits.** The weather source, the assumptions, the [known differences](validation.md) from the regulatory engine, and what the declaration says about each value.

**D · Glossary.** Every dotted term.

## Fonts

The page embeds IBM Plex Sans and Source Serif 4, both under the SIL Open Font License 1.1. The licence texts are in `examples/studio/fonts`.
