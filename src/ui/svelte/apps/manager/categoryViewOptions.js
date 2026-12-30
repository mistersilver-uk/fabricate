/**
 * The manager screens' category lists over a `categoryTreeView`, in the shared `<Select>`'s option
 * shape. A `null` view keeps today's flat list; localized copy arrives through an injected `text`.
 */
import { categoryScope } from '../../../../systems/categoryTree.js';
import {
  getRecipeCategoryLabel,
  normalizeRecipeCategory,
} from '../../../../utils/recipeCategories.js';
import { normalizeTag } from '../../../../utils/scalars.js';
import {
  categoryFilterOptions,
  categoryPickerOptions,
} from '../../../model/categoryTreeOptions.js';

export { categoryGroupLabel } from '../../../model/categoryTreeOptions.js';

const ownLabel = (text) => (name) => getRecipeCategoryLabel(name, (key) => text(key, 'General'));

/** A picker's options: assignable categories in tree order, a present off or unlisted one marked. */
export function categoryPickerList(view, present, categories, text) {
  return categoryPickerOptions(view, present, {
    categories,
    labelFor: ownLabel(text),
    text: {
      off: text('FABRICATE.Admin.Manager.Category.PickerOff', 'Switched off'),
      offParent: text(
        'FABRICATE.Admin.Manager.Category.PickerOffParent',
        'Not offered while {parent} is off'
      ),
      notInList: text(
        'FABRICATE.Admin.Manager.Category.PickerNotInList',
        "Not in this system's list"
      ),
    },
  });
}

/** A filter's options, `all` first, each with its count; `counts` is `[{name, count}]`. */
function filterList(view, counts, allLabel, labelFor, generalLast) {
  const all = { value: 'all', label: allLabel };
  if (!view) {
    return [
      all,
      ...counts.map(({ name, count }) => ({ value: name, label: `${labelFor(name)} (${count})` })),
    ];
  }
  const totals = new Map(counts.map(({ name, count }) => [name, count]));
  const rows = categoryFilterOptions(view, totals, { labelFor, generalLast });
  return [
    all,
    ...rows.map(({ count, ...option }) => ({
      ...option,
      label: `${option.label} (${count})`,
      ...(option.valueLabel && { valueLabel: `${option.valueLabel} (${count})` }),
    })),
  ];
}

/** The recipe filters' options; `labelFor` defaults to a category's localized label. */
export function recipeCategoryFilterList(view, counts, text, labelFor = ownLabel(text)) {
  const allLabel = text('FABRICATE.Admin.Manager.Recipe.CategoryAll', 'All categories');
  return filterList(view, counts, allLabel, labelFor, false);
}

/** The component library's filter options, `general` last. */
export function componentCategoryFilterList(view, counts, text) {
  const allLabel = text('FABRICATE.Admin.Manager.Component.CategoryAll', 'All categories');
  return filterList(view, counts, allLabel, ownLabel(text), true);
}

/** Whether a record's `category` passes a filter by `value`: a parent admits its children. */
export function categoryInFilter(view, value, category) {
  if (value === 'all') return true;
  if (!view) return category === value;
  return categoryScope(view, value).has(normalizeTag(normalizeRecipeCategory(category)));
}

/**
 * The component bulk panel's category rows `{id, name, path, level, hint}`: the tree's assignable
 * ones in order, or, with a `null` view, the vocabulary's `{name}` entries sorted by label.
 */
export function bulkCategoryItems(view, staged, options, text) {
  if (view) {
    return categoryPickerList(view, staged, [], text).map((option) => ({
      id: option.value,
      name: option.label,
      path: option.valueLabel ?? option.label,
      level: option.level,
      hint: option.hint,
    }));
  }
  const labelFor = ownLabel(text);
  return (Array.isArray(options) ? options : [])
    .map((option) => String(option?.name ?? ''))
    .filter(Boolean)
    .map((id) => ({ id, name: labelFor(id), path: labelFor(id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
