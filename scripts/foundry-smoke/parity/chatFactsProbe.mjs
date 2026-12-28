/**
 * The run facts drawn on the newest gathering result card posted since a row captured the chat
 * log: its reason's cause code, its Routed outcome, the steps it says were awarded, what it lists
 * as consumed and as broken tools, whether it says nothing was brought back or that a reward is
 * still to be picked, and whether its text holds an unfilled slot. Rows GA65, GA96, GA106, GA129
 * and GA146 read it after their attempt.
 */

/** In-page, self-contained: the facts of the newest gathering card not in `messageIds`. */
export function chatFactsOf({ messageIds = [] }) {
  const known = new Set(messageIds);
  const cards = game.messages.contents.filter(
    (message) =>
      !known.has(message.id) && String(message.content ?? '').includes('fabricate-gather-chat')
  );
  const message = cards.at(-1) ?? null;
  if (!message) return { found: false, cards: 0 };
  const doc = new DOMParser().parseFromString(String(message.content), 'text/html');
  const root = doc.querySelector('.fabricate-gather-chat');
  // A message that names the class only in its text holds no card to read.
  if (!root) return { found: false, cards: cards.length };
  const labels = (section) =>
    [...root.querySelectorAll(`.${section} .fabricate-gather-chat__label`)].map((label) =>
      label.textContent.trim()
    );
  const failed = root.classList.contains('fabricate-gather-chat--failure');
  const steps = root.querySelector('[data-gather-chat-steps]')?.textContent ?? null;
  return {
    found: true,
    cards: cards.length,
    failed,
    reason: root.querySelector('[data-gather-chat-reason]')?.dataset.gatherChatReason ?? null,
    outcome: root.querySelector('.fabricate-gather-chat__result')?.textContent.trim() ?? null,
    steps: steps === null ? null : (steps.match(/\d+/g) ?? []).map(Number),
    consumed: labels('fabricate-gather-chat__section--consumed'),
    brokenTools: labels('fabricate-gather-chat__section--tools').length,
    nothingBack: failed && Boolean(root.querySelector('.fabricate-gather-chat__section--empty')),
    awardPending: Boolean(root.querySelector('[data-reward-kind="awardChoice"]')),
    // A slot Foundry's format was not given reads "undefined"; one a lookup left reads "{name}".
    unfilled: /\bundefined\b|\{\w+\}/.test(root.textContent),
  };
}

/** Whether a card read by {@link chatFactsOf} draws none of the run's own facts. */
export function drawsNoRunFacts(card) {
  return (
    card?.found === true &&
    card.reason === null &&
    card.outcome === null &&
    card.steps === null &&
    card.consumed.length === 0 &&
    card.nothingBack === false
  );
}
