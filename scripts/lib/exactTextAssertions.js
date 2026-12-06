/**
 * The exact-text rule: a test that asserts a whole product sentence word for word breaks the day
 * the copy is reworded, so it asserts a key or a code instead. Product text is a `lang/en.json`
 * value or a string thrown, or passed to a `new ...Error(`, in `src/` or `scripts/`.
 */
import { calledName, parseModule, walkNodes } from '../../tests/helpers/moduleAst.js';

const EQUALITY = new Set([
  'equal',
  'strictEqual',
  'deepEqual',
  'deepStrictEqual',
  'notEqual',
  'notStrictEqual',
]);
const SUBSTRING_CALLS = new Set(['includes', 'startsWith', 'endsWith']);
const MIN_WORDS = 3;

const normalize = (text) => text.replaceAll(/\s+/g, ' ').trim();
const wordCount = (text) => (text.match(/\p{L}+/gu) ?? []).length;

/** The longest literal run of a regex source, read after unescaping and cut at every operator. */
export function longestLiteralRun(source) {
  const runs = [''];
  const cut = () => {
    runs.push('');
  };
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    index += 1;
    if (character === '\\') {
      const next = source[index];
      index += 1;
      if (/[dDwWsSbBnrtfv0-9]/.test(next)) cut();
      else runs[runs.length - 1] += next;
    } else if (character === '[') {
      const close = source.indexOf(']', index);
      if (close === -1) break;
      index = close + 1;
      cut();
    } else if ('()|.*+?^${}'.includes(character)) {
      cut();
    } else {
      runs[runs.length - 1] += character;
    }
  }
  return runs.map(normalize).reduce((best, run) => (run.length > best.length ? run : best), '');
}

/** The literal texts a node spells: a string, template chunks, array elements, a regex's run. */
function textsOf(node) {
  if (!node) return [];
  if (node.type === 'Literal' && typeof node.value === 'string') return [node.value];
  if (node.type === 'Literal' && node.regex) return [longestLiteralRun(node.regex.pattern)];
  if (node.type === 'TemplateLiteral') return node.quasis.map((quasi) => quasi.value.cooked ?? '');
  if (node.type === 'ArrayExpression') return node.elements.flatMap(textsOf);
  if (node.type === 'NewExpression' && node.callee.name === 'RegExp') {
    const [pattern] = node.arguments;
    return pattern?.type === 'Literal' ? [longestLiteralRun(String(pattern.value))] : [];
  }
  return [];
}

function validatorTexts(node) {
  if (node?.type !== 'ObjectExpression') return textsOf(node);
  const message = node.properties.find((p) => (p.key?.name ?? p.key?.value) === 'message');
  return textsOf(message?.value);
}

function assertMethod(node) {
  const { callee } = node;
  if (node.type !== 'CallExpression' || callee.type !== 'MemberExpression' || callee.computed) {
    return null;
  }
  const object = callee.object.type === 'MemberExpression' ? callee.object.object : callee.object;
  return object.name === 'assert' ? callee.property.name : null;
}

/** The expected texts one assert call states, by the positions the rule reads. */
function expectedTexts(call, method) {
  const [first, second] = call.arguments;
  if (EQUALITY.has(method)) return [...textsOf(first), ...textsOf(second)];
  if (method === 'match' || method === 'doesNotMatch') return textsOf(second);
  if (method === 'throws' || method === 'rejects') return validatorTexts(second);
  if (method !== 'ok') return [];
  return [...walkNodes(first)].flatMap((node) =>
    SUBSTRING_CALLS.has(calledName(node)) ? textsOf(node.arguments[0]) : []
  );
}

/** `{ chunks }`: the literal pieces of a product sentence, with each wildcard between two. */
const sentence = (pieces) => ({ chunks: pieces.map(normalize).filter(Boolean) });

function* stringsOf(value) {
  if (typeof value === 'string') yield value;
  else if (value && typeof value === 'object')
    for (const inner of Object.values(value)) yield* stringsOf(inner);
}

/** Every thrown or `new ...Error(` literal in one module, `${...}` as a wildcard. */
function thrownOperand(node) {
  if (node.type === 'ThrowStatement') return node.argument;
  const isError =
    node.type === 'NewExpression' &&
    (node.callee.name ?? node.callee.property?.name ?? '').endsWith('Error');
  return isError ? node.arguments[0] : null;
}

function thrownSentences(text) {
  const out = [];
  for (const node of walkNodes(parseModule(text).ast)) {
    const operand = thrownOperand(node);
    if (operand?.type === 'Literal' && typeof operand.value === 'string')
      out.push(sentence([operand.value]));
    if (operand?.type === 'TemplateLiteral')
      out.push(sentence(operand.quasis.map((q) => q.value.cooked ?? '')));
  }
  return out;
}

const isModuleFile = (file) => file.endsWith('.js') || file.endsWith('.mjs');
const isProductModule = (file) =>
  (file.startsWith('src/') || file.startsWith('scripts/')) && isModuleFile(file);

/**
 * The product sentences of a `{ path: text }` corpus: `lang/en.json` values (a `{placeholder}` is a
 * wildcard) and the literals `src/` and `scripts/` modules throw.
 */
/** The literal runs of a localized value around its `{slot}` placeholders. */
function splitPlaceholders(value) {
  const parts = [];
  let from = 0;
  let open = value.indexOf('{');
  while (open !== -1) {
    const close = value.indexOf('}', open);
    if (close === -1) break;
    parts.push(value.slice(from, open));
    from = close + 1;
    open = value.indexOf('{', from);
  }
  parts.push(value.slice(from));
  return parts;
}

export function readProductText(corpus) {
  const out = [];
  const lang = corpus['lang/en.json'];
  if (lang)
    for (const value of stringsOf(JSON.parse(lang))) out.push(sentence(splitPlaceholders(value)));
  for (const [file, text] of Object.entries(corpus)) {
    const isProduct = isProductModule(file);
    if (isProduct && /Error\(|throw/.test(text)) out.push(...thrownSentences(text));
  }
  return indexProduct(
    out.filter(
      (entry) =>
        wordCount(entry.chunks.join(' ')) >= MIN_WORDS ||
        entry.chunks.some((c) => wordCount(c) >= MIN_WORDS)
    )
  );
}

const wordsOf = (text) => new Set(text.toLowerCase().match(/\p{L}+/gu));
/** A posting list longer than this names a stop word, which cannot tell sentences apart. */
const STOP_POSTINGS = 2000;

/**
 * Index the sentences by word, so `matching(expected)` returns only those sharing at least
 * {@link MIN_WORDS} of its words, the least any match needs.
 */
function indexProduct(entries) {
  const postings = new Map();
  for (const [id, entry] of entries.entries()) {
    for (const word of wordsOf(entry.chunks.join(' '))) {
      if (!postings.has(word)) postings.set(word, []);
      postings.get(word).push(id);
    }
  }
  return {
    matching(expected) {
      const words = [...wordsOf(expected)].filter((word) => {
        const size = postings.get(word)?.length ?? 0;
        return size > 0 && size <= STOP_POSTINGS;
      });
      if (words.length === 0) return [];
      const shared = new Map();
      for (const word of words) {
        for (const id of postings.get(word)) shared.set(id, (shared.get(id) ?? 0) + 1);
      }
      const need = Math.min(MIN_WORDS, words.length);
      return [...shared].filter(([, count]) => count >= need).map(([id]) => entries[id]);
    },
  };
}

/** The words of the longest prefix of `chunk` that `rest` ends with: a wildcard's trailing text. */
function tailWords(rest, chunk) {
  const prefixes = [...chunk].map((_, n) => chunk.slice(0, n + 1));
  return wordCount(prefixes.findLast((candidate) => rest.endsWith(candidate)) ?? '');
}

/** Whether `expected`, starting with `head` of chunk `first`, runs on through the later chunks. */
function spansFrom(expected, chunks, first, head) {
  let at = head.length;
  let words = wordCount(head);
  for (let next = first + 1; next < chunks.length; next += 1) {
    const found = expected.indexOf(chunks[next], at);
    if (found === -1) return words + tailWords(expected.slice(at), chunks[next]) >= MIN_WORDS;
    at = found + chunks[next].length;
    words += wordCount(chunks[next]);
    if (words >= MIN_WORDS && (next < chunks.length - 1 || at === expected.length)) return true;
  }
  return false;
}

/** Whether `expected` starts partway into a chunk and runs on through the wildcards after it. */
function spansWildcard(expected, chunks) {
  for (let first = 0; first < chunks.length - 1; first += 1) {
    for (let cut = 0; cut <= chunks[first].length; cut += 1) {
      const head = chunks[first].slice(cut);
      if (expected.startsWith(head) && spansFrom(expected, chunks, first, head)) return true;
    }
  }
  return false;
}

/** Whether `expected` is a segment of one chunk, spans a wildcard, or holds a whole sentence. */
function matchesProduct(expected, { chunks }) {
  if (chunks.some((chunk) => chunk.includes(expected))) return true;
  if (spansWildcard(expected, chunks)) return true;
  if (wordCount(chunks.join(' ')) < MIN_WORDS) return false;
  let from = 0;
  for (const chunk of chunks) {
    const at = expected.indexOf(chunk, from);
    if (at === -1) return false;
    from = at + chunk.length;
  }
  return true;
}

/** Strings a test spells outside any assert call, read from tokens: its own inputs and data. */
function inputTexts(tokens, calls) {
  const out = [];
  for (const { type, value, range } of tokens) {
    if (type !== 'String' && type !== 'Template') continue;
    if (calls.some((call) => range[0] >= call.range[0] && range[1] <= call.range[1])) continue;
    out.push(normalize(unescapeRaw(value.slice(1, -1))));
  }
  return out;
}

/** Cooks the common escapes of raw token text so it compares with a cooked expectation. */
function unescapeRaw(text) {
  return text.replaceAll(/\\([nt])/g, ' ').replaceAll(/\\(['"`\\])/g, '$1');
}

/**
 * The exact-text hits of one `tests/` module: `{ file, line, shape: 'exact-text', excerpt }`.
 *
 * @param {string} file Repo-relative path; anything outside `tests/` reads nothing.
 * @param {string} text The module's text.
 * @param {{ matching: Function }} product The indexed sentences from {@link readProductText}.
 */
export function exactTextHits(file, text, product) {
  if (!file.startsWith('tests/') || !isModuleFile(file) || !/\bassert\b/.test(text)) return [];
  const { ast } = parseModule(text);
  const calls = [];
  for (const node of walkNodes(ast)) if (assertMethod(node)) calls.push(node);
  const inputs = inputTexts(ast.tokens, calls);
  const hits = [];
  for (const call of calls) {
    const method = assertMethod(call);
    for (const raw of expectedTexts(call, method)) {
      const expected = normalize(raw);
      if (wordCount(expected) < MIN_WORDS || inputs.some((input) => input.includes(expected)))
        continue;
      if (product.matching(expected).every((entry) => !matchesProduct(expected, entry))) continue;
      hits.push({
        file,
        line: call.loc.start.line,
        shape: 'exact-text',
        excerpt: expected.slice(0, 100),
      });
    }
  }
  return hits;
}
