/**
 * The gathering task editor's player preview: the draft as the player's listing projects it, for
 * a character in a targeted place at authored chances, with the preview's own node count and
 * owned tools, and the mode's note beneath it.
 */
import {
  allToolIdsOf,
  alternativesOf,
  joinAlternativeNames,
} from '../../../../../models/toolAlternatives.js';
import { resolveToolDisplayName } from '../../../../../models/toolDisplay.js';
import { resolveCheckFormulaDisplay } from '../../../../../systems/checkRoll.js';
import { d100TaskOdds } from '../../../../../systems/gatheringD100Odds.js';
import { d100TaskSuccessChance } from '../../../../../systems/gatheringDropChance.js';
import { normalizeNodeConfig } from '../../../../../systems/gatheringNodeConfig.js';
import {
  modeRefusal,
  runtimeResolutionStamp,
} from '../../../../../systems/gatheringResolutionMode.js';
import { activityPermitsFailureResults } from '../../../../../utils/failureResultPolicy.js';
import { fill } from '../../../../../utils/fillPlaceholders.js';
import { normalizeTimeRequirement } from '../../../../../utils/timeRequirement.js';
import { projectClearTask } from '../../../../presenters/gatheringTaskProjection.js';

const percent = (share) => String(Math.round(share * 100));

/** The pool the node stepper previews, `{ max, exhausts }`, while nodes are on and the task has one. */
export function previewNodePool(task, nodeEconomy) {
  if (nodeEconomy?.enabled !== true) return null;
  const pool = normalizeNodeConfig(task?.nodes ?? null);
  if (!pool) return null;
  return {
    max: Math.max(0, Number(pool.max) || 0),
    exhausts: pool.respawn?.policy === 'nonRegenerating',
  };
}

/**
 * Every Tool the task names, once each in authored order (`allToolIdsOf`), as
 * `{ id, name, img, unavailable, oneOf }`, named as every surface names a Tool, its id the last
 * resort, and pictured by its snapshot, else its component. `unavailable` is `'deleted'` for an id
 * the library no longer has or `'disabled'` for a switched-off tool. `oneOf` joins the names of the first any-one-of group that
 * holds the tool, else is empty.
 */
export function previewTools(task, tools, components = [], text = (key, fallback) => fallback) {
  const library = new Map((Array.isArray(tools) ? tools : []).map((tool) => [tool?.id, tool]));
  const items = new Map((Array.isArray(components) ? components : []).map((c) => [c?.id, c]));
  const entries = new Map(
    allToolIdsOf(task).map((id) => {
      const tool = library.get(id);
      if (!tool) {
        const name = text(
          'FABRICATE.Admin.Manager.Environment.Tasks.StaleToolChip',
          'Deleted tool'
        );
        return [id, { id, name, img: '', unavailable: 'deleted', oneOf: '' }];
      }
      const component = items.get(tool.componentId);
      const name = resolveToolDisplayName(tool, component, id);
      const img = String(tool.img || component?.img || '');
      const unavailable = tool.enabled === false ? 'disabled' : null;
      return [id, { id, name, img, unavailable, oneOf: '' }];
    })
  );
  for (const group of alternativesOf(task)) {
    const members = (group.toolIds ?? []).map((id) => entries.get(id)).filter(Boolean);
    const oneOf = joinAlternativeNames(members.map((entry) => entry.name));
    for (const entry of members) entry.oneOf ||= oneOf;
  }
  return [...entries.values()];
}

/**
 * Whether the character lacks a required tool: a `toolIds` tool no one can use or switched off
 * here, or an any-one-of group whose every member is.
 */
export function toolsMissing(task, tools, offIds = []) {
  const byId = new Map(tools.map((tool) => [tool.id, tool]));
  const lacks = (id) => !byId.has(id) || Boolean(byId.get(id).unavailable) || offIds.includes(id);
  const singles = Array.isArray(task?.toolIds) ? task.toolIds : [];
  return (
    singles.some(lacks) || alternativesOf(task).some((group) => (group.toolIds ?? []).every(lacks))
  );
}

/**
 * The reasons the listing would block the preview's character with, by the listing's own codes
 * and in its order: the start gate's mode refusal, the tools, then the node pool.
 */
function previewReasons({ runtime, pool, nodes, toolsMissing: lacksTool }) {
  const reasons = [];
  const refusal = modeRefusal(runtime);
  if (refusal) reasons.push({ code: refusal, data: null });
  if (lacksTool) reasons.push({ code: 'TOOL_BLOCKED', data: null });
  if (pool && nodes <= 0) {
    reasons.push({ code: pool.exhausts ? 'NODE_EXHAUSTED' : 'NODE_DEPLETED', data: null });
  }
  return reasons;
}

/**
 * The player row's task for the draft, or null until the system has a mode. `nodes` is the
 * stepper's count, read only while `pool` is; `toolsMissing` says a required tool is switched off.
 */
export function playerPreviewTask({
  task,
  mode,
  system = null,
  staminaOn = false,
  pool = null,
  nodes = 0,
  toolsMissing: lacksTool = false,
  components = [],
  localize = (key) => key,
}) {
  if (!task || !mode) return null;
  const runtime = {
    ...task,
    ...runtimeResolutionStamp({ slice: { resolutionMode: mode }, system }),
  };
  const cost = Number(task.staminaCost) || 0;
  const rich = {
    ...(pool && {
      nodes: { enabled: true, current: nodes, max: pool.max, depleted: nodes <= 0 },
    }),
    ...(staminaOn && cost > 0 && { stamina: { cost } }),
  };
  const byId = new Map((Array.isArray(components) ? components : []).map((c) => [c?.id, c]));
  return projectClearTask({
    task: runtime,
    environment: { selectionMode: 'targeted' },
    view: { gm: false },
    visibility: null,
    blockedReasons: previewReasons({ runtime, pool, nodes, toolsMissing: lacksTool }),
    time: normalizeTimeRequirement(task.timeRequirement),
    successChance: d100TaskSuccessChance(runtime, null, system),
    tools: [],
    rich,
    card: {
      system,
      actor: null,
      localize,
      resolve: resolveCheckFormulaDisplay,
      components: () => byId,
    },
  });
}

/** The d100 note: what an attempt finds at authored chances, from the engine's own odds. */
function d100Note(task, { system, rules, components, text }) {
  const odds = d100TaskOdds(task, { system, rules });
  if (!odds.rarest) {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Preview.D100None',
      'This task has no drop rules, so every attempt finds nothing.'
    );
  }
  const { row } = odds.rarest;
  const component = components.find((entry) => entry?.id === row?.componentId);
  const template =
    odds.rules === 1
      ? text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Preview.D100One',
          'One d100 roll is read against every drop rule. At authored chances, {nothing}% of attempts find nothing; its one rule, {name}, drops on {chance}%.'
        )
      : text(
          'FABRICATE.Admin.Manager.Environment.Tasks.Preview.D100',
          'One d100 roll is read against every drop rule. At authored chances, {nothing}% of attempts find nothing; the rarest rule, {name}, drops on {chance}%.'
        );
  return fill(template, {
    nothing: percent(odds.nothing),
    name: String(component?.name || row?.name || row?.itemUuid || ''),
    chance: percent(odds.rarest.chance),
  });
}

/** Simple's note: what a passed and a failed check award, or that no roll is needed. */
function simpleNote(row, system, text) {
  if (row?.check?.rolls !== true) {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Preview.SimpleNoRoll',
      'No roll is needed: an attempt awards the Success set.'
    );
  }
  return activityPermitsFailureResults(system, 'gathering')
    ? text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleHintFailure',
        'A passed check awards the Success set, and a failed check awards the Failure set.'
      )
    : text(
        'FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleHintNoFailure',
        'A passed check awards the Success set. Results on failure are off for this system, so a failed check produces nothing.'
      );
}

/** Routed's note: how its outcome tiers read the roll, by the check's band type. */
function routedNote(system, text) {
  if (system?.gatheringCraftingCheck?.routed?.type === 'fixed') {
    return fill(
      text(
        'FABRICATE.Admin.Manager.Checks.Crafting.TypeFixedDesc',
        'Bands are absolute roll values and never move — 13 to 17 is always Good. {records} carry no DC at all; they only route their result sets to these tiers.'
      ),
      {
        records: text(
          'FABRICATE.Admin.Manager.Checks.RecordNoun.GatheringPlural',
          'Gathering tasks'
        ),
      }
    );
  }
  return text(
    'FABRICATE.Admin.Manager.Environment.Tasks.Preview.RoutedRelative',
    "Outcome tiers are offsets from the DC this check reads: this task's, or the system's when the check uses one DC for every attempt."
  );
}

/** The mode's note under the card, one whole message, or '' with no mode. */
export function previewModeNote({
  mode,
  task,
  row,
  system = null,
  rules = null,
  components = [],
  text,
}) {
  if (mode === 'd100') return d100Note(task, { system, rules, components, text });
  if (mode === 'simple') return simpleNote(row, system, text);
  if (mode === 'routed') return routedNote(system, text);
  if (mode === 'progressive') {
    return text(
      'FABRICATE.Admin.Manager.Environment.Tasks.Preview.Progressive',
      'The check total is spent down the award steps in order, and the award mode decides where awarding stops.'
    );
  }
  return '';
}
