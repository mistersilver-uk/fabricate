/**
 * The Results notice's title: the singular key for one blocking result, the counted key beyond,
 * named award steps over a Progressive task.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gatheringTaskValidation } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';

import { createKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';

const TASKS = 'FABRICATE.Admin.Manager.Environment.Tasks';
const i18n = createKeyedI18n({ fillSlots: true });
const text = (key) => i18n.localize(key);
const RESULT_ERRORS = ['Rich tier needs a set', 'A result group needs a result'];

const noticeFor = (errors, mode = 'routed') =>
  gatheringTaskValidation(
    {
      task: { name: 'Ore' },
      mode,
      validation: { valid: false, errors },
      routedOutcomeTiers: [],
    },
    text
  ).blockingNotice;

describe('the gathering task Results notice title', () => {
  it('names one blocking result by the singular key', () => {
    assert.equal(
      noticeFor(RESULT_ERRORS.slice(0, 1)),
      localized(`${TASKS}.Results.ValidationBlocksSaveOne`)
    );
  });

  it('counts several blocking results through the counted key', () => {
    assert.equal(
      noticeFor(RESULT_ERRORS),
      rendered(`${TASKS}.Results.ValidationBlocksSave`, { count: RESULT_ERRORS.length })
    );
  });

  it('names award step issues over a Progressive task, in both forms', () => {
    assert.equal(
      noticeFor(RESULT_ERRORS.slice(0, 1), 'progressive'),
      localized(`${TASKS}.Results.ValidationBlocksSaveStepOne`)
    );
    assert.equal(
      noticeFor(RESULT_ERRORS, 'progressive'),
      rendered(`${TASKS}.Results.ValidationBlocksSaveSteps`, { count: RESULT_ERRORS.length })
    );
  });
});
