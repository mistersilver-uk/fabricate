/**
 * The warning Crafting Settings draws under the resolution-mode cards while a switch is staged,
 * from a `summarizeModeChange` dry run: what the switch keeps, marks, drops and deletes, as plain
 * strings the panel draws as Svelte text. A counted row is omitted at zero, and `blocked` is the
 * run refusal's sentence, the one the store notifies, while it applies.
 */
import {
  modeChangeRunRefusal,
  modeChangeRunsMessage,
} from '../../../../../systems/manager/resolutionModeChange.js';
import { fill } from '../../../../../utils/fillPlaceholders.js';
import { resolutionModeLabel } from '../resolutionModeOptions.js';

const row = (id, tone, icon, head, text = '') => ({ id, tone, icon: `fas ${icon}`, head, text });

/** The one form at exactly 1, else the many form with `{count}`. */
const counted = (count, one, many, values = {}) =>
  count === 1 ? fill(one, values) : fill(many, { ...values, count });

/** The set's trimmed name, else "Set N", as `setDisplayName` reads it. */
function setLabel(set, text) {
  const name = String(set?.name ?? '').trim();
  if (name) return name;
  return `${text('FABRICATE.Admin.Manager.Recipe.SetLabel', 'Set')} ${set.index + 1}`;
}

function migrateRow({ migrated: count, deleted }, mode, text) {
  if (deleted.length === 0) {
    const sentence = text(
      'FABRICATE.Admin.SystemSettings.ResolutionModeChangeContent',
      '{count} recipe(s) will be migrated to {mode}.'
    );
    return row('migrate', 'info', 'fa-arrow-right-arrow-left', '', fill(sentence, { count, mode }));
  }
  const sentence = text(
    'FABRICATE.Admin.SystemSettings.ResolutionModeChangeContentDelete',
    '{count} recipe(s) will be migrated to {mode}; {deleteCount} cannot be migrated and will be deleted: {names}.'
  );
  const values = { count, mode, deleteCount: deleted.length, names: deleted.join(', ') };
  return row('migrate', 'danger', 'fa-trash', '', fill(sentence, values));
}

function droppedSetsRow(dropped, text) {
  const stepScope = text(
    'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.StepScope',
    '{recipe}, step {step}'
  );
  const sets = dropped
    .map(({ recipe, step, sets: lost }) => {
      const scope = Number.isInteger(step) ? fill(stepScope, { recipe, step: step + 1 }) : recipe;
      return `${scope} (${lost.map((set) => setLabel(set, text)).join(', ')})`;
    })
    .join('; ');
  const sentence = text(
    'FABRICATE.Admin.SystemSettings.ResolutionModeChangeDroppedSets',
    '{count} recipe(s) will keep only their first ingredient set; these ingredient sets will be dropped: {sets}.'
  );
  // One entry per (recipe, step) scope; the count is of recipes.
  const count = new Set(dropped.map(({ recipe }) => recipe)).size;
  return row('droppedSets', 'warning', 'fa-layer-group', '', fill(sentence, { count, sets }));
}

function droppedFailureSetsRow(recipes, mode, text) {
  const sentence = text(
    'FABRICATE.Admin.SystemSettings.ResolutionModeChangeDroppedFailureSets',
    '{count} recipe(s) will lose their failure result set, which {mode} does not have: {names}.'
  );
  const values = { count: recipes.length, mode, names: recipes.join(', ') };
  return row('droppedFailureSets', 'warning', 'fa-layer-group', '', fill(sentence, values));
}

/** Whether the switch migrates or deletes any recipe. */
const touchesRecipes = (summary) => summary.migrated + summary.deleted.length > 0;

/**
 * Whether a switch has anything for the GM to confirm: a recipe it migrates or deletes, the
 * multi-step feature it turns off, or active runs that refuse it.
 */
export function modeChangeNeedsConfirmation({ summary, fromMode, toMode, runCount = 0 }) {
  return (
    touchesRecipes(summary) ||
    summary.multiStepOff ||
    Boolean(modeChangeRunRefusal({ fromMode, toMode, count: runCount }))
  );
}

/** The rows every direction carries after its own: what migrates, drops, and the alchemy clamp. */
function migrationRows(summary, mode, text, { withMigrate }) {
  const rows = withMigrate && touchesRecipes(summary) ? [migrateRow(summary, mode, text)] : [];
  if (summary.droppedIngredientSets.length > 0) {
    rows.push(droppedSetsRow(summary.droppedIngredientSets, text));
  }
  if (summary.droppedFailureSets.length > 0) {
    rows.push(droppedFailureSetsRow(summary.droppedFailureSets, mode, text));
  }
  if (summary.multiStepOff) {
    rows.push(
      row(
        'multiStep',
        'info',
        'fa-lock',
        text(
          'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.MultiStepHead',
          'Multi-step recipes are turned off.'
        ),
        text(
          'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.MultiStepText',
          'Alchemy recipes have no steps, and the switch stays off if you leave Alchemy.'
        )
      )
    );
  }
  return rows;
}

function intoRunsRow(runCount, text) {
  return row(
    'runs',
    'danger',
    'fa-hourglass-half',
    counted(
      runCount,
      text(
        'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.RunsIntoOne',
        '1 crafting run is in progress.'
      ),
      text(
        'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.RunsIntoMany',
        '{count} crafting runs are in progress.'
      )
    ),
    runCount === 1
      ? text(
          'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.RunsIntoTextOne',
          'It can’t continue under Iterative.'
        )
      : text(
          'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.RunsIntoTextMany',
          'They can’t continue under Iterative.'
        )
  );
}

/** Into Iterative, every switch states what its result sets become. */
function resultSetsRow(text) {
  const sentence = text(
    'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.ResultSets',
    'Result sets stay. Any failure result set with no line is given a failure line, so it is produced when a step fails. Other result sets are produced only once they have a line.'
  );
  return row('resultSets', 'info', 'fa-table-list', '', sentence);
}

function intoRows(summary, mode, runCount, text) {
  const kept = summary.migrated;
  const rows = [
    row(
      'kept',
      'success',
      'fa-check',
      counted(
        kept,
        text('FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.KeptOne', '1 recipe kept'),
        text(
          'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.KeptMany',
          '{count} recipes kept'
        )
      ),
      kept === 1
        ? text(
            'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.KeptTextOne',
            'with its steps, ingredients, tools, time gates and result sets.'
          )
        : text(
            'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.KeptTextMany',
            'with their steps, ingredients, tools, time gates and result sets.'
          )
    ),
  ];
  const { needsSetup } = summary;
  if (needsSetup > 0) {
    const head =
      needsSetup === kept
        ? text(
            'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.NeedsSetupAll',
            'Every recipe is marked Needs iterative setup.'
          )
        : counted(
            needsSetup,
            text(
              'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.NeedsSetupOne',
              '1 recipe is marked Needs iterative setup.'
            ),
            text(
              'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.NeedsSetupMany',
              '{count} recipes are marked Needs iterative setup.'
            )
          );
    const detail = text(
      'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.NeedsSetupText',
      'A recipe can’t be crafted until it has counters and each step has a success rule.'
    );
    rows.push(row('needsSetup', 'warning', 'fa-flag', head, detail));
  }
  rows.push(...migrationRows(summary, mode, text, { withMigrate: false }), resultSetsRow(text));
  if (summary.inertTierLinks > 0) {
    rows.push(
      row(
        'tierLinks',
        'info',
        'fa-box-archive',
        text(
          'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.TierLinksHead',
          'Outcome-tier assignments are kept, unused:'
        ),
        counted(
          summary.inertTierLinks,
          text(
            'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.TierLinksOne',
            '1 link from check tiers to result sets.'
          ),
          text(
            'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.TierLinksMany',
            '{count} links from check tiers to result sets.'
          )
        )
      )
    );
  }
  if (runCount > 0) rows.push(intoRunsRow(runCount, text));
  rows.push(
    row(
      'next',
      'info',
      'fa-arrow-right',
      text('FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.NextHead', 'Next:'),
      text(
        'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.NextText',
        'add counters, then actions, then set up each recipe step.'
      )
    )
  );
  return rows;
}

function libraryRow({ counters, actions }, text) {
  const counterPhrase = counted(
    counters,
    text('FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.CountersOne', '1 counter'),
    text('FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.CountersMany', '{count} counters')
  );
  const actionPhrase = counted(
    actions,
    text('FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.ActionsOne', '1 action'),
    text('FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.ActionsMany', '{count} actions')
  );
  const head = text(
    'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.LibraryHead',
    '{counters} and {actions} kept, unused.'
  );
  return row(
    'library',
    'info',
    'fa-box-archive',
    fill(head, { counters: counterPhrase, actions: actionPhrase }),
    text(
      'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.LibraryText',
      'They return if you switch back to Iterative.'
    )
  );
}

function outRunsRow(runCount, text) {
  if (runCount === 0) {
    const none = text(
      'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.RunsOutNone',
      'No workpieces in progress.'
    );
    return row('runs', 'success', 'fa-check', none);
  }
  return row(
    'runs',
    'danger',
    'fa-hourglass-half',
    counted(
      runCount,
      text(
        'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.RunsOutOne',
        '1 workpiece is in progress.'
      ),
      text(
        'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.RunsOutMany',
        '{count} workpieces are in progress.'
      )
    ),
    runCount === 1
      ? text(
          'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.RunsOutTextOne',
          'It can’t continue under another mode.'
        )
      : text(
          'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.RunsOutTextMany',
          'They can’t continue under another mode.'
        )
  );
}

function incompleteRow(count, mode, text) {
  const one = count === 1;
  const head = one
    ? text(
        'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.IncompleteHeadOne',
        '1 recipe marked Incomplete'
      )
    : text(
        'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.IncompleteHeadMany',
        '{count} recipes marked Incomplete'
      );
  const detail = one
    ? text(
        'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.IncompleteTextOne',
        'for {mode} until it has what that mode needs.'
      )
    : text(
        'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.IncompleteTextMany',
        'for {mode} until they have what that mode needs.'
      );
  return row('incomplete', 'warning', 'fa-flag', fill(head, { count }), fill(detail, { mode }));
}

function outRows(summary, mode, runCount, text) {
  const deletes = summary.deleted.length > 0;
  // A deleting switch leads with the deletion, and its steps are not among those kept.
  const rows = [
    ...(deletes ? [migrateRow(summary, mode, text)] : []),
    libraryRow(summary.inertLibrary, text),
    row(
      'stepFields',
      'info',
      'fa-box-archive',
      deletes
        ? text(
            'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.StepFieldsHeadDeletes',
            'Each step’s counters, end rules and routes kept, unused, except for the deleted recipes’ steps.'
          )
        : text(
            'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.StepFieldsHead',
            'Each step’s counters, end rules and routes kept, unused.'
          ),
      fill(
        text(
          'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.StepFieldsText',
          'Ingredients, tools, time gates and result sets carry over to {mode}.'
        ),
        { mode }
      )
    ),
  ];
  if (summary.incompleteAfter > 0) rows.push(incompleteRow(summary.incompleteAfter, mode, text));
  rows.push(
    ...migrationRows(summary, mode, text, { withMigrate: !deletes }),
    outRunsRow(runCount, text)
  );
  return rows;
}

/**
 * @param {object} input
 * @param {object} input.summary The `summarizeModeChange` dry run.
 * @param {string} input.systemName The system's name, drawn raw.
 * @param {number} input.runCount The system's active crafting runs.
 * @param {(key: string, fallback: string) => string} input.text The shell's localizer.
 * @returns {{ direction: 'into'|'out'|'other', title: string, body: string, rows: object[], keepLabel: string, applyLabel: string, blocked: string }}
 */
export function modeChangeWarning({ summary, fromMode, toMode, systemName, runCount = 0, text }) {
  const direction = toMode === 'iterative' ? 'into' : fromMode === 'iterative' ? 'out' : 'other';
  const mode = resolutionModeLabel(toMode, text);
  const refusal = modeChangeRunRefusal({ fromMode, toMode, count: runCount });
  const title = text(
    'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.Title',
    'Switch {system} to {mode}?'
  );
  const keep = text(
    'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.KeepLabel',
    'Keep {mode}'
  );
  const apply = text(
    'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.ApplyLabel',
    'Switch to {mode}'
  );
  const bodies = {
    into: text(
      'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.IntoBody',
      'Fabricate doesn’t guess an iterative setup. Recipes keep everything Iterative can use and are flagged until you finish them.'
    ),
    out:
      summary.deleted.length > 0
        ? text(
            'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.OutBodyDeletes',
            'Switching back restores the iterative setup, except for the recipes deleted below.'
          )
        : text(
            'FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.OutBody',
            'Switching back restores the iterative setup.'
          ),
    other: '',
  };
  const rowsBy = {
    into: () => intoRows(summary, mode, runCount, text),
    out: () => outRows(summary, mode, runCount, text),
    other: () => migrationRows(summary, mode, text, { withMigrate: true }),
  };
  return {
    direction,
    title: fill(title, { system: systemName, mode }),
    body: bodies[direction],
    rows: rowsBy[direction](),
    keepLabel: fill(keep, { mode: resolutionModeLabel(fromMode, text) }),
    applyLabel: fill(apply, { mode }),
    blocked: refusal ? modeChangeRunsMessage(refusal) : '',
  };
}
