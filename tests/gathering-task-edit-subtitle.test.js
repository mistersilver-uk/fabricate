/**
 * The gathering task editor's header subline: the duration as the engine reads it, the stamina
 * cost only while stamina is on, and the mode's count, a Simple task's awarded Failure set in it.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { readTaskDuration } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskDurationModel.js';
import { gatheringTaskEditSubtitle } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskEditSubtitle.js';

import { installKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';

const ROW = 'FABRICATE.Admin.Manager.Environment.Tasks.Row';
const TASK = {
  id: 't1',
  staminaCost: 4,
  timeRequirement: { hours: 2 },
  dropRows: [{ id: 'a' }, { id: 'b' }],
  resultGroups: [{ id: 'g1', name: 'Success', results: [] }],
};

let restore;
before(() => {
  restore = installKeyedI18n({ fillSlots: true });
});
after(() => restore?.());

describe('the gathering task editor subline', () => {
  it('reads duration, stamina and the mode count while stamina is on', () => {
    assert.equal(
      gatheringTaskEditSubtitle(TASK, { mode: 'd100', staminaOn: true }),
      [
        readTaskDuration(TASK.timeRequirement).label,
        rendered(`${ROW}.Stamina`, { count: 4 }),
        rendered(`${ROW}.DropRuleMany`, { count: 2 }),
      ].join(' · ')
    );
  });

  it('leaves the stamina out while stamina is off, and counts the mode’s own list', () => {
    const immediate = { ...TASK, timeRequirement: null };
    assert.equal(
      gatheringTaskEditSubtitle(immediate, { mode: 'simple', staminaOn: false }),
      [
        localized('FABRICATE.Admin.Manager.Environment.Tasks.DurationImmediate'),
        rendered(`${ROW}.ResultSetOne`, { count: 1 }),
      ].join(' · ')
    );
  });

  it('counts a Simple task’s Failure set only while its system awards it', () => {
    const count = (failureResultPolicy, results = [{ id: 'x' }]) =>
      gatheringTaskEditSubtitle(
        { ...TASK, resultGroups: [...TASK.resultGroups, { id: 'f', role: 'failure', results }] },
        {
          mode: 'simple',
          staminaOn: false,
          system: { gatheringCraftingCheck: { enabled: true, failureResultPolicy } },
        }
      ).split(' · ', 2)[1];
    const one = rendered(`${ROW}.ResultSetOne`, { count: 1 });
    assert.equal(count('perRecord'), rendered(`${ROW}.ResultSetMany`, { count: 2 }));
    assert.equal(count('never'), one);
    assert.equal(count('perRecord', []), one, 'a Failure set with no results');
  });

  it('counts drop rules where the system has no mode yet, or one it does not know', () => {
    const one = { ...TASK, timeRequirement: null, dropRows: [{ id: 'a' }] };
    for (const mode of [null, 'bogus']) {
      assert.equal(
        gatheringTaskEditSubtitle(one, { mode, staminaOn: false }),
        [
          localized('FABRICATE.Admin.Manager.Environment.Tasks.DurationImmediate'),
          rendered(`${ROW}.DropRuleOne`, { count: 1 }),
        ].join(' · '),
        `mode ${mode}`
      );
    }
  });

  it('reads a duration players cannot start as invalid, not immediate', () => {
    const broken = { ...TASK, timeRequirement: { hours: 'x' } };
    const subtitle = gatheringTaskEditSubtitle(broken, { mode: 'd100', staminaOn: false });
    assert.equal(
      subtitle.split(' · ', 1)[0],
      localized('FABRICATE.Admin.Manager.Environment.Tasks.DurationInvalid')
    );
  });

  it('says nothing with no task open', () => {
    assert.equal(gatheringTaskEditSubtitle(null, { mode: 'd100', staminaOn: true }), null);
  });
});
