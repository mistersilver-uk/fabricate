/**
 * The pure presentation model behind the system Tags & Categories screen's tag panel, mirroring
 * `scoped/worldVocabularyStudio.js` at the other scope; the two category vocabularies are tree
 * managers of their own. It imports nothing from `src/ui/` beyond the shared shell's own leaf.
 *
 * Every lang key is a COMPLETE literal in the `keys` table: a key composed from a base is invisible
 * to `ui-lang-keys-resolve` and `lang-keys-no-orphans` alike.
 */

import { normalizeTag } from '../../../../utils/scalars.js';

import {
  decorateTagRows,
  defineVocabularyPanel,
  inputNormalizer,
  vocabularyPanelProps,
} from './vocabularyShell.js';

/** The system shell's one panel, the component tags, full width. */
export const SYSTEM_VOCABULARY_PANELS = Object.freeze([
  defineVocabularyPanel({
    kind: 'componentTags',
    rowAttr: 'data-tag-id',
    inputId: 'manager-tag-add',
    sortLabelId: 'manager-vocabulary-sort-componentTags',
    // The kind's own glyph, as the head tile and the world route both draw it: one vocabulary,
    // one glyph. `emptyIcon` takes it from the kind facts.
    decorativeIcon: 'fas fa-hashtag',
    keys: Object.freeze({
      Title: ['FABRICATE.Admin.Manager.TagsCategories.ItemTags', 'Component tags'],
      Subline: [
        'FABRICATE.Admin.Manager.TagsCategories.ItemTagsSubline',
        'Stored lowercase, reusable across this crafting system.',
      ],
      InputLabel: ['FABRICATE.Admin.Manager.TagsCategories.TagName', 'Tag name'],
      Placeholder: ['FABRICATE.Admin.Manager.TagsCategories.TagPlaceholder', 'e.g. herb'],
      AddLabel: ['FABRICATE.Admin.Manager.TagsCategories.AddTag', 'Add tag'],
      EmptyTitle: ['FABRICATE.Admin.Manager.TagsCategories.NoTags', 'No component tags yet'],
      EmptyHint: [
        'FABRICATE.Admin.Manager.TagsCategories.NoTagsHint',
        'Tags let a recipe require any component that carries them. Add a tag above, then apply it to components.',
      ],
      SearchPlaceholder: [
        'FABRICATE.Admin.Manager.TagsCategories.SearchTags',
        'Search item tags...',
      ],
      SearchLabel: ['FABRICATE.Admin.Manager.TagsCategories.SearchTagsLabel', 'Search item tags'],
      SearchMiss: [
        'FABRICATE.Admin.Manager.TagsCategories.NoTagMatches',
        'No matches for "{query}".',
      ],
      RemoveNamedLabel: [
        'FABRICATE.Admin.Manager.TagsCategories.RemoveTagNamed',
        'Remove tag {name}',
      ],
      RemoveConfirm: [
        'FABRICATE.Admin.Manager.TagsCategories.RemoveTagConfirmHint',
        '"{name}" is on {count} components. Deleting removes the tag from them.',
      ],
      AddFailedFeedback: [
        'FABRICATE.Admin.Manager.TagsCategories.TagAddFailedFeedback',
        'Tag could not be added.',
      ],
    }),
  }),
]);

/** Which `VocabularyPanel` prop each `keys` field lands on, so the copy bag is walked rather than spelled. */
const COPY_PROPS = Object.freeze({
  Title: 'label',
  Subline: 'subline',
  InputLabel: 'inputLabel',
  Placeholder: 'inputPlaceholder',
  AddLabel: 'addLabel',
  EmptyTitle: 'emptyTitle',
  EmptyHint: 'emptyHint',
  SearchPlaceholder: 'searchPlaceholder',
  SearchLabel: 'searchLabel',
  SearchMiss: 'searchMissTitle',
  RemoveNamedLabel: 'removeNamedLabel',
  RemoveConfirm: 'removeConfirmHint',
  AddFailedFeedback: 'addFailedFeedback',
});

/** Whether `value` already names an entry in `rows`, compared on the folded name. */
function existsIn(rows, value) {
  const normalized = normalizeTag(value);
  return (rows || []).some((row) => String(row?.name || '').toLowerCase() === normalized);
}

/** The tag vocabulary's own hint machine: it previews the lowercase form rather than refusing it. */
export function tagHint(rows, text) {
  return (rawValue) => {
    const raw = String(rawValue || '').trim();
    if (!raw) return { tone: '', message: '', blocked: true };
    const lower = raw.toLowerCase();
    if (existsIn(rows, lower)) {
      return {
        tone: 'danger',
        message: text(
          'FABRICATE.Admin.Manager.TagsCategories.DuplicateTagFeedback',
          'That tag already exists.'
        ),
        blocked: true,
      };
    }
    if (lower !== raw) {
      return {
        tone: 'info',
        message: text(
          'FABRICATE.Admin.Manager.TagsCategories.TagLowercasePreview',
          'Will be added as "{name}" — tags are stored lowercase.'
        ).replace('{name}', lower),
        blocked: false,
      };
    }
    return {
      tone: 'success',
      message: text(
        'FABRICATE.Admin.Manager.TagsCategories.ReadyToAddTag',
        'Ready to add "{name}".'
      ).replace('{name}', lower),
      blocked: false,
    };
  };
}

/** The tag panel says so when the add CHANGED the value. */
function tagAddedFeedback(text) {
  return (value, rawValue) =>
    value === rawValue
      ? text('FABRICATE.Admin.Manager.TagsCategories.TagAddedFeedback', 'Tag added.')
      : text(
          'FABRICATE.Admin.Manager.TagsCategories.TagNormalizedFeedback',
          'Tag added with cleaned-up lowercase text.'
        );
}

/**
 * The whole prop bag for the system tag panel; `rows` is its row set as the root publishes it.
 *
 * @param {object} panel one {@link SYSTEM_VOCABULARY_PANELS} descriptor
 * @param {{rows: object[], text: Function, onAdd: Function, onRemove: Function}} wiring
 * @returns {object} the props `VocabularyShellPanel` takes and spreads over `VocabularyPanel`
 */
export function systemPanelProps(panel, { rows, text, onAdd, onRemove }) {
  const copy = {};
  for (const [field, prop] of Object.entries(COPY_PROPS)) copy[prop] = text(...panel.keys[field]);
  copy.sortToolbarLabel = text(
    'FABRICATE.Admin.Manager.TagsCategories.SortToolbar',
    'Sort {vocabulary}'
  ).replace('{vocabulary}', copy.label);
  copy.confirmRemoveLabel = text(
    'FABRICATE.Admin.Manager.TagsCategories.ConfirmRemove',
    'Delete anyway'
  );
  copy.cancelRemoveLabel = text('FABRICATE.Admin.Manager.Cancel', 'Cancel');
  const list = Array.isArray(rows) ? rows : [];
  return vocabularyPanelProps(panel, copy, {
    rows: decorateTagRows(list),
    describeInput: tagHint(list, text),
    normalize: inputNormalizer(panel.kind),
    successFeedback: tagAddedFeedback(text),
    onAdd: (value) => onAdd(panel, value),
    onRemove: (row) => onRemove(panel, row),
  });
}
