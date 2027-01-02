# How to read a component

A component is one calculation of the method, small enough to be read, implemented and tested alone. Each is a YAML file in `components/`.

**To implement one component,** read as far as [Functions](#functions), then [Units](#units), [Rounding](#rounding) and [Test cases](#test-cases). **To join several,** read also [How often](#how-often), [Links](#links) and [Time](#time), and then [YEAR.md](YEAR.md). The rules for writing a component are in [PROCESS.md](PROCESS.md).

## The parts of a component

| Key | Content |
| --- | --- |
| `source` | The official text: its name, the SHA-256 of the edition that was read, and the section. It may be another document than Annexe III. Pages and equation numbers refer to that document and edition. Other editions number them differently |
| `constants`, `inputs` | Named quantities, each with its unit. Your caller supplies the inputs. The value of a constant can be a fraction, such as `1/12` |
| `state` | Inputs that are results of an earlier time step. See [Time](#time) |
| `equations` | One formula per name, **in the order in which they can be calculated**. A formula uses only constants, inputs, state and names above it |
| `indexes`, `tables`, `functions` | Lists of elements, printed tables and formulas with arguments. See below. Only where needed |
| `from`, on an input or a state | Where the value comes from. See [Links](#links) |
| `how_often` | When the component runs. See [How often](#how-often) |
| `runs` | Only on a component that is calculated several times for the same hour, day or building, with other inputs: its runs, each with a name |
| `outputs` | The names whose values a test case checks |
| `readings` | Places where the text is unclear, incomplete or contradictory. `kind` is `error`, `contradiction`, `gap` or `wording`; [ISSUES.md](ISSUES.md) explains the kinds and leads to the lists of all of them. See [PROCESS.md](PROCESS.md#gaps) before you write one |
| `domain` | Conditions that must hold. Refuse anything outside them, never return a number. A condition can use a name from `equations`: check it as soon as that name is calculated, and the others first |
| `properties` | Statements that are true of every result, whatever the inputs |
| `accuracy` | How far a result may lie from the expected one. Its `basis` can also hold a rule for the caller about rounding, so read it |
| `version` | The last number rises when a formula, condition, value, unit, input or output changes, so when an implementation has to be looked at again. A text, a link or an `effect` does not raise it. The test cases name the version they belong to |

## A formula is printed first, then read

`is` holds the formula **as the official text prints it**, in the notation below. Where the text cannot be followed literally, a reading lists the options. Exactly one is `chosen`, with its reason and status. An option that has `sets` replaces the formulas it names. In an equation with `zero` and `between` (see below) a formula in `sets` replaces `zero`, and `between` stays. An option without `sets` that is not chosen says in `effect` what following it would mean:

| `effect` | Meaning |
| --- | --- |
| `as-printed` | Every `is` stays as it is. The chosen option has `sets`, this one has not |
| `none` | The results are the same. `says` gives the reason |
| `elsewhere` | The formulas here stay, the difference lies `in: caller` (other inputs) or `in:` the component or components named. A test case with this option has those inputs already: calculate it as it stands |
| `not-calculated` | This specification cannot calculate it. Do not offer it as a setting |

`with: { group-exchanges: { sign-of-the-cold-sky: signed } }` names options of other readings, here or in other components, that belong to this one: follow them together. One alone mixes two ways of reading the text, and its result can be nonsense. Take only the options named here, not those that they name in turn.

`in_2012` says what the previous official method, Th-BCE 2012 (arrêté du 30 avril 2013), prints at the same place. The 2020 text grew out of it. It is evidence of what the authors meant, not a rule for 2020.

`doubt` marks a choice that could reasonably change. It changes nothing in the calculation. [DOUBTS.md](DOUBTS.md) leads to all of them, with their effects, and [PROCESS.md](PROCESS.md#doubt) says when a reading gets one. [`questions.yaml`](questions.yaml) lists the questions on which several readings rest, so that they change together.

**To implement a component, start from every `is`, then apply the `sets` of each chosen option.** Two chosen options never replace the same formula. To follow another option, swap its `sets`. If it then sets a formula that the chosen option of another reading sets too, the reading that stands later in the file counts. If your implementation departs from a chosen option, say so by the name of the reading.

`eq` holds numbers only, as in `12, 14 to 16`. Words beside them go to `basis`, `table` or `section`. An equation that cites no equation number gives a `basis` instead: the text prints no such formula, and `is` holds ours.

## Notation

Formulas use ordinary infix notation, with the usual precedence:

- `+ - * /`, `**` for a power, and parentheses;
- `min(a, b, ...)`, `max(a, b, ...)`, `abs(x)`, `sqrt(x)`, `exp(x)` and the natural `log(x)`;
- `sin`, `cos`, `tan`, `asin`, `acos` and `atan`, always in radians, `pi()`, and `floor(x)`, the largest whole number not above `x`;
- `a if condition else b`, where only the branch that applies is evaluated;
- `< <= > >= == !=`, `and`, `or`, `not`. `and` and `or` stop as soon as the answer is known.

**An operation without a result is a refusal**, like a condition of `domain` that does not hold: a division by zero, a root or logarithm outside its range, a row that a table does not have, an empty cell, `max_over` of an empty list, a balance without a solution. Only what is evaluated counts, so a branch that does not apply refuses nothing.

An input that is missing, infinite or not a number is outside the domain of every component. This also holds for an input that has no effect with the choices made: it must be given, and every condition on it applies, unless the condition itself makes an exception. There is no assignment, loop or rounding. A name always means the number of its declared unit: `C_mq` in kJ/K is 16500, not 16500000.

### Lists

`indexes` names the kinds of element a component can have several of, for example `wall`. A quantity with `per: wall` holds one value for each wall, in the same order everywhere. A formula with `per: wall` is calculated for each wall, and sees the values of that wall. Elsewhere, only these functions can use such a quantity:

- `sum_over(wall, U * A)`, which is 0 without any wall;
- `max_over(wall, U)` and `min_over(wall, U)`, which need at least one;
- `count(wall)`;
- `distinct(age)`, true if no two values of the whole list `age` are equal.

A formula or condition with `per: wall` cannot contain `sum_over(wall, ...)`. The sum needs an equation of its own. It can contain `count(wall)`, which is always the length of the whole list.

### Choices and tables

A quantity whose unit is `choice` holds one of the words in its `one_of`. The words yes, no, on, off, true and false must be quoted there (`['yes', 'no']`), because YAML 1.1 readers turn them into booleans. They also occur without quotes, as names of options, in `chosen` and as keys of tables. So read the files without that rule (`BaseLoader` in PyYAML), or turn the booleans back. Compare it with a quoted word: `use == 'Th-D'`. `T53[inertia]` reads the entry of table `T53` for that choice, and `T[a, b]` reads a table with several keys, in the order of its `by`. There may be more than two. A number finds the key that is written the same way: 1 finds '1'.

An equation can have the unit `choice` too. Its formula then gives one of the words in its `one_of`, and a test case expects exactly that word.

### Functions

`functions` holds formulas with arguments. `of` gives the name and unit of each argument. A function sees its arguments and the constants, nothing else.

### How often

`how_often: { is: day, page: 554 }` says when a component runs, in one word:

| `is` | The component runs |
| --- | --- |
| `once` | Once, before anything uses it: before the first hour, or in it if an input comes from a component that runs every hour |
| `hour` | In every hour. This is the time step of the method, so it needs no reason |
| `day` | In the first hour of every day in UTC (`IHJ` = 1 in legal-time) |
| `day-at-nine` | Every day before the hour that starts at 9 h legal time (`Hleg_deb` = 9) |
| `month` | Once for each calendar month |
| `year-end` | Once, after the last hour |
| `called` | Whenever the component named in `by` needs it, for each value that it tries. `by: caller` is a search outside the components |

`page` is where the text says so. Without one, `because` gives the reason and starts with "Ours". A component runs that often for each thing that it describes, such as a wall, a group or a heater, and for each name in its `runs`: trial runs and draws from a tank are `runs` of the same hour. `how_to_use` says what the thing is, and in which calculations and hours the component is left out.

### Links

`from` names the component that calculates a value, always in the same unit:

- `from: legal-time` is its output of the same name.
- `from: group-heat-balance.theta_i_mean` is its output `theta_i_mean`, which has another name here.
- `run: without-power` says which of the `runs` of that component. If it has any, every link to it names one. Of a component without `runs` that is calculated once per service, `heating`, `cooling` and `hot-water` name the calculation for that service: the power at rest of a machine comes from its data for heating, also in the hours in which it makes hot water. `run: same` is the run with the name of the one being calculated here, or of the service if this component has no `runs`. `names: { co2-rooms: heating }` beside it says which run of the source that is where it has another name: the run `co2-rooms` here takes the run `heating` there. It holds for every source with `run: same` in that input, and a run that it does not name keeps its own name. `run: { tank-draw: draw-1 }` names one for each source. `run: { heat-pump-in-an-hour: { hot-water: makes-hot-water, heating: rooms-only } }` names several runs of a source, each with its word, or a list of words, as in `only_with`: read it as one source for each run, in this order.
- `from: [tank-totals, joule-generator, combustion-boiler]` names several components, and `take` says how many count. With `take: one` one of them gives the value, or the value of each element: of those that the project has for this service, heater, group or element, the first in the list. Here a tank comes before the heater in it. This holds between sources: a later one adds nothing for an element that an earlier one served. Results of one source all count. A thing and what is `part_of` it are one element, and so are a network and the emitters or rooms on it. The pipes to an air handling unit are always an element of their own. All other things are elements beside each other, each with its own first source: one network can take it from the pipes of the radiators and the next from those of an air handling unit. If an earlier source holds for some of the emitters on a network and a later one for the whole network, `tools/follow.py` refuses and names both. With `take: all` every source that the project has counts, joined in the order of the list, or added if `collect` says `sum`. `run` counts for those that have runs.
- `serves: { pipes-between-groups.Q_sys_ch: heating, tank-draw: [draw-1, draw-2] }` says in which `runs` of the component being calculated a source counts, written as in `from`. A source that is not named there serves every run, so `serves: {}`, which names none, says that **every source serves every run**. In a run that no source serves, `meaning` says what to take. A component without `runs` that is calculated once per service uses the words `heating`, `cooling` and `hot-water`. In one that is calculated once for a group or a house, the service is that of `id_fonction`, if all its elements have the same one. Take away the sources that do not serve the run first, and then let `take` choose.
- `only_with: makes-hot-water` says in which arrangement a link holds, in a word of [`arrangements.yaml`](arrangements.yaml). **Do not follow the link unless the word is true** of what is being calculated: this heater, tank, generation, group or building. Of a list, `[makes-hot-water, heater-without-a-tank]`, all words must be true. One word or list counts for all sources. `only_with: { combustion-boiler.Q_fou: main-heater }` gives it for each source, written as in `from`, and a source that is not named there holds in every arrangement. A link that does not hold does not count for `take`, and `meaning` says what to take instead, mostly 0 or an empty list. A condition that changes from hour to hour is no arrangement: it stands in `meaning` only.
- **A result belongs to the thing that it was calculated for:** a heater, a tank, a generation, a wall. Keep that with it, and take it only for the same thing. An electric heater of a room is no source for hot water, although the project has one. `run: hot-water` is the run of this same machine, and never that of another one that makes the hot water. If a link means another thing, its word in `arrangements.yaml` says so.
- An input of energy that another component calculates has a `from`. Words in `meaning` alone are refused: a program does not read them.
- If a project does not run the source, the value comes from the building, the weather or the scenarios. `only_with` says when a link holds only for some of those that run it.
- A value can also stand in the data of a building. A link that holds goes before it: [YEAR.md](YEAR.md#which-value-counts) has the whole order.
- A short name such as `b`, `z` or `V` belongs to its component. In another one it can mean something else, so keep a result under `component@thing/run.name` and never under its name alone. A component without `runs` can also be calculated twice for one machine, such as heat-pump-at-full-load for heating and for cooling. Each service then takes its own result.
- On an input, it is the result for the hour or day that is being calculated. On a state, it is the result of an earlier one, see [Time](#time). The component itself can be the source.
- Lists of the same index are joined element by element. An input with `per` whose source gives a single value takes one run of the source for each element: of each wall, each group or each hour.
- Otherwise `collect` says how: `{ own: group }` takes the element for which this component is calculated, `{ each: emitter }` all elements one after the other, and `{ sum: system }` their sum. Only those count that belong to what is being calculated: a network adds up its own emitters, not all of the group. A word in `only_with` says so, and is then asked of each element, such as `emitter-on-this-network`, `networks-of-this-group` or `machine-on-this-source`. **Where a sum or a list of all sources could take in a result of something else that stands in the same building, it has such a word.** Without one, take only what was calculated for this thing or for its parts. The word after `sum` is an index of the source, or what the source is calculated for. `{ sum: run }` adds up its runs, and then `run` is left out. With two words, as in `{ sum: emitter, each: group }`, each source follows the word whose index is its own: one that gives a value for each emitter is added up, one that gives a value for each group gives an element for each. `{ each: [gnr, group] }` does so for sources with one index or the other.

An input without `from` comes from the building, the weather or the scenarios, or from several components. Its `meaning` says which.

**An input with a conventional value must get that value.** The official tables print it in the column “Conv.”. Annexe II calls such a value « un paramètre de modélisation d’utilisation obligatoire, non modifiable » (§ 2.2, page numbered 18), so it is not a default that a project may replace. The `meaning` says so with the value and the words `by convention`, then the place: `0.5 by convention (Table 292, p. 1165)`. Where another page lets the user enter something else, the `meaning` names that page and writes `conventional value` instead.

### Buildings on paper

Each file in [`buildings/`](buildings) describes an invented building and says **which result an input must take there**. The sources are written by hand from the official pages. Nothing is calculated, so any program can be tested with them: a wrong source gives a plausible number and no error.

| Field | Meaning |
| --- | --- |
| `things` | What the building has: heaters, tanks, generations, the home itself. `is` describes it |
| `part_of`, `with` | What a thing belongs to, and what stands beside it. A heater is part of the tank that it warms. A result is taken from the thing itself, from what it is part of, from its own parts or from what stands beside it |
| `element` | `emitter` for a thing that is one emitter of heat of its group. A value with one number for each emitter then has an address for each of these things, and `with` names the network of each. A building without them has one network for all its emitters |
| `after` | The heater just before this one in a cascade |
| `words`, `words_for` | The words of [`arrangements.yaml`](arrangements.yaml) that are true of it, always or for one service only |
| `runs` | The components that are calculated for it: `all`, or the names of the runs. For a component without `runs`, the services for which it is calculated apart |
| `expected` | For an input the source or sources in `from`, or `nothing`, with the `page` that says so |
| `links_only` | For a file that is no whole building but tries some links: why. The rule that every energy has a source does not hold for it |
| `has_none`, `left_out` | Rows with `components`, `page` and `because`: what the building does not have, such as a car park, and what it may have but the file does not describe |

An address is `component@thing/run.name`. `tank-draw@tank/draw-1|draw-2.V_z` is the same input in two runs. In `from`:

- `nothing`: no component gives the value there. It is 0 or an empty list, or it comes from the project.
- `without-effect`: the value changes nothing there, so any source will do. It is not checked.
- `zero` beside `from` names sources that give exactly 0 there. A program may add them or not.
- `no_link: true` beside `from` says that the page gives this source and that the component has no link to it in this run, with the reason in `because`. Here a program must follow `from` and not the link.

What is calculated once for each kind of energy is a thing for each kind: the gas of a generation, with the boiler and the tank that report it under `with`, and its electricity.

**Words about a tank are asked of the tank,** also where its heater takes something: `rooms-only`, `hot-water-only`, `heating-draws-from-the-tank`, `backup-in-the-tank`, `four-equal-zones` and the two on solar tanks. `in-a-cascade` and `not-in-a-cascade` are asked of the generation, for each service (`words_for`): a generation with a tank is a cascade for the heating even with one heater. `main-heater` and `backup-heater` are asked of the heater, also where its tank takes something. So is `for-a-water-loop`, also where its generation takes something. `run-of-the-main-heater` follows from the run and is not listed here. `emitter-on-this-network`, `loop-of-this-tank` and the words for what belongs to a group, generation, network, source, space or zone follow from `part_of` and `with`.

Of a sum, or a list of all sources, without a word for what belongs, `tools/follow.py` takes every result that the building has. A unit test takes each such word away and asks that a building notices.

`tools/follow.py` follows the links of the components through these buildings and fails on a missing, wrong or double source. `--open` lists the inputs with a choice for which nobody has written the source. They are not checked.

**Every energy has a source.** For each input in Wh or W, also per m², that a component calculates during the year, a building file runs one of its sources, or says with a page why there is none: a line with `from: nothing`, or a row in `has_none` or `left_out` that names all components of the link. `follow.py` fails on any other, because a forgotten component leaves a year without that heat and no number shows it.

What a person enters, such as areas and nominal powers, is only counted, and `--nothing` lists it. An input without any `from` is not checked.

### Buildings with data

Some buildings also have every value and hours of results: [`year/buildings/`](year/buildings). Most of them have generations that no known home has. The others also have rooms of their own. `NAME.yaml` has the data, `NAME.json` the results. The things and links are those of `buildings/NAME.yaml`. Two programs, the second written from this folder without the results, agree on every value to 1e-6. That shows that the parts fit, not that a reading is right.

| Field | Meaning |
| --- | --- |
| `home`, `rooms` | The known home whose rooms, emitters, pipes, ventilation and taps this building has. `rooms` names the things here that stand for them, with their values and with the entries of `given.json` for that home. For every other thing nothing of the home counts, not its equipment, `not_there` or `given.json`. A result of the rooms stands at the thing whose `runs` name the component, otherwise at the last of `rooms` |
| `like` | Another building here of which this one is a copy with changes. A table in this file is added to that of the other, row by row. A list goes on after the other list. Any other value takes the place of the other. `building` then still names the file on paper with the equipment, and `buildings/NAME.yaml` has the sources of what is new |
| `changed` | Beside `like`: values that the other building has in `data` and this one has otherwise, in rows as in `data`, with the same `at` and `component` as there. `null` takes a value away, so that the link or a rule counts |
| `runs`, `things` | Components and things beside those of `buildings/NAME.yaml`. A table of a machine is a thing of its own for each use, because a machine has several |
| `order` | As in [`order.yaml`](year/order.yaml), for the equipment. The steps of the home come first: of `once` those without an @ and without `for`, except what the building lists itself, and of `hour` all that stand before `extract-fan`. `midnight` stands where the home has season-of-a-generation and running-season-of-a-group. Everything else of the home is left out, `end` too. `ahead` stays, because restart-of-heating needs it. `without` takes away one more step |
| `given` | Rules that come before the links, as in `given.json`. See below |
| `data` | Values with their `source`: a page, or `invented`. The address `at` is a thing, or thing/run. The names in `rooms` stand for each other in an address. One number for an input with `per` holds for every element, as in the house files. A value here comes before every value of the home, for the rooms too An emitter that is a thing of its own has rows of its own, each value a number and no list. In a list with one value for each emitter these stand in the order of the things |
| `house`, `timetables` | Files with the building itself, in the form of [`house.json`](year/house.json) and [`scenarios.json`](year/scenarios.json), in place of these two. Nothing of the known home counts then, except the order of its steps, the entries of `given.json` that name its year, and the weather. For the summer comfort that is the weather with the hot spell of [`house-dh.json`](year/house-dh.json). A table of the timetables with `rooms` has one timetable for each kind of room, in the order of `Rat_loc` |
| `groups` | In the file of `house`: a zone with several groups, two to ten. Each has its `name`, which is that of its thing in `buildings/NAME.yaml`, its `walls`, `bridges` and `windows`, and under `house` the values that are its own. Both files have the groups in the same order. What stands beside `groups` belongs to all. An input with `per: group` of a calculation for the zone or building has one number for each group, in this order, and `SU_gr` and `SHAB_gr` stand in both places |
| `calculations` | One `home`, `order`, `given`, `hours` and `checks` for each of `Th-B`, `Th-D` and `Th-C`, in the order in which they run. The other fields hold for all. `NAME.json` then has the results under `calculations` too. In the Bbio the building has no equipment, and all steps of the home stay but its `end` |
| `in` | In a row of `given` or `data`: the calculations for which it holds. Without it, all |
| `instead` | In `order`: calculations that take the place of a step of the home, there where it stands. With an address, `step@group`, it holds for that group only. An empty list takes the step away |
| `without` | Beside `order`: calculations of `buildings/NAME.yaml` that this one does not make, such as a year without cooling. No link sees them, so an input with several sources takes the next one |
| `hours`, `checks` | Which hours the results show, and what is counted over the year, with the rules of [`checks.json`](year/checks.json) |

In a formula of `given`, `[component@thing/run.name]` is a result of this hour. `[tank-zones@tank.name]`, without the run, is what the last run left. A result with one number for each heater or group is a list, also if there is one: `[name][0]` is its first number. With the name of an emitter, `[component@emitter.name]`, it is the number of that emitter. **A list is never equal to a number,** so `[name] == 1` is false without a warning in most languages. **Where the data give a word for each element of a list,** as `poste` does, a rule names the results in that order. The order of the links means nothing. `all_of` makes one list, `year('…')` is the sum over the year and `hours('…')` has its 8760 values. `own([…])` is the number of this group in a list with one for each group. `ahead('zone-schedules.…')` has the 8760 values of a timetable, known before the first hour, and `total(…)` and `highest(…)` are the sum and the largest of a list. `of('Th-D', '…')` is a result at the end of the year of a calculation that ran before.

| Key in `given` | Meaning |
| --- | --- |
| `is` | The value |
| `first_pass` | The value for the first of two calculations of a step in one hour. In the second one the links count: if two hold, the one that stands first in `from`. The second result is the one that others take |
| `all_0`, `if` | This calculation is left out in an hour in which `if` is true, and all its results are 0 |
| `not_from`, `because` | A source that this building has, and that a rule or a number of the known home rightly keeps away, with the reason. There it changes nothing, and without it `tools/join.py` refuses. It also takes away a link of the known home to this source, such as that of the hot water pipes to a sunspace through which none runs |
| `for`, `takes` | For every link of this calculation the source is the thing or run named here, whatever the words of `only_with` say |

**A rule of the known home can hide what the building has.** In `given.json` the air that enters the rooms comes through leaks, inlets and windows, because the known homes only draw air out. In a home with a unit that also blows air in, that rule leaves this air out. Every heat balance still closes, and in one home the Cep was 11 too low. So `tools/join.py` refuses if an entry of `given.json` for a known home, a number in its files or a step of its order wins over a source that the building has. The building then gives the input itself, with `is` or in `data`, or says with `not_from` why the source does not count. This holds too if a word of `only_with` is missing in the building. For a number or a step it is asked only if the source is a machine and not the rooms.

**In a building with several groups three kinds of list look alike.** A list with one number for each group may ask for the number of this group (`collect: { own: group }`), for all of them, or for one sum for each group (`{ sum: system }` in a calculation for the zone). A result that shares something out, such as `Rat_surf_dess_ch` of losses-of-the-shared-heating-pipes, has the shares of all groups. Their sum is 1. Where the text adds up “the networks of this group”, a rule with `own` names its share.

**The air of the hall is one more flow** into a group that takes it, in all three calculations. In the Bbio it comes after the air of the system. If it is left out, nothing stops.

In the results `start` has every input that comes from an earlier hour, `standing` what was calculated earlier in the day and still holds, and `expected` the calculations of the hour in their order, those of the equipment with their inputs. So an hour can be tested alone. Only `age` of long-heat-storage is not in `start`: it is 1, 2, 3 and so on, in the order of `theta_mq_past`, the newest first. A sum over runs of the hour before stands in `start` as one number, so such an hour does not test how it is made. An input with `per: hour` at the end of the year has 8760 values, also without a rule.

**First compare the heat of each tank:** what the heaters give it in the year is what it gives plus its losses, here within 4 kWh. If the state of tank-zones is taken from the run `heating` alone, the Cep of the boiler is 26.7 instead of 82.9, while the heat asked and given still agree. **Then the heating:** given and asked are equal. With `[hors_compte] == 1`, without `[0]`, the tank gives 7145 kWh where 4505 are asked, and the Cep is 108.3.

**A buffer space reaches only the walls, bridges and windows that lie at it.** opaque-walls and thermal-bridges run once for all walls, with a list, and no link says which element lies at the space. So `given` has a rule for each list, with the factor of the space in one place and 1 in the others, and the same for the sums that the space takes. Without such a rule the 1 of the file of the house would stay, and the space would change nothing. `join.py --sources` refuses that. It also asks for a word on every other window and on the pipes, of which the space could be the surroundings.

**In a building that stands empty at night also follow the air and the water vapour:** in every hour what the unit blows in, what it draws out and what passes the leaks add up to 0, and the humidity moves towards that of all air that enters.

**What changes the results of the office without a warning.** The effects are those on its own Bbio of 94.5, DH of 451 and Cep of 65.5.

| Mistake | Effect |
| --- | --- |
| 1000 W in the trial runs, which is 10 W/m² for the 100 m² of the known home. The office has 4800 W | Bbio +24.1, Cep +17.4 |
| The losses of the tank as 0, because the words main-heater and run-of-the-main-heater were looked for at the tank and not at its heater | Cep −6.3 |
| The draws 2 to 4 start from the tank of the hour before, not from the draw before | Cep −5.1 |
| The last 25 hours as in week 4 of December. They take week 1 of January, so an office that is closed at the end of December opens again for one day | Bbio −1.3, Cep −1.4 |
| `theta_op_1` of window-opening from the first element of `theta`, not from the one that its text names | Bbio +0.2, DH +10 |
| The period of adaptive comfort left at 0 | DH 0 |

**What changes the results of the pellet boiler with a combined solar tank without a warning.** Its own DH is 525.5 and its Cep 65.7. `tools/test_heat_and_facts.py` finds all of these in the buildings here, except the first. For another program or building they are worth a look.

| Mistake | Effect |
| --- | --- |
| In heat-of-several-heaters the heat stands in the order tank, boiler, and the energy in the order boiler, tank. A restart then leaves out the energy of the wrong one. `--sources` says it | Cep +0.5 |
| In a restart the boiler does not count for the rooms, and what it loses for them still warms them | Cep −0.1 |
| The boiler outside the heated volume, and its tank inside | DH −4, Cep +2.6 |
| The efficiency of pellets, and the type of a gas boiler | Cep −3.3 |
| Wood in the boiler, and gas in the list `energie` of cep-of-a-building | Cep the same, Cep,nr 65.7 instead of 14.7 |
| The words of `poste` in cep-of-a-building for the wood in the wrong order | Cep the same, but 2.8 for heating and 49.9 for hot water instead of 49.8 and 2.9 |
| 60 °C as the highest temperature at the solar loop, and 90 °C at its tank | DH −26, Cep +2.5 |
| 60 °C as the highest temperature of the tank, and 90 °C at its solar loop | DH −22, Cep +3.6 |

The same tests follow the heat through every tank, in each hour of the results: each run starts from what the run before it left, and what comes in less the losses is what the tank holds more. In this order hot water comes first, then the coil for the rooms, the sun and the boiler.

**What changes the results of the home with split units without a warning.** Its Cep is 74.00 and its DH 485.4. In every case the heat that is asked and given still agrees. `tools/test_heat_and_facts.py` finds the rows in another order in the buildings here, by comparing them with the table that the values come from. The wrong `id_type` is refused since version 0.3.3 of temperature-of-a-generation. For another program they are worth a look.

| Mistake | Effect |
| --- | --- |
| Each calculation of the tank starts from the end of the hour before | Cep −10.7. The balance of the tank shows it |
| `id_type` of temperature-of-a-generation is `water` for a generation that warms air. Refused now | Cep −6.4 |
| `Val_theta_aval` of heat-pump-at-full-load in ascending order, not in that of the rows of the table: for heating | Cep −5.7 |
| The same for hot water | Cep +4.4 |
| `Rat_t_ch` of the radiator in the bathroom is 0.6, as in the hall, although it is alone there | Cep −2.1 |
| No lowest temperature for the air that leaves the water heater | Cep −1.5 |
| `batterie` of cooling-coils-of-the-emitters is `none` or `modulated`, so the units dry nothing | Cep −0.9 |
| The type of emitter of the outdoor unit is that of fan coils | Cep −0.2 |
| heat-pump-extract-air-limit runs only once in the hour | Cep +0.2 |
| The exchanger does not know that its source is limited | Cep −0.03 |
| The losses of the tank also given as `phi_dec_vc_sto`, so that they warm the rooms twice | DH +9.4, Cep −0.8 |

So compare the temperatures and the COP of some hours too, not only the heat.

**What changes the results of the compact unit without a warning.** One machine in the ventilation warms and cools the fresh air and makes hot water. Its Cep is 74.12 and its DH 486.0.

| Mistake | Effect |
| --- | --- |
| The rules of the known home for air-entering-a-group stay. It only draws air out, so the air that this unit blows in never reaches the rooms. Ours had this until the second program found it | Cep −11.0, DH +6 |
| The fans of the first calculation of the hour, not `W_aux_v_gr_recalcule` | Cep −7.4 |
| The stale air of the first calculation at the machine | Cep −2.6 |
| The need of the rooms passed on, not `Q_sys_ch_recalcule` and `Q_sys_fr_recalcule` | Cep −1.6 |
| Hot water made from the stale air alone, without the outdoor air that the unit adds | Cep −1.1 |
| The cold that the hot water leaves does not serve the rooms | Cep +0.9 |
| `Q_cons` for tank-totals, not `Q_cons_sto`, so without the fan for the added air | Cep −0.8 |
| The unit is left out for cooling in every hour in which `appel` is 0 | Cep +0.6 |
| `R_fonctecs` for the heating from the element in the tank, not from the unit | Cep −0.4 |

**Follow the air into the heat balance too:** the flows of air-entering-a-group add up to the leaks, the inlets, the windows and what the unit blows in. The balance of the zone alone does not show the first mistake.

```sh
python3 spec/tools/join.py boiler-with-one-tank-for-both-services --hours      # its hours. Without --hours also the year, in two minutes or more
python3 spec/tools/join.py boiler-with-one-tank-for-both-services --sources    # where every input comes from, and what has no value or is used by nothing
```

### Time

A state holds the result of the hour before. `step` says so where it is another one: `2 hours`, `day` for the day before, or `run` for the last run made before this one, whenever that was. An input with `step: run` takes it from an earlier run too. It has an `initial` if there can be none.

**With `step: day` the result of the day before counts,** the one made on UTC day j − 1. If the source has already run today, its new result is not meant. [`joins.json`](year/joins.json) has a small case where that matters.

**With `step: run` the last run counts, whatever its name.** `run` beside it names only one such run, mostly the one that closes the hour before. So tank-zones starts its run draw-2 from draw-1, and draw-1 from `heating` of the hour before, although every link there says `run: heating`. It must be a run for the same thing: the same tank. If `heating` of the hour before is taken for every run, the water drawn is lost, and nothing stops. Such a link does not say which of the two comes first in the hour. The decisions of 9 h come before all that takes them: see [YEAR.md](YEAR.md#a-new-building).

`initial: { is: 50, because: note on p. 1092 }` gives the value in the first step. `is` is a number, a word of `one_of`, or a name such as `theta_i_first`, which your caller supplies. The same name in two components is the same value. `[]` is an empty list.

`window` on an index says which steps a list over time holds: `year`, `month`, `day-before`, `nine-to-nine` (from 9 h to 9 h), or `[-29, -1]`, the first and the last, counted from now.

### A value found by a balance

An equation can have `zero` and `between` instead of `is`. Its value is the number between the two ends for which `zero` is 0. For example:

```yaml
zero: DTLM - ecart_log(dT_e, dT_s)
between: [0 * dT_e, theta_in_prim_ECS - theta_cw]
direction: falls
solvable: DTLM < DTLM_max or Q_2nd_total == 0
```

Check `solvable` first, and refuse if it does not hold. If it does, there is exactly one solution, and `because` says why. From the first end to the second, `zero` `rises` from negative to positive, or `falls`. An end can be the solution itself. Rounding can then put `zero` on the wrong side at that end: the solution is that end, not a refusal. **How to find it is your choice.** `accuracy` says how close you must come.

## Units

Every name has a unit, and the units of every formula are checked, including the scale: adding W to kW is an error. `degC` marks a temperature and `K` a difference. Both count as kelvins in the check, so it cannot tell them apart. The `shift` properties do that.

## Rounding

Page 16 of the Annexe says: « Les résultats de calculs, intermédiaires ou finaux, doivent être fournis arrondis avec un chiffre après la virgule ». We take *fournis* to mean the results that a program shows or hands over. **Nothing is rounded inside a calculation.** The other reading, rounding every step to one decimal, cannot work: an hourly share of 0.028 would become 0, and so would the water it stands for. The text does not say how to round a half. No test case is rounded. One exception: the Th-Bat rules say (pp. 209 and 223) that the factors for fixed slats must be rounded to 0.05, so there it is a step of the method.

## Properties

- `true`: this condition holds.
- `zero`: this expression is zero, up to rounding, for every admissible input.
- `shift`: adding `by` to each input in `of` adds `by` to every output, or to those in `outputs`. The other outputs do not change.
- `scale`: multiplying each input in `of` by `by` leaves every output unchanged, except those in `grows`, which are multiplied too, by `grows_by` if it is given.
- `rises`: adding `by` to each input in `of` never lowers an output, or one of those in `outputs`.

In the last three, all inputs in `of` change at the same time, in every element.

`true` and `when` hold in exact arithmetic. With floating-point numbers two sides that are equal can come out in the wrong order: allow a difference of 1e-12 of the largest value. YAML 1.1 readers also turn the key `true` into a boolean: look for both.

A property with `when` applies only if that condition holds, and one with `per` to each element for which it holds.

They come from physics or algebra and not from the formulas, so they can reveal an error in the specification itself. Test them on your implementation with random inputs.

## Test cases

`vectors/<component>.json` holds cases with plain numbers. The numbers may differ by `absolute`, or by `absolute` times the largest value of that output where that is above 1 and `relative` is true. `given` holds the inputs and state, `expect` the outputs. `intermediate`, where present, helps to find an error and is not a requirement. A case whose `expect` is `refused` lies outside the domain. A case with `readings` uses those options instead of the chosen ones. You may skip it.

### The questions implementers asked

- **Nearly equal numbers.** Domain conditions compare exactly, on the numbers as given. Just beside an excluded value a formula can lose digits. Where that matters, `accuracy` says so. No test case depends on it. The same holds for a comparison with a limit that is itself calculated: in ordinary floating-point arithmetic 19.9 − 1 − 2 − 1 is not equal to 15.9. A value exactly at such a limit can then fall on the other side. In the cases random-99, random-115 and random-132 of ceiling-fans this can change `Qv_hysteresis`, `Qv_plafonne` and `Qv_regle` in `intermediate`. That is no error: what they `expect` stays the same. `tools/compare.py` counts these random cases apart.
- **An empty list** is allowed unless a condition excludes it. All lists of one index have the same length. Refuse them otherwise.
- **An input that a choice makes irrelevant** must still be a finite number, or a word it allows. Its other conditions apply unless they say otherwise.
- **How a case reaches your program**, and what it does with an unknown name or an empty line, is up to you. For `tools/compare.py`: one case per line, as `name=value` separated by spaces, lists with commas. Answer each line with the outputs in the same form, or with `refused`.

`origin` says what agreement shows:

| Origin | Where the numbers come from | What agreement shows |
| --- | --- | --- |
| `independent-reading` | Worked from the official pages by someone who saw neither this specification nor any implementation | The specification and that reader understood the text alike |
| `evaluator` | The formulas of the component, in exact arithmetic (`tools/thspec.py`) | Your implementation follows the specification. Nothing about whether the specification is right |

Neither shows agreement with the official calculation engine.
