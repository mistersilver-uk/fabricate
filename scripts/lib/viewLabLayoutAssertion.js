import { VIEW_LAB_LAYOUT_CODES as CODES } from './viewLabLayoutCodes.js';

const refusal = (code, message, ErrorClass = Error) =>
  Object.assign(new ErrorClass(message), { code });

/**
 * Assert one View Lab layout from its declarative case expectation. Every key but `controls` is a
 * layout measured inside `containerSelector`, whose `gridSelector` and row geometry keys are
 * optional; `controls` alone needs no container.
 */
export async function assertViewLabLayout(page, expectation, label) {
  if (!expectation) return;
  const { controls = [], ...layout } = expectation;
  if (Object.keys(layout).length > 0) await assertGridLayout(page, layout, label);
  for (const control of controls) await assertControlStyles(page, control, label);
}

/**
 * One control's computed style against `styles`, a CSS declaration list. Each declared value is
 * resolved by a hidden probe inside the control, so `0.72rem` and `var(--fab-success)` compare in
 * the control's own context; a declaration the browser rejects, or a `var()` naming an unset
 * custom property, fails rather than comparing two empty or initial values.
 */
async function assertControlStyles(page, { selector, styles }, label) {
  const declarations = String(styles ?? '')
    .split(';')
    .map((declaration) => declaration.split(':').map((part) => part.trim()))
    .filter(([property]) => property);
  if (declarations.length === 0) {
    throw refusal(
      CODES.CONTROL_STYLES_EMPTY,
      `${label}: control ${selector} declares no styles to measure`
    );
  }
  const control = await requiredLocator(page, selector, 'control', label);
  const mismatches = await control.evaluate((element, declared) => {
    const probe = element.ownerDocument.createElement('span');
    probe.style.setProperty('display', 'none');
    element.append(probe);
    try {
      const measured = globalThis.getComputedStyle(element);
      return declared.flatMap(([property, value]) => {
        probe.style.setProperty(property, value);
        if (probe.style.getPropertyValue(property) === '') {
          return [`${property}: ${value} does not parse`];
        }
        const unset = [...String(value).matchAll(/var\(\s*(--[\w-]+)/g)]
          .map(([, name]) => name)
          .filter((name) => measured.getPropertyValue(name) === '');
        if (unset.length > 0) return unset.map((name) => `${name} is unset`);
        const expected = globalThis.getComputedStyle(probe).getPropertyValue(property);
        const actual = measured.getPropertyValue(property);
        return actual === expected ? [] : [`${property} is ${actual}, not ${value} (${expected})`];
      });
    } finally {
      probe.remove();
    }
  }, declarations);
  if (mismatches.length > 0) {
    throw refusal(CODES.CONTROL_STYLE_MISMATCH, `${label}: ${selector} ${mismatches.join('; ')}`);
  }
}

async function assertGridLayout(page, expectation, label) {
  const {
    containerSelector,
    gridSelector,
    maxContentBoxInlineSize,
    expectedTracks = 1,
    absentSelector = '',
    fillSelector = '',
  } = expectation;
  if (typeof containerSelector !== 'string') {
    throw refusal(
      CODES.CONTAINER_REQUIRED,
      `${label}: a layout expectation needs a containerSelector`,
      TypeError
    );
  }
  const container = await requiredLocator(page, containerSelector, 'container', label);
  if (Number.isFinite(maxContentBoxInlineSize)) {
    const contentBoxInlineSize = await container.evaluate((element) => {
      const style = globalThis.getComputedStyle(element);
      const pixels = (value) => Number.parseFloat(value) || 0;
      return (
        element.getBoundingClientRect().width -
        pixels(style.paddingLeft) -
        pixels(style.paddingRight) -
        pixels(style.borderLeftWidth) -
        pixels(style.borderRightWidth)
      );
    });
    if (contentBoxInlineSize > maxContentBoxInlineSize) {
      throw refusal(
        CODES.CONTENT_BOX_TOO_WIDE,
        `${label}: ${containerSelector} content-box inline size ${contentBoxInlineSize}px exceeds ` +
          `${maxContentBoxInlineSize}px`
      );
    }
  }

  await assertRowGeometry(page, expectation, label);
  if (expectation.wholeWords) await assertWholeWords(page, expectation.wholeWords, label);
  if (!gridSelector) return;

  const grid = await requiredLocator(page, gridSelector, 'grid', label);
  const gridTemplateColumns = await grid.evaluate((element) =>
    globalThis.getComputedStyle(element).gridTemplateColumns.trim()
  );
  if (gridTemplateColumns === 'none') {
    throw refusal(
      CODES.GRID_TRACKS_NONE,
      `${label}: ${gridSelector} computed grid-template-columns resolved to "none"`
    );
  }
  const tracks = resolvedTracks(gridTemplateColumns);
  if (tracks.length !== expectedTracks) {
    throw refusal(
      CODES.GRID_TRACK_COUNT,
      `${label}: ${gridSelector} must resolve to exactly ${expectedTracks} resolved grid ` +
        `track(s); got "${gridTemplateColumns}"`
    );
  }

  if (fillSelector) await assertFillsGrid(page, grid, expectation, label);

  if (!absentSelector) return;
  const absentCount = await page.locator(absentSelector).count();
  if (absentCount !== 0) {
    throw refusal(
      CODES.ASIDE_RENDERED,
      `${label}: ${absentSelector} must not be rendered on this route; found ${absentCount}. ` +
        'A released column with the aside still rendered photographs a dead strip.'
    );
  }
}

// The fill element must end where the grid ends: a capped rail stops short of it.
async function assertFillsGrid(page, grid, { gridSelector, fillSelector }, label) {
  const fill = await requiredLocator(page, fillSelector, 'fill', label);
  const bottom = (element) => element.getBoundingClientRect().bottom;
  const gridBottom = await grid.evaluate(bottom);
  const fillBottom = await fill.evaluate(bottom);
  if (Math.abs(fillBottom - gridBottom) > 1) {
    throw refusal(
      CODES.FILL_SHORT,
      `${label}: ${fillSelector} bottom ${fillBottom}px must reach ${gridSelector} bottom ` +
        `${gridBottom}px`
    );
  }
}

/**
 * The requirement row's geometry: `oneLineRows` rows whose direct children share a
 * line, `wrappedRows` `{ rows, lines }` rows whose `lines` of selectors each share a line below the
 * last, `alignedRight` and `alignedLeft` controls on one edge, `minInlineSize`
 * `{ selector, pixels }` fields no narrower than their stated minimum, and `unclipped` labels whose
 * text fits their box rather than overflowing it to an ellipsis.
 */
async function assertRowGeometry(page, expectation, label) {
  const { oneLineRows, wrappedRows, alignedRight, alignedLeft, minInlineSize, unclipped } =
    expectation;
  if (oneLineRows) {
    const rows = await measureAll(page, oneLineRows, { label, measure: childSpans });
    for (const [index, spans] of rows.entries()) {
      if (spans.length === 0) {
        throw refusal(
          CODES.ROW_EMPTY,
          `${label}: ${oneLineRows} #${index + 1} has no visible children`
        );
      }
      const [bandTop, bandBottom] = spans[0];
      const stray = spans.find(([top, bottom]) => {
        const centre = (top + bottom) / 2;
        return centre < bandTop || centre > bandBottom;
      });
      if (stray) {
        throw refusal(
          CODES.ROW_WRAPS,
          `${label}: ${oneLineRows} #${index + 1} wraps: a direct child centred at ` +
            `${(stray[0] + stray[1]) / 2}px lies outside the first child's ${bandTop}-${bandBottom}px`
        );
      }
    }
  }
  if (wrappedRows) {
    const { rows, lines } = wrappedRows;
    const measured = await measureAll(page, rows, { label, measure: lineSpans, arg: lines });
    for (const [index, spans] of measured.entries()) {
      assertLines(spans, lines, `${label}: ${rows} #${index + 1}`);
    }
  }
  for (const [selector, edge] of [
    [alignedRight, 'right'],
    [alignedLeft, 'left'],
  ]) {
    if (!selector) continue;
    const edges = await measureAll(page, selector, {
      label,
      least: 2,
      measure: boxEdge,
      arg: edge,
    });
    if (Math.max(...edges) - Math.min(...edges) > 0.5) {
      throw refusal(
        CODES.EDGE_MISALIGNED,
        `${label}: ${selector} must share one ${edge} edge; got ${edges.join(', ')}px`
      );
    }
  }
  if (minInlineSize) {
    const { selector, pixels } = minInlineSize;
    const widths = await measureAll(page, selector, { label, measure: boxEdge, arg: 'width' });
    const narrowest = Math.min(...widths);
    if (narrowest < pixels) {
      throw refusal(
        CODES.WIDTH_BELOW_MINIMUM,
        `${label}: ${selector} is ${narrowest}px wide, under its ${pixels}px minimum`
      );
    }
  }
  if (unclipped) {
    const overflows = await measureAll(page, unclipped, { label, measure: hiddenOverflow });
    const clipped = overflows.findIndex((overflow) => overflow > 0);
    if (clipped !== -1) {
      throw refusal(
        CODES.TEXT_CLIPPED,
        `${label}: ${unclipped} #${clipped + 1} is clipped by ${overflows[clipped]}px of its text`
      );
    }
  }
}

/**
 * `wholeWords` `{ selector, within }`: each match keeps every word on one line, so no word breaks
 * inside itself, and its box stays inside its closest `within` ancestor.
 */
async function assertWholeWords(page, { selector, within }, label) {
  const measured = await measureAll(page, selector, { label, measure: wordBreaks, arg: within });
  for (const [index, { broken, escapes }] of measured.entries()) {
    const where = `${label}: ${selector} #${index + 1}`;
    if (broken) throw refusal(CODES.WORD_BROKEN, `${where} breaks "${broken}" over lines`);
    if (escapes > 0.5) {
      throw refusal(CODES.BOX_ESCAPES, `${where} reaches ${escapes}px past its ${within}`);
    }
  }
}

// Runs in the page, so it is self-contained.
function wordBreaks(elements, within) {
  return elements.map((element) => {
    let broken = null;
    const walker = element.ownerDocument.createTreeWalker(element, 4);
    for (let node = walker.nextNode(); node && !broken; node = walker.nextNode()) {
      for (const match of node.data.matchAll(/\S+/g)) {
        const range = element.ownerDocument.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const tops = new Set([...range.getClientRects()].map((box) => Math.round(box.top)));
        if (tops.size > 1) {
          broken = match[0];
          break;
        }
      }
    }
    const box = element.getBoundingClientRect();
    const host = element.closest(within)?.getBoundingClientRect() ?? box;
    const escapes = Math.max(host.left - box.left, box.right - host.right, 0);
    return { broken, escapes };
  });
}

function hiddenOverflow(elements) {
  return elements.map((element) => element.scrollWidth - element.clientWidth);
}

// Both run in the page, so each is self-contained: no closure reaches back into this module.
function childSpans(rows) {
  return rows.map((row) =>
    [...row.children]
      .map((child) => child.getBoundingClientRect())
      .filter((box) => box.width > 0 && box.height > 0)
      .map((box) => [box.top, box.bottom])
  );
}

function lineSpans(rows, lines) {
  return rows.map((row) =>
    lines.map((line) =>
      line.map((selector) => {
        const box = row.querySelector(selector)?.getBoundingClientRect();
        return box && box.width > 0 && box.height > 0 ? [box.top, box.bottom] : null;
      })
    )
  );
}

/** Each line's boxes centred on its first box's band, and each line wholly below the one before. */
function assertLines(spans, lines, where) {
  let above = -Infinity;
  for (const [line, boxes] of spans.entries()) {
    const missing = boxes.indexOf(null);
    if (missing !== -1) {
      throw refusal(CODES.CONTROL_MISSING, `${where} has no visible ${lines[line][missing]}`);
    }
    const [bandTop, bandBottom] = boxes[0];
    const stray = boxes.findIndex(([top, bottom]) => {
      const centre = (top + bottom) / 2;
      return centre < bandTop || centre > bandBottom;
    });
    if (stray !== -1) {
      throw refusal(
        CODES.CONTROL_OFF_LINE,
        `${where}: ${lines[line][stray]} is off line ${line + 1}`
      );
    }
    const top = Math.min(...boxes.map(([edge]) => edge));
    if (top < above) {
      throw refusal(
        CODES.LINE_RIDES_UP,
        `${where}: line ${line + 1} starts at ${top}px, above line ${line}'s ${above}px end`
      );
    }
    above = Math.max(...boxes.map(([, edge]) => edge));
  }
}

function boxEdge(elements, key) {
  return elements.map((element) => element.getBoundingClientRect()[key]);
}

/** Every match of `selector` through `measure`; fewer than `least` would make the check vacuous. */
async function measureAll(page, selector, { label, least = 1, measure, arg = null }) {
  const locator = page.locator(selector);
  const count = await locator.count();
  if (count < least) {
    throw refusal(
      CODES.SELECTOR_TOO_FEW,
      `${label}: "${selector}" matched ${count}, fewer than the ${least} it measures`
    );
  }
  return locator.evaluateAll(measure, arg);
}

async function requiredLocator(page, selector, kind, label) {
  const locator = page.locator(selector);
  const count = await locator.count();
  if (count !== 1) {
    const [code, detail] =
      count === 0
        ? [CODES.SELECTOR_NOT_FOUND, 'was not found']
        : [CODES.SELECTOR_AMBIGUOUS, `matched ${count} elements`];
    throw refusal(code, `${label}: ${kind} selector "${selector}" ${detail}`);
  }
  return locator;
}

function resolvedTracks(value) {
  const tracks = [];
  let token = '';
  let parentheses = 0;
  let brackets = 0;
  for (const character of value) {
    if (character === '(') parentheses += 1;
    if (character === ')') parentheses -= 1;
    if (character === '[') brackets += 1;
    if (character === ']') brackets -= 1;
    if (/\s/.test(character) && parentheses === 0 && brackets === 0) {
      if (token && !token.startsWith('[')) tracks.push(token);
      token = '';
      continue;
    }
    token += character;
  }
  if (token && !token.startsWith('[')) tracks.push(token);
  return tracks;
}
