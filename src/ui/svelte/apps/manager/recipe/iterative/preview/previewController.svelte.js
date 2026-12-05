/**
 * The recipe editor Preview's controller (`ui-entity-editors` § Iterative Recipe Preview): one per
 * editor, so a dry run survives tab switches. It holds the dry run, its epoch, the pending press,
 * the reset notice and the announcement. A reply started under an older epoch is dropped.
 */
import {
  createDryRun,
  nextDryRunStep,
  refuseDryRun,
  setDryRunCircumstance,
  startDryRunStep,
  takeDryRunAction,
  treatDryRunRequirement,
  withDryRunGate,
} from './iterativeDryRun.js';
import { decideDryRunCheck, rollPreviewCheck } from './previewCheck.js';
import { newPreviewSeed } from './previewDice.js';

/**
 * A dry run's key: what, changed, resets it. The fingerprint skips the recipe's `metadata`, which
 * `Recipe.fromJSON` stamps with the clock when a draft carries none.
 */
const keyOf = ({ recipeId, actorId, terms }) => ({
  recipeId: recipeId ?? null,
  actorId: actorId ?? null,
  fingerprint: JSON.stringify(
    terms ? { ...terms, recipe: { ...terms.recipe, metadata: null } } : null
  ),
});

class PreviewController {
  dryRun = $state(null);
  epoch = $state(0);
  pending = $state(null);
  resetNotice = $state(false);
  announcement = $state('');
  /** The chosen character id, or `null` before the GM picks one. */
  actorId = $state(null);
  /** How a checked press decides its check, `roll` or `choose`. */
  mode = $state('roll');
  // The inputs the dry run was built from; plain, so `sync` reads no state it writes.
  #key = null;
  #inputs = null;
  // The last gate `sync` was given, plain so a repeat sync compares raw references.
  #gate = null;
  #seams;

  constructor(seams) {
    this.#seams = seams;
  }

  #reset(notice) {
    this.epoch += 1;
    this.pending = null;
    this.announcement = '';
    this.resetNotice = notice;
    this.mode = 'roll';
    const { terms, actor, gate } = this.#inputs;
    const { newSeed, Twister } = this.#seams;
    this.dryRun = createDryRun({ terms, actor, seed: newSeed(), Twister, gate });
  }

  /**
   * Builds the dry run on first call, and again when the recipe, the character or the terms
   * change. Answers `'created'`, `'actor'`, `'terms'` or `null` when nothing reset.
   * `prerequisites`, the live union, `system`, `draft` and the staged `components` and
   * `currencyUnits` form the dry run's start gate and never reset it; without a union no
   * requirement is judged.
   */
  sync({
    recipeId,
    actorId,
    actor = null,
    terms,
    prerequisites = null,
    system = null,
    draft = null,
    components = null,
    currencyUnits = null,
  }) {
    const held = this.#gate;
    const changed =
      !held ||
      held.system !== system ||
      held.recipe !== draft ||
      held.prerequisites !== prerequisites ||
      held.materials.components !== components ||
      held.materials.currencyUnits !== currencyUnits;
    const materials = { components, currencyUnits };
    const gate = changed ? { system, recipe: draft, prerequisites, materials } : held;
    this.#gate = gate;
    const next = keyOf({ recipeId, actorId, terms });
    const previous = this.#key;
    this.#inputs = { terms, actor, gate };
    this.#key = next;
    if (!previous || previous.recipeId !== next.recipeId) {
      this.#reset(false);
      return 'created';
    }
    if (previous.actorId !== next.actorId) {
      this.#reset(false);
      return 'actor';
    }
    if (previous.fingerprint === next.fingerprint) {
      if (changed && this.dryRun) this.dryRun = withDryRunGate(this.dryRun, gate);
      return null;
    }
    this.#reset(true);
    return 'terms';
  }

  /** Starts the ready step; answers whether it was refused. */
  start() {
    if (!this.dryRun || this.pending) return false;
    this.dryRun = startDryRunStep(this.dryRun);
    this.resetNotice = false;
    return Boolean(this.dryRun.last?.refusal);
  }

  /**
   * Decides the press's check, then takes the attempt, its materials judged by `materialBasis`;
   * `{ dropped }` when a reset or `dispose` came first, else `{ ended }`. One press is in flight.
   */
  async press(
    actionId,
    { mode = 'roll', outcomeId = null, plan = null, materialBasis = null } = {}
  ) {
    if (!this.dryRun || this.pending) return { dropped: true };
    const startedUnder = this.epoch;
    this.pending = { actionId };
    const { rollCheck } = this.#seams;
    const decided = await decideDryRunCheck(this.dryRun, actionId, {
      mode,
      outcomeId,
      plan,
      rollCheck,
    });
    if (startedUnder !== this.epoch) return { dropped: true };
    this.pending = null;
    const { check, checkResult } = decided;
    this.dryRun = decided.refusal
      ? refuseDryRun(this.dryRun, decided.refusal)
      : takeDryRunAction(this.dryRun, actionId, check, { checkResult, materialBasis });
    return { dropped: false, ended: this.dryRun.phase === 'ended' };
  }

  next() {
    if (this.dryRun && !this.pending) this.dryRun = nextDryRunStep(this.dryRun);
  }

  restart() {
    if (this.#inputs) this.#reset(false);
  }

  /** Treats the unmet requirement `id` as met, or no longer; the dry run holds it until a reset. */
  treatAsMet(id, on = true) {
    if (!this.dryRun || this.pending) return;
    this.dryRun = treatDryRunRequirement(this.dryRun, id, on);
  }

  /** Sets the next session's circumstance; refused while a roll is pending. */
  chooseCircumstance(id) {
    if (this.dryRun && !this.pending) this.dryRun = setDryRunCircumstance(this.dryRun, id);
  }

  chooseActor(id) {
    this.actorId = id;
  }

  chooseMode(mode) {
    this.mode = mode === 'choose' ? 'choose' : 'roll';
  }

  announce(sentence) {
    this.announcement = sentence ?? '';
  }

  /** Drops every pending reply, as the editor closes. */
  dispose() {
    this.epoch += 1;
    this.pending = null;
  }
}

/** `newSeed` mints each dry run's seed, `Twister` its dice and `rollCheck` a Roll-mode check. */
export function createPreviewController({
  newSeed = newPreviewSeed,
  Twister,
  rollCheck = rollPreviewCheck,
} = {}) {
  return new PreviewController({ newSeed, Twister, rollCheck });
}
