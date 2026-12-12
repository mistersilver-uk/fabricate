/**
 * The named snippets a catalogue row's `snippets` may supply. `LiveSpecimen.svelte`
 * declares one Svelte snippet per name, because a snippet cannot be built from a name at runtime,
 * and the coverage gate checks every row against this list and against the component's props.
 * Each takes no argument: a snippet a component hands an item draws per item, which one node array
 * cannot.
 */

import { PRIMITIVE_LAB_ERROR_CODES, labError } from '../../../scripts/lib/primitiveLabErrors.js';

export const SPECIMEN_SNIPPET_NAMES = Object.freeze([
  'actions',
  'aside',
  'body',
  'footer',
  'footerStatus',
  'meta',
]);

/**
 * Read a row's `snippets`, refusing a name `LiveSpecimen.svelte` has no snippet for.
 *
 * @param {object} row A catalogue row.
 * @returns {Record<string, unknown[]>} The named node arrays, or `{}` when the row has none.
 * @throws {Error} When a name is unsupported or its value is not a node array.
 */
export function readSpecimenSnippets(row) {
  const snippets = row.snippets ?? {};
  if (Array.isArray(snippets) || typeof snippets !== 'object' || snippets === null) {
    throw labError(
      TypeError,
      '`snippets` must be an object mapping a snippet name to a node array',
      PRIMITIVE_LAB_ERROR_CODES.SNIPPETS_NOT_OBJECT
    );
  }
  for (const [name, nodes] of Object.entries(snippets)) {
    if (!SPECIMEN_SNIPPET_NAMES.includes(name)) {
      throw labError(
        Error,
        `\`snippets.${name}\` is not a snippet a specimen renders; it renders ` +
          SPECIMEN_SNIPPET_NAMES.join(' and '),
        PRIMITIVE_LAB_ERROR_CODES.SNIPPET_UNKNOWN
      );
    }
    if (!Array.isArray(nodes)) {
      throw labError(
        TypeError,
        `\`snippets.${name}\` must be a node array`,
        PRIMITIVE_LAB_ERROR_CODES.SNIPPET_NOT_NODES
      );
    }
  }
  return snippets;
}
