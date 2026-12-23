/** The Downtime route's companion breadcrumb trail, drawn and pressed in the mounted Manager. */

import assert from 'node:assert/strict';
import { afterEach, before, it } from 'node:test';

import { unmount } from 'svelte';

import { createManagerExtensionsRegistry } from '../../src/ui/managerExtensions.js';
import { createManagerMounts } from '../helpers/manager/managerMount.js';
import { createManagerQueries, settleDowntimeProvider } from '../helpers/manager/managerQueries.js';
import { downtimeProvider } from '../helpers/manager/managerStoreFake.js';

import {
  assertNoTitledIconButton,
  managerComponents,
  settleBetweenTests,
  settleRouteExit,
  titledIconButtons,
} from './manager-mounted-shared.js';

let Component;
let mounted;
let target;
const queries = createManagerQueries(() => target);
const { activeCompanionPanel, worldNavItem } = queries;
const { mountDowntimeManager } = createManagerMounts({
  queries,
  component: () => Component,
  adopt: (nextMounted, nextTarget) => {
    mounted = nextMounted;
    target = nextTarget;
  },
  adoptStore: () => {},
});

const crumbRows = () =>
  [...target.querySelectorAll('[data-breadcrumb-downtime-crumb]')].map((node) => ({
    tag: node.tagName.toLowerCase(),
    text: node.textContent.trim(),
  }));
const crumb = (index) => target.querySelector(`[data-breadcrumb-downtime-crumb="${index}"]`);

/** The companion on its `activities` tab, with every mount's context in `mounts`. */
async function mountCompanion() {
  const registry = createManagerExtensionsRegistry();
  const mounts = [];
  registry.publicApi.registerWorldNavProvider(
    downtimeProvider({
      prefix: 'Guild',
      ids: ['activities', 'boards'],
      tab: (id) => ({ breadcrumb: `${id} crumb` }),
      mount: ({ context }) => {
        mounts.push(context);
      },
    })
  );
  mountDowntimeManager([], {}, {}, { managerExtensions: registry });
  worldNavItem('downtime').click();
  await settleRouteExit();
  return mounts;
}

/** Downtime › Boards & people › The Lantern Board › The Beast of Blackwood, recording presses. */
function lanternTrail(context, pressed) {
  return [
    {
      label: 'Boards & people',
      onSelect: () => {
        pressed.push('boards');
        context.navigateToTab('boards');
      },
    },
    {
      label: 'The Lantern Board',
      onSelect: () => {
        pressed.push('board');
      },
    },
    { label: 'The Beast of Blackwood' },
  ];
}

/** Register the trail cases in `manager-mounted.test.js`'s one describe. */
export function registerDowntimeTrailCases() {
  before(async () => {
    ({ Component } = await managerComponents());
  });

  afterEach(async () => {
    const titled = titledIconButtons();
    if (mounted) {
      unmount(mounted);
      mounted = null;
    }
    target?.remove();
    target = null;
    await settleBetweenTests();
    assertNoTitledIconButton(titled);
  });

  it('draws a companion trail with the Manager’s own crumbs, its last one the current page', async () => {
    const mounts = await mountCompanion();
    const trail = lanternTrail(mounts[0], []);
    assert.equal(mounts[0].setRouteChrome({ breadcrumbs: trail }), true);
    await settleDowntimeProvider();
    assert.deepEqual(crumbRows(), [
      { tag: 'button', text: trail[0].label },
      { tag: 'button', text: trail[1].label },
      { tag: 'span', text: trail[2].label },
    ]);
    assert.ok(crumb(2).matches('[data-breadcrumb-downtime-leaf]'), 'the last crumb is the leaf');
    assert.ok(
      !target.querySelector('[data-breadcrumb-downtime-tab]'),
      'the trail names the tab crumb itself'
    );

    const single = { breadcrumb: 'Marn' };
    mounts[0].setRouteChrome(single);
    await settleDowntimeProvider();
    assert.deepEqual(crumbRows(), [], 'a single breadcrumb draws as before');
    assert.equal(
      target.querySelector('[data-breadcrumb-downtime-leaf]').textContent.trim(),
      single.breadcrumb
    );
  });

  it('runs a crumb through the companion’s guard, and its tab move is not asked twice', async () => {
    const mounts = await mountCompanion();
    const pressed = [];
    const asked = [];
    let allow = false;
    mounts[0].onBeforeNavigate(({ reason }) => {
      asked.push(reason);
      return allow;
    });
    mounts[0].setRouteChrome({ breadcrumbs: lanternTrail(mounts[0], pressed) });
    await settleDowntimeProvider();

    crumb(1).click();
    await settleRouteExit();
    assert.deepEqual(pressed, [], 'unsaved work keeps the GM where they are');

    allow = true;
    crumb(1).click();
    await settleRouteExit();
    assert.deepEqual(pressed, ['board']);

    crumb(0).click();
    await settleRouteExit();
    await settleDowntimeProvider();
    assert.deepEqual(pressed, ['board', 'boards']);
    assert.deepEqual(asked, ['crumb', 'crumb', 'crumb'], 'the tab move is part of the crumb');
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'boards');
    assert.deepEqual(crumbRows(), [], 'the trail ended with the mount that set it');
  });

  it('moves focus to the Downtime panel when a pressed crumb leaves the trail', async () => {
    const mounts = await mountCompanion();
    const shorter = () => mounts[0].setRouteChrome({ breadcrumbs: [{ label: 'Boards' }] });
    mounts[0].setRouteChrome({
      breadcrumbs: [{ label: 'Boards', onSelect: shorter }, { label: 'Board' }],
    });
    await settleDowntimeProvider();
    crumb(0).focus();
    crumb(0).click();
    await settleRouteExit();
    await settleDowntimeProvider();
    const active = target.ownerDocument.activeElement;
    assert.equal(active?.id, 'world-downtime-panel-activities');
  });

  it('leaves focus where the companion put it after a crumb', async () => {
    const mounts = await mountCompanion();
    const own = target.ownerDocument.createElement('button');
    own.dataset.companionFocus = '';
    target.querySelector('[data-downtime-extension-panel]').append(own);
    const focusOwn = () => {
      mounts[0].setRouteChrome({ breadcrumbs: [{ label: 'Boards' }] });
      own.focus();
    };
    mounts[0].setRouteChrome({
      breadcrumbs: [{ label: 'Boards', onSelect: focusOwn }, { label: 'Board' }],
    });
    await settleDowntimeProvider();
    crumb(0).focus();
    crumb(0).click();
    await settleRouteExit();
    await settleDowntimeProvider();
    assert.ok(target.ownerDocument.activeElement?.matches('[data-companion-focus]'));
  });

  it('clears the trail when the GM leaves the route', async () => {
    const mounts = await mountCompanion();
    mounts[0].setRouteChrome({ breadcrumbs: lanternTrail(mounts[0], []) });
    await settleDowntimeProvider();
    worldNavItem('parties').click();
    await settleRouteExit();
    worldNavItem('downtime').click();
    await settleRouteExit();
    await settleDowntimeProvider();
    assert.deepEqual(crumbRows(), []);
    assert.ok(Boolean(target.querySelector('[data-breadcrumb-downtime-tab]')));
  });
}
