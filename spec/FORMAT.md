# How to read a component

A component is one calculation of the method, small enough to be read, implemented and tested alone. Each is a YAML file in `components/`. This page is all you need to implement one, in any language.

## The parts of a component

| Key | Content |
| --- | --- |
| `source` | The official text: its name, the SHA-256 of the edition that was read, and the section. It may be another document than Annexe III. Pages and equation numbers refer to that document and edition. Other editions number them differently |
| `constants`, `inputs` | Named quantities, each with its unit. Your caller supplies the inputs |
| `state` | Inputs that are results of the previous time step. `initial` says what is known about the first value |
| `equations` | One formula per name, **in the order in which they can be calculated**. A formula uses only constants, inputs, state and names above it |
| `indexes`, `tables`, `functions` | Lists of elements, printed tables and formulas with arguments. See below. Only where needed |
| `from`, on an input or a state | Where the value comes from. See [Links](#links) |
| `runs` | Only on a component that is calculated several times for the same hour, day or building, with other inputs: its runs, each with a name |
| `outputs` | The names whose values a test case checks |
| `readings` | Places where the text is unclear, incomplete or contradictory. `kind` is `error`, `contradiction`, `gap` or `wording`; [ISSUES.md](ISSUES.md) lists them all and explains the kinds |
| `domain` | Conditions that must hold. Refuse anything outside them, never return a number. A condition can use a name from `equations`: check it as soon as that name is calculated, and the others first |
| `properties` | Statements that are true of every result, whatever the inputs |
| `accuracy` | How far a result may lie from the expected one |

## A formula is printed first, then read

`is` holds the formula **as the official text prints it**, in the notation below. Where the text cannot be followed literally, a reading lists the options. Exactly one is `chosen`, with its reason and status. An option that has `sets` replaces the formulas it names. An option without `sets` keeps the formulas as they are, or cannot be calculated here. Its text then says so.

`in_2012` says what the previous official method, Th-BCE 2012 (arrêté du 30 avril 2013), prints at the same place. The 2020 text grew out of it. It is evidence of what the authors meant, not a rule for 2020.

**To implement a component, start from every `is`, then apply the `sets` of each chosen option.** Two chosen options never replace the same formula. To follow another option, swap its `sets`. If it then sets a formula that the chosen option of another reading sets too, the reading that stands later in the file counts. If your implementation departs from a chosen option, say so by the name of the reading.

An equation that cites no equation number gives a `basis` instead: the text prints no such formula, and `is` holds ours.

## Notation

Formulas use ordinary infix notation, with the usual precedence:

- `+ - * /`, `**` for a power, and parentheses;
- `min(a, b, ...)`, `max(a, b, ...)`, `abs(x)`, `sqrt(x)`, `exp(x)` and the natural `log(x)`;
- `sin`, `cos`, `tan`, `asin`, `acos` and `atan`, always in radians, `pi()`, and `floor(x)`, the largest whole number not above `x`;
- `a if condition else b`, where only the branch that applies is evaluated;
- `< <= > >= == !=`, `and`, `or`, `not`.

An input that is missing, infinite or not a number is outside the domain of every component. This also holds for an input that has no effect with the choices made: it must be given, and every condition on it applies, unless the condition itself makes an exception. There is no assignment, loop or rounding. A name always means the number of its declared unit: `C_mq` in kJ/K is 16500, not 16500000.

### Lists

`indexes` names the kinds of element a component can have several of, for example `wall`. A quantity with `per: wall` holds one value for each wall, in the same order everywhere. A formula with `per: wall` is calculated for each wall, and sees the values of that wall. Elsewhere, only these functions can use such a quantity:

- `sum_over(wall, U * A)`, which is 0 without any wall;
- `max_over(wall, U)` and `min_over(wall, U)`, which need at least one;
- `count(wall)`.

A formula or condition with `per: wall` cannot contain `sum_over(wall, ...)`. The sum needs an equation of its own. It can contain `count(wall)`, which is always the length of the whole list.

### Choices and tables

A quantity whose unit is `choice` holds one of the words in its `one_of`. The words yes, no, on, off, true and false must be quoted there (`['yes', 'no']`), because YAML 1.1 readers turn them into booleans. Compare it with a quoted word: `use == 'Th-D'`. `T53[inertia]` reads the entry of table `T53` for that choice, and `T[a, b]` reads a table with several keys, in the order of its `by`. There may be more than two. A number finds the key that is written the same way: 1 finds '1'.

An equation can have the unit `choice` too. Its formula then gives one of the words in its `one_of`, and a test case expects exactly that word.

### Functions

`functions` holds formulas with arguments. `of` gives the name and unit of each argument. A function sees its arguments and the constants, nothing else.

### Links

`from` names the component that calculates a value, always in the same unit:

- `from: legal-time` is its output of the same name.
- `from: group-heat-balance.theta_i_mean` is its output `theta_i_mean`, which has another name here.
- `run: without-power` says which of the `runs` of that component. If it has any, every link to it names one.
- `from: [joule-generator, combustion-boiler.Q_fou_1]` names several components, of which a project has one, or one for each element: here one for each heater. `run` then counts for those that have runs.
- On an input, it is the result for the hour or day that is being calculated. On a state, it is the result of an earlier one: the one before, unless `meaning` says otherwise. The component itself can be the source.
- An input with `per` takes one result for each element: of each wall, each group or each hour.

An input without `from` comes from the building, the weather or the scenarios, or from several components. Its `meaning` says which.

### A value found by a balance

An equation can have `zero` and `between` instead of `is`. Its value is the number between the two ends for which `zero` is 0. `because` says why there is exactly one. **How to find it is your choice.** `accuracy` says how close you must come.

## Units

Every name has a unit, and the units of every formula are checked, including the scale: adding W to kW is an error. `degC` marks a temperature and `K` a difference. Both count as kelvins in the check, so it cannot tell them apart. The `shift` properties do that.

## Rounding

Page 16 of the Annexe says: « Les résultats de calculs, intermédiaires ou finaux, doivent être fournis arrondis avec un chiffre après la virgule ». We take *fournis* to mean the results that a program shows or hands over. **Nothing is rounded inside a calculation.** The other reading, rounding every step to one decimal, cannot work: an hourly share of 0.028 would become 0, and so would the water it stands for. The text does not say how to round a half. No test case is rounded.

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

- **Nearly equal numbers.** Domain conditions compare exactly, on the numbers as given. Just beside an excluded value a formula can lose digits. Where that matters, `accuracy` says so. No test case depends on it. The same holds for a comparison with a limit that is itself calculated: in ordinary floating-point arithmetic 19.9 − 1 − 2 − 1 is not equal to 15.9. A value exactly at such a limit can then fall on the other side. `tools/compare.py` counts these random cases apart.
- **An empty list** is allowed unless a condition excludes it. All lists of one index have the same length. Refuse them otherwise.
- **An input that a choice makes irrelevant** must still be a finite number, or a word it allows. Its other conditions apply unless they say otherwise.
- **How a case reaches your program**, and what it does with an unknown name or an empty line, is up to you. For `tools/compare.py`: one case per line, as `name=value` separated by spaces, lists with commas. Answer each line with the outputs in the same form, or with `refused`.

`origin` says what agreement shows:

| Origin | Where the numbers come from | What agreement shows |
| --- | --- | --- |
| `independent-reading` | Worked from the official pages by someone who saw neither this specification nor any implementation | The specification and that reader understood the text alike |
| `evaluator` | The formulas of the component, in exact arithmetic (`tools/thspec.py`) | Your implementation follows the specification. Nothing about whether the specification is right |

Neither shows agreement with the official calculation engine.
