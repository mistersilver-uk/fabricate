/**
 * The parity capture's player Journal drives (issue 3212): the states P02, P05a, P05c and P06 are
 * driven to, each against a page whose `evaluate` runs in-page code on fake Foundry globals.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const PLAYER_APP = '#fabricate-app';
const ROLL = `${PLAYER_APP} button@Roll`;
const rowOf = async (id) =>
  (await import('../scripts/foundry-smoke/parity/rows.mjs')).ROWS.find((row) => row.id === id);

/** A `hasText` filter's words: `/^\s*Roll\s*$/` reads `Roll`. */
const textOf = (hasText) =>
  String(hasText.source ?? hasText)
    .replaceAll(String.raw`\s`, '')
    .replaceAll(/[^A-Za-z]/g, '');

/** The player client's Foundry: the app opens, and every window places and closes. */
const PLAYER_GLOBALS = Object.freeze({
  game: {
    fabricate: {
      setSelectedGatheringActorId: async () => {},
      api: { getFabricateAppClass: () => ({ show: async () => {} }) },
    },
  },
  foundry: {
    applications: {
      instances: new Map([
        [
          'app',
          {
            element: { id: 'fabricate-app', matches: () => true },
            setPosition: async () => {},
            close: async () => {},
          },
        ],
      ]),
    },
  },
});

/**
 * A page that logs every locator action as `action selector`; `waitFor` rejects for a selector in
 * `failing` (or `sel@state`), and `evaluate` runs its function with `globals` installed on
 * `globalThis`. A `filter({ hasText })` locator is named `selector@text`.
 */
function livePage({ failing = [], texts = {}, attributes = {}, globals = PLAYER_GLOBALS } = {}) {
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
      click: async () => act('click'),
      waitFor: async ({ state } = {}) => {
        act('wait');
        if (failing.includes(selector) || failing.includes(`${selector}@${state}`)) {
          throw new Error(`timed out waiting for ${selector}`);
        }
      },
    };
    return handle;
  };
  const page = {
    locator,
    evaluate: async (fn, arg) => {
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

describe('P05c, the check notice on a run whose accepted formula is blank', () => {
  const NOTICE = `${PLAYER_APP} [data-iterative-notice="check"]`;
  const longsword = {
    id: 'sword',
    runRevision: 7,
    termsSnapshot: { craftingCheck: { routed: { rollFormula: '1d20 + 3', name: 'Smithing' } } },
  };
  const context = (gmPage, playerPage) => ({
    gm: gmPage,
    player: playerPage,
    ids: { actorId: 'akra', systemId: 'forge' },
    runs: { longsword: 'sword' },
    awaitGm: async () => {},
  });

  it('writes the blank formula with the expected revision, presses Hammer, and restores after', async () => {
    const runs = runManagerOf(longsword);
    const gm = livePage({ globals: gmGlobals(runs.manager) });
    const player = livePage();
    const shown = await (await rowOf('P05c')).drive(context(gm.page, player.page));
    assert.equal(runs.writes.length, 1, 'one write before the press');
    assert.equal(runs.writes[0].expectedRevision, 7);
    assert.equal(runs.writes[0].run.termsSnapshot.craftingCheck.routed.rollFormula, '');
    assert.equal(runs.writes[0].run.termsSnapshot.craftingCheck.routed.name, 'Smithing');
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
    assert.equal(runs.stored().termsSnapshot.craftingCheck.routed.rollFormula, '1d20 + 3');
  });

  it('restores the formula when the check notice never shows', async () => {
    const runs = runManagerOf(longsword);
    const gm = livePage({ globals: gmGlobals(runs.manager) });
    const player = livePage({ failing: [NOTICE] });
    await assert.rejects(
      (await rowOf('P05c')).drive(context(gm.page, player.page)),
      /the check notice/
    );
    assert.equal(runs.stored().termsSnapshot.craftingCheck.routed.rollFormula, '1d20 + 3');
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
      /no accepted routed check/
    );
    assert.equal(bare.writes.length, 0);
  });
});
