# Changes, variants and settings

Part of [Residential studio](../studio.md).

## Try a change

One list beside the picture holds everything that can be changed. The example and your own house have the same list. Each row gives the value now, a bar, and how far the setting can take the figure on screen: **jusqu’à 61,5 · down to 61.5**. The black mark is the house on screen, green is lower and plum is higher. The dashed line is the ceiling.

- **The order is that of the gain still possible.** The settings that can lower the figure come first. Those already at their best, or nearly, follow with the worst they can do. The ones that move the figure by less than a hundredth of its ceiling come last. The first five that can help are in sight, and one line unfolds all the others. While you describe a house none is folded. Beside its word a setting gives the value of the calculation (U, Uw, Q4, inertia class).
- **One change to begin with** stands over the list, with its two values and a button that tries it on the house on screen. It is an ordinary change, kept or taken back like any other. Nothing has to be guessed first. Bbio, DH and Cep each have their own order.
- **Each length is a calculated year**: the house on screen with that setting alone changed. For Cep it is measured against the tighter of its two ceilings. A bar with a torn end is longer than its place: it would leave no room for the others.
- **Place, climate, type of house, useful area and permit date stand above the list.** They move the ceilings too, so their effect cannot be read as a gain. Any whole area from 40 to 200 m² can be typed. The windows keep their share of it; the four main rooms and the power of the equipment stay, and the page says so.
- **The order holds still while you are on the list.** Values fill in where they stand. When they give another order, **Reclasser pour cette maison · Sort again for this house** applies it. Leaving the list or changing the figure does so too.

The results for the opening house come with the page: `examples/build.js` calculates them with the code and weather of that same build. For any other house the page calculates what is missing by itself, first what is on screen: the choices of the open setting, then the list on the figure shown, then the same list for the house on trial, then the other figures. The year on screen always comes first. Until a value is known its bar is the previous one, faded.

**Two calculations of one method share this work.** They are not the [two calculations](page.md#two-calculations) that a visitor chooses between: each follows that choice.

- **The library is the reference.** The house on screen comes from it alone: its three figures, pictures, hours, accounts and explanations, and the years that the browser keeps. So does the table that compares variants.
- **The [fast calculation](../fast.md)** gives figures that stand alone: beside a choice, in the list, in the range of what is not decided, and the DH of about 2050 in the table. It takes about 0.05 s for the three figures of a house. It also gives those of offices or a school in one thermal group, beside a choice of climate. The library calculates a building in parts, and the Bbio where homes and other uses share one. A few houses go to a worker at a time, also while the year on screen is calculated.
- **What it refuses, the library calculates**, one worker for each year, as it does for everything where WebAssembly is not allowed. Then the page counts the years that are left. It refuses none of the choices of the page for the example house and the described one. [What it refuses](../fast.md#what-it-refuses) can still come in a house that a visitor draws or opens.
- **A figure beside a choice ends as the one that the choice gives.** The library also calculates the choices of the open setting, those next to the one in use first, and the ones that the list names for the figure on screen. For Bbio and Cep the fast figure stands there until then. Its last digit can be another one, and is then corrected once. Where a setting does not touch a figure, as heating does not touch Bbio, the fast calculation gives exactly what it gave for the house, and the page shows the figure of the house at once.
- **A DH beside a choice waits for the library.** The two can differ by a few °C·h and rarely by more, because the windows follow the temperature of the hour before and a tiny difference can grow in spring ([how sure a DH is](../fast.md)). A figure that moves by that looks like a mistake. So three dots stand there, also in the list, until the library has the DH, and it does not change after that. The bars and the order of the list do not wait.
- **Under a slider, and under what is pulled on a [plan](plan.md#draw-the-plan), the figures move along.** While one of the exact values is in the hand, Bbio, DH and Cep beside the settings follow it, with their place against the ceiling ([`hand.ts`](../../examples/studio/hand.ts)). Each is the figure of the library for the house on screen plus the step that the fast calculation finds, so nothing jumps when the hand takes the slider. When it is let go the library calculates the year as after any change, and its figure takes the place of the other: mostly the same one, or another last digit. The arrow keys do the same.
  - The newest value counts, and one order is under way at a time. A slow device follows less often. Where a figure takes more than 0.3 s it comes when the hand rests.
  - A DH stays that of the house until it differs by more than 3 °C·h.
  - The words beside a figure say on which side of the ceiling it is only from 0.5 points of Bbio, 8 °C·h or 0.1 kWh/m² away from it: more than [the two calculations were seen to differ](../fast.md#what-the-atelier-uses-it-for). Nearer they say « Trop proche du plafond ». The headline, the causes and the picture wait for the library. The headline is pale while it says something else than the words beside a figure, and so is the headroom under it.
  - Where the fast calculation refuses the house, the figures wait until the slider is let go.
- **A range stands still once it is there.** It rests on the fast figures and keeps them, also when the library has another DH for one of its ends. It always holds the figures of the house itself, which are on screen.
- **Two DH within 3 °C·h of each other count as the same** while one of them is of the fast calculation: the list draws no bar for such a choice, and no sentence says that an answer narrows the range or that a summer is cooler. The arrow of a change on trial waits for the library.
- **What is best and worst is decided by the fast figures alone**, so no order and no range starts again when the library has calculated a choice.

[`quick.ts`](../../examples/studio/quick.ts) keeps the fast figures apart from those of the library, for as long as the page is open. [`results.ts`](../../examples/studio/results.ts) shares the work between the workers: up to three years side by side on a computer, one on a phone or where memory or processors are few, and one worker more for the fast calculation. Its engine stands packed at the end of the page. [`fast.test.js`](../../layout/fast.test.js) compares both for every choice of the houses of the opening.

A study or a declaration of your own has at most its climate to set, and the page says so. It also says that a house described here and saved can be changed in full, because that file holds the answers and not the declaration made from them.

### Try a change

Open a setting to see its choices with the physical value the calculation uses, such as `R ≈ 6.5 · U = 0.15`, and what each gives for the three figures. **Valeur exacte · Exact value** sets any value in its range, and the three figures move with its slider. A choice counts at once. On a computer the reason opens right under the choice that was made, beside its figures, and the line over the picture says how much the figure moved. The picture keeps its place. Back in the list, the reason stands over the picture. On a phone the choices stand in one row under the picture, each with the figure on screen, and the answer comes right under them: another choice can be tried without losing sight of either. **Les trois chiffres · All three figures** spreads the row into the full list. The answer gives:

**R and U.** People buy insulation by its R, and the calculation takes the U of the whole wall or roof. For these two the Atelier shows both, and either can be set. R leaves out the air on both faces: `R = 1/U − 0.17` for a wall and `1/U − 0.14` for a roof, with the surface resistances of ISO 6946. It is the R of the whole wall, a little more than that of its insulation alone. The thickness in words takes 0.035 W/(m·K) for mineral wool and 0.022 for polyurethane foam under a floor. They are usual values, only there to give an idea: the calculation does not use them. A window keeps Uw, and a described house names the Sw that all its glazings share. The code is in [`insulation.ts`](../../examples/studio/insulation.ts).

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

### The effect of each change

**Les changements · Changes**, beside **L’image · Picture** and **Le calcul · Calculation**, puts a table in the place of the picture: a row for each change, with what it does to Bbio, DH and Cep, each by itself. On a phone the link under the picture leads there. The list beside the picture ranks the settings on one figure, and this table shows what a change that is good for one figure does to the other two.

- **What a row is.** Insulation, glazing, airtightness, thermal breaks and weight take the next step of their list, where glazing leaves out the older double one, which nobody buys now. For every other setting it is the choice that helps a figure most, so a setting can have more than one row. A change is in the table when it lowers at least one of the three figures by a hundredth of its ceiling. A choice is left out when it raises a figure by more than three times what it takes off another, both as a share of their ceilings: an electric tank can take a little off the DH and use far more energy. A ticked change stays. Each kind of [glazing](own-house.md) that a window has gets a row of its own, as **Vitrage B (3 fenêtres) · Glazing B (3 windows)**. The row names the present value and the new one, and says when the present one is only assumed.
- **The order** is that of the figure on screen. The head of another column chooses that figure, as its tab does. The first seven rows are in sight, six on a phone.
- **Several ticked together** are calculated as one house. The page says that their effects do not add up only when the figures show it. It gives no sum for two choices of one setting, or for equipment that the calculation does not take together: it says why. **En faire une variante · Make it a variant** makes an ordinary [variant](#variants-of-a-house) of them.
- **Two calculations.** The fast calculation gives all the figures first. The library then calculates the rows in sight and the ticked changes together, so an effect ends as the one that you get when you try the change. A figure can be corrected once by that, and no row moves. A difference between two houses is taken within one calculation. Between two fast figures, less than 0.1 point of Bbio, 3 °C·h or 0.1 kWh/m² is shown as a dash.
- **Automatic shutters** give two years. Both are shown where they are far apart, and the less favourable one counts for the order and for what is said of several together.
- **While the years come** the rows keep their place, and they are ordered once all are known. A study, a declaration and a shell without equipment have no such table. Where the fast calculation does not take a house, the page says so.

`each-change.ts` holds the rules and `each-change-view.ts` the table. Their code comes when the table is first opened: `build.js` makes a part of it, as of the weather, and `each-change-door.ts` asks for it.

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

- **Place and climate**: see [Weather and records](files.md#weather-and-records). Each place shows its ceilings under its figures. A shell also takes a permit date, which gives it a Bbio ceiling.
- **Fabric**: insulation, [the side of the walls that has it](own-house.md#walls-insulated-on-the-outside), glazing (of [each kind](own-house.md) that the plan has), airtightness, daily inertia class, and the colour of the walls and of the roof: light, medium, dark or black, which take in 40, 60, 80 or 100 % of the sun on them (Annexe IV, Table 66). Before a choice the walls are medium, a flat roof is light and tiles are medium. Over an unheated attic the roof has no colour in the method, so the page offers none and says why. It also says that a dark surface probably raises DH more here than in the official calculation ([#70](https://github.com/bartcortooms/libthbce2020/issues/70)).
- **Shape and windows**: the type of house, its useful area (76, 100 or 120 m² for the rectangle), its width, the large window, how far windows open, roller shutters and a rotation by quarter turns. Changing the width keeps the interior floor area. Another useful area brings its width and its windows along, in proportion, and says so before it is chosen. The opening ratios follow the window types of the method (Annexe III, Table 44): 20 % tilted, 40 % sliding, 80 % casement. **Volets roulants · Roller shutters** puts a manual exterior shutter on every window or on none, in every house. The U-value behind a closed one is set there, and new glazing moves it along.
- **Equipment**: heating, hot water, ventilation, air conditioning, ceiling fans and solar panels, each a setting of its own. Fans hang in the living room, in the bedrooms or in both: one in each bedroom and one for about 15 m² of living room, all of one assumed model (9,000 m³/h, 30 W, set by hand). The rooms are those of the described house, or have the usual sizes. The method counts fans over less than 60 % of the area by day and 40 % at night, so in some houses not every bedroom has one, and the page says so ([AMB-106](../interpretations/fans.md)). A fan changes no Bbio. In a home without air conditioning its electricity counts in Cep, and the page draws it with the ventilation and the pumps ([AMB-049](../interpretations/fans.md#ceiling-fans)). See [Equipment](equipment.md#equipment).

The house that a variant began from is the one to compare with. Differences appear beside the figures and in every picture. Open **Écarts et marges · Changes and headroom** to see changes in heating, cooling and lighting per square metre alongside total solar gains through windows and transmission losses. The band can show them hour by hour.

The [L-shaped example](../drawing.md) uses drawn corners and positioned openings. The [heated gable and unheated attic](../pitched.md) have two storeys. Changing the type of house brings its plan, its other windows and the insulation of its floor. Place, insulation, shutters and equipment stay, and the figures stand beside each type before one is chosen. A living-room window larger than 10 m² is reduced to that on the two-storey houses, and the page says so.
