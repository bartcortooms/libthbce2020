# Versions and releases

A version identifies calculated results. The [changelog](../CHANGELOG.md) says what each one changes.

## Use one version in an application

```sh
npm install https://github.com/bartcortooms/libthbce2020/releases/download/v0.27.1/libthbce2020-0.27.1.tgz
```

The archive is compiled: nothing is built on installation and nothing else is installed. Your `package.json` keeps the address with the version, and `package-lock.json` keeps the hash of the archive, so `npm ci` refuses a different file.

Read the version from the library or from a report:

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate, version } from 'libthbce2020'

const house = exampleHouse('electric')
const report = await simulate(compile(house, teachingClimate(siteOf(house))), { indicators: ['bbio'] })
console.log(version, report.version) // the same
```

Store it beside the numbers you publish. Two artefacts belong together when they carry the same released version.

Do not install from a Git address such as `github:bartcortooms/libthbce2020#v0.3.0`. Compiled files are not in the repository and npm does not build them on that route, so the import fails.

To upgrade, read the changelog and install the address of the new version.

## When the version changes

| Change | Before 1.0 | Example |
| --- | --- | --- |
| A calculated result moves for any supported study, or a study that failed now gives a result | Minor | 0.3.0 → 0.4.0 |
| A saved declaration, a call or a documented report field stops working | Minor | 0.3.0 → 0.4.0 |
| Anything else in the package: an addition, a clearer message, more speed with equal results | Patch, at the next release | 0.3.0 → 0.3.1 |
| Only the Atelier, tests or documents | None | |

So 0.3.0 and 0.3.1 give the same results. The first pull request after a release that moves a result or breaks something raises the version itself. Those that follow add their lines to the same version until it is tagged, so one release gathers them. Only a tagged version is a release, and only a release identifies one calculation: between releases, two states of `main` can carry the same version with different results.

`tests/results.json` records the annual results of every example with the version. The tests fail when one differs. `npm run results` records them again: when a result changes in that file, the version above it must be newer than the last release. The tests cannot enforce this, so look at it in review. The examples do not reach every branch of the method. A change that moves none of them can still change results, and falls under the same rule.

## Change the version

When the version is already newer than the last tag, only the changelog and the recorded results change (steps 3 and 4).

1. `npm version minor --no-git-tag-version` (or `patch`) sets `package.json` and `package-lock.json`.
2. Set the same `version` in `src/simulate.ts`. It is a constant so that the library works in a browser without reading a file.
3. Add the version at the top of the changelog, with its results and its interface. Compare results on the same declarations, and say what was compared.
4. Run `npm run results`, and read the difference in `tests/results.json`.

The tests fail when these versions differ, except for the addresses.

## Release

When the version is merged and `main` has passed its checks:

```sh
git switch main && git pull --ff-only
git tag -a v0.27.1 -m "libthbce2020 0.27.1"
git push origin v0.27.1
```

The tag starts the [release workflow](../.github/workflows/release.yml). It checks that the tag matches the version, runs the full check unless exactly these files already passed it in their pull request, and attaches the archive to a GitHub release. Then install the archive in an empty project and read the version back. Last, a pull request sets the new address in the README and above: until then they keep that of the last release, which works.

If the workflow cannot run, do the same from a fresh clone at the tag, so that no earlier build ends up in the archive:

```sh
npm ci && npm run check && npm pack
gh release create v0.27.1 libthbce2020-0.27.1.tgz --verify-tag --title v0.27.1
```

Never move a tag or replace an archive. Correct a release with a new version.
