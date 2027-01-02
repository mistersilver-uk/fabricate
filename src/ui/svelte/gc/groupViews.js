/** What the player app shows for group checks, as blocks for GcBlocks. Every word a player reads is here. */
import { activeFor, actorOf, canHelp, canTake, closeCheck, combined, confirmModal, decline, finalRoll, first, flatHelp, gc, giveHelp, goto, helpersIn, helpTotal, listOf, materialsOf, openFor, openStages, partyOf, peopleFor, placeOf, refresh, show, spentAlready, subjectOf, systemOf, takeStage, unitOf, waitingOn, world } from './group.svelte.js';
import { worldTimeAt } from '../../presenters/worldTimeLabel.js';
import { localize } from '../util/foundryBridge.js';
import { modifiersOf, planFor, shortNeed } from './groupMaths.js';

const chip = (label, tone = 'neutral', icon = '') => ({ label, tone, icon });
const good = (l) => chip(l, 'positive', 'fas fa-check'), wait = (l) => chip(l, 'info', 'fas fa-hourglass-half'), bad = (l) => chip(l, 'danger', 'fas fa-xmark');
const me = () => world()?.player.services.actorBar?.selectedActorId ?? '';
const when = (t) => worldTimeAt(world().player.services, localize)(t);
const plural = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
const noun = (c) => (c.kind === 'crafting' ? 'craft' : 'salvage');
const planOf = (c, actorId, stage = null) => planFor(systemOf(c.systemId), c.kind, subjectOf(c.kind, c.systemId, c.subjectId), actorOf(actorId), stage && c.cfg.stageMods === 'own' ? stage.mods : null);
const modNames = (c, stage) => modifiersOf(systemOf(c.systemId), c.kind).on.filter((m) => c.cfg.stageMods !== 'own' || !stage.mods || stage.mods.includes(m.id)).map((m) => m.label).join(', ') || 'No modifiers';
const person = (id, meta, x = {}) => ({ avatar: actorOf(id).name, name: id === me() ? `${actorOf(id).name} (you)` : actorOf(id).name, meta, ...x });
const needOf = (r) => (r.family === 'list' ? '' : r.family === 'under' ? ` against ${show(r.target)} or less` : r.family === 'count' ? ` of ${r.target}` : ` against DC ${r.target}`);
const rolled = (r) => (r.family === 'count' ? `Got ${plural(r.total, 'success', 'successes')}, needed ${r.target}` : r.family === 'list' ? `${r.formula}` : `Rolled ${r.total}${needOf(r)}`);

// ---------------------------------------------------------------- the recipe and salvage pages
function facts(cfg) {
  const u = unitOf({ cfg });
  if (cfg.how === 'stages') return [{ icon: 'fas fa-list-ol', value: cfg.stages.map((s) => s.name).join(', ') }, { icon: 'fas fa-users', value: '1 person each' }];
  const range = cfg.min === cfg.max ? plural(cfg.max, 'helper') : cfg.min ? `${cfg.min} to ${plural(cfg.max, 'helper')}` : `Up to ${plural(cfg.max, 'helper')}`;
  const each = cfg.help === 'mod' ? 'Each adds their modifier' : cfg.adds === 'margin' ? 'Each adds what they beat it by' : `${u.say(cfg.amount)} each`;
  return [{ icon: 'fas fa-users', value: range }, { icon: 'fas fa-plus', value: `${each}${cfg.capOn === 'cap' ? `, ${u.say(cfg.cap)} at most` : ''}` }];
}
function strip(cfg, kind) {
  const required = cfg.level === 'required';
  const note = cfg.how === 'stages'
    ? `${cfg.stages.length} rolls, ${cfg.combine === 'sum' ? 'added together' : 'averaged'}${cfg.family === 'list' ? ' and spent down the list' : cfg.family === 'under' ? ' and compared with the average target' : cfg.family === 'count' ? ' and compared with the successes needed' : ' and compared with the DC'}.`
    : required ? `This ${kind === 'crafting' ? 'recipe' : 'item'} needs at least ${plural(Math.max(1, cfg.min), 'helper')} before you can roll.` : cfg.help === 'mod' ? 'You make the roll. Others can add to it.' : 'You make the roll. Others can roll first to add to it.';
  return { t: 'strip', label: cfg.how === 'stages' ? 'Group check' : 'Help from others', badge: { label: required ? 'Required' : 'Optional', tone: required ? 'info' : 'neutral' }, note, facts: facts(cfg) };
}
function pageView(kind, systemId, subjectId) {
  const cfg = activeFor(kind, systemId, subjectId);
  if (!cfg) return null;
  const owner = me(), open = openFor(owner, kind, systemId, subjectId);
  if (open) return { waiting: true, primary: 'Open in Journal', primaryIcon: 'fas fa-book-open', hideStatus: true, chips: [wait('Waiting for others')], blocks: [{ t: 'notice', tone: 'info', icon: 'fas fa-hourglass-half', title: `This ${noun(open)} is waiting in your Journal`, detail: spentAlready(open) ? 'A stage has been rolled, so what it uses can’t be returned.' : open.cfg.aside ? `What it uses is set aside until ${open.cfg.how === 'stages' ? 'a stage is rolled' : 'you roll'} or you cancel.` : '' }, strip(cfg, kind)] };
  const people = peopleFor(cfg, owner), fewest = cfg.how === 'stages' ? (cfg.solo === 'no' ? cfg.stages.length - 1 : 1) : Math.max(1, cfg.min);
  const stuck = cfg.level === 'required' && people.length < fewest;
  const label = cfg.level === 'required' ? 'Group required' : 'Group optional';
  const why = cfg.who === 'party' && !partyOf(owner) ? `${first(owner)} is not in a party` : 'there is nobody to ask';
  return {
    stuck, hideStatus: stuck,
    chips: [chip(label, 'info', 'fas fa-users'), ...(stuck ? [chip('Needs others', 'warning', 'fas fa-users-slash')] : [])],
    ...(cfg.level === 'required' && { primary: cfg.how === 'stages' ? 'Share the stages' : 'Ask for help', primaryIcon: 'fas fa-users', primaryDisabled: stuck }),
    blocks: [...(stuck ? [{ t: 'notice', tone: 'warning', icon: 'fas fa-users-slash', title: `You need others for this, and ${why}`, detail: cfg.who === 'party' && !partyOf(owner) ? `Ask your GM to add ${first(owner)} to a party.` : '' }] : []), strip(cfg, kind)],
  };
}
export function recipeView(recipe) {
  void gc.tick;
  const r = recipe?.id ? subjectOf('crafting', null, recipe.id) : null;
  return r ? pageView('crafting', r.craftingSystemId, r.id) : null;
}
export const salvageView = (systemId, componentId) => (void gc.tick, systemId && componentId ? pageView('salvage', systemId, componentId) : null);
export function rowLabel(recipeId) {
  void gc.tick;
  const r = world() && recipeId ? subjectOf('crafting', null, recipeId) : null, cfg = r && activeFor('crafting', r.craftingSystemId, r.id);
  return cfg ? (openFor(me(), 'crafting', r.craftingSystemId, r.id) ? 'Waiting for others' : cfg.level === 'required' ? 'Group required' : 'Group optional') : null;
}

// ---------------------------------------------------------------- the choice
export function modalView() {
  const m = gc.modal;
  if (!m) return null;
  if (m.cancel) {
    const c = gc.open.find((x) => x.id === m.cancel), craft = c.kind === 'crafting', close = () => { gc.modal = null; };
    return { title: craft ? 'Cancel this craft?' : 'Cancel this salvage?', subtitle: `${actorOf(c.ownerId).name} · ${c.name}`, blocks: [
      { t: 'notice', tone: 'warning', icon: 'fas fa-triangle-exclamation', title: craft ? 'You will lose the materials' : `You will lose the ${c.name}`, detail: 'A stage has been rolled, so they can’t be returned. You will get nothing for them.'.replace('they', craft ? 'they' : 'it').replace('them', craft ? 'them' : 'it') },
      { t: 'rows', items: materialsOf(c).map((x) => ({ name: x.name, art: x.art, value: `×${x.quantity}` })) }],
    footer: [{ label: 'Keep going', onClick: close }, { label: craft ? 'Cancel the craft' : 'Cancel the salvage', role: 'danger', icon: 'fas fa-xmark', onClick: () => { close(); return closeCheck(c); } }] };
  }
  const cfg = activeFor(m.kind, m.systemId, m.subjectId), s = subjectOf(m.kind, m.systemId, m.subjectId);
  if (!cfg || !s) return null;
  const stages = cfg.how === 'stages', people = peopleFor(cfg, m.ownerId), u = unitOf({ cfg }), plan = planFor(systemOf(m.systemId), m.kind, s, actorOf(m.ownerId));
  const set = (x) => { gc.modal = { ...gc.modal, ...x }; };
  const noAlone = cfg.level === 'required' ? (stages ? 'These stages need more than one person.' : `This needs at least ${plural(Math.max(1, cfg.min), 'helper')}.`) : stages && cfg.solo === 'no' ? 'Each stage needs a different person.' : '';
  const nobody = people.length === 0 ? (cfg.who === 'party' && !partyOf(m.ownerId) ? `${first(m.ownerId)} is not in a party.` : 'There is nobody to ask.') : '';
  const blocks = [{ t: 'options', legend: stages ? 'How to share the work' : 'How to make this check', value: m.choice, columns: 2, onChange: (choice) => set({ choice }), options: stages ? [
    { value: 'alone', label: 'Do every stage yourself', description: cfg.solo === 'dis' ? 'Finish straight away. Each roll is at disadvantage.' : 'Finish straight away, with one roll for each stage.', icon: 'fas fa-user' },
    { value: 'ask', label: 'Share the stages', description: 'Different people take each one.', icon: 'fas fa-users' }] : [
    { value: 'alone', label: 'Roll now, alone', description: 'Make the check yourself and finish straight away.', icon: 'fas fa-user' },
    { value: 'ask', label: 'Ask for help first', description: cfg.help === 'mod' ? 'Others add their modifier. You roll last.' : 'Others roll to add to your check. You roll last.', icon: 'fas fa-users' }],
  disabledOptions: [...(noAlone ? [{ value: 'alone', reason: noAlone }] : []), ...(nobody ? [{ value: 'ask', reason: nobody }] : [])] }];
  const thing = m.kind === 'crafting' ? 'your materials' : `the ${s.name}`, it = m.kind === 'crafting' ? 'them' : 'it';
  const aside = stages ? ` ${cfg.aside ? `Until someone rolls, you can cancel and get ${thing} back.` : ''} Once a stage is rolled, cancelling uses ${cfg.aside ? it : thing} up.`.replace('  ', ' ') : cfg.aside ? ` ${thing[0].toUpperCase()}${thing.slice(1)} ${it === 'them' ? 'are' : 'is'} set aside until then, or until you cancel.` : '';
  let ok = m.choice === 'alone' ? !noAlone : !nobody;
  if (m.choice === 'ask' && !stages) {
    const full = m.asked.length >= cfg.max, short = m.asked.length < Math.max(1, cfg.min);
    if (short) ok = false;
    const need = plan?.family === 'under' ? 'makes their own roll' : plan?.family === 'count' ? `gets ${shortNeed(plan)}` : `meets ${shortNeed(plan)}`;
    blocks.push({ t: 'kicker', label: 'Who to ask', hint: placeOf(cfg, m.ownerId) },
      { t: 'rows', items: people.map((a) => ({ avatar: a.name, name: a.name, checkbox: m.asked.includes(a.id), disabled: full && !m.asked.includes(a.id), onCheck: (on) => set({ asked: on ? [...m.asked, a.id] : m.asked.filter((x) => x !== a.id) }) })) },
      { t: 'text', text: `${people.length > cfg.max ? `You can ask ${cfg.max}. ` : ''}${cfg.help === 'mod' ? 'Each one adds their own modifier to your roll' : `Each one who ${need} adds ${cfg.adds === 'margin' ? 'what they beat it by' : u.say(cfg.amount)} to your ${u.to}`}${cfg.capOn === 'cap' ? `, to ${u.say(cfg.cap)} at most` : ''}.${aside}` });
  }
  if (m.choice === 'ask' && stages) {
    const opts = (stage) => [{ value: 'any', label: cfg.who === 'party' ? 'Anyone in the party' : 'Anyone' }, { value: m.ownerId, label: 'You' }, ...people.map((a) => ({ value: a.id, label: a.name }))].map((o) => ({ ...o, stage }));
    const named = Object.values(m.who).filter((x) => x !== 'any'), twice = cfg.solo === 'no' && new Set(named).size !== named.length, mine = Object.values(m.who).every((x) => x === m.ownerId);
    if (twice || mine) ok = false;
    blocks.push({ t: 'kicker', label: 'Who does what', hint: placeOf(cfg, m.ownerId) },
      { t: 'rows', items: cfg.stages.map((st, i) => ({ num: String(i + 1), name: st.name, meta: modNames({ ...m, cfg }, st), select: m.who[st.id], selectOptions: opts(st.id), onSelect: (v) => set({ who: { ...m.who, [st.id]: v } }) })) },
      ...(mine ? [{ t: 'notice', tone: 'warning', icon: 'fas fa-user', title: 'Leave at least one stage for someone else' }] : twice ? [{ t: 'notice', tone: 'warning', icon: 'fas fa-user', title: 'Each stage needs a different person' }] : []),
      { t: 'text', text: `The stages can be rolled in any order, and the last one finishes it.${aside}` });
  }
  return { title: m.kind === 'crafting' ? 'Crafting check' : 'Salvage check', subtitle: `${actorOf(m.ownerId).name} · ${s.name}`, blocks, footer: [{ label: 'Cancel', onClick: () => { gc.modal = null; } }, { label: m.choice === 'alone' ? (stages ? 'Start' : 'Roll') : stages ? 'Share the stages' : 'Ask for help', role: 'primary', icon: m.choice === 'alone' ? 'fas fa-dice-d20' : 'fas fa-users', disabled: !ok, onClick: () => confirmModal() }] };
}

// ---------------------------------------------------------------- the Journal
const mine = (c, a) => c.ownerId === a || c.rolls.some((r) => r.actorId === a);
const wantedBy = (c, a) => !mine(c, a) && !c.no.includes(a) && (c.cfg.how === 'one' ? canHelp(c, a) : openStages(c).some((s) => canTake(c, a, s)));
const turn = (c, a) => (c.cfg.how === 'one' ? c.ownerId === a && helpersIn(c).length >= (c.cfg.level === 'required' ? Math.max(1, c.cfg.min) : c.cfg.min) : openStages(c).some((s) => canTake(c, a, s) && ((c.who[s.id] ?? 'any') === a || openStages(c).length === 1)));
const row = (c, meta, badge, sel) => ({ art: c.img, name: c.name, meta, badges: [badge], open: true, selected: sel?.id === c.id, onOpen: () => { gc.sel = c.id; } });
const verdict = (c) => (c.status === 'cancelled' ? chip('Cancelled') : c.status === 'expired' ? bad('Ran out of time') : c.result.success ? good(c.result.outcome && !['pass', 'fail'].includes(c.result.outcome) ? c.result.outcome : c.kind === 'crafting' ? 'Made' : 'Recovered') : bad('Failed'));

export function journalView(journal) {
  void gc.tick;
  const a = me();
  if (!world() || !a) return null;
  const open = gc.open.filter((c) => c.status === 'open'), own = open.filter((c) => mine(c, a)), want = open.filter((c) => wantedBy(c, a));
  const past = gc.open.filter((c) => c.status !== 'open' && mine(c, a) && !(c.status === 'done' && c.ownerId === a));
  const all = [...want, ...own, ...past];
  const sel = all.find((c) => c.id === gc.sel) ?? (gc.sel === 'run' ? null : [...own, ...want][0]) ?? null;
  const progress = (c) => (c.cfg.how === 'one' ? `${c.asked.length - waitingOn(c).length} of ${c.asked.length} answered` : `${c.rolls.length} of ${c.cfg.stages.length} stages`);
  return {
    sel, count: own.length + want.length,
    mine: own.map((c) => row(c, c.ownerId === a ? `${c.systemName} · ${progress(c)}` : `${actorOf(c.ownerId).name} · ${c.cfg.how === 'one' ? 'helping' : progress(c)}`, turn(c, a) && (c.cfg.how === 'stages' || waitingOn(c).length === 0) ? good('Your turn') : c.ownerId === a ? wait(c.cfg.how === 'one' ? 'Waiting for help' : 'Waiting') : wait('Waiting'), sel)),
    wanted: { title: 'Help wanted', empty: 'Nobody needs your help right now.', items: want.map((c) => row(c, `${actorOf(c.ownerId).name} · ${c.cfg.how === 'one' ? (c.cfg.help === 'mod' ? 'adds your modifier' : c.cfg.adds === 'margin' ? 'adds what you beat it by' : `adds ${unitOf(c).say(c.cfg.amount)}`) : `${listOf(openStages(c).filter((s) => canTake(c, a, s)).map((s) => s.name))} ${openStages(c).filter((s) => canTake(c, a, s)).length > 1 ? 'are' : 'is'} open`}`, chip(c.cfg.how === 'one' ? 'You can help' : 'You can join', 'positive', 'fas fa-hand'), sel)) },
    done: past.map((c) => row(c, c.ownerId === a ? c.systemName : `${actorOf(c.ownerId).name} · you ${c.cfg.how === 'one' ? 'helped' : 'took a stage'}`, verdict(c), sel)),
    detail: sel ? detail(sel, a) : null,
  };
}
function reachList(c, total) {
  const s = subjectOf('salvage', c.systemId, c.subjectId), comps = systemOf(c.systemId).components;
  let results = s.salvage.resultGroups[0]?.results ?? [];
  const order = world().player.services.getProgressiveResultOrder?.() ?? {};
  const saved = Object.entries(order).find(([k]) => k.includes(c.subjectId))?.[1];
  if (Array.isArray(saved)) results = [...results].sort((x, y) => saved.indexOf(x.id) - saved.indexOf(y.id));
  let at = 0;
  return { t: 'card', label: 'What it reaches', hint: `In ${first(c.ownerId)}’s order`, blocks: [{ t: 'rows', items: results.map((r) => { const x = comps.find((k) => k.id === r.componentId); at += Number(x?.difficulty ?? 1); return { name: x?.name, art: x?.img, meta: `Needs ${at} in all`, ...(total === null ? {} : { chip: total >= at ? good('Reached') : chip(`${show(at - total)} short`) }) }; }) }] };
}
const isList = (c) => c.cfg.family === 'list' && c.kind === 'salvage';
const needStrip = (c, actorId, label, stage) => { const p = planOf(c, actorId, stage); return { t: 'strip', label, facts: [{ icon: 'fas fa-bullseye', value: shortNeed(p) }, { icon: p.count ? 'fas fa-dice' : 'fas fa-dice-d20', value: p.formula }] }; };
const materials = (c) => [{ t: 'kicker', label: c.kind === 'crafting' ? 'Materials' : 'Item' }, { t: 'rows', items: materialsOf(c).map((m) => ({ name: m.name, art: m.art, value: `×${m.quantity}`, ...((c.cfg.aside || spentAlready(c)) && c.status === 'open' ? { chip: spentAlready(c) ? chip('Can’t be returned', 'warning') : chip('Set aside') } : {}) })) }];

function helperRows(c) {
  const u = unitOf(c);
  return c.asked.map((id) => { const r = c.rolls.find((x) => x.actorId === id && x.role === 'help'); return r ? person(id, r.flat ? 'Added a modifier' : rolled(r), { chip: r.adds ? good(u.say(r.adds)) : chip('No help') }) : c.no.includes(id) ? person(id, 'Asked', { chip: chip('Not this time') }) : person(id, 'Asked', { chip: wait('Waiting') }); });
}
const stageRows = (c, a, act) => c.cfg.stages.map((s, i) => {
  const r = c.rolls.find((x) => x.stageId === s.id), who = c.who[s.id] ?? 'any';
  if (r) return person(r.actorId, `${s.name} · ${r.formula}`, { value: show(r.total) });
  const can = canTake(c, a, s), p = can ? planOf(c, a, s) : null;
  return { num: String(i + 1), name: s.name, meta: who === 'any' ? modNames(c, s) : `${who === a ? 'You are' : `${actorOf(who).name} is`} doing this`, muted: !can && who !== 'any', ...(can ? { value: p.family === 'under' ? shortNeed(p) : p.formula, button: { label: 'Roll', role: act ? 'primary' : 'neutral', icon: 'fas fa-dice-d20', onClick: (e) => world().run(e, () => takeStage(c, a, s)) } } : { chip: who === 'any' ? wait(c.cfg.who === 'party' ? 'Open to the party' : 'Open to anyone') : wait('Waiting') }) };
});
function soFar(c) {
  const rs = c.rolls.filter((r) => r.role === 'stage');
  if (!rs.length || isList(c)) return [];
  const t = combined(c);
  return [{ t: 'text', text: c.cfg.combine === 'sum' ? `${show(t.total)} so far.` : `The average so far is ${show(t.total)}${c.cfg.family === 'under' ? `, against an average target of ${show(t.target)}` : ''}.` }];
}
function outcomeCard(c) {
  const u = unitOf(c), rows = [];
  for (const r of c.rolls) rows.push(person(r.actorId, r.role === 'help' ? (r.flat ? 'Added a modifier' : `Helped · ${rolled(r)}`) : r.role === 'final' ? `${r.formula}` : `${c.cfg.stages.find((s) => s.id === r.stageId)?.name} · ${r.formula}`, { value: r.role === 'help' ? (r.adds ? u.say(r.adds) : 'No help') : show(r.total) }));
  const res = c.result, fam = c.cfg.family;
  const against = fam === 'list' ? 'Spent down the list' : fam === 'under' ? `Against ${show(res.target)} or less` : fam === 'count' ? `${plural(res.target, 'success', 'successes')} needed` : `Against DC ${show(res.target)}`;
  const helped = helpTotal(c), sum = c.rolls.filter((r) => r.role === 'help').reduce((s, r) => s + r.adds, 0);
  rows.push({ icon: 'fas fa-equals', name: res.avg ? 'Average' : 'Total', meta: `${against}${sum > helped ? ` · help stops at ${u.say(c.cfg.cap)}` : ''}${c.cfg.help === 'mod' && helped && c.cfg.how === 'one' ? ' · help is in the roll' : ''}`, value: show(res.total) });
  return { t: 'card', label: 'Who took part', chip: chip(plural(new Set(c.rolls.map((r) => r.actorId)).size, 'person', 'people'), 'neutral', 'fas fa-users'), blocks: [{ t: 'rows', items: rows }] };
}
/** For the finished run in the starter's own Journal: the run is the real one, this says how it was reached. */
export const creditFor = (runId) => { void gc.tick; const c = gc.open.find((x) => x.id === gc.credits[runId]); return c?.result ? [outcomeCard(c)] : null; };

/** A group result is several rolls, so the run's own record shows its total without one person's formula. */
export const asGroupRun = (run) => (gc.credits[run?.id] ? JSON.parse(JSON.stringify(run, (k, v) => (k === 'formula' ? undefined : v))) : run);

function detail(c, a) {
  const owner = c.ownerId === a, { cfg } = c, u = unitOf(c), name = actorOf(c.ownerId).name;
  const base = { title: c.name, art: c.img, facts: [owner ? c.systemName : name, ...(c.ends ? [`Ends ${when(c.ends)}`] : []), ...(!owner ? [placeOf(cfg, c.ownerId)] : [])] };
  const cancel = { label: 'Cancel', icon: 'fas fa-xmark', onClick: () => { if (spentAlready(c)) gc.modal = { cancel: c.id }; else return closeCheck(c); } };
  if (c.status === 'cancelled' || c.status === 'expired') return { ...base, chips: [verdict(c)], actions: [], blocks: [{ t: 'notice', tone: c.status === 'expired' ? 'danger' : 'info', icon: c.status === 'expired' ? 'fas fa-hourglass-end' : 'fas fa-xmark', title: c.status === 'expired' ? 'Nobody finished this in time' : `${owner ? 'You' : name} cancelled this`, detail: !owner ? '' : c.lost ? `A stage had been rolled, so ${c.kind === 'crafting' ? 'the materials are' : `the ${c.name} is`} used up.` : cfg.aside ? 'What was set aside is back in your inventory.' : '' }, ...(c.rolls.length ? [{ t: 'card', label: cfg.how === 'one' ? 'Help given' : 'Stages', blocks: [{ t: 'rows', items: cfg.how === 'one' ? helperRows(c) : stageRows(c, '', false) }] }] : [])] };
  if (c.status === 'done') return { ...base, chips: [verdict(c)], actions: [], blocks: [{ t: 'notice', tone: c.result.success ? 'success' : 'danger', icon: c.result.success ? 'fas fa-circle-check' : 'fas fa-circle-xmark', title: c.result.success ? `${name} finished it` : 'It did not work', detail: `The results belong to ${first(c.ownerId)}.` }, outcomeCard(c), ...(isList(c) ? [reachList(c, c.result.total)] : [])] };
  const rolledHere = c.rolls.find((r) => r.actorId === a);
  if (cfg.how === 'stages') {
    const can = openStages(c).filter((s) => canTake(c, a, s)), total = combined(c).total;
    const head = owner || rolledHere ? [wait(`${c.rolls.length} of ${cfg.stages.length} stages`)] : [chip('You can join', 'positive', 'fas fa-hand')];
    return { ...base, chips: head, actions: owner ? [cancel] : can.length && !rolledHere ? [{ label: 'Not this time', onClick: () => decline(c, a) }] : [], blocks: [
      ...(can.length === 0 ? [{ t: 'notice', tone: 'info', icon: 'fas fa-hourglass-half', title: `Waiting for ${listOf(openStages(c).map((s) => s.name))}`, detail: owner ? 'It finishes by itself when the last stage is rolled.' : 'You will see the result here.' }] : []),
      { t: 'card', label: 'Stages', hint: cfg.combine === 'sum' ? 'Added together' : 'Averaged', blocks: [...(isList(c) ? [meter(c, total)] : []), { t: 'rows', items: stageRows(c, a, true) }, ...soFar(c)] },
      ...(isList(c) ? [reachList(c, c.rolls.length ? total : null)] : [c.cfg.family === 'under' ? { t: 'strip', label: c.kind === 'crafting' ? 'Crafting check' : 'Salvage check', facts: [{ icon: 'fas fa-bullseye', value: 'At or under the average target' }, { icon: 'fas fa-dice-d20', value: planOf(c, c.ownerId).formula }] } : needStrip(c, c.ownerId, c.kind === 'crafting' ? 'Crafting check' : 'Salvage check')]), ...(owner ? materials(c) : [])] };
  }
  const left = waitingOn(c), help = helpTotal(c), fewest = cfg.level === 'required' ? Math.max(1, cfg.min) : cfg.min, got = helpersIn(c).length;
  if (owner) {
    const short = got < fewest, dead = short && left.length + got < fewest;
    return { ...base, facts: [...base.facts, `Asked ${when(c.at)}`], chips: [left.length ? wait('Waiting for help') : good('Everyone has answered')], actions: [cancel, { label: help ? `Roll with ${u.say(help)}` : 'Roll', role: 'primary', icon: 'fas fa-dice-d20', disabled: short, onClick: (e) => world().run(e, () => finalRoll(c)) }], blocks: [
      dead ? { t: 'notice', tone: 'warning', icon: 'fas fa-users-slash', title: 'Not enough people can help', detail: 'Cancel, and ask someone else.' } : left.length ? { t: 'notice', tone: 'info', icon: 'fas fa-hourglass-half', title: `${listOf(left.map(first))} ${left.length > 1 ? 'have' : 'has'} not answered yet`, detail: short ? `You can roll once ${plural(fewest, 'helper')} ${fewest === 1 ? 'has' : 'have'} ${cfg.help === 'mod' ? 'joined in' : 'rolled, even if they fail'}.` : 'You can roll now, or wait for more help.' } : { t: 'notice', tone: 'success', icon: 'fas fa-circle-check', title: 'Everyone has answered', detail: 'Make your roll to finish.' },
      { t: 'card', label: 'Help so far', blocks: [...(cfg.capOn === 'cap' ? [{ t: 'meter', label: `Added to your ${u.to}`, reading: `${u.say(help)} of ${u.say(cfg.cap)}`, value: help, max: Math.max(1, cfg.cap) }] : []), { t: 'rows', items: helperRows(c) }] },
      needStrip(c, a, c.kind === 'crafting' ? 'Your crafting check' : 'Your salvage check'), ...(isList(c) ? [reachList(c, null)] : []), ...materials(c)] };
  }
  if (rolledHere) return { ...base, chips: [rolledHere.adds ? good(`You added ${u.say(rolledHere.adds)}`) : chip('No help this time')], actions: [], blocks: [{ t: 'notice', tone: rolledHere.adds ? 'success' : 'info', icon: rolledHere.adds ? 'fas fa-circle-check' : 'fas fa-circle-info', title: rolledHere.adds ? `You added ${u.say(rolledHere.adds)} to ${first(c.ownerId)}’s ${u.to}` : 'Your roll did not help, and nothing was lost', detail: `You will see the result here when ${first(c.ownerId)} rolls.` }, { t: 'card', label: 'Helpers', blocks: [{ t: 'rows', items: helperRows(c) }] }] };
  const flat = cfg.help === 'mod' ? flatHelp(c, a) : 0;
  return { ...base, chips: [chip('You can help', 'positive', 'fas fa-hand')], actions: [{ label: 'Not this time', onClick: () => decline(c, a) }, { label: cfg.help === 'mod' ? 'Help' : 'Roll to help', role: 'primary', icon: cfg.help === 'mod' ? 'fas fa-hand' : 'fas fa-dice-d20', onClick: (e) => world().run(e, () => giveHelp(c, a)) }], blocks: [
    { t: 'card', label: 'What your help does', blocks: [{ t: 'facts', items: cfg.help === 'mod' ? [{ icon: 'fas fa-plus', label: 'You add', value: `${u.say(flat)} to ${first(c.ownerId)}’s ${u.to}` }, { icon: 'fas fa-coins', label: 'Cost to you', value: 'None' }] : [{ icon: 'fas fa-check', label: 'If you succeed', value: cfg.adds === 'margin' ? `What you beat it by, to ${first(c.ownerId)}’s ${u.to}` : `${u.say(cfg.amount)} to ${first(c.ownerId)}’s ${u.to}` }, { icon: 'fas fa-xmark', label: 'If you fail', value: 'Nothing changes' }, { icon: 'fas fa-coins', label: 'Cost to you', value: 'None' }] }] },
    ...(cfg.help === 'mod' ? [] : [needStrip(c, a, 'Your roll')]), { t: 'card', label: 'Helpers', blocks: [{ t: 'rows', items: helperRows(c) }] }] };
}
function meter(c, total) {
  const s = subjectOf('salvage', c.systemId, c.subjectId), comps = systemOf(c.systemId).components;
  const max = (s.salvage.resultGroups[0]?.results ?? []).reduce((n, r) => n + Number(comps.find((k) => k.id === r.componentId)?.difficulty ?? 1), 0);
  return { t: 'meter', label: 'Total so far', reading: `${show(total)} of ${max}`, value: Math.min(total, max), max };
}
export { refresh, goto };
