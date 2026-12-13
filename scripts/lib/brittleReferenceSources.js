/**
 * Turns one file into the text segments the brittle-reference shapes read: `{ file, line, context,
 * text }`. The context says what kind of text a segment is (`comment`, `title`, `message`, `prose`
 * or `string`) so a citation is told apart from data. A test string that is neither a title nor an
 * assertion message, and every JSON fixture under `tests/`, yields no segment.
 */
import postcss from 'postcss-scss';
import { parse } from 'svelte/compiler';

import { parseModule, walkNodes } from '../../tests/helpers/moduleAst.js';

/** The extensions the guard reads. */
export const REFERENCE_EXTENSIONS = Object.freeze([
  '.js',
  '.mjs',
  '.cjs',
  '.svelte',
  '.css',
  '.scss',
  '.json',
  '.html',
  '.md',
]);

const SKIPPED_KEYS = new Set(['expression', 'metadata', 'name_loc']);
const TITLE_FUNCTIONS = new Set(['test', 'it', 'describe', 'suite']);
const TITLE_MODIFIERS = new Set(['skip', 'only', 'todo']);
/** How many arguments an `assert` method takes before its message. */
const ASSERT_ARITY = { fail: 0, ok: 1, ifError: 1, throws: 2, rejects: 2, doesNotThrow: 2 };
const DEFAULT_ARITY = 2;

const segment = (file, line, context, text) => ({ file, line, context, text });

/** The 1-based line of each offset in `text`, looked up by binary search. */
function lineLocator(text) {
  const starts = [0];
  for (let index = text.indexOf('\n'); index !== -1; index = text.indexOf('\n', index + 1)) {
    starts.push(index + 1);
  }
  return (offset) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid] <= offset) low = mid;
      else high = mid - 1;
    }
    return low + 1;
  };
}

/** Joins runs of consecutive line comments into one block, so a wrapped citation reads whole. */
function joinLineComments(comments) {
  const blocks = [];
  let open = null;
  for (const comment of comments) {
    if (open && comment.isLine && comment.start === open.end + 1) {
      open.text += `\n${comment.text}`;
      open.end = comment.end;
    } else {
      open = { ...comment };
      blocks.push(open);
    }
    if (!comment.isLine) open = null;
  }
  return blocks;
}

function commentSegments(file, comments, base) {
  return joinLineComments(comments).map((block) =>
    segment(file, block.start + base, 'comment', block.text)
  );
}

const literalTexts = (node) => {
  if (node?.type === 'Literal' && typeof node.value === 'string') return [[node.value, node]];
  if (node?.type === 'TemplateLiteral') return node.quasis.map((q) => [q.value.cooked ?? '', q]);
  return [];
};

function assertMethod(node) {
  if (node.type !== 'CallExpression') return null;
  const { callee } = node;
  if (callee.type === 'Identifier') return callee.name === 'assert' ? 'ok' : null;
  if (callee.type !== 'MemberExpression' || callee.computed) return null;
  const object = callee.object.type === 'MemberExpression' ? callee.object.object : callee.object;
  return object.type === 'Identifier' && object.name === 'assert' ? callee.property.name : null;
}

function isTitleCall(node) {
  if (node.type !== 'CallExpression') return false;
  const { callee } = node;
  if (callee.type === 'Identifier') return TITLE_FUNCTIONS.has(callee.name);
  if (callee.type !== 'MemberExpression' || callee.computed) return false;
  const { object, property } = callee;
  if (object.type !== 'Identifier') return false;
  if (property.name === 'test' && object.name === 't') return true;
  return TITLE_FUNCTIONS.has(object.name) && TITLE_MODIFIERS.has(property.name);
}

/**
 * Every string literal and template chunk, read from the token stream: a walk of the whole tree
 * costs more than the parse for modules that need no structure.
 */
function tokenStrings(file, tokens, base) {
  const out = [];
  for (const { type, value, loc } of tokens) {
    if (type === 'String')
      out.push(segment(file, loc.start.line + base, 'string', value.slice(1, -1)));
    else if (type === 'Template') {
      const chunk = value.slice(1, value.endsWith('${') ? -2 : -1);
      out.push(segment(file, loc.start.line + base, 'string', chunk));
    }
  }
  return out;
}

/** The segments of one JS module; `base` shifts line numbers for script blocks inside a host file. */
function jsSegments(file, text, { isTest, base = 0 }) {
  const { ast } = parseModule(text);
  const out = commentSegments(
    file,
    ast.comments.map((c) => ({
      isLine: c.type === 'Line',
      start: c.loc.start.line,
      end: c.loc.end.line,
      text: c.value,
    })),
    base
  );
  const add = (context, node) => {
    for (const [index, [value, at]] of literalTexts(node).entries()) {
      const found = segment(file, at.loc.start.line + base, context, value);
      out.push(index === 0 ? found : { ...found, lead: false });
    }
  };
  if (!isTest) return [...out, ...tokenStrings(file, ast.tokens, base)];
  for (const node of walkNodes(ast)) {
    if (isTitleCall(node)) add('title', node.arguments[0]);
    const method = assertMethod(node);
    if (method === null) continue;
    for (const argument of node.arguments.slice(ASSERT_ARITY[method] ?? DEFAULT_ARITY)) {
      add('message', argument);
    }
  }
  return out;
}

/** CSS, SCSS and `<style>` text through `postcss-scss`: comments and declaration strings. */
function cssSegments(file, text, base = 0) {
  const comments = [];
  const out = [];
  postcss.parse(text).walk((node) => {
    const line = node.source.start.line;
    if (node.type === 'comment') {
      const blanks = node.raws.inline ? '' : (node.raws.left ?? '');
      comments.push({
        isLine: Boolean(node.raws.inline),
        start: line + (blanks.match(/\n/g)?.length ?? 0),
        end: node.source.end?.line ?? line,
        text: node.text,
      });
    } else if (node.type === 'decl') {
      for (const quoted of node.value.matchAll(/"([^"]*)"|'([^']*)'/g)) {
        out.push(segment(file, line + base, 'string', quoted[1] ?? quoted[2]));
      }
    }
  });
  return [...commentSegments(file, comments, base), ...out];
}

/** The quoted attribute values of one tag's text, as `string` segments. */
function attributeSegments(file, tag, line) {
  const out = [];
  for (const match of tag.matchAll(/=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const before = tag.slice(0, match.index);
    out.push(
      segment(file, line + (before.match(/\n/g)?.length ?? 0), 'string', match[1] ?? match[2])
    );
  }
  return out;
}

const TAG_BODY = `(?:"[^"]*"|'[^']*'|[^>"'])*`;
const HTML_COMMENT = String.raw`<!--([\s\S]*?)-->`;
const HTML_RAW_TEXT = String.raw`<(script|style)\b(${TAG_BODY})>([\s\S]*?)<\/\2\s*>`;
const HTML_TAG = String.raw`<\/?[A-Za-z]${TAG_BODY}>`;
const HTML_TOKEN = new RegExp(`${HTML_COMMENT}|${HTML_RAW_TEXT}|${HTML_TAG}`, 'g');

/** The script types that hold JS; anything else, such as JSON data, is not read. */
const SCRIPT_TYPE = /javascript|ecmascript|^module$/i;

function htmlSegments(file, text, isTest) {
  const lineOf = lineLocator(text);
  const out = [];
  const prose = (from, to) => {
    if (text.slice(from, to).trim())
      out.push(segment(file, lineOf(from), 'prose', text.slice(from, to)));
  };
  let cursor = 0;
  for (const token of text.matchAll(HTML_TOKEN)) {
    prose(cursor, token.index);
    cursor = token.index + token[0].length;
    const line = lineOf(token.index);
    if (token[1] !== undefined) {
      out.push(segment(file, line, 'comment', token[1]));
    } else if (token[2]) {
      out.push(...attributeSegments(file, token[3], line));
      const isScript = token[2] === 'script';
      const type = /\btype\s*=\s*["']?([^"'\s>]*)/i.exec(token[3])?.[1];
      if (isScript && type && !SCRIPT_TYPE.test(type)) continue;
      const body = lineOf(token.index + token[2].length + token[3].length + 2) - 1;
      out.push(
        ...(isScript
          ? jsSegments(file, token[4], { isTest, base: body })
          : cssSegments(file, token[4], body))
      );
    } else {
      out.push(...attributeSegments(file, token[0], line));
    }
  }
  prose(cursor, text.length);
  return out;
}

/**
 * Splits one line into its prose, with each code span blanked to spaces, and the span texts. A span
 * opens at a run of backticks and closes at the next run of the same length; the runs are paired in
 * one pass from the right, so a long line of backticks cannot cost more than linear time.
 */
function splitCodeSpans(raw) {
  const runs = [...raw.matchAll(/`+/g)].map((run) => ({
    start: run.index,
    end: run.index + run[0].length,
  }));
  const next = Array.from({ length: runs.length });
  const seen = new Map();
  for (let at = runs.length - 1; at >= 0; at -= 1) {
    const size = runs[at].end - runs[at].start;
    next[at] = seen.get(size);
    seen.set(size, at);
  }
  const parts = [];
  const spans = [];
  let cursor = 0;
  let at = 0;
  while (at < runs.length) {
    const close = next[at];
    if (close === undefined) {
      at += 1;
      continue;
    }
    spans.push(raw.slice(runs[at].end, runs[close].start));
    parts.push(raw.slice(cursor, runs[at].start), ' '.repeat(runs[close].end - runs[at].start));
    cursor = runs[close].end;
    at = close + 1;
  }
  parts.push(raw.slice(cursor));
  return { prose: parts.join(''), spans };
}

/** Markdown: code spans and fences are `string`, everything else is `prose` joined per paragraph. */
function markdownSegments(file, text) {
  const out = [];
  let paragraph = null;
  let fence = null;
  const flush = () => {
    if (paragraph) out.push(segment(file, paragraph.line, 'prose', paragraph.lines.join('\n')));
    paragraph = null;
  };
  for (const [index, raw] of text.split('\n').entries()) {
    const line = index + 1;
    const marker = /^\s*(```+|~~~+)/.exec(raw)?.[1];
    if (fence) {
      if (marker?.startsWith(fence.marker[0]) && marker.length >= fence.marker.length) fence = null;
      else out.push(segment(file, line, 'string', raw));
      continue;
    }
    if (marker) {
      flush();
      fence = { marker };
      continue;
    }
    if (!raw.trim()) {
      flush();
      continue;
    }
    const { prose, spans } = splitCodeSpans(raw);
    for (const inner of spans) out.push(segment(file, line, 'string', inner));
    paragraph ??= { line, lines: [] };
    paragraph.lines.push(prose);
  }
  flush();
  return out;
}

/** JSON string values (never keys), each with the line it starts on. */
function jsonSegments(file, text) {
  const lineOf = lineLocator(text);
  const out = [];
  for (const token of text.matchAll(/("(?:[^"\\\n]|\\.)*")(\s*:)?/g)) {
    if (!token[2]) out.push(segment(file, lineOf(token.index), 'string', JSON.parse(token[1])));
  }
  return out;
}

const scriptBody = (text, node) => {
  const from = text.indexOf('>', node.start) + 1;
  return [from, text.lastIndexOf('</script', node.end)];
};

/** Template comments, text and attribute values, then the script and style blocks. */
function svelteSegments(file, text, isTest) {
  const ast = parse(text, { modern: true });
  const lineOf = lineLocator(text);
  const out = [];
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child);
      return;
    }
    if (node.type === 'Comment') {
      out.push(segment(file, lineOf(node.start), 'comment', node.data));
    } else if (node.type === 'Text' && node.data.trim()) {
      out.push(segment(file, lineOf(node.start), 'string', node.data));
    }
    for (const [key, value] of Object.entries(node)) {
      if (SKIPPED_KEYS.has(key)) continue;
      visit(value);
    }
  };
  visit(ast.fragment);
  for (const script of [ast.module, ast.instance]) {
    if (!script) continue;
    const [from, to] = scriptBody(text, script);
    out.push(...jsSegments(file, text.slice(from, to), { isTest, base: lineOf(from) - 1 }));
  }
  if (ast.css) {
    const { start, end } = ast.css.content;
    out.push(...cssSegments(file, text.slice(start, end), lineOf(start) - 1));
  }
  return out;
}

const READERS = {
  '.js': (file, text, isTest) => jsSegments(file, text, { isTest }),
  '.svelte': svelteSegments,
  '.css': (file, text) => cssSegments(file, text),
  '.json': (file, text, isTest) => (isTest ? [] : jsonSegments(file, text)),
  '.html': htmlSegments,
  '.md': (file, text) => markdownSegments(file, text),
};
READERS['.mjs'] = READERS['.js'];
READERS['.cjs'] = READERS['.js'];
READERS['.scss'] = READERS['.css'];

/**
 * Every text segment of one file, by the reader its extension selects.
 *
 * @param {string} file Repo-relative path; a `tests/` path reads titles and messages only.
 * @param {string} text The file's text.
 * @returns {{ file: string, line: number, context: string, text: string }[]} The segments.
 */
export function segmentsOf(file, text) {
  const extension = file.slice(file.lastIndexOf('.'));
  const read = READERS[extension];
  if (!read) return [];
  try {
    return read(file, text, file.startsWith('tests/'));
  } catch (error) {
    throw new Error(`cannot read ${file} for brittle references: ${error.message}`, {
      cause: error,
    });
  }
}
