/**
 * The Tool editor's remaining own copy, by key, under the app root's localizer as the manager
 * mounts it: the Breakage tab for each authority and mechanic, the on-break action, repair and
 * replacement blocks, the system-scope band, the Requirements switches and the tab strip's name.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import {
  TOOL_STUDIO_MODULES,
  itemTags,
  managedItems,
  props,
  tool,
} from '../helpers/toolStudioFixtures.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-tool-breakage-copy-',
  ...TOOL_STUDIO_MODULES,
});

const TOOLS = 'FABRICATE.Admin.Manager.Tools';
const EDITOR = `${TOOLS}.Editor`;
const { systemName: SYSTEM } = props();
let restoreI18n;
let mountAsRoot;

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  const { mountWithLocalizer } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
  const bridge = await harness.loadRawModule('src/ui/svelte/util/foundryBridge.js');
  mountAsRoot = mountWithLocalizer(
    (overrides, options) => harness.mount(overrides, options),
    bridge.localize,
    bridge.foundryTooltips
  );
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const mountEditor = (overrides) => mountAsRoot(props(overrides));
const textOf = (root, selector) => root.querySelector(selector).textContent.trim();
const attrOf = (root, selector, name) => root.querySelector(selector).getAttribute(name);
/** A rule card's `[title, subtitle]`; the subtitle draws only on a card with no world record. */
const cardHead = (root, section) =>
  ['h3', '.manager-tool-rule-card-sub'].map((part) =>
    textOf(root, `[data-tool-rule-card="${section}"] ${part}`)
  );
/** A Tool the world catalogue has no record of, so its cards state their own subtitles. */
const LOCAL = { scope: { entries: [] } };
/** Each choice card in a radio-card group, as `[title, description]`. */
const choices = (root, group) =>
  [...root.querySelectorAll(`[data-radio-card-group="${group}"] [data-tool-choice-title]`)].map(
    (title) => [
      title.textContent.trim(),
      title.parentElement.querySelector('[data-tool-choice-description]').textContent.trim(),
    ]
  );
const legendOf = (root, group) =>
  textOf(root, `[data-radio-card-group="${group}"] .manager-resolution-mode-legend`);
const pair = (name) => [localized(`${TOOLS}.${name}`), localized(`${TOOLS}.${name}Hint`)];

describe('Tool Studio breakage copy: the Breakage tab', () => {
  it('heads a tracked Tool with the method, its four mechanics and the uses stepper', async () => {
    const root = await mountEditor({ ...LOCAL });
    assert.deepEqual(cardHead(root, 'breakage'), [
      localized(`${EDITOR}.HowThisToolBreaks`),
      localized(`${EDITOR}.HowThisToolBreaksHint`),
    ]);
    assert.equal(legendOf(root, 'tool-breakage-mode'), localized(`${TOOLS}.BreakageTitle`));
    assert.deepEqual(choices(root, 'tool-breakage-mode'), [
      [localized(`${TOOLS}.SummaryUnlimitedUses`), localized(`${TOOLS}.BreakageUnlimitedHint`)],
      pair('BreakageLimitedUses'),
      pair('BreakageChance'),
      pair('BreakageDice'),
    ]);
    assert.equal(
      textOf(root, '[data-tool-limited-uses-copy] small'),
      localized(`${EDITOR}.UsesPerCopyHint`)
    );
    const stepper = root.querySelector('[data-tool-limited-uses-stepper]');
    assert.deepEqual(
      [...stepper.querySelectorAll('[aria-label]')].map((node) => node.getAttribute('aria-label')),
      [
        localized(`${EDITOR}.DecreaseUses`),
        localized(`${TOOLS}.BreakageMaxUses`),
        localized(`${EDITOR}.IncreaseUses`),
      ]
    );
    assert.deepEqual(cardHead(root, 'onBreak'), [
      localized(`${EDITOR}.WhenItBreaks`),
      localized(`${EDITOR}.WhenItBreaksHint`),
    ]);
    assert.equal(legendOf(root, 'tool-on-break'), localized(`${TOOLS}.OnBreakTitle`));
    assert.ok(
      !root.querySelector('.manager-tool-info-strip'),
      'a breakable Tool states no immunity'
    );
  });

  it('states where the mode came from: the world default, or this system', async () => {
    const source = (root) => textOf(root, '[data-tool-authority-source]').replaceAll(/\s+/g, ' ');
    const explanation = localized(`${EDITOR}.AuthorityExplanation`);
    const fromWorld = await mountEditor({});
    const specific = localized(`${TOOLS}.AuthorityToolSpecific`);
    assert.equal(
      source(fromWorld),
      `${rendered(`${EDITOR}.AuthorityFromWorld`, { mode: specific })} ${explanation}`
    );
    harness.remount();
    const here = await mountEditor({ breakageSource: 'override' });
    assert.equal(
      source(here),
      `${rendered(`${EDITOR}.AuthorityOverriddenHere`, { system: SYSTEM })} ${explanation}`
    );
  });

  it('asks a check-driven Tool whether it can break, and states its immunity', async () => {
    const root = await mountEditor({
      ...LOCAL,
      authority: 'checkDriven',
      tool: tool({ checkBreakable: false }),
    });
    assert.equal(
      textOf(root, '[data-tool-authority-copy] h3'),
      localized(`${TOOLS}.AuthorityCheckDriven`)
    );
    assert.deepEqual(cardHead(root, 'breakage'), [
      localized(`${EDITOR}.CanThisToolBreak`),
      localized(`${EDITOR}.CanThisToolBreakHint`),
    ]);
    assert.equal(legendOf(root, 'tool-breakability'), localized(`${TOOLS}.BreakageTitle`));
    assert.deepEqual(choices(root, 'tool-breakability'), [
      [localized(`${TOOLS}.SummaryBreakable`), localized(`${TOOLS}.BreakageBreakableHint`)],
      [localized(`${TOOLS}.SummaryImmune`), localized(`${TOOLS}.BreakageImmuneHint`)],
    ]);
    assert.equal(textOf(root, '.manager-tool-info-strip'), localized(`${EDITOR}.ImmuneHint`));
    assert.equal(
      textOf(root, '[data-tool-preview-on-break]'),
      localized(`${EDITOR}.OnBreakNotApplicable`)
    );
  });

  it('labels the chance mechanic and names the remove control for this system', async () => {
    const root = await mountEditor({
      tool: tool({ breakage: { mode: 'breakageChance', breakageChance: 30 } }),
    });
    assert.equal(
      textOf(root, '[data-tool-breakage-chance] .manager-tool-breakage-config-title'),
      localized(`${TOOLS}.BreakageChancePerUse`)
    );
    const remove = root.querySelector(':scope [data-tool-remove-from-system] button');
    assert.equal(
      remove.getAttribute('aria-label'),
      rendered(`${EDITOR}.RemoveFromSystemLabel`, { system: SYSTEM })
    );
    remove.click();
    await new Promise((done) => setTimeout(done, 0));
    assert.equal(
      remove.getAttribute('aria-label'),
      rendered(`${EDITOR}.RemoveFromSystemConfirm`, { system: SYSTEM }),
      'the armed face names what the second press confirms'
    );
  });
});

describe('Tool Studio breakage copy: repair and replacement', () => {
  const component = { quantity: 1, match: { type: 'component', componentId: managedItems[1].id } };
  const repairing = (repairRequirements) =>
    mountEditor({ tool: tool({ onBreak: { mode: 'flagBroken' }, repairRequirements }) });
  const count = (root) => textOf(root, '[data-tool-repair-count]');
  const summary = (root) => textOf(root, '[data-tool-repair-summary]');

  it('counts the repair groups: none, one, then several', async () => {
    const none = await repairing([]);
    assert.equal(count(none), localized(`${EDITOR}.RepairCountNone`));
    assert.equal(summary(none), localized(`${EDITOR}.RepairSummaryEmpty`));
    assert.equal(
      textOf(none, '[data-tool-repair-hint]'),
      rendered(`${EDITOR}.RepairHint`, { or: localized(`${EDITOR}.RepairHintOr`) }),
      'the hint states its or… token in place'
    );
    harness.remount();
    const one = await repairing([{ id: 'a', options: [component] }]);
    assert.equal(count(one), localized(`${EDITOR}.RepairCountOne`));
    harness.remount();
    const groups = [
      { id: 'a', options: [component] },
      { id: 'b', options: [component] },
      { id: 'c', options: [component] },
    ];
    assert.equal(
      count(await repairing(groups)),
      rendered(`${EDITOR}.RepairCount`, { count: groups.length })
    );
  });

  it('reads the repair back as one sentence, with any of a tag group', async () => {
    const tagged = { quantity: 2, match: { type: 'tags', tags: [itemTags[0]], tagMatch: 'any' } };
    const root = await repairing([{ id: 'a', options: [component, tagged] }]);
    const scrap = managedItems[1].name;
    const list = [
      scrap,
      localized(`${EDITOR}.RepairSummaryOr`),
      // The quantity prefix is the visible glyph the summary draws, not lang copy.
      '2× ',
      localized(`${EDITOR}.RepairSummaryAnyOf`),
      tagged.match.tags[0],
    ].join('');
    assert.equal(summary(root), rendered(`${EDITOR}.RepairSummary`, { list }));
  });

  it('names the replacement block, its picker, its unlink and the system it draws from', async () => {
    const replacing = (systemName) =>
      mountEditor({
        systemName,
        tool: tool({
          onBreak: {
            mode: 'replaceWith',
            replacementTarget: { type: 'component', componentId: managedItems[1].id },
          },
        }),
      });
    const root = await replacing(SYSTEM);
    const target = root.querySelector('[data-tool-replacement-target]');
    assert.equal(
      target.querySelector('.manager-kicker').textContent.trim(),
      localized(`${EDITOR}.ReplacementComponent`)
    );
    assert.equal(
      attrOf(root, '[data-tool-replacement-source]', 'data-tool-replacement-source'),
      rendered(`${EDITOR}.ReplacementSourceSystem`, { system: SYSTEM })
    );
    assert.equal(
      attrOf(root, '.manager-tool-replacement-component-trigger', 'aria-label'),
      localized(`${EDITOR}.ChooseComponent`)
    );
    assert.equal(
      attrOf(root, '[data-tool-replacement-unlink]', 'aria-label'),
      localized(`${EDITOR}.UnlinkReplacement`)
    );
    harness.remount();
    const unnamed = await replacing('');
    assert.ok(!unnamed.querySelector('[data-tool-replacement-source]'), 'no system, no source');
  });
});

describe('Tool Studio breakage copy: scope, requirements and the strip', () => {
  it('names the system band’s switches, the tab strip and the label field', async () => {
    const root = await mountEditor({ tool: tool({ label: 'Forge Mallet' }) });
    assert.equal(attrOf(root, '[role="tablist"]', 'aria-label'), localized(`${EDITOR}.Tabs`));
    assert.equal(
      attrOf(root, '[data-tool-enabled] button', 'aria-label'),
      localized(`${EDITOR}.ToggleEnabled`)
    );
    assert.ok(!attrOf(root, '[data-tool-enabled] button', 'title'), 'a saved Tool toggles freely');
    assert.equal(
      attrOf(root, '[data-scoped-inherit-toggle="label"]', 'aria-label'),
      localized(`${EDITOR}.ToggleLabelOverride`)
    );
    assert.equal(
      textOf(root, '.manager-tool-label-field .manager-recipe-micro-label'),
      localized(`${EDITOR}.LabelInThisSystem`)
    );
    harness.remount();
    const unsaved = await mountEditor({ persisted: false });
    assert.equal(
      attrOf(unsaved, '[data-tool-enabled] button', 'title'),
      localized(`${EDITOR}.EnabledRequiresSave`)
    );
  });

  it('names the Requirements switches, the empty prerequisite list and the world modifiers', async () => {
    const root = await mountEditor({
      activeTab: 'requirements',
      prerequisiteOptions: [],
      tool: tool({ bonus: { enabled: true, expression: '2' } }),
    });
    assert.deepEqual(
      ['prerequisites', 'bonus'].map((id) =>
        attrOf(root, `[data-tool-${id}-enabled]`, 'aria-label')
      ),
      [localized(`${EDITOR}.TogglePrerequisites`), localized(`${EDITOR}.ToggleBonus`)]
    );
    assert.equal(
      textOf(root, '[data-tool-prerequisite-empty]'),
      localized(`${EDITOR}.NoPrerequisites`)
    );
    const bonus = root.querySelector('[data-tool-rule-card="bonus"]');
    assert.equal(
      bonus.querySelector(':scope .manager-tool-setting-row strong').textContent.trim(),
      localized(`${EDITOR}.AddCheckBonus`)
    );
    assert.deepEqual(
      [...bonus.querySelectorAll('.manager-kicker, .fab-kicker')].map((node) =>
        node.textContent.trim()
      ),
      ['BonusEyebrow', 'WorldModifiers', 'BehaviourPreview'].map((name) =>
        localized(`${EDITOR}.${name}`)
      )
    );
  });

  it('counts down one use in the singular, and names an unknown replacement plainly', async () => {
    const pill = (root) => textOf(root, '[data-tool-player-preview] .manager-chip');
    const one = await mountEditor({
      tool: tool({ breakage: { mode: 'limitedUses', maxUses: 1 } }),
    });
    assert.equal(pill(one), rendered(`${EDITOR}.PlayerUsesLeftOne`, { count: 1 }));
    harness.remount();
    const root = await mountEditor({
      tool: tool({
        onBreak: {
          mode: 'replaceWith',
          replacementTarget: { type: 'component', componentId: 'gone' },
        },
      }),
    });
    const broken = root.querySelector('[data-tool-player-broken]');
    broken.checked = true;
    broken.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((done) => setTimeout(done, 0));
    assert.equal(textOf(root, '[data-tool-player-note]'), localized(`${EDITOR}.PlayerReplaced`));
  });
});
