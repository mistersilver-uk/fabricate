/**
 * The crafting Journal operations an Open Group Check adds (`data-models/spec.md` § Group Check
 * Commands); every other command reaches the wrapped operations unchanged.
 */
import { cloneJson } from '../../utils/scalars.js';
import { prePlanRefusal } from '../iterative/iterativeRefusals.js';
import { redactedCheckDescriptor } from '../journalPromptRedaction.js';

import { craftingGroupCloser } from './craftingGroupClose.js';
import { groupContribution } from './craftingGroupContribution.js';
import { craftingGroupFinisher } from './craftingGroupFinish.js';
import { craftingGroupMaterials } from './craftingGroupMaterials.js';
import { craftingGroupOpeners } from './craftingGroupOpen.js';
import {
  GROUP_COMMAND_ACTIONS,
  GROUP_COMMAND_REFUSALS,
  addressedAcrossRuns,
  groupBoundOperation,
  groupRefusal,
  parseContributionKey,
  releasesGroupRoll,
} from './groupCommandGuard.js';
import { describeGroupRoll } from './groupDescribe.js';
import { groupHostReader } from './groupHostReader.js';
import { modifierHelpAmount, modifierHelpContribution } from './groupModifierHelp.js';
import { normalizeOpenGroupCheck } from './openCheck.js';
import { isCheckComplete } from './openCheckRules.js';

const AUTHORIZED_ACTIONS = new Set(GROUP_COMMAND_ACTIONS.filter((a) => a !== 'openGroup'));

/** Whether `parsed` is help given by modifier under `settings`, which takes no roll. */
const byModifier = (settings, parsed) =>
  parsed?.role === 'help' && settings?.help?.method === 'modifier';

/** Help by modifier, read on the GM from the helper's own actor; nothing is rolled. */
function modifierHelp(deps, command, parsed, recordedAt) {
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
    recordedAt,
  });
}

/** The contribution a rolled group check records, from the GM's own evaluation alone. */
function rolledContribution(command, parsed, { resolvedCheckResult: result }, facts) {
  if (result?.groupRoll?.key !== parsed?.key) return null;
  return groupContribution({
    parsed,
    actor: command.actor,
    userId: command.sender?.id,
    result,
    ...facts,
  });
}

/** The contribute and decline writes, each consuming its grant and re-checked at the commit. */
function groupWriters(deps, seams, { hostOf, refusalOf, takeNow }) {
  /**
   * Re-reads the host, runs the rules again at `now`, lets `prepare(host)` take what the write
   * needs, and writes `change(record)` on the host run as `prepare` left it.
   */
  async function commitGroupWrite(command, action, change, now, prepare = null) {
    const host = await hostOf({ payload: command.payload, runId: command.runId });
    const refused = refusalOf(action, command, host, now);
    if (refused) return refused;
    const prepared = prepare ? await prepare(host) : { run: host.run };
    if (prepared.success === false) return prepared;
    const next = { ...prepared.run, groupCheck: change(cloneJson(prepared.run.groupCheck)) };
    let written;
    try {
      written = await deps.runManager().updateRun(host.starter, cloneJson(next), {
        expectedRevision: prepared.run.runRevision,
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

  async function contribute(command) {
    const now = takeNow(command.requestId);
    const trusted = consume(command, 'contribute');
    if (!trusted) return groupRefusal('execution-grant-invalid');
    if (!Number.isFinite(now)) return groupRefusal(GROUP_COMMAND_REFUSALS.worldTimeUnknown);
    const parsed = parseContributionKey(command.payload?.contributionKey, command.actor?.uuid);
    const settings = normalizeOpenGroupCheck(command.run?.groupCheck).settings;
    if (!settings) return groupRefusal('check-damaged');
    const contribution = byModifier(settings, parsed)
      ? modifierHelp(deps, command, parsed, now)
      : rolledContribution(command, parsed, trusted, { settings, recordedAt: now });
    if (!contribution) return groupRefusal('roll-unavailable');
    let taken = false;
    const written = await commitGroupWrite(
      command,
      'contribute',
      (record) => ({
        ...record,
        materialsTaken: record.materialsTaken || taken,
        contributions: [...record.contributions, contribution],
      }),
      now,
      async (host) => {
        const held = await seams.takeForRoll({ command, host, parsed });
        taken = held.taken === true;
        return held;
      }
    );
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
    const now = takeNow(command.requestId);
    if (!consume(command, 'decline')) return groupRefusal('execution-grant-invalid');
    const written = await commitGroupWrite(
      command,
      'decline',
      (record) => ({ ...record, declined: [...record.declined, command.actor.uuid] }),
      now
    );
    return written.reply ?? written;
  }

  return { contribute, decline };
}

/**
 * `operations` with the group legs. `deps`: `runManager()`, `engine()`, `resolveUuid`, `listActors()`,
 * `listParties()`, `worldTime()`, `consumeGrant`, `subjectVisible({ sender, actor, recipeId })`,
 * `sourceActors(run, actor)`, `user(id)`, and `seams`, which replace the finish and materials legs.
 */
export function withCraftingGroupOperations(operations, deps) {
  const finisher = craftingGroupFinisher(deps, operations);
  const materials = craftingGroupMaterials(deps);
  const seams = { ...finisher, ...materials, ...deps.seams };
  const reader = groupHostReader(deps);
  const { hostOf, refusalOf, ownHost, readNow } = reader;
  return {
    ...operations,
    ...craftingGroupOpeners(deps, operations, reader),
    ...craftingGroupCloser(deps, operations),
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
      const { request } = context;
      // A release frees only a token bound to this sender and character, so it needs no more.
      if (releasesGroupRoll(request)) return true;
      if (!AUTHORIZED_ACTIONS.has(request?.action)) return operations.authorize?.(context);
      const host = addressedAcrossRuns(request) ? await hostOf(request) : ownHost(context);
      const now = readNow(request.requestId);
      if (request.action === 'contribute' && !Number.isFinite(now)) {
        return groupRefusal(GROUP_COMMAND_REFUSALS.worldTimeUnknown);
      }
      const refused = refusalOf(request.action, context, host, now);
      if (refused || request.action !== 'contribute') return refused ?? true;
      const parsed = parseContributionKey(request.payload?.contributionKey, request.actorUuid);
      const presentTools = request.payload?.presentTools;
      return (await seams.stockRefusal({ ...host, parsed, presentTools })) ?? true;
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
      const described = await describeGroupRoll(deps.engine(args.payload?.presentTools), {
        run,
        starter,
        actor: args.actor,
        check,
        parsed,
      });
      if (!described?.required) return described;
      const visible = deps.subjectVisible({
        sender: args.sender,
        actor: args.actor,
        recipeId: run?.recipeId,
      });
      return visible ? described : redactedCheckDescriptor(described);
    },
    evaluateCheck: async (args) => {
      const result = await operations.evaluateCheck(args);
      const groupRoll = args.privateEvaluation?.groupRoll;
      return groupRoll && result ? { ...result, groupRoll } : result;
    },
    finish: (command) => seams.finish(command),
  };
}
