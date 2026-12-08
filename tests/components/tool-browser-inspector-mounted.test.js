/** The system Tool Rules inspector, mounted. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { TOOL_TREE_COMPILED_MODULES, TOOL_TREE_RAW_MODULES } from '../helpers/toolMountModules.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TOOLS = 'FABRICATE.Admin.Manager.Tools';
let restoreI18n;
const SYSTEM = 'Mythwright Forge';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-tool-browser-inspector-',
  componentPath: 'src/ui/svelte/apps/manager/tools/ToolBrowserInspector.svelte',
  // The panel is fed a system's own library row.
  rawModules: [...TOOL_TREE_RAW_MODULES, 'src/utils/scalars.js'],
  compiledModules: [
    ...TOOL_TREE_COMPILED_MODULES,
    'src/ui/svelte/components/EmptyState.svelte',
    // The panel's card is the shared primitive.
    'src/ui/svelte/components/InspectorCard.svelte',
    // Its two rule groups are rail sections.
    'src/ui/svelte/components/Rail.svelte',
    // Each inheritance row is a well.
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    // The filling root and pinned foot the record verbs render through.
    'src/ui/svelte/apps/manager/InspectorPanel.svelte',
    'src/ui/svelte/apps/manager/tools/ToolBrowserInspector.svelte',
  ],
});

const MEMBER_TOOL = {
  id: 'pick',
  label: 'Mining Pick',
  enabled: true,
  componentId: 'c1',
  requirement: null,
  breakage: { mode: 'breakageChance', breakageChance: 8 },
  onBreak: { mode: 'destroy' },
};

/** The world entry shape `worldScopeProjection` publishes, for the unadopted branch. */
const UNADOPTED = {
  id: 'pick',
  entity: { id: 'pick', name: 'Mining Pick', img: 'icons/tools/pick.webp', description: 'A pick.' },
  defaults: { id: 'pick', breakage: { mode: 'breakageChance', breakageChance: 8 } },
};

describe('the system Tool Rules inspector', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('gives an ADOPTED Tool both routes: its own rules, and the world record behind them', async () => {
    const edits = [];
    const worldEdits = [];
    const target = await harness.mount({
      tool: MEMBER_TOOL,
      managedItems: [{ id: 'c1', name: 'Iron Ore' }],
      systemName: SYSTEM,
      onEdit: (id) => edits.push(id),
      onEditWorldTool: (id) => worldEdits.push(id),
    });

    target.querySelector('[data-tool-inspector-edit="pick"]').click();
    assert.deepEqual(edits, ['pick'], 'the rules route is unchanged');

    const world = target.querySelector('[data-tool-inspector-edit-world="pick"]');
    assert.ok(Boolean(world), 'and the world record is now reachable from the panel');
    world.click();
    assert.deepEqual(worldEdits, ['pick']);

    assert.ok(
      !target.querySelector('[data-tool-inspector-add]'),
      'a Tool this system already has cannot be added to it'
    );
    assert.equal(
      target.querySelector('[data-tool-browser-inspector]').dataset.toolInspectorMembership,
      'member'
    );
  });

  it('draws an ADOPTED Tool as two named rail groups, rules then inheritance', async () => {
    const target = await harness.mount({
      tool: MEMBER_TOOL,
      managedItems: [{ id: 'c1', name: 'Iron Ore' }],
      systemName: SYSTEM,
    });
    const sections = [...target.querySelectorAll('.fab-rail')];
    assert.deepEqual(
      sections.map((section) => section.dataset.toolInspectorSection),
      ['rules', 'inheritance']
    );
    assert.deepEqual(
      sections.map((section) => [
        section.getAttribute('role'),
        document.querySelector(`[id="${section.getAttribute('aria-labelledby')}"]`)?.textContent,
      ]),
      [
        ['group', localized(`${TOOLS}.InspectorEffectiveRules`)],
        ['group', localized(`${TOOLS}.InspectorInheritance`)],
      ]
    );
    const rows = [...target.querySelectorAll('[data-tool-inspector-inherit]')];
    assert.ok(rows.length > 0, 'the inheritance group draws its rows');
    for (const row of rows) {
      assert.ok(row.matches('.fab-well') && !row.querySelector('.fab-well'), 'a row is one well');
    }
  });

  it('describes an UNADOPTED world Tool instead of going empty, and offers the adoption', async () => {
    const adds = [];
    const worldEdits = [];
    const target = await harness.mount({
      tool: null,
      unadopted: UNADOPTED,
      systemName: SYSTEM,
      onAddToSystem: (id) => adds.push(id),
      onEditWorldTool: (id) => worldEdits.push(id),
    });

    const panel = target.querySelector('[data-tool-browser-inspector]');
    assert.ok(Boolean(panel), 'the panel renders for a Tool with no rules record here');
    assert.equal(panel.dataset.toolInspectorMembership, 'absent');
    assert.ok(panel.textContent.includes(UNADOPTED.entity.name));
    assert.ok(
      panel
        .querySelector('[data-tool-inspector-description]')
        .textContent.includes(UNADOPTED.entity.description),
      'identity comes from the WORLD record, which is the only place it exists'
    );

    // THE PILL STATES MEMBERSHIP, NOT AN ENABLED FLAG. `Enabled here` over a Tool with no rules
    // record would claim rules that do not exist.
    assert.ok(Boolean(panel.querySelector('[data-tool-inspector-no-rules]')));
    assert.equal(
      panel.querySelector('[data-tool-inspector-no-rules]').textContent.trim(),
      localized(`${TOOLS}.InspectorNoRulesHere`)
    );

    // The button NAMES BOTH HALVES, which is exactly what it could not do before the system
    // name reached this component.
    const add = panel.querySelector('[data-tool-inspector-add="pick"]');
    assert.ok(Boolean(add));
    assert.ok(
      add.textContent.includes(
        rendered(`${TOOLS}.AddToNamedSystem`, { system: SYSTEM, tool: UNADOPTED.entity.name })
      )
    );
    add.click();
    assert.deepEqual(adds, ['pick']);

    panel.querySelector('[data-tool-inspector-edit-world="pick"]').click();
    assert.deepEqual(worldEdits, ['pick']);

    assert.ok(
      !panel.querySelector('[data-tool-inspector-edit]'),
      'there are no rules to edit yet, so the rules route is withheld rather than dead'
    );
  });

  it('states what an UNADOPTED Tool WOULD inherit, under a heading that says so', async () => {
    const target = await harness.mount({ tool: null, unadopted: UNADOPTED, systemName: 'Forge' });
    const panel = target.querySelector('[data-tool-browser-inspector]');
    // The cards are the WORLD defaults.
    assert.ok(mentions(panel.textContent, `${TOOLS}.InspectorWorldDefaultsHere`));
    assert.ok(
      panel
        .querySelector('[data-tool-inspector-rule="breakage"]')
        .textContent.includes(
          rendered(`${TOOLS}.SummaryChanceValue`, {
            count: UNADOPTED.defaults.breakage.breakageChance,
          })
        )
    );
    // ONE rail section, named by that heading; a Tool with no rules record inherits nothing.
    const sections = [...panel.querySelectorAll('.fab-rail')];
    assert.deepEqual(
      sections.map((section) => section.dataset.toolInspectorSection),
      ['rules'],
      'the rules group alone, with no Inheritance group'
    );
    assert.equal(sections[0].getAttribute('role'), 'group');
    assert.equal(
      document.querySelector(`[id="${sections[0].getAttribute('aria-labelledby')}"]`)?.textContent,
      localized(`${TOOLS}.InspectorWorldDefaultsHere`)
    );
  });

  it('still renders the no-selection state when there is neither a record nor a world Tool', async () => {
    const target = await harness.mount({ tool: null, unadopted: null, systemName: 'Forge' });
    assert.ok(!target.querySelector('[data-tool-browser-inspector]'));
    const empty = target.querySelector('[data-tool-browser-inspector-empty]');
    assert.ok(Boolean(empty));
    assert.ok(empty.classList.contains('is-fill'));
  });
});
