/**
 * The requirement row's kind table and its mapping to both persisted shapes. `KIND_META` holds a
 * kind's icon, tone and label key under the model's match type or result kind, for the row's
 * plate, its kind select and the kind menu; `toValue` / `fromValue` carry an ingredient option or
 * a result entry to and from the row's `value`. A tone is a class suffix, not a colour: the
 * `is-<tone>` tint rules are in `styles/fabricate.css`.
 */

/** The ingredient match types, in the order an ingredient surface offers them. */
export const INGREDIENT_KINDS = Object.freeze(['component', 'tags', 'essence', 'currency']);

/**
 * The kind order every surface offers: the ingredient match types, then `knowledge`, which only a
 * result awards.
 *
 * `tool` is the Tools tab's one kind: a row that names a library Tool and carries no amount.
 * `standing` and `activity` are offered by no core surface: a companion that offers them owns
 * their persistence, and `toValue` / `fromValue` map neither.
 *
 * @type {ReadonlyArray<'component'|'tags'|'essence'|'currency'|'tool'|'knowledge'|'standing'|'activity'>}
 */
export const KIND_ORDER = Object.freeze([
  ...INGREDIENT_KINDS,
  'tool',
  'knowledge',
  'standing',
  'activity',
]);

/** `RESULT_KINDS` of `src/models/Result.js`, restated so this leaf imports no model. */
export const RESULT_ROW_KINDS = Object.freeze(['component', 'currency', 'knowledge']);

/**
 * Per kind: the Font Awesome glyph, the `is-<tone>` suffix its tint rules are written on, and
 * the localization key + English fallback for its one-word name.
 *
 * @type {Readonly<Record<string, { icon: string, tone: string, labelKey: string, label: string }>>}
 */
export const KIND_META = Object.freeze({
  component: Object.freeze({
    icon: 'fa-solid fa-cube',
    tone: 'component',
    labelKey: 'FABRICATE.Admin.Manager.Recipe.ComponentTypeLabel',
    label: 'Component',
  }),
  tags: Object.freeze({
    icon: 'fa-solid fa-tag',
    tone: 'tag',
    labelKey: 'FABRICATE.Admin.Manager.Recipe.TagTypeLabel',
    label: 'Tag',
  }),
  essence: Object.freeze({
    icon: 'fa-solid fa-flask-vial',
    tone: 'essence',
    labelKey: 'FABRICATE.Admin.Manager.Recipe.EssenceTypeLabel',
    label: 'Essence',
  }),
  currency: Object.freeze({
    icon: 'fa-solid fa-coins',
    tone: 'currency',
    labelKey: 'FABRICATE.Admin.Manager.Recipe.CurrencyTypeLabel',
    label: 'Currency',
  }),
  tool: Object.freeze({
    icon: 'fa-solid fa-screwdriver-wrench',
    tone: 'tool',
    labelKey: 'FABRICATE.Admin.Manager.Recipe.ToolTypeLabel',
    label: 'Tool',
  }),
  knowledge: Object.freeze({
    icon: 'fa-solid fa-book-open',
    tone: 'knowledge',
    labelKey: 'FABRICATE.Admin.Manager.Recipe.KnowledgeTypeLabel',
    label: 'Recipe knowledge',
  }),
  standing: Object.freeze({
    icon: 'fa-solid fa-handshake',
    tone: 'standing',
    labelKey: 'FABRICATE.Admin.Manager.Recipe.StandingTypeLabel',
    label: 'Standing',
  }),
  activity: Object.freeze({
    icon: 'fa-solid fa-flag-checkered',
    tone: 'activity',
    labelKey: 'FABRICATE.Admin.Manager.Recipe.ActivityTypeLabel',
    label: 'Activity',
  }),
});

/**
 * The meta for a match type, falling back to `component` — the kind a requirement is when it
 * says nothing else — rather than to undefined.
 *
 * @param {string} matchType a requirement option's `match.type`
 * @returns {{ icon: string, tone: string, labelKey: string, label: string }}
 */
export function kindMeta(matchType) {
  return KIND_META[matchType] || KIND_META.component;
}

/**
 * The kind menu's `ActionMenu` items: the offered `kinds` in table order, each carrying its glyph,
 * its tone and the `<hook>-<tone>` item hook, drawn as `data-menu-item`. Every trigger of the kind menu reads
 * this list, so the convert control and each adder state one subset in one order.
 *
 * @param {ReadonlyArray<string>} kinds the surface's offered match types or result kinds
 * @param {(key: string, fallback: string) => string} [translate] the caller's localizer
 * @param {string} [hook] the hook's prefix: `alternative`, `ingredient` or `result`; empty hooks the tone alone
 * @param {Record<string, string>} [words] the caller's own word per kind, which wins
 */
export function kindMenuItems(
  kinds,
  translate = (_key, fallback) => fallback,
  hook = 'alternative',
  words = {}
) {
  return KIND_ORDER.filter((kind) => kinds.includes(kind)).map((kind) => {
    const { icon, tone } = KIND_META[kind];
    return {
      id: kind,
      label: kindWord(kind, translate, words),
      icon,
      tone,
      hook: hook ? `${hook}-${tone}` : tone,
    };
  });
}

/**
 * The match types an ingredient surface offers: component and tag always, essence while the
 * system has any essence, and currency while its feature is enabled AND units exist, because
 * preset units are seeded even for a disabled system.
 */
export function offeredIngredientKinds({
  essenceOptions = [],
  currencyUnits = [],
  currencyEnabled = true,
} = {}) {
  return [
    'component',
    'tags',
    ...((essenceOptions || []).length > 0 ? ['essence'] : []),
    ...(currencyEnabled && (currencyUnits || []).length > 0 ? ['currency'] : []),
  ];
}

/**
 * The kinds an All-of Alternative's part may be: a surface's own, less essence and tool, unless
 * the surface asks for Tools (`withTools`, the Tools tab), whose parts are then Tools.
 */
export const allOfPartKinds = (kinds, withTools = false) =>
  kinds.filter((kind) => kind !== 'essence' && (withTools || kind !== 'tool'));

/**
 * What a requirement row is named in the `and` copy and its announcements: a tag row's tags
 * joined with ", ", else its catalogue entry's label, else '' while nothing is picked.
 */
export function rowName(value, catalogue) {
  if (value?.kind === 'tags') return (value.tags || []).filter(Boolean).join(', ');
  const entries = Array.isArray(catalogue?.[value?.kind]) ? catalogue[value.kind] : [];
  return (value?.id && entries.find((entry) => entry.id === value.id)?.label) || '';
}

/** The `and` menu's heading and tooltip per side, for a named row and for an unnamed one. */
const ALL_OF_MENU_COPY = Object.freeze({
  requirement: {
    heading: ['FABRICATE.Admin.Manager.Recipe.AllOf.Heading', 'Needed with {name}'],
    add: ['FABRICATE.Admin.Manager.Recipe.AllOf.AddNamed', 'Add a requirement needed with {name}'],
    headingThis: ['FABRICATE.Admin.Manager.Recipe.AllOf.HeadingThis', 'Needed with this {kind}'],
    addThis: [
      'FABRICATE.Admin.Manager.Recipe.AllOf.AddThis',
      'Add a requirement needed with this {kind}',
    ],
  },
  result: {
    heading: ['FABRICATE.Admin.Manager.Recipe.AllOf.ResultHeading', 'Awarded with {name}'],
    add: [
      'FABRICATE.Admin.Manager.Recipe.AllOf.ResultAddNamed',
      'Add a result awarded with {name}',
    ],
    headingThis: [
      'FABRICATE.Admin.Manager.Recipe.AllOf.ResultHeadingThis',
      'Awarded with this {kind}',
    ],
    addThis: [
      'FABRICATE.Admin.Manager.Recipe.AllOf.ResultAddThis',
      'Add a result awarded with this {kind}',
    ],
  },
});

/**
 * The `and` menu's trigger word, heading and tooltip, from the row's `name`, in a result's words
 * where `awarded`; a row naming nothing yet is "this {kind}", its kind word in lower case.
 */
export function allOfMenuCopy(name, kind, translate, awarded = false) {
  const copy = ALL_OF_MENU_COPY[awarded ? 'result' : 'requirement'];
  const [heading, add, data] = name
    ? [copy.heading, copy.add, { name }]
    : [copy.headingThis, copy.addThis, { kind: kind.toLocaleLowerCase() }];
  return {
    word: translate('FABRICATE.Admin.Manager.Recipe.AllOf.Trigger', 'and'),
    heading: translate(...heading, data),
    hint: translate(...add, data),
  };
}

const AMOUNT_ON_MATCH = new Set(['essence', 'currency']);
const SUBJECT_KEY = {
  component: 'componentId',
  essence: 'essenceId',
  currency: 'unit',
  tool: 'toolId',
};
const OPTION_KINDS = [...INGREDIENT_KINDS, 'tool'];
const RESULT_SUBJECT_KEY = { component: 'componentId', currency: 'unit', knowledge: 'recipeId' };

/**
 * The read-only face per result kind, its words, for a row whose kind its system
 * cannot honour: a currency while currency is off, and a knowledge result while no player can see
 * a learned recipe. Each keeps its value visible and says why.
 */
export const READONLY_FACES = Object.freeze({
  currency: Object.freeze({
    fallback: ['FABRICATE.Admin.Manager.Recipe.CurrencyDisabledUnitFallback', 'Currency'],
    tag: ['FABRICATE.Admin.Manager.Recipe.CurrencyDisabledTag', 'Currency off'],
    hint: [
      'FABRICATE.Admin.Manager.Recipe.CurrencyDisabledHint',
      'Currency is disabled for this system; this row is inactive until it is re-enabled.',
    ],
  }),
  knowledge: Object.freeze({
    fallback: ['FABRICATE.Admin.Manager.Recipe.KnowledgeTypeLabel', 'Recipe knowledge'],
    tag: ['FABRICATE.Admin.Manager.Recipe.KnowledgeDisabledTag', 'Learning off'],
    hint: [
      'FABRICATE.Admin.Manager.Recipe.KnowledgeDisabledHint',
      'Players on this system never see learned recipes, so this row cannot be awarded until a visibility mode that reveals learned recipes is chosen.',
    ],
  }),
});

/**
 * The disabled tag and hint of a row whose `value.id` names a subject its catalogue no longer
 * holds, per kind; a component or currency row draws that id beside the tag, a knowledge row not.
 */
const MISSING_FACES = Object.freeze({
  component: Object.freeze({
    tag: ['FABRICATE.Admin.Manager.Recipe.MissingComponent', 'Missing component'],
    hint: [
      'FABRICATE.Admin.Manager.Recipe.MissingComponentHint',
      'The component this row names is no longer in this system. Remove this row and choose another.',
    ],
  }),
  currency: Object.freeze({
    tag: ['FABRICATE.Admin.Manager.Recipe.UnknownCurrency', 'Unknown currency'],
    hint: [
      'FABRICATE.Admin.Manager.Recipe.UnknownCurrencyHint',
      'This currency isn’t one of this system’s units. Remove this row and choose another.',
    ],
  }),
  tool: Object.freeze({
    tag: ['FABRICATE.Admin.Manager.Recipe.MissingTool', 'Missing tool'],
    hint: [
      'FABRICATE.Admin.Manager.Recipe.MissingToolHint',
      'The tool this row names is no longer in this system. Remove this row and choose another.',
    ],
  }),
  knowledge: Object.freeze({
    tag: ['FABRICATE.Admin.Manager.Recipe.MissingRecipe', 'Missing recipe'],
    hint: [
      'FABRICATE.Admin.Manager.Recipe.MissingRecipeHint',
      'The recipe this row teaches is no longer in this system, so no craft can award it. Remove this row.',
    ],
  }),
  standing: Object.freeze({
    tag: ['FABRICATE.Admin.Manager.Recipe.MissingFaction', 'Missing faction'],
    hint: [
      'FABRICATE.Admin.Manager.Recipe.MissingFactionHint',
      'The faction this row names is no longer in this world. Remove this row and choose another.',
    ],
  }),
  activity: Object.freeze({
    tag: ['FABRICATE.Admin.Manager.Recipe.MissingActivity', 'Missing activity'],
    hint: [
      'FABRICATE.Admin.Manager.Recipe.MissingActivityHint',
      'The activity this row names is no longer in this world. Remove this row and choose another.',
    ],
  }),
});

/**
 * The missing face of a `kind` row holding `id` that none of its catalogue `entries` holds, else
 * `null`: no id, an id the catalogue holds, or a kind with no missing face. A component or
 * currency row whose `entries` are empty keeps the empty-catalogue field: nothing is offered.
 */
export function missingFace(kind, entries, id) {
  if (!id || !Object.hasOwn(MISSING_FACES, kind)) return null;
  const list = Array.isArray(entries) ? entries : [];
  if (list.some((entry) => entry.id === id)) return null;
  return kind === 'knowledge' || list.length > 0 ? MISSING_FACES[kind] : null;
}

/** Whether this table names `kind`; a row draws any other as a misconfiguration. */
export const isKnownKind = (kind) => Object.hasOwn(KIND_META, kind);

/**
 * A kind's one word: the caller's non-empty `words[kind]`, else `translate`'s; a kind the table
 * does not name, verbatim.
 */
export function kindWord(kind, translate, words = {}) {
  if (!isKnownKind(kind)) return String(kind);
  const own = words?.[kind];
  if (typeof own === 'string' && own !== '') return own;
  return translate(KIND_META[kind].labelKey, KIND_META[kind].label);
}

/** What a row's `value` is called aloud: its catalogue entry's label, else its kind's word. */
export function subjectName(value, catalogue, translate, words = {}) {
  const kind = value?.kind ?? 'component';
  const entries = Array.isArray(catalogue?.[kind]) ? catalogue[kind] : [];
  const chosen = value?.id ? entries.find((entry) => entry.id === value.id) : null;
  return chosen?.label || kindWord(kind, translate, words);
}

/** The amount a row shows: an absent or non-positive stored amount reads as 1. */
export const shownAmount = (stored) => (Number(stored) > 0 ? Number(stored) : 1);

function writtenAmount(typed) {
  const next = Number(typed);
  return Number.isFinite(next) && next > 0 ? Math.min(9999, next) : 1;
}

const isResult = (entry) =>
  Boolean(entry) && typeof entry.match !== 'object' && ('componentId' in entry || 'kind' in entry);

/**
 * The row's `value`, and the one statement of the kind mapping. Ingredient: kind is `match.type`,
 * subject `match.componentId | essenceId | unit`, amount `match.amount` for essence and currency,
 * else `quantity`. Result: kind is `kind` (absent is `component`), subject `componentId | unit |
 * recipeId`, amount `quantity` beside `quantityFormula`, and a currency's `label` and `reason`.
 * Amounts pass through as stored.
 */
export function toValue(entry) {
  if (isResult(entry)) {
    const { kind = 'component', quantity, quantityFormula, label, reason } = entry;
    const id = (Object.hasOwn(RESULT_SUBJECT_KEY, kind) && entry[RESULT_SUBJECT_KEY[kind]]) || '';
    return { kind, id, tags: [], tagMatch: 'any', quantity, quantityFormula, label, reason };
  }
  const match = entry?.match ?? {};
  const kind = OPTION_KINDS.includes(match.type) ? match.type : 'component';
  return {
    kind,
    id: match.type === kind ? match[SUBJECT_KEY[kind]] || '' : '',
    tags: kind === 'tags' && Array.isArray(match.tags) ? match.tags : [],
    tagMatch: match.tagMatch === 'all' ? 'all' : 'any',
    quantity: AMOUNT_ON_MATCH.has(kind) ? match.amount : entry?.quantity,
  };
}

/** `entry` without what belonged to the component it named: its rules override and disclosure. */
const withoutOverride = ({ startingCounterRules: _dropped, disclosure: _shown, ...entry } = {}) =>
  entry;

function retyped(held, kind) {
  const entry = withoutOverride(held);
  if (kind === 'tool') return { ...entry, quantity: 1, match: { type: 'tool', toolId: null } };
  if (AMOUNT_ON_MATCH.has(kind)) {
    return { ...entry, quantity: 1, match: { type: kind, [SUBJECT_KEY[kind]]: '', amount: 1 } };
  }
  const match =
    kind === 'tags'
      ? { type: 'tags', tags: [], tagMatch: 'any' }
      : { type: 'component', componentId: null };
  return { ...entry, quantity: shownAmount(entry?.quantity), match };
}

/** A new ingredient option of `kind` carrying no value, for the row's own field to name. */
export const emptyIngredientOption = (kind) => retyped({}, kind);

function ingredientFrom(entry, before, value) {
  const { kind } = before;
  if (value.kind !== kind) return retyped(entry, value.kind);
  let next = entry;
  if (kind === 'tags') {
    if (
      JSON.stringify(value.tags) !== JSON.stringify(before.tags) ||
      value.tagMatch !== before.tagMatch
    ) {
      next = { ...next, match: { type: 'tags', tags: [...value.tags], tagMatch: value.tagMatch } };
    }
  } else if (value.id !== before.id) {
    const match = AMOUNT_ON_MATCH.has(kind)
      ? { type: kind, [SUBJECT_KEY[kind]]: value.id, amount: shownAmount(before.quantity) }
      : kind === 'tool'
        ? { type: 'tool', toolId: value.id || null }
        : { type: 'component', componentId: value.id || null };
    next = { ...withoutOverride(next), match };
  }
  if (value.quantity === before.quantity) return next;
  const amount = writtenAmount(value.quantity);
  if (!AMOUNT_ON_MATCH.has(kind)) return { ...next, quantity: amount };
  return { ...next, match: { type: kind, [SUBJECT_KEY[kind]]: value.id, amount } };
}

/** A new result of `kind` carrying no value, for the row's own field to name. */
export function emptyResult(kind, id) {
  if (kind === 'currency') return { id, kind, unit: '', quantity: 1 };
  if (kind === 'knowledge') return { id, kind, recipeId: '', quantity: 1 };
  return { id, componentId: null, quantity: 1 };
}

/**
 * A result retyped to `kind`: its id, and for a counted kind its shown amount and any roll
 * expression, since component and currency both roll; nothing of the old kind's subject.
 */
function retypedResult(entry, kind) {
  const retyped = emptyResult(kind, entry.id);
  if (kind === 'knowledge') return retyped;
  return withFormula({ ...retyped, quantity: shownAmount(entry.quantity) }, entry.quantityFormula);
}

/**
 * `next` with the roll as typed, a blank one included, which Rolled keeps so it blocks Save rather
 * than turn into a fixed amount; without the key for Fixed, which sends `undefined`.
 */
function withFormula(next, formula) {
  if (typeof formula === 'string') next.quantityFormula = formula;
  else delete next.quantityFormula;
  return next;
}

/** `next` with `key` holding the typed `text` as typed, or without `key` when it is blank. */
function withText(next, key, text) {
  if (typeof text === 'string' && text.trim() !== '') next[key] = text;
  else delete next[key];
  return next;
}

function resultFrom(entry, before, value) {
  if (value.kind !== before.kind) {
    const known = (kind) => RESULT_ROW_KINDS.includes(kind);
    return known(value.kind) && known(before.kind) ? retypedResult(entry, value.kind) : entry;
  }
  const next = { ...entry };
  const subject = RESULT_SUBJECT_KEY[before.kind];
  if (subject && value.id !== before.id) {
    next[subject] = value.id || null;
    delete next.disclosure;
  }
  if (value.quantity !== before.quantity) next.quantity = writtenAmount(value.quantity);
  if (value.label !== before.label) withText(next, 'label', value.label);
  if (value.reason !== before.reason) withText(next, 'reason', value.reason);
  if (value.quantityFormula === before.quantityFormula) return next;
  return withFormula(next, value.quantityFormula);
}

/**
 * `entry` with the row's edited `value` merged onto it: only a field that differs from
 * `toValue(entry)` is written. A result is retyped only between result kinds, clearing the old
 * kind's value; a blank `label` or `reason` removes its key, and a blank `quantityFormula`, a
 * Rolled amount with no roll yet, is kept.
 */
export function fromValue(entry, value) {
  const before = toValue(entry);
  return isResult(entry) ? resultFrom(entry, before, value) : ingredientFrom(entry, before, value);
}

/** The longest kind word a row offers, in characters, past which the kind slot outgrows 132px. */
const KIND_SLOT_CHARS = 13;

/**
 * The row's `style` for its kind slot: the longest label's length as `--fab-kind-chars`, which the
 * sheet turns into a width, once it passes what 132px holds; `undefined` for a row whose labels fit.
 */
export function kindSlotStyle(options) {
  const longest = Math.max(...options.map((option) => [...option.label].length));
  return longest > KIND_SLOT_CHARS ? `--fab-kind-chars: ${longest}` : undefined;
}
