/**
 * The heading entries, the tail of `PUBLISHED_COMPONENT_MANIFEST` in their publication order: the
 * page header, a companion's detail title with its kicker, subtitle and actions and no trail, then
 * the kicker heading, a region's kicker with its hint beside it.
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
  Object.freeze({
    name: 'KickerHeading',
    path: 'src/ui/svelte/components/KickerHeading.svelte',
    version: 1,
    props: Object.freeze({
      label: Object.freeze({ kind: 'data' }),
      hint: Object.freeze({ kind: 'data' }),
      tone: Object.freeze({ kind: 'data' }),
    }),
    rest: true,
    root: 'any',
  }),
]);
