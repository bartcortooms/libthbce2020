# How a component is made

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

## When a component departs from the print

The formula is followed as the current edition prints it. A departure needs one of three reasons, and `because` gives it in words:

- **A.** Another official passage contradicts the print. A definition counts if it and the formula cannot both be true.
- **B.** The print cannot be calculated: a name without a value, a circle, a division by zero in ordinary use, a case that is missing, a sign or bracket that makes no formula.
- **C.** The print breaks the units or the conservation of mass or energy, or gives an impossible quantity: a negative area, an efficiency above 1, a temperature that runs away.

Go no further from the print than the reason reaches: where it does not hold, the print stands. A result that is strange but possible is no reason. Neither are: it looks like a copying slip, the purpose can hardly be this, another line has it differently, the edition of 2012 alone, agreement with a program, or a small effect. They can be named beside a reason, not in place of it. Where the print is not clear, choosing one way to read it is no departure. Say then that it is a choice.

## When a choice could change

Give a reading a `doubt` when evidence for another option is found, and only then. [FORMAT.md](FORMAT.md#doubt) says which level it gets. If the same question decides other readings, add them to [questions.yaml](questions.yaml). To change an answer, change all its members together, or say under `otherwise` why one stays. Then run `tools/doubts.py`. The effects come from `tools/option_effects.py`. Measure again after the version of a component has changed.

## Rules for the text of a component

- Quote only what is needed to make a point. Refer to the page instead. The official documents are not copied here.
- What is inferred from the results of the official engine does not belong in a component.
- A status says who confirmed a reading and where. Without that it is *No official answer known*.
- A unit that the text gives wrongly is a reading, not a silent correction.
