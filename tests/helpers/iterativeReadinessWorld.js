/**
 * The readiness world: clones a library and a recipe, lets `edit` mutate the copies, then builds
 * the system from the edited library. `edit`'s return value counts only when the world accepts it.
 */
const clone = (value) => JSON.parse(JSON.stringify(value));

/**
 * `system(library)` builds the system from the edited library; `acceptsOverrides` spreads the
 * return of `edit` onto it, and `acceptsReferences` reads only its `references`.
 */
export function createReadinessWorld({
  library,
  recipe,
  system,
  acceptsOverrides = false,
  acceptsReferences = false,
}) {
  return function build(edit = () => {}) {
    const libraryCopy = clone(library);
    const recipeCopy = clone(recipe);
    const returned = edit({ library: libraryCopy, recipe: recipeCopy });
    const { references = {}, ...overrides } =
      acceptsOverrides || acceptsReferences ? (returned ?? {}) : {};
    const built = system(libraryCopy);
    return {
      library: libraryCopy,
      recipe: recipeCopy,
      system: acceptsOverrides ? { ...built, ...overrides } : built,
      references,
    };
  };
}
