/**
 * The binding validator fails a SKILL.md over the line limit `.agents/skills/README.md` states,
 * counting one trailing newline as no line, a blank last line as a line, and CRLF the same as LF.
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

import { skillLengthViolation } from '../scripts/lib/skillLength.js';
import { main } from '../scripts/validate-agent-bindings.mjs';

/** A valid SKILL.md for `name` of exactly `lines` lines, joined by `eol`, plus `tail`. */
function skillBody(name, lines, { eol = '\n', tail = eol } = {}) {
  const head = ['---', `name: ${name}`, `description: Length fixture ${name}.`, '---', ''];
  const filler = Array.from({ length: lines - head.length }, (_, i) => `Line ${i + 1}.`);
  return [...head, ...filler].join(eol) + tail;
}

const skillPathOf = (name) => `.agents/skills/${name}/SKILL.md`;

const OVER = {
  'over-limit-lf': skillBody('over-limit-lf', 151),
  'over-limit-blank-tail': skillBody('over-limit-blank-tail', 150, { tail: '\n\n' }),
};
const AT_LIMIT = {
  'at-limit-lf': skillBody('at-limit-lf', 150),
  'at-limit-bare': skillBody('at-limit-bare', 150, { tail: '' }),
  'at-limit-crlf': skillBody('at-limit-crlf', 150, { eol: '\r\n' }),
};

for (const [name, body] of Object.entries(OVER)) {
  test(`a 151-line skill (${name}) is a skill-too-long violation`, () => {
    const violation = skillLengthViolation(skillPathOf(name), body);
    assert.deepEqual(
      { code: violation?.code, path: violation?.path, over: violation?.lines > violation?.limit },
      { code: 'skill-too-long', path: skillPathOf(name), over: true }
    );
  });
}

for (const [name, body] of Object.entries(AT_LIMIT)) {
  test(`a 150-line skill (${name}) is no violation`, () => {
    assert.equal(skillLengthViolation(skillPathOf(name), body), null);
  });
}

/** `main`'s error count over a temp repo holding only `skills`, each listed as a shared skill. */
function errorCountFor(skills) {
  const root = mkdtempSync(join(tmpdir(), 'fabricate-skill-length-'));
  const write = (rel, text) => {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, text, 'utf8');
  };
  try {
    const shared = Object.keys(skills).map((name) => `- \`${skillPathOf(name)}\``);
    write('AGENTS.md', `### Shared skills with no persona binding\n\n${shared.join('\n')}\n`);
    for (const [name, body] of Object.entries(skills)) write(skillPathOf(name), body);
    return main(root).length;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('the validator reports one more error for each over-limit skill, none for at-limit ones', () => {
  const baseline = errorCountFor(AT_LIMIT);
  assert.equal(errorCountFor({ ...AT_LIMIT, ...OVER }), baseline + Object.keys(OVER).length);
});
