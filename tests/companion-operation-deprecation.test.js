/**
 * The three legacy writers that a one-effect operation replaces warn once per page session, only
 * after their gates pass and only for world actors, and the warning never changes an answer.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  FabricateFacadeUnderTest,
  installFacadeGame,
  makeFacadeActor,
} from './helpers/fabricateFacadeHarness.js';
import { HOSTILE_THROWS } from './helpers/hostileThrows.js';

const GM = { id: 'user-gm', isGM: true };
const PLAYER = { id: 'user-player', isGM: false };
const DOCS = 'https://mistersilver-uk.github.io/fabricate/api/#moving-off-the-legacy-writers';
// A call site no leaf accepts, so each call stops at its leaf with a fixed answer and no write.
const CALL_SITE = 'notACallSite';

/** Each legacy writer, the kind that replaces it, and a call on one actor. */
const WRITERS = [
  {
    member: 'awardComponents',
    kind: 'componentAward',
    call: (facade, actor) =>
      facade.awardComponents({ actorId: actor.id, callSite: CALL_SITE, systemId: 's', awards: [] }),
  },
  {
    member: 'creditCurrency',
    kind: 'currencyCredit',
    call: (facade, actor) =>
      facade.creditCurrency({ actorId: actor.id, callSite: CALL_SITE, unitId: 'gp', amount: 1 }),
  },
  {
    member: 'consumePooledHoldings',
    kind: 'pooledHoldingsConsume',
    call: (facade, actor) =>
      facade.consumePooledHoldings({ actorUuids: [actor.uuid], callSite: CALL_SITE, costs: [] }),
  },
];

/** A facade over `actor` whose notice records each call, or runs `notice` when one is given. */
function standUp({ user = GM, ready = true, actor = makeFacadeActor('actor-1'), notice } = {}) {
  installFacadeGame({ user, actors: [actor] });
  const notices = [];
  const record = (...args) => {
    notices.push(args);
  };
  const facade = new FabricateFacadeUnderTest({ ready, _deprecationNotice: notice ?? record });
  return { facade, actor, notices };
}

const tokenActor = () => Object.assign(makeFacadeActor('actor-1'), { isToken: true });
const compendiumActor = () => Object.assign(makeFacadeActor('actor-1'), { inCompendium: true });

describe('the legacy writers', () => {
  for (const { member, kind, call } of WRITERS) {
    it(`${member} names its replacement once its gates pass, with its answer unchanged`, async () => {
      const recorded = standUp();
      const answer = await call(recorded.facade, recorded.actor);
      assert.deepEqual(recorded.notices, [
        [member, `submitCompanionOperation with a ${kind} effect`, DOCS],
      ]);
      const quiet = standUp({ notice: () => {} });
      assert.deepEqual(await call(quiet.facade, quiet.actor), answer);
      for (const [label, thrown] of HOSTILE_THROWS) {
        const throwing = standUp({
          notice: () => {
            throw thrown();
          },
        });
        assert.deepEqual(await call(throwing.facade, throwing.actor), answer, label);
      }
    });

    it(`${member} warns for no refused call and no token or compendium actor`, async () => {
      const cases = [
        { user: PLAYER },
        { ready: false },
        { actor: tokenActor() },
        ...(member === 'consumePooledHoldings' ? [] : [{ actor: compendiumActor() }]),
      ];
      for (const options of cases) {
        const recorded = standUp(options);
        const answer = await call(recorded.facade, recorded.actor);
        assert.deepEqual(recorded.notices, [], JSON.stringify(Object.keys(options)));
        const quiet = standUp({ ...options, notice: () => {} });
        assert.deepEqual(await call(quiet.facade, quiet.actor), answer);
      }
    });
  }

  it('warns through the shared latch: once per member in a page session', async (t) => {
    const warn = t.mock.method(console, 'warn', () => {});
    installFacadeGame({ user: GM, actors: [makeFacadeActor('actor-1')] });
    const facade = new FabricateFacadeUnderTest({ ready: true });
    const actor = globalThis.game.actors.get('actor-1');
    for (const { call } of WRITERS) {
      await call(facade, actor);
      await call(facade, actor);
    }
    const texts = warn.mock.calls.map((entry) => entry.arguments[0]);
    assert.equal(texts.length, 3);
    for (const [index, { member, kind }] of WRITERS.entries()) {
      for (const part of [member, kind, DOCS]) assert.ok(texts[index].includes(part), part);
    }
  });
});

describe('members with no replacement', () => {
  it('never warn: the grant, the reads and the rolls', async () => {
    const { facade, actor, notices } = standUp();
    const actorId = actor.id;
    await facade.grantRecipeKnowledge({ actorId, recipeId: 'r' });
    await facade.checkAffordability({ actorId, unitId: 'gp', amount: 1 });
    await facade.readPooledHoldings({ actorUuids: [actor.uuid], costs: [] });
    await facade.rollActorCheck({ actorId, callSite: CALL_SITE, formula: '1d20' });
    await facade.resolveBulkCheckDecision({ callSite: CALL_SITE, formulas: [] });
    await facade.rollSystemCheck({ actorId, callSite: CALL_SITE, systemId: 's', checkKind: 'k' });
    assert.deepEqual(notices, []);
  });
});
