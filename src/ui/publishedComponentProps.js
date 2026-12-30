/**
 * The published component seam's prop kinds: each shipped kind's copier, the
 * `callback` and `aria` kinds' among them and the `value` kind's, and the
 * validated copy of the props one mount or update renders. Plain JS with no Svelte import, so the
 * seam and its tests read it without Svelte.
 * The contract is `openspec/specs/ui-extension-points/spec.md` § Published UI Components.
 */
import { containsLabel } from './labelInName.js';
import { changeKeys, isValuePrimitive } from './publishedComponentValues.js';

export const PREFIX = 'Fabricate | published components: ';
const DATA_ATTRIBUTE = /^data-[a-z0-9-]+$/;
const ATTRIBUTE_TYPES = new Set(['string', 'number', 'boolean']);

/**
 * The rest names an entry whose `restOn` is `'control'` refuses, because each would replace the
 * control's own keyboard mark (`data-keyboard-focus`), or be read off the control by Foundry: a
 * window action on a press (`data-action`), a cursor at the next pointer release (`data-cursor`),
 * a tooltip on pointer entry (`data-tooltip` and every name that starts `data-tooltip-`); or
 * because Fabricate's own stylesheet reads it off its own buttons (`data-validation-focused`,
 * which draws the keyboard ring under a Fabricate root, and `data-essence-sort-direction`).
 */
export const RESERVED_ON_A_CONTROL =
  /^data-(?:keyboard-focus|action|cursor|validation-focused|essence-sort-direction|tooltip(?:-[a-z0-9-]*)?)$/;

/**
 * The rest name an entry stating `tooltip: true` also refuses: Foundry pins a copy of a tooltip it
 * opens on a `data-locked` element, and the control's own closes never reach that copy.
 */
export const RESERVED_ON_A_TOOLTIP = /^data-locked$/;

/** Stable `code`s a refusal carries where a caller branches on its reason. */
export const PUBLISHED_PROP_REFUSAL_CODES = Object.freeze({
  REQUIRED_EMPTY: 'PUBLISHED_PROP_REQUIRED_EMPTY',
});

/** The seam's refusal; `code`, when given, is one of {@link PUBLISHED_PROP_REFUSAL_CODES}. */
export const refuse = (message, code = null) => {
  const error = new TypeError(PREFIX + message);
  if (code !== null) error.code = code;
  return error;
};

/** M10: a function anywhere but as the whole value of a `callback` key, named by its top-level key. */
const refuseFunction = (key) => refuse(`"${key}" must not hold a function`);

// One step from a null prototype, so a null-prototype or cross-realm plain object passes.
function hasPlainPrototype(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === null || Object.getPrototypeOf(proto) === null;
}

/** A deep copy of one prop value, refusing a function at any depth (M10), non-data (M11) and cycles (M12). */
function copyData(value, key, ancestors) {
  if (typeof value === 'function') throw refuseFunction(key);
  if (value === null || typeof value !== 'object') return value;
  if (ancestors.has(value)) throw refuse(`"${key}" holds a cycle`);
  const isArray = Array.isArray(value);
  if (!isArray && !hasPlainPrototype(value)) throw refuse(`"${key}" must be data`);
  ancestors.add(value);
  const copy = isArray ? value.map((item) => copyData(item, key, ancestors)) : {};
  if (!isArray) {
    for (const [name, item] of Object.entries(value)) {
      const field = copyData(item, key, ancestors);
      Object.defineProperty(copy, name, { value: field, enumerable: true, writable: true });
    }
  }
  ancestors.delete(value);
  return copy;
}

/** One `text` value: a string as passed, `undefined` as absent, a function M10, else M14. */
function copyText(value, key) {
  if (typeof value === 'function') throw refuseFunction(key);
  if (value !== undefined && typeof value !== 'string') throw refuse(`"${key}" must be a string`);
  return value;
}

/** One `slot` value: a boolean as passed, `undefined` as absent, a function M10, else M15. */
function copySlot(value, key) {
  if (typeof value === 'function') throw refuseFunction(key);
  if (value !== undefined && typeof value !== 'boolean') {
    throw refuse(`"${key}" is a slot and takes true or false`);
  }
  return value;
}

/**
 * One `callback` value: a function by identity, `undefined` as absent, else M17. Tested with
 * `typeof`, so a function from another realm passes.
 */
function copyCallback(value, key) {
  if (value !== undefined && typeof value !== 'function') {
    throw refuse(`"${key}" must be a function`);
  }
  return value;
}

/**
 * One `aria` value. It accepts a string, number or boolean as passed, and `undefined` as absent,
 * which writes no attribute. It refuses a function with M10 and any other type (an object, an
 * array, `null`, a symbol or a bigint) with M13, `"<key>" must be a string, number or boolean`.
 * No value is coerced here, because the host writes it as the attribute's value, so `false` is
 * written as `"false"`.
 */
function copyAria(value, key) {
  if (typeof value === 'function') throw refuseFunction(key);
  if (value !== undefined && !ATTRIBUTE_TYPES.has(typeof value)) {
    throw refuse(`"${key}" must be a string, number or boolean`);
  }
  return value;
}

/** One `value` value: a string, number, boolean or `null` as passed, `undefined` as absent, a function M10, else M20. */
function copyValue(value, key) {
  if (typeof value === 'function') throw refuseFunction(key);
  if (value !== undefined && !isValuePrimitive(value)) {
    throw refuse(`"${key}" must be a string, number, boolean or null`);
  }
  return value;
}

/**
 * The per-item members the seam drops from a copy of a published `data` value, each as
 * `<Entry>.<key>.<member>`: the entry's `data` key, then any members that hold the items below it
 * (an array is read item by item, an object as one item), then the member dropped. A component
 * that spreads such a member as attributes would otherwise let a caller write them.
 * `tests/published-component-ratchet.test.js` holds it and `DATA_ATTRIBUTE_ITEM_MEMBERS` together
 * against the spreads the published closures draw.
 */
export const STRIPPED_ITEM_MEMBERS = Object.freeze([
  'InfoStrip.facts.props',
  'PickerRow.amount.inputProps',
  'EditorValidationSurface.groups.dataAttrs',
  'EditorValidationSurface.groups.rows.dataAttrs',
]);

/**
 * `value` with the member that `path` ends at replaced in each item it holds by `change(member)`,
 * and dropped where that answers `undefined`, as a new tree. An array is read item by item and an
 * object as one item; a value that is not an array or a plain object (a primitive, `null`) is
 * returned as it is.
 */
function changeMember(value, path, change) {
  if (Array.isArray(value)) return value.map((item) => changeMember(item, path, change));
  if (!hasPlainPrototype(value)) return value;
  const [head, ...below] = path;
  const copy = {};
  for (const [name, field] of Object.entries(value)) {
    const leaf = name === head && below.length === 0;
    const kept = name === head && !leaf ? changeMember(field, below, change) : field;
    const next = leaf ? change(field) : kept;
    if (leaf && next === undefined) continue;
    Object.defineProperty(copy, name, { value: next, enumerable: true, writable: true });
  }
  return copy;
}

/** `value` with the member that `path` ends at dropped from each item it holds, as `changeMember` reads it. */
export const withoutMember = (value, path) => changeMember(value, path, () => {});

/**
 * The per-item members, named as `STRIPPED_ITEM_MEMBERS` names its rows, that the seam passes as
 * attributes holding only the scalar `data-*` names a control may carry: each is spread on an
 * element, so a name outside `RESERVED_ON_A_CONTROL` is all a companion can hook.
 */
export const DATA_ATTRIBUTE_ITEM_MEMBERS = Object.freeze([
  'DataTable.rows.data',
  'LogList.entries.props',
  'LogList.entries.outcome.props',
]);

const isDataAttribute = ([name, value]) =>
  DATA_ATTRIBUTE.test(name) &&
  ATTRIBUTE_TYPES.has(typeof value) &&
  !RESERVED_ON_A_CONTROL.test(name);

/**
 * A spread member's attributes: its own scalar `data-*` names a control may carry, as a new
 * object, or `undefined`, dropping the member, when it is not a plain object.
 */
export function dataAttributesOf(member) {
  if (!hasPlainPrototype(member)) return;
  return Object.fromEntries(Object.entries(member).filter(isDataAttribute));
}

const pathsOf = (specs) =>
  Map.groupBy(
    specs.map((spec) => {
      const [entry, key, ...path] = spec.split('.');
      return { id: `${entry}.${key}`, path };
    }),
    ({ id }) => id
  );

const STRIPPED_PATHS = pathsOf(STRIPPED_ITEM_MEMBERS);
const ATTRIBUTE_PATHS = pathsOf(DATA_ATTRIBUTE_ITEM_MEMBERS);

/**
 * The only per-item members the seam passes from a published `data` value, each as `<Entry>.<key>`,
 * or as `<Entry>.<key>.<member>` for the items a member of each item holds. It names a
 * key whose component draws a member the published form does not state, such as a `FillBar` share's
 * inline `color`, which no attribute spread carries and so no stripped row can name.
 */
export const ALLOWED_ITEM_MEMBERS = Object.freeze({
  // An item's `hook` and `title` are plain attributes, so a spread row cannot name them.
  'ActionMenu.items': Object.freeze([
    'id',
    'label',
    'icon',
    'disabled',
    'danger',
    'tone',
    'disabledReason',
  ]),
  // A tab's `tierGated` padlock is a premium signal, which a published component never draws.
  'EditorTabs.tabs': Object.freeze(['id', 'icon', 'label', 'count', 'ariaLabel', 'tooltip']),
  // A row's `action` and the names Fabricate's own callers write stay Fabricate's.
  'EditorValidationSurface.groups': Object.freeze(['id', 'icon', 'label', 'rows']),
  'EditorValidationSurface.groups.rows': Object.freeze([
    'target',
    'address',
    'status',
    'subject',
    'text',
    'viewLabel',
  ]),
  // An empty table's published action is its label and glyph; the press is `onEmptyAction`.
  'DataTable.empty.action': Object.freeze(['label', 'icon']),
  'FillBar.shares': Object.freeze(['weight', 'tone']),
  'Select.options': Object.freeze([
    'value',
    'label',
    'valueLabel',
    'hint',
    'icon',
    'level',
    'group',
  ]),
  'SortableList.items': Object.freeze(['id', 'label', 'detail']),
  // An option's `data` is spread on its row inside the panel's snippet, which no stripped row traces.
  'SetPicker.options': Object.freeze(['id', 'label', 'meta', 'img']),
  'StageBars.stages.shares': Object.freeze(['weight', 'tone']),
});

const ALLOWED_PATHS = Map.groupBy(
  Object.entries(ALLOWED_ITEM_MEMBERS).map(([spec, allowed]) => {
    const [entry, key, ...path] = spec.split('.');
    return { id: `${entry}.${key}`, path, allowed };
  }),
  ({ id }) => id
);

/**
 * `value` with each item reduced to the members `allowed` names, as a new tree. An array is read item
 * by item and an object as one item; a value that is not an array or a plain object is returned as it is.
 */
export function onlyMembers(value, allowed) {
  if (Array.isArray(value)) return value.map((item) => onlyMembers(item, allowed));
  if (!hasPlainPrototype(value)) return value;
  const copy = {};
  for (const name of allowed) {
    if (!Object.hasOwn(value, name)) continue;
    Object.defineProperty(copy, name, {
      value: value[name],
      enumerable: true,
      writable: true,
    });
  }
  return copy;
}

/**
 * `value` with the items below the member `path` names reduced by `onlyMembers` to `allowed`, as a
 * new tree, read as `withoutMember` reads its path; an empty `path` reduces `value`'s own items.
 */
export function onlyMembersAt(value, path, allowed) {
  if (path.length === 0) return onlyMembers(value, allowed);
  if (Array.isArray(value)) return value.map((item) => onlyMembersAt(item, path, allowed));
  if (!hasPlainPrototype(value)) return value;
  const [head, ...below] = path;
  const copy = {};
  for (const [name, field] of Object.entries(value)) {
    const kept = name === head ? onlyMembersAt(field, below, allowed) : field;
    Object.defineProperty(copy, name, { value: kept, enumerable: true, writable: true });
  }
  return copy;
}

/**
 * The values the seam withholds from a published `data` key, each as `<Entry>.<key>.<value>`: the
 * component draws them for Fabricate's own callers alone, so the seam passes `undefined` in their
 * place and the key draws its default; `Chip`'s unpublished tones too,
 * and `Typeahead`'s compact density.
 */
export const WITHHELD_VALUES = Object.freeze([
  'SearchField.density.compact',
  'Typeahead.density.compact',
  ...['active', 'disabled', 'negative', 'muted', 'tag', 'secondary', 'subtle'].map(
    (tone) => `Chip.tone.${tone}`
  ),
]);
const WITHHELD = new Set(WITHHELD_VALUES);

/**
 * The validated copy of one `data` value, less the per-item members `STRIPPED_ITEM_MEMBERS` names,
 * with those `DATA_ATTRIBUTE_ITEM_MEMBERS` names reduced to their data attributes, and holding only
 * those `ALLOWED_ITEM_MEMBERS` names, or `undefined` for a withheld value.
 */
function strippedCopy(entry, key, value) {
  const id = `${entry.name}.${key}`;
  if (typeof value === 'string' && WITHHELD.has(`${id}.${value}`)) return;
  const stripped = (STRIPPED_PATHS.get(id) ?? []).reduce(
    (copy, { path }) => withoutMember(copy, path),
    value
  );
  const kept = (ATTRIBUTE_PATHS.get(id) ?? []).reduce(
    (copy, { path }) => changeMember(copy, path, dataAttributesOf),
    stripped
  );
  return (ALLOWED_PATHS.get(id) ?? []).reduce(
    (copy, { path, allowed }) => onlyMembersAt(copy, path, allowed),
    kept
  );
}

/** Each shipped prop kind's copier; registration refuses a kind this table does not hold. */
export const SHIPPED_KINDS = Object.freeze({
  data: (value, key) => copyData(value, key, new Set()),
  text: copyText,
  slot: copySlot,
  itemSlot: copySlot,
  callback: copyCallback,
  aria: copyAria,
  value: copyValue,
});

/** M13: a rest key is a data attribute holding a scalar, and no name the entry reserves. */
function assertRestKey(entry, key, value) {
  if (!(DATA_ATTRIBUTE.test(key) && ATTRIBUTE_TYPES.has(typeof value))) {
    throw refuse(`"${key}" is not a data attribute`);
  }
  const reserved =
    RESERVED_ON_A_CONTROL.test(key) || (entry.tooltip === true && RESERVED_ON_A_TOOLTIP.test(key));
  if (entry.restOn === 'control' && reserved) {
    throw refuse(`"${key}" is reserved on ${entry.name}`);
  }
}

/** A key's kind: its entry's, `callback` for a value key's synthesised change key, else `null`. */
function kindOf(entry, key) {
  if (Object.hasOwn(entry.props, key)) return entry.props[key].kind;
  return Object.hasOwn(changeKeys(entry), key) ? 'callback' : null;
}

const isNonBlank = (value) => typeof value === 'string' && value.trim() !== '';

/**
 * M9 for an empty `required` key, waived where it states `waivedBy` and each key that names holds
 * a non-blank string; where only some do, the fault names the first that does not.
 */
function assertRequiredKey(entry, key, waivedBy, copy) {
  const missing = (waivedBy ?? []).filter((name) => !isNonBlank(copy[name]));
  if (waivedBy !== undefined && missing.length === 0) return;
  if (waivedBy === undefined || missing.length === waivedBy.length) {
    throw refuse(
      `${entry.name} requires a non-empty "${key}"`,
      PUBLISHED_PROP_REFUSAL_CODES.REQUIRED_EMPTY
    );
  }
  throw refuse(`${entry.name} requires a non-blank "${missing[0]}" when "${key}" is empty`);
}

/** Whether a `waivedBy` key holds a blank string beside every key it lists non-blank. */
const isBlankWaived = ({ waivedBy }, value, copy) =>
  waivedBy !== undefined &&
  typeof value === 'string' &&
  !isNonBlank(value) &&
  waivedBy.every((name) => isNonBlank(copy[name]));

/** The `text` keys of `entry` that a `contains` key names: the visible words a name must hold. */
const namedTextKeys = (entry) =>
  new Set(
    Object.values(entry.props)
      .map(({ contains }) => contains)
      .filter((key) => key !== undefined)
  );

/** The keys that name or label a control, which M9 holds to a non-blank string when `required`. */
const NAME_KEYS = new Set(['ariaLabel', 'label', 'title', 'legend']);

/**
 * Whether `key` is a `required` name key with no partner that states its own rule: not one a
 * `contains` key names, which M22 holds to the words, nor one a `waivedBy` or `waivedWhen` lets
 * go, which M9 already judges blank beside its waivers.
 */
const isBareNameKey = (key, spec, named) =>
  NAME_KEYS.has(key) &&
  spec.required === true &&
  !named.has(key) &&
  spec.waivedBy === undefined &&
  spec.waivedWhen === undefined;

/** The final display text keys, outside `NAME_KEYS`, that refuse a string of whitespace alone. */
const BLANK_REFUSING_TEXT = new Set([
  'Caption.text',
  'ListState.loadingLabel',
  'ListState.retryLabel',
]);

/** M9's refusal of a bare name key holding a blank string or a non-string. */
function assertBareName(entry, key, spec, named, value) {
  if (value === undefined || value === '') return;
  const blankText = BLANK_REFUSING_TEXT.has(`${entry.name}.${key}`) && typeof value === 'string';
  if (!blankText && !isBareNameKey(key, spec, named)) return;
  if (!isNonBlank(value)) throw refuse(`${entry.name} requires a non-blank string "${key}"`);
}

/**
 * M9 over a validated copy, in manifest order: a `required` key absent, `''` or, where a `contains`
 * key names it, whitespace alone, unless waived, or a `requiredWhen` one so while the data key it
 * names is truthy. A bare `required` name key (`ariaLabel`, `label`, `title`,
 * `legend`) also refuses a blank string and any non-string, and a `BLANK_REFUSING_TEXT` key a
 * string of whitespace alone. A waived key holding a
 * blank string is dropped from the copy, so the component draws its waived form. A
 * key whose `waivedWhen` names a key holding `true` is never refused as empty.
 */
function assertRequired(entry, copy) {
  const named = namedTextKeys(entry);
  for (const [key, spec] of Object.entries(entry.props)) {
    if (isBlankWaived(spec, copy[key], copy)) copy[key] = undefined;
    assertBareName(entry, key, spec, named, copy[key]);
    const blank = named.has(key) && typeof copy[key] === 'string' && !isNonBlank(copy[key]);
    if (!blank && copy[key] !== undefined && copy[key] !== '') continue;
    if (spec.waivedWhen !== undefined && copy[spec.waivedWhen] === true) continue;
    if (spec.required === true) {
      assertRequiredKey(entry, key, spec.waivedBy, copy);
      continue;
    }
    const guard = spec.requiredWhen;
    if (guard !== undefined && copy[guard]) {
      throw refuse(`${entry.name} requires a non-empty "${key}" when "${guard}" is truthy`);
    }
  }
}

/**
 * M24 over a `keyedBy` key's passed value: not an array, or holding an item that is not a plain
 * object, whose `member` is not a non-empty string, or whose `member` an earlier item holds.
 */
function assertKeyedItems(key, value, member) {
  if (!Array.isArray(value)) throw refuse(`"${key}" must be an array`);
  const seen = new Set();
  for (const [index, item] of value.entries()) {
    const at = `${key}[${index}]`;
    if (!hasPlainPrototype(item)) throw refuse(`"${at}" must be a plain object`);
    const id = item[member];
    if (typeof id !== 'string' || id === '') {
      throw refuse(`"${at}.${member}" must be a non-empty string`);
    }
    if (seen.has(id)) throw refuse(`"${at}.${member}" repeats ${JSON.stringify(id)}`);
    seen.add(id);
  }
}

/**
 * M24 over a validated copy: a `data` key stating `listMember` or `onlyMembers`, passed, whose value
 * is not a plain object, whose `listMember` is not an array, which holds a member its
 * `onlyMembers` does not list, or which holds a member `ALLOWED_ITEM_MEMBERS` reduces that is not a
 * plain object, and a `keyedBy` key as `assertKeyedItems` refuses it.
 */
function assertShape(entry, copy) {
  for (const [key, { keyedBy }] of Object.entries(entry.props)) {
    if (keyedBy !== undefined && copy[key] !== undefined) {
      assertKeyedItems(key, copy[key], keyedBy);
    }
  }
  for (const [key, { listMember, onlyMembers }] of Object.entries(entry.props)) {
    if ((listMember === undefined && onlyMembers === undefined) || copy[key] === undefined)
      continue;
    const value = copy[key];
    if (!hasPlainPrototype(value) || Array.isArray(value)) {
      throw refuse(`"${key}" must be a plain object`);
    }
    if (listMember !== undefined && !Array.isArray(value[listMember])) {
      throw refuse(`"${key}.${listMember}" must be an array`);
    }
    const stray = Object.keys(value).find((name) => onlyMembers && !onlyMembers.includes(name));
    if (stray !== undefined) throw refuse(`"${key}.${stray}" is not a member of "${key}"`);
    assertReducedMembers(entry, key, value);
  }
}

/** M24 over a plain-object key's members that `ALLOWED_ITEM_MEMBERS` reduces: each a plain object. */
function assertReducedMembers(entry, key, value) {
  for (const { path } of ALLOWED_PATHS.get(`${entry.name}.${key}`) ?? []) {
    const member = value[path[0]];
    if (path.length !== 1 || member === undefined || hasPlainPrototype(member)) continue;
    throw refuse(`"${key}.${path[0]}" must be a plain object`);
  }
}

/** M23 over a validated copy: a key passed while the key its `refusedWhen` names holds `true`. */
function assertNotRefused(entry, copy) {
  for (const [key, { refusedWhen }] of Object.entries(entry.props)) {
    if (refusedWhen === undefined || copy[key] === undefined || copy[refusedWhen] !== true)
      continue;
    throw refuse(`"${key}" is refused when "${refusedWhen}" is true`);
  }
}

/** A value M22 compares a name with: a number by its digits, anything else as it is. */
const asLabel = (value) => (typeof value === 'number' ? String(value) : value);

/** M22's refusal of a non-blank string `name` that does not hold the string `text`. */
function assertHolds(name, text, key, other) {
  if (typeof name !== 'string' || typeof text !== 'string' || !name.trim()) return;
  if (containsLabel(name, text)) return;
  const tail = `(${JSON.stringify(text)} is not in ${JSON.stringify(name)})`;
  throw refuse(`"${key}" must contain the text of "${other}" ${tail}`);
}

/** M22 over each item of `items`, an array: each member `pairs` names against its paired member. */
function assertItemsHold(key, items, pairs) {
  for (const [index, item] of items.entries()) {
    for (const [member, other] of Object.entries(pairs)) {
      const [name, shown] = [item?.[member], asLabel(item?.[other])];
      assertHolds(name, shown, `${key}[${index}].${member}`, `${key}[${index}].${other}`);
    }
  }
}

/**
 * M22 over a validated copy, after M9: a key stating `contains` whose non-blank string does not
 * hold the text of the key it names, a number by its digits, as a name must hold its visible label
 * (WCAG 2.5.3), and an array item's member an `itemContains` pairs with another of that item.
 * A `contains` key holding a blank string or any other kind of value is dropped from the copy first,
 * so it writes no name and the label stays the name; the drop runs after M9, so a
 * `contains` key is never `required`.
 */
function assertContains(entry, copy) {
  for (const [key, { contains, itemContains }] of Object.entries(entry.props)) {
    if (contains !== undefined && Object.hasOwn(copy, key) && !isNonBlank(copy[key])) {
      copy[key] = undefined;
    }
    if (contains !== undefined) assertHolds(copy[key], asLabel(copy[contains]), key, contains);
    if (itemContains !== undefined && Array.isArray(copy[key])) {
      assertItemsHold(key, copy[key], itemContains);
    }
  }
}

/**
 * The validated copy one mount or update renders: M7, M8, M10-M15, M17 and M20, then M9, M24, M23
 * and M22.
 * A `data` value in it lacks the members `STRIPPED_ITEM_MEMBERS` names, and the caller's own object
 * is never changed. Each key is configurable, so the seam can drop an absent callback key from it.
 */
export function copyProps(entry, props) {
  if (!hasPlainPrototype(props)) throw refuse('props must be a plain object');
  const copy = {};
  for (const [key, raw] of Object.entries(props)) {
    const kind = kindOf(entry, key);
    if (!kind && !entry.rest) throw refuse(`"${key}" is not a prop of ${entry.name}`);
    const copied = SHIPPED_KINDS[kind ?? 'data'](raw, key);
    if (!kind) assertRestKey(entry, key, copied);
    const value = kind === 'data' ? strippedCopy(entry, key, copied) : copied;
    const own = { value, enumerable: true, writable: true, configurable: true };
    Object.defineProperty(copy, key, own);
  }
  assertRequired(entry, copy);
  assertShape(entry, copy);
  assertNotRefused(entry, copy);
  assertContains(entry, copy);
  return copy;
}
