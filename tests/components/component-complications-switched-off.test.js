/**
 * Component Studio's complications section for a system whose gathering resolves progressively
 * with the Rules tab's Component complications switch off (`activityProgressive.gathering` is
 * `'off'`): the section is still drawn, and the gathering pill and Applies-to chip say "off",
 * never active and never "not progressive".
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';

import {
  COMPLICATIONS_SECTION_COMPILED_MODULES,
  COMPLICATIONS_SECTION_PATH,
  COMPLICATIONS_SECTION_RAW_MODULES,
} from '../helpers/complicationsSectionModules.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const CX = 'FABRICATE.Admin.Manager.Component.Complications';
const gathering = () => localized(`${CX}.Activity.gathering`);

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-complications-switched-off-',
  rawModules: [...COMPLICATIONS_SECTION_RAW_MODULES],
  compiledModules: [...COMPLICATIONS_SECTION_COMPILED_MODULES],
  componentPath: COMPLICATIONS_SECTION_PATH,
});

const flushRender = () => new Promise((done) => setTimeout(done, 0));

const COMPLICATION = Object.freeze({
  id: 'cx-1',
  name: 'Cave-in',
  description: '',
  severity: 'major',
  visibility: 'gmOnly',
  activities: { crafting: false, salvage: false, gathering: true },
  match: 'any',
  when: { stageAwarded: true, stagePartial: false, stageMissed: false, checkTrigger: null },
  rollCondition: { enabled: false, expr: '1d20', cmp: 'eq', value: '1' },
  effectRoll: { enabled: false, expr: '1d6', label: '' },
});

/** The section for a system resolving gathering as `state`, the row's detail opened. */
async function sectionFor(state) {
  const target = await harness.mount({
    activityProgressive: { crafting: false, salvage: false, gathering: state },
    complications: [structuredClone(COMPLICATION)],
  });
  target.querySelector('[data-complication-disclosure]')?.click();
  await flushRender();
  return {
    reason: target.querySelector('[data-complications-activity-off="gathering"]'),
    pill: target.querySelector('[data-complications-activity-pill="gathering"]'),
    chip: target.querySelector('[data-complication-activity="gathering"]'),
  };
}

describe('the complications section with gathering’s complications switched off', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  beforeEach(() => harness.remount());

  it('is still drawn, and its gathering pill reads off with why', async () => {
    const { pill, reason } = await sectionFor('off');
    assert.ok(pill, 'the section is drawn');
    assert.equal(pill.textContent.trim(), rendered(`${CX}.ActivityOff`, { activity: gathering() }));
    assert.ok(pill.classList.contains('is-muted'), 'muted, as an activity that never fires');
    const title = rendered(`${CX}.ActivitySwitchedOff`, { activity: gathering() });
    assert.equal(pill.getAttribute('title'), title);
    assert.equal(reason?.textContent.trim(), title, 'and the section says why without a hover');
  });

  it('dims the chosen gathering chip and notes it is off', async () => {
    const { chip } = await sectionFor('off');
    assert.ok(chip.classList.contains('is-accent'), 'the GM chose it');
    assert.ok(chip.classList.contains('is-not-progressive'), 'and it will not fire');
    const note = chip.querySelector('.fab-complication-activity-note');
    assert.equal(note?.textContent, localized(`${CX}.SwitchedOff`));
  });

  it('counts the gathering complication while the switch is on', async () => {
    const { pill, chip, reason } = await sectionFor(true);
    assert.ok(!reason, 'with nothing to explain');
    const count = rendered(`${CX}.ActivityCount`, { activity: gathering(), count: 1 });
    assert.equal(pill.textContent.trim(), count);
    assert.ok(!chip.querySelector('.fab-complication-activity-note'), 'with no note');
  });
});
