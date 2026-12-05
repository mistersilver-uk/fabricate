/** The Check Name (issue 3210): the crafting routed check's optional, trimmed, capped `name`. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => 'generated', getProperty: () => undefined } },
  game: { user: { isGM: true }, system: { id: 'dnd5e' }, actors: [] },
  ui: { notifications: { info: () => {}, warn: () => {}, error: () => {} } },
});
const BLANK = ' '.repeat(3);

const { normalizeRoutedCraftingCheck } = await import('../src/systems/normalize/craftingCheck.js');
const { buildExportPayload, prepareForImport } =
  await import('../src/systems/CraftingSystemExporter.js');
const { cloneCraftingRoutedCheck, cloneRoutedCheck } =
  await import('../src/ui/svelte/apps/manager/checks/checkDraftClone.js');
const { withCheckName } = await import('../src/systems/normalize/checkName.js');
const { hydrateSystem, hydrateSystems } = await import('./helpers/hydrateSystem.js');

const crafting = (routed) => normalizeRoutedCraftingCheck(routed, { keepName: true });
const ROUTED = Object.freeze({ type: 'relative', rollFormula: '1d20', dc: 12 });
const ACTIVITIES = ['craftingCheck', 'salvageCraftingCheck', 'gatheringCraftingCheck'];

/** A raw system whose three routed checks each carry `name`. */
const namedSystem = (name, id = 'sys-named') => ({
  id,
  name: 'Named',
  ...Object.fromEntries(ACTIVITIES.map((key) => [key, { routed: { ...ROUTED, name } }])),
});

describe('normalizing a crafting Check Name', () => {
  it('emits no `name` key when it is absent, empty, whitespace-only or not a string', () => {
    for (const name of [undefined, null, '', BLANK, '\t\n', 42, ['Smithing'], { en: 'x' }]) {
      const routed = crafting(name === undefined ? ROUTED : { ...ROUTED, name });
      assert.ok(!Object.hasOwn(routed, 'name'), `${JSON.stringify(name)} emits no key`);
    }
  });

  it('trims a set name and keeps it', () => {
    assert.equal(crafting({ ...ROUTED, name: ' Smithing check ' }).name, 'Smithing check');
  });

  it('keeps exactly 60 characters, and cuts a longer name to 60 after trimming', () => {
    const sixty = 'a'.repeat(60);
    assert.equal(crafting({ ...ROUTED, name: sixty }).name, sixty);
    assert.equal(
      crafting({ ...ROUTED, name: `${BLANK}${sixty}${BLANK}` }).name,
      sixty,
      'padding is not counted'
    );
    assert.equal(crafting({ ...ROUTED, name: `  ${sixty}bcd ` }).name, sixty, 'cut, not refused');
    assert.equal(
      crafting({ ...ROUTED, name: `${'b'.repeat(59)} tail` }).name,
      'b'.repeat(59),
      'a cut landing on a space leaves no trailing space'
    );
  });

  it('cuts by code points, so an astral character at the boundary is kept or dropped whole', () => {
    const emoji = '\u{1F525}';
    const kept = crafting({ ...ROUTED, name: `${'a'.repeat(59)}${emoji}` }).name;
    assert.equal(kept, `${'a'.repeat(59)}${emoji}`, '59 ASCII and the emoji stay whole');
    const cut = crafting({ ...ROUTED, name: `${'a'.repeat(60)}${emoji}` }).name;
    assert.equal(cut, 'a'.repeat(60), 'the emoji past 60 is cut off whole');
    assert.ok(!/[\uD800-\uDFFF]/u.test(cut.replaceAll(emoji, '')), 'no lone surrogate');
  });

  it('reads a name with no visible character as none, and collapses each whitespace run', () => {
    for (const name of ['\u{200B}', '\u{200E}\u{FEFF}', ' \u{200B}\n\t ', '\u{FEFF} \u{200B}']) {
      assert.ok(!Object.hasOwn(crafting({ ...ROUTED, name }), 'name'), JSON.stringify(name));
    }
    assert.equal(
      crafting({ ...ROUTED, name: ' Smithing\n\t  \u{200B}check ' }).name,
      'Smithing check',
      'a format character is removed and the newline-and-tab run is one space'
    );
  });

  it('is idempotent', () => {
    const once = crafting({ ...ROUTED, name: ` ${'c'.repeat(59)} d ` });
    assert.deepEqual(crafting(once), once);
  });

  it('still reads `undefined` and `null` routed input, with no name', () => {
    for (const input of [undefined, null]) {
      assert.ok(!Object.hasOwn(crafting(input), 'name'));
      assert.equal(crafting(input).type, 'relative');
    }
  });

  it('adds `name` as the only new key, and still drops an unknown key', () => {
    const plain = crafting({ ...ROUTED, flavour: 'x' });
    const named = crafting({ ...ROUTED, flavour: 'x', name: 'Smithing check' });
    assert.ok(!Object.hasOwn(plain, 'flavour'), 'the unknown key is dropped');
    assert.deepEqual(
      Object.keys(named).filter((key) => !Object.hasOwn(plain, key)),
      ['name']
    );
  });

  it('drops a name on the shared normalizer unless the caller keeps it', () => {
    assert.ok(!Object.hasOwn(normalizeRoutedCraftingCheck({ ...ROUTED, name: 'x' }), 'name'));
  });
});

describe('a Check Name through the manager', () => {
  it('keeps the crafting check’s name and drops it from salvage and from gathering', async () => {
    const system = await hydrateSystem(namedSystem(' Smithing check '));
    assert.equal(system.craftingCheck.routed.name, 'Smithing check');
    assert.ok(!Object.hasOwn(system.salvageCraftingCheck.routed, 'name'), 'salvage drops it');
    assert.ok(!Object.hasOwn(system.gatheringCraftingCheck.routed, 'name'), 'gathering drops it');
  });

  it('survives a resolution-mode switch and back', async () => {
    const manager = await hydrateSystems(
      [{ ...namedSystem('Smithing check', 'sys-modes'), resolutionMode: 'routedByCheck' }],
      { recipeManager: { getRecipes: () => [] } }
    );
    manager.save = async () => {};
    for (const resolutionMode of ['simple', 'routedByCheck']) {
      await manager.updateSystem('sys-modes', { resolutionMode });
      const system = manager.getSystem('sys-modes');
      assert.equal(system.resolutionMode, resolutionMode);
      assert.equal(system.craftingCheck.routed.name, 'Smithing check', resolutionMode);
    }
  });

  it('survives export then import on the crafting check only, and a blank one emits no key', async () => {
    for (const [name, expected] of [
      ['Smithing check', 'Smithing check'],
      [BLANK, undefined],
    ]) {
      const source = await hydrateSystem(namedSystem(name, 'sys-export'));
      const payload = JSON.parse(JSON.stringify(buildExportPayload(source, [], '1.0.0')));
      const manager = await hydrateSystems([]);
      manager.save = async () => {};
      const imported = await manager.createSystem({
        ...prepareForImport(payload, 'keep').system,
        id: 'sys-imported',
      });
      assert.equal(imported.craftingCheck.routed.name, expected, JSON.stringify(name));
      assert.equal(Object.hasOwn(imported.craftingCheck.routed, 'name'), expected !== undefined);
      for (const key of ACTIVITIES.slice(1)) {
        assert.ok(!Object.hasOwn(imported[key].routed, 'name'), `${key} carries none`);
      }
    }
  });
});

describe('the Checks Studio draft clone', () => {
  it('copies a crafting check’s non-blank name as authored', () => {
    assert.equal(cloneCraftingRoutedCheck({ ...ROUTED, name: ' Smithing ' }).name, ' Smithing ');
  });

  it('drops a whitespace-only name, so the draft matches its unnamed baseline', () => {
    const draft = cloneCraftingRoutedCheck({ ...ROUTED, name: BLANK });
    assert.ok(!Object.hasOwn(draft, 'name'));
    assert.deepEqual(draft, cloneCraftingRoutedCheck(ROUTED));
  });

  it('puts the name first in the clone and through `withCheckName`, so the two serialize alike', () => {
    const baseline = cloneCraftingRoutedCheck({ ...ROUTED, name: 'Smithing check' });
    const unnamed = cloneCraftingRoutedCheck(ROUTED);
    const typed = withCheckName(unnamed, 'Smithing check');
    assert.equal(Object.keys(baseline)[0], 'name');
    assert.equal(JSON.stringify(typed), JSON.stringify(baseline));
    assert.equal(JSON.stringify(withCheckName(baseline, ' ')), JSON.stringify(unnamed));
  });

  it('copies no name onto a salvage or gathering draft', () => {
    assert.ok(!Object.hasOwn(cloneRoutedCheck({ ...ROUTED, name: 'Smithing check' }), 'name'));
  });
});
