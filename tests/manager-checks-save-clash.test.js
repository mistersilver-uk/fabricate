/**
 * An open Checks Studio saves only what the GM changed (#3847). Another client's write to the same
 * check survives a save that edited other settings, a clean draft follows it, and a setting both
 * changed is held back and named rather than written over.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { flushSync } from '../node_modules/svelte/src/index-client.js';
import { COMPONENT_SERVICE_KEYS } from '../src/ui/managerServices.js';

import { openClashCompiler, openClashWorld, trigger } from './helpers/checksClashWorld.js';
import { installKeyedI18n, localized, mentions } from './helpers/localizedCopy.js';

const GATHERING = 'gatheringCraftingCheck';

describe('a Checks save beside a change made elsewhere', () => {
  const compiler = openClashCompiler();
  let create;
  before(async () => {
    create = await compiler.load();
  });
  after(() => compiler.cleanup());

  const simpleOf = (world) => world.model.gatheringCheckProps.gatheringCheck;
  const addTrigger = (world, id) => {
    const bag = simpleOf(world);
    const draft = bag.drafts.simple;
    bag.update.simple({
      ...draft,
      checkBreakage: { triggers: [...draft.checkBreakage.triggers, trigger(id)] },
    });
    flushSync();
  };

  it("keeps the other client's formula and DC when the GM only added a trigger (the issue's case)", async () => {
    // Break: send the whole slot as the draft holds it, and the old formula and DC are written back.
    const world = openClashWorld(create);
    addTrigger(world, 'trigger-a');
    world.outside(GATHERING, 'simple', { rollFormula: '', dc: 15 });

    assert.equal(await world.model.saveChecks(), true);

    const saved = world.stored()[GATHERING].simple;
    assert.deepEqual([saved.rollFormula, saved.dc], ['', 15]);
    assert.deepEqual(
      saved.checkBreakage.triggers.map((entry) => entry.id),
      ['trigger-a']
    );
    assert.equal(world.model.checksDirty, false, 'nothing is left staged');
  });

  it('a clean draft follows a change stored elsewhere when the window refreshes', () => {
    // Break: follow only the slots marked `follows`, and the clean draft keeps the old DC.
    const world = openClashWorld(create);
    world.outside(GATHERING, 'simple', { rollFormula: '', dc: 15 });
    world.refresh();

    assert.deepEqual(
      [simpleOf(world).drafts.simple.rollFormula, simpleOf(world).drafts.simple.dc],
      ['', 15]
    );
    assert.equal(world.model.checksDirty, false);
  });

  for (const [activity, check, draftOf, update] of [
    ['crafting', 'craftingCheck', (m) => m.checkSimpleDraft, 'onUpdateCraftingCheckSimple'],
    ['salvage', 'salvageCraftingCheck', (m) => m.salvageSimpleDraft, 'onUpdateSalvageCheckSimple'],
  ]) {
    it(`a ${activity} check save keeps a DC stored elsewhere beside a new formula`, async () => {
      // Break: send the whole slot as the draft holds it, and the old DC is written back.
      const world = openClashWorld(create);
      world.model[update]({ ...draftOf(world.model), rollFormula: '2d10' });
      flushSync();
      world.outside(check, 'simple', { dc: 15 });

      assert.equal(await world.model.saveChecks(), true);

      const saved = world.stored()[check].simple;
      assert.deepEqual([saved.rollFormula, saved.dc], ['2d10', 15]);
    });
  }

  it('holds back a setting both changed, saves the rest, and keeps the held one unsaved', async () => {
    // Break: write the draft's value for every edited key, and the other client's DC is lost.
    const world = openClashWorld(create);
    const bag = simpleOf(world);
    bag.update.simple({ ...bag.drafts.simple, dc: 14, rollFormula: '2d10' });
    flushSync();
    world.outside(GATHERING, 'simple', { dc: 15 });

    assert.equal(await world.model.saveChecks(), true, 'a held setting is not a failed save');

    const saved = world.stored()[GATHERING].simple;
    assert.deepEqual([saved.rollFormula, saved.dc], ['2d10', 15], 'the rest is saved');
    const clash = world.model.checksClash;
    assert.deepEqual(
      clash.entries.map(({ activity, key, stored, draft }) => [activity, key, stored, draft]),
      [['gathering', 'dc', 15, 14]]
    );
    // Break: clear the held keys once the rest lands, and the partial save reads as a full one.
    assert.equal(clash.partial, true, 'the Notice says the other changes were saved');
    assert.equal(world.model.checksDirty, true, 'the held setting stays unsaved');
    assert.equal(simpleOf(world).drafts.simple.dc, 14, 'the draft keeps the GM value');
  });

  it('an edited draft compares as soon as a change arrives, before any save', () => {
    // Break: have an edited slot ignore a refresh, and the clash waits for the save.
    const world = openClashWorld(create);
    const bag = simpleOf(world);
    bag.update.simple({ ...bag.drafts.simple, dc: 14 });
    flushSync();
    world.outside(GATHERING, 'simple', { dc: 15, rollFormula: '3d6' });
    world.refresh();

    assert.deepEqual(
      world.model.checksClash.entries.map((entry) => entry.key),
      ['dc']
    );
    assert.equal(world.model.checksClash.partial, false);
    assert.equal(simpleOf(world).drafts.simple.rollFormula, '3d6', 'an unedited setting follows');
    assert.deepEqual(world.writes, [], 'nothing is written');
  });

  it('Use theirs takes the stored value and writes nothing; the editor is clean again', () => {
    const world = openClashWorld(create);
    const bag = simpleOf(world);
    bag.update.simple({ ...bag.drafts.simple, dc: 14 });
    flushSync();
    world.outside(GATHERING, 'simple', { dc: 15 });
    world.refresh();

    world.model.checksClash.useTheirs();
    flushSync();

    assert.equal(simpleOf(world).drafts.simple.dc, 15);
    assert.equal(world.model.checksClash, null);
    assert.equal(world.model.checksDirty, false);
    assert.deepEqual(world.writes, []);
  });

  it('Keep mine writes nothing until the next save, which then writes the GM value', async () => {
    // Break: leave the baseline where it was, and the next save holds the DC back again.
    const world = openClashWorld(create);
    const bag = simpleOf(world);
    bag.update.simple({ ...bag.drafts.simple, dc: 14 });
    flushSync();
    world.outside(GATHERING, 'simple', { dc: 15 });
    world.refresh();

    world.model.checksClash.keepMine();
    flushSync();
    assert.equal(world.model.checksClash, null);
    assert.equal(world.model.checksDirty, true, 'still to save');
    assert.deepEqual(world.writes, []);

    await world.model.saveChecks();
    assert.equal(world.stored()[GATHERING].simple.dc, 14);
    assert.equal(world.model.checksDirty, false);
  });

  it('a list the draft emptied stays empty after the save', async () => {
    // Break: write only the keys the draft holds over what is stored, and the triggers survive.
    const system = {
      id: 'fen',
      resolutionMode: 'simple',
      features: { gathering: true },
      gatheringCraftingCheck: {
        enabled: true,
        d100: { failureRule: 'none', checkBreakage: { triggers: [trigger('old')] } },
      },
    };
    const world = openClashWorld(create, { system, gatheringMode: 'd100' });
    const bag = simpleOf(world);
    bag.update.d100({ failureRule: 'none', failureBelow: bag.drafts.d100.failureBelow });
    flushSync();

    await world.model.saveChecks();

    assert.equal(Object.hasOwn(world.stored()[GATHERING].d100, 'checkBreakage'), false);
  });

  it('baselines to what storage holds after a save, not to what was sent', async () => {
    // Break: baseline to the sent draft, and the normalized value reads as an edit.
    const clamp = (value) => ({ ...value, dc: Math.min(value.dc, 30) });
    const world = openClashWorld(create, { onWrite: clamp });
    const bag = simpleOf(world);
    bag.update.simple({ ...bag.drafts.simple, dc: 99 });
    flushSync();

    await world.model.saveChecks();

    assert.equal(world.stored()[GATHERING].simple.dc, 30);
    assert.equal(simpleOf(world).drafts.simple.dc, 30);
    assert.equal(world.model.checksDirty, false);
  });

  it('a merged value storage refuses writes nothing and keeps the draft', async () => {
    const refuse = () => {
      throw new Error('probe: the merged check is not valid');
    };
    const world = openClashWorld(create, { onWrite: refuse });
    const bag = simpleOf(world);
    bag.update.simple({ ...bag.drafts.simple, dc: 14 });
    flushSync();
    const errors = console.error;
    console.error = () => {};
    try {
      assert.equal(await world.model.saveChecks(), false);
    } finally {
      console.error = errors;
    }
    assert.equal(world.stored()[GATHERING].simple.dc, 12);
    assert.equal(simpleOf(world).drafts.simple.dc, 14);
    assert.equal(world.model.checksDirty, true);
  });

  /** Keyed copy for the run: each key draws as its token, and a key missing from en.json throws. */
  const keyed = (run) => async () => {
    const restore = installKeyedI18n({ fillSlots: true });
    try {
      await run();
    } finally {
      restore();
    }
  };
  const CLASH = 'FABRICATE.Admin.Manager.Checks.Clash';
  const LEAVE = 'FABRICATE.Admin.Manager.NavigationDirty';

  it(
    'the leave prompt names a held setting, reads Save the rest, and waits on Keep editing',
    keyed(async () => {
      // Break: leave the store's own prompt in place, and Enter saves the rest and drops the edit.
      const world = openClashWorld(create);
      const bag = simpleOf(world);
      bag.update.simple({ ...bag.drafts.simple, dc: 14 });
      flushSync();
      world.outside(GATHERING, 'simple', { dc: 15 });
      world.refresh();

      assert.equal(await world.model.confirmLeave(), 'cancel', 'Enter keeps editing');

      const [asked] = world.dialogs;
      assert.equal(asked.defaultAction, 'cancel');
      assert.deepEqual(
        asked.choices.map((choice) => [choice.action, choice.label]),
        [
          ['save', localized(`${CLASH}.SaveTheRest`)],
          ['discard', localized(`${LEAVE}.Discard`)],
          ['cancel', localized(`${LEAVE}.Cancel`)],
        ]
      );
      assert.ok(mentions(asked.content, `${CLASH}.LeaveContent`), asked.content);
      assert.ok(mentions(asked.content, `${CLASH}.Fields.Dc`), 'it names the held setting');
    })
  );

  it(
    'with nothing held back the leave prompt is the store prompt',
    keyed(async () => {
      const world = openClashWorld(create);
      const bag = simpleOf(world);
      bag.update.simple({ ...bag.drafts.simple, dc: 14 });
      flushSync();

      assert.equal(await world.model.confirmLeave(), 'save');
      assert.deepEqual(world.dialogs, [
        { store: [localized('FABRICATE.Admin.Manager.Checks.Tabs.Gathering')] },
      ]);
    })
  );

  it('the window hands the page the stored-system read and the three-way prompt', () => {
    // Break: drop either key, and the save reads the shown copy and the prompt never names a clash.
    for (const key of ['getCraftingSystemManager', 'choiceDialog']) {
      assert.ok(COMPONENT_SERVICE_KEYS.includes(key), key);
    }
  });

  it('Discard drops the held edit and leaves the stored value', () => {
    const world = openClashWorld(create);
    const bag = simpleOf(world);
    bag.update.simple({ ...bag.drafts.simple, dc: 14 });
    flushSync();
    world.outside(GATHERING, 'simple', { dc: 15 });
    world.refresh();

    world.model.discardChecksDrafts();
    flushSync();

    assert.equal(world.model.checksClash, null);
    assert.equal(world.model.checksDirty, false);
    assert.equal(simpleOf(world).drafts.simple.dc, 15);
  });
});
