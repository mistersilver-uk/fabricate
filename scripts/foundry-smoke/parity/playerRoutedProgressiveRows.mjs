/**
 * A Routed and a Progressive task on the real dnd5e player page, each written to the stored world
 * and put back after it is recorded. GA121: a Routed task whose relative check reads DC 23 and a
 * formula the character's sheet resolves: its row reads "DC 23", its inspector draws the check card
 * with the resolved formula and one tier per outcome with its yields; in a blind place where it is
 * undiscovered, beside the place's one opaque attempt, the whole player app names neither the DC
 * nor a tier, and revealing it there, the control, shows them. GA122: a Progressive task's row reads
 * "Thresholds", and its inspector draws the check card, then Requirements, then Award steps, the
 * card claiming no chance and naming no target. GA123: a Progressive check summed under its total,
 * which the start gate refuses before any roll: the task is listed blocked with that reason, a
 * player's forced start is refused with the gate's code and spends nothing, stamina on and the
 * task's cost above 0; a summed-over check, the control, lists it attemptable.
 */

import { restoring, seeded, SPEC } from './gatheringNav.mjs';
import { closeApplication, openPlayerApp, PLAYER_APP, PLAYER_SIZE } from './nav.mjs';
import { reopenOnPlace, ROW } from './playerModeFactRows.mjs';
import { captureStored, restoreStored } from './routedTierIdsRow.mjs';
import { expectFacts, expectState } from './rowState.mjs';
import { spentState } from './upgradeProbes.mjs';

const TASK = 'parity-gather-moss';
const DETAIL = `${PLAYER_APP} [data-gathering-task-detail][data-detail-task-id="${TASK}"]`;
const ROW_CHECK = 'FABRICATE.App.Gathering.RowCheck.';
// A DC no other part of the page shows, and tier names nothing else on it carries.
const DC = 23;
const FORMULA = '1d20 + @abilities.wis.mod';
const TIERS = Object.freeze([
  { id: 'ga121-wither', name: 'Withered Patch', dc: -5, success: false },
  { id: 'ga121-tuft', name: 'Thick Tuft', dc: 0, success: true },
  { id: 'ga121-carpet', name: 'Velvet Carpet', dc: 5, success: true },
]);
const BLIND = Object.freeze({ id: 'parity-blind-ga121', name: 'Mistfen Hollow' });

/**
 * In-page: store `systemId` in `mode` with `check` merged into its gathering check, `taskId` given
 * `sets` (each `{ id, ids }`, set `i` awarding the system's `i`-th component, of difficulty 5),
 * `stamina` its cost with stamina on, and, with `blind`, a blind place over the task, whose
 * reveal the slice's rules honour: the default reveal policy, never, lists no reveal at all.
 */
export async function storePlayerCheckWorld({
  systemId,
  taskId,
  mode,
  check,
  sets,
  stamina,
  blind,
}) {
  const systems = JSON.parse(JSON.stringify(game.settings.get('fabricate', 'craftingSystems')));
  const system = systems.find((entry) => entry.id === systemId);
  system.gatheringCraftingCheck = { ...system.gatheringCraftingCheck, enabled: true, ...check };
  system.components = system.components.map((component) => ({ ...component, difficulty: 5 }));
  await game.settings.set('fabricate', 'craftingSystems', systems);
  const config = JSON.parse(JSON.stringify(game.settings.get('fabricate', 'gatheringConfig')));
  const slice = config.systems[systemId];
  slice.resolutionMode = mode;
  const task = slice.tasks.find((entry) => entry.id === taskId);
  task.enabled = true;
  task.resultGroups = sets.map((set, index) => ({
    id: set.id,
    name: set.id,
    ...(set.ids && { checkOutcomeIds: set.ids }),
    results: [{ id: `${set.id}-result`, componentId: system.components[index].id, quantity: 1 }],
  }));
  if (blind) slice.rules = { ...slice.rules, revealPolicy: 'onSuccess' };
  if (stamina) {
    slice.economy = { ...slice.economy, stamina: { ...slice.economy?.stamina, enabled: true } };
    task.staminaCost = stamina;
  }
  await game.settings.set('fabricate', 'gatheringConfig', config);
  if (blind) {
    await game.fabricate.getGatheringEnvironmentStore().create({
      id: blind.id,
      craftingSystemId: systemId,
      name: blind.name,
      description: `${blind.name}, for the blind Routed row.`,
      img: 'icons/magic/nature/tree-spirit-green.webp',
      enabled: true,
      selectionMode: 'blind',
      compositionMode: 'manual',
      enabledTaskIds: [taskId],
      enabledEventIds: [],
    });
  }
  return system.components.slice(0, sets.length).map((component) => component.name);
}

/** In-page: the player app's facts for `row` and `detail`, with `keys` localized and `formats`
 *  (`[key, data]`) formatted in the page's own language. */
export function playerCheckFacts({ app, row, detail, keys = [], formats = [] }) {
  const text = (node) => (node?.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
  const root = document.querySelector(detail);
  const card = root?.querySelector('[data-gathering-check-card]');
  const formula = card?.querySelector('[data-check-formula]');
  const at = (selector) => root?.querySelector(selector) ?? null;
  const before = (left, right) =>
    Boolean(
      left && right && left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING
    );
  return {
    whole: text(document.querySelector(app)),
    opaque: document.querySelector(`${app} [data-gathering-blind-attempt]`) !== null,
    rowFound: document.querySelector(row) !== null,
    attemptable: document.querySelector(row)?.dataset.attemptable ?? null,
    strip: text(document.querySelector(`${row} [data-gathering-check-value]`)),
    card: card?.dataset.gatheringCheckCard ?? null,
    dc: text(card?.querySelector('[data-check-dc]')),
    target: card?.querySelector('[data-check-target], [data-check-successes-needed]') != null,
    resolved: formula?.dataset.checkFormulaResolved ?? null,
    tiers: [...(root?.querySelectorAll('[data-outcome-tier]') ?? [])].map((tier) => ({
      id: tier.dataset.outcomeTier,
      yields: [...tier.querySelectorAll('[data-outcome-yield]')].map(text),
    })),
    chance:
      at('[data-gathering-success]') !== null ||
      at('[role="meter"]') !== null ||
      /\d\s?%/.test(text(card)),
    ordered:
      before(at('[data-gathering-check-card]'), at('[data-gathering-details]')) &&
      before(at('[data-gathering-details]'), at('[data-gathering-award-steps]')),
    reasons: text(at('[data-gathering-details]')),
    labels: keys.map((key) => game.i18n.localize(key)),
    formatted: formats.map(([key, data]) => game.i18n.format(key, data)),
  };
}

/** In-page: whether the stored slice runs stamina and `taskId` costs more than 0. */
export function staminaFacts({ systemId, taskId }) {
  const slice = game.settings.get('fabricate', 'gatheringConfig').systems[systemId];
  const task = slice.tasks.find((entry) => entry.id === taskId);
  return { on: slice.economy?.stamina?.enabled === true, cost: Number(task?.staminaCost) || 0 };
}

/** In-page: reveal `taskId` in `environmentId` to `actorId`, as a GM does. */
export function revealToActor({ actorId, environmentId, taskId }) {
  return game.fabricate.revealGatheringTask({
    actor: game.actors.get(actorId),
    environmentId,
    taskId,
    scope: 'actor',
  });
}

/** In-page: clear the reveal `revealToActor` made, then delete the blind place. */
export async function forgetBlindPlace({ actorId, environmentId, taskId }) {
  const actor = game.actors.get(actorId);
  await game.fabricate.clearGatheringTaskReveal({ actor, environmentId, taskId, scope: 'actor' });
  await game.fabricate.getGatheringEnvironmentStore().delete(environmentId);
}

/** In-page: the system's progressive check with `evaluation`, the rest as stored. */
export async function storeProgressiveEvaluation({ systemId, evaluation }) {
  const manager = game.fabricate.getCraftingSystemManager();
  const check = manager.getSystem(systemId).gatheringCraftingCheck;
  const progressive = { ...check.progressive, evaluation };
  await manager.updateSystem(systemId, { gatheringCraftingCheck: { ...check, progressive } });
}

/** One player row over the world `write` stores; everything stored is put back after it. */
function playerCheckRow(id, { write, read }) {
  return {
    id,
    app: 'player',
    async drive(c) {
      const { systemId } = await seeded(c);
      const stored = await c.gm.evaluate(captureStored);
      const after = async () => {
        try {
          await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
        } finally {
          if (write.blind) {
            await c.gm.evaluate(forgetBlindPlace, {
              actorId: c.ids.actorId,
              environmentId: write.blind.id,
              taskId: TASK,
            });
          }
          await c.gm.evaluate(restoreStored, { stored });
        }
      };
      return restoring(c, after, async () => {
        const names = await c.gm.evaluate(storePlayerCheckWorld, {
          systemId,
          taskId: TASK,
          ...write,
        });
        const note = await read(c, { systemId, names });
        return { page: c.player, root: PLAYER_APP, size: PLAYER_SIZE, note };
      });
    },
  };
}

/** Open the listed task's inspector. */
async function inspectTask(c) {
  await c.player
    .locator(`${ROW(TASK)} .gathering-task-summary`)
    .first()
    .click();
  await expectState(c.player, `${DETAIL} [data-gathering-check-card]`, 'the check card');
}

/** Reopen on the seeded place and open the task's inspector. */
async function openTask(c) {
  await reopenOnPlace(c);
  await inspectTask(c);
}

/** Reopen on `place` and wait for what it lists. */
async function openPlace(c, place, selector, what) {
  await c.player.evaluate(closeApplication, { id: PLAYER_APP.slice(1) });
  await openPlayerApp(c.player, c.ids.actorId, 'gathering');
  const card = `${PLAYER_APP} .gathering-env-card[data-environment-id="${place}"]`;
  await expectState(c.player, card, 'the blind place');
  await c.player.locator(card).first().click();
  await expectState(c.player, selector, what);
}

const routedRow = playerCheckRow('GA121', {
  write: {
    mode: 'routed',
    check: {
      failureResultPolicy: 'perRecord',
      routed: { type: 'relative', rollFormula: FORMULA, dc: DC, relativeOutcomes: TIERS },
    },
    sets: TIERS.map((tier) => ({ id: `${tier.id}-set`, ids: [tier.id] })),
    blind: BLIND,
  },
  async read(c, { names }) {
    const formats = [[`${ROW_CHECK}Dc`, { dc: DC }]];
    await openTask(c);
    const shown = await c.player.evaluate(playerCheckFacts, {
      app: PLAYER_APP,
      row: ROW(TASK),
      detail: DETAIL,
      formats,
    });
    await openPlace(c, BLIND.id, `${PLAYER_APP} [data-gathering-blind-attempt]`, 'the opaque row');
    const hidden = await c.player.evaluate(playerCheckFacts, {
      app: PLAYER_APP,
      row: ROW(TASK),
      detail: DETAIL,
    });
    await c.gm.evaluate(revealToActor, {
      actorId: c.ids.actorId,
      environmentId: BLIND.id,
      taskId: TASK,
    });
    await openPlace(c, BLIND.id, ROW(TASK), 'the revealed task row');
    await inspectTask(c);
    const revealed = await c.player.evaluate(playerCheckFacts, {
      app: PLAYER_APP,
      row: ROW(TASK),
      detail: DETAIL,
      formats,
    });
    const tierNames = TIERS.map((tier) => tier.name);
    const [dcWords] = shown.formatted;
    return expectFacts(
      {
        shown,
        hidden: { ...hidden, whole: undefined },
        revealed: { ...revealed, whole: undefined },
        names,
      },
      {
        'the row reads the DC': shown.strip === dcWords,
        'the check card names the DC': shown.card === 'rolls' && shown.dc.includes(String(DC)),
        'the formula is resolved for the character':
          Boolean(shown.resolved) && shown.resolved !== FORMULA,
        'one tier per outcome, in order':
          shown.tiers.map((tier) => tier.id).join(',') === TIERS.map((tier) => tier.id).join(','),
        'each outcome yields its own set': shown.tiers.every(
          (tier, index) => tier.yields.length === 1 && tier.yields[0].includes(names[index])
        ),
        'the blind place draws its opaque attempt': hidden.opaque && !hidden.rowFound,
        'the blind page names neither the DC nor a tier':
          !hidden.whole.includes(dcWords) &&
          tierNames.every((name) => !hidden.whole.includes(name)),
        'the control: revealed there, the task reads its DC': revealed.strip === dcWords,
        'the control: revealed there, it names every tier':
          revealed.tiers.map((tier) => tier.id).join(',') ===
            TIERS.map((tier) => tier.id).join(',') &&
          tierNames.every((name) => revealed.whole.includes(name)),
        'the control: revealed there, the formula is resolved':
          Boolean(revealed.resolved) && revealed.resolved !== FORMULA,
      },
      'the Routed task on the player page'
    );
  },
});

const progressiveRow = playerCheckRow('GA122', {
  write: {
    mode: 'progressive',
    check: { progressive: { rollFormula: FORMULA } },
    sets: [{ id: 'ga122-steps' }],
  },
  async read(c) {
    await openTask(c);
    await expectState(c.player, `${DETAIL} [data-gathering-award-steps]`, 'the award steps');
    const facts = await c.player.evaluate(playerCheckFacts, {
      app: PLAYER_APP,
      row: ROW(TASK),
      detail: DETAIL,
      keys: [`${ROW_CHECK}Thresholds`],
    });
    return expectFacts(
      facts,
      {
        'the row reads Thresholds': facts.strip === facts.labels[0],
        'the check card, then Requirements, then Award steps':
          facts.card === 'rolls' && facts.ordered,
        'the card claims no chance': facts.chance === false,
        'the card names no target': facts.dc === '' && facts.target === false,
      },
      'the Progressive task on the player page'
    );
  },
});

const refusedRow = playerCheckRow('GA123', {
  write: {
    mode: 'progressive',
    check: {
      progressive: { rollFormula: '1d20', evaluation: { product: 'sum', direction: 'under' } },
    },
    sets: [{ id: 'ga123-steps' }],
    stamina: 2,
  },
  async read(c, { systemId }) {
    const where = { actorId: c.ids.actorId, environmentId: SPEC.environmentId };
    const stamina = await c.gm.evaluate(staminaFacts, { systemId, taskId: TASK });
    await openTask(c);
    const listed = await c.player.evaluate(playerCheckFacts, {
      app: PLAYER_APP,
      row: ROW(TASK),
      detail: DETAIL,
      keys: ['FABRICATE.App.Gathering.Detail.ProgressiveCheckRefusedDetail'],
      formats: [['FABRICATE.Check.TargetRefusal.ProgressiveUnder', { label: 'Gathering' }]],
    });
    const before = await c.gm.evaluate(spentState, where);
    const refusal = await c.player.evaluate(
      ({ actorId, environmentId, taskId }) =>
        game.fabricate
          .startGatheringAttempt({ rememberedActorId: actorId, environmentId, taskId })
          .then((started) => ({
            accepted: started?.accepted === true,
            code: started?.blockedReasons?.[0]?.code ?? null,
            errors: (started?.blockedReasons?.[0]?.data?.errors ?? []).map((error) =>
              String(error?.message ?? error)
            ),
          })),
      { ...where, taskId: TASK }
    );
    const spent = await c.gm.evaluate(spentState, where);
    await c.gm.evaluate(storeProgressiveEvaluation, {
      systemId,
      evaluation: { product: 'sum', direction: 'over' },
    });
    await openTask(c);
    const control = await c.player.evaluate(playerCheckFacts, {
      app: PLAYER_APP,
      row: ROW(TASK),
      detail: DETAIL,
    });
    return expectFacts(
      { stamina, listed: { ...listed, whole: undefined }, refusal, control: control.attemptable },
      {
        'stamina is on and the task costs above 0': stamina.on && stamina.cost > 0,
        'the task is listed blocked': listed.attemptable === 'false',
        "the listed reason is the player's summed roll-under sentence": listed.reasons.includes(
          listed.labels[0]
        ),
        'a forced start is refused by the gate': refusal.accepted === false,
        "the refusal is the gate's code, with the summed roll-under rule":
          refusal.code === 'TASK_MISCONFIGURED' &&
          refusal.errors.length === 1 &&
          refusal.errors[0] === listed.formatted[0],
        'nothing is spent: stamina, nodes, runs and chat': spent === before,
        'the control: a summed-over check lists it attemptable': control.attemptable === 'true',
      },
      'the refused Progressive check on the player page'
    );
  },
});

export const PLAYER_ROUTED_PROGRESSIVE_ROWS = Object.freeze([
  routedRow,
  progressiveRow,
  refusedRow,
]);
