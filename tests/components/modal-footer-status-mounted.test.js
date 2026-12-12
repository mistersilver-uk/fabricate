/** `Modal`'s footer status: a leading line in the footer rail, inked by its tone, never published. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createRawSnippet } from '../../node_modules/svelte/src/index-client.js';
import { PUBLISHED_COMPONENT_MANIFEST } from '../../src/ui/publishedComponentManifest.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const MODAL_PATH = 'src/ui/svelte/components/Modal.svelte';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-modal-footer-status-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/util/modalFocus.js',
    'src/ui/svelte/actions/scrim.js',
    'src/ui/svelte/util/overlayHost.js',
  ],
  compiledModules: ['src/ui/svelte/components/IconButton.svelte', MODAL_PATH],
  componentPath: MODAL_PATH,
});

const snippet = (html) => createRawSnippet(() => ({ render: () => html }));
const footer = snippet('<button type="button" data-footer-button>1</button>');
const footerStatus = snippet('<span data-probe-status>0</span>');
const status = () => document.querySelector('[data-modal-footer-status]');

async function open(props = {}) {
  await harness.mount({ open: true, title: 'Probe', footer, onClose: () => {}, ...props });
}

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('Modal footer status (mounted)', () => {
  it('leads the footer rail, before the actions, under both footer layouts', async () => {
    for (const footerLayout of ['end', 'equal']) {
      await open({ footerStatus, footerLayout });
      const rail = document.querySelector('.manager-modal-footer');
      assert.ok(rail.firstElementChild === status(), `${footerLayout}: the status comes first`);
      assert.ok(status().querySelector('[data-probe-status]'));
      assert.ok(rail.querySelector('[data-footer-button]'));
      await harness.remount();
    }
  });

  it('inks the danger tone only for `danger`', async () => {
    await open({ footerStatus, footerStatusTone: 'danger' });
    assert.ok(status().classList.contains('is-danger'));
    await harness.setProps({ footerStatusTone: 'warning' });
    assert.ok(!status().classList.contains('is-danger'), 'any other value draws muted');
  });

  it('draws nothing without the snippet, or without a footer', async () => {
    await open();
    assert.ok(!status(), 'no status line by default');
    await harness.setProps({ footerStatus, footer: undefined });
    assert.ok(!status(), 'a status needs the footer it leads');
  });

  it('is not part of the published Modal', () => {
    const modal = PUBLISHED_COMPONENT_MANIFEST.find(({ name }) => name === 'Modal');
    const props = Object.keys(modal.props);
    assert.ok(!props.includes('footerStatus'));
    assert.ok(!props.includes('footerStatusTone'));
  });
});
