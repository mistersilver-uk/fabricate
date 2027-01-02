/** The mounted contract for `CraftingSystemManagerRoot`. */
import { after, describe } from 'node:test';

import { registerBlankRollCases } from './manager-blank-roll-mounted.js';
import { registerBulkCases } from './manager-bulk-mounted.js';
import { registerChecksCases } from './manager-checks-mounted.js';
import { registerComponentsCases } from './manager-components-mounted.js';
import { registerCraftingSettingsCases } from './manager-crafting-settings-mounted.js';
import { registerDowntimeCases } from './manager-downtime-mounted.js';
import { registerDowntimeTrailCases } from './manager-downtime-trail-mounted.js';
import { registerEnvironmentsCases } from './manager-environments-mounted.js';
import { registerEssencesCases } from './manager-essences-mounted.js';
import { registerGatheringDropRulesCases } from './manager-gathering-drop-rules-mounted.js';
import { registerGatheringFailureCases } from './manager-gathering-failure-mounted.js';
import { registerGatheringCases } from './manager-gathering-mounted.js';
import { registerHeaderCases } from './manager-header-mounted.js';
import { registerIterativeCases } from './manager-iterative-mounted.js';
import { disposeManagerSuite } from './manager-mounted-shared.js';
import { registerRailCases } from './manager-rail-mounted.js';
import { registerRecipeStepsCases } from './manager-recipe-steps-mounted.js';
import { registerRecipesCases } from './manager-recipes-mounted.js';
import { registerSystemArtCases } from './manager-system-art-mounted.js';
import { registerSystemsCases } from './manager-systems-mounted.js';
import { registerTagsCases } from './manager-tags-mounted.js';
import { registerToolsCases } from './manager-tools-mounted.js';
import { registerWorldScopeCases } from './manager-world-scope-mounted.js';

describe('CraftingSystemManager mounted behavior', () => {
  registerRailCases();
  registerHeaderCases();
  registerSystemsCases();
  registerSystemArtCases();
  registerRecipesCases();
  registerRecipeStepsCases();
  registerComponentsCases();
  registerBlankRollCases();
  registerEssencesCases();
  registerToolsCases();
  registerEnvironmentsCases();
  registerGatheringCases();
  registerGatheringDropRulesCases();
  registerGatheringFailureCases();
  registerDowntimeCases();
  registerDowntimeTrailCases();
  registerWorldScopeCases();
  registerChecksCases();
  registerTagsCases();
  registerBulkCases();
  registerIterativeCases();
  registerCraftingSettingsCases();

  // Registered last so it runs after every module's own `afterEach`, and once.
  after(disposeManagerSuite);
});
