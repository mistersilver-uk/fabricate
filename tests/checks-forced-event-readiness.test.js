/**
 * A gathering check's forced events against the places that can force them: a trigger whose
 * event is missing, switched off, or composed where no task of the check's mode is, warns once
 * on the Triggers section and is otherwise left stored.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  evaluateCheckReadiness,
  issueControl,
  sectionForIssue,
} from '../src/ui/svelte/apps/manager/checks/checksReadiness.js';
import { unreachableForcedEventIds } from '../src/ui/svelte/apps/manager/checks/forcedEventReadiness.js';

const QUAKE = Object.freeze({ id: 'quake', name: 'Quake', dropRate: 10 });
const TASK = Object.freeze({ id: 'dig', name: 'Dig', resolutionMode: 'routed' });
const manual = (extra = {}) => ({
  id: 'mine',
  compositionMode: 'manual',
  enabledTaskIds: [TASK.id],
  enabledEventIds: [QUAKE.id],
  ...extra,
});
const reach = ({ events = [QUAKE], environments = [manual()], tasks = [TASK] } = {}) => ({
  events,
  environments,
  tasks,
});
const forcing = (...ids) => ({
  rollFormula: '1d20',
  checkBreakage: { triggers: ids.map((forceEventId) => ({ forceEventId })) },
});

describe('unreachableForcedEventIds', () => {
  it('grades nothing when the check forces no event or no library is given', () => {
    assert.equal(unreachableForcedEventIds(forcing(), reach(), 'routed'), null);
    assert.equal(unreachableForcedEventIds(forcing('quake'), null, 'routed'), null);
  });

  it('passes an event composed beside a task of the check mode', () => {
    assert.deepEqual(unreachableForcedEventIds(forcing('quake'), reach(), 'routed'), []);
  });

  it('names each event that cannot be forced, once', () => {
    const cases = {
      missing: reach({ events: [] }),
      disabled: reach({ events: [{ ...QUAKE, enabled: false }] }),
      'not composed': reach({ environments: [manual({ enabledEventIds: [] })] }),
      'no task here': reach({ environments: [manual({ enabledTaskIds: [] })] }),
      'environment off': reach({ environments: [manual({ enabled: false })] }),
      'task in another mode': reach({ tasks: [{ ...TASK, resolutionMode: 'simple' }] }),
    };
    for (const [label, given] of Object.entries(cases)) {
      const ids = unreachableForcedEventIds(forcing('quake', 'quake'), given, 'routed');
      assert.deepEqual(ids, ['quake'], label);
    }
  });

  it('reads automatic composition by the runtime rule', () => {
    const automatic = (extra) => ({ id: 'wild', forcedTaskIds: [TASK.id], ...extra });
    const forced = reach({ environments: [automatic({ forcedEventIds: ['quake'] })] });
    assert.deepEqual(unreachableForcedEventIds(forcing('quake'), forced, 'routed'), []);
    const excluded = reach({ environments: [automatic({ disabledEventIds: ['quake'] })] });
    assert.deepEqual(unreachableForcedEventIds(forcing('quake'), excluded, 'routed'), ['quake']);
    const cave = { ...QUAKE, biomes: ['cave'] };
    const matched = reach({ events: [cave], environments: [automatic({ biomes: ['cave'] })] });
    assert.deepEqual(unreachableForcedEventIds(forcing('quake'), matched, 'routed'), []);
    const deadly = { ...cave, dangerTags: ['deadly'] };
    const tooSafe = reach({ events: [deadly], environments: [automatic({ biomes: ['cave'] })] });
    assert.deepEqual(unreachableForcedEventIds(forcing('quake'), tooSafe, 'routed'), ['quake']);
  });
});

describe('the unreachable forced event warning', () => {
  const grade = (check, forcedEvents, activity = 'gathering') =>
    evaluateCheckReadiness(check, { mode: 'routed', activity, forcedEvents });

  it('warns, without blocking, on the Triggers section', () => {
    const { issues, checks } = grade(forcing('quake'), reach({ events: [] }));
    assert.deepEqual(
      issues.map((issue) => [issue.id, issue.severity]),
      [['unreachableForcedEvent', 'warning']]
    );
    assert.equal(checks.find((check) => check.id === 'forcedEventsReachable').satisfied, false);
    assert.equal(sectionForIssue('unreachableForcedEvent'), 'triggers');
    assert.equal(issueControl({ id: 'unreachableForcedEvent' }), 'checks-triggers');
  });

  it('passes its tick when every forced event is reachable, and grades only gathering', () => {
    const { issues, checks } = grade(forcing('quake'), reach());
    assert.deepEqual(issues, []);
    assert.equal(checks.find((check) => check.id === 'forcedEventsReachable').satisfied, true);
    const crafting = grade(forcing('quake'), reach({ events: [] }), 'crafting');
    assert.equal(
      crafting.checks.find((check) => check.id === 'forcedEventsReachable'),
      undefined
    );
  });
});
