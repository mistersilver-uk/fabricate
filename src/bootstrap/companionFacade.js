/**
 * The companion-contract half of the `game.fabricate` facade, with the refusal-string pairs each
 * gate reports in its own words. Method shorthand, for the reason `./gatheringFacade.js` states.
 */

import { getFabricateFlag, setFabricateFlag } from '../config/flags.js';
import {
  runFormulaPassFail,
  runFormulaProgressive,
  runFormulaRouted,
} from '../systems/checkRoll.js';
import {
  resolveBulkCheckDecision as resolveStandaloneBulkCheckDecision,
  rollActorCheck as rollStandaloneActorCheck,
} from '../systems/companionCheckRoll.js';
import {
  choiceGroupValidationResult,
  validateChoiceGroup as validateResultChoiceGroup,
} from '../systems/companionChoiceGroupContract.js';
import { awardComponents as awardComponentsToActor } from '../systems/companionComponentAward.js';
import {
  CURRENCY_CREDIT_MESSAGE_KEYS,
  COMPONENT_AWARD_MESSAGE_KEYS,
  CHECK_ROLL_MESSAGE_KEYS,
  AFFORDABILITY_MESSAGE_KEYS,
  COMPANION_OUTCOMES,
  KNOWLEDGE_GRANT_MESSAGE_KEYS,
  affordabilityResult,
  bulkCheckDecisionResult,
  checkRollResult,
  componentAwardResult,
  currencyCreditResult,
  gatePooledActorUuids,
  knowledgeGrantResult,
  pooledHoldingsConsumeResult,
  pooledHoldingsReadResult,
} from '../systems/companionContract.js';
import { grantRecipeKnowledge as grantRecipeKnowledgeToActor } from '../systems/companionKnowledgeGrant.js';
import { consumePooledHoldings as consumePooledHoldingsFromActors } from '../systems/companionPooledConsumption.js';
import { readPooledHoldings as readPooledHoldingsAcrossActors } from '../systems/companionPooledHoldings.js';
import {
  describeSystemCheck as describeReferencedCheck,
  rollSystemCheck as rollReferencedCheck,
} from '../systems/companionSystemCheck.js';
import {
  SYSTEM_CHECK_ROLL_MESSAGE_KEYS,
  systemCheckDescription,
  systemCheckRollResult,
} from '../systems/companionSystemCheckContract.js';
import {
  checkWorldCurrencyAffordability,
  creditWorldCurrency,
} from '../systems/currencyAffordance.js';
import { resolvedComponentsFor } from '../systems/scopedEntityReads.js';
import {
  buildInteractiveRollOptions,
  promptBulkCheckRoll,
  promptCheckRoll,
} from '../ui/svelte/apps/crafting/rollPrompt.js';
import { localize as bridgeLocalize } from '../ui/svelte/util/foundryBridge.js';
import { findById, getDefinitionIndex } from '../utils/definitionIndex.js';
import { diceEngine } from '../utils/rollFormulaRollability.js';

import { deprecate } from './gatheringRuntime.js';

// No pair for `resolveBulkCheckDecision`: it takes no `actorId` and never reaches the preamble.
const ROLL_ACTOR_CHECK_GATE_KEYS = Object.freeze({
  gmOnlyKey: CHECK_ROLL_MESSAGE_KEYS[COMPANION_OUTCOMES.gmOnly],
  noActorKey: CHECK_ROLL_MESSAGE_KEYS[COMPANION_OUTCOMES.noActor],
});

/**
 * The request's own data `evaluation`, read without invoking an accessor; `null` (which the leaf
 * refuses after its call-site and roll-decision gates) for an accessor, an inherited key below
 * `Object.prototype` or a throwing reflection. A key only on `Object.prototype` is pollution.
 */
function readRequestEvaluation(request) {
  try {
    for (let record = request; record !== null && record !== Object.prototype; ) {
      const descriptor = Object.getOwnPropertyDescriptor(record, 'evaluation');
      if (descriptor) {
        return record === request && Object.hasOwn(descriptor, 'value') ? descriptor.value : null;
      }
      record = Object.getPrototypeOf(record);
    }
    return;
  } catch {
    return null;
  }
}

// Each member refuses in its own words, so award and credit keep separate pairs.
const AWARD_COMPONENTS_GATE_KEYS = Object.freeze({
  gmOnlyKey: COMPONENT_AWARD_MESSAGE_KEYS[COMPANION_OUTCOMES.gmOnly],
  noActorKey: COMPONENT_AWARD_MESSAGE_KEYS[COMPANION_OUTCOMES.noActor],
});

const CREDIT_CURRENCY_GATE_KEYS = Object.freeze({
  gmOnlyKey: CURRENCY_CREDIT_MESSAGE_KEYS[COMPANION_OUTCOMES.gmOnly],
  noActorKey: CURRENCY_CREDIT_MESSAGE_KEYS[COMPANION_OUTCOMES.noActor],
});

const ROLL_SYSTEM_CHECK_GATE_KEYS = Object.freeze({
  gmOnlyKey: SYSTEM_CHECK_ROLL_MESSAGE_KEYS[COMPANION_OUTCOMES.gmOnly],
  noActorKey: SYSTEM_CHECK_ROLL_MESSAGE_KEYS[COMPANION_OUTCOMES.noActor],
});

// The two pooled members have no pair: they branch on `gate.outcome` and build their
// own result, never reading the set-valued preamble's `message`.

/** The one owner test, `OWNER` on the actor for the current user, read `=== true`. */
const callerOwns = (actor) => actor?.testUserPermission?.(game.user, 'OWNER') === true;

/**
 * The pooled address rule: an Actor outside any compendium, else `null`. `strict: false` answers a
 * pack-embedded address `null` rather than throwing.
 */
export function resolvePooledActor(uuid) {
  const addressed = globalThis.fromUuidSync?.(uuid, { strict: false }) ?? null;
  if (addressed?.documentName !== 'Actor') return null;
  return addressed.inCompendium === true ? null : addressed;
}

/**
 * The knowledge grant's seams over `fabricate`'s managers, read when each seam is called. Not a
 * slice member, so it adds nothing to `game.fabricate`; the effect executor shares it.
 */
export function knowledgeGrantSeams(fabricate) {
  return {
    resolveRecipe: (id) => fabricate.recipeManager?.getRecipe?.(id) ?? null,
    resolveSystem: (recipe) =>
      fabricate.craftingSystemManager?.getSystem?.(recipe?.craftingSystemId) ?? null,
    isObservable: (system) =>
      fabricate.recipeVisibilityService?.isLearnedKnowledgeObservable?.(system) === true,
    readFlag: (actor, key, fallback) => getFabricateFlag(actor, key, fallback),
    writeFlag: (actor, key, value) => setFabricateFlag(actor, key, value),
  };
}

const LEGACY_WRITER_DOCS =
  'https://mistersilver-uk.github.io/fabricate/api/#moving-off-the-legacy-writers';
/** Each legacy writer's replacement, a one-effect operation of the named kind. */
const LEGACY_WRITER_REPLACEMENTS = Object.freeze({
  awardComponents: 'submitCompanionOperation with a componentAward effect',
  creditCurrency: 'submitCompanionOperation with a currencyCredit effect',
  consumePooledHoldings: 'submitCompanionOperation with a pooledHoldingsConsume effect',
});
// An operation names payers and recipients by world-actor id, so it cannot replace a token call.
const isWorldActor = (actor) => actor?.isToken !== true && actor?.inCompendium !== true;

// Member order is deliberate: adjacent near-identical delegators here, or in the harness mirror,
// form one duplicated run over the Sonar bar.
export const companionFacade = {
  /**
   * The one authorization rule for every GM-gated, actor-targeted member, in
   * `companion-api/spec.md` § Behavioural Member Rules' GM, actor, readiness order. The GM
   * Knowledge surface's shell holds a second copy across the facade/UI boundary.
   */
  _requireGmActor(actorId, { gmOnlyKey, noActorKey }) {
    if (game.user?.isGM !== true) {
      return { actor: null, outcome: COMPANION_OUTCOMES.gmOnly, message: gmOnlyKey };
    }
    const actor = this._resolveCraftingActor(actorId);
    if (!actor) {
      return { actor: null, outcome: COMPANION_OUTCOMES.noActor, message: noActorKey };
    }
    return { actor, outcome: null, message: null };
  },

  /**
   * The one owner predicate: a GM takes `_requireGmActor`, and a non-GM must hold `OWNER` of the
   * resolved actor. An unknown and an unowned actor both answer `gmOnly`, so no answer probes.
   */
  _requireOwnerActor(actorId, keys) {
    if (game.user?.isGM === true) return this._requireGmActor(actorId, keys);
    const actor = this._resolveCraftingActor(actorId);
    if (!callerOwns(actor)) {
      return { actor: null, outcome: COMPANION_OUTCOMES.gmOnly, message: keys.gmOnlyKey };
    }
    return { actor, outcome: null, message: null };
  },

  /** The set-valued `_requireGmActor` for the pooled members, addressed by UUID. */
  _requireGmActors(actorUuids) {
    if (game.user?.isGM !== true) {
      return { actors: null, outcome: COMPANION_OUTCOMES.gmOnly, messageData: null };
    }
    return gatePooledActorUuids(actorUuids, { resolveActor: resolvePooledActor });
  },

  /**
   * The set-valued owner predicate: a GM takes `_requireGmActors`, and a non-GM must own every
   * resolved actor. An unresolved or unowned address answers `gmOnly`, as does a set with none,
   * so no answer probes; a malformed or repeating list of owned actors stays `invalidActorUuids`.
   */
  _requireOwnerActors(actorUuids) {
    if (game.user?.isGM === true) return this._requireGmActors(actorUuids);
    let unreadable = false;
    const gate = gatePooledActorUuids(actorUuids, {
      // A throw still marks the address unreadable, and goes on to the gate, which logs it.
      resolveActor: (uuid) => {
        let owned = null;
        try {
          const actor = resolvePooledActor(uuid);
          if (callerOwns(actor)) owned = actor;
        } finally {
          unreadable ||= owned === null;
        }
        return owned;
      },
    });
    // Any unresolved, throwing or unowned address set `unreadable`, so no `noActor` reaches here.
    if (unreadable) {
      return { actors: null, outcome: COMPANION_OUTCOMES.gmOnly, messageData: null };
    }
    return gate;
  },

  /**
   * Clear one actor's learned recipes and scoped discovery for one system, or all when `systemId`
   * is null. GM-gated, since it writes player-owned actor state and, for `total`-scope
   * books, a world setting. Never throws.
   */
  async resetActorKnowledge({ actorId = null, systemId = null, freeLearnBudget = true } = {}) {
    const gate = this._requireGmActor(actorId, {
      gmOnlyKey: 'FABRICATE.Knowledge.Reset.GMOnly',
      noActorKey: 'FABRICATE.Knowledge.Reset.NoActor',
    });
    if (gate.outcome) return { success: false, message: gate.message };
    const actor = gate.actor;
    const service = this.recipeVisibilityService;
    const result = systemId
      ? await service.forgetSystemLearnedRecipes(actor, systemId, { freeLearnBudget })
      : await service.forgetAllLearnedRecipes(actor, { freeLearnBudget });
    return {
      success: result.success === true,
      message: 'FABRICATE.Knowledge.Reset.Success',
      messageData: { actor: actor.name, count: result.count || 0, systemId },
    };
  },

  /**
   * Teach one recipe with no owned book. Unbounded, so it is a free function rather
   * than on `RecipeVisibilityService`, which is handed out ungated to any player's console.
   * Preconditions 1-3 only.
   */
  async grantRecipeKnowledge({ actorId = null, recipeId = null, grantedBy = null } = {}) {
    const gate = this._requireGmActor(actorId, {
      gmOnlyKey: KNOWLEDGE_GRANT_MESSAGE_KEYS[COMPANION_OUTCOMES.gmOnly],
      noActorKey: KNOWLEDGE_GRANT_MESSAGE_KEYS[COMPANION_OUTCOMES.noActor],
    });
    // The preamble decides first, then readiness, which is read rather than thrown by
    // `_requireReady()` because these members never throw.
    if (gate.outcome || this.ready !== true) {
      return knowledgeGrantResult(gate.outcome ?? COMPANION_OUTCOMES.notReady);
    }
    return await grantRecipeKnowledgeToActor(
      { actor: gate.actor, recipeId, grantedBy },
      knowledgeGrantSeams(this)
    );
  },

  /**
   * Against the world coin ladder, so no `requirements.currency` toggle; writes
   * nothing. GM-gated also because a `macro`-strategy world runs GM macro code on caller arguments.
   */
  async checkAffordability({ actorId = null, unitId = null, amount = null } = {}) {
    const gate = this._requireGmActor(actorId, {
      gmOnlyKey: AFFORDABILITY_MESSAGE_KEYS[COMPANION_OUTCOMES.gmOnly],
      noActorKey: AFFORDABILITY_MESSAGE_KEYS[COMPANION_OUTCOMES.noActor],
    });
    if (gate.outcome || this.ready !== true) {
      return affordabilityResult(gate.outcome ?? COMPANION_OUTCOMES.notReady);
    }
    return await checkWorldCurrencyAffordability(
      gate.actor,
      { unitId, amount },
      this._worldCurrencySeams()
    );
  },

  /** No `isElectedExecutor`: the check writes nothing; the writers add it. */
  _worldCurrencySeams() {
    return {
      getCurrencyConfig: () => this.currencyConfigStore?.get?.() ?? null,
      actorPropertyCoinSpender: this.actorPropertyCoinSpender,
      actorInventoryCoinSpender: this.actorInventoryCoinSpender,
    };
  },

  /**
   * Against the world coin ladder, through the spender's `refund`, where
   * `caller: 'award'` tells a credit from a cancel. Not idempotent.
   */
  async creditCurrency({ actorId = null, unitId = null, amount = null, callSite = null } = {}) {
    const gate = this._requireGmActor(actorId, CREDIT_CURRENCY_GATE_KEYS);
    if (gate.outcome || this.ready !== true) {
      return currencyCreditResult(gate.outcome ?? COMPANION_OUTCOMES.notReady);
    }
    this._noticeLegacyWriter('creditCurrency', [gate.actor]);
    return await creditWorldCurrency(
      gate.actor,
      { unitId, amount, callSite },
      {
        ...this._worldCurrencySeams(),
        isElectedExecutor: () => game.users?.activeGM?.id === game.user?.id,
      }
    );
  },

  /**
   * `findComponentItems` is the published matcher, so what the read counts and the consume takes
   * cannot disagree. Three leaf seams stay defaulted, like `createOrStack` for award.
   */
  _pooledHoldingsSeams() {
    return {
      ...this._worldCurrencySeams(),
      listSystems: () => this.craftingSystemManager?.getSystems?.() ?? [],
      craftingSystemManager: this.craftingSystemManager,
      findComponentItems: (actor, component, system) =>
        this.craftingEngine?.findComponentItems?.(actor, component, system) ?? [],
      isGm: game.user?.isGM === true,
    };
  },

  /** For a GM or the owner of every actor; § The Read Is Not A Reservation. */
  async readPooledHoldings({ actorUuids = null, costs = null } = {}) {
    const gate = this._requireOwnerActors(actorUuids);
    if (gate.outcome || this.ready !== true) {
      return pooledHoldingsReadResult(
        gate.outcome ?? COMPANION_OUTCOMES.notReady,
        gate.messageData
      );
    }
    return await readPooledHoldingsAcrossActors(
      gate.actors,
      { costs },
      this._pooledHoldingsSeams()
    );
  },

  /**
   * No `resolveActor` or `isGm`: both gates live in the facade. The prompts are seams because both
   * auto-confirm where there is no `DialogV2`.
   */
  // eslint-disable-next-line unicorn/prefer-short-arrow-method -- a slice member is installed on the prototype and must stay method shorthand; an arrow loses `this`.
  _companionCheckSeams() {
    return {
      isElectedExecutor: () => game.users?.activeGM?.id === game.user?.id,
      hasDiceEngine: () => typeof globalThis.Roll === 'function',
      localize: (key, fallback) => {
        const resolved = bridgeLocalize(key);
        return typeof resolved === 'string' && resolved !== '' && resolved !== key
          ? resolved
          : fallback;
      },
      prompt: promptCheckRoll,
      promptBulk: promptBulkCheckRoll,
      runPassFail: runFormulaPassFail,
      runProgressive: runFormulaProgressive,
      buildRollOptions: buildInteractiveRollOptions,
    };
  },

  /** Roll one formula for one actor, graded or ungraded. */
  async rollActorCheck(request = {}) {
    const {
      actorId = null,
      callSite = null,
      formula = null,
      dc = null,
      compare = null,
      label = null,
      interactive = false,
      rollDecision = null,
      additionalDice = 0,
    } = request;
    const gate = this._requireGmActor(actorId, ROLL_ACTOR_CHECK_GATE_KEYS);
    if (gate.outcome || this.ready !== true) {
      return checkRollResult(gate.outcome ?? COMPANION_OUTCOMES.notReady);
    }
    return await rollStandaloneActorCheck(
      {
        actor: gate.actor,
        callSite,
        formula,
        dc,
        compare,
        label,
        interactive,
        rollDecision,
        additionalDice,
        evaluation: readRequestEvaluation(request),
      },
      this._companionCheckSeams()
    );
  },

  /**
   * One roll decision for the caller's N rolls; rolls nothing. GM-gated inline, since
   * `_requireGmActor` is for actor-targeted members.
   */
  async resolveBulkCheckDecision({ callSite = null, formulas = null } = {}) {
    const gmOnly = game.user?.isGM === true ? null : COMPANION_OUTCOMES.gmOnly;
    if (gmOnly || this.ready !== true) {
      return bulkCheckDecisionResult(gmOnly ?? COMPANION_OUTCOMES.notReady);
    }
    return await resolveStandaloneBulkCheckDecision(
      { callSite, formulas },
      this._companionCheckSeams()
    );
  },

  /**
   * `createOrStack` is left to the leaf's shared default, so the create primitive has
   * one spelling and no facade change can route the award past it.
   */
  _componentAwardSeams() {
    return {
      resolveSystem: (systemId) => this.craftingSystemManager?.getSystem?.(systemId) ?? null,
      resolveComponent: (system, componentId) =>
        findById(getDefinitionIndex(resolvedComponentsFor(system)), componentId) ?? null,
      findComponentItems: (actor, component, system) =>
        this.craftingEngine?.findComponentItems?.(actor, component, system) ?? [],
      resolveSourceItem: (uuid) => fromUuid(uuid),
      isElectedExecutor: () => game.users?.activeGM?.id === game.user?.id,
    };
  },

  /**
   * `companion-api/spec.md` § The Award Members. Preconditions 1-3; the leaf owns the
   * call-site gate, the election and `awards` validation. Not idempotent.
   */
  async awardComponents({ actorId = null, systemId = null, awards = null, callSite = null } = {}) {
    const gate = this._requireGmActor(actorId, AWARD_COMPONENTS_GATE_KEYS);
    if (gate.outcome || this.ready !== true) {
      return componentAwardResult(gate.outcome ?? COMPANION_OUTCOMES.notReady);
    }
    this._noticeLegacyWriter('awardComponents', [gate.actor]);
    return await awardComponentsToActor(
      gate.actor,
      { systemId, awards, callSite },
      this._componentAwardSeams()
    );
  },

  /** The component trio matches the award's: award, salvage and take share one matcher. */
  _pooledConsumptionSeams() {
    return {
      ...this._worldCurrencySeams(),
      isElectedExecutor: () => game.users?.activeGM?.id === game.user?.id,
      resolveSystem: (systemId) => this.craftingSystemManager?.getSystem?.(systemId) ?? null,
      resolveComponent: (system, componentId) =>
        findById(getDefinitionIndex(resolvedComponentsFor(system)), componentId) ?? null,
      findComponentItems: (actor, component, system) =>
        this.craftingEngine?.findComponentItems?.(actor, component, system) ?? [],
    };
  },

  /** Take costs from a set of characters; § The Pooled Holdings Members. */
  async consumePooledHoldings({ actorUuids = null, callSite = null, costs = null } = {}) {
    const gate = this._requireGmActors(actorUuids);
    if (gate.outcome || this.ready !== true) {
      return pooledHoldingsConsumeResult(
        gate.outcome ?? COMPANION_OUTCOMES.notReady,
        gate.messageData
      );
    }
    this._noticeLegacyWriter('consumePooledHoldings', gate.actors);
    return await consumePooledHoldingsFromActors(
      gate.actors,
      { callSite, costs },
      this._pooledConsumptionSeams()
    );
  },

  /** The shared once-per-session deprecation notice; a seam, so a test can record each call. */
  _deprecationNotice(member, replacement, documentation) {
    deprecate(member, replacement, documentation);
  },

  /**
   * Warn that a legacy writer has an operation replacement, after its gates passed and only for
   * world actors. Never throws, so the answer is the one the member always gave.
   */
  _noticeLegacyWriter(member, actors) {
    try {
      if (!actors.every(isWorldActor)) return;
      this._deprecationNotice(member, LEGACY_WRITER_REPLACEMENTS[member], LEGACY_WRITER_DOCS);
    } catch {
      // A notice that throws is dropped; the write goes on.
    }
  },

  /**
   * The declared exception to the GM gate: it answers about the caller's own request, reads no
   * actor and writes nothing; § The Choice Group Validator.
   */
  async validateChoiceGroup(request) {
    if (this.ready !== true) return choiceGroupValidationResult(COMPANION_OUTCOMES.notReady);
    return validateResultChoiceGroup(request, diceEngine());
  },

  /** The check-roll seams, plus the system, the gathering mode and the modifier library. */
  _systemCheckSeams() {
    return {
      ...this._companionCheckSeams(),
      isGm: game.user?.isGM === true,
      resolveSystem: (systemId) => this.craftingSystemManager?.getSystem?.(systemId) ?? null,
      // `{ mode, checkEnabled }`; with no gathering service, the legacy d100 with its check on.
      readGatheringResolution: (system) =>
        this.gatheringRichStateService?.gatheringResolution?.(system) ?? {
          mode: 'd100',
          checkEnabled: true,
        },
      librariesStore: this.characterLibrariesStore ?? null,
      runRouted: runFormulaRouted,
    };
  },

  /** Ungated and writing nothing; an `actorId` the caller may not read ranks as no actor. */
  async describeSystemCheck({ systemId = null, checkKind = null, actorId = null } = {}) {
    if (this.ready !== true) return systemCheckDescription(COMPANION_OUTCOMES.notReady);
    return describeReferencedCheck(
      { systemId, checkKind },
      { ...this._systemCheckSeams(), actor: this._resolveCraftingActor(actorId) }
    );
  },

  /** Roll a System Check Reference for a GM or the actor's owner; § The System Check Members. */
  async rollSystemCheck(request = {}) {
    const {
      actorId = null,
      callSite = null,
      systemId = null,
      checkKind = null,
      modifierIds = null,
      overrides = null,
      label = null,
      interactive = false,
      rollDecision = null,
    } = request;
    const gate = this._requireOwnerActor(actorId, ROLL_SYSTEM_CHECK_GATE_KEYS);
    if (gate.outcome || this.ready !== true) {
      return systemCheckRollResult(gate.outcome ?? COMPANION_OUTCOMES.notReady);
    }
    return await rollReferencedCheck(
      {
        actor: gate.actor,
        callSite,
        systemId,
        checkKind,
        modifierIds,
        overrides,
        label,
        interactive,
        rollDecision,
      },
      this._systemCheckSeams()
    );
  },
};
