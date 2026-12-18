import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeIconPickerPopoverLayout,
  measureWidestOptionLabel,
} from '../src/ui/svelte/util/iconPickerPopover.js';

test('icon picker popover right-aligns with the trigger when viewport space is available', () => {
  const layout = computeIconPickerPopoverLayout(
    { top: 120, bottom: 152, left: 220, right: 420, width: 200, height: 32 },
    { width: 1280, height: 900 }
  );

  assert.ok(layout, 'layout should be returned for a valid trigger rect');
  assert.equal(layout.placement, 'bottom');
  assert.equal(layout.left, 160);
  assert.equal(layout.width, 260);
  assert.equal(layout.top, 158);
  assert.equal(layout.maxHeight, 380);
});

test('icon picker popover clamps to the viewport edge instead of overflowing left', () => {
  const layout = computeIconPickerPopoverLayout(
    { top: 80, bottom: 112, left: 20, right: 140, width: 120, height: 32 },
    { width: 960, height: 720 }
  );

  assert.ok(layout, 'layout should be returned for a narrow trigger');
  assert.equal(layout.left, 16);
  assert.equal(layout.width, 260);
});

test('icon picker popover can left-align with the trigger for inline icon-only pickers', () => {
  const layout = computeIconPickerPopoverLayout(
    { top: 120, bottom: 154, left: 304, right: 338, width: 34, height: 34 },
    { width: 1280, height: 900 },
    { horizontalAlign: 'left' }
  );

  assert.ok(layout, 'layout should be returned for an inline icon picker');
  assert.equal(layout.left, 304);
  assert.equal(layout.width, 260);
  assert.equal(layout.top, 160);
});

test('icon picker popover respects a custom editor-pane left boundary', () => {
  const layout = computeIconPickerPopoverLayout(
    { top: 120, bottom: 154, left: 304, right: 338, width: 34, height: 34 },
    { width: 1024, height: 768 },
    { minLeft: 280, maxRight: 960 }
  );

  assert.ok(layout, 'layout should be returned when custom horizontal bounds are provided');
  assert.equal(layout.left, 280);
  assert.equal(layout.width, 260);
});

test('icon picker popover flips above the trigger when there is not enough room below', () => {
  const layout = computeIconPickerPopoverLayout(
    { top: 700, bottom: 732, left: 540, right: 720, width: 180, height: 32 },
    { width: 1280, height: 800 }
  );

  assert.ok(layout, 'layout should be returned for a lower trigger');
  assert.equal(layout.placement, 'top');
  assert.equal(layout.left, 460);
  assert.equal(layout.bottom, 106);
  assert.equal(layout.maxHeight, 380);
});

test('icon picker popover width shrinks to fit very small viewports', () => {
  const layout = computeIconPickerPopoverLayout(
    { top: 120, bottom: 152, left: 40, right: 200, width: 160, height: 32 },
    { width: 240, height: 640 }
  );

  assert.ok(layout, 'layout should be returned when some viewport width exists');
  assert.equal(layout.width, 208);
  assert.equal(layout.left, 16);
});

// Whole-row flooring: the popover's max height comes from the viewport, so the space left for
// the list after the search field and the popover's padding is an arbitrary number of pixels.

const TRIGGER = { top: 120, bottom: 152, left: 220, right: 420, width: 200, height: 32 };
const VIEWPORT = { width: 1280, height: 900 };
// A 38px row and a 6px gap between rows; 12px popover padding top and bottom, an 8px flex gap,
// and a 35px search field.
const METRICS = { rowPitch: 44, rowGap: 6, chromeHeight: 67 };

test('the list height is null when the caller measured no rows', () => {
  const layout = computeIconPickerPopoverLayout(TRIGGER, VIEWPORT);

  assert.equal(
    layout.listMaxHeight,
    null,
    'a caller that cannot measure a row must keep the previous fill behaviour'
  );
  assert.equal(layout.maxHeight, 380, 'and the popover itself is unaffected');
});

test('the list height floors to whole rows, carrying one fewer gap than rows', () => {
  const layout = computeIconPickerPopoverLayout(TRIGGER, VIEWPORT, METRICS);
  const available = layout.maxHeight - METRICS.chromeHeight;

  assert.equal(layout.listMaxHeight, 302, '7 rows: 7 * 44 - 6');
  assert.equal(
    (layout.listMaxHeight + METRICS.rowGap) % METRICS.rowPitch,
    0,
    'the height must be an exact number of pitches'
  );
  assert.ok(
    layout.listMaxHeight <= available,
    `flooring must never exceed the space available (${layout.listMaxHeight} > ${available})`
  );
});

test('the list keeps ONE row when the popover is too short for even one', () => {
  // Refusing to render the list at all would be a worse answer than a cramped one: the caller
  // cannot open a picker with no options in it.
  const layout = computeIconPickerPopoverLayout(TRIGGER, { width: 1280, height: 210 }, METRICS);

  assert.equal(layout.listMaxHeight, 38, 'one row, minus its absent trailing gap');
});

test('a zero or absent row pitch is treated as "not measured", not as a division by zero', () => {
  for (const rowPitch of [0, -10, Number.NaN, undefined]) {
    const layout = computeIconPickerPopoverLayout(TRIGGER, VIEWPORT, { ...METRICS, rowPitch });
    assert.equal(layout.listMaxHeight, null, `rowPitch ${String(rowPitch)} should not floor`);
  }
});

test('the flooring rides both placements, since either can be the short one', () => {
  // A trigger near the bottom flips the popover above it; the list still must not slice a row.
  const flipped = computeIconPickerPopoverLayout(
    { top: 820, bottom: 852, left: 220, right: 420, width: 200, height: 32 },
    VIEWPORT,
    METRICS
  );

  assert.equal(flipped.placement, 'top');
  assert.equal(
    (flipped.listMaxHeight + METRICS.rowGap) % METRICS.rowPitch,
    0,
    'a flipped popover floors too'
  );
});

// Height rendered inside the list: `rowPitch` is a row's border box plus the list's `row-gap`,
// so a box the sheet puts between the rows that sits outside a border box — an outer margin,
// which is how the icon picker separates its pinned resolved row from the alphabetical list — is
// height the list renders and the pitch cannot see.

// The SHIPPED pinned-row case, measured off the composed panel rather than invented: a 38px row
// at a 6px gap (pitch 44), 6+6 panel padding, a 4px column gap and a 30px search field (chrome
// 46), and `--fab-space-2` = 8px of margin under the pinned row.
const PINNED_METRICS = { rowPitch: 44, rowGap: 6, chromeHeight: 46, listExtra: 8 };

test('a margin rendered INSIDE the list is counted once, and the list is tall enough for it', () => {
  const layout = computeIconPickerPopoverLayout(TRIGGER, VIEWPORT, { ...METRICS, listExtra: 8 });
  assert.ok(
    Number.isInteger((layout.listMaxHeight - 8 + METRICS.rowGap) / METRICS.rowPitch),
    'a whole number of pitches PLUS the in-list margin — not the margin instead of a row'
  );
  assert.ok(layout.listMaxHeight + METRICS.chromeHeight + 8 <= layout.maxHeight);
});

test('the shipped pinned-row panel resolves to seven whole rows plus the margin, exactly', () => {
  // THE EXACT NUMBER, not merely a divisible one.
  const layout = computeIconPickerPopoverLayout(TRIGGER, VIEWPORT, PINNED_METRICS);

  assert.equal(layout.maxHeight, 380, 'the shipped panel ceiling, which the arithmetic is over');
  assert.equal(
    layout.listMaxHeight,
    310,
    'the published frame sliced row seven by the 8px margin: the list was floored to 302, which ' +
      'is the seven rows without the gap the sheet renders between the pinned row and the rest'
  );
  assert.ok(
    layout.listMaxHeight + PINNED_METRICS.chromeHeight <= layout.maxHeight,
    'and it still fits the panel it is measured inside'
  );
});

test('the in-list margin can cost a ROW as well as gaining the list its own height', () => {
  // The two halves are not the same statement.
  const layout = computeIconPickerPopoverLayout(TRIGGER, VIEWPORT, {
    ...PINNED_METRICS,
    listExtra: 40,
  });

  assert.equal(layout.listMaxHeight, 6 * 44 - 6 + 40, 'six rows now, and the margin on top');
  assert.ok(
    layout.listMaxHeight + PINNED_METRICS.chromeHeight <= layout.maxHeight,
    'the panel still contains the list, which is the half a bare add-back would lose'
  );
});

test('contentWidth is opt-in: absent or zero leaves every width unchanged', () => {
  const rect = { top: 120, bottom: 152, left: 220, right: 420, width: 200, height: 32 };
  const viewport = { width: 1280, height: 900 };
  const baseline = computeIconPickerPopoverLayout(rect, viewport, { minWidth: 160, maxWidth: 320 });
  assert.equal(baseline.width, 200);
  for (const contentWidth of [undefined, 0, -5, NaN]) {
    const layout = computeIconPickerPopoverLayout(rect, viewport, {
      minWidth: 160,
      maxWidth: 320,
      contentWidth,
    });
    assert.deepEqual(layout, baseline, `contentWidth ${contentWidth} changes nothing`);
  }
});

test('contentWidth grows the panel past the trigger and clamps at maxWidth', () => {
  const rect = { top: 120, bottom: 152, left: 220, right: 420, width: 200, height: 32 };
  const viewport = { width: 1280, height: 900 };
  const bands = { minWidth: 160, maxWidth: 320 };
  const width = (contentWidth) =>
    computeIconPickerPopoverLayout(rect, viewport, { ...bands, contentWidth }).width;
  assert.equal(width(150), 200, 'content below the trigger changes nothing');
  assert.equal(width(280), 280, 'content above the trigger grows the panel');
  assert.equal(width(900), 320, 'content above the ceiling clamps to maxWidth');
});

/** A 200px panel holding one label: `label` is its own stub, and `ownerDocument` measures ranges or not. */
function panelWith(label) {
  return {
    querySelectorAll: () => [label],
    getBoundingClientRect: () => ({ width: 200 }),
  };
}

/** A label whose text is `textWidth` wide in a `boxWidth` box, measured through a stub range. */
function rangedLabel(textWidth, boxWidth) {
  const ownerDocument = {
    createRange: () => ({
      selectNodeContents() {},
      getBoundingClientRect: () => ({ width: textWidth }),
    }),
  };
  return { ownerDocument, getBoundingClientRect: () => ({ width: boxWidth }) };
}

test('a label measured by range grows the panel by its unrounded shortfall', () => {
  const { contentWidth } = measureWidestOptionLabel({
    popover: panelWith(rangedLabel(63.2, 19.56)),
  });
  assert.equal(contentWidth, Math.ceil(200 + 63.2 - 19.56));
});

test('a half-pixel shortfall, above the clip tolerance, still grows the panel', () => {
  const { contentWidth } = measureWidestOptionLabel({
    popover: panelWith(rangedLabel(60.5, 60)),
  });
  assert.equal(contentWidth, Math.ceil(200 + 0.5));
});

test('a range shortfall within the clip tolerance grows nothing', () => {
  const { contentWidth } = measureWidestOptionLabel({
    popover: panelWith(rangedLabel(60.005, 60)),
  });
  assert.equal(contentWidth, 0);
});

test('a document that measures no range falls back to the scroll and client widths', () => {
  const label = { ownerDocument: {}, scrollWidth: 150, clientWidth: 100 };
  assert.equal(measureWidestOptionLabel({ popover: panelWith(label) }).contentWidth, 250);
  const fits = { ownerDocument: {}, scrollWidth: 100, clientWidth: 100 };
  assert.equal(measureWidestOptionLabel({ popover: panelWith(fits) }).contentWidth, 0);
});
