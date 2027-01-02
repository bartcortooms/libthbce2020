# Th-BCE 2020, written to be implemented

Th-BCE 2020 is the official French method for the energy use and the summer comfort of new buildings. Its text, Annexe III of the arrêté du 4 août 2021, has about 1,850 pages. This folder has the same method in small parts. Each part is one calculation and is called a **component**: its formulas with units and page numbers, our choice where the text is unclear, and test cases. It belongs to no program. Anyone can read it beside the official text, implement it in any language and test it.

**It is unofficial, and AI agents wrote and checked it.** Agreement with it is no proof of agreement with the official calculation engine, nor of compliance. The arrêté and its annexes remain the authority. [Sources](../docs/sources.md) says where to read them.

## How finished is it?

**The writing is nearly done. What is missing is mostly proof that it is right.**

| Step | State |
| --- | --- |
| Write down every calculation | Nearly done. We know of one calculation without a component: the thermostat of a rare kind of hot water tank. [What is not there yet](COVERAGE.md#what-a-project-needs-that-is-not-there-yet) describes it, and what the official text itself leaves out |
| Check each component by itself against the pages | Done for nearly all, by AI agents. [STATUS.md](STATUS.md) has the exceptions |
| Join the components into the year of a building | Done for 17 invented buildings: houses and other homes, small blocks of flats, and offices. Not for a building with several zones, nor for much of the rarer equipment |
| Let someone calculate a new house with this folder alone | It works. An AI agent did it for one house, and in December 2026 a second calculator was written from this folder alone. The places where it found too little are now readings with their options, and [What must be known of a building](INPUTS.md) lists every input of an ordinary house. Not all questions are answered yet: [issue 245](https://github.com/bartcortooms/libthbce2020/issues/245) follows this |
| Settle the unclear places in the official text | Each has our choice and its reason. Many can only be settled by an official answer: [DOUBTS.md](DOUBTS.md) has those that matter most, and leads to the others |
| Have an engineer review it | Not started: [issue 248](https://github.com/bartcortooms/libthbce2020/issues/248) |
| Compare it with the official engine | Not done |

So you can build on it today and test each part. Do not expect that a result is the official one. What this rests on is [below](#what-is-checked-and-what-is-not).

## Where to start

**You write an engine**

1. Read [FORMAT.md](FORMAT.md). It says how to read a component.
2. Take one file of [`components/`](components), implement it, and test it with the file of the same name in [`vectors/`](vectors). [bbio-of-a-group](components/bbio-of-a-group.yaml) is a short one to begin with.
3. Join the components into a year with [YEAR.md](YEAR.md). It has an invented house and the expected results for the Bbio (needs), the Cep (energy use) and the DH (summer comfort).
4. For your own building, [INPUTS.md](INPUTS.md) lists what you must know, and who gives it: the project, the maker, a timetable, the weather file or the regulation.
5. For other equipment, [a new building](YEAR.md#a-new-building) says how to find the order. Check your links with the [buildings on paper](FORMAT.md#buildings-on-paper).

**You check one formula**

1. Find its page or sheet in the [coverage](COVERAGE.md). The row names the components.
2. Open the component beside the page. `is` has the formula as printed, and `readings` has each place where we chose, with the reason.
3. If you find a mistake or know an official answer, open an issue with the name of the component and of the reading. [PROCESS.md](PROCESS.md) says how a component is made and changed.

**You want to know whether it can be trusted**

1. Read the next section.
2. Read the first table of the [doubts](DOUBTS.md): the choices that are most likely wrong and that change a result.
3. Look up what matters to you in the [state of each component](STATUS.md) and in the [problems in the official text](ISSUES.md), which are listed by chapter of Annexe III. [Errors in the text](../docs/errors-in-the-text.md) is a short page with the errors that matter most. The [journal](JOURNAL.md) has what was tried and what failed.

## What is checked, and what is not

<!-- extent: written by tools/coverage.py -->
It has 359 components. They cite 2,856 of the 3,387 numbered equations of the Annexe, and most of the others repeat one of these or need no calculation. [COVERAGE.md](COVERAGE.md) goes through the sheets, and says [what is not there yet](COVERAGE.md#what-a-project-needs-that-is-not-there-yet).
<!-- end -->

| Question | Answer |
| --- | --- |
| Is every formula that of the text? | One AI agent wrote each component. For nearly all, a second one worked out cases from the official pages without seeing it, and a third compared it with the pages. That finds many mistakes, not all: [STATUS.md](STATUS.md) says what each component had |
| Can it be implemented from the text alone? | Yes, for nearly all components. Another agent wrote a program from each and got the same results |
| Do the parts fit together? | For the buildings that have a year: invented homes, one with a sunspace, one with venetian blinds and one with a water heater in its attic, a block of flats and two offices. For most of them, programs written apart from each other get the same yearly results. They share the components, so this shows nothing about a wrong reading. Most of the other equipment has no year yet |
| Are our choices right? | **Not known.** Where the text is unclear we chose, mostly without an official answer. [DOUBTS.md](DOUBTS.md) has the choices with evidence for another answer |
| Did an engineer check it? | **No review by a person is recorded.** All agents are language models of one family, so they can share a mistake |
| Does it give the results of the official engine? | **Not compared.** No result here has been set beside one of the engine |
| Is it the law of today? | It follows the edition of 19 March 2026. An order of 4 November 2026 changes the Annexe afterwards. It concerns only radiators with computers and changes no formula. The component for them follows it, see [STATUS.md](STATUS.md#the-edition) |

## The text and the official engine

This describes the published text, not the calculation engine that the CSTB makes for the ministry and that approved software uses. **Expect different results in places.** We have not measured how many or how large.

- A few printed formulas cannot be calculated, so any program has to do something else there. The engine does not say what.
- We follow a clear printed formula even where we suspect a misprint, unless another official passage contradicts it, it cannot be calculated, or its result is impossible. The engine may have the correction and not the text, or an error of its own.
- The ministry lists the [versions of the engine](https://rt-re-batiment.developpement-durable.gouv.fr/gestion-des-versions-du-moteur-de-calcul-th-bce-a688.html), without saying what changed in the calculation. We found no public list of corrections to the text (searched on 23 December 2026).

So "correct by this specification" means faithful to the text as we read it. To come closer to the engine, try the other options of the readings. Which of them the engine follows is a separate question: the answer belongs in a list beside this specification, with the evidence for each option, and does not change a component. That list is [Which readings do official results fit?](../docs/readings-and-results.md), and for most readings it says “not known”. [Validation](../docs/validation.md#known-differences-from-the-regulatory-engine) has the differences that we know or suspect for the library in this repository.

## Readings

Where the official text is unclear or contradicts itself, a component says so in a named *reading*, with the options, our choice and its reason. If you know an official answer, open an issue with the name of the reading.

## Tools

They need Python 3 with `pyyaml` and `mpmath`. To check your own program you need only the first two.

```sh
python3 spec/tools/compare.py COMPONENT --random 1000 -- ./your-program   # your program against the component
python3 spec/tools/join.py NAME                      # a building of year/buildings: its three hours and its year, compared with the results
python3 spec/tools/year.py                           # the Bbio of the invented house, in less than a minute
python3 spec/tools/order.py                          # the order of the known years, against the links. --year Y --hour H writes one hour out
python3 spec/tools/values.py                         # which value counts where a name stands in several places
python3 spec/tools/follow.py                         # which result each input takes, in buildings on paper
```

After a change of the specification:

```sh
python3 spec/tools/check.py                          # units, order, citations and properties. --jobs 3 takes three processes, also for vectors.py --check
python3 spec/tools/mutate.py COMPONENT --jobs 4      # which planted errors would go unnoticed
python3 spec/tools/mutate.py COMPONENT --comparisons # only < for <= and > for >=, much faster
python3 spec/tools/chain.py                          # the components of a group together
python3 spec/tools/prose_links.py                    # results that nobody takes, and words that promise a link that is not there
python3 spec/tools/how_many.py                       # a number of equal machines or tanks that is forgotten or counts twice
python3 spec/tools/coverage.py                       # writes the counts and tables of STATUS.md, COVERAGE.md and this page
python3 spec/tools/issues.py                         # writes ISSUES.md and the folder issues, divided by chapters.yaml
python3 spec/tools/inputs.py                         # writes the tables of INPUTS.md, and stops if inputs.yaml does not say who gives an input
python3 spec/tools/doubts.py                         # writes DOUBTS.md and the folder doubts, divided by chapters.yaml
python3 spec/tools/option_effects.py --help          # measures for it what another answer changes in a year. Hours
python3 -m unittest discover -s spec/tools
```

The [Rust program](tools/rust) translates every component by machine and calculates all known years.
