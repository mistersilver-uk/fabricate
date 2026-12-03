/**
 * The confirmation before a Counter, Workpiece Status, Circumstance, Recipe Value or Crafting Action is deleted, through the
 * manager's `confirmDialog`. The body is HTML, so every name and use is escaped; an unused entry
 * confirms with no list. Every key is a literal, because `lang-keys-no-orphans` cannot see a built one.
 */
import { arrayOrEmpty } from '../../../../../utils/scalars.js';
import { esc } from '../../../../presenters/htmlEscape.js';
import { interpolate } from '../checks/checksCopy.js';

import { counterUseLines } from './iterativeCounterCopy.js';
import { usageCounts } from './iterativeLibraryModel.js';

const CANCEL = ['FABRICATE.Admin.Manager.Cancel', 'Cancel'];

const COUNTER_COPY = (text) => ({
  kind: 'counter',
  confirm: text('FABRICATE.Admin.Manager.Iterative.DeleteCounterConfirm', 'Delete counter'),
  title: text('FABRICATE.Admin.Manager.Iterative.DeleteCounterTitle', 'Delete {name}?'),
  unused: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteCounterUnused',
    '{name} is not used by any action or recipe step yet.'
  ),
  usedOne: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteCounterUsedOne',
    '{name} is used in 1 place:'
  ),
  used: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteCounterUsed',
    '{name} is used in {count} places:'
  ),
  consequence: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteCounterConsequence',
    'Each of these will need another counter. Workpieces in progress aren’t affected.'
  ),
});

const ACTION_COPY = (text) => ({
  kind: 'action',
  confirm: text('FABRICATE.Admin.Manager.Iterative.DeleteActionConfirm', 'Delete action'),
  title: text('FABRICATE.Admin.Manager.Iterative.DeleteActionTitle', 'Delete {name}?'),
  unused: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteActionUnused',
    'No recipe step or rule names {name} yet.'
  ),
  usedOne: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteActionUsedOne',
    '{name} is named in 1 place:'
  ),
  used: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteActionUsed',
    '{name} is named in {count} places:'
  ),
  consequence: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteActionConsequence',
    'Each of these will need another action. Workpieces in progress aren’t affected.'
  ),
});

const STATUS_COPY = (text) => ({
  kind: 'status',
  confirm: text('FABRICATE.Admin.Manager.Iterative.DeleteStatusConfirm', 'Delete status'),
  title: text('FABRICATE.Admin.Manager.Iterative.DeleteStatusTitle', 'Delete {name}?'),
  unused: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteStatusUnused',
    '{name} is not used by any action or rule yet.'
  ),
  usedOne: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteStatusUsedOne',
    '{name} is used in 1 place:'
  ),
  used: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteStatusUsed',
    '{name} is used in {count} places:'
  ),
  consequence: text(
    'FABRICATE.Admin.Manager.Iterative.DeleteStatusConsequence',
    'Each of these will need another status. Workpieces in progress keep the statuses they started with.'
  ),
});

const CIRCUMSTANCE_COPY = (text) => ({
  kind: 'circumstance',
  confirm: text(
    'FABRICATE.Admin.Manager.Iterative.Circumstances.DeleteConfirm',
    'Delete circumstance'
  ),
  title: text('FABRICATE.Admin.Manager.Iterative.Circumstances.DeleteTitle', 'Delete {name}?'),
  unused: text(
    'FABRICATE.Admin.Manager.Iterative.Circumstances.DeleteUnused',
    'Nothing names {name} yet.'
  ),
  usedOne: text(
    'FABRICATE.Admin.Manager.Iterative.Circumstances.DeleteUsedOne',
    '{name} is named in 1 place:'
  ),
  used: text(
    'FABRICATE.Admin.Manager.Iterative.Circumstances.DeleteUsed',
    '{name} is named in {count} places:'
  ),
  consequence: text(
    'FABRICATE.Admin.Manager.Iterative.Circumstances.DeleteConsequence',
    'Each of these will need another circumstance. Workpieces in progress keep the circumstances they started with.'
  ),
});

const RECIPE_VALUE_COPY = (text) => ({
  kind: 'recipeValue',
  confirm: text(
    'FABRICATE.Admin.Manager.Iterative.RecipeValues.DeleteConfirm',
    'Delete recipe value'
  ),
  title: text('FABRICATE.Admin.Manager.Iterative.RecipeValues.DeleteTitle', 'Delete {name}?'),
  unused: text(
    'FABRICATE.Admin.Manager.Iterative.RecipeValues.DeleteUnused',
    'No amount reads {name} and no step sets it yet.'
  ),
  usedOne: text(
    'FABRICATE.Admin.Manager.Iterative.RecipeValues.DeleteUsedOne',
    '{name} is used in 1 place:'
  ),
  used: text(
    'FABRICATE.Admin.Manager.Iterative.RecipeValues.DeleteUsed',
    '{name} is used in {count} places:'
  ),
  consequence: text(
    'FABRICATE.Admin.Manager.Iterative.RecipeValues.DeleteConsequence',
    'An amount that reads it will stop new workpieces until it is changed. Workpieces in progress keep the values they started with.'
  ),
});

/** A circumstance's start, follower and roll uses, worded, so the shared line list draws them as they are. */
function circumstanceOthers(uses, text) {
  const words = {
    circumstanceStart: () =>
      text('FABRICATE.Admin.Manager.Iterative.Circumstances.UseStart', 'The first session'),
    circumstanceFollow: (use) =>
      interpolate(
        text('FABRICATE.Admin.Manager.Iterative.Circumstances.UseFollow', '{name} · next session'),
        { name: use.label }
      ),
    circumstanceRoll: () =>
      text('FABRICATE.Admin.Manager.Iterative.Circumstances.UseRoll', 'Circumstance roll'),
    circumstanceFollowRoll: (use) =>
      interpolate(
        text(
          'FABRICATE.Admin.Manager.Iterative.Circumstances.UseFollowRoll',
          '{name} · roll for next session'
        ),
        { name: use.label }
      ),
  };
  return {
    ...uses,
    others: arrayOrEmpty(uses.others).map((use) =>
      words[use.kind] ? { kind: 'worded', id: use.id, label: words[use.kind](use) } : use
    ),
  };
}

/**
 * "Recipe · difficulty override" for each recipe whose override names the action, and "Recipe ·
 * start formula" for each recipe whose start formula reads the recipe value.
 */
const recipeLines = (uses, text) => [
  ...arrayOrEmpty(uses.overrides).map((use) =>
    interpolate(
      text(
        'FABRICATE.Admin.Manager.Iterative.UseDifficultyOverride',
        '{recipe} · difficulty override'
      ),
      { recipe: use.recipeName }
    )
  ),
  ...arrayOrEmpty(uses.formulas).map((use) =>
    interpolate(
      text('FABRICATE.Admin.Manager.Iterative.UseStartFormula', '{recipe} · start formula'),
      { recipe: use.recipeName }
    )
  ),
];

function confirmBody({ name, uses, text, copy }) {
  const counts = usageCounts(uses);
  const overrides = recipeLines(uses, text);
  const total = counts.actions + counts.steps + counts.others + overrides.length;
  if (total === 0) return `<p>${esc(interpolate(copy.unused, { name }))}</p>`;
  const lead = total === 1 ? copy.usedOne : copy.used;
  const lines = [...counterUseLines(uses, text), ...overrides]
    .map((line) => `<li>${esc(line)}</li>`)
    .join('');
  return `<p>${esc(interpolate(lead, { name, count: total }))}</p><ul data-iterative-delete-uses="${copy.kind}">${lines}</ul><p>${esc(copy.consequence)}</p>`;
}

async function confirmDelete({ confirmDialog, text, entry, uses, copyOf }) {
  const name = entry.label || entry.id;
  const copy = copyOf(text);
  const confirmed = await confirmDialog?.({
    title: interpolate(copy.title, { name }),
    content: confirmBody({ name, uses, text, copy }),
    yes: { label: copy.confirm, callback: () => true },
    no: { label: text(...CANCEL), callback: () => false },
  });
  return confirmed === true;
}

/**
 * @param {object} seams
 * @param {Function|undefined} seams.confirmDialog The manager services' confirm.
 * @param {Function} seams.text `(key, fallback)` localizer.
 * @param {{ id: string, label: string }} seams.counter The Counter to delete.
 * @param {{ actions: object[], steps: object[] }} seams.uses Where it is used.
 * @returns {Promise<boolean>} `true` only when the GM confirmed.
 */
export const confirmCounterDelete = ({ counter, ...rest }) =>
  confirmDelete({ ...rest, entry: counter, copyOf: COUNTER_COPY });

/** As {@link confirmCounterDelete}, for a Workpiece Status and the `statusUses` that name it. */
export const confirmStatusDelete = ({ status, ...rest }) =>
  confirmDelete({ ...rest, entry: status, copyOf: STATUS_COPY });

/**
 * As {@link confirmCounterDelete}, for a Crafting Action: the steps that allow it, the rules that
 * name it and the recipes whose difficulty overrides name it are listed.
 */
export const confirmActionDelete = ({ action, ...rest }) =>
  confirmDelete({ ...rest, entry: action, copyOf: ACTION_COPY });

/**
 * As {@link confirmCounterDelete}, for a Recipe Value and the `recipeValueUses` that name it: the
 * amounts that read `@recipe.<id>`, the steps that set it and the start formulas that read it.
 */
export const confirmRecipeValueDelete = ({ recipeValue, ...rest }) =>
  confirmDelete({ ...rest, entry: recipeValue, copyOf: RECIPE_VALUE_COPY });

/**
 * As {@link confirmCounterDelete}, for a Circumstance and the `circumstanceUses` that name it: the
 * start, the circumstances it follows, step lists, rules and `@circumstance` expressions.
 */
export const confirmCircumstanceDelete = ({ circumstance, uses, text, ...rest }) =>
  confirmDelete({
    ...rest,
    text,
    uses: circumstanceOthers(uses, text),
    entry: circumstance,
    copyOf: CIRCUMSTANCE_COPY,
  });
