# The CompMD pack index

Every [CompMD](https://compmd.dev/) pack people can use, the built-ins, CompMD's own and anyone's, each version described from the pack itself: what it is, its components' params and docs, its examples, its demo and its picture. Tools read it at **[index.compmd.dev](https://index.compmd.dev/)**: the language server suggests packs from it, and [compmd.dev/components](https://compmd.dev/components/) shows it to people.

It is an index, not a registry. Packs are npm packages, published to npm and fetched from there; the index holds no pack's code, only what it generates from each version. Its format is section 6 of the spec's companion, [*CompMD packs on a registry*](https://compmd.dev/spec/#registry-6-the-pack-index); why it is built this way is in [its design](https://github.com/comp-markdown/compmd/blob/main/docs/pack-index.md).

## List your pack

1. Publish it to npm as a CompMD pack, as [*CompMD packs on a registry*](https://compmd.dev/spec/#registry) says: a scoped name, the `compmd` field in its `package.json`, and the keyword `compmd-pack`. [`npm create @compmd/pack`](https://github.com/comp-markdown/compmd/tree/main/npm-packages/create-pack) writes one that is.
2. Give its `compmd` object a `preview`, a picture of what its components draw: the index lists no pack without one. A `category` and a `demo` help it show the pack well, and are optional.
3. Open a pull request here that adds its name to `listing.json`, in name order: `{ "name": "@you/charts", "listed": "<today>", "by": "<you>" }`.

Once it is merged, every version of the pack, and each one you publish later, gets its entry within the hour. You never come back for a new version.

## What is checked

**By the pull request's workflow** (`.github/workflows/listing-checks.yml`, `node builder/check-main.ts`), which comments with what it finds, updating its comment at each push, and fails on any error. It runs `main`'s builder and reads the pull request's `listing.json` as data, so nothing of the pull request runs:

- the change only adds or removes names in `listing.json`, in its format and in name order;
- each added pack is on npm, isn't listed already, and has the `compmd` field and the `compmd-pack` keyword;
- its newest version builds an entry, by the index's own builder: its tarball matches its integrity and is within 10 MB, and its document processes without an error. The comment shows what the entry says;
- its licence is an SPDX licence;
- it names a picture, a PNG, WebP or JPEG of at most 200 KB, and its demo, when it names one, processes with the pack;
- a name close to a listed one, or in a CompMD scope, is flagged for the maintainer.

**Then by the maintainer**: that the picture is an appropriate one of the pack's components, that the README and the picture describe the pack truthfully and don't pass it off as another's, and that nothing in it is plainly malicious.

Being listed says a pack is a pack and is described truthfully. It says nothing of its code's quality and grants it no trust: a host runs a listed pack at the level its own configuration gives, the strict sandbox by default.

## Leaving

A pull request that moves a pack's name from `packs` to `withdrawn`, with a reason, takes it out: its author's request, or the maintainer's for a pack that is broken, deprecated or harmful. Its entries stay, marked withdrawn, so links and kept copies don't change meaning, but no tool suggests it.

## How it is built

The builder is a Node script here, run by GitHub Actions every hour, when the listing changes and by hand. It reads the listing and npm, writes an entry for each version that has none, and publishes the files to GitHub Pages. It runs no pack's code. There is no server.

It is `builder/`, with Node 24 (`npm install` first):

```sh
npm run build-index   # the index under site/v1, from listing.json and npm; prints its report
npm test              # against a registry served from the test
npm run lint          # the type check
```

Each run writes an entry for each listed version that has none, checked as a host checks a pack (its tarball against its integrity and the 10 MB cap), with its demo's files (those it reads and those its file params name, text or not) and picture; marks withdrawn the entries of a pack that left the listing and of a version npm deprecated or no longer has; and writes `packs.json` and `names.json` again. A version it can't build (no `compmd` field, a `compmd.spec` that isn't a version `MAJOR.MINOR`, no picture, a document with an F diagnostic) has no entry, is in the report, and is tried again next run. The run fails while `packs.json` lists a pack with no picture.

An entry is written once, as its version never changes on npm. One an older builder got wrong is written again by a run by hand with its `rebuild` input, `<name>@<version>` apart by spaces (`node builder/main.ts site/v1 --rebuild "@comp-markdown/excalidraw@1.0.0"` locally); a deprecated version's isn't, and one that can't be built again keeps its entry.

Once a day it counts each listed pack's npm downloads, over the last week and the last month, from npm's public downloads API, and `packs.json` gives them as `downloads: {week, month}` on each pack, with `downloadsCounted`, when they were counted: this index's own keys, which the format doesn't define and a client may ignore. A pack npm gives no count for keeps its last one, with a line in the report; the built-ins have none. npm's counts include CI and mirrors: they show a trend, not a number of people.

The workflow, `.github/workflows/pages.yml`, runs it hourly, when the listing, the builder or the pages change, and by hand. What it published is kept on the branch `published`, which each run starts from, adds to and publishes, with the builder's report as the run's summary; the pages (`site/`) come from `main`.

Licensed under the Apache License 2.0. Each entry carries its own pack's licence. Contributions come in under the same licence, each commit signed off with the [Developer Certificate of Origin](https://developercertificate.org/): [CompMD's `CONTRIBUTING.md`](https://github.com/comp-markdown/compmd/blob/main/CONTRIBUTING.md#the-licence-and-signing-off) says how.
