# Why the Atelier is the way it is

These are the reasons behind the [Atelier](studio.md), for whoever changes it next. It names no screens or controls: those may change, and [studio.md](studio.md) describes them. [PERSONAS.md](../usability/PERSONAS.md) says who the page is for. When a design breaks one of these principles, either the design is wrong or the principle is. Say which in the pull request.

## It exists to make someone understand

1. **Judge a design by what a person can explain afterwards**, not by what the page can do. The page is no tool for making studies and no report. Where it compares, the table concludes in words and says where a difference comes from. Where one of those would be served at the cost of understanding, understanding wins.
2. **The pictures are the explanation.** They lead, on arrival and after every change. Text and controls serve them. A figure without its picture is a verdict nobody can check.
3. **Cause and effect are seen together.** People learn by changing one thing and watching what follows. What was changed, what moved and by how much belong in one view, and the state before stays visible enough to compare.
4. **One house, and what it could become.** The visitor looks at the example or at their own house. The example is where one starts, not a second house to manage: nothing in the settings speaks of the other one. What is compared are variants of one house, because the question is what to do with it: which change is worth more, what it costs elsewhere, and whether two together do as much as both alone. Different houses are not set beside each other. So a change is never made to the house itself: it makes a variant, without a question, and the house changes only where one says that it is corrected. Before, a change could be on trial, kept, kept as a variant or made part of the house, and it was hard to say which of these was on screen.

   **Offices are a second kind of example, not a second house.** Above the name one chooses a house or offices, and each keeps its own changes and variants. The offices are described by nine settings with usual values, because who starts from nothing has no study to open. They have the same pictures and the same list, so that whoever understands the house can read them. The choice names only what the page can calculate: a grey “later” would promise something. What makes offices different is when people are in them, so each figure can also be seen as a week. It stands beside the picture and not in its place. We tried two sketches, and dropped labels on the building and silhouettes of people, which said less than the three pictures.

## It never claims more than it knows

5. **What we do not know, we do not draw or say as if we did.** Someone who knows their house and sees it drawn wrong stops believing the rest. What is assumed looks assumed until the visitor confirms it.
6. **An estimate is not a verdict.** The page concludes only when its known error could not turn the conclusion around. "Too close to say" is a good answer. An estimate may be shown if it looks like one: while the library calculates, the figure of the fast calculation is pale, rounded and has **≈** before it, and nothing is judged by it. Over 267 invented houses the exact figure was within one step of its rounding in all but one (1 point of Bbio or Cep, 10 °C·h of DH; the one was 15 °C·h away).
7. **How far off we can be is part of the result.** It is measured against real studies and said where the figure is read, also when it is unflattering.
8. **Refuse with a reason.** A house the calculation does not cover gets a plain sentence, not a figure that looks like the others.

## Its assumptions can be defended

9. **Assume what is usual, from a published source.** A regulation's fallback values are often unfavourable on purpose, for someone who proves nothing. They do not describe a usual house. A value of our own is named as ours.
10. **Do not pick a value because it makes our results look better.** We compare the page with real studies. It is tempting to try values until the two agree, but then the agreement proves nothing, and the page may be wrong for the next house. So pick the value with the best source, and only then look at what it does to the comparison. Keep it when the match gets worse. If the result makes you find a real mistake, correct it, and write down that you had already seen the result. The page does open with a few rules of calculation that come from official results and not from the text, because most visitors want to know their score. They are not fitted for one house: each is a rule with a source, named as our own guess, and the visitor can choose the text instead ([two calculations](studio/page.md#two-calculations)).
11. **Ask when the answer matters and the visitor can know it.** Otherwise assume, and say so. When an open question moves the result a lot, show a range and not one figure.

## It respects the reader's attention

12. **In layers.** First the picture and a plain sentence, then the reasoning, then formulas and hourly values. Nothing is removed to make it simple: it moves one step away.
13. **Say it once, briefly, where it is needed.** A long explanation usually means that the thing itself is unclear. Improve the thing.
14. **Keep things still.** One quantity keeps its colour, its scale and its place, so that a difference on the screen is a difference in the house. When a scale has to change, the page says so. The same goes for controls: an arrow down opens over the page, an arrow to the right goes to a panel of its own, + unfolds in place, and a cross at the top right closes. They are made once, in `examples/studio/controls.ts`.
15. **Keep choices in sight** when seeing them tells the visitor what there is to discover. A tidier screen is not worth a hidden possibility.
16. **Do not overload.** Everything on the screen asks for attention. Show what helps someone understand at that moment, and leave out what explains nothing, decoration included. This is about how much there is to take in, and prescribes no style.

## It is light to open, and can be kept

17. **The website loads in pieces, and one file has everything.** Until version 0.22.0 the website was that one file. Each subject added to its weight, and a visitor downloaded the weather of eight zones to look at one house. Now the website brings what the first picture needs, and the rest when it is asked for. The file for use offline stays beside it: whoever wants to keep the page, or has no network, has all of it. Both come from one build, and neither asks anything of another server. When a piece does not come, the page says so in words and never shows a figure made with something else.

## Tried and dropped

Do not bring these back without a new reason.

| Idea | Why it went |
| --- | --- |
| The page as a document to read, or as a sheet of variants | The pictures were much harder to find |
| Several houses open at once | It was not clear what they were for. Welcome again with a good use case (principle 4) |
| The house unfolded to show every wall at once | More confusing than the house itself, also for simulated visitors |
| A question after each change: keep, cancel, or keep as a variant | Four states of one house, with their own buttons and words. A visitor could not tell whether the house had changed. Every change is a variant now, and one arrow takes anything back |
| The variants under the name of the house | They stood far from the picture that they change, and gave no figure. They stand over it, each with the figure on screen |
| Guessing a figure before seeing it | The owner saw no need for it |
| An illustrated animation while calculating | It did not suit the page. The wait is shown where the figures appear |
| One symbol for the house of every study | People did not see their own building in it. The side is drawn from the areas of the file now, and a note says what is assumed |
| The other graphs of the year in one closed list | The row of buttons came back, with all of them in sight |
| The reason for a change over the picture | It stood far from the choice it was about, and read like a caption. It opens under the choice. The picture keeps the figure |
| The calculation as a tab beside the settings | It needed a wider column, so the picture jumped, and it says something of the figure, not of the house. It takes the place of the picture |
| The regulation's fallback values for a described house | They made a usual house look worse than it is |

## When they pull in different directions

What is true comes before what is clear, and what is clear before what is complete or convenient. A picture that is easy to understand and wrong is the worst outcome: it teaches something false.
