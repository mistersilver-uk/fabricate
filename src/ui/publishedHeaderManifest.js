/**
 * The page header's published entry, the tail of `PUBLISHED_COMPONENT_MANIFEST` in its publication
 * order: a companion's detail title, with its kicker, subtitle and actions, and no trail.
 */
export const HEADER_ENTRIES = Object.freeze([
  Object.freeze({
    name: 'PageHeader',
    path: 'src/ui/svelte/components/PageHeader.svelte',
    version: 1,
    props: Object.freeze({
      kicker: Object.freeze({ kind: 'data' }),
      title: Object.freeze({ kind: 'data', required: true }),
      subtitle: Object.freeze({ kind: 'data' }),
      headingLevel: Object.freeze({ kind: 'data' }),
      actions: Object.freeze({ kind: 'slot' }),
    }),
    rest: true,
    root: 'fabricate',
  }),
]);
