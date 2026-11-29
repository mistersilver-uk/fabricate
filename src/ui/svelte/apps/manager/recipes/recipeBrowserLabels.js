/**
 * The Recipes library's own copy: the sort and filter-chip labels, and the iterative setup notice.
 * Pure over the view's `text` (key, fallback) and `format` (key, fallback, replacements) readers.
 */

const SORT_LABELS = {
  name: ['FABRICATE.Admin.Manager.Recipe.SortName', 'Name'],
  attention: ['FABRICATE.Admin.Manager.Recipe.SortAttention', 'Needs attention'],
  ingredients: ['FABRICATE.Admin.Manager.Recipe.SortIngredients', 'Ingredients'],
  results: ['FABRICATE.Admin.Manager.Recipe.SortResults', 'Results'],
};

const FILTER_CHIP_LABELS = {
  status: ['FABRICATE.Admin.Manager.Recipe.ChipStatus', 'Status: {value}'],
  lock: ['FABRICATE.Admin.Manager.Recipe.ChipLock', 'Lock: {value}'],
  category: ['FABRICATE.Admin.Manager.Recipe.ChipCategory', 'Category: {value}'],
  search: ['FABRICATE.Admin.Manager.Recipe.ChipSearch', 'Search: {value}'],
};

/** The label of a sort key, `name` for an unknown one. */
export function sortLabelOf(key, text) {
  const [labelKey, fallback] = SORT_LABELS[key] || SORT_LABELS.name;
  return text(labelKey, fallback);
}

/** A filter chip's label; `categoryLabel` names a category chip's value. */
export function filterChipLabel(chip, format, categoryLabel) {
  const [labelKey, fallback] = FILTER_CHIP_LABELS[chip.id];
  const value = chip.id === 'category' ? categoryLabel(chip.value) : chip.value;
  return format(labelKey, fallback, { value });
}

/** The setup notice's `{ title, detail }` for `count` recipes, or `null` at none. */
export function iterativeSetupNotice(count, text, format) {
  if (!(count > 0)) return null;
  return {
    title:
      count === 1
        ? text('FABRICATE.Admin.Manager.Recipe.SetupNoticeOne', '1 recipe needs iterative setup.')
        : format(
            'FABRICATE.Admin.Manager.Recipe.SetupNoticeMany',
            '{count} recipes need iterative setup.',
            { count }
          ),
    detail: text(
      'FABRICATE.Admin.Manager.Recipe.SetupNoticeDetail',
      'Recipes that came across in a mode switch kept their ingredients, tools, time and result sets. Counters, end rules and routes aren’t guessed, so a recipe can’t be crafted until you set it up.'
    ),
  };
}
