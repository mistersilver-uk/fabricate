/**
 * Gathering's trigger facts (`dcMargin`, `appliedModifier`) are the GM's: the authority computes
 * them, the engine reads them for tool breakage, and nothing else ever carries them. A player's
 * open and blind gather, run over the relayed socket with a rolled library term, must leave them
 * out of the run flag, the response, every hook, every chat card, every socket message and the
 * blind record.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { evaluateCheckBreakage } from '../src/toolBreakageRuntime.js';

import { authoredComplication } from './helpers/complicationFixtures.js';
import { serialized, triggerWorld } from './helpers/gatheringTriggerWorld.js';

const FACT_KEYS = /"(?:dcMargin|appliedModifier|triggerFacts)"/;
const BREAK_ON_MARGIN = {
  id: 'snap',
  condition: { type: 'margin', operator: '>=', value: 4 },
  outcome: 'none',
  breakTools: true,
  tierStep: { mode: 'none', steps: 1, tierId: null },
};

let world;
afterEach(() => world?.restore());

/** Gather once as the player, keeping what tool breakage was asked to plan and apply. */
async function gatherOnce({ blind = false, afterStart = null } = {}) {
  world = triggerWorld('simple', { slot: { checkBreakage: { triggers: [BREAK_ON_MARGIN] } } });
  if (blind) {
    world.environment.selectionMode = 'blind';
    world.task.dropRows = [{ id: 'drop', componentId: 'herb', quantity: 1, dropRate: 100 }];
  }
  const breakage = [];
  world.engine._resolveTaskTools = () => ({ tools: [{ id: 'pick', name: 'Pick' }] });
  const keep = async (request) => {
    breakage.push(request);
    return [];
  };
  world.engine.toolBreakage = { plan: keep, apply: keep };
  if (afterStart) {
    const requestStart = world.engine.requestStart.bind(world.engine);
    world.engine.requestStart = async (request) => {
      const started = await requestStart(request);
      afterStart(world.system);
      return started;
    };
  }
  const response = await world.gather({ blind });
  return { response, breakage };
}

/** Every surface a player or a module can read, each by name. */
function surfaces(response) {
  return {
    response: serialized(response),
    runFlag: serialized(world.actor._flags),
    socket: serialized(world.socket),
    publications: serialized(world.publications),
    hooks: world.emitted.hooks.map(({ args }) => args).join('\n'),
    chat: world.emitted.chat.join('\n'),
    blindRecord: serialized(world.blindRecords()),
  };
}

describe('gathering trigger facts stay with the GM', () => {
  for (const blind of [false, true]) {
    it(`reach tool breakage and nothing else on ${blind ? 'a blind' : 'an open'} run`, async () => {
      const { response, breakage } = await gatherOnce({ blind });
      assert.equal(response.success, true);
      const [rolled] = world.emitted.rolls;
      assert.match(rolled.formula, /\(1d4\)\[Modifiers\]/, 'a rolled library term was rolled');

      assert.equal(breakage.length, 2, 'planned, then applied');
      for (const { checkResult, checkBreakage } of breakage) {
        assert.equal(checkResult.data.dcMargin, 4, '19 against DC 15');
        assert.equal(checkResult.data.appliedModifier, 8);
        assert.equal(evaluateCheckBreakage({ checkBreakage, checkResult }).forceBreak, true);
      }

      for (const [surface, text] of Object.entries(surfaces(response))) {
        assert.doesNotMatch(text, FACT_KEYS, surface);
      }
      assert.ok(world.socket.length > 0, 'the socket carried the run');
      assert.ok(world.emitted.hooks.length > 0, 'the attempt published its hooks');
    });
  }

  it('break tools by the triggers the run started with, not a later edit', async () => {
    let edits = 0;
    const { breakage } = await gatherOnce({
      afterStart: (system) => {
        edits += 1;
        system.gatheringCraftingCheck.simple.checkBreakage = { triggers: [] };
      },
    });
    assert.equal(edits, 1);
    assert.deepEqual(world.system.gatheringCraftingCheck.simple.checkBreakage.triggers, []);
    assert.equal(breakage.length, 2, 'planned, then applied');
    for (const { checkResult, checkBreakage } of breakage) {
      assert.equal(evaluateCheckBreakage({ checkBreakage, checkResult }).forceBreak, true);
    }
  });

  for (const [value, fires] of [
    [8, true],
    [9, false],
  ]) {
    it(`${fires ? 'fire' : 'hold back'} a complication at an Applied Modifier of ${value}`, async () => {
      const condition = { type: 'appliedModifier', operator: '>=', value };
      const triggers = [{ ...BREAK_ON_MARGIN, breakTools: false, condition }];
      world = triggerWorld('progressive', { slot: { checkBreakage: { triggers } } });
      world.system.components[0].difficulty = 1;
      world.system.components[0].complications = [
        authoredComplication({
          activity: 'gathering',
          when: { checkTrigger: 'snap' },
          effectRoll: { enabled: false },
          macroUuid: null,
        }),
      ];
      const response = await world.gather();
      assert.equal(response.success, true);
      assert.equal(surfaces(response).runFlag.includes('Shrapnel'), fires);
    });
  }
});
