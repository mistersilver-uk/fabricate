/**
 * Gathering settings' system snapshot: the readiness headline, four counts, the current world state
 * and the attention rows, read from the system's validation report, gathering slice, environments,
 * resolved mode and world. Pure: every reading is an argument, and `text(key, fallback, data)`
 * localizes, so the rail and its tests draw the same words.
 */
import { switchOffMarkerOf } from '../../../../../systems/gatheringSwitchOffMarker.js';
import { worldClockLabel } from '../../../../presenters/worldTimeLabel.js';
import { recordNodePool } from '../environment/recordNodePool.js';
import { gatheringConditionLabel } from '../gatheringDisplay.js';
import { gatheringModeLabel } from '../gatheringModeOptions.js';

import { gatheringSystemCounts } from './gatheringSystemCounts.js';

const ENVIRONMENT_KINDS = new Set(['environment', 'task', 'event']);
const VISIBILITY = {
  dangerLevelOnly: [
    'FABRICATE.Admin.Manager.GatheringSnapshot.VisibilityDanger',
    'Players see the danger level, not the odds.',
  ],
  encounterChance: [
    'FABRICATE.Admin.Manager.GatheringSnapshot.VisibilityChance',
    'Players see the chance of an encounter.',
  ],
  full: [
    'FABRICATE.Admin.Manager.GatheringSnapshot.VisibilityFull',
    'Players see which events can fire and how often.',
  ],
};
const ON_ICON = 'fas fa-circle-check';
const OFF_ICON = 'fas fa-circle-minus';

const list = (value) => (Array.isArray(value) ? value : []);

/** Whether `issue` is about gathering: an environment, its tasks and events, or a gathering entity. */
export function isGatheringIssue(issue) {
  return (
    ENVIRONMENT_KINDS.has(issue?.kind) || String(issue?.entityKind ?? '').startsWith('gathering')
  );
}

/** `[key, fallback]` for one, or for any other count, localized with `{count}`. */
function counted(text, count, one, other) {
  const [key, fallback] = count === 1 ? one : other;
  return text(key, fallback, { count });
}

/** Why a player has nothing to attempt, as `[key, fallback]`, or null when they have something. */
function nothingToAttempt({ slice, environments, environmentTaskCounts }) {
  const tasks = list(slice?.tasks);
  const tasksOff = tasks.every((task) => task?.enabled === false);
  const active = list(environments).filter((environment) => environment?.enabled !== false);
  const environmentsOff = active.length === 0;
  if (tasks.length === 0) {
    return [
      'FABRICATE.Admin.Manager.GatheringSnapshot.NoTasks',
      'This system has no gathering tasks yet, so players have nothing to attempt.',
    ];
  }
  if (tasksOff && environmentsOff) {
    return [
      'FABRICATE.Admin.Manager.GatheringSnapshot.NothingOn',
      'No task or environment is switched on, so players have nothing to attempt.',
    ];
  }
  if (tasksOff && tasks.every((task) => switchOffMarkerOf(task))) {
    return [
      'FABRICATE.Admin.Manager.GatheringSnapshot.AllSwitchedOff',
      'Every task was switched off when the mode changed, so players have nothing to attempt.',
    ];
  }
  if (tasksOff) {
    return [
      'FABRICATE.Admin.Manager.GatheringSnapshot.NoTaskOn',
      'No task is switched on, so players have nothing to attempt.',
    ];
  }
  if (environmentsOff) {
    return [
      'FABRICATE.Admin.Manager.GatheringSnapshot.NoEnvironmentOn',
      'No environment is switched on, so players have nowhere to gather.',
    ];
  }
  const offered = active.some(
    (environment) => Number(environmentTaskCounts?.[environment.id]?.availableTaskCount) > 0
  );
  return offered
    ? null
    : [
        'FABRICATE.Admin.Manager.GatheringSnapshot.NoTaskOffered',
        'No active environment offers a task players can attempt.',
      ];
}

/** `[one, other]` copy pointing to the findings: `below` on Readiness, else to the Readiness tab. */
const POINTERS = {
  blocked: {
    tab: [
      [
        'FABRICATE.Admin.Manager.GatheringSnapshot.BlockedOne',
        '1 critical finding stops players attempting. Fix it from the Readiness tab.',
      ],
      [
        'FABRICATE.Admin.Manager.GatheringSnapshot.BlockedOther',
        '{count} critical findings stop players attempting. Fix them from the Readiness tab.',
      ],
    ],
    below: [
      [
        'FABRICATE.Admin.Manager.GatheringSnapshot.BlockedBelowOne',
        '1 critical finding stops players attempting. Fix it below.',
      ],
      [
        'FABRICATE.Admin.Manager.GatheringSnapshot.BlockedBelowOther',
        '{count} critical findings stop players attempting. Fix them below.',
      ],
    ],
  },
  worth: {
    tab: [
      [
        'FABRICATE.Admin.Manager.GatheringSnapshot.WorthOne',
        '1 finding is worth a look on the Readiness tab.',
      ],
      [
        'FABRICATE.Admin.Manager.GatheringSnapshot.WorthOther',
        '{count} findings are worth a look on the Readiness tab.',
      ],
    ],
    below: [
      [
        'FABRICATE.Admin.Manager.GatheringSnapshot.WorthBelowOne',
        '1 finding is worth a look below.',
      ],
      [
        'FABRICATE.Admin.Manager.GatheringSnapshot.WorthBelowOther',
        '{count} findings are worth a look below.',
      ],
    ],
  },
};

/**
 * The headline; `input.onReadiness` points its copy below rather than to the Readiness tab, and
 * `findings` marks a headline that offers Show findings.
 */
function headline(input, issues) {
  const { text } = input;
  const where = input.onReadiness ? 'below' : 'tab';
  if (input.resolution?.source === 'none') {
    return {
      tone: 'warning',
      title: text(
        'FABRICATE.Admin.Manager.GatheringSnapshot.NotUpgradedTitle',
        'Waiting for upgrade'
      ),
      text: text(
        'FABRICATE.Admin.Manager.GatheringSnapshot.NotUpgraded',
        'Nothing can be gathered until this world finishes upgrading. Reload Foundry to finish.'
      ),
    };
  }
  const critical = issues.filter((issue) => issue.severity === 'critical').length;
  if (critical > 0) {
    return {
      tone: 'danger',
      title: text('FABRICATE.Admin.Manager.GatheringSnapshot.Blocked', 'Blocked'),
      text: counted(text, critical, ...POINTERS.blocked[where]),
      findings: true,
    };
  }
  const cause = nothingToAttempt(input);
  if (cause) {
    return {
      tone: 'warning',
      title: text('FABRICATE.Admin.Manager.GatheringSnapshot.NeedsAttention', 'Needs attention'),
      text: text(...cause),
      findings: true,
    };
  }
  const ready = text(
    'FABRICATE.Admin.Manager.GatheringSnapshot.ReadyText',
    'Nothing prevents a player attempt.'
  );
  const findings = issues.length;
  const worth = findings ? counted(text, findings, ...POINTERS.worth[where]) : '';
  return {
    tone: 'success',
    title: text('FABRICATE.Admin.Manager.GatheringSnapshot.Ready', 'Ready to run'),
    text: worth ? `${ready} ${worth}` : ready,
  };
}

function counts({ slice, environments, resolution, text }) {
  const totals = gatheringSystemCounts({ slice, environments });
  const mode = resolution?.source === 'none' ? null : resolution?.mode;
  return [
    {
      id: 'environments',
      value: String(totals.environments),
      label: text('FABRICATE.Admin.Manager.GatheringSnapshot.Environments', 'Environments'),
    },
    {
      id: 'tasks',
      value: String(totals.tasks),
      label: text('FABRICATE.Admin.Manager.GatheringSnapshot.Tasks', 'Tasks'),
    },
    {
      id: 'events',
      value: String(list(slice?.events).length),
      label: text('FABRICATE.Admin.Manager.GatheringSnapshot.Events', 'Events'),
    },
    {
      id: 'mode',
      value: mode ? gatheringModeLabel(mode, text) : '—',
      label: text('FABRICATE.Admin.Manager.GatheringSnapshot.Mode', 'Mode'),
    },
  ];
}

function conditionValue(kind, slice, text) {
  const setting = slice?.conditions?.[kind];
  if (setting?.enabled === false)
    return text('FABRICATE.Admin.Manager.GatheringSnapshot.ConditionOff', 'Off');
  const current = String(setting?.current || (kind === 'weather' ? 'clear' : 'day'));
  return gatheringConditionLabel(kind, current, slice) || current;
}

function partyRealm(parties, text) {
  const realms = new Set();
  for (const party of list(parties)) {
    for (const realm of list(party?.currentRealmEvidence?.realms))
      realms.add(realm.name || realm.id);
  }
  if (realms.size === 0)
    return text('FABRICATE.Admin.Manager.GatheringSnapshot.NoPartyRealm', 'No party realm set');
  if (list(parties).length === 1) return [...realms].join(', ');
  return text(
    'FABRICATE.Admin.Manager.GatheringSnapshot.PartiesInRealms',
    '{parties} parties · {realms} realms',
    {
      parties: list(parties).length,
      realms: realms.size,
    }
  );
}

function world({ slice, clock, realms, text }) {
  const localize = (key, data) => text(key, 'Day {day} · {time}', data);
  const facts = [
    {
      id: 'weather',
      icon: 'fa-cloud-sun',
      label: text('FABRICATE.Admin.Manager.GatheringSnapshot.Weather', 'Weather'),
      value: conditionValue('weather', slice, text),
    },
    {
      id: 'timeOfDay',
      icon: 'fa-clock',
      label: text('FABRICATE.Admin.Manager.GatheringSnapshot.TimeOfDay', 'Time of day'),
      value: conditionValue('timeOfDay', slice, text),
    },
    {
      id: 'worldTime',
      icon: 'fa-hourglass-half',
      label: text('FABRICATE.Admin.Manager.GatheringSnapshot.WorldTime', 'World time'),
      value: worldClockLabel(clock, { localize }) || '—',
    },
  ];
  if (realms?.enabled !== true) return facts;
  return [
    ...facts,
    {
      id: 'partyRealm',
      icon: 'fa-route',
      label: text('FABRICATE.Admin.Manager.GatheringSnapshot.PartyRealm', 'Party realm'),
      value: partyRealm(realms.parties, text),
    },
  ];
}

/** The pools that never regenerate and have run out, over every stored pool of a nodes task. */
function exhaustedPools(tasks, environments) {
  let exhausted = 0;
  for (const environment of list(environments)) {
    for (const task of tasks) {
      if (!environment?.nodeRuntime?.[task.id]) continue;
      const pool = recordNodePool('task', { id: task.id, record: task }, environment);
      if (pool.hasNodes && pool.nonRegenerating && pool.current <= 0) exhausted += 1;
    }
  }
  return exhausted;
}

function nodeRows({ slice, environments, text }) {
  if (slice?.economy?.nodes?.enabled !== true) {
    return [
      {
        id: 'nodes',
        icon: OFF_ICON,
        text: text(
          'FABRICATE.Admin.Manager.GatheringSnapshot.NodesOff',
          'Resource nodes are off. Places never run dry.'
        ),
      },
    ];
  }
  const tasks = list(slice?.tasks).filter((task) => Number(task?.nodes?.max) > 0);
  const exhausted = exhaustedPools(tasks, environments);
  return [
    {
      id: 'nodes',
      icon: ON_ICON,
      text: counted(
        text,
        tasks.length,
        [
          'FABRICATE.Admin.Manager.GatheringSnapshot.NodesOne',
          'Resource nodes are on — 1 task has a node pool.',
        ],
        [
          'FABRICATE.Admin.Manager.GatheringSnapshot.NodesOther',
          'Resource nodes are on — {count} tasks have node pools.',
        ]
      ),
    },
    {
      id: 'exhausted',
      icon: exhausted ? 'fas fa-circle-xmark' : ON_ICON,
      text: exhausted
        ? counted(
            text,
            exhausted,
            [
              'FABRICATE.Admin.Manager.GatheringSnapshot.ExhaustedOne',
              '1 pool that never regenerates is exhausted.',
            ],
            [
              'FABRICATE.Admin.Manager.GatheringSnapshot.ExhaustedOther',
              '{count} pools that never regenerate are exhausted.',
            ]
          )
        : text('FABRICATE.Admin.Manager.GatheringSnapshot.NoneExhausted', 'No exhausted pools.'),
    },
  ];
}

function attention(input) {
  const { slice, staminaPools, text } = input;
  const rows = [];
  if (slice?.economy?.stamina?.enabled === true) {
    const pooled = list(staminaPools).filter((pool) => Number.isFinite(pool?.max)).length;
    rows.push({
      id: 'stamina',
      icon: ON_ICON,
      text: counted(
        text,
        pooled,
        [
          'FABRICATE.Admin.Manager.GatheringSnapshot.StaminaOne',
          'Stamina is on — 1 character has a pool.',
        ],
        [
          'FABRICATE.Admin.Manager.GatheringSnapshot.StaminaOther',
          'Stamina is on — {count} characters have pools.',
        ]
      ),
    });
  } else {
    rows.push({
      id: 'stamina',
      icon: OFF_ICON,
      text: text(
        'FABRICATE.Admin.Manager.GatheringSnapshot.StaminaOff',
        'Stamina is off. Tasks cost nothing to attempt.'
      ),
    });
  }
  rows.push(...nodeRows(input));
  // A Progressive system with its events off rolls none, so what players see of them says nothing.
  if (input.resolution?.mode !== 'progressive' || slice?.rules?.progressiveEvents !== false) {
    const [key, fallback] = VISIBILITY[slice?.rules?.eventVisibility] ?? VISIBILITY.encounterChance;
    rows.push({ id: 'visibility', icon: 'fas fa-eye', text: text(key, fallback) });
  }
  const switchedOff = list(slice?.tasks).filter((task) => switchOffMarkerOf(task)).length;
  if (switchedOff) {
    rows.push({
      id: 'switchedOff',
      icon: 'fas fa-power-off',
      text: counted(
        text,
        switchedOff,
        [
          'FABRICATE.Admin.Manager.GatheringSnapshot.SwitchedOffOne',
          '1 task was switched off when the mode changed.',
        ],
        [
          'FABRICATE.Admin.Manager.GatheringSnapshot.SwitchedOffOther',
          '{count} tasks were switched off when the mode changed.',
        ]
      ),
    });
  }
  return rows;
}

/**
 * @param {object} input `validation` (the system report), `resolution` (`{ mode, source }`),
 *   `slice`, `environments`, `environmentTaskCounts`, `staminaPools`, `clock` (calendar
 *   components or null), `realms` (`{ enabled, parties }`) and `text`.
 * @returns {{ headline: object, counts: object[], world: object[], attention: object[] }}
 */
export function gatheringSystemSnapshot(input) {
  return {
    headline: gatheringSnapshotHeadline(input),
    counts: counts(input),
    world: world(input),
    attention: attention(input),
  };
}

/** The headline alone, over the same input, for the Readiness tab's narrow-window copy. */
export function gatheringSnapshotHeadline(input) {
  return headline(input, list(input.validation?.issues).filter(isGatheringIssue));
}
