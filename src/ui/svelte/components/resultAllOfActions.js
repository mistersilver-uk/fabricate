/**
 * A result-side choice group's All-of Alternative edits, by member index: each answers the next
 * group and the focus request its caller arms before handing that group on, `{ at, part, entry,
 * selector, message }`, `part` a row of the All-of at `at`, no selector its name field, and
 * `message` what is said once focus has moved. `group()` and `mintId()` are read per edit.
 */
import { convertToAllOf, ungroup, withAllOfRow, withoutAllOfRow } from './resultGroupEdits.js';

const ADDER = '[data-recipe-add="all-of-part"]';

export function resultAllOfActions({ group, mintId, translate, nameOf, first }) {
  const rowsAt = (index) => group().alternatives[index].allOf;
  const now = (index, count) =>
    translate(
      'FABRICATE.Admin.Manager.Recipe.AllOf.ResultNow',
      'Option {n} is now all of {count} results.',
      { n: index + 1, count }
    );

  return {
    convert: (index, kind) => ({
      next: convertToAllOf(group(), index, kind, mintId(), mintId()),
      focus: { at: index, part: 1, message: now(index, 2) },
    }),
    append(index, kind) {
      const count = rowsAt(index).length + 1;
      return {
        next: withAllOfRow(group(), index, kind, mintId()),
        focus: { at: index, part: count - 1, message: now(index, count) },
      };
    },
    // Removing down to one row leaves it as the member; focus moves to it and its name is said.
    removeRow(index, rowIndex) {
      const count = rowsAt(index).length;
      const next = withoutAllOfRow(group(), index, rowIndex);
      if (count > 2) {
        return { next, focus: { at: index, part: Math.min(rowIndex, count - 2), selector: first } };
      }
      const entry = next.alternatives[index];
      // The only row of a one-row All-of leaves it empty, so focus moves to the box's adder.
      if (count < 2) return { next, focus: { at: index, entry, selector: ADDER } };
      const message = translate(
        'FABRICATE.Admin.Manager.Recipe.AllOf.Dissolved',
        'Option {n} is now {name}.',
        { n: index + 1, name: nameOf(entry) }
      );
      return { next, focus: { at: index, entry, selector: first, message } };
    },
    ungroup(index) {
      const next = ungroup(group(), index);
      const message = translate(
        'FABRICATE.Admin.Manager.Recipe.AllOf.Ungrouped',
        'Option {n} is now {count} options.',
        { n: index + 1, count: rowsAt(index).length }
      );
      return {
        next,
        focus: { at: index, entry: next.alternatives[index], selector: first, message },
      };
    },
  };
}
