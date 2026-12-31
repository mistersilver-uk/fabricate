/** The Component Rules inspector's salvage note: result sets for routed, ordered results otherwise. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { componentSalvageSummary } from '../src/ui/svelte/apps/manager/scoped/componentSalvageSummary.js';

import { createKeyedI18n } from './helpers/localizedCopy.js';

const i18n = createKeyedI18n({ fillSlots: true });
const phrase = (key, _fallback, data) => i18n.format(key, data);
const part = (name, data) => phrase(`FABRICATE.Admin.Manager.Component.${name}`, '', data);
const base = { featureEnabled: true, componentEnabled: true, modeLabel: 'Routed by check' };

describe('the inspector’s salvage note', () => {
  it('counts result sets for a routed system and states no DC where none is passed', () => {
    const note = componentSalvageSummary(
      { ...base, routed: true, setCount: 3, resultCount: 0, dc: null },
      phrase
    );
    assert.equal(
      note,
      part('InspectorSalvageNoDc', {
        mode: 'Routed by check',
        results: part('InspectorSalvageSets', { count: 3 }),
      })
    );
  });

  it('states the DC it is given, and the singular set', () => {
    const note = componentSalvageSummary({ ...base, routed: true, setCount: 1, dc: 12 }, phrase);
    assert.equal(
      note,
      part('InspectorSalvageWithDc', {
        mode: 'Routed by check',
        dc: 12,
        results: part('InspectorSalvageSetsOne', { count: 1 }),
      })
    );
  });

  it('counts ordered results for the other modes', () => {
    const note = componentSalvageSummary(
      { ...base, modeLabel: 'Progressive', resultCount: 2, dc: null },
      phrase
    );
    assert.equal(
      note,
      part('InspectorSalvageNoDc', {
        mode: 'Progressive',
        results: part('InspectorSalvageResults', { count: 2 }),
      })
    );
  });
});
