/**
 * The shapes of a brittle reference (an issue or PR citation, a line reference, a review-record
 * label), which contexts read which shapes, the allowed IDs and phases a repo declares, and the
 * prefilter that spares most files from a parse. Every pattern is a source string, so the prefilter
 * is the union of the very sources the shapes run.
 */
import { parseModule, walkNodes } from '../../tests/helpers/moduleAst.js';

import { segmentsOf } from './brittleReferenceSources.js';

/** Whitespace, including a line break and the comment leader a wrapped comment line starts with. */
const W = String.raw`\s+(?:(?:\/\/|\*+|#|<!--)\s*)?`;
const LIST_JOIN = String.raw`(?:\s*,\s*(?:and\s+)?|\s+and\s+)`;
const EXTENSIONS = 'js|mjs|cjs|svelte|css|scss|json|html|ts|yml';
const PREFIXES = 'AD|MA|QE|DN|UX';
const HEX_TOKEN = '(?![0-9A-Fa-f]*[A-Fa-f])';

/** Reading classes: `words` shapes never occur as data, so every context reads them. */
const WORDS = ['comment', 'title', 'message', 'prose', 'string'];
const TEXT = ['comment', 'title', 'message', 'prose'];

const NOT_DICE = new Set(['D10', 'D12', 'D20', 'D100', 'F10', 'F11', 'F12']);
const isRepeatedDigit = (digits) => /^(\d)\1*$/.test(digits);
const isLead = (token, segment, index) =>
  segment.lead !== false && segment.text.slice(0, index).trim() === '';

const shape = (code, source, { flags = 'i', reads = WORDS, accept } = {}) => ({
  code,
  source,
  flags,
  reads,
  accept,
});

const label = (source) =>
  shape('review-label', source, {
    flags: '',
    reads: TEXT,
    accept: (token, { allowed }) => !NOT_DICE.has(token) && !allowed.ids.has(token),
  });

/** Every shape, in the order a hit is reported when two read the same text. */
export const SHAPES = Object.freeze([
  shape(
    'issue-citation',
    String.raw`\bissues?(?:${W}|\s*#)#?\d+(?!\d)(?:${LIST_JOIN}#?\d+(?!\d))*`
  ),
  shape('issue-citation', String.raw`\bissue-\d+(?!\d)`, { reads: TEXT }),
  shape('issue-citation', String.raw`\b(?:PRs?|pull${W}requests?)(?:${W}|\s*#)#?\d+(?!\d)`),
  shape('issue-citation', String.raw`\/(?:issues|pull)\/\d+(?!\d)`),
  shape('issue-citation', String.raw`\b(?:pre|post)-#?\d{3,5}(?!\d)`, { reads: TEXT }),
  shape('issue-citation', String.raw`(?<![\w&/])#\d{4,5}(?!\d)${HEX_TOKEN}`, {
    reads: TEXT,
    accept: (token) => !isRepeatedDigit(token.slice(1)),
  }),
  shape('line-reference', String.raw`\b[\w./-]+\.md:\d+(?!\d)`),
  shape('line-reference', String.raw`\b[\w./-]+\.(?:${EXTENSIONS}):\d+(?!\d)`, { reads: TEXT }),
  shape('line-reference', String.raw`\(:\d+\)`, { reads: TEXT }),
  shape('line-reference', String.raw`\blines?${W}\d+(?!\d)`, { reads: TEXT }),
  shape('line-reference', String.raw`\bproto:\d+`),
  shape('title-issue-lead', String.raw`(?<![\w.])\d{3,5}(?::|\/\d|\s+r\d|\s+[A-Z])`, {
    flags: '',
    reads: ['title'],
    accept: isLead,
  }),
  label(String.raw`(?<![\w#])(?:${PREFIXES})\d{1,3}[a-h]?(?!\w)`),
  label(String.raw`(?<![\w#])[AMFCGQRDN](?:\d{2,3}[a-h]?|\d[a-h])(?!\w)`),
  label(String.raw`(?<![\w#])[TD]-\d{3}(?!\w)`),
  shape('review-label', String.raw`\b(?:round|revision)${W}\d+(?!\d)`, { reads: TEXT }),
  shape('review-label', String.raw`\b(?:review|parity)${W}round\b`),
  shape(
    'review-label',
    String.raw`(?<![\w#])(?:${PREFIXES})\s?r\d{1,2}(?!\w)|(?<![\w.#])\d{3,5}\s?r\d{1,2}(?!\w)|\(r\d{1,2}\)`,
    { flags: '', reads: TEXT }
  ),
  shape('review-label', String.raw`\bAC-\d+(?!\d)|\bcriterion${W}\d+(?!\d|\.\d)`),
  shape('review-label', String.raw`\bgap-list${W}rows?\b`),
  shape('review-label', String.raw`\b[Pp]hase${W}(?:\d{1,2}[A-Za-z]?|[A-Z]\d?)(?!\w)`, {
    flags: '',
    reads: TEXT,
    accept: (token, { allowed }) => !allowed.phases.has(token.split(/\s+/).at(-1).toUpperCase()),
  }),
  shape('ruling-citation', String.raw`\brulings?${W}M\d+(?!\d)(?:${LIST_JOIN}M\d+(?!\d))*`),
  shape('ruling-citation', String.raw`\bruled${W}\d{4}-\d{2}-\d{2}`),
  shape('ruling-citation', String.raw`\bmaintainer${W}ruling\b`),
  shape(
    'spec-provenance',
    String.raw`\bmaintainer['’]s${W}(?:parity${W})?ruling\b|\bDriver${W}ruling\b|\bM\d+${W}ruling\b|\bmaintainer${W}feedback\s*:|\(\s*maintainer${W}(?:rulings?|feedback|decision|call|direction|parity)\b`,
    { reads: ['spec'] }
  ),
]);

const COMPILED = SHAPES.map((entry) => ({
  ...entry,
  regex: new RegExp(entry.source, `${entry.flags}g`),
}));

/** A file passes when any shape (or, under `tests/`, an assert call) could match its raw text. */
const PREFILTER = new RegExp(SHAPES.map(({ source }) => `(?:${source})`).join('|'), 'i');
const ASSERT_CALL = /\bassert\b/;

/** Whether `file`'s raw `text` is worth parsing. */
export function passesPrefilter(file, text) {
  return PREFILTER.test(text) || (file.startsWith('tests/') && ASSERT_CALL.test(text));
}

const DECLARED = String.raw`[A-Z]{1,3}-?\d{1,3}[a-z]?`;
const TABLE_ID = new RegExp(String.raw`^\|\s*\x60?(${DECLARED})\x60?\s*\|`, 'u');
const HEADING_ID = new RegExp(String.raw`^#{1,6}\s+(${DECLARED})(?!\w)`, 'u');

/** The IDs a spec declares: the first cell of a table row or the first token of a heading. */
export function declaredIds(specTexts) {
  const ids = new Set();
  for (const text of Object.values(specTexts)) {
    for (const line of text.split('\n')) {
      const found = TABLE_ID.exec(line) ?? HEADING_ID.exec(line);
      if (found) ids.add(found[1]);
    }
  }
  return ids;
}

const PHASE_LITERAL = /^phase-(\d+[a-z]?|[a-z]\d?)$/i;
const isProductCode = (file) =>
  (file.startsWith('src/') || file.startsWith('scripts/')) &&
  (file.endsWith('.js') || file.endsWith('.mjs'));

/** The text of a string literal, or of a template with no expression; otherwise nothing. */
function plainLiteral(node) {
  if (node.type === 'Literal') return typeof node.value === 'string' ? node.value : '';
  const plain = node.type === 'TemplateLiteral' && node.expressions.length === 0;
  return plain ? node.quasis[0].value.cooked : '';
}

/**
 * The phases code declares: a `'phase-<id>'` string literal, or a template of that text with no
 * expression, in a `src/` or `scripts/` JS module of the `{ path: text }` corpus. Only a cheap raw
 * test gates the parse, never the shape prefilter, which is about citations.
 */
export function declaredPhases(corpus) {
  const phases = new Set();
  for (const [file, text] of Object.entries(corpus)) {
    if (!isProductCode(file) || !/phase-/i.test(text)) continue;
    for (const node of walkNodes(parseModule(text).ast)) {
      const id = PHASE_LITERAL.exec(plainLiteral(node))?.[1];
      if (id) phases.add(id.toUpperCase());
    }
  }
  return phases;
}

/**
 * The allowed IDs and phases, read from the repo each run: a declared phase exempts `Phase <id>`
 * and the bare `<id>`.
 */
export function readAllowed({ specTexts, codeTexts }) {
  const phases = declaredPhases(codeTexts);
  return { ids: new Set([...declaredIds(specTexts), ...phases]), phases };
}

const reads = (entry, { file, context }) =>
  entry.reads[0] === 'spec'
    ? context === 'prose' && file.startsWith('openspec/specs/')
    : entry.reads.includes(context);

/** Every hit in one segment, each at its own line: `{ file, line, shape, excerpt }`. */
export function findHits(segment, allowed) {
  const hits = [];
  for (const entry of COMPILED) {
    if (!reads(entry, segment)) continue;
    for (const match of segment.text.matchAll(entry.regex)) {
      if (entry.accept && !entry.accept(match[0], { allowed, ...segment }, match.index)) continue;
      const before = segment.text.slice(0, match.index);
      hits.push({
        file: segment.file,
        line: segment.line + (before.match(/\n/g)?.length ?? 0),
        shape: entry.code,
        excerpt: match[0].replaceAll(/\s+/g, ' ').slice(0, 100),
      });
    }
  }
  return hits;
}

/** One hit per file, line and shape code, in first-seen order. */
export function dedupeHits(hits) {
  const seen = new Set();
  return hits.filter((hit) => {
    const key = `${hit.file}:${hit.line}:${hit.shape}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The hits of one file: prefilter, then read it into segments, then match them. */
export function brittleHitsIn(file, text, allowed) {
  if (!passesPrefilter(file, text)) return [];
  return dedupeHits(segmentsOf(file, text).flatMap((segment) => findHits(segment, allowed)));
}
