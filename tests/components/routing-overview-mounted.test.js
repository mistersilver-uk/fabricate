/**
 * `RoutingOverview`: the marker column, drawn only while a row holds marker text, the
 * value-based select tone held off read-only and disabled triggers, blocked and gap rows,
 * the badge, the select's name and description, `onChange(key, value)`, and the opt-in stated
 * row that names its target as text.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createRawSnippet } from '../../node_modules/svelte/src/index-client.js';
import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption } from '../helpers/select-control.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const ROUTING_OVERVIEW = 'src/ui/svelte/components/RoutingOverview.svelte';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-routing-overview-',
  rawModules: [...SEARCHABLE_POPOVER_RAW_MODULES, ...LOCALIZE_OR_RAW_MODULES],
  compiledModules: [...SELECT_COMPILED_MODULES, ROUTING_OVERVIEW],
  componentPath: ROUTING_OVERVIEW,
});

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

const R = 'FABRICATE.Common.RoutingOverview';
const PRODUCES = rendered(`${R}.Produces`);
const DEFAULT_MARKER = rendered(`${R}.Default`);
const SHARED_COUNT = 2;
const sharedMarker = (count) => rendered(`${R}.Shared`, { count });

const OPTIONS = [
  { value: 'g1', label: 'Fine blade' },
  { value: 'g2', label: 'Plain blade' },
];
const sourceRow = (key, extra = {}) => ({
  key,
  kind: 'source',
  source: key,
  options: OPTIONS,
  placeholder: 'Not routed',
  ...extra,
});
const ROWS = [
  sourceRow('Set A', { summary: 'Steel Ingot ×2', value: 'g1' }),
  sourceRow('Set B', { value: 'g2', fallback: true, shared: SHARED_COUNT }),
  sourceRow('Ruined', { tone: 'danger', value: '', hint: 'only on a forced failure' }),
  {
    key: 'Botch',
    kind: 'blocked',
    blockedReason: 'policy',
    source: 'Botch',
    tone: 'danger',
    blocked: 'routing not permitted by this system',
  },
  {
    key: 'gap:15',
    kind: 'gap',
    source: 'Gap',
    tone: 'warning',
    summary: '15 — no tier claims this value',
    action: true,
  },
];

const rowAction = createRawSnippet((row) => ({
  render: () =>
    `<button type="button" data-probe-action="${row().key}">Edit outcome tiers</button>`,
}));

async function mountOverview(props = {}) {
  const changes = [];
  const root = await harness.mount({
    label: 'Routing',
    rows: ROWS,
    rowAction,
    onChange: (key, value) => {
      changes.push([key, value]);
    },
    ...props,
  });
  const row = (key) => root.querySelector(`[data-routing-overview-row="${key}"]`);
  const trigger = (key) => row(key)?.querySelector('.fabricate-select-trigger');
  return { root, changes, row, trigger };
}

const textOf = (root, ids) =>
  String(ids || '')
    .split(' ')
    .filter(Boolean)
    .map((id) => root.querySelector(`[id="${id}"]`)?.textContent.trim() ?? `<missing ${id}>`);

describe('RoutingOverview rows', () => {
  it('names the list, stamps each row and reserves the marker column on every select row', async () => {
    const { root, row } = await mountOverview();
    const list = root.querySelector('.fabricate-routing-overview-list');
    assert.equal(list.getAttribute('aria-label'), 'Routing');
    assert.deepEqual(
      [...list.children].map((li) => [
        li.dataset.routingOverviewRow,
        li.dataset.routingOverviewKind,
        li.dataset.routingOverviewBlocked ?? null,
      ]),
      [
        ['Set A', 'source', null],
        ['Set B', 'source', null],
        ['Ruined', 'source', null],
        ['Botch', 'blocked', 'policy'],
        ['gap:15', 'gap', null],
      ]
    );
    const markers = (key) =>
      [...row(key).querySelectorAll('.fabricate-routing-overview-marker')].map(
        (m) => m.textContent
      );
    for (const key of ['Set A', 'Set B', 'Ruined', 'gap:15']) {
      assert.ok(Boolean(row(key).querySelector('.fabricate-routing-overview-markers')), key);
    }
    assert.deepEqual(markers('Set A'), []);
    assert.deepEqual(markers('Set B'), [DEFAULT_MARKER, sharedMarker(SHARED_COUNT)]);
    assert.deepEqual(markers('Ruined'), ['only on a forced failure']);
  });

  it('draws no marker column in a list whose rows hold no marker text', async () => {
    const rows = [sourceRow('Set A', { value: 'g1' }), sourceRow('Set B', { value: 'g2' })];
    const { root, row } = await mountOverview({ rows });
    const list = root.querySelector('.fabricate-routing-overview-list');
    assert.equal(list.hasAttribute('data-routing-overview-marked'), false);
    assert.equal(root.querySelectorAll('.fabricate-routing-overview-markers').length, 0);
    assert.ok(Boolean(row('Set A').querySelector('.fabricate-select-trigger')), 'selects stay');
    const { root: marked } = await remountWith([
      ...rows,
      sourceRow('Set C', { shared: SHARED_COUNT }),
    ]);
    assert.ok(
      marked
        .querySelector('.fabricate-routing-overview-list')
        .hasAttribute('data-routing-overview-marked')
    );
    assert.equal(marked.querySelectorAll('.fabricate-routing-overview-markers').length, 3);
  });

  it('draws the source as a truncated row chip titled with its name, struck when blocked', async () => {
    const { row } = await mountOverview();
    const badge = (key) => row(key).querySelector('.fabricate-routing-overview-source');
    assert.equal(badge('Set A').getAttribute('title'), 'Set A');
    assert.ok(badge('Set A').classList.contains('is-row'));
    assert.ok(!badge('Set A').classList.contains('is-struck'));
    assert.ok(badge('Botch').classList.contains('is-struck'), 'a blocked badge is struck');
    assert.ok(badge('Ruined').classList.contains('is-danger'));
  });

  it('draws a blocked row with no connector text and no select, its words in the slot', async () => {
    const { row } = await mountOverview();
    const blocked = row('Botch');
    assert.equal(blocked.querySelector('.fabricate-routing-overview-connector').textContent, '');
    assert.ok(!blocked.querySelector('.fabricate-select-trigger'), 'a blocked row has no select');
    assert.equal(
      blocked.querySelector('.fabricate-routing-overview-blocked').textContent,
      'routing not permitted by this system'
    );
    assert.equal(
      row('Set A').querySelector('.fabricate-routing-overview-connector').textContent,
      PRODUCES
    );
  });

  it('fills a row’s select slot with rowAction while its action is set', async () => {
    const { row } = await mountOverview();
    const gap = row('gap:15');
    assert.ok(!gap.querySelector('.fabricate-select-trigger'));
    assert.ok(
      Boolean(
        gap
          .querySelector('[data-probe-action="gap:15"]')
          ?.closest('.fabricate-routing-overview-target')
      )
    );
    assert.ok(!gap.querySelector('.fabricate-routing-overview-blocked'));
    assert.equal(gap.querySelector('.fabricate-routing-overview-connector').textContent, '');
  });
});

describe('RoutingOverview stated rows', () => {
  const STATED = [
    { key: 'Rich', kind: 'stated', source: 'Rich', summary: 'DC 20', target: 'Ore' },
    { key: 'Barren', kind: 'stated', source: 'Barren', target: 'Nothing', muted: true },
    sourceRow('Set A', { value: 'g1', readonly: true }),
  ];

  it('states the target as text after its badge and connector, muted while it awards nothing', async () => {
    const { row } = await mountOverview({ rows: STATED });
    const value = row('Rich').querySelector(
      ':scope .fabricate-routing-overview-target [data-routing-overview-value]'
    );
    assert.equal(value.textContent, 'Ore');
    assert.ok(!row('Rich').querySelector('.fabricate-select-trigger'), 'no select');
    assert.equal(
      row('Rich').querySelector('.fabricate-routing-overview-connector').textContent,
      PRODUCES
    );
    // ARIA forbids naming a generic element: the row's own text order says it.
    assert.equal(value.hasAttribute('aria-labelledby'), false);
    assert.deepEqual(
      [...row('Rich').querySelectorAll('span')]
        .filter((node) => !node.querySelector('span') && node.textContent.trim())
        .map((node) => node.textContent.trim()),
      ['Rich', 'DC 20', PRODUCES, 'Ore']
    );
    assert.ok(!value.classList.contains('is-muted'));
    assert.ok(
      row('Barren').querySelector('[data-routing-overview-value]').classList.contains('is-muted')
    );
  });

  it('keeps a read-only source row a select beside stated rows', async () => {
    const { row } = await mountOverview({ rows: STATED });
    assert.ok(
      row('Set A').querySelector('.fabricate-select-trigger'),
      'a source row keeps its select'
    );
    assert.ok(!row('Set A').querySelector('[data-routing-overview-value]'));
  });
});

describe('RoutingOverview selects', () => {
  it('names a select by its badge and connector, and describes it by what holds text', async () => {
    const rows = [
      sourceRow('Set A', { summary: 'Steel Ingot ×2', value: 'g1', ariaDescribedBy: 'note-1' }),
      sourceRow('Set B', { value: 'g2', fallback: true }),
      sourceRow('Set C', { value: 'g2' }),
    ];
    const { root, trigger } = await mountOverview({ rows });
    assert.deepEqual(textOf(root, trigger('Set A').getAttribute('aria-labelledby')), [
      'Set A',
      PRODUCES,
    ]);
    const described = (key) => trigger(key).getAttribute('aria-describedby') ?? '';
    const [summaryId, ...others] = described('Set A').split(' ');
    assert.deepEqual(textOf(root, summaryId), ['Steel Ingot ×2'], 'the summary first');
    assert.deepEqual(others, ['note-1'], 'then ariaDescribedBy, with no empty marker column');
    assert.deepEqual(textOf(root, described('Set B')), [DEFAULT_MARKER]);
    assert.equal(
      described('Set C'),
      '',
      'an empty summary and an empty marker column describe nothing'
    );
  });

  it('tones a live select by its value: success when chosen, warning when empty unless danger', async () => {
    const { trigger } = await mountOverview();
    const tone = (key) => trigger(key).getAttribute('data-routing-overview-tone');
    assert.equal(tone('Set A'), 'success');
    assert.equal(tone('Ruined'), null, 'an empty danger row takes no warning');
    const { trigger: other } = await remountWith([sourceRow('Set Z', { value: '' })]);
    assert.equal(other('Set Z').getAttribute('data-routing-overview-tone'), 'warning');
  });

  it('stamps no tone on a read-only or a disabled select', async () => {
    const rows = [
      sourceRow('Set A', { value: 'g1', readonly: true }),
      sourceRow('Set B', { value: '', readonly: true }),
    ];
    const { trigger } = await remountWith(rows);
    assert.equal(
      trigger('Set A').getAttribute('aria-disabled'),
      'true',
      'read-only refuses to open'
    );
    for (const key of ['Set A', 'Set B']) {
      assert.equal(trigger(key).getAttribute('data-routing-overview-tone'), null, key);
    }
    const { trigger: disabledTrigger } = await remountWith(
      rows.map((row) => ({ ...row, readonly: false })),
      {
        disabled: true,
      }
    );
    for (const key of ['Set A', 'Set B']) {
      assert.ok(disabledTrigger(key).disabled, `${key} is disabled`);
      assert.equal(disabledTrigger(key).getAttribute('data-routing-overview-tone'), null, key);
    }
  });

  it('keeps the caller’s trigger hooks beside the tone', async () => {
    const rows = [sourceRow('Set A', { value: 'g1', triggerProps: { 'data-probe-route': 'a' } })];
    const { trigger } = await remountWith(rows);
    assert.equal(trigger('Set A').getAttribute('data-probe-route'), 'a');
    assert.equal(trigger('Set A').getAttribute('data-routing-overview-tone'), 'success');
  });

  it('reports a choice as onChange(key, value)', async () => {
    const { root, changes } = await mountOverview();
    chooseSelectOption(root, '[data-routing-overview-row="Set B"] .fabricate-select-trigger', 'g1');
    assert.deepEqual(changes, [['Set B', 'g1']]);
  });

  it('shows the placeholder for an empty value with no empty option', async () => {
    const { trigger } = await mountOverview();
    assert.equal(trigger('Ruined').textContent.trim(), 'Not routed');
  });
});

describe('RoutingOverview snippets and root', () => {
  it('draws the note above the list and the actions below it, and spreads rest on the root', async () => {
    const note = createRawSnippet(() => ({ render: () => '<p data-probe-note="">Heads up</p>' }));
    const actions = createRawSnippet(() => ({
      render: () => '<button type="button" data-probe-add="">Result set</button>',
    }));
    const { root } = await mountOverview({
      note,
      actions,
      class: 'probe-extra',
      'data-probe-root': 'x',
    });
    const overview = root.querySelector('.fabricate-routing-overview');
    assert.ok(overview.classList.contains('probe-extra'));
    assert.equal(overview.getAttribute('data-probe-root'), 'x');
    const order = [...overview.children].map((child) => child.tagName.toLowerCase());
    assert.deepEqual(order, ['p', 'ul', 'div']);
    assert.ok(
      Boolean(
        overview.querySelector('[data-probe-add]')?.closest('.fabricate-routing-overview-actions')
      )
    );
  });
});

/** A fresh mount over `rows`, for a case that needs a second tree. */
async function remountWith(rows, props = {}) {
  await harness.remount();
  return mountOverview({ rows, ...props });
}
