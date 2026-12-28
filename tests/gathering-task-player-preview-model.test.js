/**
 * The gathering task editor's player preview: the draft projected as the player's listing projects
 * it, the preview's own node count and owned tools, and the note for each mode.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { d100TaskSuccessChance } from '../src/systems/gatheringDropChance.js';
import {
  playerPreviewTask,
  previewModeNote,
  previewNodePool,
  previewTools,
  toolsMissing,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskPlayerPreviewModel.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Preview';
// Each message is its key followed by every slot a note fills, so a test reads the key and values.
const SLOTS = ['nothing', 'name', 'chance', 'records'].map((slot) => '{' + slot + '}');
const text = (key) => [key, ...SLOTS].join(' ');

const draft = (overrides = {}) => ({
  id: 'hunt',
  name: 'Hunt',
  description: 'Track a beast.',
  dropRows: [
    { id: 'hide', componentId: 'c-hide', dropRate: 90, quantity: 1 },
    { id: 'tooth', componentId: 'c-tooth', dropRate: 20, quantity: 1 },
  ],
  staminaCost: 4,
  nodes: { max: 8, current: 3 },
  toolIds: ['bow'],
  ...overrides,
});
const simpleSystem = (check = {}) => ({
  gatheringCraftingCheck: { enabled: true, simple: { rollFormula: '1d20 + 2', dc: 12 }, ...check },
});

describe('the player preview task', () => {
  it('has no task before the system has a mode', () => {
    assert.equal(playerPreviewTask({ task: draft(), mode: null }), null);
    assert.equal(playerPreviewTask({ task: null, mode: 'd100' }), null);
  });

  it("reads a d100 draft's chance as the player listing does", () => {
    const system = { gatheringCraftingCheck: { d100: { failureThreshold: 5 } } };
    const row = playerPreviewTask({ task: draft(), mode: 'd100', system });
    const saved = { ...draft(), resolutionMode: 'd100' };
    assert.equal(row.successChance, d100TaskSuccessChance(saved, null, system));
    assert.equal(row.resolutionMode, 'd100');
    assert.ok(!row.check);
  });

  it('blocks a progressive draft only for a step whose component has no difficulty', () => {
    const results = [
      { id: 'a', componentId: 'c-moss', quantity: 1 },
      { id: 'b', componentId: 'c-bark', quantity: 1 },
    ];
    const task = draft({ dropRows: [], resultGroups: [{ id: 'steps', name: 'Steps', results }] });
    // As the studio's projection is: an id and no components of its own.
    const system = {
      id: 'herbs',
      gatheringCraftingCheck: { progressive: { rollFormula: '1d20' } },
    };
    const blocked = (components) =>
      playerPreviewTask({ task, mode: 'progressive', system, components })
        .blockedReasons.filter(({ code }) => code === 'STEP_NO_DIFFICULTY')
        .map(({ data }) => data.name);
    const moss = { id: 'c-moss', name: 'Moss', difficulty: 3 };
    assert.deepEqual(blocked([moss, { id: 'c-bark', name: 'Bark', difficulty: 4 }]), []);
    assert.deepEqual(blocked([moss, { id: 'c-bark', name: 'Bark' }]), ['Bark']);
  });

  it("rolls Simple's check only while the check is on and has a formula", () => {
    const rolling = playerPreviewTask({ task: draft(), mode: 'simple', system: simpleSystem() });
    assert.equal(rolling.check.rolls, true);
    assert.equal(rolling.successChance, null);
    const off = playerPreviewTask({
      task: draft(),
      mode: 'simple',
      system: simpleSystem({ enabled: false }),
    });
    assert.equal(off.check.rolls, false);
    const blank = playerPreviewTask({
      task: draft(),
      mode: 'simple',
      system: simpleSystem({ simple: { rollFormula: '' } }),
    });
    assert.equal(blank.check.rolls, false);
  });

  it('is attemptable with nothing blocking it while every tool is owned and nodes remain', () => {
    const pool = previewNodePool(draft(), { enabled: true });
    const row = playerPreviewTask({ task: draft(), mode: 'd100', pool, nodes: 2 });
    assert.equal(row.attemptable, true);
    assert.deepEqual(row.blockedReasons, []);
  });

  it("blocks with the listing's own tool code while a required tool is switched off", () => {
    const row = playerPreviewTask({ task: draft(), mode: 'd100', toolsMissing: true });
    assert.equal(row.attemptable, false);
    assert.deepEqual(
      row.blockedReasons.map((reason) => reason.code),
      ['TOOL_BLOCKED']
    );
  });

  it('blocks an empty pool as depleted, or exhausted where it never comes back', () => {
    const regrows = previewNodePool(draft(), { enabled: true });
    const depleted = playerPreviewTask({ task: draft(), mode: 'd100', pool: regrows, nodes: 0 });
    assert.deepEqual(
      depleted.blockedReasons.map((reason) => reason.code),
      ['NODE_DEPLETED']
    );
    const never = draft({ nodes: { max: 8, respawn: { policy: 'nonRegenerating' } } });
    const pool = previewNodePool(never, { enabled: true });
    const exhausted = playerPreviewTask({ task: never, mode: 'd100', pool, nodes: 0 });
    assert.deepEqual(
      exhausted.blockedReasons.map((reason) => reason.code),
      ['NODE_EXHAUSTED']
    );
  });

  it('carries nodes and stamina only while each is on', () => {
    const pool = previewNodePool(draft(), { enabled: true });
    const on = playerPreviewTask({ task: draft(), mode: 'd100', staminaOn: true, pool, nodes: 5 });
    assert.deepEqual(
      { current: on.rich.nodes.current, max: on.rich.nodes.max },
      { current: 5, max: 8 }
    );
    assert.equal(on.rich.stamina.cost, 4);
    const off = playerPreviewTask({ task: draft(), mode: 'd100', staminaOn: false, pool: null });
    assert.ok(!off.rich.nodes);
    assert.ok(!off.rich.stamina);
    const costly = playerPreviewTask({ task: draft(), mode: 'd100', staminaOn: false, pool });
    assert.ok(!costly.rich.stamina, 'a cost is not drawn while stamina is off');
    const free = draft({ staminaCost: 0 });
    const unpaid = playerPreviewTask({ task: free, mode: 'd100', staminaOn: true, pool: null });
    assert.ok(!unpaid.rich.stamina, 'no cost draws no stamina');
  });

  for (const mode of ['routed', 'progressive', 'd100']) {
    it(`blocks ${mode} with the start gate's own refusal while the system's check is off`, () => {
      const off = { gatheringCraftingCheck: { enabled: false } };
      const row = playerPreviewTask({ task: draft(), mode, system: off, toolsMissing: true });
      assert.equal(row.attemptable, false);
      assert.deepEqual(
        row.blockedReasons.map((reason) => reason.code),
        ['GATHERING_CHECK_OFF', 'TOOL_BLOCKED']
      );
      const on = playerPreviewTask({ task: draft(), mode, system: { gatheringCraftingCheck: {} } });
      assert.deepEqual(on.blockedReasons, []);
    });
  }

  it("blocks Progressive's summed roll-under with the listing's own reason", () => {
    const progressive = (direction) => ({
      gatheringCraftingCheck: {
        progressive: { rollFormula: '1d20', evaluation: { product: 'sum', direction } },
      },
    });
    const under = playerPreviewTask({
      task: draft(),
      mode: 'progressive',
      system: progressive('under'),
    });
    assert.equal(under.attemptable, false);
    assert.deepEqual(
      under.blockedReasons.map((reason) => reason.code),
      ['PROGRESSIVE_CHECK_REFUSED']
    );
    const over = playerPreviewTask({
      task: draft(),
      mode: 'progressive',
      system: progressive('over'),
    });
    assert.deepEqual(over.blockedReasons, [], 'the control: summed roll-over is rolled');
  });

  it('lets Simple run without its check, since it then needs no roll', () => {
    const off = simpleSystem({ enabled: false });
    const row = playerPreviewTask({ task: draft(), mode: 'simple', system: off });
    assert.deepEqual(row.blockedReasons, []);
  });
});

describe('the preview node pool', () => {
  it('exists only while nodes are on and the task has a pool', () => {
    assert.deepEqual(previewNodePool(draft(), { enabled: true }), { max: 8, exhausts: false });
    assert.equal(previewNodePool(draft(), { enabled: false }), null);
    assert.equal(previewNodePool(draft({ nodes: null }), { enabled: true }), null);
  });

  it('reads a negative or unreadable maximum as an empty pool', () => {
    for (const max of [-2, 'x']) {
      assert.equal(
        previewNodePool(draft({ nodes: { enabled: true, max } }), { enabled: true }).max,
        0
      );
    }
  });
});

describe('the preview tools', () => {
  it("names each required tool by its label, else its component's, in the task's order", () => {
    const library = [
      { id: 'axe', label: '', componentId: 'c-axe' },
      { id: 'bow', label: 'Hunting bow', componentId: 'c-bow' },
    ];
    const components = [
      { id: 'c-axe', name: 'Axe', img: 'axe.webp' },
      { id: 'c-bow', name: 'Bow', img: 'bow.webp' },
    ];
    assert.deepEqual(previewTools(draft({ toolIds: ['bow', 'axe'] }), library, components), [
      { id: 'bow', name: 'Hunting bow', img: 'bow.webp', unavailable: null, orNames: '' },
      { id: 'axe', name: 'Axe', img: 'axe.webp', unavailable: null, orNames: '' },
    ]);
    assert.deepEqual(previewTools(draft({ toolIds: [] }), library, components), []);
  });

  it('names a tool the library lost as the tools card does, and marks a switched-off one', () => {
    const library = [{ id: 'saw', label: 'Saw', componentId: 'c-saw', enabled: false }];
    const tools = previewTools(draft({ toolIds: ['gone', 'saw'] }), library, [], text);
    assert.deepEqual(
      tools.map(({ id, unavailable }) => [id, unavailable]),
      [
        ['gone', 'deleted'],
        ['saw', 'disabled'],
      ]
    );
    assert.match(tools[0].name, /^FABRICATE\.Admin\.Manager\.Recipe\.MissingTool/);
    assert.equal(tools[1].name, 'Saw');
  });

  it('lacks a tool while any one is switched off or unusable by anyone', () => {
    const owned = { id: 'bow', unavailable: null };
    const spare = { id: 'net', unavailable: null };
    const task = draft({ toolIds: ['bow', 'net'] });
    assert.equal(toolsMissing(task, [owned, spare], []), false);
    assert.equal(toolsMissing(task, [owned, spare], ['net']), true);
    const lost = draft({ toolIds: ['bow', 'gone'] });
    assert.equal(toolsMissing(lost, [owned, { id: 'gone', unavailable: 'deleted' }], []), true);
  });
});

describe('the preview mode note', () => {
  it("reads d100's odds from the engine's own count, naming the rarest rule", () => {
    const task = { ...draft(), resolutionMode: 'd100' };
    const components = [{ id: 'c-tooth', name: 'Tooth' }];
    const note = previewModeNote({ mode: 'd100', task, components, text });
    assert.equal(note, [`${KEY}.D100`, '10', 'Tooth', '20', SLOTS[3]].join(' '));
  });

  it('names a lone drop rule as its one rule, not the rarest', () => {
    const task = { ...draft({ dropRows: [draft().dropRows[1]] }), resolutionMode: 'd100' };
    const components = [{ id: 'c-tooth', name: 'Tooth' }];
    const note = previewModeNote({ mode: 'd100', task, components, text });
    assert.equal(note, [`${KEY}.D100One`, '80', 'Tooth', '20', SLOTS[3]].join(' '));
  });

  it('says a d100 task without drop rules finds nothing', () => {
    const task = { ...draft({ dropRows: [] }), resolutionMode: 'd100' };
    assert.match(previewModeNote({ mode: 'd100', task, text }), new RegExp(`^${KEY}.D100None`));
  });

  it("follows Simple's roll and the failure policy", () => {
    const rolls = { check: { rolls: true } };
    const results = 'FABRICATE.Admin.Manager.Environment.Tasks.Results';
    assert.match(
      previewModeNote({ mode: 'simple', row: rolls, system: simpleSystem(), text }),
      new RegExp(`^${results}.SimpleHintFailure`)
    );
    const never = simpleSystem({ failureResultPolicy: 'never' });
    assert.match(
      previewModeNote({ mode: 'simple', row: rolls, system: never, text }),
      new RegExp(`^${results}.SimpleHintNoFailure`)
    );
    assert.match(
      previewModeNote({ mode: 'simple', row: { check: { rolls: false } }, text }),
      new RegExp(`^${KEY}.SimpleNoRoll`)
    );
  });

  it("reads Routed's band type, naming gathering tasks under fixed bands", () => {
    const fixed = { gatheringCraftingCheck: { routed: { type: 'fixed' } } };
    assert.equal(
      previewModeNote({ mode: 'routed', system: fixed, text }),
      'FABRICATE.Admin.Manager.Checks.Crafting.TypeFixedDesc {nothing} {name} {chance} ' +
        'FABRICATE.Admin.Manager.Checks.RecordNoun.GatheringPlural {nothing} {name} {chance} {records}'
    );
    const relative = { gatheringCraftingCheck: { routed: { type: 'relative' } } };
    assert.match(
      previewModeNote({ mode: 'routed', system: relative, text }),
      new RegExp(`^${KEY}.RoutedRelativeBiomes `),
      'a check that reads a biome DC shift names it'
    );
    const oneDc = { gatheringCraftingCheck: { routed: { type: 'relative', dcScope: 'system' } } };
    assert.match(
      previewModeNote({ mode: 'routed', system: oneDc, text }),
      new RegExp(`^${KEY}.RoutedRelative `)
    );
  });

  it('gives Progressive its own note, and none without a mode', () => {
    assert.match(previewModeNote({ mode: 'progressive', text }), new RegExp(`^${KEY}.Progressive`));
    assert.equal(previewModeNote({ mode: null, text }), '');
  });
});
