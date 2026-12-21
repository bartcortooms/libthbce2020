# Residential studio

Run `npm run studio` and open the first address it prints, or open `dist/studio.html` in a current browser after `npm run lab`. The page is one self-contained file. It runs locally, including from disk, with no account and no weather download. The teaching climate, controls, constructions and products are examples. They do not establish compliance.

The studio opens in French. Choose **EN** in the header for English. The choice is remembered on the device. The teaching house exceeds the RE2020 ceilings on purpose, and the opening card says why. Take the tour, ask **Que changer ? · What to change?**, or go straight to the house. The **Guide** menu in the header holds the tour, the experiments, the search for what to change, saved studies and the glossary.

Select an indicator to inspect its calculation. For example, open Bbio to see the weighted needs and DH to explore overheating episodes. Select the weather label to check the source, assumptions and validation limits.

## How the page is organised

The house is recalculated in a web worker a moment after each change. There is no run button.

| Area | What it holds |
| --- | --- |
| Indicator strip | Bbio, DH, Cep, Cep,nr and annual final energy. At the Discover level they carry plain names (fabric need, summer discomfort, primary energy, energy bought) with the acronym beside them, and Cep,nr is left out. Once the strip scrolls away, one compact line keeps the figures in sight. Each bar carries a tick at the regulatory maximum and says how far the result sits above or below it. With a pinned reference, a dot marks the earlier value and the difference is printed. |
| Left rail | House, year, balance, hour, summer, energy and comparison. |
| Right panel | The declaration: geometry, equipment, envelope, shape and windows, weather, reference and downloads. At the Discover level the envelope is set with named steps (wall insulation: low, usual, high, very high). From the Design level up it is set with U-values and permeability. |
| Bottom strip | The whole year as a 365 × 24 carpet of outdoor temperature or needs. Click or drag to choose an hour. The play button advances hour by hour. Shortcuts jump to the peak of heating, cooling or discomfort, and from the Design level up to the peak of grid purchase, hot water draw, tank charge or heat pump use. The strip is hidden in the balance and comparison views, which do not use an hour. |

### Three reading levels

| Level | Reader | What is shown |
| --- | --- | --- |
| **Découvrir** · Discover | An architect or client meeting the indicators for the first time | Pictures, plain sentences and the headline numbers |
| **Concevoir** · Design | A designer comparing options | Adds breakdowns per element, signed balances, monthly charts and the tables behind each figure |
| **Méthode** · Method | A thermal engineer studying Th-BCE 2020 | Adds the equations with the numbers of the selected hour, conductances, residuals, page references to the annexes and the raw records |

Below each view, a note says what the next levels add and switches to them. Dotted terms open a glossary entry. **Guide › Glossaire** lists all of them.

### What to change?

**Que changer ? · What to change?** tests about ten single changes on the current house: more insulation, triple glazing, a tighter or heavier construction, a smaller south window, more openable windows and, for the electric rectangle, shutters, heat recovery, a heat pump or photovoltaics. Each one reruns the whole year. The three with the largest effect on the indicator furthest above its ceiling come first, each with the indicators it worsens. **Essayer sur la maison · Try it on the house** applies the change and pins the earlier house as the reference. The search covers the example houses with the teaching weather.

## The seven views

1. **La maison · The house.** An axonometric drawing coloured by heat lost per square metre. Drag to turn it. Select a wall or window in the drawing or list. For a window, choose **Hourly sun** and step through the 24-hour chart with the arrow keys. Switch between Th-B and Th-D to inspect solar gains, shutter state and actual opening when available. The list ranks losses for the heating season, the summer or the year, and shows which gains offset them. A diagram of the calculation chain links to the other views.
2. **L’année · The year.** Any hourly series as a carpet: one column per day, one row per hour. Series are grouped by Th-B, Th-D and Th-C. With a pinned reference, the carpet can show the difference hour by hour.
3. **Le bilan · The balance.** How the three needs are weighted into Bbio, how Bbio_max is modulated, and a flow diagram of the [annual heat budget](budget.md): gains on the left, losses on the right. Choose a month in the bar chart to redraw the flows for it.
4. **L’heure · The hour.** The [three thermal nodes](method.md) of Th-B for the selected hour: air, surfaces and mass, with the power injected at each node and the heat exchanged with the outside. Arrows show the direction of heat and their thickness the power. The 24-hour chart compares the controlled temperature with the temperature the house would reach without equipment. At the method level the three balance equations are written with the hour’s numbers, and the hour can be [replayed](replay.md).
5. **L’été · Summer.** Where DH sits against the 350 and 1,250 °C·h thresholds, the warm season day by day, and three days hour by hour with the counted excess shaded. Hours that cannot count are greyed. The view states what the cooling allowance adds to Cep.
6. **L’énergie · Energy.** Carriers and regulated uses as a flow diagram, the chain from useful heat to purchased energy for heating and hot water, the allocation of PV production, the conversion to primary energy against Cep_max and Cep,nr_max, and the equipment record of the selected hour: generator demand, heat pump run time and COP, the four tank layers.
7. **Comparer · Compare.** Inspect changes in the declarations, weighted needs, purchases and monthly results. Save up to six named runs for this session and choose one as a reference.

## Guided experiments

**Expériences** opens thirteen short experiments. Predict what will happen or skip straight to the calculation. Each experiment pins a baseline, applies a change and shows the measured difference. Open the comparison or keep editing the house.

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
| Window opening | Openable share from 0 to 40% | Inspect actual openings on a cool night and a hot afternoon |
| Orientation | Rotate the L-shaped house by 90° | Follow the change in solar gains |
| Active cooling | Air-to-air system | Compare summer discomfort with actual cooling purchases |
| Meter | Add PV to the floor heating package | Distinguish self-consumption from exported production |

A difference between two equipment packages combines every difference between them. To isolate one parameter, keep the package and move one slider.

## Compare two runs

Choose **Épingler comme référence · Pin as reference**, then change the declaration. Differences are current minus reference. They appear on the indicator strip, in the monthly charts, on the flow diagrams and, in the year view, hour by hour. A measure missing from either run has no difference: a shell has no DH or Cep.

## Save or share a study

**Studies** saves the current inputs, pinned reference, language, reading level, view and hour. Opening the study recalculates both runs. Other named runs stay in the current session.

For built-in examples with synthetic weather, copy a link or append the offline fragment to the studio address and reload. For custom declarations or local weather, save a JSON study. It includes any custom declaration. Reattach the corresponding weather files when reopening it.

To compare climates, pin a run with the first site and its local files. Update the site in the declaration and select the second site's files. Check both sources before interpreting differences. Changing a site label alone cannot supply a different weather year.

## Study an envelope before choosing equipment

Choose **Enveloppe seule · Shell only** under geometry. This 76 m² SHAB rectangle uses `exampleShell()`. Th-B applies conventional controls without requiring a ventilation product, a heating system or a permit date. The summer and energy views explain that there is nothing to show.

Enter a permit filing date to obtain a Bbio ceiling for the teaching shell, or supply [a Bbio filing](shell.md#add-a-bbio-ceiling) in custom JSON.

## Change the house

Changing the width keeps the rectangular 80 m² interior floor area. The studio recomputes the depth and the perimeter lengths. The window marks on the rectangle represent façade shares: the declared areas do not fix positions.

The [L-shaped example](drawing.md) uses drawn corners and positioned openings, and can be rotated. The [heated gable and unheated attic](pitched.md) have two storeys. Drawn houses keep the electric panels.

**JSON personnalisé · Custom JSON** starts from the current declaration. Edit the copy or load a complete `House`, `Drawing`, `Shell` or `ShellDrawing` file. The compiler checks the whole input and reports the first problem. All example constructions and edited U-values are hypotheses for study.

## Weather and records

The site belongs to the house. The synthetic teaching years need no file. To use your own weather, choose CSV files under weather: the raw Th-BC file, and for an equipped house the Th-D file as well. Files stay on the device. Check their provenance yourself: a filename does not establish a climate zone. See the [weather guide](climate.md).

The method counts zero-based UTC rows of the weather year, starting at midnight on 1 January. The page shows legal time, which schedules and the summer comfort limit use: UTC+1 in winter and UTC+2 in summer. The Method level adds the UTC hour and the row number. The year carpet keeps its rows in UTC.

The panel offers three downloads: the declaration, the annual report with the pinned comparison, and the records of the selected hour. They omit the weather files. Reloading without a study link clears the results and the reference.

## Fonts

The page embeds IBM Plex Sans and Source Serif 4, both under the SIL Open Font License 1.1. The licence texts are in `examples/studio/fonts`.
