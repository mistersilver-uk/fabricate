/**
 * The parity capture's progressive results row (GA35), driven against a scripted page: its own
 * Progressive system seeded through the shared gathering writes, its ordered steps read and
 * reordered, the row failing loudly when an assertion is false, and the system deleted after.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const fill = (template, data) =>
  template.replaceAll(/\{(\w+)\}/g, (whole, key) => (key in data ? String(data[key]) : whole));

/**
 * A page whose evaluated bodies, and waited-on states, answer from `answers` by name; every press,
 * wait and evaluation lands on `events`. A waited-on state is met when its answer is truthy.
 */
function scriptedPage(answers = {}) {
  const events = [];
  const value = (name, arg) => {
    const answer = { overviewModePickers: [], ...answers }[name];
    return typeof answer === 'function' ? answer(arg, events) : answer;
  };
  const locator = (selector) => {
    const handle = {
      first: () => handle,
      locator: (inner) => locator(`${selector} ${inner}`),
      count: async () => 1,
      isDisabled: async () => false,
      isVisible: async () => true,
      click: async () => {
        events.push({ kind: 'click', selector });
      },
      fill: async () => {},
      waitFor: async () => {
        events.push({ kind: 'wait', selector });
      },
    };
    return handle;
  };
  const page = {
    locator,
    async evaluate(fn, arg) {
      events.push({ kind: 'evaluate', name: fn.name, arg });
      return value(fn.name, arg);
    },
    async waitForFunction(fn, arg) {
      events.push({ kind: 'waitForFunction', name: fn.name, arg });
      if (!value(fn.name, arg)) throw new Error(`timed out waiting for ${fn.name}`);
    },
    setViewportSize: async () => {},
    waitForTimeout: async () => {},
  };
  return { page, events };
}

const context = (page) => ({
  gm: page,
  ids: { actorId: 'akra' },
  awaitGm: async () => {},
  gathering: Promise.resolve({ systemId: 'wild', legacyId: 'hedge' }),
});

const rowOf = async () => {
  const { GATHERING_ROWS } = await import('../scripts/foundry-smoke/parity/gatheringRows.mjs');
  return (id) => GATHERING_ROWS.find((row) => row.id === id);
};

describe('the progressive results row', () => {
  it('walks last, on the mode-card seed alone, after every reload', async () => {
    const { GATHERING_ROWS } = await import('../scripts/foundry-smoke/parity/gatheringRows.mjs');
    const last = GATHERING_ROWS.at(-1);
    assert.equal(last.id, 'GA35');
    const { seeded } = await import('../scripts/foundry-smoke/parity/gatheringNav.mjs');
    assert.equal(last.setup, seeded, 'no upgrade world is made for it');
  });

  it('edit a Progressive task`s ordered steps, and fail on a lost DC, trigger name or save', async () => {
    const row = (await rowOf())('GA35');
    const { progressiveSeedSpec } =
      await import('../scripts/foundry-smoke/parity/progressiveSeed.mjs');
    const spec = progressiveSeedSpec();
    const ids = { herb: 'c-herb', root: 'c-root', moss: 'c-moss' };
    const step = (item, { dc, complications = [] } = {}) => ({
      component: ids[item],
      dc: String(dc ?? spec.steps.find((entry) => entry.item === item).dc),
      dcText: `DC ${dc ?? spec.steps.find((entry) => entry.item === item).dc}`,
      complications,
    });
    const named = ['Barrow Cave-in Minor When Rolled value is at most 5 fires'];
    const authored = [step('herb'), step('root', { complications: named }), step('moss')];
    const moved = [authored[1], authored[0], authored[2]];
    const saved = ['herb', 'root', 'moss'].map((item) => spec.task.stepId(item));
    const walk = ({
      drawn = authored,
      after = moved,
      stored = [saved[1], saved[0], saved[2]],
    } = {}) => {
      const rows = [drawn, after];
      const { page, events } = scriptedPage({
        createGatheringSystem: { id: 'sys-thorn', name: spec.name, components: ids },
        stepRows: () => rows.shift(),
        triggerLabel: (fragment) => fill(fragment.fallback, { comparison: 'at most', value: '5' }),
        storedStepOrder: stored,
        storesStepOrder: ({ order }) => JSON.stringify(order) === JSON.stringify(stored),
        drawsFirst: ({ component }) => after[0]?.component === component,
      });
      return { run: row.drive(context(page)), events };
    };
    const good = walk();
    const shown = await good.run;
    assert.match(shown.note, /the reorder is saved as the result order/);
    const clicks = good.events.filter((event) => event.kind === 'click').map((e) => e.selector);
    assert.ok(clicks.some((selector) => selector.includes('[data-sortable-move="down"]')));
    assert.ok(
      clicks.some((selector) => selector.includes('.fa-save')),
      'saved through Save task'
    );
    // Seeded through the shared writes: the step items alone, each with its DC and complication.
    const made = good.events.find((event) => event.name === 'createGatheringSystem').arg;
    assert.deepEqual(Object.keys(made.items), ['herb', 'root', 'moss']);
    assert.deepEqual(
      spec.steps.map((entry) => made.patches[entry.item].difficulty),
      spec.steps.map((entry) => entry.dc)
    );
    assert.equal(made.patches.root.complications[0].when.checkTrigger, spec.trigger.id);
    const slice = good.events.find((event) => event.name === 'storeGatheringSlices').arg.slices[
      'sys-thorn'
    ];
    assert.equal(slice.resolutionMode, 'progressive', 'it stores its mode: no upgrade touches it');
    assert.deepEqual(
      slice.tasks[0].resultGroups[0].results.map((result) => result.id),
      saved
    );
    // Deleted after its record, and before a failed drive rethrows.
    const deleted = (events) => events.filter((event) => event.name === 'deleteProgressiveSystem');
    assert.equal(deleted(good.events).length, 0, 'nothing is deleted before the record');
    await shown.after();
    assert.deepEqual(deleted(good.events)[0].arg, { systemId: 'sys-thorn' });
    const lostDc = walk({ drawn: [step('herb', { dc: 0 }), authored[1], authored[2]] });
    await assert.rejects(lostDc.run, { failed: ["each step shows its component's DC"] });
    assert.equal(deleted(lostDc.events).length, 1);
    // The name leads the sentence, or sits mid-sentence in lower case beside the stage it pairs
    // with: either way the step names its trigger.
    const midSentence = [
      'Barrow Cave-in Minor When the award is only partly covered, or the rolled value is at most 5',
    ];
    const worded = walk({
      drawn: [authored[0], step('root', { complications: midSentence }), authored[2]],
    });
    assert.match((await worded.run).note, /the complicated step names its complication's trigger/);
    // Before the trigger fix the sentence names only the shape: the row fails, as it should.
    const unnamed = [
      step('herb'),
      step('root', { complications: ['Barrow Cave-in Minor When a check trigger fires'] }),
      step('moss'),
    ];
    await assert.rejects(walk({ drawn: unnamed }).run, {
      failed: ["the complicated step names its complication's trigger"],
    });
    await assert.rejects(walk({ stored: saved }).run, (error) => {
      assert.ok(error.failed.includes('the reorder is saved as the result order'));
      return true;
    });
  });
});
