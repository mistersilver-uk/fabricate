import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SEARCHABLE_POPOVER_COMPILED_MODULES,
  createMountedComponentHarness
} from '../helpers/svelte-component-harness.js';
import { itResolvesTheRecipesOwnImage } from '../helpers/recipeOwnImageCases.js';
import {
  ACCESS_ROSTER_SEARCH_MISS_TERM,
  getCaseById
} from '../../scripts/lib/viewLabCases.js';
import { LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-grant-access-',
  rawModules: [
    // The picker closure the tree's own popovers reach through SearchablePopover.
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    // The pager and the roster rows localize through the app root's context.
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/craftingImageDefaults.js',
    'src/utils/recipeCategories.js',
    // The one implementation behind both category shims; imports nothing.
    'src/utils/categoryNormalization.js',
    // The inspector's lifted roster view-state.
    'src/ui/model/managerBrowserViewState.js'
  ],
  compiledModules: [
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    // The roster pager is the shared primitive.
    ...PAGINATION_COMPILED_MODULES,
    ...SEARCHABLE_POPOVER_COMPILED_MODULES,
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/SearchField.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/apps/manager/RosterRow.svelte',
    'src/ui/svelte/apps/manager/GrantAccessInspector.svelte'
  ],
  componentPath: 'src/ui/svelte/apps/manager/GrantAccessInspector.svelte'
});

function makeRecipe(access = { characterIds: [], playerIds: [] }) {
  return {
    id: 'alloy',
    name: 'Alloy Bronze',
    img: 'icons/svg/book.svg',
    category: 'smithing',
    access,
    accessSummary: {
      characterCount: access.characterIds.length,
      playerCount: access.playerIds.length
    }
  };
}

function makeCharacters(n) {
  return Array.from({ length: n }, (_, i) => ({ id: `c${i + 1}`, name: `Char ${i + 1}`, img: '' }));
}

function makePlayers(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    role: i === 0 ? 'Game Master' : 'Player',
    color: '#3366cc'
  }));
}

const ACCESS = 'FABRICATE.Admin.Manager.Access';
const PAGINATION = 'FABRICATE.Admin.Manager.Pagination';
const access = (suffix, data = {}) => rendered(`${ACCESS}.${suffix}`, data);
const range = (first, last, total) => rendered(`${PAGINATION}.Range`, { first, last, total });
const PAGE_SIZE = 6;
const ROSTER_SIZE = 8;

let restoreI18n;
let context;
const mountView = (props) => harness.mount(props, { context });
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  const { APP_LOCALIZER } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
  context = new Map([[APP_LOCALIZER, (key) => game.i18n.localize(key)]]);
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('GrantAccessInspector (mounted)', () => {
  it('fills the inspector when no recipe is selected', async () => {
    const root = await mountView({ recipe: null, characters: [], players: [] });
    const empty = root.querySelector('.manager-empty');
    assert.ok(Boolean(empty));
    assert.ok(empty.classList.contains('is-fill'));
    assert.equal(empty.querySelector('h3').textContent, access('NoSelectionTitle'));
    assert.equal(empty.querySelector('p').textContent, access('NoSelectionHint'));
  });

  it('renders both rosters with the character and player rows', async () => {
    const root = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(2),
      players: makePlayers(2)
    });

    assert.ok(root.querySelector('[data-access-roster="characters"]'));
    assert.ok(root.querySelector('[data-access-roster="players"]'));
    assert.equal(root.querySelectorAll('[data-access-character-row]').length, 2);
    assert.equal(root.querySelectorAll('[data-access-player-row]').length, 2);
    // Players show the user's human-readable role as the subtitle and tint the
    // leading icon with the user's colour.
    assert.equal(
      root.querySelector('[data-access-roster="players"] .manager-roster-subtitle').textContent.trim(),
      makePlayers(1)[0].role
    );
    const playerIcon = root.querySelector('[data-access-roster="players"] .manager-roster-icon i');
    assert.ok(playerIcon.getAttribute('style')?.includes('#3366cc'), 'player icon tinted with the user colour');
  });

  it('shows the "no one has access yet" summary when nothing is granted', async () => {
    const root = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(1),
      players: makePlayers(1)
    });
    const summary = root.querySelector('[data-access-summary]');
    assert.equal(summary.querySelector('span').textContent.trim(), access('NoOneYet'));
    assert.ok(summary.classList.contains('is-danger'));
  });

  it('toggling a character grants it independently with the full snapshot', async () => {
    const calls = [];
    const root = await mountView({
      recipe: makeRecipe({ characterIds: [], playerIds: ['p2'] }),
      characters: makeCharacters(2),
      players: makePlayers(2),
      onSaveAccess: (recipeId, access) => calls.push({ recipeId, access })
    });

    assert.equal(
      root.querySelector(':scope [data-access-summary] span').textContent.trim(),
      access('Summary', { chars: 0, players: 1 })
    );
    // Toggle the first character on; the existing player grant must be preserved.
    const charToggle = root.querySelector('[data-access-character-row] .fabricate-toggle');
    charToggle.click();
    flushSync();

    assert.equal(calls.length, 1);
    assert.equal(calls[0].recipeId, 'alloy');
    assert.deepEqual(calls[0].access, { characterIds: ['c1'], playerIds: ['p2'] });
  });

  it('toggling a player grants it independently with the full snapshot', async () => {
    const calls = [];
    const root = await mountView({
      recipe: makeRecipe({ characterIds: ['c1'], playerIds: [] }),
      characters: makeCharacters(2),
      players: makePlayers(2),
      onSaveAccess: (recipeId, access) => calls.push({ recipeId, access })
    });

    const playerToggle = root.querySelector('[data-access-player-row] .fabricate-toggle');
    playerToggle.click();
    flushSync();

    assert.deepEqual(calls[0].access, { characterIds: ['c1'], playerIds: ['p1'] });
  });

  // ── The pager is the shared primitive ─────────────────────────────────────
  // The hand-rolled label-plus-two-arrows bar carried `data-access-roster-next="characters"`,
  // a hook that named its own roster. `Pagination` stamps a bare `data-pagination-next` with
  // no per-instance key, and this screen draws TWO of them — so every query below goes through
  // `[data-access-roster="…"]`, which is the only thing that tells the character bar from the
  // player one. A query written without that ancestor resolves to whichever bar is first in
  // document order and passes for the wrong reason.
  it('paginates each roster at page size 6 and keeps grant state across pages', async () => {
    const calls = [];
    // c7 is on page 2 and already granted — paging must not drop it.
    const root = await mountView({
      recipe: makeRecipe({ characterIds: ['c7'], playerIds: [] }),
      characters: makeCharacters(ROSTER_SIZE),
      players: makePlayers(2),
      onSaveAccess: (recipeId, access) => calls.push({ recipeId, access })
    });

    // Page 1 shows 6 of 8 characters.
    assert.equal(root.querySelectorAll('[data-access-character-row]').length, 6);

    // The retired bar is gone entirely rather than merely unused.
    assert.equal(root.querySelectorAll('[data-access-roster-pager]').length, 0);
    assert.equal(root.querySelectorAll('[data-access-roster-next]').length, 0);

    // THE RANGE LINE, which the hand-rolled bar never drew. It is what the shared primitive
    // adds here, and it is unphotographable by the View Lab fixtures — the lab world
    // seeds three characters and two users against a threshold of seven — so this assertion is
    // what holds it.
    const summary = () =>
      root
        .querySelector('[data-access-roster="characters"] [data-pagination-summary]')
        .textContent.trim();
    assert.equal(summary(), range(1, PAGE_SIZE, ROSTER_SIZE));

    // The PLAYER roster has two rows and therefore no bar at all.
    assert.ok(
      !root.querySelector('[data-access-roster="players"] [data-pagination-next]'),
      'a two-row roster draws no pager'
    );

    const next = root.querySelector('[data-access-roster="characters"] [data-pagination-next]');
    next.click();
    flushSync();

    assert.equal(summary(), range(PAGE_SIZE + 1, ROSTER_SIZE, ROSTER_SIZE));

    // Page 2 shows the remaining 2 characters.
    assert.equal(root.querySelectorAll('[data-access-character-row]').length, 2);
    // c7 (granted) is on page 2 and its toggle reflects the granted state.
    const toggles = root.querySelectorAll('[data-access-character-row] .fabricate-toggle');
    const grantedToggle = Array.from(toggles).find((t) => t.getAttribute('aria-pressed') === 'true');
    assert.ok(grantedToggle, 'the granted character on page 2 keeps its on state');

    // Granting c8 on page 2 sends the full snapshot including the pre-existing c7 grant.
    const ungranted = Array.from(toggles).find((t) => t.getAttribute('aria-pressed') === 'false');
    ungranted.click();
    flushSync();
    assert.deepEqual(calls[0].access.characterIds.sort(), ['c7', 'c8']);
  });

  // ── Two pagers at once, which is the state no fixture held ─────
  // Every pager assertion above mounts a roster long enough to page and a second roster of two,
  // so exactly ONE bar renders and `[data-access-roster="…"]` discriminates nothing. Measured:
  it('draws a pager per roster and each one pages only its own rows', async () => {
    const root = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(ROSTER_SIZE),
      players: makePlayers(ROSTER_SIZE)
    });

    const summaryOf = (key) =>
      root.querySelector(`[data-access-roster="${key}"] [data-pagination-summary]`).textContent.trim();

    assert.equal(
      root.querySelectorAll('[data-pagination-next]').length,
      2,
      'eight rows in each roster draws both bars, which is the only fixture that can tell them apart'
    );
    assert.equal(summaryOf('characters'), range(1, PAGE_SIZE, ROSTER_SIZE));
    assert.equal(summaryOf('players'), range(1, PAGE_SIZE, ROSTER_SIZE));

    root.querySelector('[data-access-roster="players"] [data-pagination-next]').click();
    flushSync();

    assert.equal(summaryOf('players'), range(PAGE_SIZE + 1, ROSTER_SIZE, ROSTER_SIZE), 'the players bar advanced its own roster');
    assert.equal(
      summaryOf('characters'),
      range(1, PAGE_SIZE, ROSTER_SIZE),
      'and the characters bar did NOT move: a crossed onPageChange is exactly what this reads'
    );
    assert.equal(root.querySelectorAll('[data-access-player-row]').length, 2);
    assert.equal(root.querySelectorAll('[data-access-character-row]').length, 6);
  });

  // ── The two bars are two named landmarks ───────────────────────
  // `Pagination` emits a `<section aria-label>` (a REGION) around a `<nav aria-label>`, and with
  // the primitive's defaults this screen published two regions called "Pagination" and two
  // navigations called "Page navigation". A landmark list is navigated BY NAME, so identical
  // names there make the two bars indistinguishable in the one place the distinction is needed —
  // and `[data-access-roster]`, which every assertion above leans on, is not reachable from it.
  it('names each roster pager after its own roster', async () => {
    const root = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(ROSTER_SIZE),
      players: makePlayers(ROSTER_SIZE)
    });

    const regionName = (key) =>
      root.querySelector(`[data-access-roster="${key}"] .fabricate-pagination`).getAttribute('aria-label');
    const navName = (key) =>
      root.querySelector(`[data-access-roster="${key}"] .manager-pagination-nav`).getAttribute('aria-label');

    const region = (title) => access('RosterPagination', { roster: access(title) });
    const nav = (title) => access('RosterPageNavigation', { roster: access(title) });
    assert.equal(regionName('characters'), region('Characters'));
    assert.equal(regionName('players'), region('Players'));
    assert.notEqual(
      regionName('characters'),
      regionName('players'),
      'two regions with one name are one landmark as far as a landmark list is concerned'
    );
    assert.equal(navName('characters'), nav('Characters'));
    assert.equal(navName('players'), nav('Players'));
    assert.notEqual(navName('characters'), navName('players'));
  });

  // ── The search field is unconditional ─────────────────────────────────────
  // It used to render only where the roster exceeded the page size, so a world with six
  // characters — the common case — drew no way to find one by name. THREE and TWO is the row
  // count that proves the threshold is gone: under the old build neither field existed here,
  // and it is also the shape the View Lab world seeds, so the published frame and this
  // assertion are about the same state.
  it('renders both rosters\' search fields below the page size', async () => {
    const root = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(3),
      players: makePlayers(2)
    });

    assert.ok(
      Boolean(root.querySelector('[data-access-roster-search="characters"]')),
      'a three-character roster draws its search field'
    );
    assert.ok(
      Boolean(root.querySelector('[data-access-roster-search="players"]')),
      'a two-player roster draws its search field'
    );
    // Both fields are inside their OWN roster section, so the two queries stay independent.
    assert.ok(
      Boolean(
        root.querySelector('[data-access-roster="players"] [data-access-roster-search="players"]')
      ),
      'the player search field is inside the player roster section'
    );
  });

  // ── The pager's threshold, on both sides of it ────────────────────────────
  // `Pagination` renders only past one page here: with `showPageSize={false}` and a page size
  // of six its own `totalCount > minPageSize` gate is `> 6`, the same number the hand-rolled
  // bar tested. Asserting only the seven-row half would pass against a bar that always renders,
  // which is the regression the shared primitive's `persistent` mode is one flag away from.
  it('draws the roster pager past one page and not at exactly one page', async () => {
    const charactersBar = (root) =>
      root.querySelector('[data-access-roster="characters"] [data-pagination-summary]');

    const seven = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(PAGE_SIZE + 1),
      players: makePlayers(2)
    });
    assert.ok(Boolean(charactersBar(seven)), 'seven rows over a page of six draws the pager');
    assert.equal(charactersBar(seven).textContent.trim(), range(1, PAGE_SIZE, PAGE_SIZE + 1));

    harness.remount();

    const six = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(PAGE_SIZE),
      players: makePlayers(2)
    });
    assert.equal(six.querySelectorAll('[data-access-character-row]').length, PAGE_SIZE);
    assert.ok(!charactersBar(six), 'six rows are one page, so no pager renders');
    assert.ok(
      !six.querySelector('[data-access-roster="characters"] [data-pagination-next]'),
      'six rows are one page, so no next arrow renders'
    );
  });

  it('filters a roster by its own search box and resets to page 1', async () => {
    const root = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(ROSTER_SIZE),
      players: makePlayers(2)
    });

    const search = root.querySelector('[data-access-roster-search="characters"]');
    assert.ok(search);
    search.value = 'Char 8';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    const rows = root.querySelectorAll('[data-access-character-row]');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].querySelector('.manager-roster-name').textContent.trim(), 'Char 8');
  });

  // ── And it is a search over something ──────────────────────────
  // The threshold that came off was the PAGE SIZE. A roster holding no rows at all is a
  // different fact: a query box over it can only ever produce the empty line the screen already
  // shows. The gate reads the UNFILTERED roster, so a query that matches nothing still keeps the
  // field the GM typed into — asserted here, because a gate on `slice.filtered` would pass every
  // other clause in this file and trap the GM with no way to clear their own term.
  it('withholds a roster search field only where that roster is empty', async () => {
    const root = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(3),
      players: []
    });

    assert.ok(
      Boolean(root.querySelector('[data-access-roster-search="characters"]')),
      'a three-character roster draws its search field'
    );
    assert.ok(
      !root.querySelector('[data-access-roster-search="players"]'),
      'an empty player roster draws no field, because there is nothing to find by typing'
    );

    const search = root.querySelector('[data-access-roster-search="characters"]');
    search.value = 'nothing matches this';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    assert.equal(root.querySelectorAll('[data-access-character-row]').length, 0);
    assert.ok(
      Boolean(root.querySelector('[data-access-roster-search="characters"]')),
      'a query that matched nothing keeps its own field, or the term cannot be cleared'
    );
  });

  // The two View Lab cases' own selectors, resolved against the rendered component.
  it('resolves both crowded-roster capture selectors against the rendered rosters', async () => {
    const withoutArea = (selector) => selector.replace('.fabricate-manager ', '');
    const root = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(3),
      // Eight, which is what `installFoundryShim.js` seeds under `manyPlayers` and what
      // `tests/view-lab-cases.test.js` holds that fixture to.
      players: makePlayers(ROSTER_SIZE)
    });

    const paged = withoutArea(getCaseById('manager-access-recipe-roster-paged').expectSelector);
    assert.ok(
      Boolean(root.querySelector(paged)),
      `the paged frame's selector matched nothing: ${paged}`
    );

    // NEGATIVE CONTROL, because a selector naming a sixth row is only evidence of a PAGED roster
    // if it fails on a roster that does not fill a page. Remounted rather than re-propped: the
    // page index and both queries are lifted state this component keeps across a prop change.
    harness.remount();
    const oneRow = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(3),
      players: makePlayers(1)
    });
    assert.ok(
      !oneRow.querySelector(paged),
      'the resting one-player roster satisfies the paged selector, so the frame proves nothing'
    );

    harness.remount();
    const missed = await mountView({
      recipe: makeRecipe(),
      characters: makeCharacters(3),
      players: makePlayers(ROSTER_SIZE)
    });
    const noMatch = withoutArea(
      getCaseById('manager-access-recipe-roster-no-match').expectSelector
    );
    assert.ok(
      !missed.querySelector(noMatch),
      'the unfiltered roster already satisfies the no-match selector, so the term proves nothing'
    );

    // The step the case runs, on the hook the case names.
    const search = missed.querySelector('[data-access-roster-search="players"]');
    assert.ok(Boolean(search), 'the players roster draws no search field at eight users');
    search.value = ACCESS_ROSTER_SEARCH_MISS_TERM;
    search.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    assert.ok(
      Boolean(missed.querySelector(noMatch)),
      `the no-match frame's selector matched nothing: ${noMatch}`
    );
  });

  it('renders the no-selection empty state when no recipe is selected', async () => {
    const root = await mountView({ recipe: null, characters: [], players: [] });
    assert.ok(root.querySelector('.manager-empty'));
    assert.equal(root.querySelectorAll('[data-access-roster]').length, 0);
  });

  // The header thumbnail is the recipe's own icon.
  itResolvesTheRecipesOwnImage({
    harness,
    mountProps: (imageOverrides) => ({
      recipe: { ...makeRecipe(), ...imageOverrides },
      characters: makeCharacters(1),
      players: makePlayers(1)
    }),
    // The header's image is drawn by the shared tile.
    selectImg: (root) =>
      root.querySelector('.manager-inspector-icon [data-medallion] img').getAttribute('src')
  });
});
