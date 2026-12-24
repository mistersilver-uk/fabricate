/**
 * Gathering settings' system snapshot rail, in each headline state: ready, needs attention (every
 * environment off, or no task yet), blocked (the check off in a mode that rolls it), a world not
 * yet upgraded, stamina and nodes on with exhausted pools, the party realm with travel on, and the
 * stacked 1000x720 window, scrolled to the rail beneath the main column, which then leaves its
 * headline to the Readiness tab.
 */

import { managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\/(?:GatheringSystemSnapshot\.svelte|GatheringSnapshotHeadline\.svelte|gatheringSystemSnapshot\.js|gatheringSystemCounts\.js)$/,
  /^src\/ui\/svelte\/stores\/gatheringWorldSeam\.js$/,
  /^src\/systems\/gatheringModeValidation\.js$/,
]);

const SETTINGS = ['Gathering', { selector: '#manager-gathering-nav-settings' }];
const HEADLINE = (tone) =>
  `.fabricate-manager [data-gathering-snapshot] [data-gathering-snapshot-headline="${tone}"]`;

function snapshotCase({ id, label, query, tone, end = [], ...rest }) {
  return managerCase({
    id,
    label: `Manager — Gathering settings system snapshot: ${label}`,
    // Beyond the smoke: no smoke world stores a system mode yet.
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', ...query },
    steps: [...SETTINGS, ...end],
    expectView: 'environments',
    expectSelector: HEADLINE(tone),
    kinds: ['manager', 'environments'],
    sourceMatches: SOURCES,
    ...rest,
  });
}

export const CASES = Object.freeze([
  snapshotCase({
    id: 'manager-gathering-settings-snapshot-ready',
    label: 'Ready to run, with the findings worth a look counted',
    query: { gatheringSystemMode: 'd100' },
    tone: 'success',
  }),
  snapshotCase({
    id: 'manager-gathering-settings-snapshot-attention',
    label: 'Needs attention, every environment switched off',
    query: { gatheringSystemMode: 'd100-idle' },
    tone: 'warning',
  }),
  snapshotCase({
    id: 'manager-gathering-settings-snapshot-no-tasks',
    label: 'Needs attention, a system with no gathering task yet',
    query: { gatheringSystemMode: 'd100-empty' },
    tone: 'warning',
  }),
  snapshotCase({
    id: 'manager-gathering-settings-snapshot-blocked',
    label: 'Blocked by the gathering check being off, one task switched off',
    query: { gatheringSystemMode: 'routed-check-off' },
    tone: 'danger',
  }),
  snapshotCase({
    id: 'manager-gathering-settings-snapshot-not-upgraded',
    label: 'a world not yet upgraded: no mode, nothing to gather',
    query: { gatheringNotUpgraded: '1' },
    tone: 'warning',
  }),
  snapshotCase({
    id: 'manager-gathering-settings-snapshot-economy',
    label: 'stamina and resource nodes on, two never-regenerating pools exhausted',
    query: { gatheringSystemMode: 'd100-economy' },
    tone: 'success',
  }),
  snapshotCase({
    id: 'manager-gathering-settings-snapshot-realms',
    label: 'the party realm, with realms and travel on',
    query: { gatheringSystemMode: 'd100-realms' },
    tone: 'success',
  }),
  snapshotCase({
    id: 'manager-gathering-settings-snapshot-narrow',
    label: 'the stacked 1000x720 window, scrolled to the rail, its headline above the tabs instead',
    query: { gatheringSystemMode: 'routed-check-off' },
    tone: 'danger',
    end: [{ selector: '.fabricate-manager [data-gathering-snapshot]', scroll: true }],
    position: Object.freeze({ width: 1000, height: 720 }),
    // The rail's own headline is hidden at this width, so the shown counts mark the rail.
    expectSelector:
      '.fabricate-manager [data-gathering-snapshot] [data-gathering-snapshot-count="mode"]',
  }),
]);
