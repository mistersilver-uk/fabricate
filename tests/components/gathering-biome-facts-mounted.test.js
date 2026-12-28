/**
 * What a player reads of a task's biome check terms (#3874): one fact line per biome in the task's
 * inspector and in the Journal's roll prompt, naming the biome and whether it is a bonus, a penalty
 * or varies; never its expression, and none where the row carries no terms. The card's formula
 * leaves the biome out.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import { promptJournalStageCheck } from '../../src/bootstrap/journalOperations.js';
import { overrideRollPromptSurface } from '../../src/ui/svelte/apps/crafting/rollPrompt.js';
import { openRollPromptModal } from '../../src/ui/svelte/apps/crafting/rollPromptHost.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { SHIPPED, importClosure } from '../helpers/publishedComponentGate.js';
import {
  ROLL_PROMPT_COMPILED_MODULES,
  ROLL_PROMPT_PATH,
  ROLL_PROMPT_RAW_MODULES,
} from '../helpers/rollPromptHarnessModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const DETAIL_PATH = 'src/ui/svelte/apps/gathering/GatheringTaskDetail.svelte';
const closure = [
  ...new Set([...importClosure(DETAIL_PATH, SHIPPED), ...FOUNDRY_BRIDGE_RAW_MODULES]),
];
const detail = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-biome-facts-detail-',
  rawModules: closure.filter((path) => path.endsWith('.js') && !path.endsWith('.svelte.js')),
  runeModules: closure.filter((path) => path.endsWith('.svelte.js')),
  compiledModules: closure.filter((path) => path.endsWith('.svelte')),
  componentPath: DETAIL_PATH,
});
const prompt = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-biome-facts-prompt-',
  componentPath: ROLL_PROMPT_PATH,
  rawModules: ROLL_PROMPT_RAW_MODULES,
  compiledModules: ROLL_PROMPT_COMPILED_MODULES,
  rootClass: 'fabricate fabricate-app',
});

const LINE = 'FABRICATE.App.Gathering.BiomeTerms.Line';
const EFFECT = {
  helps: 'FABRICATE.App.Gathering.BiomeTerms.Helps',
  hinders: 'FABRICATE.App.Gathering.BiomeTerms.Hinders',
  varies: 'FABRICATE.App.Gathering.BiomeTerms.Varies',
};
const TERMS = Object.freeze([
  { biomeId: 'forest', name: 'Forest', effect: 'helps' },
  { biomeId: 'swamp', name: 'Swamp', effect: 'hinders' },
  { biomeId: 'dunes', name: 'Dunes', effect: 'varies' },
]);
const lineFor = (term) =>
  rendered(LINE, { biome: term.name, effect: rendered(EFFECT[term.effect]) });

const ROLLING = Object.freeze({
  rolls: true,
  dc: 15,
  rollFormula: '1d20',
  resolvedFormula: '1d20 + 3',
  formulaResolved: true,
  mandatory: true,
  optional: false,
  usable: true,
});
const task = (overrides = {}) => ({
  id: 'forage',
  name: 'Forage the Verge',
  attemptable: true,
  blockedReasons: [],
  resolutionMode: 'simple',
  successChance: null,
  check: ROLLING,
  outcomes: { success: [{ id: 'herb', name: 'Herb', quantity: '×1' }] },
  ...overrides,
});

const settle = () => new Promise((done) => setTimeout(done, 0)).then(() => flushSync());
const lines = (root, hook) =>
  [...root.querySelectorAll(`[${hook}] [data-gathering-biome-term]`)].map((fact) => [
    fact.dataset.gatheringBiomeTerm,
    fact.textContent.trim(),
  ]);

describe("a task's biome lines in its inspector", () => {
  let restoreI18n;
  before(async () => {
    await detail.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
    globalThis.game.user = { isGM: false };
  });
  afterEach(() => detail.remount());
  after(() => {
    restoreI18n();
    detail.teardown();
  });

  async function mountTask(row) {
    const root = await detail.mount({ task: row, hasTasks: true, environmentId: 'env-1' });
    await settle();
    return root;
  }

  it('names each biome and its effect, and the card formula leaves the biome out', async () => {
    const root = await mountTask(task({ biomeTerms: TERMS }));
    assert.deepEqual(
      lines(root, 'data-gathering-biome-terms'),
      TERMS.map((term) => [term.biomeId, lineFor(term)])
    );
    const formula = root.querySelector('[data-check-formula]').textContent;
    assert.ok(formula.includes('1d20 + 3'));
    assert.doesNotMatch(formula, /forest|swamp|biome/i);
  });

  it("draws each biome under its own icon, as the place's chips do", async () => {
    const terms = [{ ...TERMS[0], icon: 'fas fa-tree' }, TERMS[1]];
    const root = await mountTask(task({ biomeTerms: terms }));
    const icons = [...root.querySelectorAll('[data-gathering-biome-term]')].map((fact) =>
      [...fact.querySelectorAll('i, [class*="fa-"]')].map((node) => node.className).join(' ')
    );
    assert.match(icons[0], /fa-tree/u, 'the biome’s own icon');
    assert.match(icons[1], /fa-mountain-sun/u, 'the default, for a biome with none');
  });

  it('draws no biome strip on a row without terms, as an opaque row is', async () => {
    const root = await mountTask(task({ blind: true }));
    assert.ok(root.querySelector('[data-gathering-biome-terms]') === null, 'no strip');
  });
});

describe("a task's biome lines in the Journal's roll prompt", () => {
  let restoreI18n;
  before(async () => {
    await prompt.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n?.();
    prompt.teardown();
  });

  async function opened(descriptor) {
    document.body.replaceChildren();
    const component = await prompt.loadRuneModule(ROLL_PROMPT_PATH);
    const restore = overrideRollPromptSurface((view) =>
      openRollPromptModal(view, { loadComponent: async () => component })
    );
    const answer = promptJournalStageCheck(descriptor);
    let dialog = null;
    for (let attempt = 0; attempt < 50 && !dialog; attempt += 1) {
      await tick();
      dialog = document.querySelector('[data-manager-modal][data-roll-prompt="single"]');
    }
    assert.ok(dialog, 'the prompt opened');
    return { dialog, answer, restore };
  }

  const DESCRIPTOR = Object.freeze({
    subject: 'Forage the Verge',
    actorName: 'Brenna',
    formula: '1d20 + 3',
    target: 15,
    direction: 'over',
  });

  it('states each biome line beside a formula without the term', async () => {
    const { dialog, restore } = await opened({ ...DESCRIPTOR, biomeTerms: TERMS });
    try {
      assert.deepEqual(
        lines(dialog, 'data-roll-prompt-biomes'),
        TERMS.map((term) => [term.biomeId, lineFor(term)])
      );
      assert.doesNotMatch(dialog.querySelector('[data-roll-prompt-biomes]').textContent, /\d/u);
      assert.doesNotMatch(dialog.textContent, /\[Biome\]/u);
    } finally {
      restore();
    }
  });

  it('draws no biome strip where the descriptor carries none', async () => {
    const { dialog, restore } = await opened(DESCRIPTOR);
    try {
      assert.ok(dialog.querySelector('[data-roll-prompt-biomes]') === null, 'no strip');
    } finally {
      restore();
    }
  });
});
