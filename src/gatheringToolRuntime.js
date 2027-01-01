/**
 * Per-system ids, so only on a `systemId` match: system A's tool must not satisfy system B's task.
 * A legacy bare `string[]` carries no scope and is ignored.
 */
export function resolvePresentComponentIds({ presentTools, systemId } = {}) {
  return resolvePresentIds({ presentTools, systemId, key: 'componentIds' });
}

/**
 * The `toolId` twin, since `upsertTool` nulls `componentId` for any item source.
 * The same per-system guard applies.
 */
export function resolvePresentToolIds({ presentTools, systemId } = {}) {
  return resolvePresentIds({ presentTools, systemId, key: 'toolIds' });
}

/** The shared scope guard behind both resolvers: both id kinds are per-system. */
function resolvePresentIds({ presentTools, systemId, key }) {
  if (!presentTools || Array.isArray(presentTools)) {
    return new Set();
  }
  const toolSystemId = presentTools.systemId ?? null;
  const scopeSystemId = systemId ?? null;
  if (!toolSystemId || !scopeSystemId || toolSystemId !== scopeSystemId) {
    return new Set();
  }
  const ids = Array.isArray(presentTools[key]) ? presentTools[key] : [];
  return new Set(ids.filter(id => typeof id === 'string' && id));
}

export function createGatheringToolAvailability({ craftingSystemManager, evaluator }) {
  const choose = (context) => chooseGatheringAlternatives({ ...context, craftingSystemManager, evaluator });
  return {
    choose,
    async check({ actor, viewer, system, environment, task, tools = [], presentTools = null } = {}) {
      const chosen = await choose({ actor, system, environment, task, tools, presentTools });
      const matched = matchGatheringTools({ actor, system, task, tools: chosen, craftingSystemManager, presentTools });
      const failedRequirements = [];
      for (const entry of matched.items) {
        failedRequirements.push(...(await toolGateFailures(entry, { actor, system, environment, task, evaluator })));
      }
      return {
        available: matched.missing.length === 0 && failedRequirements.length === 0,
        missing: matched.missing,
        failedRequirements,
        // A virtual-present match has no owned item; drop the null so consumers see real items only.
        items: matched.items.map(({ item }) => item).filter(Boolean)
      };
    }
  };
}

/**
 * `tools` with each any-one-of stand-in replaced by the alternative an attempt uses: the first in
 * authored order that is held or station-supplied and passes its gates. A stand-in none of whose
 * held alternatives passes stays, so the matcher takes its first held one and its failure refuses.
 */
export async function chooseGatheringAlternatives({ tools = [], ...context } = {}) {
  const chosen = [];
  for (const tool of tools) chosen.push(tool?.alternatives ? await chooseAlternative(tool, context) : tool);
  return chosen;
}

async function chooseAlternative(standIn, context) {
  for (const alternative of standIn.alternatives) {
    const { items, missing } = matchGatheringTools({ ...context, tools: [alternative] });
    if (missing.length === 0 && (await allGatesPass(items, context))) return alternative;
  }
  return standIn;
}

/** Whether every matched Tool of an alternative, each of an all-of bundle's, passes its gates. */
async function allGatesPass(entries, context) {
  for (const entry of entries) {
    if ((await toolGateFailures(entry, context)).length > 0) return false;
  }
  return true;
}

/** Each gate a matched Tool fails: its shared-prerequisite usability gate, then its legacy formula. */
async function toolGateFailures({ tool, item, virtual }, { actor, system, environment, task, evaluator }) {
  const failures = [];
  const boundActor = virtual === true ? actor : (item?.parent ?? actor);
  const gate = await evaluateToolPrerequisiteGate({
    tool,
    actor: boundActor,
    prerequisiteDefinitions: resolveCharacterPrerequisiteLibrary(system),
    evaluatePrerequisite: ({ actor: gateActor, prerequisite }) =>
      evaluatePrerequisite(gateActor?.getRollData?.() ?? gateActor?.system ?? {}, prerequisite),
  });
  if (!gate.usable) failures.push({ tool, diagnostic: null, reasonCode: 'TOOL_PREREQUISITE_FAILED' });
  if (tool?.requirement) {
    const result = await evaluator?.evaluateRequirement?.({ requirement: tool.requirement, actor, environment, task });
    if (result && result.allowed !== true) {
      failures.push({ tool, diagnostic: result.diagnostic, reasonCode: result.reasonCode });
    }
  }
  return failures;
}

/**
 * A tool in the canvas Tool's `presentTools` matches virtually, with `item: null`: available,
 * but outside breakage and usage. An owned, non-broken item takes precedence. A stand-in for an
 * any-one-of group matches through its first alternative that matches, in authored order, and its
 * entry names that alternative; with none it is missing. An all-of bundle matches only when each of
 * its Tools does, one entry per Tool. Callers that gate, wear or settle pass
 * the alternatives {@link chooseGatheringAlternatives} picked, so all agree on one member.
 */
export function matchGatheringTools({ actor, system, task, tools = [], craftingSystemManager, presentTools = null } = {}) {
  const matchedItems = [];
  const missing = [];
  const syntheticRecipe = syntheticToolRecipe({ system, task });
  const matcher = resolveToolMatcher(craftingSystemManager);
  const identityMatcher = resolveToolIdentityMatcher(craftingSystemManager);
  // Attempt validation: a broken tool counts as unavailable (missing).
  const available = normalizeFoundryCollection(actor?.items).filter(candidate => !isToolBroken(candidate));
  const presentScope = { presentTools, systemId: system?.id ?? task?.craftingSystemId ?? null };
  const presentSet = resolvePresentComponentIds(presentScope);
  const presentToolSet = resolvePresentToolIds(presentScope);

  const matchOne = (tool) => {
    // Prefer a durable-identity match, the only kind that may be consumed; else a
    // presence-only match tagged `breakable: false`.
    const identityItem = available.find(candidate => identityMatcher(syntheticRecipe, tool, candidate)) || null;
    const item = identityItem || available.find(candidate => matcher(syntheticRecipe, tool, candidate)) || null;
    if (item) return { tool, item, breakable: identityItem != null };
    // Virtual-present: satisfied by the active canvas Tool, no owned item.
    if (presentToolSet.has(tool?.id) || presentSet.has(tool?.componentId)) return { tool, item: null, virtual: true };
    return null;
  };

  const matchAll = (tool) => {
    const entries = bundleTools(tool).map(matchOne);
    return entries.every(Boolean) ? entries : null;
  };
  // A Tool two groups both choose is one entry, so it takes usage and breakage once.
  const matchedIds = new Set();
  for (const tool of tools) {
    const entries = (tool?.alternatives ?? [tool]).reduce((found, each) => found ?? matchAll(each), null);
    if (!entries) missing.push(tool);
    for (const entry of entries ?? []) {
      if (!entry.tool?.id || !matchedIds.has(entry.tool.id)) matchedItems.push(entry);
      if (entry.tool?.id) matchedIds.add(entry.tool.id);
    }
  }

  return { items: matchedItems, missing };
}

/**
 * Every item `actor` holds that a Tool of `tools`, or any member of a stand-in's group, matches,
 * whichever one an attempt would choose and whatever its gates or breakage.
 */
export function heldToolMatches({ actor, system, task, tools = [], craftingSystemManager } = {}) {
  const recipe = syntheticToolRecipe({ system, task });
  const matcher = resolveToolMatcher(craftingSystemManager);
  const identityMatcher = resolveToolIdentityMatcher(craftingSystemManager);
  const members = tools.flatMap(tool => tool?.alternatives ?? [tool]).flatMap(bundleTools);
  return normalizeFoundryCollection(actor?.items).filter(item =>
    members.some(tool => identityMatcher(recipe, tool, item) || matcher(recipe, tool, item)));
}

/**
 * `present`, `damaged` or `missing`, through `matchGatheringTools`' matcher so the UI agrees
 * with validation. `damaged` only when nothing working matched: every match is `toolBroken`, or a
 * held `replaceWith` target, which is display-only. A stand-in reads through its alternatives.
 */
export function classifyGatheringToolStates({ actor, system, task, tools = [], craftingSystemManager, presentTools = null } = {}) {
  const context = { actor, system, task, craftingSystemManager, presentTools };
  return tools.map((tool) => classifyOne(tool, context));
}

function classifyOne(tool, context) {
  if (tool?.alternatives) return classifyStandIn(tool, context);
  if (tool?.allOf) return classifyBundle(tool, context);
  return classifyConcreteTools({ ...context, tools: [tool] })[0];
}

/** A bundle is missing when any of its Tools is, else damaged when any is, else present. */
function classifyBundle(tool, context) {
  const states = classifyConcreteTools({ ...context, tools: tool.allOf }).map(({ state }) => state);
  const state = ['missing', 'damaged'].find((each) => states.includes(each)) ?? 'present';
  return { tool, state };
}

/** A stand-in takes the state of its first working alternative, else its first damaged one. */
function classifyStandIn(tool, context) {
  const states = tool.alternatives.map((alternative) => classifyOne(alternative, context));
  const chosen = states.find(({ state }) => state === 'present') ?? states.find(({ state }) => state === 'damaged');
  return { tool, state: chosen?.state ?? 'missing', chosen: chosen?.tool ?? null };
}

function classifyConcreteTools({ actor, system, task, tools = [], craftingSystemManager, presentTools = null }) {
  const syntheticRecipe = syntheticToolRecipe({ system, task });
  const matcher = resolveToolMatcher(craftingSystemManager);
  const items = normalizeFoundryCollection(actor?.items);
  const presentScope = { presentTools, systemId: system?.id ?? task?.craftingSystemId ?? null };
  const presentSet = resolvePresentComponentIds(presentScope);
  const presentToolSet = resolvePresentToolIds(presentScope);

  return tools.map(tool => {
    const matches = items.filter(candidate => matcher(syntheticRecipe, tool, candidate));
    let state = 'missing';
    if (matches.length > 0) {
      state = matches.some(candidate => !isToolBroken(candidate)) ? 'present' : 'damaged';
    } else if (presentToolSet.has(tool?.id) || presentSet.has(tool?.componentId)) {
      // Virtual-present: an active canvas Tool station satisfies this tool.
      state = 'present';
    }

    // A held `replaceWith` broken variant is a separate managed component carrying no toolBroken
    // flag, so probe for it only when nothing working matched and surface it as display-only.
    if (state === 'missing' && tool?.onBreak?.mode === 'replaceWith') {
      const target = tool.onBreak.replacementTarget || (
        typeof tool.onBreak.replacementComponentId === 'string'
          ? { type: 'component', componentId: tool.onBreak.replacementComponentId }
          : null
      );
      if (target?.type === 'component' && target.componentId?.trim()) {
        const replacementTool = { componentId: target.componentId.trim() };
        if (items.some(candidate => matcher(syntheticRecipe, replacementTool, candidate))) {
          state = 'damaged';
        }
      } else if (target?.type === 'item' && target.itemUuid?.trim()) {
        const itemUuid = target.itemUuid.trim();
        if (items.some((candidate) => getItemSourceReferences(candidate).includes(itemUuid))) {
          state = 'damaged';
        }
      }
    }

    return { tool, state };
  });
}

/** True when an item carries any of the fabricate tool-broken flag forms. */
export function isToolBroken(candidate) {
  return candidate?.getFlag?.('fabricate', 'toolBroken') === true
    || candidate?.getFlag?.('fabricate', 'fabricate.toolBroken') === true
    || globalThis.foundry?.utils?.getProperty?.(candidate, 'flags.fabricate.toolBroken') === true
    || globalThis.foundry?.utils?.getProperty?.(candidate, 'flags.fabricate.fabricate.toolBroken') === true;
}

function syntheticToolRecipe({ system, task }) {
  return {
    id: `gathering:${task?.id ?? 'task'}`,
    craftingSystemId: system?.id ?? task?.craftingSystemId ?? null
  };
}

/** The tool/item matcher: the manager's `toolMatchesItem`, then its `recipeManager`, then never-match. */
function resolveToolMatcher(craftingSystemManager) {
  if (typeof craftingSystemManager?.toolMatchesItem === 'function') {
    return (recipe, tool, candidate) => craftingSystemManager.toolMatchesItem(recipe, tool, candidate);
  }
  const recipeManager = craftingSystemManager?.recipeManager;
  if (typeof recipeManager?.toolMatchesItem === 'function') {
    return (recipe, tool, candidate) => recipeManager.toolMatchesItem(recipe, tool, candidate);
  }
  return () => false;
}

/**
 * Which owned item may be consumed or destroyed. Fail-safe: with no matcher it answers
 * `() => false`, sparing every candidate.
 */
function resolveToolIdentityMatcher(craftingSystemManager) {
  if (typeof craftingSystemManager?.toolMatchesItemByIdentity === 'function') {
    return (recipe, tool, candidate) => craftingSystemManager.toolMatchesItemByIdentity(recipe, tool, candidate);
  }
  const recipeManager = craftingSystemManager?.recipeManager;
  if (typeof recipeManager?.toolMatchesItemByIdentity === 'function') {
    return (recipe, tool, candidate) => recipeManager.toolMatchesItemByIdentity(recipe, tool, candidate);
  }
  return () => false;
}

function normalizeFoundryCollection(collection) {
  if (!collection) return [];
  if (Array.isArray(collection)) return collection;
  if (Array.isArray(collection.contents)) return collection.contents;
  if (typeof collection.values === 'function') return Array.from(collection.values());
  if (typeof collection[Symbol.iterator] === 'function') return Array.from(collection);
  return [];
}
import { bundleTools } from './models/toolAlternatives.js';
import { getItemSourceReferences } from './utils/sourceUuid.js';
import { resolveCharacterPrerequisiteLibrary } from './systems/characterLibraries.js';
import { evaluatePrerequisite } from './systems/characterPrerequisites.js';
import { evaluateToolPrerequisiteGate } from './systems/toolCheckBonus.js';
