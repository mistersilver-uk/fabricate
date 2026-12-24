/**
 * Shared fixtures for the internal pooled take and the effect kind that runs it: owned stacks whose
 * saved data is `_source`, a payer whose embedded writes keep Foundry's order, and the seams.
 */
import { ActorPropertyCoinSpender } from '../../src/systems/CoinSpenders.js';

import { PooledActorFake, pooledSeams } from './pooled-currency-fixtures.js';

export const QUANTITY_PATH = 'system.count.value';

/** An owned stack whose saved data is its `_source`, as a Foundry document's is. */
export function addStack(actor, id, quantity, componentId = 'hide') {
  const item = {
    id,
    uuid: `${actor.uuid}.Item.${id}`,
    parent: actor,
    componentId,
    _source: { _id: id, componentId, system: { count: { value: quantity } } },
    get system() {
      return this._source.system;
    },
    toObject: () => structuredClone(item._source),
  };
  actor.items.push(item);
  return item;
}

export const savedQuantity = (item) => item._source.system.count.value;

/**
 * An actor whose embedded writes keep Foundry's order: `preUpdate` may change a change, the batch
 * is saved, then answered. `faults[method]` holds one entry per call: `refused` rejects before the
 * save and `saved` after it. `dropIds` are left out, unsaved, as a vetoed document is.
 */
export class TakeActor extends PooledActorFake {
  constructor(name, log = [], currency = {}) {
    super(name, currency);
    this.log = log;
    this.faults = { update: [], delete: [], create: [] };
    this.dropIds = new Set();
    this.preUpdate = (value) => value;
  }

  async update(payload) {
    this.log.push(`coin:${this.name}`);
    return super.update(payload);
  }

  async write(method, entries, apply) {
    this.log.push(`${method}:${this.name}`);
    const fault = this.faults[method].shift() ?? null;
    if (fault === 'refused') throw new Error('refused before saving');
    const kept = entries.filter((entry) => !this.dropIds.has(entry?._id ?? entry));
    const answer = kept.map((entry) => apply(entry));
    if (fault === 'saved') throw new Error('saved, then a server handler threw');
    return answer;
  }

  updateEmbeddedDocuments(type, updates) {
    return this.write('update', updates, (update) => {
      const item = this.items.find((candidate) => candidate.id === update._id);
      item._source.system.count.value = this.preUpdate(update[QUANTITY_PATH]);
      return item;
    });
  }

  deleteEmbeddedDocuments(type, ids) {
    const remove = (id) =>
      this.items.splice(
        this.items.findIndex((item) => item.id === id),
        1
      )[0];
    return this.write('delete', ids, remove);
  }

  createEmbeddedDocuments(type, payloads) {
    const restore = (data) => addStack(this, data._id, data.system.count.value, data.componentId);
    return this.write('create', payloads, restore);
  }
}

export const TAKE_SYSTEM = {
  id: 'sys',
  tags: ['pelt'],
  components: [{ id: 'hide', tags: ['pelt'] }, { id: 'ore' }],
};

/** The pooled take's seams over `TAKE_SYSTEM` and the default coin world. */
export function takeSeams({ world, ...overrides } = {}) {
  return {
    isElectedExecutor: () => true,
    resolveSystem: (systemId) => (systemId === TAKE_SYSTEM.id ? TAKE_SYSTEM : null),
    resolveComponent: (system, componentId) =>
      system.components.find((entry) => entry.id === componentId) ?? null,
    findComponentItems: (actor, wanted) =>
      actor.items.filter((item) => item.componentId === wanted.id),
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
    ...pooledSeams(world),
    ...overrides,
  };
}

export const component = (quantity, componentId = 'hide') => ({
  type: 'component',
  systemId: TAKE_SYSTEM.id,
  componentId,
  quantity,
});
export const coin = (amount) => ({ type: 'currency', unitId: 'gp', amount });
export const pelt = (quantity) => ({
  type: 'tag',
  systemId: TAKE_SYSTEM.id,
  tag: 'pelt',
  quantity,
});
