# Work on the project

Use Node.js 26 or newer in a local checkout. [AGENTS.md](../AGENTS.md) has the aims of the project, where things are, and the rules for a change.

## Build the Atelier

```sh
npm ci
npm run studio
```

This builds the pages, serves them only on 127.0.0.1 and prints the addresses. Press Ctrl+C to stop. The first build also calculates the years behind the list of settings, which takes a few minutes. Later builds reuse them.

`npm run lab` builds without serving. Then open `dist/studio.html`, the offline file, from disk, or `dist/lab.html` for a first encounter with thermal mass over two days. The package of a release has no Atelier: build the offline page from a checkout.

`npm run choices` prints a [design shortlist](choices.md) with a shared climate and illustrative quotes.

## Run the checks

- `npm run check` runs lint, TypeScript, unit tests and annual checks with one test worker. On a shared machine, run it within a memory-limited process group.
- `npm run benchmark` measures the isolated thermal step.
- `npm run fast` builds the [fast calculation](fast.md). Only a change in its Rust needs it.

`tests/links.test.js` checks that the links between the documents lead to a file and a heading that exist. A new document in this folder needs its line in the [list of documents](README.md).

The [public API](../src/index.ts) brings together the thermal model, study preparation, reports and hourly observations. The [method notes](method.md) have a worked heat balance.

## Private data

External validation uses [35 public tender cases](validation.md#public-tenders). The repository includes an anonymous inventory and an optional local check. It excludes project files and weather data.
