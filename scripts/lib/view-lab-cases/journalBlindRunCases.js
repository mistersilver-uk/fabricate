/**
 * The Journal's in-flight blind gathering run, from both sides of the redaction.
 */

import { JOURNAL_SOURCES } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

/** The Journal's in-flight blind gathering run, from both sides of the redaction. */
export function journalBlindRunCases() {
  // The in-flight blind run seeded by `tests/view-lab/world/labRunStates.js`.
  const card = '.journal-run-card[data-run-id="lab-gathering-blind-waiting"]';
  const shared = {
    reaches: 'beyond',
    smokeLabels: [],
    steps: [
      { selector: card },
      // Assert the selection landed on the gathering run: a mis-click photographs the crafting detail instead.
      {
        selector: '[data-journal-detail][data-run-key*="lab-gathering-blind-waiting"]',
        scroll: true,
      },
    ],
    kinds: ['player', 'journal', 'gathering'],
    sourceMatches: [
      JOURNAL_SOURCES,
      /^src\/ui\/svelte\/stores\/journalStore/,
      // The projection that decides what each viewer is told.
      /^src\/ui\/presenters\/RunJournalBuilder\.js$/,
    ],
  };
  return [
    playerCase({
      ...shared,
      id: 'fabricate-journal-blind-run',
      label: 'Player app — Journal, in-flight blind gathering run (player view)',
      query: { tab: 'journal' },
      // No secret preview, and none of a finished gathering record's facts: no spend, steps or events.
      expectSelector:
        `.journal-view-grid:has(${card})` +
        ':not(:has([data-run-secret-preview], [data-history-spent], [data-history-steps]))' +
        ':not(:has([data-history-items="events"]))',
    }),
    playerCase({
      ...shared,
      id: 'fabricate-journal-blind-run-gm',
      label: 'Player app — Journal, in-flight blind gathering run (GM secret preview)',
      // The player app rendered for a GM.
      query: { tab: 'journal', viewer: 'gm' },
      expectSelector: `${card} [data-run-secret-preview]`,
    }),
  ];
}
