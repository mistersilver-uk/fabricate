# Docs house style and hygiene

The mechanical rules every `docs/` change obeys, and the checklist that proves it.
How a page should read for its reader is in [Writing for users](writing-for-users.md).

## House style

- Connect clauses by splitting them into separate sentences, never with an em-dash or an en-dash.
- Split clauses into separate sentences instead of joining them with a semicolon.
Semicolons inside `docs/api/*` code blocks are fine.
- One sentence per physical line, for clean diffs.
This means both joining a sentence that is hard-wrapped across several lines and splitting a line that holds more than one sentence.
- Prefer more, shorter sentences over dash, semicolon, and colon connectors.
Keep colons only where they introduce a list or a table.

## Structure and hygiene

- One concept per page.
Keep a feature on one page rather than near-duplicate pages.
- A filename matches its title and content.
- `nav_order` is sequential per section with no collisions.
- When you add, rename, remove, or consolidate a page, update every inbound `{% link %}`, the section index, and the nav.
A dangling `{% link %}` fails the Jekyll build.
- Quick-start content stays canonical in `docs/help/quickstart.md`.

## Screenshots

Docs screenshots are generated from View Lab cases and committed under `docs/img/screenshots/lab/`.
A page names a case with `{% raw %}{% include screenshot.html case="<case-id>" caption="..." %}{% endraw %}`, and the case needs an entry with alt text in `docs/_data/screenshots.json`.
Run `npm run docs:screenshots` to render the frames (see "Documentation screenshot source" in `scripts/README.md`), which needs the harvested chrome and the `cwebp` and `dwebp` tools.
A case the guard test rejects reaches the right window but not the state its name implies, so pick another.
Only reference a frame that exists.
Commit only frames a page links to, because the guard test rejects an unreferenced frame.
Regenerate affected frames when on-screen text changes.
Use only generated View Lab frames, never AI-generated assets.

## Self-verification checklist

After stripping fenced code blocks, over the files you changed:

- no `—` or `–` in prose
- no `;` in prose
- no fenced code blocks outside `docs/api/*`
- no code-path or `method()` identifiers in non-API prose (user-typed formula examples like `@abilities.str.mod` are allowed)
- every `{% link %}` target file exists, and code fences are balanced
- `npm run lint:md` passes over the Markdown you changed (it enforces one sentence per line; wrap any multi-sentence table cell's table in a markdownlint-disable region)
- if any screenshot changed, `node --test tests/docs-screenshots.test.js` passes
