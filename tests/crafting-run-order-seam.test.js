/** The stage order on the wire (#3906): what a client sends, and what the GM's side takes. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CraftingEngine } from '../src/systems/CraftingEngine.js';
import { CraftingRunManager } from '../src/systems/CraftingRunManager.js';
import {
  sentRunOrder,
  withCraftingOrderSeam,
  withSentCraftingOrder,
} from '../src/systems/craftingRunOrder.js';
import { installCraftingJournalRunAuthority } from '../src/systems/journalRunCommands.js';
import { checkedRunOrder } from '../src/utils/progressiveResultOrder.js';

const PLAYER = { id: 'player', isGM: false };
const GM = { id: 'gm', isGM: true };
const RUN = { id: 'run', recipeId: 'recipe', userId: PLAYER.id };

/** The seams with `order` stored for every recipe and `RUN` as the raw run record. */
const seams = (order, user = PLAYER) => ({
  readOrder: () => order,
  readRun: () => RUN,
  currentUser: () => user,
});
const command = (action, payload = {}) => ({ runType: 'crafting', action, runId: RUN.id, payload });

describe('the order a client sends', () => {
  it('sends its stored order with a start, a manual execute and a stage begin', () => {
    const start = withSentCraftingOrder(command('start', { recipeId: 'recipe' }), seams(['b']));
    assert.deepEqual(start.payload.resultOrder, ['b']);
    for (const action of ['execute', 'beginStep']) {
      assert.deepEqual(withSentCraftingOrder(command(action), seams([])).payload.resultOrder, []);
    }
  });

  it('reads the recipe of a continue from the raw run record', () => {
    const read = [];
    const sentCommand = withSentCraftingOrder(command('execute', { recipeId: 'veiled' }), {
      ...seams(['b']),
      readOrder: (entry) => {
        read.push(entry);
        return ['b'];
      },
    });
    assert.deepEqual(read, [{ scope: 'recipe', id: 'recipe' }]);
    assert.deepEqual(sentCommand.payload.resultOrder, ['b']);
  });

  it('sends none when nothing is stored, under a world-time trigger, or for another action', () => {
    const unchanged = [
      [command('execute'), seams(null)],
      [command('execute', { trigger: 'worldTime' }), seams(['b'])],
      [command('cancel'), seams(['b'])],
      [{ ...command('execute'), runType: 'gathering' }, seams(['b'])],
    ];
    for (const [sentCommand, withSeams] of unchanged) {
      assert.equal(withSentCraftingOrder(sentCommand, withSeams), sentCommand);
    }
  });

  it("sends none from a GM continuing another user's run, and a GM's own run's order", () => {
    const continued = command('execute');
    assert.equal(withSentCraftingOrder(continued, seams(['b'], GM)), continued);
    const own = withSentCraftingOrder(continued, {
      ...seams(['b'], GM),
      readRun: () => ({ ...RUN, userId: GM.id }),
    });
    assert.deepEqual(own.payload.resultOrder, ['b']);
  });

  it('sends the command as it came when the run cannot be read', async (context) => {
    context.mock.method(console, 'warn', () => {});
    const received = [];
    const service = withCraftingOrderSeam(
      {
        executeJournalRunCommand: async (sentCommand) => {
          received.push(sentCommand);
        },
      },
      {
        ...seams(['b']),
        readRun: () => {
          throw new Error('Invalid UUID');
        },
      }
    );
    const unreadable = command('execute');
    await service.executeJournalRunCommand(unreadable);
    assert.deepEqual(received, [unreadable]);
  });

  it('sends none with an alchemy brew, whose start names no recipe', async () => {
    const received = [];
    const service = withCraftingOrderSeam(
      {
        executeJournalRunCommand: async (sentCommand) => {
          received.push(sentCommand);
        },
      },
      seams(['b'])
    );
    const engine = new CraftingEngine({ getRecipe: () => null }, new CraftingRunManager());
    installCraftingJournalRunAuthority({ engine, service });
    const actor = { uuid: 'Actor.a' };
    await engine.craftAlchemy(actor, [actor], [], { lifecycleVersion: 1, craftingSystemId: 's' });
    assert.equal(received[0].payload.activityKind, 'alchemy');
    assert.equal(Object.hasOwn(received[0].payload, 'resultOrder'), false);
  });

  it('keeps an order the caller already set, and sends none for a call with sendOrder false', async () => {
    const received = [];
    const service = withCraftingOrderSeam(
      {
        executeJournalRunCommand: async (...args) => {
          received.push(args);
        },
      },
      seams(['b'])
    );
    await service.executeJournalRunCommand(command('execute', { resultOrder: ['a'] }));
    await service.executeJournalRunCommand(command('execute'), {
      sendOrder: false,
      interactive: true,
    });
    assert.deepEqual(received[0][0].payload.resultOrder, ['a']);
    assert.equal(Object.hasOwn(received[1][0].payload, 'resultOrder'), false);
    assert.deepEqual(received[1][1], { interactive: true }, 'the flag is not forwarded');
  });
});

describe("what the GM's side takes", () => {
  it('takes a list from the run starter or another owner, and none from a world-time trigger', () => {
    assert.deepEqual(sentRunOrder({ payload: { resultOrder: ['b'] } }), ['b']);
    const other = { id: 'other', isGM: false };
    assert.deepEqual(sentRunOrder({ run: RUN, sender: other, payload: { resultOrder: [] } }), []);
    const clock = { resultOrder: ['b'], trigger: 'worldTime' };
    assert.equal(sentRunOrder({ run: RUN, sender: PLAYER, payload: clock }), undefined);
    assert.equal(sentRunOrder({ run: RUN, sender: PLAYER, payload: {} }), undefined);
  });

  it("takes none from a GM on another user's run, and the GM's on their own", () => {
    const payload = { resultOrder: ['b'] };
    assert.equal(sentRunOrder({ run: RUN, sender: GM, payload }), undefined);
    assert.deepEqual(sentRunOrder({ run: { ...RUN, userId: GM.id }, sender: GM, payload }), ['b']);
  });
});

describe('the order a run keeps', () => {
  const recipe = {
    resultGroups: [],
    steps: [
      { resultGroups: [{ results: [{ id: 'a' }, { id: 'b' }] }] },
      { resultGroups: [{ results: [{ id: 'c' }] }] },
    ],
  };

  it('keeps the known string ids once each, in the order sent, never more than the recipe has', () => {
    const sentOrder = [
      7,
      'c',
      'gone',
      'a',
      'c',
      null,
      'b',
      'a',
      ...Array.from({ length: 1000 }, () => 'a'),
    ];
    assert.deepEqual(checkedRunOrder(recipe, sentOrder), ['c', 'a', 'b']);
  });

  it('answers [] for an empty list, and keeps the held order for none or no known id', () => {
    assert.deepEqual(checkedRunOrder(recipe, []), []);
    assert.equal(checkedRunOrder(recipe, undefined), undefined);
    assert.equal(checkedRunOrder(recipe, null), undefined);
    assert.equal(checkedRunOrder(recipe, ['gone', 3]), undefined);
  });
});
