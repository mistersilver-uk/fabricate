/**
 * Chips are a word or two (#3886): the sentence beside a chip says the rest. Each key here once
 * drew a whole sentence as a chip.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const en = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
const at = (key) => key.split('.').reduce((node, part) => node?.[part], en);

const CHIPS = [
  'FABRICATE.App.Complications.Forecast',
  'FABRICATE.Admin.ImportReport.Issue.gatheringTaskConverted',
  'FABRICATE.Admin.ImportReport.Issue.gatheringTaskSwitchedOff',
];

describe('chip copy', () => {
  for (const key of CHIPS) {
    it(`${key} is a word or two`, () => {
      const words = String(at(key) ?? '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      assert.ok(words.length >= 1 && words.length <= 2, `${key} has ${words.length} words`);
    });
  }
});
