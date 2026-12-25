/**
 * Recording what a write already sent did once the election moves: the held-claim context's
 * claim page check, and the executor recording a settlement only while the server shows the
 * run's own claim page, whoever is elected.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createCompanionOperationEffectExecutor } from '../src/systems/companionOperationEffects.js';
import { createHeldClaimContext } from '../src/systems/journalRunHeldClaim.js';

import {
  CLAIM,
  OPERATION_ID,
  makeWorldActor,
  rewardPlan,
  rewardWorld,
} from './helpers/companionRewardWorld.js';

const SYSTEM = Object.freeze({ id: 'sys-1', name: 'Test System' });

function seamsFor(hero, overrides = {}) {
  return {
    resolveActor: (id) => (id === hero.id ? hero : null),
    resolveSystem: (id) => (id === SYSTEM.id ? SYSTEM : null),
    resolveComponent: (_system, id) => ({ id, name: id, registeredItemUuid: null }),
    findComponentItems: async (actor, component) =>
      actor.items.filter((item) => item.name === component.name),
    resolveSourceItem: async () => null,
    resolveRecipe: (id) => ({ id }),
    resolveRecipeSystem: () => SYSTEM,
    isKnowledgeObservable: (system) => system === SYSTEM,
    readFlag: (actor, key, fallback) => actor._source.flags.fabricate?.fabricate?.[key] ?? fallback,
    writeFlag: (actor, key, value) => actor.update({ [`flags.fabricate.fabricate.${key}`]: value }),
    ...overrides,
  };
}

const award = (effectId) => [
  effectId,
  'componentAward',
  {
    systemId: SYSTEM.id,
    recipients: [{ actorId: 'hero', awards: [{ componentId: 'iron', quantity: 2 }] }],
  },
];

const grant = (effectId) => [
  effectId,
  'recipeKnowledgeGrant',
  { grantedBy: 'Quest', recipients: [{ actorId: 'hero', recipeIds: ['recipe-a'] }] },
];

async function accept(world, effects) {
  const answer = await world
    .store()
    .accept({ operationId: OPERATION_ID, plan: rewardPlan(effects) });
  assert.equal(answer.status, 'accepted');
}

/**
 * Run the executor once. Claim checks: the subwrite's start and after its intent are held, later
 * ones follow `electedAfter`, as when the election moves while the write is out; `held` replaces
 * that rule.
 */
async function run(world, seams, { pageHeld = () => true, electedAfter = false, held } = {}) {
  const executor = createCompanionOperationEffectExecutor({ ...seams, clock: world.clock });
  const { record } = await world.store().read(OPERATION_ID);
  const claim = world.heldClaim(held ?? ((call) => call < 3 || electedAfter), pageHeld);
  const summary = await executor({ record, heldClaim: claim });
  return { summary, claim };
}

const subwrite = (world, index = 0) => world.record().effectStates[index].evidence.subwrites[0];
const outcome = ({ reason, recoveryRequired }) => [reason, recoveryRequired];

describe('claimPageStillHeld', () => {
  function context({ elected = false, claim, answer, lockLost = false, held = true } = {}) {
    const ledger = { id: 'ledger' };
    const writer = { ledger, held, lockLost };
    const serverCopy = { id: 'ledger' };
    const heldClaim = createHeldClaimContext({
      writer,
      claimId: 'claim-1',
      requestId: 'request-1',
      readAuthoritativeLedger: async () => answer ?? { status: 'available', ledger: serverCopy },
      readClaim: async () => {
        if (claim instanceof Error) throw claim;
        return claim === undefined ? { claimId: 'claim-1', requestId: 'request-1' } : claim;
      },
      isElected: () => elected,
    });
    return { heldClaim, writer };
  }

  it('holds with the election lost while the server shows this claim page', async () => {
    const { heldClaim } = context();
    assert.equal(await heldClaim.claimPageStillHeld(), true);
    assert.equal(
      await heldClaim.claimStillHeld(),
      false,
      'the full check still needs the election'
    );
  });

  const lost = {
    'a missing page': { claim: null },
    'another claim id': { claim: { claimId: 'claim-2', requestId: 'request-1' } },
    'another request id': { claim: { claimId: 'claim-1', requestId: 'request-2' } },
    'an unreadable page': { claim: new Error('socket closed') },
    'an unavailable ledger read': { answer: { status: 'unavailable' } },
    'a lost lock': { lockLost: true },
    'a claim no longer held': { held: false },
  };
  for (const [label, options] of Object.entries(lost)) {
    it(`fails closed on ${label}`, async () => {
      assert.equal(await context(options).heldClaim.claimPageStillHeld(), false);
    });
  }

  it('fails closed once the writer moved to another ledger', async () => {
    const { heldClaim, writer } = context();
    writer.ledger = { id: 'ledger' };
    assert.equal(await heldClaim.claimPageStillHeld(), false);
  });
});

describe('a settlement sent before the election moved', () => {
  const answers = {
    applied: () => undefined,
    knownFailure: () => [],
    uncertain: () => {
      throw new Error('socket closed');
    },
  };
  for (const [status, create] of Object.entries(answers)) {
    it(`records ${status} while the claim page is this run's, then stops without recovery`, async () => {
      let elected = true;
      const moved = () => {
        // The election moves while the write is out, before its answer comes back.
        elected = false;
        return create();
      };
      const hero = makeWorldActor('hero', { hooks: { create: moved } });
      const world = rewardWorld();
      await accept(world, [award('e0'), award('e1')]);
      const { summary, claim } = await run(world, seamsFor(hero), { held: () => elected });

      assert.equal(subwrite(world).phase, status);
      assert.equal(claim.pageCalls.length, 1);
      if (status === 'applied') {
        assert.deepEqual([...outcome(summary), summary.effectId], ['claimLost', false, 'e1']);
      } else {
        assert.equal(summary.recoveryRequired, false);
      }
    });
  }

  it('records nothing once the claim page is gone, and asks for recovery', async () => {
    const hero = makeWorldActor('hero');
    const world = rewardWorld();
    await accept(world, [award('e0')]);
    const { summary } = await run(world, seamsFor(hero), { pageHeld: () => false });

    assert.deepEqual(outcome(summary), ['claimLost', true]);
    assert.equal(subwrite(world).phase, 'applying');
    assert.equal(hero.items.length, 1, 'the write itself landed');
  });

  it('checks no claim page for a settlement made before any intent', async () => {
    const hero = makeWorldActor('hero');
    const learned = { 'recipe-a': { learnedAt: 1, sourceItemUuid: null } };
    hero._source.flags.fabricate = { fabricate: { learnedRecipes: learned } };
    const world = rewardWorld();
    await accept(world, [grant('e0')]);
    const { summary, claim } = await run(world, seamsFor(hero), {
      pageHeld: () => false,
      electedAfter: true,
    });

    assert.equal(summary.status, 'completed');
    assert.equal(subwrite(world).phase, 'applied');
    assert.equal(claim.pageCalls.length, 0);
  });

  it('leaves a settlement another holder recorded first, and asks for recovery', async () => {
    const hero = makeWorldActor('hero');
    const world = rewardWorld();
    await accept(world, [award('e0')]);
    const failure = { reason: 'recoveryUnproven', detail: null };
    const settleFirst = async () => {
      const { record } = await world.store().read(OPERATION_ID);
      const answer = await world.store().transitionEffect(OPERATION_ID, {
        effectId: 'e0',
        subwriteId: subwrite(world).subwriteId,
        expectedRevision: record.revision,
        change: { type: 'uncertain', failure },
      });
      assert.equal(answer.status, 'updated');
      return true;
    };
    const { summary } = await run(world, seamsFor(hero), { pageHeld: settleFirst });

    assert.deepEqual(outcome(summary), ['receiptUnrecorded', true]);
    assert.deepEqual([subwrite(world).phase, subwrite(world).failure], ['uncertain', failure]);
  });

  it('cannot stop a holder write that lands inside its own read and write', async () => {
    // The stated limit: the revision check narrows this race and does not close it.
    const hero = makeWorldActor('hero');
    const world = rewardWorld();
    await accept(world, [award('e0')]);
    let advanced = null;
    world.hooks.beforeUpdate = async (update) => {
      const key = Object.keys(update).find((path) => path.endsWith('companionOperationRecord'));
      if (update[key]?.effectStates[0].evidence?.subwrites[0].phase !== 'applied') return undefined;
      world.hooks.beforeUpdate = null;
      const { record } = await world.store().read(OPERATION_ID);
      advanced = await world.store().transitionEffect(OPERATION_ID, {
        effectId: 'e0',
        subwriteId: subwrite(world).subwriteId,
        expectedRevision: record.revision,
        change: { type: 'uncertain', failure: { reason: 'recoveryUnproven', detail: null } },
      });
      return undefined;
    };
    const { summary } = await run(world, seamsFor(hero), { electedAfter: true });

    assert.equal(advanced.status, 'updated', 'the other holder recorded its settlement');
    assert.equal(summary.status, 'completed');
    assert.equal(subwrite(world).phase, 'applied', 'and this run replaced it');
  });
});

describe('the election moving while a write is out, through the real authorities', () => {
  it('records the write, releases its claim, and the new GM finishes the run', async () => {
    const world = rewardWorld();
    let creates = 0;
    const hero = makeWorldActor('hero', {
      hooks: {
        create: () => {
          if (++creates === 1) world.elect('gm2');
        },
      },
    });
    const executor = createCompanionOperationEffectExecutor({
      ...seamsFor(hero),
      clock: world.clock,
    });
    const plan = rewardPlan([award('e0'), award('e1')]);
    const submit = (userId) =>
      world.realm(userId, { executor }).companion.submit({ operationId: OPERATION_ID, plan });

    const first = await submit('gm');
    assert.equal(first.recoveryRequired, undefined, 'nothing sent is left unrecorded');
    assert.deepEqual(
      world.record().effectStates.map(({ phase }) => phase),
      ['applied', 'pending']
    );
    assert.equal(world.pages.has(CLAIM), false, 'the claim is released');

    await submit('gm2');
    assert.equal(world.record().state, 'completed');
    const quantities = hero.items.map((item) => item._source.system.quantity);
    assert.deepEqual([hero.createCalls.length, quantities], [1, [4]], 'each award paid once');
  });
});
