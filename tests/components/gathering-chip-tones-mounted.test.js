/**
 * The tone each player gathering danger chip is drawn in, at every call site: deadly is danger,
 * hazardous warning, safe the neutral chip everywhere, and a free-form label the default chip.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const GATHERING = 'src/ui/svelte/apps/gathering/';

/** Every relative import `path` reaches, as repo-relative paths. */
function closureOf(path, seen = new Set()) {
  if (seen.has(path)) return seen;
  seen.add(path);
  const source = readFileSync(resolve(repoRoot, path), 'utf8');
  for (const [, from] of source.matchAll(/from\s+'(\.[^']+)'/g)) {
    closureOf(
      relative(repoRoot, resolve(repoRoot, dirname(path), from)).replaceAll('\\', '/'),
      seen
    );
  }
  return seen;
}

function harnessOf(name) {
  const componentPath = `${GATHERING}${name}.svelte`;
  const reached = [...closureOf(componentPath), ...FOUNDRY_BRIDGE_RAW_MODULES];
  const unique = [...new Set(reached)];
  return createMountedComponentHarness({
    repoRoot,
    tmpPrefix: 'fabricate-gathering-tones-',
    rawModules: unique.filter((path) => path.endsWith('.js') && !path.endsWith('.svelte.js')),
    runeModules: unique.filter((path) => path.endsWith('.svelte.js')),
    compiledModules: unique.filter((path) => path.endsWith('.svelte')),
    componentPath,
  });
}

const TONES = [
  ['deadly', 'is-danger'],
  ['hazardous', 'is-warning'],
  ['safe', 'is-neutral'],
];
const TONE_CLASSES = ['is-danger', 'is-warning', 'is-neutral', 'is-positive'];
const toneOf = (chip) => TONE_CLASSES.filter((name) => chip.classList.contains(name));

/** Mount `props` and answer the chip `selector` finds, which carries the skull and its word. */
function suite(name, drawn, selector) {
  const harness = harnessOf(name);
  describe(`${name}'s danger chip`, () => {
    before(() => harness.setup());
    afterEach(() => harness.remount());
    after(() => harness.teardown());

    const chipFor = async (risk) => {
      await harness.mount(drawn(risk));
      const chip = harness.target.querySelector(selector);
      assert.ok(Boolean(chip), `${name} draws a danger chip for ${risk}`);
      assert.ok(Boolean(chip.querySelector('i.fa-skull')), 'the skull stays');
      return chip;
    };

    for (const [risk, tone] of TONES) {
      it(`draws ${risk} in ${tone}`, async () => {
        assert.deepEqual(toneOf(await chipFor(risk)), [tone]);
      });
    }

    it('draws a free-form label in the default chip, spelled as authored', async () => {
      const chip = await chipFor('Whispering');
      assert.deepEqual(toneOf(chip), []);
      assert.ok(chip.textContent.includes('Whispering'));
    });
  });
}

suite(
  'EnvironmentCard',
  (risk) => ({ environment: { id: 'e', name: 'Glade', risk, biomeTags: [] } }),
  '.gathering-env-card-event'
);
suite(
  'GatheringEventRow',
  (risk) => ({ event: { id: 'v', name: 'Squall', risk, dangerTags: [risk], chance: 0.1 } }),
  '.gathering-event-danger'
);
suite(
  'GatheringEventsPanel',
  (risk) => ({
    dangerLabel: risk,
    dangerRisk: risk,
    eventChance: 0.1,
    events: [],
  }),
  '.gathering-detail-event-danger .manager-chip'
);
suite(
  'GatheringEventDetail',
  (risk) => ({ event: { id: 'v', name: 'Squall', dangerTags: [risk] }, hasEvents: true }),
  '[data-gathering-event-tags] .manager-chip'
);
suite(
  'GatheringDetail',
  (risk) => ({
    environment: { id: 'e', name: 'Glade', risk, biomeTags: [], tasks: [], events: [] },
  }),
  '[data-gathering-pips] .manager-chip:has(i.fa-skull)'
);

describe('GatheringEventsPanel with no danger level', () => {
  const harness = harnessOf('GatheringEventsPanel');
  before(() => harness.setup());
  after(() => harness.teardown());

  it('draws the fallback Safe chip neutral', async () => {
    await harness.mount({ dangerLabel: '', dangerRisk: '', eventChance: 0, events: [] });
    const chip = harness.target.querySelector(
      ':scope .gathering-detail-event-danger .manager-chip'
    );
    assert.deepEqual(toneOf(chip), ['is-neutral']);
  });
});

describe('EnvironmentCard biome chips', () => {
  const harness = harnessOf('EnvironmentCard');
  before(() => harness.setup());
  after(() => harness.teardown());

  it('draws a custom colour on a tag whose palette key is unsafe', async () => {
    const biomeTags = [
      {
        id: 'b',
        label: 'Bog',
        icon: 'fas fa-tree',
        colorToken: 'Bad Key!',
        customColor: '#112233',
      },
    ];
    await harness.mount({ environment: { id: 'e', name: 'Glade', risk: 'safe', biomeTags } });
    const chip = harness.target.querySelector('.gathering-env-card-chip');
    assert.ok(chip.classList.contains('has-tint'), 'the chip is tinted');
    assert.equal(chip.getAttribute('data-chip-tint'), 'sage');
    assert.ok((chip.getAttribute('style') ?? '').includes('--fab-chip-color: #112233'));
  });
});
