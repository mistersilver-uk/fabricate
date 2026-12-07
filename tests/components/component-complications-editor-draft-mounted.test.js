/** The rules editor hosts the complications section, a controlled component, and saves its draft. */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import { componentEditViewHarness } from '../helpers/componentEditViewModules.js';

const editorHarness = componentEditViewHarness('fabricate-complications-editor-');

const flushRender = () => new Promise((done) => setTimeout(done, 0));

/** One normalized complication, as `authoredComplications` would emit it. */
const AUTHORED = Object.freeze({
  id: 'cx-1',
  name: 'Slag inclusion',
  severity: 'major',
  visibility: 'gmOnly',
  activities: { crafting: true, salvage: false, gathering: false },
  match: 'any',
  when: { stageAwarded: false, stagePartial: false, stageMissed: true, checkTrigger: null },
  rollCondition: { enabled: false, expr: '1d20', cmp: 'eq', value: '1' },
  effectRoll: { enabled: false, expr: '1d6', label: '' },
});

/** Mount the editor with a recorder on the two callbacks the manager root wires. */
async function mountEditor(props = {}) {
  const dirtyEvents = [];
  const drafts = [];
  const target = await editorHarness.mount({
    component: { id: 'steel', name: 'Steel ingot', ...props.component },
    salvageResolutionMode: 'progressive',
    random: () => 'minted-id',
    onDirtyChange: (dirty) => {
      dirtyEvents.push(dirty);
    },
    onDraftChange: (draft) => {
      drafts.push(draft);
    },
    ...props,
  });
  return { target, dirtyEvents, drafts };
}

describe('ComponentEditView — the complications draft survives Save', () => {
  before(async () => {
    await editorHarness.setup();
  });

  after(() => editorHarness.teardown());

  beforeEach(() => editorHarness.remount());

  it('lights the section up from the salvage axis this view already knows', async () => {
    const { target } = await mountEditor();
    assert.ok(
      Boolean(target.querySelector('[data-component-edit-section="complications"]')),
      'a progressive-salvage system needs no extra host wiring to reach the section'
    );
    editorHarness.remount();

    const simple = await editorHarness.mount({
      component: { id: 'steel' },
      salvageResolutionMode: 'simple',
    });
    assert.ok(
      !simple.querySelector('[data-component-edit-section="complications"]'),
      'and a system with no progressive activity at all renders no section'
    );
  });

  it('marks the editor DIRTY when a complication is added, and carries it in updates', async () => {
    const { target, dirtyEvents, drafts } = await mountEditor();
    assert.ok(!dirtyEvents.includes(true), 'not dirty before any edit');

    target.querySelector('[data-complications-add]').click();
    await flushRender();

    assert.equal(dirtyEvents.at(-1), true, 'which is what enables Save');
    const updates = drafts.at(-1).updates;
    assert.equal(updates.complications.length, 1, 'the draft rides the editor’s updates');
    assert.equal(updates.complications[0].id, 'minted-id');
    assert.equal(
      drafts.at(-1).complicationCount,
      1,
      'and the draft summary counts them, as it does groups and essences'
    );
  });

  it('keeps complications OUT of updates.salvage — they are a top-level sibling', async () => {
    const { target, drafts } = await mountEditor({
      showSalvage: true,
      component: { id: 'steel', salvage: { enabled: true, resultGroups: [] } },
    });
    target.querySelector('[data-complications-add]').click();
    await flushRender();

    const updates = drafts.at(-1).updates;
    assert.ok(Array.isArray(updates.complications), 'top level');
    assert.ok(
      !Object.hasOwn(updates.salvage, 'complications'),
      'a cross-activity concern inside the salvage sub-record would be spec-invalid the ' +
        'moment the system turns salvage off'
    );
  });

  it('emits an EMPTY array when the last complication is deleted, which is how the key is removed', async () => {
    const { target, drafts } = await mountEditor({
      component: {
        id: 'steel',
        complications: [AUTHORED],
      },
    });
    target.querySelector('[data-complication-remove]').click();
    await flushRender();

    assert.deepEqual(
      drafts.at(-1).updates.complications,
      [],
      'an authored [] normalizes to ABSENT, so omitting the field would make the deletion ' +
        'unsaveable'
    );
  });

  it('returns to CLEAN when an edit is undone, so the exit guard does not nag over a no-op', async () => {
    const { target, dirtyEvents } = await mountEditor();
    target.querySelector('[data-complications-add]').click();
    await flushRender();
    assert.equal(dirtyEvents.at(-1), true);

    target.querySelector('[data-complication-remove]').click();
    await flushRender();
    assert.equal(
      dirtyEvents.at(-1),
      false,
      'the baseline is the cloned persisted list, so add-then-remove re-equals it'
    );
  });
});
