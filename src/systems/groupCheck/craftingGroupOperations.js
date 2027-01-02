/**
 * The crafting Journal operations an Open Group Check adds (`data-models/spec.md` § Group Check
 * Commands): the host-run lookup of a `contribute` or `decline`, the group authorizer, the group
 * roll's description, and the contribute and decline writes. Every other command reaches the
 * wrapped operations unchanged.
 */
import { cloneJson } from '../../utils/scalars.js';
import { prePlanRefusal } from '../iterative/iterativeRefusals.js';

import { groupContribution } from './craftingGroupContribution.js';
import { groupCommandRefusal } from './groupAuthorizer.js';
import {
  GROUP_COMMAND_ACTIONS,
  GROUP_COMMAND_REFUSALS,
  addressedAcrossRuns,
  groupBoundOperation,
  groupRefusal,
  parseContributionKey,
} from './groupCommandGuard.js';
import { describeGroupRoll } from './groupDescribe.js';
import { modifierHelpAmount, modifierHelpContribution } from './groupModifierHelp.js';
import { normalizeOpenGroupCheck } from './openCheck.js';
import { isCheckComplete } from './openCheckRules.js';

/**
 * What the slice that opens and finishes checks fills. `openGroup` and `finish` take the command
 * and answer its reply; `afterCompletingRoll` takes `{ command, reply, run, starter }` once the
 * roll that completes a check is recorded, and answers the reply.
 */
export const CRAFTING_GROUP_SEAMS = Object.freeze({
  openGroup: () => groupRefusal('unsupported-operation'),
  finish: () => groupRefusal('unsupported-operation'),
  afterCompletingRoll: ({ reply }) => reply,
});

const AUTHORIZED_ACTIONS = new Set(GROUP_COMMAND_ACTIONS.filter((a) => a !== 'openGroup'));

/** Whether `parsed` is help given by modifier under `settings`, which takes no roll. */
const byModifier = (settings, parsed) =>
  parsed?.role === 'help' && settings?.help?.method === 'modifier';

/** The host reads of a group command: its host run, its refusal under the rules, and its own host. */
function groupHostReader(deps) {
  /** The host actor a cross-run command names, and its run re-read now. */
  async function hostOf(request) {
    const starter = await Promise.resolve()
      .then(() => deps.resolveUuid(request.payload?.host?.actorUuid))
      .catch(() => null);
    const manager = deps.runManager();
    if (starter) manager?.invalidateCache?.(starter.id);
    const run = starter ? (manager?.getRun?.(starter, request.runId) ?? null) : null;
    const runActive = Boolean(run && manager?.getActiveRun?.(starter, request.runId));
    return { starter, run, runActive };
  }

  async function refusalOf(action, { actor, payload, request }, host) {
    const { starter, run, runActive } = host ?? (await hostOf(request));
    return groupCommandRefusal({
      action,
      payload,
      actor,
      starter,
      run,
      runActive,
      actors: deps.listActors(),
      parties: deps.listParties(),
      now: deps.worldTime(),
    });
  }

  /** The host facts a command addressed to the host actor itself reads. */
  const ownHost = ({ actor, run }) => ({
    starter: actor,
    run,
    runActive: Boolean(deps.runManager()?.getActiveRun?.(actor, run?.id)),
  });

  return { hostOf, refusalOf, ownHost };
}

/** The contribute and decline writes, each consuming its grant and re-checked at the commit. */
function groupWriters(deps, seams, { hostOf, refusalOf }) {
  /** Re-reads the host under the claim, runs the rules again, and writes `change(record)`. */
  async function commitGroupWrite(command, action, change) {
    const host = await hostOf({ payload: command.payload, runId: command.runId });
    const refused = await refusalOf(action, command, host);
    if (refused) return refused;
    const next = { ...host.run, groupCheck: change(cloneJson(host.run.groupCheck)) };
    let written;
    try {
      written = await deps.runManager().updateRun(host.starter, cloneJson(next), {
        expectedRevision: host.run.runRevision,
      });
    } catch (error) {
      const refusal = prePlanRefusal(error ?? {});
      if (refusal) return refusal;
      throw error;
    }
    if (!written) return groupRefusal('run-not-found');
    const reply = { success: true, runId: written.id, status: written.status };
    return { reply: { ...reply, runRevision: written.runRevision }, run: written, host };
  }

  function consume(command, action) {
    const request = { action, payload: command.payload, actorUuid: command.actor?.uuid };
    return deps.consumeGrant(command.executionGrant, {
      operation: groupBoundOperation(request, command.run),
      actor: command.actor,
      runId: command.runId,
      expectedRevision: command.expectedRevision,
      requestId: command.requestId,
    });
  }

  /** Help by modifier, read now on the GM from the helper's own actor; nothing is rolled. */
  function modifierHelp(command, parsed) {
    const amount = modifierHelpAmount(deps.engine(), { run: command.run, actor: command.actor });
    if (amount === null) return null;
    return modifierHelpContribution({
      parsed,
      actor: command.actor,
      userId: command.sender?.id,
      amount,
      visible: deps.subjectVisible({
        sender: command.sender,
        actor: command.actor,
        recipeId: command.run?.recipeId,
      }),
      recordedAt: deps.worldTime(),
    });
  }

  /** The contribution a rolled group check records, from the GM's own evaluation alone. */
  function rolledContribution(command, parsed, { resolvedCheckResult: result }, settings) {
    if (result?.groupRoll?.key !== parsed?.key) return null;
    return groupContribution({
      parsed,
      actor: command.actor,
      userId: command.sender?.id,
      result,
      settings,
      recordedAt: deps.worldTime(),
    });
  }

  async function contribute(command) {
    const trusted = consume(command, 'contribute');
    if (!trusted) return groupRefusal('execution-grant-invalid');
    const parsed = parseContributionKey(command.payload?.contributionKey, command.actor?.uuid);
    const settings = normalizeOpenGroupCheck(command.run?.groupCheck).settings;
    if (!settings) return groupRefusal('check-damaged');
    const contribution = byModifier(settings, parsed)
      ? modifierHelp(command, parsed)
      : rolledContribution(command, parsed, trusted, settings);
    if (!contribution) return groupRefusal('roll-unavailable');
    const written = await commitGroupWrite(command, 'contribute', (record) => ({
      ...record,
      contributions: [...record.contributions, contribution],
    }));
    if (!written.reply) return written;
    const complete = isCheckComplete(normalizeOpenGroupCheck(written.run.groupCheck));
    const reply = { ...written.reply, detail: { contributionKey: parsed.key, complete } };
    if (!complete) return reply;
    return seams.afterCompletingRoll({
      command,
      reply,
      run: written.run,
      starter: written.host.starter,
    });
  }

  async function decline(command) {
    if (!consume(command, 'decline')) return groupRefusal('execution-grant-invalid');
    const written = await commitGroupWrite(command, 'decline', (record) => ({
      ...record,
      declined: [...record.declined, command.actor.uuid],
    }));
    return written.reply ?? written;
  }

  return { contribute, decline };
}

/**
 * `operations` with the group legs added. `deps`: `runManager()` the crafting run manager,
 * `engine()` the crafting engine, `resolveUuid(uuid)`, `listActors()` and `listParties()` as read
 * now, `worldTime()` in seconds, `consumeGrant(grant, expected)`, `subjectVisible({ sender, actor,
 * recipeId })` whether the sender may see the subject crafting as `actor`, and `seams` over
 * `CRAFTING_GROUP_SEAMS`.
 */
export function withCraftingGroupOperations(operations, deps) {
  const seams = { ...CRAFTING_GROUP_SEAMS, ...deps.seams };
  const reader = groupHostReader(deps);
  const { hostOf, refusalOf, ownHost } = reader;
  return {
    ...operations,
    ...groupWriters(deps, seams, reader),
    answerReplay: async (context) => {
      if (addressedAcrossRuns(context.request) && !(await hostOf(context.request)).starter) {
        return groupRefusal(GROUP_COMMAND_REFUSALS.hostNotFound);
      }
      return operations.answerReplay?.(context) ?? null;
    },
    getRun: async (args) =>
      addressedAcrossRuns(args.request)
        ? (await hostOf(args.request)).run
        : operations.getRun(args),
    authorize: async (context) => {
      const action = context.request?.action;
      if (!AUTHORIZED_ACTIONS.has(action)) return operations.authorize?.(context);
      const host = addressedAcrossRuns(context.request) ? null : ownHost(context);
      return (await refusalOf(action, context, host)) ?? true;
    },
    describeCheck: async (args) => {
      if (args.action !== 'contribute') return operations.describeCheck(args);
      const granted = deps.consumeGrant(args.preparationGrant, {
        operation: 'describeCheck',
        actor: args.actor,
        runId: args.run?.id,
        expectedRevision: null,
        requestId: args.requestId,
      });
      if (!granted) return { required: false, blocked: 'execution-grant-invalid' };
      const { starter, run } = await hostOf({ payload: args.payload, runId: args.run?.id });
      const parsed = parseContributionKey(args.payload?.contributionKey, args.actor?.uuid);
      const check = normalizeOpenGroupCheck(run?.groupCheck, { starterUuid: starter?.uuid });
      if (byModifier(check.settings, parsed)) return { required: false };
      return describeGroupRoll(deps.engine(), { run, starter, actor: args.actor, check, parsed });
    },
    evaluateCheck: async (args) => {
      const result = await operations.evaluateCheck(args);
      const groupRoll = args.privateEvaluation?.groupRoll;
      return groupRoll && result ? { ...result, groupRoll } : result;
    },
    openGroup: (command) => seams.openGroup(command),
    finish: (command) => seams.finish(command),
  };
}
