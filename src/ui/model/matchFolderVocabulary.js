import { isCategoryAssignable } from '../../systems/categoryTree.js';

/** Folder-name "match-by-name" for folder-aware bulk import; a tree view limits it to assignable. */
export function matchFolderNameToVocabulary(
  folderName,
  { componentCategories = [], itemTags = [], categoryView = null } = {}
) {
  const name = String(folderName || '').trim();
  if (!name) return { category: null, tag: null };
  const lower = name.toLowerCase();

  const named =
    (componentCategories || []).find(
      (candidate) => String(candidate).trim().toLowerCase() === lower
    ) || null;
  const category = !categoryView || isCategoryAssignable(categoryView, named) ? named : null;

  const tagMatches = (itemTags || []).some(
    (candidate) => String(candidate).toLowerCase() === lower
  );
  const tag = tagMatches ? lower : null;

  return { category, tag };
}
