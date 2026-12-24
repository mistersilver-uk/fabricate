/**
 * `DOMAIN.md` glossary entries, the iterative-mode entries in `docs/domain/iterative.md`, their
 * notes under `docs/domain/`, and the gate over all of them.
 */
import { endsSentence } from './markdownWraps.js';

/** The file whose glossary entries are the iterative-mode terms moved out of `DOMAIN.md`. */
export const ITERATIVE_FILE = 'docs/domain/iterative.md';

/** The glossary section of `ITERATIVE_FILE`; `DOMAIN.md` carries only a pointer to it. */
export const ITERATIVE_SECTION = 'Iterative Mode Terms';

/** Each glossary section and the notes file its entries link to. */
const SECTION_FILES = {
  'Aggregates and Records': 'docs/domain/records.md',
  'Acquisition, Knowledge, and Resolution Terms': 'docs/domain/terms.md',
  [ITERATIVE_SECTION]: 'docs/domain/terms.md',
};

/**
 * The 1-based row sentences an entry's definition lines stand at, one index per line, for the
 * entries whose lines do not simply lead the row; a rebuilt row puts them back there.
 */
export const DEFINITION_ORDER = {
  'Aggregates and Records': { 'World Defaults': [1, 10] },
  'Acquisition, Knowledge, and Resolution Terms': { 'Section Inheritance': [1, 6] },
};

/** The headings whose moved body is replaced by a one-line pointer into `docs/domain/`. */
export const POINTER_HEADINGS = [
  'Remaining Drift to Track',
  'Research Notes',
  'Current Realm Resolution (Phase 1 shipped)',
  'Gathering Lifecycle',
  ITERATIVE_SECTION,
];

const MAPPING = 'Canonical mapping:';
const SPEC = 'Spec reference:';
const LINK_LINE = /^\[Notes\]\((docs\/domain\/[\w-]+\.md)#([^)\s]+)\)$/u;
const SIBLING_LINK_LINE = /^\[Notes\]\(([\w-]+\.md)#([^)\s]+)\)$/u;
const SIBLING_LINK = /\]\(([\w-]+\.md)(?:#([^)\s]*))?\)/gu;
const DOMAIN_LINK = /\]\((docs\/domain\/[\w-]+\.md)(?:#([^)\s]*))?\)/gu;
const FENCE = /^ {0,3}(`{3,}|~{3,})/u;
const ATX = /^ {0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/u;

/** Every ATX heading outside a fence, as `{ index, level, text }`. */
function headings(markdown) {
  const found = [];
  let fence = null;
  for (const [index, line] of markdown.split('\n').entries()) {
    const opening = FENCE.exec(line)?.[1];
    if (opening && (fence === null || opening.startsWith(fence))) {
      fence = fence === null ? opening[0] : null;
      continue;
    }
    const match = fence === null && ATX.exec(line);
    if (match) found.push({ index, level: match[1].length, text: match[2] });
  }
  return found;
}

/** A heading's anchor as GitHub derives it, before deduplication. */
export function slugify(text) {
  return text
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
    .replaceAll(' ', '-');
}

/** Anchors for `texts` in order, a repeat taking `-1`, `-2` and so on. */
function dedupedSlugs(texts) {
  const seen = new Map();
  return texts.map((text) => {
    const slug = slugify(text);
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    return count === 0 ? slug : `${slug}-${count}`;
  });
}

/** Every heading anchor in `markdown`. */
export function headingSlugs(markdown) {
  return dedupedSlugs(headings(markdown).map(({ text }) => text));
}

const escapePipes = (cell) => cell.replaceAll('|', String.raw`\|`);

/** The `[start, end)` line range of the body under heading `text`, or null when absent. */
function sectionRange(markdown, text, level) {
  const all = headings(markdown);
  const at = all.findIndex((heading) => heading.text === text && heading.level === level);
  if (at === -1) return null;
  const next = all.slice(at + 1).find((heading) => heading.level <= level);
  const end = next ? next.index : markdown.split('\n').length;
  return { start: all[at].index + 1, end };
}

/** The 1-based positions `1..count`. */
const leading = (count) => Array.from({ length: count }, (_, at) => at + 1);

/** A paragraph's cell text with its label stripped. */
const cellOf = (lines, label) => lines.join(' ').slice(label.length).replace(/^ /u, '');

/**
 * The table row an entry and its notes section rebuild to, `|` re-escaped: the entry's sentences
 * sit at the `order` indices when it names them, and lead the notes' otherwise.
 */
function rebuildRow(entry, notes, order) {
  const shown = Array.isArray(order) ? order : leading(entry.definition.length);
  const [picked, rest] = [[...entry.definition], [...notes.rest]];
  const definition = Array.from({ length: picked.length + rest.length }, (_, at) =>
    shown.includes(at + 1) ? picked.shift() : rest.shift()
  );
  const cells = [
    `**${entry.heading}**`,
    definition.join(' '),
    cellOf(notes.mapping, MAPPING),
    cellOf(notes.spec, SPEC),
  ].map(escapePipes);
  return `| ${cells.join(' | ')} |`;
}

/** The part a notes line belongs to: the one its label opens, or `current`. */
function partOf(line, current) {
  if (line.startsWith(MAPPING)) return 'mapping';
  return line.startsWith(SPEC) ? 'spec' : current;
}

/**
 * A notes file's `##` sections, each with the part every paragraph opens in, and its non-blank
 * lines before the first section as `{ index, line }`.
 */
function parseNotes(text) {
  const preamble = [];
  const sections = [];
  let part = 'rest';
  let opens = true;
  for (const [index, line] of text.split('\n').entries()) {
    const heading = /^## (.+)$/u.exec(line);
    if (heading) {
      sections.push({ heading: heading[1], rest: [], mapping: [], spec: [], paragraphs: [] });
      part = 'rest';
    } else if (line !== '' && sections.length === 0) {
      preamble.push({ index, line });
    } else if (line !== '') {
      part = partOf(line, part);
      if (opens) sections.at(-1).paragraphs.push(part);
      sections.at(-1)[part].push(line);
    }
    opens = line === '' || heading !== null;
  }
  return { preamble, sections };
}

/** One `####` entry's parts, with a `problem` naming how its shape is wrong, if it is. */
function parseEntry(lines, heading, section, sibling) {
  const body = lines.slice(heading.index + 1);
  const definition = [];
  let at = 1;
  while (at < body.length && body[at] !== '') definition.push(body[at++]);
  const link = (sibling ? SIBLING_LINK_LINE : LINK_LINE).exec(body[at + 1] ?? '');
  const linkFile = link && (sibling ? `docs/domain/${link[1]}` : link[1]);
  const shaped = link && body[0] === '' && body.slice(at + 2).every((line) => line === '');
  return {
    section,
    heading: heading.text,
    definition,
    link: link ? { file: linkFile, anchor: link[2] } : null,
    line: heading.index,
    lastLine: heading.index + at + 2,
    problem: shaped ? null : `the entry "${heading.text}" is not heading, definition, link line`,
  };
}

/**
 * The `####` entries under each glossary section of `domain` and of the iterative file, in
 * document order. The iterative file's link lines name a sibling (`terms.md#anchor`), which
 * resolves to the `docs/domain/` path every entry's link carries.
 */
function parseEntries(domain, readNote) {
  const iterative = readNote?.(ITERATIVE_FILE) ?? null;
  const sources = [{ text: domain, sibling: false }];
  if (iterative !== null) sources.push({ text: iterative, sibling: true });
  return sources.flatMap(({ text, sibling }) => {
    const lines = text.split('\n');
    return Object.keys(SECTION_FILES).flatMap((section) => {
      const range = sectionRange(text, section, 3);
      if (!range) return [];
      const inside = headings(text).filter(
        ({ index, level }) => level === 4 && index >= range.start && index < range.end
      );
      return inside.map((heading, at) => {
        const end = inside[at + 1]?.index ?? range.end;
        return parseEntry(lines.slice(0, end), heading, section, sibling);
      });
    });
  });
}

/** Every glossary entry of `domain` and the iterative file, as `{ section, heading, ... }`. */
export function glossaryEntries(domain, readNote) {
  return parseEntries(domain, readNote);
}

/**
 * The rebuilt table row for glossary `term`, or null when it has no entry and notes section.
 * `overrides` defaults to the `DEFINITION_ORDER` of the entry's section.
 */
export function termRowText(term, { domain, readNote, overrides }) {
  const entry = parseEntries(domain, readNote).find((candidate) => candidate.heading === term);
  const notes = entry?.link && readNote(entry.link.file);
  const section = notes && parseNotes(notes).sections.find(({ heading }) => heading === term);
  if (!section) return null;
  return rebuildRow(entry, section, (overrides ?? DEFINITION_ORDER[entry.section])?.[term]);
}

/** Code spans removed, so markup inside them is not counted as markup. */
const withoutCode = (line) => line.replaceAll(/(`+)[^`]*?\1/gu, '');
const count = (text, token) => text.split(token).length - 1;

/** Why a definition is not 1–3 complete sentences with balanced inline markup, if it is not. */
function definitionProblems({ heading, definition }) {
  const problems = [];
  if (definition.length === 0 || definition.length > 3) problems.push('is not 1–3 lines');
  if (definition.some((line) => !endsSentence(line))) {
    problems.push('has a line ending mid-sentence');
  }
  const bare = definition.map(withoutCode).join(' ');
  if (count(bare, '**') % 2 !== 0) problems.push('has unbalanced `**`');
  if (count(bare, '(') !== count(bare, ')')) problems.push('has unbalanced parentheses');
  if (count(definition.join(' '), '`') % 2 !== 0) problems.push('has unbalanced backticks');
  return problems.map((problem) => `the definition of "${heading}" ${problem}`);
}

/** The first index where two lists differ, or -1 when they are equal. */
function firstMismatch(left, right) {
  let at = 0;
  while (at < Math.max(left.length, right.length) && left[at] === right[at]) at += 1;
  return at < Math.max(left.length, right.length) ? at : -1;
}

/**
 * Why the entries linking to a notes file and its sections do not map one to one, if they do not.
 * `groups` are the glossary sections sharing the file, as `{ section, entries }`; each group's
 * entries must match, in order, the notes sections no other group owns.
 */
function pairingProblems(file, groups, readNote) {
  const text = readNote(file);
  if (text === null) return [`${file} is missing`];
  const { preamble, sections } = parseNotes(text);
  const notes = sections.map(({ heading }) => heading);
  const owned = groups.map(({ entries }) => entries.map(({ heading }) => heading));
  const anchors = dedupedSlugs([groups[0].section, ...notes]).slice(1);
  const problems = preamble
    .filter(({ index, line }) => index !== 0 || line !== `# ${groups[0].section}`)
    .map(({ index }) => `${file} line ${index + 1} sits outside any section`);
  for (const [at, { entries }] of groups.entries()) {
    const others = new Set(owned.filter((_, other) => other !== at).flat());
    const mine = notes.filter((heading) => !others.has(heading));
    const mismatch = firstMismatch(mine, owned[at]);
    if (mismatch !== -1) {
      problems.push(
        `${file} section ${mismatch + 1} is "${mine[mismatch]}" where the entry is "${owned[at][mismatch]}"`
      );
    }
    for (const { heading, link } of entries) {
      const anchor = anchors[notes.indexOf(heading)];
      if (link && (link.file !== file || link.anchor !== anchor)) {
        problems.push(`the link line of "${heading}" must be ${file}#${anchor}`);
      }
    }
  }
  return [...problems, ...shapeProblems(file, sections)];
}

/** Why a notes section is not notes, then one mapping paragraph, then one spec paragraph. */
function shapeProblems(file, sections) {
  const shaped = ({ paragraphs }) =>
    paragraphs.filter((part) => part !== 'rest').join(' ') === 'mapping spec';
  return sections
    .filter((section) => !shaped(section))
    .map(
      ({ heading }) =>
        `${file} section "${heading}" is not notes, then one "${MAPPING}" paragraph, ` +
        `then one "${SPEC}" paragraph`
    );
}

/** Why `order` names a term with no entry in its section, or not one index per definition line. */
function orderProblems(entries, order) {
  return Object.entries(order).flatMap(([section, terms]) =>
    Object.entries(terms).flatMap(([term, indices]) => {
      const entry = entries.find((one) => one.section === section && one.heading === term);
      if (!entry) return [`the "${section}" order names "${term}", which has no entry`];
      const lines = entry.definition.length;
      if (indices.length === lines) return [];
      return [`the definition order of "${term}" names ${indices.length} lines, not ${lines}`];
    })
  );
}

/** Why a `docs/domain/` link does not resolve to a file and one of its headings, if it does not. */
function linkProblems(domain, readNote, iterative) {
  const links = [...domain.matchAll(DOMAIN_LINK)].map(([, file, anchor]) => ({ file, anchor }));
  for (const [, name, anchor] of (iterative ?? '').matchAll(SIBLING_LINK)) {
    links.push({ file: `docs/domain/${name}`, anchor });
  }
  const problems = [];
  for (const { file, anchor } of links) {
    const text = readNote(file);
    if (text === null) problems.push(`${file} does not exist`);
    else if (anchor !== undefined && !headingSlugs(text).includes(anchor)) {
      problems.push(`${file}#${anchor} names no heading`);
    }
  }
  return problems;
}

/** The pointer lines under each of `POINTER_HEADINGS`, as `{ heading, index, links }`. */
function pointers(domain) {
  const lines = domain.split('\n');
  return POINTER_HEADINGS.flatMap((heading) => {
    const range = [2, 3].map((level) => sectionRange(domain, heading, level)).find(Boolean);
    if (!range) return [];
    return lines
      .map((line, index) => ({ heading, index, links: [...line.matchAll(DOMAIN_LINK)] }))
      .filter(({ index, links }) => index >= range.start && index < range.end && links.length > 0);
  });
}

/** Why the pointers are not one per required heading, one link each, and nowhere else. */
function pointerProblems(domain, required) {
  const found = pointers(domain);
  const problems = POINTER_HEADINGS.flatMap((heading) => {
    const own = found.filter((pointer) => pointer.heading === heading).length;
    const wanted = required.includes(heading) ? 'exactly one' : 'at most one';
    const fits = own === 1 || (own === 0 && wanted === 'at most one');
    return fits ? [] : [`"${heading}" carries ${own} pointers, not ${wanted}`];
  });
  for (const { heading, links } of found) {
    if (links.length !== 1) {
      problems.push(`a pointer under "${heading}" carries ${links.length} links`);
    }
    if (links.some((link) => !link[2])) {
      problems.push(`a pointer under "${heading}" names no anchor`);
    }
    if (heading === ITERATIVE_SECTION && links.some((link) => link[1] !== ITERATIVE_FILE)) {
      problems.push(`the pointer under "${heading}" must target ${ITERATIVE_FILE}`);
    }
  }
  const placed = new Set(found.map(({ index }) => index));
  for (const [index, line] of domain.split('\n').entries()) {
    if (line.includes('](docs/domain/') && !LINK_LINE.test(line) && !placed.has(index)) {
      problems.push(`line ${index + 1} links into docs/domain/ outside any pointer heading`);
    }
  }
  return problems;
}

/** Why a term is defined twice, or an iterative-file entry sits outside its glossary section. */
function placementProblems(entries, iterative) {
  const seen = new Set();
  const problems = [];
  for (const { heading } of entries) {
    if (seen.has(heading)) problems.push(`the entry "${heading}" is defined more than once`);
    seen.add(heading);
  }
  if (iterative !== null) {
    const own = entries.filter(({ section }) => section === ITERATIVE_SECTION).length;
    const all = headings(iterative).filter(({ level }) => level === 4).length;
    if (all !== own) {
      problems.push(`${ITERATIVE_FILE} has ${all - own} entries outside "${ITERATIVE_SECTION}"`);
    }
  }
  return problems;
}

/** Why the entries fall under a per-file floor or under `totalFloor` in all, if they do. */
function floorProblems(entries, floors, totalFloor) {
  const problems = Object.entries(floors).flatMap(([file, floor]) => {
    const linked = entries.filter(({ section }) => SECTION_FILES[section] === file).length;
    return linked < floor ? [`${file} has ${linked} entries, under its floor of ${floor}`] : [];
  });
  if (entries.length < totalFloor) {
    problems.push(`${entries.length} entries in all, under the floor of ${totalFloor}`);
  }
  return problems;
}

/** Every way `DOMAIN.md` and its notes break the glossary contract; `[]` when they do not. */
export function glossaryProblems({
  domain,
  readNote,
  floors = {},
  totalFloor = 0,
  pointerHeadings = [],
  order = {},
}) {
  const entries = parseEntries(domain, readNote);
  const iterative = readNote(ITERATIVE_FILE);
  const problems = entries.flatMap((entry) => [
    ...(entry.problem ? [entry.problem] : []),
    ...definitionProblems(entry),
  ]);
  for (const file of new Set(Object.values(SECTION_FILES))) {
    const groups = Object.keys(SECTION_FILES)
      .filter((section) => SECTION_FILES[section] === file)
      .map((section) => ({
        section,
        entries: entries.filter((entry) => entry.section === section),
      }))
      .filter(({ entries: own }) => own.length > 0);
    if (groups.length > 0) problems.push(...pairingProblems(file, groups, readNote));
  }
  const linkLines =
    domain.split('\n').filter((line) => LINK_LINE.test(line)).length +
    (iterative ?? '').split('\n').filter((line) => SIBLING_LINK_LINE.test(line)).length;
  if (linkLines !== entries.length) {
    problems.push(`${linkLines} link lines for ${entries.length} entries`);
  }
  return [
    ...problems,
    ...placementProblems(entries, iterative),
    ...floorProblems(entries, floors, totalFloor),
    ...linkProblems(domain, readNote, iterative),
    ...pointerProblems(domain, pointerHeadings),
    ...orderProblems(entries, order),
  ];
}
