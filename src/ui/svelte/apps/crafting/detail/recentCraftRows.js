import { formatDurationHMS, formatRelativeWorldTime } from '../../../util/formatDuration.js';

/** Each outcome's glyph, ink, the word a failure or cancellation says, and what it reads as with nothing made. */
const OUTCOMES = Object.freeze({
  succeeded: {
    icon: 'fa-circle-check',
    ink: 'success',
    word: null,
    status: 'FABRICATE.App.Journal.Status.succeeded',
    empty: 'FABRICATE.App.Crafting.Detail.Recent.NothingRecorded',
  },
  failed: {
    icon: 'fa-circle-xmark',
    ink: 'danger',
    word: {
      key: 'FABRICATE.App.Crafting.Detail.Recent.Failed',
      tone: 'danger',
    },
    status: 'FABRICATE.App.Journal.Status.failed',
    empty: 'FABRICATE.App.Crafting.Detail.Recent.NothingMade',
  },
  cancelled: {
    icon: 'fa-ban',
    ink: 'neutral',
    word: {
      key: 'FABRICATE.App.Crafting.Detail.Recent.Cancelled',
      tone: 'neutral',
    },
    status: 'FABRICATE.App.Journal.Status.cancelled',
    empty: 'FABRICATE.App.Crafting.Detail.Recent.NothingMade',
  },
});
// A status this card has no word for reads as unknown, never as a success.
const UNKNOWN = Object.freeze({
  icon: 'fa-circle-question',
  ink: 'neutral',
  word: null,
  empty: 'FABRICATE.App.Journal.Status.unknown',
  status: 'FABRICATE.App.Journal.Status.unknown',
});
const UNDER_WAY = { icon: 'fa-hourglass-half', ink: 'info' };
const REWARD = { icon: 'fa-gift', ink: 'info' };

const UNKNOWN_NAME = 'FABRICATE.Labels.UnknownItem';
const QUANTITY = 'FABRICATE.App.Journal.Quantity';

/** What a craft under way is waiting on, in the Journal's words; a time gate reads as the prototype does. */
function waitText(wait, { localize, now }) {
  switch (wait?.kind) {
    case 'attention': {
      return localize(wait.labelKey, wait.data);
    }
    case 'paused': {
      return localize('FABRICATE.App.Journal.Status.paused');
    }
    case 'gate': {
      if (!Number.isFinite(now)) return '';
      if (wait.availableAt > now) {
        const time = formatDurationHMS(wait.availableAt - now, localize);
        return localize('FABRICATE.App.Crafting.Detail.Recent.ReadyIn', { time });
      }
      return localize(
        wait.finalStep
          ? 'FABRICATE.App.Journal.Countdown.ReadyToFinish'
          : 'FABRICATE.App.Journal.Countdown.ReadyToContinue'
      );
    }
    default: {
      return '';
    }
  }
}

function madeText(craft, localize) {
  return craft.made
    .map((item) => {
      const name = item.name || localize(UNKNOWN_NAME);
      return item.quantity === null ? name : `${name} ${localize(QUANTITY, { n: item.quantity })}`;
    })
    .join(', ');
}

/** The row's glyph, ink, text, outcome word and right-hand words for one craft. */
function faceOf(craft, { localize, now, timeLabels, secondsPerDay }) {
  if (craft.outcome === 'underWay') {
    return {
      ...UNDER_WAY,
      text: localize('FABRICATE.App.Crafting.Detail.Recent.UnderWay'),
      when: waitText(craft.wait, { localize, now }),
    };
  }
  const outcome = OUTCOMES[craft.outcome] ?? UNKNOWN;
  const made = madeText(craft, localize);
  const reward = craft.rewardPending === true;
  const label = reward
    ? [made, localize('FABRICATE.App.Crafting.Detail.Recent.RewardToChoose')]
        .filter(Boolean)
        .join(', ')
    : craft.withheld === true
      ? localize(outcome.status)
      : made || localize(outcome.empty);
  return {
    ...(reward ? REWARD : outcome),
    text: label,
    // No time is better than a wrong one: a missing finish or clock would read as day zero.
    when:
      Number.isFinite(craft.finishedAt) && Number.isFinite(now)
        ? formatRelativeWorldTime(craft.finishedAt, now, { secondsPerDay, labels: timeLabels })
        : '',
    word: reward || craft.withheld === true ? null : outcome.word,
  };
}

/**
 * `LogList` entries for a recipe's recent crafts: what was made, with amounts, the outcome's name
 * for a recipe routed by a check, and the finish time as the Journal words it.
 *
 * @param {object[]} crafts The hydrated `recentCrafts`.
 * @param {{ localize: (key: string, data?: object) => string, now?: number|null, secondsPerDay?: number }} context
 */
export function recentCraftRows(crafts, { localize, now = null, secondsPerDay = 86_400 }) {
  const timeLabels = {
    today: localize('FABRICATE.App.Journal.RelativeTime.Today'),
    yesterday: localize('FABRICATE.App.Journal.RelativeTime.Yesterday'),
    daysAgo: (days) => localize('FABRICATE.App.Journal.RelativeTime.DaysAgo', { days }),
  };
  return (Array.isArray(crafts) ? crafts : []).map((craft, index) => {
    const face = faceOf(craft, { localize, now, timeLabels, secondsPerDay });
    return {
      key: craft.runId || String(index),
      text: face.text,
      icon: face.icon,
      ink: face.ink,
      when: face.when,
      ...(craft.tier && { sub: craft.tier }),
      ...(face.word && {
        outcome: {
          label: localize(face.word.key),
          tone: face.word.tone,
          props: { 'data-recent-craft-outcome': craft.outcome },
        },
      }),
      props: { 'data-recent-craft-run': craft.runId, 'data-recent-craft-state': craft.outcome },
    };
  });
}
