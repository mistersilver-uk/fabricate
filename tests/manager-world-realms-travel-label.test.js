/**
 * The World rail group's label: its row (also its accessible name), both toggle names and its
 * breadcrumb crumb each come from their own key, and the fallbacks the code carries match the
 * shipped catalogue.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { headerBreadcrumbs } from '../src/ui/svelte/apps/manager/headerBreadcrumbs.js';
import { managerWorldNavItems } from '../src/ui/svelte/apps/manager/managerNavItems.js';

import { createKeyedI18n, localized } from './helpers/localizedCopy.js';
import { shippedString } from './helpers/manager/managerLocalization.js';

const WORLD = 'FABRICATE.Admin.Manager.World';
const keyed = createKeyedI18n();
const LOCALIZERS = {
  'the keyed catalogue': (key) => keyed.localize(key),
  'the shipped catalogue': (key) => shippedString(key),
  'the fallbacks': (_key, fallback) => fallback,
};

function travelGroup(text, expanded) {
  const navRail = { expanded: { worldTravel: expanded }, lockedOpen: {}, toggleGroup: () => {} };
  return managerWorldNavItems({ navRail }, text).find((entry) => entry.id === 'worldTravel');
}

function crumbLabels(text) {
  return headerBreadcrumbs({
    text,
    header: { title: 'World Travel' },
    currentView: 'world-travel',
    isWorldTravelRoute: true,
    worldTravelTab: 'realms',
  }).map((crumb) => crumb.label);
}

describe('the World travel group label', () => {
  it('names the row, both toggles and the crumb by their own keys', () => {
    const text = LOCALIZERS['the keyed catalogue'];
    assert.equal(travelGroup(text, false).parent.label, localized(`${WORLD}.TravelNav`));
    assert.equal(travelGroup(text, false).toggle.label, localized(`${WORLD}.ExpandTravel`));
    assert.equal(travelGroup(text, true).toggle.label, localized(`${WORLD}.CollapseTravel`));
    assert.deepEqual(crumbLabels(text), [
      localized(`${WORLD}.Breadcrumb`),
      localized(`${WORLD}.TravelNav`),
      localized('FABRICATE.Admin.Manager.Travel.Tabs.Realms'),
    ]);
  });

  it('keeps the per-system feature name and the travel title as their own keys', () => {
    for (const key of ['FABRICATE.Admin.Manager.Feature.GatheringRealms', `${WORLD}.TravelTitle`]) {
      assert.doesNotThrow(() => localized(key), key);
    }
  });

  it('carries fallbacks that match the shipped catalogue on the row, toggles and crumb', () => {
    const answers = (text) => [
      travelGroup(text, false).parent.label,
      travelGroup(text, false).toggle.label,
      travelGroup(text, true).toggle.label,
      ...crumbLabels(text),
    ];
    assert.deepEqual(
      answers(LOCALIZERS['the fallbacks']),
      answers(LOCALIZERS['the shipped catalogue'])
    );
  });
});
