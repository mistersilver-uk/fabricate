/**
 * A step's Post-goal Rest in the iterative recipe editor, mounted over the
 * manager tree: the duration steppers write `rest.time` and read "No rest" at zero, Called and
 * What happens are disabled while there is no rest, an unnamed rest warns through a `FaultLine`
 * that describes Called, and the steppers keep "Instant" for every caller that names no `emptyLabel`.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import { stepConfigOf } from '../../src/ui/svelte/apps/manager/recipe/iterative/iterativeStepConfig.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

import {
  disposeManagerSuite,
  managerComponent,
  managerLocalizer,
} from './manager-mounted-shared.js';

const STEP_CONFIG = 'src/ui/svelte/apps/manager/recipe/iterative/IterativeStepConfig.svelte';
const STEPPERS = 'src/ui/svelte/components/DurationField.svelte';
const ZERO = Object.freeze({ years: 0, months: 0, days: 0, hours: 0, minutes: 0 });
const TEMPERING = Object.freeze({
  time: { ...ZERO, days: 1 },
  label: 'Tempering',
  description: 'Quenched, then left to temper.',
});
const REST = 'FABRICATE.Admin.Manager.Recipe.Iterative';
const RECIPE = 'FABRICATE.Admin.Manager.Recipe';
const EMPTY_LABEL = 'Rest-free';
const abbrev = (unitName) => rendered(`${RECIPE}.DurationUnitAbbrev.${unitName}`);
const ITERATIVE = Object.freeze({ counters: [], actions: [], library: { actions: [] } });

let StepConfig;
let Steppers;
let mounted;
let target;

async function settle() {
  for (let index = 0; index < 4; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

function host() {
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  return target;
}

const say = (key) => game.i18n.localize(key);

/** The step card over `raw`, writing each emitted config back as its caller does. */
async function mountStep(raw, extra = {}) {
  const live = new SvelteMap([['config', raw]]);
  const writes = [];
  mounted = mount(StepConfig, {
    target: host(),
    context: managerLocalizer(),
    props: {
      get config() {
        return live.get('config');
      },
      instances: [],
      iterative: ITERATIVE,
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

const $ = (selector) => target.querySelector(selector);
const rest = () => $('[data-iterative-step-rest]');
const called = () => $('[data-iterative-rest-label] input');
const happens = () => $('[data-iterative-rest-description] input');
const pill = () => $('[data-iterative-step-rest] [data-recipe-duration-label]').textContent.trim();
const unit = (name, edge) =>
  $(`[data-iterative-step-rest] [data-recipe-duration-unit="${name}"] [data-stepper-${edge}]`);

async function press(element, what) {
  assert.ok(Boolean(element), `${what} did not render`);
  element.click();
  await settle();
}

async function change(element, value) {
  element.value = value;
  element.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
}

let restoreI18n;
before(async () => {
  StepConfig = await managerComponent(STEP_CONFIG);
  Steppers = await managerComponent(STEPPERS);
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
afterEach(() => {
  if (mounted) unmount(mounted);
  mounted = null;
  target?.remove();
});
after(() => {
  restoreI18n();
  disposeManagerSuite();
});

describe('a step’s rest after its goal is met', () => {
  it('opens the step card, before its actions, under its heading and note', async () => {
    await mountStep({});
    const parts = [...target.querySelectorAll('[data-iterative-step-part]')].map(
      (part) => part.dataset.iterativeStepPart
    );
    assert.deepEqual(parts.slice(0, 2), ['rest', 'actions']);
    assert.equal(rest().getAttribute('role'), 'group');
    assert.equal(rest().getAttribute('aria-label'), rendered(`${REST}.RestHeading`));
    assert.ok(rest().textContent.includes(rendered(`${REST}.RestNote`)), 'the note is drawn');
  });

  it('names its duration field Rest duration, a group of its own inside the rest', async () => {
    await mountStep({});
    const field = rest().querySelector('[data-recipe-duration-steppers]');
    assert.equal(field.getAttribute('role'), 'group');
    assert.equal(field.getAttribute('aria-label'), rendered(`${REST}.RestDuration`));
  });

  it('names a multi-step card’s group by its step, and a single step’s by the heading alone', async () => {
    await mountStep({}, { multi: true, stepNumber: 2 });
    assert.equal(rest().getAttribute('aria-label'), rendered(`${REST}.RestHeadingStep`, { n: 2 }));
  });

  it('reads No rest at zero, and disables Called and What happens', async () => {
    await mountStep({});
    assert.equal(rest().hasAttribute('data-has-rest'), false);
    assert.equal(pill(), rendered(`${REST}.RestNone`));
    assert.equal(called().disabled, true, 'Called is off at zero');
    assert.equal(happens().disabled, true, 'What happens is off at zero');
    for (const field of [
      $('[data-iterative-rest-label]'),
      $('[data-iterative-rest-description]'),
    ]) {
      assert.ok(field.classList.contains('is-disabled'), 'both words fields read as off at zero');
    }
    assert.ok(!$('[data-iterative-rest-unnamed]'), 'no rest is not an unnamed one');
    assert.equal(rest().querySelectorAll('.manager-iterative-fault').length, 0);
  });

  it('writes rest.time from a unit, then the words as authored, and drops it all at zero', async () => {
    const writes = await mountStep({});
    await press(unit('days', 'increment'), 'the Day increment');
    assert.deepEqual(writes.at(-1).rest, {
      time: { ...ZERO, days: 1 },
      label: '',
      description: '',
    });
    assert.equal(pill(), `1 ${abbrev('days')}`);
    assert.equal(called().disabled, false);
    assert.equal(happens().disabled, false);
    assert.equal($('[data-iterative-rest-label]').classList.contains('is-disabled'), false);
    assert.equal($('[data-iterative-rest-description]').classList.contains('is-disabled'), false);

    await change(called(), 'Tempering');
    assert.equal(writes.at(-1).rest.label, 'Tempering', 'the name is kept as authored');
    await change(happens(), 'Quenched, then left to temper.');
    assert.deepEqual(writes.at(-1).rest, TEMPERING);

    await press(unit('hours', 'increment'), 'the Hour increment');
    assert.deepEqual(writes.at(-1).rest, { ...TEMPERING, time: { ...ZERO, days: 1, hours: 1 } });
    await press(unit('hours', 'decrement'), 'the Hour decrement');
    await press(unit('days', 'decrement'), 'the Day decrement');
    assert.equal(Object.hasOwn(writes.at(-1), 'rest'), false, 'a rest of zero is not emitted');
    assert.deepEqual(writes.at(-1), stepConfigOf({}), 'the step is as it was before the rest');
    assert.equal(called().value, '', 'the dropped words are not shown');
    assert.equal(called().disabled, true);
  });

  it('warns an unnamed rest through a FaultLine that describes Called, until it is named', async () => {
    await mountStep({ rest: { time: { hours: 6 }, label: '', description: '' } });
    assert.ok(rest().hasAttribute('data-has-rest'));
    assert.ok(rest().hasAttribute('data-iterative-rest-unnamed'));
    const fault = rest().querySelector('.manager-iterative-fault');
    assert.ok(fault.classList.contains('is-warning'), 'the warning tone');
    assert.equal(fault.textContent.trim(), rendered(`${REST}.RestUnnamed`));
    assert.ok(fault.id, 'the line carries an id');
    assert.equal(called().getAttribute('aria-describedby'), fault.id);

    await change(called(), 'Cooling');
    assert.equal(rest().hasAttribute('data-iterative-rest-unnamed'), false);
    assert.equal(rest().querySelectorAll('.manager-iterative-fault').length, 0);
    assert.equal(called().hasAttribute('aria-describedby'), false);
  });

  it('still warns when the name is only blanks, because the card reads the config as saved', async () => {
    await mountStep({ rest: { time: { hours: 6 }, label: '', description: '' } });
    await change(called(), ' '.repeat(3));
    assert.ok(rest().hasAttribute('data-iterative-rest-unnamed'), 'blanks are not a name');
    assert.equal(rest().querySelectorAll('.manager-iterative-fault').length, 1);
  });

  it('keeps the name when only what happens is edited, and the reverse', async () => {
    const writes = await mountStep({ rest: { ...TEMPERING, description: '' } });
    await change(happens(), 'Left to cool.');
    assert.deepEqual(writes.at(-1).rest, { ...TEMPERING, description: 'Left to cool.' });
    await change(called(), 'Cooling');
    assert.deepEqual(writes.at(-1).rest, {
      ...TEMPERING,
      label: 'Cooling',
      description: 'Left to cool.',
    });
    assert.equal(writes.length, 2, 'one write per committed field');
  });

  it('reads a rest of one unit from a config carrying a non-zero time and no words', async () => {
    await mountStep({ rest: { time: { minutes: 1 }, label: '', description: '' } });
    assert.equal(pill(), `1 ${abbrev('minutes')}`);
    assert.equal(called().disabled, false);
    assert.equal(happens().disabled, false);
    assert.ok(rest().hasAttribute('data-iterative-rest-unnamed'));
  });

  it('turns every rest control off while the card is disabled', async () => {
    const live = new SvelteMap([['config', { rest: TEMPERING }]]);
    mounted = mount(StepConfig, {
      target: host(),
      props: {
        get config() {
          return live.get('config');
        },
        iterative: ITERATIVE,
        text: say,
        disabled: true,
      },
    });
    await settle();
    assert.equal(called().disabled, true);
    assert.equal(happens().disabled, true);
    assert.equal(unit('days', 'increment').disabled, true);
    assert.equal(called().value, 'Tempering');
  });
});

describe('the duration steppers’ empty label', () => {
  /** The steppers as a shipped caller draws them, with the pill shown. */
  async function mountSteppers(props) {
    mounted = mount(Steppers, { target: host(), props, context: managerLocalizer() });
    await settle();
    return $('[data-recipe-duration-label]').textContent.trim();
  }

  it('reads Instant with no duration for a caller that names no emptyLabel', async () => {
    assert.equal(await mountSteppers({ value: null }), rendered(`${RECIPE}.DurationInstant`));
  });

  it('reads Instant for an all-zero duration with no emptyLabel', async () => {
    assert.equal(
      await mountSteppers({ value: { ...ZERO } }),
      rendered(`${RECIPE}.DurationInstant`)
    );
  });

  it('reads the caller’s emptyLabel for an all-zero duration object too', async () => {
    assert.equal(await mountSteppers({ value: { ...ZERO }, emptyLabel: EMPTY_LABEL }), EMPTY_LABEL);
  });

  it('reads the caller’s emptyLabel only while there is no duration', async () => {
    assert.equal(await mountSteppers({ value: null, emptyLabel: EMPTY_LABEL }), EMPTY_LABEL);
    unmount(mounted);
    target.remove();
    const time = { ...ZERO, days: 1, hours: 2 };
    assert.equal(
      await mountSteppers({ value: time, emptyLabel: EMPTY_LABEL }),
      `1 ${abbrev('days')} 2 ${abbrev('hours')}`
    );
  });
});
