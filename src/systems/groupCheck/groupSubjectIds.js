/**
 * The recipe and component ids a group check's `subjectsOff` names, kept in step with the
 * subjects: remapped on a copy-mode import (`import-export/spec.md` § Copy-mode identifier
 * rebinding) and pruned on a delete (`data-models/spec.md` § Group Check Settings).
 */
import { isPlainObject } from '../../utils/scalars.js';
import { domainsForSystemFields } from '../invalidationDomains.js';

/** The system check each kind's `subjectsOff` lives on: recipes for crafting, components for salvage. */
export const GROUP_CHECK_FIELDS = Object.freeze({
  crafting: 'craftingCheck',
  salvage: 'salvageCraftingCheck',
});

function subjectsOffOf(system, kind) {
  const group = system?.[GROUP_CHECK_FIELDS[kind]]?.group;
  return isPlainObject(group) && Array.isArray(group.subjectsOff) ? group : null;
}

/** Rewrite one kind's `subjectsOff` through `remap`, keeping the list de-duplicated. */
export function remapGroupSubjectIds(system, kind, remap) {
  const group = subjectsOffOf(system, kind);
  if (group) group.subjectsOff = [...new Set(group.subjectsOff.map((id) => remap(id)))];
}

/** Drop each `subjectsOff` id absent from `present[kind]`, answering the dropped `{ kind, id }`s. */
export function dropAbsentGroupSubjectIds(system, present) {
  const dropped = [];
  for (const kind of Object.keys(GROUP_CHECK_FIELDS)) {
    const group = subjectsOffOf(system, kind);
    if (!group) continue;
    const held = present[kind] ?? new Set();
    for (const id of group.subjectsOff) if (!held.has(id)) dropped.push({ kind, id });
    group.subjectsOff = group.subjectsOff.filter((id) => held.has(id));
  }
  return dropped;
}

/**
 * Remove deleted subject ids from one kind's `subjectsOff` in place. Answers whether the list
 * changed, `domainsWith(base)`, the save's domains (`base` itself when unchanged), and a
 * `restore` that puts the list back.
 */
export function pruneGroupSubjectIds(system, kind, ids) {
  const group = subjectsOffOf(system, kind);
  const removed = new Set([...(ids ?? [])].map(String));
  const before = group?.subjectsOff ?? [];
  const after = before.filter((id) => !removed.has(id));
  if (!group || after.length === before.length) {
    return { changed: false, domainsWith: (base) => base, restore: () => {} };
  }
  group.subjectsOff = after;
  return {
    changed: true,
    domainsWith: (base) => [...base, ...domainsForSystemFields([GROUP_CHECK_FIELDS[kind]])],
    restore: () => {
      group.subjectsOff = before;
    },
  };
}
