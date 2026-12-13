/**
 * The Tool Studio editor's behaviour preview and failure copy, by key, mounted under the app root's
 * localizer as the manager mounts it: the effective-rules rows for each breakage kind and on-break
 * action, the prerequisite gate sentence, the required-for empty case, and the validation and save
 * failures projected to safe copy rather than raw detail.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { Tool } from '../../src/models/Tool.js';
import {
  installKeyedI18n,
  localized,
  localizedIn,
  mentions,
  rendered,
} from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { TOOL_STUDIO_MODULES, prerequisites, props, tool } from '../helpers/toolStudioFixtures.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-tool-preview-copy-',
  ...TOOL_STUDIO_MODULES,
});

const TOOLS = 'FABRICATE.Admin.Manager.Tools';
const EDITOR = `${TOOLS}.Editor`;
let restoreI18n;
let mountAsRoot;

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  const { mountWithLocalizer } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
  const { localize, foundryTooltips } = await harness.loadRawModule(
    'src/ui/svelte/util/foundryBridge.js'
  );
  // A root's own mount, handed the harness's: the editor's props stand in for the component.
  mountAsRoot = mountWithLocalizer(
    (overrides, options) => harness.mount(overrides, options),
    localize,
    foundryTooltips
  );
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const mountEditor = (overrides) => mountAsRoot(props(overrides));

/** Each effective-rules row as `[id, title, subtitle]`, in drawn order. */
const ruleRows = (root) =>
  [...root.querySelectorAll('[data-tool-preview-rule]')].map((row) => [
    row.getAttribute('data-tool-preview-rule'),
    row.querySelector('strong').textContent,
    row.querySelector('small').textContent,
  ]);
/** The first `count` ids of the world prerequisite library. */
const prerequisiteIds = (count) => prerequisites.slice(0, count).map(({ id }) => id);
const ruleTitle = (root, id) => root.querySelector(`[data-tool-preview-${id}]`).textContent;
/** On-break states its in-sentence action under its own key, never a case-folded label. */
const onBreakSentence = (actionKey) =>
  rendered(`${EDITOR}.PreviewOnBreakValue`, { action: localized(`${EDITOR}.${actionKey}`) });

describe('Tool Studio preview: the effective rules', () => {
  it('states each rule and its subtitle for a tracked, breakable Tool', async () => {
    const shown = tool();
    const root = await mountEditor({ activeTab: 'breakage', tool: shown });
    assert.equal(
      root.querySelector(':scope [data-tool-behavior-preview] > .manager-kicker').textContent,
      localized(`${EDITOR}.PreviewKicker`)
    );
    assert.deepEqual(ruleRows(root), [
      [
        'breakage',
        rendered(`${TOOLS}.SummaryUseCount`, { count: shown.breakage.maxUses }),
        localized(`${EDITOR}.PreviewToolSpecific`),
      ],
      [
        'on-break',
        onBreakSentence('PreviewOnBreakActionDestroy'),
        localized(`${EDITOR}.PreviewOnBreak`),
      ],
      [
        'prerequisites',
        rendered(`${EDITOR}.PrerequisiteOne`, { count: shown.prerequisites.ids.length }),
        localized(`${EDITOR}.PreviewPrerequisites`),
      ],
      [
        'bonus',
        rendered(`${EDITOR}.PreviewBonusValue`, { expression: shown.bonus.expression }),
        localized(`${EDITOR}.PreviewBonus`),
      ],
    ]);
    // The identity card restates neither the breakage nor the bonus answer drawn beneath it.
    const identity = root.querySelector('[data-tool-preview-identity]').textContent;
    assert.ok(!mentions(identity, `${TOOLS}.SummaryUseCount`), 'no breakage answer');
    assert.ok(!identity.includes(shown.bonus.expression), 'and no bonus expression');
    assert.ok(
      !root.querySelector('[data-tool-preview-live-update]'),
      'the live-update strip is gone with the standing explainer'
    );
  });

  it('states an immune, ungated, bonusless Tool by its states, never its stored tokens', async () => {
    const root = await mountEditor({
      authority: 'checkDriven',
      tool: tool({
        checkBreakable: false,
        onBreak: { mode: 'flagBroken' },
        prerequisites: { enabled: false, ids: [], gateMode: 'usability' },
        bonus: { enabled: false, expression: '' },
      }),
    });
    assert.deepEqual(ruleRows(root), [
      ['breakage', localized(`${TOOLS}.SummaryImmune`), localized(`${EDITOR}.PreviewCheckDriven`)],
      [
        'on-break',
        localized(`${EDITOR}.OnBreakNotApplicable`),
        localized(`${EDITOR}.PreviewInactive`),
      ],
      [
        'prerequisites',
        localized(`${EDITOR}.PreviewPrerequisitesDisabled`),
        localized(`${EDITOR}.PreviewNoPrerequisites`),
      ],
      ['bonus', localized(`${EDITOR}.PreviewBonusDisabled`), localized(`${EDITOR}.PreviewNoBonus`)],
    ]);
    assert.doesNotMatch(root.textContent, /flagBroken|limitedUses|breakageChance/);
  });

  it('states each breakage kind, on-break action and prerequisite count in its own words', async () => {
    const cases = [
      [{ breakage: { mode: 'limitedUses', maxUses: 1 } }, 'breakage', 'SummaryUseCountOne', 1],
      [{ breakage: { mode: 'limitedUses', maxUses: null } }, 'breakage', 'SummaryUnlimitedUses'],
      [
        { breakage: { mode: 'breakageChance', breakageChance: 37 } },
        'breakage',
        'SummaryChanceValue',
      ],
      [{ breakage: { mode: 'diceExpression', formula: '1d6' } }, 'breakage', 'SummaryDiceValue'],
    ];
    const slots = {
      SummaryUseCountOne: (shown) => ({ count: shown.breakage.maxUses }),
      SummaryChanceValue: (shown) => ({ count: shown.breakage.breakageChance }),
      SummaryDiceValue: (shown) => ({ formula: shown.breakage.formula }),
    };
    for (const [overrides, id, key] of cases) {
      const shown = tool(overrides);
      const root = await mountEditor({ tool: shown });
      assert.equal(ruleTitle(root, id), rendered(`${TOOLS}.${key}`, slots[key]?.(shown)), key);
      harness.remount();
    }

    const rolled = await mountEditor({ authority: 'checkDriven', tool: tool() });
    assert.equal(ruleTitle(rolled, 'breakage'), localized(`${TOOLS}.SummaryCheckDriven`));
    harness.remount();

    for (const [mode, actionKey] of [
      ['flagBroken', 'PreviewOnBreakActionFlag'],
      ['replaceWith', 'PreviewOnBreakActionReplace'],
    ]) {
      const root = await mountEditor({ tool: tool({ onBreak: { mode } }) });
      assert.equal(ruleTitle(root, 'on-break'), onBreakSentence(actionKey), mode);
      harness.remount();
    }

    const ids = prerequisiteIds(2);
    const several = await mountEditor({
      tool: tool({ prerequisites: { enabled: true, ids, gateMode: 'usability' } }),
    });
    assert.equal(
      ruleTitle(several, 'prerequisites'),
      rendered(`${EDITOR}.PrerequisiteCount`, { count: ids.length })
    );
  });
});

describe('Tool Studio preview: the gate and the required-for region', () => {
  const gate = (root) => root.querySelector('[data-tool-preview-gate]').textContent.trim();
  const gated = (ids) =>
    mountEditor({
      activeTab: 'requirements',
      tool: tool({ prerequisites: { enabled: ids.length > 0, ids, gateMode: 'block' } }),
    });

  it('counts the prerequisites to meet: none, one, then several', async () => {
    assert.equal(gate(await gated([])), localized(`${EDITOR}.PreviewNoGate`));
    harness.remount();
    const one = prerequisiteIds(1);
    assert.equal(
      gate(await gated(one)),
      rendered(`${EDITOR}.PreviewGateCountOne`, { count: one.length })
    );
    harness.remount();
    const several = prerequisiteIds(2);
    assert.equal(
      gate(await gated(several)),
      rendered(`${EDITOR}.PreviewGateCount`, { count: several.length })
    );
  });

  it('states the required-for empty case, naming the system when it has one', async () => {
    const empty = (root) => root.querySelector('[data-tool-required-for-empty]').textContent.trim();
    const { systemName } = props();
    assert.equal(
      empty(await mountEditor({ requiredFor: [] })),
      rendered(`${EDITOR}.RequiredForEmpty`, { system: systemName })
    );
    harness.remount();
    assert.equal(
      empty(await mountEditor({ requiredFor: [], systemName: '' })),
      localized(`${EDITOR}.RequiredForEmptyUnnamed`)
    );
  });
});

/** The domain's own failures for a Tool with no source and an empty third repair group. */
function domainErrors() {
  const repair = {
    id: 'g',
    options: [{ match: { type: 'component', componentId: 'b' }, quantity: 1 }],
  };
  const { errors } = new Tool({
    ...tool(),
    registeredItemUuid: null,
    originItemUuid: null,
    repairRequirements: [repair, repair, { id: 'empty', options: [] }],
  }).validate();
  assert.equal(errors.length, 2, 'the identity failure and the third repair group');
  return errors;
}

describe('Tool Studio validation: failures read as safe copy', () => {
  it('projects domain validation and save failures to localized safe copy', async () => {
    const rawErrors = [...domainErrors(), 'unexpected internal validation detail'];
    const saveError = 'database adapter exploded';
    const root = await mountEditor({
      activeTab: 'validation',
      validation: { valid: false, errors: rawErrors },
      saveError,
    });

    // The identity failure is a routed notice, so it is not also a row.
    const notice = root.querySelector('[data-tool-identity-notice]');
    assert.deepEqual(
      localizedIn(notice.textContent).map(({ key }) => key),
      [`${EDITOR}.IdentityMissing`, `${TOOLS}.WorldToolAction`]
    );
    const blockers = root.querySelector('[data-tool-validation-tab]').textContent;
    const ERROR_KEYS = new Set(
      ['ValidationErrorSource', 'ValidationErrorRepair', 'ValidationErrorGeneric'].map(
        (name) => `${EDITOR}.${name}`
      )
    );
    assert.deepEqual(
      localizedIn(blockers).filter(({ key }) => ERROR_KEYS.has(key)),
      [
        // The third repair group, counted from one.
        { key: `${EDITOR}.ValidationErrorRepair`, data: { group: '3' } },
        { key: `${EDITOR}.ValidationErrorGeneric`, data: undefined },
      ]
    );
    for (const raw of [...rawErrors, 'componentId', 'repairRequirements', 'unexpected internal']) {
      assert.ok(!blockers.includes(raw), `never the raw detail: ${raw}`);
    }

    // The failed save is the editor's blocking notice at its notice position.
    const saveFailed = root.querySelector(
      ':scope [data-notice-position="page"] > [data-tool-save-error]'
    );
    assert.equal(saveFailed?.getAttribute('role'), 'alert');
    assert.deepEqual(
      [
        saveFailed.querySelector('.fab-notice-title').textContent,
        saveFailed.querySelector('.fab-notice-detail').textContent,
      ],
      [localized(`${EDITOR}.SaveFailedTitle`), localized(`${EDITOR}.SaveFailedDetail`)]
    );
    for (const raw of [saveError, 'database adapter']) {
      assert.ok(!saveFailed.textContent.includes(raw), `never the adapter’s detail: ${raw}`);
    }
    assert.equal(
      root.querySelector('[data-tool-editor-save]').getAttribute('title'),
      localized(`${EDITOR}.ResolveValidation`)
    );
    harness.remount();

    const valid = await mountEditor({ activeTab: 'validation' });
    assert.ok(
      !valid.querySelector('[data-tool-editor-save]').getAttribute('title'),
      'a valid Tool’s save carries no blocked-save hint'
    );
    assert.ok(!valid.querySelector('[data-tool-save-error]'), 'and no failed-save notice');
  });

  it('routes out of the identity notice to the world Tool, from inside the callout body', async () => {
    // The only route out of "it cannot be saved until that link is restored", in a snippet the
    // shared `Callout` renders, where a handler binding is lost silently.
    const routed = [];
    const root = await mountEditor({
      activeTab: 'validation',
      validation: { valid: false, errors: domainErrors().slice(0, 1) },
      scope: { entries: [{ id: tool().id }] },
      onEditWorldTool: (id) => {
        routed.push(id);
      },
    });

    const route = root.querySelector('[data-tool-identity-route]');
    assert.ok(route, 'the identity notice offers the route out of the blocked save');
    route.click();
    assert.deepEqual(
      routed,
      [tool().id],
      'and it forwards the Tool id, from inside the callout body'
    );
  });
});
