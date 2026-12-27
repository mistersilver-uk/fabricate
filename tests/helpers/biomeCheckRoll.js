/**
 * The fixtures the biome check term tests share: a dice engine that totals appended terms, a
 * gathering actor, the routed system check and a task placed in a place with given biomes.
 */
import {
  biomeCheckTermsEntry,
  placedBiomeCheck,
} from '../../src/systems/gatheringBiomeCheckTerm.js';

/**
 * A dice engine whose total for a check formula is `main` plus every appended `± N[label]` term,
 * and whose total for a biome expression is `terms[formula]`; `built` lists every formula it was
 * asked to roll, in order. A formula holding `((` cannot be read.
 */
export function installBiomeRoll({ main = 10, terms = {} } = {}) {
  const built = [];
  const saved = globalThis.Roll;
  class FakeRoll {
    constructor(formula) {
      this.formula = String(formula);
      if (this.formula.includes('((')) throw new Error('unreadable');
      built.push(this.formula);
      const appended = [...this.formula.matchAll(/([+-])\s*(\d+)\[/g)].reduce(
        (sum, [, sign, value]) => sum + (sign === '-' ? -1 : 1) * Number(value),
        0
      );
      this.total = Object.hasOwn(terms, this.formula) ? terms[this.formula] : main + appended;
      const die = { result: this.total, active: true };
      this.dice = [{ number: 1, faces: 20, total: this.total, results: [die] }];
    }
    async evaluate() {
      return this;
    }
    evaluateSync() {
      return this;
    }
    async toMessage() {
      return { id: 'message' };
    }
    static validate() {
      return true;
    }
    static replaceFormulaData(formula, data) {
      return String(formula).replaceAll(/@([\w.]+)/g, (_match, key) =>
        String(key.split('.').reduce((node, part) => node?.[part], data) ?? 0)
      );
    }
  }
  Object.assign(globalThis, { Roll: FakeRoll });
  return { built, restore: () => Object.assign(globalThis, { Roll: saved }) };
}

export const actor = {
  uuid: 'Actor.g',
  name: 'Scavenger',
  system: {},
  getRollData: () => ({ skills: { survival: 4 } }),
};

/** A runtime task placed in a place whose biomes and aggregation are given. */
export function placedTask(task, { biomes = ['forest'], aggregation = 'strongestOfEach' } = {}) {
  const normalized = {
    biomeCheckTerms: biomeCheckTermsEntry(task.terms, task.biomes).biomeCheckTerms,
  };
  const place = { environment: { biomes }, rules: { biomeModifierAggregation: aggregation } };
  return { ...task.runtime, ...placedBiomeCheck(normalized, place) };
}

/** The routed system check over DC 15, relative tiers, with `dcScope`. */
export function routedCheck(overrides = {}) {
  return {
    rollFormula: '1d20',
    dc: 15,
    type: 'relative',
    thresholdMode: 'meet',
    relativeOutcomes: [
      { id: 't-yield', name: 'Yield', success: true, dc: 0 },
      { id: 't-ruin', name: 'Ruined', success: false, dc: -10 },
    ],
    fixedOutcomes: [],
    ...overrides,
  };
}

export const biomeRuntime = (
  mode,
  terms = [{ biomeId: 'forest', formula: '1d4', dcShift: null }]
) =>
  placedTask({
    biomes: ['forest'],
    terms,
    runtime: { id: 'task-a', name: 'Forage', resolutionMode: mode, checkEnabled: true },
  });
