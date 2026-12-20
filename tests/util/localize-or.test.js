/** `localizeOr`: one replacer fills whichever template was chosen, never core `format`. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { localizeOptions, localizeOr, localizeTabs } from '../../src/ui/svelte/util/localizeOr.js';
import { formatOrWith, localizeOrWith } from '../../src/ui/svelte/util/localizeOrWith.js';
import { installFoundryBridgeEnv } from '../helpers/foundryBridgeEnv.js';

const TRANSLATIONS = {
  'T.Plain': 'Plain text',
  'T.Name': 'Open the inputs',
  'T.Tip': 'About the overview',
  'T.Hello': 'Hello {name}',
  'T.Partial': 'Hi {name}, {k}',
};

/** Core's `I18n#format`: an unsupplied placeholder becomes `"undefined"`, unlike the lang double. */
function coreFormat(key, data = {}) {
  return coreLocalize(key).replaceAll(/{[^}]+}/g, (token) => data[token.slice(1, -1)]);
}

function coreLocalize(key) {
  return TRANSLATIONS[key] ?? key;
}

let env;
before(() => {
  env = installFoundryBridgeEnv({ labels: { localize: coreLocalize, format: coreFormat } });
});
after(() => env.restore());

describe('localizeOr', () => {
  it('returns the translation of a resolved key', () => {
    assert.equal(localizeOr('T.Plain', 'Fallback'), 'Plain text');
  });

  it('returns the fallback for an unresolved key, and the key when there is none', () => {
    assert.equal(localizeOr('T.Missing', 'Fallback'), 'Fallback');
    assert.equal(localizeOr('T.Missing'), 'T.Missing');
  });

  it('returns either template verbatim when no data is given', () => {
    assert.equal(localizeOr('T.Hello', 'Hi {name}'), 'Hello {name}');
    assert.equal(localizeOr('T.Missing', 'Hi {name}'), 'Hi {name}');
  });

  it('fills supplied placeholders and keeps an unsupplied one verbatim on both paths', () => {
    assert.equal(localizeOr('T.Partial', 'unused', { name: 'A' }), 'Hi A, {k}');
    assert.equal(localizeOr('T.Missing', 'Hi {name}, {k}', { name: 'A' }), 'Hi A, {k}');
  });

  it('inserts a value literally, with no replacement-pattern expansion', () => {
    assert.equal(localizeOr('T.Hello', 'unused', { name: 'A$&B' }), 'Hello A$&B');
    assert.equal(localizeOr('T.Missing', 'Hi {name}', { name: 'A$&B' }), 'Hi A$&B');
  });

  it('returns the fallback for an empty key, and an empty string when there is none', () => {
    assert.equal(localizeOr('', 'X'), 'X');
    assert.equal(localizeOr(''), '');
  });
});

describe('localizeTabs', () => {
  it('resolves each tab`s label, name and description keys over its English, and drops the keys', () => {
    const tabs = [
      { id: 'overview', icon: 'fas fa-circle-info', labelKey: 'T.Plain', label: 'Overview' },
      { id: 'inputs', labelKey: 'T.Missing', label: 'Inputs', ariaLabelKey: 'T.Name' },
      {
        id: 'outputs',
        label: 'Outputs',
        tooltipKey: 'T.Tip',
        tooltip: 'About it',
        tierGated: true,
      },
      { id: 'tools', label: 'Tools', ariaLabelKey: 'T.Missing', ariaLabel: 'Open the tools' },
    ];
    assert.deepEqual(localizeTabs(tabs), [
      {
        id: 'overview',
        icon: 'fas fa-circle-info',
        label: 'Plain text',
        ariaLabel: '',
        tooltip: '',
      },
      { id: 'inputs', label: 'Inputs', ariaLabel: 'Open the inputs', tooltip: '' },
      {
        id: 'outputs',
        label: 'Outputs',
        tierGated: true,
        ariaLabel: '',
        tooltip: 'About the overview',
      },
      { id: 'tools', label: 'Tools', ariaLabel: 'Open the tools', tooltip: '' },
    ]);
  });
});

describe('localizeOptions', () => {
  it('resolves each option`s label and description keys over its English, and drops the keys', () => {
    const options = [
      { value: 'a', icon: 'fas fa-lock', labelKey: 'T.Plain', fallback: 'A', descKey: 'T.Tip' },
      {
        value: 'b',
        labelKey: 'T.Missing',
        fallback: 'B',
        descKey: 'T.Missing',
        descFallback: 'Bee',
      },
      { value: 'c', label: 'Final', description: 'Said' },
      { value: 'd', labelKey: 'T.Name', label: 'Shown over the fallback', fallback: 'unused' },
    ];
    assert.deepEqual(localizeOptions(options), [
      { value: 'a', icon: 'fas fa-lock', label: 'Plain text', description: 'About the overview' },
      { value: 'b', label: 'B', description: 'Bee' },
      { value: 'c', label: 'Final', description: 'Said' },
      { value: 'd', label: 'Open the inputs', description: '' },
    ]);
  });
});

describe('localizeOrWith', () => {
  const localize = (key) => TRANSLATIONS[key] ?? key;

  it('answers as localizeOr does, from the injected localizer alone', () => {
    const text = localizeOrWith(localize);
    assert.equal(text('T.Plain', 'Fallback'), 'Plain text');
    assert.equal(text('T.Missing', 'Fallback'), 'Fallback');
    assert.equal(text('T.Missing'), 'T.Missing');
    assert.equal(text('T.Hello', 'Fallback', { name: 'Ada' }), 'Hello Ada');
    assert.equal(text('', 'Only {name}', { name: 'x' }), 'Only x');
  });

  it('draws the fallback, or the key, when no localizer was handed in', () => {
    const text = localizeOrWith(undefined);
    assert.equal(text('T.Plain', 'Fallback'), 'Fallback');
    assert.equal(text('T.Plain'), 'T.Plain');
    assert.equal(text('T.Plain', 'Hi {name}', { name: 'Ada' }), 'Hi Ada');
  });
});

describe('formatOrWith', () => {
  const MOVED = 'Moved {name} to {position}.';
  const data = { name: 'Stage {position}', position: '2' };
  const expected = `Moved ${data.name} to ${data.position}.`;

  it('fills once, never filling a value that holds placeholder text', () => {
    // A one-pass formatter, as Foundry's `format` is.
    const formatting = (key, values) =>
      values ? MOVED.replaceAll(/\{(\w+)\}/g, (_, token) => values[token]) : MOVED;
    assert.equal(formatOrWith(formatting)('T.Moved', 'Fallback', data), expected);
    assert.equal(formatOrWith(() => MOVED)('T.Moved', 'Fallback', data), expected);
    assert.equal(formatOrWith(undefined)('T.Moved', MOVED, data), expected);
  });
});
