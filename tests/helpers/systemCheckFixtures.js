/** A crafting system, a fake dice engine and the leaf seam bag the System Check suites share. */

import { runFormulaPassFail, runFormulaRouted } from '../../src/systems/checkRoll.js';
import { COMPANION_CALL_SITES } from '../../src/systems/companionContract.js';
import { rollSystemCheck } from '../../src/systems/companionSystemCheck.js';
import { buildInteractiveRollOptions } from '../../src/ui/svelte/apps/crafting/rollPrompt.js';

export const ACTOR = { id: 'actor-1', name: 'Idrin', getRollData: () => ({ skill: 14 }) };

/** Each posted roll's message options and its message data, in posting order. */
export const posts = [];
export const messages = [];

/**
 * A `globalThis.Roll` whose every roll totals `total`, recording each formula it built with its
 * roll data substituted, and what it posted.
 */
export function installRoll(total = 12) {
  const built = [];
  class FakeRoll {
    constructor(formula, data) {
      built.push(data ? FakeRoll.replaceFormulaData(formula, data) : String(formula));
      this.formula = formula;
      this.total = total;
      this.dice = [{ number: 1, faces: 20, total, results: [{ result: total, active: true }] }];
    }
    async evaluate() {
      return this;
    }
    async toMessage(messageData, options) {
      posts.push(options);
      messages.push(messageData);
      return { id: 'msg' };
    }
    static validate() {
      return true;
    }
  }
  FakeRoll.replaceFormulaData = (formula, data) =>
    String(formula).replaceAll(/@([\w.]+)/g, (_match, key) => String(data?.[key] ?? 0));
  Object.assign(globalThis, { Roll: FakeRoll });
  return built;
}

/** Chat and the client's own roll mode; `v14` installs the V14 `applyMode` applier. */
export function installClient({ rollMode = 'blindroll', v14 = false } = {}) {
  posts.length = 0;
  messages.length = 0;
  Object.assign(globalThis, {
    ChatMessage: {
      create: async () => ({ id: 'msg' }),
      getSpeaker: ({ actor } = {}) => ({ alias: actor?.name ?? '' }),
      ...(v14 && { applyMode: () => {} }),
    },
    game: { settings: { get: () => rollMode }, i18n: { localize: (key) => key } },
  });
}

export const MODIFIERS = Object.freeze([
  { id: 'm-keen', label: 'Keen', expression: '2' },
  { id: 'm-steady', label: 'Steady', expression: '1', min: 0, max: 3 },
  { id: 'm-unmarked', label: 'Unmarked', expression: '5' },
]);

export const TIERS = Object.freeze([
  { id: 't-pass', name: 'Pass', success: true, dc: 0 },
  { id: 't-great', name: 'Great', success: true, dc: 5 },
]);

/**
 * A crafting system whose crafting `slot` (simple or routed) carries `check`; `salvage` and
 * `gathering` merge into those activities' own check records.
 */
export function makeSystem({
  mode = 'simple',
  check = {},
  policy = 'addAll',
  marked,
  salvage = {},
  gathering = {},
} = {}) {
  return {
    id: 'sys-1',
    resolutionMode: mode,
    modifiers: MODIFIERS,
    craftingCheck: {
      defaultModifierPolicy: policy,
      defaultModifierIds: marked ?? ['m-keen', 'm-steady'],
      simple: { rollFormula: '1d20', dc: 10, ...check },
      routed: {
        rollFormula: '1d20',
        dc: 10,
        type: 'relative',
        relativeOutcomes: TIERS,
        ...check,
      },
      progressive: { rollFormula: '1d20' },
    },
    salvageResolutionMode: 'progressive',
    salvageCraftingCheck: { progressive: { rollFormula: '1d20' }, ...salvage },
    gatheringCraftingCheck: {
      routed: { rollFormula: '1d20', dc: 10, relativeOutcomes: TIERS },
      ...gathering,
    },
  };
}

/** The leaf's seam bag over `system`; `runner` replaces both runners with a recording stub. */
export function makeSeams({
  system = makeSystem(),
  isGm = true,
  elected = true,
  prompt,
  runner,
  gatheringMode = 'routed',
  gatheringCheckEnabled = true,
  librariesStore = null,
} = {}) {
  const calls = { prompt: 0, inputs: [] };
  const record = (run) => (input) => {
    calls.inputs.push(input);
    return (runner ?? run)(input);
  };
  return {
    calls,
    seams: {
      isGm,
      isElectedExecutor: () => elected,
      hasDiceEngine: () => typeof globalThis.Roll === 'function',
      localize: (_key, fallback) => fallback,
      prompt:
        prompt ??
        (async () => {
          calls.prompt += 1;
          return { confirmed: true };
        }),
      buildRollOptions: buildInteractiveRollOptions,
      runPassFail: record(runFormulaPassFail),
      runRouted: record(runFormulaRouted),
      resolveSystem: (id) => (id === system.id ? system : null),
      readGatheringResolution: () => ({ mode: gatheringMode, checkEnabled: gatheringCheckEnabled }),
      librariesStore,
    },
  };
}

/** `rollSystemCheck` for the default actor on `gmAction` against `sys-1`'s crafting slot. */
export const roll = (request, { seams }) =>
  rollSystemCheck(
    {
      actor: ACTOR,
      callSite: COMPANION_CALL_SITES.gmAction,
      systemId: 'sys-1',
      checkKind: 'crafting',
      ...request,
    },
    seams
  );

/** A recording runner answering a pass, for the tests that read only what reached it. */
export const STUB_RUNNER = () => ({ success: true, outcome: 'pass', value: 1, data: { total: 1 } });
