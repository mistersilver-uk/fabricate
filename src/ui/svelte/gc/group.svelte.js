/**
 * Group checks: the GM's settings, the checks people have open, and what each screen shows.
 * In the product the settings belong on the check (crafting / salvage), beside its modifiers, and an open
 * check belongs to the run it will become. Here both live in memory, so a reload starts again.
 */
import { groupSeam } from '../../../systems/groupSeam.js';
import { planFor, shortNeed, modeOf } from './groupMaths.js';

export const gc = $state({ modal: null, prompt: null, sel: null, open: [], credits: {}, live: null, tick: 0 });

// ---------------------------------------------------------------- settings
const BLANK = {
  level: 'off', who: 'party', how: 'one',
  min: 0, max: 3, help: 'roll', adds: 'set', amount: 2, capOn: 'cap', cap: 5,
  stages: [{ id: 'a', name: 'First stage', mods: null }, { id: 'b', name: 'Second stage', mods: null }],
  stageMods: 'same', combine: 'avg', solo: 'yes', stay: 'done', duration: { hours: 8 }, aside: true, newOn: true, off: [],
};
const plain = (x) => JSON.parse(JSON.stringify(x));
const store = $state({ saved: {}, draft: {} });
const key = (systemId, activity) => `${systemId}:${activity}`;
const seed = (systemId, activity, x) => { const k = key(systemId, activity); store.saved[k] = { ...plain(BLANK), ...x }; store.draft[k] = plain(store.saved[k]); };
export function draftOf(systemId, activity) {
  return store.draft[key(systemId, activity)] ?? BLANK;
}
export function edit(systemId, activity, change) {
  const k = key(systemId, activity);
  store.draft[k] = { ...(store.draft[k] ?? plain(BLANK)), ...change };
}
export const groupDirty = (activity, systemId) => { const k = key(systemId, activity); return JSON.stringify(store.draft[k] ?? BLANK) !== JSON.stringify(store.saved[k] ?? BLANK); };
export const saveGroup = (activity, systemId) => { store.saved[key(systemId, activity)] = plain(draftOf(systemId, activity)); };
export const discardGroup = (activity, systemId) => { store.draft[key(systemId, activity)] = plain(store.saved[key(systemId, activity)] ?? BLANK); };
export function seedGroupSettings(SYS) {
  seed(SYS.RUNE, 'crafting', { level: 'optional', off: ['rw-r-lamp'] });
  seed(SYS.RUNE, 'salvage', {});
  seed(SYS.TONIC, 'crafting', { level: 'optional', how: 'stages', stages: [{ id: 'a', name: 'Prepare the herbs', mods: ['tn-lore'] }, { id: 'b', name: 'Tend the heat', mods: ['tn-hand'] }], stageMods: 'own', combine: 'avg', solo: 'yes' });
  seed(SYS.TONIC, 'salvage', {});
  seed(SYS.FORGE, 'crafting', { level: 'required', min: 1, max: 2, amount: 1, cap: 2 });
  seed(SYS.FORGE, 'salvage', { level: 'optional', max: 2, amount: 1, cap: 2 });
  const any = ['mh-sur', 'mh-arc', 'mh-med', 'mh-nat'];
  seed(SYS.HUNT, 'salvage', { level: 'optional', how: 'stages', stages: [{ id: 'a', name: 'Assessment', mods: ['mh-int', ...any] }, { id: 'b', name: 'Carving', mods: ['mh-dex', ...any] }], stageMods: 'own', combine: 'sum', solo: 'dis', stay: 'time' });
}

// ---------------------------------------------------------------- the running world
let api = null;
export const connect = (x) => { api = x; gc.live = true; };
export const world = () => api;
const F = () => globalThis.game.fabricate;
export const systemOf = (id) => F().getCraftingSystemManager().getSystem(id);
export const subjectOf = (kind, systemId, id) => (kind === 'crafting' ? F().recipeManager.getRecipe(id) : systemOf(systemId)?.components?.find((c) => c.id === id)) ?? null;
export const actorOf = (id) => api?.world.actorList.find((a) => a.id === id) ?? null;
export const first = (id) => (actorOf(id)?.name ?? 'Someone').split(' ')[0];
const services = () => api.player.services;
const viewer = () => services().actorBar?.selectedActorId ?? '';
const now = () => globalThis.game.time.worldTime;
const parties = () => globalThis.game.settings.get('fabricate', 'gatheringParties') ?? [];
export const partyOf = (id) => parties().find((p) => p.enabled && p.memberActorUuids.includes(`Actor.${id}`)) ?? null;
/** The other characters this person may ask, under the check's own setting. */
export function peopleFor(cfg, ownerId) {
  const others = api.world.actorList.filter((a) => a.id !== ownerId && a.type === 'character');
  if (cfg.who === 'any') return others;
  const party = partyOf(ownerId);
  return party ? others.filter((a) => party.memberActorUuids.includes(a.uuid)) : [];
}
export const placeOf = (cfg, ownerId) => (cfg.who === 'any' ? 'Any player character' : (partyOf(ownerId)?.name ?? 'No party'));

/** The saved settings that apply to this recipe or component, or null where a check is made as usual. */
export function activeFor(kind, systemId, subjectId) {
  void gc.tick;
  const cfg = store.saved[key(systemId, kind)];
  if (!api || !cfg || cfg.level === 'off' || cfg.off.includes(subjectId)) return null;
  const subject = subjectOf(kind, systemId, subjectId);
  if (!subject || !modeOf(systemOf(systemId), kind)) return null;
  return fit(cfg, planFor(systemOf(systemId), kind, subject, null));
}
/** Settings as this check can use them: averaged only, where lower rolls are better. */
export const fit = (cfg, plan) => ({ ...cfg, under: plan?.family === 'under', combine: plan?.family === 'under' ? 'avg' : cfg.combine, family: plan?.family ?? 'over', count: plan?.count === true, pool: plan?.plan.evaluation.pool?.modifierDestination !== 'threshold', help: plan?.family === 'list' ? 'mod' : cfg.help });

// ---------------------------------------------------------------- opening, rolling, finishing
let n = 0;
export const openFor = (ownerId, kind, systemId, subjectId) => gc.open.find((c) => c.status === 'open' && c.ownerId === ownerId && c.kind === kind && c.systemId === systemId && c.subjectId === subjectId) ?? null;

export function startCheck({ kind, systemId, subjectId, ownerId, args, asked = [], who = {} }) {
  const cfg = plain(activeFor(kind, systemId, subjectId));
  const subject = subjectOf(kind, systemId, subjectId);
  const check = {
    id: `gc${++n}`, kind, systemId, subjectId, ownerId, args, cfg, asked, who, no: [], rolls: [], status: 'open', at: now(),
    ends: cfg.stay === 'time' ? now() + seconds(cfg.duration) : null, name: subject.name, img: subject.img, systemName: systemOf(systemId).name, aside: [],
  };
  if (cfg.aside) check.aside = take(check);
  gc.open.unshift(check);
  return gc.open[0];
}
const seconds = (d) => ((d?.years ?? 0) * 31536000) + ((d?.months ?? 0) * 2592000) + ((d?.minutes ?? 0) * 60) + ((d?.hours ?? 0) * 3600) + ((d?.days ?? 0) * 86400) + ((d?.weeks ?? 0) * 604800) || 3600;
function needs(check) {
  if (check.kind === 'salvage') return [[check.subjectId, Number(subjectOf('salvage', check.systemId, check.subjectId)?.salvage?.ingredientQuantity ?? 1) || 1]];
  const recipe = subjectOf('crafting', check.systemId, check.subjectId);
  const set = recipe.ingredientSets.find((s) => s.id === check.args?.ingredientSetId) ?? recipe.ingredientSets[0];
  return (set?.ingredientGroups ?? []).map((g) => [g.options?.[0]?.componentId ?? g.options?.[0]?.match?.componentId, Number(g.options?.[0]?.quantity ?? 1)]).filter(([id]) => id);
}
export const materialsOf = (check) => needs(check).map(([id, q]) => { const c = systemOf(check.systemId).components.find((x) => x.id === id); return { name: c?.name ?? id, art: c?.img, quantity: q }; });
const raw = new Map();
function take(check) {
  const actor = actorOf(check.ownerId), held = [];
  for (const [id, want] of needs(check)) {
    let left = want;
    for (const item of [...actor.items]) {
      if (left <= 0 || !(item.uuid === `Item.${id}` || item.id.startsWith(`item-${id}-`) || item.name === systemOf(check.systemId).components.find((c) => c.id === id)?.name)) continue;
      const q = Math.min(left, item.system.quantity); left -= q; item.system.quantity -= q; held.push([item, q]);
      if (item.system.quantity <= 0) actor.items.splice(actor.items.indexOf(item), 1);
    }
  }
  raw.set(check.id, held);
  return held.map(([i, q]) => ({ name: i.name, q }));
}
function giveBack(check) {
  const actor = actorOf(check.ownerId);
  for (const [item, q] of raw.get(check.id) ?? []) { item.system.quantity += q; if (!actor.items.includes(item)) actor.items.push(item); }
  raw.delete(check.id);
}
export async function refresh() {
  gc.tick += 1;
  const s = services();
  await Promise.all([s.crafting?.load?.(true), s.inventory?.load?.(true), s.journal?.load?.(true)]);
}
export function goto(tab) { api.player.props.onSelectTab(tab); }

const engine = () => F().craftingEngine;
/** One person's roll, through the check engine and the app's own roll prompt. Null when they close it. */
async function rollOnce(check, actorId, { stage = null, disadvantage = false, bonus = 0, prompt = null, auto = false }) {
  const actor = actorOf(actorId), subject = subjectOf(check.kind, check.systemId, check.subjectId);
  const g = { kind: 'capture', mods: stage?.mods ?? null, disadvantage, bonus, auto, rolled: null };
  groupSeam.active = g;
  gc.prompt = prompt;
  let result;
  try {
    if (check.kind === 'crafting') {
      const set = subject.ingredientSets.find((s) => s.id === check.args?.ingredientSetId) ?? subject.ingredientSets[0] ?? null;
      result = await engine()._runCraftingCheck(subject, actor, [actor], set, null, { interactive: true });
    } else result = await engine()._runSalvageCraftingCheck(subject, systemOf(check.systemId), actor, { interactive: true });
  } finally { groupSeam.active = null; gc.prompt = null; }
  if (!result || result.cancelled) return null;
  if (!g.rolled) { services().notify?.(result.message ?? 'This check can’t be rolled.'); return null; }
  const plan = planFor(systemOf(check.systemId), check.kind, subject, actor, stage?.mods ?? null, { extra: bonus });
  const delta = Number(g.rolled.modifierPlacement?.targetDelta ?? 0);
  const total = g.rolled.zeroPool ? 0 : Number(g.rolled.total);
  const target = plan.family === 'under' ? plan.target + delta : plan.target;
  const exceed = plan.exceed ? 1 : 0;
  const margin = plan.family === 'under' ? target - total - exceed : plan.target === null ? null : total - target - exceed;
  return { actorId, stageId: stage?.id ?? null, total, target, margin, dis: disadvantage, passed: plan.family === 'list' ? true : margin >= 0, family: plan.family, formula: disadvantage ? `${plan.formula}, at disadvantage` : plan.formula, dice: plain(g.rolled.diceGroups ?? []), anchor: plan.target };
}

const helpFrom = (cfg, r) => (!r.passed ? 0 : cfg.adds === 'margin' ? Math.max(0, r.margin ?? 0) : cfg.amount);
const capped = (cfg, v) => (cfg.capOn === 'cap' ? Math.min(v, cfg.cap) : v);
export const helpTotal = (check) => capped(check.cfg, check.rolls.filter((r) => r.role === 'help').reduce((s, r) => s + r.adds, 0));
export const waitingOn = (check) => check.asked.filter((id) => !check.no.includes(id) && !check.rolls.some((r) => r.actorId === id));
export const helpersIn = (check) => check.rolls.filter((r) => r.role === 'help');
export const openStages = (check) => check.cfg.stages.filter((s) => !check.rolls.some((r) => r.stageId === s.id));
/** Whether this person could take that stage: it is open to them, and the check allows them another. */
export function canTake(check, actorId, stage) {
  if (check.status !== 'open' || check.rolls.some((r) => r.stageId === stage.id)) return false;
  const who = check.who[stage.id] ?? 'any';
  if (who !== 'any' && who !== actorId) return false;
  if (actorId !== check.ownerId && !peopleFor(check.cfg, check.ownerId).some((a) => a.id === actorId)) return false;
  return check.cfg.solo !== 'no' || !check.rolls.some((r) => r.actorId === actorId);
}
export const canHelp = (check, actorId) => check.status === 'open' && check.cfg.how === 'one' && actorId !== check.ownerId && waitingOn(check).includes(actorId) && helpersIn(check).length < check.cfg.max;

/** What one helper adds when they help without rolling: the modifiers this check gives them. */
export function flatHelp(check, actorId) {
  const plan = planFor(systemOf(check.systemId), check.kind, subjectOf(check.kind, check.systemId, check.subjectId), actorOf(actorId));
  return Math.max(0, Math.floor(plan.bonus));
}

export async function giveHelp(check, actorId, auto = false) {
  const { cfg } = check;
  if (cfg.help === 'mod') {
    check.rolls.push({ role: 'help', actorId, adds: flatHelp(check, actorId), flat: true });
  } else {
    const unit = unitOf(check);
    const r = await rollOnce(check, actorId, { auto, prompt: { title: `Help with a ${check.kind === 'crafting' ? 'crafting' : 'salvage'} check`, subtitle: `${actorOf(actorId).name} · ${check.name}`, top: [{ t: 'callout', tone: 'info', icon: 'fas fa-users', text: cfg.adds === 'margin' ? `A success adds what you beat it by to ${first(check.ownerId)}’s ${unit.to}.` : `A success adds ${unit.say(cfg.amount)} to ${first(check.ownerId)}’s ${unit.to}.` }] } });
    if (!r) return;
    check.rolls.push({ ...r, role: 'help', adds: helpFrom(cfg, r) });
  }
  await refresh();
}
export const unitOf = ({ cfg }) => {
  const some = (one, many) => (v) => `${v} ${v === 1 ? one : many}`;
  if (cfg.count) return { say: cfg.help !== 'mod' ? some('success', 'successes') : cfg.pool ? some('die', 'dice') : (v) => `+${v}`, to: 'roll' };
  return { say: (v) => `+${v}`, to: cfg.family === 'under' ? 'target' : 'roll' };
};

export async function finalRoll(check) {
  const { cfg } = check, help = helpTotal(check), names = waitingOn(check).map(first), unit = unitOf(check);
  const flat = cfg.help === 'mod';
  const top = [];
  if (help) top.push({ t: 'callout', tone: 'info', icon: 'fas fa-users', text: flat ? `${listOf(helpersIn(check).map((r) => first(r.actorId)))} added ${unit.say(help)}. It is added when you roll.` : `${listOf(helpersIn(check).filter((r) => r.adds).map((r) => first(r.actorId)))} added ${unit.say(help)}. ${cfg.count ? 'They are counted after you roll.' : `It goes onto your ${unit.to} after you roll.`}` });
  if (names.length) top.push({ t: 'notice', tone: 'warning', icon: 'fas fa-hourglass-half', title: `${listOf(names)} ${names.length > 1 ? 'have' : 'has'} not answered`, detail: 'Rolling now closes the check to them.' });
  const r = await rollOnce(check, check.ownerId, { bonus: flat ? help : 0, prompt: { top, subtitle: `${actorOf(check.ownerId).name} · ${check.name}` } });
  if (!r) return;
  check.rolls.push({ ...r, role: 'final' });
  await finish(check, flat ? { total: r.total, target: r.target, r } : cfg.family === 'under' ? { total: r.total, target: r.target + help, r } : { total: r.total + help, target: r.target, r });
}

export async function takeStage(check, actorId, stage, { auto = false, alone = false } = {}) {
  const left = openStages(check), at = check.cfg.stages.indexOf(stage) + 1, of = check.cfg.stages.length;
  const again = check.rolls.some((r) => r.actorId === actorId) || alone;
  const disadvantage = again && check.cfg.solo === 'dis';
  const top = alone
    ? [{ t: 'notice', tone: disadvantage ? 'warning' : 'info', icon: 'fas fa-user', title: 'You are doing every stage yourself', detail: `${disadvantage ? 'Each roll is at disadvantage. ' : ''}This is ${at} of ${of}${at < of ? `, and ${check.cfg.stages[at].name} comes next` : ''}.` }]
    : [{ t: 'callout', tone: 'info', icon: 'fas fa-users', text: `This is stage ${at} of ${of}. ${left.length === 1 ? `It is the last one, so rolling finishes the ${check.kind === 'crafting' ? 'craft' : 'salvage'}.` : `Your result is ${check.cfg.combine === 'sum' ? 'added to' : 'averaged with'} the others.`}` }, ...(disadvantage ? [{ t: 'notice', tone: 'warning', icon: 'fas fa-user', title: 'This is your second stage, so it is at disadvantage' }] : [])];
  const r = await rollOnce(check, actorId, { stage: check.cfg.stageMods === 'own' ? stage : { ...stage, mods: null }, disadvantage, auto, prompt: { title: stage.name, subtitle: `${actorOf(actorId).name} · ${check.name}`, top } });
  if (!r) return false;
  check.rolls.push({ ...r, role: 'stage' });
  if (!check.aside.length) check.aside = take(check); // not set aside at the start: committed from the first roll
  if (openStages(check).length === 0) await finish(check, combined(check));
  else await refresh();
  return true;
}
/** The stages' results as the one result the check is graded on. */
export function combined(check) {
  const rs = check.rolls.filter((r) => r.role === 'stage'), sum = rs.reduce((s, r) => s + r.total, 0);
  const mean = (f) => rs.reduce((s, r) => s + f(r), 0) / (rs.length || 1);
  const avg = check.cfg.combine === 'avg';
  return { total: avg ? mean((r) => r.total) : sum, target: check.cfg.family === 'under' ? mean((r) => r.target) : (rs[0]?.target ?? null), avg };
}
export const show = (v) => (Number.isInteger(v) ? String(v) : Number(v).toFixed(1).replace(/\.0$/, ''));

/** Hand the combined result to the starter's real craft or salvage, which spends, awards and records as usual. */
async function finish(check, result) {
  giveBack(check);
  const owner = actorOf(check.ownerId);
  const own = planFor(systemOf(check.systemId), check.kind, subjectOf(check.kind, check.systemId, check.subjectId), owner);
  const g = { kind: 'combined', total: result.total, targetDelta: check.cfg.family === 'under' ? result.target - own.target : 0, diceGroups: result.r?.dice ?? [] };
  const before = new Set(await runIds(check.ownerId));
  let reply;
  groupSeam.active = g;
  try {
    reply = check.kind === 'crafting'
      ? await services().craftRecipe({ ...check.args, actorId: check.ownerId, recipeId: check.subjectId, interactive: false })
      : await services().salvageComponent({ actorId: check.ownerId, systemId: check.systemId, componentId: check.subjectId, interactive: false });
  } catch (error) { console.error(error); reply = { success: false, message: String(error?.message ?? error) }; } finally { groupSeam.active = null; }
  const runId = (await runIds(check.ownerId)).find((id) => !before.has(id)) ?? reply?.runId ?? null;
  check.status = 'done'; check.ended = now(); check.runId = runId;
  check.result = { total: result.total, target: result.target, avg: result.avg === true, success: reply?.success === true, outcome: reply?.outcome ?? reply?.check?.outcome ?? null, message: reply?.message ?? '' };
  if (runId) gc.credits[runId] = check.id;
  await refresh();
  if (viewer() === check.ownerId) { gc.sel = null; goto('journal'); pick(runId); } else gc.sel = check.id;
}
async function runIds(actorId) {
  const l = await F().listJournalForActor({ rememberedActorId: actorId });
  return [...(l?.activeRuns ?? []), ...(l?.history ?? [])].map((r) => r.id);
}
function pick(runId) {
  const j = services().journal, run = [...(j?.listing?.history ?? []), ...(j?.listing?.activeRuns ?? [])].find((r) => r.id === runId);
  if (run) { gc.sel = 'run'; j.select(run); }
}
/** Once a stage is rolled, what the check uses is spent however it ends, so a bad roll can't be dodged. */
export const spentAlready = (check) => check.cfg.how === 'stages' && check.rolls.length > 0;
export async function closeCheck(check, status = 'cancelled') {
  check.lost = spentAlready(check);
  if (check.lost) raw.delete(check.id); else giveBack(check);
  check.status = status; check.ended = now();
  await refresh();
}
export async function decline(check, actorId) { check.no.push(actorId); gc.sel = null; await refresh(); }
/** World time moved on: close what ran out. */
export async function expire() { for (const c of gc.open) if (c.status === 'open' && c.ends && c.ends <= now()) await closeCheck(c, 'expired'); gc.tick += 1; }

/** Everyone asked except the person on screen answers, so one reviewer can play the whole table. */
export async function answerForOthers() {
  const me = viewer();
  for (const check of gc.open.filter((c) => c.status === 'open')) {
    if (check.cfg.how === 'one') { for (const id of waitingOn(check)) if (id !== me && canHelp(check, id)) await giveHelp(check, id, true); }
    else for (const stage of openStages(check)) {
      if (openStages(check).length === 1 && canTake(check, me, stage)) break; // leave the last roll to the person watching
      const id = [...peopleFor(check.cfg, check.ownerId).map((a) => a.id), check.ownerId].find((x) => x !== me && !check.rolls.some((r) => r.actorId === x) && canTake(check, x, stage));
      if (id) await takeStage(check, id, stage, { auto: true });
    }
  }
}
export const othersCanAnswer = () => { const me = viewer(); return gc.open.some((c) => c.status === 'open' && (c.cfg.how === 'one' ? waitingOn(c).some((id) => id !== me && canHelp(c, id)) : openStages(c).some((s) => !(openStages(c).length === 1 && canTake(c, me, s)) && [...peopleFor(c.cfg, c.ownerId).map((a) => a.id), c.ownerId].some((x) => x !== me && !c.rolls.some((r) => r.actorId === x) && canTake(c, x, s))))); };

/**
 * Called by the craft and salvage buttons before anything rolls. Returns true when a group check takes over.
 * `args` is the exact request the button would have sent.
 */
export function intercept(kind, { systemId, subjectId, ownerId, args, alone }) {
  const cfg = activeFor(kind, systemId, subjectId);
  if (!cfg) return false;
  const open = openFor(ownerId, kind, systemId, subjectId);
  if (open) { gc.sel = open.id; goto('journal'); return true; }
  const people = peopleFor(cfg, ownerId);
  const needsOthers = cfg.level === 'required';
  gc.modal = { kind, systemId, subjectId, ownerId, args, alone, choice: needsOthers ? 'ask' : 'alone', asked: people.slice(0, cfg.max).map((a) => a.id), who: Object.fromEntries(cfg.stages.map((s, i) => [s.id, i === cfg.stages.length - 1 ? ownerId : 'any'])) };
  return true;
}
export async function confirmModal() {
  const m = gc.modal, cfg = activeFor(m.kind, m.systemId, m.subjectId);
  gc.modal = null;
  if (m.choice === 'alone') {
    if (cfg.how === 'one') return m.alone();
    const check = startCheck({ ...m, asked: [], who: Object.fromEntries(cfg.stages.map((s) => [s.id, m.ownerId])) });
    for (const stage of check.cfg.stages) {
      if (await takeStage(check, m.ownerId, stage, { alone: true })) continue;
      // Closed before anything was rolled: nothing happened. After a roll, it waits in the Journal.
      if (!check.rolls.length) { giveBack(check); gc.open.splice(gc.open.indexOf(check), 1); await refresh(); } else { gc.sel = check.id; goto('journal'); }
      return null;
    }
    return null;
  }
  const check = startCheck({ ...m, asked: cfg.how === 'one' ? m.asked : [], who: cfg.how === 'stages' ? m.who : {} });
  gc.sel = check.id;
  await refresh();
  goto('journal');
  return null;
}
export const listOf = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export { shortNeed };
