import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { describe, it, before, after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { CASES as HEAD_CASES } from '../../scripts/lib/view-lab-cases/managerIterative.js';
import { CASES as TAIL_CASES } from '../../scripts/lib/view-lab-cases/managerIterativeSessionsAndChecks.js';
import { evaluateIterativeReadiness } from '../../src/systems/iterative/iterativeReadiness.js';
import { ITERATIVE_LIBRARY_VERSION } from '../../src/systems/normalize/iterativeLibrary.js';
import { CHECK_TO_ISSUES } from '../../src/ui/svelte/apps/manager/recipe/recipeReadiness.js';
import { createOverviewDeepLinks } from '../../src/ui/svelte/apps/manager/systemOverviewDeepLinks.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { shippedString } from '../helpers/manager/managerLocalization.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { LAB_ITERATIVE_STATES } from '../view-lab/world/labIterative.js';

/** The iterative library's cases, which the lab splits across two modules. */
const CASES = [...HEAD_CASES, ...TAIL_CASES];

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-system-overview-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/apps/manager/systemOverviewDeepLinks.js',
    'src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js',
    'src/ui/svelte/apps/manager/iterative/counterRuleSources.js',
    'src/ui/svelte/apps/manager/iterative/everySessionName.js',
    'src/ui/svelte/apps/manager/iterative/iterativeEffectCopy.js',
    'src/ui/svelte/apps/manager/checks/checksCopy.js',
    'src/ui/presenters/iterative/iterativeRuleText.js',
    'src/systems/normalize/iterativeCounterRule.js',
    'src/systems/normalize/iterativeRecord.js',
    'src/utils/scalars.js'
  ],
  compiledModules: [
    // The manager's ONE chip (issue 883). A `.svelte` the tree renders but the
    // harness omits HANGS the suite (# cancelled) rather than failing it.
    'src/ui/svelte/components/Chip.svelte',
    // THE manager's labelled push-button (issue 1118). Named AHEAD of the conversion that
    // puts it in this tree: `SystemOverviewView`'s deep-link control is one of the sweep's
    // forgotten-role repairs, and the moment it becomes a `<Button>` an omission here
    // costs a HUNG suite reported as `# cancelled`, not a failing one. Compiling a module the
    // tree does not yet render is free; discovering the omission from a cancelled count is not.
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/apps/manager/SystemOverviewView.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/manager/SystemOverviewView.svelte'
});

function flushRender() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// A report carrying a system blocker (no deep link) plus per-entity issues of
// each deep-linkable kind, so the grouped layout and deep-link wiring are both
// exercised.
const populatedReport = {
  issues: [
    {
      kind: 'system',
      entityId: null,
      entityName: 'Demo System',
      severity: 'critical',
      blocks: 'system',
      code: 'progressiveNoCheck',
      message: 'Progressive mode requires a configured progressive crafting check.',
      nav: { view: 'system-overview' }
    },
    {
      kind: 'recipe',
      entityId: 'r1',
      entityName: 'Iron Ingot',
      severity: 'critical',
      blocks: 'enable',
      code: 'noResultGroup',
      message: 'A step is missing a result group.',
      nav: { view: 'recipe-edit', tab: 'results' }
    },
    {
      kind: 'environment',
      entityId: 'e1',
      environmentId: 'e1',
      entityName: 'Forest',
      severity: 'warning',
      blocks: undefined,
      code: 'noScene',
      message: 'Environment has no linked scene.',
      nav: { view: 'environment-edit' }
    },
    {
      // A task-kind issue: `entityId` is the task RECORD id.
      kind: 'task',
      entityId: 'task-7',
      environmentId: 'e1',
      entityName: 'Forage Berries',
      severity: 'warning',
      blocks: undefined,
      code: 'taskNoDescription',
      message: 'A gathering task has no description.',
      nav: { view: 'environment-edit' }
    },
    {
      kind: 'salvage',
      entityId: 'c1',
      entityName: 'Broken Sword',
      severity: 'critical',
      blocks: 'visibility',
      code: 'invalidSalvage',
      message: 'Salvage is invalid.',
      nav: { view: 'items' }
    }
  ],
  counts: { critical: 3, warning: 2, info: 0, blockers: 1 },
  blocksSystem: true
};

describe('SystemOverviewView (mounted)', () => {
  before(async () => {
    await harness.setup();
  });

  after(() => {
    harness.teardown();
  });

  it('groups issues by kind and renders a severity chip + entity name per row', async () => {
    const target = await harness.mount({ report: populatedReport });

    const systemGroup = target.querySelector('[data-system-overview-group="system"]');
    const recipeGroup = target.querySelector('[data-system-overview-group="recipe"]');
    const environmentGroup = target.querySelector('[data-system-overview-group="environment"]');
    const taskGroup = target.querySelector('[data-system-overview-group="task"]');
    const salvageGroup = target.querySelector('[data-system-overview-group="salvage"]');
    assert.ok(systemGroup, 'system blocker group renders');
    assert.ok(recipeGroup, 'recipe group renders');
    assert.ok(environmentGroup, 'environment group renders');
    assert.ok(taskGroup, 'task group renders');
    assert.ok(salvageGroup, 'salvage group renders');

    const recipeRow = recipeGroup.querySelector('[data-overview-issue="noResultGroup"]');
    assert.ok(recipeRow, 'recipe issue row renders');
    assert.ok(recipeRow.querySelector('.manager-chip.is-danger'), 'critical row carries a danger chip');
    assert.match(recipeRow.textContent, /Iron Ingot/, 'recipe entity name shows');

    const environmentRow = environmentGroup.querySelector('[data-overview-issue="noScene"]');
    assert.ok(environmentRow.querySelector('.manager-chip.is-warning'), 'warning row carries a warning chip');

    // The system-blocker banner renders and the system row carries no deep link.
    assert.ok(target.querySelector('[data-system-overview-blocker]'), 'blocker banner renders');
    assert.ok(
      systemGroup.querySelector('[data-overview-link]') === null,
      'system kind carries no deep-link button'
    );

    harness.remount();
  });

  it('names an every-session issue by its description or its change, never its id', async () => {
    const issue = (entityId) => ({
      kind: 'system',
      entityKind: 'everySession',
      entityId,
      entityName: entityId,
      severity: 'critical',
      code: 'iterativeUnknownCounter',
      message: 'x',
      nav: { view: 'system-overview' }
    });
    const library = {
      counters: [{ id: 'heat', label: 'Heat' }],
      everySession: [
        { id: 'cool', target: { kind: 'counter', counterId: 'heat' }, op: 'subtract', amount: '1' },
        { id: 'warm', description: 'The piece warms.', target: { kind: 'counter', counterId: 'heat' }, op: 'add', amount: '2' }
      ]
    };
    const target = await harness.mount({
      report: { issues: [issue('cool'), issue('warm'), issue('gone')], counts: { critical: 3, warning: 0, info: 0, blockers: 0 } },
      system: { iterative: library }
    });
    const names = [...target.querySelectorAll('.manager-system-overview-entity')].map((el) => el.textContent);
    assert.deepEqual(names, ['Decrement Heat by 1', 'The piece warms.', 'gone']);
    harness.remount();
  });

  // Every issue the recipe editor's checks own can reach this list, so each has its own words
  // rather than the raw id or the headless fallback (issue 1773).
  it('labels every recipe readiness issue a check owns', async () => {
    const codes = Object.values(CHECK_TO_ISSUES).flat();
    const target = await harness.mount({
      report: {
        issues: codes.map((code) => ({
          kind: 'recipe',
          entityId: 'r1',
          entityName: 'Iron Ingot',
          severity: 'critical',
          code,
          message: 'UNLABELLED',
          nav: { view: 'recipe-edit', tab: 'results' }
        })),
        counts: { critical: codes.length, warning: 0, info: 0, blockers: 0 }
      }
    });
    const unlabelled = codes.filter((code) => {
      const row = target.querySelector(`[data-overview-issue="${code}"]`);
      return !row || /UNLABELLED/.test(row.textContent) || row.textContent.includes(code);
    });
    assert.deepEqual(unlabelled, []);
    harness.remount();
  });

  // ── The deep link is a `ghost`, and the sweep found it painted as a neutral (issue 1118) ──
  it('paints every issue row deep link as the ghost role', async () => {
    const target = await harness.mount({ report: populatedReport, onSelectIssue: () => {} });
    await flushRender();

    const links = [...target.querySelectorAll('[data-overview-link]')];
    assert.equal(links.length, 4, 'one deep link per deep-linkable issue kind in this report');
    for (const link of links) {
      const kind = link.getAttribute('data-overview-link');
      assert.ok(
        link.classList.contains('fabricate-button'),
        `the ${kind} deep link renders through the Button primitive, got ${link.className}`
      );
      assert.ok(
        link.classList.contains('is-ghost'),
        `the ${kind} deep link takes the ghost role, got ${link.className}`
      );
      assert.ok(
        link.classList.contains('manager-system-overview-link'),
        `and keeps its pass-through class, got ${link.className}`
      );
    }
    harness.remount();
  });

  it("fires onSelectIssue with the whole issue when a row's deep link is clicked", async () => {
    const selected = [];
    const target = await harness.mount({
      report: populatedReport,
      onSelectIssue: (issue) => selected.push(issue)
    });

    const recipeLink = target.querySelector('[data-overview-issue="noResultGroup"] [data-overview-link="recipe"]');
    assert.ok(recipeLink, 'a deep-link button renders on the recipe row');
    recipeLink.click();
    await flushRender();

    assert.equal(selected.length, 1, 'one issue forwarded');
    assert.equal(selected[0].kind, 'recipe');
    assert.equal(selected[0].entityId, 'r1', 'deep link forwards the recipe entity id');

    harness.remount();
  });

  it('forwards the owning environmentId for a task/event deep-link', async () => {
    const selected = [];
    const target = await harness.mount({
      report: populatedReport,
      onSelectIssue: (issue) => selected.push(issue)
    });

    const taskLink = target.querySelector('[data-overview-issue="taskNoDescription"] [data-overview-link="task"]');
    assert.ok(taskLink, 'a deep-link button renders on the task row');
    taskLink.click();
    await flushRender();

    assert.equal(selected.length, 1, 'one issue forwarded');
    assert.equal(selected[0].kind, 'task');
    // The deep link must carry the OWNING environment id (which selectEnvironment
    // resolves) — the record id `task-7` would never resolve.
    assert.equal(selected[0].environmentId, 'e1', 'task deep link forwards the owning environment id');

    harness.remount();
  });

  it('hides the deep-link button on an environment-derived issue with no environmentId', async () => {
    // A task issue missing `environmentId` cannot resolve a selectable environment,
    // so the row must not render a no-op deep-link button.
    const target = await harness.mount({
      report: {
        issues: [
          {
            kind: 'task',
            entityId: 'task-9',
            environmentId: null,
            entityName: 'Orphan Task',
            severity: 'warning',
            blocks: undefined,
            code: 'taskNoDescription',
            message: 'A gathering task has no description.',
            nav: { view: 'environment-edit' }
          }
        ],
        counts: { critical: 0, warning: 1, info: 0, blockers: 0 },
        blocksSystem: false
      }
    });
    const row = target.querySelector('[data-overview-issue="taskNoDescription"]');
    assert.ok(row, 'the task row still renders');
    assert.ok(
      row.querySelector('[data-overview-link]') === null,
      'no deep-link button without an environmentId'
    );
    harness.remount();
  });

  // The iterative library's issues are tagged `system` and listed by their `entityKind`.
  const libraryIssue = (entityKind, entityId, code) => ({
    kind: 'system',
    entityKind,
    entityId,
    entityName: entityId ?? 'Ironworks',
    severity: 'critical',
    code,
    message: `headless ${code}`,
    nav: { view: 'system-overview' }
  });
  const iterativeReport = {
    issues: [
      { ...populatedReport.issues[1], code: 'iterativeNoCounters', entityKind: 'recipe' },
      libraryIssue('action', 'smelt', 'iterativeUnknownCounter'),
      libraryIssue('counter', 'temper', 'iterativeBoundsInverted'),
      libraryIssue('system', null, 'iterativeVersionUnsupported'),
      libraryIssue('counter', null, 'iterativeInvalidEntry')
    ],
    counts: { critical: 5, warning: 0, info: 0, blockers: 0 },
    blocksSystem: false
  };

  it('lists the library groups after the system blockers and before the recipes', async () => {
    const target = await harness.mount({ report: iterativeReport });
    const order = [...target.querySelectorAll('[data-system-overview-group]')].map((group) =>
      group.getAttribute('data-system-overview-group')
    );
    assert.deepEqual(order, ['system', 'counter', 'action', 'recipe']);
    const system = target.querySelector('[data-system-overview-group="system"]');
    assert.ok(
      system.querySelector('[data-overview-issue="iterativeVersionUnsupported"]'),
      'a library issue with no counter or action entity stays under the system blockers'
    );
    assert.ok(system.querySelector('[data-overview-link]') === null, 'and carries no link');
    harness.remount();
  });

  it('lists the unreadable supply policy as Sessions, after Actions and with no link (issue 3081)', async () => {
    const target = await harness.mount({
      report: {
        ...iterativeReport,
        issues: [
          ...iterativeReport.issues,
          libraryIssue('system', null, 'iterativeSessionSupplyInvalid')
        ]
      }
    });
    const order = [...target.querySelectorAll('[data-system-overview-group]')].map((group) =>
      group.getAttribute('data-system-overview-group')
    );
    assert.deepEqual(order, ['system', 'counter', 'action', 'sessions', 'recipe']);
    const sessions = target.querySelector('[data-system-overview-group="sessions"]');
    assert.ok(sessions.querySelector('[data-overview-issue="iterativeSessionSupplyInvalid"]'));
    assert.ok(sessions.querySelector('[data-overview-link]') === null, 'it has no link');
    harness.remount();
  });

  it('lists Action Adjustment and Recipe Value issues as Statuses, adjustments and values, after Sessions (#3018)', async () => {
    const target = await harness.mount({
      report: {
        ...iterativeReport,
        issues: [
          ...iterativeReport.issues,
          libraryIssue('actionAdjustment', 'thrift', 'iterativeInvalidAdjustment'),
          libraryIssue('recipeValue', 'temper', 'iterativeInvalidRecipeValue'),
          libraryIssue('system', null, 'iterativeSessionSupplyInvalid')
        ]
      }
    });
    const order = [...target.querySelectorAll('[data-system-overview-group]')].map((group) =>
      group.getAttribute('data-system-overview-group')
    );
    assert.deepEqual(order, ['system', 'counter', 'action', 'sessions', 'statusesAdjustmentsAndValues', 'recipe']);
    const statuses = target.querySelector('[data-system-overview-group="statusesAdjustmentsAndValues"]');
    assert.match(statuses.textContent, /Statuses, adjustments and values/);
    assert.ok(statuses.querySelector('[data-overview-issue="iterativeInvalidAdjustment"]'));
    assert.ok(statuses.querySelector('[data-overview-issue="iterativeInvalidRecipeValue"]'));
    const links = [...statuses.querySelectorAll('[data-overview-link]')];
    assert.equal(links.length, 2, 'each opens the Sessions screen, which holds both (#3088)');
    for (const link of links) {
      assert.equal(link.getAttribute('data-overview-link'), 'statusesAdjustmentsAndValues');
      assert.match(link.textContent, /Open sessions/);
    }
    harness.remount();
  });

  it('heads the group "Statuses, adjustments and values" from en.json and its fallback alike (#3161)', async () => {
    const report = {
      ...iterativeReport,
      issues: [...iterativeReport.issues, libraryIssue('recipeValue', 'temper', 'iterativeInvalidRecipeValue')]
    };
    const heading = async () => {
      const target = await harness.mount({ report });
      const group = target.querySelector('[data-system-overview-group="statusesAdjustmentsAndValues"]');
      const text = group.querySelector('.manager-card-title').firstChild.textContent.trim();
      harness.remount();
      return text;
    };
    const fallback = await heading();
    const original = globalThis.game.i18n.localize;
    globalThis.game.i18n.localize = shippedString;
    try {
      assert.equal(await heading(), 'Statuses, adjustments and values');
    } finally {
      globalThis.game.i18n.localize = original;
    }
    assert.equal(fallback, 'Statuses, adjustments and values');
  });

  it("reaches the lab's Modifiers Validation case selector from its library's readiness report (#3088)", async () => {
    const lab = CASES.find((entry) => entry.id === 'manager-iterative-validation-modifiers');
    const issues = evaluateIterativeReadiness(
      {
        id: 'lab-ironworks',
        name: 'Ironworks',
        resolutionMode: 'iterative',
        iterative: LAB_ITERATIVE_STATES.modifierInvalid({
          version: ITERATIVE_LIBRARY_VERSION,
          counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
          actions: [],
          actionAdjustments: []
        })
      },
      []
    ).map((issue) => ({ ...issue, nav: { view: 'system-overview' } }));
    const target = await harness.mount({
      report: { issues, counts: { critical: issues.length, warning: 0, info: 0, blockers: 0 }, blocksSystem: false }
    });
    assert.ok(target.querySelector(lab.expectSelector), `the case selector ${lab.expectSelector} matches a rendered row`);
    assert.match(
      target.querySelector('[data-system-overview-group="statusesAdjustmentsAndValues"]').textContent,
      /Statuses, adjustments and values/
    );
    harness.remount();
  });

  it('lists status issues as Statuses, adjustments and values and every-session ones under Sessions (#3016)', async () => {
    const target = await harness.mount({
      report: {
        ...iterativeReport,
        issues: [
          ...iterativeReport.issues,
          libraryIssue('status', 'molten', 'iterativeStatusNameInvalid'),
          libraryIssue('everySession', 'cool', 'iterativeInvalidExpression')
        ]
      }
    });
    const order = [...target.querySelectorAll('[data-system-overview-group]')].map((group) =>
      group.getAttribute('data-system-overview-group')
    );
    assert.deepEqual(order, ['system', 'counter', 'action', 'sessions', 'statusesAdjustmentsAndValues', 'recipe']);
    const statuses = target.querySelector('[data-system-overview-group="statusesAdjustmentsAndValues"]');
    assert.match(statuses.textContent, /Statuses, adjustments and values/);
    assert.ok(statuses.querySelector('[data-overview-issue="iterativeStatusNameInvalid"]'));
    const sessions = target.querySelector('[data-system-overview-group="sessions"]');
    assert.ok(sessions.querySelector('[data-overview-issue="iterativeInvalidExpression"]'));
    for (const group of [statuses, sessions]) {
      const link = group.querySelector('[data-overview-link]');
      assert.equal(link?.getAttribute('data-overview-link'), group.getAttribute('data-system-overview-group'));
      assert.match(link.textContent, /Open sessions/);
    }
    harness.remount();
  });

  // #3089's statuses group and #3090's circumstance codes under Sessions, each over its lab state.
  for (const [caseId, stateId] of [
    ['manager-system-edit-validation-statuses', 'sessionRulesInvalid'],
    ['manager-system-edit-validation-circumstances', 'circumstancesFaults']
  ]) {
    it(`reaches the lab's ${caseId} selector from the readiness report of its library`, async () => {
      const lab = CASES.find((entry) => entry.id === caseId);
      const base = { version: ITERATIVE_LIBRARY_VERSION, counters: [], actions: [] };
      const issues = evaluateIterativeReadiness(
        {
          id: 'lab-ironworks',
          name: 'Ironworks',
          resolutionMode: 'iterative',
          iterative: LAB_ITERATIVE_STATES[stateId](base)
        },
        []
      ).map((issue) => ({
        ...issue,
        severity: 'critical',
        nav: { view: 'system-overview' }
      }));
      const target = await harness.mount({
        report: { issues, counts: { critical: issues.length, warning: 0, info: 0, blockers: 0 }, blocksSystem: false }
      });
      assert.ok(
        target.querySelector(lab.expectSelector),
        `the case selector ${lab.expectSelector} matches a rendered row`
      );
      harness.remount();
    });
  }

  it('falls back to the message the issue carries for an iterative code with no localization', async () => {
    const target = await harness.mount({ report: iterativeReport });
    const row = target.querySelector('[data-overview-issue="iterativeBoundsInverted"]');
    assert.match(row.textContent, /headless iterativeBoundsInverted/);
    harness.remount();
  });

  it('names the counter or action of a recipe issue, and leaves a library issue unnamed (issue 3038)', async () => {
    const original = globalThis.game.i18n.localize;
    globalThis.game.i18n.localize = shippedString;
    try {
      const recipeIssue = (code, extra) => ({
        ...libraryIssue('recipe', 'r-blade', code),
        kind: 'recipe',
        ...extra
      });
      const target = await harness.mount({
        report: {
          issues: [
            recipeIssue('iterativeBoundsInverted', { counterId: 'heat', counterName: 'Heat' }),
            recipeIssue('iterativeUnknownAction', { actionId: 'anneal', actionName: 'anneal' }),
            libraryIssue('counter', 'temper', 'iterativeBoundsInverted')
          ],
          counts: { critical: 3, warning: 0, info: 0, blockers: 0 },
          blocksSystem: false
        }
      });
      const sentences = [...target.querySelectorAll('[data-overview-issue]')].map((row) =>
        row.textContent.replaceAll(/\s+/g, ' ')
      );
      assert.equal(sentences.length, 3);
      const group = (kind) => target.querySelector(`[data-system-overview-group="${kind}"]`);
      assert.ok(
        group('recipe').textContent.includes('The minimum of Heat is above its maximum.'),
        sentences.join(' | ')
      );
      assert.ok(group('recipe').textContent.includes('anneal is not a crafting action in this system.'));
      assert.ok(
        group('counter').textContent.includes('A counter minimum is above its maximum.'),
        'a library issue reads the unnamed sentence'
      );
      assert.ok(!group('counter').textContent.includes('The minimum of'));
    } finally {
      globalThis.game.i18n.localize = original;
      harness.remount();
    }
  });

  it('links a counter row to Open counter and an action row to Open action', async () => {
    const selected = [];
    const target = await harness.mount({
      report: iterativeReport,
      onSelectIssue: (issue) => {
        selected.push(issue);
      }
    });
    const linkOf = (code) =>
      target.querySelector(`[data-overview-issue="${code}"]`).querySelector('[data-overview-link]');
    const counterLink = linkOf('iterativeBoundsInverted');
    const actionLink = linkOf('iterativeUnknownCounter');
    assert.equal(counterLink.getAttribute('data-overview-link'), 'counter');
    assert.equal(actionLink.getAttribute('data-overview-link'), 'action');
    assert.match(counterLink.textContent, /Open counter/);
    assert.match(actionLink.textContent, /Open action/);
    counterLink.click();
    actionLink.click();
    await flushRender();
    assert.deepEqual(
      selected.map((issue) => [issue.entityKind, issue.entityId]),
      [['counter', 'temper'], ['action', 'smelt']]
    );
    assert.equal(
      target.querySelector('[data-overview-issue="iterativeInvalidEntry"]').querySelectorAll('[data-overview-link]').length,
      0,
      'a counter issue with no entity id has no link'
    );
    harness.remount();
  });

  it('shows the empty state when no issues are present', async () => {
    const target = await harness.mount({
      report: { issues: [], counts: { critical: 0, warning: 0, info: 0, blockers: 0 }, blocksSystem: false }
    });
    assert.ok(target.querySelector('[data-system-overview-empty]'), 'empty state renders');
    assert.ok(target.querySelector('[data-system-overview-group]') === null, 'no groups rendered');
    assert.ok(
      target.querySelector('[data-system-overview-blocker]') === null,
      'no blocker banner with no blocker'
    );
    harness.remount();
  });
});

describe('the Validation deep links to Sessions (#3089)', () => {
  it('opens Sessions for a status and for an every-session issue', () => {
    const opened = [];
    const { selectIssue } = createOverviewDeepLinks({
      openSessions: (id) => {
        opened.push(id);
      }
    });
    selectIssue({ kind: 'system', entityKind: 'status', entityId: 'roaring' });
    selectIssue({ kind: 'system', entityKind: 'everySession', entityId: 'cool' });
    selectIssue({ kind: 'system', entityKind: 'actionAdjustment', entityId: 'halve' });
    selectIssue({ kind: 'system', entityKind: 'recipeValue', entityId: 'quality' });
    assert.deepEqual(opened, ['roaring', 'cool', 'halve', 'quality']);
  });
});
