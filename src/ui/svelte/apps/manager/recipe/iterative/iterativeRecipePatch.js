/**
 * The one patch a recipe card stages on `Recipe.iterative`: the held block, or no counters when it
 * is absent, with each own key of `fields` set and a key given as `undefined` deleted.
 */
export function iterativePatch(recipe, fields) {
  const iterative = { ...(recipe?.iterative ?? { counters: [] }) };
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) delete iterative[key];
    else iterative[key] = value;
  }
  return { iterative };
}
