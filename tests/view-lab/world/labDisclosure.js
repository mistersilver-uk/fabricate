/**
 * The `disclosure-*` lab states: what the GM lets players read about a recipe's lines, and which
 * results stay hidden until a character has made them. The demo content is the item-details
 * prototype's: Inscribe a Runeblade, Bend Horseshoe and Temper a Tidebound Edge.
 *
 * - `disclosure-details` opens each kind of line: component text, the line's own text, a blank
 *   component, a Tool set to none, a held Tool, a missing Tool, a choice member and an openable Item sheet.
 * - `disclosure-short` is the same world with more Rune Bars asked for than the character holds.
 * - `disclosure-hidden` hides the Runeblade's results, a Horseshoe choice member, an All-of part and
 *   the Journal's checked route's award.
 * - `disclosure-discovered` is that world after the character has made the Masterwork Runeblade.
 * - `disclosure-progressive` hides a progressive stage on Herbalism's two progressive recipes.
 */
import { seedFabricateFlag } from './labFlags.js';
import { journalPrototypeRecipeId } from './labJournalPrototype.js';
import { recipeAndSystem } from './labRecipeLookup.js';

const BAR_TEXT =
  'A flat bar of pale steel, scored along one face so that a rune has something to bite into.';
const CHALK_TEXT =
  'Use it dry, and draw the whole rune in one stroke. The Ashfall masters say a rune begun twice belongs to nobody.';
const BLADE_TEXT =
  'The rune has sunk into the steel and spread, thin as frost, along the whole length of the blade. It is always a little colder than the room.';
const ANVIL_TEXT =
  'Use the small anvil by the door. The big one belongs to Old Karrun, and he counts the marks.';
const TIDEBOUND_TEXT = [
  'The harbourmaster at Saltreach keeps one of these above her door and has never said how she came by it. She will buy a second, no questions asked, and she will want to see it wet.',
  'The blade takes its edge from the quench, not the stone. Sharpen it on a whetstone and it goes dull; leave it overnight in seawater and it will take a hair off your arm by morning.',
  'It pulls gently towards the nearest open water. Most people never notice. Those who sleep with it under the bed tend to wake facing the coast.',
  'Wrap it in oiled sailcloth between uses, never leather. Leather takes the damp out of the blade, and the blade will want it back from whatever it touches next.',
  'Carried inland for more than a month it begins to rust from the tip. The rust brushes off, but the pull gets stronger, and by the third month you will find yourself choosing roads that run downhill.',
].join('\n\n');

const CHOICE_ID = 'sm-r-horseshoe-nails';
const KIT_ID = 'sm-r-horseshoe-kit-draw';
const QUENCH_TOOL_ID = 'sm-tool-quench';

/** The component record `id`, which the state describes in place. */
function componentOf(content, id) {
  const component = content.components.find((entry) => entry.id === id);
  if (!component) throw new Error(`view lab: a disclosure state requires component ${id}`);
  return component;
}

/** Item ids whose documents answer an Observer test and own a sheet, so their button draws. */
const SHEET_DOCUMENT_IDS = Object.freeze([
  'rw-bar',
  'rw-chalk',
  'sm-horseshoe',
  'rw-blade-master',
  'sm-dagger',
]);

/** A Tool no actor holds, so its row reads Missing. */
const QUENCH_TOOL = Object.freeze({
  id: QUENCH_TOOL_ID,
  name: 'Quenching Tongs',
  description: 'Long-reined tongs that keep a hand clear of the quench.',
  registeredItemUuid: `Item.${QUENCH_TOOL_ID}`,
  originItemUuid: `Item.${QUENCH_TOOL_ID}`,
  aliasItemUuids: [],
  breakage: { mode: 'limitedUses', maxUses: null },
});

function seedRuneblade(content, { barQuantity }) {
  const { recipe } = recipeAndSystem(content, 'rw-r-blade', 'disclosure');
  componentOf(content, 'rw-bar').description = BAR_TEXT;
  const [bar, chalk] = recipe.ingredientSets[0].ingredientGroups.map((group) => group.options[0]);
  Object.assign(bar, {
    quantity: barQuantity,
    disclosure: { openSheet: true },
  });
  Object.assign(chalk, {
    disclosure: { description: 'own', text: CHALK_TEXT, openSheet: true },
  });
}

function seedHorseshoe(content) {
  const { recipe, system } = recipeAndSystem(content, 'sm-r-horseshoe', 'disclosure');
  system.tools = [...(system.tools ?? []), structuredClone(QUENCH_TOOL)];
  recipe.toolIds = ['sm-tool-hammer', 'sm-tool-anvil'];
  recipe.toolAlternatives = [
    { id: 'sm-r-horseshoe-grip', toolIds: ['sm-tool-tongs', QUENCH_TOOL_ID] },
  ];
  recipe.toolDisclosures = {
    'sm-tool-anvil': { description: 'own', text: ANVIL_TEXT, openSheet: true },
    'sm-tool-hammer': { description: 'none' },
    [QUENCH_TOOL_ID]: { openSheet: true },
  };
  const [group] = recipe.resultGroups;
  group.results = [
    {
      id: 'sm-r-horseshoe-shoe',
      componentId: 'sm-horseshoe',
      quantity: 4,
      disclosure: { openSheet: true },
    },
    {
      id: CHOICE_ID,
      awardStrategy: 'upTo',
      awardCount: 1,
      alternatives: [
        { id: 'nails-iron', componentId: 'sm-iron-ingot', quantity: 12 },
        { id: 'nails-steel', componentId: 'sm-steel-ingot', quantity: 3 },
      ],
    },
  ];
}

function seedTidebound(content) {
  const { recipe } = recipeAndSystem(content, 'sm-r-tidebound', 'disclosure');
  recipe.resultGroups[0].results = [
    {
      id: 'sm-r-tidebound-edge',
      componentId: 'sm-dagger',
      quantity: 1,
      disclosure: { description: 'own', text: TIDEBOUND_TEXT, openSheet: true },
    },
  ];
}

/** `disclosure-details` and `disclosure-short`. */
function seedDetails(barQuantity) {
  return (content) => {
    seedRuneblade(content, { barQuantity });
    seedHorseshoe(content);
    seedTidebound(content);
  };
}

/** The Runeblade's Masterwork results, hidden: one named, one a bare stand-in. */
function hideRunebladeResults(content) {
  const { recipe, system } = recipeAndSystem(content, 'rw-r-blade', 'disclosure-hidden');
  // Every roll clears the Masterwork margin, so a craft always reaches the hidden tier.
  system.craftingCheck.routed.rollFormula = '1d20 + 30';
  componentOf(content, 'rw-blade-master').description = BLADE_TEXT;
  const master = recipe.resultGroups.find((group) => group.id === 'rw-grp-master');
  master.results = [
    {
      id: 'rw-res-master',
      componentId: 'rw-blade-master',
      quantity: 1,
      disclosure: {
        openSheet: true,
        hidden: true,
        hiddenName: 'Unfinished rune',
        hiddenHint: 'A sketch in the margin shows the rune growing past the guard.',
      },
    },
    {
      id: 'rw-res-slag',
      componentId: 'rw-slag',
      quantity: 2,
      disclosure: { hidden: true },
    },
    {
      id: 'rw-res-pick',
      awardStrategy: 'upTo',
      awardCount: 1,
      alternatives: [
        { id: 'pick-chalk', componentId: 'rw-chalk', quantity: 3 },
        {
          id: 'pick-slag',
          componentId: 'rw-slag',
          quantity: 1,
          disclosure: { hidden: true },
        },
      ],
    },
  ];
}

/** A Horseshoe choice member and an All-of part, hidden. */
function hideHorseshoeResults(content) {
  const { recipe } = recipeAndSystem(content, 'sm-r-horseshoe', 'disclosure-hidden');
  const [group] = recipe.resultGroups;
  group.results = [
    { id: 'sm-r-horseshoe-shoe', componentId: 'sm-horseshoe', quantity: 4 },
    {
      id: CHOICE_ID,
      awardStrategy: 'upTo',
      awardCount: 1,
      alternatives: [
        { id: 'nails-iron', componentId: 'sm-iron-ingot', quantity: 12 },
        {
          id: 'nails-steel',
          componentId: 'sm-steel-ingot',
          quantity: 3,
          disclosure: {
            hidden: true,
            hiddenName: 'Odd nails',
            hiddenHint: 'They rattle in the pouch like something wants out.',
          },
        },
      ],
    },
    {
      id: KIT_ID,
      chooser: 'rolled',
      selectionFormula: '1d6',
      alternatives: [
        {
          id: 'kit',
          allOf: [
            {
              id: 'kit-ingot',
              componentId: 'sm-iron-ingot',
              quantity: 2,
              disclosure: { hidden: true, hiddenName: 'Smith’s surprise' },
            },
            { id: 'kit-whetstone', componentId: 'sm-whetstone', quantity: 1 },
          ],
          selectionRange: { from: 1, to: 3 },
        },
        {
          id: 'ingot',
          componentId: 'sm-iron-ingot',
          quantity: 1,
          selectionRange: { from: 4, to: 6 },
        },
      ],
    },
  ];
}

/** The Journal prototype's checked route, its award hidden; a world with no Journal case lacks it. */
function hideJournalRouteResults(content) {
  const recipe = content.recipes.find((entry) => entry.id === journalPrototypeRecipeId('edge'));
  for (const group of recipe?.resultGroups ?? []) {
    group.results = group.results.map((result) => ({
      ...result,
      disclosure: { hidden: true, hiddenName: 'Something with an edge' },
    }));
  }
}

function seedHidden(content) {
  hideRunebladeResults(content);
  hideHorseshoeResults(content);
  hideJournalRouteResults(content);
}

/** The second of each progressive recipe's three ordered stages, hidden. */
function seedProgressive(content) {
  for (const [id, resultId] of [
    ['hb-r-stillroom', 'hb-still-dust'],
    ['hb-r-grind', 'hb-grind-dust'],
  ]) {
    const { recipe } = recipeAndSystem(content, id, 'disclosure-progressive');
    const results = recipe.resultGroups[0].results;
    results[1] = {
      ...results[1],
      id: resultId,
      disclosure: {
        hidden: true,
        hiddenName: 'Fine grey powder',
        hiddenHint: 'Whatever is left in the bottom of the still.',
      },
    };
  }
}

/** Smithing in teaser mode, so Fold Steel Ingot hides its ingredients and shows everything else. */
function seedTeaserIngredients(content) {
  const { recipe, system } = recipeAndSystem(content, 'sm-r-steel-ingot', 'teaser-ingredients');
  system.recipeVisibility = { ...system.recipeVisibility, listMode: 'teaser' };
  recipe.teaser = { enabled: true, revealThreshold: 100, hiddenFields: ['ingredients'] };
}

export const DISCLOSURE_RESULT_ROW_STATES = Object.freeze({
  'disclosure-details': seedDetails(1),
  'disclosure-short': seedDetails(12),
  'disclosure-hidden': seedHidden,
  'disclosure-discovered': seedHidden,
  'disclosure-progressive': seedProgressive,
  'teaser-ingredients': seedTeaserIngredients,
});

/**
 * The world's actor and document half of a `disclosure-*` state: the discovery the selected
 * character has already made, and the Items whose sheets this user may open.
 *
 * @param {object[]} actors Output of `buildLabActors`.
 * @param {Map<string, object>} documents Output of `buildDocumentIndex`.
 * @param {string|null} state The `resultRowState`.
 */
export function seedDisclosureWorld(actors, documents, state) {
  if (!Object.hasOwn(DISCLOSURE_RESULT_ROW_STATES, state ?? '')) return;
  if (state === 'disclosure-discovered') {
    const brenna = actors.find((actor) => actor.id === 'lab-actor-brenna');
    seedFabricateFlag(brenna, ['fabricate', 'discoveredResults'], {
      'rw-r-blade': { 'rw-blade-master': { discoveredAt: 1_209_000 } },
    });
  }
  if (state === 'disclosure-progressive') return;
  for (const id of [...SHEET_DOCUMENT_IDS, QUENCH_TOOL_ID]) {
    const document = documents.get(`Item.${id}`);
    if (!document) continue;
    document.sheet = { render() {} };
    document.testUserPermission = () => true;
  }
}
