/** The recipe editor's mounted Preview: the ready face, Start, the character and the Setup card. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { unmount } from 'svelte';

import { assertButtonsHoldTheirLabels } from '../helpers/labelInNameRatchet.js';
import { mentions, rendered } from '../helpers/localizedCopy.js';
import { identityLocalize } from '../helpers/manager/managerLocalization.js';

import {
  $,
  announceAfterFocus,
  announcement,
  assertLabelsHeld,
  BRENNA,
  CASE,
  chooseCharacter,
  click,
  countedController,
  dom,
  hook,
  installPreviewSuite,
  ironworks,
  openButton,
  openPreview,
  preview,
  settle,
} from './recipe-preview-iterative-harness.js';

installPreviewSuite();

const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
const JOURNAL = 'FABRICATE.App.Journal.Iterative';
const TABS = 'FABRICATE.Admin.Manager.Recipe.Tabs';
const CHECKS = 'FABRICATE.Admin.Manager.Checks.PreviewAs';
const TONES = ['is-positive', 'is-danger'];
const ITERATIVE = 'FABRICATE.Admin.Manager.Recipe.Iterative';
const sessionsWords = `${rendered(`${JOURNAL}.Rule.Sessions`, {
  threshold: rendered(`${JOURNAL}.Threshold.AtLeast`, { value: 3 }),
})}, ${rendered(`${PREVIEW}.GoalNotYet`)}`;
const say = (key, data = {}) => rendered(`${PREVIEW}.${key}`, data);
/** A goal chip's spoken words: the counter, where it stands, the end it needs and whether it holds. */
const goalWords = (counter, now, end, holds) =>
  `${counter}, ${say('GoalNow')} ${now}, ${end}, ${say(holds ? 'GoalHolds' : 'GoalNotYet')}`;
/** The character picker's label, which names the character it holds. */
const characterLabel = (name) =>
  rendered(`${CHECKS}.LabelledActor`, { label: rendered(`${PREVIEW}.Character`), name });

/** A goal row's kicker, then each chip's spoken text, tone class and glyph, and each join word. */
function goalRow(card, kind) {
  const row = card.querySelector(`[data-iterative-preview-goal="${kind}"]`);
  const [kickerCell, rules] = row.children;
  return [kickerCell, ...rules.children].map((node) => {
    const words = node.textContent.replaceAll(/\s+/g, ' ').trim();
    if (!node.matches('[data-iterative-preview-goal-rule]')) {
      return node.querySelector('[aria-hidden="true"]')?.textContent ?? words;
    }
    const glyph = node.querySelector('i[aria-hidden="true"]');
    const tone = TONES.find((name) => node.classList.contains(name)) ?? '';
    const shape = [...glyph.classList].filter((name) => !name.startsWith('svelte-')).join(' ');
    return [words, tone, shape];
  });
}

/** A goal row as assistive technology reads it: every word but the `aria-hidden` ones. */
function spokenRow(card, kind) {
  const row = card.querySelector(`[data-iterative-preview-goal="${kind}"]`).cloneNode(true);
  for (const hidden of row.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return row.textContent.replaceAll(/\s+/g, ' ').trim();
}

describe('the ready face', () => {
  it('draws Setup, the step chips and the step card in order, for the first character', async () => {
    const { writes } = await openPreview('iw-r-longsword');
    assert.ok(Boolean(dom.target.querySelector(CASE('ready'))));
    assert.equal(hook('actor'), BRENNA.id);
    const setup = $('[data-iterative-preview-setup]');
    const chips = $('ul.iterative-preview-steps');
    const card = $('[data-iterative-preview-step-card]');
    const FOLLOWS = 4; // Node.DOCUMENT_POSITION_FOLLOWING
    assert.ok(setup.compareDocumentPosition(chips) & FOLLOWS, 'chips follow Setup');
    assert.ok(chips.compareDocumentPosition(card) & FOLLOWS, 'the step card follows the chips');
    assert.equal(chips.getAttribute('aria-label'), rendered(`${PREVIEW}.Steps`));
    assert.deepEqual(
      [...chips.children].map((chip) => [
        chip.tagName,
        chip.textContent.trim(),
        chip.getAttribute('aria-current'),
      ]),
      [
        ['LI', rendered(`${PREVIEW}.StepChip`, { index: 1, name: 'Rough out the blade' }), 'step'],
        ['LI', rendered(`${PREVIEW}.StepChip`, { index: 2, name: 'Draw out the edge' }), null],
      ]
    );
    assert.ok(
      card.textContent.includes(
        rendered(`${PREVIEW}.StepTitle`, { count: 2, index: 1, name: 'Rough out the blade' })
      )
    );
    assert.ok(mentions(card.textContent, `${PREVIEW}.StatusReady`));
    assert.ok(
      $('[data-iterative-preview-check-sentence]').textContent.includes(
        rendered(`${PREVIEW}.CheckRolls`, { formula: '1d20', name: BRENNA.name })
      )
    );
    const goal = card.querySelector(`[role="group"][aria-label="${rendered(`${PREVIEW}.Goal`)}"]`);
    assert.ok(goal.textContent.includes(rendered(`${PREVIEW}.SucceedsWhen`)));
    const heat = $('[data-iterative-preview-counter="heat"]');
    assert.ok(
      mentions(heat.textContent, 'FABRICATE.Admin.Manager.Recipe.Iterative.StartUnresolved'),
      'a formula start is unresolved'
    );
    assert.ok(
      goal.textContent.includes(
        `${rendered(`${PREVIEW}.GoalNow`)} 0, ${rendered(`${PREVIEW}.GoalNeeds`, { op: '≥', value: 20 })}`
      )
    );
    assert.ok(
      $('[data-iterative-preview-counter="shape"]').textContent.includes(
        rendered(`${PREVIEW}.Bounds`, { max: 100, min: 0 })
      )
    );
    const start = $('[data-iterative-preview-start]');
    assert.equal(start.textContent.trim(), rendered(`${PREVIEW}.StartStep`, { index: 1 }));
    assert.ok(Boolean(start.querySelector('i.fa-play')), 'Start carries the play icon');
    assert.equal(hook('phase'), 'ready');
    const note = $('[data-iterative-preview-start-note="ready"]');
    assert.equal(start.getAttribute('aria-describedby'), note.id, 'the note describes Start');
    assert.equal(
      dom.target.querySelectorAll('.fabricate-button.is-primary').length,
      1,
      'one primary'
    );
    assert.equal(
      $('[data-iterative-preview-character]').getAttribute('aria-label'),
      characterLabel(BRENNA.name)
    );
    assertButtonsHoldTheirLabels(assert, preview());
    const produced = $('[data-iterative-preview-produced]');
    assert.ok(card.compareDocumentPosition(produced) & FOLLOWS, 'Produced follows the step card');
    assert.ok(mentions(produced.textContent, `${PREVIEW}.ProducedSoFar`));
    assert.ok(mentions(produced.textContent, `${PREVIEW}.ProducedEmpty`));
    const sessions = card.querySelector('[data-iterative-sessions]');
    const counters = card.querySelector('[data-iterative-preview-counter="shape"]');
    assert.ok(counters.compareDocumentPosition(sessions) & FOLLOWS, 'attempts follow Counters');
    assert.ok(mentions(sessions.textContent, 'FABRICATE.App.Journal.Iterative.Attempts.Heading'));
    assert.ok(mentions(sessions.textContent, `${PREVIEW}.AttemptsEmpty`));
    for (const host of [sessions, produced]) {
      const empty = host.querySelector('.manager-empty');
      assert.ok(!empty.classList.contains('is-inline'), 'centred, as the design system draws it');
      assert.ok(!empty.querySelector('h3'), 'a sentence is the hint, not a hero title');
    }
    assert.deepEqual(writes, []);
  });

  it('words the empty attempt table by its key, and by a worded fallback without one', async () => {
    const emptyTitle = () => $('[data-iterative-sessions] .manager-empty p')?.textContent.trim();
    await openPreview('iw-r-longsword');
    assert.equal(emptyTitle(), rendered(`${PREVIEW}.AttemptsEmpty`));
    unmount(dom.mounted);
    dom.target.remove();
    globalThis.game.i18n.localize = identityLocalize;
    await openPreview('iw-r-longsword');
    const fallback = emptyTitle();
    assert.ok(fallback.length > 0, 'the fallback-only localizer still draws a title');
    assert.ok(!fallback.startsWith('FABRICATE.'), 'and not the bare key');
  });

  it('reads a single step by the recipe name, with no chips and "Start crafting"', async () => {
    await openPreview('iw-r-spear');
    assert.ok(Boolean(dom.target.querySelector(CASE('single'))));
    assert.ok(!$('ul.iterative-preview-steps'), 'no step chips');
    assert.ok($('[data-iterative-preview-step-card]').textContent.includes('Forge a Spear'));
    assert.equal(
      $('[data-iterative-preview-start]').textContent.trim(),
      rendered(`${PREVIEW}.StartCrafting`)
    );
    const produces = $('[data-iterative-preview-step-card] [data-outcome-ladder]');
    assert.ok(produces.textContent.includes('Spearhead'), 'a result names its component');
    assert.ok(!produces.textContent.includes('Unknown'));
  });

  it('disables Start while the start gate refuses, naming the issue and its tab', async () => {
    for (const id of ['iw-r-tongs', 'iw-r-hook']) {
      await openPreview(id);
      if (id === 'iw-r-tongs') assert.ok(Boolean(dom.target.querySelector(CASE('blocked'))));
      const start = $('[data-iterative-preview-start]');
      assert.equal(start.getAttribute('aria-disabled'), 'true', id);
      assert.ok(!start.hasAttribute('disabled'), `${id}: a blocked Start stays focusable`);
      const note = $('[data-iterative-preview-start-note]').textContent;
      assert.ok(note.startsWith(`⟦${PREVIEW}.StartBlockedRecipe {`), id);
      assert.ok(note.includes(`"tab":"${rendered(`${TABS}.Overview`)}"`), id);
      unmount(dom.mounted);
      dom.mounted = null;
      dom.target.remove();
    }
  });
});

describe('a blocked Start', () => {
  it('swallows the press, leaving the phase ready', async () => {
    await openPreview('iw-r-tongs');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'ready');
    assert.ok(!$('[data-iterative-preview-last="refusal"]'), 'a swallowed press refuses nothing');
  });

  it('takes focus back after Restart', async () => {
    await openPreview('iw-r-tongs');
    await click($('[data-iterative-preview-restart]'), 'Restart');
    await settle();
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
  });
});

describe('Start and its focus', () => {
  it('starts the step, then focuses the first enabled card', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'running');
    assert.equal(controller.dryRun.phase, 'running');
    assert.ok(
      $('[data-iterative-preview-step-card]').textContent.includes(
        rendered(`${PREVIEW}.StatusSession`, { session: 1 })
      )
    );
    assert.ok(!$('[data-iterative-preview-start]'), 'Start leaves with the ready face');
    assert.ok(document.activeElement === openButton('hammer'), 'focus on the first enabled card');
    assertLabelsHeld();
  });

  it('runs a step no action is allowed in, naming it, and focuses the Actions heading', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-spear', {
      controller,
      world: ironworks('workpiece', 'previewNoActions'),
    });
    assert.equal($('[data-iterative-preview-start]').disabled, false, 'nothing blocks the start');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(Boolean(dom.target.querySelector(CASE('no-actions'))));
    assert.equal(
      $('[data-iterative-preview-no-actions]').textContent.trim(),
      rendered(`${PREVIEW}.NoActionsRecipe`)
    );
    assert.ok(!$('[data-iterative-action]'), 'no card');
    const actions = $('[data-iterative-preview-actions]');
    assert.equal(actions.getAttribute('tabindex'), '-1');
    assert.equal(actions.getAttribute('data-keyboard-focus'), 'true');
    assert.ok(document.activeElement === actions, 'focus moved to the Actions heading');
  });

  it('refuses a start that reads a character value under No actor, and keeps focus on Start', async () => {
    await openPreview('iw-r-rivet');
    await chooseCharacter('no-actor');
    const start = $('[data-iterative-preview-start]');
    start.focus();
    await click(start, 'Start');
    assert.ok(Boolean(dom.target.querySelector(CASE('start-refused'))));
    const notice = $('[data-iterative-preview-last="refusal"]');
    assert.ok(mentions(notice.textContent, `${PREVIEW}.StartRefusedRecipe`));
    assert.ok(
      notice.textContent.includes(
        rendered(`${PREVIEW}.StartRefusedAmountNoActor`, { counter: 'Shape' })
      )
    );
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus stays');
  });
});

describe('the character, Restart and a terms change', () => {
  it('reads the check with every value as 0 under No actor, and restarts on the change', async (t) => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    assert.equal(seeds.length, 1, 'the first mount mints one seed');
    t.mock.timers.enable({ apis: ['setTimeout'] });
    await chooseCharacter('no-actor');
    assert.ok(Boolean(dom.target.querySelector(CASE('no-actor'))));
    assert.equal(seeds.length, 2, 'a character change mints a seed');
    assert.equal(
      $('[data-iterative-preview-check-sentence]').textContent.trim(),
      rendered(`${PREVIEW}.CheckNoActor`, { formula: '1d20' })
    );
    assert.equal(
      $('[data-iterative-preview-character]').getAttribute('aria-label'),
      characterLabel(rendered(`${CHECKS}.NoActor`))
    );
    assert.ok(document.activeElement === $('[data-iterative-preview-character]'), 'focus stays');
    await announceAfterFocus(t);
    assert.equal(announcement(), rendered(`${PREVIEW}.Restarted`));
  });

  it('lists the roster after No actor when the picker opens', async () => {
    await openPreview('iw-r-longsword');
    await click($('[data-iterative-preview-character]'), 'the character trigger');
    assert.ok(Boolean(document.querySelector(CASE('character'))));
    const options = [
      ...document.querySelectorAll('.fabricate-picker-popover [data-popover-option]'),
    ];
    assert.deepEqual(
      options.map((option) => option.getAttribute('data-popover-option')),
      ['no-actor', BRENNA.id]
    );
  });

  it('restarts a started run, focusing Start, and announces after focus moves', async (t) => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const epoch = controller.epoch;
    await click($('[data-iterative-preview-restart]'), 'Restart');
    assert.equal(hook('phase'), 'ready');
    assert.equal(controller.epoch, epoch + 1);
    assert.equal(seeds.length, 2, 'Restart mints a seed, Start does not');
    assert.ok(!$('[data-iterative-preview-reset]'), 'Restart shows no reset notice');
    await settle();
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
    assert.equal(announcement(), '');
    await announceAfterFocus(t);
    assert.equal(announcement(), rendered(`${PREVIEW}.Restarted`));
  });

  it('starts over with a notice when the terms change, until the next Start', async () => {
    const { controller, seeds } = countedController();
    const { live, writes } = await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    await click($('#recipe-tab-overview'), 'Overview');
    live.set('recipe', { ...live.get('recipe'), name: 'Forge a Sabre' });
    await settle();
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.equal(hook('phase'), 'ready', 'the dry run started over');
    assert.equal(seeds.length, 2);
    assert.ok(mentions($('[data-iterative-preview-reset]').textContent, `${PREVIEW}.ResetNotice`));
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(!$('[data-iterative-preview-reset]'), 'Start clears the notice');
    assert.deepEqual(writes, [], 'the rename was staged by the test, not by the Preview');
  });

  it('starts over when the system’s crafting check changes', async () => {
    const world = ironworks();
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { world, controller });
    world.system.craftingCheck = {
      ...world.system.craftingCheck,
      routed: { ...world.system.craftingCheck.routed, rollFormula: '1d12' },
    };
    unmount(dom.mounted);
    dom.target.remove();
    await openPreview('iw-r-longsword', { world, controller });
    assert.equal(seeds.length, 2, 'a Checks Studio edit is a terms change');
    assert.ok(Boolean($('[data-iterative-preview-reset]')));
  });

  it('keeps the dry run across a tab switch, minting no seed', async () => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    await click($('#recipe-tab-overview'), 'Overview');
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.deepEqual([hook('phase'), hook('step'), seeds.length], ['running', '0', 1]);
  });
});

describe('workpieces in progress', () => {
  it('states them on Overview, and draws no banner on the Preview', async () => {
    await openPreview('iw-r-blade', { world: ironworks('populated', 'midRun'), runs: 2 });
    assert.ok(Boolean(dom.target.querySelector(CASE('mid-run'))));
    await click($('#recipe-tab-overview'), 'Overview');
    assert.ok(Boolean($('[data-iterative-mid-run]')), 'Overview states them');
  });
});

describe('the Setup card, read closely', () => {
  it('starts a step whose start value reads the chosen character', async () => {
    await openPreview('iw-r-rivet');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'running');
    assert.ok(!$('[data-iterative-preview-last="refusal"]'));
    assert.equal($('[data-iterative-preview-counter="shape"]').children[1].textContent.trim(), '2');
  });

  const sentence = () => $('[data-iterative-preview-check-sentence]').textContent.trim();

  it('reads a count check as its pool for the chosen character', async () => {
    const world = ironworks();
    world.system.craftingCheck = {
      ...world.system.craftingCheck,
      routed: {
        ...world.system.craftingCheck.routed,
        rollFormula: '4d10',
        evaluation: {
          product: 'count',
          direction: 'under',
          pool: { die: 10, base: '@abilities.str.mod + 2', threshold: '3', required: 1 },
        },
      },
    };
    await openPreview('iw-r-longsword', { world });
    assert.equal(
      sentence(),
      say('CheckPoolUnder', { name: BRENNA.name, pool: '4d10', threshold: 3 })
    );
  });

  it('captions its three rows, and words the terms-change notice as information', async () => {
    const { live } = await openPreview('iw-r-longsword');
    const captions = () =>
      [
        ...$('[data-iterative-preview-setup]').querySelectorAll(
          ':scope .iterative-preview-setup-label'
        ),
      ].map((caption) => caption.textContent);
    assert.deepEqual(captions(), [say('Character'), say('Requirements'), say('Check')]);
    await click($('#recipe-tab-overview'), 'Overview');
    live.set('recipe', { ...live.get('recipe'), name: 'Forge a Sabre' });
    await settle();
    await click($('#recipe-tab-preview'), 'the Preview tab');
    const notice = $('[data-iterative-preview-reset]');
    assert.equal(notice.getAttribute('data-notice-tone'), 'info');
    assert.equal(notice.querySelector('.fab-notice-title').textContent, say('ResetNotice'));
  });

  it('says so when no crafting check is set up', async () => {
    await openPreview('iw-r-rivet', { world: ironworks('workpiece', 'previewNoCheck') });
    assert.equal(sentence(), say('CheckNone'));
  });

  it('keeps the chosen character across a tab switch, minting no seed', async () => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await chooseCharacter('no-actor');
    await click($('#recipe-tab-overview'), 'Overview');
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.equal(hook('actor'), 'none');
    assert.equal(
      $('[data-iterative-preview-character]').getAttribute('aria-label'),
      characterLabel(rendered(`${CHECKS}.NoActor`))
    );
    assert.equal(seeds.length, 2, 'one seed for the open, one for the change');
  });

  it('restarts and announces nothing when the chosen character is picked again', async (t) => {
    const { controller, seeds } = countedController();
    await openPreview('iw-r-longsword', { controller });
    await click($('[data-iterative-preview-start]'), 'Start');
    t.mock.timers.enable({ apis: ['setTimeout'] });
    await chooseCharacter(BRENNA.id);
    await announceAfterFocus(t);
    assert.equal(hook('phase'), 'running', 'the run stays');
    assert.equal(seeds.length, 1);
    assert.equal(announcement(), '');
  });

  it('clears the reset notice when the character changes', async () => {
    const { live } = await openPreview('iw-r-longsword');
    await click($('#recipe-tab-overview'), 'Overview');
    live.set('recipe', { ...live.get('recipe'), name: 'Forge a Sabre' });
    await settle();
    await click($('#recipe-tab-preview'), 'the Preview tab');
    assert.ok(Boolean($('[data-iterative-preview-reset]')), 'the terms change shows it');
    await chooseCharacter('no-actor');
    assert.ok(!$('[data-iterative-preview-reset]'), 'a character change clears it');
  });

  it('announces each Restart afresh', async (t) => {
    await openPreview('iw-r-longsword');
    t.mock.timers.enable({ apis: ['setTimeout'] });
    await click($('[data-iterative-preview-restart]'), 'Restart');
    await announceAfterFocus(t);
    assert.equal(announcement(), rendered(`${PREVIEW}.Restarted`));
    await click($('[data-iterative-preview-restart]'), 'Restart');
    assert.equal(announcement(), '', 'the live region empties first, so it speaks again');
    await announceAfterFocus(t);
    assert.equal(announcement(), rendered(`${PREVIEW}.Restarted`));
  });

  it('disables Start, Restart and the picker while a press is pending', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    const controls = () => [
      $('[data-iterative-preview-start]').disabled,
      $('[data-iterative-preview-restart]').disabled,
      $('[data-iterative-preview-character]').disabled,
    ];
    assert.deepEqual(controls(), [false, false, false]);
    controller.pending = { actionId: 'hammer', epoch: controller.epoch };
    await settle();
    assert.deepEqual(controls(), [true, true, true]);
    controller.pending = null;
    await settle();
    assert.deepEqual(controls(), [false, false, false]);
  });
});

describe('the step card, read closely', () => {
  const cells = (row) =>
    [...row.children].map((cell) => `${cell.tagName} ${cell.textContent.trim()}`);

  it('draws the counters table with its caption, columns and each counter', async () => {
    await openPreview('iw-r-longsword');
    const table = $('[data-iterative-preview-step-card] table');
    assert.equal(
      table.querySelector(':scope .fabricate-data-table-heading').textContent,
      say('Counters')
    );
    assert.equal(table.querySelector(':scope .fabricate-data-table-count').textContent, '4');
    assert.deepEqual(
      [...table.querySelectorAll(':scope thead th')].map((head) => head.textContent.trim()),
      [say('Counter'), say('Value'), say('BoundsColumn'), say('Target'), say('Players')]
    );
    const rows = [...table.querySelectorAll(':scope tbody tr')];
    assert.deepEqual(
      rows.map((row) => row.getAttribute('data-iterative-preview-counter')),
      ['shape', 'integrity', 'heat', 'qzxHidden']
    );
    const bounds = (max) => say('Bounds', { max, min: 0 });
    assert.deepEqual(cells(rows[0]), [
      'TH Shape',
      'TD 0',
      `TD ${bounds(100)}`,
      'TD 100',
      `TD ${say('Shown')}`,
    ]);
    assert.deepEqual(cells(rows[1]), [
      'TH Integrity',
      'TD 12',
      `TD ${bounds(12)}`,
      'TD —',
      `TD ${say('Shown')}`,
    ]);
    assert.equal(cells(rows[2])[1], `TD ${rendered(`${ITERATIVE}.StartUnresolved`)}`);
    assert.equal(cells(rows[3])[4], `TD ${say('Hidden')}`);
    assert.ok(rows[0].children[1].classList.contains('is-mono'), 'a value reads in mono');
  });

  it('says so when the recipe or the step tracks no counters', async () => {
    const none = (draft) => {
      draft.iterative = { ...draft.iterative, counters: [] };
    };
    await openPreview('iw-r-spear', { edit: none });
    const card = () => $('[data-iterative-preview-step-card]');
    assert.equal(card().querySelectorAll('[data-iterative-preview-counter]').length, 0);
    assert.ok(mentions(card().textContent, `${PREVIEW}.CountersEmptyRecipe`));
    unmount(dom.mounted);
    dom.target.remove();
    await openPreview('iw-r-longsword', { edit: none });
    assert.equal(card().querySelectorAll('[data-iterative-preview-counter]').length, 0);
    assert.ok(mentions(card().textContent, `${PREVIEW}.CountersEmptyStep`));
  });

  it('tones and marks a goal rule only while it holds, joining with and and or', async () => {
    const rule = (counterId, op, value) => ({ source: 'counter', counterId, op, value });
    await openPreview('iw-r-longsword', {
      edit: (draft) => {
        const sessions = { source: 'sessionCount', op: '>=', value: 3 };
        draft.steps[0].iterative.success = [rule('shape', '>=', 0), sessions];
        draft.steps[0].iterative.failure = [rule('integrity', '<=', 12), rule('heat', '>=', 999)];
      },
    });
    const card = $('[data-iterative-preview-step-card]');
    assert.deepEqual(goalRow(card, 'success'), [
      say('SucceedsWhen'),
      [
        goalWords('Shape', 0, say('GoalNeeds', { op: '≥', value: 0 }), true),
        'is-positive',
        'fas fa-circle-check',
      ],
      say('GoalAnd'),
      [sessionsWords, '', 'fa-regular fa-circle'],
    ]);
    assert.equal(
      spokenRow(card, 'success'),
      `${say('SucceedsWhen')} ${goalWords('Shape', 0, say('GoalNeeds', { op: '≥', value: 0 }), true)}, ${say('GoalAnd')} ${sessionsWords}`
    );
    const [kicker, held, join, open] = goalRow(card, 'failure');
    assert.deepEqual(
      [kicker, held, join],
      [
        say('FailsWhen'),
        [
          goalWords('Integrity', 12, say('GoalEndsAt', { op: '≤', value: 12 }), true),
          'is-danger',
          'fas fa-circle-xmark',
        ],
        say('GoalOr'),
      ]
    );
    assert.deepEqual(open.slice(1), ['', 'fa-regular fa-circle'], 'an unheld rule takes no tone');
    for (const chip of card.querySelectorAll('[data-iterative-preview-goal-rule]')) {
      assert.ok(!chip.hasAttribute('title'), 'the state is in the text, not a title');
    }
  });

  it('states the goal, and what the step would produce now', async () => {
    await openPreview('iw-r-longsword');
    const card = $('[data-iterative-preview-step-card]');
    assert.deepEqual(goalRow(card, 'success'), [
      say('SucceedsWhen'),
      [
        goalWords('Shape', 0, say('GoalNeeds', { op: '≥', value: 20 }), false),
        '',
        'fa-regular fa-circle',
      ],
    ]);
    assert.deepEqual(goalRow(card, 'failure'), [
      say('FailsWhen'),
      [
        goalWords('Integrity', 12, say('GoalEndsAt', { op: '≤', value: 0 }), false),
        '',
        'fa-regular fa-circle',
      ],
    ]);
    const tiers = [...card.querySelectorAll('[data-outcome-tier]')];
    assert.deepEqual(
      tiers.map((tier) => tier.getAttribute('data-outcome-tier')),
      ['iterative-next-step'],
      'a set that produces nothing is no tier'
    );
    const [next] = tiers;
    assert.ok(next.textContent.includes(rendered(`${JOURNAL}.Route.NextStep`, { index: 2 })));
    assert.ok(
      !next.classList.contains('is-reached') &&
        !mentions(next.textContent, `${JOURNAL}.Route.NowPill`),
      'the next step’s start is never marked Now'
    );
    assert.equal(
      next.querySelector('[data-outcome-status]').textContent,
      rendered('FABRICATE.Check.Evidence.Success')
    );
    assert.equal(
      next.querySelector('[data-outcome-empty]').textContent,
      rendered('FABRICATE.App.Journal.Yields.None')
    );
    assert.ok(!card.querySelector('[data-iterative-preview-actions]'), 'no Actions before Start');
  });

  it('reads the step’s description on a multi-step recipe only', async () => {
    const describe = (text) => (draft) => {
      if (draft.steps?.length > 0) draft.steps[0].description = text;
    };
    await openPreview('iw-r-longsword', { edit: describe('Bring the bar to a cherry red.') });
    assert.equal(
      $('.iterative-preview-step-description')?.textContent.trim(),
      'Bring the bar to a cherry red.'
    );
  });

  it('names a component, a currency and a taught recipe in what the step produces', async () => {
    const quantity = (n) => rendered('FABRICATE.App.Journal.Quantity', { n });
    await openPreview('iw-r-spear', {
      recipeOptions: [{ id: 'iw-r-dagger', name: 'Hone a Dagger' }],
      currencyUnits: [{ id: 'gp', label: 'Gold', abbreviation: 'cr' }],
      edit: (draft) => {
        draft.resultGroups[0].results.push(
          { kind: 'currency', unit: 'gp', quantity: 15 },
          { kind: 'knowledge', recipeId: 'iw-r-dagger' }
        );
      },
    });
    const rows = [
      ...$('[data-iterative-preview-step-card] [data-outcome-ladder]').querySelectorAll(
        '[data-outcome-yield]'
      ),
    ].map((row) => row.textContent.trim().replaceAll(/\s+/g, ' '));
    assert.deepEqual(rows, [
      `Spearhead ${quantity(1)}`,
      'cr 15 cr',
      `Hone a Dagger ${rendered('FABRICATE.App.Crafting.Io.RecipeKnowledge')}`,
      `Slag ${quantity(1)}`,
    ]);
  });

  it('says when nothing is set to be produced', async () => {
    await openPreview('iw-r-spear', {
      edit: (draft) => {
        draft.resultGroups = [];
      },
    });
    assert.ok(
      mentions(
        $('[data-iterative-preview-step-card] [data-outcome-ladder]').textContent,
        `${PREVIEW}.ProducesEmpty`
      )
    );
  });

  it('words a refused Start as a danger notice, its title over its detail', async () => {
    await openPreview('iw-r-rivet');
    await chooseCharacter('no-actor');
    await click($('[data-iterative-preview-start]'), 'Start');
    const notice = $('[data-iterative-preview-last="refusal"]');
    assert.equal(notice.getAttribute('data-notice-tone'), 'danger');
    assert.equal(notice.querySelector('.fab-notice-title').textContent, say('StartRefusedRecipe'));
    assert.ok(
      notice
        .querySelector('.fab-notice-detail')
        .textContent.startsWith(say('StartRefusedAmountNoActor', { counter: 'Shape' }))
    );
    const start = $('[data-iterative-preview-start]');
    assert.ok(
      start.compareDocumentPosition(notice) & 4,
      'the notice follows Start, which stays pressable'
    );
    assert.equal(start.disabled, false);
  });

  it('moves focus to Start after a refused Start, from wherever it was', async () => {
    await openPreview('iw-r-rivet');
    await chooseCharacter('no-actor');
    $('[data-iterative-preview-restart]').focus();
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.ok(Boolean($('[data-iterative-preview-last="refusal"]')));
    assert.ok(document.activeElement === $('[data-iterative-preview-start]'), 'focus on Start');
  });

  it('draws the step chips with their tone and the current one solid', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    const [first, second] = [...$('ul.iterative-preview-steps').children];
    assert.notEqual(first.className, second.className, 'the current step reads apart');
    assert.equal(first.getAttribute('aria-current'), 'step');
    assert.equal(second.getAttribute('aria-current'), null);
    assert.ok(first.classList.contains('is-solid'), 'the current chip is solid');
    assert.ok(!second.classList.contains('is-solid'));
    assert.ok(
      $('[data-iterative-preview-status]').className.includes('is-accent'),
      'a step not started reads in the accent tone'
    );
    await click($('[data-iterative-preview-start]'), 'Start');
    const [started] = [...$('ul.iterative-preview-steps').children];
    assert.ok(started.classList.contains('is-info'), 'the running step reads in the info tone');
    assert.ok(started.classList.contains('is-solid'));
  });
});

describe('the editor around the Preview', () => {
  it('offers the Preview tab, labelled and with its play icon, selected once opened', async () => {
    await openPreview('iw-r-longsword');
    const tab = $('#recipe-tab-preview');
    assert.equal(tab.textContent.trim(), rendered(`${TABS}.Preview`));
    assert.ok(Boolean(tab.querySelector('i.fa-play')), 'the play icon');
    assert.equal(tab.getAttribute('aria-selected'), 'true');
    assert.equal($('#recipe-panel-preview').getAttribute('aria-labelledby'), 'recipe-tab-preview');
  });

  it('drops the Preview and falls back to Overview when the system stops being iterative', async () => {
    const { live } = await openPreview('iw-r-longsword');
    assert.ok(Boolean(preview()));
    live.set('iterative', null);
    await settle();
    assert.ok(!$('#recipe-tab-preview'), 'the strip draws no Preview');
    assert.ok(!preview(), 'and no Preview panel');
    assert.equal($('#recipe-tab-overview').getAttribute('aria-selected'), 'true');
  });

  it('drops pending replies when the editor closes', async () => {
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { controller });
    const epoch = controller.epoch;
    unmount(dom.mounted);
    dom.mounted = null;
    assert.equal(controller.epoch, epoch + 1);
  });

  it('gives each editor its own dry run', async () => {
    await openPreview('iw-r-spear');
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'running');
    unmount(dom.mounted);
    dom.target.remove();
    await openPreview('iw-r-spear');
    assert.equal(hook('phase'), 'ready', 'a fresh editor starts a fresh dry run');
  });

  it('draws no workpiece banner on the Preview', async () => {
    await openPreview('iw-r-blade', { world: ironworks('populated', 'midRun'), runs: 2 });
    assert.ok(!$('[data-iterative-mid-run]'), 'the Preview states no workpieces');
    await click($('#recipe-tab-validation'), 'Validation');
    assert.ok(!$('[data-iterative-mid-run]'), 'nor does Validation');
    await click($('#recipe-tab-tools'), 'Tools');
    assert.ok(Boolean($('[data-iterative-mid-run]')), 'a tab that states them still does');
  });
});
