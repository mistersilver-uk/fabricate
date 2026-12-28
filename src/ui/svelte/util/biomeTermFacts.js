/**
 * What a player reads of a gathering task's biome check terms (`docs/domain/terms.md`): one fact
 * line per biome, "{biome} · bonus", "· penalty" or "· varies", under the biome's own icon as the
 * place's chips draw it, from the `biomeTerms` the listing and the check prompt carry. Never the expression, which no player payload holds.
 */
import { localizeOr } from './localizeOr.js';

const EFFECTS = Object.freeze({
  helps: ['FABRICATE.App.Gathering.BiomeTerms.Helps', 'bonus'],
  hinders: ['FABRICATE.App.Gathering.BiomeTerms.Hinders', 'penalty'],
  varies: ['FABRICATE.App.Gathering.BiomeTerms.Varies', 'varies'],
});

/** The kicker the fact lines sit under. */
export const biomeTermsLabel = () =>
  localizeOr('FABRICATE.App.Gathering.BiomeTerms.Label', 'Biomes');

/** `terms` as InfoStrip facts, dropping any entry without a name or a known effect. */
export function biomeTermFacts(terms) {
  if (!Array.isArray(terms)) return [];
  return terms
    .filter(
      (term) => typeof term?.name === 'string' && term.name && Object.hasOwn(EFFECTS, term.effect)
    )
    .map((term) => ({
      icon: typeof term.icon === 'string' && term.icon ? term.icon : 'fas fa-mountain-sun',
      prose: true,
      value: localizeOr('FABRICATE.App.Gathering.BiomeTerms.Line', '{biome} · {effect}', {
        biome: term.name,
        effect: localizeOr(...EFFECTS[term.effect]),
      }),
      props: {
        'data-gathering-biome-term': term.biomeId,
        'data-gathering-biome-effect': term.effect,
      },
    }));
}
