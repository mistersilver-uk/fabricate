/**
 * The d100 Failure rail's failed-attempt card: what a failed attempt of the draft costs and gives
 * under the system's failure rules, in the player's words. It reads the player row the rail
 * already projects, so the card's yields are the ones the player's inspector lists "On a fail";
 * how the system fails it, with no check trigger, since no player surface names one; what the
 * failure-cost policy spends of the task's own stamina cost, the rail reading no character's
 * modifiers, and of its node; one unnamed sentence where a failing trigger can change those costs,
 * and one where the task uses up items; and its events on failure: a forced tie named, since an
 * event that happens is named to players, and a chance tie or a trigger's event only counted.
 * Pure; every string comes through the injected `text(key, fallback, data)`.
 */
import { normalizeConsumedRequirements } from '../../../../../models/consumedRequirements.js';
import { alternativesOf } from '../../../../../models/toolAlternatives.js';
import {
  failureDepletesNode,
  failureStaminaPolicy,
  failureStaminaRefund,
} from '../../../../../systems/gatheringFailureCosts.js';
import { namedYields } from '../../gathering/gatheringRoutedLadder.js';

import { d100FailureRoutes, failureTriggers } from './gatheringFailureTab.js';

/** Whether a breaking tool fails `task`: it requires one, and the rules fail on a break. */
const toolBreakFails = (task, rules) =>
  rules?.toolBreakagePolicy !== 'successDespiteBreak' &&
  ((Array.isArray(task?.toolIds) && task.toolIds.length > 0) || alternativesOf(task).length > 0);

/** Each way the system fails an attempt but a check trigger, a word or two each. */
function failsOn(routes, breaks, text) {
  const words = [];
  if (routes.rule === 'natural1')
    words.push(text('FABRICATE.Admin.Manager.Environment.Tasks.Try.FailsNatural1', 'Natural 1'));
  if (routes.rule === 'threshold') {
    words.push(
      text('FABRICATE.Admin.Manager.Environment.Tasks.Try.FailsBelow', 'Under {below}', {
        below: routes.below,
      })
    );
  }
  if (routes.events)
    words.push(text('FABRICATE.Admin.Manager.Environment.Tasks.Try.FailsEvent', 'An event'));
  if (breaks) {
    words.push(
      text('FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.FailsToolBreak', 'A tool breaks')
    );
  }
  return words;
}

/** The stamina a failed attempt finally spends, and the policy sentence that says so. */
function staminaFacts(cost, policy, text) {
  const spent = cost - failureStaminaRefund(cost, policy);
  const chip = {
    id: 'stamina',
    icon: 'fas fa-bolt',
    label:
      spent > 0
        ? text('FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.Stamina', '{spent} stamina', {
            spent,
          })
        : text('FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.StaminaNone', 'No stamina'),
  };
  const note = {
    full: () =>
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NoteStaminaFull',
        'A failed attempt still spends all of its {cost} stamina cost.',
        { cost }
      ),
    half: () =>
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NoteStaminaHalf',
        'A failed attempt spends its {charged} stamina cost and gets {back} back.',
        { charged: cost, back: cost - spent }
      ),
    none: () =>
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NoteStaminaNone',
        'A failed attempt gets all of its {cost} stamina cost back.',
        { cost }
      ),
  }[policy]();
  return { chip, note };
}

/** The node a failed attempt uses up or keeps, and the sentence that says so. */
function nodeFacts(depletes, text) {
  return depletes
    ? {
        chip: {
          id: 'node',
          icon: 'fas fa-mountain',
          label: text(
            'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NodeSpent',
            'Node spent'
          ),
        },
        note: text(
          'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NoteNodeSpent',
          'It still uses up a node.'
        ),
      }
    : {
        chip: {
          id: 'node',
          icon: 'fas fa-mountain',
          label: text('FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NodeKept', 'Node kept'),
        },
        note: text(
          'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NoteNodeKept',
          'It keeps its node.'
        ),
      };
}

/** A forced tie to a live event, named; a live chance tie that can still fire, and each event a
 *  failing trigger forces, counted, so no trigger is told by its event. */
function failureEvents(preview, triggers, text) {
  const live = preview?.tiesRead ? preview.ties.filter((tie) => !tie.off) : [];
  const named = live.filter((tie) => tie.forced).map(({ id, name }) => ({ id, name }));
  const forcing = triggers.filter((trigger) => trigger?.forceEventId).length;
  const chance = live.filter((tie) => !tie.forced && tie.after > 0).length + forcing;
  let more = '';
  if (chance === 1)
    more = text(
      'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.ChanceOne',
      'An event may also fire.'
    );
  if (chance > 1) {
    more = text(
      'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.ChanceMany',
      '{count} events may also fire.',
      { count: chance }
    );
  }
  return { named, chance, more };
}

/**
 * The card, or null while the system cannot fail an attempt:
 * `{ name, img, failsOn, chips, tier, events: { named, chance, more }, note }`. `failsOn` is a
 * list of words, `chips` the duration, the stamina spent and the node, each `{ id, icon, label }`,
 * `tier` the one `OutcomeLadder` tier the player's inspector draws for a failure.
 *
 * @param {object} args
 * @param {object|null} args.row The rail's `playerPreviewTask` row.
 * @param {object|null} args.preview `d100FailurePreview`'s answer, for its ties.
 * @param {object} args.task The draft.
 * @param {object} args.system The stored system, whose gathering check holds the policy.
 * @param {object} args.rules The system's gathering rules.
 * @param {boolean} args.staminaOn Whether the stamina economy is on.
 * @param {object|null} args.pool The node pool the rail previews, or null.
 * @param {string} args.duration The task's duration in words, '' for none.
 * @param {Function} args.text `text(key, fallback, data)`.
 * @param {Function} args.localize The player's `localize(key, data)`, for the player's own words.
 */
export function failedAttemptCard({
  row,
  preview,
  task,
  system,
  rules,
  staminaOn = false,
  pool = null,
  duration = '',
  text,
  localize,
}) {
  const routes = d100FailureRoutes(system?.gatheringCraftingCheck, rules);
  if (!routes || !row) return null;
  const check = system?.gatheringCraftingCheck;
  const triggers = failureTriggers(check);
  const changesCosts = triggers.some(
    (trigger) => trigger?.stamina || trigger?.depletesNode === true
  );
  const consumes = normalizeConsumedRequirements(task?.consumedRequirements).length > 0;
  const cost = Math.max(0, Math.round(Number(task?.staminaCost) || 0));
  const stamina =
    staminaOn && cost > 0 ? staminaFacts(cost, failureStaminaPolicy(check), text) : null;
  // A pool taken on success loses nothing to a failure; one taken on start keeps it only where
  // the policy gives it back, as `shouldDepleteNode` and the settlement read them.
  const onStart = task?.nodes?.depletionTiming !== 'onSuccess';
  const node = pool ? nodeFacts(onStart && failureDepletesNode(check), text) : null;
  const time = duration
    ? { id: 'time', icon: 'fas fa-clock', label: duration }
    : {
        id: 'time',
        icon: 'fas fa-clock',
        label: text('FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.Immediate', 'Immediate'),
      };
  return {
    name: row.name ?? '',
    img: row.img ?? '',
    failsOn: failsOn(routes, toolBreakFails(task, rules), text),
    chips: [time, stamina?.chip, node?.chip].filter(Boolean),
    tier: {
      id: 'fail',
      name: localize('FABRICATE.App.Gathering.Detail.OutcomeFail'),
      fail: true,
      yields: namedYields(row.failureYields, localize),
    },
    events: failureEvents(preview, triggers, text),
    note: [
      stamina?.note,
      node?.note,
      changesCosts &&
        text(
          'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NoteTriggers',
          'Some failed rolls change these costs.'
        ),
      consumes &&
        text(
          'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NoteConsumed',
          'It still uses up what it consumes.'
        ),
    ]
      .filter(Boolean)
      .join(' '),
  };
}
