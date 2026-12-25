/**
 * The Stamina card sends only its own half: its switch, written through the real service, keeps
 * the stored node pool defaults.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { normalizeNodeDefaults } from '../../src/systems/gatheringNodeConfig.js';
import { GatheringRichStateService } from '../../src/systems/GatheringRichStateService.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const DEFAULTS = normalizeNodeDefaults({ max: 5, depletionTiming: 'onSuccess' });

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-economy-defaults-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/components/stepperLabels.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    ...PAGINATION_COMPILED_MODULES,
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/Caption.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/apps/manager/GatheringEconomyView.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/GatheringEconomyView.svelte',
});

/** The panel's services over a real service and one stored economy block. */
function servicesOver(economy) {
  const settings = { gatheringConfig: { systems: { 'sys-1': { tasks: [], economy } } } };
  const rich = new GatheringRichStateService({
    getSetting: (key) => structuredClone(settings[key]),
    setSetting: async (key, value) => {
      settings[key] = structuredClone(value);
    },
    hooks: null,
  });
  const services = {
    getGatheringEconomy: ({ systemId }) => rich.systemEconomy(systemId),
    setGatheringEconomy: (options) => rich.setSystemEconomy(options),
    getGatheringStaminaState: () => [],
  };
  return { services, stored: () => settings.gatheringConfig.systems['sys-1'].economy };
}

const settle = () => new Promise((done) => setTimeout(done, 0));

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n();
});
after(() => {
  restoreI18n();
  harness.teardown();
});

describe('the Stamina card and the stored node defaults', () => {
  it('keeps the defaults when it flips a switch', async () => {
    const world = servicesOver({
      stamina: { enabled: false },
      nodes: { enabled: true, defaults: DEFAULTS },
    });
    const target = await harness.mount({ services: world.services, systemId: 'sys-1' });
    target.querySelector('[data-economy-mode-option="stamina"]').click();
    await settle();
    assert.equal(world.stored().stamina.enabled, true, 'the card wrote its half');
    assert.deepEqual(world.stored().nodes.defaults, DEFAULTS);
  });
});
