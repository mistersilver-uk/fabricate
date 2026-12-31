/** The tutorial videos' world, booted through the real managers for a test. */
import { CraftingSystemManager } from '../../src/systems/CraftingSystemManager.js';
import { RecipeManager } from '../../src/systems/RecipeManager.js';
import {
  buildTutorialActors,
  buildTutorialContent,
  buildTutorialSettings,
} from '../view-lab/demo/tutorialWorld.js';
import { installFoundryShim } from '../view-lab/foundry/installFoundryShim.js';
import { buildDocumentIndex } from '../view-lab/world/labActors.js';

/** Boot the managers over one state and hand them to `check`. */
export async function withTutorialState(state, check) {
  const content = buildTutorialContent(state);
  const actors = buildTutorialActors(content, state);
  const documents = buildDocumentIndex(content, actors);
  const shim = installFoundryShim({
    seed: 1,
    actorList: actors,
    scenes: [],
    settings: buildTutorialSettings(content, actors),
    i18n: { localize: (key) => key, format: (key) => key },
    worldTime: 0,
    documents,
  });
  try {
    const systems = new CraftingSystemManager();
    await systems.initialize();
    const recipes = new RecipeManager({ getCraftingSystemManager: () => systems });
    await recipes.initialize();
    await check({ content, systems, recipes, documents, actors });
  } finally {
    shim.restore();
  }
}
