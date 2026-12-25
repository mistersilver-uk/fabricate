/**
 * The confirmation Gathering settings draws while a system mode change is staged, in the shape
 * `ModeChangePanel` draws: what every task keeps, the results left unused, the tasks that need
 * results or changes or are ready, a missing formula, the check switch, the runs in progress and the
 * switched-off tasks that may return. Built from plain counts and names; a counted row is omitted at zero.
 */
import { fill } from '../../../../../utils/fillPlaceholders.js';
import { gatheringModeLabel } from '../gatheringModeOptions.js';

/** The most task names a row lists before "and N more". */
export const NAMED_TASK_CAP = 8;

/** Only d100 authors its own results; every other mode shares one set of result groups. */
const ownResults = (mode) => mode === 'd100';

/** Whether `fromMode`'s results go unused in `toMode`: only a change into or out of d100. */
export const modeResultsSeparate = (fromMode, toMode) => ownResults(fromMode) || ownResults(toMode);

const KEYS = Object.freeze({
  title: 'FABRICATE.Admin.Manager.GatheringMode.Change.Title',
  bodySeparate: 'FABRICATE.Admin.Manager.GatheringMode.Change.BodySeparate',
  bodyShared: 'FABRICATE.Admin.Manager.GatheringMode.Change.BodyShared',
  keep: 'FABRICATE.Admin.Manager.GatheringMode.Change.KeepLabel',
  apply: 'FABRICATE.Admin.Manager.GatheringMode.Change.ApplyLabel',
  more: 'FABRICATE.Admin.Manager.GatheringMode.Change.More',
  moreSeeValidation: 'FABRICATE.Admin.Manager.GatheringMode.Change.MoreSeeValidation',
  keptOne: 'FABRICATE.Admin.Manager.GatheringMode.Change.KeptOne',
  keptMany: 'FABRICATE.Admin.Manager.GatheringMode.Change.KeptMany',
  keptText: 'FABRICATE.Admin.Manager.GatheringMode.Change.KeptText',
  unusedHead: 'FABRICATE.Admin.Manager.GatheringMode.Change.UnusedHead',
  unusedOne: 'FABRICATE.Admin.Manager.GatheringMode.Change.UnusedTextOne',
  unusedMany: 'FABRICATE.Admin.Manager.GatheringMode.Change.UnusedTextMany',
  needsOne: 'FABRICATE.Admin.Manager.GatheringMode.Change.NeedsOne',
  needsMany: 'FABRICATE.Admin.Manager.GatheringMode.Change.NeedsMany',
  needsText: 'FABRICATE.Admin.Manager.GatheringMode.Change.NeedsText',
  changesOne: 'FABRICATE.Admin.Manager.GatheringMode.Change.ChangesOne',
  changesMany: 'FABRICATE.Admin.Manager.GatheringMode.Change.ChangesMany',
  changesTextOne: 'FABRICATE.Admin.Manager.GatheringMode.Change.ChangesTextOne',
  changesTextMany: 'FABRICATE.Admin.Manager.GatheringMode.Change.ChangesTextMany',
  formulaHead: 'FABRICATE.Admin.Manager.GatheringMode.Change.FormulaHead',
  formulaText: 'FABRICATE.Admin.Manager.GatheringMode.Change.FormulaText',
  readyOne: 'FABRICATE.Admin.Manager.GatheringMode.Change.ReadyOne',
  readyMany: 'FABRICATE.Admin.Manager.GatheringMode.Change.ReadyMany',
  readyText: 'FABRICATE.Admin.Manager.GatheringMode.Change.ReadyText',
  checkOffHead: 'FABRICATE.Admin.Manager.GatheringMode.Change.CheckOffHead',
  checkOffText: 'FABRICATE.Admin.Manager.GatheringMode.Change.CheckOffText',
  checkOnHead: 'FABRICATE.Admin.Manager.GatheringMode.Change.CheckOnHead',
  checkOnText: 'FABRICATE.Admin.Manager.GatheringMode.Change.CheckOnText',
  checkKeptHead: 'FABRICATE.Admin.Manager.GatheringMode.Change.CheckKeptHead',
  checkKeptText: 'FABRICATE.Admin.Manager.GatheringMode.Change.CheckKeptText',
  checkBlockedHead: 'FABRICATE.Admin.Manager.GatheringMode.Change.CheckBlockedHead',
  checkBlockedText: 'FABRICATE.Admin.Manager.GatheringMode.Change.CheckBlockedText',
  runsOne: 'FABRICATE.Admin.Manager.GatheringMode.Change.RunsOne',
  runsMany: 'FABRICATE.Admin.Manager.GatheringMode.Change.RunsMany',
  runsTextOne: 'FABRICATE.Admin.Manager.GatheringMode.Change.RunsTextOne',
  runsTextMany: 'FABRICATE.Admin.Manager.GatheringMode.Change.RunsTextMany',
  legacyRunsOne: 'FABRICATE.Admin.Manager.GatheringMode.Change.LegacyRunsOne',
  legacyRunsMany: 'FABRICATE.Admin.Manager.GatheringMode.Change.LegacyRunsMany',
  switchedOffOne: 'FABRICATE.Admin.Manager.GatheringMode.Change.SwitchedOffOne',
  switchedOffMany: 'FABRICATE.Admin.Manager.GatheringMode.Change.SwitchedOffMany',
});

const row = (id, tone, icon, head, text = '') => ({ id, tone, icon: `fas ${icon}`, head, text });
const namesOf = (list) => (Array.isArray(list) ? list.map((name) => String(name ?? '')) : []);

/** Copy reads: `say(key, values)` fills a key, `count(n, one, many, values)` picks its form. */
function copyOf(text) {
  const say = (key, values = {}) => fill(text(KEYS[key]), values);
  const count = (n, one, many, values = {}) =>
    n === 1 ? say(one, values) : say(many, { ...values, count: n });
  /** Up to the cap of names, then "and N more", which `moreKey` may point at Validation. */
  const named = (names, moreKey = 'more') => {
    const shown = names.slice(0, NAMED_TASK_CAP).join(', ');
    const rest = names.length - NAMED_TASK_CAP;
    return rest > 0 ? `${shown} ${say(moreKey, { count: rest })}` : shown;
  };
  return { say, count, named };
}

function taskRows(tasks, labels, { say, count, named }) {
  const { taskCount, unusedCount, needsResults, needsChanges, ready, formulaMissing } = tasks;
  const { from, to, separate } = labels;
  return [
    taskCount > 0 &&
      row('kept', 'neutral', 'fa-check', count(taskCount, 'keptOne', 'keptMany'), say('keptText')),
    separate &&
      unusedCount > 0 &&
      row(
        'unused',
        'neutral',
        'fa-box-archive',
        say('unusedHead', { mode: from }),
        count(unusedCount, 'unusedOne', 'unusedMany', { mode: from })
      ),
    needsResults.length > 0 &&
      row(
        'needs',
        'warning',
        'fa-flag',
        count(needsResults.length, 'needsOne', 'needsMany', { mode: to }),
        say('needsText', { names: named(needsResults, 'moreSeeValidation') })
      ),
    needsChanges.length > 0 &&
      row(
        'changes',
        'warning',
        'fa-wrench',
        count(needsChanges.length, 'changesOne', 'changesMany'),
        count(needsChanges.length, 'changesTextOne', 'changesTextMany', {
          mode: to,
          names: named(needsChanges),
        })
      ),
    // One cause for every task: none is also blamed while the system has no formula.
    formulaMissing &&
      row(
        'formula',
        'warning',
        'fa-triangle-exclamation',
        say('formulaHead', { mode: to }),
        say('formulaText')
      ),
    ready.length > 0 &&
      row(
        'ready',
        'success',
        'fa-circle-check',
        count(ready.length, 'readyOne', 'readyMany'),
        say('readyText', { mode: to, names: named(ready) })
      ),
  ].filter(Boolean);
}

/**
 * Choosing Simple turns a check that is on off, unless Simple's own check is active
 * (`checkKept`), when it stays on and every attempt rolls it; leaving Simple, or choosing d100
 * (whose Checks page has no switch), turns an off check on. Otherwise the stored switch is kept,
 * so a Routed or Progressive result with it off, from any mode, is the blocking warning.
 */
function checkRow(fromMode, toMode, { checkEnabled, checkKept }, { say }) {
  const turnedOn = () =>
    row('check', 'info', 'fa-toggle-on', say('checkOnHead'), say('checkOnText'));
  if (fromMode === toMode) return null;
  if (toMode === 'simple') {
    if (!checkEnabled) return null;
    return checkKept
      ? row('check', 'info', 'fa-toggle-on', say('checkKeptHead'), say('checkKeptText'))
      : row('check', 'info', 'fa-toggle-off', say('checkOffHead'), say('checkOffText'));
  }
  if (fromMode === 'simple') return checkEnabled ? null : turnedOn();
  if (toMode === 'd100') return checkEnabled ? null : turnedOn();
  if (checkEnabled) return null;
  const [head, rest] = [say('checkBlockedHead'), say('checkBlockedText')];
  return row('check', 'warning', 'fa-triangle-exclamation', head, rest);
}

/**
 * The confirmation for `fromMode` to `toMode`. `taskCount` counts every task; `unusedCount` those
 * holding `fromMode` results. `needsResults` (no results), `needsChanges` and `ready` name graded
 * live tasks; `switchedOff` the marked tasks that validate in `toMode`. `legacyRunCount` counts the
 * runs with no start snapshot.
 * `checkEnabled` is on unless exactly `false`, and `checkKept` says a change to Simple keeps it;
 * `text(key)` is the host's localizer.
 */
export function gatheringModeChangeWarning({
  fromMode,
  toMode,
  systemName = '',
  taskCount = 0,
  unusedCount = 0,
  needsResults = [],
  needsChanges = [],
  ready = [],
  checkEnabled = true,
  checkKept = false,
  formulaMissing = false,
  runCount = 0,
  legacyRunCount = 0,
  switchedOff = [],
  text,
}) {
  const copy = copyOf(text);
  const { say, count, named } = copy;
  const separate = modeResultsSeparate(fromMode, toMode);
  const labels = {
    from: gatheringModeLabel(fromMode, text),
    to: gatheringModeLabel(toMode, text),
    separate,
  };
  const tasks = {
    taskCount,
    unusedCount,
    needsResults: namesOf(needsResults),
    needsChanges: namesOf(needsChanges),
    ready: namesOf(ready),
    formulaMissing: formulaMissing === true,
  };
  const returning = namesOf(switchedOff);
  const runsText = runCount === 1 ? 'runsTextOne' : 'runsTextMany';
  // Runs can have started in different modes, so the row names none.
  const rows = [
    ...taskRows(tasks, labels, copy),
    checkRow(fromMode, toMode, { checkEnabled: checkEnabled !== false, checkKept }, copy),
    runCount > 0 &&
      row(
        'runs',
        'info',
        'fa-hourglass-half',
        count(runCount, 'runsOne', 'runsMany'),
        say(runsText)
      ),
    // A run started before run snapshots resolves in whatever mode is saved when it finishes.
    legacyRunCount > 0 &&
      row(
        'legacyRuns',
        'info',
        'fa-hourglass-half',
        '',
        count(legacyRunCount, 'legacyRunsOne', 'legacyRunsMany', { mode: labels.to })
      ),
    returning.length > 0 &&
      row(
        'switchedOff',
        'info',
        'fa-rotate-left',
        '',
        count(returning.length, 'switchedOffOne', 'switchedOffMany', {
          mode: labels.to,
          names: named(returning),
        })
      ),
  ].filter(Boolean);
  return {
    title: say('title', { system: systemName, mode: labels.to }),
    body: separate ? say('bodySeparate', { from: labels.from }) : say('bodyShared'),
    rows,
    keepLabel: say('keep', { mode: labels.from }),
    applyLabel: say('apply', { mode: labels.to }),
    blocked: '',
  };
}
