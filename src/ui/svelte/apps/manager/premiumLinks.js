/**
 * Where each Premium link in the GM Manager lands: a section of the published Premium page, chosen
 * by what the GM clicked (`ui-extension-points/spec.md` §Premium Crafting Icons Advert and
 * §Downtime Preview and Premium Extension). UI-free, so surfaces and tests share one answer.
 */

/** The published Premium page every link opens, without a section. */
const PREMIUM_PAGE_URL = 'https://mistersilver-uk.github.io/fabricate/premium/';

/** The Premium page's section about the Relic crafting icons. */
export const PREMIUM_RELIC_URL = `${PREMIUM_PAGE_URL}#relic`;

/** The Premium page's section about Downtime Studio. */
export const PREMIUM_DOWNTIME_URL = `${PREMIUM_PAGE_URL}#downtime`;
