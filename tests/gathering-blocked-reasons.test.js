import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  BLOCK_LABEL_KEYS,
  blockedReasonSentences,
  localizeBlockedReasons,
  describeBlockedReasons,
  misconfigurationDetail,
  misconfigurationRules,
  logMisconfiguration,
  calloutFor
} from '../src/ui/svelte/apps/gathering/gatheringBlockedReasons.js';

// An echo `localize` so assertions read against the resolved keys/formatting.
const localize = (key, data) => (data ? `${key}:${JSON.stringify(data)}` : key);

describe('gatheringBlockedReasons', () => {
  it('maps known codes to their player-facing label keys, deduplicated', () => {
    const labels = localizeBlockedReasons(
      [
        { code: 'STAMINA_BLOCKED' },
        { code: 'NO_CURRENT_REALM' },
        { code: 'STAMINA_BLOCKED' } // duplicate code collapses
      ],
      localize
    );
    assert.deepEqual(labels, [
      BLOCK_LABEL_KEYS.STAMINA_BLOCKED,
      BLOCK_LABEL_KEYS.NO_CURRENT_REALM
    ]);
  });

  it('covers the location codes that caused the silent no-op', () => {
    assert.equal(BLOCK_LABEL_KEYS.LOCATION_BLOCKED, 'FABRICATE.App.Gathering.Detail.Callout.Location');
    assert.equal(BLOCK_LABEL_KEYS.NO_CURRENT_REALM, 'FABRICATE.App.Gathering.Detail.Callout.NoRealm');
  });

  it('maps the permanently-exhausted (nonRegenerating) node code to its own label', () => {
    assert.equal(BLOCK_LABEL_KEYS.NODE_EXHAUSTED, 'FABRICATE.App.Gathering.Detail.Callout.NodeExhausted');
    // It is distinct from the regenerating "depleted" code.
    assert.notEqual(BLOCK_LABEL_KEYS.NODE_EXHAUSTED, BLOCK_LABEL_KEYS.NODE_DEPLETED);
    assert.deepEqual(
      localizeBlockedReasons([{ code: 'NODE_EXHAUSTED' }], localize),
      ['FABRICATE.App.Gathering.Detail.Callout.NodeExhausted']
    );
  });

  it('falls back to the reason message, then a generic label, for unknown codes', () => {
    assert.deepEqual(
      localizeBlockedReasons([{ code: 'WEIRD_CODE', message: 'Custom reason' }], localize),
      ['Custom reason']
    );
    assert.deepEqual(
      localizeBlockedReasons([{ code: 'WEIRD_CODE' }], localize),
      ['FABRICATE.App.Gathering.Detail.Blocked']
    );
  });

  it('describeBlockedReasons builds a "Can\'t attempt — …" sentence', () => {
    const sentence = describeBlockedReasons([{ code: 'NO_CURRENT_REALM' }], localize);
    assert.match(sentence, /^FABRICATE\.App\.Gathering\.Detail\.CannotAttempt:/);
    assert.match(sentence, /Callout\.NoRealm/);
  });

  it('describeBlockedReasons returns the generic label for an empty/garbage list', () => {
    assert.equal(describeBlockedReasons([], localize), 'FABRICATE.App.Gathering.Detail.Blocked');
    assert.equal(describeBlockedReasons(null, localize), 'FABRICATE.App.Gathering.Detail.Blocked');
  });

  it('calloutFor pairs a known code with its icon, tone and own short chip label', () => {
    assert.deepEqual(calloutFor('STAMINA_BLOCKED', localize), {
      code: 'STAMINA_BLOCKED',
      icon: 'fa-bolt',
      tone: 'warning',
      label: 'FABRICATE.App.Gathering.Detail.Chip.LowStamina'
    });
    assert.deepEqual(calloutFor('GATHERING_NOT_UPGRADED', localize), {
      code: 'GATHERING_NOT_UPGRADED',
      icon: 'fa-hourglass-half',
      tone: 'neutral',
      label: 'FABRICATE.App.Gathering.Detail.Chip.Pending'
    });
  });

  it("a Progressive check the gate refuses reads as setup, as an award step with no DC does", () => {
    const refused = calloutFor('PROGRESSIVE_CHECK_REFUSED', localize);
    assert.deepEqual(refused, { ...calloutFor('STEP_NO_DIFFICULTY', localize), code: 'PROGRESSIVE_CHECK_REFUSED' });
    assert.deepEqual(localizeBlockedReasons([{ code: 'PROGRESSIVE_CHECK_REFUSED', message: 'raw' }], localize), [
      'FABRICATE.App.Gathering.Detail.Callout.ProgressiveCheckRefused'
    ]);
  });

  it('calloutFor preserves the neutral tone for paused / duplicate-run chips', () => {
    assert.equal(calloutFor('GAME_PAUSED', localize).tone, 'neutral');
    assert.equal(calloutFor('DUPLICATE_ACTIVE_RUN', localize).tone, 'neutral');
  });

  it("a blind place's generic answer is labelled nothing to gather", () => {
    assert.deepEqual(localizeBlockedReasons([{ code: 'BLIND_NO_CANDIDATE', message: 'raw' }], localize), [
      'FABRICATE.App.Gathering.Detail.Callout.NothingToGather'
    ]);
  });

  it('states each distinct reason once, its own message before its localized key', () => {
    const reasons = [
      { code: 'GAME_PAUSED', messageKey: 'FABRICATE.Gathering.Blocked.GamePaused', message: 'Paused now.' },
      { code: 'GAME_PAUSED', message: 'Again.' },
      { code: 'BLIND_NO_CANDIDATE', messageKey: 'FABRICATE.Gathering.Blocked.BlindNoCandidate' },
      { code: 'SILENT' },
    ];
    assert.equal(
      blockedReasonSentences(reasons, localize),
      'Paused now. FABRICATE.Gathering.Blocked.BlindNoCandidate'
    );
    assert.equal(blockedReasonSentences(null, localize), '');
  });

  it('calloutFor gives any other code a generic chip', () => {
    assert.deepEqual(calloutFor('RUN_CREATION_FAILED', localize), {
      code: 'RUN_CREATION_FAILED',
      icon: 'fa-triangle-exclamation',
      tone: 'warning',
      label: 'FABRICATE.App.Gathering.Detail.Chip.Unavailable'
    });
  });

  it('every chip label a blocked reason can draw is at most two words', () => {
    const lang = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
    const words = (key) => key.split('.').reduce((node, part) => node?.[part], lang);
    for (const code of [
      ...Object.keys(BLOCK_LABEL_KEYS),
      'TASK_DISABLED',
      'TASK_MISCONFIGURED',
      'MISSING_REFERENCE',
      'RUN_CREATION_FAILED',
    ]) {
      const label = words(calloutFor(code, localize).label);
      assert.ok(label && label.split(' ').length <= 2, `${code}: ${label}`);
    }
  });

  describe('misconfiguration details', () => {
    const MESSAGE = 'The task needs GM configuration.';
    const misconfigured = (data) => ({ code: 'TASK_MISCONFIGURED', message: MESSAGE, data });
    const DETAIL = 'FABRICATE.App.Gathering.Detail.CannotAttemptDetail';
    const MORE = 'FABRICATE.App.Gathering.Detail.CannotAttemptMore';
    const CANNOT = 'FABRICATE.App.Gathering.Detail.CannotAttempt';
    const detailed = (reasons) => describeBlockedReasons(reasons, localize, { includeDetail: true });
    const sentence = (details) => `${DETAIL}:${JSON.stringify({ reason: MESSAGE, details })}`;

    it('lists the start-path errors', () => {
      const reasons = [misconfigured({ taskId: 't1', errors: ['No roll formula.', 'Duplicate group.'] })];
      assert.deepEqual(misconfigurationDetail(reasons, localize), ['No roll formula.', 'Duplicate group.']);
      assert.equal(detailed(reasons), sentence('No roll formula.; Duplicate group.'));
    });

    it('localizes a diagnostic message key and falls back to its code', () => {
      const reasons = [
        misconfigured({
          code: 'RESULT_PLAN_DIAGNOSTIC',
          diagnostics: [
            { code: 'RESULT_SOURCE_UNRESOLVED', messageKey: 'FABRICATE.Gathering.Diagnostics.ResultSourceUnresolved' },
            { code: 'ROUTED_TIER_UNROUTED' }
          ]
        })
      ];
      assert.deepEqual(misconfigurationDetail(reasons, localize), [
        'FABRICATE.Gathering.Diagnostics.ResultSourceUnresolved',
        'ROUTED_TIER_UNROUTED'
      ]);
    });

    const DIAGNOSTIC = 'FABRICATE.App.Gathering.Detail.Diagnostic';
    const MAPPED_CODES = [
      'MISSING_CHARACTER_MODIFIER',
      'INVALID_CHARACTER_MODIFIER_BOUNDS',
      'CHARACTER_MODIFIER_NON_FINITE',
      'MISSING_ROUTED_CHECK',
      'MISSING_GATHERING_CHECK',
      'INVALID_PROGRESSIVE_DIFFICULTY',
      'MALFORMED_CHECK_RESULT',
      'CHECK_MODE_MISMATCH'
    ];

    for (const code of MAPPED_CODES) {
      it(`words the ${code} diagnostic in plain language, never as the bare code`, () => {
        const reasons = [misconfigured({ code: 'RESULT_PLAN_DIAGNOSTIC', diagnostics: [{ code, messageKey: null }] })];
        assert.deepEqual(misconfigurationDetail(reasons, localize), [`${DIAGNOSTIC}.${code}`]);
        const en = JSON.parse(readFileSync(resolve(import.meta.dirname, '../lang/en.json'), 'utf8'));
        const sentenceText = en.FABRICATE.App.Gathering.Detail.Diagnostic[code];
        assert.equal(typeof sentenceText, 'string', 'the label is shipped');
        assert.ok(sentenceText.length <= 90, 'the label fits the toast without truncation');
        assert.deepEqual(
          misconfigurationDetail(reasons, (key) => key.split('.').reduce((node, part) => node?.[part], en)),
          [sentenceText]
        );
      });
    }

    it('words a lone data.code the same way, when no diagnostic yielded', () => {
      assert.deepEqual(misconfigurationDetail([misconfigured({ code: 'MISSING_ROUTED_CHECK' })], localize), [
        `${DIAGNOSTIC}.MISSING_ROUTED_CHECK`
      ]);
    });

    it('lets a diagnostic message key win over its code label', () => {
      const reasons = [
        misconfigured({
          diagnostics: [{ code: 'MISSING_CHARACTER_MODIFIER', messageKey: 'FABRICATE.Gathering.Diagnostics.Own' }]
        })
      ];
      assert.deepEqual(misconfigurationDetail(reasons, localize), ['FABRICATE.Gathering.Diagnostics.Own']);
    });

    it('falls back to the bare code for a code with no label, and never for inherited names', () => {
      const reasons = [misconfigured({ diagnostics: [{ code: 'NOT_A_KNOWN_CODE' }, { code: 'constructor' }] })];
      assert.deepEqual(misconfigurationDetail(reasons, localize), ['NOT_A_KNOWN_CODE', 'constructor']);
    });

    it('prefers the errors over the diagnostics when both are present', () => {
      const reasons = [misconfigured({ errors: ['Real rule.'], diagnostics: [{ code: 'OTHER' }] })];
      assert.deepEqual(misconfigurationDetail(reasons, localize), ['Real rule.']);
    });

    it('names nothing for diagnostics that carry only the generic code', () => {
      const reasons = [
        misconfigured({ code: 'TASK_MISCONFIGURED', diagnostics: [{ code: 'TASK_MISCONFIGURED' }] })
      ];
      assert.deepEqual(misconfigurationDetail(reasons, localize), []);
      assert.equal(detailed(reasons), `${CANNOT}:${JSON.stringify({ reason: MESSAGE })}`);
    });

    it('uses data.code only when no entry yielded and it is not the generic code', () => {
      assert.deepEqual(
        misconfigurationDetail([misconfigured({ code: 'RESULT_PLAN_DIAGNOSTIC' })], localize),
        ['RESULT_PLAN_DIAGNOSTIC']
      );
      assert.deepEqual(
        misconfigurationDetail(
          [misconfigured({ code: 'RESULT_PLAN_DIAGNOSTIC', diagnostics: [{ code: 'ROUTED_TIER_UNROUTED' }] })],
          localize
        ),
        ['ROUTED_TIER_UNROUTED']
      );
      assert.deepEqual(misconfigurationDetail([misconfigured({ code: 'TASK_MISCONFIGURED' })], localize), []);
    });

    it('keeps an unrecognised rule whole for the inspector, where a notification caps each', () => {
      const long = `${'x'.repeat(120)}.`;
      const reasons = [misconfigured({ errors: ['Group <Herbs>.', long, 'Group Herbs.'] })];
      assert.deepEqual(misconfigurationRules(reasons, localize), ['Group Herbs.', long]);
      assert.equal(misconfigurationDetail(reasons, localize)[1].length, 90);
      assert.deepEqual(misconfigurationRules([{ code: 'TOOL_BLOCKED', data: { errors: ['x'] } }], localize), []);
    });

    it('dedupes a repeated string and a code shared across reasons', () => {
      assert.deepEqual(
        misconfigurationDetail([misconfigured({ errors: ['Same.', 'Same.', 'Other.'] })], localize),
        ['Same.', 'Other.']
      );
      assert.deepEqual(
        misconfigurationDetail(
          [
            misconfigured({ diagnostics: [{ code: 'SHARED' }] }),
            misconfigured({ code: 'SHARED' }),
            misconfigured({ errors: ['SHARED'] })
          ],
          localize
        ),
        ['SHARED']
      );
    });

    it('shows two entries without a remainder, then counts the rest', () => {
      const names = (n) => Array.from({ length: n }, (_, i) => `Rule ${i + 1}.`);
      assert.equal(detailed([misconfigured({ errors: names(2) })]), sentence('Rule 1.; Rule 2.'));
      for (const [total, more] of [[3, 1], [5, 3]]) {
        const details = `${MORE}:${JSON.stringify({ details: 'Rule 1.; Rule 2.', count: more })}`;
        assert.equal(detailed([misconfigured({ errors: names(total) })]), sentence(details));
      }
    });

    it('truncates each entry at 90 characters with an ellipsis', () => {
      const exact = 'x'.repeat(90);
      const long = 'y'.repeat(91);
      assert.deepEqual(misconfigurationDetail([misconfigured({ errors: [exact, long] })], localize), [
        exact,
        `${'y'.repeat(89)}…`
      ]);
    });

    it('strips angle brackets from a GM-authored name', () => {
      assert.deepEqual(
        misconfigurationDetail([misconfigured({ errors: ['Group "<img src=x>" repeats.', '<>'] })], localize),
        ['Group "img src=x" repeats.']
      );
    });

    it('ignores non-array, non-object and empty entries', () => {
      const reasons = [
        misconfigured({ errors: 'nope', diagnostics: 'nope' }),
        misconfigured({ errors: ['', 7, null, 'Kept.'] }),
        misconfigured({ diagnostics: [null, 'text', 4, { code: '' }, { messageKey: '' }] }),
        misconfigured('text'),
        misconfigured(null),
        { code: 'TASK_MISCONFIGURED' },
        null
      ];
      assert.deepEqual(misconfigurationDetail(reasons, localize), ['Kept.']);
      assert.deepEqual(misconfigurationDetail(null, localize), []);
    });

    it('never shows the detail of a reason whose code is not TASK_MISCONFIGURED', () => {
      const reasons = [{ code: 'TOOL_BLOCKED', data: { errors: ['Hidden.'], diagnostics: [{ code: 'X' }] } }];
      assert.deepEqual(misconfigurationDetail(reasons, localize), []);
      assert.equal(
        detailed(reasons),
        `${CANNOT}:${JSON.stringify({ reason: 'FABRICATE.App.Gathering.Detail.Callout.MissingTools' })}`
      );
    });

    it('leaves a TASK_MISCONFIGURED reason on the generic sentence by default', () => {
      const reasons = [misconfigured({ errors: ['Rule.'] })];
      assert.equal(
        describeBlockedReasons(reasons, localize),
        `${CANNOT}:${JSON.stringify({ reason: MESSAGE })}`
      );
    });

    it('states only the generic sentence when data is null or absent', () => {
      const generic = `${CANNOT}:${JSON.stringify({ reason: MESSAGE })}`;
      assert.equal(detailed([misconfigured(null)]), generic);
      assert.equal(detailed([{ code: 'TASK_MISCONFIGURED', message: MESSAGE }]), generic);
    });
  });

  describe('logMisconfiguration', () => {
    it('writes the full uncapped, unlocalized list with the task id', () => {
      const calls = [];
      const original = console.warn;
      console.warn = (...args) => {
        calls.push(args);
      };
      try {
        const errors = ['A <b>.', 'B.', 'C.', 'C.', 'D.'];
        logMisconfiguration([
          { code: 'TASK_MISCONFIGURED', data: { taskId: 't1', errors } },
          { code: 'TOOL_BLOCKED', data: { errors: ['skipped'] } }
        ]);
        assert.equal(calls.length, 1);
        assert.deepEqual(calls[0].slice(1), [{ taskId: 't1', errors: ['A <b>.', 'B.', 'C.', 'D.'] }]);
      } finally {
        console.warn = original;
      }
    });

    it('writes a mapped diagnostic as its bare code, not its label key', () => {
      const calls = [];
      const original = console.warn;
      console.warn = (...args) => {
        calls.push(args);
      };
      try {
        logMisconfiguration([
          {
            code: 'TASK_MISCONFIGURED',
            data: { taskId: 't2', diagnostics: [{ code: 'MISSING_CHARACTER_MODIFIER', messageKey: null }] }
          }
        ]);
        assert.equal(calls.length, 1);
        assert.deepEqual(calls[0].slice(1), [{ taskId: 't2', errors: ['MISSING_CHARACTER_MODIFIER'] }]);
      } finally {
        console.warn = original;
      }
    });
  });
});
