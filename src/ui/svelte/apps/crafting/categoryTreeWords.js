// The words for the category tree's rows and for a ticked row's tag.
const DIRECTLY_IN = 'FABRICATE.App.Crafting.Filters.Categories.DirectlyIn';

/** What a tree row reads: its own name, or "Directly in X" for what is filed on X itself. */
export const categoryRowName = (row, localize) =>
  row.kind === 'direct' ? localize(DIRECTLY_IN, { name: row.parentName }) : row.name;

/** Where a row sits, such as "Potions › Healing", and its system's name before it when `named`. */
export function categoryTagName(node, localize, named) {
  if (!node) return '';
  const path =
    node.kind === 'child'
      ? localize('FABRICATE.App.Crafting.Detail.CategoryPath', {
          parent: node.parentName,
          category: node.name,
        })
      : categoryRowName(node, localize);
  return named
    ? localize('FABRICATE.App.Crafting.Filters.Categories.TagName', {
        system: node.systemName,
        path,
      })
    : path;
}
