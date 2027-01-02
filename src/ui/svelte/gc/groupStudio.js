/** The Check Studio's Group tab, as blocks for GcBlocks. Everything a GM can set about a group check is here. */
import { draftOf, edit, fit, listOf } from './group.svelte.js';
import { chances, modifiersOf, partsRecovered, planFor } from './groupMaths.js';

const O = (...a) => a.map(([value, label]) => ({ value, label }));
const row = (title, hint, ...controls) => ({ title, hint, controls });
const card = (title, lead, ...blocks) => ({ t: 'gmcard', title, lead, blocks });
const pc = (x) => `${Math.round(x * 100)}%`;
const mean = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1);
const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
const num = (k) => words[k] ?? String(k);
let fresh = 0;

const RULE = {
  addAll: () => ({ name: 'Apply all', what: 'Every modifier a stage uses is added to its roll.', effect: (n) => (n.length > 1 ? `Adds ${listOf(n)} to this roll, all together.` : `Adds ${n[0]} to this roll.`) }),
  highest: (m) => ({ name: m.highest > 1 ? `Highest ${m.highest}` : 'Highest', what: m.highest > 1 ? `Each stage adds only its ${m.highest} largest modifiers.` : 'Each stage adds only its largest modifier.', effect: (n) => (n.length <= m.highest ? `Adds ${listOf(n)} to this roll.` : m.highest > 1 ? `Adds whichever ${m.highest} of these ${n.length} are highest for the person rolling.` : `Adds whichever of ${listOf(n)} is highest for the person rolling.`) }),
  playerPicks: (m) => ({ name: `Player picks, up to ${m.most}`, what: `In each stage, the person rolling picks up to ${m.most} of the modifiers it uses.`, effect: (n) => (n.length <= m.most ? `The person rolling can use ${listOf(n)}.` : `The person rolling picks up to ${m.most} of these ${n.length}.`) }),
  bySubject: () => ({ name: 'By recipe', what: '', effect: () => '' }),
};

/**
 * @param {object} x `system` (saved), `activity`, `mode`, `draft` (the check as edited, unsaved), `actor` (Preview as),
 *   `recipes`, and `open(section)` to move to another tab.
 */
export function studioView(x) {
  const { system, activity, mode, draft, actor, recipes, open } = x;
  if (!system || !draft || !['crafting', 'salvage'].includes(activity)) return null;
  const s = draftOf(system.id, activity), set = (c) => edit(system.id, activity, c), crafting = activity === 'crafting';
  const check = { mode, draft }, sample = planFor(system, activity, null, actor, null, { check });
  if (!sample) return null;
  const cfg = fit(s, sample), lib = modifiersOf(system, activity), rule = RULE[lib.policy]?.(lib) ?? RULE.addAll();
  const closed = lib.policy === 'bySubject', eff = closed ? { ...cfg, stageMods: 'same' } : cfg;
  const { family } = cfg, list = family === 'list', stages = s.how === 'stages', thing = crafting ? 'recipe' : 'component';
  const success = (k) => (k === 1 ? 'success' : 'successes');
  const subjects = crafting ? recipes : system.components.filter((c) => c.salvage?.enabled);
  const isOn = (id) => !s.off.includes(id);

  // ---- level
  const level = card('Group check', 'Let other characters take part in this check.', { t: 'settings', rows: [
    row('Group check', { off: 'One person makes this check.', optional: 'The player chooses each time: on their own, or with others.', required: 'It can’t be made by one person.' }[s.level], { seg: O(['off', 'Off'], ['optional', 'Optional'], ['required', 'Required']), value: s.level, on: (level) => set({ level, ...(level === 'required' && s.min < 1 && { min: 1, max: Math.max(1, s.max) }), ...(level !== 'required' && s.level === 'required' && s.min === 1 && { min: 0 }) }) }),
    ...(s.level === 'off' ? [] : [row('Who can take part', 'Parties are set in World, Parties.', { seg: O(['party', 'Party members'], ['any', 'Any player character']), value: s.who, on: (who) => set({ who }) })]),
  ] });
  if (s.level === 'off') return { title: 'Group', lead: 'Decide who takes part in this check, and how their rolls become one result.', blocks: [level], issues: 0, rail: null, modifiers: null };

  // ---- odds over the GM's own recipes or components
  const costs = (c) => (c.salvage.resultGroups[0]?.results ?? []).map((r) => Number(system.components.find((k) => k.id === r.componentId)?.difficulty ?? 1));
  const rows = subjects.map((r) => {
    const on = isOn(r.id), base = { id: r.id, name: r.name, art: r.img, on };
    if (list && !crafting) {
      const o = partsRecovered(system, activity, r, actor, eff, check, costs(r));
      return { ...base, dc: o ? `${o.of} ${o.of === 1 ? 'part' : 'parts'}, up to ${o.top}` : `${costs(r).length} parts`, a: o ? `${o.alone.toFixed(1)} of ${o.of}` : '–', b: o && on ? `${o.group.toFixed(1)} of ${o.of}` : '–', A: o ? o.alone / o.of : null, B: o ? o.group / o.of : null };
    }
    const p = planFor(system, activity, r, actor, null, { check }), o = p && chances(system, activity, r, actor, eff, check);
    const mark = !p || p.target === null ? 'Needs a character' : p.count ? `${p.target + p.offset} ${success(p.target + p.offset)}` : p.family === 'under' ? `${p.target + p.bonus - p.offset} or less` : p.family === 'list' ? 'Ordered list' : String(p.target + p.offset);
    return { ...base, dc: p?.tier.id === 'default' ? `Default · ${mark}` : `${p.tier.name} · ${mark}`, top: p ? p.target + p.offset : 0, a: o ? pc(1 - o.alone) : '–', b: o && on ? pc(1 - o.group) : '–', A: o ? 1 - o.alone : null, B: o ? 1 - o.group : null };
  });
  const on = rows.filter((r) => r.on), known = on.filter((r) => r.B !== null), who = actor?.name?.split(' ')[0];
  const sure = !list && known.length > 0 && known.every((r) => r.B < 0.005) && known.some((r) => r.A >= 0.005), doomed = !list && known.length > 0 && known.every((r) => r.B > 0.995);
  const labels = list && !crafting ? ['Alone', stages ? `${s.stages.length} people` : 'With full help'] : [stages ? 'One roll' : 'One person', stages ? `In ${s.stages.length} stages` : 'With full help'];
  const warn = sure ? { t: 'notice', tone: 'warning', title: on.length === 1 ? 'The one recipe with group checks on can’t fail now' : `None of these ${on.length} ${thing}s can fail now`, detail: `${stages && eff.combine === 'sum' ? `${s.stages.length} rolls added together` : stages ? 'The stages' : 'Full help'} always reach what they need for ${who}. ${stages && eff.combine === 'sum' ? 'Average the stages instead, or make the check harder.' : 'Lower the help, or make the check harder.'}` }
    : doomed ? { t: 'notice', tone: 'warning', title: `None of these ${on.length} ${thing}s can succeed`, detail: `Even with everyone taking part, ${who} can’t reach what they need.` } : null;

  // ---- the roll
  const howRow = row('How it is rolled', stages ? 'Each stage is one roll, made by one person.' : 'One person makes the roll. Others can help them.', { seg: O(['one', 'One roll'], ['stages', 'Named stages']), value: s.how, on: (how) => set({ how }) });
  let roll;
  if (!stages) {
    const fewest = s.level === 'required' ? 1 : 0, unit = cfg.count ? success(s.amount) : '', mod = cfg.help === 'mod';
    const to = family === 'under' ? 'to the target' : cfg.count ? (mod ? '' : `${success(s.amount)} to the result`) : 'to the result';
    roll = card('The roll', '', { t: 'settings', rows: [howRow,
      row('People who can help', 'As well as the person making the roll.', { text: 'At least' }, { step: s.min, min: fewest, max: Math.min(10, s.max), on: (min) => set({ min }) }, { text: 'at most' }, { step: s.max, min: Math.max(1, s.min), max: 10, on: (max) => set({ max }) }),
      row('How they help', mod ? 'They don’t roll. What they would add to this check is added to the roll instead.' : 'They roll this check first, against the same mark.', list ? { chip: 'They add a modifier' } : { seg: O(['roll', 'They roll first'], ['mod', 'They add a modifier']), value: s.help, on: (help) => set({ help }) }),
      ...(list ? [row('', '', { text: 'A list has no single mark to reach, so a helper’s roll could not succeed or fail.' })] : []),
      ...(mod ? [] : [row('A success adds', '', { seg: O(['set', 'A set amount'], ['margin', 'What they beat it by']), value: s.adds, on: (adds) => set({ adds }) }, ...(s.adds === 'set' ? [{ step: s.amount, min: 1, max: 20, signed: !cfg.count, on: (amount) => set({ amount }) }] : []), { text: s.adds === 'set' ? to : family === 'under' ? 'to the target' : 'to the result' })]),
      row('Most help in total', '', { seg: O(['none', 'No limit'], ['cap', 'At most']), value: s.capOn, on: (capOn) => set({ capOn }) }, ...(s.capOn === 'cap' ? [{ step: s.cap, min: 1, max: 40, signed: !cfg.count, on: (cap) => set({ cap }) }, ...(cfg.count && !mod ? [{ text: success(s.cap) }] : [])] : [])),
    ] }, ...(warn ? [{ ...warn, pad: true }] : []));
    void unit;
  } else {
    const own = eff.stageMods === 'own', ids = lib.on.map((m) => m.id), change = (i, c) => set({ stages: s.stages.map((st, k) => (k === i ? { ...st, ...c } : st)) });
    const picks = (st) => (st.mods ?? ids).filter((id) => ids.includes(id));
    const noun = { over: 'DC', count: 'successes needed', under: 'target', list: 'list' }[family];
    roll = card('The roll', '', { t: 'settings', rows: [howRow, closed ? row('Stage modifiers', '', { chip: 'Same for every stage' }) : row('Stage modifiers', '', { seg: O(['same', 'Same for every stage'], ['own', 'Each stage has its own']), value: s.stageMods, on: (stageMods) => set({ stageMods, stages: s.stages.map((st) => ({ ...st, mods: st.mods ?? ids })) }) })] },
      ...(closed ? [{ t: 'notice', pad: true, tone: 'info', icon: 'fas fa-layer-group', title: `How modifiers combine: By ${thing}`, detail: `Each ${thing} picks its own modifiers, and every stage uses them. To give stages their own, choose another rule.`, action: 'Open Modifiers', onClick: () => open('modifiers') }]
        : own ? [{ t: 'notice', pad: true, tone: 'info', icon: 'fas fa-layer-group', title: `How modifiers combine: ${rule.name}`, detail: `${rule.what} Stages choose from the modifiers turned on in the Modifiers tab. They can’t add others or change how they combine.`, action: 'Open Modifiers', onClick: () => open('modifiers') }] : []),
      { t: 'sortable', label: 'Stages', add: 'Add stage', removable: s.stages.length > 2, pills: own, full: s.stages.length >= 6,
        onAdd: () => set({ stages: [...s.stages, { id: `n${(fresh += 1)}`, name: `Stage ${s.stages.length + 1}`, mods: own ? ids : null }] }), onRemove: (i) => set({ stages: s.stages.filter((st) => st.id !== i.id) }),
        onMove: (from, to) => { const l = [...s.stages]; const [m] = l.splice(from, 1); l.splice(to, 0, m); set({ stages: l }); },
        items: s.stages.map((st, i) => ({ id: st.id, name: st.name, controls: [], onName: (name) => change(i, { name }), ...(own && { options: lib.on.map((m) => ({ id: m.id, label: m.label, icon: m.icon })), pills: picks(st), onPill: (id, yes) => change(i, { mods: yes ? [...picks(st), id] : picks(st).filter((k) => k !== id) }), effect: picks(st).length ? rule.effect(picks(st).map((id) => lib.on.find((m) => m.id === id).label)) : 'Adds nothing. This stage is the dice alone.' }) })) },
      ...(warn ? [{ ...warn, pad: true }] : []),
      { t: 'settings', gap: true, rows: [
        family === 'under' ? row('Stage results', '', { chip: 'Averaged' }, { text: 'Lower is better here, so adding rolls together would only make it harder. The average roll is compared with the average target.' })
          : row('Stage results', eff.combine === 'avg' ? (list ? 'The average is spent down the list.' : `The average is compared with the ${noun}.`) : list ? 'The total is spent down the list.' : `The total is compared with the ${noun}.`, { seg: O(['sum', 'Added together'], ['avg', 'Averaged']), value: eff.combine, on: (combine) => set({ combine }) }),
        row('One person, several stages', s.solo === 'no' ? `It always takes ${num(s.stages.length)} people, even when it is optional.` : s.solo === 'dis' ? 'After their first stage, or on every stage if they do it all alone.' : '', { seg: O(['yes', 'Allowed'], ['dis', 'At disadvantage'], ['no', 'Not allowed']), value: s.solo, on: (solo) => set({ solo }) }),
      ] });
  }

  // ---- the list
  const flip = (id, yes) => set({ off: yes ? s.off.filter((k) => k !== id) : [...s.off, id] });
  const ids = subjects.map((r) => r.id);
  const table = card(crafting ? 'Recipes' : 'Components', crafting ? `Turn group checks on or off for each recipe. Chances use what that recipe really needs.` : `Turn group checks on or off for each component you can salvage. ${list ? 'The numbers use its own results.' : 'Chances use what it really needs.'}`,
    { t: 'records', heading: `${crafting ? 'Recipes' : 'Components'} that use group checks`, placeholder: `Search ${thing}s`, nothing: `No ${thing}s ${crafting ? 'yet' : 'can be salvaged yet'}`, onFlip: flip, onAll: (yes, shown) => set({ off: yes ? s.off.filter((k) => !shown.includes(k)) : [...new Set([...s.off, ...shown.filter((k) => ids.includes(k))])] }),
      columns: [{ key: 'name', label: crafting ? 'Recipe' : 'Component', rowHeader: true }, { key: 'dc', label: list && !crafting ? 'Results' : family === 'over' ? 'DC' : 'Needs' }, { key: 'a', label: `${list && !crafting ? 'Average' : 'Fails'}: ${labels[0].toLowerCase()}` }, { key: 'b', label: `${list && !crafting ? 'Average' : 'Fails'}: ${labels[1].toLowerCase()}` }, { key: 'on', label: 'Group check' }], rows });

  const while_ = card('While it is open', '', { t: 'settings', rows: [
    row('Stays open', 'World time.', { seg: O(['done', 'Until it is finished'], ['time', 'For a set time']), value: s.stay, on: (stay) => set({ stay }) }, ...(s.stay === 'time' ? [{ duration: s.duration, on: (duration) => set({ duration: duration ?? { hours: 1 } }) }] : [])),
    row(crafting ? 'Materials' : 'Item', stages ? `Once a stage is rolled, ${crafting ? 'they are' : 'it is'} used up, even if the group cancels${s.stay === 'time' ? ' or runs out of time' : ''}.` : '', { toggle: s.aside, label: `Set the ${crafting ? 'materials' : 'item'} aside${stages ? ' until the first stage is rolled' : `, and give ${crafting ? 'them' : 'it'} back on cancel`}`, on: (aside) => set({ aside }) }),
  ] });

  const A = mean(known.map((r) => r.A)), B = mean(known.map((r) => r.B));
  const note = !actor ? 'Choose a character in Preview as to see these chances.' : !known.length ? (on.length ? 'The chances for this check can’t be worked out.' : `No ${thing}s have group checks on.`)
    : list && !crafting ? `The average over your ${known.length} ${known.length === 1 ? thing : `${thing}s`} with group checks on, each with its own results. ${stages ? `One person rolls every stage${s.solo === 'dis' ? ' at disadvantage' : ''}. ` : ''}Everyone rolls with ${who}’s modifiers.`
    : `The average over your ${known.length} ${known.length === 1 ? thing : `${thing}s`} with group checks on, each at what it really needs. Everyone rolls with ${who}’s modifiers.`;
  const rail = { title: list && !crafting ? 'Parts recovered' : 'Chance of failing', note: `${on.length} ${on.length === 1 ? thing : `${thing}s`}`, blocks: [...(known.length ? [{ t: 'bars', risk: !(list && !crafting), rows: [{ name: labels[0], percent: Math.round(A * 100) }, { name: labels[1], percent: Math.round(B * 100) }] }] : []), { t: 'text', text: note }] };
  const modifiers = stages && eff.stageMods === 'own' ? [{ t: 'notice', tone: 'info', icon: 'fas fa-list-ol', title: 'Stages choose from this list', detail: `${listOf(s.stages.map((st) => `${st.name} uses ${(st.mods ?? lib.on.map((m) => m.id)).filter((id) => lib.on.some((m) => m.id === id)).length}`))}. The rule below applies to each stage separately.`, action: 'Open Group', onClick: () => open('group') }] : null;
  return { title: 'Group', lead: 'Decide who takes part in this check, and how their rolls become one result.', blocks: [level, roll, table, while_], issues: warn ? 1 : 0, rail, modifiers };
}
