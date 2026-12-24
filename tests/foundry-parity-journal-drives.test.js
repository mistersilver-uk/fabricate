/**
 * The parity capture's player Journal drives: the states P02, P05a, P05c and P06 are
 * driven to, each against a page whose `evaluate` runs in-page code on fake Foundry globals.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PARITY_ROW_CODES } from '../scripts/foundry-smoke/parity/rows.mjs';

import { byCodePoint } from './helpers/codePointOrder.js';

const PLAYER_APP = '#fabricate-app';
const ROLL = `${PLAYER_APP} button@Roll`;
const rowOf = async (id) =>
  (await import('../scripts/foundry-smoke/parity/rows.mjs')).ROWS.find((row) => row.id === id);

/** A `hasText` filter's words: `/^\s*Roll\s*$/` reads `Roll`. */
const textOf = (hasText) =>
  String(hasText.source ?? hasText)
    .replaceAll(String.raw`\s`, '')
    .replaceAll(/[^A-Za-z]/g, '');

/** The player client's Foundry: the app opens, every window places and closes, and the socket emits. */
function playerGlobals() {
  const socket = {
    emitted: [],
    emit(channel) {
      socket.emitted.push(channel);
      return socket;
    },
  };
  const app = {
    element: { id: 'fabricate-app', matches: () => true },
    setPosition: async () => {},
    close: async () => {},
  };
  return {
    game: {
      socket,
      fabricate: {
        setSelectedGatheringActorId: async () => {},
        api: { getFabricateAppClass: () => ({ show: async () => {} }) },
      },
    },
    foundry: { applications: { instances: new Map([['app', app]]) } },
  };
}

/** Playwright's own timeout error, which a missing Roll prompt raises. */
class TimeoutError extends Error {
  name = 'TimeoutError';
}

/**
 * A page that logs every locator action as `action selector`; `waitFor` rejects for a selector in
 * `failing` (or `sel@state`) with Playwright's `TimeoutError`, and `evaluate` runs its function with `globals` installed on
 * `globalThis` (logged as `evaluate`). A `filter({ hasText })` locator is named `selector@text`,
 * and `onClick(selector)` runs on every click (a throw from it fails the click).
 */
function livePage({
  failing = [],
  texts = {},
  attributes = {},
  globals = playerGlobals(),
  onClick = () => {},
} = {}) {
  const actions = [];
  const locator = (selector) => {
    const act = (action) => {
      actions.push(`${action} ${selector}`);
    };
    const handle = {
      first: () => handle,
      filter: ({ hasText }) => locator(`${selector}@${textOf(hasText)}`),
      locator: (inner) => locator(`${selector} ${inner}`),
      count: async () => 0,
      isVisible: async () => true,
      textContent: async () => texts[selector] ?? '',
      getAttribute: async (name) => attributes[selector]?.[name] ?? null,
      scrollIntoViewIfNeeded: async () => {},
      click: async () => {
        act('click');
        onClick(selector);
      },
      waitFor: async ({ state } = {}) => {
        act('wait');
        if (failing.includes(selector) || failing.includes(`${selector}@${state}`)) {
          throw new TimeoutError(`timed out waiting for ${selector}`);
        }
      },
    };
    return handle;
  };
  const page = {
    locator,
    evaluate: async (fn, arg) => {
      actions.push('evaluate');
      const saved = Object.keys(globals).map((key) => [key, globalThis[key]]);
      Object.assign(globalThis, globals);
      try {
        return await fn(arg);
      } finally {
        for (const [key, value] of saved) globalThis[key] = value;
      }
    },
    setViewportSize: async () => {},
    waitForTimeout: async () => {},
  };
  return { page, actions };
}

/** A GM's run manager holding one run, whose `updateRun` guards on the persisted revision. */
function runManagerOf(run) {
  const writes = [];
  let stored = structuredClone(run);
  const manager = {
    getActiveRun: (_actor, runId) => (runId === stored.id ? structuredClone(stored) : null),
    updateRun: async (_actor, next, { expectedRevision } = {}) => {
      if (expectedRevision !== stored.runRevision) throw new Error('The run revision is stale');
      writes.push({ run: structuredClone(next), expectedRevision });
      stored = { ...structuredClone(next), runRevision: stored.runRevision + 1 };
      return stored;
    },
  };
  return { manager, writes, stored: () => stored };
}

const gmGlobals = (manager) => ({
  game: {
    actors: { get: (id) => ({ id }) },
    fabricate: { getCraftingRunManager: () => manager },
  },
});

describe('P05c, the check notice on a run whose accepted target cannot resolve', () => {
  const NOTICE = `${PLAYER_APP} [data-iterative-notice="check"]`;
  const ROUTED = { rollFormula: '1d20 + 3', name: 'Smithing' };
  const longsword = {
    id: 'sword',
    runRevision: 7,
    termsSnapshot: { craftingCheck: { routed: ROUTED } },
  };
  const context = (gmPage, playerPage) => ({
    gm: gmPage,
    player: playerPage,
    ids: { actorId: 'akra', systemId: 'forge' },
    runs: { longsword: 'sword' },
    awaitGm: async () => {},
  });

  it('writes the unresolvable target with the expected revision, presses Hammer, and restores after', async () => {
    const runs = runManagerOf(longsword);
    const gm = livePage({ globals: gmGlobals(runs.manager) });
    const player = livePage();
    const shown = await (await rowOf('P05c')).drive(context(gm.page, player.page));
    assert.equal(runs.writes.length, 1, 'one write before the press');
    assert.equal(runs.writes[0].expectedRevision, 7);
    const written = runs.writes[0].run.termsSnapshot.craftingCheck.routed;
    assert.deepEqual(written.evaluation, {
      direction: 'under',
      target: { source: 'attribute', expression: '@abilities.parity.value' },
    });
    assert.equal(written.rollFormula, '1d20 + 3', 'the formula stays rollable');
    assert.equal(written.name, 'Smithing');
    const press = player.actions.findIndex((line) =>
      line.includes('[data-iterative-action="hammer"]')
    );
    assert.notEqual(press, -1, 'Hammer is pressed');
    assert.ok(
      player.actions.indexOf(`wait ${NOTICE}`) > press,
      'the check notice is awaited after'
    );
    assert.equal(shown.root, PLAYER_APP);
    await shown.after();
    assert.equal(runs.writes.length, 2);
    assert.equal(runs.writes[1].expectedRevision, 8, 'the restore guards on the moved revision');
    assert.deepEqual(
      runs.stored().termsSnapshot.craftingCheck.routed,
      ROUTED,
      'restored as seeded'
    );
  });

  it('restores the formula when the check notice never shows', async () => {
    const runs = runManagerOf(longsword);
    const gm = livePage({ globals: gmGlobals(runs.manager) });
    const player = livePage({ failing: [NOTICE] });
    await assert.rejects((await rowOf('P05c')).drive(context(gm.page, player.page)), {
      code: PARITY_ROW_CODES.STATE_MISSING,
      selector: NOTICE,
    });
    assert.deepEqual(runs.stored().termsSnapshot.craftingCheck.routed, ROUTED);
  });

  it('presses on when no Roll prompt appears, and refuses a run with no accepted check', async () => {
    const runs = runManagerOf(longsword);
    const gm = livePage({ globals: gmGlobals(runs.manager) });
    const player = livePage({ failing: [ROLL, `${ROLL}@visible`] });
    await (await rowOf('P05c')).drive(context(gm.page, player.page));
    assert.ok(player.actions.includes(`wait ${NOTICE}`));
    const bare = runManagerOf({ id: 'sword', runRevision: 1, termsSnapshot: {} });
    const bareGm = livePage({ globals: gmGlobals(bare.manager) });
    await assert.rejects(
      (await rowOf('P05c')).drive(context(bareGm.page, livePage().page)),
      (error) => error.message.includes('sword')
    );
    assert.equal(bare.writes.length, 0);
  });

  it('fails and restores when the Roll prompt shows but its click fails', async () => {
    const runs = runManagerOf(longsword);
    const gm = livePage({ globals: gmGlobals(runs.manager) });
    const player = livePage({
      onClick: (selector) => {
        if (selector === ROLL) throw new Error('the click missed');
      },
    });
    await assert.rejects(
      (await rowOf('P05c')).drive(context(gm.page, player.page)),
      /the click missed/
    );
    assert.deepEqual(runs.stored().termsSnapshot.craftingCheck.routed, ROUTED);
  });
});

describe('P02, a failed Hammer read from the GM’s rigged dice', () => {
  const TITLE = `${PLAYER_APP} [data-iterative-notice="result"] .fab-notice-title`;
  const HAMMER = '[data-iterative-action="hammer"]';
  const drive = async ({ title = 'Session 3 · Hammer · Failure (4)', failing = [] } = {}) => {
    const original = () => 0.5;
    const CONFIG = { Dice: { randomUniform: original } };
    const gm = livePage({ globals: { CONFIG } });
    const rolledWith = [];
    const player = livePage({
      failing,
      texts: { [TITLE]: title },
      onClick: (selector) => {
        if (selector.includes(HAMMER) || selector === ROLL)
          rolledWith.push(CONFIG.Dice.randomUniform());
      },
    });
    const c = {
      gm: gm.page,
      player: player.page,
      ids: { actorId: 'akra' },
      runs: { longsword: 'sword' },
      awaitGm: async () => {},
    };
    const shown = (await rowOf('P02')).drive(c);
    return { shown, CONFIG, original, rolledWith, player };
  };

  it('rolls on the GM at 0.999 and restores its dice once the failure shows', async () => {
    const { shown, CONFIG, original, rolledWith, player } = await drive();
    assert.equal((await shown).root, PLAYER_APP);
    assert.deepEqual(rolledWith, [0.999, 0.999], 'the press and the Roll both see the rigged dice');
    assert.equal(CONFIG.Dice.randomUniform, original);
    assert.ok(player.actions.includes(`wait ${TITLE}`));
  });

  it('restores the dice and fails when the result is not the failure, or never shows', async () => {
    const success = await drive({ title: 'Session 3 · Hammer · Success (14)' });
    await assert.rejects(success.shown, { code: PARITY_ROW_CODES.RESULT_NOT_FAILURE });
    assert.equal(success.CONFIG.Dice.randomUniform, success.original);
    const silent = await drive({ failing: [TITLE] });
    await assert.rejects(silent.shown, { name: 'TimeoutError' });
    assert.equal(silent.CONFIG.Dice.randomUniform, silent.original);
  });
});

describe('P05a, a card held saving by a write that never leaves', () => {
  /** Emit on the player's socket in-page, where its intercept reads `game`. */
  const emit = (player, channel) => player.page.evaluate((name) => game.socket.emit(name), channel);
  const BUSY = `${PLAYER_APP} [data-iterative-card-state="busy"]`;
  const drive = (failing = []) => {
    const globals = playerGlobals();
    const player = livePage({ globals, failing });
    const reloads = [];
    const c = {
      player: player.page,
      ids: { actorId: 'akra' },
      runs: { longsword: 'sword' },
      awaitGm: async () => {},
      reloadPlayer: async () => {
        reloads.push('reload');
      },
    };
    return {
      shown: rowOf('P05a').then((row) => row.drive(c)),
      player,
      socket: globals.game.socket,
      reloads,
    };
  };

  it('presses Hammer, holds writes only once the Roll prompt shows, then rolls into busy', async () => {
    const { shown, player, socket, reloads } = drive();
    const { after } = await shown;
    const { actions } = player;
    const press = actions.findIndex((line) => line.includes('[data-iterative-action="hammer"]'));
    const prompt = actions.indexOf(`wait ${ROLL}`);
    const roll = actions.indexOf(`click ${ROLL}`);
    assert.ok(press < prompt && prompt < roll, 'Hammer, the prompt, then Roll');
    assert.ok(actions.lastIndexOf('evaluate', roll) > prompt, 'writes are held between them');
    assert.ok(actions.indexOf(`wait ${BUSY}`) > roll);
    await emit(player, 'module.fabricate');
    await emit(player, 'module.other');
    assert.deepEqual(socket.emitted, ['module.other'], 'the Fabricate write is held');
    await after();
    await emit(player, 'module.fabricate');
    assert.deepEqual(socket.emitted, ['module.other', 'module.fabricate']);
    assert.equal(reloads.length, 1);
  });

  it('restores writes and reloads the player when the card never shows busy', async () => {
    const { shown, player, socket, reloads } = drive([BUSY]);
    await assert.rejects(shown, { code: PARITY_ROW_CODES.STATE_MISSING, selector: BUSY });
    await emit(player, 'module.fabricate');
    assert.deepEqual(socket.emitted, ['module.fabricate']);
    assert.equal(reloads.length, 1);
  });
});

describe('P06, the resumed workpiece kept as the Journal reopens it', () => {
  const CARD = `${PLAYER_APP} [data-run-id="sword"]`;
  const SELECT = `${CARD}, ${PLAYER_APP} [data-history-run-id="sword"]`;
  const drive = async (attributes) => {
    const player = livePage({ attributes: { [CARD]: attributes } });
    const c = {
      player: player.page,
      ids: { actorId: 'akra' },
      runs: { longsword: 'sword' },
      awaitGm: async () => {},
    };
    const shown = await (await rowOf('P06')).drive(c);
    assert.equal(shown.root, PLAYER_APP);
    return player.actions;
  };

  it('leaves a selected card alone, so the resume notice stands', async () => {
    for (const attributes of [{ 'aria-pressed': 'true' }, { 'aria-current': 'true' }]) {
      const actions = await drive(attributes);
      assert.ok(actions.includes(`wait ${CARD}`), JSON.stringify(attributes));
      assert.ok(!actions.includes(`click ${SELECT}`), JSON.stringify(attributes));
    }
  });

  it('selects the card only when it is not selected', async () => {
    for (const attributes of [{ 'aria-pressed': 'false' }, { 'aria-current': 'false' }, {}]) {
      assert.ok((await drive(attributes)).includes(`click ${SELECT}`), JSON.stringify(attributes));
    }
  });
});

describe('the walk restores before a writing row and after every recorded one', () => {
  const load = () => import('../scripts/foundry-smoke/parity/walk.mjs');
  const walk = async (
    row,
    { record = async () => {}, after = async () => {}, shown = { root: PLAYER_APP } } = {}
  ) => {
    const { walkRow } = await load();
    const log = [];
    const note = async (entry) => {
      log.push(entry);
    };
    const entries = [];
    const outcome = walkRow(row, {
      entries,
      reseed: () => note('reseed'),
      setup: () => note('setup'),
      drive: async () => {
        await note('drive');
        return {
          ...shown,
          after: async () => {
            await note('after');
            await after();
          },
        };
      },
      record: async (recorded) => {
        log.push(`record ${recorded.root}`);
        await record();
      },
      restore: (after) => after(),
    });
    return { outcome, log, entries };
  };

  it('reseeds only a row that starts from the seed, before its drive', async () => {
    const seeded = await walk({ id: 'P05a', startsFromSeed: true });
    await seeded.outcome;
    assert.deepEqual(seeded.log, ['reseed', 'drive', `record ${PLAYER_APP}`, 'after']);
    const plain = await walk({ id: 'P03' });
    await plain.outcome;
    assert.deepEqual(plain.log, ['drive', `record ${PLAYER_APP}`, 'after']);
  });

  it('makes a shared world before the drive, outside it, only for a row that declares one', async () => {
    const shared = await walk({ id: 'GA23', setup: async () => {} });
    await shared.outcome;
    assert.deepEqual(shared.log, ['setup', 'drive', `record ${PLAYER_APP}`, 'after']);
    const reseeded = await walk({ id: 'P05a', startsFromSeed: true, setup: async () => {} });
    await reseeded.outcome;
    assert.deepEqual(reseeded.log.slice(0, 3), ['reseed', 'setup', 'drive']);
  });

  it('runs a timed-out drive’s after once, when it lands later, before the row fails', async () => {
    const { walkRow } = await load();
    const log = [];
    let landed;
    const late = new Promise((resolve) => {
      landed = resolve;
    });
    const timedOut = Object.assign(new Error('GA29 drive took over 120000ms'), { straggler: late });
    const walk = (settle) =>
      walkRow(
        { id: 'GA29' },
        {
          entries: [],
          drive: async () => {
            throw timedOut;
          },
          settle,
          record: async () => {
            log.push('record');
          },
          restore: async (after) => {
            log.push('restore');
            await after();
          },
        }
      );
    const settle = async (error) => ({ settled: true, value: await error.straggler });
    const outcome = walk(settle);
    landed({
      root: PLAYER_APP,
      after: async () => {
        log.push('after');
      },
    });
    await assert.rejects(outcome, { message: 'GA29 drive took over 120000ms', lateRestored: true });
    assert.deepEqual(log, ['restore', 'after'], 'restored once, and never recorded');
    // Its work never lands in time, or lands with nothing to restore: the row fails as it was.
    log.length = 0;
    await assert.rejects(
      walk(async () => ({ settled: false })),
      { message: timedOut.message }
    );
    await assert.rejects(
      walk(async () => ({ settled: true, value: undefined })),
      {
        message: timedOut.message,
      }
    );
    assert.deepEqual(log, []);
    // A late restore that fails joins the drive's failure.
    const broken = walkRow(
      { id: 'GA29' },
      {
        entries: [],
        drive: async () => {
          throw Object.assign(new Error('GA29 drive took over 120000ms'), {
            straggler: Promise.resolve({ after: async () => {} }),
          });
        },
        settle,
        record: async () => {},
        restore: async () => {
          throw new Error('the run was gone');
        },
      }
    );
    await assert.rejects(broken, (error) => {
      assert.deepEqual(
        error.causes.map((cause) => cause.message),
        ['GA29 drive took over 120000ms', 'the run was gone']
      );
      return true;
    });
  });

  it('runs the row’s after when its record throws or times out, then fails the row', async () => {
    for (const message of ['the record threw', 'P05c record took over 120000ms']) {
      const failed = await walk(
        { id: 'P05c' },
        {
          record: async () => {
            throw new Error(message);
          },
        }
      );
      await assert.rejects(failed.outcome, { message });
      assert.equal(failed.log.at(-1), 'after', message);
    }
  });

  it('fails the row when its restore fails, joining a failed record’s message', async () => {
    const broke = async () => {
      throw new Error('restore broke');
    };
    const lone = await walk({ id: 'P05a' }, { after: broke });
    await assert.rejects(lone.outcome, { message: 'restore broke' });
    const both = await walk(
      { id: 'P05a' },
      {
        after: broke,
        record: async () => {
          throw new Error('the record threw');
        },
      }
    );
    await assert.rejects(
      both.outcome,
      (error) =>
        error.message.includes('the record threw') && error.message.includes('restore broke')
    );
  });

  it('records an unreachable row and neither records nor restores it', async () => {
    const { outcome, log, entries } = await walk({ id: 'G40' }, { shown: { unreachable: 'none' } });
    await outcome;
    assert.deepEqual(entries, [{ id: 'G40', status: 'unreachable', reason: 'none' }]);
    assert.deepEqual(log, ['drive']);
  });

  it('marks exactly the rows that must start from the seeded terms', async () => {
    const { ROWS } = await import('../scripts/foundry-smoke/parity/rows.mjs');
    const seeded = ROWS.filter((row) => row.startsFromSeed).map((row) => row.id);
    const checks = 'abcdefghij'.split('').map((letter) => `G16${letter}`);
    assert.deepEqual(
      seeded.toSorted(byCodePoint),
      ['G06', 'G14', ...checks, 'P05a', 'P05b', 'P05c', 'P07'].toSorted(byCodePoint)
    );
  });

  it('restores the player’s writes and the seeded library and check', async () => {
    const { restoreSeed } = await import('../scripts/foundry-smoke/parity/rows.mjs');
    const playerFoundry = playerGlobals();
    const player = livePage({ globals: playerFoundry });
    const emit = (channel) => player.page.evaluate((name) => game.socket.emit(name), channel);
    await player.page.evaluate(() => {
      game.socket.parityEmit = game.socket.emit.bind(game.socket);
      game.socket.emit = () => game.socket;
    });
    const updates = [];
    const csm = {
      updateSystem: async (id, update) => {
        updates.push([id, update]);
      },
    };
    const gm = livePage({
      globals: { game: { fabricate: { getCraftingSystemManager: () => csm } } },
    });
    const library = { counters: [{ id: 'shape' }], actions: [] };
    const check = { enabled: true, routed: { rollFormula: '1d20' } };
    await restoreSeed({
      gm: gm.page,
      player: player.page,
      ids: { systemId: 'forge' },
      library,
      check,
      awaitGm: async () => {},
    });
    await emit('module.fabricate');
    assert.deepEqual(playerFoundry.game.socket.emitted, ['module.fabricate']);
    assert.deepEqual(updates, [['forge', { iterative: library, craftingCheck: check }]]);
  });
});
