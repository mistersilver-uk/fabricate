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
const KIND = Object.freeze({ providerId: 'fixture', entryId: 'guild', label: 'Downtime boards' });
const ENTRY = Object.freeze({ entryId: 'guild', name: 'Guildhall board' });

async function mountKind(kind) {
  harness.remount();
  const view = summarizeInteractable(SYSTEM, { resolveVisual: () => null });
  return harness.mount({ services: { summarize: () => ({ view, kind }) } });
}

const config = (key, data) => rendered(`FABRICATE.Canvas.Interactable.Config.${key}`, data);
const textOf = (root, selector) => root.querySelector(selector)?.textContent.trim() ?? '';

test('an extension row reads its kind and its entry, with the ruled hint and no picker', async () => {
  const root = await mountKind({ ...KIND, status: 'ready', entry: ENTRY });
  assert.deepEqual(
    [
      textOf(root, '.fab-ic-header .manager-chip'),
      textOf(root, '.fab-ic-fact dt'),
      textOf(root, '.fab-ic-fact .fab-ic-fact-name'),
      textOf(root, '[data-interactable-kind-hint]'),
    ],
    ['Downtime boards', 'Downtime boards', 'Guildhall board', config('KindHint', KIND)]
  );
  const present = (selector) => root.querySelector(selector) !== null;
  assert.deepEqual(
    [
      present('[data-interactable-identity-section]'),
      present('[data-interactable-kind-status]'),
      root.textContent.includes(config('TestAsPlayer', {})),
      present('[data-interactable-state-toggle="disabled"]'),
    ],
    [false, false, false, true]
  );
});

test('a kind that is off, or an entry that is gone, is a warning named for it', async () => {
  const off = await mountKind({ ...KIND, label: 'fixture', status: 'kindOff', entry: null });
  const offStatus = textOf(off, '[data-interactable-kind-status="kind-off"]');
  const missing = await mountKind({ ...KIND, status: 'missing', entry: null });
  const missingStatus = textOf(missing, '[data-interactable-kind-status="missing"]');
  assert.deepEqual(
    [offStatus, missingStatus],
    [
      rendered('FABRICATE.Canvas.Manage.KindNotActive', { providerId: 'fixture' }),
      rendered('FABRICATE.Canvas.Manage.EntryMissing', { label: 'Downtime boards' }),
    ]
  );
});
