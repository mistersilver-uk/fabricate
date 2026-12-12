/**
 * The lab's Publication Record, seeded on `publishRecord=1`: one earlier publication of Ashfall
 * Runework and Tidewrack Distillation at 1.0.0, whose content hashes no longer match, so the
 * Publish modal prefills from it and suggests 1.0.1 for both. `publishRecord=long` names the
 * module at the length a field and its error line must wrap at. `publishSystems=N` fills the world
 * to N crafting systems with copies of Verrin Alchemy, whose images outside the module warn, so the
 * systems table and its References table both page.
 */
const STALE_HASH = '0'.repeat(64);

const LONG_TITLE =
  'The Collected Crafting Traditions of the Ashfall Rune-Smiths and the Tidewrack Distillers of the Sunken Coast';

function record(long) {
  const id = long
    ? 'ashfall-and-tidewrack-collected-crafting-traditions-of-the-sunken-coast'
    : 'lab-crafting-pack';
  return {
    [id]: {
      module: {
        id,
        title: long ? LONG_TITLE : 'Lab Crafting Pack',
        description: 'Runework and distillation, as published for the lab campaign.',
        authors: ['Lab GM'],
        version: '1.0.0',
        url: '',
      },
      systemIds: ['lab-runework', 'lab-tidewrack'],
      systems: {
        'lab-runework': { exportVersion: '1.0.0', contentHash: STALE_HASH },
        'lab-tidewrack': { exportVersion: '1.0.0', contentHash: STALE_HASH },
      },
      publishedAt: '2026-06-01T12:00:00.000Z',
    },
  };
}

/** Seed the record into `settings` when the page's query asks for it. */
export function seedLabPublication(settings, search = globalThis.location?.search ?? '') {
  const mode = new URLSearchParams(search).get('publishRecord');
  if (mode !== '1' && mode !== 'long') return;
  settings.set('fabricate', 'publications', record(mode === 'long'));
}

const ALCHEMY_ID = 'lab-alchemy';
const MAX_SYSTEMS = 40;

/** Append copies of the alchemy system until the world holds `publishSystems` systems. */
export function seedLabPublicationSystems(settings, search = globalThis.location?.search ?? '') {
  const wanted = Number(new URLSearchParams(search).get('publishSystems'));
  if (!Number.isInteger(wanted) || wanted <= 0) return;
  const systems = settings.get('fabricate', 'craftingSystems') ?? [];
  const source = systems.find(({ id }) => id === ALCHEMY_ID);
  if (!source) return;
  const copies = Array.from(
    { length: Math.min(wanted, MAX_SYSTEMS) - systems.length },
    (_, index) => ({
      ...structuredClone(source),
      id: `${ALCHEMY_ID}-copy-${index + 1}`,
      name: `${source.name} ${index + 2}`,
    })
  );
  if (copies.length > 0) settings.set('fabricate', 'craftingSystems', [...systems, ...copies]);
}
