/**
 * Keyed copy for the recipe-edit mounted suites: expected text for the recipe, common and
 * complication keys under the slots-mode stand-in, and a harness wrapper that installs it.
 */
import { installKeyedI18n, mentions, rendered } from './localizedCopy.js';

const RECIPE = 'FABRICATE.Admin.Manager.Recipe.';
const COMPLICATIONS = 'FABRICATE.Admin.Manager.Component.Complications.';

export const managerText = (name, data) => rendered(`FABRICATE.Admin.Manager.${name}`, data);
export const recipeText = (name, data) => rendered(`${RECIPE}${name}`, data);
export const commonText = (name, data) => rendered(`FABRICATE.Common.${name}`, data);
export const complicationText = (name, data) => rendered(`${COMPLICATIONS}${name}`, data);

/** Whether `output` carries the recipe key `name`'s token, whatever data filled it. */
export const recipeMentions = (output, name) => mentions(output, `${RECIPE}${name}`);

/** Whether `output` holds the recipe key `name` rendered with `data`. */
export const recipeHas = (output, name, data) => String(output).includes(recipeText(name, data));

/** `harness` with the slots-mode stand-in installed over its globals for each setup. */
export function withKeyedI18n(harness) {
  let restore;
  const { setup, teardown } = harness;
  return Object.assign(harness, {
    async setup() {
      await setup();
      restore = installKeyedI18n({ fillSlots: true });
    },
    teardown() {
      restore?.();
      teardown();
    },
  });
}
