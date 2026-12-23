/**
 * The prompt for an Extension Interactable, through the real manager and registry: the kind names
 * the action, Fabricate's gates still apply, pressing opens the companion locally, and nothing about
 * an entry its kind withholds reaches a player: no prompt, socket message, chat, console or flash.
 */

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { interactableExtensions } from '../../src/canvas/interactableExtensions.js';
import { InteractableManager } from '../../src/canvas/InteractableManager.js';
import { buildExtensionBehaviorSystem } from '../../src/canvas/regions/interactableRegionFlags.js';
import { interactableSystem, placedBehavior } from '../helpers/interactableFixtures.js';

const IDS = Object.freeze({ providerId: 'fixture', kind: 'board', entryId: 'guild' });
const LABEL = 'Read Guildhall board';

function extensionSystem(overrides = {}, providerId = IDS.providerId) {
  return {
    ...buildExtensionBehaviorSystem({ extension: { ...IDS, providerId }, name: 'Guildhall board' }),
    ...overrides,
  };
}

/** Everything a player could observe, in order: prompts, dismissals, toasts, socket, chat, console. */
let seen;
let unregister;
let stops = [];
let kind;

/** A prompt class that records what it shows and dismisses, and answers what is showing. */
function promptClass() {
  let showing = null;
  let pressed = null;
  return {
    show(args) {
      showing = args.behaviorRef;
      pressed = args.onInteract;
      seen.push(`show ${args.label ?? args.name}|name=${args.name}|text=${args.promptText ?? ''}`);
      return {};
    },
    dismiss(ref) {
      if (ref !== undefined && ref !== showing) return;
      showing = null;
      seen.push('dismiss');
    },
    showingRef: () => showing,
    press: () => pressed?.(),
  };
}

function world({ system = extensionSystem(), isGM = false, extra = [] } = {}) {
  const behavior = placedBehavior({ system });
  const scene = behavior.parent.parent;
  const user = { id: isGM ? 'gm-1' : 'u-1', isGM };
  const gm = { id: 'gm-1', isGM: true };
  const actor = { id: 'actor-1', testUserPermission: () => true };
  const note = (kindOf) => (message) => {
    seen.push(`${kindOf} ${message}`);
  };
  Object.assign(globalThis, {
    game: {
      user,
      users: { activeGM: isGM ? user : gm, get: (id) => (id === user.id ? user : gm) },
      scenes: { get: (id) => (id === 'scene-1' ? scene : null) },
      actors: { get: (id) => (id === 'actor-1' ? actor : null) },
      modules: {
        get: (id) => (id.startsWith('fixture') ? { active: true, title: 'Fixture' } : null),
      },
      i18n: { localize: (key) => key, format: (key) => key },
      socket: {
        emit: (_name, payload) => {
          seen.push(`socket ${JSON.stringify(payload)}`);
        },
      },
      time: { worldTime: 0 },
    },
    canvas: { scene, tokens: { controlled: [] } },
    ui: { notifications: { warn: note('warn'), info: note('info'), error: note('error') } },
    ChatMessage: {
      create: (data) => {
        seen.push(`chat ${JSON.stringify(data)}`);
      },
    },
  });
  const prompt = promptClass();
  const manager = new InteractableManager({ getPromptAppClass: () => prompt });
  stops.push(manager._subscribeExtensionPrompt());
  manager._promptDeps.behaviorsContainingToken = () =>
    [behavior, ...extra].map((entry) => ({ behavior: entry }));
  manager._repromptAfterInteractableClose = (args) => {
    seen.push(`reprompt ${args.ref.behaviorId}`);
  };
  const token = {
    isOwner: true,
    actorId: 'actor-1',
    actor: { id: 'actor-1' },
    document: { isOwner: true, actorId: 'actor-1', actor: { id: 'actor-1' } },
  };
  const enter = () => manager.onRegionEnter({ user, data: { token } }, behavior);
  const inside = () => manager._promptForTokenInsideRegion(token);
  return { behavior, manager, prompt, enter, inside, system: behavior.system };
}

/**
 * Register the fixture kind; `describe` and `interact` are swapped per test. A failure is reported
 * once per provider and page session, so a test that counts reports names its own provider.
 */
function registerKind(providerId = IDS.providerId) {
  kind = {
    describe: () => ({ label: LABEL }),
    interact: () => {},
    asked: [],
    opened: [],
  };
  unregister = interactableExtensions.publicApi.registerInteractableKind({
    apiVersion: 1,
    providerId,
    kind: 'board',
    label: 'Downtime boards',
    listEntries: () => [],
    describePrompt: (ctx) => {
      kind.asked.push(JSON.stringify(ctx));
      return kind.describe(ctx);
    },
    onInteract: (ctx) => {
      kind.opened.push(ctx);
      return kind.interact(ctx);
    },
  });
}

let realError;
beforeEach(() => {
  seen = [];
  realError = console.error;
  console.error = (...args) => {
    seen.push(`console ${args.map(String).join(' ')}`);
  };
});
afterEach(() => {
  console.error = realError;
  for (const stop of stops) stop();
  stops = [];
  unregister?.();
  unregister = null;
  for (const key of ['game', 'canvas', 'ui', 'ChatMessage']) delete globalThis[key];
});

const settle = () => new Promise((done) => setTimeout(done, 0));

describe('the prompt for an Extension Interactable', () => {
  it('shows the label once, as the action, with no name or prompt text, and asks with the context', () => {
    const { enter } = world();
    registerKind();
    enter();
    assert.deepEqual(seen, [`show ${LABEL}|name=|text=`]);
    assert.deepEqual(kind.asked, [
      JSON.stringify({ kind: 'board', entryId: 'guild', actorId: 'actor-1', isGM: false }),
    ]);
  });

  for (const [name, answer] of [
    ['null', () => null],
    ['a blank label', () => ({ label: ' '.repeat(3) })],
    ['no label', () => ({})],
    ['a promise', () => Promise.resolve({ label: LABEL })],
    ['a promise that carries a label', () => Object.assign(Promise.resolve(), { label: LABEL })],
    ['a promise that never settles', () => new Promise(() => {})],
    [
      'a throw',
      () => {
        throw new Error('boom');
      },
    ],
  ]) {
    it(`raises nothing for ${name}, and the walk goes on to the next behaviour`, async () => {
      const tool = { ...placedBehavior({ system: interactableSystem() }), id: 'beh-2' };
      const { inside, enter } = world({ extra: [tool] });
      registerKind();
      kind.describe = answer;
      enter();
      assert.equal(inside(), true);
      await settle();
      assert.deepEqual(
        seen.filter((line) => !line.startsWith('console')),
        ['show Forge Anvil|name=Forge Anvil|text=Use the forge']
      );
    });
  }

  it('reports a failing describePrompt once, and the next entry still prompts', () => {
    const { enter } = world({ system: extensionSystem({}, 'fixture-describe') });
    registerKind('fixture-describe');
    kind.describe = () => {
      throw new Error('boom');
    };
    enter();
    enter();
    kind.describe = () => ({ label: LABEL });
    enter();
    assert.deepEqual(
      seen.map((line) => line.split(':', 1)[0]),
      [
        'console Fabricate | Interactable kind "fixture-describe" failed in describePrompt',
        `show ${LABEL}|name=|text=`,
      ]
    );
  });

  it('raises nothing, asks nothing, when the kind is not registered', () => {
    const { enter, inside } = world();
    enter();
    assert.equal(inside(), false);
    assert.deepEqual(seen, []);
  });

  for (const [name, overrides] of [
    ['Disabled', { state: { ...extensionSystem().state, enabled: false } }],
    ['Hidden from players', { presentation: { ...extensionSystem().presentation, hidden: true } }],
  ]) {
    it(`raises nothing and asks the kind nothing while ${name}`, () => {
      const { enter, inside } = world({ system: extensionSystem(overrides) });
      registerKind();
      enter();
      assert.equal(inside(), false);
      assert.deepEqual([seen, kind.asked], [[], []]);
    });
  }

  it('raises nothing, asks nothing, for a token moved in on a scene this client is not viewing', () => {
    const { enter } = world();
    registerKind();
    globalThis.canvas.scene = { id: 'scene-2' };
    enter();
    assert.deepEqual([seen, kind.asked], [[], []]);
  });

  it('leaves a tool prompt as it was', () => {
    const { enter } = world({ system: interactableSystem() });
    registerKind();
    enter();
    assert.deepEqual(seen, ['show Forge Anvil|name=Forge Anvil|text=Use the forge']);
  });
});

describe('pressing the action', () => {
  it('opens the companion locally, with onClose, and never asks the GM', async () => {
    const { enter, prompt } = world();
    registerKind();
    enter();
    prompt.press();
    await settle();
    assert.equal(kind.opened.length, 1);
    const { onClose, ...ctx } = kind.opened[0];
    assert.equal(
      JSON.stringify(ctx),
      JSON.stringify({ kind: 'board', entryId: 'guild', actorId: 'actor-1', isGM: false })
    );
    onClose();
    onClose();
    assert.deepEqual(seen, [`show ${LABEL}|name=|text=`, 'reprompt beh-1']);
  });

  it('opens it for a player whose canvas is off, and a refresh keeps their prompt', async () => {
    const { enter, prompt, manager } = world();
    registerKind();
    globalThis.canvas.scene = null;
    globalThis.game.settings = { get: (scope, key) => scope === 'core' && key === 'noCanvas' };
    enter();
    manager._refreshExtensionPrompt({});
    assert.deepEqual(seen, [`show ${LABEL}|name=|text=`], 'not dismissed');
    prompt.press();
    await settle();
    assert.equal(kind.opened.length, 1);
  });

  it('opens nothing on a canvas that is on and views no scene', async () => {
    const { enter, prompt } = world();
    registerKind();
    enter();
    globalThis.canvas.scene = null;
    prompt.press();
    await settle();
    assert.equal(kind.opened.length, 0);
  });

  it('opens it once for a double press', () => {
    const { enter, prompt } = world();
    registerKind();
    enter();
    prompt.press();
    prompt.press();
    assert.equal(kind.opened.length, 1);
  });

  for (const [name, change, warning] of [
    [
      'locked',
      (system) => (system.state.locked = true),
      'warn FABRICATE.Canvas.Interactable.Denied.Locked',
    ],
    [
      'out of uses',
      (system) => (system.state.uses = { max: 1, used: 1 }),
      'warn FABRICATE.Canvas.Interactable.Denied.UsesExhausted',
    ],
  ]) {
    it(`warns and opens nothing when ${name}`, () => {
      const { enter, prompt, system } = world();
      registerKind();
      change(system);
      enter();
      prompt.press();
      assert.deepEqual([seen.at(-1), kind.opened.length], [warning, 0]);
    });
  }

  it("warns when the token has left, or the player can't control the actor", () => {
    const { enter, prompt, manager } = world();
    registerKind();
    manager._tokenInsideRegion = () => false;
    enter();
    prompt.press();
    manager._tokenInsideRegion = () => true;
    manager._userCanControlActor = () => false;
    enter();
    prompt.press();
    assert.deepEqual(
      [seen.filter((line) => line.startsWith('warn')), kind.opened.length],
      [
        [
          'warn FABRICATE.Canvas.Interactable.Denied.NotInside',
          'warn FABRICATE.Canvas.Interactable.Denied.CannotControl',
        ],
        0,
      ]
    );
  });

  for (const [name, change] of [
    ['disabled', (system) => (system.state.enabled = false)],
    ['hidden', (system) => (system.presentation.hidden = true)],
    ['withdrawn by its kind', () => (kind.describe = () => null)],
  ]) {
    it(`opens nothing and says nothing when the row was ${name} while the prompt was up`, () => {
      const { enter, prompt, system } = world();
      registerKind();
      enter();
      change(system);
      prompt.press();
      assert.deepEqual([seen, kind.opened.length], [[`show ${LABEL}|name=|text=`], 0]);
    });
  }

  for (const [name, interact] of [
    [
      'throws',
      () => {
        throw new Error('boom');
      },
    ],
    ['answers a rejected promise', () => Promise.reject(new Error('later'))],
    ['answers a promise that never settles', () => new Promise(() => {})],
  ]) {
    it(`reports an onInteract that ${name} once, and the next entry still opens`, async () => {
      const providerId = `fixture-${name.replaceAll(' ', '-')}`;
      const { enter, prompt } = world({ system: extensionSystem({}, providerId) });
      registerKind(providerId);
      kind.interact = interact;
      for (let press = 0; press < 2; press += 1) {
        enter();
        prompt.press();
      }
      await settle();
      kind.interact = () => {};
      enter();
      prompt.press();
      const reports = seen.filter((line) => line.startsWith('console'));
      assert.deepEqual(
        [reports.length, reports[0]?.split(':', 1)[0], kind.opened.length],
        [1, `console Fabricate | Interactable kind "${providerId}" failed in onInteract`, 3]
      );
    });
  }
});

describe('refreshing a kind while its prompt is up', () => {
  it('closes the prompt when the kind withdraws it, and leaves other providers alone', () => {
    const { enter } = world();
    registerKind();
    enter();
    kind.describe = () => null;
    interactableExtensions.refreshInteractables({ providerId: 'someone-else' });
    const before = seen.length;
    interactableExtensions.refreshInteractables({ providerId: 'fixture' });
    assert.deepEqual([before, seen], [1, [`show ${LABEL}|name=|text=`, 'dismiss']]);
  });

  it('shows the new label when the kind renames its action', () => {
    const { enter } = world();
    registerKind();
    enter();
    kind.describe = () => ({ label: 'Read the old board' });
    interactableExtensions.refreshInteractables({ providerId: 'fixture' });
    assert.deepEqual(seen, [`show ${LABEL}|name=|text=`, 'show Read the old board|name=|text=']);
  });

  it('closes the prompt when the kind unregisters, or the GM hides the row', () => {
    const first = world();
    registerKind();
    first.enter();
    unregister();
    unregister = null;
    const second = world();
    registerKind();
    second.enter();
    second.system.presentation.hidden = true;
    second.manager._refreshExtensionPrompt({});
    assert.deepEqual(seen, [
      `show ${LABEL}|name=|text=`,
      'dismiss',
      `show ${LABEL}|name=|text=`,
      'dismiss',
    ]);
  });

  it('closes the prompt when the viewed scene changes', () => {
    const { enter, manager } = world();
    registerKind();
    enter();
    globalThis.canvas.scene = { id: 'scene-2' };
    manager._refreshExtensionPrompt({});
    assert.deepEqual(seen, [`show ${LABEL}|name=|text=`, 'dismiss']);
  });

  it('leaves a tool prompt that replaced it alone', () => {
    const tool = { ...placedBehavior({ system: interactableSystem() }), id: 'beh-2' };
    const { enter, manager } = world();
    registerKind();
    enter();
    manager.onRegionEnter(
      { user: globalThis.game.user, data: { token: { isOwner: true, actorId: 'actor-1' } } },
      tool
    );
    kind.describe = () => ({ label: 'Read the old board' });
    interactableExtensions.refreshInteractables({ providerId: 'fixture' });
    assert.equal(seen.at(-1), 'show Forge Anvil|name=Forge Anvil|text=Use the forge');
  });
});

describe('tokens, regions and the GM', () => {
  it('closes on the token leaving, and a later refresh brings nothing back', () => {
    const { enter, manager, behavior } = world();
    registerKind();
    enter();
    manager.onRegionExit({}, behavior);
    interactableExtensions.refreshInteractables({ providerId: 'fixture' });
    assert.deepEqual(seen, [`show ${LABEL}|name=|text=`, 'dismiss']);
  });

  it('passes over a withheld row to an overlapping one the kind offers', () => {
    const other = extensionSystem();
    other.extension = { ...IDS, entryId: 'mill' };
    const second = { ...placedBehavior({ system: other }), id: 'beh-2' };
    const { inside } = world({ extra: [second] });
    registerKind();
    kind.describe = ({ entryId }) => (entryId === 'mill' ? { label: 'Read Mill board' } : null);
    assert.equal(inside(), true);
    assert.deepEqual(seen, ['show Read Mill board|name=|text=']);
  });

  it("opens for the actor of the token that raised the prompt, and the GM's as a GM", () => {
    const player = world();
    registerKind();
    const second = { isOwner: true, actorId: 'actor-2', actor: { id: 'actor-2' } };
    player.manager._userCanControlActor = (_userId, actorId) => actorId === 'actor-2';
    player.manager.onRegionEnter(
      { user: globalThis.game.user, data: { token: second } },
      player.behavior
    );
    player.prompt.press();
    const gm = world({ isGM: true });
    gm.manager._userCanControlActor = () => false;
    gm.enter();
    gm.prompt.press();
    assert.deepEqual(
      kind.opened.map(({ actorId, isGM }) => `${actorId}|${isGM}`),
      ['actor-2|false', 'actor-1|true']
    );
    assert.equal(kind.asked.at(-1).includes('"isGM":true'), true, 'the kind is asked as a GM');
  });
});

describe('an entry a player may not see', () => {
  it('leaves no trace on their client: no prompt, socket message, chat, console or notice', async () => {
    const { enter, inside } = world();
    registerKind();
    kind.describe = ({ isGM }) => (isGM ? { label: LABEL } : null);
    enter();
    inside();
    globalThis.game.user.isGM = false;
    interactableExtensions.refreshInteractables({ providerId: 'fixture' });
    await settle();
    assert.deepEqual(seen, []);
  });

  it('is refused by the GM if a forged request names it, with the generic denial alone', async () => {
    const { behavior, manager } = world({ isGM: true });
    registerKind();
    const forged = {
      action: 'interactableActivate',
      sceneId: 'scene-1',
      regionId: 'region-1',
      behaviorId: behavior.id,
      userId: 'u-9',
      actorId: 'actor-1',
      interactableType: 'tool',
    };
    assert.equal(await manager.validateAndGrant(forged), false);
    const told = seen.join('\n');
    assert.equal(
      [told.includes('guild'), told.includes('Guildhall'), kind.asked.length].join(','),
      'false,false,0'
    );
  });
});
