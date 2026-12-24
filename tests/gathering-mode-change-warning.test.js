/** The confirmation Gathering settings draws while a system mode change is staged. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { GATHERING_SYSTEM_MODES } from '../src/systems/gatheringTaskModes.js';
import {
  gatheringModeChangeWarning,
  NAMED_TASK_CAP,
} from '../src/ui/svelte/apps/manager/gathering-settings/gatheringModeChangeWarning.js';
import {
  gatheringModeLabel,
  gatheringModeOptions,
  localizeGatheringModeOptions,
} from '../src/ui/svelte/apps/manager/gatheringModeOptions.js';

import { installKeyedI18n, rendered } from './helpers/localizedCopy.js';

const CHANGE = 'FABRICATE.Admin.Manager.GatheringMode.Change.';
let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => restoreI18n());

const keyed = (key) => game.i18n.localize(key);
const copy = (suffix, data = {}) => rendered(`${CHANGE}${suffix}`, data);
const label = (mode) => gatheringModeLabel(mode, keyed);
const names = (count) => Array.from({ length: count }, (_, index) => `Task ${index + 1}`);

function warn(fromMode, toMode, change = {}) {
  return gatheringModeChangeWarning({
    fromMode,
    toMode,
    systemName: 'Wilds',
    text: keyed,
    ...change,
  });
}
const rowIds = (warning) => warning.rows.map((row) => row.id);
const rowOf = (warning, id) => warning.rows.find((row) => row.id === id);
const rowsOf = (warning) =>
  warning.rows.map(({ id, tone, icon, head, text }) => [id, tone, icon, head, text]);

describe('the gathering mode option list', () => {
  it('offers every system mode once, in the system mode order, each with its copy', () => {
    assert.deepEqual(
      gatheringModeOptions.map((option) => option.value),
      [...GATHERING_SYSTEM_MODES]
    );
    for (const option of localizeGatheringModeOptions(keyed)) {
      const source = gatheringModeOptions.find((entry) => entry.value === option.value);
      assert.equal(option.label, rendered(source.labelKey));
      assert.equal(option.description, rendered(source.descKey));
      assert.equal(
        option.example,
        rendered('FABRICATE.Admin.Manager.GatheringMode.ChangesLine', {
          changes: rendered(source.changesKey),
        })
      );
      assert.match(option.icon, /^fas fa-/);
    }
  });
});

describe('a staged gathering mode change', () => {
  it('states its title, body and labels, and every row in order when each applies', () => {
    const warning = warn('routed', 'd100', {
      taskCount: 4,
      unusedCount: 3,
      needsResults: ['Fell a Tree', 'Snare Game'],
      ready: ['Forage'],
      checkEnabled: false,
      runCount: 2,
      switchedOff: ['Read the Stars'],
    });
    const [from, to] = [label('routed'), label('d100')];
    assert.deepEqual(
      [warning.title, warning.body, warning.keepLabel, warning.applyLabel, warning.blocked],
      [
        copy('Title', { system: 'Wilds', mode: to }),
        copy('BodySeparate', { from }),
        copy('KeepLabel', { mode: from }),
        copy('ApplyLabel', { mode: to }),
        '',
      ]
    );
    assert.deepEqual(rowsOf(warning), [
      ['kept', 'neutral', 'fas fa-check', copy('KeptMany', { count: 4 }), copy('KeptText')],
      [
        'unused',
        'neutral',
        'fas fa-box-archive',
        copy('UnusedHead', { mode: from }),
        copy('UnusedTextMany', { count: 3, mode: from }),
      ],
      [
        'needs',
        'warning',
        'fas fa-flag',
        copy('NeedsMany', { count: 2, mode: to }),
        copy('NeedsText', { names: 'Fell a Tree, Snare Game' }),
      ],
      [
        'ready',
        'success',
        'fas fa-circle-check',
        copy('ReadyOne'),
        copy('ReadyText', { mode: to, names: 'Forage' }),
      ],
      ['check', 'info', 'fas fa-toggle-on', copy('CheckOnHead'), copy('CheckOnText')],
      [
        'runs',
        'info',
        'fas fa-hourglass-half',
        copy('RunsMany', { count: 2 }),
        copy('RunsTextMany'),
      ],
      [
        'switchedOff',
        'info',
        'fas fa-rotate-left',
        '',
        copy('SwitchedOffOne', { mode: to, names: 'Read the Stars' }),
      ],
    ]);
  });

  it('omits every counted row at zero, leaving only the check row the direction states', () => {
    assert.deepEqual(rowIds(warn('d100', 'progressive', { checkEnabled: true })), []);
    assert.deepEqual(rowIds(warn('simple', 'd100', { checkEnabled: false })), ['check']);
    assert.deepEqual(rowIds(warn('simple', 'd100')), [], 'leaving Simple keeps a check already on');
  });

  it('keeps results apart only into or out of d100; other modes share their result groups', () => {
    const kept = { taskCount: 2, unusedCount: 2 };
    for (const [fromMode, toMode] of [
      ['d100', 'simple'],
      ['progressive', 'd100'],
    ]) {
      const warning = warn(fromMode, toMode, kept);
      assert.deepEqual(rowIds(warning).slice(0, 2), ['kept', 'unused']);
      assert.equal(warning.body, copy('BodySeparate', { from: label(fromMode) }));
    }
    for (const [fromMode, toMode] of [
      ['routed', 'progressive'],
      ['simple', 'routed'],
    ]) {
      const warning = warn(fromMode, toMode, kept);
      assert.ok(!rowOf(warning, 'unused'), `${fromMode} to ${toMode} leaves nothing unused`);
      assert.equal(warning.body, copy('BodyShared'));
    }
  });

  it('uses the one form at exactly one and the many form otherwise', () => {
    const [from, to] = [label('d100'), label('routed')];
    const one = warn('d100', 'routed', {
      taskCount: 1,
      unusedCount: 1,
      needsResults: ['Fell a Tree'],
      runCount: 1,
    });
    assert.deepEqual(
      one.rows.map(({ head, text }) => [head, text]),
      [
        [copy('KeptOne'), copy('KeptText')],
        [copy('UnusedHead', { mode: from }), copy('UnusedTextOne', { mode: from })],
        [copy('NeedsOne', { mode: to }), copy('NeedsText', { names: 'Fell a Tree' })],
        [copy('RunsOne'), copy('RunsTextOne')],
      ]
    );
    const many = warn('d100', 'routed', { ready: names(2), switchedOff: names(3) });
    assert.equal(rowOf(many, 'ready').head, copy('ReadyMany', { count: 2 }));
    assert.equal(
      rowOf(many, 'switchedOff').text,
      copy('SwitchedOffMany', { count: 3, mode: to, names: names(3).join(', ') })
    );
  });

  it('names up to eight tasks, then how many more, pointing only the needs list at Validation', () => {
    assert.equal(NAMED_TASK_CAP, 8);
    const shown = names(NAMED_TASK_CAP).join(', ');
    const atCap = warn('d100', 'routed', { needsResults: names(NAMED_TASK_CAP) });
    assert.equal(rowOf(atCap, 'needs').text, copy('NeedsText', { names: shown }));
    const over = warn('d100', 'routed', {
      needsResults: names(NAMED_TASK_CAP + 3),
      ready: names(NAMED_TASK_CAP + 1),
      switchedOff: names(NAMED_TASK_CAP + 2),
    });
    const to = label('routed');
    assert.deepEqual(
      [rowOf(over, 'needs').text, rowOf(over, 'ready').text, rowOf(over, 'switchedOff').text],
      [
        copy('NeedsText', { names: `${shown} ${copy('MoreSeeValidation', { count: 3 })}` }),
        copy('ReadyText', { mode: to, names: `${shown} ${copy('More', { count: 1 })}` }),
        copy('SwitchedOffMany', {
          count: 10,
          mode: to,
          names: `${shown} ${copy('More', { count: 2 })}`,
        }),
      ]
    );
  });

  it('states the check switch by direction', () => {
    const checkOf = (fromMode, toMode, checkEnabled) => {
      const row = rowOf(warn(fromMode, toMode, { checkEnabled }), 'check');
      return row ? [row.tone, row.head, row.text] : null;
    };
    const turnedOff = ['info', copy('CheckOffHead'), copy('CheckOffText')];
    const turnedOn = ['info', copy('CheckOnHead'), copy('CheckOnText')];
    const blocked = ['warning', copy('CheckBlockedHead'), copy('CheckBlockedText')];
    assert.deepEqual(
      [
        checkOf('routed', 'simple', true),
        checkOf('routed', 'simple', false),
        checkOf('simple', 'progressive', true),
        checkOf('simple', 'progressive', false),
        checkOf('routed', 'd100', true),
        checkOf('progressive', 'd100', false),
        checkOf('simple', 'd100', false),
        checkOf('routed', 'progressive', true),
        checkOf('progressive', 'routed', false),
      ],
      [turnedOff, null, null, turnedOn, null, turnedOn, turnedOn, null, blocked]
    );
    // Leaving d100 keeps the switch, so an off one blocks a Routed or Progressive result too.
    assert.deepEqual(
      [checkOf('d100', 'routed', false), checkOf('d100', 'progressive', false)],
      [blocked, blocked]
    );
    assert.deepEqual(
      [checkOf('d100', 'routed', true), checkOf('d100', 'progressive', true)],
      [null, null]
    );
    // A change to Simple keeps a switch Simple's own active check rolls under, and says so.
    const kept = rowOf(warn('routed', 'simple', { checkKept: true }), 'check');
    assert.deepEqual(
      [kept.tone, kept.head, kept.text],
      ['info', copy('CheckKeptHead'), copy('CheckKeptText')]
    );
    const keptOff = warn('routed', 'simple', { checkEnabled: false, checkKept: true });
    assert.equal(rowOf(keptOff, 'check'), undefined, 'an off check has nothing to keep');
    // Only an explicit false is off.
    assert.deepEqual(
      [checkOf('routed', 'progressive', null), checkOf('routed', 'progressive', 0)],
      [null, null]
    );
  });
});
