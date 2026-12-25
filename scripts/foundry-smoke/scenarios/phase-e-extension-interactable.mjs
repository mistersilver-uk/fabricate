/**
 * Phase E's Canvas Interactable Extension walk, through the fixture kind a companion would
 * register (`tests/helpers/fixtureInteractableKind.js`), on a scene of its own. The GM places both
 * entries with Place interactables' Place button, and the hidden entry's marker is hidden. A
 * client joined as the crafter's owning player sees the fixture's prompt when the GM moves the
 * crafter's token in, and its press reaches the fixture with the player's context. The GM then
 * removes one entry (region and marker gone), deletes the other's region natively (marker kept),
 * and copies a scene and a region, leaving the original's marker as it was. Asserted, not captured,
 * and skipped by the `rc` profile, whose GM has no canvas to place on.
 */

import {
  FIXTURE_ENTRIES,
  FIXTURE_KIND,
  fixturePromptLabel,
  registerFixtureInteractableKind,
  unregisterFixtureInteractableKind,
} from '../../../tests/helpers/fixtureInteractableKind.js';
import { awaitPageResponsive } from '../pageOps/joinedClient.mjs';
import {
  activateSceneAndAwaitCanvasReady,
  closeOpenApplications,
} from '../pageOps/pageLifecycle.mjs';

import { assertCleanConsole, expect, joinAs, runStep } from './phase-e-system-check.mjs';

const SCENE_NAME = 'Fabricate Extension Interactable Scene';
const PLAYER = 'Fabricate Gatherer';
const SETTLE_MS = 20_000;
const KIND_KEY = `${FIXTURE_KIND.providerId}:${FIXTURE_KIND.kind}`;

/**
 * Evaluate `probe` on `page` with `arg` every 250ms until `held` holds for its answer, and answer
 * that; throw `message` once `timeout` has passed.
 */
async function until(page, { probe, arg, held = Boolean, message, timeout = SETTLE_MS }) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const answer = await page.evaluate(probe, arg);
    if (held(answer)) return answer;
    if (Date.now() > deadline) throw new Error(`${message}: last saw ${JSON.stringify(answer)}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

/** Every placed row of `entryId` on the scene, with its region, behaviour and marker. */
function placedRows({ sceneId, entryId }) {
  const scene = game.scenes.get(sceneId);
  const rows = [];
  for (const region of scene?.regions ?? []) {
    for (const behavior of region.behaviors ?? []) {
      const system = behavior.system ?? {};
      if (behavior.type !== 'fabricate.interactable') continue;
      if (system.interactableType !== 'extension' || system.extension?.entryId !== entryId)
        continue;
      const shape = region.shapes?.[0] ?? {};
      rows.push({
        regionId: region.id,
        regionUuid: region.uuid,
        behaviorId: behavior.id,
        markerUuid: system.linkedVisual?.uuid || null,
        rect: { x: shape.x, y: shape.y, width: shape.width, height: shape.height },
      });
    }
  }
  return rows;
}

/** The scene made for this walk, active on the GM's canvas, and the scene it replaced. */
async function seedScene(page) {
  const seeded = await page.evaluate(async (name) => {
    const previousSceneId = game.scenes.active?.id ?? null;
    const scene = await Scene.create({
      name,
      active: false,
      width: 3000,
      height: 2000,
      grid: { size: 100 },
    });
    return { sceneId: scene.id, previousSceneId };
  }, SCENE_NAME);
  await activateSceneAndAwaitCanvasReady(page, seeded.sceneId);
  return seeded;
}

/** Open Place interactables through the Fabricate scene control, as a GM does. */
async function openPlaceInteractables(page) {
  await page.evaluate(() =>
    ui.controls.controls?.fabricate?.tools?.['fabricate-interactables']?.onChange?.()
  );
}

/** Pan to a fraction of the scene, then press `entryId`'s Place button and await its marked region. */
async function clickToPlace(page, { sceneId, entryId, at }) {
  const before = (await page.evaluate(placedRows, { sceneId, entryId })).length;
  await page.evaluate(async ([fx, fy]) => {
    const { sceneX, sceneY, sceneWidth, sceneHeight } = canvas.dimensions;
    const x = sceneX + sceneWidth * fx;
    const y = sceneY + sceneHeight * fy;
    await canvas.animatePan({ x, y, duration: 0 });
  }, at);
  await openPlaceInteractables(page);
  const button = page
    .locator(
      `[data-interactable-browser-kind="${KIND_KEY}"] ` +
        `[data-interactable-browser-entry="${entryId}"] [data-interactable-browser-place]`
    )
    .first();
  await button.waitFor({ state: 'visible', timeout: SETTLE_MS });
  await button.click();
  const rows = await until(page, {
    probe: placedRows,
    arg: { sceneId, entryId },
    // The region comes first, and its marker is made and linked after it.
    held: (answer) => answer.length > before && Boolean(answer.at(-1).markerUuid),
    message: `the ${entryId} entry was never placed with a marker`,
  });
  return rows.at(-1);
}

/** The `hidden` of the marker each uuid names, or null where it names none. */
function markerHidden(uuids) {
  return uuids.map((uuid) => (uuid ? (fromUuidSync(uuid)?.hidden ?? null) : null));
}

/** Both entries placed, and each marker's `hidden` following its entry. */
async function provePlacement(ctx, walk) {
  const { page } = ctx;
  walk.visible = await clickToPlace(page, {
    sceneId: walk.sceneId,
    entryId: FIXTURE_ENTRIES.visible.entryId,
    at: [0.5, 0.5],
  });
  walk.hidden = await clickToPlace(page, {
    sceneId: walk.sceneId,
    entryId: FIXTURE_ENTRIES.hidden.entryId,
    at: [0.85, 0.5],
  });
  await closeOpenApplications(page).catch(() => {});
  return { regions: 2 };
}

async function proveMarkers(ctx, walk) {
  await until(ctx.page, {
    probe: markerHidden,
    arg: [walk.hidden.markerUuid, walk.visible.markerUuid],
    held: ([hidden, visible]) => hidden === true && visible === false,
    message: 'the markers never followed their entries (hidden, visible)',
  });
  return {};
}

/** The crafter's token, made outside both regions, then moved by the GM into the visible one. */
async function moveCrafterIn(page, { sceneId, crafterId, rect }) {
  return await page.evaluate(
    async ({ sceneId, crafterId, rect }) => {
      const scene = game.scenes.get(sceneId);
      const actor = game.actors.get(crafterId);
      const { sceneX, sceneY, size } = canvas.dimensions;
      const source = await actor.getTokenDocument({ x: sceneX + size, y: sceneY + size });
      const [token] = await scene.createEmbeddedDocuments('Token', [source.toObject()]);
      const x = rect.x + rect.width / 2 - (token.width * size) / 2;
      const y = rect.y + rect.height / 2 - (token.height * size) / 2;
      await token.update({ x, y });
      return token.id;
    },
    { sceneId, crafterId, rect }
  );
}

/** The player's prompt names the fixture's label, and its press reaches the fixture. */
async function provePlayer(ctx, walk) {
  let player = null;
  await runStep(ctx, 'extension-interactable-player-join', async () => {
    player = await joinAs(ctx.page, PLAYER);
    expect(
      await player.clientPage.evaluate(registerFixtureInteractableKind),
      'the player client has no interactableExtensions seam'
    );
    return {};
  });
  if (!player) return;
  try {
    const label = fixturePromptLabel(FIXTURE_ENTRIES.visible.name);
    let prompted = false;
    await runStep(ctx, 'extension-interactable-prompt', async () => {
      walk.tokenId = await moveCrafterIn(ctx.page, {
        sceneId: walk.sceneId,
        crafterId: walk.crafterId,
        rect: walk.visible.rect,
      });
      const toast = player.clientPage.locator('.fabricate-interaction-prompt').first();
      await toast.waitFor({ state: 'visible', timeout: SETTLE_MS });
      const named = await toast.getAttribute('aria-label');
      const action = await toast.locator('.fabricate-interaction-prompt__action').textContent();
      expect(named === label, `the prompt is named "${named}", not "${label}"`);
      expect(action.trim() === label, `the prompt's action reads "${action.trim()}"`);
      prompted = true;
      return {};
    });
    if (prompted) {
      await runStep(ctx, 'extension-interactable-interact', () => provePress(player, walk));
    }
    await runStep(ctx, 'extension-interactable-player-console', async () => {
      assertCleanConsole(player, 'player');
      return {};
    });
  } finally {
    await player.clientPage.evaluate(unregisterFixtureInteractableKind).catch(() => {});
    await player.context.close().catch(() => {});
  }
}

async function provePress(player, walk) {
  await player.clientPage.locator('.fabricate-interaction-prompt__action').first().click();
  const interactions = await until(player.clientPage, {
    probe: () => globalThis.__fabricateFixtureKind?.interactions ?? [],
    held: (list) => list.length > 0,
    message: 'the press never reached the fixture',
  });
  const expected = {
    kind: FIXTURE_KIND.kind,
    entryId: FIXTURE_ENTRIES.visible.entryId,
    actorId: walk.crafterId,
    isGM: false,
    onClose: 'function',
  };
  expect(interactions.length === 1, `the fixture was pressed ${interactions.length} times`);
  expect(
    JSON.stringify(interactions[0]) === JSON.stringify(expected),
    `the fixture recorded ${JSON.stringify(interactions[0])}`
  );
  return {};
}

/** Fabricate's own remove takes the region and its made marker. */
async function proveRemove(ctx, walk) {
  const { regionUuid, behaviorId, markerUuid } = walk.visible;
  const answer = await ctx.page.evaluate(
    ({ regionUuid, behaviorId, markerUuid }) =>
      game.fabricate.api.interactableExtensions
        .removeInteractable({ regionUuid, behaviorId })
        .then((result) => ({
          outcome: result.outcome,
          region: Boolean(fromUuidSync(regionUuid)),
          marker: Boolean(fromUuidSync(markerUuid)),
        })),
    { regionUuid, behaviorId, markerUuid }
  );
  expect(answer.outcome === 'removed', `removeInteractable answered ${answer.outcome}`);
  expect(!answer.region && !answer.marker, `left region ${answer.region}, marker ${answer.marker}`);
  return {};
}

/** Foundry's own region delete takes only the region: the marker stays on the scene. */
async function proveNativeDelete(ctx, walk) {
  const { regionUuid, markerUuid } = walk.hidden;
  const kept = await ctx.page.evaluate(
    async ({ regionUuid, markerUuid }) => {
      await fromUuidSync(regionUuid)?.delete();
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const marker = fromUuidSync(markerUuid);
      const state = { region: Boolean(fromUuidSync(regionUuid)), marker: Boolean(marker) };
      await marker?.delete();
      return state;
    },
    { regionUuid, markerUuid }
  );
  expect(!kept.region && kept.marker, `left region ${kept.region}, marker ${kept.marker}`);
  return {};
}

/** The original's marker and link, as the copies must leave them. */
function originalState({ regionUuid, behaviorId, markerUuid }) {
  const behavior = fromUuidSync(regionUuid)?.behaviors?.get(behaviorId);
  const marker = fromUuidSync(markerUuid);
  return JSON.stringify({
    link: behavior?.system?.linkedVisual?.uuid ?? null,
    hidden: marker?.hidden ?? null,
    flags: marker?.flags?.fabricate ?? null,
  });
}

/** A duplicated scene and a pasted region each get a link of their own, or none. */
async function proveCopies(ctx, walk) {
  const { page } = ctx;
  const placed = await clickToPlace(page, {
    sceneId: walk.sceneId,
    entryId: FIXTURE_ENTRIES.visible.entryId,
    at: [0.25, 0.5],
  });
  await closeOpenApplications(page).catch(() => {});
  const before = await page.evaluate(originalState, placed);
  walk.copySceneId = await page.evaluate(async (sceneId) => {
    const scene = game.scenes.get(sceneId);
    const copy = await scene.clone({ name: 'Smoke Copy', active: false }, { save: true });
    return copy.id;
  }, walk.sceneId);
  await until(page, {
    probe: ({ copySceneId, regionId, behaviorId }) => {
      const region = game.scenes.get(copySceneId)?.regions.get(regionId);
      return region?.behaviors.get(behaviorId)?.system?.linkedVisual?.uuid ?? '';
    },
    arg: { copySceneId: walk.copySceneId, ...placed },
    held: (uuid) => uuid.startsWith(`Scene.${walk.copySceneId}.`),
    message: "the duplicated scene's row never named its own marker",
  });
  const pastedId = await page.evaluate(async ({ regionUuid }) => {
    const source = fromUuidSync(regionUuid).toObject();
    delete source._id;
    source.shapes = source.shapes.map((shape) => ({ ...shape, y: shape.y + 300 }));
    const [pasted] = await fromUuidSync(regionUuid).parent.createEmbeddedDocuments('Region', [
      source,
    ]);
    return pasted.id;
  }, placed);
  await until(page, {
    probe: ({ sceneId, pastedId }) => {
      const region = game.scenes.get(sceneId)?.regions.get(pastedId);
      const behavior = region?.behaviors.find((entry) => entry.type === 'fabricate.interactable');
      return behavior ? (behavior.system?.linkedVisual?.uuid ?? '') : null;
    },
    arg: { sceneId: walk.sceneId, pastedId },
    held: (uuid) => uuid !== null && uuid !== placed.markerUuid,
    message: "the pasted region's row still names the original's marker",
  });
  const after = await page.evaluate(originalState, placed);
  expect(before === after, `the original changed from ${before} to ${after}`);
  return {};
}

/** Put the GM back on the scene it started on, and delete what the walk made. */
async function restore(page, walk) {
  await page.evaluate(unregisterFixtureInteractableKind).catch(() => {});
  if (walk.previousSceneId) await activateSceneAndAwaitCanvasReady(page, walk.previousSceneId);
  await page
    .evaluate(async (ids) => {
      for (const id of ids) await game.scenes.get(id)?.delete();
    }, [walk.copySceneId, walk.sceneId].filter(Boolean))
    .catch(() => {});
}

export async function runExtensionInteractable(ctx) {
  const { page } = ctx;
  if (ctx.profile.GM_CANVAS_DISABLED) {
    process.stdout.write('  Skipping the companion kind walk: this profile has no GM canvas.\n');
    return;
  }
  process.stdout.write('  Proving a companion kind on the canvas through the fixture kind...\n');
  const walk = { crafterId: ctx.shared.cleanup.crafterId };
  try {
    Object.assign(walk, await seedScene(page));
    expect(
      await page.evaluate(registerFixtureInteractableKind),
      'the GM client has no interactableExtensions seam'
    );
  } catch (error) {
    ctx.results.steps.push({
      step: 'extension-interactable-seed',
      passed: false,
      error: error.message,
    });
    await restore(page, walk);
    return;
  }
  try {
    let placed = false;
    await runStep(ctx, 'extension-interactable-place', async () => {
      const detail = await provePlacement(ctx, walk);
      placed = true;
      return detail;
    });
    if (!placed) return;
    await runStep(ctx, 'extension-interactable-marker-hidden', () => proveMarkers(ctx, walk));
    await provePlayer(ctx, walk);
    await runStep(ctx, 'extension-interactable-gm-return', async () => {
      await awaitPageResponsive(page);
      return {};
    });
    await runStep(ctx, 'extension-interactable-remove', () => proveRemove(ctx, walk));
    await runStep(ctx, 'extension-interactable-native-delete', () => proveNativeDelete(ctx, walk));
    await runStep(ctx, 'extension-interactable-copies', () => proveCopies(ctx, walk));
  } finally {
    await restore(page, walk);
    await awaitPageResponsive(page).catch((error) => {
      ctx.results.steps.push({
        step: 'extension-interactable-gm-responsive',
        passed: false,
        error: error.message,
      });
    });
  }
}
