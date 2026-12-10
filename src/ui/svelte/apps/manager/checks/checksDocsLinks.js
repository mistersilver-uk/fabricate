/** The Checks rail's documentation and quickstart links, one per route. */

export const DOCS_BASE = 'https://mistersilver-uk.github.io/fabricate';

// A documentation / quickstart PAIR rather than an explainer card, which pushed every panel
// with a subject below the fold.
const DOCS_LINKS = Object.freeze({
  crafting: `${DOCS_BASE}/checks/crafting`,
  salvage: `${DOCS_BASE}/checks/salvage`,
  gathering: `${DOCS_BASE}/checks/gathering`,
  // Validation has no page of its own; the Checks root documents it.
  validation: `${DOCS_BASE}/checks/`,
});

/** The route's documentation page, crafting's for an unknown route. */
export const docsHrefFor = (tab) => DOCS_LINKS[tab] || DOCS_LINKS.crafting;

export const QUICKSTART_HREF = `${DOCS_BASE}/help/quickstart`;
