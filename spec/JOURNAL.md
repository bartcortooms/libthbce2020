# What we tried and what it taught us

Newest last. A change of direction is recorded here with its reason.

## 23 December 2026 · Is this worth doing?

**Prior work.** A search in French and English found no open, implementation-neutral and machine-readable specification of Th-BCE 2020, and no test cases that may be redistributed. The [rules for evaluating RE2020 software](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/reglement_evaluation_logiciels_re2020.pdf) describe official self-tests that publishers undertake not to pass on. We therefore never copy them, and every case here records its own origin. The closest model to follow is the United Kingdom's open [Home Energy Model](https://dev.azure.com/Sustenic/Home%20Energy%20Model%20Reference/_git/Home%20Energy%20Model), with its schemas and tests at every level.

A second search the same day found code we had missed: [OpenBCE](https://github.com/normaxis-group/openbce) (Python, AGPL-3.0), a broad engine written from the published text, and [explorateur_Bbio_DH](https://github.com/Alliages/explorateur_Bbio_DH) (Python, GPL-3.0). They are programs, not specifications, and their licences do not allow their code here. OpenBCE keeps a register of readings and settles many of them by what best reproduces certified results. We do not: a reading here rests on the texts, and a difference from certified results is listed, not fitted.

**The order of work, for one component.**

1. Draft it from the library and the text.
2. Two readers who see only the official pages write down the same equations. Every difference is resolved or becomes a named reading.
3. Units and properties are checked by machine, then small errors are planted to see what the checks miss.
4. Someone who sees only the specification implements it. Their questions are its gaps.
5. The implementation, the library and the cases are compared.

**Decisions.**

- A formula is stored as printed. A departure from it is an option of a named reading, so nobody has to guess what the text says and what we decided.
- An equation number means nothing without its edition. Each component names the SHA-256 of the document that was read, and each formula its page.
- What we infer from the results of the official engine stays out of the components. It is evidence about the engine, not about the text.
- We write no language of our own beyond formulas, conditions and names. A component that needs more is a sign to stop and think.

### The pilot: the heat balance of a group

**What the readers found.** Two readers who saw only the official pages each wrote down Eqs. 361–371 and what is wrong with them. Both found the missing window term of Eq. 366, the undefined terms, the divisions by zero and the heat that disappears from the light walls. The draft had missed the last one, and the conflicting descriptions of the operative temperature, which one reader worked out in numbers. The library already returned that heat to the surface point, so no result of the library changed.

**What the machine finds by itself.** The formula of Eq. 366 as printed breaks the shift property in 249 of 249 random cases and the storage balance in 248. It moves the operative temperature by up to 1.7 K.

**Small planted errors.** `mutate.py` changes one operator, number, name or term at a time.

| | Units | Crash | Properties | Independent cases | Missed |
| --- | --- | --- | --- | --- | --- |
| 1,253 errors that change a result | 236 | 2 | 919 | 93 | 3 |

An earlier version of this table said 1,263: the tool planted some errors twice. The three missed ones all concern `phi_la`, which the reader's cases leave at zero.

**Planted errors of meaning.** Eleven errors that pass every automatic check went into two copies: wrong constants, swapped descriptions, a false initial value, an invented official confirmation, and two readings deleted without trace. Reviewers with only the copy and the official pages found ten. They missed one deleted reading. **A review finds what is wrong better than what is absent**, so the readers of step 2, who list ambiguities from nothing, cannot be replaced by a review. The reviewers also found four real faults in the draft, among them a claim that a condition guarantees stability when it only guarantees a solution.

**Blind implementations.** One in Rust and one in Python, by two smaller language models that saw only the format guide, the component and three examples. Both agree with all 36 cases and 20,000 random ones, with differences below 10⁻¹³ °C, and refuse the three they must refuse. Neither had to guess a formula. Their questions were about missing numbers, the order of the domain checks and the tolerance. The format guide now answers them.

**The library** agrees with every case that has a result and follows the chosen readings.

**Verdict: continue.** The steps find real faults, each for a kind of error the others miss. What this does not show: that the method scales to components with iterations, tables and long histories, and that our reading is that of the official engine. Every agent here is a language model from one family and may share a blind spot.

### Six more components, and an older official text

**The previous method answers questions that the current one raises.** The Th-BCE 2012 method, in the Bulletin officiel of 25 May 2013, has the same sheets under other numbers. Comparing the disputed places, from page images of both, showed that 2020 lost text in transcription. Eq. 506 of 2012 has the window term that Eq. 366 lacks. Eqs. 486 to 490 give the light walls their heat and print the share f_rs that 2020 only names. These are the options we had chosen from algebra. For other places 2012 prints the same doubtful formula, so it proves that the doubt is old and nothing more. A reading now has a field `in_2012`. It shows intent and is not a rule for 2020. **This step belongs before the blind reading's differences are resolved, for every component.**

**Listing before looking.** The pilot's reviewer missed a reading that had been deleted. Reviewers now write their own list of ambiguities before they open the component. Eighty-three trials so far:

| Component | Planted | Found | Missed |
| --- | --- | --- | --- |
| thermal-bridges | 3 | 3 | – |
| group-exchanges | 5 | 4 | The deleted reading on dry or moist air. The reviewer had noted that the flows are in dry air, took it as settled by another sheet, and did not see that the component no longer said so |
| opaque-walls | 5 | 5 | – |
| artificial-lighting | 5 | 5 | – |
| sun-and-sky-on-a-surface | 5 | 5 | – |
| group-windows | 5 | 3 | The deleted reading on which area of a window counts, and a misprint of the page that the component had corrected without saying so. The reviewer's own list had both. They were not compared with the component one by one, so a review must now answer every item of its list |
| long-heat-storage | 5 | 5 | – |
| hot-water-needs | 5 | 5 | – |
| shading-by-masks | 5 | 4 | The deleted reading on whether the total for a horizontal surface counts its masks. It was not on the reviewer's own list either |
| window-factors | 5 | 5 | – |
| window-heat-and-light | 5 | 4 | The deleted reading on two names for the closing ratio of a window. A description elsewhere in the component still mentioned both names, and the reviewer took the question as answered |
| outdoor-climate | 5 | 5 | – |
| shading-by-horizon | 5 | 5 | – |
| running-mean-outdoor-temperature and adaptive-comfort-period | 5 | 4 | The deleted reading on the altitude correction of the averaged temperature. The meaning of an input still said "at the site", and the reviewer took the question as answered |
| legal-time | 5 | 5 | – |
| zone-air-balance | 5 | 4 | The deleted reading on the altitude of the roof leak. The reviewer's list had it. Another reading mentions the same table in passing, and the reviewer took the question as answered |
| shutter-closing | 5 | 5 | – |
| summer-comfort-limit and summer-degree-hours | 5 | 5 | – |
| window-opening | 5 | 5 | – |
| shutter-automation and yesterdays-highest-temperature | 5 | 4 | The deleted reading on the day to which the temperature at midnight belongs. The reviewer's list had it, and the reviewer took the order of the printed lines as the answer |
| zone-schedules and occupancy-for-shutters | 5 | 5 | – |
| occupants-and-internal-gains | 5 | 5 | – |
| zone-wind-leaks | 5 | 5 | – |
| bbio-ventilation | 5 | 5 | – |
| window-airflow | 5 | 5 | – |
| monthly-needs-of-a-group, bbio-of-a-group and bbio-of-a-zone-or-building | 5 | 5 | – |
| bbio-ventilation-flows | 5 | 5 | – |
| imaginary-hall and air-entering-a-group | 5 | 5 | – |
| glazed-buffer-space-control | 5 | 5 | – |
| buffer-space-heated-side, unglazed-buffer-space and glazed-buffer-space | 5 | 5 | – |
| water-balance-of-a-group | 5 | 4 | the question which volume of the group counts |
| season-of-the-day and season-dates | 5 | 5 | – |
| weekly-occupied-hours, season-day-totals and season-running-sums | 5 | 5 | – |
| heating-and-cooling-need | 5 | 5 | – |
| envelope-of-a-zone, winter-and-occupation-means, losses-of-a-zone and ratio-psi | 5 | 4 | The deleted reading on whose months count, those of the calendar or of the scenarios. The reviewer quoted the symbol that shows the problem, as evidence on another question |
| unheated-space-factor and unheated-space-factor-default | 5 | 5 | – (one of them was one changed cell among 384) |
| comfort-gaps | 5 | 4 | The deleted reading on which temperature counts. The reviewer listed the item, judged that two pages settle it, and did not mention a third page that can be read otherwise |
| extract-ventilation-of-a-dwelling | 5 | 5 | – (one of them was the value of the 2012 edition in a table of 2020) |
| hot-water-pipes-of-a-group and recovered-losses | 5 | 5 | – |
| equivalent-emitter-of-a-group | 5 | 5 | – |
| noise-class-of-a-window | 5 | 4 | The deleted reading on whether the airport decides alone. The reviewer had the question and found the page plain enough not to ask it |
| extract-fan | 5 | 5 | – (one of them was two digits of a molar mass swapped) |
| hot-water-taps and joule-generator | 5 | 5 | – |
| restart-of-heating | 5 | 5 | – |
| tank-losses and tank-zones | 5 | 5 | – (one of them was a formula in another form than the page has it: the reviewer ran the printed loop on 60,000 random cases) |
| venetian-blinds | 5 | 5 | – (one of them was one changed cell among 212) |
| cooling-lump-sum, cep-of-a-building and greenhouse-gas-of-energy | 5 | 5 | – |
| generation-control, generation-totals and air-around-the-generation | 5 | 4 | The deleted reading on whether a warning goes out again. The reviewer had the question and found that the page settles it |
| heating-and-cooling-need, version 0.2 | 5 | 5 | – (we had left a pointer to one deleted reading in the copy, but the question was on the list that the reviewer wrote before) |
| energy-use-of-a-zone-or-building and own-electricity-of-a-building | 5 | 5 | – (one of them was a term taken out with its input, its rule and its place in a property) |
| season-of-a-generation and running-season-of-a-group | 5 | 5 | – |
| wood-stove and emitter-shares-with-a-stove | 5 | 5 | – (from here on a separate agent plants the errors and keeps the score) |
| tank-draw, tank-thermostat and tank-totals | 5 | 5 | – |
| balanced-ventilation-of-a-dwelling and balanced-ventilation-flows | 5 | 4 | A deleted reading: which hours an air inlet without a switch gets. The reviewer had half of the question on the list, and closed it as no contradiction |
| temperatures-of-the-heating-pipes and losses-of-the-heating-pipes | 5 | 5 | – |
| season-of-a-network | 3 | 2 | A deleted reading: whether a network follows the own or the running seasons of its groups. It was on the reviewer's list, and dismissed because the equation is explicit |
| heat-pump-air-source, heat-pump-extract-air-limit and heat-pump-air-source-fans | 5 | 5 | – |
| solar-panels and solar-inverter | 5 | 5 | – |
| district-network-substation and solar-loop | 5 | 5 | – |
| pipes-between-groups and temperature-of-a-generation | 5 | 4 | A deleted reading: whether the old temperature is kept as soon as some demand is left over, as a sentence says, or only without new demand, as the equation says. The reviewer did not notice that the two differ |
| heat-pump-performance-table | 5 | 5 | – |
| heat-pump-part-load-data | 5 | 5 | – |
| hot-water-pipes-between-groups | 5 | 5 | – |
| equivalent-cooling-emitter-of-a-group and fans-of-the-emitters | 5 | 4 | A deleted reading: whether the limit of −0.4 K also applies to a tested value. It was on the reviewer's own list, but not in the review |
| car-park-fans and car-park-light | 5 | 5 | – |
| grey-water-recovery and grey-water-lift-pump | 5 | 5 | – |
| lifts and escalators | 5 | 5 | – |
| boiler-performance and combustion-boiler | 5 | 4 | A deleted reading: a table of defaults does not separate condensing boilers from others. Neither the review nor the reviewer's own list had it |
| tank-draw-with-a-separate-backup and shared-solar-loop | 5 | 5 | – |
| hot-water-substation-of-a-dwelling and pipes-to-the-hot-water-substations | 5 | 4 | The deleted reading on short pipes that lose heat without a flow: on the reviewer's own list, but not reported as missing |
| ceiling-fans | 5 | 4 | The deleted reading on the felt temperature: on the reviewer's own list, but not reported as missing |
| central-solar-tank | 5 | 4 | The deleted reading on which volume Eq. 2077 means: on the reviewer's own list, but judged to have no effect |
| light-of-common-parts, electricity-of-appliances and cep-per-occupant | 5 | 5 | – |
| tank-thermostat-of-a-backup | 5 | 5 | – |
| tank-temperature-at-the-exchanger | 5 | 5 | – |
| cooling-coils-of-the-emitters, cooling-need-with-drying, emitter-shares-with-an-air-unit and emitter-shares-of-linked-emitters | 5 | 5 | – |
| heat-pump-at-full-load and heat-pump-in-an-hour | 5 | 4 | The deleted reading on the performance at the smallest load: on the reviewer's own list, but judged to have no effect |
| ducts-for-extra-ventilation and extra-ventilation | 5 | 5 | – |
| ground-temperature-of-the-month and the four heat pump sources in water and soil | 5 | 5 | – |
| outdoor-temperatures-of-the-year, ground-temperature, ground-duct and ground-duct-bypass-by-indoor-air | 5 | 5 | – |
| gas-water-heater and gas-radiator | 5 | 3 | The deleted reading on the rest after a short run, never asked; a citation one equation too high. Because of this low score a second reviewer reads the finished text |
| exchanger-of-a-tank-heater and heat-pump-water-heater-data | 5 | 5 | – (the reviewer saved the list of questions only after seeing one component, so it cannot be shown to be independent) |
| demand-on-one-of-several-heaters, heat-of-several-heaters and source-electricity-by-use | 5 | 5 | – |

Of the 164 readings deleted in these trials, 142 were noticed. Fourteen of the twenty-two others were on the reviewer's own list and were taken as answered because the component mentions the fact somewhere. From the seventeenth trial on, a reviewer must name the reading that asks the question. A mention elsewhere counts as missing. In the pilot it was one of two. The lists of planted errors lay in a folder beside those of the reviewers. The records of their work show that none opened one. The lists are now kept elsewhere. The numbers are small, but the pattern holds: a missing ambiguity is the error a review is most likely to pass.

**What reviews still find.** After a blind reading and every automatic check, each review found real faults, and none in a formula. They were claims in the explanations: evidence against a choice left out, a sentence that could lead a caller to use the wrong density, an accuracy that fails when two inputs nearly coincide.

**A mistake of ours.** `mutate.py` counted a case that must be refused as proof that an error was caught, and planted some errors twice. Both are corrected, and the numbers here are from the corrected tool.

**A fault that every check agreed on.** The tool that writes test cases turned the code of a département, `'44'`, into the number 44. The component then refused it, so 116 ordinary cases said "must be refused". The check of the cases made the same conversion and agreed. The library refused the number too, so its tests passed. The blind implementer found it, on one of three examples: "either the refusal comes from a rule the spec does not state, or the expectation is wrong". Codes now stay text, and a case may be refused only if its name says so. No other component was affected. Two checks that share a tool are one check.

**What no test can see.** One planted error in `heating-and-cooling-need` swapped the shares of convection and radiation in Eq. 804. Both are 0.5 in the Bbio, so every result stays the same, and every program and case agrees. The reviewer found it on the page. It would matter to whoever reuses the formula with other shares. Tests check results, a review checks what is written, and neither replaces the other.

**Faults of our own tools.** Three so far that a wrong result could have hidden behind, or a right program could have failed on. A choice written '44' became the number 44. Random values were passed as 691365/252896, which no program reads as a number: a correct one then refused 4,071 of 5,000 cases. And intermediate values stood under `expect`, where a program must answer them. Each was found because a correct program failed, so the reverse, a fault that lets a wrong program pass, needs the planted errors.

**Rounding at a limit, and what it can hide.** Two of 5,000 random cases of `window-opening` failed against a program that was right. The room was at 15.9 °C and the limit at 19.9 − 1 − 2 − 1. The specification calculates exactly, floating point gives 15.899999999999999. `compare.py` first excused every case that agrees when one number moves by a billionth. A program with a planted error, `>` in place of `≥`, then passed: all 146 written cases missed it, and the 17 random cases that showed it were excused. Now a case is excused only if a number that decides has no exact binary form. The good program has 0 wrong of 5,000 and the broken one 50. The written cases need one exactly at each limit, in whole numbers or halves. `mutate.py` now checks that: it swaps every `<` with `≤` and every `>` with `≥`. In the first 30 components about 200 swaps went unnoticed. After 49 new cases there are none left: a case notices the swap, or the sampler says why no case can. None of the comparisons themselves turned out wrong.

## A whole year of one house

Every component had passed on its own. To see whether they fit together, the programs written blind from them were joined into one calculation: 8,760 hours of an invented house of 100 m² in invented weather, from walls and sun to Bbio. 36 programs ran unchanged. For the heat balance of a group the formulas were translated from the component.

**It agrees with the library when both read the text the same way.**

| Calculated by | Bbio in points |
| --- | --- |
| The specification, with the readings it chose | 52.957825 |
| The specification, with the library's choice in two readings | 53.863104 |
| The library | 53.863103 |

Almost all of the 0.9 point comes from one reading: whether windows follow the room temperature while people sleep (`nights-and-absences` of `window-opening`). We know no official answer. The other, half or whole of a gap that is too warm, moves this house by 0.001 point. The comparison was made after the list of open points was written, and no number was changed to come closer.

**What only the year showed.**

- A sum that adds the newest day and takes off the oldest ended at −7·10⁻¹⁵ instead of 0. The next component refuses negative sums, so the year stopped, in five of six houses. `season-running-sums` now says what to do.
- The sheet that compares the room with the limits of comfort (4.5) had been left out, and without it no season starts. It is now `comfort-gaps`.
- No component gave the order of the steps within an hour, or all first values in one place.
- In summer two right programs drift apart. Air that is 10⁻⁹ K warmer moves the specification's own year by up to 0.04 K, because a window opens or stays shut on the temperature that it makes. Such results can be compared by month and year, and not hour by hour to many digits.

**Others can now repeat it.** That first year used the official timetables, whose values we do not copy. [YEAR.md](YEAR.md) says how the components are joined, and [`year/`](year) holds the same house with invented timetables and weather, and the expected results. We planted 14 faults in the joining. The expected results notice 12. The other two change nothing in this house, and only a check of the links finds them.

**The accuracy of the parts is not that of the year.** A program that uses the whole accuracy that each component allows can be 0.008 point of Bbio off, and can end the heating season on another day.

**What it does not show.** It is one house and one year, without a buffer space, air inlets, automatic shutters or a second group. The authors of the components and of the library have read the same text and in part each other's notes, so both can share a mistake. Neither has been compared here with the official engine.

## Two changes made on the way

- **Texts cut at a comma.** In `{ meaning: heat, per kelvin }` YAML reads `per kelvin` as another name, so a program that reads the component gets half a sentence. A drafter noticed it. Four finished components had such texts. No formula or number was affected. `check.py` now refuses them.
- **A comparison with earlier notes on the method.** Ambiguities recorded before this work began, among them those in `docs/choices-*.md`, are now compared with each component after its independent reading, never before. They are leads: a point enters a component only if the official page shows it.

**What that comparison found.** Over thirteen components, finished or in draft, about 63 points stood on both sides with the same choice, 49 only in the components, 8 on both sides with different choices, and 6 only in the earlier notes. "Only" means that a search found nothing on the other side. One of the 6 is a fault in a component that had passed every step: above 800 m the altitude correction of p. 31 takes 2.25 g/kg from the outdoor humidity and sets no lower limit, so the driest hours come out below zero. `group-exchanges` refused them, and a year could not be calculated there.

No step had looked at what the component upstream can deliver. The domain said "a mass of water is not negative", which is sensible and wrong for this method. A limit in `domain` must therefore be compared with the formulas that supply the input, and components have to be run together over real ranges. `chain.py` now does that for the components of a group: 200 random groups are calculated from walls, bridges and windows to room temperatures, the heat of each group balances, and none is refused. Six errors planted in the chain showed what it can see. It caught five. The sixth, a wrong wall area, moves heat between the parts of a room and creates none, so only the component's own checks can see it.

## A change of course on 23 December 2026

With 104 components the work grew faster in breadth than in coherence. Only the Bbio of one house has been calculated as a whole year, nobody has rebuilt that year from its corrected text, and the format has never been translated mechanically into another language. There are 958 named readings, too many to settle one by one without knowing which of them matter.

The parts already begun are finished. New parts wait until three things are done: a mechanical translation of the components into another language, tested against their cases; the effect of the readings on a whole house; and the summer comfort and energy use of the same house.

In two trials in a row the missed question stood in the reviewer's own list and was lost on the way to the report. From now on each item of that list is one numbered question, and a script checks that the report has a verdict for every number. Scores before and after this change are not directly comparable. The heat pump was the first trial with this script. It cannot see a wrong verdict: twice a reviewer wrote “no effect” about a question that does change results. That verdict now needs a calculation of both answers.

Four times, for the mixed emitters, the extra ventilation, the ground duct and the gas heaters, the blind reader's closing report reached the drafter before the draft was finished, because the drafter had started the reader. The reader stayed blind to the draft, but the draft was not blind to the reader's report. From now on the reader's closing message says only that it is done.

**The mechanical translation works.** A generator that knows no component by name turned the 136 components committed at that moment into Rust, with 64-bit floats and every reading selectable. 17,474 written cases were run and 2 were wrong. One was a fault of the specification: `adaptive-comfort-period` recognised a repeated day by a sum of powers of two, which only works in exact arithmetic. The other was a test case exactly on a limit that ordinary floats cannot represent. The calculation is some 6,400 times as fast as the exact evaluator, which makes it possible to try every reading on a whole year.

It also showed what was not written down as data. 778 of 1,448 options that are not chosen have no formula, and only prose said whether that meant “no difference” or “not calculated here”. The first value of a state and the step between two values were text. Nothing said what a division by zero means. These points are settled in the format before many more components are written.

**Joining the parts.** 973 of 1,735 inputs and states named no source. A map of all of them gives 811 data of the project or the official tables, 63 of weather or timetable, 81 results of a component that exists, 12 results that no component gives yet, and 6 that are unclear. 58 of the 81 are linked now, and 23 need a change of content. The Bbio year follows 240 links, and every value comes from where the link says.

**A first year of summer comfort** runs from the first to the last hour for the invented house. It is not in the repository yet: only one program has calculated it. It showed at once that ordinary buildings, of medium daily and heavy two-week inertia, had no result. Someone who had not seen our text read the pages again and found the same equations. The Th-Bat rules have since redefined one of the areas that Eqs. 329 and 330 subtract, and use the link without the subtraction themselves. The component is being changed on that evidence.

**What each reading does to a whole house.** The Bbio year now also runs in Rust, in under half a second, and gives the reference to 13 decimals. 385 options that are not chosen were tried one by one on seven invented houses. 65 change the Bbio of at least one house, 108 are not reached by any of them, and 178 are not calculated, so their effect is unknown. Most effect has the way in which sun and other heat are shared between the air, the light walls and the heavy walls: read exactly as printed, the Bbio of the first house goes from 68.7 to 103.4. The readings at the top of the list are being judged again by two agents that read the pages before they see our choice.

**A source that we had overlooked.** The ministry publishes numbered answers on the RE2020. Two components of 142 mentioned them. An agent has now read the 126 answers with a text that we had, then 14 new ones and those that had changed by 23 December 2026, against all readings. The answers 113 to 202, on measuring air leaks and ducts, were not read, apart from 141 and 153. Most answers repeat the text. Two gave something new: the length of pipes counts both ways, and a home without heating is calculated with the default system of chapter 8.33. None speaks of heat stored in the building, tanks, boilers or the count of degree-hours. The guide of the ministries and Cerema, version of September 2026, was read in the same way and confirms four readings.

**Printed equations that run away.** The first version of long-heat-storage followed Eqs. 329 and 330 and refused the groups whose temperatures then grow without limit. That left out a common house: medium by day, heavy over two weeks. A fresh look found that the Th-Bat rules, the official text for the inputs, print the same link without the subtraction that causes it. The component now follows that text, with medium confidence, and keeps the printed equations as an option. That was changed again later: see “The print first” below. The two-week capacity of the class light stays at the printed 250, although the Th-Bat rules print 260: 250 does give usable results beside the lighter daily classes. A heavy group with that class is refused.

**A second opinion on the reading with most effect.** An agent read the pages on the sharing of heat within a room and wrote its own answer before it saw ours. It supports all six choices. In its example the equations as printed lose 377 of 1000 W of sun and 400 of 1000 W of other radiant heat.

**A second opinion on the other readings with most effect.** In all eleven the second agent came to our choice on its own. It found a wrong quotation, and that one option had never been calculated: windows in homes that stay as open all night as they were in the evening. That option takes the Bbio of the first house from 68.7 to 80.2, more than any other option of the opening of windows. Our choice stays, with medium confidence, because Eq. 240 and Table 42 apply in every hour. An option that is not calculated can hide a large effect.

**Three whole-house results, each by two programs.** Bbio, energy use (Cep) and summer comfort (degree-hours) of the invented house were each calculated by a second program in another language, whose author had not seen the first. Each wrote its result down before comparing. They agree to rounding: 68.690 points, 81.253 and 54.986 kWh/m² with two kinds of water heater, and 475.000 °C·h. For the Bbio, the author of the second program had seen part of the first. For the degree-hours, the author knew the first total beforehand, and all 8,760 hours agree. This tests that the components can be joined from their text. It does not test the readings: both programs use the same components and the same description of the order, so they share any error in those.

**A new component can answer an old question.** Two components had chosen the last column of a table for a ceiling of exactly 8 m, because neither column covers it. The table of the default heating, 500 pages further on, prints the same bands and puts 8 m in the third. Nobody had looked there, although the reading was marked as a gap without an answer. The choice was switched in both. When a new chapter repeats a table, compare it with the readings of the first.

**A sample hid a gap.** In the sheet on natural draught, a sample of the planted errors went nearly all noticed. The full run missed a series of errors in one formula, the pressure of a vent that regulates itself: no independent case ended between its later measurements. A second reader worked out twelve cases from the pages, spread over all parts of the curve. All agreed with the component and with the program written from its text, and 23 of 6,755 errors now go unnoticed. The full run took 12 minutes with a faster tool, so it can be done every time.

**Options that nobody had calculated.** After the windows at night we searched for others like it. In the components of the three years, 211 options were not calculated: 70 are serious readings, 102 are there for completeness and 39 concern no ordinary house. The 13 that looked largest can now be calculated, and 11 of them matter in at least one invented house. Lamps with a declared power of 2 W/m² instead of 1 add 3.8 kWh/m² to an energy use of 81. A thermostat that sees the temperature at the start of the hour takes 3.2 points off the Bbio. The other 57 have a rough estimate and no calculation, so more surprises are possible.

**An odd result was no reason.** That search also led to a choice that broke our own rule. In a restart after an absence, a cascade of heaters leaves out the one of the last priority (p. 670). We had made an exception for a heater that is alone, because a restart without heat seemed pointless. A second reader, who had not seen the choice, found that the page sets two conditions and that both hold. We then checked the only thing that could justify an exception, the energy balance over a year: every unit of heat was made later. So the print is followed. The text says that its authors probably thought of a heat pump with a backup. The report of an expert group of 2019, which prepared the RE2020, was read afterwards. It speaks of main heaters beside a last one, but it is no rule.

**The print first.** Each departure from the print was judged again in December 2026 by one rule: the print stands unless another official passage contradicts it, it cannot be calculated, or it gives something impossible (see [the process](PROCESS.md)). Twelve choices went back to the print or nearer to it. For a sun whose height goes into the formula for light in radians, for example, the strange result was no reason. Two choices that this journal describes elsewhere changed too: the gap of summer comfort takes the printed half, and heat stored over days follows the printed equations wherever their difference is not negative. Results that the journal gives for a year are those of their time.

**The text, not the engine.** The specification follows the published text, also where we suspect a misprint that the official engine may have corrected. A search on 23 December 2026 found no public list of corrections, and the ministry's page of engine versions does not say what changed in the calculation. The [README](README.md#the-text-and-the-official-engine) now says that results will differ in places, by an amount we have not measured. Which options the engine follows can be studied once our readings are fixed. That belongs in a list of its own, with varied studies and hourly values where they exist, because two errors can cancel out in a yearly total. Private studies and their results are not published.

**Six subjects at once.** Pipes with cold water, shared pipes for heating and cooling, ventilation that only blows air in, heat pumps on ground water, brine and soil, and the simulated test of water heaters were written side by side, each by its own group of agents. Of the 30 planted errors in these six trials 28 were found. Missed were a reading that we had removed (whether the heat of the pump stays in the water) and a constant that cited Eq. 2243 instead of 2244. The programs written from the texts made no error.

**A search without an end.** The method finds three numbers of a heat pump water heater by simulating its laboratory test until the results agree within 0.0001. Some test results have no solution: with 5.756 h, 20.75 W and a COP of 2.816 the difference never came below 0.0022, because the standby power jumps by whole hours. The page does not say what to do then. The search was done with a scratch program over our components, before their last corrections of text, and has not been repeated.

**Which source serves which use.** The second author of the energy year took the demand for heating as hot water too, because a link listed several sources and only prose said which one serves which use. The Cep doubled, from 81 to 165. The field `serves` now says it, and `check.py` asks for it where a component has several runs. `how_often` says how often a component runs. A check on the order found four components that needed the reference area of the building in every hour, while it was calculated only at the end of the year. It is now a small component of its own.

**Homes that are cooled.** Two more groups wrote the drying of the air by a cooling coil and the cooling side of an electric machine. All 10 planted errors were found, and the programs written from the texts made no error. One finding came from the comparison itself: in 217 of 20,000 random closed rooms the first version refused an ordinary hour, only because of rounding. What still lacks for such a home is the part that decides when the machine runs.

**One generation for several homes.** Each group's share of the demand, of the energy and of the heat lost in the boiler room are now specified. With one group every share is 1, so nothing changes for a house. Four of five planted errors were found. The reviewer missed that we had removed a question: what happens with groups in another building.

**A reference by position does not last.** The status page said “The same reader” and meant the row above. The rows are in alphabetical order, so this was wrong for many rows from the start, and got worse with each new one. The page now gives the number of independent cases in the file of each component, which can be counted.

**An outsider built the years.** On the night of 23 to 24 December 2026 an AI agent got only this folder, without the results, the programs and the pages on the state of the work. It wrote its own translation of the components from FORMAT.md and calculated all four years of the invented house. The first results agree with ours to rounding: 68.705 points, 81.397 and 55.130 kWh/m² and 487.667 °C·h, with the same dates and the same hours of discomfort. It took about eleven minutes. That shows that the text is enough to repeat our calculation. It does not show that our readings are right. It also wrote down ten guesses and seven places that misled it, and those are what we can improve.

**Homes with cooling, a buffer tank or solar heating.** The control of a cooling machine, the heating buffer and solar heating were specified in the same night. All 20 errors planted in the new components were found. The changes to components that existed already got trials of their own afterwards. For cooling, 5 of 5 were found. For the tanks and the solar loop, 3 of 5: the review missed a removed reading (demand-or-heat-given) and a citation of page 1089 in the place of 1088. Both trials also followed one home by hand from the demand to the electricity. That showed what no check of a single component can: gas for the rooms that would also be booked under hot water, electricity for cooling that the text invited to count twice, and links that were missing. These are corrected. STATUS.md says where a review is still missing.

**Where a choice could change.** Every reading was judged again on 23 December for evidence against our own choice. Of 1,669 readings 389 have a doubt, and [DOUBTS.md](DOUBTS.md) lists them with the effect on three invented houses where it could be measured. Two judges gave the same level in 24 of 30 readings that both saw. Fourteen choices came out as possibly wrong and are being weighed again. A larger effect is not evidence: the list shows where new evidence would matter most.

**A buffer tank that is too small.** With the buffer tank connected by pipes, a winter day was followed by hand. The heat balance closes in every hour and the electricity is counted once. It also showed something about the method: a tank gives its content at most once an hour (Eq. 1950), and heat that it could not give is owed and uses no electricity. A tank of 50 L that was asked for 52 kWh a day gave 12 kWh, so the consumption looked far too low. The pages are clear and we follow them. The text of tank-draw warns for it. The trial found 4 of 5 planted errors. The one missed, the number of machines dropped from a formula, breaks two properties and several written cases.

**Extra ventilation against heat.** The extra flow of a summer evening now reaches the flows, the fans and the unit of a home. No new component was needed. All 673 earlier cases without the function give the same results. The trial found 4 of 5 planted errors: it missed a citation of page 461 in the place of 465.

**Hot water through a tank of heating water.** Six components for a coil in the tank or a plate exchanger beside it. The trial found 5 of 5 planted errors, and one winter day was followed by hand. It showed that no component took up the electricity of the pump of the exchanger, which tank-totals now does.

**Shared solar hot water.** One new component joins the parts for a block of flats, with a tank in each home or a central tank. The trial found 5 of 5 planted errors. A winter day and a summer day of four invented flats were followed by hand. They showed losses of tanks that nothing passed on, and heaters whose losses could be counted twice. Both are corrected. With a central tank the summer day cannot be calculated as we read the page now: the reading water-that-enters-the-flats is being changed.

**What the outsider had to guess.** All ten guesses and all but one of the seven misleading places are settled in YEAR.md, FORMAT.md and the components. What still has no sign that a program can read: a link to a heater that serves another service. `year/given.json` now lists every value that neither a link nor a data file gives, and the Rust program is checked against it.

**Results by month, use and energy.** Six components for the tables of sheet 13.2 and for the hours, loads and efficiency of a heater over a year. The trial found 4 of 5 planted errors. It missed a wrong citation (Eqs. 2459 to 2461 in the place of 2470 to 2472). For both energy years of the invented house, the twelve months and the lump sum for cooling add up to the published year for every use. The house has no panels, cooler, gas or wood, so those cells are not exercised by a year.

**Fifteen choices weighed again.** The doubts led to fifteen choices that looked wrong. Each was decided once more from the official pages alone, without looking at any program or result. Ten of them changed. The others kept their option with a better reason.

Why they had been wrong is much the same everywhere. We followed a formula because it was printed clearly, and noted what contradicted it as a doubt instead of weighing it. That took two forms.

- The print taken alone, while the heat or the hours do not add up: a boiler that makes hot water and heats in one hour was at rest twice in that hour; a boiler gave more heat than its gas holds; the exchanger took more or less heat from the stale air than it gave to the fresh air; the flats got heat from the solar loop that the central tank never lost; the night of a busy lift could last longer than all its hours without motion; a tank got more heat than the waste water had given; taps without an exchanger behind them got preheated water.
- The print taken alone, while another passage speaks of the same case: a page promises a unit without cooled rooms a season that our reading always made empty; the fan of a ground duct belongs to the fan power by one page and was left out; a formula for the flow of cold water gives the share of hot water, while the sentence beside it speaks of cold water.

**A clear print is evidence of what is written, not of what is meant.** Where it breaks a balance of heat or of hours, or another passage names the same case, that has to be weighed before the choice is made and not after.

Because these are many changes, a second judge got the nine questions behind the ten changes and the official document, and none of our answers. It gave the same answer to all nine, 58 to 90 % sure. For the boiler it divided the hour in another way, which we did not follow, because its parts add up to more than an hour. Where it was less than 70 % sure, the choice keeps a doubt.

The library still follows the print in the boiler and the exchanger. Its tests name these differences and compare what can still be compared. The library itself was not changed.

**Two more homes for a whole year.** The invented house with a heat pump that also cools has a Cep of 88.69, and with a heat pump and a buffer tank 91.93. An AI agent that had only this folder calculated both apart from the Rust program. For cooling the two agree. For the buffer tank they differed at first, and our program was wrong: it did not treat a generation with a tank as a cascade (p. 673). We corrected it after reading the agent's notes, so that agreement is weaker evidence. The homes also showed that a machine that heats and cools took its table for heating when it cooled, and that a second draw of hot water in an hour started from the wrong temperatures. Both are corrected, and `run.sh` now fails if they return.

**The high doubts, read blind.** On 24 December every reading with a high doubt that had not been weighed again went to a judge as a neutral question: the options in random order, without our choice or our reason, with only the official pages. Of 138 questions 106 were answered as we do. The other 32 went to a second judge who did not know of the first. 22 times both were against us, and we changed. 10 times they were split. In one of those we changed too, because Table 54 with 250 for the class light contradicts p. 314 in an ordinary building. The changes concern, among others, the cooling season in the calculation of summer comfort, the temperature of hot water in the pipes, the class light over two weeks, ducts at low pressure and a solar loop beside a full tank. In the invented house the summer discomfort goes from 487.7 to 476.1 °C·h: 8.7 less by the cooling season, 2.9 less by the class light, and 0.003 less by the gap to the comfort limit. In the homes without cooling the Cep falls by 0.13, only because its lump sum for cooling takes the discomfort of the same house. The Bbio stays. Of the readings that the judge confirmed, 44 with at least 80 % go down to a medium doubt. The others stay high. The judges were AI agents with the same pages and probably the same blind spots, so their agreement is no proof.

**A last reading of what was corrected.** Sixteen components had texts that were corrected after their trial and that nobody had read since. Four fresh reviewers found 11 of 12 planted errors. The one missed was a removed reading of tank-thermostat (which-losses). Among the real findings: the energy of a tank for both uses in an hour without a demand now counts as hot water, and a condition that refused a legal hour is gone.

**A second outsider.** After the 23 corrections another AI agent got the folder without results and programs and built six years in about 17 minutes. All 26,438 cases passed. Five of the six first results agree with ours to 1e-12, once the rounded summer discomfort in our data is taken into account. For the home with a buffer tank it had followed two links that only their text forbids, so losses of the tank counted twice. It found and corrected that without knowing our result. It noted six guesses, of which two change the Cep of the cooled home (by 0.16 and 0.04).

**Heat modules in each flat.** Three components for sheet 16.8. The trial found 5 of 5 planted errors, and two blind judges read every choice that departs from the print. Two choices rest on 56 to 70 % and keep a doubt. A winter day and a summer day of four invented flats close for the heat asked. The method itself does not close for the water in the pipes: the entered flows carry more heat than the losses. Its default coefficients for the heating exchanger give no result below about 5.5 kW per module, which an ordinary new flat needs.

**A heat pump in the ventilation unit.** Two components for homes that are heated by the fresh air (sheet 16.18), and one more kind of machine in sheet 8.23. The trial found 5 of 5 planted errors, and two blind judges agreed with all 17 choices put to them. They would also limit the air that leaves the exchanger, which as we calculate it can be colder than outdoors. That is impossible, so the heat that passes now has a limit in all three components with this exchanger: no more than the stale air has to give. No year has such a unit, so no total moved.

**What the second outsider had to guess.** Its worst trap was a link that only a sentence forbade. The field `only_with` now names the arrangement in which a link holds, for 93 inputs in 35 components, and `arrangements.yaml` explains the 24 words. Without the field on the tank losses our own Rust program makes the same error as the outsider, down to its DH of 522.97. Conditions that change by the hour still stand in words only, and most of the 24 words are not true of any house that we calculate, so for those only the notation is tested. The other guesses are answered in the text, among them the pivot for cooling (that of the heating, p. 808).

**Heaters that take turns.** Two components complete the control of heaters in sheet 8.17: heaters of which only as many run as are needed, and the warnings that a cooler is too weak. The trial found 5 of 5 planted errors. In three winter days of an invented block with three boilers, what is asked equals what is given plus what is owed in every hour, with each of the three ways of dividing the work. Seven choices rest on 57 to 78 %. The least sure is the limit at which one heater more or less runs: we keep the print, but another equation and a figure point the other way.

**A block of flats, the first building with two groups.** Two programs calculated its years, each finished before its writer saw the other. The Cep differed by 0.7, and one cause made all of it: no component gave the flow of the water that comes back from the loop into the tank. Our own program had taken cold water, against our own chosen reading. With the same water, 1012 hourly results agreed within 4e-11. The flow has a formula now, but that part was not found blind. The block also showed eight gaps that no single house could show. The worst was a missing `serves`, through which the hot water could ask for the heat of the rooms: Cep 116 for 88. We also switched each word of `only_with` on and off. Two of them, when forgotten, change the result without stopping the program. One now stops it, the other is described in YEAR.md.

**A tank with a second heater.** Four components, and changes in three, for a backup heater inside the tank, in a second tank, or behind it (sheet 9.14). The trials found 10 of 10 planted errors, two of them only weakly. On a winter day of an invented building the heat of all three arrangements closes in every hour. The two thermostats had changed after the first trial and were first left out of it. We held them back until they had a program written from the new text and a trial of their own.

**The effects measured again.** After the corrections of 24 December every option was calculated again in the three houses. The largest doubt about the summer is gone: whether blinds answer to hot days outside the cooling season made 288 to 344 degree-hours, and now next to nothing, because every group has a cooling season in Th-D. Three strong doubts still change a yearly result by 1 % or more: the unit of the sun's height in the formula for its light, dry or moist air, and the design temperature of shared pipes. Four components for tanks and loops changed after the measurement.

**A loop kept warm by a tank of heating water.** One component, and changes in four, for the common block of flats in which the tank never touches the water of the taps (sheet 9.12). The trial found 5 of 5 planted errors. A winter day of an invented building closes, with an exchanger and with a coil, and the pump counts once. Two choices are weak: how long the pump runs in an hour without a draw (60 to 62 % sure), and whether a tank with a coil has that pump at all, on which the two judges disagree.

**Cooling from water and soil.** Five components: machines that give their heat to ground water, soil, a water loop or a cooling tower, and the water loop in the ground that warms or cools the fresh air (sheets 8.23, 8.26 and 6.9). The trials found 15 of 15 planted errors. On a summer day of an invented home the cold and the electricity equal the heat that leaves, and the water of the loop gains what the air loses. For the power with warm ground water two passages contradict each other: a rule of 1 % per degree, which we follow, and a printed 1.10.

**A separate heater behind a tank of heating water.** Two components, for a plate exchanger and for a coil (sheet 9.12). The trial found 5 of 5 planted errors, and the review also found real ones: a missing reading and three wrong citations. A winter day closes for both. One equation sets a volume equal to a flow (Eq. 1917). We take the time in which the water that is asked runs through, because with a whole hour the tank gives more heat than is asked. The number of passes through a coil is less sure (68 to 75 %), and one new reading has not been judged by anyone else.

**A plate exchanger between a tank and the heating.** Two components for sheet 9.11. The trial found 5 of 5 planted errors, and the review led to one more reading and the correction of a false sentence. On one question the judges disagree: how long lukewarm water runs, where Eq. 1846 sets a volume equal to a flow. We answer as for the same equation for hot water (1917), and mark a strong doubt. The front also found a wrong sentence in its own earlier part: a tank behind a plate exchanger loses 0.2 % more heat than is counted, because the pages use two densities of water.

**A second reading of the changes.** An agent compared every text and link that had changed in the last night with the official pages. It found 46 faults in 30 components. About ten were links through which a program would get a wrong value, none, or the same one twice, mostly for boilers and tanks that serve two purposes. No test had shown them, because none of our homes has such equipment, and the checks of the format do not see whether a link means the right thing. So links that no home uses are the least certain part of this specification. The part that was merged on the morning of 24 December still had these faults.

**Three buildings to follow the links.** After those faults we invented three buildings with a boiler: one tank for heating and hot water, a tank for the heating with hot water made directly, and two heaters in cascade on a tank with a backup. For 44 links we wrote down by hand what they should give, and a program followed them. 15 were wrong, also after the second reading. In one hour a boiler was asked for 12 kWh, not 8, because the heat of its tank counted for two services. All 44 are right now. So reading finds part of such faults, and following a building finds more. No equipment of the last days has been followed this way yet, apart from what the example homes have.

**Cooling with the ground without a machine.** Five components for sheets 8.30 and 8.31. The trials found 15 of 15 planted errors. On a summer day the cold that the rooms, the floor and the pipes take equals the heat that goes into the ground. The sheets leave much open: eight choices rest on 60 to 80 % and keep a strong doubt. A judge also changed an earlier choice: five pages say that stronger ventilation runs with the pump of a ground-water loop, and it does so now.

**Buildings on paper.** Following the links is now a test of the specification itself. A file in `buildings/` describes an invented building and says for its deciding inputs which result they must take, and `tools/follow.py` compares. Run on the version before the corrections, it finds the same 15 wrong links. Then came ten more buildings, among them solar tanks, a wood stove, heat modules, a heat network and panels. Three readers who had not seen the links wrote the sources from the official pages. Of 691 links 14 more were wrong, and none is now. The heat of the electric element in a solar tank had been taken for that of the sun, and losses of tanks in the flats counted twice.

It is not all independent: 75 of the 691 sources were written or changed by the agent that knew the links. Another 550 inputs that leave a choice have no written source and are not checked. And for a few questions the readers found no answer in the pages, such as where the recoverable half of the losses of a heat module goes (p. 1521).

**Machines that make heat and electricity.** Three components for sheet 8.21. The trial found 5 of 5 planted errors. On an invented winter day the fuel equals the heat, the electricity and the losses in every hour, and the electricity counts once. The front divided the fuel between heating and hot water by the heat of each, against a clear equation (1224). We went back to the print: that division changes no total, so an odd result is not an impossible one. A strong doubt stays.

**Gas absorption heat pumps.** Five components for sheet 8.24. The trial found 5 of 5 planted errors, and two readers of the 837 printed table numbers had no difference. A winter day closes: the gas and the heat from outside equal the heat given. Eight readings and doubts were added after the trial, and nobody else has judged them yet. The least sure choices are which temperature is tested against the limits, and a constant in the default losses that is probably a misprint and is kept (Eq. 1365).

**Units that recirculate air, and heat pumps on a water loop.** Five components for sheets 16.18 and 8.15. The two trials found 4 of 5 planted errors each. Both misses were a deleted reading: the reviewer did not notice that a question which the text leaves open was no longer asked. So a missing reading is harder to see than a wrong formula, and other components may lack some. The review did find a real error: the machines on the loop cooled when a group asked for heat in the cooling season. As printed, the balance of the loop takes heat away with its minus sign, which asks the heater for a negative amount, and we use its size. Winter, summer and an April day with heating and cooling at once close. Two buildings on paper were added; their sources were written by the front that made the links.

**CO₂ heat pumps for hot water.** One component for sheet 16.5, because the rest of the sheet repeats the electric heat pump. The trial found 5 of 5 planted errors. What matters most is a link: this machine reads its table at the temperature of the cold water and not of the tank. In one winter hour that is 3.2 instead of 4.6 kWh of electricity. Two choices about cells that nobody measured split the readers two to one and keep a strong doubt.

**Heat pumps on extracted air for heating and hot water.** Four components for sheets 16.6 and 16.7; the hour itself is that of the electric heat pump. The trial found 4 of 5 planted errors. The miss was again a deleted reading, as in the two trials before. So this is what our reviews see worst, and we now look for missing readings with readers who get only the pages. Nothing on the sheet limits the heat taken from the air: with default data 120 m³/h would be cooled from 20 to about −13 °C, so results can be too good.

**Every choice in the older buildings has a source now.** Blind readers wrote about 625 sources that were missing, and again the 75 that the agent who knew the links had written. About 100 others were not read blind for that very input: the agent filled them in from the same rule elsewhere, or from the links. The test now compares about 1,700 links in 18 buildings. This showed links that were missing or counted twice: a home with two generations counted the heater of its hot water loop twice, and a stove, a gas radiator and a heat network were missing from the sum of several heaters. A new building with two groups tests how a generation shares each kind of energy. The formulas and the results of our homes do not change.

**Looking for questions that we do not ask.** Blind readers got only the pages of 16 sheets and listed every place where two programmers could differ. On their own they named 258 of the 284 readings that we have in 20 components, 91 %: misprints 22 of 22, wording 51 of 54, silences 103 of 114, contradictions 82 of 94. About 12 of the 26 that they missed rest on pages outside their sheet. They also found six questions that we did not ask. If readers and we missed things independently, less than one more would be missing here. That is too hopeful: both miss the same kind, a contradiction with a distant page. This method says little about those, nor about the components that were not read. We go on with 25 more.

**The area for hot water changes.** One of our choices was wrong. Page 19 says for houses and for flats that the hot water follows from the habitable area, and our reason for counting halls and stairs did not mention that page. Two new blind judges chose the flats alone (66 and 77 % sure). With 10 % of circulation, flats of 60 m² now have 3.7 % fewer adults for the hot water. In our invented homes both areas are the same, so their results do not change.

**Heat pumps with a gas engine.** Five components for sheet 8.25. The trial found 5 of 5 planted errors, and all 167 table values equal those of an independent reader. On a summer day gas, electricity, heat and source balance. On a winter day they do not: the sheet sets the heat from outside to 0 when the machine gives less heat than the gas holds, so 10.6 of 310 kWh of gas goes nowhere. We follow the print and say so. No page says who takes the heat of the engine for hot water.

**The absorption machines judged after all.** Two blind judges read the choices that nobody had judged. They differ from us on four points, which are corrected: the power at rest counts once per machine, the load in one line is limited to 1, and two choices about which data belong to a machine without measured electricity or at high temperature. The new buildings on paper showed three wrong links, one of them older: a tank for the rooms only took the heat that a heat pump makes for hot water. In the 20 buildings 1,896 links are compared now.

**What the readers of the buildings could not find.** A tank for both services asks its boiler for hot water all year: a new reading, both judges agree. Whether the losses of heat modules count as those of the shared pipes, of which 60 % warms the flats, divides three judges two to one. We changed our choice and mark a strong doubt. For the power of a boiler that serves as backup in a tank the pages print no formula, and that stays open.

**Compact units that heat, cool and make hot water.** Two components for sheet 16.19. The trial found 5 of 5 planted errors, among them two deleted readings, the kind that three trials before had missed. What changed: the reviewer first wrote from the pages alone a list of 150 places where two programmers could differ, and only then opened our text. The list had 18 of our first 19 readings, and five that we lacked. So every trial now begins with such a list. Two choices are weak: whether the cold of the hot water counts in an hour that hot water fills, and whether outdoor air is added in every hour with hot water.

**A second round for questions that we do not ask.** Blind readers saw only the pages of a sheet and listed every place where two programmers could differ. Over 26 more components they named 227 of our 257 readings (88 %; 90 % over both rounds): 22 of 23 misprints, 48 of 51 wordings, 89 of 100 silences, 68 of 83 contradictions. A second task, searching the whole document for the same quantities, found about 14 of the 30 that were missed, so both together reach about 94 %. A second reader of the same pages found nothing new. In these components one reading was missing, one option was wrongly called absent from the text, and one page against a choice was not cited. No formula changed. What may still be missing is mostly a silence, or a contradiction with a page far away or with another document.

**A correction with a side effect.** The missing reading is about our own correction of the area for hot water. The link carried the smaller area, without halls and stairs, on to the default length of the pipes, which follows from the whole area. With 10 % of halls that made the losses of the pipes a tenth too low. Our homes have no halls, so no test could show it.

**Shared heating with a tank in each home.** One component for sheet 16.17, which turns such a network into two ordinary generations. The trial found 5 of 5 planted errors, and the list that the reviewer wrote first led to eight more readings. As printed, a share of the year counts twice (Eqs. 3173 and 3175) and the losses of the pipes inside count twice, so we repair both. The least sure choice: printed, the water comes back at 45 °C from a loop that it entered at 36.7 °C.

**A house with a wood stove, electric radiators, solar hot water and panels.** Two programs calculated its years, one by extending our Rust program and one in Python that had seen neither that program nor its results. They agreed at the first comparison: Cep 89.99, 503.5 degree-hours, and 1159 results in each of the 8760 hours. Neither program was changed. Heat, tank, wood and electricity balance over the year. The house file told both a few things, such as which emitter belongs to which generation, so this shows that the parts fit and not that a reading is right.

The house showed a trap. If the electric radiators are added to the water pipes of the stove's group, the Cep is 188.80 and nothing is refused. Only a sentence says which emitters share a network. That becomes a field that a program can follow.

**Heat pumps around a tank of cold and warm water.** Nine components for sheet 16.21, in which one machine warms the tank from the air and a second with CO₂ takes its heat from the tank. The two trials found 4 of 5 planted errors each. Both misses were again a deleted reading; these trials ran before every review began with a blind list. As printed, the second machine takes water from the wrong zone and the tank gains 21 kWh from nothing in one hour of our example, so we take zone 1 (judges 93 and 90 % sure). Three choices are weak, among them which use bears the electricity of an hour without a demand.

**Our own choices compared with each other.** A third search covered 26 components of common equipment. The readers saw only the official text and named 175 of our 239 readings (73 %). For the 13 components counted by kind (112 of 154): misprints 15 of 16, wording 28 of 34, contradictions 21 of 31, gaps 48 of 73. So about a third of the gaps and contradictions would go unnoticed by one reader. One question was missing.

Comparing all 2,149 chosen options for pairs that clash in one home found more: two choices that change a result, two open questions, and seven outdated or conflicting texts. In a home that is aired through a veranda the air now enters as warm as the veranda, not as outdoor air. That is a close call (57 and 60 % sure). In flats with heat modules and a cascade the last heater does not count during a restart. The area for hot water, whose side effect shortened the pipes, is now two inputs. None of our homes has this equipment, so their results stay.

**Fresh air warmed under solar panels.** Six components for sheet 16.20. The trial found 5 of 5 planted errors, and the list that the reviewer wrote first had 43 of our 48 readings. The sheet leaves much open. The largest question: a pretended heater stands for the heat of the sun, and no page says whether its electricity or gas counts. We say no (62 and 73 % sure), because otherwise an electric house gains nothing. Most cases of the independent reader follow options that we did not choose, so those options are checked better than ours. No year of such a home was calculated.

**A heat pump as the backup of a tank.** One component for sheet 16.16, because only its electric element is new. The trial found 5 of 5 planted errors, one of them thinly: a deleted question was named only in passing. Two blind judges chose as we do on all 19 questions, five of them about the tanks in each home that nobody had judged before. Page 1691 prints a night "after 23 h and before 5 h", which no hour can be, and we read "or" as Eq. 1811 has it.

**Components whose words disagree.** Six agents, one per family and one for the new components, looked for pairs of components whose prose disagrees. We had planted 11 such contradictions in their copy, and they found 9. They also found about 23 real ones, none of them in a formula. The worst was a missing link: a home with natural or hybrid ducts got no air through them, and nothing refused it. By their estimate its heating came out 10 to 20 kWh/m² too low. A fan of low pressure was missing from the consumption, and the electricity of the fan of a wood stove could be counted twice. In the invented homes nothing changes, because they do not have this equipment or joined it rightly. With 9 of 11 found, a few more probably remain.

**A water heater on the return of a floor heating.** Four components for sheet 16.12. The trial found 5 of 5 planted errors, and the list that the reviewer wrote first had 32 of our 35 readings. In one choice we go against both blind judges: Table 390 prints 0.90 for the power with water at 35 °C (87 and 60 % sure), and we take 1.10. The rule on p. 758 gives 1.10, the rest of the table follows that rule, and the copy of the table on p. 1799 prints it. The same number stands in the table for ground water, where two other judges had chosen the rule, so both components give one answer. The doubt is marked high. No year was calculated with this machine.

**Results that nobody takes.** A new check, prose_links.py, compares what components say about each other with their links, and lists every result without a taker. About 670 of 1,890 results had none. Most were right: final results, or steps inside a component. But cooling with the ground did not reach the balance of the rooms, and a tank that keeps a loop warm did not reach the totals of the tank. The words were right and the links were missing, so no formula changed. The check also finds the ducts that got no air. In the same round three agents compared 138 pairs of components from other families than before. They found all 12 planted contradictions (9 of 11 the round before) and four real ones, none in a formula. A home with hybrid ducts is now described on paper. Its sources were written blind, and 6 of its 25 links were wrong before the ducts were linked.

**Windows that warm fresh air.** Two components for sheet 16.1. The trial found 4 of 5 planted errors. The miss was a citation moved to the next page. A fresh reviewer read the corrections made after the trial, there and in the solar air heating of 16.20, and found real errors in both: among them a property that was false in 8 of 20,000 invented hours, and an option with a temperature from another flow. No result changed. Since then a fresh reviewer reads the corrections after every trial, and not only the first version. One rule for a network without air has no second program.

**A water heater on its own solar panels.** Two components for sheet 16.22, which repeats the panel formulas of 12.3 with their misprints, so the component for solar panels is used again. The trial found 5 of 5 planted errors. The judges changed two of our drafts: the limits on p. 1818 hold for the whole building, and outside them there is no valid result. The largest doubt is which part of the tank the panels warm. We take the lowest, like a solar loop (both judges 63 % sure), although p. 1818 names the outlet first. On invented winter days that choice moves the backup by about 3 %. A fresh reviewer of the corrections asked for eight more, none in a formula. For sheet 16.12 two judges confirmed five more readings and voted against one: a warning about the data stops the calculation with us, and they see only a message.

**A second reading of older sheets.** The sheets on solar tanks for several homes and on two makes of heat pump were reviewed before we began with a blind list, and no second reader had seen them. Now fresh readers wrote 429 questions from the pages alone. Six had no answer with us, and all six became readings, judged by two blind judges who agreed each time. One default was missing: the loss of a solar tank (Table 283), 2.77 W/K for 300 litres where the nearest value we offered gives 4.03. Of 676 values that the readers calculated, 668 agreed at once, and the other eight had that missing table as their cause. The matching of the questions was done by one agent. Two of the six are close calls that can matter for blocks of flats with shared collectors.

**A third outsider.** An AI agent that had only this folder, without our yearly program and with the results taken out, wrote its own program in JavaScript. All 37,402 written cases passed at the first run. Of the six homes five gave our Cep at once, and so did the Bbio and every DH. The sixth, `cooled`, gave 89.296 instead of 88.692: `house-cooled.json` replaces a value that `house.json` also gives for every window, and nothing said which one wins. No balance and no error showed it. Only the counts of hours in YEAR.md did. We had missed a few numbers when we took the results out: the Cep of `buffer` and `flats` could still be read, so those two are weaker evidence. The outsider trusts the components, and says that the joining of a new building is not reliable yet.

**Hybrid heat pumps, electric and gas.** Two components for sheet 16.4, whose rules have no equation numbers. The machine itself is a heat pump and a boiler that exist here already. The trial found 5 of 5 planted errors, and the list that the reviewer wrote first had all 14 readings of that time. Two blind judges chose as we do on all 14. The largest finding: the page prints 2 for the case in which one of two limits is enough, and with that number the boiler would never take over. We follow the words. No year was calculated with this machine.

**Rules in words became words of the format.** The home with the stove had shown a trap: with its electric radiators on the water network the Cep is 188.8 instead of 90.0, and nothing refused it, because only a sentence said which emitters share a network. The same kind of sentence stood in more places: which tank a loop warms, which taps a system serves, which networks belong to a group, whether a backup stands inside the tank. Each is now a word of `only_with` that is asked of every emitter, tank or network, so a program can check it. The check refuses "the link is for ..." without such a word. No formula and no result changed.

**The checks had become the bottleneck:** six to nine minutes for check.py. Most of it was reading the same YAML files again, the rest exact arithmetic on values that had not changed. Both are gone, and check.py takes about a minute, or half a minute over three processes. It checks as much as before: the outputs, the exact values and the 2,584 planted faults found are the same.
