/**
 * Paired worlds with the same triggers and the same roll, differing only in the GM-only margin
 * fact, so one world's triggers fire and the other's do not. A player receives the same listing,
 * run records, Journal rows, hooks and responses from both, apart from their own stamina, and
 * chat differs only by the net stamina: no fired id, trigger effect or pool plan reaches them.
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { assertSameView, playerView } from './helpers/gatheringPlayerView.js';

afterEach(() => {
  delete globalThis.ChatMessage;
});

const SECRET_ID = 'trigger-secret-fired';
const MARGIN = { type: 'margin', operator: '>=', value: 0 };
const trigger = (effects) => ({
  id: SECRET_ID,
  condition: MARGIN,
  outcome: 'none',
  breakTools: false,
  ...effects,
});
const FIRES = { dcMargin: 1, appliedModifier: 0 };
const MISSES = { dcMargin: -12, appliedModifier: 0 };
const BOTH = trigger({ stamina: { mode: 'change', amount: 2 }, depletesNode: true });
const STAMINA = trigger({ stamina: { mode: 'refundAll' } });
// What settlement computes; a targeted run's start snapshot holds the authored triggers by design.
const RUNTIME_WORDS = ['triggerEffects', 'firedIds', 'staminaChange', 'forceEventIds'];
// An opaque blind run keeps its snapshot GM-only, so its authored triggers stay there too.
const AUTHORED_WORDS = [SECRET_ID, 'refundAll', 'depletesNode'];

// Both worlds settle a refund under the same policy; only its amount, the player's own, differs.
const POLICY = { failureStamina: 'half' };
/** One view at a time: each run's chat is caught on the shared ChatMessage seam. */
async function views(options) {
  const fired = await playerView({ policy: POLICY, ...options, triggerFacts: FIRES });
  return [fired, await playerView({ policy: POLICY, ...options, triggerFacts: MISSES })];
}

function assertNothingPrivate(view, words) {
  const text = JSON.stringify(view);
  for (const word of words) assert.ok(!text.includes(word), `a player received ${word}`);
}

test('an opaque blind run shows a player only the net stamina its triggers cost', async () => {
  const options = { depletionTiming: 'onSuccess', triggers: [BOTH] };
  const [fired, missed] = await views(options);
  assertSameView(fired, missed);
  assert.notEqual(fired.after.chat[0], missed.after.chat[0], 'the net stamina does differ');
  for (const view of [fired, missed])
    assertNothingPrivate(view, [...RUNTIME_WORDS, ...AUTHORED_WORDS]);
});

test('a targeted run tells a player nothing of which trigger fired', async () => {
  const [fired, missed] = await views({ selectionMode: 'targeted', triggers: [STAMINA] });
  assertSameView(fired, missed);
  assert.notEqual(fired.after.chat[0], missed.after.chat[0], 'the net stamina does differ');
  for (const view of [fired, missed]) assertNothingPrivate(view, RUNTIME_WORDS);
});

/** Every refund effect in `value`, wherever the response nests its journal. */
function refundEffects(value, found = []) {
  if (Array.isArray(value)) for (const entry of value) refundEffects(entry, found);
  else if (value && typeof value === 'object') {
    if (value.effectId === 'refund') found.push(value);
    for (const entry of Object.values(value)) refundEffects(entry, found);
  }
  return found;
}

test("a player's journal plan for the refund is its signed amount alone", async () => {
  for (const triggers of [[BOTH], [STAMINA]]) {
    for (const selectionMode of ['blind', 'targeted']) {
      const view = await playerView({
        policy: POLICY,
        selectionMode,
        triggers,
        triggerFacts: FIRES,
      });
      const plans = refundEffects(view.after.response).map((effect) => effect.planned);
      assert.ok(plans.length > 0, 'the response carries the refund');
      for (const planned of plans) assert.deepEqual(Object.keys(planned), ['amount']);
    }
  }
});

const QUAKE = { id: 'event-quake', name: 'Quake', dropRate: 50, enabled: true };
const FORCES = trigger({ forceEventId: QUAKE.id });

// One world's d100 misses the event and its trigger forces it; the other's rolls it in and its
// trigger misses. A blind run's player must not tell the two apart.
test('an opaque blind run shows a forced event exactly as a rolled one', async () => {
  const options = { policy: POLICY, events: [QUAKE], triggers: [FORCES] };
  const forced = await playerView({ ...options, rolls: [1], triggerFacts: FIRES });
  const rolled = await playerView({ ...options, rolls: [99], triggerFacts: MISSES });
  assertSameView(forced, rolled);
  assert.equal(forced.after.chat[0], rolled.after.chat[0], 'the same card');
  for (const view of [forced, rolled]) assertNothingPrivate(view, ['"forced"', ...AUTHORED_WORDS]);
});

test('a targeted run tells a player of a forced event but never that it was forced', async () => {
  const options = {
    policy: POLICY,
    selectionMode: 'targeted',
    events: [QUAKE],
    triggers: [FORCES],
  };
  const view = await playerView({ ...options, rolls: [1], triggerFacts: FIRES });
  const rolled = await playerView({ ...options, rolls: [99], triggerFacts: MISSES });
  const { runs, ...received } = view.after;
  assertNothingPrivate(received, ['"forced"']);
  const published = received.hooks.filter(([, payload]) => payload.event?.id === QUAKE.id);
  assert.equal(published.length, 1, 'the event hook was published, without the mark');
  assert.deepEqual(received.journal, rolled.after.journal, 'the Journal draws it as a rolled one');
  assert.deepEqual(received.chat, rolled.after.chat, 'and so does the chat card');
  const told = received.response.checkResult.events;
  assert.deepEqual(
    told.map(({ id, roll }) => [id, roll]),
    [[QUAKE.id, undefined]],
    'the event is told, without its roll'
  );
  const [stored] = runs.history;
  assert.deepEqual(
    stored.checkResult.events.map(({ id, forced, roll }) => [id, forced, roll]),
    [[QUAKE.id, true, null]],
    "the run's record keeps both marks"
  );
});

// d100's triggers read the face, which is public; which trigger fired is not. A targeted row
// shows its shift beside its throw, as it shows its modifier; a blind run shows neither.
test('a d100 run tells a player its face but never which trigger fired', async () => {
  const face = { type: 'd100Face', operator: '>=', value: 95 };
  const d100Trigger = { ...BOTH, condition: face, dropChanceShift: 5 };
  const check = { d100: { checkBreakage: { triggers: [d100Trigger] } } };
  for (const selectionMode of ['blind', 'targeted']) {
    const options = { policy: POLICY, selectionMode, mode: 'd100', check };
    const fired = await playerView({ ...options, rolls: [96] });
    const missed = await playerView({ ...options, rolls: [94] });
    assert.notEqual(fired.after.chat[0], missed.after.chat[0], 'the trigger did fire');
    // A targeted run's start snapshot keeps the authored list, as on every check slot.
    const authored = selectionMode === 'blind' ? ['dropChanceShift', ...AUTHORED_WORDS] : [];
    assertNothingPrivate(fired, [...RUNTIME_WORDS, ...authored]);
    assert.ok(fired.after.hooks.length > 0, 'the hooks were published, so the check above bites');
    if (selectionMode === 'targeted') {
      const rows = fired.after.response.checkResult.itemRows;
      assert.deepEqual(
        rows.map((row) => row.dropChanceShift),
        [5],
        'a targeted row shows its shift'
      );
    }
  }
});
