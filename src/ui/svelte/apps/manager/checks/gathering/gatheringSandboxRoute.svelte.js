/**
 * The Checks rail's gathering sandbox state: the chosen task and place, and the one attempt last
 * rolled. A result describes one (task, place, actor, staged check, mode), so a move of any of
 * them drops it. The roll is the manager service's `runGatheringSandbox`, the engine's own attempt.
 */
import { forcedEventReach } from './gatheringDraftSlots.js';
import {
  sandboxChoices,
  sandboxOrder,
  sandboxReadout,
  sandboxRecord,
  sandboxRules,
  sandboxSystem,
} from './gatheringSandboxModel.js';

/** A roll the route refuses itself, held as the engine's refusals are. */
const refused = (refusal, message = null) => ({ refusal, message });

/**
 * @param {object} inputs The checks route model's inputs: `services`, `selectedSystem`,
 *   `gatheringTasks`, `environments`, `gatheringConfig`, `components`, `gatheringResolutionMode`.
 * @param {() => object} stagedSlots The staged gathering slots, for {@link sandboxSystem}.
 */
export function createGatheringSandboxRoute(inputs, stagedSlots) {
  let taskId = $state('');
  let environmentId = $state('');
  let rolling = $state(false);
  // Replaced whole, never edited: the attempt's Maps and documents need no deep proxy.
  let held = $state.raw(null);

  const choices = $derived(
    sandboxChoices({
      tasks: inputs.gatheringTasks?.() ?? [],
      environments: inputs.environments?.() ?? [],
      systemId: inputs.selectedSystem?.()?.id,
      taskId,
      environmentId,
    })
  );
  const system = $derived(sandboxSystem(inputs.selectedSystem?.(), stagedSlots()));
  const rules = $derived(sandboxRules(stagedSlots()));
  const mode = $derived(inputs.gatheringResolutionMode?.() ?? null);
  const slot = $derived(system.gatheringCraftingCheck[mode]);
  const components = $derived(inputs.components?.() ?? []);
  const signature = $derived(
    JSON.stringify([
      choices.task?.id,
      choices.place?.id,
      mode,
      system.gatheringCraftingCheck,
      rules,
    ])
  );
  const heldFor = (actorId) =>
    held?.signature === signature && held.actorId === actorId ? held.value : null;

  return {
    get choices() {
      return choices;
    },
    get rolling() {
      return rolling;
    },
    /** The chosen task's difficulty as the Preview-as record, for the DC the card and odds read. */
    get record() {
      return sandboxRecord(slot, choices.task, mode);
    },
    /** A Progressive task's own order, the one its attempt spends; none in any other mode. */
    get order() {
      return mode === 'progressive' ? sandboxOrder(choices.task, components) : null;
    },
    chooseTask(id) {
      taskId = id;
    },
    chooseEnvironment(id) {
      environmentId = id;
    },
    /** The held attempt, while it still describes the choices, the check and `actorId`. */
    resultFor: heldFor,
    /** The route's Outcome preview `readout` as the held attempt for `actorId` restates it. */
    readout: (readout, actorId) =>
      sandboxReadout(heldFor(actorId), {
        preview: readout,
        mode,
        slot,
        events: forcedEventReach(inputs).events,
        components,
        place: choices.place,
      }),
    /**
     * Roll one attempt for `actor`. A refusal or a throw is held as a refusal, so the rail says
     * why; a cancelled roll leaves the rail as it was. A result whose inputs moved is never held.
     */
    async roll(actor, actorId) {
      if (rolling) return;
      const rolledFor = signature;
      const hold = (value) => {
        if (rolledFor === signature) held = { signature: rolledFor, actorId, value };
      };
      const run = inputs.services?.()?.runGatheringSandbox;
      if (!choices.task) return hold(refused('task'));
      if (typeof run !== 'function') return hold(refused('engine'));
      rolling = true;
      try {
        const value = await run({
          system: $state.snapshot(system),
          environmentId: choices.place?.id ?? null,
          taskId: choices.task.id,
          mode,
          actor,
          rules,
        });
        if (value?.refusal !== 'cancelled') hold(value);
      } catch (error) {
        hold(refused('error', error?.message ?? null));
      } finally {
        rolling = false;
      }
    },
  };
}
