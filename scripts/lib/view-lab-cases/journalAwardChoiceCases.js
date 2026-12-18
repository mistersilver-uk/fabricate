/**
 * The Journal's award face: a finished craft that owes the player a pick of up to two
 * rewards, one already known and so disabled with its reason, at both widths, at the ceiling, under
 * another palette, with nothing claimable, on the Active list, and once settled; and an All-of kit
 * offered as one tile, at both widths, blocked by a retired row, and picked to the ceiling.
 */

import { JOURNAL_SOURCES } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const OWED = Object.freeze({
  tab: 'journal',
  journalCaseState: 'award-choice',
  resultRowState: 'reward-craft',
});
const FACE = '[data-journal-detail] [data-award-face]';
const TILE = (id) => `[data-award-alternative="${id}"] button`;
const PICK = (id) => ({ selector: TILE(id) });

const AWARD_SOURCES = Object.freeze([
  JOURNAL_SOURCES,
  /^src\/ui\/svelte\/apps\/journal\/(?:RunAwardChoice\.svelte|runStateNotice\.js)$/,
  /^src\/ui\/presenters\/(?:awardChoiceRows|runAwardChoiceProjection)\.js$/,
  /^src\/systems\/(?:awardChoiceSettle|journalRunAwardChoice)\.js$/,
]);
const ALL_OF_SOURCES = Object.freeze([
  ...AWARD_SOURCES,
  /^src\/ui\/presenters\/(?:allOfLabel|resultOutputRows)\.js$/,
  /^src\/utils\/choiceGroupShape\.js$/,
]);
const ALL_OF = Object.freeze({ ...OWED, journalCaseState: 'award-choice-all-of' });
/** The kit as one open tile beside the longsword and a lone ingot, the confirm waiting on a pick. */
const ALL_OF_FACE =
  FACE +
  `:has(${TILE('kit')}:not(:disabled)):has(${TILE('ingot')}:not(:disabled))` +
  ':has([data-award-confirm]:disabled)';

/** The face as it opens: a disabled known recipe stating why, and a confirm waiting on a pick. */
const OPEN_STATE =
  `:has(${TILE('known')}:disabled):has([data-requirement-reason="known"])` +
  `:has(${TILE('ingot')}:not(:disabled)):has([data-award-confirm]:disabled)`;
const OPEN_FACE = FACE + OPEN_STATE;

const owedCase = (entry) =>
  playerCase({
    smokeLabels: [],
    reaches: 'beyond',
    query: OWED,
    position: { width: 1240, height: 880 },
    steps: [],
    expectTab: 'journal',
    kinds: ['player', 'journal'],
    sourceMatches: AWARD_SOURCES,
    ...entry,
  });

export function journalAwardChoiceCases() {
  return [
    owedCase({
      id: 'player-journal-award-choice',
      label: 'Player Journal — a finished craft owing a pick of up to two rewards',
      expectSelector:
        '[data-journal-detail]:has([data-journal-award-pending="true"]) [data-award-face]' +
        OPEN_STATE,
      expectCenterHit: TILE('ingot'),
      // The face under another palette, its disabled tile and its reason legible there too.
      themeVariants: ['hearth-herb'],
    }),
    owedCase({
      id: 'player-journal-award-choice-ceiling',
      label: 'Player Journal — the award face with two rewards picked, its ceiling stated',
      steps: [PICK('ingot'), PICK('bounty')],
      expectSelector:
        FACE +
        `:has(${TILE('lore')}:disabled):has(${TILE('bounty')}[aria-pressed="true"])` +
        ':has([data-award-status]:not(:empty)):has([data-award-confirm]:not(:disabled))',
      // A disabled tile still owns its own centre: no overlay sits over the refused pick.
      expectCenterHit: TILE('lore'),
    }),
    owedCase({
      id: 'player-journal-award-choice-narrow',
      label: 'Player Journal — the award face at the narrow Journal width',
      position: { width: 1024, height: 760 },
      // The stacked Journal draws the detail beneath the lists, so the face is scrolled to.
      steps: [{ selector: '[data-award-face]', scroll: true }],
      expectSelector: OPEN_FACE,
      kinds: ['player', 'journal', 'responsive'],
    }),
    owedCase({
      id: 'player-journal-award-choice-forfeit',
      label: 'Player Journal — an owed reward none of whose rewards can be claimed',
      query: { ...OWED, journalCaseState: 'award-choice-forfeit' },
      expectSelector:
        FACE +
        `:has(${TILE('retired')}:disabled):has(${TILE('marks')}:disabled)` +
        `:has(${TILE('known')}:disabled):has([data-award-confirm]:not(:disabled))`,
      expectCenterHit: '[data-award-confirm]',
    }),
    owedCase({
      id: 'player-journal-award-choice-all-of',
      label: 'Player Journal — an owed pick offering an All-of kit as one tile',
      query: ALL_OF,
      sourceMatches: ALL_OF_SOURCES,
      expectSelector: ALL_OF_FACE,
      expectCenterHit: TILE('kit'),
    }),
    owedCase({
      id: 'player-journal-award-choice-all-of-narrow',
      label: 'Player Journal — the All-of kit tile at the narrow Journal width',
      query: ALL_OF,
      sourceMatches: ALL_OF_SOURCES,
      position: { width: 1024, height: 760 },
      steps: [{ selector: '[data-award-face]', scroll: true }],
      expectSelector: ALL_OF_FACE,
      kinds: ['player', 'journal', 'responsive'],
    }),
    owedCase({
      id: 'player-journal-award-choice-all-of-blocked',
      label: 'Player Journal — an All-of kit one of whose rows cannot be claimed',
      query: { ...OWED, journalCaseState: 'award-choice-all-of-blocked' },
      sourceMatches: ALL_OF_SOURCES,
      expectSelector:
        FACE +
        `:has(${TILE('worn-kit')}:disabled):has([data-requirement-reason="worn-kit"])` +
        `:has(${TILE('kit')}:not(:disabled))`,
      expectCenterHit: TILE('worn-kit'),
    }),
    owedCase({
      id: 'player-journal-award-choice-all-of-ceiling',
      label: 'Player Journal — the All-of kit and the longsword picked, the ceiling stated',
      query: ALL_OF,
      sourceMatches: ALL_OF_SOURCES,
      steps: [PICK('kit'), PICK('lore')],
      expectSelector:
        FACE +
        `:has(${TILE('ingot')}:disabled):has(${TILE('kit')}[aria-pressed="true"])` +
        ':has([data-award-status]:not(:empty)):has([data-award-confirm]:not(:disabled))',
      expectCenterHit: TILE('ingot'),
    }),
    owedCase({
      id: 'player-journal-list-award-pending',
      label: 'Player Journal — a finished run owing a reward, listed under Active',
      expectSelector:
        '[data-journal-list="active"] [data-run-id="lab-v1-award-choice"]' +
        ' [data-run-attention="reward"]',
    }),
    owedCase({
      id: 'player-journal-list-award-pending-ended-early',
      label: 'Player Journal — an archived run that failed on step two, still owing a pick',
      // Default visibility: `reward-craft` hides the three-step pattern blade from the player.
      query: { tab: 'journal', journalCaseState: 'award-choice-ended-early' },
      // The rail marks the failed step the run ended on, not the first one, in its failed state.
      // The rail sits beside the card's open button, so the match is on the whole list row.
      expectSelector:
        '[data-journal-list="active"] [data-list-row]' +
        ':has([data-run-id="lab-v1-award-choice-early"]):has([data-run-attention="reward"])' +
        ':has([data-stage-bars-stage="1"] [aria-current="step"])',
    }),
    owedCase({
      id: 'player-journal-award-choice-history',
      label: 'Player Journal — the craft once its reward was claimed',
      query: { ...OWED, journalCaseState: 'award-choice-history' },
      steps: [{ selector: '[data-history-run-id="lab-v1-award-choice-history"]' }],
      expectSelector:
        '[data-journal-detail]:has([data-journal-history-detail])' +
        ':has([data-history-items="produced"] [title="Iron Ingot"]):has([data-journal-fact] i.fa-coins)' +
        ':not(:has([data-award-face]))',
    }),
  ];
}
