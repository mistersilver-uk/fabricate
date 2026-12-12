/** The Checks simulator's rolled readout read off a mounted tree, as a GM sees it. */
import { localized } from './localizedCopy.js';

const textOf = (node) => node?.textContent.trim() ?? null;

/**
 * Every part of the rolled readout: the medallion's number and caption, the breakdown, the total,
 * the target line and its margin kind, the card's tone, title and detail, the note, and each
 * "What happens" row as `[id, label, meta]`. A part that does not render reads `null`.
 */
export function readReadout(root) {
  const find = (selector) => root.querySelector(selector);
  const line = find('[data-checks-simulator-margin]');
  const card = find('[data-checks-simulator-band]');
  const note = card?.querySelector('[data-checks-simulator-note]');
  return {
    medallion: [
      textOf(find('[data-checks-simulator-medallion] strong')),
      textOf(find('[data-checks-simulator-medallion-caption]')),
    ],
    breakdown: textOf(find('[data-checks-simulator-breakdown]')),
    total: textOf(find('[data-checks-simulator-total]')),
    line: line ? [textOf(line), line.dataset.checksSimulatorMargin] : null,
    card: card
      ? [
          card.dataset.checksSimulatorBand,
          textOf(card.querySelector('[data-checks-simulator-band-name]')),
          textOf(card.querySelector('[data-checks-simulator-band-detail]')),
        ]
      : null,
    note: note ? [note.dataset.checksSimulatorNote, textOf(note)] : null,
    rows: [...root.querySelectorAll('[data-checks-simulator-fact]')].map((row) => [
      row.dataset.checksSimulatorFact,
      textOf(row.querySelector('strong')),
      textOf(row.querySelector('[data-checks-simulator-fact-meta]')) ?? '',
    ]),
  };
}

/** The margin note a roll-under, character value and count check always carry, by key. */
const marginNote = (kind) => [
  'margin',
  localized(`FABRICATE.Admin.Manager.Checks.Simulator.NoteMargin${kind}`),
];

/** The margin notes under the keyed stand-in, one per kind. */
export const MARGIN_NOTES = Object.freeze({
  under: marginNote('Under'),
  over: marginNote('Over'),
  count: marginNote('Count'),
});

/** A roll-total trigger that fires on every roll and forces `outcome`. */
export const forceTrigger = (outcome) => ({
  id: `force-${outcome}`,
  condition: { type: 'rollTotal', operator: '>=', value: -1000 },
  outcome,
  breakTools: false,
});
