import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { flushSync, mount, tick, unmount } from '../../node_modules/svelte/src/index-client.js';
import { FOUNDRY_BRIDGE_RAW_MODULES, LOCALIZE_OR_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  SEARCHABLE_POPOVER_RAW_MODULES,
  PAGINATION_COMPILED_MODULES,
  SELECT_COMPILED_MODULES,
  createSvelteCompiler,
  installComponentTestGlobals,
} from '../helpers/svelte-component-harness.js';
import { setupDOM, teardownDOM } from '../helpers/svelte-dom.js';
import { assertWholeHeaderDisclosure } from '../helpers/wholeHeaderDisclosure.js';

const repoRoot = resolve(import.meta.dirname, '../..');

let tempRoot;
let GatheringRealmsTab;
let mounted;
let restoreI18n;

const realmCopy = (key, data = {}) => rendered(`FABRICATE.Admin.Manager.Travel.Realms.${key}`, data);
let target;

const { writeCompiledSvelte, writeRawModule } = createSvelteCompiler(repoRoot, () => tempRoot);

function makeRealm(overrides = {}) {
  return { id: 'r1', name: 'Northreach', enabled: true, environmentCount: 0, partyCount: 0, ...overrides };
}

function makeRealms(count) {
  return Array.from({ length: count }, (_, i) => makeRealm({ id: `r${i + 1}`, name: `Realm ${i + 1}` }));
}

async function mountTab(props) {
  target = document.createElement('div');
  document.body.appendChild(target);
  mounted = mount(GatheringRealmsTab, {
    target,
    props: { realms: [], selectedRealmId: '', onSelectRealm: () => {}, ...props }
  });
  flushSync();
  await tick();
  flushSync();
}

function remount() {
  if (mounted) { unmount(mounted); mounted = null; }
  target?.remove();
}

function rows() {
  return target.querySelectorAll('.manager-travel-realms-row');
}

// The browse body every Manager browse pane uses: the filter bar box inset by its panel, then the inset scroller.
function assertBrowseBody(contentSelector, site) {
  const panel = target.querySelector('[data-travel-panel="realms"]');
  const scroller = panel.querySelector(':scope > .manager-table-scroll');
  assert.ok(Boolean(scroller), `${site}: the panel's body is the shared .manager-table-scroll`);
  assert.ok(Boolean(scroller.querySelector(contentSelector)), `${site}: ${contentSelector} sits inside the scroller`);
  const toolbar = panel.querySelector('.fabricate-filter-bar');
  assert.ok(Boolean(toolbar), `${site}: the filter bar renders`);
  assert.ok(toolbar.parentElement === panel, `${site}: the filter bar is a direct child of the panel`);
  assert.ok(!scroller.contains(toolbar), `${site}: the filter bar is not inside the scroller`);
}

describe('GatheringRealmsTab mounted behavior', () => {
  before(async () => {
    setupDOM();
    installComponentTestGlobals();
    restoreI18n = installKeyedI18n({ fillSlots: true });

    tempRoot = mkdtempSync(join(tmpdir(), 'fabricate-realms-tab-'));
    symlinkSync(resolve(repoRoot, 'node_modules'), join(tempRoot, 'node_modules'), 'junction');

    for (const modulePath of FOUNDRY_BRIDGE_RAW_MODULES) writeRawModule(modulePath);
    for (const modulePath of LOCALIZE_OR_RAW_MODULES) writeRawModule(modulePath);
    // The lifted browse view-state, imported by both components below.
    writeRawModule('src/ui/model/managerBrowserViewState.js');
    writeRawModule('src/ui/svelte/util/disclosurePhrase.js');
    // The raw closure the shared `<Select>` reaches through `SearchablePopover`.
    for (const modulePath of SEARCHABLE_POPOVER_RAW_MODULES) writeRawModule(modulePath);
    for (const paginationModule of PAGINATION_COMPILED_MODULES) {
      writeCompiledSvelte(paginationModule);
    }
    // The shared `<Select>`'s whole compiled closure.
    for (const selectModule of SELECT_COMPILED_MODULES) {
      writeCompiledSvelte(selectModule);
    }
    writeCompiledSvelte('src/ui/svelte/components/IconButton.svelte');
    writeCompiledSvelte('src/ui/svelte/components/SearchField.svelte');
    writeCompiledSvelte('src/ui/svelte/components/FilterBar.svelte');
    writeCompiledSvelte('src/ui/svelte/apps/manager/RealmEnvironmentsEditor.svelte');
    writeCompiledSvelte('src/ui/svelte/apps/manager/GatheringRealmsTab.svelte');
    const mod = await import(pathToFileURL(join(tempRoot, 'src/ui/svelte/apps/manager/GatheringRealmsTab.svelte.js')).href);
    GatheringRealmsTab = mod.default;
  });

  after(() => {
    restoreI18n?.();
    if (mounted) unmount(mounted);
    target?.remove();
    teardownDOM();
    if (tempRoot) rmSync(tempRoot, { recursive: true, force: true });
  });

  it('renders an empty state when there are no realms', async () => {
    await mountTab({ realms: [] });
    assert.equal(rows().length, 0);
    assert.ok(target.querySelector('[data-travel-realms-empty]'));
    remount();
  });

  it('renders a row per realm with the realm icon, name, and env/party count chips', async () => {
    const realms = [
      makeRealm({ id: 'r1', name: 'Northreach', environmentCount: 3, partyCount: 1 }),
      makeRealm({ id: 'r2', name: 'Ashen March', environmentCount: 1, partyCount: 0 })
    ];
    await mountTab({ realms });
    assert.equal(rows().length, 2);
    const first = rows()[0];
    assert.ok(first.querySelector('.manager-travel-realms-icon .fa-map-location-dot'));
    assert.equal(first.querySelector('.manager-travel-realms-name').textContent.trim(), realms[0].name);
    const chipText = Array.from(first.querySelectorAll('.manager-travel-realms-count-chip')).map(c => c.textContent);
    assert.ok(chipText.includes(realmCopy('EnvironmentCount', { count: realms[0].environmentCount })));
    assert.ok(chipText.includes(realmCopy('PartyCountOne')), 'a single party takes the singular key');
    const secondChips = Array.from(rows()[1].querySelectorAll('.manager-travel-realms-count-chip')).map(c => c.textContent);
    assert.ok(secondChips.includes(realmCopy('EnvironmentCountOne')), 'a single environment takes the singular key');
    assert.ok(secondChips.includes(realmCopy('PartyCount', { count: realms[1].partyCount })));
    remount();
  });

  it('filters the list by search term', async () => {
    const realms = [makeRealm({ id: 'r1', name: 'Northreach' }), makeRealm({ id: 'r2', name: 'Ashen March' })];
    await mountTab({ realms });
    const search = target.querySelector('input[type="search"]');
    search.value = 'ashen';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    await tick();
    flushSync();
    assert.equal(rows().length, 1);
    assert.equal(rows()[0].querySelector('.manager-travel-realms-name').textContent.trim(), realms[1].name);
    remount();
  });

  it('paginates over a page size of 6', async () => {
    await mountTab({ realms: makeRealms(7) });
    assert.equal(rows().length, 6);
    remount();
  });

  it('lays the populated, empty and no-match states on the shared browse body', async () => {
    await mountTab({ realms: [makeRealm({ id: 'r1', name: 'Northreach' })] });
    assertBrowseBody('.manager-travel-realms-list', 'populated');
    remount();

    await mountTab({ realms: [] });
    assertBrowseBody('[data-travel-realms-empty]', 'empty');
    remount();

    await mountTab({ realms: [makeRealm({ id: 'r1', name: 'Northreach' })] });
    const search = target.querySelector('input[type="search"]');
    search.value = 'zzz';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    await tick();
    flushSync();
    assertBrowseBody('[data-travel-realms-empty]', 'no match');
    remount();
  });

  it('keeps the pager outside the scroller, after it', async () => {
    await mountTab({ realms: makeRealms(7) });
    const pager = target.querySelector('.fabricate-pagination');
    assert.ok(Boolean(pager), 'seven realms render a pager');
    const panel = target.querySelector('[data-travel-panel="realms"]');
    const scroller = panel.querySelector(':scope > .manager-table-scroll');
    assert.ok(pager.parentElement === panel, 'the pager is a direct child of the panel');
    assert.ok(Boolean(scroller) && scroller.nextElementSibling === pager, 'the pager follows the scroller');
    remount();
  });

  it('offers no page-size control, because the realms list has one page size', async () => {
    await mountTab({ realms: makeRealms(7) });
    const pager = target.querySelector('.fabricate-pagination');
    assert.ok(!pager.querySelector('[data-pagination-size]'), 'no radiogroup');
    assert.ok(!pager.querySelector('.manager-pagination-size'), 'and no caption beside it');
    remount();
  });

  it('pages to the selected realm when it is on a later page', async () => {
    // 8 realms (2 pages of 6); r8 is on page 2. Selecting it should reveal it.
    await mountTab({ realms: makeRealms(8), selectedRealmId: 'r8' });
    const names = Array.from(target.querySelectorAll('.manager-travel-realms-name')).map(n => n.textContent.trim());
    assert.ok(names.includes('Realm 8'), 'the selected realm on page 2 is visible');
    assert.ok(target.querySelector('.manager-travel-realms-row.is-selected'));
    remount();
  });

  it('selects a realm on header activation and reflects the selection as the expanded row', async () => {
    const selections = [];
    // Collapsed: clicking the header requests selection of the row's realm.
    await mountTab({
      realms: [makeRealm({ id: 'r1', name: 'Northreach' })],
      selectedRealmId: '',
      onSelectRealm: (id) => selections.push(id)
    });
    let header = target.querySelector('.manager-travel-realms-header');
    assert.equal(header.getAttribute('aria-expanded'), 'false');
    assert.ok(!target.querySelector('[data-manager-realm-editor]'));
    header.click();
    flushSync();
    assert.deepEqual(selections, ['r1']);
    remount();

    // Selected: the matching row renders expanded (with the membership editor) and marked selected.
    await mountTab({ realms: [makeRealm({ id: 'r1', name: 'Northreach' })], selectedRealmId: 'r1' });
    header = target.querySelector('.manager-travel-realms-header');
    assert.equal(header.getAttribute('aria-expanded'), 'true');
    assert.ok(target.querySelector('.manager-travel-realms-row.is-selected'));
    assert.ok(target.querySelector('[data-manager-realm-editor]'));
    assert.ok(target.querySelector('[data-manager-realm-env-editor]'));
    remount();

    // Clicking the already-selected row toggles selection off.
    const toggles = [];
    await mountTab({
      realms: [makeRealm({ id: 'r1', name: 'Northreach' })],
      selectedRealmId: 'r1',
      onSelectRealm: (id) => toggles.push(id)
    });
    target.querySelector('.manager-travel-realms-header').click();
    flushSync();
    assert.deepEqual(toggles, ['']);
    remount();
  });

  it('opens the realm row from its own header button, which names itself and resolves its region', async () => {
    const selections = [];
    await mountTab({
      realms: [makeRealm({ id: 'r1', name: 'Northreach', environmentCount: 3, partyCount: 1 })],
      selectedRealmId: '',
      onSelectRealm: (id) => selections.push(id)
    });
    assertWholeHeaderDisclosure({
      root: target,
      header: target.querySelector('.manager-travel-realms-header'),
      recordName: 'Northreach',
      expanded: false,
      chevronSelector: '.manager-travel-realms-chevron i',
      site: 'the travel realm row, collapsed'
    });
    target.querySelector('.manager-travel-realms-header').click();
    flushSync();
    assert.deepEqual(selections, ['r1'], 'activating the header requests the selection');
    remount();

    await mountTab({
      realms: [makeRealm({ id: 'r1', name: 'Northreach', environmentCount: 3, partyCount: 1 })],
      selectedRealmId: 'r1'
    });
    const body = assertWholeHeaderDisclosure({
      root: target,
      header: target.querySelector('.manager-travel-realms-header'),
      recordName: 'Northreach',
      expanded: true,
      chevronSelector: '.manager-travel-realms-chevron i',
      site: 'the travel realm row, open'
    });
    assert.ok(body.matches('[data-manager-realm-editor]'), 'the controlled region is the editor body');
    assert.ok(body.querySelector('[data-manager-realm-env-editor]'), 'and the editor renders inside it');
    remount();
  });
});
