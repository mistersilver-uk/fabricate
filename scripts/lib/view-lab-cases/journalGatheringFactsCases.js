/**
 * The Journal's record of a finished gathering run, with its own facts: what it spent and used
 * up, the events that fired, its tools, its Progressive steps, its Routed target and margin, why
 * it failed, a run Fabricate closed, and the Finished chip of each kind.
 */

import { JOURNAL_SOURCES } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

/** What each persisted state must draw; the detail is the gathering record. */
const GATHERING_FACT_EVIDENCE = Object.freeze({
  // Highest step only: Skipped, Skipped, Reached, then Not reached, and the stamina and node spent.
  steps:
    ':has([data-history-spent])' +
    ':has([data-history-steps] [data-history-step-state="skipped"])' +
    ':has([data-history-steps] [data-history-step-state="reached"])' +
    ':has([data-history-steps] [data-history-step-state="notReached"])' +
    ':not(:has([data-history-steps-voided]))',
  // An event voided the reached step: the note in place of the steps, and the event named.
  event:
    ':has([data-journal-verdict="failed"])' +
    ':has([data-history-steps-voided])' +
    ':has([data-history-items="events"] [data-list-row])' +
    ':not(:has([data-history-steps]))',
  // A failed check: the bait it used up, a broken pick beside an unbroken lantern, net stamina.
  'used-up':
    ':has([data-journal-verdict="failed"])' +
    ':has([data-history-items="used-up"] [data-list-row] ~ [data-list-row])' +
    ':has([data-history-items="tools"] [data-list-row] ~ [data-list-row])' +
    ':has([data-history-spent])',
  // The same with a third, long-named tool that broke: its name wraps and "Broken" stays whole.
  'long-tool':
    ':has([data-history-items="tools"] [data-list-row] ~ [data-list-row] ~ [data-list-row])',
  // A Routed success states its target and margin; the node that came back is left out.
  routed: ':has([data-check-evidence-rows]):has([data-history-spent])',
  // Fabricate closed the run: what its start already spent, and no award steps.
  closed:
    ':has([data-history-items="used-up"] [data-list-row])' +
    ':has([data-history-spent])' +
    ':not(:has([data-history-steps]))',
  // Fabricate closed a run that used nothing up: the stamina its start spent, and nothing else.
  'closed-stamina':
    ':has([data-history-spent])' +
    ':not(:has([data-history-items="used-up"]))' +
    ':not(:has([data-history-steps]))',
  // One finished run of each kind, each chip one word for what it did.
  chips: ':has([data-history-steps])',
});

const BROKEN_TOOL_STATES = new Set(['used-up', 'long-tool']);

const CHIP_LIST =
  ':has(.journal-history-list > [role="listitem"]:nth-child(3) .manager-chip[data-history-outcome="succeeded"])';

/** Sixteen full-window witnesses: eight persisted gathering records at the wide and narrow widths. */
export function journalGatheringFactsCases() {
  return [1280, 1024].flatMap((width) =>
    Object.entries(GATHERING_FACT_EVIDENCE).map(([state, evidence]) =>
      playerCase({
        id: `fabricate-journal-gathering-facts-${state}-${width}`,
        label: `Player Journal — gathering record, ${state.replaceAll('-', ' ')}, at ${width}px`,
        smokeLabels: [],
        reaches: 'beyond',
        query: { tab: 'journal', journalCaseState: `history-data-gathering-${state}` },
        position: { width, height: 880 },
        steps: [
          { selector: `[data-history-run-id="lab-v1-history-data-gathering-${state}"]` },
          // The stacked layout draws the record below the lists; the chips are the lists' own.
          ...(width === 1024 && state !== 'chips'
            ? [{ selector: '[data-journal-detail]', scroll: true }]
            : []),
        ],
        expectTab: 'journal',
        expectSelector:
          state === 'chips'
            ? `.journal-view-grid${CHIP_LIST} [data-journal-detail]${evidence}`
            : `[data-journal-detail]${evidence}`,
        // A broken tool's "Broken" reads whole beside its wrapped name, inside its card.
        ...(BROKEN_TOOL_STATES.has(state) && {
          expectLayout: {
            containerSelector: '[data-journal-detail]',
            wholeWords: {
              selector: '[data-history-items="tools"] .fabricate-list-row-detail',
              within: '[data-list-row]',
            },
          },
        }),
        kinds: ['player', 'journal', 'gathering', ...(width === 1024 ? ['responsive'] : [])],
        sourceMatches: [
          JOURNAL_SOURCES,
          /^src\/ui\/presenters\/gatheringRunFacts\.js$/,
          /^src\/ui\/svelte\/apps\/journal\/(?:gatheringHistoryFacts\.js|GatheringHistorySteps\.svelte)$/,
        ],
      })
    )
  );
}
