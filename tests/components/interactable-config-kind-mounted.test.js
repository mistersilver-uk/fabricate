/**
 * The Config window for an Extension Interactable: the kind's label on the header chip and the
 * linked fact, the ruled hint in place of the source picker, a warning when the kind is off or the
 * entry is gone, and no Test as player, since a companion's entry never runs Fabricate's grant.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';

import { summarizeInteractable } from '../../src/canvas/regions/interactableConfigActions.js';
import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  MARKS_AND_NOTICES_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-interactable-config-kind-',
  rawModules: [
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    'src/ui/interactableConfigView.js',
    'src/utils/scalars.js',
    'src/ui/svelte/util/systemDisambiguation.js',
    'src/ui/svelte/components/stepperLabels.js',
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/apps/interactables/kindStatusCopy.js',
  ],
  compiledModules: [
    ...SELECT_COMPILED_MODULES,
    ...MARKS_AND_NOTICES_COMPILED_MODULES,
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/apps/InteractableConfigKind.svelte',
    'src/ui/svelte/apps/InteractableConfigRoot.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/InteractableConfigRoot.svelte',
  rootClass: 'fabricate-interactable-config-app',
});

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  return harness.teardown();
});

const SYSTEM = Object.freeze({
  interactableType: 'extension',
  extension: { providerId: 'fixture', kind: 'board', entryId: 'guild' },
  sourceUuid: 'Fabricate.extension',
  systemId: 'extension',
  name: 'Guildhall board',
  state: { enabled: true, locked: false },
});
const KIND = Object.freeze({
  providerId: 'fixture',
  moduleName: 'Fixture Boards',
  entryId: 'guild',
  label: 'Downtime boards',
});
const ENTRY = Object.freeze({ entryId: 'guild', name: 'Guildhall board' });

async function mountKind(kind, system = SYSTEM) {
  harness.remount();
  const view = summarizeInteractable(system, { resolveVisual: () => null });
  return harness.mount({ services: { summarize: () => ({ view, kind }) } });
}

const config = (key, data) => rendered(`FABRICATE.Canvas.Interactable.Config.${key}`, data);
const textOf = (root, selector) => root.querySelector(selector)?.textContent.trim() ?? '';

const manage = (key, data) => rendered(`FABRICATE.Canvas.Manage.Kind.${key}`, data);
const present = (root, selector) => root.querySelector(selector) !== null;

/** The header chip, the linked fact's label, value and id, and Status. */
const facts = (root) => [
  textOf(root, '.fab-ic-header .manager-chip'),
  textOf(root, '.fab-ic-fact dt'),
  textOf(root, '.fab-ic-fact .fab-ic-fact-name'),
  textOf(root, '.fab-ic-fact .fab-ic-fact-id'),
  textOf(root, '[data-interactable-kind-gate]'),
];

test('an extension row reads its kind and its entry, with the ruled hint and no picker', async () => {
  const root = await mountKind({ ...KIND, status: 'ready', entry: ENTRY });
  assert.deepEqual(facts(root), [
    'Downtime boards',
    'Downtime boards',
    'Guildhall board',
    'guild',
    '',
  ]);
  assert.equal(textOf(root, '[data-interactable-kind-hint]'), config('Kind.Hint', KIND));
  assert.deepEqual(
    [
      present(root, '[data-interactable-identity-section]'),
      present(root, '[data-interactable-kind-status]'),
      root.textContent.includes(config('TestAsPlayer', {})),
      root.textContent.includes(config('PromptLabel', {})),
      root.textContent.includes(config('RelinkSelected', {})),
      present(root, '[data-interactable-state-toggle="disabled"]'),
      root.textContent.includes(config('NameLabel', {})),
      present(root, '[data-interactable-audience]'),
    ],
    [false, false, false, false, false, true, true, false]
  );
});

test('a kind that is not active names its module, ahead of every other gate', async () => {
  const off = { ...KIND, label: 'Fixture Boards', status: 'kindOff', entry: null };
  const disabled = { ...SYSTEM, state: { enabled: false, locked: true } };
  const root = await mountKind(off, disabled);
  assert.deepEqual(facts(root), [
    'Fixture Boards',
    'Fixture Boards',
    config('Kind.NotAvailable', {}),
    'guild',
    manage('NotActiveChip', {}),
  ]);
  const notice = textOf(root, '[data-interactable-kind-status="kind-off"]');
  assert.deepEqual(
    [
      notice.includes(config('Kind.NotActiveTitle', { module: 'Fixture Boards' })),
      notice.includes(config('Kind.NotActiveDetail', {})),
      present(root, '[data-interactable-kind-hint]'),
    ],
    [true, true, false]
  );
});

test('an entry that is gone, or a kind that does not answer, is a warning named for it', async () => {
  const read = async (status, words) => {
    const root = await mountKind({ ...KIND, status, entry: null });
    const notice = textOf(root, `[data-interactable-kind-status="${status}"]`);
    return [
      words.every((text) => notice.includes(text)),
      textOf(root, '.fab-ic-fact .fab-ic-fact-name'),
      textOf(root, '[data-interactable-kind-gate]'),
      present(root, '[data-interactable-kind-hint]'),
    ];
  };
  const data = { module: 'Fixture Boards', label: 'Downtime boards' };
  const unreadable = [config('Kind.UnreadableTitle', data), config('Kind.UnreadableDetail', {})];
  assert.deepEqual(await read('missing', [manage('EntryMissing', data)]), [
    true,
    manage('EntryMissingChip', {}),
    manage('EntryMissingChip', {}),
    false,
  ]);
  assert.deepEqual(await read('unreadable', unreadable), [
    true,
    manage('UnreadableChip', {}),
    manage('UnreadableChip', {}),
    false,
  ]);
});

test('a library row keeps Who can activate, which an extension row does not draw', async () => {
  const tool = { interactableType: 'tool', systemId: 'sys', toolId: 'anvil', name: 'Anvil' };
  const library = await mountKind(null, tool);
  assert.equal(present(library, '[data-interactable-audience]'), true);
});
