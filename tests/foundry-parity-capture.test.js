/**
 * The Foundry parity capture's verdict rules: the manifest that makes a capture run
 * green, the replay rect guard, the secret scan, and the row table against the posted matrix.
 */
import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

import {
  RECT_TOLERANCE_PX,
  leakedSecrets,
  manifestProblems,
  rectDrift,
} from '../scripts/foundry-smoke/parity/manifest.mjs';
import { PARITY_ROW_CODES } from '../scripts/foundry-smoke/parity/rows.mjs';

/** Temporary directories the file-system cases make, removed when the suite ends. */
/**
 * The gathering rows in walk order: the mode cards, the settings and check tabs, the
 * switched-off rows, then the upgrade rows, led by the rows that show a system awaiting its
 * upgrade, recorded before the world is upgraded, and last the progressive results row.
 */
const ga = (from, to) =>
  Array.from({ length: to - from + 1 }, (_, i) => `GA${String(from + i).padStart(2, '0')}`);
const GATHERING_WALK = [
  ...ga(1, 5),
  ...ga(39, 65).toSpliced(21, 0, 'GA82', 'GA83', 'GA84', 'GA94'),
  ...ga(85, 87)
    .toSpliced(0, 0, 'GA96', 'GA100', 'GA101', 'GA06', 'GA68', 'GA66')
    .concat('GA67', 'GA69'),
  ...ga(75, 81).toSpliced(7, 0, 'GA38', ...ga(70, 74), 'GA92', 'GA93', 'GA97'),
  ...ga(9, 17),
  ...ga(19, 21),
  'GA07',
  'GA08',
  'GA18',
  'GA36',
  'GA22',
  'GA37',
  ...ga(23, 34),
  'GA35',
];

const made = [];
after(async () => {
  const { rmSync } = await import('node:fs');
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});
/** Symbolic links need privileges Windows does not grant by default. */
const linkable = process.platform !== 'win32';

const reached = (id) => ({ id, status: 'reached', png: `${id}.png`, html: `${id}.html` });
const base = (overrides = {}) => ({
  rowIds: ['A', 'B', 'C'],
  matrixIds: ['A', 'B', 'C'],
  expectedUnreachable: ['C'],
  entries: [
    reached('A'),
    reached('B'),
    { id: 'C', status: 'unreachable', reason: 'no such state exists in the product' },
  ],
  minimumReached: 2,
  ...overrides,
});

/** Playwright's own timeout error: named, and carrying no code. */
class TimeoutError extends Error {
  name = 'TimeoutError';
}

/** The problems that name `id` as a whole word, so a row id is matched and no wording is. */
const naming = (problems, id) => problems.filter((line) => line.split(/\s+/).includes(id));

describe('manifestProblems', () => {
  it('passes a complete manifest whose only unreached row is expected', () => {
    assert.deepEqual(manifestProblems(base()), []);
  });

  it('fails a row recorded twice', () => {
    const problems = manifestProblems(base({ entries: [...base().entries, reached('A')] }));
    assert.equal(problems.length, 1);
    assert.equal(naming(problems, 'A').length, 1);
    assert.ok(problems[0].split(/\s+/).includes('2'), 'the count of records is stated');
  });

  it('fails a row missing from the manifest', () => {
    const problems = manifestProblems(base({ entries: base().entries.slice(1) }));
    assert.equal(naming(problems, 'A').length, 1);
  });

  it('fails a matrix row with no driver and a driver outside the matrix', () => {
    const problems = manifestProblems(base({ matrixIds: ['A', 'B', 'D'] }));
    assert.equal(problems.length, 2);
    assert.equal(naming(problems, 'D').length, 1, 'the row without a driver');
    assert.equal(naming(problems, 'C').length, 1, 'the driver outside the matrix');
  });

  it('fails the same count of different ids', () => {
    const problems = manifestProblems(base({ rowIds: ['A', 'B', 'X'] }));
    assert.equal(problems.length, 4);
    assert.ok(naming(problems, 'C').length > 0, 'the row without a driver');
    assert.ok(naming(problems, 'X').length > 0, 'the driver outside the matrix');
  });

  it('fails a manifest entry naming no row', () => {
    const problems = manifestProblems(base({ entries: [...base().entries, reached('Z')] }));
    assert.equal(problems.length, 1);
    assert.equal(naming(problems, 'Z').length, 1);
  });

  it('fails an unreachable row nobody expected', () => {
    const problems = manifestProblems(base({ expectedUnreachable: [] }));
    assert.equal(problems.length, 1);
    assert.equal(naming(problems, 'C').length, 1);
  });

  it('fails an expected unreachable row with no stated reason', () => {
    const entries = [reached('A'), reached('B'), { id: 'C', status: 'unreachable', reason: ' ' }];
    const problems = manifestProblems(base({ entries }));
    assert.equal(problems.length, 1);
    assert.equal(naming(problems, 'C').length, 1);
  });

  it('passes an expected unreachable row that was reached after all', () => {
    const entries = [reached('A'), reached('B'), reached('C')];
    assert.deepEqual(manifestProblems(base({ entries })), []);
  });

  it('fails a row that threw', () => {
    const entries = [
      reached('A'),
      { id: 'B', status: 'threw', error: 'timeout' },
      base().entries[2],
    ];
    const problems = manifestProblems(base({ entries, minimumReached: 1 }));
    assert.equal(problems.length, 1);
    assert.equal(naming(problems, 'B').length, 1);
    assert.ok(problems[0].includes('timeout'), 'the thrown error travels with the problem');
  });

  it('fails a reached row whose PNG or page bundle is not on disk', () => {
    const problems = manifestProblems(base({ exists: (file) => file !== 'B.html' }));
    assert.equal(problems.length, 1);
    assert.equal(naming(problems, 'B').length, 1);
  });

  it('passes at the minimum reached count and fails one under it', () => {
    assert.deepEqual(manifestProblems(base({ minimumReached: 2 })), []);
    const problems = manifestProblems(base({ minimumReached: 3 }));
    assert.equal(problems.length, 1);
    const words = problems[0].split(/\s+/);
    assert.ok(words.includes('2') && words.includes('3'), 'reached and required');
  });
});

describe('rectDrift', () => {
  const rect = { left: 20, top: 10, width: 1360, height: 900 };

  it('passes an identical rect', () => {
    assert.equal(rectDrift(rect, { ...rect }), null);
  });

  for (const edge of ['left', 'top', 'width', 'height']) {
    it(`fails ${edge} just over the tolerance and passes it at the tolerance`, () => {
      assert.ok(
        rectDrift(rect, { ...rect, [edge]: rect[edge] + RECT_TOLERANCE_PX + 0.01 }).startsWith(edge)
      );
      assert.equal(rectDrift(rect, { ...rect, [edge]: rect[edge] + RECT_TOLERANCE_PX }), null);
      assert.ok(
        rectDrift(rect, { ...rect, [edge]: rect[edge] - RECT_TOLERANCE_PX - 0.01 }).startsWith(edge)
      );
      assert.equal(rectDrift(rect, { ...rect, [edge]: rect[edge] - RECT_TOLERANCE_PX }), null);
      assert.ok(rectDrift(rect, { ...rect, [edge]: undefined }));
    });
  }

  it('fails a missing or NaN rect', () => {
    assert.ok(rectDrift(rect, null));
    assert.ok(rectDrift(rect, { ...rect, width: NaN }));
    assert.ok(rectDrift({ left: 0, top: 0 }, { left: 0, top: 0 }));
  });
});

describe('leakedSecrets', () => {
  it('names each secret whose value is in the text', () => {
    const text = 'license ABCD-EFGH-1234 and user parity-user';
    const secrets = {
      FOUNDRY_LICENSE_KEY: 'ABCD-EFGH-1234',
      FOUNDRY_USERNAME: 'parity-user',
      FOUNDRY_PASSWORD: 'hunter22',
    };
    assert.deepEqual(leakedSecrets(text, secrets), ['FOUNDRY_LICENSE_KEY', 'FOUNDRY_USERNAME']);
  });

  it('never matches an empty or unset secret', () => {
    assert.deepEqual(
      leakedSecrets('anything at all', { FOUNDRY_PASSWORD: '', FOUNDRY_USERNAME: undefined }),
      []
    );
  });
});

describe('the row table', () => {
  it('walks exactly the posted matrix, and expects only matrix rows to be unreachable', async () => {
    const { EXPECTED_UNREACHABLE, MATRIX_IDS, MINIMUM_REACHED, ROW_IDS } =
      await import('../scripts/foundry-smoke/parity/rows.mjs');
    const pad = (n) => String(n).padStart(2, '0');
    const themed = ['G01', 'G11', 'G17', 'G27', 'G32', 'P01', 'P02', 'C02'].flatMap((id) => [
      `${id}@ironblood-forge`,
      `${id}@foundry-native`,
    ]);
    const posted = [
      ...Array.from({ length: 15 }, (_, i) => `G${pad(i + 1)}`),
      ...'abcdefghij'.split('').map((letter) => `G16${letter}`),
      ...Array.from({ length: 25 }, (_, i) => `G${pad(i + 17)}`),
      'P01',
      'P02',
      'P03',
      'P04',
      'P05a',
      'P05b',
      'P05c',
      ...Array.from({ length: 9 }, (_, i) => `P${pad(i + 6)}`),
      ...Array.from({ length: 9 }, (_, i) => `C${pad(i + 1)}`),
      ...GATHERING_WALK,
      ...themed,
    ];
    const byId = (a, b) => a.localeCompare(b);
    assert.deepEqual([...MATRIX_IDS], posted);
    assert.deepEqual([...ROW_IDS].toSorted(byId), [...posted].toSorted(byId));
    assert.equal(new Set(ROW_IDS).size, ROW_IDS.length);
    for (const id of Object.keys(EXPECTED_UNREACHABLE)) assert.ok(posted.includes(id), id);
    assert.equal(MINIMUM_REACHED, posted.length - Object.keys(EXPECTED_UNREACHABLE).length);
  });
});

/**
 * A page that records every selector and `evaluate` argument; `count` answers `counts[sel]`,
 * `textContent` answers `texts[sel]`, and `waitFor` rejects for a selector listed in `failing` (or
 * `sel@state` for one state), as a wait that times out does. A task editor's Overview reads as
 * drawing `pickers`, none by default.
 */
function recordingPage(counts = {}, failing = [], texts = {}, { pickers = [] } = {}) {
  const selectors = [];
  const evaluated = [];
  const locator = (selector) => {
    selectors.push(selector);
    const handle = {
      first: () => handle,
      locator: (inner) => locator(`${selector} ${inner}`),
      count: async () => counts[selector] ?? 0,
      isVisible: async () => true,
      isDisabled: async () => true,
      textContent: async () => texts[selector] ?? '',
      click: async () => {},
      fill: async () => {},
      waitFor: async ({ state } = {}) => {
        if (failing.includes(selector) || failing.includes(`${selector}@${state}`)) {
          throw new TimeoutError(`timed out waiting for ${selector}`);
        }
      },
    };
    return handle;
  };
  const page = {
    locator,
    evaluate: async (fn, arg) => {
      evaluated.push(arg);
      // A task editor's Overview, read as drawing no mode picker unless a test says otherwise.
      if (fn.name === 'overviewModePickers') return pickers;
    },
    setViewportSize: async () => {},
    waitForTimeout: async () => {},
  };
  return { page, selectors, evaluated };
}

describe('the Crafting › Validation rows', () => {
  const MANAGER = '#fabricate-crafting-system-manager';
  const BADGE = '.fabricate-manager [data-crafting-nav-issues="validation"]';
  const rowOf = async (id) =>
    (await import('../scripts/foundry-smoke/parity/rows.mjs')).ROWS.find((row) => row.id === id);
  const context = (page) => ({
    gm: page,
    ids: { systemId: 'forge' },
    extra: { ritualId: 'ritual' },
  });

  it('reaches the check-restore row through the rail entry, breaking the routed check and restoring it', async () => {
    const { EXPECTED_UNREACHABLE } = await import('../scripts/foundry-smoke/parity/rows.mjs');
    assert.equal('G23' in EXPECTED_UNREACHABLE, false);
    const { page, selectors, evaluated } = recordingPage({ [MANAGER]: 1 });
    const shown = await (await rowOf('G23')).drive(context(page));
    for (const hook of [
      '#manager-crafting-nav-validation',
      '[data-manager-view="iterative-validation"]',
      '[data-manager-view="iterative-validation"] [data-system-overview]',
      '[data-crafting-nav-issues="validation"]',
      '[data-manager-view="iterative-validation"] [data-overview-issue="iterativeCheckUnavailable"]',
    ]) {
      assert.ok(
        selectors.some((selector) => selector.endsWith(hook)),
        hook
      );
    }
    const routedFormulas = () =>
      evaluated.filter((arg) => arg?.routed).map((arg) => arg.routed.rollFormula);
    assert.deepEqual(routedFormulas(), ['']);
    assert.equal(shown.root, MANAGER);
    await shown.after();
    assert.equal(routedFormulas().length, 2);
    assert.ok(routedFormulas()[1].length > 0);
  });

  it('reaches the validation-report row on Ritual Circle, a clean report, and throws on a blocking badge', async () => {
    const { EXPECTED_UNREACHABLE } = await import('../scripts/foundry-smoke/parity/rows.mjs');
    assert.equal('G22' in EXPECTED_UNREACHABLE, false);
    const row = await rowOf('G22');
    const clean = recordingPage({ [MANAGER]: 1 });
    const shown = await row.drive(context(clean.page));
    assert.equal(shown.root, MANAGER);
    assert.equal(typeof shown.note, 'string');
    for (const hook of [
      '[data-system-id="ritual"]',
      '#manager-crafting-nav-validation',
      '[data-manager-view="iterative-validation"] [data-system-overview]',
      '[data-manager-view="iterative-validation"] [data-system-overview-empty]',
      '[data-crafting-nav-issues="validation"]',
    ]) {
      assert.ok(
        clean.selectors.some((selector) => selector.endsWith(hook)),
        hook
      );
    }
    assert.equal(
      clean.selectors.some((selector) => selector.endsWith('[data-system-id="forge"]')),
      false
    );
    const empty =
      '.fabricate-manager[data-manager-view="iterative-validation"] [data-system-overview-empty]';
    // A report with any issue draws groups instead of the empty state, so that wait fails too.
    const blocked = recordingPage({ [MANAGER]: 1, [BADGE]: 1 }, [empty]);
    await assert.rejects(row.drive(context(blocked.page)), {
      code: PARITY_ROW_CODES.VALIDATION_BLOCKED,
    });
  });
});

describe('the delete-in-use counter row', () => {
  const MANAGER = '#fabricate-crafting-system-manager';
  const ROW = '.fabricate-manager [data-iterative-counter="integrity"]';
  const LIST = '.application.dialog ul[data-iterative-delete-uses="counter"]';
  const NO = '.application.dialog button[data-action="no"]';
  const USAGE = `${ROW} [data-iterative-counter-usage]`;
  const rewrites = (evaluated) => evaluated.filter((arg) => arg?.prior || arg?.routed);
  const drive = async (listed, { lists = 1, usage = '5 actions · 4 steps · 1 other use' } = {}) => {
    const { ROWS } = await import('../scripts/foundry-smoke/parity/rows.mjs');
    const counts = { [MANAGER]: 1, [LIST]: lists, [`${LIST} li`]: listed };
    const recorded = recordingPage(counts, [], { [USAGE]: usage });
    const row = ROWS.find((entry) => entry.id === 'G07');
    return { ...recorded, shown: row.drive({ gm: recorded.page, ids: { systemId: 'forge' } }) };
  };

  it('deletes Integrity, whose dialog lists every use its row counts', async () => {
    const { selectors, evaluated, shown } = await drive(10);
    const { root, after } = await shown;
    assert.equal(root, MANAGER);
    assert.ok(selectors.includes(`${ROW} [data-iterative-counter-delete]`));
    assert.ok(selectors.every((selector) => !selector.includes('="heat"')));
    assert.ok(!selectors.includes(NO), 'the dialog stands for the capture');
    await after();
    assert.ok(selectors.includes(NO), 'the row dismisses the dialog after');
    assert.deepEqual(rewrites(evaluated), [], 'the row rewrites nothing');
  });

  it('dismisses the dialog and fails when its uses disagree with the row', async () => {
    const { selectors, evaluated, shown } = await drive(9);
    await assert.rejects(shown, { code: PARITY_ROW_CODES.DELETE_USES_MISMATCH });
    assert.ok(selectors.includes(NO));
    assert.deepEqual(rewrites(evaluated), []);
  });

  it('fails, after dismissing, when Integrity is unused or its dialog lists nothing', async () => {
    for (const [listed, options, code] of [
      [0, { usage: 'Not used yet', lists: 0 }, PARITY_ROW_CODES.DELETE_USES_UNUSED],
      [10, { lists: 0 }, PARITY_ROW_CODES.DELETE_USES_EMPTY],
    ]) {
      const { selectors, shown } = await drive(listed, options);
      await assert.rejects(shown, { code });
      assert.ok(selectors.includes(NO), code);
    }
  });
});

describe('the duplicate-name counter row', () => {
  it('adds a second heat held per recipe from 0, as the prototype’s duplicate', async () => {
    const { ROWS } = await import('../scripts/foundry-smoke/parity/rows.mjs');
    const { page, evaluated } = recordingPage({ '#fabricate-crafting-system-manager': 1 });
    const c = { gm: page, ids: { systemId: 'forge' }, library: { counters: [], actions: [] } };
    await ROWS.find((row) => row.id === 'G06').drive(c);
    const [written] = evaluated.filter((arg) => arg?.prior).map((arg) => arg.prior.counters);
    assert.deepEqual(written, [
      { id: 'heatAgain', label: 'heat ', description: 'Working heat.', limit: 'perRecipe', min: 0 },
    ]);
  });
});

describe('the check rows on the relative capture check', () => {
  const MANAGER = '#fabricate-crafting-system-manager';
  const TRIGGER = '.fabricate-manager [data-checks-preview-actor]';
  const SUMMARY = '.fabricate-manager [data-checks-preview-actor-summary]';
  const load = () => import('../scripts/foundry-smoke/parity/rows.mjs');
  const rowOf = async (id) => (await load()).ROWS.find((row) => row.id === id);
  const context = (page) => ({ gm: page, ids: { systemId: 'forge', actorId: 'akra' } });

  it('previews the preview row as Akra through the picker, and fails loudly when the pick never lands', async () => {
    const row = await rowOf('G26');
    const { page, selectors } = recordingPage({ [MANAGER]: 1 });
    const shown = await row.drive(context(page));
    assert.equal(shown.root, MANAGER);
    const picked = selectors.indexOf('[data-popover-option="akra"]');
    assert.ok(picked > selectors.indexOf(TRIGGER), 'the trigger opens before Akra is picked');
    assert.ok(selectors.lastIndexOf(SUMMARY) > picked, 'the row waits on the summary after');
    const stuck = recordingPage({ [MANAGER]: 1 }, [`${SUMMARY}@detached`]);
    await assert.rejects(row.drive(context(stuck.page)), {
      code: PARITY_ROW_CODES.PICK_NOT_LANDED,
    });
    const absent = recordingPage({ [MANAGER]: 1 }, [TRIGGER]);
    await assert.rejects(row.drive(context(absent.page)), {
      code: PARITY_ROW_CODES.STATE_MISSING,
      selector: TRIGGER,
    });
  });

  it('breaks the relative-check row’s relative check and restores the seeded relative shape', async () => {
    const { CHECK_VARIANTS } = await load();
    const { page, evaluated } = recordingPage({ [MANAGER]: 1 });
    const shown = await (await rowOf('G14')).drive(context(page));
    const routed = () => evaluated.filter((arg) => arg?.routed).map((arg) => arg.routed);
    assert.deepEqual(routed(), [{ ...CHECK_VARIANTS.G16a.routed, rollFormula: '' }]);
    await shown.after();
    assert.deepEqual(routed()[1], CHECK_VARIANTS.G16a.routed);
    assert.equal(routed()[1].type, 'relative');
  });

  it('restores the check when opening the editor throws after the write', async () => {
    const { CHECK_VARIANTS } = await load();
    const EDITOR = '.fabricate-manager[data-manager-view="iterative-action-edit"]';
    for (const id of ['G14', 'G16d']) {
      const { page, evaluated } = recordingPage({ [MANAGER]: 1 }, [EDITOR]);
      const c = { ...context(page), library: { actions: [] } };
      await assert.rejects((await rowOf(id)).drive(c), { name: 'TimeoutError' }, id);
      const written = evaluated.filter((arg) => arg?.routed);
      assert.equal(written.length, 2, `${id} writes its check, then restores it`);
      assert.deepEqual(written[1].routed, CHECK_VARIANTS.G16a.routed, id);
    }
  });
});

describe('the gathering rows', () => {
  const MANAGER = '#fabricate-crafting-system-manager';
  const SECTION = '.fabricate-manager [data-gathering-mode-section]';
  const load = () => import('../scripts/foundry-smoke/parity/rows.mjs');
  const rowOf = async (id) => (await load()).ROWS.find((row) => row.id === id);
  const systemRow = (id) => `.fabricate-manager .manager-system-row[data-system-id="${id}"]`;
  const context = (page) => ({
    gm: page,
    ids: { actorId: 'akra' },
    awaitGm: async () => {},
    gathering: Promise.resolve({ systemId: 'wild', legacyId: 'hedge' }),
    // The awaiting rows' legacy window, made: the upgrade tests drive its seed.
    upgradeD100: Promise.resolve({ systems: {}, snapshot: {} }),
  });
  const restored = (evaluated) =>
    evaluated.filter((arg) => arg?.systemId === 'wild' && arg.set?.resolutionMode === 'd100')
      .length;

  it('walk last, so no earlier row sees the systems their seed adds', async () => {
    const ids = (await load()).ROWS.map((row) => row.id);
    assert.deepEqual(ids.slice(-GATHERING_WALK.length), GATHERING_WALK);
  });

  it('open the stored-mode system, or Hedgerow for the awaiting rows, at the GM or narrow window', async () => {
    const { NARROW_SIZE } = await import('../scripts/foundry-smoke/parity/gatheringRows.mjs');
    const { GM_SIZE } = await import('../scripts/foundry-smoke/parity/nav.mjs');
    for (const [id, systemId] of Object.entries({
      GA01: 'wild',
      GA04: 'wild',
      GA06: 'wild',
      GA39: 'wild',
      GA40: 'wild',
      GA41: 'wild',
      GA07: 'hedge',
      GA08: 'hedge',
    })) {
      const { page, selectors } = recordingPage({ [MANAGER]: 1 });
      const shown = await (await rowOf(id)).drive(context(page));
      assert.ok(selectors.includes(systemRow(systemId)), `${id} opens ${systemId}`);
      assert.deepEqual(shown.size, id === 'GA04' ? NARROW_SIZE : GM_SIZE, id);
      assert.equal(shown.root, MANAGER);
    }
  });

  it('fail a task editor row whose Overview draws a mode picker, or was never read', async () => {
    const failed = ['no task editor Overview draws a mode picker'];
    for (const pickers of [['a choice named "d100 roll"'], null]) {
      const { page } = recordingPage({ [MANAGER]: 1 }, [], {}, { pickers });
      await assert.rejects((await rowOf('GA06')).drive(context(page)), { failed });
    }
  });

  it('stage a card without writing, and fail when its confirmation never opens', async () => {
    const panel = `${SECTION} [data-gathering-mode-change="routed"]`;
    const { page, evaluated } = recordingPage({ [MANAGER]: 1 }, [panel]);
    await assert.rejects((await rowOf('GA02')).drive(context(page)), {
      code: PARITY_ROW_CODES.STATE_MISSING,
      selector: panel,
    });
    assert.equal(restored(evaluated), 0);
  });

  it('restore d100 after the Simple save is recorded, and before a save that never lands rethrows', async () => {
    const { page, evaluated } = recordingPage({ [MANAGER]: 1 });
    const shown = await (await rowOf('GA05')).drive(context(page));
    assert.equal(restored(evaluated), 0, 'nothing is restored before the record');
    await shown.after();
    assert.equal(restored(evaluated), 1);
    const saved = `${SECTION}:not(:has([data-gathering-mode-change])) [data-gathering-mode-option="simple"].is-active [data-gathering-mode-simple-note]`;
    const stuck = recordingPage({ [MANAGER]: 1 }, [saved]);
    await assert.rejects((await rowOf('GA05')).drive(context(stuck.page)), {
      code: PARITY_ROW_CODES.STATE_MISSING,
    });
    assert.equal(restored(stuck.evaluated), 1);
  });
});

describe('servedFile', () => {
  it(
    'serves a file inside the bundle and refuses every way out of it',
    { skip: !linkable },
    async () => {
      const { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } = await import('node:fs');
      const { join } = await import('node:path');
      const { tmpdir } = await import('node:os');
      const { servedFile } = await import('../scripts/visual-parity/lib/prototype-page.js');
      const base = mkdtempSync(join(tmpdir(), 'parity-'));
      made.push(base);
      const bundle = join(base, 'dir');
      mkdirSync(bundle);
      mkdirSync(join(base, 'dir-evil'));
      writeFileSync(join(bundle, 'Page One.dc.html'), 'page');
      writeFileSync(join(base, 'secret.txt'), 'secret');
      writeFileSync(join(base, 'dir-evil', 'x.txt'), 'evil');
      symlinkSync(join(base, 'secret.txt'), join(bundle, 'link.txt'));
      assert.equal(servedFile(bundle, '/Page%20One.dc.html'), join(bundle, 'Page One.dc.html'));
      assert.equal(servedFile(bundle, '/../secret.txt'), null);
      assert.equal(servedFile(bundle, '/%2e%2e/secret.txt'), null);
      assert.equal(servedFile(bundle, '/../dir-evil/x.txt'), null);
      assert.equal(servedFile(bundle, '/link.txt'), null);
      assert.equal(servedFile(bundle, '/missing.html'), null);
    }
  );
});

describe('buildReport', () => {
  it('copies each list and counts it, so a reader can check nothing was dropped', async () => {
    const { buildReport } = await import('../scripts/visual-parity/lib/report.js');
    const drift = ['[a] x.color: subject red !== prototype blue'];
    const report = buildReport('compare', { failures: [], drift, rounding: [], notes: ['n'] });
    assert.deepEqual(report, {
      pass: 'compare',
      counts: { failures: 0, drift: 1, rounding: 0, notes: 1 },
      failures: [],
      drift,
      rounding: [],
      notes: ['n'],
    });
    assert.notEqual(report.drift, drift);
  });
});

describe('leakedSecrets with public phrases', () => {
  it('ignores a secret value inside the repository’s own public address, and only there', async () => {
    const { leakedSecrets: leaked } = await import('../scripts/foundry-smoke/parity/manifest.mjs');
    const secrets = { FOUNDRY_USERNAME: 'owner-name' };
    const phrases = ['owner-name.github.io', 'github.com/owner-name'];
    assert.deepEqual(leaked('see https://owner-name.github.io/docs', secrets, phrases), []);
    assert.deepEqual(leaked('signed in as owner-name', secrets, phrases), ['FOUNDRY_USERNAME']);
    assert.deepEqual(leaked('https://owner-name.github.io and owner-name', secrets, phrases), [
      'FOUNDRY_USERNAME',
    ]);
  });
});

describe('manifestProblems, the remaining edges', () => {
  it('fails a reached row whose PNG is gone, or that names no files at all', () => {
    assert.deepEqual(manifestProblems(base({ exists: (file) => file !== 'A.png' })), [
      'row A was reached but lacks its PNG or page bundle',
    ]);
    const entries = [{ id: 'A', status: 'reached' }, reached('B'), base().entries[2]];
    assert.deepEqual(manifestProblems(base({ entries })), [
      'row A was reached but lacks its PNG or page bundle',
    ]);
  });

  it('holds an unreachable reason to twenty characters once trimmed', () => {
    const at = (reason) => [reached('A'), reached('B'), { id: 'C', status: 'unreachable', reason }];
    const stated = 'row C is unreachable with no stated reason';
    for (const short of ['n/a', 'x'.repeat(19), `  ${'x'.repeat(19)}  `, undefined]) {
      assert.ok(manifestProblems(base({ entries: at(short) })).includes(stated), String(short));
    }
    assert.deepEqual(manifestProblems(base({ entries: at('x'.repeat(20)) })), []);
  });

  it('counts a themed row like any other', () => {
    const rowIds = ['A', 'A@dark'];
    const entries = [reached('A'), reached('A@dark')];
    const ok = { rowIds, matrixIds: rowIds, expectedUnreachable: [], entries, minimumReached: 2 };
    assert.deepEqual(manifestProblems(ok), []);
    assert.ok(
      manifestProblems({ ...ok, entries: [reached('A')] }).includes(
        'row A@dark is missing from the manifest'
      )
    );
  });
});

describe('recordRowFailure and captureProblems', () => {
  it('enters a thrown row and each of its theme rows not yet recorded', async () => {
    const { recordRowFailure } = await import('../scripts/foundry-smoke/parity/manifest.mjs');
    const entries = [reached('A@dark')];
    recordRowFailure(entries, 'A', 'timeout', ['A@dark', 'A@light']);
    assert.deepEqual(entries, [
      reached('A@dark'),
      { id: 'A', status: 'threw', error: 'timeout' },
      { id: 'A@light', status: 'threw', error: 'A threw first' },
    ]);
  });

  it('flips a recorded row to thrown when only its restore failed', async () => {
    const { recordRowFailure } = await import('../scripts/foundry-smoke/parity/manifest.mjs');
    const entries = recordRowFailure([reached('A')], 'A', 'navigated');
    assert.equal(entries.length, 1);
    assert.equal(entries[0].status, 'threw');
    assert.equal(entries[0].error, 'restore failed after recording: navigated');
  });

  it('puts a stop that ended the walk ahead of the manifest problems', async () => {
    const { captureProblems } = await import('../scripts/foundry-smoke/parity/manifest.mjs');
    const problems = captureProblems({ fatal: ['boot failed'], ...base({ minimumReached: 3 }) });
    assert.deepEqual(problems, [
      'the capture stopped: boot failed',
      'only 2 rows were reached; the run needs at least 3',
    ]);
  });
});

describe('leakedSecrets, the short-value and phrase edges', () => {
  it('skips a value under six characters and an empty phrase, and cuts only the matching phrase', () => {
    assert.deepEqual(leakedSecrets('abc abcde', { A: 'abc', B: 'abcde' }), []);
    assert.deepEqual(leakedSecrets('abcdef', { A: 'abcdef' }, ['']), ['A']);
    const text = 'https://other.github.io and secret-value';
    const phrases = ['secret-value.github.io', 'other.github.io'];
    assert.deepEqual(leakedSecrets(text, { A: 'secret-value' }, phrases), ['A']);
  });
});

describe('servedFile, the remaining ways out', () => {
  it(
    'refuses the bundle root itself, a linked directory, and undecodable paths',
    { skip: !linkable },
    async () => {
      const { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } = await import('node:fs');
      const { join } = await import('node:path');
      const { tmpdir } = await import('node:os');
      const { servedFile } = await import('../scripts/visual-parity/lib/prototype-page.js');
      const base2 = mkdtempSync(join(tmpdir(), 'parity-'));
      made.push(base2);
      const bundle = join(base2, 'dir');
      mkdirSync(bundle);
      mkdirSync(join(base2, 'outside'));
      writeFileSync(join(base2, 'outside', 'x.txt'), 'x');
      symlinkSync(join(base2, 'outside'), join(bundle, 'linkdir'));
      assert.equal(servedFile(bundle, '/'), null);
      assert.equal(servedFile(bundle, '/linkdir/x.txt'), null);
      assert.equal(servedFile(bundle, '/%zz'), null);
      assert.equal(servedFile(bundle, '/a%00b'), null);
    }
  );
});

describe('writeReport', () => {
  it('writes the report only when a path is given', async () => {
    const { mkdtempSync, readFileSync, readdirSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const { buildReport, writeReport } = await import('../scripts/visual-parity/lib/report.js');
    const dir = mkdtempSync(join(tmpdir(), 'parity-report-'));
    made.push(dir);
    const report = buildReport('inventory', { failures: ['x'] });
    writeReport(undefined, report);
    assert.deepEqual(readdirSync(dir), []);
    writeReport(join(dir, 'r.json'), report);
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'r.json'), 'utf8')), report);
  });
});

describe('assetPath', () => {
  it('keeps a same-origin asset under assets/ and refuses everything else', async () => {
    const { assetPath } = await import('../scripts/foundry-smoke/parity/bundle.mjs');
    const origin = 'http://localhost:30100';
    const { join } = await import('node:path');
    assert.equal(
      assetPath(`${origin}/fonts/a b.woff2?v=1`, origin),
      join('assets', 'fonts', 'a b.woff2')
    );
    // The URL parser resolves encoded dot segments itself, so this one stays inside assets/.
    assert.equal(assetPath(`${origin}/%2e%2e/secret`, origin), join('assets', 'secret'));
    assert.equal(assetPath(`${origin}/a/%2e%2e/%2e%2e/secret`, origin), join('assets', 'secret'));
    // An encoded slash survives the parser and is decoded here; normalising from the root clamps it.
    assert.equal(assetPath(`${origin}/a%2f..%2f..%2fsecret`, origin), join('assets', 'secret'));
    assert.equal(assetPath(`${origin}/%zz`, origin), null);
    assert.equal(assetPath(`${origin}/`, origin), null);
    assert.equal(assetPath('http://elsewhere/fonts/a.woff2', origin), null);
  });
});

describe('leakedSecrets, serialised forms', () => {
  it('finds a value written HTML- or JSON-escaped', () => {
    assert.deepEqual(leakedSecrets('user ab&amp;cd&lt;ef', { A: 'ab&cd<ef' }), ['A']);
    assert.deepEqual(leakedSecrets(String.raw`{"k":"qu\"oted"}`, { A: 'qu"oted' }), ['A']);
  });
});

describe('fontFaceRules', () => {
  it('declares each defined face with its sources, and drops what a sheet cannot hold', async () => {
    const { fontFaceRules } = await import('../scripts/foundry-smoke/parity/bundle.mjs');
    const rules = fontFaceRules({
      'Roboto Slab': {
        fonts: [
          { urls: ['fonts/roboto-slab/a.woff2', 'fonts/roboto-slab/a.ttf'], weight: 700 },
          { urls: [] },
          { urls: [''], weight: 400 },
        ],
      },
      Amiri: {
        fonts: [
          {
            urls: ['fonts/amiri/a.woff2'],
            style: 'italic',
            weight: '400;}x{',
            unicodeRange: 'U+0600-06FF, U+FB50-FDFF',
          },
          { urls: ['fonts/amiri/b.woff2'], unicodeRange: 'U+0600;}x{' },
        ],
      },
      Editor: { editor: true },
    }).split('\n');
    assert.deepEqual(rules, [
      '@font-face { font-family: "Roboto Slab"; src: url("fonts/roboto-slab/a.woff2"), ' +
        'url("fonts/roboto-slab/a.ttf"); font-weight: 700; font-style: normal; }',
      '@font-face { font-family: "Amiri"; src: url("fonts/amiri/a.woff2"); ' +
        'font-weight: 400; font-style: italic; unicode-range: U+0600-06FF, U+FB50-FDFF; }',
      '@font-face { font-family: "Amiri"; src: url("fonts/amiri/b.woff2"); ' +
        'font-weight: 400; font-style: normal; }',
    ]);
    assert.equal(fontFaceRules(undefined), '');
  });
});

describe('mergeFontDefinitions and faceKey', () => {
  it('keeps both core and world faces of a shared family, and tolerates either side missing', async () => {
    const { mergeFontDefinitions } = await import('../scripts/foundry-smoke/parity/bundle.mjs');
    const a = { urls: ['core.woff2'] };
    const b = { urls: ['world.woff2'] };
    assert.deepEqual(
      mergeFontDefinitions({ Roboto: { editor: true, fonts: [a] } }, { Roboto: { fonts: [b] } }),
      { Roboto: { fonts: [a, b] } }
    );
    assert.deepEqual(mergeFontDefinitions(undefined, { Amiri: {} }), { Amiri: { fonts: [] } });
    assert.deepEqual(mergeFontDefinitions(), {});
  });

  it('keys a face by unquoted family, numeric weight and style', async () => {
    const { faceKey } = await import('../scripts/foundry-smoke/parity/bundle.mjs');
    assert.equal(
      faceKey({ family: '"Roboto Slab"', weight: 'bold', style: 'normal' }),
      'Roboto Slab|700|normal'
    );
    assert.equal(
      faceKey({ family: 'Roboto', weight: 'normal', style: 'italic' }),
      'Roboto|400|italic'
    );
    assert.equal(
      faceKey({ family: "'Amiri'", weight: '400', style: 'normal' }),
      'Amiri|400|normal'
    );
    assert.notEqual(
      faceKey({ family: 'Roboto', weight: '400', style: 'normal' }),
      faceKey({ family: 'Roboto', weight: '700', style: 'normal' })
    );
  });
});
