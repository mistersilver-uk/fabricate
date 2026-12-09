/**
 * A step's "Circumstances in this step" in the iterative recipe editor, mounted
 * over the manager tree: the first untick narrows the step to every other circumstance, step 1
 * keeps its start circumstance, a later step that allows none is marked, each box is named by a
 * tinted chip, and a step with no list renders as before while circumstances are off.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';
import { openSelectPanel } from '../helpers/select-control.js';
import { LAB_CIRCUMSTANCE_STATES } from '../view-lab/world/labIterativeCircumstances.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const STEP_CONFIG = 'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepConfig.svelte';
const ON = LAB_CIRCUMSTANCE_STATES.circumstancesOn({ actions: [] });
const OFF = LAB_CIRCUMSTANCE_STATES.circumstancesOff({ actions: [] });
const STEP = 'FABRICATE.Admin.Manager.Recipe.Iterative';
const say = (key) => game.i18n.localize(key);
const iterativeOver = (library) => ({ counters: [], actions: [], library });

let StepConfig;
let mounted;
let target;

async function settle() {
  for (let index = 0; index < 4; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

/** The step card over `raw` and `library`, writing each emitted config back as its caller does. */
async function mountStep(raw, { library = ON, ...extra } = {}) {
  const live = new SvelteMap([['config', raw]]);
  const writes = [];
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(StepConfig, {
    target,
    props: {
      get config() {
        return live.get('config');
      },
      instances: [],
      iterative: iterativeOver(library),
      text: say,
      ...extra,
      onChange: (next) => {
        writes.push(structuredClone(next));
        live.set('config', next);
      },
    },
  });
  await settle();
  return writes;
}

function dispose() {
  if (mounted) unmount(mounted);
  mounted = null;
  target?.remove();
}

/** The markup with each mount's generated ids blanked, since the id counter runs across mounts. */
const markup = () => target.innerHTML.replaceAll(/-c\d+\b/g, '-c');
const $ = (selector) => target.querySelector(selector);
const list = () => $('[data-iterative-step-circumstances]');
const box = (id) => $(`input[data-iterative-step-circumstance="${id}"]`);
const noneFault = () =>
  $('[data-iterative-step-circumstances] [data-issue-code="iterativeStepNoCircumstance"]');

async function untick(id) {
  const input = box(id);
  assert.ok(Boolean(input), `the ${id} box did not render`);
  input.click();
  await settle();
}

let restoreI18n;
before(async () => {
  StepConfig = await managerComponent(STEP_CONFIG);
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
afterEach(dispose);
after(() => {
  restoreI18n();
  disposeManagerSuite();
});

describe('a step’s Circumstances in this step', () => {
  it('sits after the step’s actions, headed per step and addressed for Validation', async () => {
    await mountStep({}, { multi: true, stepNumber: 2 });
    const parts = [...target.querySelectorAll('[data-iterative-step-part]')].map(
      (part) => part.dataset.iterativeStepPart
    );
    assert.equal(parts[parts.indexOf('actions') + 1], 'circumstances');
    assert.equal(list().dataset.iterativeStepCircumstances, 'steps');
    assert.equal(list().dataset.validationTarget, 'iterative-step-1-circumstances');
    assert.ok(mentions(list().textContent, `${STEP}.CircumstancesHeading`));
    assert.ok(!mentions(list().textContent, `${STEP}.CircumstancesHeadingSingle`));
  });

  it('reads "Circumstances" on a single step', async () => {
    await mountStep({});
    assert.equal(list().dataset.iterativeStepCircumstances, 'single');
    assert.ok(!mentions(list().textContent, `${STEP}.CircumstancesHeading`));
    assert.ok(mentions(list().textContent, `${STEP}.CircumstancesHeadingSingle`));
  });

  it('writes every other circumstance on the first untick, with mode only', async () => {
    const writes = await mountStep({}, { multi: true, stepNumber: 2 });
    await untick('poor');
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0].circumstances, {
      mode: 'only',
      circumstanceIds: ['normal', 'good'],
    });
    assert.equal(box('poor').checked, false);
    assert.equal(box('good').checked, true);
  });

  it('keeps step 1’s start box checked and disabled, naming the first session', async () => {
    await mountStep({ circumstances: { mode: 'only', circumstanceIds: ['good'] } });
    assert.equal(box('normal').disabled, true);
    assert.equal(box('normal').checked, true);
    assert.equal(box('good').disabled, false);
    assert.ok(mentions(box('normal').closest('label').textContent, `${STEP}.CircumstanceStart`));
  });

  it('leaves step 2’s start box enabled', async () => {
    await mountStep({}, { multi: true, stepNumber: 2 });
    assert.equal(box('normal').disabled, false);
    assert.ok(!mentions(list().textContent, `${STEP}.CircumstanceStart`));
  });

  it('marks a later step whose last box is unticked', async () => {
    const writes = await mountStep(
      { circumstances: { mode: 'only', circumstanceIds: ['good'] } },
      { multi: true, stepNumber: 2 }
    );
    assert.ok(!noneFault(), 'no mark while a circumstance is allowed');
    await untick('good');
    assert.deepEqual(writes.at(-1).circumstances, { mode: 'only', circumstanceIds: [] });
    assert.ok(Boolean(noneFault()), 'iterativeStepNoCircumstance is drawn');
  });

  it('names each box with a colour dot and its plain label, not a chip', async () => {
    await mountStep({});
    const label = box('good').closest('label');
    assert.ok(!label.querySelector('.manager-chip'), 'no chip');
    const dot = label.querySelector('.manager-iterative-step-circumstance-dot');
    assert.match(dot.getAttribute('style') ?? '', /--fab-tag-sage/);
    const good = ON.circumstances.list.find((entry) => entry.id === 'good');
    assert.equal(label.textContent.trim(), good.label);
  });

  it('renders a step with no list byte-identical while circumstances are off', async () => {
    await mountStep({}, { library: { actions: [] } });
    const before = markup();
    dispose();
    await mountStep({}, { library: OFF });
    assert.ok(!list(), 'no list while off');
    assert.ok(markup() === before, 'the step card changed while off');
  });

  it('keeps an authored list editable while off, so a missing circumstance can be unticked', async () => {
    const writes = await mountStep(
      { circumstances: { mode: 'only', circumstanceIds: ['good', 'gone'] } },
      { library: OFF, multi: true, stepNumber: 2 }
    );
    assert.ok(Boolean(list()), 'the list is drawn while off');
    const mark = $('[data-issue-code="iterativeUnknownCircumstance"]');
    assert.equal(mark.textContent.trim(), rendered(`${STEP}.FaultStepUnknownCircumstance`));
    assert.equal(list().getAttribute('aria-describedby'), mark.id, 'the group is described');
    await untick('gone');
    assert.ok(!list().hasAttribute('aria-describedby'), 'no description once fixed');
    assert.deepEqual(writes.at(-1).circumstances, { mode: 'only', circumstanceIds: ['good'] });
    assert.ok(!box('gone'), 'the missing row is gone');
  });

  it('describes the group by the no-circumstance mark while it shows', async () => {
    await mountStep(
      { circumstances: { mode: 'only', circumstanceIds: [] } },
      { multi: true, stepNumber: 2 }
    );
    const mark = noneFault();
    assert.ok(Boolean(mark.id), 'the mark has an id');
    assert.equal(list().getAttribute('aria-describedby'), mark.id);
  });

  it('explains the locked start box to assistive technology', async () => {
    await mountStep({});
    const note = $(`#${box('normal').getAttribute('aria-describedby')}`);
    assert.equal(note.textContent.trim(), rendered(`${STEP}.CircumstanceStartNote`));
    assert.ok(note.classList.contains('visually-hidden'));
    assert.ok(!box('good').hasAttribute('aria-describedby'), 'only the start box is described');
  });

  it('marks nothing on a later step authored as all while the list is empty, as readiness does', async () => {
    const empty = LAB_CIRCUMSTANCE_STATES.circumstancesEmpty({ actions: [] });
    await mountStep(
      { circumstances: { mode: 'all', circumstanceIds: [] } },
      { library: empty, multi: true, stepNumber: 2 }
    );
    assert.ok(Boolean(list()), 'an authored list is drawn');
    assert.ok(!noneFault(), 'All allows whatever is added later');
  });

  it('offers no Session number, Previous action or Circumstance source to Ends when, even while on', async () => {
    const heat = { source: 'counter', counterId: 'heat', op: '>=', value: 2 };
    await mountStep({ success: [heat] }, { multi: true, stepNumber: 2 });
    openSelectPanel(target, '[data-iterative-step-end="success"] [data-counter-rule-source]');
    const offered = [
      ...document.querySelectorAll('.fabricate-select-popover [data-popover-option]'),
    ].map((option) => option.getAttribute('data-popover-option'));
    assert.ok(offered.includes('counter:heat') || offered.length > 0, 'the panel opened');
    assert.ok(!offered.includes('previousAction') && !offered.includes('sessionCount'));
    assert.ok(!offered.includes('circumstance'));
  });
});
