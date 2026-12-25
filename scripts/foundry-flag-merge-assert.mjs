#!/usr/bin/env node
/**
 * The flag-merge facts the queued writers rely on, from real Foundry: one partial `setFlag` keeps
 * a sibling pool, deletes a nested key (a colon-keyed one too) through the deletion mark, replaces
 * an array whole, fires `updateActor` once and expands a dotted key; the same on an unlinked
 * token's actor; and a world setting reads back straight after its awaited `set`. The Pool Write Key
 * facts follow, from `./lib/foundryPoolKeyProbes.js`. A companion of the version check, so it runs
 * on both arms: `node scripts/foundry-test.mjs --check=version --arm=v13|v14`.
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

import {
  poolKeyAssertions,
  poolKeyObservations,
  runPoolKeyProbes,
} from './lib/foundryPoolKeyProbes.js';
import { bootToReadyWorld } from './lib/foundryReadyWorld.js';
import { deriveRunIdentity, reconcileFoundryEndpoint } from './lib/foundryRunIdentity.js';
import { openSessionContext } from './lib/foundrySessions.js';
import { resolveSmokeArmFromEnv } from './lib/foundrySmokeArms.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RESULTS_DIR = join(ROOT, 'test-results');
const ARM = resolveSmokeArmFromEnv();
const FOUNDRY_URL = reconcileFoundryEndpoint({
  url: process.env.FOUNDRY_URL,
  hostPort: process.env.FOUNDRY_HOST_PORT,
  fallbackPort: deriveRunIdentity(ROOT).port,
}).url;

const log = (message) => process.stdout.write(message);

/**
 * Runs in the page: on a throwaway world actor, one partial write after a seed. The deletion mark
 * is the one `src/config/flags.js` builds: V14's operator where it exists, else V13's `-=key`.
 */
async function probeWorldActor() {
  const { Actor, Hooks, foundry, game } = globalThis;
  const Operator = foundry.data.operators?.ForcedDeletion;
  const mark = (node, key) => {
    if (typeof Operator === 'function') node[key] = new Operator();
    else node[`-=${key}`] = null;
    return node;
  };
  const type = Actor.TYPES.find((entry) => entry !== 'base') ?? Actor.TYPES[0];
  const actor = await Actor.create({ name: 'Fabricate flag-merge probe', type });
  let updates = 0;
  const hookId = Hooks.on('updateActor', (document) => {
    if (document.id === actor.id && !document.isToken) updates += 1;
  });
  try {
    const sibling = { current: 3, max: 3 };
    const keptReveal = { type: 'blind.reveal', taskId: 'other' };
    await actor.setFlag('fabricate', 'gatheringState', {
      stamina: { 'sys-a': { current: 5, max: 10, maxOverride: 8 }, 'sys-b': sibling },
      reveals: {
        'actor:Actor_probe:env:task': { type: 'blind.reveal', taskId: 'task' },
        'actor:Actor_probe:env:other': keptReveal,
      },
      history: [{ id: 'h1' }, { id: 'h2' }],
    });
    updates = 0;
    await actor.setFlag('fabricate', 'gatheringState', {
      stamina: { 'sys-a': mark({ current: 4 }, 'maxOverride'), 'dot.ted': { current: 1 } },
      reveals: mark({}, 'actor:Actor_probe:env:task'),
      history: [{ id: 'h3' }],
    });
    // The write is awaited; the pause only gives a stray second hook time to show.
    await new Promise((resolve) => setTimeout(resolve, 100));
    return {
      version: game.version,
      deletionForm: typeof Operator === 'function' ? 'ForcedDeletion' : '-=key',
      updates,
      sibling,
      keptReveal,
      state: foundry.utils.deepClone(actor.getFlag('fabricate', 'gatheringState')),
    };
  } finally {
    Hooks.off('updateActor', hookId);
    await actor.delete();
  }
}

/**
 * Runs in the page: a partial write to an unlinked token's synthetic actor, whose flags merge a
 * token delta over the base actor. One deletion names a field the delta holds, one a field only
 * the base actor holds; the second is observed, not asserted.
 */
async function probeUnlinkedToken() {
  const { Actor, Hooks, Scene, foundry } = globalThis;
  const Operator = foundry.data.operators?.ForcedDeletion;
  const mark = (node, key) => {
    if (typeof Operator === 'function') node[key] = new Operator();
    else node[`-=${key}`] = null;
    return node;
  };
  const type = Actor.TYPES.find((entry) => entry !== 'base') ?? Actor.TYPES[0];
  const actor = await Actor.create({
    name: 'Fabricate flag-merge token probe',
    type,
    flags: { fabricate: { gatheringState: { stamina: { base: { current: 1, baseOnly: 7 } } } } },
  });
  const scene = await Scene.create({ name: 'Fabricate flag-merge probe scene' });
  let updates = 0;
  let hookId = null;
  try {
    const [tokenDocument] = await scene.createEmbeddedDocuments('Token', [
      { actorId: actor.id, actorLink: false, name: 'probe', x: 0, y: 0 },
    ]);
    const synthetic = tokenDocument.actor;
    await synthetic.setFlag('fabricate', 'gatheringState', {
      stamina: { delta: { current: 2, deltaOnly: 5 } },
    });
    hookId = Hooks.on('updateActor', (document) => {
      if (document.isToken && document.token?.id === tokenDocument.id) updates += 1;
    });
    await synthetic.setFlag('fabricate', 'gatheringState', {
      stamina: {
        delta: mark({ current: 3 }, 'deltaOnly'),
        base: mark({}, 'baseOnly'),
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    return {
      updates,
      state: foundry.utils.deepClone(synthetic.getFlag('fabricate', 'gatheringState')),
      baseActorState: foundry.utils.deepClone(actor.getFlag('fabricate', 'gatheringState')),
    };
  } finally {
    if (hookId !== null) Hooks.off('updateActor', hookId);
    await scene.delete();
    await actor.delete();
  }
}

/** Runs in the page: a throwaway world setting read straight after its awaited `set`. */
async function probeSettingReadBack() {
  const { game } = globalThis;
  const key = 'flagMergeProbe';
  game.settings.register('fabricate', key, {
    scope: 'world',
    config: false,
    type: Object,
    default: {},
  });
  try {
    const written = { list: [{ id: 'a' }, { id: 'b' }] };
    await game.settings.set('fabricate', key, written);
    const read = game.settings.get('fabricate', key);
    return { written, read: JSON.parse(JSON.stringify(read)) };
  } finally {
    await game.settings.storage.get('world')?.getSetting?.(`fabricate.${key}`)?.delete?.();
    game.settings.settings.delete(`fabricate.${key}`);
  }
}

function assertionsFor({ world, token, setting }) {
  const state = world.state ?? {};
  const stamina = state.stamina ?? {};
  const reveals = state.reveals ?? {};
  const tokenPools = token.state?.stamina ?? {};
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  const assertion = (id, passed, detail) => ({ id, passed, detail });
  return [
    assertion('sibling-untouched', same(stamina['sys-b'], world.sibling), stamina['sys-b']),
    assertion(
      'nested-deletion-deletes',
      stamina['sys-a']?.current === 4 && !('maxOverride' in (stamina['sys-a'] ?? {})),
      stamina['sys-a']
    ),
    assertion(
      'colon-key-deletion-deletes',
      !('actor:Actor_probe:env:task' in reveals) &&
        same(reveals['actor:Actor_probe:env:other'], world.keptReveal),
      reveals
    ),
    assertion('array-replaced-whole', same(state.history, [{ id: 'h3' }]), state.history),
    assertion('update-actor-once', world.updates === 1, { updates: world.updates }),
    assertion('dotted-id-expands', stamina.dot?.ted?.current === 1 && !('dot.ted' in stamina), {
      dot: stamina.dot ?? null,
      literalKey: 'dot.ted' in stamina,
    }),
    assertion(
      'token-partial-write-keeps-siblings',
      tokenPools.delta?.current === 3 && tokenPools.base?.current === 1,
      tokenPools
    ),
    assertion(
      'token-delta-deletion-deletes',
      !('deltaOnly' in (tokenPools.delta ?? {})),
      tokenPools.delta
    ),
    assertion('setting-read-after-set', same(setting.read, setting.written), setting),
  ];
}

/** What is recorded without a verdict: no source settles it, so the run says what happens. */
function observationsFor({ token }) {
  return {
    tokenBaseOnlyDeletion: {
      tokenSees: token.state?.stamina?.base ?? null,
      baseActorKeeps: token.baseActorState?.stamina?.base ?? null,
    },
    tokenUpdateActorHooks: token.updates,
  };
}

async function main() {
  log(`Flag-merge probe on the ${ARM.id} arm (Foundry ${ARM.foundryVersion}) at ${FOUNDRY_URL}\n`);
  const browser = await chromium.launch({ headless: true });
  // Without a canvas: the token probe's scene becomes the viewed one, and a token write would
  // otherwise redraw a token on a canvas that has not been drawn.
  const context = await openSessionContext(browser);
  const page = await context.newPage();
  let observation = null;
  let assertions = [];
  let failure = null;
  try {
    await bootToReadyWorld(page, {
      foundryUrl: FOUNDRY_URL,
      worldId: 'fabricate-smoke-ci',
      adminKey: process.env.FOUNDRY_ADMIN_KEY ?? 'fabricate-test-admin',
      log,
    });
    const world = await page.evaluate(probeWorldActor);
    const token = await page.evaluate(probeUnlinkedToken);
    const setting = await page.evaluate(probeSettingReadBack);
    observation = { world, token, setting, recorded: observationsFor({ token }) };
    assertions = assertionsFor(observation);
    const pool = await runPoolKeyProbes({ browser, page, foundryUrl: FOUNDRY_URL, log });
    Object.assign(observation, { pool });
    Object.assign(observation.recorded, poolKeyObservations(pool));
    assertions.push(...poolKeyAssertions(pool));
  } catch (error) {
    failure = error?.message ?? String(error);
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  const passed = failure === null && assertions.every((entry) => entry.passed);
  const file = `test-results/flag-merge-arm-${ARM.id}.json`;
  const summary = {
    arm: ARM.id,
    foundryVersion: ARM.foundryVersion,
    passed,
    failure,
    observation,
    assertions,
  };
  await mkdir(RESULTS_DIR, { recursive: true });
  await writeFile(join(ROOT, file), `${JSON.stringify(summary, null, 2)}\n`);
  for (const entry of assertions) {
    log(`  ${entry.passed ? 'PASS' : 'FAIL'}  ${entry.id}  ${JSON.stringify(entry.detail)}\n`);
  }
  if (observation?.recorded) log(`  ----  observed  ${JSON.stringify(observation.recorded)}\n`);
  if (failure) process.stderr.write(`Flag-merge probe failed: ${failure}\n`);
  log(`Flag-merge arm ${ARM.id}: ${passed ? 'PASSED' : 'FAILED'} (${file})\n`);
  if (!passed) process.exit(1);
}

try {
  await main();
} catch (error) {
  process.stderr.write(`foundry-flag-merge-assert fatal error: ${error.message}\n`);
  process.exit(1);
}
