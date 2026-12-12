/**
 * The roll prompt's copy as slots mode renders it, composed the way the prompt builds each line;
 * install `installKeyedI18n({ fillSlots: true })` first.
 */
import assert from 'node:assert/strict';

import { flushSync } from 'svelte';

import { resolveAdvantageOffer } from '../../src/systems/checkAdvantage.js';
import {
  overrideRollPromptSurface,
  waitForPrompt,
} from '../../src/ui/svelte/apps/crafting/rollPrompt.js';
import { openRollPromptModal } from '../../src/ui/svelte/apps/crafting/rollPromptHost.js';

import { rendered } from './localizedCopy.js';

const PROMPT = 'FABRICATE.App.RollPrompt';
const COUNT_FACES = 'FABRICATE.Admin.Manager.Checks.Count';

/** `key` under the roll prompt's namespace, its slots filled by `data`. */
export const promptCopy = (key, data = {}) => rendered(`${PROMPT}.${key}`, data);
export const diceCopy = (key, data = {}) => promptCopy(`AdditionalDice.${key}`, data);

export const signedStep = (value) => (value < 0 ? `−${-value}` : `+${value}`);

const SIGNS = { over: { meet: '≥', exceed: '>' }, under: { meet: '≤', exceed: '<' } };
export const countSign = (direction, comparison) => SIGNS[direction][comparison];

export const dcChip = (dc, comparison = 'meet') =>
  `${promptCopy('DcValue', { dc })} · ${promptCopy(comparison === 'exceed' ? 'Beat' : 'MeetOrBeat')}`;

/** The roll-under chip: the settled target, then the stay-under rule; `pending` is a rolled formula. */
export function targetChip({ target, comparison = 'meet', pending = '' }) {
  const settled = promptCopy('TargetValue', { target });
  const named = pending
    ? promptCopy('TargetPending', { target: settled, formula: pending })
    : settled;
  return `${named} · ${promptCopy(comparison === 'exceed' ? 'StayUnder' : 'StayAtOrUnder')}`;
}

/** The roll-under explanation: the character fact, its adjustment, then what raised the target. */
export function targetSource({ actor, expression, value, adjustment, modifiers, situational }) {
  const parts = [promptCopy('TargetValueOf', { actor, source: expression, value }).trim()];
  if (adjustment) parts.push(promptCopy('TargetAdjustment', adjustment));
  if (modifiers) parts.push(promptCopy('TargetModifiers', { value: signedStep(modifiers) }));
  if (situational) parts.push(promptCopy('TargetSituational', { value: signedStep(situational) }));
  return parts.join(' · ');
}

/** A count line from an authored `input` (`pool`, `die`, `direction`, `comparison`, `threshold`), overridden by `over`. */
export const lineOf = (input, over = {}) => ({ ...input, dice: input.pool, ...over });

const countValues = ({ dice, die, direction, comparison, threshold }) => ({
  pool: dice,
  die,
  comparison: countSign(direction, comparison),
  threshold,
});

export function countLine({ pending = '', destination = 'pool', ...line }) {
  const values = countValues(line);
  if (!pending) return rendered('FABRICATE.Check.CountRoll.Pool', values);
  const key = destination === 'threshold' ? 'CountPendingThreshold' : 'CountPendingDice';
  return promptCopy(key, { ...values, formula: pending });
}

export function faceClause(kind, { face, from = false, once = false, side = 'OrAbove' }) {
  const faces = from ? `${face} ${rendered(`${COUNT_FACES}.${side}`)}` : String(face);
  const key = { explode: once ? 'InsetExplodesOnce' : 'InsetExplodes', cancel: 'InsetCancels' }[
    kind
  ];
  return rendered(`${COUNT_FACES}.${key}`, { faces });
}

/** The count rule note: the rule, how far modifiers moved it, then each face clause after ` · `. */
export function countNote({ character, moved, clauses = [], ...line }) {
  const values = countValues(line);
  const rule =
    character === undefined
      ? promptCopy('CountRule', values)
      : promptCopy('CountRuleCharacter', { ...values, value: character });
  const settled = moved ? promptCopy('CountRuleMoved', { rule, moved: signedStep(moved) }) : rule;
  return `${settled}${clauses.map((clause) => ` · ${clause}`).join('')}`;
}

export const actionName = (label, note) =>
  note ? promptCopy('ActionName', { label, note }) : label;

/** The drivers the mounted roll prompt suites share, bound to `harness` and the prompt's `path`. */
export function createRollPromptDrivers(harness, path) {
  const dialogOf = (root) => root.querySelector(':scope > [data-roll-prompt]');
  const modeTrigger = (dialog) =>
    dialog.querySelector(':scope .mode-field .fabricate-select-trigger');
  const loadPrompt = () => harness.loadRuneModule(path);
  const keydown = (key, init = {}) =>
    new document.defaultView.KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    });
  const nextFrame = () =>
    new Promise((settle) => document.defaultView.requestAnimationFrame(() => settle()));
  const settleUi = async () => {
    await new Promise((settle) => setTimeout(settle, 0));
    flushSync();
  };

  /** Choose a roll mode the way a player does: open the shared Select and click the row. */
  async function chooseRollMode(dialog, value) {
    modeTrigger(dialog).click();
    await settleUi();
    document.querySelector(`[data-popover-option="${value}"]`).click();
    await settleUi();
  }

  /** Open a prompt through `start(open)` on the real host, over an application root holding focus. */
  async function openFocused(start) {
    const root = document.createElement('div');
    root.className = 'fabricate fabricate-app';
    const opener = document.createElement('button');
    root.append(opener);
    document.body.append(root);
    opener.focus();
    const pending = start((view) => openRollPromptModal(view, { loadComponent: loadPrompt }));
    for (let attempt = 0; attempt < 20 && !dialogOf(root); attempt += 1) {
      await new Promise((settle) => setImmediate(settle));
    }
    const dialog = dialogOf(root);
    assert.ok(dialog, 'the prompt mounted into the application root');
    return { root, opener, dialog, pending };
  }

  /** The real path: adapter, host and compiled prompt. */
  const openThroughHost = (data, allowAdvantage, choicePlan = data.choicePlan) =>
    openFocused((open) => waitForPrompt(data, allowAdvantage, choicePlan, open));

  /** The public entry point (`promptCheckRoll`, `promptBulkCheckRoll`) with the host as its surface. */
  const openThroughEntry = (start) =>
    openFocused((open) => {
      const restore = overrideRollPromptSurface(open);
      try {
        return start();
      } finally {
        restore();
      }
    });

  /** Each footer button as `[action, note, accessible name, title]`. */
  const footerOf = (dialog) =>
    [...dialog.querySelectorAll(':scope .manager-modal-footer button')].map((button) => [
      button.dataset.action,
      button.querySelector('.action-note')?.textContent ?? '',
      button.getAttribute('aria-label'),
      button.getAttribute('title') ?? '',
    ]);

  return {
    dialogOf,
    modeTrigger,
    keydown,
    nextFrame,
    settleUi,
    chooseRollMode,
    openThroughHost,
    openThroughEntry,
    footerOf,
    loadPrompt,
  };
}

/** The advantage offers' evaluations, and the offer a check's `advantage` setting resolves to. */
export const sumOver = { product: 'sum', direction: 'over' };
export const sumUnder = { product: 'sum', direction: 'under' };
const CORE_DIE = class Die {};
export const offerFor = (advantage, evaluation = sumOver, authoredFormula = '1d20 + 3') =>
  resolveAdvantageOffer({ advantage, evaluation, authoredFormula, Die: CORE_DIE });
export const DECISION = {
  disadvantage: 'disadvantage',
  normal: 'normal',
  advantage: 'advantage',
  roll: 'normal',
};
