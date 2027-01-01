# How a component is made

**Everyone in these steps is an AI agent:** the author, the readers, the reviewer and the judges. Each starts without the notes of the others. They are language models of one family, so they can share a blind spot, and no step removes that. A review by an engineer would add what this process cannot.

Each step finds errors that the others miss. The [journal](JOURNAL.md) gives the measurements. A component that skipped a step says so in [STATUS.md](STATUS.md).

1. **Draft.** Take one calculation with clear inputs and outputs, usually one sheet of the text. Read its **page images**: extracted text garbles formulas. Store every formula as printed, then name each problem as a reading. An implementation may help to find problems. It is never the source of a formula.
2. **Read blind.** Someone who sees only the official pages writes down the same formulas, lists everything unclear, and works cases in exact arithmetic for each possible reading. They see neither the draft nor any code. Resolve every difference, or list it as open. Their cases enter the test file with the origin `independent-reading`.
3. **Check by machine.** `check.py` for units, order, citations and properties. Write properties from physics or algebra, not from the formulas. Then run `mutate.py`, and add a property or a case for each planted error that goes unnoticed, or say why not. For < and <= that takes a case exactly on the limit, in numbers without rounding, or a reason under `AT_THE_LIMIT` in the sampler. Compare every limit in `domain` with the formulas that supply the input: a sensible limit can refuse a value that the method produces.
4. **Review.** Someone who has not seen the code compares every statement with the pages: formulas, meanings, citations, claims made in readings. They list every ambiguity they see before they open the component, and then answer each item of that list: where the component states it, or that it does not. An item that can change a result needs a reading that asks this question. A mention in passing does not count: four of the six questions that reviewers missed were mentioned somewhere.
5. **Implement blind.** Someone who sees only the format guide, the component and a few cases writes a program and notes every question. A question is a gap in the component. Compare with `compare.py`.
6. **Compare** with an existing implementation, and explain every difference. Never change a value to make them agree.
7. **Compare with earlier notes** on the same calculation, after the blind reading and never before. A note is a lead: only the official page decides.

## When equipment is added

Units, ranges and a balance over one component do not show a link to the wrong heater. In the first three buildings on paper 15 of 44 sources were wrong, and no other check had seen it. So describe a building with the new equipment in [`buildings/`](FORMAT.md#buildings-on-paper), with things, runs and words. Give the output of `tools/follow.py BUILDING --questions` to someone who has not seen the links, and let them write the sources from the official pages. Then run `tools/follow.py`. Never copy a source from what the tool prints.

Then run `tools/prose_links.py`. It lists each result that nobody takes, and each sentence that sends a result somewhere without a link. That is heat, air or electricity that a program loses without an error. Add the link, or a line with the reason in `tools/prose_links.yaml`. No line is a reason by itself: first look for the input that should have it. `tools/how_many.py` checks that the number of equal machines or tanks (`R_dim`, `Nb_assembl`) comes in once between one machine and the building. `tools/how_many.yaml` names what is for one.

**A reason must hold by itself.** Somebody reads it with only its page and the description of the building. In one reading of all reasons, a third had a weak reason or a wrong page, nearly always by one of these:

- The page has the formula or the sentence, not a page near it, and is of the same case: with or without a cascade, for a zone or a building, for pipes with water or a fictitious network.
- It names what this building has, and says which case holds. “Each fuel, if there is any” or “no hot water, or it comes from a tank” says neither.
- It does not lean on another line, as “the same for zone 2” does.
- Where the page is silent, open or prints something else, it names our reading and the component that has it. An empty `because` is for a page that says it plainly.
- In `left_out` it says what would come on top. What the building surely lacks goes in `has_none`.

Use a line for a heater, because new kinds of heaters join the links, and a row for a thing that the building lacks altogether. What a person enters, such as areas and nominal powers, is only counted, and `--nothing` lists it. An input without any `from` is not checked.

## Proofs

The tests show that a formula behaves for the inputs that somebody tried. [`tools/prove.py`](tools/prove.py) asks for **all** allowed inputs. It turns the formulas into questions for Z3, a program that decides whether a set of conditions can be true together.

```sh
python3 -m pip install --target <folder> z3-solver     # only for this. No other tool and no check on GitHub needs it
PYTHONPATH=<folder> python3 spec/tools/prove.py season-of-the-day --list
```

It asks whether every division, root, logarithm and row of a table has a result, whether an allowed input reaches every branch, whether a case holds only where two sides are equal, whether each condition of `domain` refuses something that the others allow, and whether each property holds. It asks for every combination of the options of the readings, and otherwise for the chosen ones.

| Answer | Meaning |
| --- | --- |
| `proved` | It holds for every allowed input, within the limits below. For a branch, option or condition: an example is known |
| `finding` | A branch that nothing reaches, or a condition that the others imply. That is no error by itself. It can be a printed formula that a reading replaces |
| `counterexample` | An allowed input for which it fails. `tools/thspec.py` calculated it and it fails there too |
| `not proved` | Not decided in the time, or not translated. **It says nothing**, also not that something is wrong |

**What a proof does not say:**

- **It is about exact real numbers.** A program calculates with floating point, and rounding is outside every proof.
- It covers lists of 1 to 3 elements, or as many as the component needs up to 12. A component that needs more, such as one over the days of a year, is not proved at all. A property whose `when` is never true with such lists counts as not proved.
- `exp`, `log`, `sin`, powers with a fraction and `floor` are unknown functions of which only true facts are used. So a proof holds for the real ones, but many true sentences about them are not proved.
- It is about one component and our formulas. Whether we read the official text rightly, no proof can say.

A counterexample is a question to a person. It is one of three: a fault of ours, a gap or contradiction in the printed text, or an input that `domain` allows and that cannot exist. **No reading changes because of a proof:** only the text decides. For the third kind add the condition, with its reason, after you have compared it with the formulas that supply the input.

[PROOFS.md](PROOFS.md) says what it found on all components, and how many planted errors it misses. Run it on a component after its formulas or its `domain` changed. `tools/test_prove.py` plants errors in copies of components (`--planted 6`) and keeps a list of untrue sentences that must never come out as proved.

## When a component departs from the print

The formula is followed as the current edition prints it. A departure needs one of three reasons, and `because` gives it in words:

- **A.** Another official passage contradicts the print. A definition counts if it and the formula cannot both be true.
- **B.** The print cannot be calculated: a name without a value, a circle, a division by zero in ordinary use, a case that is missing, a sign or bracket that makes no formula.
- **C.** The print breaks the units or the conservation of mass or energy, or gives an impossible quantity: a negative area, an efficiency above 1, a temperature that runs away.

Go no further from the print than the reason reaches: where it does not hold, the print stands. A result that is strange but possible is no reason. Neither are: it looks like a copying slip, the purpose can hardly be this, another line has it differently, the edition of 2012 alone, agreement with a program, or a small effect. They can be named beside a reason, not in place of it. Where the print is not clear, choosing one way to read it is no departure. Say then that it is a choice.

## When a choice could change

Give a reading a `doubt` when evidence for another option is found, and only then. [Doubt](#doubt) says which level it gets. If the same question decides other readings, add them to [questions.yaml](questions.yaml). To change an answer, change all its members together, or say under `otherwise` why one stays. Then run `tools/doubts.py`. The effects come from `tools/option_effects.py`. Measure again after the version of a component has changed.

## How to write a gap, an error and a doubt

### Gaps

A `gap` says in public that an official text leaves something out. It is one only after a search of the whole document, Annexe II and the Th-Bat rules included, and not of the sheet alone:

1. by the symbol, in every spelling that the text uses, also in the tables of symbols
2. by the words for the thing and for the case, in French
3. in the sheets that calculate the same for another machine, and in those that give or take the value.

Name in `because` the passages that bear on the question, with their pages, also those that speak against the choice. If a passage answers the question, the reading is `wording`, and `status` names the passage. If another passage says something else, it is a `contradiction`. A formula that gives an answer without a condition is an answer too. Where the text settles only a part, `status` says what stays open, and does not use the word settled. `check.py` refuses a gap that calls itself settled.

An `error` needs a result that cannot be right when the print is followed. A misprint on which no result depends, or a wrong unit in a table whose formulas are right, is `wording`.

### Doubt

A reading has a `doubt` only if there is evidence for another option. Most have none: that nobody has given an official answer is not a doubt.

```yaml
doubt:
  level: high
  sign: conflict
  would_choose: cooling-season-only
  against: 'Pages 989 and 999 let fans run in the cooling season only, without an exception for summer comfort.'
```

`against` gives the strongest evidence for the option `would_choose`, with its page. `sign` says what kind of evidence it is, and `level` follows from it. First leave out every option that cannot be calculated, breaks the units or the conservation of energy, gives the same results, follows a plain slip of the print (a sum that never empties, a condition that is never true), or is ruled out by an official answer. Then take the first line that fits:

| `sign` | `level` | When |
| --- | --- | --- |
| `second-reader` | `high` | A second reader chose the other option, or the reading calls our choice uncertain while a passage points to the other |
| `probable-misprint` | `high` | We follow the print, and the reading says why something else was probably meant |
| `conflict` | `high` | A direct passage in force says the other option, and at most one says ours |
| `judged-again` | `medium` | It was `high` by one of the lines above. A judge who saw only the question, the options in random order and the pages then chose as we do, at least 80 % sure |
| `outvoted` | `medium` | A direct passage in force says the other option, but two or more separate ones say ours |
| `medium-confidence` | `medium` | The reading states medium confidence |
| `inferred-both-ways` | `medium` | No direct passage for either. One in force elsewhere points to the other option |
| `other-document` | `medium` | Nothing in force points to either. The method of 2012 or the report of the expert group of 2019 points to the other |

*In force* is Annexe III, the other annexes, the Th-Bat rules and the answers and guides of the ministry. *Direct* means about this very quantity in this very case. A direct passage for ours, with only an inference or an older document against it, is no doubt. The size of the effect plays no part in the level. What a program does is never evidence for a doubt.

### Questions that several readings share

[`questions.yaml`](questions.yaml) lists questions on which several readings rest, so that they change together. `answers` are the possible answers, `follows` the one that we follow, and `members` says which option of each reading belongs to which answer. A member whose chosen option is another one says why under `otherwise`. An answer that a member leaves out has no option there. A question with one member says in plain words what that reading asks.

[DOUBTS.md](DOUBTS.md) puts doubts, questions and measured effects together. The effects are in `year/effects.json`, with every option in three houses, and in `year/effects-doubts.json`, with only the options of a doubt in seven more buildings. `tools/option_effects.py` measures both. It looks at the Bbio, the Cep and the DH. A 0 there means that the option changes something in the house and no result of the year. `other-result` means that another result changes, `not-used` that nothing in the house takes what changes, and `not-reached` that the option changes nothing in its own component. For the four buildings of `year/buildings` only the result itself is compared, so a 0 there can also be `other-result` or `not-used`.

## Rules for the text of a component

- Quote only what is needed to make a point. Refer to the page instead. The official documents are not copied here.
- What is inferred from the results of the official engine does not belong in a component.
- A status says who confirmed a reading and where. Without that it is *No official answer known*.
- A unit that the text gives wrongly is a reading, not a silent correction.
