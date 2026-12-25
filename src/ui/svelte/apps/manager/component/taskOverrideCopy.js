/**
 * The gathering task's own-difficulty copy: the card's title, hint and field label for the one
 * value the check reads, the tier select's hint and deleted-tier sentences in that value's word,
 * and the callouts naming each dormant DC or adjustment the task keeps.
 * Pure; `text(key, fallback)` localizes.
 */
import { formatCheckAdjustment } from '../checks/checkAdjustmentLabel.js';
import { interpolate, underComparisonPhrase } from '../checks/checksCopy.js';

import { checkOverrideField, keptOverrides } from './overridePlayerSees.js';

/**
 * The word a task's own difficulty is written in under `evaluation`: `dc`, `target` (a fixed
 * roll-under), `adjustment` (a character value) or `successes` (a count check).
 */
export function taskDifficultySubject(evaluation) {
  const field = checkOverrideField(evaluation);
  if (field === 'successesOverride') return 'successes';
  if (field === 'adjustmentOverride') return 'adjustment';
  return evaluation?.direction === 'under' ? 'target' : 'dc';
}

function adjustmentHint(kind, tiered, text) {
  if (kind === 'multiply') {
    return tiered
      ? text(
          'FABRICATE.Admin.Manager.Gathering.TaskOverrideMultiplyHintTiered',
          'An adjustment written here replaces the tier’s, and a tier replaces the system’s. It multiplies the character value, rounded down.'
        )
      : text(
          'FABRICATE.Admin.Manager.Gathering.TaskOverrideMultiplyHint',
          'An adjustment written here replaces the system’s for this task. It multiplies the character value, rounded down.'
        );
  }
  return tiered
    ? text(
        'FABRICATE.Admin.Manager.Gathering.TaskOverrideAddHintTiered',
        'An adjustment written here replaces the tier’s, and a tier replaces the system’s. It is added to the character value.'
      )
    : text(
        'FABRICATE.Admin.Manager.Gathering.TaskOverrideAddHint',
        'An adjustment written here replaces the system’s for this task. It is added to the character value.'
      );
}

function adjustmentCopy(kind, tiered, text) {
  return {
    title: text('FABRICATE.Admin.Manager.Gathering.TaskOverrideAdjustment', 'Task adjustment'),
    hint: adjustmentHint(kind, tiered, text),
    label: tiered
      ? text('FABRICATE.Admin.Manager.Gathering.TaskOverrideAdjustmentOwnLabel', 'Own adjustment')
      : text('FABRICATE.Admin.Manager.Gathering.TaskOverrideAdjustmentLabel', 'Adjustment'),
  };
}

function successesCopy(tiered, text) {
  return {
    title: text(
      'FABRICATE.Admin.Manager.Gathering.TaskOverrideSuccessesTitle',
      'Task successes needed'
    ),
    hint: tiered
      ? text(
          'FABRICATE.Admin.Manager.Gathering.TaskOverrideSuccessesHintTiered',
          'A count written here replaces the tier’s, and a tier replaces the system’s. The pool and threshold still come from the check.'
        )
      : text(
          'FABRICATE.Admin.Manager.Checks.Count.Overrides.HintTask',
          'A count written here replaces the system’s for this task. The pool and threshold still come from the check.'
        ),
    label: tiered
      ? text(
          'FABRICATE.Admin.Manager.Gathering.TaskOverrideSuccessesOwnLabel',
          'Own successes needed'
        )
      : text('FABRICATE.Admin.Manager.Checks.Count.Overrides.Label', 'Successes needed'),
  };
}

function targetCopy(thresholdMode, tiered, text) {
  const cmp = underComparisonPhrase(thresholdMode, text);
  const hint = tiered
    ? text(
        'FABRICATE.Admin.Manager.Gathering.TaskOverrideTargetHintTiered',
        'A target written here replaces the tier’s, and a tier replaces the system’s. The total must stay {cmp} it.'
      )
    : text(
        'FABRICATE.Admin.Manager.Gathering.TaskOverrideTargetHint',
        'A target written here replaces the system’s for this task. The total must stay {cmp} it.'
      );
  return {
    title: text('FABRICATE.Admin.Manager.Gathering.TaskOverrideTarget', 'Task target'),
    hint: interpolate(hint, { cmp }),
    label: tiered
      ? text('FABRICATE.Admin.Manager.Gathering.TaskOverrideTargetOwnLabel', 'Own target')
      : text('FABRICATE.Admin.Manager.Gathering.TaskOverrideTargetLabel', 'Target'),
  };
}

/**
 * `{ title, hint, label }` for the task's own difficulty `evaluation` reads under `thresholdMode`;
 * `tiered` (the tier select is drawn beside it) names the tier the field replaces.
 */
export function taskOverrideCopy(evaluation, thresholdMode, text, { tiered = false } = {}) {
  const subject = taskDifficultySubject(evaluation);
  if (subject === 'successes') return successesCopy(tiered, text);
  if (subject === 'adjustment') {
    return adjustmentCopy(evaluation.target.adjustmentKind, tiered, text);
  }
  if (subject === 'target') return targetCopy(thresholdMode, tiered, text);
  return {
    title: text('FABRICATE.Admin.Manager.Gathering.TaskDcOverrideTitle', 'Task DC'),
    hint: tiered
      ? text(
          'FABRICATE.Admin.Manager.Gathering.TaskDcOverrideHintTiered',
          'A DC written here replaces the tier’s, and a tier replaces the system’s.'
        )
      : text(
          'FABRICATE.Admin.Manager.Gathering.TaskDcOverrideHint',
          'A DC written here replaces the system’s for this task.'
        ),
    label: tiered
      ? text('FABRICATE.Admin.Manager.Gathering.TaskDcOverrideOwnLabel', 'Own DC')
      : text('FABRICATE.Admin.Manager.Gathering.TaskDcOverride', 'DC'),
  };
}

/** The tier select's hint while the task's own `subject` value is read instead of its tier. */
export function taskOwnReadHint(subject, text) {
  return {
    dc: () =>
      text(
        'FABRICATE.Admin.Manager.Gathering.TaskCheckTierOwnDc',
        'This task’s own DC is read instead of its tier.'
      ),
    target: () =>
      text(
        'FABRICATE.Admin.Manager.Gathering.TaskCheckTierOwnTarget',
        'This task’s own target is read instead of its tier.'
      ),
    adjustment: () =>
      text(
        'FABRICATE.Admin.Manager.Gathering.TaskCheckTierOwnAdjustment',
        'This task’s own adjustment is read instead of its tier.'
      ),
    successes: () =>
      text(
        'FABRICATE.Admin.Manager.Gathering.TaskCheckTierOwnSuccesses',
        'This task’s own successes needed are read instead of its tier.'
      ),
  }[subject]();
}

/**
 * The callout under a deleted tier: what the task rolls against now, the system's `subject`
 * value, or, while its own value is read (`own`), only that the tier is gone.
 */
export function deletedTierNotice(subject, own, text) {
  if (own) {
    return text(
      'FABRICATE.Admin.Manager.Gathering.TaskCheckTierMissingOwn',
      'This tier was deleted. Choose another tier.'
    );
  }
  return {
    dc: () =>
      text(
        'FABRICATE.Admin.Manager.Gathering.TaskCheckTierMissing',
        'This tier was deleted, so this task rolls against the system DC. Choose another tier.'
      ),
    target: () =>
      text(
        'FABRICATE.Admin.Manager.Gathering.TaskCheckTierMissingTarget',
        'This tier was deleted, so this task rolls against the system target. Choose another tier.'
      ),
    adjustment: () =>
      text(
        'FABRICATE.Admin.Manager.Gathering.TaskCheckTierMissingAdjustment',
        'This tier was deleted, so this task takes the system adjustment. Choose another tier.'
      ),
    successes: () =>
      text(
        'FABRICATE.Admin.Manager.Gathering.TaskCheckTierMissingSuccesses',
        'This tier was deleted, so this task needs the system’s successes. Choose another tier.'
      ),
  }[subject]();
}

/** The Validation row's sentence for a deleted tier, in {@link deletedTierNotice}'s terms. */
export function deletedTierRow(subject, own, text) {
  if (own) {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CheckTierMissingOwn',
      'Its difficulty tier was deleted. Choose another tier.'
    );
  }
  return {
    dc: () =>
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CheckTierMissing',
        'Its difficulty tier was deleted, so it rolls against the system DC. Choose another tier.'
      ),
    target: () =>
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CheckTierMissingTarget',
        'Its difficulty tier was deleted, so it rolls against the system target. Choose another tier.'
      ),
    adjustment: () =>
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CheckTierMissingAdjustment',
        'Its difficulty tier was deleted, so it takes the system adjustment. Choose another tier.'
      ),
    successes: () =>
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CheckTierMissingSuccesses',
        'Its difficulty tier was deleted, so it needs the system’s successes. Choose another tier.'
      ),
  }[subject]();
}

/** One sentence per dormant DC or adjustment override `task` keeps beside the active one. */
export function taskKeptNotices({ evaluation, task }, text) {
  const kept = keptOverrides({
    field: checkOverrideField(evaluation),
    dcOverride: task?.dcOverride ?? null,
    adjustmentOverride: task?.adjustmentOverride ?? null,
  });
  return kept.map(({ field, value }) =>
    field === 'dcOverride'
      ? interpolate(
          text(
            'FABRICATE.Admin.Manager.Gathering.TaskOverrideKeptDc',
            'This task keeps its own DC of {dc}. This system does not read it, so it is not shown for editing.'
          ),
          { dc: value }
        )
      : interpolate(
          text(
            'FABRICATE.Admin.Manager.Gathering.TaskOverrideKeptAdjustment',
            'This task keeps its own adjustment of {adjustment}. This system does not read it, so it is not shown for editing.'
          ),
          { adjustment: formatCheckAdjustment(evaluation.target.adjustmentKind, value) }
        )
  );
}
