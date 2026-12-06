/**
 * `main()` fails a SKILL.md over the line limit `.agents/skills/README.md` states, counting one
 * trailing newline as no line, a blank last line as a line, and CRLF the same as LF.
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

import { main } from '../scripts/validate-agent-bindings.mjs';

/** A valid SKILL.md for `name` of exactly `lines` lines, joined by `eol`, plus `tail`. */
function skillBody(name, lines, { eol = '\n', tail = eol } = {}) {
  const head = ['---', `name: ${name}`, `description: Length fixture ${name}.`, '---', ''];
  const filler = Array.from({ length: lines - head.length }, (_, i) => `Line ${i + 1}.`);
  return [...head, ...filler].join(eol) + tail;
}

const SEEDS = {
  'over-limit-lf': skillBody('over-limit-lf', 151),
  'over-limit-blank-tail': skillBody('over-limit-blank-tail', 150, { tail: '\n\n' }),
  'at-limit-lf': skillBody('at-limit-lf', 150),
  'at-limit-bare': skillBody('at-limit-bare', 150, { tail: '' }),
  'at-limit-crlf': skillBody('at-limit-crlf', 150, { eol: '\r\n' }),
};

const skillPathOf = (name) => `.agents/skills/${name}/SKILL.md`;

/** Seed a temp repo holding only the SEEDS skills and return `main`'s accumulated errors. */
function validateSeededSkills() {
  const root = mkdtempSync(join(tmpdir(), 'fabricate-skill-length-'));
  const write = (rel, text) => {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, text, 'utf8');
  };
  try {
    const shared = Object.keys(SEEDS).map((name) => `- \`${skillPathOf(name)}\``);
    write('AGENTS.md', `### Shared skills with no persona binding\n\n${shared.join('\n')}\n`);
    for (const [name, body] of Object.entries(SEEDS)) write(skillPathOf(name), body);
    return main(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const errors = validateSeededSkills();
const namesPath = (name) => errors.some((e) => e.includes(skillPathOf(name)));

for (const name of ['over-limit-lf', 'over-limit-blank-tail']) {
  test(`a 151-line skill (${name}) yields an error naming its path`, () => {
    assert.ok(namesPath(name), `no error names ${skillPathOf(name)}`);
  });
}

for (const name of ['at-limit-lf', 'at-limit-bare', 'at-limit-crlf']) {
  test(`a 150-line skill (${name}) yields no error naming its path`, () => {
    assert.ok(!namesPath(name), `an error names ${skillPathOf(name)}`);
  });
}
