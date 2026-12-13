/** Shared fixtures and CLI drivers for the forward-port provenance verifier's tests. */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { run } from '../../scripts/lib/forwardPortProvenance.js';

export const REPO_ROOT = path
  .join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
  .replaceAll(path.sep, '/');
export const FIXTURES = `${REPO_ROOT}/tests/fixtures/forward-port-provenance`;

export const REPOSITORY = 'mistersilver-uk/fabricate';

/** The captured pull request's own commit — one parent, in a `release` pull request. */
export const PR_COMMIT = 'd904316a4a1f7689826da0eecf6f95f05016b330';
/** The captured pull request's merge commit — two parents, re-merging to exactly its own tree. */
export const MERGE_COMMIT = '74e0988f16f63a7c6e9be4add94eb94c5d762b10';

/** A tree object id shape; the verifier reports the collector's detail token but never reads it. */
export const REMERGED_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/** A sha shape for constructed fixtures; hex and unique, which is all the parser requires. */
export const CONSTRUCTED = {
  ordinaryMerge: 'aaaa111111111111111111111111111111111111',
  ordinaryParent: 'bbbb222222222222222222222222222222222222',
  evilMerge: 'cccc333333333333333333333333333333333333',
  loose: 'dddd444444444444444444444444444444444444',
};

/** The verbatim REST payload the negative controls are derived from. */
export function capturedPulls(sha = PR_COMMIT) {
  return readFileSync(`${FIXTURES}/pulls/${sha}.json`, 'utf8');
}

/**
 * The captured payload with one field changed, so a negative control still reads the real shape.
 * @param {(pull: object) => void} mutate Applied to the single captured pull request.
 * @returns {string} The payload text.
 */
export function derivedPulls(mutate) {
  const payload = JSON.parse(capturedPulls());
  assert.equal(payload.length, 1, 'the captured payload holds exactly one pull request');
  mutate(payload[0]);
  return JSON.stringify(payload);
}

/**
 * Drive the CLI entry point with injected io, capturing its streams.
 * @param {string[]} argv The arguments.
 * @param {Record<string, string|Error>} overlay In-memory files; anything absent falls through to disk.
 * @returns {{code: number, out: string, err: string, errorCode?: string, verdict?: object}} The outcome.
 */
export function runWith(argv, overlay = {}, observer = () => {}) {
  const out = [];
  const err = [];
  let observed = {};
  const code = run(argv, {
    observe: (result) => {
      observed = result;
      observer(result);
    },
    log: (message) => {
      out.push(String(message));
    },
    error: (message) => {
      err.push(String(message));
    },
    readFile: (file) => {
      const key = String(file).replaceAll('\\', '/');
      if (!Object.hasOwn(overlay, key)) return readFileSync(file, 'utf8');
      const value = overlay[key];
      if (value instanceof Error) throw value;
      return value;
    },
  });
  return {
    code,
    out: out.join('\n'),
    err: err.join('\n'),
    errorCode: observed.error?.code,
    verdict: observed.verdict,
  };
}

/**
 * Drive the CLI over a wholly in-memory range, so a case states exactly its own evidence.
 *
 * @returns {{code: number, out: string, err: string}} The outcome.
 */
export function verifyInMemory({ commits, merges = {}, pulls = {}, options = [] }) {
  const overlay = { 'memory/commits.txt': commits };
  for (const [sha, text] of Object.entries(merges)) overlay[`memory/merges/${sha}.txt`] = text;
  for (const [sha, text] of Object.entries(pulls)) overlay[`memory/pulls/${sha}.json`] = text;
  return runWith(
    [
      'memory/commits.txt',
      'memory/merges',
      'memory/pulls',
      `--repository=${REPOSITORY}`,
      ...options,
    ],
    overlay
  );
}

/** The refused verdict for `sha`, asserted to exist. */
export function refusedFor(result, sha) {
  const found = result.verdict?.refused.find((verdict) => verdict.sha === sha);
  assert.ok(found, `${sha} must be refused, got:\n${result.err}`);
  return found;
}

/** The causes of `sha`'s refusal in a verdict returned by the verifier. */
export function causesOf(verdict, sha) {
  const found = verdict?.refused.find((entry) => entry.sha === sha);
  assert.ok(found, `${sha} must be refused`);
  return found.causes;
}

/** The accepted verdict for `sha`, asserted to exist. */
export function acceptedFor(result, sha) {
  const found = result.verdict?.accepted.find((verdict) => verdict.sha === sha);
  assert.ok(found, `${sha} must be accepted, got:\n${result.out}${result.err}`);
  return found;
}

/** A two-parent merge line carrying the author and subject a refusal message names. */
export function mergeCommitLine(sha, subject) {
  return `${sha} ${CONSTRUCTED.ordinaryParent} ${MERGE_COMMIT}\tfabricate-release-bot\t${subject}`;
}

/** A one-parent commit line carrying the author and subject a refusal message names. */
export function ordinaryCommitLine(sha, parent, subject = 'chore: something') {
  return `${sha} ${parent}\tA Contributor\t${subject}`;
}
