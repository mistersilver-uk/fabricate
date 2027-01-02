/** The bar above the windows. For trying the prototype only: none of it is part of the app. */
import { tick } from 'svelte';
import { withRollPromptOrigin } from '../../../src/ui/svelte/util/rollPromptOrigin.js';
import { actorOf, answerForOthers, expire, gc, goto, othersCanAnswer, refresh } from '../../../src/ui/svelte/gc/group.svelte.js';
import { PARTY_IDS, PARTY_NAME, SYS } from './protoContent.js';

const by = (id) => document.getElementById(id);
const EXAMPLES = [
  { id: 'over', label: 'Add the dice, roll high', system: SYS.RUNE, kind: 'crafting', subject: 'rw-r-blade', about: 'Runework: one d20 plus modifiers against a DC. Helpers roll first and add to the result.' },
  { id: 'under', label: 'Add the dice, roll low', system: SYS.TONIC, kind: 'crafting', subject: 'tn-r-heal', about: 'Tonics: roll at or under your own Herbalism. Two named stages, averaged.' },
  { id: 'count', label: 'Count successes', system: SYS.FORGE, kind: 'crafting', subject: 'fg-r-sword', about: 'Forgecraft: a handful of d10s, each 7 or more is a success. At least one helper is required.' },
  { id: 'hunt', label: 'Harvest a monster', system: SYS.HUNT, kind: 'salvage', subject: 'mh-wyvern', about: 'Monster Harvesting: Assessment and Carving, added together and spent down the list of parts.' },
];

export async function startViewer(api) {
  const { world, gm, player, frames } = api;
  let side = 'player', example = EXAMPLES[0], zoomed = false;
  api.run = (event, action) => withRollPromptOrigin(event, action);

  // ---- size: the windows keep their real size on a desktop, and scale down on anything narrower than Foundry allows
  const rectOf = Element.prototype.getBoundingClientRect;
  let scale = 1;
  // The app measures in page pixels, so a scaled window has to report its unscaled size.
  Element.prototype.getBoundingClientRect = function rect() { const r = rectOf.call(this); return scale === 1 ? r : new DOMRect(r.x / scale, r.y / scale, r.width / scale, r.height / scale); };
  const fit = () => {
    const stage = by('stage'), pad = stage.clientWidth < 700 ? 16 : 32, room = stage.clientWidth - pad, tall = stage.clientHeight - pad;
    const w = side === 'gm' ? 1280 : Math.max(1100, Math.min(1280, room)), whole = Math.min(1, room / w), small = whole < 0.75;
    by('zoom').hidden = !small;
    scale = small && zoomed ? 0.85 : whole;
    const h = Math.max(small ? 760 : 620, Math.min(side === 'gm' ? 940 : 860, tall / scale));
    for (const f of [frames.gm, frames.player]) Object.assign(f.frame.style, { width: `${w}px`, height: `${h}px`, transform: scale === 1 ? 'none' : `scale(${scale})` });
    Object.assign(by('fit').style, { width: `${w * scale}px`, height: `${h * scale}px` });
  };

  // ---- what is on screen
  const caption = () => {
    const mine = gc.open.filter((c) => c.status === 'open'), who = player.services.actorBar?.selectedActorId, name = actorOf(who)?.name.split(' ')[0];
    by('cap').textContent = side === 'gm' ? `${example.about} Change the Group tab, press Save checks, then try it in the player app.` : othersCanAnswer() ? 'Someone has been asked. Switch character to roll for them yourself, or let the others roll.' : mine.length ? `${name} is on screen. The rest of this check is in the Journal.` : example.about;
  };
  const bar = () => {
    for (const b of document.querySelectorAll('[data-side]')) b.setAttribute('aria-pressed', String(b.dataset.side === side));
    for (const e of document.querySelectorAll('[data-player]')) e.hidden = side !== 'player';
    by('others').hidden = side !== 'player' || !othersCanAnswer();
    by('pass').hidden = side !== 'player' || !gc.open.some((c) => c.status === 'open' && c.ends);
    by('who').value = player.services.actorBar?.selectedActorId ?? '';
    caption();
  };
  const show = async (next) => {
    side = next;
    world.shim.setViewer(side);
    frames.gm.frame.style.display = side === 'gm' ? '' : 'none';
    frames.player.frame.style.display = side === 'player' ? '' : 'none';
    fit(); bar();
    if (side === 'player') await refresh();
  };
  const until = async (find) => { for (let i = 0; i < 60; i += 1) { const e = find(); if (e) return e; await new Promise((r) => setTimeout(r, 50)); } return null; };
  const inGm = (q) => frames.gm.frame.querySelector(q);

  const openPlayer = async () => {
    const s = player.services;
    await refresh();
    if (example.kind === 'crafting') { s.crafting.setSearch(''); s.crafting.select(example.subject); goto('crafting'); return; }
    const card = s.inventory.visibleItems.find((i) => i.componentId === example.subject);
    if (card) s.inventory.select(card.key);
    goto('inventory');
    (await until(() => [...frames.player.frame.querySelectorAll('[role="tab"]')].find((t) => t.textContent.trim() === 'Salvage')))?.click();
  };
  const openGm = async () => {
    world.shim.setViewer('gm');
    await gm.store.selectSystem(example.system);
    (await until(() => inGm('#manager-nav-checks')))?.click();
    (await until(() => inGm(`#manager-checks-nav-${example.kind}`)))?.click();
    await tick();
    (await until(() => inGm('#checks-section-group')))?.click();
  };
  const jump = async (id) => {
    example = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0];
    by('example').value = example.id;
    gc.modal = null; gc.sel = null;
    await openGm();
    world.shim.setViewer('player');
    await openPlayer();
    await show(side);
  };

  // ---- controls
  by('example').replaceChildren(...EXAMPLES.map((e) => new Option(e.label, e.id)));
  by('who').replaceChildren(...world.actorList.map((a) => new Option(PARTY_IDS.includes(a.id) ? a.name : `${a.name} (not in the party)`, a.id)));
  by('example').addEventListener('change', (e) => jump(e.target.value));
  by('who').addEventListener('change', async (e) => { gc.modal = null; gc.sel = null; player.services.actorBar.selectActor(e.target.value); await refresh(); bar(); });
  for (const b of document.querySelectorAll('[data-side]')) b.addEventListener('click', () => show(b.dataset.side));
  const busy = (button, work) => button.addEventListener('click', async () => { button.disabled = true; try { await work(); } finally { button.disabled = false; bar(); } });
  busy(by('others'), answerForOthers);
  busy(by('pass'), async () => { const t = globalThis.game.time; t.worldTime += 8 * 3600; globalThis.Hooks.callAll('updateWorldTime', t.worldTime, 8 * 3600); await expire(); await refresh(); });
  by('again').addEventListener('click', () => location.reload());
  by('zoom').addEventListener('click', () => { zoomed = !zoomed; by('zoom').textContent = zoomed ? 'Show all' : 'Zoom in'; fit(); });
  new ResizeObserver(fit).observe(by('stage'));
  // Zoomed in on a phone, bring a dialog to the middle when it opens.
  new MutationObserver((list) => { if (!zoomed) return; for (const m of list) for (const n of m.addedNodes) { const d = n.nodeType === 1 && (n.matches('[role="dialog"]') ? n : n.querySelector('[role="dialog"]')); if (d) d.scrollIntoView({ inline: 'center', block: 'nearest' }); } }).observe(by('fit'), { childList: true, subtree: true });
  // The bar follows whatever the app does.
  $effect.root(() => { $effect(() => { void gc.tick; void gc.open.length; void gc.open.map((c) => [c.status, c.rolls.length, c.no.length]); void player.services.actorBar?.selectedActorId; bar(); }); });
  api.jump = jump; api.gc = gc; api.show = show; api.PARTY = PARTY_NAME;
  await jump('over');
}
