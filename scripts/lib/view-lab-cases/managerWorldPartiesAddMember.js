/**
 * World scope: the add-member panel open on a party card, at the full and the stacked width.
 */

import { managerCase } from './caseFactories.js';

const OPEN_ADD = '[data-manager-party-add-open="lab-party"]';

/** The Ashfall Company's card with its add panel open and candidates listed. */
function addMemberCase({ width, ...entry }) {
  return managerCase({
    smokeLabels: [],
    reaches: 'beyond',
    query: { system: 'lab-smithing' },
    steps: [{ selector: '#manager-world-nav-parties', press: 'Enter' }, { selector: OPEN_ADD }],
    expectView: 'world',
    expectSelector: '[data-manager-party-add]:has([data-manager-party-candidate])',
    position: { width, height: 900 },
    kinds: ['manager', 'environments', 'world'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/Gathering(PartiesTab)\.svelte$/,
      /^src\/ui\/svelte\/apps\/manager\/Party/,
    ],
    ...entry,
  });
}

export const CASES = Object.freeze([
  addMemberCase({
    id: 'manager-world-parties-add-member-open',
    label: 'Manager — World Parties add-member panel open',
    width: 1330,
  }),
  addMemberCase({
    id: 'manager-world-parties-add-member-open-680',
    label: 'Manager — World Parties add-member panel open at 680px',
    // Only the window is narrow, so the card stacks by its container.
    width: 680,
    kinds: ['manager', 'environments', 'world', 'responsive'],
  }),
]);
