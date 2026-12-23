/**
 * Ingredient assignment: which option satisfies each of a set's groups, found by a contention-staged
 * bounded search over the held stacks, with the author-order greedy pass as its fallback.
 */
import { greedyAllocate } from '../utils/essenceAllocation.js';
import { isAllOfOption } from '../utils/ingredientOptionLeaves.js';

import {
  allOfChoices,
  choiceSpends,
  contentionParts,
  partSpends,
  rankedOptions,
  ranksWithCurrency,
  resolveAllOfGreedy,
} from './ingredientAllOfPlan.js';
import {
  buildEssenceIndex,
  essenceBlockMember,
  essenceCeilingFrom,
  essenceMemberIsFundable,
  essencePoolFrom,
  essenceResolverFor,
  isFundableEssenceOption,
  resolveEssenceBlock,
} from './ingredientEssenceBlock.js';
import {
  INGREDIENT_SEARCH_NODE_CAP,
  buildItemPlanForOption,
  chargeNode,
  commitItemPlan,
  componentTagOptionChoices,
  currencySpendFor,
  itemKeyOf,
  seedRemaining as seedRemainingDefault,
  undoLedger,
} from './ingredientLedger.js';
import {
  chargeGreedySpend,
  createPurse,
  createPurseNogood,
  reserveFixedSpends,
} from './ingredientPurse.js';

/**
 * A solver for one ingredient set's groups. `seedRemaining` and `buildPassIndex` are injectable so
 * a cost probe can count what the resolution does to the ledger and where the per-pass index ends.
 */
export function createIngredientSolver({
  ingredientGroups,
  ingredientSetId,
  seedRemaining = seedRemainingDefault,
  buildPassIndex = buildPassIndexDefault,
}) {
  return {
    resolve(availableItems, matcher = null, options = {}) {
      const { affordCurrency, affordSpendsTogether, optionOverrides, resolveItemEssences } =
        options;
      const ctx = {
        affordCurrency,
        affordSpendsTogether,
        optionOverrides,
        resolveEssences: essenceResolverFor(resolveItemEssences),
        essenceAllocation: options.essenceAllocation ?? null,
        allocate:
          typeof options.allocateEssences === 'function'
            ? options.allocateEssences
            : greedyAllocate,
      };
      const deps = { ingredientGroups, seedRemaining, buildPassIndex };
      ctx.index = buildPassIndex(availableItems, matcher, ctx, deps);
      const essenceCeiling = essenceCeilingFrom(ctx.index?.essence);

      // Bounded item-level backtracking: find a satisfying assignment if one exists.
      const search = searchAssignment(availableItems, matcher, ctx, deps);

      // The solver's own cost, surfaced rather than discarded.
      const searchStats = Object.freeze({ nodes: search.nodes, capHit: search.capHit });
      if (search.selection) return { ...search.selection, searchStats, essenceCeiling };

      // Unsatisfiable or out of search budget: the author-order greedy pass, which never
      // double-counts.
      if (search.capHit) {
        console.warn(
          `Fabricate | IngredientSet ${ingredientSetId}: ingredient assignment search reached its ` +
            `${INGREDIENT_SEARCH_NODE_CAP}-node bound; falling back to greedy resolution ` +
            '(a satisfiable assignment may be missed for this pathological input).'
        );
      }
      return { ...resolveGreedy(availableItems, matcher, ctx, deps), searchStats, essenceCeiling };
    },
  };
}

/** What both resolution paths would otherwise re-derive per search node. */
export function buildPassIndexDefault(
  availableItems,
  matcher,
  ctx,
  { ingredientGroups, seedRemaining = seedRemainingDefault }
) {
  const items = Array.isArray(availableItems) ? availableItems : [];
  const optionItems = new Map();
  const essenceOptions = [];
  const groupCandidateKeys = ingredientGroups.map((group) =>
    indexGroupCandidates(group, items, matcher, optionItems, essenceOptions)
  );
  const essence = buildEssenceIndex(items, essenceOptions, ctx, { seedRemaining });

  return {
    optionItems,
    groupCandidateKeys,
    blockGroups: groupsCarryingTheBlock(ingredientGroups, essence),
    essence,
    purseGroups: groupsDrawingOnThePurse(ingredientGroups, ctx),
  };
}

/** Record each option part's matching stacks; the returned item keys are what components join on. */
function indexGroupCandidates(group, items, matcher, optionItems, essenceOptions) {
  const keys = new Set();
  for (const option of group.options || []) {
    const type = option?.match?.type;
    if (type === 'currency') continue;
    if (type === 'essence') {
      essenceOptions.push(essenceBlockMember(group, option));
      continue;
    }
    for (const part of contentionParts(option)) {
      const matched = items.filter((item) => (matcher ? matcher(part, item) : part.matches(item)));
      optionItems.set(part, matched);
      for (const item of matched) keys.add(itemKeyOf(item));
    }
  }
  return keys;
}

/** Groups the essence block constrains jointly, however disjoint their item candidates. */
function groupsCarryingTheBlock(ingredientGroups, essence) {
  const carrying = new Set();
  if (!essence) return carrying;
  for (const [groupIndex, group] of ingredientGroups.entries()) {
    const options = group.options || [];
    if (options.some((option) => isFundableEssenceOption(option, group, essence))) {
      carrying.add(groupIndex);
    }
  }
  return carrying;
}

/** With a purse, the groups with an option that ranks with currency, which share it. */
function groupsDrawingOnThePurse(ingredientGroups, ctx) {
  if (typeof ctx?.affordSpendsTogether !== 'function') return [];
  return [...ingredientGroups.entries()]
    .filter(([, group]) => (group.options || []).some(ranksWithCurrency))
    .map(([groupIndex]) => groupIndex);
}

/**
 * Union-find with path compression. A union keeps the lower vertex as root, so ascending roots
 * yield the components in author order.
 */
function unionFind(size) {
  const parent = Array.from({ length: size }, (_unused, vertex) => vertex);
  const find = (vertex) => {
    let root = vertex;
    while (parent[root] !== root) root = parent[root];
    let cursor = vertex;
    while (parent[cursor] !== root) {
      const next = parent[cursor];
      parent[cursor] = root;
      cursor = next;
    }
    return root;
  };
  const union = (left, right) => {
    const [a, b] = [find(left), find(right)];
    if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
  };
  return { find, union };
}

/**
 * Connected components over groups plus the essence block, joined where they share a stack, and
 * with a purse every group drawing on it joined through one purse vertex.
 */
function contentionComponents(index, ingredientGroups) {
  const groupCount = ingredientGroups.length;
  const blockVertex = groupCount;
  const purseVertex = groupCount + 1;
  const { find, union } = unionFind(groupCount + 2);

  const claimedBy = joinGroupContention(index, groupCount, union);
  for (const groupIndex of index.purseGroups ?? []) union(groupIndex, purseVertex);
  const blockLive = index.blockGroups.size > 0;
  if (blockLive) joinBlockContention(index, blockVertex, claimedBy, union);

  const byRoot = new Map();
  for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
    const root = find(groupIndex);
    if (!byRoot.has(root)) byRoot.set(root, { groups: [], ownsBlock: false });
    byRoot.get(root).groups.push(groupIndex);
  }
  if (blockLive) {
    const blockRoot = find(blockVertex);
    // A live block always shares a root with a group carrying a fundable essence option.
    if (byRoot.has(blockRoot)) byRoot.get(blockRoot).ownsBlock = true;
  }

  return [...byRoot].sort(([left], [right]) => left - right).map(([, component]) => component);
}

/** Also reports each key's first claimant, so the block joins in one pass. */
function joinGroupContention(index, groupCount, union) {
  const claimedBy = new Map();
  for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
    for (const key of index.groupCandidateKeys[groupIndex]) {
      const prior = claimedBy.get(key);
      if (prior === undefined) claimedBy.set(key, groupIndex);
      else union(groupIndex, prior);
    }
  }
  return claimedBy;
}

/** By membership (a fundable essence option) and by draw (a shared carrier stack). */
function joinBlockContention(index, blockVertex, claimedBy, union) {
  for (const groupIndex of index.blockGroups) union(groupIndex, blockVertex);
  for (const key of index.essence.carrierKeys) {
    const prior = claimedBy.get(key);
    if (prior !== undefined) union(blockVertex, prior);
  }
}

/** Bounded item-level backtracking, staged by contention. */
function searchAssignment(
  availableItems,
  matcher,
  ctx,
  { ingredientGroups, seedRemaining, buildPassIndex }
) {
  // Mint a missing index, so no caller silently gets the unindexed scans.
  ctx.index ??= buildPassIndex(availableItems, matcher, ctx, { ingredientGroups, seedRemaining });
  const budget = { nodes: 0, capHit: false };
  const frame = {
    availableItems,
    matcher,
    ctx,
    budget,
    groups: ingredientGroups,
    index: ctx.index,
    remaining: seedRemaining(availableItems),
    // `[key, previousValue, ...]` in write order.
    journal: [],
    purse: createPurse(ctx.affordSpendsTogether),
    // Set when a candidate below was dropped for lack of items; the purse nogood reads it.
    itemShort: false,
  };

  const chosenByGroup = Array.from({ length: ingredientGroups.length }, () => null);
  let block = null;
  for (const component of contentionComponents(frame.index, ingredientGroups)) {
    const resolved = resolveContentionComponent(component, frame);
    if (!resolved) return { selection: null, nodes: budget.nodes, capHit: budget.capHit };
    for (const [position, groupIndex] of component.groups.entries()) {
      chosenByGroup[groupIndex] = resolved.chosen[position];
    }
    if (resolved.block) block = resolved.block;
  }

  return {
    selection: composeSelection(chosenByGroup, block),
    nodes: budget.nodes,
    capHit: budget.capHit,
  };
}

/** Assemble the success result from the per-group choices, in author order. */
function composeSelection(chosenByGroup, block) {
  const selectedIngredients = [];
  const plan = [];
  const currencySpends = [];
  for (const choice of chosenByGroup) {
    selectedIngredients.push(choice.option);
    currencySpends.push(...choiceSpends(choice));
    if (!choice.member) plan.push(...choice.plan);
  }
  if (block) plan.push(...block.plan);

  return {
    success: true,
    selectedIngredients,
    plan,
    currencySpends,
    missingGroups: [],
    essenceAllocation: block?.allocation ?? {},
    essencePool: essencePoolFrom(block),
  };
}

/** The indexed fast path, or a search scoped to the component's groups. */
function resolveContentionComponent(component, frame) {
  if (component.groups.length === 1 && !component.ownsBlock) {
    const group = frame.groups[component.groups[0]];
    const choice = firstGroupChoice(group, frame);
    if (!choice) return null;
    if (!choice.member) commitItemPlan(choice.plan, [], frame.remaining);
    frame.purse?.push(choiceSpends(choice));
    return { chosen: [choice], block: null };
  }

  const state = {
    chosen: Array.from({ length: component.groups.length }, () => null),
    essenceMembers: [],
    plan: [],
    block: null,
  };
  return searchComponentGroup(0, component, state, frame) ? state : null;
}

/** Null when the group cannot be satisfied at all. A currency choice's plan is empty, and an All-of
 * choice's plan holds its item parts' entries. */
function firstGroupChoice(group, frame) {
  const nogood = createPurseNogood(frame.purse);
  for (const choice of groupChoices(group, frame)) {
    if (!nogood.skips(choiceSpends(choice))) return choice;
  }
  return null;
}

function searchComponentGroup(position, component, state, frame) {
  const { budget } = frame;
  if (budget.capHit) return false;
  if (position >= component.groups.length) {
    return searchComponentTerminal(component, state, frame);
  }
  if (chargeNode(budget)) return false;

  const group = frame.groups[component.groups[position]];
  const nogood = createPurseNogood(frame.purse);
  for (const choice of groupChoices(group, frame)) {
    if (budget.capHit) return false;
    const spends = choiceSpends(choice);
    if (nogood.skips(spends)) continue;
    const mark = { journal: frame.journal.length, purse: frame.purse?.mark() };
    const itemShortAbove = frame.itemShort;
    frame.itemShort = false;
    state.chosen[position] = choice;
    applyChoice(choice, state, frame, spends);

    if (searchComponentGroup(position + 1, component, state, frame)) return true;

    if (!frame.itemShort && !budget.capHit) nogood.condemn(spends);
    frame.itemShort ||= itemShortAbove;
    state.chosen[position] = null;
    revertChoice(choice, state, frame, mark);
  }
  return false;
}

function searchComponentTerminal(component, state, frame) {
  if (chargeNode(frame.budget)) return false;
  if (!component.ownsBlock || settleEssenceBlock(state, frame)) return true;
  frame.itemShort = true;
  return false;
}

function applyChoice(choice, state, frame, spends) {
  if (choice.member) {
    state.essenceMembers.push(choice.member);
  } else {
    commitItemPlan(choice.plan, state.plan, frame.remaining, frame.journal);
  }
  frame.purse?.push(spends);
}

/** Revert the ledger and the purse to the caller's `mark`. */
function revertChoice(choice, state, frame, mark) {
  if (choice.member) {
    state.essenceMembers.pop();
  } else {
    state.plan.length -= choice.plan.length;
  }
  undoLedger(frame.remaining, frame.journal, mark.journal);
  frame.purse?.popTo(mark.purse);
}

/** Settle the essence block against what the component and tag groups left. */
function settleEssenceBlock(state, frame) {
  const block = resolveEssenceBlock(
    state.essenceMembers,
    frame.availableItems,
    frame.remaining,
    frame.ctx
  );
  if (!block.ok) return false;
  commitItemPlan(block.plan, state.plan, frame.remaining, frame.journal);
  state.block = block;
  return true;
}

function* groupChoices(group, frame) {
  const options = group.options || [];
  const override = resolveGroupOverride(frame.ctx.optionOverrides, group, options);
  if (override) {
    yield* optionChoices(options[override.optionIndex], group, override.heldItemId, frame);
    return;
  }
  for (const option of rankedOptions(options)) yield* optionChoices(option, group, null, frame);
}

/**
 * An All-of ignores `restrictItemId`, since no held-item pick names one of its parts. An option
 * drawing on stock that yields nothing marks the scan `itemShort`.
 */
function* optionChoices(option, group, restrictItemId, scan) {
  if (option?.match?.type === 'currency') {
    const spend = currencySpendFor(option, scan.ctx.affordCurrency);
    if (spend) yield { option, plan: [], currency: spend };
    return;
  }
  let yielded = false;
  const choices = isAllOfOption(option)
    ? allOfChoices(option, scan)
    : optionItemChoices(option, group, restrictItemId, scan);
  for (const choice of choices) {
    yielded = true;
    yield choice;
  }
  if (!yielded) scan.itemShort = true;
}

/** The plan builder's greedy subset first, then alternatives that free contended items. */
function* optionItemChoices(option, group, restrictItemId, scan) {
  if (option?.match?.type === 'essence') {
    const member = essenceBlockMember(group, option);
    if (!essenceMemberIsFundable(member, scan.index?.essence)) return;
    yield { option, plan: [], currency: null, member };
    return;
  }
  yield* componentTagOptionChoices(option, restrictItemId, scan);
}

/** The deterministic `missingGroups` source and the bounded search's fallback. */
function resolveGreedy(availableItems, matcher, ctx, { ingredientGroups, seedRemaining }) {
  const pass = {
    availableItems,
    matcher,
    ctx,
    // The search's scan shape, so the candidate generators read one shape.
    index: ctx.index ?? null,
    remaining: seedRemaining(availableItems),
    plan: [],
    currencySpends: [],
    purse: createPurse(ctx.affordSpendsTogether),
  };
  pass.reserved = reserveFixedSpends(ingredientGroups, pass.purse, (option) =>
    optionSpends(option, ctx.affordCurrency)
  );

  const outcomes = ingredientGroups.map((group) => resolveGroupGreedy(group, pass));

  const members = outcomes.filter((outcome) => outcome.member).map((outcome) => outcome.member);
  const block = resolveEssenceBlock(members, availableItems, pass.remaining, ctx);
  commitItemPlan(block.plan, pass.plan, pass.remaining);

  const { selectedIngredients, missingGroups } = collectGreedyOutcomes(outcomes, block);
  return {
    success: missingGroups.length === 0,
    selectedIngredients,
    plan: pass.plan,
    currencySpends: pass.currencySpends,
    missingGroups,
    essenceAllocation: block.allocation,
    essencePool: essencePoolFrom(block),
  };
}

/** Mutates the pass accumulators. */
function resolveGroupGreedy(group, pass) {
  const options = group.options || [];
  // A player override replaces the first-satisfiable default, and is resolved satisfiable or not.
  const override = resolveGroupOverride(pass.ctx.optionOverrides, group, options);
  if (override) {
    return resolveOptionGreedy(group, options[override.optionIndex], override.heldItemId, pass);
  }
  return resolveFirstSatisfiableGroupGreedy(group, options, pass);
}

/** `{ option }` committed, `{ member }` for the block to settle, or `{ missing }`. */
function resolveOptionGreedy(group, option, heldItemId, pass) {
  if (isAllOfOption(option)) return resolveAllOfGreedy(group, option, pass);
  if (option?.match?.type === 'currency') {
    const spend = currencySpendFor(option, pass.ctx.affordCurrency);
    if (!spend) return { missing: { group, ingredient: option, have: 0, need: option.quantity } };
    const record = { unit: spend.unit, amount: spend.amount, ingredient: option };
    const claimedSpends = chargeGreedySpend(pass, record);
    if (claimedSpends) {
      return {
        missing: { group, ingredient: option, have: 0, need: option.quantity, claimedSpends },
      };
    }
    pass.currencySpends.push(record);
    return { option };
  }
  if (option?.match?.type === 'essence') {
    return { member: essenceBlockMember(group, option) };
  }
  const candidate = buildItemPlanForOption(option, heldItemId, pass);
  if (!candidate.ok) {
    return {
      missing: { group, ingredient: option, have: candidate.have, need: option.quantity },
    };
  }
  commitItemPlan(candidate.plan, pass.plan, pass.remaining);
  return { option };
}

/** An option's spends, each affordable alone, as the greedy pass charges them; null otherwise. */
function optionSpends(option, affordCurrency) {
  if (isAllOfOption(option)) return partSpends(option, affordCurrency);
  const spend = currencySpendFor(option, affordCurrency);
  return spend && [{ unit: spend.unit, amount: spend.amount, ingredient: option }];
}

/** In `rankedOptions` order; the reported shortfall is the one holding the most. */
function resolveFirstSatisfiableGroupGreedy(group, options, pass) {
  let bestMissing = null;
  for (const option of rankedOptions(options)) {
    const outcome = resolveOptionGreedy(group, option, null, pass);
    if (!outcome.missing) return outcome;
    if (!bestMissing || outcome.missing.have > bestMissing.have) bestMissing = outcome.missing;
  }
  return { missing: bestMissing ?? { group } };
}

/** In author order; each essence group's verdict comes from the block partition. */
function collectGreedyOutcomes(outcomes, block) {
  const stateByMember = new Map(
    block.members.map((member, index) => [member, block.requirements[index]])
  );
  const selectedIngredients = [];
  const missingGroups = [];

  for (const outcome of outcomes) {
    if (outcome.option) {
      selectedIngredients.push(outcome.option);
    } else if (outcome.missing) {
      missingGroups.push(outcome.missing);
    } else {
      const state = stateByMember.get(outcome.member);
      if (state?.satisfied) {
        selectedIngredients.push(outcome.member.option);
      } else {
        missingGroups.push({
          group: outcome.member.group,
          ingredient: outcome.member.option,
          // The partition's amount, not the ledger total, which renders `6/4 ✗` for a player
          // who allocated 2 of a needed 4 while holding 6.
          have: state?.delivered ?? 0,
          need: outcome.member.need,
        });
      }
    }
  }

  return { selectedIngredients, missingGroups };
}

/** Null when absent or out of range, so the author-order default applies. */
function resolveGroupOverride(optionOverrides, group, options) {
  const raw = optionOverrides?.[group?.id];
  if (!raw) return null;
  const idx = Number(raw.optionIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) return null;
  return { optionIndex: idx, heldItemId: raw.heldItemId ?? null };
}
