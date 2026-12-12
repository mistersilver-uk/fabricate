import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  assertHotfixMinimumNotRaised,
  evaluateRegistryLeadTarget,
  evaluateTesterConfigDrift,
  HOTFIX_MINIMUM_CODES,
} from '../scripts/lib/promoteGuards.js';

// ── assertHotfixMinimumNotRaised (Gap 1, §Hotfix isolation) ────────────────────────────────────

test('a release-line promotion is unconstrained — it MAY raise the minimum', () => {
  const verdict = assertHotfixMinimumNotRaised({
    isHotfix: false,
    version: '1.6.0',
    promotedMinimum: '13',
    previousVersion: '1.5.0',
    previousMinimum: '12',
  });
  assert.equal(verdict.ok, true);
});

test('a hotfix that keeps the minimum unchanged passes', () => {
  const verdict = assertHotfixMinimumNotRaised({
    isHotfix: true,
    version: '1.5.1',
    promotedMinimum: '12',
    previousVersion: '1.5.0',
    previousMinimum: '12',
  });
  assert.equal(verdict.ok, true);
});

test('a hotfix that lowers the minimum passes (it strands no one)', () => {
  const verdict = assertHotfixMinimumNotRaised({
    isHotfix: true,
    version: '1.5.1',
    promotedMinimum: '11',
    previousVersion: '1.5.0',
    previousMinimum: '12',
  });
  assert.equal(verdict.ok, true);
});

test('a hotfix that raises the minimum by a whole generation is refused, naming both minimums', () => {
  const verdict = assertHotfixMinimumNotRaised({
    isHotfix: true,
    version: '1.5.1',
    promotedMinimum: '13',
    previousVersion: '1.5.0',
    previousMinimum: '12',
  });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.code, HOTFIX_MINIMUM_CODES.RAISED);
  assert.ok(verdict.error.includes('12') && verdict.error.includes('13'));
});

test('a hotfix that raises the minimum to a higher dotted core version is refused', () => {
  const verdict = assertHotfixMinimumNotRaised({
    isHotfix: true,
    version: '1.5.1',
    promotedMinimum: '12.331',
    previousVersion: '1.5.0',
    previousMinimum: '12',
  });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.code, HOTFIX_MINIMUM_CODES.RAISED);
});

test('the comparison is Foundry-numeric, not textual — "12" is newer than "5"', () => {
  // A textual comparison would order "12" below "5"; Foundry's comparator (and this guard) does not.
  const verdict = assertHotfixMinimumNotRaised({
    isHotfix: true,
    version: '1.5.1',
    promotedMinimum: '12',
    previousVersion: '1.5.0',
    previousMinimum: '5',
  });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.code, HOTFIX_MINIMUM_CODES.RAISED);
});

test('a hotfix whose artefact declares no minimum fails closed (unverifiable)', () => {
  const verdict = assertHotfixMinimumNotRaised({
    isHotfix: true,
    version: '1.5.1',
    promotedMinimum: '',
    previousVersion: '1.5.0',
    previousMinimum: '12',
  });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.code, HOTFIX_MINIMUM_CODES.UNDECLARED);
});

test('a hotfix whose current public release declares no readable minimum fails closed', () => {
  const verdict = assertHotfixMinimumNotRaised({
    isHotfix: true,
    version: '1.5.1',
    promotedMinimum: '12',
    previousVersion: '1.5.0',
    previousMinimum: undefined,
  });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.code, HOTFIX_MINIMUM_CODES.PREVIOUS_UNREADABLE);
});

// ── evaluateRegistryLeadTarget (Gap 2, §Registry lead prohibition) ─────────────────────────────

test('a beta head Foundry considers older than the promoted version is refused (backwards)', () => {
  const verdict = evaluateRegistryLeadTarget({
    channel: 'beta',
    sourceChannel: 'early-access',
    label: 'channel-beta',
    head: '1.4.0-beta.3',
    version: '1.5.0',
  });
  assert.equal(verdict.decision, 'refuse');
  assert.equal(verdict.kind, 'backwards');
});

test('the beta backwards refusal names the stale head and the promoted version', () => {
  const verdict = evaluateRegistryLeadTarget({
    channel: 'beta',
    sourceChannel: 'early-access',
    label: 'channel-beta',
    head: '1.4.0-beta.68',
    version: '1.6.0',
  });

  assert.equal(verdict.decision, 'refuse');
  assert.equal(verdict.kind, 'backwards');
  assert.ok(verdict.reason.includes('1.4.0-beta.68') && verdict.reason.includes('1.6.0'));
});

test('an early-access head Foundry considers older than the promoted version is refused (backwards)', () => {
  const verdict = evaluateRegistryLeadTarget({
    channel: 'early-access',
    sourceChannel: '1.4.x',
    label: 'channel-early-access',
    head: '1.4.0',
    version: '1.5.0',
  });
  assert.equal(verdict.decision, 'refuse');
  assert.equal(verdict.kind, 'backwards');
});

test('a head Foundry considers newer than the promoted version is safe (the normal beta lead)', () => {
  const verdict = evaluateRegistryLeadTarget({
    channel: 'beta',
    sourceChannel: 'early-access',
    label: 'channel-beta',
    head: '1.5.0-beta.1', // Foundry sorts a prerelease ABOVE its own GA — the fail-safe.
    version: '1.5.0',
  });
  assert.equal(verdict.decision, 'safe');
});

test('a head equal to the promoted version is safe (equal is not backwards)', () => {
  const verdict = evaluateRegistryLeadTarget({
    channel: 'early-access',
    sourceChannel: 'early-access',
    label: 'channel-early-access',
    head: '1.5.0',
    version: '1.5.0',
  });
  assert.equal(verdict.decision, 'safe');
});

test('an ABSENT head on a cohort-retaining NON-SOURCE target is refused (the 404 half)', () => {
  // Release-line promotion (source early-access): beta is a cohort-retaining non-source channel.
  const verdict = evaluateRegistryLeadTarget({
    channel: 'beta',
    sourceChannel: 'early-access',
    label: 'tester-closed-beta-2026',
    head: null,
    version: '1.5.0',
  });
  assert.equal(verdict.decision, 'refuse');
  assert.equal(verdict.kind, 'absent');
});

test('an ABSENT head on the SOURCE channel is exempt — step 2 already covers it', () => {
  const verdict = evaluateRegistryLeadTarget({
    channel: 'early-access',
    sourceChannel: 'early-access',
    label: 'channel-early-access',
    head: null,
    version: '1.5.0',
  });
  assert.equal(verdict.decision, 'safe');
});

test('on a hotfix promotion BOTH beta and early-access absent heads are refused (neither is source)', () => {
  for (const channel of ['beta', 'early-access']) {
    const verdict = evaluateRegistryLeadTarget({
      channel,
      sourceChannel: '1.4.x',
      label: `channel-${channel}`,
      head: null,
      version: '1.4.1',
    });
    assert.equal(verdict.decision, 'refuse', `${channel} absent head must refuse on a hotfix`);
    assert.equal(verdict.kind, 'absent');
  }
});

test('an undefined head is treated as absent, not compared', () => {
  const verdict = evaluateRegistryLeadTarget({
    channel: 'beta',
    sourceChannel: 'early-access',
    label: 'channel-beta',
    head: undefined,
    version: '1.5.0',
  });
  assert.equal(verdict.decision, 'refuse');
  assert.equal(verdict.kind, 'absent');
});

// ── evaluateTesterConfigDrift (§Tester group identity) ─────────────────────────────────────

/** A config declaring one channel's tester identity, plus the fields drift must ignore. */
function configWith({ testerGroups, testerSecretEnv, bucket = 'bucket-a', baseUrl = 'https://a' }) {
  return {
    moduleId: 'fabricate',
    bucket,
    baseUrl,
    channels: { 'early-access': { testerGroups, testerSecretEnv }, public: { testerGroups: [] } },
  };
}

const ROTATED = {
  testerGroups: ['guild-artisan-2026'],
  testerSecretEnv: 'S3_GUILD_ARTISAN_PATH_SECRET',
};
const PRE_ROTATION = {
  testerGroups: ['patrons-2026'],
  testerSecretEnv: 'S3_EARLY_ACCESS_PATH_SECRET',
};

test('identical tester identities on both refs are not drift', () => {
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: configWith(ROTATED),
    publisherConfig: configWith(ROTATED),
  });
  assert.equal(drift.drifted, false);
  assert.equal(drift.remedy, '');
});

test('a differing tester GROUP is drift, and the summary names both sides and the publisher ref', () => {
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: configWith(ROTATED),
    publisherConfig: configWith({ ...ROTATED, testerGroups: ['patrons-2026'] }),
    publisherRef: 'origin/release',
  });
  assert.equal(drift.drifted, true);
  for (const named of ['guild-artisan-2026', 'patrons-2026', 'origin/release']) {
    assert.ok(drift.summary.includes(named), `the summary must name ${named}`);
  }
});

test('a differing tester SECRET NAME is drift on its own — same group, different segment source', () => {
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: configWith(ROTATED),
    publisherConfig: configWith({ ...ROTATED, testerSecretEnv: 'S3_EARLY_ACCESS_PATH_SECRET' }),
  });
  assert.equal(drift.drifted, true);
  for (const named of ['S3_GUILD_ARTISAN_PATH_SECRET', 'S3_EARLY_ACCESS_PATH_SECRET']) {
    assert.ok(drift.summary.includes(named), `the summary must name ${named}`);
  }
});

test('bucket, baseUrl and moduleId differences are NOT tester-identity drift', () => {
  // The two refs legitimately differ in plenty of ways; only the cohort's identity is the subject.
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: configWith(ROTATED),
    publisherConfig: {
      ...configWith({ ...ROTATED, bucket: 'bucket-b', baseUrl: 'https://b' }),
      moduleId: 'fabricate-legacy',
    },
  });
  assert.equal(drift.drifted, false);
});

test('group order carries no meaning — the names are compared as a SET', () => {
  const groups = ['guild-artisan-2026', 'guild-patron-2026'];
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: configWith({ ...ROTATED, testerGroups: groups }),
    publisherConfig: configWith({ ...ROTATED, testerGroups: [...groups].reverse() }),
  });
  assert.equal(drift.drifted, false);
});

test('a repeated group name is not a second group — the set sizes, not the lengths, decide', () => {
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: configWith({ ...ROTATED, testerGroups: ['patrons-2026', 'patrons-2026'] }),
    publisherConfig: configWith({ ...ROTATED, testerGroups: ['patrons-2026', 'guild-artisan-2026'] }),
  });
  assert.equal(drift.drifted, true);
});

test('an absent channel on the publisher ref drifts against a declared one', () => {
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: configWith(ROTATED),
    publisherConfig: { moduleId: 'fabricate' },
  });
  assert.equal(drift.drifted, true);
});

test('the remedy is non-empty and names the channel and the ref that publishes it', () => {
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: configWith(ROTATED),
    publisherConfig: configWith(PRE_ROTATION),
    publisherRef: 'origin/release',
  });
  assert.equal(drift.drifted, true);
  assert.ok(drift.remedy.length > 0, 'drift must carry a remedy');
  assert.ok(drift.remedy.includes('early-access'), 'the remedy must name the channel');
  assert.ok(drift.remedy.includes('origin/release'), 'the remedy must name the publisher ref');
});

test('the publisher ref is named by the caller, not assumed', () => {
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: configWith(ROTATED),
    publisherConfig: configWith(PRE_ROTATION),
    publisherRef: 'origin/1.9.x',
  });
  assert.match(drift.summary, /origin\/1\.9\.x/);
  assert.match(drift.remedy, /origin\/1\.9\.x/);
});

test('no path SEGMENT reaches the summary or the remedy — only names are compared', () => {
  // The segment is a secret. It is never read here, so the diagnosis is safe to print in a log
  // even when a caller has it in the environment.
  const segment = 'a-secret-segment-value';
  process.env.S3_GUILD_ARTISAN_PATH_SECRET = segment;
  try {
    const drift = evaluateTesterConfigDrift({
      channel: 'early-access',
      dispatchConfig: configWith(ROTATED),
      publisherConfig: configWith(PRE_ROTATION),
    });
    assert.ok(!drift.summary.includes(segment), 'the summary leaked the path segment');
    assert.ok(!drift.remedy.includes(segment), 'the remedy leaked the path segment');
  } finally {
    delete process.env.S3_GUILD_ARTISAN_PATH_SECRET;
  }
});

// The shipped config is the shape the guard actually reads in CI, so the fixtures above are a
// mirror of it: a renamed field would leave them green and every real promotion undiagnosed.
test('the shipped release.s3.config.json declares an early-access identity the guard can read', () => {
  const real = JSON.parse(
    readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'release.s3.config.json'),
      'utf8'
    )
  );
  const agrees = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: real,
    publisherConfig: real,
  });
  assert.equal(agrees.drifted, false, 'the shipped config drifts against itself');

  const preRotation = {
    ...real,
    channels: {
      ...real.channels,
      'early-access': { ...real.channels['early-access'], testerGroups: ['patrons-2026'] },
    },
  };
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: real,
    publisherConfig: preRotation,
  });
  assert.equal(drift.drifted, true);
  for (const named of ['guild-artisan-2026', 'patrons-2026', 'S3_GUILD_ARTISAN_PATH_SECRET']) {
    assert.ok(drift.summary.includes(named), `the summary must name ${named}`);
  }
});

// Per-group secrets. `release` keeps the legacy array until a promotion carries the new shape
// there, so the same declaration in either shape must read as agreement, not drift.

const PER_GROUP = {
  moduleId: 'fabricate',
  channels: {
    'early-access': {
      testerGroups: {
        'apprentice-crafter-2026': { testerSecretEnv: 'S3_APPRENTICE_PATH_SECRET' },
        'guild-artisan-2026': { testerSecretEnv: 'S3_GUILD_ARTISAN_PATH_SECRET' },
      },
    },
  },
};

test('the same group/secret pairs in the legacy and the per-group shape are not drift', () => {
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: {
      moduleId: 'fabricate',
      channels: {
        'early-access': {
          testerGroups: { 'guild-artisan-2026': { testerSecretEnv: 'S3_GUILD_ARTISAN_PATH_SECRET' } },
        },
      },
    },
    publisherConfig: configWith(ROTATED),
  });
  assert.equal(drift.drifted, false, drift.summary);
});

test('a group added on one ref is drift, and the summary names every pair on both sides', () => {
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: PER_GROUP,
    publisherConfig: configWith(ROTATED),
  });
  assert.equal(drift.drifted, true);
  for (const named of [
    'apprentice-crafter-2026',
    'S3_APPRENTICE_PATH_SECRET',
    'guild-artisan-2026',
    'S3_GUILD_ARTISAN_PATH_SECRET',
  ]) {
    assert.ok(drift.summary.includes(named), `the summary must name ${named}`);
  }
});

test('two groups swapping their secrets is drift, though the names and secrets are unchanged', () => {
  const swapped = structuredClone(PER_GROUP);
  const groups = swapped.channels['early-access'].testerGroups;
  groups['apprentice-crafter-2026'].testerSecretEnv = 'S3_GUILD_ARTISAN_PATH_SECRET';
  groups['guild-artisan-2026'].testerSecretEnv = 'S3_APPRENTICE_PATH_SECRET';
  const drift = evaluateTesterConfigDrift({
    channel: 'early-access',
    dispatchConfig: PER_GROUP,
    publisherConfig: swapped,
  });
  assert.equal(drift.drifted, true);
});

test('a declaration the resolver cannot read is drift, never agreement', () => {
  const unreadable = { channels: { 'early-access': { testerGroups: 'guild-artisan-2026' } } };
  for (const [dispatchConfig, publisherConfig] of [
    [PER_GROUP, unreadable],
    [unreadable, PER_GROUP],
    [unreadable, unreadable],
  ]) {
    const drift = evaluateTesterConfigDrift({ channel: 'early-access', dispatchConfig, publisherConfig });
    assert.equal(drift.drifted, true);
  }
});
