/** The system rules list's inspector for a selected component, mounted on its own. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  componentScopeFor,
  createComponentScopeHarness,
} from '../helpers/componentScopeMountModules.js';
import { assertInspectorVerbs } from '../helpers/inspectorVerbRoles.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const COMP = 'FABRICATE.Admin.Manager.Component';
const SYSTEM = 'Forge';

const inspector = createComponentScopeHarness({
  repoRoot,
  tmpPrefix: 'fabricate-component-inspector-',
  componentPath: 'src/ui/svelte/apps/manager/components/ComponentBrowserInspector.svelte',
  // The overlay closure the kebab binds, and the category vocabulary the `Category` block reads.
  rawExtras: [...SEARCHABLE_POPOVER_RAW_MODULES, 'src/ui/svelte/util/actionMenuLayout.js'],
  compiledExtras: [
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/ActionMenu.svelte',
    'src/ui/svelte/apps/manager/InspectorPanel.svelte',
  ],
});

describe('ComponentBrowserInspector — the reference anatomy', () => {
  let restoreInspectorI18n;
  before(async () => {
    await inspector.setup();
    restoreInspectorI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreInspectorI18n();
    inspector.teardown();
  });
  afterEach(() => {
    inspector.remount();
  });

  const SCOPE = componentScopeFor();

  function entry(id) {
    return SCOPE.entries.find((candidate) => candidate.id === id) ?? null;
  }

  function systemRow(id, systemId) {
    return (entry(id)?.systems ?? []).find((row) => row?.systemId === systemId) ?? null;
  }

  /** The selected row as the read union hands it over: identity plus this system's own answers. */
  function selectedCoal(overrides = {}) {
    return {
      id: 'coal',
      name: 'Coal',
      img: 'icons/commodities/materials/coal.webp',
      category: 'Raw',
      tags: ['sooty'],
      essences: [{ id: 'fire', name: 'Fire', quantity: 2 }],
      hasRegisteredItemUuid: true,
      registeredItemUuidDisplay: 'Item.coal-source',
      salvageSummary: { resultCount: 2 },
      difficulty: 17,
      ...overrides,
    };
  }

  async function mountCoal(props = {}) {
    return inspector.mount({
      selectedComponent: selectedCoal(),
      showTags: true,
      worldEntry: entry('coal'),
      worldSystemRow: systemRow('coal', 'sys-forge'),
      systemName: SYSTEM,
      salvageFeatureEnabled: true,
      salvageModeLabel: 'Progressive',
      ...props,
    });
  }

  it('opens on the kicker and ONE identity line, not on a pair of stat tiles', async () => {
    // There is no kicker, and the name reads at 21.6px/700.
    const root = await mountCoal();

    assert.equal(
      root.querySelector('[data-component-inspector-kicker]').textContent.trim(),
      localized(`${COMP}.Selected`)
    );
    assert.equal(
      root.querySelector('.manager-component-inspector-name').textContent.trim(),
      'Coal'
    );
    assert.equal(
      root.querySelector('[data-component-inspector-subline]').textContent.trim(),
      // `fuel` (world, unmuted) and `sooty` (this system's own).
      `${rendered(`${COMP}.InspectorTags`, { count: 2 })} · ${rendered(`${COMP}.InspectorEssencesOne`, { count: 1 })}`,
      'the subline states BOTH counts, which is what retires the tiles'
    );
    assert.equal(
      root.querySelectorAll('.manager-stat-tile').length,
      0,
      'and no stat tile survives to say either of them a second time'
    );
  });

  it('carries the Shared identity card the LIST pane used to head with', async () => {
    // The reference draws this callout on the rules editor and puts its
    // content HERE; the list pane's own copy is asserted gone by the `list head` suite above, so
    // this is the other half of that move and neither is a claim about an empty tree on its own.
    const root = await mountCoal();
    const card = root.querySelector('[data-component-shared-identity]');

    assert.ok(Boolean(card), 'the card renders');
    assert.equal(
      card.querySelector('[data-component-shared-identity-label]').textContent.trim(),
      localized(`${COMP}.SharedIdentity`)
    );
    assert.ok(
      Boolean(card.querySelector('[data-component-open-catalogue]')),
      'and it EXITS to the catalogue entry, which is where that identity is authored'
    );
  });

  it('and the card states no sharing for a component this system alone holds', async () => {
    // `coal` is held by Forge alone, `ingot` by Forge and Alchemy.
    const noteOf = (root) =>
      root.querySelector('.manager-component-shared-identity-note').textContent.trim();

    assert.equal(noteOf(await mountCoal()), localized(`${COMP}.SharedNoteListNone`));
    inspector.remount();
    assert.equal(
      noteOf(await mountCoal({ worldEntry: entry('ingot') })),
      rendered(`${COMP}.SharedNoteListOne`, { count: 1 })
    );
    inspector.remount();
    assert.equal(
      noteOf(await mountCoal({ worldEntry: { ...entry('ingot'), membershipCount: 4 } })),
      rendered(`${COMP}.SharedNoteList`, { count: 3 }),
      'three other systems take the plural form'
    );
  });

  it('withholds that card for a component the world corpus does not hold', async () => {
    // The negative control for the assertion above: without it.
    const root = await mountCoal({ worldEntry: null });
    assert.ok(!root.querySelector('[data-component-shared-identity]'));
    assert.ok(
      Boolean(root.querySelector('.manager-component-inspector-name')),
      'while the panel itself still draws, so this is a branch rather than an empty mount'
    );
  });

  it('states tags in effect as a SPLIT, and drops a tag this system mutes', async () => {
    // `bulk` is a world tag `sys-forge` mutes.
    const root = await mountCoal({ selectedComponent: selectedCoal({ tags: ['sooty', 'tarry'] }) });

    assert.deepEqual(
      [...root.querySelectorAll('[data-component-tag]')].map((chip) => [
        chip.getAttribute('data-component-tag'),
        chip.getAttribute('data-component-tag-source'),
      ]),
      [
        ['fuel', 'world'],
        ['sooty', 'system'],
        ['tarry', 'system'],
      ],
      'the muted world tag is absent, and each chip names where it came from'
    );
    assert.equal(
      root.querySelector('[data-component-tag-split]').textContent.trim(),
      rendered(`${COMP}.InspectorTagSplit`, { world: 1, system: 2 })
    );
  });

  it('words a single tag in effect in the singular', async () => {
    const root = await mountCoal({ selectedComponent: selectedCoal({ tags: [] }) });
    // The world's unmuted `fuel` is the one tag in effect.
    const subline = root.querySelector('[data-component-inspector-subline]').textContent.trim();
    assert.ok(subline.includes(rendered(`${COMP}.InspectorTagsOne`, { count: 1 })));
    assert.ok(!mentions(subline, `${COMP}.InspectorTags`), 'not the counted plural form');
  });

  it('names the CATEGORY source, so inherited and set-here are distinguishable', async () => {
    // The home of the list head's `N inherit · M override` line.
    const root = await mountCoal();
    assert.equal(
      root.querySelector('[data-component-category-source]').textContent.trim(),
      localized(`${COMP}.InspectorCategorySet`)
    );

    const inherited = await inspector.mount({
      selectedComponent: selectedCoal({ id: 'ingot', name: 'Iron Ingot', category: 'Refined' }),
      showTags: true,
      worldEntry: entry('ingot'),
      worldSystemRow: systemRow('ingot', 'sys-forge'),
      systemName: SYSTEM,
    });
    assert.equal(
      inherited.querySelector('[data-component-category-source]').textContent.trim(),
      localized(`${COMP}.InspectorCategoryInherited`),
      'the other branch reads differently, so the line is derived rather than a constant'
    );
  });

  it('inks a WORLD tag blue and the system\u{2019}s OWN tag purple, as both screens do', async () => {
    // The reference inks a world tag blue and the system's own purple.
    const root = await mountCoal();
    const chip = (tag) => root.querySelector(`[data-component-tag="${tag}"]`);

    assert.ok(
      chip('fuel').classList.contains('is-info'),
      `the world tag takes the info family; it carried "${chip('fuel').className}"`
    );
    assert.ok(
      chip('sooty').classList.contains('is-tag'),
      `and the system's own takes the tag family; it carried "${chip('sooty').className}"`
    );
    assert.ok(
      !chip('fuel').classList.contains('is-tag'),
      'and the two are different families rather than one tone with a second class on it'
    );
  });

  it('and draws BOTH halves of the run at the primitive’s INSPECTOR scale', async () => {
    // The reference draws the two halves at one geometry.
    const root = await mountCoal();
    const chip = (tag) => root.querySelector(`[data-component-tag="${tag}"]`);

    for (const tag of ['fuel', 'sooty']) {
      assert.ok(
        chip(tag).classList.contains('is-inspector'),
        `the "${tag}" chip takes the inspector scale; it carried "${chip(tag).className}"`
      );
      assert.ok(
        !chip(tag).classList.contains('is-list') && !chip(tag).classList.contains('is-tag-run'),
        `and neither micro pill nor the clickable tag run, which are 15px and 25px against ` +
          `this run's 20; "${tag}" carried "${chip(tag).className}"`
      );
    }
  });

  it('draws the dangling-source warning in a class the stylesheet actually paints', async () => {
    // A drift guard, not a style assertion. The paragraph carries a panel-local class, and a
    // class with no rule behind it is invisible to every gate that reads the markup alone, so
    // the one thing on this screen a GM has to act on could render as unstyled body text.
    const root = await mountCoal({ selectedComponent: selectedCoal({ sourceMissing: true }) });
    const warning = root.querySelector('[data-component-source-missing]');
    assert.ok(Boolean(warning), 'the remediation paragraph renders in the dangling-link state');

    const sheet = readStylesheet();
    const painted = [...warning.classList].filter((token) => sheet.includes(`.${token} {`));
    assert.deepEqual(
      painted,
      ['manager-component-inspector-warning'],
      `no rule in styles/fabricate.css paints any class this paragraph carries ` +
        `("${warning.className}"), so it renders as body text`
    );

    assert.ok(
      !(await mountCoal()).querySelector('[data-component-source-missing]'),
      'and it is withheld when the source resolves, so the state above is a branch'
    );
  });

  it('pins ONE primary in the foot and moves the rest behind a kebab', async () => {
    // Four buttons — Edit component, Copy source UUID, Unlink, Delete.
    const opened = [];
    const root = await mountCoal({
      onEditSystemRules: (...args) => {
        opened.push(args);
      },
    });
    const foot = root.querySelector('[data-component-inspector-foot]');

    assert.ok(Boolean(foot), 'the foot renders');
    assert.equal(
      foot.querySelectorAll('button').length,
      1,
      'and holds exactly ONE action, which is the act this whole screen exists to reach'
    );
    foot.querySelector('[data-component-edit-system-rules]').click();
    flushSync();
    assert.deepEqual(opened, [['coal']]);
    // The pinned verb is a full-width primary `Button`.
    assertInspectorVerbs(foot.closest('section'), [
      ['[data-component-edit-system-rules]', 'primary'],
    ]);

    assert.ok(
      Boolean(root.querySelector('[data-component-inspector-menu]')),
      'and the other three commands are behind the shared overflow trigger, not lost'
    );
  });

  it('heads the salvage block with `Salvage in` and the system name as its OWN node', async () => {
    // The reference draws `Salvage in {{ d.sysName }}`.
    const root = await mountCoal();
    const label = root.querySelector('[data-component-salvage-label]');
    assert.ok(Boolean(label), 'the heading renders');
    assert.equal(
      label.textContent.trim(),
      rendered(`${COMP}.SalvageIn`, { system: SYSTEM }),
      'the sentence is unchanged'
    );
    const name = label.querySelector('[data-component-salvage-system]');
    assert.ok(Boolean(name), 'and the system name is its own node');
    assert.equal(name.textContent, SYSTEM);
    const caption = [...label.childNodes]
      .filter((node) => node.nodeType === 3)
      .map((node) => node.textContent)
      .join('')
      .trim();
    assert.equal(
      caption,
      rendered(`${COMP}.SalvageIn`, { system: '' }),
      'so the caption is the sentence around the system node'
    );
  });

  describe('the salvage note of a routed system', () => {
    const noteOf = (root) => root.querySelector('[data-component-salvage-note]').textContent.trim();
    const routed = (salvageDc) =>
      mountCoal({
        selectedComponent: selectedCoal({
          salvageSummary: { resultCount: 0, resultSetCount: 3 },
        }),
        salvageModeLabel: 'Routed by check',
        salvageRouted: true,
        salvageDc,
      });

    it('counts the result sets and states the routed DC, not the component difficulty', async () => {
      const note = noteOf(await routed(12));
      assert.ok(note.includes(rendered(`${COMP}.InspectorSalvageSets`, { count: 3 })), note);
      assert.ok(note.includes('12'), 'the routed check anchors on its own DC');
      assert.ok(!note.includes('17'), 'the component difficulty is not the routed DC');
      assert.ok(!note.includes('ordered'), 'a routed note has no ordered results');
    });

    it('states no DC for a fixed-range check', async () => {
      const note = noteOf(await routed(null));
      assert.ok(note.includes(rendered(`${COMP}.InspectorSalvageSets`, { count: 3 })), note);
      assert.ok(!note.includes('DC'), note);
    });

    it('words a single result set in the singular', async () => {
      const root = await mountCoal({
        selectedComponent: selectedCoal({ salvageSummary: { resultSetCount: 1 } }),
        salvageRouted: true,
        salvageDc: null,
      });
      assert.ok(noteOf(root).includes(rendered(`${COMP}.InspectorSalvageSetsOne`, { count: 1 })));
    });
  });

  describe('the salvage note of a simple system', () => {
    const noteOf = (root) => root.querySelector('[data-component-salvage-note]').textContent.trim();

    it('states the DC the player is shown, not the component difficulty', async () => {
      const root = await mountCoal({ salvageModeLabel: 'Simple', salvageDc: 12 });
      const note = noteOf(root);
      assert.ok(note.includes('12'), note);
      assert.ok(!note.includes('17'), 'the component difficulty (17) is not the salvage DC');
    });

    it('states no DC where the player is shown none', async () => {
      const note = noteOf(await mountCoal({ salvageModeLabel: 'Simple', salvageDc: null }));
      assert.ok(!note.includes('DC'), note);
    });
  });
});
