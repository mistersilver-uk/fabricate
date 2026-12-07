/**
 * The manager's multi-select browser contract, as one parameterised run of cases.
 *
 * The Component Studio and the Recipe Studio share this behaviour. Both browsers render the same
 * `BulkSelectionToolbar` over the same `bulkSelectionModel.js`, so the cases are one contract
 * stated once and instantiated per studio, not two literal runs of near-identical `it()` bodies.
 * That is a duplication decision as much as a design one: SonarCloud's new-code duplication gate
 * counts `tests/**` and `sonar.cpd.exclusions` is inert under Automatic Analysis, so a second
 * hand-copied run of these eight cases — same fixtures, same assertion prose, different selector
 * prefix — is exactly the block the gate refuses.
 *
 * Everything a studio differs on is a PARAMETER: the `data-*` hook prefix, the row class
 * and its id dataset key, the lifted-state field, the props shape, the fixtures, and the
 * per-row control count the selection box must not disturb. Nothing about the studio is
 * inferred from another parameter — a prefix that also derived the row class would make
 * one studio's naming a constraint on the other's.
 *
 * The two operations these cases keep apart are the whole point, and conflating them is
 * the defect: the tri-state box acts on the RENDERED rows (a collapsed category's rows are
 * not rendered and it must never reach them), while `Select all {N} results` acts on the
 * whole FILTERED set and is the only route to a row the page box cannot touch.
 *
 * @typedef {object} BulkSelectionStudio
 * @property {string} label            the browser's name, for the describe block.
 * @property {string} prefix           the `data-<prefix>-*` hook prefix (`recipe` / `component`).
 * @property {string} rowClass         the row's frozen class (`manager-recipe-row`).
 * @property {string} rowIdKey         the row's id dataset key (`recipeId`).
 * @property {string} selectionKey     the lifted browser-state field holding the `Set`.
 * @property {string} rowsProp         the prop the row array arrives on (`recipes`).
 * @property {object} harness          a `createMountedComponentHarness` instance.
 * @property {() => object} createBrowserState the studio's browser-state factory.
 * @property {(count: number) => object[]} makeFlatRows one category, ids from `flatId`.
 * @property {(index: number) => string} flatId the id of the nth flat row (1-based).
 * @property {() => object[]} [makeGroupedRows] two categories, four rows. OPTIONAL: a studio
 *   with no grouping axis (the Essence Studio — essences have no category vocabulary, and
 *   its status axis is a three-way FILTER, which is a different control and a different
 *   question) omits it, and the collapsed-group case is replaced by its flat equivalent.
 * @property {{collapseHeader: string, hiddenIds: string[], visibleIds: string[]}} [grouped]
 * @property {(rows: object[], extra?: object) => object} props the full mount props.
 * @property {(count: number) => string} [selectedLabel] the toolbar's count text for `count`
 *   rows; defaults to the English `{count} selected`, for studios mounted without keyed
 *   copy; removed when the last studio supplies `selectedLabel`.
 * @property {{scope: string, count: number, why: string}} rowControls the row's own
 *   button cluster: the selection control must not join it, because the Foundry smoke walk
 *   reaches the row's actions through button selectors.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';

/**
 * These row ids are ASCII kebab-case, so codepoint order and `localeCompare` agree; the comparator
 * is spelled out explicitly anyway (rather than a bare `.sort()`) so a reader cannot mistake the
 * ordering for locale-default and "simplify" it back to the implicit form.
 */
const compareIds = (a, b) => a.localeCompare(b);

/** Register the eight multi-select cases against one studio. */
export function describeBrowserBulkSelection(studio) {
  const { harness, prefix, rowClass, rowIdKey, selectionKey, rowsProp } = studio;
  const selectedLabel = studio.selectedLabel ?? ((count) => `${count} selected`);

  const rowBoxSelector = (id) => `[data-${prefix}-select="${id}"]`;
  const pageBoxSelector = `[data-${prefix}-select-all-page]`;
  const countSelector = `[data-${prefix}-selection-count]`;
  const resultsSelector = `[data-${prefix}-select-all-results]`;
  const clearSelector = `[data-${prefix}-clear-selection]`;

  /** The ids of the rows currently rendered with a ticked selection box. */
  const bulkSelectedIds = (root) =>
    [...root.querySelectorAll(`.${rowClass}.is-bulk-selected`)].map((row) => row.dataset[rowIdKey]);

  /** The toolbar's `{N} selected` readout, or '' when nothing is selected (it is absent). */
  const selectionCountText = (root) => root.querySelector(countSelector)?.textContent.trim() || '';

  const clickRowBox = (root, id) => {
    root.querySelector(rowBoxSelector(id)).click();
    flushSync();
  };

  const mountFlat = (count, extra) =>
    harness.mount(studio.props(studio.makeFlatRows(count), extra));

  describe(`${studio.label} bulk selection`, () => {
    it('ticks a row from its own trailing box, and that box is not a button', async () => {
      const root = await mountFlat(3);
      const first = studio.flatId(1);

      const box = root.querySelector(rowBoxSelector(first));
      assert.equal(box.tagName, 'INPUT', 'the selection control is a real checkbox input');
      assert.equal(
        root.querySelectorAll(`[data-${prefix}-id="${first}"] ${studio.rowControls.scope} button`)
          .length,
        studio.rowControls.count,
        studio.rowControls.why
      );

      clickRowBox(root, first);
      assert.deepEqual(bulkSelectedIds(root), [first], 'the ticked row carries is-bulk-selected');
      assert.equal(
        root.querySelector(`[data-${prefix}-id="${first}"]`).dataset[`${prefix}BulkSelected`],
        'true',
        'and states it as data, which is what a screenshot walk can assert on'
      );
      assert.ok(selectionCountText(root).includes(selectedLabel(1)));

      clickRowBox(root, first);
      assert.deepEqual(bulkSelectedIds(root), [], 'ticking again clears the row');
      assert.equal(selectionCountText(root), '', 'the readout disappears with an empty selection');
    });

    // A studio with no grouping has no way to render FEWER rows than the page holds, so the case
    // degrades to its flat form rather than being skipped: the page box still has to act on exactly
    // the rendered rows and no more, and that is what is asserted.
    it('toggles ONLY the rendered rows from the page box, leaving a collapsed group alone', async () => {
      if (!studio.grouped) {
        const flat = await mountFlat(3);
        const flatIds = [1, 2, 3].map((index) => studio.flatId(index));
        const flatBox = flat.querySelector(pageBoxSelector);

        flatBox.click();
        flushSync();
        assert.deepEqual(
          bulkSelectedIds(flat).sort(compareIds),
          [...flatIds].sort(compareIds),
          'the page control reaches every rendered row'
        );
        assert.equal(flatBox.checked, true);

        flatBox.click();
        flushSync();
        assert.deepEqual(bulkSelectedIds(flat), [], 'clicking again clears them');
        return;
      }

      const root = await harness.mount(studio.props(studio.makeGroupedRows()));

      // Collapse one category through its REAL header button, so its rows stop rendering.
      root.querySelector(`[data-group-header="${studio.grouped.collapseHeader}"]`).click();
      flushSync();
      assert.deepEqual(
        [...root.querySelectorAll(`.${rowClass}`)]
          .map((row) => row.dataset[rowIdKey])
          .sort(compareIds),
        [...studio.grouped.visibleIds].sort(compareIds),
        'only the expanded category renders rows once the other is collapsed'
      );

      const pageBox = root.querySelector(pageBoxSelector);
      pageBox.click();
      flushSync();

      assert.deepEqual(
        bulkSelectedIds(root).sort(compareIds),
        [...studio.grouped.visibleIds].sort(compareIds),
        'the page control must not reach rows the GM cannot see'
      );
      assert.ok(selectionCountText(root).includes(selectedLabel(2)), 'and the count cannot exceed them');
      assert.equal(pageBox.checked, true, 'every RENDERED row is selected, so the box reads all');

      pageBox.click();
      flushSync();
      assert.deepEqual(bulkSelectedIds(root), [], 'clicking again clears the rendered rows');
    });

    it('reports the tri-state over the rendered rows', async () => {
      const root = await mountFlat(3);
      const pageBox = root.querySelector(pageBoxSelector);

      assert.equal(pageBox.checked, false, 'nothing selected reads unchecked');
      assert.equal(pageBox.indeterminate, false, 'and NOT indeterminate');

      clickRowBox(root, studio.flatId(1));
      assert.equal(pageBox.indeterminate, true, 'part of the page selected reads indeterminate');

      clickRowBox(root, studio.flatId(2));
      clickRowBox(root, studio.flatId(3));
      assert.equal(pageBox.checked, true, 'the whole page selected reads checked');
      assert.equal(pageBox.indeterminate, false);
    });

    it('reaches the whole filtered set through "Select all N results"', async () => {
      const root = await mountFlat(30);

      assert.ok(
        !root.querySelector(resultsSelector),
        'the results link belongs to the selection cluster and is absent with nothing selected'
      );

      clickRowBox(root, studio.flatId(1));
      const link = root.querySelector(resultsSelector);
      assert.match(link.textContent, /30/, 'the link names the whole filtered set, not the page');

      link.click();
      flushSync();
      assert.ok(selectionCountText(root).includes(selectedLabel(30)), 'all 30 filtered rows are selected');
      assert.ok(
        !root.querySelector(resultsSelector),
        'the link disappears once the filtered set is fully selected'
      );
    });

    it('keeps a selection made on page 1 when the GM pages away', async () => {
      const root = await mountFlat(30);
      const first = studio.flatId(1);

      clickRowBox(root, first);
      root.querySelector('[data-pagination-next]').click();
      flushSync();

      assert.ok(!root.querySelector(rowBoxSelector(first)), 'page 2 does not render the first row');
      assert.ok(
        selectionCountText(root).includes(selectedLabel(1)),
        'the count is the WHOLE selection, not its intersection with the page'
      );
    });

    it('drops a selected id that no longer resolves to a row', async () => {
      const root = await mountFlat(3);
      const [first, second] = [studio.flatId(1), studio.flatId(2)];

      clickRowBox(root, first);
      clickRowBox(root, second);
      assert.ok(selectionCountText(root).includes(selectedLabel(2)));

      // A delete / unlink / refresh republishes the rows without that one.
      await harness.setProps({
        [rowsProp]: studio.makeFlatRows(3).filter((row) => row.id !== first),
      });

      assert.deepEqual(bulkSelectedIds(root), [second], 'the surviving row stays selected');
      assert.ok(
        selectionCountText(root).includes(selectedLabel(1)),
        'a phantom id must never survive in the count or in an Apply'
      );
    });

    it('clears the selection on a genuine crafting-system switch', async () => {
      const shared = studio.createBrowserState();
      const rows = studio.makeFlatRows(3);

      await harness.mount(studio.props(rows, { selectedSystemId: 'sys-1', browserState: shared }));
      shared[selectionKey] = new Set([studio.flatId(1), studio.flatId(2)]);

      harness.remount();
      await harness.mount(studio.props(rows, { selectedSystemId: 'sys-1', browserState: shared }));
      assert.equal(
        shared[selectionKey].size,
        2,
        'an editor round-trip is not a system switch and must not clear it'
      );

      harness.remount();
      await harness.mount(studio.props(rows, { selectedSystemId: 'sys-2', browserState: shared }));
      assert.equal(
        shared[selectionKey].size,
        0,
        'the selection names rows the new system does not have'
      );
    });

    // The two emptyings write the SAME field and differ only in whether they speak. Without this
    // case a system switch that announced "Selection cleared." with a focus hop would pass
    // everything: the case above reads the Set's size and no other mount supplies the callback.
    it('announces the toolbar Clear, and a crafting-system switch silently', async () => {
      const cleared = [];
      const shared = studio.createBrowserState();
      const rows = studio.makeFlatRows(3);
      const extra = {
        selectedSystemId: 'sys-1',
        browserState: shared,
        onSelectionCleared: () => cleared.push('cleared'),
      };

      // Seeded before the mount, as the sibling system-switch case seeds it: the lifted object a
      // test passes is a plain one, so the view reads it at first render rather than tracking it.
      shared[selectionKey] = new Set([studio.flatId(1), studio.flatId(2)]);
      const root = await harness.mount(studio.props(rows, extra));
      assert.ok(selectionCountText(root).includes(selectedLabel(2)), 'the control: two rows are selected');

      root.querySelector(clearSelector).click();
      flushSync();
      assert.equal(shared[selectionKey].size, 0, 'Clear empties the selection');
      assert.deepEqual(cleared, ['cleared'], 'and tells the owner exactly once, so it can announce');

      shared[selectionKey] = new Set([studio.flatId(1)]);
      harness.remount();
      await harness.mount(studio.props(rows, { ...extra, selectedSystemId: 'sys-2' }));

      assert.equal(shared[selectionKey].size, 0, 'a system switch empties the same field');
      assert.deepEqual(
        cleared,
        ['cleared'],
        'but says nothing: a switch is not an emptying the GM performed, so no focus hops'
      );
    });
  });
}
