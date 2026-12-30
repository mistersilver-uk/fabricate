/**
 * The writes of one category tree, `kind` `'recipe'` or `'component'`, for the selected system.
 * Each method answers the `categoryTree.js` result, or `{ok: false, code, details}` with the
 * store's own codes `category-records-unsaved` and `category-write-failed`.
 */
import { get } from 'svelte/store';

import {
  addCategory,
  categoryTreeView,
  deleteCategory,
  placeCategory,
  renameCategory,
  setCategoryEnabled,
  setCategoryIcon,
} from '../../../systems/categoryTree.js';
import { GENERAL_RECIPE_CATEGORY as GENERAL } from '../../../utils/recipeCategories.js';
import { normalizeTag, trimString } from '../../../utils/scalars.js';
import { planCategoryRewrites } from '../../model/vocabularyCascade.js';

/** The system keys each vocabulary's tree reads and writes. */
const FIELDS = Object.freeze({
  recipe: { vocabulary: 'categories', icons: 'categoryIcons', tree: 'categoryTree' },
  component: {
    vocabulary: 'componentCategories',
    icons: 'componentCategoryIcons',
    tree: 'componentCategoryTree',
  },
});

const refuse = (code, details = {}) => ({ ok: false, code, details });

/** `rows` with every row carrying `key` refiled under `to`, and how many were. */
function refiled(rows, key, to) {
  const plan = new Map(planCategoryRewrites(rows, key, to).map(({ id }) => [id, to]));
  const next = rows.map((row) => (plan.has(row?.id) ? { ...row, category: to } : row));
  return { rows: next, count: plan.size };
}

/** The index of `beforeKey` among the other unlocked rows of `parentKey`'s level, or `index`. */
function anchoredIndex(state, { key, parentKey, index, beforeKey }) {
  const anchor = normalizeTag(beforeKey);
  if (!anchor) return index;
  const view = categoryTreeView(state.vocabulary, state.tree);
  const parent = normalizeTag(parentKey);
  const level = parent ? (view.byKey.get(parent)?.children ?? []) : view.roots;
  const at = level
    .filter((node) => !node.locked && node.key !== normalizeTag(key))
    .findIndex((node) => node.key === anchor);
  return at === -1 ? index : at;
}

const componentRows = (system) => (Array.isArray(system?.components) ? system.components : []);

/** The selected system and its tree state, read through `kind`'s own system keys. */
function treeReader({ services, selectedSystemId, kind }) {
  const fields = FIELDS[kind];
  const manager = () => services.getCraftingSystemManager();
  const systemOf = (sysId) => (sysId ? (manager()?.getSystem?.(sysId) ?? null) : null);
  return {
    kind,
    manager,
    systemOf,
    selected: () => systemOf(get(selectedSystemId)),
    selectedId: () => get(selectedSystemId),
    stateOf: (system) => ({
      vocabulary: system?.[fields.vocabulary],
      tree: system?.[fields.tree],
      icons: system?.[fields.icons],
    }),
    patchOf: ({ vocabulary, tree, icons }) => ({
      [fields.vocabulary]: vocabulary,
      [fields.tree]: tree,
      [fields.icons]: icons,
    }),
    recipesOf: (sysId) =>
      services.getRecipeManager?.()?.getRecipes?.({ craftingSystemId: sysId }) ?? [],
  };
}

/** Records whose resolved category changes on a delete, and components a world value keeps. */
function impactOf(reader, key) {
  const system = reader.selected();
  const from = normalizeTag(key);
  if (!system || !from) return { moving: 0, keepWorld: 0 };
  if (reader.kind === 'recipe') {
    const recipes = reader.recipesOf(reader.selectedId());
    return { moving: planCategoryRewrites(recipes, from, GENERAL).length, keepWorld: 0 };
  }
  const resolve = (components) =>
    reader.manager().resolveScopedComponents?.({ ...system, components }) ?? components;
  const rows = componentRows(system);
  const after = new Map(resolve(refiled(rows, from, GENERAL).rows).map((row) => [row?.id, row]));
  const carrying = resolve(rows).filter((row) => normalizeTag(row?.category) === from);
  const keepWorld = carrying.filter((row) => normalizeTag(after.get(row?.id)?.category) === from);
  return { moving: carrying.length - keepWorld.length, keepWorld: keepWorld.length };
}

/** The code an `add` under parent `key`, or a `rename` of `key`, to `name` would answer, or `''`. */
function refusalFor(reader, action, key, name) {
  const system = reader.selected();
  if (!system) return 'category-unknown';
  const state = reader.stateOf(system);
  const result =
    action === 'add'
      ? addCategory(state, { name, parentKey: key })
      : renameCategory(state, key, name);
  return result.ok ? '' : result.code;
}

export function createCategoryTreeActions({ services, selectedSystemId, refresh, kind }) {
  const reader = treeReader({ services, selectedSystemId, kind });
  const { manager, systemOf, stateOf } = reader;

  /** Run the domain write on the selected system; on success `persist` writes it, then a refresh. */
  async function attempt(run, persist) {
    const sysId = reader.selectedId();
    const system = systemOf(sysId);
    if (!system) return refuse('category-unknown', { systemId: sysId ?? '' });
    const result = run(stateOf(system));
    if (!result.ok) return result;
    try {
      return await persist(sysId, result);
    } catch (error) {
      return refuse('category-write-failed', { message: String(error?.message ?? error) });
    } finally {
      await refresh();
    }
  }

  const writeSystem = async (sysId, result, extra = {}) => {
    await manager().updateSystem(sysId, { ...reader.patchOf(result.next), ...extra });
    return result;
  };
  const write = (run) => attempt(run, writeSystem);

  /** Refile the recipes carrying `from` under `to` in one `recipes` write; answers the unsaved ids. */
  async function refileRecipes(sysId, from, to) {
    const ids = planCategoryRewrites(reader.recipesOf(sysId), from, to).map(({ id }) => String(id));
    if (ids.length === 0) return [];
    const outcome = await manager().applyBulkEditToRecipes(sysId, ids, { category: to });
    return outcome?.rejectedRecipeIds ?? [];
  }

  /**
   * Rename or delete `key`: recipes first, in one `recipes` write, then a fresh read and re-run so
   * a change made between the two survives, then one `updateSystem` carrying the rewritten rows.
   */
  function cascade(key, run, targetOf) {
    const from = normalizeTag(key);
    return attempt(run, async (sysId, first) => {
      const unsaved = kind === 'recipe' ? await refileRecipes(sysId, from, targetOf(first)) : [];
      if (unsaved.length > 0) return refuse('category-records-unsaved', { recipeIds: unsaved });
      const fresh = systemOf(sysId);
      const result = run(stateOf(fresh));
      if (!result.ok) return result;
      const components =
        kind === 'component' && refiled(componentRows(fresh), from, targetOf(result));
      return writeSystem(sysId, result, components?.count ? { components: components.rows } : {});
    });
  }

  return {
    add: ({ name, parentKey = '', icon = '' } = {}) =>
      write((state) => addCategory(state, { name, parentKey, icon })),
    rename: (key, name) =>
      cascade(
        key,
        (state) => renameCategory(state, key, name),
        () => trimString(name)
      ),
    /** A `beforeKey` still on the fresh level decides the position; `index` is the fallback. */
    place: (key, parentKey, index, beforeKey) =>
      write((state) =>
        placeCategory(
          state,
          key,
          parentKey,
          anchoredIndex(state, { key, parentKey, index, beforeKey })
        )
      ),
    setEnabled: (key, enabled) => write((state) => setCategoryEnabled(state, key, enabled)),
    setIcon: (key, icon) => write((state) => setCategoryIcon(state, key, icon)),
    remove: (key, destinationName) =>
      cascade(
        key,
        (state) => deleteCategory(state, key, destinationName),
        (result) => result.reassignTo
      ),
    refusalFor: (action, key, name) => refusalFor(reader, action, key, name),
    impactOf: (key) => impactOf(reader, key),
  };
}
