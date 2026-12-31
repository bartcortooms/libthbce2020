# Atelier Th-BCE

**[Français](README.fr.md)** · English

Understand how the French RE2020 regulation judges a house. This project calculates a house hour by hour over a year with the Th-BCE 2020 method, and shows where each result comes from.

[![The Atelier on arrival: Bbio, DH and Cep under their ceilings, the year’s heat flowing through the drawn house, and the 8,760 hours of the year below](docs/images/atelier.png)](https://bartcortooms.github.io/libthbce2020/)

**It is an independent study tool.** It is unofficial, has [known differences from the regulatory engine](docs/validation.md#known-differences-from-the-regulatory-engine) and cannot certify a project. Lifecycle carbon and the preparation of a regulatory filing are outside it.

Three ways in:

- [Understand a house](#understand-a-house), in the browser
- [Use the library](#use-the-library) in your own program
- [Check our work](#check-our-work) against the official text and real studies

[All documents](docs/README.md) are listed by subject.

## Understand a house

**[Open the Atelier online](https://bartcortooms.github.io/libthbce2020/)**. It runs in your browser, in French or English, with nothing to install and no account. Your inputs and weather files stay on your device.

It is for anyone who wants to understand the three figures of an RE2020 study: people building or buying a house, students, architects.

- **Bbio, building need:** where the house gains and loses its heat.
- **DH, summer discomfort:** which hours count as too hot, and by how much.
- **Cep, energy used:** what each heating system buys, and what becomes heat.

Not sure where to start? Open the first setting of the list and try its best choice. The page shows what changed and why. **Calculation**, over the picture, has the formula, its terms and the legal reference.

The house you first see is a typical new house, not a real one. Its weather is an open typical year for its climate zone, not the regulatory file.

The [Atelier guide](docs/studio.md) describes the pictures, the settings, and how to enter your own house or weather.

## Use the library

`libthbce2020` is a TypeScript library with no runtime dependencies. It runs in Node.js 26 or newer and in a browser. It is not on npm: install the archive of a [release](https://github.com/bartcortooms/libthbce2020/releases).

```sh
npm install https://github.com/bartcortooms/libthbce2020/releases/download/v0.22.0/libthbce2020-0.22.0.tgz
```

This runs as an ES module:

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const model = compile(house, teachingClimate(siteOf(house)))
const { bbio } = await simulate(model, { indicators: ['bbio'] })

if (bbio?.status === 'computed') console.log(bbio.value.toFixed(2), bbio.unit) // 109.66 points
```

The house and its weather are invented. The result only checks that the library works.

- [From a declaration to an annual study](docs/api.md): the public functions, the reports and longer examples
- [What the library covers](docs/README.md#what-the-library-covers)
- [The command line](docs/command-line.md): the same calculations without writing code
- [A faster Bbio, DH and Cep](docs/fast.md), experimental, for many variants
- [Weather for an annual study](docs/climate.md): bring your own files for the conventional years
- [Versions and releases](docs/releases.md) and the [changelog](CHANGELOG.md): what each version changes in results
- [Work on the project](docs/develop.md): build the Atelier locally and run the checks

## Check our work

The reference is the published method: [Annexe III · Méthode de calcul Th-BCE 2020 (ministry PDF, in French)](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf) of the [arrêté du 4 août 2021](https://www.legifrance.gouv.fr/eli/arrete/2021/8/4/LOGL2107359A/jo/texte).

- [How close the results come](docs/official-results.md#how-close-it-comes) to the files of real studies, as published and with the rules that official results seem to follow. Many of these studies helped to find those rules
- [Where official results differ from the text](docs/official-results.md), with how sure we are of each difference
- [What the numbers establish](docs/validation.md): the tests, the predictions made before reading a result, and the known differences
- [Reading Th-BCE 2020 alongside the code](docs/decisions.md): from an equation to the calculation, and our choices where the text is unclear
- [Errors in the official text](docs/errors-in-the-text.md): the printed errors that matter most, each with its page and what we calculate instead
- [The official texts](docs/sources.md), with their editions
- [The specification](spec/README.md): the method in small parts, with formulas, page numbers, doubts and test cases. It was written from the official text alone and belongs to no program

If you find a mistake, [open an issue](https://github.com/bartcortooms/libthbce2020/issues).

## License

[MIT](LICENSE) © 2025–2026 Bart Cortooms, for the software and its examples. The bundled Figtree, Bricolage Grotesque and Source Serif 4 fonts keep their [SIL Open Font Licences](examples/studio/fonts). Conventional weather and tender records are private inputs outside this licence and are not distributed.
