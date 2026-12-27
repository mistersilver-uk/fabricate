/**
 * The Journal's yield preview names a gathering currency result by its label, else its unit's
 * name, with the unit's glyph, in a straight set's entries and in a Routed outcome's yields; it
 * never reads as an unnamed material, nor on the player's task card. A finished run's history lists
 * what it credited.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { simpleTaskCard } from '../src/ui/presenters/gatheringTaskCheckCard.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';
import { presentHistory } from '../src/ui/svelte/apps/journal/historyPresentation.js';
import { playerPreviewTask } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskPlayerPreviewModel.js';

import { BLIND_PLAYER } from './helpers/gathering-blind-runs.js';
import {
  attempt,
  currencyWorld,
  GOLD as STORED_GOLD,
  LADDER,
  ORE,
  restoreCurrencyWorld,
} from './helpers/gatheringCurrencyWorld.js';

const GOLD = { id: 'r-gold', kind: 'currency', unit: 'gp', quantity: 25 };
const HERB = { id: 'r-herb', componentId: 'herb', quantity: 1 };
const COINS = 'fa-solid fa-coins';

/** A builder whose world names `gp` Gold, for the system `sys`. */
function builder() {
  return new RunJournalBuilder({
    recipeManager: {
      _resolveNormalizedCurrencyUnits: ({ craftingSystemId }) =>
        craftingSystemId === 'sys' ? LADDER : [],
    },
    getComponent: (systemId, id) => (id === 'herb' ? { name: 'Herb', img: 'herb.webp' } : null),
    getResultItem: () => null,
    localize: (key) => key,
  });
}

/** A Journal over `economy`'s runs. */
const historyJournal = (economy) =>
  new RunJournalBuilder({
    gatheringRunSource: economy.world.runManager,
    getSystem: () => economy.system,
    getGatheringTask: () => economy.task,
    getResultItem: () => null,
    getComponent: () => null,
    localize: (key) => key,
    nowWorldTime: () => 100,
  });

const shown = (entry) => [entry.id, entry.name, entry.icon ?? null];

describe('a gathering currency result in the Journal’s yield preview', () => {
  it('is named by its unit, with the coin glyph, beside a component in a straight set', () => {
    const task = { resultGroups: [{ id: 'win', results: [HERB, GOLD] }] };
    const entries = builder()._straightYieldEntries(task, 'sys', 100);
    assert.deepEqual(entries.map(shown), [
      ['r-herb', 'Herb', null],
      ['r-gold', 'Gold', COINS],
    ]);
    assert.equal(entries[1].qty, 25, 'its amount is the row’s');
  });

  it('is named by its own label first, in a Routed outcome’s yields', () => {
    const task = {
      resultGroups: [
        { id: 'a', checkOutcomeIds: ['iron'], results: [{ ...GOLD, label: 'Bounty' }] },
      ],
    };
    const system = {
      gatheringCraftingCheck: {
        routed: {
          type: 'relative',
          relativeOutcomes: [{ id: 'iron', name: 'Iron', success: true }],
        },
      },
    };
    const [tier] = builder()._routedYieldTiers(task, system, 'sys');
    assert.deepEqual(tier.yields.map(shown), [['r-gold', 'Bounty', COINS]]);
    assert.equal(tier.yields[0].quantity, '25 gp', 'a credit reads amount first, as crafting’s');
  });
});

describe('a gathering run that credited currency, in the Journal’s history', () => {
  afterEach(restoreCurrencyWorld);

  it('lists the credit as a reward and closes as a run that brought something back', async () => {
    const economy = currencyWorld({ results: [STORED_GOLD] });
    await attempt(economy);
    const journal = historyJournal(economy);
    const viewer = { id: 'gm', isGM: true };
    const [run] = journal.buildListing({ actor: economy.world.actor, viewer }).history;
    assert.deepEqual(
      run.currencyCredits.map(({ unit, amount }) => [unit, amount]),
      [['gp', 25]]
    );
    const account = presentHistory(run, (key) => key);
    assert.deepEqual(
      account.rewards.map(({ kind, value }) => [kind, value]),
      [['currency', ['25 gp']]]
    );
    assert.equal(account.closed, 'FABRICATE.App.Journal.History.ClosedSuccessRewards');
  });
});

describe('an opaque blind gathering run, in the Journal’s history', () => {
  afterEach(restoreCurrencyWorld);

  /** The account a viewer's history gives the one blind run that paid `results`. */
  async function blindAccount(results, viewer) {
    const economy = currencyWorld({ results, selectionMode: 'blind' });
    await attempt(economy);
    const [run] = historyJournal(economy).buildListing({
      actor: economy.world.actor,
      viewer,
    }).history;
    const { closed, rewards } = presentHistory(run, (key) => key);
    return { closed, rewards, credits: run.currencyCredits ?? null };
  }

  it('reads alike whether its haul paid currency or nothing, and never claims nothing came', async () => {
    for (const viewer of [BLIND_PLAYER, { id: 'gm', isGM: true }]) {
      const paid = await blindAccount([ORE, STORED_GOLD], viewer);
      const unpaid = await blindAccount([ORE], viewer);
      assert.deepEqual(paid, unpaid);
      assert.equal(paid.closed, 'FABRICATE.App.Journal.History.ClosedMissing');
    }
  });
});

describe('a gathering currency result on the player’s task card', () => {
  afterEach(restoreCurrencyWorld);

  const task = {
    resolutionMode: 'simple',
    checkEnabled: false,
    resultGroups: [{ id: 'win', results: [HERB, GOLD] }],
  };
  const components = () => new Map([['herb', { name: 'Herb', img: 'herb.webp' }]]);
  const card = (currencyUnits) =>
    simpleTaskCard({ task, system: {}, localize: (key) => key, components, currencyUnits }).outcomes
      .success;
  const read = (entry) => [...shown(entry), entry.quantity];

  it('is named by the world’s unit, amount first, with the coin glyph', () => {
    assert.deepEqual(card(() => LADDER).map(read), [
      ['r-herb', 'Herb', null, '×1'],
      ['r-gold', 'Gold', COINS, '25 gp'],
    ]);
  });

  it('falls back to the unit’s abbreviation, then to its id, where the world names it no further', () => {
    const unnamed = [{ id: 'gp', abbreviation: 'GP' }];
    assert.deepEqual(read(card(() => unnamed)[1]), ['r-gold', 'GP', COINS, '25 GP']);
    assert.deepEqual(read(card(() => [])[1]), ['r-gold', 'gp', COINS, '25 gp']);
  });

  it('is named Gold on the editor’s player preview, from the studio’s currency units', () => {
    const row = playerPreviewTask({
      task,
      mode: 'simple',
      system: {},
      components: [{ id: 'herb', name: 'Herb' }],
      currencyUnits: LADDER,
    });
    const coin = row.outcomes.success.find((entry) => entry.id === GOLD.id);
    assert.deepEqual([coin.name, coin.quantity], ['Gold', '25 gp']);
  });

  it('is named Gold on the listing the engine builds, from the world’s currency settings', async () => {
    const economy = currencyWorld();
    const listing = await economy.world.engine.listForActor({
      viewer: BLIND_PLAYER,
      actor: economy.world.actor,
    });
    const [row] = listing.environments.flatMap((environment) => environment.tasks ?? []);
    const coin = row.outcomes.success.find((entry) => entry.id === STORED_GOLD.id);
    assert.deepEqual([coin.name, coin.quantity], ['Gold', '25 gp']);
  });
});
