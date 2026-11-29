/**
 * The singular component delete dialog's sentence (issues 1156, 1129, 3070): one of three branches
 * over the recipes it rewrites and disables, then, when Crafting Actions keep a material naming the
 * component, how many and which. The content is HTML, so each action name passes the caller's
 * `escape`; every other value is a number or the component's name, as the branches always took it.
 */
import { formatList } from '../util/foundryLocalize.js';

const PERMANENCE = 'Deleting is permanent — a component you recreate is a new component';

/** The `[key, englishFallback]` pair for one of the three recipe branches. */
function recipeBranch(name, recipes, disabled) {
  if (recipes > 0 && disabled > 0) {
    if (disabled === 1) {
      return [
        'FABRICATE.Admin.Manager.Component.DeleteConfirm.ContentDisabledOne',
        `Delete component ${name}? ${recipes} recipe(s) will be rewritten, and 1 of those recipes is enabled today and will be disabled. ${PERMANENCE}.`,
      ];
    }
    return [
      'FABRICATE.Admin.Manager.Component.DeleteConfirm.Content',
      `Delete component ${name}? ${recipes} recipe(s) will be rewritten, and ${disabled} of those recipes are enabled today and will be disabled. ${PERMANENCE}.`,
    ];
  }
  if (recipes > 0) {
    return [
      'FABRICATE.Admin.Manager.Component.DeleteConfirm.ContentRecipes',
      `Delete component ${name}? ${recipes} recipe(s) will be rewritten. ${PERMANENCE}.`,
    ];
  }
  return [
    'FABRICATE.Admin.Manager.Component.DeleteConfirm.ContentPlain',
    `Delete component ${name}? ${PERMANENCE}.`,
  ];
}

/** The `[key, englishFallback]` pair naming the Crafting Actions, or `null` with none. */
function actionsBranch(count, actions) {
  const tail = `${actions} will need another component. Workpieces in progress keep the materials they started with.`;
  if (count === 0) return null;
  return count === 1
    ? [
        'FABRICATE.Admin.Manager.Component.DeleteConfirm.ContentActionsOne',
        `1 crafting action uses it as a material: ${tail}`,
      ]
    : [
        'FABRICATE.Admin.Manager.Component.DeleteConfirm.ContentActions',
        `${count} crafting actions use it as a material: ${tail}`,
      ];
}

/**
 * The dialog's sentence for component `name` under `impact` (`describeComponentDeleteImpact`).
 * @param {{ localize?: (key: string, data: object) => string, escape: (text: string) => string }} seams
 */
export function componentDeleteDialogContent(name, impact, { localize, escape }) {
  const say = ([key, fallback], data) => {
    const localized = localize?.(key, data);
    return localized && localized !== key ? localized : fallback;
  };
  const recipes = Number(impact?.recipesRewritten) || 0;
  const disabled = Number(impact?.recipesDisabled) || 0;
  const sentences = [say(recipeBranch(name, recipes, disabled), { name, recipes, disabled })];
  const named = Array.isArray(impact?.actions) ? impact.actions : [];
  const actions = formatList(named.map((action) => escape(action.label)));
  const branch = actionsBranch(named.length, actions);
  if (branch) sentences.push(say(branch, { count: named.length, actions }));
  return sentences.join(' ');
}
