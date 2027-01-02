# How the page of the Atelier works

Part of [Residential studio](../studio.md).

## How the page is organised

On a computer the page has two parts. A column on the left holds the house: what it achieves, its three figures, what was changed, and its settings. The rest of the screen is one large picture, with the year under it. The figure on screen has the colour of the picture that it opens. On a phone each moment has its own screen. To read: the verdict, the three figures with their ceilings, the picture and its sum. To choose what to change: the figures and the list of settings. To try: the figures, the picture, the choices of that setting in one row, and what the choice did and why. What is said of a picture is folded under its sum in **Lire cette image · How to read this picture**, the calculation opens from the link beside the sum, and the glossary, the files and the origin are behind **Menu**. Nothing that a computer says is missing there.

The house of the opening is there at once: its year is calculated when the page is built, with the code and weather of the page itself, and written into it. Its hours are exact: rounded ones would show another last digit here and there ([opening.test.js](../../layout/opening.test.js)). The code of the worker stands at the end of the page, so on a slow line the first picture does not wait for it. The weather is not needed for it either: see [Two forms of the page](#two-forms-of-the-page). What the page and its worker both need, the library above all, is in the file once: the page runs that script, and the worker gets its text ([studio-worker-factory.ts](../../examples/studio-worker-factory.ts)). The last year that a tab calculated stays in that tab with its house, so a reload of the same version of the page shows it at once. The last 20 years looked at stay in memory, 10 on a phone or a small computer, so undoing a change or trying it again needs no calculation. Every other house is recalculated in a web worker after each change. There is no run button. Until the new year is ready the previous picture stays, faded and uncovered. Bbio comes first, then DH: each tab shows the new figure as soon as it is there, and the headline waits for all of them. When the figures of the new house are already known (from the list of settings or the house of the opening), the tabs and the headline show them at once: what is pale is still the previous house. A screen reader is told the same in words.

Each figure is a calculation of its own, so the wait shows where the figures are. The [fast calculation](../fast.md) gives an estimate at once: pale, rounded, with **≈** before it, and a pale bar up to it. The gauge fills over that bar, one figure after the other, and under it stands the month that is being calculated. When it is full the exact figure takes the place of the estimate, and only then the page says whether it is under its ceiling. The gauge moves evenly, never past the last day that was calculated. Where the fast calculation refuses a house, or is not there yet, there is no number and the gauge fills over its whole length in grey. Then the new year is written once across the strip, from January to December. Who asks the browser for less motion sees the gauges fill in four steps, and the new year without the writing.

| Area | What it holds |
| --- | --- |
| Headline | Whether the house stays under its thermal ceilings, in one short sentence. It does not name the house: the switch right over it does. With a DH between 350 and its ceiling it says that the house is sometimes too hot in summer, because that tab is orange; the threshold itself stands in the picture of DH. A house you describe begins with **Estimation · Estimate**, and is only said to be under or over a ceiling when [no gap seen so far](own-house.md#describe-your-own-house) would turn that around. A house of your own is called **Votre maison · Your house** everywhere. When three or four ceilings are exceeded it names them. It stands in the column, so a longer sentence never moves the picture. Wherever a ceiling is judged, a small line under it, or on a phone under the picture, says that the carbon of the materials, which RE2020 also limits, is not calculated here: a house that does well in these three figures can still be over its carbon ceilings. **RE2020** in that line opens the glossary. **Origine et limites · Origin and limits** gives the weather source, the known differences, the assumptions and the versions. |
| Figures | Bbio, DH and Cep are the tabs that open the pictures. Each names what the figure measures (**Besoin du bâti · Building need**, **Inconfort d’été · Summer discomfort**, **Énergie consommée · Energy used**) and shows its value, unit and ceiling. What the figure on screen judges is said in a few words over its picture. Cep has two ceilings, its own and that of Cep,nr: the page shows the one the house is closest to, or exceeds the most, and the tab takes the name Cep,nr when it is that one. After a change the figure before stands first, smaller: 842 → 961. Between 350 and its ceiling, DH is orange and the tab gives both thresholds. Where an estimate cannot conclude, the tab says so and its bar is grey. |
| Rules | **Proche de l’officiel · Close to official** or **Selon le texte · By the text**, under the figures. See [below](#two-calculations). |
| Picture | The chosen figure over the year, a season, a month, three days, one hour or any days you choose. |
| The year | A band of 8,760 hours under every picture, one column per day and one row per hour of legal time. It is the one control for time: see below. On a computer it stands in one place at the foot of the screen, whatever the picture over it takes. The buttons over it draw other hourly series on the same days, one band under the other: see below. |
| The picture or its calculation | **L’image · Picture** and **Le calcul · Calculation**, over the picture, show the figure in two ways, for the same house and the same moment. See [The calculation behind the picture](pictures.md#the-calculation-behind-the-picture). **Les changements · Changes** takes the same place with [the effect of each change](changes.md#the-effect-of-each-change) on the three figures. |
| Beside the picture | **Essayer un changement · Try a change** is the list of settings, ordered by what each can still gain on the figure on screen, with the variant on screen over it. What a change did is said under the choice itself, and how much over the picture. Both stay beside the calculation. See [Try a change](changes.md#try-a-change). On a computer it is always there. On a phone it opens from the foot of the screen and takes the room under the figures. |

On a computer the picture, its sum and the whole year fit on the first screen, from 1280 × 720 and at 1024 × 768. So do the buttons for its other series, over it. On a low screen the words between them give way: they stand over the accounts, in **Le calcul · Calculation**. On a high screen the picture, the charts of some days and the hours of the year grow into the room there is.

**The way back.** The Back button of the browser goes through the steps you took: the figure, the house, the picture or its calculation, the comparison, the description of your house. The time and a choice in the list are not steps. The address names the step, such as `#/exemple/dh/calcul`.

Open **Marge minimale · Least headroom** (**Écarts et marges · Changes and headroom** after a change) to see distances to the ceilings, ordered by percentage of each ceiling. A house you describe has **Fiabilité · How reliable** in its place: how far such figures were from real studies, with a link to how that was found. With a study open the line starts with **Notre calcul · Our calculation**, because the headline over it is that of the study. The percentage stands beside the smallest one, because a smaller number of another unit can be a larger share. They use the calculation’s precision rules, so subtracting the rounded figures on screen can give a slightly different result. On a phone the three pictures of the year stand whole above the bar at the foot, and every picture comes before its explanation. The year waits there behind one line, **L’année entière · The whole year**, and opens when a part of it is asked for. The shortcuts to the peaks are under it. The line under the sum gives the smallest headroom as a share, and the amounts open from it. For a house you describe, how close the estimate is opens from the headline. The tabs give the ceiling in two words. The word **non officiel · unofficial** by the name leads to the origin and limits of the tool, on every screen. While you choose a setting there, the house stays in sight above the choices.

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

A finger is wider than an hour, so a touch keeps the hour of the day or finds the peak of the day it lands on. Winter lies at both ends of the year, so its frame has two parts, and so has any frame over the end of the year. Going closer stays with the hour chosen before when it is within what is shown, and otherwise opens on the peak. Switching between Bbio, DH and Cep keeps the time, as long as [DH has something there](#how-the-page-is-organised). A saved file or link opens at the time it names, a winter day in DH too: the page then says that DH counts nothing there. The same clock hour can have different weather in the DH heatwave year: Bbio and Cep say “typical year” where DH says “a year with a heatwave”.

The three figures keep the same hour when you move between them. DH has something in a part of the year only: from a day, a month or a season without an hour too hot, the page goes to the peak of discomfort, says so, and returns to your time with the other figures. From the whole year the buttons for a month, three days or an hour open DH at that peak too, and not at the winter hour that you looked at in Bbio. A time that you choose in DH stays. In a year without any hour too hot, it is enough that DH counts the hour.

Dotted terms open a short definition in place. **Glossaire · Glossary** in the header lists all of them.

### Two calculations

In real studies the official calculation seems to depart from the published text on a few rules. Most visitors want to know what their house will score, so the page opens **close to official**: with [the rules that official results seem to follow](../official-results.md), as far as we know them. **By the text** follows Annexe III as it was published.

- One choice holds for all: the figures, the pictures, the year, the calculation behind them, every setting and variant, and our own figure beside that of an opened study. The figures and ceilings printed in a study never move with it.
- On a phone the choice stands under the picture, which keeps the first screen.
- **Ce qui change · What changes** gives the figure on screen by both, and names the rules that apply to this building, each with what the text says. The other figure is calculated when that part is opened. It does not say how much each rule does.
- Both are our own calculations, and the page says so there. The accounts say it too where values follow a rule that is not in the text.
- In zone H1c the choice also changes the weather. **Close to official** lowers the summer temperatures of the page's own year by 1.095 °C, because [the official file is colder by that amount](files.md#weather-and-records). A line under the choice says so when DH is on screen.
- The browser remembers the choice. A saved file or a link does not hold it, so another reader can see other figures for the same house. A file or link from before this choice existed is best compared with **By the text**: the page calculated that way then. Its figures can still differ, because a file holds the settings and not the results, and a [later version](../../CHANGELOG.md) can calculate them better.

`rules.ts` holds the choice, `rules-switch.ts` draws it, `other-assumption.ts` calculates the other figure and `rule-words.ts` has the sentence for each rule. A [test](../../tests/rule-words.test.js) fails when a rule of the register has none.

## The house that opens

The page opens with an invented house: two storeys, 105 m², near Tours, with large windows to the south under an overhang, small ones elsewhere, shutters, a heavy inside, light walls, ceiling fans and solar panels. [`example-house.ts`](../../examples/studio/example-house.ts) holds its values. They are choices of the page for a careful new house, with no source that says how usual they are.

It is described like one's own house, with every answer given. **Changer son plan · Change its plan** opens its plan and its questions, and the settings beside the picture do the rest. Its figures are not called an estimate, because nothing in it is assumed. When an answer is left open again, they are.

A mark in its description says that it is the example. Files, links and a reload keep it. From a variant of it **En faire ma maison · Make it my house** makes a copy with the changes and without the mark, as a house of the visitor. **Reprendre l’exemple du début · Take the example from the start**, behind the arrow, brings it back as it opened.

Until version 0.8.0 the page opened with a plain box of 76 m² with a flat roof, or one of four other shapes. Files and links that hold one of these open it with the same figures. The page does not offer them otherwise.

## The offices

**Building: House | Offices**, over the name, shows small offices instead. Nine settings describe them: the floor area, the storeys, the windows, the glazing, the blinds, the insulation, the ventilation, the heating and cooling, and the light. They stand on usual values, and **What is assumed** under the list says the rest. [The values of the example offices](../usual-offices.md) has the source of each. The house and the offices each keep their own changes and variants, and the choice returns to the one that was last on screen.

**The week**, beside the picture and the calculation, shows each figure hour by hour. The hours with people are light. Bbio has what the building needs, and Cep the electricity it buys, as the mean week of January and February and that of July and August. DH has the week with the most heat above the limit of comfort: only what is over it while people are there counts.

A file that is opened says itself what it is: the choice is not shown then. The offices are a simple box on the page, because nothing says what shape they have.

## Two forms of the page

The same build writes the page twice. The page itself is the same in both.

- **The website** (`dist/site`) loads in pieces. The weather of each zone is in two files beside the page: today, and the three warmer climates together. Once the first house is on screen and the page is at rest, it fetches the weather of that house, so that the first change does not wait. It does not do so when the browser is asked to save data. The weather of another place or climate comes when it is asked for. The engine of the [fast calculation](../fast.md) is a file too, fetched after the first picture. When it does not come the library calculates every figure, which takes longer, and the page says nothing of it. It asks again after a minute. The typeface of the formulas comes with the first formula. Until then, or without it, they stand in another one.
- **The offline file** (`dist/studio.html`) has everything in it. It opens from disk without a network. **Version hors ligne · Offline version**, in the last line of the website, downloads it.

Both have the icon of the tab in them. Only the website has a picture for links to it, and an icon for the screen of a phone, each in a file of its own that a visit does not load. They are in `examples/studio/site`. The words of that card are French: the website is one address, and the page chooses its language itself.

One function knows the difference: `part(name)` in [pieces.ts](../../examples/studio/pieces.ts) gives a part from the page when it is there, and otherwise from the file beside it. A part that a later version takes out of the page only needs its entry in `parts` of `examples/build.js`. The code of a view can be such a part too: the page imports it, and the build turns that import into a plain script that comes when the view is opened.

**After an update.** The name of a file holds a digest of its content, so it changes only with the weather itself. A page that was opened before an update still finds its files, and the browser uses the copy it has. If the weather did change, the old file is gone: the page then says that the online Atelier has changed, with **Recharger la page · Reload the page**. Without a connection it says that the weather could not be loaded, with **Réessayer · Try again**. The figures on screen stay those of the house before, and each tab says **Chiffre d’avant · Previous figure**. The page never calculates with other weather in its place, and the browser refuses a file whose content is not that of the build.

## Fonts

The Atelier brings Figtree for what is read, Bricolage Grotesque for titles and large figures, and Source Serif 4 for formulas, all under the SIL Open Font License 1.1. The licence texts are in `examples/studio/fonts`.
