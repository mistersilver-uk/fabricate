/**
 * The gathering check under a stored system mode: the Checks activation (what is locked, what
 * blocks, Simple's optional switch, and the rail copy that agrees with the blocker), the system validation finding for an
 * off check the mode needs, and where it links.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { collectGatheringModeIssues } from '../src/systems/gatheringModeValidation.js';
import { gatheringActivation } from '../src/ui/svelte/apps/manager/checks/gatheringCheckActivation.js';
import { createOverviewDeepLinks } from '../src/ui/svelte/apps/manager/systemOverviewDeepLinks.js';
import { systemValidationGroups } from '../src/ui/svelte/apps/manager/systemValidationGroups.js';

import { installKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';

const G = 'FABRICATE.Admin.Manager.Checks.Gathering.';
const label = (mode) => localized(`FABRICATE.Admin.Manager.GatheringMode.${mode}.Label`);
let restore;
before(() => (restore = installKeyedI18n({ fillSlots: true })));
after(() => restore());

const read = (mode, active, fromSystem = true) => gatheringActivation({ mode, active, fromSystem });

describe('gatheringActivation', () => {
  it('locks a stored d100 on only while its check is on, and leaves Simple a live switch', () => {
    const locks = (active) =>
      ['d100', 'simple', 'routed', 'progressive'].map((mode) => read(mode, active).locked);
    assert.deepEqual(locks(true), ['on', null, null, null]);
    assert.deepEqual(locks(false), [null, null, null, null]);
    assert.equal(read('simple', true).enabled, true);
    assert.equal(read('simple', false).enabled, false);
    assert.equal(read('simple', false).optional, true, 'an off Simple check is a choice');
  });

  it('keys the d100 lock on the stored flag, so a staged change stays live', () => {
    const staged = (active, stored) =>
      gatheringActivation({ mode: 'd100', active, stored, fromSystem: true });
    assert.equal(staged(true, false).locked, null, 'staged on before Save');
    assert.equal(staged(true, false).enabled, true);
    assert.equal(staged(true, false).blocker, undefined);
    assert.equal(staged(false, true).locked, 'on', 'stored on');
  });

  it('states what every attempt rolls, in each mode, with the switch on', () => {
    for (const [mode, key, stored] of [
      ['simple', 'SwitchOn', true],
      ['routed', 'SwitchOn', true],
      ['progressive', 'SwitchOn', true],
      ['d100', 'SwitchOnD100', false],
      ['d100', 'SwitchOnD100', true],
    ]) {
      for (const fromSystem of [true, false]) {
        const on = gatheringActivation({ mode, active: true, stored, fromSystem });
        assert.equal(on.hint, localized(`${G}${key}`), `${mode} ${fromSystem}`);
      }
    }
    for (const fromSystem of [true, false]) {
      const off = read('simple', false, fromSystem);
      assert.equal(off.hint, localized(`${G}SwitchOffSimple`), `Simple off, ${fromSystem}`);
    }
    assert.deepEqual(
      ['d100', 'simple', 'routed', 'progressive'].map((mode) => read(mode, true).previews),
      [false, true, true, true],
      'd100 has no formula, so it alone has nothing to preview'
    );
    assert.deepEqual(
      ['d100', 'simple', 'routed', 'progressive'].map((mode) => read(mode, true).digest),
      [false, true, true, true],
      'only d100 drops the digest'
    );
  });

  it("names the facts each mode's triggers read in its Triggers lead", () => {
    assert.deepEqual(
      ['simple', 'routed', 'progressive'].map((mode) => read(mode, true).triggersLead),
      [`${G}TriggersLead`, `${G}TriggersLead`, `${G}TriggersLeadProgressive`].map(localized)
    );
  });

  it('leaves the optional hint to an off switch with no stored mode', () => {
    for (const mode of ['routed', 'progressive']) {
      assert.equal(read(mode, false, false).hint, undefined, `${mode}, no stored mode`);
      assert.equal(
        read(mode, false, true).hint,
        localized(`${G}SwitchOffBlocked`),
        `${mode}, stored`
      );
    }
  });

  it('keeps a system with no stored mode as it was: d100 locked on, the rest switchable', () => {
    for (const active of [true, false]) {
      const legacy = (mode) => read(mode, active, false);
      assert.deepEqual(
        ['d100', 'simple', 'routed', 'progressive'].map((mode) => legacy(mode).locked),
        ['on', null, null, null]
      );
      for (const mode of ['d100', 'simple', 'routed', 'progressive']) {
        assert.equal(legacy(mode).blocker, undefined, `${mode} ${active}`);
      }
    }
  });

  it('blocks an off check the stored mode needs, d100 included, with one story on every card', () => {
    for (const [mode, name] of [
      ['d100', 'D100'],
      ['routed', 'Routed'],
      ['progressive', 'Progressive'],
    ]) {
      const blocked = read(mode, false);
      const detail = rendered(`${G}OffBlockedDetail`, { mode: label(name) });
      assert.deepEqual(blocked.blocker, { title: localized(`${G}OffBlockedTitle`), detail }, mode);
      assert.equal(blocked.hint, localized(`${G}SwitchOffBlocked`), `${mode}: the switch hint`);
      assert.equal(blocked.offDigest, localized(`${G}OffBlockedTitle`), `${mode}: the digest`);
      assert.equal(blocked.offCopy.title, localized(`${G}OffBlockedPaneTitle`));
    }
    assert.equal(read('simple', false).blocker, undefined);
    assert.equal(read('routed', true).blocker, undefined);
  });

  it('gives an off Simple check its own off pane and digest, and an on one neither', () => {
    const off = read('simple', false);
    assert.deepEqual(off.offCopy, {
      title: localized(`${G}SimpleOffTitle`),
      hint: localized(`${G}SimpleOffHint`),
    });
    assert.equal(off.offDigest, localized(`${G}SimpleDigest`));
    const on = read('simple', true);
    assert.equal(on.offCopy, undefined);
    assert.equal(on.offDigest, undefined);
  });
});

const stored = (mode, tasks = [{ id: 't1' }]) => ({
  slice: { resolutionMode: mode, tasks },
  tasks,
  world: null,
});
const system = (check = true) => ({
  id: 's1',
  name: 'Herbs',
  features: { gathering: true },
  gatheringCraftingCheck: { enabled: check },
});

describe('collectGatheringModeIssues for the gathering check', () => {
  it('raises a critical issue when the check is off in a stored mode that rolls it', () => {
    const codes = (mode, check = false) =>
      collectGatheringModeIssues(system(check), stored(mode)).map((issue) => issue.code);
    for (const mode of ['d100', 'routed', 'progressive']) {
      assert.deepEqual(codes(mode), ['gatheringCheckOff'], mode);
      assert.deepEqual(codes(mode, true), [], `${mode} on`);
    }
    assert.deepEqual(codes('simple'), []);
  });

  it('raises nothing for a system with no stored mode', () => {
    const legacy = { slice: { tasks: [] }, tasks: [], world: null };
    assert.deepEqual(collectGatheringModeIssues(system(false), legacy), []);
  });

  it('reads the world it is given: one past the mode version resolves an unstored slice', () => {
    const tasks = [{ id: 't1' }];
    const unstored = { slice: { tasks }, tasks };
    const migrated = { getSetting: () => '9.0.0' };
    const codes = (world) =>
      collectGatheringModeIssues(system(false), { ...unstored, world }).map((issue) => issue.code);
    assert.deepEqual(codes(null), []);
    assert.deepEqual(codes(migrated), ['gatheringCheckOff']);
  });
});

describe('gathering check navigation', () => {
  it('opens Checks › Gathering from its blocking row', () => {
    const opened = [];
    const { selectIssue } = createOverviewDeepLinks({
      openChecks: (activity) => {
        opened.push(activity);
      },
    });
    const [issue] = collectGatheringModeIssues(system(false), stored('routed'));
    selectIssue(issue);
    assert.deepEqual(opened, ['gathering']);
    const text = (key) => key;
    const report = { issues: [issue] };
    const { groups, counts } = systemValidationGroups(report, { system: system(false), text });
    const row = groups
      .flatMap((group) => group.rows)
      .find((entry) => entry.dataAttrs['data-overview-issue'] === 'gatheringCheckOff');
    assert.equal(row.status, 'block');
    assert.equal(row.viewLabel, 'FABRICATE.Admin.Manager.SystemOverview.LinkGatheringCheck');
    assert.equal(counts.blocking, 1);
  });
});
