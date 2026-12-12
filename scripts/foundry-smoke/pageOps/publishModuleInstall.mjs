/**
 * The install world as a GM sees it: the installer's prompt and the run it settles, the systems it
 * wrote, the packs it reconciled, the Repair menu, and the edits that damage or personalise them.
 */

import { compareCodePoints } from '../../../src/utils/canonicalJson.js';

const PROMPT = '[data-fabricate-publication-prompt]';
const RUN_TIMEOUT = 120_000;

/** Start waiting on the load run, which resolves only once the prompt is answered. */
export function awaitRunSummary(page) {
  const settled = page.evaluate(async () => await game.fabricate.api.publications.settled);
  settled.catch(() => {});
  return settled;
}

/** Wait for the install prompt and read its rows, `{ moduleId, systemId, status }[]`. */
export async function readPrompt(page) {
  await page.locator(PROMPT).first().waitFor({ state: 'visible', timeout: RUN_TIMEOUT });
  return await page.locator(`${PROMPT} li[data-fabricate-publication-status]`).evaluateAll((rows) =>
    rows.map((row) => ({
      moduleId: row.dataset.fabricatePublicationModule,
      systemId: row.dataset.fabricatePublicationSystem,
      status: row.dataset.fabricatePublicationStatus,
    }))
  );
}

/** Press the prompt's Install button. */
export async function confirmPrompt(page) {
  await page.locator('button[data-action="fabricatePublicationsInstall"]').click();
  await page.locator(PROMPT).first().waitFor({ state: 'detached', timeout: RUN_TIMEOUT });
}

/** Whether the install prompt is on screen. */
export async function promptIsOpen(page) {
  return (await page.locator(PROMPT).count()) > 0;
}

/**
 * Everything the walk compares in the install world: each system's export envelope, whether each
 * component's source links resolve, the Installation Record, the world's component roster, each
 * world-scope store's seeding and entity ids under `scopes`, and each module pack's document ids.
 */
export async function readInstalledWorld(page, moduleId) {
  const world = await page.evaluate(async (id) => {
    const manager = game.fabricate.getCraftingSystemManager();
    const systems = {};
    for (const { id: systemId } of manager.getSystems()) {
      const envelope = game.fabricate.exportSystem(systemId);
      const links = [];
      for (const component of envelope.system.components) {
        for (const uuid of [component.originItemUuid, component.registeredItemUuid]) {
          links.push({ uuid, resolves: Boolean(await fromUuid(uuid)) });
        }
      }
      systems[systemId] = {
        envelope,
        links,
        exportVersion: manager.getSystem(systemId).exportVersion ?? null,
        description: manager.getSystem(systemId).description,
      };
    }
    const packs = {};
    for (const pack of game.packs) {
      if (pack.metadata.packageName !== id) continue;
      packs[pack.metadata.name] = [...(await pack.getIndex()).keys()];
    }
    return {
      systems,
      packs,
      installed: foundry.utils.deepClone(game.settings.get('fabricate', 'installedPublications')),
      entities: game.fabricate
        .getComponentScopeStore()
        .listEntities()
        .map((e) => foundry.utils.deepClone(e)),
      scopes: Object.fromEntries(
        [
          ['component', game.fabricate.getComponentScopeStore()],
          ['essence', game.fabricate.getEssenceScopeStore()],
          ['tool', game.fabricate.getToolScopeStore()],
        ].map(([type, store]) => [
          type,
          {
            seeded: store.isSeeded('entities'),
            entityIds: store.listEntities().map((entity) => entity.id),
          },
        ])
      ),
    };
  }, moduleId);
  for (const ids of Object.values(world.packs)) ids.sort(compareCodePoints);
  return world;
}

/** Edit a system locally, as a GM would after installing it. */
export async function editSystemLocally(page, systemId, patch) {
  await page.evaluate(
    async ({ systemId, patch }) => {
      await game.fabricate.getCraftingSystemManager().updateSystem(systemId, patch);
    },
    { systemId, patch }
  );
}

/** Delete one document of a module pack and add a stray one, answering the stray's id. */
export async function damagePack(page, { collection, deleteId }) {
  return await page.evaluate(
    async ({ collection, deleteId }) => {
      const pack = game.packs.get(collection);
      await pack.configure({ locked: false });
      await Item.implementation.deleteDocuments([deleteId], { pack: collection });
      const [stray] = await Item.implementation.createDocuments(
        [{ name: 'Smoke Stray Document', type: 'loot' }],
        { pack: collection }
      );
      return stray.id;
    },
    { collection, deleteId }
  );
}

/** Open Configure Settings on the Fabricate tab and press Repair / reinstall publications. */
export async function pressRepairMenu(page) {
  await page.evaluate(async () => {
    await new foundry.applications.settings.SettingsConfig().render({ force: true });
  });
  const button = page.locator('button[data-key="fabricate.repairPublications"]');
  await button.waitFor({ state: 'attached', timeout: 30_000 });
  await button.evaluate((element) => element.click());
}
