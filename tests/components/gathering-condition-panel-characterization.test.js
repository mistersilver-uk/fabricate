/**
 * The Gathering Settings tab's two condition panels, Times of day and Weather conditions, as a GM
 * drives them: the toggle, the current-value select, the add form, the value pills, and the add
 * forms a crafting-system switch clears.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';
import { createClassComponent } from 'svelte/legacy';

import { createKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption } from '../helpers/select-control.js';

import {
  disposeManagerSuite,
  managerComponent,
  useKeyedLocalization,
} from './manager-mounted-shared.js';

const CONDITIONS = 'FABRICATE.Admin.Manager.Environment.Conditions';
const VIEW = 'src/ui/svelte/apps/manager/EnvironmentsBrowserView.svelte';

const conditions = (timeOfDayValues = 3) => ({
  timeOfDay: {
    enabled: true,
    current: 'day',
    values: [
      { id: 'dawn', label: 'Dawn', icon: 'fas fa-cloud-sun' },
      { id: 'day', label: 'Day', icon: 'fas fa-sun' },
      { id: 'night', label: 'Night', icon: 'fas fa-moon' },
    ].slice(0, timeOfDayValues),
  },
  weather: {
    enabled: true,
    current: 'clear',
    values: [
      { id: 'clear', label: 'Clear', icon: 'fas fa-sun' },
      { id: 'rain', label: 'Rain', icon: 'fas fa-cloud-rain' },
    ],
  },
});

let View;
let mounted;
let target;
let calls;

function mountSettings({ selectedSystemId = 'alchemy', timeOfDayValues = 3, enabled = true } = {}) {
  calls = [];
  const systemConditions = conditions(timeOfDayValues);
  for (const setting of Object.values(systemConditions)) setting.enabled = enabled;
  const record =
    (name) =>
    (...args) => {
      calls.push([name, ...args]);
    };
  const props = {
    activeGatheringTab: 'settings',
    selectedSystemId,
    gatheringConfig: {
      systems: {
        alchemy: { conditions: systemConditions },
        tidewrack: { conditions: systemConditions },
      },
    },
    onUpdateGatheringConditions: record('current'),
    onToggleGatheringConditionEnabled: record('toggle'),
    onAddGatheringConditionValue: record('add'),
    onUpdateGatheringConditionValue: record('update'),
    onDeleteGatheringConditionValue: record('delete'),
  };
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = createClassComponent({ component: View, target, props });
  flushSync();
  openConditions(target);
  return mounted;
}

/** Gathering settings opens on Readiness: the condition panels are on its Conditions tab. */
function openConditions(root) {
  root.querySelector('#manager-gathering-settings-tab-conditions')?.click();
  flushSync();
}

const panel = (kind) => target.querySelector(`[data-gathering-condition-panel="${kind}"]`);
const addInput = (kind) =>
  panel(kind).querySelector(':scope .manager-condition-add input[placeholder]');
const addIcon = (kind) =>
  panel(kind)
    .querySelector(':scope .manager-condition-add .essence-icon-picker-preview i')
    .getAttribute('class');

function type(input, value) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

async function pickAnotherAddIcon(kind) {
  const before = addIcon(kind);
  panel(kind).querySelector(':scope .manager-condition-add .essence-icon-picker-trigger').click();
  flushSync();
  await tick();
  const option = [...document.querySelectorAll('.essence-icon-picker-option')].find(
    (row) => row.querySelector('i')?.getAttribute('class') !== before
  );
  assert.ok(Boolean(option), `the ${kind} add icon picker offers another icon`);
  option.click();
  flushSync();
  await tick();
  assert.notEqual(addIcon(kind), before, `the ${kind} add icon changed`);
}

describe('the Gathering Settings condition panels, characterized', () => {
  before(async () => {
    View = await managerComponent(VIEW);
  });

  let restoreCopy;
  beforeEach(() => {
    restoreCopy = useKeyedLocalization(createKeyedI18n({ fillSlots: true }));
  });

  afterEach(async () => {
    restoreCopy?.();
    mounted?.$destroy();
    mounted = null;
    target?.remove();
    target = null;
    await new Promise((settled) => setImmediate(settled));
  });

  after(disposeManagerSuite);

  it('renders the time-of-day panel before the weather panel, each named by its title', () => {
    mountSettings();
    const panels = [...target.querySelectorAll('[data-gathering-condition-panel]')];
    assert.deepEqual(
      panels.map((node) => [node.dataset.gatheringConditionPanel, node.getAttribute('aria-label')]),
      [
        ['timeOfDay', localized(`${CONDITIONS}.TimeOfDayTitle`)],
        ['weather', localized(`${CONDITIONS}.WeatherTitle`)],
      ]
    );
  });

  for (const kind of ['timeOfDay', 'weather']) {
    it(`toggles ${kind} matching for the selected system`, () => {
      mountSettings();
      panel(kind).querySelector(':scope .manager-condition-panel-header button').click();
      flushSync();
      assert.deepEqual(calls, [['toggle', kind, false, 'alchemy']]);
    });

    it(`sets the current ${kind} value through its select`, async () => {
      mountSettings();
      const trigger = `[data-gathering-condition-panel="${kind}"] .manager-condition-current .fabricate-select-trigger`;
      const value = kind === 'timeOfDay' ? 'night' : 'rain';
      chooseSelectOption(target, trigger, value);
      await tick();
      assert.deepEqual(calls, [['current', { [kind]: value, systemId: 'alchemy' }]]);
    });

    it(`adds a ${kind} value with its label and icon, then clears the name`, () => {
      mountSettings();
      type(addInput(kind), '  Ashfall  ');
      panel(kind)
        .querySelector('.manager-condition-add')
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      flushSync();
      assert.equal(calls.length, 1);
      const [name, addedKind, payload, systemId] = calls[0];
      assert.deepEqual([name, addedKind, systemId], ['add', kind, 'alchemy']);
      assert.equal(payload.label, 'Ashfall');
      assert.equal(payload.icon, kind === 'timeOfDay' ? 'fas fa-clock' : 'fas fa-cloud-sun');
      assert.equal(addInput(kind).value, '');
    });

    it(`adds nothing for a blank ${kind} name`, () => {
      mountSettings();
      type(addInput(kind), ' '.repeat(3));
      panel(kind)
        .querySelector('.manager-condition-add')
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      flushSync();
      assert.deepEqual(calls, []);
    });

    it(`relabels and removes a ${kind} pill by its id`, () => {
      mountSettings();
      const id = kind === 'timeOfDay' ? 'dawn' : 'rain';
      const pill = panel(kind).querySelector(`[data-gathering-condition-value="${id}"]`);
      const label = pill.querySelector('.manager-condition-label-input');
      label.value = 'Renamed';
      label.dispatchEvent(new Event('blur'));
      pill.querySelector('.manager-condition-remove').click();
      flushSync();
      assert.deepEqual(calls, [
        ['update', kind, id, { label: 'Renamed' }, 'alchemy'],
        ['delete', kind, id, 'alchemy'],
      ]);
    });
  }

  const PANEL_COPY = {
    timeOfDay: {
      current: 'CurrentTimeOfDay',
      add: 'AddTimeOfDay',
      hint: 'TimeOfDayHint',
      placeholder: 'TimeOfDayPlaceholder',
    },
    weather: {
      current: 'CurrentWeather',
      add: 'AddWeather',
      hint: 'WeatherHint',
      placeholder: 'WeatherPlaceholder',
    },
  };
  const STATUS = 'FABRICATE.Admin.Manager';

  for (const [kind, keys] of Object.entries(PANEL_COPY)) {
    it(`names the ${kind} panel's caption, hint, add form and placeholder by key`, () => {
      mountSettings();
      const node = panel(kind);
      assert.equal(
        node.querySelector('.manager-condition-panel-hint').textContent,
        localized(`${CONDITIONS}.${keys.hint}`)
      );
      assert.equal(
        node.querySelector(':scope .manager-condition-current > span').textContent,
        localized(`${CONDITIONS}.${keys.current}`)
      );
      assert.equal(
        addInput(kind).getAttribute('placeholder'),
        localized(`${CONDITIONS}.${keys.placeholder}`)
      );
      const add = node.querySelector(`[data-gathering-condition-add="${kind}"]`);
      assert.equal(add.getAttribute('aria-label'), localized(`${CONDITIONS}.${keys.add}`));
    });

    for (const enabled of [true, false]) {
      it(`names the ${kind} matching switch by key while ${enabled ? 'on' : 'off'}`, () => {
        mountSettings({ enabled });
        const toggle = panel(kind).querySelector(':scope .manager-condition-panel-header button');
        assert.equal(
          toggle.getAttribute('aria-label'),
          localized(`${CONDITIONS}.${enabled ? 'DisableMatching' : 'EnableMatching'}`)
        );
        assert.equal(
          toggle.querySelector('.manager-status-toggle-label').textContent,
          localized(`${STATUS}.${enabled ? 'StatusOn' : 'StatusOff'}`)
        );
      });
    }
  }

  it('keeps the last enabled time of day from being removed', () => {
    mountSettings({ timeOfDayValues: 1 });
    const remove = panel('timeOfDay').querySelector('.manager-condition-remove');
    assert.equal(remove.disabled, true);
    assert.equal(
      remove.getAttribute('aria-label'),
      rendered(`${CONDITIONS}.RemoveValue`, { value: conditions().timeOfDay.values[0].label })
    );
  });

  it('clears both add forms, name and icon, when the crafting system switches', async () => {
    const view = mountSettings();
    for (const kind of ['timeOfDay', 'weather']) {
      type(addInput(kind), `Half-typed ${kind}`);
      await pickAnotherAddIcon(kind);
    }

    view.$set({ selectedSystemId: 'tidewrack' });
    flushSync();
    await tick();
    openConditions(target);

    for (const kind of ['timeOfDay', 'weather']) {
      assert.equal(addInput(kind).value, '', `${kind}: the half-typed name is cleared`);
    }
    assert.equal(addIcon('timeOfDay'), 'fas fa-clock');
    assert.equal(addIcon('weather'), 'fas fa-cloud-sun');
  });
});
