/**
 * The executed check's evidence on the crafting, salvage and bulk salvage chat cards: the
 * evidence rows, the dice line, the pill, the inert text of an authored label, and the bought
 * dice. Each card's copy is read by key and data through the keyed stand-in.
 */
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';

import { chromium } from 'playwright';

import { chatModeOption } from '../src/systems/bulkChatVisibility.js';
import { buildBulkSalvageChatContent } from '../src/ui/presenters/BulkSalvageChatCard.js';
import { executedCheckDisplay } from '../src/ui/presenters/checkDisplay.js';
import { buildCraftingChatContent, inertText } from '../src/ui/presenters/CraftingChatCard.js';
import { buildSalvageChatContent } from '../src/ui/presenters/SalvageChatCard.js';

import {
  NOT_PUBLIC,
  OVER_FIXED_DATA,
  PUBLIC_BARE,
  UNDER_DATA,
  UNDER_KEYED_ROWS,
  executedCheck,
} from './helpers/checkEvidenceFixtures.js';
import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const EVIDENCE = 'FABRICATE.Check.Evidence';
const CHAT = 'FABRICATE.Chat';
const KEYED_I18N = createKeyedI18n({ fillSlots: true });
/** Every key as the slots-mode stand-in renders it, so a card's copy is compared by key and data. */
const shippedLocalize = (key) => KEYED_I18N.localize(key);
/** A card escapes the quotes inside a keyed token's data, so expected copy is escaped alike. */
const inHtml = (text) => text.replaceAll('"', '&quot;');
/** The copy for `key` filled with `data`, as a card's HTML carries it. */
const inCard = (key, data = {}) => inHtml(rendered(key, data));
/** `[id, label, text]` rows as a card's HTML carries them. */
const inCardRows = (rows) => rows.map(([id, label, text]) => [id, inHtml(label), inHtml(text)]);
/** A row as the card states it: its id, label key and the text it was filled to. */
const cardRow = (id, labelKey, text) => [id, inCard(labelKey), inHtml(text)];

function successModel(overrides = {}) {
  return {
    status: 'succeeded',
    actorName: 'Gandalf',
    recipeName: 'Iron Sword',
    results: [{ name: 'Iron Sword', img: 'icons/sword.png', quantity: 1 }],
    consumed: [
      { name: 'Iron Ingot', img: 'icons/ingot.png', quantity: 3 },
      { name: 'Leather Strap', img: 'icons/strap.png', quantity: 1 },
    ],
    tools: [{ name: 'Forge Hammer', img: 'icons/hammer.png' }],
    ...overrides,
  };
}

function failureModel(overrides = {}) {
  return {
    status: 'failed',
    actorName: 'Merlin',
    recipeName: 'Iron Sword',
    results: [],
    consumed: [{ name: 'Silver Dust', img: 'icons/silver.png', quantity: 2 }],
    tools: [{ name: 'Magic Crucible', img: 'icons/crucible.png' }],
    failureReason: 'Skill check too low',
    ...overrides,
  };
}

let browser;

before(async () => {
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
});

// ── executed check evidence rows ──────────────────────────────────

/** `[id, label, text]` for every evidence row a card renders, in order. */
function evidenceRowsOf(html) {
  return [
    ...html.matchAll(/data-check-evidence="(\w+)"><dt[^>]*>([^<]*)<\/dt><dd[^>]*>([^<]*)<\/dd>/g),
  ].map(([, id, label, text]) => [
    id,
    label.replaceAll(/[\u{2060}\u{200B}]/gu, ''),
    text.replaceAll(/[\u{2060}\u{200B}]/gu, ''),
  ]);
}

test('a public sum/under card states the executed Target, Pre-rolled and Margin rows', () => {
  const html = buildCraftingChatContent(successModel({ check: executedCheck() }), shippedLocalize);
  assert.deepEqual(evidenceRowsOf(html), inCardRows(UNDER_KEYED_ROWS));
  assert.ok(
    html.indexOf('fabricate-craft-chat__evidence') < html.indexOf('fabricate-craft-chat__section'),
    'the rows sit with the roll, above what the craft produced'
  );
});

test('a card omits the rows for every secret, whispered, blind, self or unknown check', () => {
  const bare = buildCraftingChatContent(successModel(), shippedLocalize);
  for (const visibility of NOT_PUBLIC) {
    const html = buildCraftingChatContent(
      successModel({ check: executedCheck(UNDER_DATA, visibility) }),
      shippedLocalize
    );
    assert.equal(html, bare, `no evidence for ${JSON.stringify(visibility)}`);
  }
});

/** The card's bare total line, which a public check's dice line replaces. */
const rollLine = (value) =>
  `<div class="fabricate-craft-chat__roll"><span class="fabricate-craft-chat__roll-label">${rendered(`${CHAT}.Roll`)}</span>` +
  `<span class="fabricate-craft-chat__roll-value">${value}</span></div>`;

/** One evidence row as the card writes it. */
const evidenceRow = (id, label, text) =>
  `<div class="fabricate-craft-chat__evidence-row" data-check-evidence="${id}">` +
  `<dt class="fabricate-craft-chat__evidence-label">${label}</dt>` +
  `<dd class="fabricate-craft-chat__evidence-value">${text}</dd></div>`;

test('a public sum/over fixed card differs from the bare card in dice line and evidence', () => {
  const data = {
    ...OVER_FIXED_DATA,
    resolvedFormula: '1d20 + 3',
    diceGroups: [{ groupId: 0, group: '1d20', sum: 12, results: [12] }],
  };
  for (const status of ['succeeded', 'failed']) {
    const base = status === 'succeeded' ? successModel() : failureModel();
    const model = { ...base, rollValue: 15 };
    const bare = buildCraftingChatContent({ ...model, check: PUBLIC_BARE }, shippedLocalize);
    const withCheck = buildCraftingChatContent(
      { ...model, check: executedCheck(data) },
      shippedLocalize
    );
    assert.ok(bare.includes(rollLine(15)), `${status}: the bare card keeps its total line`);
    assert.equal(
      withCheck,
      bare.replace(
        rollLine(15),
        `<div class="fabricate-craft-chat__dice">${inCard(`${EVIDENCE}.DiceLine`, { formula: '1d20 (12) + 3', total: '15' })}</div>` +
          '<dl class="fabricate-craft-chat__evidence">' +
          evidenceRow(
            'needed',
            inCard(`${EVIDENCE}.Needed`),
            inCard(`${EVIDENCE}.NeededDc`, {
              target: '12',
              comparison: rendered(`${EVIDENCE}.MeetOrBeat`),
            })
          ) +
          evidenceRow('margin', inCard(`${EVIDENCE}.Margin`), '+3') +
          '</dl>'
      ),
      status
    );
  }
});

test('every crafting card with a rolled total states the Success or Failure pill', () => {
  const pill = (tone, icon, text) =>
    `<div class="fabricate-craft-chat__result fabricate-craft-chat__result--${tone}">` +
    `<i class="fa-solid ${icon}" aria-hidden="true"></i>${text}</div>`;
  const check = PUBLIC_BARE;
  const success = buildCraftingChatContent(successModel({ rollValue: 15, check }), shippedLocalize);
  const failure = buildCraftingChatContent(failureModel({ rollValue: 4, check }), shippedLocalize);
  const successPill = pill('success', 'fa-circle-check', rendered(`${EVIDENCE}.Success`));
  const failurePill = pill('failure', 'fa-circle-xmark', rendered(`${EVIDENCE}.Failure`));
  assert.ok(success.includes(successPill + rollLine(15)));
  assert.ok(failure.includes(failurePill + rollLine(4)));
  const noCheck = buildCraftingChatContent(successModel(), shippedLocalize);
  assert.ok(!noCheck.includes('__result'), 'a craft that rolled nothing has no pill');
  const salvage = buildSalvageChatContent({
    status: 'succeeded',
    actorName: 'A',
    rollValue: 9,
    check,
  });
  assert.ok(!salvage.includes('__result'), 'the pill is a crafting card addition');
});

test('a public roll-under card reads pill, dice line, then the evidence rows', () => {
  const html = buildCraftingChatContent(
    successModel({ rollValue: 9, check: executedCheck() }),
    shippedLocalize
  );
  assert.ok(
    html.includes(
      `<i class="fa-solid fa-circle-check" aria-hidden="true"></i>${rendered(`${EVIDENCE}.Success`)}</div>` +
        `<div class="fabricate-craft-chat__dice" data-check-compared-as-rolled>${inCard(`${EVIDENCE}.DiceLineUnder`, { formula: '3d6 (2 + 4 + 3)', total: '9' })}</div>` +
        '<dl class="fabricate-craft-chat__evidence">'
    )
  );
  assert.ok(!html.includes('__roll-value'), 'the dice line replaces the bare total');
  assert.deepEqual(evidenceRowsOf(html), inCardRows(UNDER_KEYED_ROWS));
});

test('a private card states its pill alone: no total, dice or rows', () => {
  const data = {
    ...UNDER_DATA,
    resolvedFormula: '3d6',
    diceGroups: [{ groupId: 0, group: '3d6', sum: 9, results: [2, 4, 3] }],
  };
  for (const visibility of NOT_PUBLIC) {
    const html = buildCraftingChatContent(
      successModel({ rollValue: 9, check: executedCheck(data, visibility) }),
      shippedLocalize
    );
    assert.ok(html.includes('fa-circle-check'), `the pill stays: ${JSON.stringify(visibility)}`);
    assert.ok(!html.includes('__roll-value') && !html.includes('>9<'), 'no total');
    assert.ok(!html.includes('__dice') && !html.includes('data-check-evidence'));
  }
});

test('a fixed target, an over character value, a range and a legacy record word their own rows', () => {
  const rows = (data) =>
    evidenceRowsOf(
      buildCraftingChatContent(successModel({ check: executedCheck(data) }), shippedLocalize)
    );
  const fixedUnder = {
    ...UNDER_DATA,
    total: 16,
    target: 14,
    margin: -2,
    preRolls: [],
    targetSource: 'fixed',
    targetTerms: [
      { kind: 'anchor', value: 12 },
      { kind: 'benefit', value: 2, source: 'tool' },
    ],
  };
  assert.deepEqual(rows(fixedUnder), [
    cardRow(
      'target',
      `${EVIDENCE}.Target`,
      rendered(`${EVIDENCE}.TargetTerms`, {
        target: '14',
        terms: [rendered(`${EVIDENCE}.Fixed`), rendered(`${EVIDENCE}.Tools`, { value: '+2' })].join(
          ', '
        ),
      })
    ),
    cardRow('margin', `${EVIDENCE}.Margin`, rendered(`${EVIDENCE}.MarginUnder`, { margin: '−2' })),
  ]);
  const overAttribute = {
    ...OVER_FIXED_DATA,
    dc: null,
    target: 27,
    total: 30,
    targetSource: 'attribute',
    targetTerms: [
      { kind: 'anchor', value: 55 },
      { kind: 'multiplier', value: 0.5 },
    ],
  };
  assert.deepEqual(rows(overAttribute), [
    cardRow(
      'target',
      `${EVIDENCE}.Target`,
      rendered(`${EVIDENCE}.TargetTerms`, {
        target: '27',
        terms: [
          rendered(`${EVIDENCE}.CharacterValue`, { value: '55' }),
          rendered(`${EVIDENCE}.Difficulty`, { value: '×½' }),
        ].join(', '),
      })
    ),
    cardRow('margin', `${EVIDENCE}.Margin`, '+3'),
  ]);
  // A fixed range or Otherwise has no target, so it invents neither a target nor a margin.
  assert.deepEqual(
    rows({ ...UNDER_DATA, target: null, margin: null }),
    inCardRows([UNDER_KEYED_ROWS[1]])
  );
  const { preRolls: _preRolls, targetTerms: _terms, targetSource: _source, ...legacy } = UNDER_DATA;
  assert.deepEqual(rows(legacy), [
    cardRow('target', `${EVIDENCE}.Target`, '14'),
    cardRow('margin', `${EVIDENCE}.Margin`, rendered(`${EVIDENCE}.MarginUnder`, { margin: '+5' })),
  ]);
});

test('labels carrying [[ or @ reach the card with neither enrichment pattern left to match', () => {
  const data = {
    ...UNDER_DATA,
    preRolls: [
      {
        source: 'library',
        label: '[[1d20]] @abilities.str.value [[[/r 1d6]]]',
        expression: '1d4',
        total: 3,
        destination: 'target',
      },
    ],
  };
  const html = buildCraftingChatContent(
    successModel({ check: executedCheck(data) }),
    shippedLocalize
  );
  const evidence = html.slice(html.indexOf('<dl'), html.indexOf('</dl>'));
  assert.ok(
    evidence.replaceAll('\u{200B}', '').includes('abilities.str.value'),
    'the label is still stated'
  );
  // Foundry's inline-roll opener and its `@path` / `@Type[` reference forms.
  assert.doesNotMatch(evidence, /\[\[/);
  assert.doesNotMatch(evidence, /@\w/);
  assert.equal(
    evidenceRowsOf(html)[1][2],
    inCard(`${EVIDENCE}.PreRoll`, {
      label: '[[1d20]] @abilities.str.value [[[/r 1d6]]]',
      formula: '1d4',
      total: '3',
    }),
    'only invisible joiners were added'
  );
});

test('a label naming a placeholder is stated literally, never substituted', () => {
  const data = {
    ...UNDER_DATA,
    preRolls: [{ ...UNDER_DATA.preRolls[0], label: 'Lucky {total}' }],
  };
  const html = buildCraftingChatContent(
    successModel({ check: executedCheck(data) }),
    shippedLocalize
  );
  assert.equal(
    evidenceRowsOf(html)[1][2],
    inCard(`${EVIDENCE}.PreRoll`, { label: 'Lucky {total}', formula: '1d4', total: '3' })
  );
});

test('an evidence label reaches a public card escaped, never as markup', () => {
  const data = {
    ...UNDER_DATA,
    preRolls: [{ ...UNDER_DATA.preRolls[0], label: '<img src=x onerror=alert(1)>&' }],
  };
  const html = buildCraftingChatContent(
    successModel({ check: executedCheck(data) }),
    shippedLocalize
  );
  const evidence = html.slice(html.indexOf('<dl'), html.indexOf('</dl>'));
  assert.ok(evidence.includes('&lt;img src=x onerror=alert(1)&gt;&amp;'));
  assert.doesNotMatch(evidence, /<img/);
});

test('an evidence @path breaks only after its inner dots, and its @ stays inert', () => {
  const html = buildCraftingChatContent(
    successModel({ rollValue: 9, check: executedCheck() }),
    shippedLocalize
  );
  const target = html.slice(html.indexOf('data-check-evidence="target"'), html.indexOf('</dd>'));
  assert.ok(
    target.includes('@\u{2060}skills.\u{200B}smith.\u{200B}level'),
    'a break after each path dot'
  );
  assert.equal((target.match(/\u{200B}/gu) ?? []).length, 2, 'and nowhere else');
  assert.doesNotMatch(target, /@\w/, 'the @ is still neutralized');
  assert.equal(
    evidenceRowsOf(html)[0][2],
    inHtml(UNDER_KEYED_ROWS[0][2]),
    'the text reads unchanged'
  );
});

test('a dice-line path breaks only after its inner dots, and its @ stays inert', () => {
  const data = {
    product: 'sum',
    direction: 'over',
    comparison: 'meet',
    dc: 12,
    total: 26,
    target: 12,
    margin: 14,
    rollFormula: '1d20 + @skills.smith.level',
    resolvedFormula: '1d20 + 12',
    diceGroups: [{ groupId: 0, group: '1d20', sum: 14, results: [14] }],
  };
  const html = buildCraftingChatContent(
    successModel({ rollValue: 26, check: executedCheck(data) }),
    shippedLocalize
  );
  const start = html.indexOf('<div class="fabricate-craft-chat__dice">');
  const dice = html.slice(start, html.indexOf('</div>', start));
  assert.ok(
    dice.includes('@\u{2060}skills.\u{200B}smith.\u{200B}level'),
    'a break after each path dot'
  );
  assert.ok(dice.includes('&quot;total&quot;:&quot;26&quot;'), 'the dice line states the total');
  assert.equal((dice.match(/\u{200B}/gu) ?? []).length, 2, 'and nowhere else');
  assert.doesNotMatch(dice, /@\w/, 'the @ is still neutralized');
});

// ── game-system enricher neutralization ────────────────────────────

test('inertText neutralizes a &Name[...] system-enricher shape as well as @Name[...] and [[', () => {
  assert.equal(inertText('&Reference[prone]'), '&amp;\u{2060}Reference[prone]');
  assert.equal(inertText('&Custom[x]'), '&amp;\u{2060}Custom[x]');
  assert.equal(
    inertText('@UUID[Actor.abc]'),
    '@\u{2060}UUID[Actor.abc]',
    'existing @Name[ behaviour holds'
  );
  assert.equal(inertText('[[1d20]]'), '[\u{2060}[1d20]]', 'existing [[ behaviour holds');
});

test('inertText leaves plain & and @ text reading unchanged', () => {
  assert.equal(
    inertText('Salt & Pepper'),
    'Salt &amp; Pepper',
    'no joiner: & is not followed by Name['
  );
  assert.equal(inertText('a@b'), 'a@\u{2060}b', 'the @ is inert but the text still reads as a@b');
  assert.equal(
    inertText('&amp;Reference[prone]'),
    '&amp;amp;Reference[prone]',
    'a literal &amp; in the input is not a real & and is left alone'
  );
  assert.equal(
    inertText('&nbsp;Reference[x]'),
    '&amp;nbsp;Reference[x]',
    'nbsp; breaks the lookahead'
  );
  assert.equal(
    inertText('Ends with &'),
    'Ends with &amp;',
    'a trailing & has nothing to look ahead into'
  );
});

/** A minimal stand-in for dnd5e 5.3.3's own `TextEditor` reference enricher. */
const dnd5eReferencePattern = () => /&(?<type>Reference)\[(?<config>[^\]]+)]/i;

test('a &Reference[...] label reaches the chat card unmatched by a dnd5e-style enricher, in a real browser', async () => {
  const data = {
    ...UNDER_DATA,
    preRolls: [{ ...UNDER_DATA.preRolls[0], label: '&Reference[prone] &Custom[x]' }],
  };
  const html = buildCraftingChatContent(
    successModel({ check: executedCheck(data) }),
    shippedLocalize
  );

  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.setContent(`<div id="root">${html}</div>`);
    const decoded = await page.evaluate(
      () => document.querySelector('[data-check-evidence="preRolled"] dd').textContent
    );
    assert.ok(
      decoded.includes('Reference[prone]') && decoded.includes('Custom[x]'),
      `the label still reads literally: ${decoded}`
    );
    assert.doesNotMatch(
      decoded,
      dnd5eReferencePattern(),
      'the shipped text does not match the enricher shape'
    );

    // Red control: the SAME decoded text, stripped of only its invisible joiners, WOULD match a
    // dnd5e-style enricher — proving the assertion above is live rather than vacuous.
    const withoutJoiners = decoded.replaceAll('⁠', '');
    assert.match(
      withoutJoiners,
      dnd5eReferencePattern(),
      'control: un-neutralized text matches the enricher'
    );
  } finally {
    await context.close();
  }
});

// ── bought dice ────────────────────────────────────────────────────

/** Two d6s at 5 or better, the second bought with Momentum and exploding into a 2. */
function boughtCountCheck(visibility) {
  return executedCheckDisplay({
    data: {
      product: 'count',
      direction: 'over',
      comparison: 'meet',
      total: 2,
      target: 5,
      boughtDice: { count: 1, source: 'path' },
    },
    visibility,
    countDisplay: {
      die: 6,
      bought: 1,
      resourceLabel: 'Momentum @Ref[x]',
      results: [
        { index: 0, face: 5, active: true, qualified: true },
        { index: 1, face: 6, active: true, qualified: true, exploded: true },
        { index: 2, face: 2, active: true, explodedFrom: 1 },
      ],
      qualified: 2,
      cancelled: 0,
      net: 2,
      required: 2,
      margin: 0,
      zeroPool: false,
      pool: { base: 1, terms: [], rolled: 2 },
      threshold: { anchor: 5, source: 'fixed', terms: [], effective: 5 },
    },
  });
}

/** Each result card that states a check, built over the check executed under `visibility`. */
const BOUGHT_CARDS = Object.freeze({
  crafting: (check) => buildCraftingChatContent(successModel({ check }), shippedLocalize),
  salvage: (check) =>
    buildSalvageChatContent(
      { status: 'succeeded', actorName: 'Akra', componentName: 'Iron Ore', check },
      shippedLocalize
    ),
  bulk: (check) =>
    buildBulkSalvageChatContent(
      {
        status: 'succeeded',
        actorNames: ['Akra'],
        counts: { total: 1, succeeded: 1, failed: 0 },
        subjects: [{ name: 'Iron Ore', img: '', outcome: 'succeeded', rollValue: 2, check }],
      },
      shippedLocalize
    ),
});

for (const version of [13, 14]) {
  test(`V${version}: every result card states bought dice for a public roll and none otherwise`, () => {
    const previous = globalThis.ChatMessage;
    // ratchet-exempt(lint): the build's chat vocabulary is read from Foundry's global ChatMessage.
    globalThis.ChatMessage = version === 13 ? { applyRollMode: () => {} } : { applyMode: () => {} };
    try {
      const posted = chatModeOption(boughtCountCheck(NOT_PUBLIC[0]).visibility.rollMode);
      assert.deepEqual(posted, version === 13 ? { rollMode: 'gmroll' } : { messageMode: 'gm' });
      for (const [name, build] of Object.entries(BOUGHT_CARDS)) {
        const check = boughtCountCheck({ rollMode: 'publicroll', secret: false });
        assert.deepEqual(
          chatModeOption(check.visibility.rollMode),
          version === 13 ? { rollMode: 'publicroll' } : { messageMode: 'public' }
        );
        const html = build(check);
        const readable = html.replaceAll(/[\u{2060}\u{200B}]/gu, '');
        assert.ok(
          readable.includes(
            inCard('FABRICATE.Check.BoughtDice.Summary', {
              pool: '2',
              die: '6',
              unbought: '1',
              bought: '1',
              symbol: '≥',
              threshold: '5',
            })
          ),
          `${name}: the summary`
        );
        assert.match(
          html,
          /<li class="fabricate-dice-tiles__tile fabricate-dice-tiles__tile--success fabricate-dice-tiles__tile--bought" data-dice-tile-face="6" data-dice-tile-marks="qualified exploded bought" aria-label="[^"]*">/,
          `${name}: the bought tile`
        );
        assert.ok(
          html.includes('⟦FABRICATE.Check.BoughtDice.TileLabel {'),
          `${name}: the bought tile is named as bought`
        );
        assert.equal(
          (html.match(/tile--bought/g) ?? []).length,
          1,
          `${name}: its explosion is not`
        );
        assert.ok(
          readable.includes(
            `<dt class="fabricate-craft-chat__evidence-label">${rendered('FABRICATE.Check.BoughtDice.Row')}</dt>` +
              `<dd class="fabricate-craft-chat__evidence-value">${inCard('FABRICATE.Check.BoughtDice.SpentResource', { count: '1', resource: 'Momentum @Ref[x]' })}</dd>`
          ),
          `${name}: the row`
        );
        assert.doesNotMatch(html, /@Ref/, `${name}: the Resource name stays inert`);
        for (const visibility of NOT_PUBLIC) {
          const withheld = build(boughtCountCheck(visibility));
          assert.doesNotMatch(withheld, /bought/i, `${name}: ${JSON.stringify(visibility)}`);
        }
      }
    } finally {
      // ratchet-exempt(lint): restores the global ChatMessage the test replaced.
      globalThis.ChatMessage = previous;
    }
  });
}
