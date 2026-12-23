# Residential studio

Run `npm run studio` and open the first address it prints, or open `dist/studio.html` in a current browser after `npm run lab`. The page is one self-contained file. It runs locally, including from disk, with no account and no weather download. The teaching climate, controls, constructions and products are examples. They do not establish compliance.

The studio opens in French. Choose **EN** in the header for English. The choice is remembered on the device. Its purpose is educational: one house, three figures, and pictures that show where each figure comes from. The house you first see is a typical new house in Tours: an air-to-water heat pump with a certified rating, humidity-controlled ventilation, roller shutters and median insulation. It respects its ceilings with little margin.

## How the page is organised

One large picture leads. The house is recalculated in a web worker after each change. There is no run button. Until the new year is ready the previous picture stays, faded, under a line that says so. When the figures of the new house are already known (from the list of settings or the house of the opening), the tabs and the headline show them at once, and the line says that only the picture is the previous one.

| Area | What it holds |
| --- | --- |
| Headline | Whether this house stays under its thermal ceilings, then its type and place or what you changed. When three or four ceilings are exceeded it names them. On a computer it has room for two lines at all times, so a change does not push the picture down. **Origine et limites · Origin and limits**, in the header, gives the weather source, the known differences, the assumptions and the versions. |
| Figures | Bbio, DH and Cep are the tabs that open the pictures. Each asks the question the figure answers and shows its value, unit and ceiling. Cep has two ceilings, its own and that of Cep,nr: the page shows the one the house is closest to, or exceeds the most, and the tab takes the name Cep,nr when it is that one. After a change the figure before stands first, smaller: 842 → 961. Between 350 and its ceiling, DH is orange and the tab gives both thresholds. |
| Picture | The chosen figure over the year, over three days or during one hour: **Durée affichée · Time shown**. |
| The year | A band of 8,760 hours under every picture, one column per day and one row per hour of legal time. It shows where the picture sits in the year. Click it to go there, or use the arrow keys. The buttons under it lay other hourly series over the same year. |
| Beside the picture | The settings of the house in one list, ordered by what each can still gain on the figure on screen, and the answer to the change you are trying. See [below](#change-the-house). On a phone or a tablet they open from **Changer la maison · Change the house** at the foot of the screen. |
| Under the picture | **Le calcul derrière l’image · The calculation behind the picture**: the sums that lead from the picture to the figure. See [below](#the-calculation-behind-the-picture). |

Open **Marge minimale · Least headroom** (**Écarts et marges · Changes and headroom** after a change) to see distances to the ceilings, ordered by percentage of each ceiling. The percentage stands beside the smallest one, because a smaller number of another unit can be a larger share. They use the calculation’s precision rules, so subtracting the rounded figures on screen can give a slightly different result. On a phone the three pictures of the year stand whole above the bar at the foot, with the time band below them, and every picture comes before its explanation. In three days and one hour the year under the picture is lower and holds the shortcuts to the peaks. The line under the headline gives the smallest headroom as a share, and the amounts open from it. The word **non officiel · unofficial** under the name leads to the origin and limits of the tool. While you choose a setting there, the house stays in sight above the choices.

Every picture is drawn at the width of its column. Its words keep one size, one for the wide drawing and one for the upright drawing of a phone, and the house, the bands and the charts take the rest.

Use the shortcuts above the year to open three days around a peak. Switching between Bbio, DH and Cep keeps the selected hour and zoom. The same clock hour can have different weather in the DH heatwave year: Bbio and Cep say “typical year” where DH says “a year with a heatwave”. On desktop you can collapse the experiment and the page remembers this choice.

The three figures keep the same hour when you move between them. DH counts a part of the year only: from a day outside it, the page goes to the peak of discomfort, says so, and returns to your day with the other figures.

Dotted terms open a short definition in place. **Glossaire · Glossary** in the header lists all of them.

## The pictures

| | The year | Three days | One hour |
| --- | --- | --- | --- |
| **Bbio** | The [heat budget](budget.md) as flows through the drawn house, coloured by heat lost per square metre. Choose the year, summer, winter or a month. | The temperature held, the one the house would take on its own, and the need between them | The [three thermal nodes](method.md) of Th-B with the heat they exchange. Supply air that is not at the outside temperature has an arrow of its own |
| **DH** | The warm season day by day, with the limit and what each day adds. The lines are daily maxima, hours in an empty house included. The orange is the largest excess of the day that counts | The excess heat hour by hour. Hours that cannot count are grey. | A thermometer: the felt temperature against the limit |
| **Cep** | What is bought or taken from the air, and what becomes heat, hot water, light or loss | Purchases by use, the weather and the ratio of the heat pump | The same flows for that hour, with the heating or cooling that is late or carried over to the next |

**One scale.** In the Bbio year the bands and the colour of the house keep one scale from the year to the summer and the winter, so their thickness can be compared. A single month would be a thread on it. The twelve months share a wider scale, and the picture says how many times wider. Heating is the same red in Bbio and Cep. Orange is heat that is too much.

**Hours too hot in which nothing is counted.** Bbio counts a need for cooling only in the cooling season of the method, and keeps the windows shut outside it. In a warm autumn the example house can stand at 37 °C with no need. The page says so for the year, the three days and the hour, and draws these hours above the limit in orange. It reads them from the hour: the temperature is above the cooling setpoint and cooling is not authorised. This is an open point of [validation](validation.md).

**A felt temperature below the air and the walls.** While the heating runs, the method takes up to about 2 °C off the felt temperature, because a heater does not warm a room evenly or steadily. The hour of DH says by how much. These winter hours do not count for DH.

Under each yearly picture a bar adds the parts up to the figure and marks the ceiling. **Voir l’année s’additionner · Watch the year add up** sweeps the year once: the picture, the bar and the figure grow together. The headline and the line above the bar give the dates covered so far and the total they make, and the picture stays in view with the year. When a season or a month is shown, the bar is still that of the whole year and says so. It jumps to the end when the device asks for reduced motion.

Drag the drawing to turn it. Select a wall, window or roof to open its setting. A shell has no DH or Cep, and the page says so in place of the picture. An imported study has areas but no plan: its flows are drawn without a house.

## The calculation behind the picture

**Voir le calcul · See the calculation** under each picture leads to it. Every view has one account that adds up to the figure, with the names and colours of the picture, and a second one beside it.

| | The account | Beside it |
| --- | --- | --- |
| **Bbio** | Each need in kWh, per square metre, times its weight | Where the ceiling comes from and what is left under it. For one hour, the heat received and given by each of the three temperatures: every column comes to zero |
| **DH** | The hours too hot times their mean excess, by month or by day, with a link to the worst hour | The ceiling, and what DH adds to Cep. For one hour, where the comfort limit comes from |
| **Cep** | Each purchase per square metre, times the factor of its energy. The summer allowance has a row of its own because nothing is bought for it | The ceilings of Cep and Cep,nr side by side. For one hour, what the heating was asked for, supplied and carried over |

A part of the year (a season, three days, one hour) is followed by the figure of the whole year. After a change the tables also give the points before and the difference. Rows to open hold the rest: the heat balance month by month and wall by wall, the equations with their operands, the windows, one hour solved again with more or less power, the tank, the heat pump and the full record. A row stays open from one hour, house or language to the next. Figures are rounded for display only; exports keep every decimal.

## Change the house

One list beside the picture holds everything that can be changed. Each row gives the value now, a bar, and how far the setting can take the figure on screen: **jusqu’à 61,5 · down to 61.5**. The black mark is the house on screen, green is lower and plum is higher. The dashed line is the ceiling.

- **The order is that of the gain still possible.** The settings that can lower the figure come first. Those already at their best, or nearly, follow with the worst they can do. The ones that move the figure by less than a hundredth of its ceiling are folded at the end. Bbio, DH and Cep each have their own order.
- **Each length is a calculated year**: the house on screen with that setting alone changed. For Cep it is measured against the tighter of its two ceilings. A bar with a torn end is longer than its place: it would leave no room for the others.
- **Place, climate, type of house, useful area and permit date stand above the list.** They move the ceilings too, so their effect cannot be read as a gain.
- **The order holds still while you are on the list.** Values fill in where they stand. When they give another order, **Reclasser pour cette maison · Sort again for this house** applies it. Leaving the list or changing the figure does so too.

The results for the opening house come with the page: `examples/build.js` calculates them with the code and weather of that same build. For any other house the page calculates what is missing by itself, first what is on screen: the choices of the open setting, then the list on the figure shown, then the same list for the house on trial, then the other figures. A list on one figure only needs that figure, and Bbio alone takes a fraction of a year with its energy. Two or three workers share this on a computer, one on a phone or where memory or processors are few. The year on screen always comes first. Until a value is known its bar is the previous one, faded.

A study or a declaration of your own has at most its climate to set, and the page says so.

### Try a change

Open a setting to see its choices with the physical value the calculation uses, such as `U = 0.15 W/(m²·K)`, and what each gives for the three figures. **Valeur exacte · Exact value** sets any value in its range. A choice is tried at once, and the answer stands under the settings, so the picture keeps its place. On a phone it opens the sheet, under the picture. It gives:

1. the figure before and after
2. the cause, in two or three sentences written from the two calculated years
3. the steps from one to the other: each part of the figure that moved. For DH these are the ten hottest days, their nights and the rest of the year
4. **Garder · Keep** and **Annuler · Cancel**, and where it helps a link to the view that shows the cause

Another choice of the same setting takes the place of the first, and both are compared with the same house. A change of another setting keeps the one before. The answer follows the tab: the same change has another cause on another figure. When a figure does not move, the answer says why and where the effect is.

**Deviner avant de voir · Guess before you see** hides the figures of the choices and asks whether the figure falls, hardly moves or rises before it is shown. “Hardly” means at most 2 % of the starting figure.

**A cause is given only when the two years show it.** The page knows the following lessons, in `examples/studio/lessons.ts`. Each checks the two years before it speaks. In every other case the answer states what was measured on the way of the change: losses through the part that changed, sun, hours too hot, energy bought.

| Setting | Figure | What the answer teaches |
| --- | --- | --- |
| Large window | Bbio | Winter sun saves heating and adds cooling. Which one wins depends on the house: Bbio rises in the example house and falls in a very heavy one |
| Walls, roof | Bbio | The part loses less, but the other losses stay, so the need falls by a smaller share |
| Glazing, airtightness | Bbio | Losses through windows or with the air |
| Rotation | Bbio | The same windows get another sun |
| Ventilation | Bbio | Bbio judges the fabric with conventional ventilation and does not move |
| | Cep | Heat recovered against the electricity of two fans, and which wins |
| Construction weight | DH | The mass absorbs the afternoon, and a long heatwave warms it too |
| Shutters | DH | Better in summer, not free in winter |
| Opening windows | DH | How the heat of the day leaves |
| Climate | DH | Another year, with today’s ceiling |
| Air conditioning | DH | DH is calculated with it off, and Cep pays for it |
| Heating | Cep | Without a heat pump every kWh is bought. With wood, Cep and Cep,nr part ways |
| Solar panels | Cep | The allocation is hourly: a midday surplus does not cancel an evening purchase |

### The settings

- **Place and climate**: see [below](#weather-and-records). Each place shows its ceilings under its figures. A shell also takes a permit date, which gives it a Bbio ceiling.
- **Fabric**: insulation, glazing, airtightness and daily inertia class.
- **Shape and windows**: the type of house, its useful area (76, 100 or 120 m² for the rectangle), its width, the large window, how far windows open, roller shutters and a rotation by quarter turns. Changing the width keeps the interior floor area. Another useful area brings its width and its windows along, in proportion, and says so before it is chosen. The opening ratios follow the window types of the method (Annexe III, Table 44): 20 % tilted, 40 % sliding, 80 % casement. **Volets roulants · Roller shutters** puts a manual exterior shutter on every window or on none, in every house. The U-value behind a closed one is set there, and new glazing moves it along.
- **Equipment**: heating, hot water, ventilation, air conditioning and solar panels, each a setting of its own. See [below](#equipment).

The first change keeps the previous house as the one to compare with. A change that is kept joins the earlier ones. It stands beside the headline with a ✕ that takes it back; several open from their number. **Avant · Après** (**Before · After**) switches the picture, **Tout annuler · Undo all** returns to the first house and **Repartir d’ici · Start from here** compares from the present one. Differences appear beside the figures and in every picture. Open **Écarts et marges · Changes and headroom** to see changes in heating, cooling and lighting per square metre alongside total solar gains through windows and transmission losses. The band can show them hour by hour.

The [L-shaped example](drawing.md) uses drawn corners and positioned openings. The [heated gable and unheated attic](pitched.md) have two storeys. Changing the type of house brings its plan, its other windows and the insulation of its floor. Place, insulation, shutters and equipment stay, and the figures stand beside each type before one is chosen. A living-room window larger than 10 m² is reduced to that on the two-storey houses, and the page says so.

### Equipment

The parts come from the example houses of the library, so every value of a product is illustrative: `examples/studio/equip.ts` puts them together. The certified heat pump is the one of the opening house.

| Heating | Hot water | Ventilation, air conditioning |
| --- | --- | --- |
| Air-to-water heat pump, radiators | The same machine, a heat pump water heater or an electric tank | Any |
| The same pump, heated floor | The same machine, or a heat pump water heater | With the water heater, only ventilation at a fixed rate and no air conditioning |
| Air-to-air heat pump (split) | A heat pump water heater or an electric tank | Any |
| Gas boiler | The boiler, a heat pump water heater or an electric tank | Any |
| Pellet stove | A heat pump water heater or an electric tank | Any ventilation, no air conditioning |
| Log stove | An electric tank | Any ventilation, no air conditioning |
| Electric heaters | A heat pump water heater, an electric tank or a gas water heater | Any |

Solar panels go with all of them. One stove or one split heats 100 m² at most in the method, so the house of 120 m² is heated by neither. A split that only cools has no such limit. These are the limits of what the library calculates, not of what can be built. A choice outside them stays in the list, grey, with its reason. When a heating cannot keep the present hot water, its line says which one follows before it is chosen. The tests compile every combination in every house and compare the answer with these rules.

**Files and links of earlier versions** named one of sixteen packages. They open with the settings that make the same declaration and give the same figures. Five of those packages used a heat pump with the default values of the method, or water that follows the outdoor temperature. These products are no longer offered. A house that has one keeps it, and it stands in the list as the choice in use.

On two storeys three kinds of heating are declared again, which the page says before the choice:

- the air-to-air heat pump has one indoor unit per floor, and so has the air conditioner
- the stoves stand downstairs, with two bedrooms and the bathroom upstairs
- a heating floor is the ground slab alone, because the library has no heating floor upstairs

A slab with heating pipes takes another surface resistance in the method. Its rounded U-value can move by 0.01, and Bbio with it: 80.2 to 81.2 points in the L-shaped house, nothing in the rectangle.

**Enveloppe seule · Shell only** uses `exampleShell()`: Th-B applies conventional controls without a ventilation product, a heating system or a permit date. See [a Bbio filing](shell.md#add-a-bbio-ceiling).

## Opening and saving

**Ouvrir · Open** takes a file, chosen or dropped anywhere on the page. It is recognised by its content:

- an RE2020 study exported by a tool ([RSEE import](rsee.md#in-the-atelier)). When it describes several houses the page asks which one to open.
- a house saved here, of this version or an earlier one, or the results of a year. A house saved before shutters were a setting keeps what it had: shutters with the certified heat pump or the former package of panels with shutters, none otherwise
- a `House`, `Drawing`, `Shell` or `ShellDrawing` declaration as JSON. Its text can also be pasted.
- Th-BC and Th-D weather years (.csv)

A file that cannot be opened is named, with the reason and what to do. Nothing on screen changes.

What opens is added to the open houses. The menu beside the headline goes from one to another, and each keeps its own changes and weather. A house taken off the list can be put back.

**Enregistrer · Save** keeps the house on screen or sends it:

- **A link**, for the built-in houses with the bundled weather. A link made from a copy on disk opens the online version.
- **A file**, for every house. Link and file hold the settings, the starting house, the picture and the language, never results. The year is recalculated when opened. Weather files are not in it: the page asks for them again.
- **Data and technical formats**: the results of the year with the comparison, unrounded, the declaration as text to read, edit, copy or save, and the envelope in the [format of RE2020 tools](rsee.md#write-a-house-as-an-rsee), without equipment or results.

The record of one hour is saved where it is read, under the picture of that hour.

**After a reload** the open houses are found again. The browser keeps them for this tab only, until it is closed. Weather files and the original XML are not kept: the comparison and the report of a study are, but choosing another of its buildings needs the file again. **Repartir de l’exemple · Start again from the example** erases them.

## Weather and records

**Place.** Choose one of the eight climate zones under **Lieu · Place**. The house is then declared at that zone's reference weather station (Trappes, Nancy, Mâcon, Rennes, Tours, Agen, Carpentras, Marignane) and runs on its year. Ceilings follow the zone.

**Today's weather** is an open typical year per station, built by ISO 15927-4 from Météo-France hourly records 2000–2018. The summer-comfort year is the same year with the 2003 heatwave recorded at that station. The conventional RE2020 files may not be redistributed, so they are not bundled; a Bbio computed with the open years differs from one computed with them by about 4 % on average.

**Future climates.** **Climat · Climate** offers France at +2 °C (around 2030), +2.7 °C (around 2050) and +4 °C (around 2100), the levels of the French reference warming trajectory for adaptation (TRACC), close to the IPCC intermediate scenario SSP2-4.5. The hourly years are the prospective files published by ADEME, Météo-France, CSTB and DHUP. Read them with three cautions:

- They come from a single climate model, and steps between levels are uneven: +2.7 °C can give a lower DH than +2 °C. The list of climates says so when the figures of the house show it. Some heatwave years contain temperatures that are hard to believe (54.8 °C at Rennes at +4 °C). Hours above 50 °C or 25 g/kg are computed at those limits, which are the method's; **Origine et limites · Origin and limits** says how many.
- Today's year and the future years come from different sources and methods, so part of the step from "today" to +2 °C is a difference of method.
- The ceilings shown stay today's. A future climate shows how sensitive a house is. It is never a compliance result.

Sources, licences and how each file was converted are in [examples/weather](../examples/weather/README.md).

**Your own files.** Open them, or choose **Vos années météo… · Your weather years…** under **Climat · Climate**: the raw Th-BC file, and for an equipped house the Th-D file as well. Each is checked before it is used, and a fault is given with its row or column. Semicolons and decimal commas, as a French spreadsheet writes them, are read too. To compare two sites, change the site in the declaration and choose the files of the second one. A site label alone does not bring its weather. Files stay on the device. Check their provenance yourself: a filename does not establish a climate zone. See the [weather guide](climate.md).

The method counts zero-based UTC rows of the weather year, starting at midnight on 1 January. The page shows legal time, which schedules and the summer comfort limit use: UTC+1 in winter and UTC+2 in summer. One hour also gives its UTC hour and row number.

## Fonts

The page embeds IBM Plex Sans and Source Serif 4, both under the SIL Open Font License 1.1. The licence texts are in `examples/studio/fonts`.
