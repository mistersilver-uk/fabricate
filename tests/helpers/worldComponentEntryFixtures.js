/** Fixtures the world Component entry's mounted suite mounts with: the roster, vocabulary and usage. */

import { componentCorpus } from './componentScopeMountModules.js';
import { rendered } from './localizedCopy.js';

const forge = Object.freeze({ id: 'sys-forge', name: 'Forge', resolutionMode: 'progressive' });
const alchemy = Object.freeze({ id: 'sys-alchemy', name: 'Alchemy', resolutionMode: 'simple' });
const coalTags = Object.freeze(['bulk', 'fuel']);

/** The roster with its resolution modes. */
const entrySystems = [forge, alchemy];
export const ENTRY_SYSTEMS = Object.freeze(entrySystems);

/** The two tags the corpus fixture's `coal` APPLIES. */
export const CORPUS_TAGS = Object.freeze({ tags: coalTags });

/** Attach the world vocabulary's names to a component scope, as `buildWorldScopeState` does. */
export function withVocabulary(scope, vocabulary) {
  if (!vocabulary) return scope;
  return {
    ...scope,
    worldVocabulary: {
      categories: [...(vocabulary.categories ?? [])],
      tags: [...(vocabulary.tags ?? [])],
    },
  };
}

/** Re-project one entry with world-usage references (`requiredBy`, `producedBy`) attached. */
export function withUsage(scope, entityId, usage) {
  return {
    ...scope,
    entries: scope.entries.map((entry) => (entry.id === entityId ? { ...entry, ...usage } : entry)),
  };
}

/** Re-project one entry with its in-system recipe count set for one system. */
export function withRecipeCount(scope, entityId, systemId, recipeCount) {
  return {
    ...scope,
    entries: scope.entries.map((entry) =>
      entry.id === entityId
        ? {
            ...entry,
            systems: entry.systems.map((row) =>
              row.systemId === systemId ? { ...row, recipeCount } : row
            ),
          }
        : entry
    ),
  };
}

/** The keyed copy a manager string renders as, by its key under `FABRICATE.Admin.Manager`. */
export const copy = (key, data = {}) => rendered(`FABRICATE.Admin.Manager.${key}`, data);

const corpus = componentCorpus();
const entityOf = (id) => corpus.entities.find((entity) => entity.id === id);
const defaultOf = (id) => corpus.defaults.find((record) => record.id === id);

export const nameOf = (id) => entityOf(id).name;
export const INGOT_UUID = entityOf('ingot').originItemUuid;
export const REFINED = defaultOf('ingot').category;
export const RAW = defaultOf('coal').category;
export const [FUEL, BULK] = defaultOf('coal').tags;
export const SYSTEM_NAMES = ENTRY_SYSTEMS.map((system) => system.name).join(', ');

export const NO_CATEGORY = copy('Scoped.Component.NoWorldCategory');
// The corpus fixture carries no recipes in any system.
export const NO_RECIPES = copy('Scoped.Component.Entry.SummaryRecipes', { count: 0 });
export const MUTED_ONE = copy('Scoped.Component.WorldTagsMutedOne', { count: 1 });
export const TWO_TAGS_MUTED = `${copy('Scoped.Component.WorldTagsSet', { count: 2 })}${MUTED_ONE}`;

/** The delete refusal sentence for `count` holding systems, nested keys filled as `src` fills them. */
export const refusal = (count, systems) =>
  copy(count === 1 ? 'Scoped.Component.DeleteRefusedOne' : 'Scoped.Component.DeleteRefused', {
    count,
    systems,
    remove: copy('Scoped.Component.Entry.RemoveFromSystem'),
    systemsTitle: copy('Scoped.Component.Entry.SystemsTitle'),
  });
