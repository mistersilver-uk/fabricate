/**
 * The Primitive Lab's browser-free harness: the Foundry globals one specimen realm
 * runs under, and the catalogue reader and mounted-set comparison `npm run lab:check` decides on.
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { PRIMITIVE_LAB_ERROR_CODES } from '../scripts/lib/primitiveLabErrors.js';
import {
  CATALOGUE_DIRECTORY,
  CATALOGUE_README,
  catalogueEntries,
  catalogueFiles,
  cataloguePaths,
  describeLiveLabelMismatch,
  describeMountFailure,
  describePartialMismatch,
  describeSectionMismatch,
  describeUnstableSizes,
  describeUnwidenedInsetSpecimens,
  describeWideBesideSpecimens,
  emptyCatalogueMessage,
  expectedSpecimenCount,
  readLabExpectations,
} from '../scripts/lib/primitiveLabSmoke.js';
import { getFoundryCuratedIconDefinitionsForMajor } from '../src/ui/svelte/util/essenceIcons.js';
import { FOUNDRY_CURATED_ICON_DEFINITIONS } from '../src/ui/svelte/util/foundryIconVocabulary.js';

import { byCodePoint } from './helpers/codePointOrder.js';
import { readDesignLibrary } from './helpers/designLibrary.js';
import { readLibrarySections } from './helpers/designLibrarySections.js';
import CHROME_PROVENANCE from './view-lab/chrome-provenance.json' with { type: 'json' };
import { installFoundryShim } from './view-lab/foundry/installFoundryShim.js';
import {
  MINIMAL_LAB_WORLD_FIELDS,
  createMinimalLabWorld,
} from './view-lab/foundry/minimalLabWorld.js';
import { waitFor } from './view-lab/primitives/fixtureActs.js';
import { fixtureImporters, loadFixture } from './view-lab/primitives/fixtures.js';
import {
  MAX_APPLIED_RESIZES,
  createSizeGovernor,
  describeHost,
  insetOf,
  layoutFor,
  spansTheRow,
} from './view-lab/primitives/hostLayout.js';
import {
  LAB_RELEASE,
  installPrimitiveLabFoundry,
  parseLabRelease,
} from './view-lab/primitives/labFoundry.js';
import { readSlotBox, readSlotInset, readSlotWindow } from './view-lab/primitives/slot.js';
import { createActTurns } from './view-lab/primitives/specimenProtocol.js';
import {
  SPECIMEN_SNIPPET_NAMES,
  readSpecimenSnippets,
} from './view-lab/primitives/specimenSnippets.js';
import { armReadyWatchdog } from './view-lab/primitives/specimenWatchdog.js';
import { worktreeWatchIgnores } from './view-lab/watchIgnore.js';

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const SHIM_PATH = 'tests/view-lab/foundry/installFoundryShim.js';

/** A `game.i18n` pair for building the minimal world outside a browser. */
const STUB_I18N = Object.freeze({ localize: (key) => key, format: (key) => key });

test('every world field the Foundry shim reads is supplied by the world it is given', () => {
  const shimSource = readFileSync(path.join(REPO_ROOT, SHIM_PATH), 'utf8');
  const reads = [
    ...new Set([...shimSource.matchAll(/\bworld\.([A-Za-z_$][\w$]*)/g)].map((m) => m[1])),
  ];
  const keys = Object.keys(createMinimalLabWorld({ i18n: STUB_I18N }));
  assert.ok(reads.length > 3, `the shim scan found ${reads.length} \`world.\` reads`);
  assert.deepEqual(keys.toSorted(byCodePoint), [...MINIMAL_LAB_WORLD_FIELDS].sort(byCodePoint));
  for (const field of reads.sort(byCodePoint)) {
    assert.ok(
      keys.includes(field),
      `${SHIM_PATH} reads \`world.${field}\` and createMinimalLabWorld() declares no such key, ` +
        'which fails late, inside whichever closure first reads it'
    );
  }
});

test('the minimal lab world fails closed without its i18n pair or seed', () => {
  const pattern = { name: 'TypeError', code: PRIMITIVE_LAB_ERROR_CODES.I18N_STUB_REQUIRED };
  assert.throws(() => createMinimalLabWorld(), pattern);
  assert.throws(() => createMinimalLabWorld({ i18n: { localize: STUB_I18N.localize } }), pattern);
  assert.throws(() => createMinimalLabWorld({ i18n: { format: STUB_I18N.format } }), pattern);
  assert.throws(() => createMinimalLabWorld({ i18n: STUB_I18N, seed: NaN }), {
    name: 'TypeError',
    code: PRIMITIVE_LAB_ERROR_CODES.SEED_REQUIRED,
  });
});

/**
 * Run `body` under installed globals, restoring them after.
 *
 * @param {() => {restore: () => void}} install Installs the globals.
 * @param {() => void} body The assertions.
 */
function withGlobals(install, body) {
  const shim = install();
  try {
    body();
  } finally {
    shim.restore();
  }
}

const installLab = () => installPrimitiveLabFoundry(STUB_I18N);
const installShared = () => installFoundryShim(createMinimalLabWorld({ i18n: STUB_I18N }));

test('the Primitive Lab declares the client release the harvested chrome is', () => {
  const [generation, build] = CHROME_PROVENANCE.foundryVersion.split('.').map(Number);
  assert.deepEqual(
    { ...LAB_RELEASE },
    { generation, build, version: CHROME_PROVENANCE.foundryVersion }
  );
  withGlobals(installLab, () => {
    assert.equal(globalThis.game.release, LAB_RELEASE);
    assert.equal(globalThis.game.version, CHROME_PROVENANCE.foundryVersion);
  });
});

/** The curated vocabulary this client offers when its loaded Font Awesome draws `gear` alone. */
const curatedUnderGearOnlyBundle = () =>
  getFoundryCuratedIconDefinitionsForMajor(undefined, {
    glyphsByName: new Map([['gear', 'u+f013']]),
  });

test('the Primitive Lab registers its release, so its curated vocabulary is the committed catalogue', () => {
  withGlobals(installLab, () => {
    assert.equal(curatedUnderGearOnlyBundle(), FOUNDRY_CURATED_ICON_DEFINITIONS);
  });
  assert.notEqual(
    curatedUnderGearOnlyBundle(),
    FOUNDRY_CURATED_ICON_DEFINITIONS,
    'restore clears the registration, so the vocabulary is measured again'
  );
});

test('the shared View Lab shim declares no release, and nothing registers one for the vocabulary', () => {
  withGlobals(installShared, () => {
    assert.equal(globalThis.game.release, undefined);
    assert.equal(globalThis.game.version, undefined);
  });
});

test('the lab release parse fails closed on anything but a positive generation and a build', () => {
  assert.deepEqual(
    { ...parseLabRelease('13.351') },
    { generation: 13, build: 351, version: '13.351' }
  );
  for (const malformed of ['14.x', 'x.365', '0.365', '-1.365', '14', '14.365.1', '']) {
    assert.throws(
      () => parseLabRelease(malformed),
      { name: 'TypeError', code: PRIMITIVE_LAB_ERROR_CODES.RELEASE_MALFORMED },
      JSON.stringify(malformed)
    );
  }
});

test('the Foundry shim answers getDragEventData on both TextEditor faces, {} on failure', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const drag = (text) => ({ dataTransfer: { getData: () => text } });
  withGlobals(installShared, () => {
    const editor = globalThis.foundry.applications.ux.TextEditor;
    for (const face of [editor, editor.implementation]) {
      assert.deepEqual(face.getDragEventData(drag('{"uuid":"Item.a"}')), { uuid: 'Item.a' });
      assert.deepEqual(face.getDragEventData(drag('not json')), {});
      assert.deepEqual(face.getDragEventData({}), {}, 'a non-DragEvent answers {}, as core does');
    }
  });
  assert.equal(warn.mock.callCount(), 2, 'core warns once per non-DragEvent');
});

/**
 * Build a throwaway repository root holding a catalogue, and run something against it.
 *
 * @param {Record<string, string>} files File name to contents, under the catalogue directory.
 * @param {(root: string) => void} run The body.
 */
function withCatalogueFixture(files, run) {
  const root = mkdtempSync(path.join(tmpdir(), 'fabricate-primitive-lab-'));
  try {
    const directory = path.join(root, CATALOGUE_DIRECTORY);
    mkdirSync(directory, { recursive: true });
    for (const [name, contents] of Object.entries(files)) {
      writeFileSync(path.join(directory, name), contents, 'utf8');
    }
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('the catalogue reader reads every JSON file and nothing else', () => {
  withCatalogueFixture(
    {
      'controls.json': JSON.stringify([{ path: 'a.svelte' }, { path: 'b.svelte' }]),
      'marks.json': JSON.stringify([{ path: 'c.svelte' }]),
      [CATALOGUE_README]: '# not a catalogue file',
    },
    (root) => {
      assert.deepEqual(catalogueFiles(root), ['controls.json', 'marks.json']);
      assert.equal(expectedSpecimenCount(root), 3);
      assert.deepEqual(cataloguePaths(root), ['a.svelte', 'b.svelte', 'c.svelte']);
      assert.deepEqual(
        catalogueEntries(root).map((entry) => `${entry.file}[${entry.index}]`),
        ['controls.json[0]', 'controls.json[1]', 'marks.json[0]'],
        'every row must carry where it came from'
      );
    }
  );
});

test('the catalogue reader refuses a file that is not an array of rows', () => {
  withCatalogueFixture({ 'controls.json': JSON.stringify({ path: 'a.svelte' }) }, (root) => {
    assert.throws(() => catalogueEntries(root), {
      name: 'TypeError',
      code: PRIMITIVE_LAB_ERROR_CODES.CATALOGUE_NOT_ARRAY,
    });
  });
});

test('an empty catalogue is refused rather than run', () => {
  withCatalogueFixture({}, (root) => {
    assert.equal(expectedSpecimenCount(root), 0);
    assert.match(
      emptyCatalogueMessage(root),
      /would make it pass over a page that mounted nothing/
    );
  });
});

test('the mounted-set comparison catches a count, an identity and a multiplicity disagreement', () => {
  const expected = ['a.svelte', 'b.svelte'];
  assert.equal(
    describeMountFailure({ expected, mounted: [...expected], reported: 2 }),
    null,
    'an agreeing page must produce no failure'
  );
  assert.match(
    describeMountFailure({ expected, mounted: ['a.svelte'], reported: 1 }),
    /never mounted: b\.svelte/
  );
  assert.match(
    describeMountFailure({ expected, mounted: ['a.svelte', 'z.svelte'], reported: 2 }),
    /mounted but not catalogued: z\.svelte/,
    'the count agrees and the identity does not'
  );
  assert.match(
    describeMountFailure({ expected, mounted: [...expected], reported: 0 }),
    /the page reported 0 mounted/
  );
  assert.match(
    describeMountFailure({
      expected: ['a.svelte', 'a.svelte', 'b.svelte'],
      mounted: ['a.svelte', 'b.svelte'],
      reported: 3,
    }),
    /a\.svelte: catalogued 2, mounted 1/,
    'a path catalogued twice and mounted once must be reported by name and by both counts'
  );
  assert.match(
    describeMountFailure({ expected, mounted: ['a.svelte', 'a.svelte', 'b.svelte'], reported: 2 }),
    /a\.svelte: catalogued 1, mounted 2/,
    'a path mounted more often than catalogued is a disagreement even when the count agrees'
  );
});

test('a row inset is a positive pixel count, and absent means none', () => {
  assert.equal(readSlotInset({}), 0);
  assert.equal(readSlotInset({ inset: 12 }), 12);
  for (const inset of [0, -4, '12', NaN, null]) {
    assert.throws(
      () => readSlotInset({ inset }),
      { name: 'TypeError', code: PRIMITIVE_LAB_ERROR_CODES.INSET_INVALID },
      String(inset)
    );
  }
});

test('a row slot is an object of known keys holding positive pixel sizes', () => {
  assert.equal(readSlotBox({}), null);
  assert.deepEqual(readSlotBox({ slot: { width: 300 } }), { width: 300 });
  for (const slot of [null, 'wide', ['width'], 7]) {
    assert.throws(() => readSlotBox({ slot }), {
      name: 'TypeError',
      code: PRIMITIVE_LAB_ERROR_CODES.SLOT_NOT_OBJECT,
    });
  }
  assert.throws(() => readSlotBox({ slot: { depth: 10 } }), {
    name: 'Error',
    code: PRIMITIVE_LAB_ERROR_CODES.SLOT_KEY_UNKNOWN,
  });
  for (const width of [0, -4, '300', NaN, Infinity]) {
    assert.throws(() => readSlotBox({ slot: { width } }), {
      name: 'TypeError',
      code: PRIMITIVE_LAB_ERROR_CODES.SLOT_SIZE_INVALID,
    });
  }
});

test('a row names only the snippets a specimen renders, each as a node array', () => {
  assert.ok(SPECIMEN_SNIPPET_NAMES.length > 0, 'a specimen renders no named snippet at all');
  assert.deepEqual(readSpecimenSnippets({}), {});
  const snippets = { body: ['Body text'], footer: [{ tag: 'button', text: 'Close' }] };
  assert.deepEqual(readSpecimenSnippets({ snippets }), snippets);
  assert.throws(() => readSpecimenSnippets({ snippets: { header: [] } }), {
    name: 'Error',
    code: PRIMITIVE_LAB_ERROR_CODES.SNIPPET_UNKNOWN,
  });
  assert.throws(() => readSpecimenSnippets({ snippets: { body: 'text' } }), {
    name: 'TypeError',
    code: PRIMITIVE_LAB_ERROR_CODES.SNIPPET_NOT_NODES,
  });
});

test('a row names only the snippets a specimen renders, and never an array', () => {
  assert.throws(() => readSpecimenSnippets({ snippets: [] }), {
    name: 'TypeError',
    code: PRIMITIVE_LAB_ERROR_CODES.SNIPPETS_NOT_OBJECT,
  });
  assert.throws(() => readSpecimenSnippets({ snippets: ['body'] }), {
    name: 'TypeError',
    code: PRIMITIVE_LAB_ERROR_CODES.SNIPPETS_NOT_OBJECT,
  });
});

test('LiveSpecimen.svelte declares one snippet per name a row may supply, and no other', () => {
  const source = readFileSync(
    path.join(REPO_ROOT, 'tests/view-lab/primitives/LiveSpecimen.svelte'),
    'utf8'
  );
  const declared = [...source.matchAll(/\{#snippet (\w+)\(/g)].map((match) => match[1]);
  for (const name of SPECIMEN_SNIPPET_NAMES) {
    assert.ok(
      declared.includes(name),
      `SPECIMEN_SNIPPET_NAMES lists \`${name}\` and LiveSpecimen.svelte has no \`{#snippet ${name}(\``
    );
  }
  assert.deepEqual(
    declared.filter((name) => name !== 'nodes').toSorted(byCodePoint),
    [...SPECIMEN_SNIPPET_NAMES].sort(byCodePoint),
    'LiveSpecimen.svelte declares a snippet SPECIMEN_SNIPPET_NAMES does not list'
  );
});

test('each named snippet in LiveSpecimen.svelte renders the row’s snippet of the same name', () => {
  const source = readFileSync(
    path.join(REPO_ROOT, 'tests/view-lab/primitives/LiveSpecimen.svelte'),
    'utf8'
  );
  const bodies = [...source.matchAll(/\{#snippet (\w+)\(\)\}(.*?)\{\/snippet\}/gs)];
  const routed = bodies.map(([, name, body]) => [
    name,
    [...body.matchAll(/snippets\.(\w+)/g)].map((match) => match[1]),
  ]);
  assert.deepEqual(
    routed.map(([name]) => name).toSorted(byCodePoint),
    [...SPECIMEN_SNIPPET_NAMES].sort(byCodePoint),
    'every snippet name must be declared as a parameterless snippet'
  );
  for (const [name, reads] of routed) {
    assert.deepEqual(reads, [name], `{#snippet ${name}()} must render snippets.${name} alone`);
  }
});

test('a row stands in the manager window unless it names the player window', () => {
  assert.equal(readSlotWindow({}), 'manager');
  assert.equal(readSlotWindow({ window: 'player' }), 'player');
  assert.throws(() => readSlotWindow({ window: 'app' }), {
    name: 'Error',
    code: PRIMITIVE_LAB_ERROR_CODES.WINDOW_UNKNOWN,
  });
  const windows = catalogueEntries(REPO_ROOT).map((entry) => readSlotWindow(entry.row));
  assert.ok(windows.includes('player'), 'no row stands in the player window, so it has no domain');
});

test('an inset beside a boxed slot is refused, not silently dropped', () => {
  assert.throws(() => readSlotInset({ inset: 12, slot: { width: 300, height: 200 } }), {
    name: 'Error',
    code: PRIMITIVE_LAB_ERROR_CODES.INSET_BESIDE_SLOT,
  });
  assert.equal(readSlotInset({ inset: 12 }), 12);
});

const HOST = { display: 'block', maxWidth: 'none', drawnWidth: 300, availableWidth: 300 };

test('a block host presizes its specimen frame to the width it drew, before the first report', () => {
  assert.equal(describeHost(HOST).presize, '300px');
  assert.equal(describeHost({ ...HOST, drawnWidth: 180.2 }).presize, '181px');
  assert.equal(describeHost({ ...HOST, display: 'inline-block' }).presize, '');
  assert.equal(describeHost({ ...HOST, display: 'inline-block' }).fill, false);
});

test('a stretched host leaves the width to the page and a sized host keeps its own', () => {
  assert.equal(describeHost(HOST).inlineSize, '');
  assert.equal(describeHost({ ...HOST, drawnWidth: 180 }).inlineSize, '180px');
  assert.equal(describeHost({ ...HOST, maxWidth: '300px' }).maxInlineSize, '300px');
});

test('an uncapped sized host widens by its row inset on both sides; a capped one holds it', () => {
  const tile = { ...HOST, drawnWidth: 56, availableWidth: 718, inset: 8 };
  assert.equal(describeHost(tile).inlineSize, '72px');
  assert.equal(describeHost(tile).presize, '72px');
  const panel = { ...HOST, availableWidth: 718, maxWidth: '300px', inset: 12 };
  assert.equal(describeHost(panel).inlineSize, '300px');
  assert.equal(describeHost(panel).maxInlineSize, '300px');
  assert.equal(describeHost({ ...HOST, inset: 12 }).inlineSize, '');
  assert.equal(describeHost({ ...HOST, inset: 12 }).presize, '300px', 'a stretched host adds none');
});

test('the host says whether its drawing stretched and whether an inset widens its slot', () => {
  const decision = (facts) => {
    const { stretched, widened } = describeHost({
      ...HOST,
      availableWidth: 718,
      inset: 8,
      ...facts,
    });
    return { stretched, widened };
  };
  assert.deepEqual(decision({ drawnWidth: 718 }), { stretched: true, widened: false });
  assert.deepEqual(decision({ drawnWidth: 0 }), { stretched: false, widened: false });
  assert.deepEqual(decision({ maxWidth: '460px' }), { stretched: false, widened: false });
  assert.deepEqual(decision({ drawnWidth: 56 }), { stretched: false, widened: true });
});

const PARENT = {
  display: 'flex',
  clientWidth: 742,
  paddingLeft: 12,
  paddingRight: 12,
};

const TILE = { display: 'flex', maxWidth: 'none', drawnWidth: 56, parent: PARENT };

test('the page measures a drawing within its parent padding, and pads it by the row inset', () => {
  const tile = TILE;
  assert.equal(layoutFor(tile, { inset: 8 }).inlineSize, '72px');
  assert.equal(layoutFor(tile, {}).inlineSize, '56px');
  const stretched = { ...tile, drawnWidth: 718 };
  assert.equal(layoutFor(stretched, { inset: 8 }).inlineSize, '', 'the padding is subtracted');
  assert.equal(layoutFor(stretched, { inset: 8 }).presize, '718px');
  assert.equal(layoutFor(tile, {}).spansRow, false);
});

test('a malformed inset adds nothing, since the specimen reports it itself', () => {
  assert.equal(insetOf({ inset: 8 }), 8);
  assert.equal(insetOf({ inset: -4 }), 0);
  assert.equal(insetOf({ inset: 8, slot: { width: 300, height: 200 } }), 0);
  assert.equal(insetOf({}), 0);
});

test('a specimen takes a row beneath its drawing in a grid, and stays inline in a flex row', () => {
  assert.equal(spansTheRow({ display: 'grid' }), true);
  assert.equal(spansTheRow({ display: 'inline-grid' }), true);
  assert.equal(spansTheRow({ display: 'flex' }), false);
  assert.equal(spansTheRow({ display: 'block' }), false);
  assert.equal(layoutFor({ ...TILE, parent: { ...PARENT, display: 'grid' } }, {}).spansRow, true);
});

test('a host that drew no width (display: contents) is left to the page, never collapsed to 0px', () => {
  const host = describeHost({ ...HOST, display: 'contents', drawnWidth: 0 });
  assert.equal(host.inlineSize, '');
  assert.equal(host.presize, '');
  assert.equal(host.fill, true);
});

test('an identical report is a no-op and a changed one applies', () => {
  const admit = createSizeGovernor();
  assert.equal(admit({ width: 300, height: 80, fill: true }, 'mounted'), 'apply');
  assert.equal(admit({ width: 300, height: 80, fill: true }, 'resize'), 'same');
  assert.equal(admit({ width: 300, height: 90, fill: true }, 'resize'), 'apply');
  assert.equal(admit({ width: 300, height: 90, fill: false }, 'resize'), 'apply');
});

test('a height that follows its own iframe stops at the cap instead of growing', () => {
  const admit = createSizeGovernor();
  // A `min-height: 100vh` specimen: its content is as tall as the iframe viewport plus a border.
  let iframeHeight = 10;
  let applied = 0;
  let decision = admit({ width: 300, height: iframeHeight }, 'mounted');
  for (let report = 0; report < 1000 && decision !== 'runaway'; report += 1) {
    iframeHeight += 2;
    decision = admit({ width: 300, height: iframeHeight }, 'resize');
    if (decision === 'apply') applied += 1;
  }
  assert.equal(decision, 'runaway');
  assert.equal(applied, MAX_APPLIED_RESIZES);
  assert.ok(iframeHeight < 200, `the height ran to ${iframeHeight}px before stopping`);
});

test('iframes that moved after ready are reported by name, and steady ones are not', () => {
  const steady = [{ specimen: 'a.svelte', width: 300, height: 40 }];
  assert.equal(describeUnstableSizes(steady, [{ ...steady[0] }]), null);
  assert.match(
    describeUnstableSizes(steady, [{ specimen: 'a.svelte', width: 300, height: 52 }]),
    /a\.svelte: 300x40 at ready, 300x52 after/
  );
  assert.match(
    describeUnstableSizes(steady, [{ specimen: 'a.svelte', width: 310, height: 40 }]),
    /a\.svelte: 300x40 at ready, 310x40 after/
  );
  assert.match(describeUnstableSizes(steady, []), /a\.svelte: 300x40 at ready, gone after/);
});

/** Two library sections as `readLabExpectations` reads them, the second with no lede. */
const SECTIONS = Object.freeze([
  { id: 'controls', number: '06', title: 'Controls', ledes: ['Every API below.'] },
  { id: 'pickers', number: '07', title: 'Pickers & bars', ledes: [] },
]);

/** The same sections as the page draws them, every part with a box. */
function drawnSections() {
  return SECTIONS.map((section) => ({
    ...section,
    title: ` ${section.title}\n`,
    ledes: section.ledes.map((lede) => lede.replace(' ', '\n  ')),
    unseen: [],
  }));
}

test('a page that drew every section, number, title and lede passes, whitespace aside', () => {
  assert.equal(describeSectionMismatch(SECTIONS, drawnSections()), null);
});

test('a missing section, a wrong title, a lost lede and a part with no box are each reported', () => {
  const drawn = drawnSections();
  assert.match(
    describeSectionMismatch(SECTIONS, drawn.slice(0, 1)),
    /drew sections controls; the library has controls, pickers/
  );
  assert.match(
    describeSectionMismatch(SECTIONS, [{ ...drawn[0], title: 'Inputs' }, drawn[1]]),
    /#controls drew title "Inputs", not Controls/
  );
  assert.match(
    describeSectionMismatch(SECTIONS, [{ ...drawn[0], ledes: [] }, drawn[1]]),
    /#controls drew 0 lede\(s\); the library has 1/
  );
  assert.match(
    describeSectionMismatch(SECTIONS, [{ ...drawn[0], unseen: ['number', 'lede 1'] }, drawn[1]]),
    /#controls drew no box for number, lede 1/
  );
  assert.match(
    describeSectionMismatch([{ ...SECTIONS[0], number: null }], [{ ...drawn[0], number: null }]),
    /#controls has no number in the library/
  );
  assert.match(describeSectionMismatch([], []), /yielded no `section\[id\]`/);
});

test('every beside specimen carries one live label, directly before it, keyed by entry', () => {
  const label = (entry, extra = {}) => ({ entry, text: 'live', paired: true, ...extra });
  const expected = { '<Stepper>': 1, '<Chip>': 1 };
  assert.equal(
    describeLiveLabelMismatch({ expected, labels: [label('<Stepper>'), label('<Chip>')] }),
    null
  );
  assert.match(
    describeLiveLabelMismatch({ expected, labels: [label('<Stepper>')] }),
    /<Chip> has 1 specimen\(s\) beside their drawing and 0 "live" label/
  );
  assert.match(
    describeLiveLabelMismatch({
      expected: { '<Stepper>': 1 },
      labels: [label('<Stepper>', { paired: false })],
    }),
    /not directly before its specimen in <Stepper>/
  );
});

test('a doubled label on one entry does not stand in for a missing one on another', () => {
  const labels = [1, 2].map(() => ({ entry: '<Stepper>', text: 'live', paired: true }));
  const problem = describeLiveLabelMismatch({ expected: { '<Stepper>': 1, '<Chip>': 1 }, labels });
  assert.equal(labels.length, 2, 'the page total matches the expected total of 2');
  assert.match(problem, /<Stepper> has 1 specimen\(s\) beside their drawing and 2 "live"/);
  assert.match(problem, /<Chip> has 1 specimen\(s\) beside their drawing and 0 "live"/);
  assert.match(
    describeLiveLabelMismatch({ expected: {}, labels }),
    /<Stepper> has 0 specimen\(s\) beside their drawing and 2/
  );
});

test('a label that does not read live is reported', () => {
  assert.match(
    describeLiveLabelMismatch({
      expected: { '<Stepper>': 1 },
      labels: [{ entry: '<Stepper>', text: '', paired: true }],
    }),
    /a label in <Stepper> reads "", not "live"/
  );
});

test('every partial specimen says so, once, in the chip directly before it', () => {
  const caption = (entry, text, paired = true) => ({ entry, text, paired });
  const expected = { '<Rail>': ['first section only'], '<ListRow>': ['b', 'a'] };
  const whole = [
    caption('<Rail>', 'first section only'),
    caption('<ListRow>', 'a'),
    caption('<ListRow>', 'b'),
  ];
  assert.equal(describePartialMismatch({ expected, captions: whole }), null);
  assert.match(
    describePartialMismatch({ expected, captions: whole.slice(1) }),
    /<Rail> catalogues partial \["first section only"\] and the page says \[\]/
  );
  assert.match(
    describePartialMismatch({ expected: {}, captions: [caption('<Rail>', 'x', false)] }),
    /not directly before its specimen in <Rail>/
  );
  assert.match(
    describePartialMismatch({
      expected,
      captions: [...whole.slice(0, 2), caption('<ListRow>', 'c')],
    }),
    /<ListRow> catalogues partial/
  );
});

test('a filling specimen beside its drawing is no wider than the drawing', () => {
  const pair = { entry: '<NavSidebar>', specimen: 'NavSidebar.svelte', width: 72, drawn: 72 };
  assert.equal(describeWideBesideSpecimens([pair, { ...pair, width: 72.6, drawn: 71.8 }]), null);
  assert.equal(describeWideBesideSpecimens([{ ...pair, drawn: 56, inset: 8 }]), null);
  assert.match(
    describeWideBesideSpecimens([{ ...pair, drawn: 56, inset: 4 }]),
    /72px beside a 56px/
  );
  assert.match(
    describeWideBesideSpecimens([{ ...pair, width: 300 }]),
    /<NavSidebar> \/ NavSidebar\.svelte: 300px beside a 72px drawing/
  );
});

test('a slot whose row has an inset is widened by it unless its drawing is capped', () => {
  const slot = { entry: '<SlotTile>', specimen: 'SlotTile.svelte', width: 72, drawn: 56, inset: 8 };
  assert.equal(describeUnwidenedInsetSpecimens([slot, { ...slot, width: 71.5 }]), null);
  assert.match(
    describeUnwidenedInsetSpecimens([{ ...slot, width: 56 }]),
    /<SlotTile> \/ SlotTile\.svelte: 56px for a 56px drawing with a 8px inset/
  );
  assert.equal(describeUnwidenedInsetSpecimens([{ ...slot, width: 56, capped: true }]), null);
  assert.equal(describeUnwidenedInsetSpecimens([{ ...slot, width: 56, inset: undefined }]), null);
});

test('lab:check expects every library section and every catalogued beside specimen', () => {
  const { sections, beside, besideByEntry, partialByEntry } = readLabExpectations(REPO_ROOT);
  assert.deepEqual(sections, readLibrarySections(readDesignLibrary()).sections);
  assert.ok(sections.length > 10, `${sections.length} sections, so the reader is not reading`);
  assert.ok(
    sections.some((section) => section.ledes.length > 0),
    'no section carries a lede, so the lede comparison has no domain'
  );
  assert.ok(
    beside > 0 && beside < expectedSpecimenCount(REPO_ROOT),
    `${beside} beside specimens, so the liveness decision is not deciding`
  );
  assert.equal(
    Object.values(besideByEntry).reduce((total, count) => total + count, 0),
    beside,
    'the per-entry keys must account for every beside specimen'
  );
  assert.ok(
    Object.keys(besideByEntry).length > 0 && Object.keys(besideByEntry).every((key) => key !== '?'),
    'every beside specimen is keyed by the heading of its own entry'
  );
  const partial = catalogueEntries(REPO_ROOT).filter((entry) => entry.row.partial).length;
  assert.ok(partial > 1, `${partial} partial rows, so the partial caption has no domain`);
  assert.equal(Object.values(partialByEntry).flat().length, partial);
});

test('the lab watcher ignores the worktrees of the served root and never the served tree itself', () => {
  const ignored = (root, file) =>
    worktreeWatchIgnores(root).some((glob) => file.startsWith(glob.replace(/\*\*$/, '')));
  const primary = path.resolve('/work/fabricate');
  const lane = path.join(primary, '.worktrees', '1487', 'lane');
  assert.ok(ignored(primary, path.join(lane, 'src', 'a.svelte').replaceAll(path.sep, '/')));
  assert.ok(!ignored(primary, path.join(primary, 'src', 'a.svelte').replaceAll(path.sep, '/')));
  // Served FROM a worktree: its own files sit under `.worktrees/` of the primary checkout.
  assert.ok(!ignored(lane, path.join(lane, 'src', 'a.svelte').replaceAll(path.sep, '/')));
  for (const glob of worktreeWatchIgnores(lane))
    assert.ok(!glob.includes(String.fromCodePoint(92)));
});

test('a specimen document that never announces ready is reported once its load has passed', () => {
  const calls = [];
  const timers = {
    setTimeout: (fn, ms) => {
      calls.push({ fn, ms });
      return calls.length;
    },
    clearTimeout: (handle) => {
      calls.push({ cleared: handle });
    },
  };
  const frame = new EventTarget();
  let silent = 0;
  armReadyWatchdog(frame, () => (silent += 1), timers, 50);
  assert.equal(calls.length, 0, 'the clock must not start before the document has loaded');
  frame.dispatchEvent(new Event('load'));
  assert.equal(calls[0].ms, 50);
  calls[0].fn();
  assert.equal(silent, 1);

  const answering = new EventTarget();
  const cancel = armReadyWatchdog(answering, () => (silent += 1), timers, 50);
  answering.dispatchEvent(new Event('load'));
  cancel();
  assert.ok(
    calls.some((call) => call.cleared === 2),
    'READY must cancel the pending watchdog'
  );
});

test('a fixture is keyed on its file name, and an unknown one is refused by name', async () => {
  const module = { default: 'Chip fixture' };
  const importers = fixtureImporters({ './fixtures/ChipRemovable.svelte': async () => module });
  assert.deepEqual(Object.keys(importers), ['ChipRemovable']);
  assert.equal(await loadFixture('ChipRemovable', importers), module);
  await assert.rejects(loadFixture('NoSuchFixture', importers), {
    name: 'Error',
    code: PRIMITIVE_LAB_ERROR_CODES.FIXTURE_UNKNOWN,
  });
  await assert.rejects(loadFixture('toString', importers), {
    name: 'Error',
    code: PRIMITIVE_LAB_ERROR_CODES.FIXTURE_UNKNOWN,
  });
});

test('act turns run one at a time, in the order asked, and an errored asker leaves the queue', () => {
  const turns = createActTurns();
  const granted = [];
  const ask = (id) =>
    turns.request(id, () => {
      granted.push(id);
    });
  ask('a');
  ask('b');
  ask('c');
  assert.deepEqual(granted, ['a'], 'a second turn never starts while the first is held');
  turns.release('b');
  turns.release('a');
  assert.deepEqual(granted, ['a', 'c'], 'a withdrawn asker is skipped; the next waiting one acts');
  turns.release('a');
  assert.deepEqual(granted, ['a', 'c'], 'releasing a turn not held grants nothing');
  turns.release('c');
  ask('d');
  assert.deepEqual(granted, ['a', 'c', 'd']);
});

test('an act’s wait gives up on a real timer, though the lab pins the clock', async () => {
  const pinned = Date.now;
  Date.now = () => 0;
  try {
    const started = performance.now();
    await assert.rejects(
      waitFor(() => false, 'the open panel', 50),
      { name: 'Error', code: PRIMITIVE_LAB_ERROR_CODES.WAIT_TIMED_OUT }
    );
    assert.ok(performance.now() - started < 1000, 'the wait outlived its limit');
  } finally {
    Date.now = pinned;
  }
});
