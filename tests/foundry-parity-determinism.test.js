/**
 * The parity capture's determinism: seeds, generated ids, seeded dice, pinned run ids, and the
 * structure outline two captures of one head compare. Equality is asserted between runs, never
 * against literal expected values.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';

import {
  PIN_RUN_IDS,
  installSeededDice,
  parityId,
  releaseRunIds,
  rowSeed,
  seedDice,
  seededUniform,
} from '../scripts/foundry-smoke/parity/determinism.mjs';
import { settleAndMirror } from '../scripts/foundry-smoke/parity/record.mjs';
import { ROW_IDS } from '../scripts/foundry-smoke/parity/rows.mjs';
import {
  structureDifferences,
  structureDigest,
  structureOutline,
  structureText,
} from '../scripts/foundry-smoke/parity/structure.mjs';
import { CraftingRunManager } from '../src/systems/CraftingRunManager.js';

import { byCodePoint } from './helpers/codePointOrder.js';
import { FakeActor, setupRunManagerGlobals } from './helpers/run-manager-fakes.js';
import { setupDOM, teardownDOM } from './helpers/svelte-dom.js';

/** `fn` as `page.evaluate` ships it: rebuilt from its source text, no module scope. */
const shipped = (fn) => new Function(`return (${String(fn)});`)();
const draws = (next, count = 64) => Array.from({ length: count }, () => next());

test('seededUniform repeats its sequence for a seed, differs across seeds and stays in [0, 1)', () => {
  const seed = rowSeed('G01');
  const sequence = draws(seededUniform(seed), 2000);
  assert.deepEqual(draws(seededUniform(seed), 2000), sequence);
  assert.notDeepEqual(draws(seededUniform(seed + 1), 2000), sequence);
  assert.ok(
    sequence.every((value) => value >= 0 && value < 1),
    'every draw is in [0, 1)'
  );
  assert.ok(new Set(sequence).size > 1990, 'the draws vary');
});

test('rowSeed is stable per row and distinct across every capture row', () => {
  assert.deepEqual(
    ROW_IDS.map((id) => rowSeed(id)),
    ROW_IDS.map((id) => rowSeed(id))
  );
  const seeds = new Set([...ROW_IDS, 'seed'].map((id) => rowSeed(id)));
  assert.equal(seeds.size, ROW_IDS.length + 1);
  assert.ok([...seeds].every((seed) => Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32));
});

test('parityId is a stable 16-character Foundry id, unique over a counter and across kinds', () => {
  const range = Array.from({ length: 5000 }, (_, index) => index + 1);
  const runs = range.map((n) => parityId('run', n));
  assert.deepEqual(
    range.map((n) => parityId('run', n)),
    runs
  );
  for (const id of runs) assert.match(id, /^[A-Za-z0-9]{16}$/);
  assert.equal(new Set(runs).size, runs.length, 'no id repeats over the counter');
  const kinds = ['run', 'item', 'actor', 'user', 'folder'].map((kind) => parityId(kind, 'akra'));
  assert.equal(new Set(kinds).size, kinds.length, 'one key gives a different id per kind');
  assert.equal(shipped(parityId)('run', 7), parityId('run', 7), 'it runs from its source text');
});

/** Foundry's dice globals, stubbed: a Twister that seeds through its prototype `seed`. */
function stubDice() {
  class StubTwister {
    next = null;

    constructor(seed) {
      this.seed(seed);
    }

    seed(value) {
      this.next = seededUniform(value);
    }

    random() {
      return this.next();
    }
  }
  const foreign = () => 0.5;
  Object.assign(globalThis, {
    CONFIG: { Dice: { randomUniform: foreign } },
    foundry: { dice: { MersenneTwister: StubTwister } },
  });
  return { StubTwister, foreign };
}

test('installSeededDice draws seededUniform(seed) and is what a pinned block restores to', () => {
  const seed = rowSeed('G16a');
  stubDice();
  const answer = shipped(installSeededDice)({ seed });
  assert.equal(answer.twister, true);
  const { randomUniform, parityOriginal } = globalThis.CONFIG.Dice;
  assert.equal(parityOriginal, randomUniform, 'a pinned-fraction block restores the seeded draws');
  assert.deepEqual(draws(randomUniform), draws(seededUniform(seed)));
  stubDice();
  shipped(installSeededDice)({ seed: rowSeed('G16b') });
  assert.notDeepEqual(draws(globalThis.CONFIG.Dice.randomUniform), draws(seededUniform(seed)));
});

test('installSeededDice seeds every Mersenne Twister from the row, whatever its caller passes', () => {
  const { StubTwister } = stubDice();
  const stream = (Twister, arg) => {
    const twister = new Twister(arg);
    return draws(() => twister.random());
  };
  assert.notDeepEqual(stream(StubTwister, 1), stream(StubTwister, 2), 'the stub reads its seed');
  const seed = rowSeed('P01');
  assert.equal(shipped(installSeededDice)({ seed }).twister, true);
  assert.deepEqual(stream(StubTwister, 1), stream(StubTwister, Date.now()));
  assert.deepEqual(stream(StubTwister, 1), draws(seededUniform(seed)));
  shipped(installSeededDice)({ seed: rowSeed('P02') });
  assert.deepEqual(stream(StubTwister, 1), draws(seededUniform(rowSeed('P02'))), 'never chained');
});

test('seedDice seeds a page, and throws for one whose dice or Twister cannot be seeded', async () => {
  const page = { evaluate: async (fn, arg) => shipped(fn)(arg) };
  stubDice();
  await seedDice(page, 'G01');
  assert.deepEqual(
    draws(globalThis.CONFIG.Dice.randomUniform),
    draws(seededUniform(rowSeed('G01')))
  );
  globalThis.foundry.dice = {};
  await assert.rejects(seedDice(page, 'G01'));
  await assert.rejects(seedDice({ evaluate: () => Promise.reject(new Error('closed')) }, 'G01'));
});

test('pinRunIds mints parityId run ids over a counter, and releaseRunIds restores the source', () => {
  const original = () => 'foundry-random';
  const manager = { randomID: original };
  Object.assign(globalThis, { game: { fabricate: { getCraftingRunManager: () => manager } } });
  new Function(`return ${PIN_RUN_IDS}`)();
  const first = draws(() => manager.randomID(), 40);
  assert.deepEqual(
    first,
    first.map((_, index) => parityId('run', index + 1))
  );
  shipped(releaseRunIds)();
  assert.equal(manager.randomID, original, 'the original source is back');
  new Function(`return ${PIN_RUN_IDS}`)();
  const second = draws(() => manager.randomID(), 40);
  assert.equal(new Set([...first, ...second]).size, 80, 'a second pin repeats no id');
  shipped(releaseRunIds)();
  assert.equal(manager.randomID, original);
});

describe('CraftingRunManager id source', () => {
  const recipe = {
    id: 'recipe',
    craftingSystemId: 'system',
    getExecutionSteps: () => [{ id: 'authored', name: 'One' }, { name: 'Two' }],
  };

  test('an injected randomID mints the run, step-fallback, history and fizzle ids', async () => {
    setupRunManagerGlobals();
    globalThis.foundry.utils.randomID = () => assert.fail('the Foundry source is not read');
    const minted = [];
    const randomID = () => {
      minted.push(`sentinel-${minted.length}`);
      return minted.at(-1);
    };
    const manager = new CraftingRunManager({ randomID });
    const actor = new FakeActor('Minting crafter');
    const run = await manager.createRun(actor, recipe);
    const fizzle = await manager.recordFizzle(actor, { craftingSystemId: 'system' });
    const planned = await manager.planVersionedFizzle(actor, {
      craftingSystemId: 'system',
      operationId: 'operation',
      requestId: 'request',
      effects: [],
    });
    const used = [run.id, run.steps[1].stepId, fizzle.id, planned.id];
    assert.deepEqual(
      used.toSorted(byCodePoint),
      minted.toSorted(byCodePoint),
      'each mint site used its own sentinel'
    );
    assert.equal(run.steps[0].stepId, 'authored', 'an authored step id is kept');
  });

  test('without the option the Foundry source is read lazily, at each mint', async () => {
    setupRunManagerGlobals();
    const manager = new CraftingRunManager();
    globalThis.foundry.utils.randomID = () => 'installed-after-construction';
    const run = await manager.createRun(new FakeActor('Lazy crafter'), recipe);
    assert.equal(run.id, globalThis.foundry.utils.randomID());
  });
});

const BASE = `
<section id="root" class="fabricate svelte-abc123 app">
  <header data-run-id="AbCdEfGh12345678" data-state="open"><h2>Journal</h2></header>
  <ul role="list" aria-label="Runs">
    <li data-index="1" aria-current="page"><button aria-expanded="false" aria-controls="panel-a1" id="tab-a1">First</button></li>
    <li data-index="2"><button aria-expanded="true">Second</button></li>
  </ul>
  <label for="qty-1">Quantity</label><input id="qty-1" type="number" value="3">
  <input type="checkbox" data-flag="x">
  <time datetime="2026-01-01">2 minutes ago</time>
  <span class="run-timestamp">12:04 <em>today</em></span>
  <p class="svelte-abc123">Run <strong>AbCdEfGh12345678</strong> holds 3 items</p>
</section>`;

/** `BASE` with each `[from, to]` replaced everywhere; fails unless every replacement applied. */
function variant(...pairs) {
  let html = BASE;
  for (const [from, to] of pairs) {
    assert.ok(html.includes(from), `the variant finds ${from}`);
    html = html.replaceAll(from, to);
  }
  return html;
}

describe('structure outline', () => {
  setupDOM();
  after(() => teardownDOM());
  const outline = (html) => {
    document.body.innerHTML = html;
    return shipped(structureOutline)('#root');
  };
  const digest = (html, dialogs = []) => structureDigest(outline(html), dialogs);
  const base = digest(BASE);

  test('identical trees give equal digests, and every element has its line', () => {
    assert.equal(digest(BASE), base);
    document.body.innerHTML = BASE;
    assert.equal(outline(BASE).length, document.querySelectorAll('#root, #root *').length);
    assert.equal(structureDigest([], ['a dialog']), structureDigest([], ['a dialog']));
  });

  const CHANGES = {
    'reordered siblings': [
      [
        '<li data-index="1" aria-current="page"><button aria-expanded="false" aria-controls="panel-a1" id="tab-a1">First</button></li>',
        '',
      ],
      [
        'Second</button></li>',
        'Second</button></li><li data-index="1" aria-current="page"><button aria-expanded="false" aria-controls="panel-a1" id="tab-a1">First</button></li>',
      ],
    ],
    'a data-* value': [['data-state="open"', 'data-state="closed"']],
    'a toggled disabled': [
      ['<button aria-expanded="true">', '<button aria-expanded="true" disabled>'],
    ],
    'a toggled checked': [['data-flag="x">', 'data-flag="x" checked>']],
    'a toggled aria-expanded': [['aria-expanded="false"', 'aria-expanded="true"']],
    'a toggled aria-current': [[' aria-current="page"', '']],
    'a control value': [['value="3"', 'value="4"']],
    'a changed aria-label': [['aria-label="Runs"', 'aria-label="Past runs"']],
    'changed text': [['holds 3 items', 'holds 4 items']],
    'changed nested text': [['<h2>Journal</h2>', '<h2>Journals</h2>']],
  };
  for (const [label, pairs] of Object.entries(CHANGES)) {
    test(`${label} changes the digest`, () => {
      assert.notEqual(digest(variant(...pairs)), base);
    });
  }

  test('changed dialogs change the digest, and their id tokens do not', () => {
    const [left, right] = ['AbCdEfGh12345678', 'ZyXwVu9876543210'].map((id) => [`Delete ${id}?`]);
    assert.equal(digest(BASE, left), digest(BASE, right));
    assert.notEqual(digest(BASE, ['Discard your changes?']), base);
    assert.notEqual(digest(BASE, ['Discard your changes?']), digest(BASE, ['Keep editing?']));
  });

  const UNCHANGED = {
    'an id value': [['id="tab-a1"', 'id="tab-b2"']],
    'a for value': [['for="qty-1"', 'for="qty-9"']],
    'an aria-controls value': [['aria-controls="panel-a1"', 'aria-controls="panel-z9"']],
    'a document id token': [['AbCdEfGh12345678', 'ZyXwVu9876543210']],
    'timestamp text': [
      ['2 minutes ago', '5 minutes ago'],
      ['12:04 <em>today</em>', '12:09 <em>yesterday</em>'],
    ],
    'a Svelte hash': [['svelte-abc123', 'svelte-xyz789']],
  };
  for (const [label, pairs] of Object.entries(UNCHANGED)) {
    test(`changing only ${label} keeps the digest`, () => {
      assert.equal(digest(variant(...pairs)), base);
    });
  }

  test('the structure file holds the outline then the dialogs', () => {
    const lines = outline(BASE);
    const text = structureText(lines, ['A dialog']);
    assert.deepEqual(text.split('\n').slice(0, lines.length), lines);
    assert.equal(text.split('\n').length, lines.length + 2);
  });
});

test('structureDifferences reports one-sided rows and changed digests, nothing on equal inputs', () => {
  const left = { G01: 'a', G02: 'b', G03: 'c' };
  assert.deepEqual(structureDifferences(left, { ...left }), []);
  const right = { G02: 'b', G03: 'changed', G04: 'd' };
  const found = structureDifferences(left, right);
  assert.deepEqual(
    found.map((difference) => difference.id).toSorted(byCodePoint),
    ['G01', 'G03', 'G04'],
    'each difference is reported once'
  );
  const side = Object.fromEntries(found.map((difference) => [difference.id, difference.side]));
  assert.deepEqual(new Set(Object.values(side)), new Set(['left', 'both', 'right']));
  assert.equal(side.G01, 'left');
  assert.equal(side.G04, 'right');
});

describe('compare-structure.mjs', () => {
  const dirs = [];
  after(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });
  const SCRIPT = join(
    import.meta.dirname,
    '..',
    'scripts/foundry-smoke/parity/compare-structure.mjs'
  );

  /** A capture directory whose reached rows are `rows`, `{ [id]: outline lines }`. */
  const capture = (rows) => {
    const dir = mkdtempSync(join(tmpdir(), 'fabricate-parity-structure-'));
    dirs.push(dir);
    const entries = Object.entries(rows).map(([id, lines]) => {
      writeFileSync(join(dir, `${id}.structure.txt`), structureText(lines));
      return {
        id,
        status: 'reached',
        structure: { file: `${id}.structure.txt`, digest: structureDigest(lines) },
      };
    });
    entries.push({ id: 'G99', status: 'unreachable' });
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ structureVersion: 1, entries }));
    return dir;
  };
  const compare = (left, right) =>
    spawnSync(process.execPath, [SCRIPT, left, right], { encoding: 'utf8' });
  const rows = { G01: ['0 section', '1 div'], G02: ['0 section'] };

  test('equal captures exit zero', () => {
    const result = compare(capture(rows), capture(structuredClone(rows)));
    assert.equal(result.status, 0, result.stdout);
  });

  test('a changed outline or a one-sided row exits non-zero', () => {
    const changed = compare(capture(rows), capture({ ...rows, G01: ['0 section', '1 span'] }));
    assert.notEqual(changed.status, 0);
    assert.ok(changed.stdout.includes('1 span'), 'the first diverging line is printed');
    const oneSided = compare(capture(rows), capture({ G01: rows.G01 }));
    assert.notEqual(oneSided.status, 0);
  });

  const REFUSED = {
    'a manifest without structureVersion 1': { entries: [] },
    'a reached row without a digest': {
      structureVersion: 1,
      entries: [{ id: 'G01', status: 'reached', structure: {} }],
    },
  };
  for (const [label, manifest] of Object.entries(REFUSED)) {
    test(`${label} is refused`, () => {
      const dir = capture({});
      writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));
      assert.notEqual(compare(dir, dir).status, 0);
    });
  }
});

test('a record waits for an animation that ends and holds one that never does', async (t) => {
  setupDOM();
  t.after(teardownDOM);
  const before = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame');
  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    configurable: true,
    value: (run) => setImmediate(run),
  });
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    if (before) Object.defineProperty(globalThis, 'requestAnimationFrame', before);
  });
  const steps = [];
  let end;
  const animation = (name, endTime, finished) => ({
    name,
    currentTime: 40,
    finished,
    effect: { getComputedTiming: () => ({ endTime }) },
    pause: () => {
      steps.push(`pause ${name}`);
    },
  });
  const ending = new Promise((resolve) => {
    end = resolve;
  });
  const fade = animation('fade', 300, ending);
  const spinner = animation('spinner', Infinity, new Promise(() => {}));
  document.body.innerHTML = '<div id="window"></div>';
  document.querySelector('#window').getAnimations = () => [fade, spinner];
  document.fonts = Object.assign([], { ready: Promise.resolve() });
  const settled = shipped(settleAndMirror)('#window').then((facts) => {
    steps.push('settled');
    return facts;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(steps, ['pause spinner'], 'the fade still runs');
  end();
  assert.ok((await settled).rect);
  assert.deepEqual(steps, ['pause spinner', 'settled']);
  assert.equal(spinner.currentTime, 0, 'the spinner is held on its first frame');
  assert.equal(fade.currentTime, 40);
});
