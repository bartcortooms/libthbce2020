# Th-BCE 2020, written to be implemented

A specification of the French energy method for new buildings, one calculation at a time, that belongs to no program. Each part can be read beside the official text, implemented in any language and tested alone.

**It is unfinished and unofficial.** [The state of each component](STATUS.md) says what is written and how it was checked. Agreement with it is no proof of agreement with the official calculation engine, nor of compliance. The arrêté du 4 août 2021 and its annexes remain the authority. [Sources](../docs/sources.md) says where to read them.

- **To see how much of the method is written,** read the [coverage](COVERAGE.md), sheet by sheet.
- **To implement a component,** read [FORMAT.md](FORMAT.md) and one file of [`components/`](components). Then test with its file in [`vectors/`](vectors).
- **To join them into a whole year,** for the Bbio, the energy use (Cep) or the summer comfort (DH), read [YEAR.md](YEAR.md). It comes with an invented house, invented weather and the expected results. A [Rust program](tools/rust) made from the components calculates all three.
- **To check that your program joins them rightly,** also for equipment that the invented house does not have, use the [buildings on paper](FORMAT.md#buildings-on-paper).
- **To check or add one,** read [PROCESS.md](PROCESS.md).
- **To see where the official text is wrong or unclear,** read the [list of problems](ISSUES.md).
- **To see which of our choices could reasonably change,** and how much that matters, read the [list of doubts](DOUBTS.md).
- **To know why it is made this way,** and what failed, read the [journal](JOURNAL.md).

## The text and the official engine

This describes the published text, not the calculation engine that the CSTB makes for the ministry and that approved software uses. **Expect different results in places.** We have not measured how many or how large.

- A few printed formulas cannot be calculated, so any program has to do something else there. The engine does not say what.
- We follow a clear printed formula even where we suspect a misprint, unless another official passage contradicts it, it cannot be calculated, or its result is impossible. The engine may have the correction and not the text, or an error of its own.
- The ministry lists the [versions of the engine](https://rt-re-batiment.developpement-durable.gouv.fr/gestion-des-versions-du-moteur-de-calcul-th-bce-a688.html), without saying what changed in the calculation. We found no public list of corrections to the text (searched on 23 December 2026).

So "correct by this specification" means faithful to the text as we read it. To come closer to the engine, try the other options of the readings. Which of them the engine follows is a separate question: the answer belongs in a list beside this specification, with the evidence for each option, and does not change a component. That list does not exist yet. [Validation](../docs/validation.md#known-differences-from-the-regulatory-engine) has the differences that we know or suspect for the library in this repository.

## Readings

Where the official text is unclear or contradicts itself, a component says so in a named *reading*, with the options, our choice and its reason. If you know an official answer, open an issue with the name of the reading.

The tools need Python 3 with `pyyaml` and `mpmath`:

```sh
python3 spec/tools/check.py                          # units, order, citations and properties
python3 spec/tools/check.py --jobs 3                 # the same, over three processes. vectors.py --check takes it too
python3 spec/tools/compare.py COMPONENT --random 1000 -- ./your-program
python3 spec/tools/mutate.py COMPONENT --jobs 4      # which planted errors would go unnoticed
python3 spec/tools/mutate.py COMPONENT --comparisons # only < for <= and > for >=, much faster
python3 spec/tools/chain.py                          # the components of a group together
python3 spec/tools/follow.py                         # which result each input takes, in buildings on paper
python3 spec/tools/prose_links.py                    # results that nobody takes, and words that promise a link that is not there
python3 spec/tools/how_many.py                       # a number of equal machines or tanks that is forgotten or counts twice
python3 spec/tools/year.py                           # the invented year, in about 12 seconds
python3 spec/tools/order.py                          # the order of the known years, against the links. --year Y --hour H writes one hour out
python3 spec/tools/join.py NAME                      # a building of year/buildings: its three hours and its year, compared with the results
python3 spec/tools/values.py                         # which value counts where a name stands in several places
python3 spec/tools/doubts.py                         # writes DOUBTS.md: where a choice could change
python3 -m unittest discover -s spec/tools
```
