# Residential studio

Run `npm run studio` and open the first address it prints, or open `dist/studio.html` in a current browser after `npm run lab`. The page is one self-contained file. It runs locally, including from disk, with no account and no weather download. The teaching climate, controls, constructions and products are examples. They do not establish compliance.

The studio opens in French. Choose **EN** in the header for English. The choice is remembered on the device. Its purpose is educational: one house, three figures, and pictures that show where each figure comes from. The house you first see is a typical new house in Tours: an air-to-water heat pump with a certified rating, humidity-controlled ventilation, roller shutters and median insulation. It respects its ceilings with little margin.

## How the page is organised

One large picture leads. The house is recalculated in a web worker after each change. There is no run button. Until the new year is ready the previous picture stays, faded, under a line that says so. When the figures of the new house are already known (from the ranking, an effect calculated earlier or the house of the opening), the tabs and the headline show them at once, and the line says that only the picture is the previous one.

| Area | What it holds |
| --- | --- |
| Headline | Whether this house stays under its thermal ceilings, then its type and place or what you changed. When three or four ceilings are exceeded it names them. On a computer it has room for two lines at all times, so a change does not push the picture down. **Origine et limites · Origin and limits**, in the header, gives the weather source, the known differences, the assumptions and the versions. |
| Figures | Bbio, DH and Cep are the tabs that open the pictures. Each asks the question the figure answers and shows its value, unit and ceiling. Cep has two ceilings, its own and that of Cep,nr: the page shows the one the house is closest to, or exceeds the most, and the tab takes the name Cep,nr when it is that one. After a change the figure before stands first, smaller: 842 → 961. Between 350 and its ceiling, DH is orange and the tab gives both thresholds. The fourth tab is **Ce qui compte le plus · What matters most**. |
| Picture | The chosen figure over the year, a season, a month, three days, one hour or any days you choose. |
| The year | A band of 8,760 hours under every picture, one column per day and one row per hour of legal time. It stays in sight at the foot of the screen and is the one control for time: see below. The buttons under it lay other hourly series over the same year. |
| Over the picture | **Et si… ? · What if…?**: questions about the house on screen. See [below](#what-if). |
| Beside the picture | The settings of the house. On a phone or a tablet they open from the bar at the foot of the screen, and the year stays in sight above that bar. |
| Under the picture | **Le calcul derrière l’image · The calculation behind the picture**: the sums that lead from the picture to the figure. See [below](#the-calculation-behind-the-picture). |

Open **Marge minimale · Least headroom** (**Écarts et marges · Changes and headroom** after a change) to see distances to the ceilings, ordered by percentage of each ceiling. The percentage stands beside the smallest one, because a smaller number of another unit can be a larger share. They use the calculation’s precision rules, so subtracting the rounded figures on screen can give a slightly different result. On a phone the three pictures of the year stand whole above the time band and the bar at the foot, and every picture comes before its explanation. The shortcuts to the peaks are under the year there. The line under the headline gives the smallest headroom as a share, and the amounts open from it. The word **non officiel · unofficial** under the name leads to the origin and limits of the tool. While you choose a setting there, the house stays in sight above the choices.

Every picture is drawn at the width of its column. Its words keep one size, one for the wide drawing and one for the upright drawing of a phone, and the house, the bands and the charts take the rest.

**The year is the one control for time.** A frame lies on what the picture shows, and the words over it name it.

- The five buttons over the year choose how much is shown: the year, a season, a month, three days or one hour. The arrows beside them move it by that much.
- Drag an edge of the frame to the day you want: the other edge stays where it is. In the whole year, drag over the days you want. Drag the frame itself to move it with its length. The least is one day. An edge is drawn lightly to the first of a month, and can always stop a day beside it.
- A click in what is shown looks closer, and a month opens from its name.
- No button is marked for days that match none of them. Days that are exactly a month, a season or three days are that month, that season or those three days.
- By keyboard, each edge is a slider that says its date: the arrows move it by a day, with Shift by a week. On the year itself, left and right move, Page down looks closer, Page up wider, Home is the whole year. In three days and one hour, up and down move by an hour.
- The shortcuts to the peaks open three days around them.

Up to seven days are shown hour by hour, more as totals. While an edge is dragged the picture stays that of the totals, and the hours come when it is let go. The words, the picture and the calculation name the exact dates and count those days only, by legal time. A frame can be moved over the end of the year, as the winter goes over it. An edge stops there.

A finger is wider than an hour, so a touch keeps the hour of the day or finds the peak of the day it lands on. Winter lies at both ends of the year, so its frame has two parts, and so has any frame over the end of the year. Going closer stays with the hour chosen before when it is within what is shown, and otherwise opens on the peak. Switching between Bbio, DH and Cep keeps the time. A winter day stays on screen in DH, which says that it does not count it. A saved file or link opens at the time it names. The same clock hour can have different weather in the DH heatwave year: Bbio and Cep say “typical year” where DH says “a year with a heatwave”. On desktop you can collapse the experiment and the page remembers this choice.

The three figures keep the same hour when you move between them. DH counts a part of the year only: from a day outside it, the page goes to the peak of discomfort, says so, and returns to your day with the other figures.

Dotted terms open a short definition in place. **Glossaire · Glossary** in the header lists all of them.

## The pictures

| | The year | Three days | One hour |
| --- | --- | --- | --- |
| **Bbio** | The [heat budget](budget.md) of the winter beside that of the summer, as flows through the same drawn house, coloured by heat lost per square metre. A season or a month can be seen alone. | The temperature held, the one the house would take on its own, and the need between them | The [three thermal nodes](method.md) of Th-B with the heat they exchange. Supply air that is not at the outside temperature has an arrow of its own |
| **DH** | The warm season day by day, with the limit and what each day adds. The lines are daily maxima, hours in an empty house included. The orange is the largest excess of the day that counts. A season or a month keeps the scale of what a day adds | The excess heat hour by hour. Hours that cannot count are grey. | A thermometer: the felt temperature against the limit |
| **Cep** | What is bought or taken from the air, and what becomes heat, hot water, light or loss. A season keeps the scale of the year, a month has a wider one and says so | Purchases by use, the weather and the ratio of the heat pump | The same flows for that hour, with the heating or cooling that is late or carried over to the next |

**Winter beside summer.** The same window helps in one season and hurts in the other, so the year of Bbio is two pictures: October to April, and June to September. Each part has the same place in both, and pointing at one lights it in the other. On a phone the two lie one above the other. May is in neither picture: the line above them says what it adds, and gives the need of the whole year. The month-by-month table under the picture holds the twelve months and their sum. DH and Cep are not split: DH counts nothing in winter, and Cep adds up purchases over the year.

**One scale.** The bands and the colour of the house keep one scale for the winter, the summer and one season alone, so their thickness can be compared. A single month would be a thread on it. The twelve months share a wider scale, and the picture says how many times wider. Days you choose have the scale of the months when they are at most 31 and hold no more than the fullest month, and otherwise that of a season. When they hold more than a season the bands are drawn thinner, and the picture says by how much. Heating is the same red in Bbio and Cep. Orange is heat that is too much.

**Hours too hot in which nothing is counted.** Bbio counts a need for cooling only in the cooling season of the method, and keeps the windows shut outside it. In a warm autumn the example house can stand at 37 °C with no need. The page says so for the year, the three days and the hour, and draws these hours above the limit in orange. It reads them from the hour: the temperature is above the cooling setpoint and cooling is not authorised. This is an open point of [validation](validation.md).

**A felt temperature below the air and the walls.** While the heating runs, the method takes up to about 2 °C off the felt temperature, because a heater does not warm a room evenly or steadily. The hour of DH says by how much. These winter hours do not count for DH.

Under each yearly picture a bar adds the parts up to the figure and marks the ceiling. **Voir l’année s’additionner · Watch the year add up** sweeps the year once: the picture, the bar and the figure grow together. The headline and the line above the bar give the dates covered so far and the total they make, and the picture stays in view with the year. When a part of the year is shown, the bar is still that of the whole year and says so. It jumps to the end when the device asks for reduced motion.

Drag the drawing to turn it. Select a wall, window or roof to open its setting. A shell has no DH or Cep, and the page says so in place of the picture. An imported study has areas but no plan: its flows are drawn without a house.

## The calculation behind the picture

**Voir le calcul · See the calculation** under each picture leads to it. Every view has one account that adds up to the figure, with the names and colours of the picture, and a second one beside it.

| | The account | Beside it |
| --- | --- | --- |
| **Bbio** | Each need in kWh, per square metre, times its weight | Where the ceiling comes from and what is left under it. For one hour, the heat received and given by each of the three temperatures: every column comes to zero |
| **DH** | The hours too hot times their mean excess, by month or by day, with a link to the worst hour | The ceiling, and what DH adds to Cep. For one hour, where the comfort limit comes from |
| **Cep** | Each purchase per square metre, times the factor of its energy. The summer allowance has a row of its own because nothing is bought for it | The ceilings of Cep and Cep,nr side by side. For one hour, what the heating was asked for, supplied and carried over |

A part of the year (a season, any days, one hour) is followed by the figure of the whole year. After a change the tables also give the points before and the difference. Rows to open hold the rest: the heat balance month by month and wall by wall, the equations with their operands, the windows, one hour solved again with more or less power, the tank, the heat pump and the full record. A row stays open from one hour, house or language to the next. Figures are rounded for display only; exports keep every decimal.

## What matters most

Every setting is drawn as a line on one figure, the longest first. Each dot is the house on screen with that setting alone changed and its whole year calculated again. Green is lower than the house on screen, plum is higher, and the hatched area is above the ceiling. Select a dot to apply it. On a phone or a touch screen, a line opens its choices by name with their figures, and only a choice changes the house.

Bbio, DH and Cep do not depend on the same choices. The three buttons above the ranking name the setting that weighs most on each figure, and open its ranking.

The results for the opening house come with the page: `examples/build.js` calculates them with the code and weather of that same build. For any other house the open ranking calculates itself, shows its progress and can be stopped. It uses two workers on a computer, and one on a phone or where memory or processors are few. A change of the house stops it, so that the new year comes first. A study has at most its climate to set, so the page lists what can be asked of it in place of a ranking. Until a ranking is complete, the last complete one stays in its place, faded and named as that of an earlier house.

For Cep, the equipment packages reach much further than the other settings. They are drawn by energy on a scale of their own, and each dot is placed by the tighter of the two ceilings.

## Change the house

Each setting lists its choices with the physical value the calculation uses, such as `U = 0.15 W/(m²·K)`, and what each gives for the three figures once calculated. **Valeur exacte · Exact value** sets any value in its range.

- **Place and climate**: see [below](#weather-and-records). Each place shows its ceilings under its figures. A shell also takes a permit date, which gives it a Bbio ceiling.
- **Fabric**: insulation, glazing, airtightness and daily inertia class.
- **Shape and windows**: the type of house, its width, the large south window, how far windows open, roller shutters and, for the L-shaped house, its rotation. Changing the width keeps the 80 m² interior floor area. The opening ratios follow the window types of the method (Annexe III, Table 44): 20 % tilted, 40 % sliding, 80 % casement. **Volets roulants · Roller shutters** puts a manual exterior shutter on every window or on none, in every house. The U-value behind a closed one is set there, and new glazing moves it along.
- **Equipment**: sixteen packages under the energy they use (heat pump, all electric, gas, wood), one line each. The chosen one is described, and **Décrire chaque équipement · Describe every package** describes them all. With the keyboard, the arrows go from choice to choice and Enter takes one. A difference between two packages combines every difference between them.

The first change keeps the previous house as the one to compare with. The change stands beside the headline with a ✕ that takes it back; several open from their number. **Avant · Après** (**Before · After**) switches the picture, **Tout annuler · Undo all** returns to the first house and **Repartir d’ici · Start from here** compares from the present one. Differences appear beside the figures and in every picture. Open **Écarts et marges · Changes and headroom** to see changes in heating, cooling and lighting per square metre alongside total solar gains through windows and transmission losses. The band can show them hour by hour.

The [L-shaped example](drawing.md) uses drawn corners and positioned openings. The [heated gable and unheated attic](pitched.md) have two storeys. Changing the type of house brings its plan, its other windows and the insulation of its floor. Place, insulation, shutters and equipment stay, and the figures stand beside each type before one is chosen. A living-room window larger than 10 m² is reduced to that on the two-storey houses, and the page says so.

Every package can be calculated in every house. On two storeys three kinds are declared again, which the page says before the choice:

- the air-to-air heat pump has one indoor unit per floor
- the stoves stand downstairs, with two bedrooms and the bathroom upstairs
- a heating floor is the ground slab alone, because the library has no heating floor upstairs

A slab with heating pipes takes another surface resistance in the method. Its rounded U-value can move by 0.01, and Bbio with it: 80.2 to 81.2 points in the L-shaped house, nothing in the rectangle.

**Enveloppe seule · Shell only** uses `exampleShell()`: Th-B applies conventional controls without a ventilation product, a heating system or a permit date. See [a Bbio filing](shell.md#add-a-bbio-ceiling).

## What if…?

**Et si… ? · What if…?** stands over the picture of the year, and in the bar at the foot of a phone. Pick a question, guess whether the figure falls, hardly moves or rises, and the page calculates the year. **Je ne sais pas, montrez-moi · I don’t know, show me** skips the guess.

- **It is asked about the house on screen.** The same question can have another answer in another house: a larger south window raises Bbio in the example house and lowers it in a very heavy one.
- **The answer is an ordinary change**, with the differences in the picture. **Garder… · Keep…** adds it to your other changes. **Reprendre la maison d’avant · Go back to the house before** and the ✕ bring back the house as it was, with its earlier changes.
- **On a phone** the conclusion stands above the picture, and the rest of the reason and the actions under it.
- **A reason is given only when the two years show it.** Otherwise the page states the figures and no cause. “Hardly” means at most 2 % of the starting figure.
- **After a change in the settings**, **Pourquoi le Bbio a-t-il baissé ? · Why did Bbio fall?** gives the same explanation, when one of the questions covers that change.

| Figure | What if… | Change |
| --- | --- | --- |
| Bbio | the south window were larger? | To 16 m², or 10 m² on the two-storey houses |
| | the walls were better insulated? | The next better step |
| | you chose triple glazing? | Uw = 0.9 W/(m²·K) |
| | less air leaked? | The next better step |
| | the house made a quarter turn? | The L-shaped house only |
| | ventilation recovered heat? ⚡ | Balanced ventilation: Bbio judges the fabric with conventional ventilation and does not move |
| DH | it were built of concrete? | Daily inertia to very heavy |
| | it had no shutters? | None on any window, or on every window if it has none: better in summer, not free in winter |
| | the windows hardly opened? | 20 % of their area, or 80 % if they hardly open now |
| | it were 2050? | France at +2.7 °C, with today’s ceiling |
| | you added air conditioning? ⚡ | DH is calculated with it off |
| Cep | it had no heat pump? | Electric panels and tank in its place |
| | you fitted solar panels? ⚡ | 3.2 kWp: the allocation is hourly |
| | a pellet stove did the heating? ⚡ | Cep and Cep,nr part ways |

⚡ These start from electric panels. With other equipment they are asked about your house as if it had panels: same type, place, insulation and shutters. A shell or a declaration cannot take equipment, so there they run on an all-electric house without shutters, in Tours. The page says which. Your house is kept, and **Revenir à ma maison · Back to my house** brings it back. With your own weather files only the questions about your own house are offered. A question about equipment that your house already has, such as solar panels, is not offered.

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
