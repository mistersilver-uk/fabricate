/**
 * The World rail group reads "Realms & travel" (issue 3205): its row label (also its accessible
 * name), both toggle names and its breadcrumb crumb, from the shipped catalogue and from the
 * fallbacks. "Travel & Realms", the per-system feature name, is a distinct string and stays.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { headerBreadcrumbs } from '../src/ui/svelte/apps/manager/headerBreadcrumbs.js';
import { managerWorldNavItems } from '../src/ui/svelte/apps/manager/managerNavItems.js';

import { SHIPPED_LANG, shippedString } from './helpers/manager/managerLocalization.js';

const LABEL = 'Realms & travel';
const LOCALIZERS = {
  'the shipped catalogue': (key) => shippedString(key),
  'the fallbacks': (_key, fallback) => fallback,
};

function travelGroup(text, expanded) {
  const navRail = { expanded: { worldTravel: expanded }, lockedOpen: {}, toggleGroup: () => {} };
  return managerWorldNavItems({ navRail }, text).find((entry) => entry.id === 'worldTravel');
}

function langValues(node, out = []) {
  for (const value of Object.values(node)) {
    if (typeof value === 'string') out.push(value);
    else if (value && typeof value === 'object') langValues(value, out);
  }
  return out;
}

describe('the World travel group label', () => {
  for (const [source, text] of Object.entries(LOCALIZERS)) {
    it(`reads "${LABEL}" on the row, toggles and crumb from ${source}`, () => {
      assert.equal(travelGroup(text, false).parent.label, LABEL);
      assert.equal(travelGroup(text, false).toggle.label, `Expand ${LABEL}`);
      assert.equal(travelGroup(text, true).toggle.label, `Collapse ${LABEL}`);
      const crumbs = headerBreadcrumbs({
        text,
        header: { title: 'World Travel' },
        currentView: 'world-travel',
        isWorldTravelRoute: true,
        worldTravelTab: 'realms',
      });
      assert.deepEqual(
        crumbs.map((crumb) => crumb.label),
        [text('FABRICATE.Admin.Manager.World.Breadcrumb', 'World'), LABEL, 'Realms']
      );
    });
  }

  it('leaves no bare "Travel" label or "World > Travel" path in the catalogue', () => {
    const values = langValues(SHIPPED_LANG);
    assert.ok(!values.includes('Travel'), 'no string is the bare old label');
    assert.ok(values.every((value) => !/^(Expand|Collapse) Travel$/.test(value)));
    assert.ok(values.every((value) => !value.includes('World > Travel')));
    assert.equal(values.filter((value) => value.includes('World > Realms & travel')).length, 2);
    assert.equal(
      shippedString('FABRICATE.Admin.Manager.Feature.GatheringRealms'),
      'Travel & Realms'
    );
    assert.equal(shippedString('FABRICATE.Admin.Manager.World.TravelTitle'), 'World Travel');
  });
});
