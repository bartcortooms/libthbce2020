# Residential studio

Run `npm run studio` and open the first address it prints, or open `dist/studio.html` in a current browser after `npm run lab`. The page is one self-contained file. It runs locally, including from disk, with no account and no weather download. The teaching climate, controls, constructions and products are examples. They do not establish compliance.

The studio opens in French. Choose **EN** in the header for English. The choice is remembered on the device. Its purpose is educational: one house, three figures, and pictures that show where each figure comes from. The house you first see is a typical new house in Tours: an air-to-water heat pump with a certified rating, humidity-controlled ventilation, roller shutters and median insulation. It respects its ceilings with little margin.

## How the page is organised

One large picture leads. The house is recalculated in a web worker after each change. There is no run button. Until the new year is ready the previous picture stays, faded, under a line that says so.

| Area | What it holds |
| --- | --- |
| Headline | Whether this house stays under its thermal ceilings, then its type and place or what you changed. It keeps to one line on a computer, so a change does not push the picture down. **Origine et limites · Origin and limits**, in the header, gives the weather source, the known differences, the assumptions and the versions. |
| Figures | Bbio, DH and Cep are the tabs that open the pictures. Each asks the question the figure answers and shows its value, unit and ceiling. Cep has two ceilings, its own and that of Cep,nr: the page shows the one the house is closest to, or exceeds the most. The fourth tab is **Ce qui compte le plus · What matters most**. |
| Picture | The chosen figure over the year, over three days or during one hour: **De plus en plus près · Closer and closer**. |
| The year | A band of 8,760 hours under every picture, one column per day and one row per hour of legal time. It shows where the picture sits in the year. Click it to go there, or use the arrow keys. The buttons under it lay other hourly series over the same year. |
| Beside the picture | An experiment, then the settings of the house. On a phone or a tablet they open from the bar at the foot of the screen, and the year stays in sight above that bar. |
| Under the picture | **Le calcul derrière l’image · The calculation behind the picture**: the sums that lead from the picture to the figure. See [below](#the-calculation-behind-the-picture). |

Open **Marge minimale · Least headroom** (**Écarts et marges · Changes and headroom** after a change) to see distances to the ceilings, ordered by percentage of each ceiling. The percentage stands beside the smallest one, because a smaller number of another unit can be a larger share. They use the calculation’s precision rules, so subtracting the rounded figures on screen can give a slightly different result. On a phone the annual Bbio picture comes before its explanation and the time band scrolls below the house. While you choose a setting there, the house stays in sight above the choices.

Use the shortcuts above the year to open three days around a peak. Switching between Bbio, DH and Cep keeps the selected hour and zoom. The same clock hour can have different weather in the DH heatwave year. On desktop you can collapse the experiment and the page remembers this choice.

Dotted terms open a short definition in place. **Glossaire · Glossary** in the header lists all of them.

## The pictures

| | The year | Three days | One hour |
| --- | --- | --- | --- |
| **Bbio** | The [heat budget](budget.md) as flows through the drawn house, coloured by heat lost per square metre. Choose the year, summer, winter or a month. | The temperature held, the one the house would take on its own, and the need between them | The [three thermal nodes](method.md) of Th-B with the heat they exchange. Supply air that is not at the outside temperature has an arrow of its own |
| **DH** | The warm season day by day, with the limit and what each day adds | The excess heat hour by hour. Hours that cannot count are grey. | A thermometer: the felt temperature against the limit |
| **Cep** | What is bought or taken from the air, and what becomes heat, hot water, light or loss | Purchases by use, the weather and the ratio of the heat pump | The same flows for that hour, with what is carried over to the next |

Under each yearly picture a bar adds the parts up to the figure and marks the ceiling. **Voir l’année s’additionner · Watch the year add up** sweeps the year once: the picture, the bar and the figure grow together. It jumps to the end when the device asks for reduced motion.

Drag the drawing to turn it. Select a wall, window or roof to open its setting. A shell has no DH or Cep, and the page says so in place of the picture. An imported study has areas but no plan: its flows are drawn without a house.

## The calculation behind the picture

**Voir le calcul · See the calculation** under each picture leads to it. Every view has one account that adds up to the figure, with the names and colours of the picture, and a second one beside it.

| | The account | Beside it |
| --- | --- | --- |
| **Bbio** | Each need in kWh, per square metre, times its weight | Where the ceiling comes from and what is left under it. For one hour, the heat received and given by each of the three temperatures: every column comes to zero |
| **DH** | The hours too hot times their mean excess, by month or by day, with a link to the worst hour | The ceiling, and what DH adds to Cep. For one hour, where the comfort limit comes from |
| **Cep** | Each purchase per square metre, times the factor of its energy. The summer allowance has a row of its own because nothing is bought for it | The ceilings of Cep and Cep,nr side by side. For one hour, what the heating was asked for, supplied and carried over |

A part of the year (a season, three days, one hour) is followed by the figure of the whole year. After a change the tables also give the points before and the difference. Rows to open hold the rest: the heat balance month by month and wall by wall, the equations with their operands, the windows, one hour solved again with more or less power, the tank, the heat pump and the full record. A row stays open from one hour, house or language to the next. Figures are rounded for display only; exports keep every decimal.

## What matters most

Every setting is drawn as a line on one figure, the longest first. Each dot is the house on screen with that setting alone changed and its whole year calculated again. Green is lower than the house on screen, plum is higher, and the hatched area is above the ceiling. Select a dot to apply it.

Bbio, DH and Cep do not depend on the same choices. The three buttons above the ranking name the setting that weighs most on each figure, and open its ranking.

The results for the opening house come with the page: `examples/build.js` calculates them with the code and weather of that same build. For any other house the open ranking calculates itself, shows its progress and can be stopped. Until it is complete, the last complete ranking stays in its place, faded and named as that of an earlier house.

For Cep, the equipment packages reach much further than the other settings. They are drawn by energy on a scale of their own, and each dot is placed by the tighter of the two ceilings.

## Change the house

Each setting lists its choices with the physical value the calculation uses, such as `U = 0.15 W/(m²·K)`, and what each gives for the three figures once calculated. **Valeur exacte · Exact value** sets any value in its range.

- **Place and climate**: see [below](#weather-and-records). A shell also takes a permit date, which gives it a Bbio ceiling.
- **Fabric**: insulation, glazing with its closed-shutter value, airtightness and daily inertia class.
- **Shape and windows**: the type of house, its width, the large south window, how far windows open and, for the L-shaped house, its rotation. Changing the width keeps the 80 m² interior floor area. The opening ratios follow the window types of the method (Annexe III, Table 44): 20 % tilted, 40 % sliding, 80 % casement.
- **Equipment**: seventeen packages. A difference between two packages combines every difference between them.

The first change keeps the previous house as the one to compare with. The change stands beside the headline with a ✕ that takes it back; several open from their number. **Avant · Après** (**Before · After**) switches the picture, **Tout annuler · Undo all** returns to the first house and **Repartir d’ici · Start from here** compares from the present one. Differences appear beside the figures and in every picture. Open **Écarts et marges · Changes and headroom** to see changes in heating, cooling and lighting per square metre alongside total solar gains through windows and transmission losses. The band can show them hour by hour.

The [L-shaped example](drawing.md) uses drawn corners and positioned openings. The [heated gable and unheated attic](pitched.md) have two storeys. Drawn houses keep the electric panels. **Enveloppe seule · Shell only** uses `exampleShell()`: Th-B applies conventional controls without a ventilation product, a heating system or a permit date. See [a Bbio filing](shell.md#add-a-bbio-ceiling).

## Guided experiments

Predict a figure, let the page calculate the year, then see why. The explanation is written from the two runs. If they do not show the effect described, the page states the figures and no cause. An experiment runs on its own starting house. Yours is kept aside, and **Revenir à ma maison · Back to my house** brings it back with its changes.

| Experiment | Figure | Change |
| --- | --- | --- |
| A south window twice as large | Bbio | South window from 8.5 to 16 m² |
| Insulating the walls | Bbio | U from 0.23 to 0.15 W/(m²·K) |
| A leaky envelope | Bbio | Q4Pa-surf from 1.2 to 0.3 m³/(h·m²) |
| Turning the L-shaped house | Bbio | A quarter turn |
| Heat recovery | Bbio | Balanced ventilation: Bbio judges the fabric with conventional ventilation and does not move |
| The same house, built heavy | DH | Daily inertia from medium to very heavy |
| Fixed windows, then openable ones | DH | Opening ratio from 0 to 40 % |
| DH in spite of air conditioning | DH | Active cooling: DH is calculated with it off |
| Without the heat pump | Cep | Electric panels and tank in its place |
| Shutters | Cep | Better in summer, not free in winter |
| Midday sun | Cep | 3.2 kWp of photovoltaics: the allocation is hourly |
| Wood | Cep,nr | A pellet stove: Cep and Cep,nr part ways |
| What crosses the meter | Energy bought | Photovoltaics on a house with a heated floor |

## Files

**Fichiers · Files** holds everything that comes in or goes out.

- **Open**: one button takes an RE2020 study exported by a tool ([RSEE import](rsee.md#in-the-atelier)), a study saved here, a `House`, `Drawing`, `Shell` or `ShellDrawing` as JSON, or weather files. If you had changed the house, it is kept aside.
- **The declaration**: everything the calculation knows about the house, with the source of each value, as text you can edit. The compiler checks it and reports the first problem.
- **Keep and share**: a study file, or a link for the built-in houses with the bundled weather. Both hold the settings, the starting house, the picture and the language, never results. The year is recalculated when opened. When the page is opened from disk, append the copied fragment to its address. Studies and links saved by earlier versions still open with their values.
- **Export**: the annual report with the comparison, the declaration and the record of the selected hour, unrounded. **L’enveloppe en RSEE · The envelope as an RSEE** writes the house in the [format of RE2020 tools](rsee.md#write-a-house-as-an-rsee), without equipment or results, and lists what the file leaves out.

Weather files are not saved with a study. The page asks for them again when it is reopened.

## Weather and records

**Place.** Choose one of the eight climate zones under **Lieu · Place**. The house is then declared at that zone's reference weather station (Trappes, Nancy, Mâcon, Rennes, Tours, Agen, Carpentras, Marignane) and runs on its year. Ceilings follow the zone.

**Today's weather** is an open typical year per station, built by ISO 15927-4 from Météo-France hourly records 2000–2018. The summer-comfort year is the same year with the 2003 heatwave recorded at that station. The conventional RE2020 files may not be redistributed, so they are not bundled; a Bbio computed with the open years differs from one computed with them by about 4 % on average.

**Future climates.** **Climat · Climate** offers France at +2 °C (around 2030), +2.7 °C (around 2050) and +4 °C (around 2100), the levels of the French reference warming trajectory for adaptation (TRACC), close to the IPCC intermediate scenario SSP2-4.5. The hourly years are the prospective files published by ADEME, Météo-France, CSTB and DHUP. Read them with three cautions:

- They come from a single climate model, and steps between levels are uneven. Some heatwave years contain temperatures that are hard to believe (54.8 °C at Rennes at +4 °C). Hours above 50 °C or 25 g/kg are computed at those limits, which are the method's; **Origine et limites · Origin and limits** says how many.
- Today's year and the future years come from different sources and methods, so part of the step from "today" to +2 °C is a difference of method.
- The ceilings shown stay today's. A future climate shows how sensitive a house is. It is never a compliance result.

Sources, licences and how each file was converted are in [examples/weather](../examples/weather/README.md).

**Your own files.** Choose them under **Fichiers · Files**: the raw Th-BC file, and for an equipped house the Th-D file as well. To compare two sites, change the site in the declaration and choose the files of the second one. A site label alone does not bring its weather. Files stay on the device. Check their provenance yourself: a filename does not establish a climate zone. See the [weather guide](climate.md).

The method counts zero-based UTC rows of the weather year, starting at midnight on 1 January. The page shows legal time, which schedules and the summer comfort limit use: UTC+1 in winter and UTC+2 in summer. One hour also gives its UTC hour and row number.

## Fonts

The page embeds IBM Plex Sans and Source Serif 4, both under the SIL Open Font License 1.1. The licence texts are in `examples/studio/fonts`.
