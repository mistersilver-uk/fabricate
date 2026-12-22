// Source-pin contract for the player Journal screen (Slice B).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { measureImporters } from '../../scripts/lib/componentImporters.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { buildPlayerNavItems } from '../../src/ui/playerNavModel.js';
import { JOURNAL_RUN_REASON_KEYS } from '../../src/ui/presenters/journalRunReasons.js';
import { calledName, parseModule, walkNodes } from '../helpers/moduleAst.js';
import { importsModule, parseComponent } from '../helpers/svelteStructureContract.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function read(relPath) {
  return readFileSync(resolve(__dirname, relPath), 'utf8');
}

const rootSource = read('../../src/ui/svelte/apps/FabricateAppRoot.svelte');
const topBarSource = read('../../src/ui/svelte/apps/journal/JournalTopBarChips.svelte');
const viewSource = read('../../src/ui/svelte/apps/journal/JournalView.svelte');
const detailSource = read('../../src/ui/svelte/apps/journal/RunDetail.svelte');
const statusSource = read('../../src/ui/svelte/apps/journal/journalRunStatus.js');
const actionsSource = read('../../src/ui/svelte/apps/journal/ActionsPanel.svelte');
const stepSource = read('../../src/ui/svelte/apps/journal/StepDetails.svelte');
const historySource = read('../../src/ui/svelte/apps/journal/HistoricalRunDetail.svelte');
const cssSource = readStylesheet();
const enLang = JSON.parse(read('../../lang/en.json'));

function resolveLangKey(key) {
  return key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), enLang);
}

describe('FabricateAppRoot Journal wiring', () => {
  it('renders JournalView on the journal tab (every tab now routes to a real view)', () => {
    // Structural rather than textual, so an import reorder cannot red it.
    assert.ok(
      importsModule(parseComponent(rootSource), './journal/JournalView.svelte'),
      'imports JournalView'
    );
    // `tab.tabId`, not `tab.id`: a rail entry is addressed by its route key
    // and carries the bare tab id separately, so a Core branch reads the bare id.
    assert.ok(rootSource.includes("tab.tabId === 'journal'"), 'branches on the journal tab');
    assert.ok(rootSource.includes('<JournalView {services} />'), 'renders JournalView with services');
    assert.ok(!rootSource.includes('fabricate-app-placeholder'), 'the coming-soon placeholder is gone now the alchemy tab is implemented');
  });

  it('feeds an active-run count badge from the shared store navCount', () => {
    assert.ok(rootSource.includes('services?.journal?.navCount'), 'badge count comes from the store navCount getter');
    const markersFor = (count) =>
      buildPlayerNavItems([{ routeKey: 'journal', count, badge: null }], 'journal')[0].markers;
    assert.deepEqual(markersFor(0), [], 'badge only renders for a positive count');
    assert.equal(markersFor(2)[0].value, 2);
  });

  it('registers shell-level Journal refresh so the badge stays fresh while the tab is closed', () => {
    assert.ok(rootSource.includes('subscribeWorldTime'), 'shell subscribes to world-time changes');
    assert.ok(rootSource.includes('subscribeSceneChange'), 'shell subscribes to scene changes');
    assert.ok(rootSource.includes('services?.journal?.load?.(true)'), 'shell quietly re-loads on those events');
    assert.ok(rootSource.includes('!store.loadedOnce'), 'shell guards its one-time initial load via loadedOnce');
  });

  it('places the read-only shared world clock and the sessions chips in the Journal top bar', () => {
    assert.ok(importsModule(parseComponent(rootSource), './journal/JournalTopBarChips.svelte'));
    const topBar = parseComponent(topBarSource);
    assert.ok(importsModule(topBar, '../../components/WorldClockChip.svelte'));
    assert.ok(importsModule(topBar, '../../../presenters/worldTimeLabel.js'), 'the clock formatter');
  });
});

describe('JournalView layout + effects', () => {
  it('uses the prototype two-zone layout and stacks Active, Finished, then Detail', () => {
    const narrowBreakpoint = '@container fabricate-journal (max-width: 960px)';

    assert.ok(viewSource.includes('grid-template-columns: 336px minmax(0, 1fr)'), 'declares the prototype browse width and flexible detail track');
    assert.ok(viewSource.includes('container: fabricate-journal / inline-size;'), 'establishes the named size container');
    assert.ok(
      viewSource.includes(narrowBreakpoint),
      'uses the shared reachable 960px narrow breakpoint'
    );
    assert.ok(
      viewSource.slice(viewSource.indexOf(narrowBreakpoint)).includes('grid-template-columns: 1fr;'),
      'reflows to a single column at the narrow breakpoint'
    );
    assert.ok(viewSource.includes('.journal-browse-lists {\n      display: contents;'), 'list sections become consecutive stacked regions');
    assert.ok(viewSource.includes('.journal-detail-pane {\n      min-height: 220px;'), 'Detail remains reachable below both lists');
  });

  it('composes the required shared search, status, and independent pager controls', () => {
    assert.ok(viewSource.includes('<div class="journal-search-field">'));
    assert.equal(
      viewSource.includes('<Field as="div" class="journal-search-field">'),
      false,
      'the search primitive is not nested in Field, whose descendant input rules override its chrome'
    );
    assert.ok(
      viewSource.includes('.journal-search-field {\n    display: grid;'),
      'the search wrapper uses grid so the primitive flex basis cannot grow the header'
    );
    assert.ok(
      viewSource.includes(
        '.journal-search-field > :global(.journal-search-control) {\n    min-width: 0;'
      ),
      'the search primitive can fit the compact search/kind grid without overlapping the kind control'
    );
    assert.ok(/<SearchField[\s/>]/.test(viewSource));
    assert.ok(viewSource.includes('class="journal-search-control"'));
    // The journal search is the 38px shell like every non-compact search: the
    // `size="30"` it passed named no rung and is gone.
    assert.ok(
      !/<SearchField\b(?:(?!\/>)[\s\S])*?\bsize=/.test(viewSource),
      'the journal search passes no size'
    );
    assert.equal(viewSource.includes("import Field from '../../components/Field.svelte'"), false);
    assert.equal(viewSource.includes('Filters.SearchKicker'), false, 'the accessible search name is not duplicated as a visible kicker');
    assert.ok(
      viewSource.includes('.journal-browse-controls {\n    display: grid;\n    grid-template-columns: minmax(0, 1fr);'),
      'search and kind remain full-width stacked controls'
    );
    assert.ok(viewSource.includes('journal?.activePageItems'));
    assert.ok(viewSource.includes('onPageChange={(value) => journal?.setActivePage?.(value)}'));
    assert.ok(viewSource.includes('onPageChange={(value) => journal?.setHistoryPage?.(value)}'));
  });

  it('reads the shared store', () => {
    assert.ok(viewSource.includes('services?.journal'), 'reads the shared journal store');
  });

  it('reads only the authoritative gathering-yield projection', () => {
    assert.ok(detailSource.includes('run?.gatheringYield'));
    assert.equal(detailSource.includes('run?.yieldScale'), false);
    assert.equal(detailSource.includes('run?.dropRows'), false);
    assert.equal(detailSource.includes('run?.outcomeTiers'), false);
    assert.equal(detailSource.includes('run?.routedTiers'), false);
  });

  it('hosts the re-fetch effects (actor change, scene, world-time tick)', () => {
    assert.ok(viewSource.includes('subscribeSceneChange(() => journal?.load?.(true))'), 'scene-change quiet reload');
    assert.ok(viewSource.includes('subscribeWorldTime('), 'world-time subscription present');
    assert.ok(viewSource.includes('journal?.tickWorldTime?.()'), 'ticks world time so countdowns recompute');
    assert.ok(viewSource.includes('services?.actorBar?.selectedActorId'), 'tracks the selected actor');
  });
});

describe('Journal status vocabulary + actions', () => {
  it('mirrors the RuntimeStatePill vocabulary (ready=green play, in progress=info gear)', () => {
    assert.ok(statusSource.includes('fa-circle-play'), 'ready uses the play icon');
    // `waiting` has no look of its own. It shares the `inProgress`
    // descriptor object outright, so the map holds no warning hourglass for it, not merely an
    // unreferenced one.
    assert.ok(statusSource.includes('fa-gear'), 'the merged active badge uses the gear icon');
    // The hourglass appears only on the two attention members a resting step and an empty supply
    // wear; the status map itself does not hold it.
    const attentionStart = statusSource.indexOf('RESTING_ATTENTION');
    assert.equal(statusSource.slice(0, attentionStart).includes('fa-hourglass-half'), false, 'the waiting icon is absent from the status map');
    assert.ok(statusSource.includes('waiting: IN_PROGRESS_PRESENTATION'), 'and it is the SAME object, not a copy');
    assert.ok(statusSource.includes('fa-circle-check'), 'succeeded uses the check icon');
    assert.ok(statusSource.includes('fa-circle-xmark'), 'failed uses the xmark icon');
    assert.ok(statusSource.includes("tone: 'success'"), 'ready/succeeded are the success tone');
    assert.ok(statusSource.includes("tone: 'neutral'"), 'cancelled/unknown are the neutral tone');
  });

  it('derives Trigger readiness from the time gate, never from run.status', () => {
    assert.ok(actionsSource.includes('availableAt <= now'), 'readiness is availableAt <= now');
    assert.equal(actionsSource.includes('run.status'), false, 'never reads run.status for readiness');
    assert.ok(actionsSource.includes("import RunActionBar from '../../components/RunActionBar.svelte'"));
    assert.ok(actionsSource.includes('<RunActionBar'));
  });
});

describe('Journal label mirrors resolve in lang/en.json (drift guard)', () => {
  it('resolves literal UI copy and every dynamic authority and progressive-mode label', () => {
    const sources = [viewSource, detailSource, actionsSource, stepSource];
    const literals = sources.flatMap((source) => [...source.matchAll(/'(FABRICATE\.App\.Journal\.[A-Za-z.]+)'/g)].map((match) => match[1]));
    // The authority vocabulary lives in the UI-free
    // `journalRunReasons.js` the player stores share. Imported rather than read as source
    // text: the map is exported, so a pin would be strictly weaker and costs a ledger entry.
    const reasons = Object.values(JOURNAL_RUN_REASON_KEYS);
    const modes = ['equal', 'exceed', 'partial'].map((mode) => `FABRICATE.App.Journal.Yields.AwardModes.${mode}`);
    assert.ok(reasons.length >= 40, 'authority label map was extracted');
    for (const key of new Set([...literals, ...reasons, ...modes])) {
      assert.equal(typeof resolveLangKey(key), 'string', `${key} resolves without an English fallback`);
    }
  });

  // The historical branch spells no whole key.
  // interpolated prefix, resolves it to an object and checks nothing beneath it, so deleting
  // `History.RollNotRecorded` passed every gate. Prefix and leaves both come from the AST.
  const textHelperKeys = (ast) => {
    const leaves = (node) => {
      if (node?.type === 'Literal' && typeof node.value === 'string') return [node.value];
      if (node?.type === 'ConditionalExpression')
        return [...leaves(node.consequent), ...leaves(node.alternate)];
      return [];
    };
    let prefix = null;
    const keys = [];
    for (const node of walkNodes(ast)) {
      if (
        node.type === 'VariableDeclarator' &&
        node.id?.name === 'text' &&
        calledName(node.init?.body) === 'localize'
      ) {
        prefix = node.init.body.arguments[0]?.quasis?.[0]?.value?.cooked ?? null;
      }
      if (calledName(node) === 'text') keys.push(...leaves(node.arguments?.[0]));
    }
    return { prefix, keys };
  };

  for (const [label, path, floor] of [
    ['the run state notice', '../../src/ui/svelte/apps/journal/runStateNotice.js', 4],
    ['the claim recovery dialog', '../../src/ui/svelte/apps/journal/runRecovery.js', 4],
  ]) {
    it(`resolves every prefixed label ${label} reads through its text helper`, () => {
      // These two are plain .js modules, so they parse with parseModule.
      const { prefix, keys } = textHelperKeys(parseModule(read(path)));
      assert.ok(prefix?.startsWith('FABRICATE.'), `the text helper localizes a prefix: ${prefix}`);
      assert.ok(keys.length >= floor, `extracted the text() call sites: ${keys.length}`);
      for (const key of new Set(keys)) {
        assert.equal(
          typeof resolveLangKey(prefix + key),
          'string',
          `${prefix}${key} must resolve to a string in lang/en.json`
        );
      }
    });
  }

  it('resolves every prefixed History label the historical branch reads through its text helper', () => {
    const ast = parseComponent(historySource);
    const leaves = (node) => {
      if (node?.type === 'Literal' && typeof node.value === 'string') return [node.value];
      if (node?.type === 'ConditionalExpression')
        return [...leaves(node.consequent), ...leaves(node.alternate)];
      return [];
    };
    let prefix = null;
    const keys = [];
    for (const node of walkNodes(ast)) {
      if (
        node.type === 'VariableDeclarator' &&
        node.id?.name === 'text' &&
        calledName(node.init?.body) === 'localize'
      ) {
        prefix = node.init.body.arguments[0]?.quasis?.[0]?.value?.cooked ?? null;
      }
      if (calledName(node) === 'text') keys.push(...leaves(node.arguments?.[0]));
    }
    assert.ok(prefix?.startsWith('FABRICATE.'), `the text helper localizes a prefix: ${prefix}`);
    assert.ok(
      keys.length >= 45,
      `extracted the text() call sites, not a stopped scan: ${keys.length}`
    );
    for (const key of new Set(keys)) {
      assert.equal(
        typeof resolveLangKey(prefix + key),
        'string',
        `${prefix}${key} must resolve to a string in lang/en.json`
      );
    }
  });

  it('every journalRunStatus labelKey resolves to a real localized string', () => {
    const keys = [...statusSource.matchAll(/labelKey:\s*'([^']+)'/g)].map((match) => match[1]);
    assert.ok(keys.length >= 6, 'extracted the status labelKeys from the presentation map');
    for (const key of new Set(keys)) {
      assert.equal(
        typeof resolveLangKey(key),
        'string',
        `journalRunStatus labelKey ${key} must resolve in lang/en.json`
      );
    }
  });

  it('every resolution-mode label key resolves to a real localized string', () => {
    const modeSource = read('../../src/ui/presenters/journalCheckText.js');
    const keys = [...modeSource.matchAll(/'(FABRICATE\.App\.Journal\.Mode\.[A-Za-z]+)'/g)].map(
      (match) => match[1]
    );
    assert.ok(keys.length >= 6, 'extracted the mode label keys from journalCheckText');
    for (const key of new Set(keys)) {
      assert.equal(
        typeof resolveLangKey(key),
        'string',
        `resolution-mode label ${key} must resolve in lang/en.json`
      );
    }
  });
});

describe('Journal global CSS treatments', () => {
  it('delegates primary controls to RunActionBar and retires the unused Journal button skin', () => {
    assert.ok(actionsSource.includes('<RunActionBar'), 'the shared primitive owns action chrome');
    // The Workpiece view's begin and cancel are the same bar, so it keeps one caller.
    const graph = measureImporters(resolve(__dirname, '../..'));
    assert.deepEqual(graph.importersOf('src/ui/svelte/components/RunActionBar.svelte'), [
      'src/ui/svelte/apps/journal/ActionsPanel.svelte',
    ]);
    assert.ok(!cssSource.includes('.fabricate-app-primary-button'), 'no dead primary skin remains');
  });

  it('adds the namespaced nav-count badge with no colour literals', () => {
    assert.ok(cssSource.includes('.fabricate-nav .fabricate-app-nav-count'), 'nav-count rule present');
    assert.ok(cssSource.includes('background: var(--fab-success);'), 'badge tokenized');
  });
});
