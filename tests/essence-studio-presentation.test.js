/**
 * `apps/manager/essences/essenceStudio.js` — the Essence Studio's presentation adapter.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ESSENCE_EDITOR_TABS,
  essenceCapabilityPills,
  essenceOnCraftCount,
  essenceValidationPresentation,
  projectEssenceBehaviourFacts,
} from '../src/ui/svelte/apps/manager/essences/essenceStudio.js';

import { localized } from './helpers/localizedCopy.js';

/** The `text(key, fallback)` shim, with no i18n table — exactly what a mounted test sees. */
const text = (_key, fallback) => fallback;
const format = (_key, fallback, data) =>
  Object.entries(data).reduce(
    (copy, [name, value]) => copy.replace(`{${name}}`, String(value)),
    fallback
  );

const BOTH_GATES = { effectTransferEnabled: true, propertyMacrosEnabled: true };
// `sourceState: 'linked'` is not decoration.
const CONFIGURED = { hasEffectTransfer: true, hasPropertyMacro: true, sourceState: 'linked' };

test('both capability pills render for a DISABLED essence, in the muted tone', () => {
  const enabled = essenceCapabilityPills({ ...CONFIGURED, enabled: true }, BOTH_GATES, text);
  const disabled = essenceCapabilityPills({ ...CONFIGURED, enabled: false }, BOTH_GATES, text);

  assert.deepEqual(
    disabled.map((pill) => pill.id),
    ['effects', 'macro'],
    'hiding a pill removes state: "carries effects but is suppressed" is not "carries nothing"'
  );
  assert.deepEqual(
    disabled.map((pill) => pill.id),
    enabled.map((pill) => pill.id),
    'the SET is identical; only the tone differs'
  );
  assert.deepEqual([...new Set(disabled.map((pill) => pill.tone))], ['neutral']);
  assert.deepEqual([...new Set(enabled.map((pill) => pill.tone))], ['info']);
});

test('the Effects pill reports a BROKEN source, not merely a configured one', () => {
  // `hasEffectTransfer` means "a source is CONFIGURED", which a `stale` or `missing` link still is.
  const healthy = essenceCapabilityPills({ ...CONFIGURED, enabled: true }, BOTH_GATES, text)[0];
  assert.equal(healthy.tone, 'info');
  // The single Effects pill's two states each carry a DISTINCT
  // title, so "linked and working" versus "source no longer resolves" is legible without a
  // colour or glyph the reader must already know how to decode.
  const keyedHealthy = essenceCapabilityPills({ ...CONFIGURED, enabled: true }, BOTH_GATES, (key) =>
    localized(key)
  )[0];
  assert.equal(
    keyedHealthy.title,
    localized('FABRICATE.Admin.Manager.Essence.Capability.EffectsLinked'),
    'a working link states that it resolves, rather than explaining nothing'
  );

  for (const state of ['stale', 'missing']) {
    const broken = essenceCapabilityPills(
      { ...CONFIGURED, enabled: true, sourceState: state },
      BOTH_GATES,
      text
    )[0];
    assert.equal(broken.id, 'effects', `${state}: the pill is KEPT — the intention is authored`);
    assert.equal(broken.tone, 'warning', `${state}: colour`);
    assert.notEqual(broken.icon, healthy.icon, `${state}: glyph, so it survives greyscale`);
    const keyed = essenceCapabilityPills(
      { ...CONFIGURED, enabled: true, sourceState: state },
      BOTH_GATES,
      (key) => localized(key)
    )[0];
    assert.equal(
      keyed.title,
      localized('FABRICATE.Admin.Manager.Essence.Capability.EffectsBroken'),
      `${state}: and words`
    );
    assert.notEqual(broken.title, healthy.title, `${state}: the two states read differently`);
  }

  // The breakage OUTRANKS the suppression: a disabled essence with a dead link still has a
  // link to repair, so the muted tone must not swallow the warning.
  assert.equal(
    essenceCapabilityPills(
      { ...CONFIGURED, enabled: false, sourceState: 'stale' },
      BOTH_GATES,
      text
    )[0].tone,
    'warning'
  );
});

test('the Macro pill and the broken-link validation rows read their own keys', () => {
  const keyed = (key) => localized(key);
  const [, macro] = essenceCapabilityPills({ ...CONFIGURED, enabled: true }, BOTH_GATES, keyed);
  assert.equal(macro.label, localized('FABRICATE.Admin.Manager.Essence.Capability.Macro'));
  const { groups } = essenceValidationPresentation(
    { name: 'Fire', icon: 'fas fa-fire', propertyMacroUuid: 'Macro.m' },
    { ...BOTH_GATES, macroResolved: false, sourceState: 'stale' },
    keyed
  );
  const rows = new Map(groups.flatMap((group) => group.rows).map((row) => [row.id, row]));
  const V = 'FABRICATE.Admin.Manager.Essence.Validation';
  assert.equal(rows.get('macro').detail, localized(`${V}.MacroUnresolved`));
  assert.equal(rows.get('source').detail, localized(`${V}.SourceBroken`));
});

test('a gated-off capability shows no pill even though the essence carries it', () => {
  assert.deepEqual(
    essenceCapabilityPills(
      { ...CONFIGURED, enabled: true },
      { effectTransferEnabled: false, propertyMacrosEnabled: true },
      text
    ).map((pill) => pill.id),
    ['macro'],
    'the feature gate decides whether a capability is REACHABLE at all'
  );
  assert.deepEqual(
    essenceCapabilityPills({ ...CONFIGURED, enabled: true }, {}, text),
    [],
    'both gates absent normalize to off, which is what the real feature flags do'
  );
});

test('the arithmetic row is unconditional and comes FIRST', () => {
  const facts = projectEssenceBehaviourFacts(
    { enabled: false },
    { effectTransferEnabled: false, propertyMacrosEnabled: false },
    text,
    format
  );
  assert.deepEqual(
    facts.map((fact) => fact.id),
    ['counted']
  );
  assert.equal(
    facts[0].suppressed,
    false,
    'a disabled essence still matches, accumulates and is consumed — that is the one thing the gate does not change'
  );
});

test('both behaviour rows state the SUPPRESSION in the same words, and neither mentions stacking', () => {
  const suppressed = projectEssenceBehaviourFacts(
    { ...CONFIGURED, enabled: false },
    { ...BOTH_GATES, sourceName: 'Everburning Coal', macroName: 'Ember Infusion' },
    text,
    format
  );
  const live = projectEssenceBehaviourFacts(
    { ...CONFIGURED, enabled: true },
    { ...BOTH_GATES, sourceName: 'Everburning Coal', macroName: 'Ember Infusion' },
    text,
    format
  );

  assert.deepEqual(
    suppressed.map((fact) => fact.id),
    ['counted', 'effects', 'macro']
  );
  const [effects, macro] = suppressed.slice(1);
  assert.equal(effects.subtitle, macro.subtitle, 'one sentence, one reason, both behaviours');
  assert.deepEqual([effects.suppressed, macro.suppressed], [true, true]);

  // The two suppressions differ on stacking, so this panel says nothing about it: every row
  // reads exactly these keys, and none of them is about stacking.
  const P = 'FABRICATE.Admin.Manager.Essence.Preview';
  const keyedFacts = (enabled) =>
    projectEssenceBehaviourFacts(
      { ...CONFIGURED, enabled },
      { ...BOTH_GATES, sourceName: 'Everburning Coal', macroName: 'Ember Infusion' },
      (key) => localized(key),
      (key, _fallback, data) => localized(key, data)
    ).map((fact) => [fact.title, fact.subtitle]);
  const coal = { name: 'Everburning Coal' };
  const ember = { name: 'Ember Infusion' };
  const counted = [localized(`${P}.Counted`), localized(`${P}.CountedHint`)];
  assert.deepEqual(keyedFacts(false), [
    counted,
    [localized(`${P}.Transfers`), localized(`${P}.Suppressed`)],
    [localized(`${P}.RunsMacro`, ember), localized(`${P}.Suppressed`)],
  ]);
  assert.deepEqual(keyedFacts(true), [
    counted,
    [localized(`${P}.Transfers`), localized(`${P}.TransfersFrom`, coal)],
    [localized(`${P}.RunsMacro`, ember), localized(`${P}.RunsMacroHint`, ember)],
  ]);
  assert.notEqual(
    live[1].subtitle,
    suppressed[1].subtitle,
    'negative control: an ENABLED essence names its source instead of the suppression'
  );
});

test('no effect COUNT is invented anywhere in the behaviour list', () => {
  // `_buildEssenceCards` produces `{id, name, img}` and no effect count; producing one needs an
  // async `fromUuid` plus `doc.effects.size`.
  const facts = projectEssenceBehaviourFacts(
    { ...CONFIGURED, enabled: true },
    { ...BOTH_GATES, sourceName: 'Everburning Coal' },
    (key) => localized(key),
    (key, _fallback, data) => localized(key, data)
  );
  assert.equal(facts[1].title, localized('FABRICATE.Admin.Manager.Essence.Preview.Transfers'));
});

test('the On-craft badge counts CONFIGURED behaviours, 0 through 2', () => {
  assert.equal(essenceOnCraftCount(CONFIGURED, BOTH_GATES), 2);
  assert.equal(essenceOnCraftCount({ hasPropertyMacro: true }, BOTH_GATES), 1);
  assert.equal(essenceOnCraftCount({}, BOTH_GATES), 0);
  assert.equal(
    essenceOnCraftCount(CONFIGURED, { effectTransferEnabled: true, propertyMacrosEnabled: false }),
    1,
    'a gated-off capability cannot be configured from that tab, so it does not count'
  );
});

test('every validation check lands in exactly one rendered group', () => {
  const { checks, groups } = essenceValidationPresentation(
    { name: 'Fire', icon: 'fas fa-fire' },
    {},
    text
  );
  const rendered = groups.flatMap((group) => group.rows.map((row) => row.id));
  assert.deepEqual(
    [...rendered].sort((a, b) => a.localeCompare(b)),
    [...checks.map((check) => check.id)].sort((a, b) => a.localeCompare(b)),
    'a check that fell out of the group map would be counted and never shown'
  );
  assert.equal(new Set(rendered).size, rendered.length, 'and none is shown twice');
});

test('an informational check never paints as a warning, and a warning does', () => {
  const { groups } = essenceValidationPresentation(
    // No colour, no description: colour is INFORMATIONAL (an unset essence renders in the
    // theme accent by design) and description is a WARNING.
    { name: 'Fire', icon: 'fas fa-fire' },
    {},
    (key) => localized(key)
  );
  const rows = new Map(groups.flatMap((group) => group.rows).map((row) => [row.id, row]));
  assert.equal(rows.get('colour').status, 'pass');
  assert.equal(
    rows.get('colour').detail,
    localized('FABRICATE.Admin.Manager.Essence.Validation.ColourUnset')
  );
  assert.equal(
    rows.get('description').status,
    'warn',
    'negative control: a real warning in the SAME group does paint as one'
  );
  assert.equal(rows.get('name').status, 'pass');
});

test('a missing name is BLOCKING and a missing icon is too', () => {
  const { counts, groups } = essenceValidationPresentation({}, {}, text);
  const rows = new Map(groups.flatMap((group) => group.rows).map((row) => [row.id, row]));
  assert.equal(rows.get('name').status, 'block');
  assert.equal(rows.get('icon').status, 'block');
  assert.equal(counts.blocking, 2);
});

test('the tab ids are LITERALS the View Lab source scan can credit', () => {
  // `EssenceEditorTabs` builds `id={`essence-tab-${tab.id}`}`, an interpolation the scan cannot
  // read.
  assert.deepEqual(
    ESSENCE_EDITOR_TABS.map((tab) => tab.id),
    ['identity', 'oncraft', 'validation']
  );
  for (const tab of ESSENCE_EDITOR_TABS) {
    assert.ok(tab.icon.startsWith('fas '), 'every tab pairs its word with a glyph');
  }
});
