/**
 * The gathering result card through the engine's own lookup (#3883 P3b). `localizeGathering` is
 * Foundry's `game.i18n.format`, which fills every `{slot}` it is not given with `undefined`, so each
 * line with a slot must hand its values over with its key. Each test reads the real `lang/en.json`
 * through a lookup that formats as Foundry's does, and expects the whole filled sentence.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { buildGatheringChatContent } from '../src/ui/presenters/GatheringChatCard.js';

const EN = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));

/** The text `key` names in en.json, or the key itself, as Foundry's localize returns it. */
function text(key) {
  const found = key.split('.').reduce((node, part) => node?.[part], EN);
  return typeof found === 'string' ? found : key;
}

/** Foundry's `format`: every `{slot}` replaced from `data`, a missing one by `undefined`. */
const foundryFormat = (key, data = {}) =>
  text(key).replaceAll(/\{[^}]+\}/g, (slot) => String(data[slot.slice(1, -1)]));

/** The sentence `key` reads with every slot filled from `values`, as the card should draw it. */
const filled = (key, values) =>
  text(key).replaceAll(/\{(\w+)\}/g, (slot, name) => String(values[name] ?? slot));

/** The card's text, its markup stripped, as a reader sees it. */
const cardText = (model) =>
  buildGatheringChatContent(model, foundryFormat)
    .replaceAll(/<[^>]+>/g, ' ')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&');

const failedBy = (cause) => ({ status: 'failed', facts: { cause, steps: null, usedUp: [] } });

const UNFILLED = /undefined|\{\w+\}/;

test('each reason with a name or a face reads whole through Foundry’s format', () => {
  const cases = [
    [{ code: 'event', events: ['Rockfall'] }, 'Event', { event: 'Rockfall' }],
    [{ code: 'routedOutcome', outcome: 'Thin vein' }, 'RoutedOutcome', { outcome: 'Thin vein' }],
    [{ code: 'trigger', face: 7 }, 'D100Trigger', { face: 7 }],
    [{ code: 'd100Below', face: 12, below: 20 }, 'D100Below', { face: 12, below: 20 }],
  ];
  for (const [cause, key, values] of cases) {
    const read = cardText(failedBy(cause));
    const sentence = filled(`FABRICATE.Chat.GatherReason.${key}`, values);
    assert.equal(read.includes(sentence), true, `${key} reads its whole sentence`);
    assert.equal(UNFILLED.test(read), false, `${key} leaves no slot`);
  }
});

test('the steps line reads whole through Foundry’s format, one step or several', () => {
  for (const [total, key] of [
    [1, 'FABRICATE.Chat.GatherStepAwarded'],
    [3, 'FABRICATE.Chat.GatherStepsAwarded'],
  ]) {
    const read = cardText({
      status: 'succeeded',
      facts: { cause: null, steps: { awarded: 1, total }, usedUp: [] },
    });
    assert.equal(read.includes(filled(key, { n: 1, m: total })), true, `${total} step(s)`);
    assert.equal(UNFILLED.test(read), false, `${total} step(s) leave no slot`);
  }
});

test('a rolled credit and a repeated complication read whole through Foundry’s format', () => {
  const complication = { name: 'Cave-in', description: '', severity: 'minor', componentName: '' };
  const read = cardText({
    status: 'succeeded',
    currency: [{ unit: 'gp', amount: 3, rolled: { formula: '1d4', total: 3 } }],
    complications: [
      { ...complication, position: 1 },
      { ...complication, position: 2 },
    ],
  });
  const rolled = filled('FABRICATE.Chat.RolledAmount', { formula: '1d4', total: 3 });
  assert.equal(read.includes(rolled), true, 'the roll');
  assert.equal(
    read.includes(filled('FABRICATE.Chat.ComplicationResult', { position: 2 })),
    true,
    'the position'
  );
  assert.equal(UNFILLED.test(read), false, 'no slot left');
});
