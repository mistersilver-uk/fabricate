/** The system Component Rules editor's cards and rail, read by key: counts, slots and branches. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { componentEditViewHarness } from '../helpers/componentEditViewModules.js';
import { COMPONENT_SYSTEMS, componentScopeFor } from '../helpers/componentScopeMountModules.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';

const editor = componentEditViewHarness('fabricate-component-rules-card-copy-');
const COMP = 'FABRICATE.Admin.Manager.Component';
const [FORGE, ALCHEMY] = COMPONENT_SYSTEMS;
const SCOPED = 'FABRICATE.Admin.Manager.Scoped.Component';
let restoreI18n;

/** Open the editor on `ingot` in Forge, with the essence props a case passes. */
async function openEditor(props) {
  const target = await editor.mount({
    component: { id: 'ingot', name: 'Iron Ingot', category: 'Refined', tags: [], essences: {} },
    scope: componentScopeFor(undefined, COMPONENT_SYSTEMS),
    systemId: FORGE.id,
    ...props,
  });
  return { target };
}

describe('the system Component Rules editor’s card and rail copy', () => {
  before(async () => {
    await editor.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  after(() => {
    restoreI18n();
    editor.teardown();
  });

  describe('the essence card’s subtitle counts the tiles it actually draws', () => {
    const essenceSection = (target) =>
      target.querySelector('[data-component-edit-section="essences"]');
    const subtitle = (target) =>
      essenceSection(target).querySelector('.manager-component-rules-card-sub').textContent.trim();
    const emptyNote = (target) =>
      essenceSection(target).querySelector(':scope > .manager-muted').textContent.trim();
    const tiles = (target) =>
      [...essenceSection(target).querySelectorAll('[data-component-edit-essence]')].map((tile) =>
        tile.getAttribute('data-component-edit-essence')
      );

    /** A roster whose third essence is DISABLED, which is the lab world's own headline state. */
    const roster = (aetherQuantity) => [
      {
        id: 'flame',
        name: 'Flame',
        icon: 'fas fa-fire',
        colorToken: 'ember',
        quantity: 0,
        enabled: true,
      },
      {
        id: 'earth',
        name: 'Earth',
        icon: 'fas fa-mountain',
        colorToken: '',
        quantity: 0,
        enabled: true,
      },
      {
        id: 'aether',
        name: 'Aether',
        icon: 'fas fa-wind',
        colorToken: '',
        quantity: aetherQuantity,
        enabled: false,
      },
    ];

    it('states the OFFERED count over the offered tiles on a component that does not carry the disabled essence', async () => {
      const { target } = await openEditor({
        showEssences: true,
        essenceOptions: roster(0),
      });
      // NON-VACUITY FIRST: the roster really does hold a third essence the grid withholds.
      assert.deepEqual(
        tiles(target),
        ['flame', 'earth'],
        'the grid withholds the disabled essence'
      );
      assert.equal(
        subtitle(target),
        rendered(`${COMP}.EssencesEdit.Hint`, { count: 2, system: FORGE.name }),
        'the card counts the tiles it draws, not the whole roster'
      );
    });

    it('counts the disabled essence once the component CARRIES it, because then the grid draws it', async () => {
      const { target } = await openEditor({
        showEssences: true,
        essenceOptions: roster(3),
      });
      assert.deepEqual(
        tiles(target),
        ['flame', 'earth', 'aether'],
        'a carried disabled essence is drawn'
      );
      assert.equal(
        subtitle(target),
        rendered(`${COMP}.EssencesEdit.Hint`, { count: 3, system: FORGE.name })
      );
    });

    it('reaches the empty state when EVERY essence is disabled and none is carried', async () => {
      // The guard tests `offeredEssences`, not `essenceDraft.length`, so this arrangement draws
      // the empty-state sentence rather than an empty grid with none.
      const { target } = await openEditor({
        showEssences: true,
        essenceOptions: [
          {
            id: 'flame',
            name: 'Flame',
            icon: 'fas fa-fire',
            colorToken: '',
            quantity: 0,
            enabled: false,
          },
          {
            id: 'earth',
            name: 'Earth',
            icon: 'fas fa-mountain',
            colorToken: '',
            quantity: 0,
            enabled: false,
          },
        ],
      });
      assert.deepEqual(tiles(target), [], 'nothing is offered');
      assert.ok(
        !essenceSection(target).querySelector('.manager-component-essence-grid'),
        'an empty grid was drawn instead of the empty state'
      );
      assert.equal(
        emptyNote(target),
        localized(`${COMP}.EssencesEdit.NoEnabledEssences`),
        'the card said nothing at all about a roster it can offer nothing from'
      );
      // And it says which empty it is.
      assert.ok(
        !mentions(essenceSection(target).textContent, `${COMP}.EssencesEdit.NoEssences`),
        'the defined-none sentence belongs to the other empty state'
      );
    });

    it('keeps the defined-NONE sentence for a system with no essences at all', async () => {
      // The other side of the fork, and the non-vacuity arm for it.
      const { target } = await openEditor({
        showEssences: true,
        essenceOptions: [],
      });
      assert.deepEqual(tiles(target), []);
      assert.equal(
        emptyNote(target),
        localized(`${COMP}.EssencesEdit.NoEssences`),
        'a system that defines none is told to create some'
      );
    });
  });
  describe('each card fills its slots from the system it is opened in', () => {
    const WORLD_CATEGORY = 'Refined';
    const FLAME = { id: 'flame', name: 'Flame', icon: 'fas fa-fire', colorToken: '', quantity: 1 };
    // Alchemy overrides BOTH the world category and the world essence map.
    const overriding = () =>
      componentScopeFor(
        {
          defaults: [{ id: 'ingot', category: WORLD_CATEGORY, essences: { flame: 2 } }],
          membership: [
            {
              entityId: 'ingot',
              systemId: ALCHEMY.id,
              inherit: { category: false, essences: false },
            },
          ],
        },
        COMPONENT_SYSTEMS
      );
    const textOf = (target, selector) => target.querySelector(selector).textContent.trim();
    const sub = (section) =>
      `[data-component-edit-section="${section}"] > .manager-component-rules-card-head .manager-component-rules-card-sub`;

    it('names the overriding system in every card, and the world value it overrides', async () => {
      const { target } = await openEditor({
        component: { id: 'ingot', name: 'Iron Ingot', category: 'Raw', tags: [], essences: {} },
        scope: overriding(),
        systemId: ALCHEMY.id,
        showTags: true,
        tagOptions: [{ tag: 'ore', checked: true }],
        showEssences: true,
        essenceOptions: [FLAME],
      });
      const system = ALCHEMY.name;
      assert.equal(textOf(target, sub('category')), rendered(`${COMP}.Category.Sub`, { system }));
      assert.equal(
        textOf(target, '[data-component-edit-category-note]'),
        rendered(`${SCOPED}.CatNoteOverridden`, { category: WORLD_CATEGORY, system })
      );
      assert.equal(
        textOf(target, sub('tags')),
        rendered(`${COMP}.TagsEdit.SubtitleOwn`, { system })
      );
      assert.equal(
        textOf(target, '[data-component-own-tags-label]'),
        rendered(`${COMP}.TagsEdit.OwnGroup`, { system })
      );
      assert.equal(
        textOf(target, '[data-component-edit-essence-note]'),
        rendered(`${COMP}.EssencesEdit.NoteOverridden`, { system })
      );
      const tile = target.querySelector(`[data-component-edit-essence="${FLAME.id}"]`);
      const items = 'FABRICATE.Admin.Items.Editor';
      const name = (selector) => tile.querySelector(selector).getAttribute('aria-label');
      assert.deepEqual(
        [
          name('[data-stepper-input]'),
          name('[data-stepper-decrement]'),
          name('[data-stepper-increment]'),
        ],
        ['QuantityLabel', 'DecrementEssence', 'IncrementEssence'].map((leaf) =>
          rendered(`${items}.${leaf}`, { name: FLAME.name })
        )
      );
    });

    it('counts the tags in effect and the muted world tags independently', async () => {
      // `coal` carries two world tags with one muted in Forge; both own tags are checked.
      const { target } = await openEditor({
        component: { id: 'coal', name: 'Coal', category: 'Raw', tags: [], essences: {} },
        showTags: true,
        tagOptions: [
          { tag: 'ore', checked: true },
          { tag: 'ingot', checked: true },
        ],
      });
      assert.equal(
        textOf(target, '[data-component-edit-world-tags-note]'),
        `${rendered(`${COMP}.TagCountEffective`, { count: 2 })} · ${rendered(`${COMP}.TagCountMutedOne`, { count: 1 })}`
      );
    });

    it('reads the rail’s unlinked branch for a component with no item behind it', async () => {
      const { target } = await openEditor({
        component: {
          id: 'orphan',
          name: 'Unbound Salt',
          category: 'general',
          tags: [],
          essences: {},
        },
      });
      const rail = '[data-scoped-entry-preview]';
      assert.equal(
        textOf(target, `${rail} .manager-component-entry-preview-tile-label`),
        localized(`${SCOPED}.Entry.TileLabel`)
      );
      assert.equal(
        textOf(target, `${rail} .manager-component-entry-preview-art`),
        localized(`${SCOPED}.Entry.ArtNoteUnlinked`)
      );
      assert.equal(
        textOf(target, `${rail} [data-scoped-entry-preview-live]`),
        localized(`${SCOPED}.Entry.LiveNote`)
      );
    });
  });
});
