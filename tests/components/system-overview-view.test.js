import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { describe, it, before, after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { CASES as HEAD_CASES } from '../../scripts/lib/view-lab-cases/managerIterative.js';
import { CASES as TAIL_CASES } from '../../scripts/lib/view-lab-cases/managerIterativeSessionsAndChecks.js';
import { evaluateIterativeReadiness } from '../../src/systems/iterative/iterativeReadiness.js';
import { ITERATIVE_LIBRARY_VERSION } from '../../src/systems/normalize/iterativeLibrary.js';
import { CHECK_TO_ISSUES } from '../../src/ui/svelte/apps/manager/recipe/recipeReadiness.js';
import { createOverviewDeepLinks } from '../../src/ui/svelte/apps/manager/systemOverviewDeepLinks.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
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
    'src/ui/svelte/apps/manager/systemValidationGroups.js',
    'src/ui/presenters/iterative/iterativeRest.js',
    'src/models/iterativeStepConfig.js',
    'src/systems/normalize/iterativeAdjustments.js',
    'src/systems/iterative/actionCategory.js',
    'src/systems/normalize/iterativeCheck.js',
    'src/systems/normalize/checkEvaluation.js',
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
    // A `.svelte` the tree renders but the harness omits HANGS the suite (# cancelled).
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/EditorValidationSurface.svelte',
    'src/ui/svelte/apps/manager/SystemOverviewView.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/manager/SystemOverviewView.svelte'
});

const ITERATIVE = { resolutionMode: 'iterative' };

/** The groups carrying issues, in drawn order; passing groups are read separately. */
function groupOrder(target, { passing = false } = {}) {
  return [...target.querySelectorAll('[data-system-overview-group]')]
    .filter((group) => passing === Boolean(group.querySelector('[data-overview-clear]')))
    .map((group) => group.getAttribute('data-system-overview-group'));
}

const OVERVIEW = 'FABRICATE.Admin.Manager.SystemOverview';
const overviewCopy = (name, data = {}) => rendered(`${OVERVIEW}.${name}`, data);
const STATUSES_GROUP = '[data-system-overview-group="statusesAdjustmentsAndValues"]';
/** The verdict card's title, then its sub line. */
const summaryCopy = (summary) =>
  ['title', 'sub'].map(
    (part) => summary.querySelector(`.manager-recipe-rail-summary-${part}`).textContent
  );
/** A group's drawn heading. */
const groupHeading = (group) =>
  group.querySelector('.manager-recipe-val-group-label').textContent.trim();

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
  let restoreCopy;
  before(async () => {
    await harness.setup();
    // The verdict and the issue sentences localize first and fill each `{slot}` themselves.
    restoreCopy = installKeyedI18n({ fillSlots: true });
  });

  after(() => {
    restoreCopy();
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
    assert.ok(
      recipeRow.textContent.includes(populatedReport.issues[1].entityName),
      'recipe entity name shows'
    );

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
    const names = [...target.querySelectorAll(':scope [data-overview-issue] .manager-recipe-val-title')].map((el) => el.textContent);
    const [cool, warm] = library.everySession;
    assert.deepEqual(names, [
      rendered('FABRICATE.Admin.Manager.Iterative.EffectSummarySubtract', {
        counter: library.counters[0].label,
        amount: cool.amount,
      }),
      warm.description,
      'gone',
    ]);
    harness.remount();
  });

  // Every issue the recipe editor's checks own can reach this list, so each has its own words
  // rather than the raw id or the headless fallback.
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

  // ── The deep link is a `ghost` ──────────────────────────────────────────────────────────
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
        link.classList.contains('manager-recipe-val-view'),
        `and keeps its pass-through class, got ${link.className}`
      );
    }
    harness.remount();
  });

  it("fires onSelectIssue with the whole issue when a row's deep link is clicked", async () => {
    const selected = [];
    const target = await harness.mount({
      report: populatedReport,
      onSelectIssue: (issue) => {
        selected.push(issue);
      }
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
      onSelectIssue: (issue) => {
        selected.push(issue);
      }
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
    const target = await harness.mount({ report: iterativeReport, system: ITERATIVE });
    const order = groupOrder(target);
    assert.deepEqual(order, ['system', 'counter', 'action', 'recipe']);
    const system = target.querySelector('[data-system-overview-group="system"]');
    assert.ok(
      system.querySelector('[data-overview-issue="iterativeVersionUnsupported"]'),
      'a library issue with no counter or action entity stays under the system blockers'
    );
    assert.ok(system.querySelector('[data-overview-link]') === null, 'and carries no link');
    harness.remount();
  });

  it('lists the unreadable supply policy as Sessions, after Actions and with no link', async () => {
    const target = await harness.mount({
      system: ITERATIVE,
      report: {
        ...iterativeReport,
        issues: [
          ...iterativeReport.issues,
          libraryIssue('system', null, 'iterativeSessionSupplyInvalid')
        ]
      }
    });
    const order = groupOrder(target);
    assert.deepEqual(order, ['system', 'counter', 'action', 'sessions', 'recipe']);
    const sessions = target.querySelector('[data-system-overview-group="sessions"]');
    assert.ok(sessions.querySelector('[data-overview-issue="iterativeSessionSupplyInvalid"]'));
    assert.ok(sessions.querySelector('[data-overview-link]') === null, 'it has no link');
    harness.remount();
  });

  it('lists Action Adjustment and Recipe Value issues as Statuses, adjustments and values, after Sessions', async () => {
    const target = await harness.mount({
      system: ITERATIVE,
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
    const order = groupOrder(target);
    assert.deepEqual(order, ['system', 'counter', 'action', 'sessions', 'statusesAdjustmentsAndValues', 'recipe']);
    const statuses = target.querySelector(STATUSES_GROUP);
    assert.equal(groupHeading(statuses), overviewCopy('GroupStatusesAdjustmentsAndValues'));
    assert.ok(statuses.querySelector('[data-overview-issue="iterativeInvalidAdjustment"]'));
    assert.ok(statuses.querySelector('[data-overview-issue="iterativeInvalidRecipeValue"]'));
    const links = [...statuses.querySelectorAll('[data-overview-link]')];
    assert.equal(links.length, 2, 'each opens the Sessions screen, which holds both');
    for (const link of links) {
      assert.equal(link.getAttribute('data-overview-link'), 'statusesAdjustmentsAndValues');
      assert.equal(link.textContent.trim(), overviewCopy('LinkSessions'));
    }
    harness.remount();
  });

  it("reaches the lab's Modifiers Validation case selector from its library's readiness report", async () => {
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
    assert.equal(
      groupHeading(target.querySelector(STATUSES_GROUP)),
      overviewCopy('GroupStatusesAdjustmentsAndValues')
    );
    harness.remount();
  });

  it('lists status issues as Statuses, adjustments and values and every-session ones under Sessions', async () => {
    const target = await harness.mount({
      system: ITERATIVE,
      report: {
        ...iterativeReport,
        issues: [
          ...iterativeReport.issues,
          libraryIssue('status', 'molten', 'iterativeStatusNameInvalid'),
          libraryIssue('everySession', 'cool', 'iterativeInvalidExpression')
        ]
      }
    });
    const order = groupOrder(target);
    assert.deepEqual(order, ['system', 'counter', 'action', 'sessions', 'statusesAdjustmentsAndValues', 'recipe']);
    const statuses = target.querySelector(STATUSES_GROUP);
    assert.equal(groupHeading(statuses), overviewCopy('GroupStatusesAdjustmentsAndValues'));
    assert.ok(statuses.querySelector('[data-overview-issue="iterativeStatusNameInvalid"]'));
    const sessions = target.querySelector('[data-system-overview-group="sessions"]');
    assert.ok(sessions.querySelector('[data-overview-issue="iterativeInvalidExpression"]'));
    for (const group of [statuses, sessions]) {
      const link = group.querySelector('[data-overview-link]');
      assert.equal(link?.getAttribute('data-overview-link'), group.getAttribute('data-system-overview-group'));
      assert.equal(link.textContent.trim(), overviewCopy('LinkSessions'));
    }
    harness.remount();
  });

  // The statuses group and the circumstance codes under Sessions, each over its lab state.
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
    // A language that carries none of these keys: each one comes back as itself.
    const { localize } = globalThis.game.i18n;
    globalThis.game.i18n.localize = (key) => key;
    try {
      const target = await harness.mount({ report: iterativeReport });
      const row = target.querySelector('[data-overview-issue="iterativeBoundsInverted"]');
      const issue = iterativeReport.issues.find((entry) => entry.code === 'iterativeBoundsInverted');
      assert.ok(row.textContent.includes(issue.message));
    } finally {
      globalThis.game.i18n.localize = localize;
      harness.remount();
    }
  });

  it('names the counter or action of a recipe issue, and leaves a library issue unnamed', async () => {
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
      const sentences = (kind) =>
        [
          ...target.querySelectorAll(
            `[data-system-overview-group="${kind}"] [data-overview-issue] .manager-recipe-val-detail`
          ),
        ].map((title) => title.textContent);
      assert.deepEqual(sentences('recipe'), [
        overviewCopy('IssueIterativeBoundsInvertedNamed', { counter: 'Heat' }),
        overviewCopy('IssueIterativeUnknownActionNamed', { action: 'anneal' }),
      ]);
      assert.deepEqual(
        sentences('counter'),
        [overviewCopy('IssueIterativeBoundsInverted')],
        'a library issue reads the unnamed sentence'
      );
    } finally {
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
    assert.equal(counterLink.textContent.trim(), overviewCopy('LinkCounter'));
    assert.equal(actionLink.textContent.trim(), overviewCopy('LinkAction'));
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

  it('draws every checked kind as a passing group when no issues are present', async () => {
    const target = await harness.mount({
      report: { issues: [], counts: { critical: 0, warning: 0, info: 0, blockers: 0 }, blocksSystem: false },
      system: ITERATIVE
    });
    assert.ok(target.querySelector('[data-system-overview-empty]'), 'the clean report is marked');
    assert.deepEqual(groupOrder(target), [], 'no group carries an issue');
    assert.deepEqual(groupOrder(target, { passing: true }), [
      'system', 'counter', 'action', 'sessions', 'statusesAdjustmentsAndValues', 'recipe'
    ]);
    assert.equal(target.querySelector('[data-overview-count="passing"]').textContent.trim(), '6');
    assert.deepEqual(
      summaryCopy(target.querySelector('[data-editor-validation-summary]')),
      [overviewCopy('VerdictReady', { system: overviewCopy('ThisSystem') }), overviewCopy('VerdictReadySub')],
      'an unnamed system is called this system'
    );
    assert.ok(
      target.querySelector('[data-system-overview-blocker]') === null,
      'no blocker banner with no blocker'
    );
    harness.remount();
  });

  it('draws a group with an issue as blocking and leaves the rest passing', async () => {
    const target = await harness.mount({
      report: { ...iterativeReport, issues: [iterativeReport.issues[2]] },
      system: ITERATIVE
    });
    assert.deepEqual(groupOrder(target), ['counter']);
    assert.deepEqual(groupOrder(target, { passing: true }), [
      'system', 'action', 'sessions', 'statusesAdjustmentsAndValues', 'recipe'
    ]);
    assert.ok(!target.querySelector('[data-system-overview-empty]'), 'a report with an issue is not clean');
    assert.equal(
      summaryCopy(target.querySelector('[data-editor-validation-summary]'))[0],
      overviewCopy('VerdictBlockedOne', { system: overviewCopy('ThisSystem'), count: '1' }),
      'one blocking issue is counted in the singular'
    );
    harness.remount();
  });

  it('reads the verdict and the warning and blocking tiles from the rows it draws', async () => {
    const system = { name: 'Ironworks' };
    const target = await harness.mount({ report: populatedReport, system });
    const summary = target.querySelector('[data-editor-validation-summary]');
    assert.equal(summary.getAttribute('data-editor-validation-summary'), 'block');
    assert.deepEqual(summaryCopy(summary), [
      overviewCopy('VerdictBlocked', { system: system.name, count: '3' }),
      overviewCopy('VerdictBlockedSub'),
    ], 'the report blocks the system');
    const tile = (name) =>
      target.querySelector(`[data-overview-count="${name}"]`).textContent.trim();
    assert.deepEqual([tile('warning'), tile('blocking')], ['2', '3']);
    harness.remount();
  });

  it('softens the subtitle when criticals do not block the system', async () => {
    const system = { name: 'Ironworks' };
    const target = await harness.mount({
      report: { ...populatedReport, blocksSystem: false },
      system
    });
    const summary = target.querySelector('[data-editor-validation-summary]');
    assert.deepEqual(summaryCopy(summary), [
      overviewCopy('VerdictBlocked', { system: system.name, count: '3' }),
      overviewCopy('VerdictBlockedSoftSub'),
    ]);
    harness.remount();
  });

  it('says a system with only warnings is ready, counting them', async () => {
    const system = { name: 'Ironworks' };
    const warnings = populatedReport.issues.filter((issue) => issue.severity === 'warning');
    const target = await harness.mount({
      report: { issues: warnings, counts: { critical: 0, warning: 2, info: 0, blockers: 0 }, blocksSystem: false },
      system
    });
    const summary = target.querySelector('[data-editor-validation-summary]');
    assert.equal(summary.getAttribute('data-editor-validation-summary'), 'warn');
    assert.deepEqual(summaryCopy(summary), [
      overviewCopy('VerdictWarnings', { system: system.name, count: String(warnings.length) }),
      overviewCopy('VerdictWarningsSub')
    ]);
    harness.remount();
  });

  it('sorts a blocking row above a warning in the same group, however the report lists them', async () => {
    const recipe = (severity, code) => ({ ...populatedReport.issues[1], severity, code });
    const target = await harness.mount({
      report: {
        issues: [recipe('warning', 'noName'), recipe('critical', 'noResultGroup')],
        counts: { critical: 1, warning: 1, info: 0, blockers: 0 },
        blocksSystem: false
      }
    });
    const rows = [
      ...target.querySelectorAll(':scope [data-system-overview-group="recipe"] [data-overview-issue]')
    ].map((row) => row.getAttribute('data-overview-severity'));
    assert.deepEqual(rows, ['critical', 'warning']);
    harness.remount();
  });

  it('hands the whole issue to onSelectIssue through a row id, not the group kind', async () => {
    const selected = [];
    const target = await harness.mount({
      report: populatedReport,
      onSelectIssue: (issue) => {
        selected.push(issue);
      }
    });
    for (const link of target.querySelectorAll('[data-overview-link]')) link.click();
    await flushRender();
    assert.deepEqual(
      selected.map((issue) => issue.code),
      ['noResultGroup', 'noScene', 'taskNoDescription', 'invalidSalvage']
    );
    harness.remount();
  });
});

describe('the Validation deep links to Sessions', () => {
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

describe('the Validation route scroller rule', () => {
  const rule = readStylesheet().match(
    /\.fabricate-manager\[data-manager-view="iterative-validation"\] \.manager-system-validation \{([^}]*)\}/
  );

  it('keeps the route scrolling inside its row at a 16px inset', () => {
    assert.ok(rule, 'the rule exists on the surface container');
    assert.match(rule[1], /overflow-y:\s*auto/);
    assert.match(rule[1], /min-height:\s*0/);
    assert.match(rule[1], /padding:\s*var\(--fab-space-4\)/);
  });
});
