# Working on libthbce2020 and the Atelier

Read this first. It says what the project is for, so that a change can be judged against it. The details live in the documents it links to.

## What we are building

1. **A correct, independent implementation of Th-BCE 2020.** That is the ambition, and we are not there yet. The published method (Annexe III and the texts in [sources](docs/sources.md)) is the reference. Where we differ, or do not know, we say so in [validation](docs/validation.md) and [decisions](docs/decisions.md).
2. **A way to understand it.** The [Atelier](docs/studio.md) (`examples/studio`) is first of all a teaching tool: it shows how the regulation judges a house and where each figure comes from. Its pictures are its most valuable part and lead the page.
3. **Something easy to build on.** The library in `src/` has no runtime dependencies and runs in Node.js and in a browser. Others should be able to read it, check it, reuse it and extend it.
4. **Useful for every kind of building.** Today that is housing. The aim is every use that the method covers, in the library and in the Atelier. Offices come first ([issue 424](https://github.com/bartcortooms/libthbce2020/issues/424)). Do not build in that a zone is a home where the text does not say so.

It is not a certified engine. Nothing it shows may be read as proof of compliance, and lifecycle carbon and the preparation of a regulatory filing are out of scope.

## Who it is for

Mainly people building or buying a house in France who are curious and not engineers. Then students and juniors in the building trades. Thermal engineers are fewer, but they judge whether it is credible. Developers use the library. [PERSONAS.md](usability/PERSONAS.md) describes them: read it before changing anything a visitor sees, and say in the pull request which person and job the change serves.

## What to hold on to

For the Atelier, [Why the Atelier is the way it is](docs/studio-principles.md) gives the reasons in full, with what was tried and dropped. Read it before proposing a design.

- **Trust comes before convenience.** A wrong or unexplained figure costs more than a missing feature. Never tune a calculation to match an expected result. Never hide a known difference.
- **Everything can be verified.** Any figure can be followed to its formula, operands, legal reference and hourly values. A plain word such as “high insulation” shows the value the calculation uses. An RSEE study can be [opened](docs/rsee.md) and set beside the results of the tool that wrote it. The envelope of a house can be written as an RSEE too, without equipment.
- **In layers, so it does not overwhelm.** The picture and a plain sentence come first, for someone who has never heard of a U-value. Formulas and raw numbers are one step away, under the picture or behind a click. When both cannot fit, move the detail, do not delete it.
- **The words are true for every house the page can show.** A sentence that states a result or a cause is written from the calculated values. Otherwise it says less.
- **French first, then English**, in the same change.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/` | The library. `src/method/` follows the method; the rest is the public interface ([API](docs/api.md)) |
| `fast/` | [A second, faster calculation of the Bbio, DH and Cep](docs/fast.md) in Rust, compiled to WebAssembly. Experimental: the library is the reference |
| `examples/studio/`, `examples/studio.css` | The Atelier: TypeScript, with Preact for words and controls ([live.ts](examples/studio/live.ts)) and our own drawing for the pictures ([dom.ts](examples/studio/dom.ts)), built by `examples/build.js` into the website, which loads in pieces, and into one offline HTML file with everything |
| `tests/` | Tests of both. `tests/atelier.test.js` is the one for the page |
| `docs/` | Worked guides, interpretations, sources and known differences. [The list](docs/README.md) has every document: add a line for a new one |
| `layout/` | Browser checks of the built page |
| `usability/` | Personas and [Kibitzer](https://kibitzer.dev) studies with simulated visitors |

## Making a change

- `npm run studio` builds and serves the page. `npm run check` runs lint and every test, and is slow. The workflow shares the files out over parallel jobs ([share.js](tests/share.js)). When a pull request changes only the Atelier and documents, only the tests that touch those run ([about-page.js](tests/about-page.js)). When a pull request changes only `.md` files, only the tests that read documents run. After a merge the page that the pull request was checked with is published without a second check, if `main` has the same files. `npm run format` lays out the Atelier's code. After `npm run lab`, `npm run check:page` opens the built page in Chromium (`npx playwright install chromium-headless-shell` once).
- **Declarations:** `src/declaration-fields.ts` is generated from the types. Run `npm run fields` after changing a declaration.
- **Complexity:** lint refuses a function with a cyclomatic complexity above 20. Older functions above it are counted per file in `eslint-suppressions.json`. Do not raise those counts: split the function. After simplifying one, run `npm run lint:prune`.
- **Described house:** add each new part to the [combined house](examples/combined-house.json) and its [test](tests/combined-house.test.js).
- **Calculation:** cite the article or equation, record an interpretation (AMB) in the matching page of `docs/interpretations/` and run `npm run interpretations`, and add a test with an independently derived value.
- **An hour of the Bbio, DH or Cep:** `tests/fast.test.js`, `fast-dh.test.js` or `fast-cep.test.js` fails when a change leaves the fast calculation behind. [What to change](docs/fast.md#when-the-calculation-of-the-library-changes) names the file. After a change in `fast/engine`, run `npm run fast` and commit the file it writes.
- **A difference with a study or another program:** it says where to look, not what the text says. In this order:
  1. Check the import and the inputs. A value that is wrong or missing is the simplest cause.
  2. Compare the code with the [specification](spec/README.md), which was written from the official text alone. Where the code differs without a recorded reason, suspect the code.
  3. Where both agree, look for a doubt recorded in the specification. The library may take the other reading if the text supports it. Say why in an AMB entry, with the doubt.
  4. The specification does not change because of the difference. If it may be wrong, someone who has not seen the difference reads the pages again. Only what they find in the text can change it.
  5. Leave the [studies kept aside](docs/validation.md#studies-kept-aside) alone.
- **Tests:** before you add a test that calculates a year, look for one that already does and add your check to it. Try a rule by itself once, and not again beside every equipment, zone, width and language: a second case needs a reason that you can write beside it. A file that takes more than two minutes on GitHub gives something up before it gets more.
- **Version:** a change in calculated results takes a version newer than the last release in the same pull request, with its line in the [changelog](CHANGELOG.md). Changes between two releases share one version. [Releases](docs/releases.md) has the rule and the procedure.
- **Page:** look at it in a browser before and after a change of setting, at phone and desktop widths, in both languages. `layout/` checks that everything draws, that nothing overflows and that the page keeps still. It also holds the page of the website to 2.7 MB gzipped, a whole first visit to 3.05 MB, the offline file to 5.1 MB, and the first picture to 3 s at 10 Mbit/s ([weight.test.js](layout/weight.test.js)). It does not see whether it is good. Colours are defined only in `examples/studio/color.ts`.
- **Libraries:** the Atelier may use an open-source library where it clearly adds something and the offline file still holds everything. The page asks nothing of another server. The calculation library stays free of runtime dependencies.
- Do not commit the regulatory weather files, real studies or anything else we may not redistribute.
- `main` is published to GitHub Pages. Work through a pull request.
