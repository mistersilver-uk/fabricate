import { formatRelativeWorldTime } from '../../../util/formatDuration.js';

/** Each outcome's glyph, ink, the word a failure or cancellation says, and what it reads as with nothing made. */
const OUTCOMES = Object.freeze({
  succeeded: {
    icon: 'fa-circle-check',
    ink: 'success',
    word: null,
    empty: 'FABRICATE.App.Crafting.Detail.Recent.NothingRecorded',
  },
  failed: {
    icon: 'fa-circle-xmark',
    ink: 'danger',
    word: {
      key: 'FABRICATE.App.Crafting.Detail.Recent.Failed',
      tone: 'danger',
      icon: 'fa-circle-xmark',
    },
    empty: 'FABRICATE.App.Crafting.Detail.Recent.NothingMade',
  },
  cancelled: {
    icon: 'fa-ban',
    ink: 'neutral',
    word: {
      key: 'FABRICATE.App.Crafting.Detail.Recent.Cancelled',
      tone: 'neutral',
      icon: 'fa-ban',
    },
    empty: 'FABRICATE.App.Crafting.Detail.Recent.NothingMade',
  },
});

const UNKNOWN_NAME = 'FABRICATE.Labels.UnknownItem';
const QUANTITY = 'FABRICATE.App.Journal.Quantity';

/**
 * `LogList` entries for a recipe's recent crafts: what was made, with amounts, and the finish
 * time as the Journal words it.
 *
 * @param {Array<{ runId: string, outcome: string, made: Array<{ name: string, quantity: number|null }>,
 *   finishedAt: number|null }>} crafts
 * @param {{ localize: (key: string, data?: object) => string, now?: number|null, secondsPerDay?: number }} context
 */
export function recentCraftRows(crafts, { localize, now = null, secondsPerDay = 86400 }) {
  const labels = {
    today: localize('FABRICATE.App.Journal.RelativeTime.Today'),
    yesterday: localize('FABRICATE.App.Journal.RelativeTime.Yesterday'),
    daysAgo: (days) => localize('FABRICATE.App.Journal.RelativeTime.DaysAgo', { days }),
  };
  return (Array.isArray(crafts) ? crafts : []).map((craft, index) => {
    const outcome = OUTCOMES[craft.outcome] ?? OUTCOMES.succeeded;
    const parts = craft.made.map((item) => {
      const name = item.name || localize(UNKNOWN_NAME);
      return item.quantity === null ? name : `${name} ${localize(QUANTITY, { n: item.quantity })}`;
    });
    return {
      key: craft.runId || String(index),
      text: parts.length > 0 ? parts.join(', ') : localize(outcome.empty),
      icon: outcome.icon,
      ink: outcome.ink,
      when: formatRelativeWorldTime(craft.finishedAt, now, { secondsPerDay, labels }),
      ...(outcome.word && {
        outcome: {
          icon: outcome.word.icon,
          label: localize(outcome.word.key),
          tone: outcome.word.tone,
          props: { 'data-recent-craft-outcome': craft.outcome },
        },
      }),
      props: { 'data-recent-craft-run': craft.runId },
    };
  });
}
