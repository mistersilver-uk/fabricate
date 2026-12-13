/** The stable `code` of a recipe save refused for the action it attempted. */
export const RECIPE_PERSISTENCE_ERROR_CODES = Object.freeze({
  CREATE_INVALID: 'RECIPE_CREATE_INVALID',
  UPDATE_INVALID: 'RECIPE_UPDATE_INVALID',
});

/**
 * Thrown when a recipe cannot be created or updated because it fails structural or
 * reference-integrity validation. `.message` stays headless English under the
 * `Invalid recipe` (or, for `action: 'update'`, `Invalid recipe update`) prefix tests pin; the UI
 * localizes the coded `persistenceIssues` through `localizeRecipePersistenceError`.
 *
 * @typedef {{ code: string|null, params?: object, message: string }} PersistenceIssue
 */
export class RecipePersistenceError extends Error {
  constructor(action, recipeName, issues = []) {
    const detail = (Array.isArray(issues) ? issues : [])
      .map((issue) => issue?.message)
      .filter(Boolean)
      .join(', ');
    const update = action === 'update';
    super(`${update ? 'Invalid recipe update' : 'Invalid recipe'}: ${detail}`);
    this.name = 'RecipePersistenceError';
    this.action = action;
    this.code = RECIPE_PERSISTENCE_ERROR_CODES[update ? 'UPDATE_INVALID' : 'CREATE_INVALID'];
    this.recipeName = recipeName;
    this.persistenceIssues = Array.isArray(issues) ? issues : [];
  }
}
