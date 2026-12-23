# How a component is made

Each step finds errors that the others miss. The [journal](JOURNAL.md) gives the measurements. A component that skipped a step says so in [STATUS.md](STATUS.md).

1. **Draft.** Take one calculation with clear inputs and outputs, usually one sheet of the text. Read its **page images**: extracted text garbles formulas. Store every formula as printed, then name each problem as a reading. An implementation may help to find problems. It is never the source of a formula.
2. **Read blind.** Someone who sees only the official pages writes down the same formulas, lists everything unclear, and works cases in exact arithmetic for each possible reading. They see neither the draft nor any code. Resolve every difference, or list it as open. Their cases enter the test file with the origin `independent-reading`.
3. **Check by machine.** `check.py` for units, order, citations and properties. Write properties from physics or algebra, not from the formulas. Then run `mutate.py --list`, and add a property or a case for each planted error that goes unnoticed, or say why not. For < and <= that takes a case exactly on the limit, in numbers without rounding, or a reason under `AT_THE_LIMIT` in the sampler. Compare every limit in `domain` with the formulas that supply the input: a sensible limit can refuse a value that the method produces.
4. **Review.** Someone who has not seen the code compares every statement with the pages: formulas, meanings, citations, claims made in readings. They list every ambiguity they see before they open the component, and then answer each item of that list: where the component states it, or that it does not. An item that can change a result needs a reading that asks this question. A mention in passing does not count: four of the six questions that reviewers missed were mentioned somewhere.
5. **Implement blind.** Someone who sees only the format guide, the component and a few cases writes a program and notes every question. A question is a gap in the component. Compare with `compare.py`.
6. **Compare** with an existing implementation, and explain every difference. Never change a value to make them agree.
7. **Compare with earlier notes** on the same calculation, after the blind reading and never before. A note is a lead: only the official page decides.

## Rules for the text of a component

- Quote only what is needed to make a point. Refer to the page instead. The official documents are not copied here.
- What is inferred from the results of the official engine does not belong in a component.
- A status says who confirmed a reading and where. Without that it is *No official answer known*.
- A unit that the text gives wrongly is a reading, not a silent correction.
