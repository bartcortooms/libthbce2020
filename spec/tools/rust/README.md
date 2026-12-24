# The specification as a Rust program

`gen.py` turns every component of `spec/components` into a Rust module. It is written from [FORMAT.md](../../FORMAT.md) alone and knows no component by name. The program then calculates the years of the invented house in [YEAR.md](../../YEAR.md): the Bbio, the energy use with two water heaters, the summer comfort, and [four more homes](../../YEAR.md#four-more-homes): with cooling, with a tank for the heating, a small block of flats with two groups, and a house with a pellet stove, a solar water heater and solar panels.

It needs Python 3 with PyYAML and **a Rust compiler** (`rustc`, 2021 edition). It uses no crates and nothing else of this repository needs it.

```sh
spec/tools/rust/run.sh       # after any change of the specification
```

This translates everything again, compiles what changed, and compares it with the specification: every written case of every component, the eight years with `expected.json`, `expected-cep.json`, `expected-dh.json` and `expected-homes.json`, the `DH` that six of them take with six more summer years, and what `year.rs` gives by itself with `given.json`. Then `order.py` compares the order of the calculations, the source of every value and the counts of `checks.json`. It ends with an error if anything differs. The first time takes a few minutes, and all of it stays under 1 GB of memory. All it makes is in `build/`.

- **A result was meant to change:** renew the `expected` files too.
- **A component is new in the year, or asks for a new value:** `year.rs` or the house must follow, and `given.json` if `year.rs` gives it. The error names the component and the input.

```sh
cd spec/tools/rust
build/thbce year dh build/data/dh                                                    # one year
build/thbce year dh build/data/dh summer-degree-hours.end-or-mean=mean               # with another option, or several
build/thbce year dh build/data/dh rows=outdoor-climate.T_e,window-opening@w0.Rouv_b  # and these results of every hour
build/thbce year dh build/data/dh order                                              # every calculation of every hour, in order, and every value taken from the data
build/thbce year dh build/data/dh given                                              # what year.rs gives by itself, and which values of the data nothing took
build/thbce year flats build/data/flats links                                        # which result each input takes
python3 effects.py ../.. build/thbce build/data dh base heavy                        # what every option does, for two houses. Minutes
```

| File | What it holds |
| --- | --- |
| `gen.py`, `support.rs` | The generator, and what its modules share: the arithmetic and the form of a component. An operation without a result, such as a division by 0, is a refusal |
| `build.sh` | Compiles the modules in small libraries, one after the other, and then the program. rustc needs memory for a whole library at once, so this takes about 0.3 GB, also with more components. What did not change is used again. `../test_rust_build.py` tests that |
| `links.rs` | Finds each input by the fields of the component (`from`, `take`, `serves`, `only_with`, `run`, `step`, `collect`, `per`, `window`, `initial`), and knows from `how_often` whether a result may be older than this hour. Knows no component |
| `year.rs` | What no field says: the order, what is left out, first values that have only a name, rounding |
| `main.rs`, `data.py`, `check.py` | The command line, the data of a run, and the comparison |
| `effects.py`, `pairs.tsv`, `lacks.tsv` | The effect of each option on a result, options that only make sense together, and what the houses lack to reach an option |

## What it does not show

- **That a reading is right.** It calculates what the components say. If one misreads the text, so does this program.
- **That the order of the steps is right.** `year.rs` follows YEAR.md, and so do the other programs. `run.sh` does check that it is the order of `year/order.yaml`, which fits the links.
- **Anything about a real house or the official engine.** One invented house, invented weather, and no comparison with an official result.
- **Components outside these years.** Only their written cases are compared.
- **The effect of an option without a formula.** It is refused by name. `effects.py` lists it as not calculated: unknown, not zero.

Numbers are 64-bit floats, so a value exactly at a limit can fall on the other side. The summer year also stops if a small warmth, carried along without weather or people, grows threefold: that test and its limit are ours, not the method's.
