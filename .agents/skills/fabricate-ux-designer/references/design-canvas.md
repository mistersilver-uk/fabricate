# The Claude Design canvas

Fabricate's design prototypes live on the maintainer's Claude Design canvas, <https://claude.ai/artifact/NKhBeFceirRcmHnxCfYxhQ>.
The canvas is the first source for a prototype.
If a prototype, spec or fixture is kept under a local path in a worktree, it lives in the gitignored root `tmp/` directory and is never committed to the repository.

## Cloud or local

A session checks which kind it is before it reads a page, because the two keep prototype material in different places.
A Claude Code cloud session sets `CLAUDE_CODE_REMOTE=true`; every other session is local.

- **Cloud:** the prototype directory is the session scratchpad, and Foundry evidence comes from CI, or from a capture in the session where its environment supplies Foundry credentials.
- **Local:** the prototype directory is the gitignored root `tmp/`, and Foundry evidence comes from CI or from a capture against the session's own Foundry.

The prototype directory holds the canvas pages, the parity spec and the fixture, and nothing in it is committed.

## Reading a page

Read the canvas with the Artifact tool's `read` action, with `url` set to the canvas and `out_dir` set to the prototype directory.

1. Read `path: project/compat.json` first.
   It lists every page by `path`, relative to the `root` it names (`project/`), with its title and kind, and names the entry page.
2. Read the page itself with `path` set to that root joined to the page's path, for example `project/<page path>`.
3. Read every script and stylesheet the page loads, each by its root-joined `path`, so the page renders from the prototype directory without the canvas.

Record the canvas version the `read` result reports.
A page read at one version is evidence about that version only, so every citation carries it.
Never commit a page, script or stylesheet, and never write one into a worktree outside `tmp/`.

## Citing a page

A page link has the form `<canvas url>#page-<page path>`, with the page path as `compat.json` lists it (without the root) and percent-encoded, so a space is `%20`.
Issues, deltas, reference matrices and PR bodies cite a prototype by its page link plus the canvas version.
That pair is the page's stable identity in the reference matrix of `visual-evidence-and-reuse.md`.

Pages under `archive/`, `scratch/` and `uploads/`, and superseded versions of a page, are never authority unless the issue names them.

## What the prototype decides

The prototype governs landmarks, states, their order and their copy.
When the maintainer's request names the prototype as the design for the work, it also governs **capabilities and interaction models**: what a user can do on the screen and the shape of the control that lets them.
A tree with expand, collapse and an inspector, a progress bar per row, a full-width tab strip and a selection column are each a requirement, and the plan writes them into the canonical specs.
A prototype the request does not name never adds behaviour: a control, state or flow it draws that the product's specs do not require is escalated, not built.

The repository's design-system spec, `openspec/specs/design-system/spec.md`, governs every visual property: type, colour and the token a role resolves to, geometry, spacing and which primitive draws a control.
That holds where the canvas's own `design-system/` pages differ from it.
It chooses among primitives that offer the prototype's interaction model, and never licenses one that does not.
Where no primitive offers it, the work builds one, extending core or adding a new primitive under the design-system rules, or else a companion-module composite; it is never substituted with the nearest existing primitive and never deferred as a "core gap".
A conflict is escalated before implementation and recorded as a deviation with its reason, per control and per state.

A raw colour under `src/ui/**` or `styles/` fails the colour gate (`tests/components/theme-colour-contract.test.js`), so a prototype hex with no token is an escalation rather than a literal.

## Who reads the canvas

The Claude bindings of the implementer, the UX designer and the quality engineer carry the Artifact tool and read the canvas themselves.

The reviewer stays read-only: the Artifact tool can also publish and delete, which its sandbox forbids.
The binding validator counts the Artifact tool among the mutation tools, so a read-only binding that lists it fails `npm run validate:agents`.
Codex bindings have no Artifact tool at all.
For every such binding the driver reads the pages into the prototype directory and puts their paths and the canvas version in the brief.
A binding handed no pages records the prototype as unavailable and returns `NEEDS_CHANGES` naming the missing pages.

## Measuring against a page

`prototype-parity-measurement.md` is the protocol that measures a screen against a canvas page, and `scripts/visual-parity/README.md` is its operating manual.
