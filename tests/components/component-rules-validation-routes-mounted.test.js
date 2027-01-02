/** Every Component Rules validation row routes to the control that fixes it. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  COMPONENT_RULES_VALIDATION_CHECKS,
  COMPONENT_RULES_VALIDATION_CONTROLS,
  componentRulesValidationPresentation,
} from '../../src/ui/svelte/apps/manager/component/componentRulesValidation.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import { componentEditViewHarness } from '../helpers/componentEditViewModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  describeValidationAddressPairing,
  describeValidationHostContract,
} from '../helpers/validationAddressContracts.js';

const harness = componentEditViewHarness('fabricate-component-rules-routes-');
let restoreI18n;
const COMP = 'FABRICATE.Admin.Manager.Component';
const OUTCOMES = ['Success', 'Failure'];
/** What the live region speaks: the tab, a dash, then the control's own label. */
const spoken = (control) => `${localized(`${COMP}.TabRules`)} — ${control}`;

const KNOWN = { id: 'res-known', componentId: 'cmp-scrap', quantity: 1 };
const GONE = { id: 'res-gone', componentId: 'cmp-gone', quantity: 1 };
const salvage = (results, outcomeRouting = { [OUTCOMES[0]]: 'grp-1', [OUTCOMES[1]]: 'grp-1' }) => ({
  enabled: true,
  resultGroups: [{ id: 'grp-1', name: 'Scraps', results }],
  outcomeRouting,
});

/** Every gate open: essences offered, salvage on, and the mode the check needs. */
function props(mode, componentSalvage, extra = {}) {
  return {
    component: { id: 'comp-1', name: 'Dragon Scale', category: 'metal', salvage: componentSalvage },
    componentOptions: [{ id: 'cmp-scrap', name: 'Scrap Metal', img: '' }],
    showEssences: true,
    essenceOptions: [{ id: 'ess-fire', name: 'Fire', icon: 'fas fa-fire', quantity: 0 }],
    showSalvage: true,
    salvageResolutionMode: mode,
    salvageOutcomeNames: OUTCOMES,
    showDifficulty: mode === 'progressive',
    difficulty: null,
    ...extra,
  };
}

/** The rows each mode renders: routing and the progressive DC never share a system. */
const ROWS = {
  routed: COMPONENT_RULES_VALIDATION_CHECKS.filter((id) => id !== 'progressiveDc'),
  progressive: COMPONENT_RULES_VALIDATION_CHECKS.filter((id) => id !== 'salvageRouting'),
};

/**
 * One failing fixture per check, and the sentence the live region speaks once focus lands. The
 * category check has none: the view normalizes a blank category to `general`, so it cannot fail.
 */
const FAILING = {
  category: null,
  essences: {
    mode: 'routed',
    salvage: salvage([KNOWN]),
    said: spoken(localized(`${COMP}.EssencesEdit.Title`)),
  },
  salvageResults: {
    mode: 'routed',
    salvage: salvage([]),
    said: spoken(localized(`${COMP}.SalvageEditor.Title`)),
  },
  // A Rolled amount left without a roll (#3886), which lands on the same result editor.
  salvageRolls: {
    mode: 'routed',
    salvage: salvage([{ ...KNOWN, quantityFormula: '' }]),
    said: spoken(localized(`${COMP}.SalvageEditor.Title`)),
  },
  salvageResultRules: {
    mode: 'routed',
    salvage: salvage([GONE]),
    said: spoken(localized(`${COMP}.SalvageEditor.Title`)),
  },
  salvageRouting: {
    mode: 'routed',
    salvage: salvage([KNOWN], { [OUTCOMES[0]]: 'grp-1' }),
    // The routing overview names a select by its badge and connector.
    said: spoken(`${OUTCOMES[1]} ${localized('FABRICATE.Common.RoutingOverview.Produces')}`),
  },
  progressiveDc: {
    mode: 'progressive',
    salvage: salvage([KNOWN]),
    said: spoken(localized(`${COMP}.ProgressiveDifficultyLabel`)),
  },
};

const byName = (left, right) => left.localeCompare(right);
const assertIs = (actual, expected, message) => assert.equal(actual === expected, true, message);

async function openValidation(fixture) {
  const target = await harness.mount(props(fixture.mode, fixture.salvage));
  target.querySelector('[data-component-edit-tab="validation"]').click();
  flushSync();
  return target;
}

async function activateRow(target, checkId) {
  const view = target.querySelector(
    `[data-component-validation-check="${checkId}"] [data-component-validation-view]`
  );
  assert.ok(Boolean(view), `the ${checkId} row draws a View`);
  assert.equal(view.getAttribute('data-component-validation-view'), 'rules');
  view.click();
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
  flushSync();
}

const renderedRows = (target) =>
  [...target.querySelectorAll('[data-component-validation-check]')].map(
    (row) => row.dataset.componentValidationCheck
  );

describe('ComponentEditView — each validation row reaches the control that fixes it', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('maps every check to a control, so no failing row is route-only', () => {
    assert.deepEqual(Object.keys(COMPONENT_RULES_VALIDATION_CONTROLS), [
      ...COMPONENT_RULES_VALIDATION_CHECKS,
    ]);
    assert.deepEqual(Object.keys(FAILING), [...COMPONENT_RULES_VALIDATION_CHECKS]);
  });

  it('addresses a failing category row and leaves every passing row unaddressed', () => {
    const { groups } = componentRulesValidationPresentation({ category: '', essenceTotal: 1 });
    const [category] = groups.flatMap((group) => group.rows);
    assert.equal(category.id, 'category');
    assert.equal(category.target, 'rules');
    assert.equal(category.focusTarget, 'component-category');
    const passing = componentRulesValidationPresentation({ category: 'metal' }).groups[0].rows[0];
    assert.ok(!('target' in passing) && !('focusTarget' in passing), 'a pass has nothing to fix');
  });

  for (const checkId of COMPONENT_RULES_VALIDATION_CHECKS) {
    const fixture = FAILING[checkId];
    if (!fixture) {
      it(`${checkId}: passes in every mounted state, offers no View, and stamps a button`, async () => {
        const target = await openValidation({ mode: 'routed', salvage: salvage([KNOWN]) });
        const row = target.querySelector(`[data-component-validation-check="${checkId}"]`);
        assert.ok(Boolean(row), 'the row renders');
        assert.ok(!row.querySelector('[data-component-validation-view]'), 'and offers no View');
        target.querySelector('[data-component-edit-tab="rules"]').click();
        flushSync();
        const control = target.querySelector(
          `[data-validation-target="${COMPONENT_RULES_VALIDATION_CONTROLS[checkId]}"]`
        );
        assert.equal(control?.tagName, 'BUTTON', 'its address rides a focusable trigger');
        harness.remount();
      });
      continue;
    }

    it(`${checkId}: routes to Rules, focuses its control and says where the GM landed`, async () => {
      const target = await openValidation(fixture);
      // A SET: the surface lifts a blocking row to the head of its group.
      assert.deepEqual(
        renderedRows(target).sort(byName),
        [...ROWS[fixture.mode]].sort(byName),
        'all gates open'
      );

      await activateRow(target, checkId);
      assert.ok(Boolean(target.querySelector('[data-component-edit-panel="rules"]')), 'routed');
      const control = target.querySelector(
        `[data-validation-target="${COMPONENT_RULES_VALIDATION_CONTROLS[checkId]}"]`
      );
      assert.ok(Boolean(control), 'the Rules tab carries the addressed control');
      assertIs(document.activeElement, control, 'and it holds focus');
      assert.equal(control.getAttribute('data-validation-focused'), '', 'and it is marked');

      await new Promise((resolve) => setTimeout(resolve, ANNOUNCE_AFTER_FOCUS_MS + 40));
      flushSync();
      const region = target.querySelector('[data-component-issue-announcement]');
      assert.equal(region.textContent.trim(), fixture.said);
      assert.equal(region.getAttribute('role'), 'status', 'a polite status region');
      assert.equal(region.getAttribute('aria-live'), 'polite');
      harness.remount();
    });
  }

  it('lands on the FIRST unrouted outcome, not the first outcome', async () => {
    const target = await openValidation(FAILING.salvageRouting);
    await activateRow(target, 'salvageRouting');
    assert.equal(document.activeElement.getAttribute('data-salvage-route'), OUTCOMES[1]);
    harness.remount();
  });

  it('falls back to the Rules panel and says only the route when the control is not rendered', async () => {
    // The DC row renders (salvage on, progressive) but the difficulty card is gated off.
    const target = await harness.mount(
      props('progressive', salvage([KNOWN]), { showDifficulty: false })
    );
    target.querySelector('[data-component-edit-tab="validation"]').click();
    flushSync();
    assert.ok(renderedRows(target).includes('progressiveDc'), 'the DC row still renders');
    await activateRow(target, 'progressiveDc');
    const panel = target.querySelector('[data-component-edit-panel="rules"]');
    assert.ok(Boolean(panel), 'routed');
    assert.ok(
      target.querySelector('[data-validation-target="component-progressive-dc"]') === null,
      'and the control is absent'
    );
    assertIs(document.activeElement, panel, 'so the panel holds focus');
    await new Promise((resolve) => setTimeout(resolve, ANNOUNCE_AFTER_FOCUS_MS + 40));
    flushSync();
    const region = target.querySelector('[data-component-issue-announcement]');
    assert.equal(region.textContent.trim(), localized(`${COMP}.TabRules`));
    harness.remount();
  });

  it('lands on the essences card while the essences are locked to the world map', async () => {
    const target = await harness.mount(
      props('routed', salvage([KNOWN]), {
        systemId: 'sys-1',
        scope: {
          entries: [
            {
              id: 'comp-1',
              defaults: { essences: {} },
              systems: [{ systemId: 'sys-1', member: true, inherited: { essences: true } }],
            },
          ],
        },
      })
    );
    target.querySelector('[data-component-edit-tab="validation"]').click();
    flushSync();
    await activateRow(target, 'essences');
    const card = target.querySelector('[data-validation-target="component-essences"]');
    assert.ok(Boolean(card), 'the card renders');
    assertIs(document.activeElement, card, 'and holds focus');
    harness.remount();
  });

  it('draws the Validation tab badge at the worst severity and omits it when all pass', async () => {
    const badgeOf = (target) =>
      target.querySelector('[data-component-edit-tab-badge="validation"]');
    const blocking = await openValidation(FAILING.salvageResults);
    assert.equal(badgeOf(blocking)?.getAttribute('data-badge-tone'), 'danger');
    assert.equal(badgeOf(blocking).textContent.trim(), '1');
    harness.remount();
    const warning = await openValidation(FAILING.essences);
    assert.equal(badgeOf(warning)?.getAttribute('data-badge-tone'), 'warning');
    assert.equal(badgeOf(warning).textContent.trim(), '1');
    harness.remount();
    const passing = await harness.mount(
      props('routed', salvage([KNOWN]), {
        essenceOptions: [{ id: 'ess-fire', name: 'Fire', icon: 'fas fa-fire', quantity: 2 }],
      })
    );
    assert.equal(badgeOf(passing), null, 'nothing to flag, no badge');
    harness.remount();
  });

  it('renders every check across the two modes', () => {
    assert.deepEqual(
      [...new Set([...ROWS.routed, ...ROWS.progressive])].sort(byName),
      [...COMPONENT_RULES_VALIDATION_CHECKS].sort(byName)
    );
  });
});

describeValidationAddressPairing({
  title: 'every component rules address the producer emits is carried by a real control',
  producerFile: 'component/componentRulesValidation.js',
  tableName: 'COMPONENT_RULES_VALIDATION_CONTROLS',
  tablePattern:
    /export const COMPONENT_RULES_VALIDATION_CONTROLS = Object\.freeze\(\{([\s\S]*?)\n\}\);/u,
  addressPattern: /'([^']+)'/gu,
  expectedAddressCount: 5,
  expectation: 'the category select, the essences card, the result editor, routing and the DC',
  destinations: {
    'component-category': 'component/ComponentCategoryTagsCards.svelte',
    'component-essences': 'component/ComponentEssencesCard.svelte',
    'component-salvage-results': 'component/ComponentSalvageCard.svelte',
    'component-salvage-routing': 'component/ComponentSalvageCard.svelte',
    'component-progressive-dc': 'component/ComponentDifficultyCard.svelte',
  },
  routeNoun: 'tab',
  destinationNoun: 'card',
  focusProvenElsewhere: [
    'component-category',
    'component-salvage-routing',
    'component-progressive-dc',
  ],
});

describeValidationHostContract({
  title: 'ComponentEditView wires the row action in the order the mechanism needs',
  hostFile: 'ComponentEditView.svelte',
  tabComponent: 'ComponentRulesValidationTab',
  routeCall: 'activeTab = route',
  regionMarker: 'data-component-issue-announcement',
  regionOutsideNoun: 'tab chain',
  mustPrecede: [
    {
      marker: "{#if activeTab === 'rules'}",
      present: 'the tab chain must exist',
      order: 'the region sits outside the tab chain',
    },
  ],
});
