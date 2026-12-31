/** The moves every GM scene shares in the recipe editor, so an episode only says what is new. */
import { REGIONS } from './director.mjs';

export const PANEL = '[role="tabpanel"]';

/** Pick one option in the row just added, by typing part of its name. */
export async function pickOption(take, typed, option, ms = 500) {
  await take.type(`${PANEL} [data-recipe-option-search]`, typed, { ms: 250 });
  await take.click(`[role="option"]:has(:text-is("${option}"))`, { ms });
}

/** Add a component row from the `nth` "add" button of its kind, then set its amount. */
export async function addComponent(take, side, [typed, option], { nth = 0, amount = 1, ms } = {}) {
  const trigger = side === 'ingredient' ? 'ingredient' : 'result-item';
  const adder = `[data-recipe-add="${trigger}"] >> nth=${nth}`;
  // A later set can sit below the fold; keep the rows above its button in view.
  if (nth > 0) await take.reveal(adder, { margin: 420 });
  await take.click(adder, { ms: 350 });
  // A mode with one kind of row adds it at once, with no menu to choose from.
  const kind = `[data-menu-item="${side}-component"]`;
  if (await take.has(kind)) await take.click(kind, { ms: 250 });
  await pickOption(take, typed, option, amount > 1 ? 250 : ms);
  if (amount > 1) {
    const row = `${PANEL} .fabricate-picker-row:has-text("${option}")`;
    await take.type(`${row} >> [data-stepper-input]`, String(amount), { clear: true, ms });
  }
}

/** Start a recipe from the Recipes page and give it a name and a description. */
export async function draftRecipe(take, name, note, { ms = 700 } = {}) {
  await take.click('button:has-text("New recipe")', { ms: 500 });
  take.frame(REGIONS.widePage);
  await take.type('#manager-recipe-edit-name', name, { clear: true, keyMs: 40, ms: 200 });
  await take.type('#manager-recipe-edit-description', note, { keyMs: 30, ms });
}

/** Save the open recipe, then switch it on in the list. */
export async function saveAndEnable(take, { ms = 1800 } = {}) {
  take.frame();
  await take.click('button:has-text("Save recipe")', { ms: 700 });
  take.frame(REGIONS.page);
  await take.click('.manager-recipe-status .fabricate-toggle', { ms });
}

/** Open the Crafting settings from the manager's rail. */
export async function openCraftingSettings(take) {
  await take.click('#manager-nav-crafting', { ms: 350 });
  await take.click('#manager-crafting-nav-settings', { ms: 600 });
}
