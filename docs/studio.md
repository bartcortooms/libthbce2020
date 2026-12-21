# Residential studio

Run `npm run studio` and open the first address it prints, or open `dist/studio.html` in a current browser after `npm run lab`. The page is one self-contained file. It runs locally, including from disk, with no account and no weather download. The teaching climate, controls, constructions and products are examples. They do not establish compliance.

The studio opens in French. Choose **EN** in the header for English. The choice is remembered on the device. The house you first see is a typical new house in Tours: an air-to-water heat pump with a certified rating, humidity-controlled ventilation, roller shutters and median insulation. It respects its ceilings with little margin. The sentence under the verdict says which house is judged and that it is an example. Ask **Que changer ? · What to change?**, run an experiment, or change the house yourself in the panel.

Select an indicator to inspect its calculation: Bbio opens the weighted needs, DH the overheating episodes. **Origine des résultats et limites connues · Where the results come from and known limits**, at the foot of the page, gives the weather source, the assumptions and the validation limits.

## How the page is organised

The house is recalculated in a web worker a moment after each change. There is no run button.

| Area | What it holds |
| --- | --- |
| Headline | The verdict in one sentence, such as "This house exceeds 2 of its 3 ceilings", then the house it is about (type, size, place, climate, equipment), with the two ways to act on it: **Que changer ? · What to change?** and **Faire une expérience · Run an experiment**. After a change by hand, **Vos changements · Your changes** lists each changed setting, in words and with the physical values behind them. |
| Indicators | Bbio, DH and Cep, each with a plain name, its regulatory acronym, its unit and its ceiling. The Method level adds Cep,nr and the annual final energy. Each one says **Respecté · Respected** or **Dépassé · Exceeded** and how far the result sits from its ceiling, which the bar marks with a tick. DH also says where it sits against the comfort threshold of 350 °C·h. Once the tiles scroll away, one compact line keeps the figures in sight. After a change, a dot marks the earlier value and a line under the verdict gives the difference since the starting house. On a phone the figures stack one per line. |
| Tabs | Under "Comprendre ces chiffres · Understand these figures": the house, the balance, summer, energy and the year, each printed with the question it answers. The balance, summer and energy tabs carry the name of the figure they explain (Bbio, DH, Cep). The Method level adds the hour. |
| Right panel | The settings, in four groups: the house (type and equipment), place and climate, insulation and construction, shape and windows. On a phone it opens from **Modifier la maison · Change the house**. |

How the windows open is a choice of window type, with the method's opening ratio for each (free area once open over window area; Annexe III, Table 44): 20 % tilted, 40 % sliding, 80 % casement. The typical house has a sliding south bay and casements elsewhere. Every named choice prints the value the calculation uses under it: wall insulation "high" shows `U = 0.15 W/(m²·K)`, airtightness shows Q4Pa-surf, the construction weight shows its daily inertia class, and an equipment package shows its description. **Réglages : Valeurs physiques · Settings: Physical values** replaces the named steps with sliders in U-values and permeability and adds the shell, custom JSON, the site and the weather files. The Method level always shows them.

The first change made by hand keeps the previous house as the starting house (maison de départ) that differences are measured from. **Vos changements · Your changes**, under the headline, names every setting that differs from it, place and climate included. The ✕ beside a change takes it back, **Tout annuler · Undo all** takes them all back, and once none is left the comparison ends. **Repartir de la maison actuelle · Start again from the current house** moves the starting house to the current house. **Tout réinitialiser · Reset everything**, in the panel, returns to the opening house.

### Two reading levels

| Level | Reader | What is shown |
| --- | --- | --- |
| **Essentiel** · Essentials | An architect or client meeting the indicators for the first time | Pictures, plain sentences, the headline numbers, and the calculation behind each indicator one click away |
| **Méthode** · Method | A designer or thermal engineer studying Th-BCE 2020 | Adds breakdowns per element, the tables behind each figure, the hour view, the equations with the numbers of the selected hour, conductances, residuals, page references to the annexes and the raw records |

Dotted terms open a short definition in place. **Glossaire · Glossary** in the header lists all of them.

### What to change?

**Que changer ? · What to change?** tests about ten single changes on the current house: more insulation, triple glazing, a tighter or heavier construction, a smaller south window, windows that open wide everywhere and, for the electric rectangle, shutters, heat recovery, a heat pump or photovoltaics. Each one reruns the whole year. The three with the largest effect on the indicator furthest above its ceiling come first, each with the physical values it changes and the indicators it worsens. **Essayer sur la maison · Try it on the house** applies the change and shows the measured result, with one button to undo it, one to keep it and one to look for the next change. The search covers the example houses with the teaching weather.

## The six views

1. **La maison · The house.** An axonometric drawing coloured by heat lost per square metre. Drag to turn it. Select a wall or window in the drawing or list. The list ranks losses for the heating season, the summer or the year, and shows which gains offset them. At the Method level, choose **Hourly sun** for a window and step through the 24-hour chart with the arrow keys, switch between Th-B and Th-D to inspect solar gains, shutter state and actual opening, and follow the diagram of the calculation chain to the other views.
2. **Le bilan · The balance.** How the three needs are weighted into Bbio, how Bbio_max is modulated, and a flow diagram of the [annual heat budget](budget.md): gains on the left, losses on the right. On a phone this diagram and the one of the energy view are drawn as two lists of bars, what comes in and what goes out. Choose a month in the bar chart to redraw the flows for it.
3. **L’été · Summer.** Where DH sits against the 350 and 1,250 °C·h thresholds, the warm season day by day, and three days hour by hour with the counted excess shaded. Hours that cannot count are greyed. The view states what the cooling allowance adds to Cep.
4. **L’énergie · Energy.** Carriers and regulated uses as a flow diagram, the chain from useful heat to purchased energy for heating and hot water, the allocation of PV production, and the conversion to primary energy against Cep_max and Cep,nr_max. The Method level adds the conversion tables and the equipment record of the selected hour: generator demand, heat pump run time and COP, the four tank layers.
5. **L’année · The year.** Any hourly series as a carpet: one column per day, one row per hour. Essentials offers the seven main series. Method offers all of them, grouped by Th-B, Th-D and Th-C. With a starting house, the carpet can show the difference hour by hour. Click a cell to choose that hour.
6. **L’heure · The hour** (Method). The [three thermal nodes](method.md) of Th-B for the selected hour: air, surfaces and mass, with the power injected at each node and the heat exchanged with the outside. Arrows show the direction of heat and their thickness the power. The 24-hour chart shows the legal day that contains the hour and compares the controlled temperature with the temperature the house would reach without equipment. The three balance equations are written with the hour’s numbers, and the hour can be [replayed](replay.md).

The hour view and the hour block of the energy view carry the hour picker: step by an hour or a day, play the hours, or jump to the peak of heating, cooling or discomfort, and on the energy side to the peak of grid purchase, hot water draw or tank charge.

## Guided experiments

**Expériences** opens thirteen short experiments. Predict what will happen or skip straight to the calculation. An experiment runs on its own starting house: yours is set aside, and the result offers **Revenir à ma maison · Back to my house** or **Garder cette maison · Keep this house**. The result states the measured difference, says whether the prediction held and points to the view that explains it.

| Experiment | Change | What it shows |
| --- | --- | --- |
| Walls | U from 0.23 to 0.15 W/(m²·K) | Wall losses fall by a third, the heating need by less |
| Glazing | South bay from 6 to 12 m² | Less heating need, more cooling need and more DH |
| Inertia | Very light to very heavy | The mass stores the afternoon sun; Bbio and DH both fall |
| Shutters | Electric house with roller shutters | DH and Bbio fall, but the heating need and Cep rise |
| Heat recovery | Balanced ventilation | Bbio is unchanged. Check ventilation auxiliaries and DH separately |
| Heat pump | Air-to-water in place of panels | Same envelope, less electricity; read the seasonal COP |
| Photovoltaics | 3.2 kWp on the electric house | Allocation is hourly; a noon surplus does not offset a night purchase |
| Wood | Pellet stove | Purchased energy rises while Cep,nr falls |
| Airtightness | Q4Pa-surf from 1.2 to 0.3 | Mostly the air renewal line changes |
| Window opening | Opening ratio from 0 to 40% (fixed to sliding) | Inspect actual openings on a cool night and a hot afternoon |
| Orientation | Rotate the L-shaped house by 90° | Follow the change in solar gains |
| Active cooling | Air-to-air system | Compare summer discomfort with actual cooling purchases |
| Meter | Add PV to the floor heating package | Distinguish self-consumption from exported production |

A difference between two equipment packages combines every difference between them. To isolate one parameter, keep the package and move one slider.

## Compare two runs

Change the house: the run before your first change becomes the starting house. Choose **Repartir de la maison actuelle · Start again from the current house**, under the headline, to restart from the current house. Differences are current minus starting house. A different place or climate is listed among your changes like any other setting; with your own weather files, a note says that the weather differs. Differences appear on the indicators, in the monthly charts, on the flow diagrams and, in the year view, hour by hour. A measure missing from either run has no difference: a shell has no DH or Cep.

## Save or share a study

**Enregistrer ou partager · Save or share**, in the header (**Enregistrer · Save** on a phone), saves the current inputs, starting house, language, reading level, view and hour. Opening the study recalculates both runs. Links saved by an earlier version still open: the former Design level opens as Method and the former comparison view as the balance.

For built-in examples with the bundled weather, copy a link or append the offline fragment to the studio address and reload. For custom declarations or local weather, save a JSON study. It includes any custom declaration. Reattach the corresponding weather files when reopening it.

To compare climates with your own files, set the starting house on a run with the first site and its local files. Update the site in the declaration and select the second site's files. Check both sources before interpreting differences. Changing a site label alone cannot supply a different weather year.

## Study an envelope before choosing equipment

Choose **Réglages : Valeurs physiques · Settings: Physical values**, then **Enveloppe seule · Shell only** in the house list. The summer and energy tabs are disabled for a shell. This 76 m² SHAB rectangle uses `exampleShell()`. Th-B applies conventional controls without requiring a ventilation product, a heating system or a permit date.

Enter a permit filing date to obtain a Bbio ceiling for the teaching shell, or supply [a Bbio filing](shell.md#add-a-bbio-ceiling) in custom JSON.

To open a study exported by an RE2020 tool, see [the RSEE import](rsee.md#in-the-atelier).

## Change the house

Changing the width keeps the rectangular 80 m² interior floor area. The studio recomputes the depth and the perimeter lengths. The window marks on the rectangle represent façade shares: the declared areas do not fix positions.

The [L-shaped example](drawing.md) uses drawn corners and positioned openings, and can be rotated. The [heated gable and unheated attic](pitched.md) have two storeys. Drawn houses keep the electric panels.

**JSON personnalisé · Custom JSON**, in the same list, starts from the current declaration. Edit the copy or load a complete `House`, `Drawing`, `Shell` or `ShellDrawing` file. The compiler checks the whole input and reports the first problem. All example constructions and edited U-values are hypotheses for study.

## Weather and records

**Place.** Choose one of the eight climate zones under **Lieu · Place**. The house is then declared at that zone's reference weather station (Trappes, Nancy, Mâcon, Rennes, Tours, Agen, Carpentras, Marignane) and runs on its year. Ceilings follow the zone.

**Today's weather** is an open typical year per station, built by ISO 15927-4 from Météo-France hourly records 2000–2018. The summer-comfort year is the same year with the 2003 heatwave recorded at that station. The conventional RE2020 files may not be redistributed, so they are not bundled; a Bbio computed with the open years differs from one computed with them by about 4 % on average.

**Future climates.** **Climat · Climate** offers France at +2 °C (around 2030), +2.7 °C (around 2050) and +4 °C (around 2100), the levels of the French reference warming trajectory for adaptation (TRACC), close to the IPCC intermediate scenario SSP2-4.5. The hourly years are the prospective files published by ADEME, Météo-France, CSTB and DHUP. Read them with three cautions:

- They come from a single climate model, and steps between levels are uneven. Some heatwave years contain temperatures that are hard to believe (54.8 °C at Rennes at +4 °C). Hours above 50 °C or 25 g/kg are computed at those limits, which are the method's; the panel says how many.
- Today's year and the future years come from different sources and methods, so part of the step from "today" to +2 °C is a difference of method.
- The ceilings shown stay today's. A future climate shows how sensitive a house is. It is never a compliance result.

Sources, licences and how each file was converted are in [examples/weather](../examples/weather/README.md).

**Your own files.** To use your own weather, switch to physical values and choose CSV files under weather: the raw Th-BC file, and for an equipped house the Th-D file as well. Files stay on the device. Check their provenance yourself: a filename does not establish a climate zone. See the [weather guide](climate.md).

The method counts zero-based UTC rows of the weather year, starting at midnight on 1 January. The page shows legal time, which schedules and the summer comfort limit use: UTC+1 in winter and UTC+2 in summer. The Method level adds the UTC hour and the row number. The year carpet keeps its rows in UTC.

The studies drawer offers three downloads: the declaration, the annual report with the comparison, and the records of the selected hour. They omit the weather files. Reloading without a study link clears the results and the reference.

## Fonts

The page embeds IBM Plex Sans and Source Serif 4, both under the SIL Open Font License 1.1. The licence texts are in `examples/studio/fonts`.
