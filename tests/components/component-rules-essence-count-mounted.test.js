/** The system Component Rules editor's essence card counts the tiles it actually draws. */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { componentEditViewHarness } from '../helpers/componentEditViewModules.js';
import { COMPONENT_SYSTEMS, componentScopeFor } from '../helpers/componentScopeMountModules.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';

const editor = componentEditViewHarness('fabricate-component-rules-essence-count-');
const COMP = 'FABRICATE.Admin.Manager.Component';
const [FORGE] = COMPONENT_SYSTEMS;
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

describe('the system Component Rules editor counts its essence tiles', () => {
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
});
