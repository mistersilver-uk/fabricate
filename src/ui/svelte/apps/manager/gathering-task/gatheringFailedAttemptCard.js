/**
 * The d100 Failure rail's failed-attempt card: what a character walks away with when an attempt of
 * the draft fails, in the player's words. It reads the player row the rail already projects, so
 * the card's yields are the ones the player's inspector lists "On a fail"; how the system fails it,
 * with no check trigger, since no player surface names one; what the system's failure-cost policy
 * really spends of the task's stamina and node; and its events on failure: a forced tie named,
 * since an event that happens is named to players, and a chance tie only counted. Pure; every
 * string comes through the injected `text(key, fallback, data)`.
 */
import {
  failureDepletesNode,
  failureStaminaPolicy,
  failureStaminaRefund,
} from '../../../../../systems/gatheringFailureCosts.js';
import { namedYields } from '../../gathering/gatheringRoutedLadder.js';

import { d100FailureRoutes } from './gatheringFailureTab.js';

/** Each way the system fails an attempt but a check trigger, a word or two each. */
function failsOn(routes, text) {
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
        'A failed attempt still spends all {cost} stamina.',
        { cost }
      ),
    half: () =>
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NoteStaminaHalf',
        'A failed attempt charges {spent} stamina and gets {back} back.',
        { spent: cost, back: cost - spent }
      ),
    none: () =>
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NoteStaminaNone',
        'A failed attempt gets all {cost} stamina back.',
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

/** A forced tie to a live event, named; a live chance tie that can still fire, counted. */
function failureEvents(preview, text) {
  const live = preview?.tiesRead ? preview.ties.filter((tie) => !tie.off) : [];
  const named = live.filter((tie) => tie.forced).map(({ id, name }) => ({ id, name }));
  const chance = live.filter((tie) => !tie.forced && tie.after > 0).length;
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
  const cost = Math.max(0, Math.round(Number(task?.staminaCost) || 0));
  const stamina =
    staminaOn && cost > 0 ? staminaFacts(cost, failureStaminaPolicy(check), text) : null;
  const node = pool ? nodeFacts(failureDepletesNode(check), text) : null;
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
    failsOn: failsOn(routes, text),
    chips: [time, stamina?.chip, node?.chip].filter(Boolean),
    tier: {
      id: 'fail',
      name: localize('FABRICATE.App.Gathering.Detail.OutcomeFail'),
      fail: true,
      yields: namedYields(row.failureYields, localize),
    },
    events: failureEvents(preview, text),
    note: [
      stamina?.note,
      node?.note,
      text(
        'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.NoteEverything',
        'This is everything a character walks away with.'
      ),
    ]
      .filter(Boolean)
      .join(' '),
  };
}
