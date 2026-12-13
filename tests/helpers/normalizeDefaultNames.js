/**
 * The default name each normalizer gives a nameless entity is copy, so the system-normalize
 * golden records a token in its place. Every reader of that golden maps its live output the same
 * way before comparing.
 */
export const DEFAULT_NAMES = Object.freeze({
  system: (manager) => manager._normalizeSystem({ id: 'nameless' }).name,
  component: (manager) => manager._normalizeComponent({ id: 'nameless' }).name,
  resultGroup: (manager) => manager._normalizeSalvageResultGroup({ id: 'nameless' }).name,
  recipeItem: (manager) =>
    manager._normalizeRecipeItemDefinition({ id: 'nameless' }, new Set()).name,
});

export const defaultNameToken = (kind) => `__system-normalize-default-${kind}-name__`;

/** Returns a mapper that swaps each `name` holding a sampled default for that default's token. */
export function defaultNameKeyer(manager) {
  const tokens = new Map(
    Object.entries(DEFAULT_NAMES).map(([kind, sample]) => [sample(manager), defaultNameToken(kind)])
  );
  const keyed = (value) => {
    if (Array.isArray(value)) return value.map(keyed);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [
        key,
        key === 'name' && tokens.has(inner) ? tokens.get(inner) : keyed(inner),
      ])
    );
  };
  return keyed;
}
