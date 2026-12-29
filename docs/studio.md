# Residential studio

Run `npm run studio` and open the first address it prints, or open `dist/studio.html` in a current browser after `npm run lab`. The page is one self-contained file. It runs locally, including from disk, with no account and no weather download. The teaching climate, controls, constructions and products are examples. They do not establish compliance.

The studio opens in French. Choose **EN** in the header for English. The choice is remembered on the device. Its purpose is educational: one house, three figures, and pictures that show where each figure comes from. The house you first see is a typical new house in Tours: an air-to-water heat pump with a certified rating, humidity-controlled ventilation, roller shutters and median insulation. It respects its ceilings with little margin.

[Why the Atelier is the way it is](studio-principles.md) gives the reasons behind this page. What follows describes what it does.

## How the page is organised

On a computer the page has two parts. A column on the left holds the house: what it achieves, its three figures, what was changed, and its settings. The rest of the screen is one large picture, with the year under it. The figure on screen has the colour of the picture that it opens. On a phone each moment has its own screen. To read: the verdict, the three figures with their ceilings, the picture and its sum. To choose what to change: the figures and the list of settings. To try: the figures, the picture, the choices of that setting in one row, and what the choice did and why. What is said of a picture is folded under its sum in **Lire cette image · How to read this picture**, the calculation opens from the link beside the sum, and the glossary, the files and the origin are behind **Menu**. Nothing that a computer says is missing there.

The house of the opening is there at once: its year is calculated when the page is built, with the code and weather of the page itself, and written into it. Its hours are exact: rounded ones would show another last digit here and there ([opening.test.js](../layout/opening.test.js)). The weather of the other places, the code of the worker and the typeface of the formulas stand at the end of the file, so on a slow line the first picture does not wait for them. What the page and its worker both need, the library above all, is in the file once: the page runs that script, and the worker gets its text ([studio-worker-factory.ts](../examples/studio-worker-factory.ts)). The last year that a tab calculated stays in that tab with its house, so a reload of the same version of the page shows it at once. The last 20 years looked at stay in memory, 10 on a phone or a small computer, so undoing a change or trying it again needs no calculation. Every other house is recalculated in a web worker after each change. There is no run button. Until the new year is ready the previous picture stays, faded and uncovered. Bbio comes first, then DH: each tab shows the new figure as soon as it is there, and the headline waits for all of them. When the figures of the new house are already known (from the list of settings or the house of the opening), the tabs and the headline show them at once: what is pale is still the previous house. A screen reader is told the same in words.

Each figure is a calculation of its own, so the wait shows in the tabs: a thin line fills under each figure while it is calculated, one after the other. Then the new year is written once across the strip, from January to December. Who asks the browser for less motion sees the lines and the new year without the writing.

| Area | What it holds |
| --- | --- |
| Headline | Whether the house stays under its thermal ceilings, in one short sentence. It does not name the house: the switch right over it does. With a DH between 350 and its ceiling it says that the house is sometimes too hot in summer, because that tab is orange; the threshold itself stands in the picture of DH. A house you describe begins with **Estimation · Estimate**, and is only said to be under or over a ceiling when [no gap seen so far](#describe-your-own-house) would turn that around. A house of your own is called **Votre maison · Your house** everywhere. When three or four ceilings are exceeded it names them. It stands in the column, so a longer sentence never moves the picture. Wherever a ceiling is judged, a small line under it, or on a phone under the picture, says that the carbon of the materials, which RE2020 also limits, is not calculated here: a house that does well in these three figures can still be over its carbon ceilings. **RE2020** in that line opens the glossary. **Origine et limites · Origin and limits** gives the weather source, the known differences, the assumptions and the versions. |
| Figures | Bbio, DH and Cep are the tabs that open the pictures. Each names what the figure measures (**Besoin du bâti · Building need**, **Inconfort d’été · Summer discomfort**, **Énergie consommée · Energy used**) and shows its value, unit and ceiling. What the figure on screen judges is said in a few words over its picture. Cep has two ceilings, its own and that of Cep,nr: the page shows the one the house is closest to, or exceeds the most, and the tab takes the name Cep,nr when it is that one. After a change the figure before stands first, smaller: 842 → 961. Between 350 and its ceiling, DH is orange and the tab gives both thresholds. Where an estimate cannot conclude, the tab says so and its bar is grey. |
| Rules | **Proche de l’officiel · Close to official** or **Selon le texte · By the text**, under the figures. See [below](#two-calculations). |
| Picture | The chosen figure over the year, a season, a month, three days, one hour or any days you choose. |
| The year | A band of 8,760 hours under every picture, one column per day and one row per hour of legal time. It is the one control for time: see below. On a computer it stands in one place at the foot of the screen, whatever the picture over it takes. The buttons over it draw other hourly series on the same days, one band under the other: see below. |
| The picture or its calculation | **L’image · Picture** and **Le calcul · Calculation**, over the picture, show the figure in two ways, for the same house and the same moment. See [below](#the-calculation-behind-the-picture). |
| Beside the picture | **Essayer un changement · Try a change** is the list of settings, ordered by what each can still gain on the figure on screen, with the variant on screen over it. What a change did is said under the choice itself, and how much over the picture. Both stay beside the calculation. See [below](#try-a-change). On a computer it is always there. On a phone it opens from the foot of the screen and takes the room under the figures. |

On a computer the picture, its sum and the whole year fit on the first screen, from 1280 × 720 and at 1024 × 768. So do the buttons for its other series, over it. On a low screen the words between them give way: they stand over the accounts, in **Le calcul · Calculation**. On a high screen the picture, the charts of some days and the hours of the year grow into the room there is.

**The way back.** The Back button of the browser goes through the steps you took: the figure, the house, the picture or its calculation, the comparison, the description of your house. The time and a choice in the list are not steps. The address names the step, such as `#/exemple/dh/calcul`.

Open **Marge minimale · Least headroom** (**Écarts et marges · Changes and headroom** after a change) to see distances to the ceilings, ordered by percentage of each ceiling. A house you describe has **Fiabilité · How reliable** in its place: how far such figures were from real studies, with a link to how that was found. The percentage stands beside the smallest one, because a smaller number of another unit can be a larger share. They use the calculation’s precision rules, so subtracting the rounded figures on screen can give a slightly different result. On a phone the three pictures of the year stand whole above the bar at the foot, and every picture comes before its explanation. The year waits there behind one line, **L’année entière · The whole year**, and opens when a part of it is asked for. The shortcuts to the peaks are under it. The line under the sum gives the smallest headroom as a share, and the amounts open from it. For a house you describe, how close the estimate is opens from the headline. The tabs give the ceiling in two words. The word **non officiel · unofficial** by the name leads to the origin and limits of the tool, on every screen. While you choose a setting there, the house stays in sight above the choices.

The controls follow [Radix Themes](https://www.radix-ui.com/themes) (MIT licence, in the page with the others): its scales of space, corners and shadows, and the way it draws a control. Its React components are not used. Colours, typeface and pictures are our own. All of it is set in the first part of `studio.css`, where each kind of control has one look:

- **Strong colour belongs to the pictures**, to a gain, and to what is over its ceiling. One blue marks what can be pressed.
- **What is chosen from a few** lies as a light sheet in a darker groove. In a list it has a tint and a filled ring.
- **What lies over a ceiling is hatched**, as the ground in the section of a building. A bar that enters it is too long.
- **A picture stands in air of its own**, from edge to edge and up to the top of the screen: pale blue for the winter, pale sand for the summer, neutral for the rest. In the picture of Bbio the two meet in the middle, and what is said of a season stands over it. The chosen figure on the left has the same air. What adds up and the year lie under the picture, on the ground.
- **Two looks, day and evening.** The page follows the computer until one is chosen, with the half-dark disc at the top or in the menu of a phone. Both are matte: by day nothing is pure white, in the evening nothing is pure black. A quantity keeps its hue. A magnitude goes away from the page, so the most is dark by day and bright in the evening: the windows that lose the most heat then light up. A printed page has the colours of the day.
- **Every word can be read**: at least 4.5 to 1 on each ground in both looks, which a test holds.
- Text has seven sizes and three weights. Only the words inside the pictures have their own.

A filled button is what comes next.

Every picture is drawn at the width of its column. Its words keep one size, one for the wide drawing and one for the upright drawing of a phone, and the house, the bands and the charts take the rest.

**Several series at once.** The buttons over the year each add a band or take one away: the figure, the weather, the mass of the house, the sun through the windows and the rest. All bands have the same days across and the same hours down, and one frame goes through them. So what happens together stands in one line, and what follows some hours later stands lower in its band: the afternoon heat outside, then the mass. Point at an hour and it is marked in every band, with all their values together. Each band has a scale of its own, so colours show when, and not which quantity is larger. With several bands the totals of the months are left out, because they are those of one series. That two bands look alike is no proof that one causes the other.

**The year is the one control for time.** A frame lies on what the picture shows, and the words over it name it.

- The five buttons over the year choose how much is shown: the year, a season, a month, three days or one hour. The arrows beside them move it by that much.
- Drag an edge of the frame to the day you want: the other edge stays where it is. In the whole year, drag over the days you want. Drag the frame itself to move it with its length. The least is one day. An edge is drawn lightly to the first of a month, and can always stop a day beside it.
- A click in what is shown looks closer, and a month opens from its name.
- No button is marked for days that match none of them. Days that are exactly a month, a season or three days are that month, that season or those three days.
- By keyboard, each edge is a slider that says its date: the arrows move it by a day, with Shift by a week. On the year itself, left and right move, Page down looks closer, Page up wider, Home is the whole year. In three days and one hour, up and down move by an hour.
- The shortcuts to the peaks open three days around them.

Up to seven days are shown hour by hour, more as totals. While an edge is dragged the picture stays that of the totals, and the hours come when it is let go. The words, the picture and the calculation name the exact dates and count those days only, by legal time. A frame can be moved over the end of the year, as the winter goes over it. An edge stops there.

A finger is wider than an hour, so a touch keeps the hour of the day or finds the peak of the day it lands on. Winter lies at both ends of the year, so its frame has two parts, and so has any frame over the end of the year. Going closer stays with the hour chosen before when it is within what is shown, and otherwise opens on the peak. Switching between Bbio, DH and Cep keeps the time, as long as [DH counts it](#how-the-page-is-organised). A saved file or link opens at the time it names, a winter day in DH too: the page then says that DH counts nothing there. The same clock hour can have different weather in the DH heatwave year: Bbio and Cep say “typical year” where DH says “a year with a heatwave”.

The three figures keep the same hour when you move between them. DH counts a part of the year only: from a day, a month or a season outside it, the page goes to the peak of discomfort, says so, and returns to your time with the other figures. When you choose another time in DH, that one stays.

Dotted terms open a short definition in place. **Glossaire · Glossary** in the header lists all of them.

### Two calculations

In real studies the official calculation seems to depart from the published text on a few rules. Most visitors want to know what their house will score, so the page opens **close to official**: with [the rules that official results seem to follow](official-results.md), as far as we know them. **By the text** follows Annexe III as it was published.

- One choice holds for all: the figures, the pictures, the year, the calculation behind them, every setting and variant, and our own figure beside that of an opened study. The figures and ceilings printed in a study never move with it.
- On a phone the choice stands under the picture, which keeps the first screen.
- **Ce qui change · What changes** gives the figure on screen by both, and names the rules that apply to this building, each with what the text says. The other figure is calculated when that part is opened. It does not say how much each rule does.
- Both are our own calculations, and the page says so there. The accounts say it too where values follow a rule that is not in the text.
- The browser remembers the choice. A saved file or a link does not hold it, so another reader can see other figures for the same house. A file or link from before this choice existed is best compared with **By the text**: the page calculated that way then. Its figures can still differ, because a file holds the settings and not the results, and a [later version](../CHANGELOG.md) can calculate them better.

`rules.ts` holds the choice, `rules-switch.ts` draws it and `other-assumption.ts` has the words for each rule.

## The pictures

**A scale model under the sun.** The house is drawn as an architect would build it for a study of sunlight: a model of white card on a grey table, with thin ink lines. It is built from the same dimensions as the calculation, so its walls, its roof and the windows in both have the areas that are counted, and [a test](../tests/atelier-model.test.js) compares them. Its colour in the heat balance is what each square metre loses. The rest stays white.

The shadows are true. The light comes from where the sun stands over this place, by the [function](../examples/weather/sun.ts) that also gives the open weather years their sun. In the year of Bbio the winter model has the light of 21 December and the summer model that of 21 June, one hour of the afternoon each, and the picture says so. With shutters and a roof edge the same window is in full sun in one and in shade in the other.

**Following the sun.** In three days and in one hour the model stands beside the charts, on the circle of the horizon and with the way of the sun over that day. Point at an hour of a chart, and the light goes there. **Suivre le soleil · Follow the sun** lets the days pass. A house or trees nearby have a mark on the horizon, and take the sun of the side they stand before ([below](#shade-from-what-is-nearby)). The shutters come down as far as the calculation has them closed in that hour, in the year of the figure on screen. The words under the model give the height and side of the sun. The shadows are those of a clear sky: clouds are not drawn, and the page says so, because how much sun came in is in the chart.

Drag a model to turn it, or use the left and right arrows. A study has no shape, so it has no model. A browser without WebGL shows the house in lines instead, and `?traits` in the address asks for that. Both show the same pieces: `model-parts.ts` says once what a house is made of, `model-view.ts` stands it in the light and `house-lines.ts` draws it in lines, also for the small portrait in the list of houses.

| | The year | Three days | One hour |
| --- | --- | --- | --- |
| **Bbio** | The [heat budget](budget.md) of the winter beside that of the summer, as flows through the same drawn house, coloured by heat lost per square metre. A season or a month can be seen alone. | The temperature held, the one the house would take on its own, and the need between them | The [three thermal nodes](method.md) of Th-B with the heat they exchange. Supply air that is not at the outside temperature has an arrow of its own |
| **DH** | The warm season day by day, with the limit and what each day adds. The lines are daily maxima, hours in an empty house included. The orange is the largest excess of the day that counts. A season or a month keeps the scale of what a day adds | The excess heat hour by hour. Hours that cannot count are grey. | A thermometer: the felt temperature against the limit |
| **Cep** | What is bought or taken from the air or the ground, and what becomes heat, hot water, light or loss. A season keeps the scale of the year, a month has a wider one and says so | Purchases by use, the weather and the ratio of the heat pump | The same flows for that hour, with the heating or cooling that is late or carried over to the next |

**Winter beside summer.** The same window helps in one season and hurts in the other, so the year of Bbio is two pictures: October to April, and June to September. Each part has the same place in both, and pointing at one lights it in the other. Pointing at a part of the bar under the picture lights it as well, where the picture shows it: lighting is in the sum of Bbio and in none of its flows. On a phone the two lie one above the other. May is in neither picture: the line above them says what it adds, and gives the need of the whole year. The month-by-month table of the calculation holds the twelve months and their sum. DH and Cep are not split: DH counts nothing in winter, and Cep adds up purchases over the year.

**The largest loss.** The colour of the house shows what each square metre loses, so a small window can be darker than a wall that loses more. The way out that takes the most heat therefore has a darker band and a bold name, and a sentence under the picture gives it in kWh and as a share of what goes out, then names the part that loses the most for each square metre. The setting of the walls, the roof, the windows or the airtightness begins with what that part loses in the winter of the picture.

**One scale.** The bands and the colour of the house keep one scale for the winter, the summer and one season alone, so their thickness can be compared. A single month would be a thread on it. The twelve months share a wider scale, and the picture says how many times wider. Days you choose have the scale of the months when they are at most 31 and hold no more than the fullest month, and otherwise that of a season. When they hold more than a season the bands are drawn thinner, and the picture says by how much. Heating is the same red in Bbio and Cep. Orange is heat that is too much.

**What a change moved.** After a change, a dashed outline shows how wide each band of the heat balance and of the energy picture was before, where the difference is at least 3 pixels. A smaller one is only written beside its name. The outline and the band have one scale and one middle, so the gap between them is the change.

**Hours too hot in which nothing is counted.** Bbio counts a need for cooling only in the cooling season of the method, and keeps the windows shut outside it. In a warm autumn the plain box of 76 m² can stand at 37 °C with no need. The page says so for the year, the three days and the hour, and draws these hours above the limit in orange. It reads them from the hour: the temperature is above the cooling setpoint and cooling is not authorised. This is an open point of [validation](validation.md).

**A felt temperature below the air and the walls.** While the heating runs, the method takes up to about 2 °C off the felt temperature, because a heater does not warm a room evenly or steadily. The hour of DH says by how much. These winter hours do not count for DH.

Under each yearly picture a bar adds the parts up to the figure and marks the ceiling. **Voir l’année s’additionner · Watch the year add up** sweeps the year once: the picture, the bar and the figure grow together. The headline and the line above the bar give the dates covered so far and the total they make, and the picture stays in view with the year. When a part of the year is shown, the bar is still that of the whole year and says so. It jumps to the end when the device asks for reduced motion.

The junctions are strips on the house: where the walls meet the floors and the roof, in the corners, along a ridge over heated rooms, and round a garage, a sunspace or a joined house. A strip has the colour of the windows and is as wide as the window that would lose the same, ψ divided by the mean Uw. So the areas of strips and windows can be compared by eye. The widths follow from the values under [The junctions of a described house](#the-junctions-of-a-described-house), of which most are assumed. The edge of the slab is drawn on the plinth and that of the eaves on the edge of the roof, because the places themselves cannot be seen. Not drawn: what a garage or a joined house hides, the ridge of an L, the window sills, inner walls, and the wall between open rooms and an attic. A house that is not described by its outline has none, and « Jonctions » beside the picture always holds them all.

Windows with roller shutters show the first slats under the lintel, and windows without them do not. A wall or a roof takes a colour in the picture once somebody chose it or, in a described house, confirmed it. Until then it stays white like the rest of the model. Select a wall, window or roof to open its setting. A shell has no DH or Cep, and the page says so in place of the picture. An imported study has areas but no plan. The heat picture then shows one side of the building, [drawn from those areas](rsee.md#in-the-atelier), half in winter and half in summer. Point at a flow for the study’s total area and its loss per m². The surfaces of the file are drawn unfolded beside it.

## The calculation behind the picture

**Le calcul · Calculation** over the picture, or **Voir le calcul · See the calculation** under it. It takes the place of the picture, with the sum of the figure over it and the year under it. Every view has one account that adds up to the figure, with the names and colours of the picture, and a second one after it. Point at a row, or reach it with the keyboard, and its part of the sum lights up. A click, or Enter, leads to its part of the picture, which stays lit until a click elsewhere.

| | The account | After it |
| --- | --- | --- |
| **Bbio** | Each need in kWh, per square metre, times its weight | Where the ceiling comes from and what is left under it. For one hour, the heat received and given by each of the three temperatures: every column comes to zero |
| **DH** | The hours too hot times their mean excess, by month or by day, with a link to the worst hour | The ceiling, and what DH adds to Cep. For one hour, where the comfort limit comes from |
| **Cep** | Each purchase per square metre, times the factor of its energy. The summer allowance has a row of its own because nothing is bought for it | The ceilings of Cep and Cep,nr side by side. For one hour, what the heating was asked for, supplied and carried over |

A part of the year (a season, any days, one hour) is followed by the figure of the whole year. After a change the tables also give the points before and the difference. Rows to open hold the rest: the heat balance month by month and wall by wall, the equations with their operands, the windows, one hour solved again with more or less power, the tank, the heat pump and the full record. A row stays open from one hour, house or language to the next. Figures are rounded for display only; exports keep every decimal.

## The house that opens

The page opens with an invented house: two storeys, 105 m², near Tours, with large windows to the south under an overhang, small ones elsewhere, shutters, a heavy inside, light walls, ceiling fans and solar panels. [`example-house.ts`](../examples/studio/example-house.ts) holds its values. They are choices of the page for a careful new house, with no source that says how usual they are.

It is described like one's own house, with every answer given. **Changer son plan · Change its plan** opens its plan and its questions, and the settings beside the picture do the rest. Its figures are not called an estimate, because nothing in it is assumed. When an answer is left open again, they are.

A mark in its description says that it is the example. Files, links and a reload keep it. From a variant of it **En faire ma maison · Make it my house** makes a copy with the changes and without the mark, as a house of the visitor. **Reprendre l’exemple du début · Take the example from the start**, behind the arrow, brings it back as it opened.

Until version 0.8.0 the page opened with a plain box of 76 m² with a flat roof, or one of four other shapes. Files and links that hold one of these open it with the same figures. The page does not offer them otherwise.

## Try a change

One list beside the picture holds everything that can be changed. The example and your own house have the same list. Each row gives the value now, a bar, and how far the setting can take the figure on screen: **jusqu’à 61,5 · down to 61.5**. The black mark is the house on screen, green is lower and plum is higher. The dashed line is the ceiling.

- **The order is that of the gain still possible.** The settings that can lower the figure come first. Those already at their best, or nearly, follow with the worst they can do. The ones that move the figure by less than a hundredth of its ceiling come last. The first five that can help are in sight, and one line unfolds all the others. While you describe a house none is folded. Beside its word a setting gives the value of the calculation (U, Uw, Q4, inertia class).
- **One change to begin with** stands over the list, with its two values and a button that tries it on the house on screen. It is an ordinary change, kept or taken back like any other. Nothing has to be guessed first. Bbio, DH and Cep each have their own order.
- **Each length is a calculated year**: the house on screen with that setting alone changed. For Cep it is measured against the tighter of its two ceilings. A bar with a torn end is longer than its place: it would leave no room for the others.
- **Place, climate, type of house, useful area and permit date stand above the list.** They move the ceilings too, so their effect cannot be read as a gain. Any whole area from 40 to 200 m² can be typed. The windows keep their share of it; the four main rooms and the power of the equipment stay, and the page says so.
- **The order holds still while you are on the list.** Values fill in where they stand. When they give another order, **Reclasser pour cette maison · Sort again for this house** applies it. Leaving the list or changing the figure does so too.

The results for the opening house come with the page: `examples/build.js` calculates them with the code and weather of that same build. For any other house the page calculates what is missing by itself, first what is on screen: the choices of the open setting, then the list on the figure shown, then the same list for the house on trial, then the other figures. The year on screen always comes first. Until a value is known its bar is the previous one, faded.

**Two calculations of one method share this work.** They are not the [two calculations](#two-calculations) that a visitor chooses between: each follows that choice.

- **The library is the reference.** The house on screen comes from it alone: its three figures, pictures, hours, accounts and explanations, and the years that the browser keeps. So does the table that compares variants.
- **The [fast calculation](fast.md)** gives figures that stand alone: beside a choice, in the list, in the range of what is not decided, and the DH of about 2050 in the table. It takes about 0.05 s for the three figures of a house. A few houses go to a worker at a time, also while the year on screen is calculated.
- **What it refuses, the library calculates**, one worker for each year, as it does for everything where WebAssembly is not allowed. Then the page counts the years that are left. It refuses none of the choices of the page for the example house and the described one. [What it refuses](fast.md#what-it-refuses) can still come in a house that a visitor draws or opens.
- **A figure beside a choice ends as the one that the choice gives.** The library also calculates the choices of the open setting, those next to the one in use first, and the ones that the list names for the figure on screen. For Bbio and Cep the fast figure stands there until then. Its last digit can be another one, and is then corrected once. Where a setting does not touch a figure, as heating does not touch Bbio, the fast calculation gives exactly what it gave for the house, and the page shows the figure of the house at once.
- **A DH beside a choice waits for the library.** The two can differ by a few °C·h and rarely by more, because the windows follow the temperature of the hour before and a tiny difference can grow in spring ([how sure a DH is](fast.md)). A figure that moves by that looks like a mistake. So three dots stand there, also in the list, until the library has the DH, and it does not change after that. The bars and the order of the list do not wait.
- **A range stands still once it is there.** It rests on the fast figures and keeps them, also when the library has another DH for one of its ends. It always holds the figures of the house itself, which are on screen.
- **Two DH within 3 °C·h of each other count as the same** while one of them is of the fast calculation: the list draws no bar for such a choice, and no sentence says that an answer narrows the range or that a summer is cooler. The arrow of a change on trial waits for the library.
- **What is best and worst is decided by the fast figures alone**, so no order and no range starts again when the library has calculated a choice.

[`quick.ts`](../examples/studio/quick.ts) keeps the fast figures apart from those of the library, for as long as the page is open. [`results.ts`](../examples/studio/results.ts) shares the work between the workers: up to three years side by side on a computer, one on a phone or where memory or processors are few, and one worker more for the fast calculation. Its engine stands packed at the end of the page. [`fast.test.js`](../layout/fast.test.js) compares both for every choice of the houses of the opening.

A study or a declaration of your own has at most its climate to set, and the page says so. It also says that a house described here and saved can be changed in full, because that file holds the answers and not the declaration made from them.

### Describe your own house

**Votre maison · Your house**, next to the example, opens **Décrire votre maison · Describe your house**. Its plan and its questions take the place of the picture, with the settings beside them. **Voir les résultats · See the results** ends it, and **Modifier la description · Edit the description** behind the arrow beside the houses opens it again, as does the number of assumed values under a headline that concludes. On a computer the house stands under its plan, drawn from the answers alone, so a storey, a roof or a window is seen before its year is calculated. It serves someone who has decided the shape and not the insulation or the equipment, and someone who has finished.

- **A figure is there before the first answer.** Every question has an assumed value and says so. An answer replaces it, and the word goes. An emptied number is assumed again. The top of the description and the list count what is still assumed.
- **Three questions come first**: department, outside dimensions, storeys. Four folded parts hold the rest: orientation, shape and roof; windows and neighbours on each side; shutters and hot water; area, rooms and altitude. Insulation and the other equipment are the settings beside them, and are asked nowhere else: each row says whether its value is assumed, and a choice decides it.
- **The plan can be drawn.** See [below](#draw-the-plan).
- **What is not decided gives a range.** Each open setting is calculated at every choice, then the best of all together and the worst of all together. Both ends are calculated years. The hours of the hot water tank count in the same way ([below](#the-hot-water-of-a-described-house)).
- **Automatic shutters give a range, never one figure.** They close by a light and a temperature that somebody sets, the method has no usual value for them, and a visitor rarely knows them. The house is calculated at both ends of what products offer: 10 000 lux and 24 °C, or 80 000 lux and 26 °C. The tabs, the list of choices and the answer to a trial give the lowest and the highest. The headline says so when the setting decides whether a ceiling is exceeded. The pictures and the accounts can only show one year: they show shutters that close often, and say it.
- **How far it can be is said under the figures.** Against [real studies](any-shape.md#how-close-the-form-of-the-atelier-comes-to-a-real-study) of houses described this way, the Bbio was from 31 % too low to 18 % too high, the DH from 11 % too low to 123 % too high, and the Cep,nr from 19 % too low to 59 % too high. That covers [both calculations](#two-calculations) of the page. All of them meet their Bbio ceiling, and the page put 3 to 6 of them above it. The page reads these figures from `compared` in `own.ts`.
- **The headline concludes by the same numbers.** The study of the house could be anywhere in that gap. A ceiling is passed or met only when every calculated year of the house, and every study in reach of those years, is on the same side of it. Otherwise the headline says **trop proche du plafond pour conclure · too close to the ceiling to conclude**, or **trop tôt pour dire si la maison respecte ses plafonds · too early to say if the house stays under its ceilings** while the open settings alone put the house on both sides. **Préciser l’estimation · Improve the estimate** then opens the open setting that moves those ceilings most, and after it the next one. A question that is left without an answer comes back at the end. Beside its choices one line gives the range (under them on a computer, above them on a phone), and after the answer the range before it as well. It says so when the answer did not make it narrower. Its figure is the one on screen where the question moves that one, and otherwise the undecided figure that it moves most. **Je ne sais pas, question suivante · I don’t know, next question** keeps the assumed value, which still counts as assumed. Near a ceiling there is no such button, because more answers would not settle it. The tabs say the same of each figure. Cep is taken to be as far as Cep,nr, which is the one that was compared.
- **An answer is not a trial.** It changes the house and the one it is compared with. While the house is described, a setting is an answer too. Beside the pictures it makes [a variant](#variants-of-a-house).

| Question | What it can be | What the calculation does with it |
| --- | --- | --- |
| Department | The 96 of mainland France | Its zone, with the weather and the site of that zone's station |
| Altitude | Up to 400 m, 400 to 800 m, above 800 m | The three classes of the method |
| Shape | A rectangle or an L, sides of 5 to 20 m outside | Walls of 35 cm until the [plan](#draw-the-plan) says otherwise, areas and junctions from [`measureShape`](any-shape.md) |
| Storeys | One, a full upper floor, or rooms under the slopes | Rooms under the slopes: a rectangle, a front that faces a cardinal point, a knee wall of 1 m. Roof windows are placed on the plan |
| Roof | Flat, or pitched over an unheated attic | |
| Windows | An area for each side, or drawn on the plan | Spread evenly over the walls and floors of that side, and never more than they take |
| Setback, for each side with a joined house | 0 m at first, up to the length of that side less 1 m, and then **en retrait · set back** or **en avant · in front** | The wall past the other house is an outdoor wall, and the part of that house that stands out shades the windows beside it ([below](#a-joined-house-that-is-not-in-line)) |
| Beside each side | Nothing, a joined house, a house or trees at a distance | A party wall loses nothing, only its edges do. A house of 7 m or trees of 8 m, bare in winter, hide part of the sky |
| Shutters | None, by hand, motorised, automatic | A motor changes how often people close them. Automatic ones are calculated at both ends of their setting |
| Hot water | The heat pump of the heating, a heat pump water heater on outside or extracted air, an electric tank, gas | Tanks of 200 L. While the heating is only assumed, it follows the answer: gas is then a boiler for both |
| Colour of the walls, and of the roof over heated rooms | Light, medium, dark, black | Medium walls and a light roof |
| When the tank heats | At any time, at night from 0 to 5 h, in the afternoon from 11 to 17 h | The three programmes of the method (Annexe III, Eqs. 1810 to 1812). Not asked for the heat pump water heater, nor for an electric tank above 100 m²: a few hours a day may leave them cold, and the calculation then stops ([below](#the-hot-water-of-a-described-house)) |
| Not asked, and said in the form | | Glazing with Sw 0.54 and TLw 0.67, reduced by the wall around it ([below](#the-windows-of-a-described-house)), an entrance door of 1.94 m² with Ud 1.1, and a box of 30 cm with Uc 0.8 above each window that has a shutter. Usual junctions ([below](#the-junctions-of-a-described-house)). The door, the boxes and the window sills are averaged into the U of the walls |
| Rooms | Two to seven main rooms, one or two bathrooms, up to two separate WCs | The air flow, the assessed ventilation, the rooms around a stove |
| Living room, only with a stove or [one air unit](#one-unit-in-the-living-room) | From 10 m² to what the other rooms leave of the ground floor, 100 m² at most | The stove heats this room alone, and the others with the electric panels ([below](#the-living-room-around-a-stove)) |
| Bathrooms, rooms with their heaters alone, power the living room needs in the cold: only with one air unit | In m² and in W, within what the floors hold | The rooms around the unit, and whether it helps to heat them ([below](#one-unit-in-the-living-room)) |

#### The windows of a described house

A catalogue gives Sw and TLw of a window by itself. The example houses declare theirs as installed, so they need no correction. The form takes catalogue values, and [`own-glass.ts`](../examples/studio/own-glass.ts) reduces them for each size and orientation of window, as Annexe IV asks: Formulas 173 to 176 with Tables 28 to 30 and 39 for the sun, Formulas 210, 211 and 216 with Tables 43 to 45 and 52 for the light. The glazing is assumed 0.20 m behind the face of the wall, and in proportion in a wall of less than 35 cm. In winter a window of 1.3 × 1.2 m keeps 75 % of its Sw to the south and 65 % to the north, one of 3.2 × 2.1 m keeps 89 % and 81 %. Beside an inside corner the library puts the reveal in the hourly shade ([AMB-095](choices-envelope.md)). One limit: every size has the Sw and TLw of one catalogue window, because no source gives the share of the frame by size.

**Roof windows** are placed on the plan only. They take the values of one ordinary product, by the Th-Bat rules, from the [Document Technique d'Application 6/13-2118](https://cdn.chausson.fr/catalog-document/7e17994d-1d33-46c3-9304-eaec51322f20/dta-ggu-6-13-2118.pdf) of the VELUX GGU (Tables 5 to 8, glazing 76, standard installation, for 1.14 × 1.40 m).

| | Bare | With a roller shutter |
| --- | --- | --- |
| Uw upright and laid flat, W/(m²·K) | 1.3 and 1.8 | 1.1 and 1.4 |
| Sw1 and Sw2 in winter | 0.14 and 0.07 | 0.01 and 0.01 |
| Sw1 and Sw2 in summer | 0.14 and 0.08 | 0.01 and 0.03 |
| TLw | 0.43 | 0 |

The document is older than the product sold today. The [price list of July 2026](https://contenthub.velux.com/api/public/content/5fad4-b4b99-45468_downloadOriginal) gives this glazing Uw from 1.1 to 1.3 and Sw from 0.20 to 0.23, so the values still hold. The first size, 0.78 × 0.98 m, comes from its list. The values stay the same when the glazing of the other windows is changed.

The roof takes nothing from the sun of such a window, and its thickness takes light ([AMB-097](choices-envelope.md)). Three things are **assumptions of the form**: a roof as thick as the walls, 0.35 m; an opening of 40 % of the window, which Table 44 of Annexe III gives for one that tilts by 15°, because it has no pivoting window; and no thermal bridge around it, because no published value was found.

#### The floors of a described house

A new house has insulation under its slab, and thermal breaks where the floor between its levels meets the outer walls. An older one often has neither, and then loses much more. So the list asks both, of a described house only:

- **Isolation du sol · Ground floor insulation** is the thermal resistance R of what lies under the floor on the ground: none (0.1 m²·K/W, the concrete itself), low (2), usual (4.49, as in the example houses) or high (6.5), or any value from 0.1 to 8. Below 0.5 the junction with the walls is that of a floor without insulation. A floor over the garage is taken as well insulated as the slab. The three words other than usual stand for **values of our own**.
- **Bord du plancher d’étage · Edge of the upper floor** is with thermal breaks or without, or any ψ from 0.1 to 1. It is asked of a house of two levels, unless its construction is light: its floor is then of timber.

Both count as assumed until somebody answers. A file of before these settings opens with the values that every house had then, 4.49 and 0.26, and with two assumed values more.

#### The junctions of a described house

Heat escapes where walls, floors and roof meet. The form does not ask how these places are built. It takes a usual detail for each, and [`own-junctions.ts`](../examples/studio/own-junctions.ts) holds the values with their sources.

| Junction | ψ, W/(m·K) | Detail | Source |
| --- | ---: | --- | --- |
| Wall and ground slab | 0.16 | Insulation at the edge of a slab of 15 cm: 0.12 to 0.20 | Th-U 5/5, p. 11 |
| The same, with a slab that has no insulation | 0.31 | Walls insulated inside, nothing under the slab | 3CL-DPE 2021, §3.4.1 |
| Wall and floor between levels | 0.26 | Beams and blocks with thermal breaks: 0.22 to 0.30 | Avis Technique 3.1/16-886_V3, tables 1 and 2 |
| The same, without thermal breaks | 0.75 | A concrete floor that runs into the walls: 0.72 to 0.78 | Th-U 5/5, p. 47 |
| The same, light or very light construction | 0.16 | Light floor of 20 to 30 cm: 0.13 to 0.19 | Th-U 5/5, p. 48 |
| Wall and light ceiling or slope | 0.04 and 0.07 | Along the eaves and along a gable, averaged by length | Th-U 5/5, p. 58 |
| Outside corner | 0.02 | Any wall insulated inside | Th-U 5/5, p. 70 |
| Inside corner | 0.16 | By the insulation of the wall: 0.14 to 0.18 | Th-U 5/5, p. 70 |
| Window sill | 0.04 | 6 cm of insulation behind it; 2 to 10 cm give 0.13 to 0 | Th-U 5/5, p. 78 |
| Lintel and jambs | 0 | Window in line with the insulation | Th-U 5/5, p. 79 |
| Shared wall and front | 0.195 | Half of 0.39, masonry of 20 cm on masonry: 0.36 to 0.41 | Th-U 5/5, p. 72 |
| Shared wall and light ceiling under an attic | 0.11 | Half of 0.215, between a wall that stops under the ceiling (0.05) and one that rises into the attic (0.38) | Th-U 5/5, p. 67 |
| Shared wall and slope, or flat roof | 0.025 and 0.01 | Half of 0.05 and 0.02, the wall stops under it | Th-U 5/5, pp. 67 and 66 |
| Shared wall that goes on past the other house | 0.13 | The house of that wall: 55 % of 0.36 where its insulation stops, 20 % of 0.33 where it goes on for 40 cm, the middle | Th-U 5/5, p. 74 |
| Front that ends against the other house | 0.21 | The house of that front: 45 % and 80 % of the same | Th-U 5/5, p. 74 |
| Shared wall and ground slab | 0.16 | That of an outdoor wall, **no source used** for this place | |
| Ridge | 0.05 | **Our own teaching value**, no source found | |
| Edge of a flat roof | 0.18 | **Our own teaching value**, that of the example house | |
| Drawn house: wall and lower roof | 0.04 and 0.07, or 0.18 | As for the main roof, by the eaves and the ends of the lower slopes, or a flat roof | As above |
| Drawn house: foot of an upper wall on the ceiling below | 0.26 or 0.16 | Taken like the floor between the levels, no source found for this place | As above |
| Drawn house: top and foot of the wall between open rooms and the attic | 0.07 | **Our own choice**, taken like a gable | |
| Drawn house: edge of the garage on the wall | 0.05 | **Our own teaching value**, no source found | |
| Drawn house: edge of the sunspace on the wall | 0.05 | **Our own choice**, taken like the edge of the garage | |
| Drawn house: sunspace | U 2.0. Solar and light factors 0.50 and 0.60 for the sides, 0.45 and 0.55 for the roof, and 0.10 with outside blinds. 30 % of the sides opens, over a height of 1.50 m. Floor U 0.50, roof 8° | **Our own values** for double glazing in frames with a thermal break, no source found | |
| Drawn house: pergola | What its cover lets through of the sun and of the light, and the share that is holes: slats 0.40 and 0.40, a cloth 0.15 and 0.05, plants in leaf 0.10 and 0.10. The tables of the method end at 0.20, so slats count as that | **Our own values**, no source found | |
| Drawn house: edge of the floor over the garage | That of the wall and the ground slab | **Our own choice**, no source found for this place | |

The lengths of eaves and gables come from the floor under each roof as it is drawn: an upper floor of its own shape has its own gables.

**How they were chosen.** The details come from the [solution for single houses](https://www.ecologie.gouv.fr/sites/default/files/documents/dgaln_solution_technique_maison_individuelle-2.pdf) that the ministry approved in 2008 (pp. 6 and 7), without those it gives no points. Where the form does not know a dimension, the value is the middle of the published range. A legal limit is never taken as a usual value, nor are the defaults of Annexe IV §5.3, which the text calls unfavourable. No study of a real house was used to choose.

**A wall shared with a joined house** is taken as one wall of masonry, 20 cm thick, and each house counts half of its junctions, as Annexe IV §5.3 divides them (ψ1 = ψ2 = 0.5 ψ). The ministry's [examples of acoustic solutions](https://www.ecologie.gouv.fr/sites/default/files/documents/dgaln_exemples_de_solutions_acoustiques_janvier_2014.pdf) of 2014 show a single wall in solutions 12, 13 and 15 for terraced houses, and two leaves with 3 cm of soft material between them in solution 14. We found no source that says which is more common, and Th-U gives no coefficient for two leaves. For the slab on the ground it has no cross wall. Only the default of Annexe IV §5.3 exists there (0.24, so 0.12 for each house), and defaults are not used here. The floor between the levels loses nothing along the shared wall.

**What the sources are worth.** Th-U 5/5 is an older edition of the rules (*Règles Th-U, fascicule 5/5, Ponts thermiques*, 2001, for the regulation of 2000), read in an [unofficial copy](http://goldfinger.007.free.fr/RT2000/Th-U/Regles%20TH-U%205_5.pdf). Its values are defaults too, but one for each detail and thickness. The [Avis Technique](https://www.rector.fr/wp-inside/uploads/2022/12/atec-rupteurs-thermomax-thermosten-3-1-16-8868_v3.pdf) covers the products of one maker. The ministry's list says which details are accepted and not how common they are. A floor between levels without thermal breaks (0.72 to 0.78, Th-U 5/5, p. 47) would exceed the 0.6 that [article 22](https://aida.ineris.fr/reglementation/arrete-040821-relatif-exigences-performance-energetique-environnementale) allows on average.

#### The hot water of a described house

The form asks what heats the water. The machine is a usual one, and [`own-water.ts`](../examples/studio/own-water.ts) holds its values. The example houses keep their own.

| Machine | Published value | What the calculation uses |
| --- | --- | --- |
| Heat pump of the heating | Test: 95 minutes to heat, 36 W to stay warm, COP 3.0, water at 52.8 °C. Medians of some 520 test files | Pivot COP 3.31, 1,180 W, losses 2.80 W/K, all certified |
| Heat pump water heater | Test: 421 minutes, 26.3 W, COP 2.96, water at 53.3 °C. Medians of some 70 test files | Pivot COP 3.10, 341 W, losses 1.94 W/K, all certified |
| Heat pump water heater on extracted air | Pivot COP 4.49, 4.81 and 5.33 at 49, 100 and 223 m³/h, 120 to 140 W, losses 2.17 to 2.33 W/K. **One model** | The values at the air flow of the house, as justified: the method takes 90 % of the COP |
| Electric tank | 1.73 kWh a day at 65 °C in a room of 20 °C: the median of ten tanks, **few models** | Losses 1.60 W/K, certified |
| Pipes | 6 m for each 80 m² | Annexe III, Eq. 1729 ([AMB-068](choices-equipment.md)) |

**From a test to the calculation.** A test of NF EN 16147 gives the COP of a day of taps. The method wants the COP, the power and the losses at one point, and its sheet 9.22 (pp. 1269 to 1289) finds the three that give the test back. [`water-test.ts`](../examples/studio/water-test.ts) runs that test, and a check compares it with the same machine calculated from the components in `spec/`. The title of the sheet speaks of water heaters only. Its Table 304 also lists the air-to-water pump that heats rooms and water, so the page uses it for both. For the water heater the sheet has no exact solution at 421 minutes. The values are the solution for 420.

**The machine is a usual certified product, not the visitor's own.** The value keeps the status of the values it is the median of. For a machine without a certificate the method takes 80 % of the COP that the maker declares, and 2.7 at most (Eq. 1238), so its Cep is higher than here.

**Why they count as certified.** The method wants a certificate from an independent body that is accredited to NF EN ISO/CEI 17065, by Cofrac or by another signatory of the European multilateral agreement (Annexe III, pp. 756 and 1091). Sheet 9.22 (p. 1287) asks it for four results: the time to heat, the power to stay warm, the COP and the temperature of the water.

- **Pumps.** Bodies that give the Keymark must prove that accreditation ([CEN-CENELEC Internal Regulations, Part 4](https://www.dincertco.de/media/dincertco/dokumente_1/certification_schemes/geschaeftsordnung_cen_cenelec_teil_4_en.pdf), 9.4.2). The scheme tests to EN 16147 and corrects a declared time, power, temperature or efficiency that is further from the test than a tolerance ([Annex A](https://www.dincertco.de/media/dincertco/dokumente_1/certification_schemes/w%C3%A4rmepumpen_heat-pump_keymark_annex-a.pdf), A.4.3.1 to A.4.3.5). It checks the efficiency η and does not name the COP, from which η follows. The method takes such values without a reduction, for the COP (Eqs. 1238 and 2252) and for the losses (Eq. 1766).
- **Electric tanks.** All the tanks of the study carry NF Électricité Performance. Its licences print this loss ([an example](https://res.cloudinary.com/sonepar-fr/raw/upload/s--VeWpJnmB--/v1/documents/16/chauffeo-vm-certificat-nf-atlantic.pdf)), measured by NF EN 60379, the standard that Table 282 names. The body, LCIE, is [accredited](https://tools.cofrac.fr/annexes/sect5/5-0014.pdf) to 17065 for this mark, NF 089.

**This status was corrected after a first measurement had been seen.** The first version counted the pumps as declared and added 10 % to every loss. [What changed and what the first measurement gave](any-shape.md#how-close-the-form-of-the-atelier-comes-to-a-real-study) stands beside the results.

**When the tank heats is open until it is given.** The pictures show a tank that heats at any time. The range and the headline also count the house with its tank heated only at night, and only in the afternoon, at both ends of the other open settings. Bbio needs none of this, since it knows no hot water. The precision under the figures was measured with the hours given, and the page says so while they are not.

**A water heater on the air that leaves the house** is a second answer to where the heat pump water heater takes its heat. It is offered beside ventilation that extracts, and refused beside heat recovery, where the text does not say which air it gets ([AMB-172](choices-equipment.md#water-heater-on-extracted-air)). [`extract-water.ts`](../examples/studio/extract-water.ts) holds its values.

- **They come from one product**, the Aldes T.Flow Hygro+ for houses ([data sheet](https://assets.aldes.fr/assets/productRefDocs/fr/FR-France-Aldes-B200-FAN-T-Flow-Hygro-MP-11023198.pdf), p. 3). Its maker prints the COP, the power and the losses that the method asks for, at three air flows. We found no other maker that does, so this is no median, and the page says so.
- **The flow.** The values are taken between those tests ([AMB-176](choices-equipment.md#water-heater-on-extracted-air)), at 1.3 times the declared flow plus 18 m³/h of leaks for a fixed rate, which is what the library finds. For a system that follows humidity it is the least flow of the rules for these rooms, within a quarter of what the library finds. That moves the COP by some 2 %.
- **The status.** The sheet names the test standard and no certificate for these values, so they count as justified and not as certified. The other machines count as certified. With a certificate the COP would be 11 % higher.
- **The fan.** This machine draws the air itself and needs a stronger fan. Beside ventilation that follows humidity the sheet gives 17.8 to 26.8 W, taken here by the number of main rooms, where the page otherwise counts 7 W for 90 m³/h. For a fixed rate it gives nothing, and the fan stays that of the house.
- **No lowest temperature of the air behind it** is given. The tests were done with as little air as these houses have, so what the air can give is in their results.
- The example houses of the library keep [the machine of its guide](extract-water.md), whose values are illustrative.

The picture of the energy shows the heat from this air apart from that of the outside air, and “Le calcul” of Cep says how much it is.

**What is assumed because the sources do not say it.** The test files give no volume of the tank: 200 L is the form's own, and files with 200 in their name have nearly the same medians. They do not say either whether the electronics were counted in the test, so the standby share is the default of the method, 2 %. There is no backup element.

**What the sources are worth.** The tests are those of the Heat Pump Keymark, in the [copy of the hplib project](https://github.com/FZJ-IEK3-VSA/hplib) of April 2023. They count products and not sales. The electric tanks come from a [study by Enertech](https://www.enertech.fr/wp-content/uploads/2024/05/180720_Enertech_CdM_ChauffeEau_Joule.pdf) of 2018 (pp. 36 and 37). No study of a real house was used to choose.

The equipment of the example is fitted into the rooms. A humidity-controlled system is offered where the evaluation in the library has a [layout](ventilation.md) for these rooms, which is 50 of the 78 sets that the questions can give. The others are grey, with the reason. A split heats 100 m² a floor at most, and a stove 100 m² in all. In a larger house a pellet stove stays possible: whole bedrooms, from the last one, are left to their electric panels until the rest has 100 m², bathrooms not counted ([AMB-096](choices-equipment.md)). The page says how many. It refuses the stove where it would heat no more than the panels do. The library has no such part for a log stove, which is refused above 100 m². When an answer rules out the present equipment, the page takes other equipment and says why.

The page says that the result is an estimate and not certified, and that an older house is judged by the rules for new ones, which is not its DPE. The answers are kept as data in `examples/studio/own.ts`, apart from the form. They become a `HouseShape` of the library, which an import could write as well.

#### A joined house that is not in line

**De combien votre maison est-elle décalée de sa voisine ? · How far is your house set back from its neighbour?** stands under the joined house of each side. In the plan it stands with the wall that this house is against. Zero, the first value, is two houses in line.

The other house is assumed as deep as this one, 7 m wide and 7 m high. So the same length of wall is free, and the same heat is lost, whether this house stands back or in front. The shade is not the same: the other house stands out before the front windows or before those at the back. That is why a second answer follows once the first is not zero, and why the plan can draw what is true. A window in the roof gets none of this shade ([AMB-097](choices-envelope.md)). No window is assumed in the free part of the wall. Two houses that share less than 1 m of wall are refused with that reason.

#### Shade from what is nearby

The calculation takes a house or trees at a distance as a wall without end, parallel to the side they stand before, and counts its shade for that side only ([AMB-085](choices-envelope.md)). The model does the same, with the same distance and height, and [a test](../tests/atelier-model.test.js) compares both. The line of shade on a wall is therefore where the calculation has it. An ordinary block beside the house would show another one, also on sides where nothing is counted.

What gives the shade stands too far off for the picture. In three days and in one hour the horizon has a mark in its place: an arc for a house, dots for trees. Trees have leaves from mid-April to the end of October. The rest of the year their dots are open and they give no shade, as in the calculation. A joined house that is not in line is drawn by the lines it begins with, and casts the shadow of the whole. In the pictures of a year, a season or a month there is no horizon: a sentence under them says that this shade is in them.

Two differences remain. The calculation takes the height of the obstacle in steps of 10° around the house and from the middle of a window or wall, the drawing at every point. And the drawing also shows shade on the tiles, where the calculation counts it for the windows in the roof only, and not at all when it comes from a joined house.

#### The living room around a stove

**Quelle surface fait le séjour, cuisine ouverte comprise ? · How large is the living room, with an open kitchen?** is asked with a stove, because the method lets it heat the room where it stands by itself (Annexe III §8.2.4). Nobody can guess it from the area of the house, so what is assumed says so.

| Habitable area | Assumed living room |
| --- | ---: |
| Under 70 m² | 30 m² |
| 70 to 89 m² | 35 m² |
| 90 to 129 m² | 40 m² |
| 130 to 199 m² | 50 m² |
| 200 m² and more | 58 m² |

These are the medians of 1,178 projects in [Surface maison neuve 2026](https://simulateur-prix-construction-maison.fr/tendances/taille-maison-neuve-2026-surface-sejour-garage/), read on 24 December 2026. They are worth this much: a commercial site, plans of private projects and not built houses, not a random sample. The site does not say whether an open kitchen is counted. We found nothing better for houses: a [study by IDHEAL](https://idheal.fr/media/pages/etudes-actions/nos-logements-des-lieux-a-menager/92d5e4f260-1634809494/nos-logements-des-lieux-a-menager.pdf) of 2021 measured flats only.

The other rooms fill what is left of each floor in fixed proportions, values of our own: 11 m² for a bedroom, 6 m² for a bathroom, 2 m² for a WC. An answer is refused when it leaves them less than 7, 3 and 1 m², or when the stove would heat no more than the panels do.

#### Draw the plan

**Dessiner le plan · Draw the plan**, under the first questions, puts the plan in the place of the questions. The settings make way until it is finished, the three figures stay. It serves someone with a paper plan, or who knows where the windows are.

- **It starts from the answers.** Walls and windows stand where the calculation has them. What nobody said is grey, and becomes dark when it is typed, pulled or confirmed.
- **Every length is a field** beside its wall. Typed round the house in the order of the tab key, a length never changes one typed before. A wall, a corner, a window, a door and the north can be pulled, or moved with the arrow keys (0.10 m, with Shift 1 m).
- **Taper le tour · Type the round** goes round a paper plan: a length and a direction for each wall. The page works out the last two and asks whether the plan says the same.
- **It is the same description as the form.** A rectangle whose windows were not touched goes back to the questions. Of a plan that says more, the form shows the lengths and the windows in words, without fields that would write over them. **Revenir aux questions courtes · Back to the short questions** turns the windows into an area for each side again, and can be taken back.
- **The figures follow** by the calculation of the form, with its town, insulation, equipment and shutters.
- **What cannot be done says why**, in one line under the plan: a second missing corner, an L with rooms under the slopes, two windows in one place. A value that cannot be is refused at its field, with the reason and the nearest value that can: a window higher than the ceiling, a wall too short for its windows, a ceiling too low for them. The last valid house stays, so no figure is ever that of a house with a part left out. An error of the page itself is said there too, and changes nothing. Windows kept for a storey that was away are assumed again where they no longer fit, and the page says so.

| On the plan | What the calculation does with it |
| --- | --- |
| Outline | A rectangle or an L, wings of 2 m at least, walls of 40 m at most and no piece of wall under 0.10 m |
| Upper floor | Over the whole house, until one of its walls is pulled in or gets another length. Each wall then stands above the wall below or 0.40 m from it at least. Walls common to both floors move together. A wall can be pulled out over the garage: the rooms there have a floor over an unheated space, assumed as well insulated as the ground slab ([AMB-101](choices-envelope.md)) |
| Lower roof | Beside a smaller upper floor. Its ceiling area comes from the two outlines. Assumed: sloped where the main roof is and the windows above it leave room, else flat; no steeper than the main roof; insulated like it. The area of its slopes and the part of the upper walls that it hides follow from that |
| Insulation of one wall | Chosen on the plan for one wall of a floor, in the steps of the setting. The other walls keep that setting, and so does the wall towards the attic. The thickness, the colour and the junctions stay those of the house. The entrance door, the shutter boxes and the sills are shared out over all walls by area, as before. Left out: a part of a wall, and inner walls that interrupt the insulation |
| Rooms open up to the roof | Under a sloped roof with an unheated attic, on the floor below it: from one gable to a length that is typed there, at least 1.50 m. Those rooms have no ceiling, and the others keep theirs ([AMB-144](choices-envelope.md#ground-and-unheated-attic)). In a rectangle at least 1.50 m of attic remains, or none. In an L they stay in their wing, up to the inside corner. Assumed: slopes insulated like the ceiling, and a wall towards the attic insulated like the outer walls. A part in the middle and windows in these slopes are left out |
| Garage | One, unheated, outside against a wall of the ground floor. Its place and size start as a guess of 6.00 × 3.50 m. Assumed: walls of 2.50 m, not insulated, and a sloped roof beside a house of one storey with a sloped roof, else a flat one. Under rooms its walls reach their floor. A door between house and garage counts as wall. Its roof can also be one slope down from the house, with a height there: assumed is 0.30 m for each metre of depth. What it covers of an upper floor is counted as outdoors. Its own doors and windows are for the picture alone, because the method takes a garage as one unheated space. Until somebody gives them, the page draws one door for a car |
| Sunspace | One, glazed and unheated, outside against one wall of the ground floor. Its place and size start as a guess of 4.00 × 3.00 m, or another width where that would cut a window in two. The method gives it a temperature of its own for each hour ([AMB-104](choices-envelope.md)). Windows and doors can stand behind it. They get their sun through its glass, and do not count for cooling the house at night. Assumed until it is said: 2.50 m high at the house, and no outside blinds. Assumed always: double glazing, and sides of which 30 % opens. It can raise the need for heating and the discomfort in summer, so the page promises no gain |
| Pergola | One, with a flat cover that does not move, before one wall of the ground floor. Its place and size start as a guess of 4.00 × 3.00 m, or another width where that would leave a window half under it. Assumed until it is said: 2.50 m high, with slats. A solid roof counts as an overhang (AMB-103). For slats, a cloth and leaves the method has one value for the needs and one for the summer, and does not see the width of the cover or its distance from the window ([AMB-150 and AMB-151](choices-envelope.md)). It has no seasons for plants so near, so they count in leaf all year or not at all, and the visitor chooses. The form says each of these beside the choice. Only the windows of its own wall are in its shade |
| Soil against a wall | On the ground floor, up to a height that is typed for that wall: at most that of the upper floor, or of the ceiling without one. What stands above the ceiling is drawn and does not count. In the picture the ground runs on round a corner where the next wall has as much of it, and along the garage from the wall where they meet. It is there for a house built into a slope: the part in the ground loses its heat through the soil and gets no sun ([AMB-102](choices-envelope.md)). Assumed: 25 cm from the floor to the underside of the slab. Soil against the garage itself does not count |
| Windows and sliding doors | Where they stand, with their width, height and sill. The two kinds are the casements and the sliding windows of the form. Each is shaded by the wall like those of the form, for its own size and orientation. A window can get an overhang above it and a fin on each side, with how far it stands out and how far it is from the window. The page assumes none. The calculation takes them as endless, past the window, and the form says so (AMB-103). The picture draws them just past the window. On the side of an inside corner there is no fin: the other wing already shades the window there |
| Roof windows | In the two slopes over heated rooms, above a wall that is no gable. Their height runs along the slope. A new one is grey until it is changed or confirmed: its size and place are assumed |
| Entrance door | Its area is averaged into the U of the walls, with the assumed Ud. Its place has no effect. With none on the plan the assumed door is counted |
| Until one opening is changed | The openings are assumed again for each new outline |

The outer walls have one thickness, 35 cm until it is said, from 15 to 60 cm. These limits are ours. The outside measures stay and the rooms give way. It counts in the areas, the junctions, the heat lost through the ground, the slope over a roof window and the light and sun that the reveal takes from a window. It does not change the insulation, which has its own question.

What the plan does not tell is asked in one place, in grey until it is answered: the garage, the sunspace or a pergola when it is chosen, the lower roof on the upper floor. In the picture of the house a part drawn in grey is assumed too. The line under the title of the plan says so once, and on a phone the small house, far below it, says it again.

A drawn house is an estimate like one that the questions describe: the headline and the tabs conclude by the same margins, which were measured on houses described by the short questions. The plan says more, but how much closer that comes is not measured. While a year is calculated the plan stays as it is. After half a second the old figures go pale, with **Calcul en cours… · Calculating…** in the place of what was said of their ceiling.

Refused, with the reason: an upper floor over the open air, soil above the ceiling or a window below it, a garage with walls as high as the upper floor or against a neighbour, a window behind the garage or behind its roof, and a door or window of the garage against the house or higher than its wall. A sunspace is refused against a neighbour, soil, the garage or a second wall, and with a window only partly behind it. A house can have up to four pergolas, each with its own place, height and cover. A pergola is refused against a neighbour, over the garage, the sunspace or another pergola, with a window only partly under it or higher than it, and with a solid roof over a window that has an overhang. Also refused is a roof window in a flat roof, over an unheated attic or in a lower roof. In `examples/studio`, `plan-house.ts` holds the outline, `plan-openings.ts`, `plan-upper.ts`, `plan-open.ts`, `plan-garage.ts`, `plan-sunspace.ts`, `plan-pergola.ts` and `plan-soil.ts` what stands on it or against it, `plan-text.ts` the short text in which a plan is saved, `plan-own.ts` the way between questions and plan, and the other `plan-*.ts` what is on screen.

#### A plan from Sweet Home 3D

**Ouvrir un plan Sweet Home 3D · Open a Sweet Home 3D plan** stands beside **Dessiner le plan · Draw the plan**. The file can also be dropped on the page, or chosen where a [study is opened](#opening-and-saving). It serves someone who has drawn their house already, and would not draw it twice. The file is read in the browser and sent nowhere.

The house joins the list and opens on its plan. Beside the plan, **Lu dans votre fichier · Read from your file** says in short lines what was simplified or left out, with its size. Then it asks what only the visitor knows:

- which side of the drawing is the front, and where it looks. The plan turns so that the front is at the bottom. A direction in degrees is that of a compass, from the north
- whether a closed space without a room is in the house, and whether the upper floor is under the slopes of the roof. The answer reads the plan again. It is refused once the plan was changed by hand, because the change would be lost
- whether there is a garage within the walls, only when the file shows a garage door, or a closed space or a room without a name; and what the file does not say of a garage

**Tout ce qui a changé ou manque · All that changed or is missing** has the rest. What was read is dark on the plan and what is assumed is grey, as everywhere. These notes and questions stay beside the plan of the house until they are closed, also after a reload of the page. For that the browser keeps the walls, rooms, doors and windows that were read, never the file. A saved study or a link holds the house without them.

In the code, `importSweetHome3D` in `plan-import.ts` takes the bytes of an `.sh3d` file and returns a drawn plan, with lists of what was read, what was simplified, what could not be used and what is left to ask. It refuses with a reason in words. `plan-import-brief.ts` is what the page shows of it.

What we know of the format, and from where:

- The file is a zip. [Since version 5.3](https://sweethome3d.com/blog/2016/11/18/sweet_home_3d_5_3.html) (November 2016) its entry `Home.xml` describes the house. The older entry `Home` is a [serialised Java object](https://www.sweethome3d.com/support/forum/printpost_post,38322). It is never opened: a file with only that one is refused, with the advice to save it again.
- The [DTD](https://www.sweethome3d.com/SweetHome3D.dtd) lists the elements. It has no roof, no insulation and no front side, so these stay assumed.
- Units and axes are not in the DTD. They come from the [Javadoc](https://www.sweethome3d.com/javadoc/com/eteks/sweethome3d/model/LengthUnit.html) and the [published code](https://www.sweethome3d.com/jsdoc/files.html) of the program: centimetres, radians, y down the sheet, north clockwise from the top, a wall as its centre line, and a door or window as a box of which a part lies in the wall.

The choices that are ours:

- The outline is what the open air cannot reach, so that inner walls need no recognising. Wall ends that miss the next wall by 0.30 m or less are extended to it.
- A garden behind a wall is closed too, and counted as house it would give a figure that looks normal. Walls of 1.80 m or lower on the ground floor are left out. A closed space goes by the name of its room. One without a room is left out when windows of the house look onto it, and asked about. Any other space without a room is counted, and asked about. `facts.doubts` has these areas.
- The rectangle or L that differs least from the drawing is taken. The area before and after is said, and a difference of more than 10 % of the area is refused.
- Refused too are a third storey with rooms, an upper floor over the open air, and rooms that are not 2.30 to 3.20 m high. An attic or a basement with rooms is left out, and asked about.
- The plan takes the thickness that most of the outer walls have, by their length, and says so when they differ. One outside 15 to 60 cm is no wall of a house: 35 cm stays assumed, and the list says so. A new wall of the program is 7.5 cm. The insulation stays assumed at any thickness.
- The area of the drawn rooms is passed on in `facts.roomsM2`, but the page takes no more than the inside of the plan, and the list says so when that is less.
- With an upper floor under the slopes, only windows on the gables are taken, and only over a rectangle.
- A garage is one only if a room is named so. A compass that points up is as in a new file, so it counts as not answered.
- A door is taken for solid or glazed by its name, because the format has no field for it. This is asked, not said to be read.
- A window higher than the ceiling is cut there, and goes on upstairs when there is a floor.

It was tried on files that the program saved: the nine [demos in its source](https://sourceforge.net/p/sweethome3d/code/HEAD/tree/trunk/SweetHome3D/src/com/eteks/sweethome3d/io/resources/examples/) (CC-BY 3.0 or GPL, as the files say) and the eleven homes of its [gallery](https://www.sweethome3d.com/gallery/) (no licence stated for the files). None is kept here. Thirteen were read and seven refused with a reason. In the six demos with all their rooms on one floor, the area of the rooms was within 1 % of the total area that their authors wrote in the file.

### Try a change

Open a setting to see its choices with the physical value the calculation uses, such as `R ≈ 6.5 · U = 0.15`, and what each gives for the three figures. **Valeur exacte · Exact value** sets any value in its range. A choice counts at once. On a computer the reason opens right under the choice that was made, beside its figures, and the line over the picture says how much the figure moved. The picture keeps its place. Back in the list, the reason stands over the picture. On a phone the choices stand in one row under the picture, each with the figure on screen, and the answer comes right under them: another choice can be tried without losing sight of either. **Les trois chiffres · All three figures** spreads the row into the full list. The answer gives:

**R and U.** People buy insulation by its R, and the calculation takes the U of the whole wall or roof. For these two the Atelier shows both, and either can be set. R leaves out the air on both faces: `R = 1/U − 0.17` for a wall and `1/U − 0.14` for a roof, with the surface resistances of ISO 6946. It is the R of the whole wall, a little more than that of its insulation alone. The thickness in words takes 0.035 W/(m·K) for mineral wool and 0.022 for polyurethane foam under a floor. They are usual values, only there to give an idea: the calculation does not use them. A window keeps Uw, and a described house names the Sw that all its glazings share. The code is in [`insulation.ts`](../examples/studio/insulation.ts).

1. how much the figure moved. The figures before and after stand over it, and on a phone in the answer itself
2. the reason, in one or two sentences that begin with the change, and under it the quantities that moved, in the order in which one moves the next (`examples/studio/why.ts`)
3. behind **D’où vient l’écart · What the change is made of**, the cause with its amounts, written from the two calculated years, and the steps from one to the other: each part of the figure that moved. For DH these are the ten hottest days, their nights and the rest of the year
4. where it helps, a link to the view that shows the cause

Nothing asks whether to keep a change, on a computer or on a phone. The first one makes [a variant](#variants-of-a-house) of the house, which stays as it was, and the page says so under the choice. A second change joins the variant on screen, and **L’essayer à part · Try it on its own** gives it one of its own. In a house of the visitor **C’est déjà ainsi chez moi · My house already has this** makes the change a correction of the house instead. An open setting is measured from the house just before it, so that the cause is that of this change alone; back in the list, the figures and the picture compare with the house itself.

Another choice of the same setting takes the place of the first, and both are compared with the same house. A change of another setting keeps the one before. The answer follows the tab: the same change has another cause on another figure. When a figure does not move, the answer says why and where the effect is.

“Hardly changes” means at most 2 % of the starting figure.

**A cause is given only when the two years show it.** The page knows the following lessons, in `examples/studio/lessons.ts`. Each checks the two years before it speaks. In every other case the answer states what was measured on the way of the change: losses through the part that changed, sun, hours too hot, energy bought. A measure that points the other way than the figure is left out, or is set against the one that weighed more.

| Setting | Figure | What the answer teaches |
| --- | --- | --- |
| Large window | Bbio | Winter sun saves heating and adds cooling. Which one wins depends on the house: Bbio rises in the plain box of 76 m² and falls in a very heavy one. Where heating and cooling nearly cancel, neither is said to win |
| | Cep | Bbio counts a need for cooling that a house without air conditioning does not buy, so Bbio and Cep can go opposite ways |
| Walls, roof | Bbio | The part loses less, but the other losses stay, so the need falls by a smaller share |
| Glazing, airtightness | Bbio | Losses through windows or with the air |
| Rotation | Bbio | The same windows get another sun |
| Ventilation | Bbio | Bbio judges the fabric with conventional ventilation and does not move |
| | Cep | Heat recovered against the electricity of two fans, and which wins. Beside extraction that follows humidity it can save no heating at all |
| Construction weight | Bbio | How much heat the mass puts aside, and whether it saves mostly heating or mostly cooling |
| | DH | The mass absorbs the afternoon, and a long heatwave warms it too |
| Shutters | DH | Better in summer, not free in winter |
| Opening windows | DH | How the heat of the day leaves |
| Climate | DH | Another year, with today’s ceiling |
| Air conditioning | DH | DH is calculated with it off, and Cep pays for it |
| Heating | Cep | Without a heat pump every kWh is bought. With wood, Cep and Cep,nr part ways |
| Solar panels | Cep | The allocation is hourly: a midday surplus does not cancel an evening purchase |

### Variants of a house

A variant is the same house with something else about it: a stove, thicker walls, other windows. **Every change beside a picture is part of one.** So the house itself changes in one place only, **Corriger la maison · Correct the house**, and looking around or trying something can never change it.

- **The house and its variants stand in one row over the picture**, each with the figure on screen: **La maison · The house** first, or **L’exemple · The example**. The one that is chosen is what the picture shows and what the settings change. The row takes the line that says what the figure judges, so the first change moves nothing. On a computer those without room stand behind **3 autres · 3 others**. On a phone the row moves under the finger, and **Comparer · Compare** stays at its end.
- **The variant on screen stands over the settings**: its name, what it changes, and a ✕ that takes one change back. **À part · On its own** moves a change to a new variant. **⋯** renames, duplicates and removes. **Appliquer à la maison · Apply to the house** makes the house like the variant, and the other variants follow. The example cannot be changed: **En faire ma maison · Make it my house** makes a copy with the changes.
- **+** begins a variant from the house as it is. One that changes nothing and has no name goes when something else is looked at, also when a setting is put back to what the house has.
- **Corriger la maison · Correct the house** shows and changes the house, whatever variant was on screen. It says how many variants follow, and that variant comes back afterwards. What is chosen there, or as an answer to **Préciser l’estimation · Improve the estimate**, is a fact and no change to try. A permit date and weather files that are given for the house itself are facts too.
- **Plan et fenêtres · Plan and windows**, over the settings, is another plan as a variant.
- Without a name of its own a variant is called after what it changes, and after two or more changes in a word each: “Vitrage + Murs”.
- A study has no variants. It can be looked at under a warmer climate, with **Avant · Après** (**Before · After**) for the two.

A file, a link or a tab of an earlier version can hold changes that were in no variant. They become one when it opens, with the same figures.

A variant is kept as what it changes and nothing more (`examples/studio/variants.ts`). When the house changes so that a variant can no longer be calculated with it, the variant stays. In the place of its picture stands why, with the two ways on: correct the house, or remove the variant. If both draw another plan, the variant keeps its own.

**Comparer · Compare**, beside **L’image · Picture** and **Le calcul · Calculation**, puts the house and its variants side by side:

1. in words, which one does best on each figure and by how much, what it costs on another figure, and which one passes a ceiling that the house keeps
2. the three figures of each, with the difference from the house and the ceiling. While no wood is bought Cep and Cep,nr are one value, and the nearer of their ceilings counts. Otherwise both have a row
3. what each one changes
4. where the difference comes from: the needs, the hours too hot, the DH in the climate of about 2050, the energy by use, and what is bought in a year

A difference of at most 2 % is about the same, here as elsewhere on the page, and is not called a gain. The kWh are those of the conventional use, so nothing is said of a bill or a price. For an estimate no column is called above its ceiling in red: the differences are safer than each value. Automatic shutters give two years, as everywhere, and the differences are those of the year with the shutters that close often.

The settings beside the table change the coloured column, and its figures follow. **Les réunir · Put them together** makes one variant of two, because two gains do not always add up. Where both change the same thing the page says which one counts, and where the method does not know the two together it says why.

The page asks its workers for the results of every column first, then for the summers of 2050. A year without its hours gives everything in the table (`make-up.ts`). The table is made by `comparison.ts`, `comparison-rows.ts` and `comparison-view.ts`.

### The settings

- **Place and climate**: see [below](#weather-and-records). Each place shows its ceilings under its figures. A shell also takes a permit date, which gives it a Bbio ceiling.
- **Fabric**: insulation, glazing, airtightness, daily inertia class, and the colour of the walls and of the roof: light, medium, dark or black, which take in 40, 60, 80 or 100 % of the sun on them (Annexe IV, Table 66). Before a choice the walls are medium, a flat roof is light and tiles are medium. Over an unheated attic the roof has no colour in the method, so the page offers none and says why. It also says that a dark surface probably raises DH more here than in the official calculation ([#70](https://github.com/bartcortooms/libthbce2020/issues/70)).
- **Shape and windows**: the type of house, its useful area (76, 100 or 120 m² for the rectangle), its width, the large window, how far windows open, roller shutters and a rotation by quarter turns. Changing the width keeps the interior floor area. Another useful area brings its width and its windows along, in proportion, and says so before it is chosen. The opening ratios follow the window types of the method (Annexe III, Table 44): 20 % tilted, 40 % sliding, 80 % casement. **Volets roulants · Roller shutters** puts a manual exterior shutter on every window or on none, in every house. The U-value behind a closed one is set there, and new glazing moves it along.
- **Equipment**: heating, hot water, ventilation, air conditioning, ceiling fans and solar panels, each a setting of its own. Fans hang in the living room, in the bedrooms or in both: one in each bedroom and one for about 15 m² of living room, all of one assumed model (9,000 m³/h, 30 W, set by hand). The rooms are those of the described house, or have the usual sizes. The method counts fans over less than 60 % of the area by day and 40 % at night, so in some houses not every bedroom has one, and the page says so ([AMB-106](choices-comfort.md)). A fan changes no Bbio. In a home without air conditioning its electricity counts in Cep, and the page draws it with the ventilation and the pumps ([AMB-049](choices-comfort.md#ceiling-fans)). See [below](#equipment).

The house that a variant began from is the one to compare with. Differences appear beside the figures and in every picture. Open **Écarts et marges · Changes and headroom** to see changes in heating, cooling and lighting per square metre alongside total solar gains through windows and transmission losses. The band can show them hour by hour.

The [L-shaped example](drawing.md) uses drawn corners and positioned openings. The [heated gable and unheated attic](pitched.md) have two storeys. Changing the type of house brings its plan, its other windows and the insulation of its floor. Place, insulation, shutters and equipment stay, and the figures stand beside each type before one is chosen. A living-room window larger than 10 m² is reduced to that on the two-storey houses, and the page says so.

### Equipment

The parts come from the example houses of the library, so every value of a product is illustrative: `examples/studio/equip.ts` puts them together. The certified heat pump is the one of the opening house.

**Heating, hot water and shutters are chosen in two steps.** First the kind: a heat pump, a gas boiler, a wood stove or electric heaters. Then, in the box of the kind in use, what is asked about it: where a heat pump takes its heat and what it heats through, the fuel of a stove, the thermostat of heaters, whether the tank is in the garage, how the shutters are worked. A question with one possible answer is not asked.

- A kind takes the version closest to the present one that can be calculated, so its figures are there at once. Under its name it says which version they are of.
- Each answer has its three figures as well, or the reason why it cannot be calculated.
- In a described house an answer that nobody gave is assumed, and says so. "A heat pump, I do not know which" is a valid description: the range then runs over the heat pumps only. The file keeps which questions were answered.

[`kinds.ts`](../examples/studio/kinds.ts) holds the kinds and their questions. For the calculation and in a file every version stays one value.

| Heating | Hot water | Ventilation, air conditioning |
| --- | --- | --- |
| Air-to-water heat pump, radiators | The same machine, a heat pump water heater or an electric tank | Any |
| The same pump, heated floor | The same machine, or a heat pump water heater | With the water heater, only ventilation at a fixed rate and no air conditioning |
| Heat pump on the ground, radiators or heated floor | The same machine | Any |
| The same, with the floor cooled by the ground in summer | The same machine | Any ventilation, no air conditioning and no ceiling fans |
| Air-to-air heat pump (split) | A heat pump water heater or an electric tank | Any |
| Air-to-air heat pump in the living room, electric heaters elsewhere | A heat pump water heater or an electric tank | Any |
| Gas boiler | The boiler, a heat pump water heater or an electric tank | Any |
| Pellet stove | A heat pump water heater or an electric tank | Any ventilation, no air conditioning |
| Log stove | An electric tank | Any ventilation, no air conditioning |
| Electric heaters, with a certified thermostat or without | A heat pump water heater, an electric tank, a solar water heater or a gas water heater | Any |

Solar panels go with all of them. One stove or one split heats 100 m² at most in the method, so a one-storey house of 120 m² is heated by neither. With electric heaters in the other rooms the split can be calculated there too. A split that only cools has no such limit. These are the limits of what the library calculates, not of what can be built. A choice outside them stays in the list, grey, with its reason. When a heating cannot keep the present hot water, its line says which one follows before it is chosen. The tests compile every combination in every house and compare the answer with these rules.

**Files and links of earlier versions** named one of sixteen packages. They open with the settings that make the same declaration, so the change to separate settings did not move their figures. Five of those packages used a heat pump with the default values of the method, or water that follows the outdoor temperature. These products are no longer offered. A house that has one keeps it, and it stands in the list as the choice in use.

On two storeys four kinds of heating are declared again, which the page says before the choice:

- the air-to-air heat pump has one indoor unit per floor, and so has the air conditioner
- the split of the living room is downstairs
- the stoves stand downstairs, with two bedrooms and the bathroom upstairs
- a heating floor is the ground slab alone, because the library has no heating floor upstairs. A floor cooled by the ground is that slab too

A slab with heating pipes takes another surface resistance in the method. Its rounded U-value can move by 0.01, and Bbio with it: 80.6 to 81.5 points in the L-shaped house, nothing in the rectangle.

**Enveloppe seule · Shell only** uses `exampleShell()`: Th-B applies conventional controls without a ventilation product, a heating system or a permit date. See [a Bbio filing](shell.md#add-a-bbio-ceiling).

**The solar water heater** is the [example of the library](solar-water.md): 4 m² of collectors facing south at 40°, a 300 L tank and an electric element of 1.8 kW. Its values are teaching values, which the page says under the choice, and nothing shades the collectors. The library calculates it with electric heaters only. In the picture of the energy its heat comes from the sun and not from the air, and the electricity of its pump has a band of its own. **Le calcul · The calculation** shows where the heat of the tank comes from and where it goes.

**In the garage.** A house with a garage on its plan can have its electric tank or its heat pump water heater there ([AMB-116 to AMB-119](choices-equipment.md)). Where the tank is, is asked only in such a house. The tank has the coefficient b of the garage around it, and the rooms get none of its heat. The method has no default for the pipe in the garage: the page assumes 3 m, a value of our own, and shows it. In the box of the choice of the heat pump the page says that the cold air it blows into the garage is left out. “Le calcul” adds the fan of a duct, which is not counted either. A tank in the garage heats at any time: in the coldest places a night was too short for it.

#### A heat pump on the ground

**Pompe à chaleur, source : sol · Heat pump, heat source: the ground** is a heat pump with the ground as its source of heat. It heats the radiators or the floor, and the page then asks whether the ground also cools that floor in summer. The [machine, the probe and the ground](ground-heat-pump.md) are those of the examples of the library: a COP of 4.5, one probe of 100 m and ground of 10 to 12 °C. The page says that they are assumed, and that the difference with a heat pump on the air depends on them. A described house has the same tank losses with both, so its DH does not move with the source of the heat.

In the picture of the energy the heat is **pris au sol · taken from the ground**, in a colour of its own. “Le calcul” gives the electricity of the pump of the ground, which is already in heating and hot water, and the coldest water. It also says that a buffer tank is not calculated.

**A probe or a horizontal collector?** The page does not ask, because the method does not tell them apart: it takes two temperatures of the ground, a length and a resistance, and has no default for them. In the example of the library, ground of 5 to 17 °C in place of 10 to 12 °C raises Cep from 78.4 to 80.1. It matters far more for a floor that the ground cools: DH goes from 200 to 1,196 °C·h. Values for a collector would be invented too. So “Le calcul” shows these figures as those of the library's example, and a test calculates them again.

**The floor cooled in summer** ([AMB-138 to AMB-140](choices-equipment.md#a-heat-pump-on-the-ground)) is no air conditioning for the method, and the page never calls it that. The box of the choice says that the effect depends on the ground and the probe, which are assumed, and that condensation is not calculated. When a comparison shows a Cep that falls by the summer allowance, it says that too: this is no electricity saved. If the house also buys less than before, because its heating changed, it says that the allowance is a part of the fall. The picture of DH says how much heat left through the floor. The pipes, the exchanger and the pump of the example are for 76 m², and follow the area of the slab.

#### A fan of its own in a bathroom

In a renovated house a duct cannot always reach every bathroom, and one of them then has [its own fan](ventilation.md#two-or-more-extraction-systems). The page does not ask for it. We tried the question with the values of the library's guide and the same normal flow for the house: Cep moved by 0.03 at most and DH by 0.1 °C·h, so no figure on the page changed. A question without an effect takes attention and gives nothing back.

A declaration with several fans opens like any other. “Le calcul” of Cep has a table for every house that takes air out: the air of each fan and its electricity. It names the rooms of each fan where the declaration says them.

#### Air that is only blown in

[Supply ventilation](ventilation.md#air-that-is-only-blown-in) is no choice on the page. The method gives no flow for it: the caller takes that from the study of the installer. A choice would need a flow of our own, and the difference with extraction would then come from that number and not from the system. The preheater that many of these machines have cannot be calculated either. A declaration with such a system opens like any other. “Le calcul” of Cep says that the air is blown in and leaves through outlets in the outside walls and through leaks, and gives the air and the electricity. No picture of the page draws air inlets, so none has to change.

#### One unit in the living room

**Pompe à chaleur air/air dans le séjour · Air-to-air heat pump in the living room** is one 4.5 kW unit with the default values of the method, and electric heaters in the other rooms ([AMB-110 to AMB-115](choices-equipment.md)). It goes with every house, also above 100 m². The calculation needs four values that depend on the house. The page works them out in `examples/studio/air-living.ts`, marks them as assumed, and lets a visitor correct them in a described house, under **Surface, pièces et altitude · Area, rooms and altitude**:

| Value | Assumed |
| --- | --- |
| Living room | The same as [around a stove](#the-living-room-around-a-stove) |
| Bathrooms | 6 m² each |
| Rooms with their heaters alone | None up to 100 m². Beyond that, whole rooms from the last one, until the living room and the others the unit helps have 100 m² at most |
| Power the living room needs in the cold | Its share, by area, of what the house loses between 19 °C and the exterior base temperature of the method |

The heat loss counts walls, windows, roof, floor and junctions as they are declared, the air of the ventilation, and a third of the leaks measured at 4 Pa. That third is a rough value of our own. For the example of the library this gives 1,320 W, where the library has 1,300 W. The page does not know which walls the living room has, so a living room with many windows needs more than its share.

When the unit gives less than 1.3 times that need, the method counts it for the living room only. The electricity for heating then jumps. The page gives both powers in the box of the choice, with what follows for the other rooms. The factor and the need at which the result jumps stand in “Le calcul”, with the account of the heating. In the example house that happens in the cold zones H1a, H1b and H1c.

## Opening and saving

**Ouvrir une étude RE2020 · Open an RE2020 study**, behind the arrow beside the houses, takes a file. It can also be dropped anywhere on the page. It is recognised by its content:

- a house plan drawn in Sweet Home 3D (.sh3d), which becomes [your described house](#a-plan-from-sweet-home-3d)
- an RE2020 study exported by a tool ([RSEE import](rsee.md#in-the-atelier)). It can hold houses, flats or, for Bbio only, offices. When it describes several buildings the page asks which one to open.
- a house saved here, of this version or an earlier one, or the results of a year. A house saved before shutters were a setting keeps what it had: shutters with the certified heat pump or the former package of panels with shutters, none otherwise
- a `House`, `Drawing`, `Shell` or `ShellDrawing` declaration as JSON. Its text can also be pasted.
- Th-BC and Th-D weather years (.csv, or the .xlsx workbook of the ministry as it is)

A file that cannot be opened is named, with the reason and what to do. Nothing on screen changes.

**Voir une étude d’exemple · See an example study** opens an invented house, written as an RSEE by the page itself with the results of the Atelier. [What the page shows of a study](rsee.md#in-the-atelier): its three figures and ceilings, our calculation of the same house beside them, and what the house is made of. Of a block of flats in two zones it shows a DH for each, with a switch over the picture. A study of your own first shows what was read of it, and asks for the settings that its file does not hold.

**The list of houses.** Over the headline stands the house that the page is about, with a small drawing of itself. It opens the list: the example first, apart, then **Vos maisons · Your houses**, the last one opened on top. Under them are the ways to one more: describe it, or open a file. Until the visitor has a house, an empty plot beside the example leads there directly.

Every house keeps its own variants and weather, and opening one never takes the place of another. Its drawing is made from its own walls, roof and windows, so it changes with the house. A study has no shape and gets a plain outline. Every house of the visitor has a pencil, **Renommer · Rename**, and a cross at the end of its row. With a mouse they show on the row that is pointed at and on the house on screen. Under that house stands **Corriger la maison · Correct the house**. Without a name described houses are “Votre maison”, “Votre maison 2” and so on, and a file has its own name. A name that the visitor gave is also in the name of a saved file. ✕ takes a house off the list. **Annuler · Undo** puts it back, and it waits for 30 days under **Retirées récemment · Recently removed** at the end of the list. The example cannot be removed. Once it is changed, **Reprendre du début · Start it again** gives it back as it opens.

A link or a file that holds a changed example is a house of its own. The same file, left as it was, is not opened twice. No house leaves the list by itself. The settings are only those of the house on screen. Houses are not compared with each other: a comparison is of one house with [its variants](#variants-of-a-house).

**One way back.** The arrow at the top, or Ctrl+Z, takes back the last thing that was done to the houses, whatever it was: a setting, an answer, a variant, a name, a removal. It says what it will take back. Each click goes one step further, and the note in the corner or Ctrl+Shift+Z goes forward again. What is only looked at is no step: another house, figure or moment, or a file that is opened. The steps stay with the open page, so a reload ends them. While the plan is drawn, its own two arrows serve.

**A new house** is there from its first answer, or from **Voir les résultats · See the results**. Until then **Abandonner · Give up**, the back button or another house leaves nothing behind.

**Enregistrer · Save** keeps the house on screen or sends it:

- **A link**, for the built-in houses and a described one, with the bundled weather. A link made from a copy on disk opens the online version.
- **A file**, for every house. Link and file hold the settings, the starting house, its variants, the picture and the language, never results. The year is recalculated when opened, with the version of the page at that time. So the figures of a saved house can change. In 0.14.0 they do for houses with two storeys whose windows span more than 4 m, mostly in DH ([AMB-238](choices-envelope.md)). The page does not say so by itself. A declaration in JSON keeps the opening height that it gives. Weather files are not in it: the page asks for them again.
- **Data and technical formats**: the results of the year with the comparison, unrounded, the declaration as text to read, edit, copy or save, and the envelope in the [format of RE2020 tools](rsee.md#write-a-house-as-an-rsee), without equipment or results. A house with windows beside an inside corner cannot be written in that format, and the page says so.

The record of one hour is saved where it is read, in the calculation of that hour.

**After a reload**, and on a next visit, the list is there again. The browser keeps it on the device, for every tab, and sends nothing. So somebody else with the same browser sees it too: ✕ removes a house, and **Les effacer maintenant · Erase them now** also erases those that were removed. What one tab changes or removes is followed by the others. Of the house that a tab has on screen, both changes are kept where they go together: a variant that only one tab added, changed or removed is as that tab has it, and what both changed stays as it is here. Which variant a tab has on screen is its own. A note says what came from the other tab, and leads back to the version before it. A new tab opens the example, or the house of its link. A reload also finds the variants of the example and what was on screen, which belong to that tab.

Weather files and the original XML are not kept: the comparison and the report of a study are, but choosing another of its buildings needs the file again. A tab that was open on an earlier version of the page keeps its houses, also those that had been replaced.

When there is no room for the list, the removed houses go first. If that is not enough, the tab keeps its houses until it is closed. A note then says that closing the tab would lose the house, or that a reload would when the browser refuses this too, and leads to the file. The house says **non gardée · not kept** under its name, and **Enregistrer · Save** begins with the file. This lasts until the house is in a file, and the browser asks before the page is left.

## Weather and records

**Place.** Choose one of the eight climate zones under **Lieu · Place**. The house is then declared at that zone's reference weather station (Trappes, Nancy, Mâcon, Rennes, Tours, Agen, Carpentras, Marignane) and runs on its year. Ceilings follow the zone.

**Today's weather** is an open typical year per station, built by ISO 15927-4 from Météo-France hourly records 2000–2018. The summer-comfort year is the same year with the 2003 heatwave recorded at that station. The conventional RE2020 files may not be redistributed, so they are not bundled; a Bbio computed with the open years differs from one computed with them by about 4 % on average.

**Future climates.** **Climat · Climate** offers France at +2 °C (around 2030), +2.7 °C (around 2050) and +4 °C (around 2100), the levels of the French reference warming trajectory for adaptation (TRACC), close to the IPCC intermediate scenario SSP2-4.5. The hourly years are the prospective files published by ADEME, Météo-France, CSTB and DHUP. Read them with three cautions:

- They come from a single climate model, and steps between levels are uneven: +2.7 °C can give a lower DH than +2 °C. The list of climates says so when the figures of the house show it. Some heatwave years contain temperatures that are hard to believe (54.8 °C at Rennes at +4 °C). Hours above 50 °C or 25 g/kg are computed at those limits, which are the method's; **Origine et limites · Origin and limits** says how many.
- Today's year and the future years come from different sources and methods, so part of the step from "today" to +2 °C is a difference of method.
- The ceilings shown stay today's. A future climate shows how sensitive a house is. It is never a compliance result.

Sources, licences and how each file was converted are in [examples/weather](../examples/weather/README.md).

**Your own files.** Open them, or choose **Vos années météo… · Your weather years…** under **Climat · Climate**: the raw Th-BC file, and for an equipped house the Th-D file as well. The ministry's workbook (.xlsx) opens as it is: the two sheets of the house's zone are found by their names, such as `H2b_Th-BC`, and a zone it does not hold is refused. The sheet also gives an example .csv to download, the page's own open year of that place. Each is checked before it is used, and a fault is given with its row or column. Semicolons and decimal commas, as a French spreadsheet writes them, are read too. To compare two sites, change the site in the declaration and choose the files of the second one. A site label alone does not bring its weather. Files stay on the device. Check their provenance yourself: a filename does not establish a climate zone. See the [weather guide](climate.md).

The method counts zero-based UTC rows of the weather year, starting at midnight on 1 January. The page shows legal time, which schedules and the summer comfort limit use: UTC+1 in winter and UTC+2 in summer. One hour also gives its UTC hour and row number.

## Drawing the model

Everything made of words and controls is kept up to date with [Preact](https://preactjs.com) (MIT licence), also built into the page: the left column, « Le calcul », the sheets, the form of the visitor's house and the panel beside its plan. These parts are written with the `h` of `live.ts`: on every change they are described again, and only what differs is touched. So a field keeps what is being typed, a slider stays in the hand and a list stays open while results come in. A part with a memory of its own, such as a field (`field.ts`), is a component.

The pictures, and the words that are fitted around them on the first screen, are drawn by our own code with the `h` and `s` of `dom.ts`. No part writes into another: while the year adds up, `so-far.ts` tells the left column how far it has come, and the column draws it.

The model is drawn with [three.js](https://threejs.org) (MIT licence), which is built into the page. It places the camera, casts the shadows and finds the part under the pointer. In `examples/studio`, `model-parts.ts` makes the pieces of a house, `model-seams.ts` adds the junctions, `model-view.ts` lights and draws them, `standing.ts` puts a model on the page and `heliodon.ts` lets the sun go round it. `daylight.ts` says where the sun is. A lit face has exactly the colour of the legend, and a shaded one is that colour times one constant.

## Fonts

The page embeds Figtree for what is read, Bricolage Grotesque for titles and large figures, and Source Serif 4 for formulas, all under the SIL Open Font License 1.1. The licence texts are in `examples/studio/fonts`.
