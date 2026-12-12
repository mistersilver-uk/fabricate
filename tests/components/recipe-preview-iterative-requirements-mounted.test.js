/** The mounted Preview's requirements, the step start's contributions and the lab world. */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { mount, unmount } from 'svelte';

import { forgeRecipe } from '../helpers/iterativeCommandWorld.js';
import { forgeSystem } from '../helpers/iterativePreviewWorld.js';
import { mentions, rendered } from '../helpers/localizedCopy.js';
import { buildLabActors } from '../view-lab/world/labActors.js';
import { buildLabContent } from '../view-lab/world/labContent.js';
import { seedIterativeRequirements } from '../view-lab/world/labIterativeRequirements.js';

import { managerComponent, managerModule } from './manager-mounted-shared.js';
import {
  $,
  BRENNA,
  CASE,
  chooseCharacter,
  click,
  countedController,
  dom,
  draftOf,
  DRY_RUN,
  foundryTooltips,
  HAMMER_HIT,
  hook,
  installPreviewSuite,
  ironworks,
  openPreview,
  press,
  running,
  settle,
} from './recipe-preview-iterative-harness.js';

installPreviewSuite();

/** A pf2e-shaped roll-data root: its rank is a prototype getter, so a structured clone drops it. */
class GuildRoot {
  get system() {
    return { skills: { crafting: { rank: 2 } } };
  }
}
const STEADY_HAND = Object.freeze({
  id: 'steady',
  name: 'Steady hand',
  path: 'abilities.str.mod',
  op: 'gte',
  value: 4,
});
const GUILD = Object.freeze({
  id: 'guild',
  name: 'Guild crafter',
  path: 'actor.system.skills.crafting.rank',
  op: 'gte',
  value: 1,
});
const PREREQUISITES = Object.freeze([STEADY_HAND, GUILD]);
const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
const JOURNAL = 'FABRICATE.App.Journal.Iterative';
/** The keyed text for `key`, its `{name}` slots filled from `data`. */
const localizeKeyed = (key, data) => rendered(key, data);
const GUILD_ACTOR = Object.freeze({
  id: 'pc-guild',
  name: 'Guild',
  getRollData: () => ({ abilities: { str: { mod: 2 } }, actor: new GuildRoot() }),
});

describe('the requirements', () => {
  const SETUP = 'src/ui/svelte/apps/manager/recipe/iterative/preview/PreviewSetupCard.svelte';
  const SETUP_MODEL = 'src/ui/svelte/apps/manager/recipe/iterative/preview/previewSetupModel.js';
  const multi = () => ({ ...forgeSystem({ modifiers: [] }), features: { multiStepRecipes: true } });

  /** Forge terms whose two steps end at 2 heat and whose recipe requires `ids`. */
  async function requiringTerms(ids) {
    const { dryRunTerms } = await managerModule(DRY_RUN);
    const json = forgeRecipe({ steps: 2 }).toJSON();
    json.iterative.prerequisiteIds = ids;
    for (const step of json.steps)
      step.iterative.success = [{ source: 'counter', counterId: 'heat', op: '>=', value: 2 }];
    return dryRunTerms(json, multi());
  }

  /** A controller synced on the requiring recipe for `actor`, with the live union. */
  async function synced(actor = GUILD_ACTOR, ids = ['steady', 'guild']) {
    const { controller } = countedController();
    const terms = await requiringTerms(ids);
    const sync = (who) =>
      controller.sync({
        recipeId: 'forge-recipe',
        actorId: who.id,
        actor: who,
        terms,
        prerequisites: PREREQUISITES,
        system: multi(),
        draft: terms.recipe,
      });
    sync(actor);
    return { controller, sync, terms };
  }

  it('starts step 1 while a requirement is unmet, judged on live roll data', async () => {
    const { controller } = await synced();
    assert.equal(controller.start(), false, 'Start is not refused');
    assert.equal(controller.dryRun.phase, 'running');
    assert.equal(controller.dryRun.last?.refusal, undefined, 'nothing refused');
  });

  it('never blocks step 2’s start on an unmet requirement', async () => {
    const { controller } = await synced();
    controller.start();
    for (let n = 0; controller.dryRun.phase === 'running' && n < 10; n += 1) {
      await controller.press('stoke');
    }
    assert.equal(controller.dryRun.ended?.kind, 'success', 'the premise: step 1 succeeded');
    controller.next();
    assert.equal(controller.start(), false, 'step 2 starts');
    assert.equal(controller.dryRun.phase, 'running');
  });

  describe('the controller’s gate', () => {
    const syncOf = (controller, terms, extra) => () =>
      controller.sync({
        recipeId: 'forge-recipe',
        actorId: GUILD_ACTOR.id,
        actor: GUILD_ACTOR,
        terms,
        ...extra,
      });

    it('keeps the dry run across syncs that hand it the same references', async () => {
      const { controller } = countedController();
      const terms = await requiringTerms(['steady', 'guild']);
      const sync = syncOf(controller, terms, {
        prerequisites: PREREQUISITES,
        system: multi(),
        draft: terms.recipe,
      });
      sync();
      const first = controller.dryRun;
      sync();
      assert.ok(controller.dryRun === first, 'an unchanged sync keeps the dry run');
    });

    it('keeps the dry run one sync after a reset, too', async () => {
      const { controller } = countedController();
      const terms = await requiringTerms(['steady', 'guild']);
      const extra = { prerequisites: PREREQUISITES, system: multi(), draft: terms.recipe };
      syncOf(controller, terms, extra)();
      const reset = controller.sync({
        recipeId: 'forge-recipe',
        actorId: 'pc-other',
        actor: GUILD_ACTOR,
        terms,
        ...extra,
      });
      assert.equal(reset, 'actor');
      assert.deepEqual(controller.dryRun.gate.prerequisites, PREREQUISITES, 'a reset carries it');
      const after = controller.dryRun;
      controller.sync({
        recipeId: 'forge-recipe',
        actorId: 'pc-other',
        actor: GUILD_ACTOR,
        terms,
        ...extra,
      });
      assert.ok(controller.dryRun === after, 'the sync after a reset keeps the dry run');
    });

    it('gives a new dry run carrying the new gate when a reference changes', async () => {
      const { controller } = countedController();
      const terms = await requiringTerms(['steady', 'guild']);
      const extra = { prerequisites: PREREQUISITES, system: multi(), draft: terms.recipe };
      syncOf(controller, terms, extra)();
      const first = controller.dryRun;
      const union = [...PREREQUISITES];
      syncOf(controller, terms, { ...extra, prerequisites: union })();
      assert.ok(controller.dryRun !== first, 'a changed union makes a new dry run');
      assert.deepEqual(controller.dryRun.gate.prerequisites, union);
    });

    it('judges a union a later sync supplies, for the rows and Start', async () => {
      const { controller } = countedController();
      const terms = await requiringTerms(['steady', 'guild']);
      assert.equal(
        syncOf(controller, terms, { system: multi(), draft: terms.recipe })(),
        'created'
      );
      const sync = syncOf(controller, terms, {
        prerequisites: PREREQUISITES,
        system: multi(),
        draft: terms.recipe,
      });
      assert.equal(sync(), null, 'supplying the union resets nothing');
      assert.equal(controller.start(), false, 'Start is not refused on the union');
      assert.equal(controller.dryRun.phase, 'running');
    });
  });

  /** The Setup card mounted alone over `requirements`. */
  async function mountSetup(prerequisites, extra = {}) {
    const Setup = await managerComponent(SETUP);
    dom.target = document.createElement('div');
    dom.target.className = 'fabricate-manager';
    document.body.appendChild(dom.target);
    dom.mounted = mount(Setup, {
      target: dom.target,
      context: new Map([[Symbol.for('fabricate.appTooltips'), foundryTooltips]]),
      props: {
        prerequisites,
        text: (key, fallback) => fallback ?? key,
        ...extra,
      },
    });
    await settle();
  }

  async function prerequisitesFor(actor) {
    const { createDryRun } = await managerModule(DRY_RUN);
    const { previewPrerequisites } = await managerModule(SETUP_MODEL);
    const terms = await requiringTerms(['steady', 'guild']);
    const gate = { system: null, recipe: null, prerequisites: PREREQUISITES };
    const dryRun = createDryRun({ terms, actor, seed: 1, Twister: null, gate });
    const localize = localizeKeyed;
    return previewPrerequisites({ dryRun, localize });
  }

  const rowOf = (id) => $(`[data-iterative-preview-requirement="${id}"]`);

  it('draws one chip per requirement, met or unmet, with no toggle', async () => {
    await mountSetup(await prerequisitesFor(GUILD_ACTOR));
    const steady = rowOf('steady');
    const guild = rowOf('guild');
    assert.equal(steady.getAttribute('data-met'), 'false');
    assert.equal(guild.getAttribute('data-met'), 'true', 'judged on live roll data');
    assert.ok(steady.matches('.manager-chip.is-danger'), 'unmet is a danger chip');
    assert.ok(guild.matches('.manager-chip.is-positive'), 'met is a positive chip');
    assert.ok(Boolean(steady.querySelector('.fa-triangle-exclamation')), 'unmet warns');
    assert.ok(Boolean(guild.querySelector('.fa-circle-check')), 'met checks');
    assert.ok(!$('[data-iterative-preview-treat]'), 'nothing to treat as met');
    assert.ok(!$('[data-iterative-preview-requirements] button'), 'the chips are not controls');
  });

  it('reads None with no requirement, and draws nothing with no union', async () => {
    const { createDryRun } = await managerModule(DRY_RUN);
    const { previewPrerequisites } = await managerModule(SETUP_MODEL);
    const terms = await requiringTerms([]);
    const gate = { system: null, recipe: null, prerequisites: PREREQUISITES };
    const gated = createDryRun({ terms, actor: GUILD_ACTOR, seed: 1, Twister: null, gate });
    const localize = localizeKeyed;
    await mountSetup(previewPrerequisites({ dryRun: gated, localize }));
    const none = $('[data-iterative-preview-requirements="none"]');
    assert.equal(none?.textContent.trim(), rendered(`${PREVIEW}.RequirementsNone`));
    unmount(dom.mounted);
    dom.target.remove();
    const bare = createDryRun({ terms, actor: GUILD_ACTOR, seed: 1, Twister: null });
    assert.equal(previewPrerequisites({ dryRun: bare, localize }), null, 'no gate, no row model');
    await mountSetup(null);
    assert.ok(!$('[data-iterative-preview-requirements]'), 'no row without the live union');
  });
});

describe('the step start’s contributions', () => {
  it('reaches the start-rules and Modifier lab cases', async () => {
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewStartRules') });
    assert.ok(Boolean(dom.target.querySelector(CASE('start-rules'))));
    unmount(dom.mounted);
    dom.target.remove();
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewModifier') });
    // The first Stoke leaves Kindled, which Bellows applies while.
    await press('stoke');
    await press('stoke');
    assert.ok(Boolean(dom.target.querySelector(CASE('modifier'))));
    const ledger = $('[data-iterative-preview-last="result"] [data-iterative-ledger]');
    assert.ok(
      ledger.textContent.includes(rendered(`${JOURNAL}.Chip.Add`, { amount: 26, counter: 'Heat' })),
      'Stoke’s 25 heat, and 1 from Bellows'
    );
  });

  it('names the Modifier an attempt applied beside the delta it moved, in the last session', async () => {
    await running('iw-r-longsword', { world: ironworks('workpiece', 'previewModifier') });
    // The first Stoke leaves Kindled, which Bellows applies while.
    await press('stoke');
    await press('stoke');
    const ledger = $('[data-iterative-preview-last="result"] [data-iterative-ledger]');
    const adjusted = ledger.querySelector('[data-iterative-ledger-adjusted]');
    assert.ok(Boolean(adjusted), 'the adjusted delta carries its hook');
    assert.equal(adjusted.getAttribute('data-iterative-ledger-adjusted'), 'heat');
    assert.equal(
      adjusted.textContent.trim(),
      rendered(`${JOURNAL}.Ledger.Adjusted`, {
        adjustments: 'Bellows',
        delta: rendered(`${JOURNAL}.Chip.Add`, { amount: 26, counter: 'Heat' }),
      })
    );
    const named = ledger.textContent.match(/"adjustments":"Bellows"/gu) ?? [];
    assert.equal(named.length, 1, 'only the delta Bellows moved names it');
  });

  it('says the contributions are not applied, and names no counter they moved', async () => {
    const world = ironworks();
    const draft = await draftOf(world, 'iw-r-longsword');
    const option = draft.steps[0].ingredientSets[0].ingredientGroups[0].options.find(
      (entry) => entry.match?.type === 'component'
    );
    world.system.iterative.componentRules = [
      {
        componentId: option.match.componentId,
        rules: [{ id: 'warmth', counterId: 'heat', op: 'add', amount: '2', per: 'unit' }],
      },
    ];
    await running('iw-r-longsword', { world });
    const callout = $('[data-iterative-preview-contributions-skipped]');
    assert.ok(mentions(callout.textContent, `${PREVIEW}.ContributionsSkipped`));
    assert.ok(!$('[data-iterative-preview-started]'), 'no Started with line');
  });

  it('says it for a single-step recipe too', async () => {
    const world = ironworks();
    const draft = await draftOf(world, 'iw-r-spear');
    const sets = draft.ingredientSets ?? draft.steps?.[0]?.ingredientSets;
    const option = sets[0].ingredientGroups[0].options.find(
      (entry) => entry.match?.type === 'component'
    );
    world.system.iterative.componentRules = [
      {
        componentId: option.match.componentId,
        rules: [{ id: 'warmth', counterId: 'heat', op: 'add', amount: '2', per: 'unit' }],
      },
    ];
    await running('iw-r-spear', { world });
    assert.ok(Boolean($('[data-iterative-preview-contributions-skipped]')));
  });

  it('draws no callout while no consumed component has rules', async () => {
    await running('iw-r-longsword');
    assert.ok(!$('[data-iterative-preview-contributions-skipped]'));
  });
});

describe('the Requirements row through the tab', () => {
  const START = '[data-iterative-preview-start]';
  const rowOf = (id) => $(`[data-iterative-preview-requirement="${id}"]`);
  const requiring = (draft) => {
    draft.iterative = { ...draft.iterative, prerequisiteIds: ['steady', 'guild'] };
  };
  /** Steady hand at 2, which Brenna's strength meets, and Guild crafter, which only Guild is. */
  const LIBRARY = [{ ...STEADY_HAND, value: 2 }, GUILD];
  const GUILD_PC = { ...GUILD_ACTOR, type: 'character', img: '' };

  beforeEach(() => {
    const roster = [BRENNA, GUILD_PC];
    globalThis.game.actors = {
      contents: roster,
      get: (id) => roster.find((entry) => entry.id === id) ?? null,
    };
  });

  const open = (extra = {}) =>
    openPreview('iw-r-longsword', {
      edit: requiring,
      prerequisites: LIBRARY,
      controller: countedController().controller,
      ...extra,
    });

  it('reads None with no requirement', async () => {
    await openPreview('iw-r-longsword', { prerequisites: LIBRARY });
    const none = $('[data-iterative-preview-requirements="none"]');
    assert.equal(none?.textContent.trim(), rendered(`${PREVIEW}.RequirementsNone`));
    assert.ok(Boolean(dom.target.querySelector(CASE('requirements-none'))));
  });

  it('judges each row on the character’s live roll data, as a met or unmet chip', async () => {
    await open();
    assert.equal(rowOf('steady').getAttribute('data-met'), 'true');
    assert.ok(rowOf('steady').matches('.manager-chip.is-positive'));
    assert.equal(rowOf('guild').getAttribute('data-met'), 'false');
    assert.ok(rowOf('guild').matches('.manager-chip.is-danger'));
    assert.ok(!$('[data-iterative-preview-treat]'), 'there is no Treat as met');
    assert.ok(Boolean(dom.target.querySelector(CASE('requirements'))));
  });

  it('warns over an enabled Start of what the character lacks, and starts anyway', async () => {
    await open();
    assert.equal($(START).getAttribute('aria-disabled'), null, 'Start is never blocked');
    const warning = $('[data-iterative-preview-requirements-warning]');
    assert.ok(mentions(warning.textContent, `${PREVIEW}.RequirementsWarning`));
    assert.ok(
      warning.textContent.includes(
        rendered(`${PREVIEW}.RequirementsWarningDetail`, {
          name: BRENNA.name,
          requirements: GUILD.name,
        })
      ),
      warning.textContent
    );
    assert.doesNotMatch(warning.textContent, /Steady hand/u, 'a met requirement is not named');
    assert.ok(Boolean(dom.target.querySelector(CASE('requirements-warning'))));
    await click($(START), 'Start');
    assert.equal(hook('phase'), 'running');
    assert.ok(Boolean(rowOf('guild')), 'the rows stay while running');
    assert.ok(!$('[data-iterative-preview-requirements-warning]'), 'the warning leaves with Start');
  });

  it('starts the controller on an unmet requirement', async () => {
    const { controller } = countedController();
    await open({ controller });
    assert.equal(controller.start(), false, 'Start is not refused');
    assert.equal(controller.dryRun.phase, 'running');
  });

  it('names the prerequisite a card needs on the running face', async () => {
    const world = ironworks();
    const stoke = world.system.iterative.actions.find((entry) => entry.id === 'stoke');
    stoke.prerequisiteIds = ['guild'];
    // The run's terms resolve an action's prerequisites through the seeded world library.
    const store = {
      isSeeded: () => true,
      listCharacterPrerequisites: () => LIBRARY,
      listModifiers: () => [],
    };
    globalThis.game.fabricate = { getCharacterLibrariesStore: () => store };
    const { controller } = countedController();
    try {
      await openPreview('iw-r-longsword', { world, prerequisites: LIBRARY, controller });
      await click($(START), 'Start');
    } finally {
      delete globalThis.game.fabricate;
    }
    const card = $('[data-iterative-action="stoke"]');
    assert.equal(card.getAttribute('data-iterative-card-note'), 'prerequisite');
    // The journal's own note, not the refusal sentence.
    assert.ok(
      card.textContent.includes(rendered(`${JOURNAL}.Card.Needs`, { needs: GUILD.name })),
      'the journal’s own note, not the refusal sentence'
    );
    assert.equal(card.getAttribute('data-iterative-card-state'), 'disabled');
    assert.ok(Boolean(dom.target.querySelector(CASE('prerequisite-card'))));
  });

  it('reads each row’s verdict to assistive technology, inside a labelled group', async () => {
    await open();
    const group = $('[data-iterative-preview-requirements]');
    assert.equal(group.getAttribute('role'), 'group');
    const label = document.querySelector(`[id="${group.getAttribute('aria-labelledby')}"]`);
    assert.equal(label?.textContent.trim(), rendered(`${PREVIEW}.Requirements`));
    const verdict = (id) => rowOf(id).querySelector('[data-prerequisite-verdict]');
    assert.equal(verdict('steady').textContent, `, ${rendered(`${PREVIEW}.RequirementMet`)}`);
    assert.equal(verdict('guild').textContent, `, ${rendered(`${PREVIEW}.RequirementUnmet`)}`);
    assert.ok(verdict('guild').classList.contains('visually-hidden'));
  });

  it('reads a requirement list that is not a list as a fault, not None', async () => {
    await openPreview('iw-r-longsword', {
      edit: (draft) => {
        draft.iterative = { ...draft.iterative, prerequisiteIds: 'guild' };
      },
      prerequisites: LIBRARY,
      controller: countedController().controller,
    });
    const fault = $('[data-iterative-preview-requirements="fault"]');
    assert.equal(
      fault?.textContent.trim(),
      rendered('FABRICATE.Admin.Manager.Recipe.Iterative.RequirementsInvalid')
    );
    assert.ok(!$('[data-iterative-preview-requirements="none"]'));
  });

  it('re-judges the rows when the character changes', async () => {
    await open();
    await chooseCharacter(GUILD_PC.id);
    assert.equal(rowOf('guild').getAttribute('data-met'), 'true', 'Guild is a guild crafter');
    assert.ok(!$('[data-iterative-preview-requirements-warning]'), 'nothing left to warn of');
    await chooseCharacter(BRENNA.id);
    assert.equal(rowOf('guild').getAttribute('data-met'), 'false');
    assert.ok(Boolean($('[data-iterative-preview-requirements-warning]')));
  });

  it('keeps the rows on step 2, which warns of nothing', async () => {
    await open();
    await click($(START), 'Start');
    await press(...HAMMER_HIT);
    await press(...HAMMER_HIT);
    await click($('[data-iterative-preview-next]'), 'Next');
    assert.deepEqual([hook('step'), hook('phase')], ['1', 'ready']);
    assert.ok(Boolean(dom.target.querySelector(CASE('requirements-later-step'))));
    assert.equal(rowOf('guild').getAttribute('data-met'), 'false', 'the row still reads unmet');
    assert.ok(!$('[data-iterative-preview-requirements-warning]'), 'only step 1 warns');
    assert.equal($(START).getAttribute('aria-disabled'), null, 'step 2 is never blocked');
    await click($(START), 'Start');
    assert.equal(hook('phase'), 'running');
  });
});

describe('the requirements lab world', () => {
  /**
   * The `previewRequirements` frame's world as the View Lab seeds it: the lab's own characters,
   * whose items point back at them, shaped and given the world library through the store.
   */
  async function requirementsWorld() {
    const world = ironworks('workpiece', 'previewRequirements');
    const actorList = buildLabActors(buildLabContent());
    let library = [];
    const store = {
      saveCharacterPrerequisites: async (list) => {
        library = list;
      },
    };
    const lab = { actorList, fabricate: { characterLibrariesStore: store } };
    await seedIterativeRequirements(lab, { iterativeRecipes: 'previewRequirements' });
    const characters = actorList.filter((actor) => actor.type === 'character');
    globalThis.game.actors = {
      contents: characters,
      get: (id) => characters.find((actor) => actor.id === id) ?? null,
    };
    return { world, library };
  }

  it('mounts the Preview over the lab characters and judges Idrin unmet, through a press', async () => {
    const { world, library } = await requirementsWorld();
    const { controller } = countedController();
    await openPreview('iw-r-longsword', { world, prerequisites: library, controller });
    assert.ok(Boolean($('[data-iterative-preview-character]')), 'the Setup card drew');
    await chooseCharacter('lab-actor-idrin');
    const guild = $('[data-iterative-preview-requirement="lab-guild-crafter"]');
    assert.equal(guild?.getAttribute('data-met'), 'false', 'Idrin is no guild crafter');
    assert.ok(Boolean(dom.target.querySelector(CASE('requirements'))));
    assert.match($('[data-iterative-preview-requirements-warning]').textContent, /Guild crafter/u);
    await click($('[data-iterative-preview-start]'), 'Start');
    assert.equal(hook('phase'), 'running');
    await press('stoke');
    assert.ok(Boolean($('[data-iterative-preview-last="result"]')), 'a press resolved');
  });
});
