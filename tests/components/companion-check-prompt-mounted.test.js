/**
 * A companion's interactive Standalone Check Roll, composed end to end: the facade's
 * own seams, the real prompt adapter and Modal host on the standalone overlay, the player's
 * answer, the posted Roll and the grade, for every published capability row and target source.
 */
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { flushSync } from 'svelte';

import { companionFacade } from '../../src/bootstrap/companionFacade.js';
import { CHECK_EVALUATION_CAPABILITIES } from '../../src/systems/companionCheckEvaluation.js';
import { rollActorCheck } from '../../src/systems/companionCheckRoll.js';
import { CHECK_ROLL_MESSAGE_KEYS } from '../../src/systems/companionContract.js';
import { overrideRollPromptSurface } from '../../src/ui/svelte/apps/crafting/rollPrompt.js';
import { openRollPromptModal } from '../../src/ui/svelte/apps/crafting/rollPromptHost.js';
import { installCountDice } from '../helpers/countEngineDice.js';
import { countEvaluation } from '../helpers/countFixtures.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import {
  ROLL_PROMPT_COMPILED_MODULES,
  ROLL_PROMPT_PATH,
  ROLL_PROMPT_RAW_MODULES,
} from '../helpers/rollPromptHarnessModules.js';
import { installFoundryPropertyUtils, withStoredResource } from '../helpers/storedResourceActor.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-companion-prompt-',
  componentPath: ROLL_PROMPT_PATH,
  rawModules: ROLL_PROMPT_RAW_MODULES,
  compiledModules: ROLL_PROMPT_COMPILED_MODULES,
  rootClass: 'fabricate fabricate-app',
});

const ACTOR = {
  id: 'actor-skilled',
  name: 'Idrin',
  getRollData: () => ({ skills: { craft: { value: 55 } } }),
};

/**
 * What each row's prompt shows and how its roll grades. A summed row rolls `1d20` (a 10) against
 * DC 15 or the character's 55; a count row ignores that formula and its conflicting DC 99, and the
 * player's typed `1` adds a third d10 to a pool of 2 (faces 9, 9, 3, success on 8): over counts 2
 * of the 2 needed and passes, under counts 1 and fails.
 */
const PROMPT = 'FABRICATE.App.RollPrompt';
/** A summed row's chip: its number, then the comparison it must make. */
const chipOf = (key, data, comparison) =>
  `${rendered(`${PROMPT}.${key}`, data)} · ${localized(`${PROMPT}.${comparison}`)}`;
const NEEDS_TWO = rendered(`${PROMPT}.CountNeeded`, { count: '2' });
/** A count row's pool line: three d10s, each compared with 8. */
const diceCopy = (key, data) => rendered(`${PROMPT}.AdditionalDice.${key}`, data);
const poolLine = (comparison) =>
  rendered('FABRICATE.Check.CountRoll.Pool', { pool: '3', die: '10', comparison, threshold: '8' });

const EXPECTED = {
  'sum/over/fixed': {
    chip: chipOf('DcValue', { dc: '15' }, 'MeetOrBeat'),
    outcome: 'checkFailed',
    total: 10,
  },
  'sum/over/attribute': {
    chip: chipOf('TargetValue', { target: '55' }, 'MeetOrBeat'),
    outcome: 'checkFailed',
    total: 10,
  },
  'sum/under/fixed': {
    chip: chipOf('TargetValue', { target: '15' }, 'StayAtOrUnder'),
    outcome: 'checkPassed',
    total: 10,
  },
  'sum/under/attribute': {
    chip: chipOf('TargetValue', { target: '55' }, 'StayAtOrUnder'),
    outcome: 'checkPassed',
    total: 10,
  },
  'count/over/fixed': {
    chip: NEEDS_TWO,
    line: poolLine('≥'),
    outcome: 'checkPassed',
    total: 2,
  },
  'count/over/attribute': {
    chip: NEEDS_TWO,
    line: poolLine('≥'),
    outcome: 'checkPassed',
    total: 2,
  },
  'count/under/fixed': {
    chip: NEEDS_TWO,
    line: poolLine('≤'),
    outcome: 'checkFailed',
    total: 1,
  },
  'count/under/attribute': {
    chip: NEEDS_TWO,
    line: poolLine('≤'),
    outcome: 'checkFailed',
    total: 1,
  },
};

const cells = CHECK_EVALUATION_CAPABILITIES.modes.flatMap((mode) =>
  mode.targetSources.map((source) => ({
    mode,
    source,
    key: `${mode.product}/${mode.direction}/${source}`,
  }))
);

function requestFor({ mode, source }) {
  const counted = mode.product === 'count';
  const evaluation = counted
    ? { ...countEvaluation({ direction: mode.direction, required: 2 }), target: { source } }
    : {
        product: 'sum',
        direction: mode.direction,
        target: source === 'attribute' ? { source, expression: '@skills.craft.value' } : { source },
      };
  return {
    actor: ACTOR,
    callSite: 'gmAction',
    formula: '1d20',
    dc: counted ? 99 : 15,
    label: 'Research',
    interactive: true,
    evaluation,
  };
}

async function openedPrompt() {
  let layer = null;
  for (let attempt = 0; attempt < 50 && !layer?.querySelector('[data-roll-prompt]'); attempt += 1) {
    await new Promise((settle) => setImmediate(settle));
    layer = document.querySelector('.fabricate-standalone-overlay');
  }
  assert.ok(
    layer?.querySelector('[data-roll-prompt]'),
    'the prompt mounted on the standalone overlay'
  );
  return { layer, dialog: layer.querySelector('[data-roll-prompt]') };
}

function typeBonus(dialog, value) {
  const bonus = dialog.querySelector('input[name="situationalBonus"]');
  bonus.value = value;
  bonus.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
  flushSync();
}

describe('a companion interactive check through the real prompt host', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('publishes every row interactive, and each prompts on the overlay, posts its Roll and grades', async () => {
    assert.deepEqual(
      cells.map(({ key }) => key),
      Object.keys(EXPECTED),
      'every published cell is expected'
    );
    const loadComponent = () => harness.loadRuneModule(ROLL_PROMPT_PATH);
    for (const cell of cells) {
      const { key, mode } = cell;
      const expected = EXPECTED[key];
      const counted = mode.product === 'count';
      assert.equal(mode.interactive, true, `${key}: published interactive`);
      document.body.replaceChildren();
      const dice = installCountDice({ faces: counted ? [9, 9, 3] : [10] });
      const restoreSurface = overrideRollPromptSurface((view) =>
        openRollPromptModal(view, { loadComponent })
      );
      try {
        const pending = rollActorCheck(requestFor(cell), companionFacade._companionCheckSeams());
        const { layer, dialog } = await openedPrompt();
        const chip = dialog.querySelector(':scope .formula-content .manager-chip');
        assert.equal(chip?.textContent.trim(), expected.chip, `${key}: the chip`);
        if (counted) {
          assert.equal(chip.dataset.rollPromptRequired, '2', `${key}: pool.required, never the dc`);
          typeBonus(dialog, '1');
          const line = dialog.querySelector(':scope .formula-content .formula');
          assert.equal(line.textContent, expected.line, `${key}: the typed bonus adds a die`);
          assert.ok(
            dialog.querySelector('button[data-action="advantage"]'),
            `${key}: the count rule offers advantage`
          );
        }
        dialog.querySelector('button[type="submit"]').click();
        const result = await pending;
        assert.ok(!layer.isConnected, `${key}: the overlay leaves once answered`);
        assert.equal(result.outcome, expected.outcome, `${key}: ${JSON.stringify(result)}`);
        assert.equal(result.total, expected.total, key);
        assert.equal(dice.posts.length, 1, `${key}: one Roll posted`);
        if (counted) {
          assert.ok(
            dice.posts[0].rolls[0] instanceof dice.CountRoll,
            `${key}: the count Roll posted`
          );
          assert.equal(
            dice.posts[0].rolls[0].dice[0].results.length,
            3,
            `${key}: three dice rolled`
          );
          assert.deepEqual(result.messageData, {
            label: 'Research',
            total: expected.total,
            required: 2,
          });
          const passed = expected.outcome === 'checkPassed';
          assert.equal(
            result.message,
            CHECK_ROLL_MESSAGE_KEYS[passed ? 'checkPassedCount' : 'checkFailedCount'],
            key
          );
        }
      } finally {
        restoreSurface();
        dice.restore();
      }
    }
  });

  it('buys additional dice on the companion prompt, and a broadcast shows why it cannot', async () => {
    const PATH = 'system.resources.momentum.value';
    const saved = { user: game.user, users: game.users };
    const restoreFoundry = installFoundryPropertyUtils();
    Object.assign(game, { user: { id: 'gm' }, users: { activeGM: { id: 'gm' } } });
    const loadComponent = () => harness.loadRuneModule(ROLL_PROMPT_PATH);
    const additionalDice = { enabled: true, source: 'path', path: PATH, max: 2, label: 'Momentum' };
    try {
      for (const [callSite, faces, bought] of [
        ['gmAction', [9, 9, 3], 1],
        ['broadcast', [9, 9], 0],
      ]) {
        document.body.replaceChildren();
        const { actor, source } = withStoredResource({ ...ACTOR }, PATH, 2);
        const dice = installCountDice({ faces });
        const restoreSurface = overrideRollPromptSurface((view) =>
          openRollPromptModal(view, { loadComponent })
        );
        try {
          const pending = rollActorCheck(
            {
              ...requestFor(cells.find(({ mode }) => mode.product === 'count')),
              actor,
              callSite,
              evaluation: countEvaluation({ required: 2, additionalDice }),
            },
            companionFacade._companionCheckSeams()
          );
          const { dialog } = await openedPrompt();
          const control = dialog.querySelector('[data-roll-prompt-additional-dice-group]');
          assert.ok(control, `${callSite}: the prompt offers additional dice`);
          const line = control.querySelector('[data-roll-prompt-additional-dice-line]');
          const input = control.querySelector('input[data-roll-prompt-additional-dice]');
          if (bought) {
            assert.equal(
              line.textContent,
              `${diceCopy('Available', { available: '2', resource: additionalDice.label })} · ${diceCopy('Spends', { n: '0', resource: additionalDice.label })}`
            );
            control.querySelector('[data-stepper-increment]').click();
            flushSync();
            assert.equal(
              line.textContent,
              `${diceCopy('Available', { available: '2', resource: additionalDice.label })} · ${diceCopy('Spends', { n: '1', resource: additionalDice.label })}`
            );
          } else {
            assert.equal(
              line.textContent,
              `${diceCopy('Unavailable', { resource: additionalDice.label })} · ${diceCopy('SpendsUnlabelled', { n: '0' })}`
            );
            assert.equal(input.disabled, true, 'nothing can be bought on a broadcast');
            assert.ok(
              mentions(
                control.textContent,
                'FABRICATE.Check.AdditionalDiceRefusal.BroadcastCallSite'
              ),
              'the reason names the broadcast call site'
            );
          }
          dialog.querySelector('button[type="submit"]').click();
          const result = await pending;
          assert.equal(result.outcome, 'checkPassed', `${callSite}: ${JSON.stringify(result)}`);
          assert.equal(result.boughtDice, bought, callSite);
          assert.equal(source.system.resources.momentum.value, 2 - bought, `${callSite}: spent`);
          assert.equal(dice.posts[0].rolls[0].dice[0].results.length, 2 + bought, callSite);
        } finally {
          restoreSurface();
          dice.restore();
        }
      }
    } finally {
      restoreFoundry();
      Object.assign(game, { user: saved.user, users: saved.users });
    }
  });
});
