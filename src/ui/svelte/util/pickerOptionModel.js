// The arithmetic behind a picker's option list: which rows survive the query, how they bucket, what
// a cursor may index and the copy that counts or replaces them, plus the async source's
// request order and the trigger snippet's spread. Mount-free, so
// `tests/util/picker-option-model.test.js` is its whole test.

// A leaf, but every importer's mounted harness must list this file in `rawModules`; one that does
// not throws in `before()`, or hangs, reported either way as `# cancelled` rather than `# fail`.

const UNGROUPED_BUCKET_ID = '__ungrouped';

/** The default filter: rows whose label contains the query, which arrives already trimmed and lower-cased (see `normalizedSearch`). */
export function labelSubstringFilter(options, query) {
  if (!query) return options;
  return options.filter((option) =>
    String(option.label || '')
      .toLowerCase()
      .includes(query)
  );
}

/** `labelSubstringFilter` that also keeps a row whose `hint` contains the query. */
export function labelOrHintSubstringFilter(options, query) {
  if (!query) return options;
  return options.filter((option) =>
    [option.label, option.hint].some((text) =>
      String(text || '')
        .toLowerCase()
        .includes(query)
    )
  );
}

/** `filter` that also keeps a row whose `valueLabel` contains the query, in list order. */
export function withValueLabel(filter) {
  return (options, query) => {
    if (!query) return options;
    const kept = new Set(filter(options, query));
    const named = (option) =>
      String(option.valueLabel || '')
        .toLowerCase()
        .includes(query);
    return options.filter((option) => kept.has(option) || named(option));
  };
}

/** `labelSubstringFilter` that also keeps a row whose `meta` contains the query. */
export function labelOrMetaSubstringFilter(options, query) {
  if (!query) return options;
  return options.filter((option) =>
    [option.label, option.meta].some((text) =>
      String(text || '')
        .toLowerCase()
        .includes(query)
    )
  );
}

/**
 * Each option's drawn tree level and, at level 1, the label of the level-0 option above it and
 * whether that option draws a glyph. A numeric level of 1 or more draws at 1 and any other value
 * at 0, so the tree is two levels deep, and a nested option with no option above it draws at 0.
 */
export function optionTreeLevels(options) {
  let parent = null;
  return options.map((option) => {
    const nested = typeof option?.level === 'number' && option.level >= 1;
    if (nested && parent !== null) return { level: 1, ...parent };
    parent = { parent: String(option?.label ?? ''), parentGlyph: Boolean(option?.icon) };
    return { level: 0, parent: '', parentGlyph: false };
  });
}

/** A label as the create row compares it: trimmed, inner whitespace collapsed, lower-cased. */
const comparableLabel = (label) =>
  String(label ?? '')
    .trim()
    .replaceAll(/\s+/g, ' ')
    .toLowerCase();

/**
 * The query-aware `footerAction` of a select's create row: offered for a trimmed query that no
 * option's label already names, ignoring case and runs of whitespace, and handing `onPress` that query.
 */
export function createRowAction({ template, labels, onPress }) {
  const taken = new Set(labels.map(comparableLabel));
  return {
    template,
    hook: 'create',
    offer: (typed) => !taken.has(comparableLabel(typed)),
    onActivate: ({ query }) => onPress(query),
  };
}

/**
 * `filter` for a tree drawn by `level`: a level-0 row the query drops is still listed above each
 * level-1 row it keeps, as a copy marked `filterContext` and `data-filter-context`, so a child never
 * draws under another parent.
 */
export function withTreeParents(filter) {
  return (options, query) => {
    const kept = filter(options, query);
    if (!query) return kept;
    const matched = new Set(kept);
    const listed = [];
    let parent = null;
    for (const option of options) {
      if (option.level !== 1) parent = { option, listed: matched.has(option) };
      if (!matched.has(option)) continue;
      if (option.level === 1 && parent && !parent.listed) {
        const data = { ...parent.option.data, 'data-filter-context': '' };
        listed.push({ ...parent.option, filterContext: true, data });
        parent.listed = true;
      }
      listed.push(option);
    }
    return listed;
  };
}

/**
 * The rows bucketed in declared-group order, each carrying the flat-order `offset` its first row
 * sits at; unknown-group and ungrouped rows land last in one unlabelled bucket, and an emptied
 * bucket disappears, and no declared group answers with no buckets.
 */
export function groupedOptionBuckets(options, groups) {
  const declared = Array.isArray(groups) ? groups.filter((group) => group?.id) : [];
  if (declared.length === 0) return [];
  const known = new Set(declared.map((group) => group.id));
  const buckets = declared.map((group) => ({
    id: group.id,
    label: group.label || '',
    options: options.filter((option) => option.group === group.id),
  }));
  const ungrouped = options.filter((option) => !known.has(option.group));
  if (ungrouped.length > 0) {
    buckets.push({ id: UNGROUPED_BUCKET_ID, label: '', options: ungrouped });
  }
  let offset = 0;
  return buckets
    .filter((bucket) => bucket.options.length > 0)
    .map((bucket) => {
      const positioned = { ...bucket, offset };
      offset += bucket.options.length;
      return positioned;
    });
}

/** The order the rows render in, which is what every cursor index counts along. */
export function renderedOptionOrder(buckets, options) {
  return buckets.length > 0 ? buckets.flatMap((bucket) => bucket.options) : options;
}

/** The stamp a cursor position is recorded against; it moves whenever the rows can have changed. */
export function optionListGeneration({ open, query, options }) {
  return [
    open ? 'open' : 'closed',
    query,
    options.length,
    options[0]?.id ?? '',
    options.at(-1)?.id ?? '',
  ].join('/');
}

/** Where the cursor is now, or -1 when its stamp is stale or its position is past the end. */
export function activeCursorIndex(cursor, generation, count) {
  return cursor?.generation === generation && cursor.index < count ? cursor.index : -1;
}

/** The chosen ids as a set, and only in `multiple` mode — the scalar mode compares one id instead. */
export function selectedOptionIds(value, multiple) {
  if (!multiple) return new Set();
  return new Set(Array.isArray(value) ? value : [value]);
}

/** The caller's count template with this pass's numbers in it, so its words stay the caller's. */
export function filteredCountLabel(template, matched, total) {
  return String(template).replace('{matched}', String(matched)).replace('{total}', String(total));
}

/** A grid's cells per row: 2 to 6, the counts the sheet draws, and 1 for any other value or the list form. */
export function gridColumnCount(as, columns) {
  return as === 'grid' && Number.isInteger(columns) && columns >= 2 && columns <= 6 ? columns : 1;
}

/** Where `close()` returns focus: an anchored picker's anchor while connected, else the nearest `[tabindex]` container when one exists (none: focus is left to the browser); otherwise the trigger. */
export function focusReturnTarget(origin, root) {
  if ('anchor' in origin) {
    return origin.anchor?.isConnected ? origin.anchor : (root?.closest?.('[tabindex]') ?? null);
  }
  const target = origin.trigger ?? root?.querySelector?.('button');
  return target?.isConnected === false ? null : (target ?? null);
}

/**
 * Calls `onLost` when a mutation under `root` leaves `resolve()` answering no connected anchor;
 * returns the disconnect. `root` is the anchor's own document unless given, since a Foundry 14
 * detached window's anchor is not in this one; that reads `resolve()` once, so an effect calls
 * this untracked.
 */
export function watchAnchor(
  resolve,
  onLost,
  root = resolve()?.ownerDocument ?? globalThis.document,
  Observer = globalThis.MutationObserver
) {
  const observer = new Observer(() => {
    if (!resolve()?.isConnected) onLost();
  });
  observer.observe(root, { childList: true, subtree: true });
  return () => observer.disconnect();
}

/** The picker's own copy, each entry as `[key, fallback]`. */
export const PICKER_COPY = Object.freeze({
  error: Object.freeze(['FABRICATE.Common.Picker.Error', 'The list could not load']),
  loading: Object.freeze(['FABRICATE.Common.Picker.Loading', 'Loading…']),
  noMatches: Object.freeze(['FABRICATE.Common.Picker.NoMatches', 'No matches']),
  gridHints: Object.freeze([
    'FABRICATE.Common.Picker.KeyHints.Grid',
    '←↑↓→ move · ↵ pick · esc close',
  ]),
  listHints: Object.freeze([
    'FABRICATE.Common.Picker.KeyHints.List',
    '↑↓ move · ↵ pick · esc close',
  ]),
});

/**
 * `(name) => text`: the `PICKER_COPY` entry `name` translated by `localize`, the app root's
 * localizer, else its fallback, which is what a tree mounted with none draws.
 */
export function pickerCopy(localize) {
  return (name) => {
    const [key, fallback] = PICKER_COPY[name];
    const translated = typeof localize === 'function' ? localize(key) : '';
    return translated && translated !== key ? translated : fallback;
  };
}

/** A list holding nothing takes the caller's hint and detail; a list the query emptied takes the no-matches line and no detail. */
export function pickerEmptiness({ total, matched, noMatchesText, emptyHint, emptyDetail }) {
  const filteredToNothing = total > 0 && matched === 0;
  return {
    message: filteredToNothing ? noMatchesText : emptyHint,
    body: filteredToNothing ? '' : emptyDetail,
  };
}

/** The state an async `source` starts each panel session from: no rows yet, and pending. */
export const PENDING_SOURCE = Object.freeze({ rows: [], total: 0, pending: true, failed: false });

/** A refinement's state: the rows and total the last answer settled stay listed, marked pending. */
export function refiningSource(state) {
  return { ...state, pending: true, failed: false };
}

/**
 * A runner that settles only its LATEST request: `run(source, query, settle)` calls
 * `source(query)` and hands `settle` the source state it resolved to, while a request that an
 * earlier call started and a later call overtook settles nothing, however late it arrives; a call
 * with no source starts nothing and so only retires every request still out.
 */
export function latestSourceRequest() {
  let latest = 0;
  return (source, query, settle) => {
    const ticket = ++latest;
    if (!source) return;
    Promise.resolve()
      .then(() => source(query))
      .then(
        (result) => ticket === latest && settle(sourceRows(result)),
        () => ticket === latest && settle({ rows: [], total: 0, pending: false, failed: true })
      );
  };
}

/** A source's answer, an array or `{ options, total }`, as settled rows and the total they match within. */
export function sourceRows(result) {
  const rows = Array.isArray(result) ? result : (result?.options ?? []);
  const total = Number.isFinite(result?.total) ? result.total : rows.length;
  return { rows: Array.isArray(rows) ? rows : [], total, pending: false, failed: false };
}

/**
 * The panel's one status: an error replaces the list, a wait replaces it only while no row is
 * listed and otherwise marks the listed rows `refining`, and a settled list has none.
 */
export function pickerStatus({ failed, pending, rowCount, errorText, loadingText }) {
  if (failed) return { kind: 'error', text: errorText, replacesList: true };
  if (!pending) return null;
  if (rowCount > 0) return { kind: 'refining', text: '', replacesList: false };
  return { kind: 'loading', text: loadingText, replacesList: true };
}

/**
 * The rows a panel lists, how many of them matched, the total they match within and its one status:
 * a `source`'s settled answer or `options` through `filterOptions`, whose `filterContext` rows are
 * listed but not matched, and no row at all while a status replaces the list, so a row the panel
 * is not showing can be neither chosen nor pointed at.
 */
export function listedOptions(state) {
  const { source, remote, options, error, errorText, loadingText } = state;
  const sourced = Boolean(source);
  const rows = sourced ? remote.rows : state.filterOptions(options, state.query);
  const candidates = Array.isArray(rows) ? rows : [];
  const status = pickerStatus({
    failed: Boolean(error) || (sourced && remote.failed),
    pending: Boolean(state.loading) || (sourced && remote.pending),
    rowCount: candidates.length,
    errorText: error || errorText,
    loadingText,
  });
  const listed = status?.replacesList ? [] : candidates;
  return {
    rows: listed,
    matched: listed.filter((row) => !row?.filterContext).length,
    total: sourced ? remote.total : options.length,
    status,
  };
}

const CALLER_OWNED_TRIGGER_KEYS = new Set(['disabled', 'aria-disabled']);

/** The trigger attributes a `trigger` snippet may spread: no undefined value and no disabled pair, so the spread adds and never subtracts. */
export function spreadableTriggerAttributes(attributes) {
  const spreadable = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || CALLER_OWNED_TRIGGER_KEYS.has(key)) continue;
    spreadable[key] = value;
  }
  return spreadable;
}

/** What moving a membership from `before` to `after` adds and removes, each in its own list's order. */
export function membershipChange(before, after) {
  return {
    added: after.filter((id) => !before.includes(id)),
    removed: before.filter((id) => !after.includes(id)),
  };
}

/** A staged change laid over the live membership, so a member that changed under it is kept. */
export function stagedMembership(members, { added, removed }) {
  return [
    ...members.filter((id) => !removed.includes(id)),
    ...added.filter((id) => !members.includes(id)),
  ];
}
