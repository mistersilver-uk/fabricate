/**
 * Shared workflow-source primitives for the source-contract tests over `.github/workflows/**`.
 */

import assert from 'node:assert/strict';

/**
 * Split a workflow into non-blank, non-comment lines carrying their indentation and source line.
 *
 * @param {string} source The workflow file's contents.
 * @returns {{indent: number, text: string, line: number}[]} One entry per meaningful line.
 */
export function entries(source) {
  return source
    .split(/\r?\n/)
    .map((line, index) => ({
      indent: line.length - line.trimStart().length,
      text: line.trim(),
      line: index,
    }))
    .filter((entry) => entry.text && !entry.text.startsWith('#'));
}

/**
 * The mapping key of an entry's text, or `''` when it carries no `:`.
 * @param {string} text The trimmed line.
 * @returns {string} The key.
 */
export function key(text) {
  const separator = text.indexOf(':');
  return separator < 0 ? '' : text.slice(0, separator);
}

/**
 * The single-line scalar value of an entry's text.
 * @param {string} text The trimmed line.
 * @returns {string} The value, trimmed.
 */
export function value(text) {
  return text.slice(text.indexOf(':') + 1).trim();
}

/**
 * The entries nested under `all[parentIndex]`, i.e. every following entry indented deeper than it.
 * @param {{indent: number}[]} all The entry list.
 * @param {number} parentIndex The parent's index in that list.
 * @returns {{indent: number, text: string, line: number}[]} The nested entries.
 */
export function children(all, parentIndex) {
  const parent = all[parentIndex];
  let end = all.length;
  for (let index = parentIndex + 1; index < all.length; index += 1) {
    if (all[index].indent <= parent.indent) {
      end = index;
      break;
    }
  }
  return all.slice(parentIndex + 1, end);
}

/**
 * The top-level section of a workflow, by name.
 * @param {{indent: number, text: string}[]} all The entry list for a whole workflow.
 * @param {string} name The section name (`on`, `jobs`, `concurrency`, ...).
 * @returns {{indent: number, text: string, line: number}[]} The section's nested entries.
 */
export function section(all, name) {
  const index = all.findIndex((entry) => entry.indent === 0 && key(entry.text) === name);
  assert.notEqual(index, -1, `missing ${name} section`);
  return children(all, index);
}

/**
 * The value of an entry, FOLDING a YAML block scalar when the entry opens one.
 *
 * @param {{indent: number, text: string}[]} all The entry list containing the entry.
 * @param {number} index The entry's index in that list.
 * @returns {string} The scalar value.
 */
export function foldedValue(all, index) {
  const inline = value(all[index].text);
  if (!/^[|>][+-]?$/.test(inline)) return inline;
  const lines = children(all, index).map((entry) => entry.text);
  return inline.startsWith('>') ? lines.join(' ') : lines.join('\n');
}

/**
 * The SHELL BODY of a `run:` at a given raw source line, read from the raw source by indentation.
 * Handles `run: |`, `run: |-`, `run: >`-style block openers and the single-line `run: <command>`
 * form.
 *
 * @param {string} source The workflow file's contents.
 * @param {number} line The zero-based raw line index of the `run:` key.
 * @returns {string} The shell body.
 */
export function runBody(source, line) {
  const lines = source.split(/\r?\n/);
  const raw = lines[line];
  const indent = raw.length - raw.trimStart().length;
  const text = raw.trim().replace(/^-\s+/, '');
  const inline = value(text);
  if (!/^[|>][+-]?$/.test(inline)) return inline;

  const body = [];
  for (let index = line + 1; index < lines.length; index += 1) {
    const candidate = lines[index];
    if (candidate.trim() === '') {
      body.push('');
      continue;
    }
    if (candidate.length - candidate.trimStart().length <= indent) break;
    body.push(candidate);
  }
  while (body.length > 0 && body[body.length - 1] === '') body.pop();
  return body.join('\n');
}

/**
 * Every same-indent key of a mapping block, as a plain object of folded scalar values.
 * @param {{indent: number, text: string}[]} list The mapping's entries.
 * @returns {Record<string, string>} The mapping.
 */
export function scalars(list) {
  const indent = list.length > 0 ? list[0].indent : 0;
  const mapping = {};
  for (let index = 0; index < list.length; index += 1) {
    if (list[index].indent !== indent) continue;
    const name = key(list[index].text);
    if (name) mapping[name] = foldedValue(list, index);
  }
  return mapping;
}

/**
 * The entries nested under a named key of a mapping block, or `[]` when it has no such key.
 * @param {{indent: number, text: string}[]} list The mapping's entries.
 * @param {string} name The key.
 * @returns {{indent: number, text: string, line: number}[]} The nested entries.
 */
export function nestedEntries(list, name) {
  const indent = list.length > 0 ? list[0].indent : 0;
  const index = list.findIndex((entry) => entry.indent === indent && key(entry.text) === name);
  return index === -1 ? [] : children(list, index);
}

/**
 * Build one step from its entry group.
 * @param {{indent: number, text: string, line: number}[]} group The step's entries.
 * @param {string} source The workflow file's contents.
 * @returns {object} The step.
 */
function buildStep(group, source) {
  const indent = group[0].indent;
  const props = scalars(group);
  const runIndex = group.findIndex((entry) => entry.indent === indent && key(entry.text) === 'run');
  return {
    ...props,
    name: props.name ?? '',
    id: props.id ?? '',
    if: props.if ?? '',
    uses: props.uses ?? '',
    env: scalars(nestedEntries(group, 'env')),
    with: scalars(nestedEntries(group, 'with')),
    run: runIndex === -1 ? '' : runBody(source, group[runIndex].line),
  };
}

/**
 * Split a `steps:` block into one entry group per step, normalising each list item's `- ` prefix
 * away so the item's first key sits at the same indent as its siblings.
 * @param {{indent: number, text: string, line: number}[]} body The `steps:` block's entries.
 * @param {string} source The workflow file's contents.
 * @returns {object[]} The steps, in declaration order.
 */
function buildSteps(body, source) {
  if (body.length === 0) return [];
  const itemIndent = body[0].indent;
  const groups = [];
  let current = null;
  for (const entry of body) {
    if (entry.indent === itemIndent && entry.text.startsWith('- ')) {
      current = [{ indent: itemIndent + 2, text: entry.text.slice(2).trim(), line: entry.line }];
      groups.push(current);
      continue;
    }
    if (current) current.push(entry);
  }
  return groups.map((group) => buildStep(group, source));
}

/**
 * Every job of a workflow, indexed by name, with its `if:`, its `with:`/`secrets:`/`permissions:`
 * mappings, and its ordered `steps:`.
 *
 * @param {string} source The workflow file's contents.
 * @returns {Record<string, object>} The jobs.
 */
export function parseJobs(source) {
  const all = entries(source);
  const jobEntries = section(all, 'jobs');
  const jobs = {};
  for (let index = 0; index < jobEntries.length; index += 1) {
    const entry = jobEntries[index];
    if (entry.indent !== 2) continue;
    const body = children(jobEntries, index);
    const props = scalars(body);
    const stepsBody = nestedEntries(body, 'steps');
    jobs[key(entry.text)] = {
      ...props,
      if: props.if ?? '',
      uses: props.uses ?? '',
      needs: props.needs ?? '',
      with: scalars(nestedEntries(body, 'with')),
      secrets: scalars(nestedEntries(body, 'secrets')),
      permissions: scalars(nestedEntries(body, 'permissions')),
      concurrency: scalars(nestedEntries(body, 'concurrency')),
      steps: buildSteps(stepsBody, source),
    };
  }
  return jobs;
}

/**
 * The ordered `runs.steps` of a composite action, built exactly as a workflow job's steps are.
 *
 * @param {string} source The `action.yml` file's contents.
 * @returns {object[]} The steps, in declaration order.
 */
export function parseActionSteps(source) {
  return buildSteps(nestedEntries(section(entries(source), 'runs'), 'steps'), source);
}

/**
 * Strip a surrounding `${{ ... }}` wrapper from a workflow expression, if present.
 * @param {string} expression The raw `if:` value.
 * @returns {string} The bare expression.
 */
export function unwrap(expression) {
  const match = expression.trim().match(/^\$\{\{(.*)\}\}$/s);
  return (match ? match[1] : expression).trim();
}

/** The expression tokens, tried in order: whitespace, operators, quoted literals and context paths. */
const TOKEN_PATTERNS = [
  ['space', /^\s+/],
  ['operator', /^(?:&&|\|\||==|!=|!|\(|\)|,)/],
  ['literal', /^'(?:[^'\\]|\\.)*'/],
  ['path', /^[A-Za-z_][A-Za-z0-9_.*-]*/],
];

/**
 * Tokenize a GitHub Actions expression.
 *
 * @param {string} expression The bare expression.
 * @returns {{type: string, value: string}[]} The tokens.
 */
export function tokenize(expression) {
  const result = [];
  let source = expression.trim();
  while (source) {
    const [kind, match] =
      TOKEN_PATTERNS.map(([name, pattern]) => [name, source.match(pattern)]).find(
        ([, found]) => found
      ) ?? [];
    assert.ok(match, `unsupported workflow expression near: ${source}`);
    source = source.slice(match[0].length);
    if (kind === 'operator') result.push({ type: match[0], value: match[0] });
    if (kind === 'literal') result.push({ type: 'literal', value: match[0].slice(1, -1) });
    if (kind === 'path') result.push({ type: 'path', value: match[0] });
  }
  return result;
}

/** A context path, where a `*` segment is an object filter over every value at that level. */
function resolvePath(path, context) {
  let current = context;
  let filtered = false;
  for (const segment of path.split('.')) {
    if (segment === '*') {
      const sources = filtered ? current : [current];
      current = sources.flatMap((item) => Object.values(item ?? {}));
      filtered = true;
    } else {
      current = filtered ? current.map((item) => item?.[segment]) : current?.[segment];
    }
  }
  return current;
}

/**
 * The job-level status functions, judged from `context.needs` results and `context.cancelled`
 * (whether the workflow run was cancelled); `contains` takes a string or an object filter.
 */
const FUNCTIONS = Object.freeze({
  always: () => true,
  cancelled: (context) => context.cancelled === true,
  success: (context) =>
    context.cancelled !== true &&
    Object.values(context.needs ?? {}).every((need) => need?.result === 'success'),
  failure: (context) =>
    Object.values(context.needs ?? {}).some((need) => need?.result === 'failure'),
  contains: (_context, haystack, needle) =>
    Array.isArray(haystack)
      ? haystack.some((item) => String(item).toLowerCase() === String(needle).toLowerCase())
      : String(haystack ?? '')
          .toLowerCase()
          .includes(String(needle).toLowerCase()),
});

/**
 * Evaluate a GitHub Actions expression against a context object.
 *
 * @param {string} expression The bare expression.
 * @param {object} context The evaluation context (`inputs`, `steps`, `github`, `needs`, ...), plus
 *   `cancelled: true` when the run the job belongs to was cancelled.
 * @returns {unknown} The result.
 */
export function evaluate(expression, context) {
  const tokens = tokenize(expression);
  let position = 0;
  const take = (type) => tokens[position]?.type === type && tokens[position++];
  const call = (name) => {
    assert.ok(Object.hasOwn(FUNCTIONS, name), `unsupported workflow function: ${name}()`);
    const args = [];
    while (!take(')')) {
      if (args.length > 0) assert.ok(take(','), `missing comma in ${name}()`);
      args.push(or());
    }
    return FUNCTIONS[name](context, ...args);
  };
  const primary = () => {
    if (take('(')) {
      const nested = or();
      assert.ok(take(')'), 'missing closing parenthesis');
      return nested;
    }
    const token = tokens[position++];
    assert.ok(token, 'missing expression value');
    if (token.type === 'literal') return token.value;
    assert.equal(token.type, 'path');
    if (take('(')) return call(token.value);
    return resolvePath(token.value, context);
  };
  const unary = () => (take('!') ? !unary() : primary());
  const equality = () => {
    let current = unary();
    while (tokens[position]?.type === '==' || tokens[position]?.type === '!=') {
      const operator = tokens[position++].type;
      const right = unary();
      current = operator === '==' ? current === right : current !== right;
    }
    return current;
  };
  const and = () => {
    let current = equality();
    while (take('&&')) {
      const right = equality();
      current = current && right;
    }
    return current;
  };
  const or = () => {
    let current = and();
    while (take('||')) {
      const right = and();
      current = current || right;
    }
    return current;
  };
  const result = or();
  assert.equal(position, tokens.length, 'unexpected trailing workflow expression tokens');
  return result;
}

const unquote = (item) => item.trim().replaceAll(/^['"]|['"]$/g, '');

/** The `on.push.branches` block-sequence items, or `[]` when the workflow has no push trigger. */
function pushBranches(on) {
  const branches = nestedEntries(nestedEntries(on, 'push'), 'branches');
  return branches
    .filter((entry) => entry.text.startsWith('- '))
    .map((entry) => unquote(entry.text.slice(2)));
}

/**
 * A workflow's `pull_request` types, push branches, top-level concurrency and jobs.
 *
 * @param {string} source The workflow file's contents.
 * @returns {{types: string[], pushBranches: string[], group: string, concurrency: object, jobs: object}} The workflow.
 */
export function parseWorkflow(source) {
  const all = entries(source);
  const on = section(all, 'on');
  const pullRequest = nestedEntries(on, 'pull_request');
  const typesEntry = pullRequest.find((entry) => key(entry.text) === 'types');
  const types = typesEntry ? value(typesEntry.text).slice(1, -1).split(',').map(unquote) : [];
  const declaresConcurrency = all.some(
    (entry) => entry.indent === 0 && key(entry.text) === 'concurrency'
  );
  const concurrency = declaresConcurrency ? scalars(section(all, 'concurrency')) : {};

  return {
    types,
    pushBranches: pushBranches(on),
    group: concurrency.group,
    concurrency,
    jobs: parseJobs(source),
  };
}

/** A job's `needs:` as a list, whether written as a scalar or as a flow sequence. */
export const needsOf = (job) =>
  job.needs
    .replaceAll(/^\[|\]$/g, '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
