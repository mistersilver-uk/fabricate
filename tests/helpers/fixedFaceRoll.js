/** A `Roll` double that always rolls the same face, so a Checks preview is reproducible. */
import assert from 'node:assert/strict';

export function installFixedFaceRoll(face) {
  // ratchet-exempt(lint): the preview runners read Foundry's global `Roll`, so the double must be that global
  globalThis.Roll = class {
    total = null;

    static replaceFormulaData(formula, data = {}, { missing = 'NaN' } = {}) {
      return String(formula).replaceAll(/@([\w.]+)/g, (_match, path) => {
        const value = String(path)
          .split('.')
          .reduce((current, part) => current?.[part], data);
        return value === undefined || value === null ? missing : String(value);
      });
    }

    static validate(formula) {
      return !/NaN|@/.test(String(formula));
    }

    static parse(formula, data = {}) {
      const replaced = globalThis.Roll.replaceFormulaData(formula, data, { missing: '0' });
      const match = /(\d*)d(\d+)/i.exec(replaced);
      if (!match) throw new SyntaxError(`no die in ${replaced}`);
      const faces = Number(match[2]);
      const modifier =
        /^(cs(?:[<>=]+\d+)?|cf(?:[<>=]+\d+)?|even|odd|df(?:[<>=]+\d+)?|sf(?:[<>=]+\d+)?|ms(?:[<>=]+\d+)?)/i.exec(
          replaced.slice(match.index + match[0].length)
        )?.[0];
      return [
        {
          faces,
          number: match[1] === '' ? 1 : Number(match[1]),
          denomination: `d${faces}`,
          modifiers: modifier ? [modifier] : [],
          isDeterministic: false,
        },
        ...[...replaced.replaceAll(/\[[^\]]*]/g, '').matchAll(/(\d+)/g)].slice(1).flatMap(() => [
          { class: 'OperatorTerm', isDeterministic: true },
          { class: 'NumericTerm', isDeterministic: true },
        ]),
      ];
    }

    constructor(formula, data = {}) {
      this.formula = String(formula);
      this.data = data;
      this.dice = [];
    }

    async evaluate() {
      const resolved = globalThis.Roll.replaceFormulaData(this.formula, this.data, {
        missing: '0',
      });
      const masked = resolved.replaceAll(/\[[^\]]*]/g, '');
      const rolled = masked.replaceAll(/(\d*)d(\d+)/gi, (_match, count, sides) => {
        const number = count === '' ? 1 : Number(count);
        this.dice.push({
          number,
          faces: Number(sides),
          total: face * number,
          results: Array.from({ length: number }, () => ({ result: face, active: true })),
        });
        return String(face * number);
      });
      let total = 0;
      for (const [, sign, value] of rolled.matchAll(/([+-]?)\s*(\d+)/g)) {
        total += (sign === '-' ? -1 : 1) * Number(value);
      }
      this.total = total;
      return this;
    }

    async toMessage() {
      assert.fail('the preview posted a chat message');
    }
  };
}
