import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gatheringSystemSnapshot } from '../src/ui/svelte/apps/manager/gathering-settings/gatheringSystemSnapshot.js';

import { localized } from './helpers/localizedCopy.js';

const NS = 'FABRICATE.Admin.Manager.GatheringSnapshot';
/** The token of one snapshot key; the model's `text` renders every key this way. */
const key = (leaf, data = null) => localized(`${NS}.${leaf}`, data ?? undefined);
const text = (full, _fallback, data = null) => localized(full, data ?? undefined);

const issue = (severity, extra = {}) => ({ kind: 'environment', severity, code: 'x', ...extra });
const slice = (extra = {}) => ({
  resolutionMode: 'd100',
  tasks: [{ id: 't1', name: 'Pick' }],
  events: [{ id: 'e1' }],
  conditions: {
    weather: { values: [{ id: 'rain', label: 'Rain' }], current: 'rain' },
    timeOfDay: { values: [{ id: 'dusk', label: 'Dusk' }], current: 'dusk' },
  },
  ...extra,
});
const env = (id, extra = {}) => ({ id, enabled: true, ...extra });

/** A ready system: one enabled task composed by one active environment. */
function input(extra) {
  return {
    validation: { issues: [] },
    resolution: { mode: 'd100', source: 'system' },
    slice: slice(),
    environments: [env('a')],
    environmentTaskCounts: { a: { availableTaskCount: 1 } },
    staminaPools: [],
    clock: { day: 40, hour: 19, minute: 40 },
    realms: { enabled: false, parties: [] },
    text,
    ...extra,
  };
}

const headline = (extra) => gatheringSystemSnapshot(input(extra)).headline;
/** The needs-attention headline, naming `cause`. */
const idle = (cause) => ({
  tone: 'warning',
  title: key('NeedsAttention'),
  text: key(cause),
  findings: true,
});

describe('gathering system snapshot headline', () => {
  it('is ready when nothing prevents an attempt, and counts the findings worth a look', () => {
    assert.deepEqual(headline({}), {
      tone: 'success',
      title: key('Ready'),
      text: key('ReadyText'),
    });
    const two = headline({ validation: { issues: [issue('warning'), issue('info')] } });
    assert.equal(two.tone, 'success');
    assert.equal(two.text, `${key('ReadyText')} ${key('WorthOther', { count: 2 })}`);
    const one = headline({ validation: { issues: [issue('info')] } });
    assert.equal(one.text, `${key('ReadyText')} ${key('WorthOne', { count: 1 })}`);
  });

  it('is blocked by any gathering critical, counting only those', () => {
    const issues = [
      issue('critical'),
      issue('critical', { kind: 'system', entityKind: 'gatheringCheck' }),
      issue('critical', { kind: 'recipe' }),
      issue('warning'),
    ];
    assert.deepEqual(headline({ validation: { issues } }), {
      tone: 'danger',
      title: key('Blocked'),
      text: key('BlockedOther', { count: 2 }),
      findings: true,
    });
    const one = headline({ validation: { issues: [issue('critical', { kind: 'task' })] } });
    assert.equal(one.text, key('BlockedOne', { count: 1 }));
  });

  it('points below on the Readiness tab, and to the Readiness tab elsewhere', () => {
    const blocked = { validation: { issues: [issue('critical')] } };
    assert.equal(
      headline({ ...blocked, onReadiness: true }).text,
      key('BlockedBelowOne', { count: 1 })
    );
    assert.equal(headline(blocked).text, key('BlockedOne', { count: 1 }));
    const worth = { validation: { issues: [issue('warning'), issue('info')] } };
    assert.equal(
      headline({ ...worth, onReadiness: true }).text,
      `${key('ReadyText')} ${key('WorthBelowOther', { count: 2 })}`
    );
    assert.equal(headline(worth).findings, undefined, 'Ready offers no Show findings');
  });

  it('ignores another activity’s findings', () => {
    const issues = [issue('critical', { kind: 'recipe' }), issue('warning', { kind: 'salvage' })];
    assert.equal(headline({ validation: { issues } }).text, key('ReadyText'));
  });

  it('needs attention when nothing can be attempted, naming the one cause', () => {
    const off = (extra = {}) => ({ id: 't1', enabled: false, ...extra });
    const marker = { modeSwitchOff: { mode: 'simple', reason: 'noCheck' } };
    const envOff = [env('a', { enabled: false })];
    assert.deepEqual(headline({ slice: slice({ tasks: [off()] }) }), idle('NoTaskOn'));
    assert.deepEqual(headline({ slice: slice({ tasks: [] }) }), idle('NoTasks'));
    const none = { slice: slice({ tasks: [] }), environments: [env('a', { enabled: false })] };
    assert.deepEqual(headline(none), idle('NoTasks'), 'no tasks at all outranks every other cause');
    const upgraded = slice({ tasks: [off(marker), off({ id: 't2', ...marker })] });
    assert.deepEqual(headline({ slice: upgraded }), idle('AllSwitchedOff'));
    // One task off by hand is not every task switched off by the mode change.
    const mixed = slice({ tasks: [off(marker), off({ id: 't2' })] });
    assert.deepEqual(headline({ slice: mixed }), idle('NoTaskOn'));
    assert.deepEqual(headline({ environments: [] }), idle('NoEnvironmentOn'));
    assert.deepEqual(headline({ environments: envOff }), idle('NoEnvironmentOn'));
    const both = { slice: slice({ tasks: [off()] }), environments: envOff };
    assert.deepEqual(headline(both), idle('NothingOn'));
    assert.deepEqual(headline({ ...both, slice: upgraded }), idle('NothingOn'));
    const unoffered = { environmentTaskCounts: { a: { availableTaskCount: 0 } } };
    assert.deepEqual(headline(unoffered), idle('NoTaskOffered'));
    // A warning alone never lowers a system that can be attempted.
    assert.equal(headline({ validation: { issues: [issue('warning')] } }).tone, 'success');
  });

  it('puts blocked above needs attention', () => {
    const issues = [issue('critical')];
    assert.equal(headline({ validation: { issues }, environments: [] }).tone, 'danger');
  });

  it('names the pending upgrade in a world that has not finished it', () => {
    assert.deepEqual(headline({ resolution: { mode: null, source: 'none' } }), {
      tone: 'warning',
      title: key('NotUpgradedTitle'),
      text: key('NotUpgraded'),
    });
  });
});

describe('gathering system snapshot counts', () => {
  const counts = (extra) =>
    Object.fromEntries(gatheringSystemSnapshot(input(extra)).counts.map((c) => [c.id, c.value]));

  it('counts environments, enabled tasks, events and names the mode', () => {
    const tasks = [{ id: 't1' }, { id: 't2', enabled: false }, { id: 't3' }];
    assert.deepEqual(counts({ slice: slice({ tasks }), environments: [env('a'), env('b')] }), {
      environments: '2',
      tasks: '2',
      events: '1',
      mode: localized('FABRICATE.Admin.Manager.GatheringMode.D100.Label'),
    });
  });

  it('shows a dash for the mode of a world that has not finished upgrading', () => {
    assert.equal(counts({ resolution: { mode: null, source: 'none' } }).mode, '—');
  });
});

describe('gathering system snapshot world state', () => {
  const world = (extra) =>
    Object.fromEntries(gatheringSystemSnapshot(input(extra)).world.map((f) => [f.id, f.value]));
  const clock = (day, time = '') =>
    localized('FABRICATE.App.Journal.Time.ClockHeader', { day, time });

  it('reads the current weather, time of day and world clock, and hides the realm with travel off', () => {
    assert.deepEqual(world({}), {
      weather: 'Rain',
      timeOfDay: 'Dusk',
      worldTime: clock(41, '19:40'),
    });
  });

  it('says a switched-off condition is off and an unreadable clock is unknown', () => {
    const conditions = { weather: { enabled: false, values: [] }, timeOfDay: { values: [] } };
    const result = world({ slice: slice({ conditions }), clock: null });
    assert.equal(result.weather, key('ConditionOff'));
    assert.equal(result.timeOfDay, 'day');
    assert.equal(result.worldTime, '—');
  });

  it('names the party realm with travel on, and sums several parties', () => {
    const party = (...names) => ({
      currentRealmEvidence: { realms: names.map((name, i) => ({ id: name + i, name })) },
    });
    const realm = (parties) => world({ realms: { enabled: true, parties } }).partyRealm;
    assert.equal(realm([]), key('NoPartyRealm'));
    assert.equal(realm([party()]), key('NoPartyRealm'));
    assert.equal(realm([party('Stonecrown Range')]), 'Stonecrown Range');
    assert.equal(
      realm([party('Stonecrown Range'), party('The Yard', 'Emberwaste')]),
      key('PartiesInRealms', { parties: 2, realms: 3 })
    );
  });
});

describe('gathering system snapshot attention', () => {
  const attention = (extra) =>
    Object.fromEntries(gatheringSystemSnapshot(input(extra)).attention.map((r) => [r.id, r.text]));

  it('reports stamina and resource nodes off, and what players see of events', () => {
    assert.deepEqual(attention({}), {
      stamina: key('StaminaOff'),
      nodes: key('NodesOff'),
      visibility: key('VisibilityChance'),
    });
  });

  it('counts characters with pools and tasks with nodes, and exhausted pools', () => {
    const economy = { stamina: { enabled: true }, nodes: { enabled: true } };
    const nodes = { max: 3, respawn: { policy: 'nonRegenerating' } };
    const tasks = [{ id: 't1', nodes }, { id: 't2' }];
    const result = attention({
      slice: slice({ economy, tasks }),
      staminaPools: [{ max: 10 }, { max: null }, { max: 4 }],
      environments: [env('a', { nodeRuntime: { t1: { current: 0 } } })],
    });
    assert.equal(result.stamina, key('StaminaOther', { count: 2 }));
    assert.equal(result.nodes, key('NodesOne', { count: 1 }));
    assert.equal(result.exhausted, key('ExhaustedOne', { count: 1 }));
    const fresh = attention({ slice: slice({ economy, tasks }), staminaPools: [{ max: 1 }] });
    assert.equal(fresh.stamina, key('StaminaOne', { count: 1 }));
    assert.equal(fresh.exhausted, key('NoneExhausted'));
  });

  it('follows the event visibility rule', () => {
    const seen = (eventVisibility) =>
      attention({ slice: slice({ rules: { eventVisibility } }) }).visibility;
    assert.equal(seen('dangerLevelOnly'), key('VisibilityDanger'));
    assert.equal(seen('full'), key('VisibilityFull'));
    assert.equal(seen('junk'), key('VisibilityChance'));
    const progressive = { mode: 'progressive', source: 'system' };
    const off = slice({ rules: { progressiveEvents: false } });
    assert.ok(
      !('visibility' in attention({ resolution: progressive, slice: off })),
      'Progressive with its events off rolls none'
    );
    assert.equal(attention({ resolution: progressive }).visibility, key('VisibilityChance'));
  });

  it('lists tasks a mode change switched off', () => {
    const marker = { mode: 'routed', reason: 'otherMode' };
    const tasks = [{ id: 't1' }, { id: 't2', enabled: false, modeSwitchOff: marker }];
    const switchedOff = (list) => attention({ slice: slice({ tasks: list }) }).switchedOff;
    assert.equal(switchedOff(tasks), key('SwitchedOffOne', { count: 1 }));
    const two = [...tasks, { id: 't3', enabled: false, modeSwitchOff: marker }];
    assert.equal(switchedOff(two), key('SwitchedOffOther', { count: 2 }));
  });
});
