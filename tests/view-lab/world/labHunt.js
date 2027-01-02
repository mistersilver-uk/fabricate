// Prototype fixture: a monster-harvesting system set up for a two-stage group check.
import { component } from './labContent.js';
const mod = (id, label, icon, expression) => ({ id, label, icon, expression });
const PARTS = [
  component('mh-teeth', 'Wyvern Teeth', 'gc/teeth.svg', { difficulty: 5, categories: ['Parts'] }),
  component('mh-hide', 'Wyvern Hide', 'gc/hide.svg', { difficulty: 10, categories: ['Parts'] }),
  component('mh-stinger', 'Wyvern Stinger', 'gc/stinger.svg', { difficulty: 5, categories: ['Parts'] }),
  component('mh-venom', 'Wyvern Venom', 'gc/venom.webp', { difficulty: 10, categories: ['Parts'] }),
  component('mh-heart', 'Wyvern Heart', 'gc/heart.svg', { difficulty: 10, categories: ['Parts'] }),
];
const WYVERN = component('mh-wyvern', 'Dead Wyvern', 'gc/wyvern.svg', {
  difficulty: 1,
  categories: ['Carcasses'],
  tags: ['dragon'],
  salvage: {
    enabled: true,
    ingredientQuantity: 1,
    toolIds: [],
    resultGroups: [{ id: 'mh-parts', name: 'Parts', results: PARTS.map((p) => ({ id: `mh-res-${p.id}`, componentId: p.id, quantity: 1 })) }],
    outcomeRouting: {},
  },
});
export function seedHunt(content) {
  const base = structuredClone(content.systems.find((s) => s.id === 'lab-smithing'));
  const more = [['mh-owlbear', 'Dead Owlbear', 'gc/owlbear.svg', 'beast', ['mh-teeth', 'mh-hide', 'mh-heart']], ['mh-spider', 'Dead Giant Spider', 'gc/spider.svg', 'beast', ['mh-stinger', 'mh-venom']]].map(([id, name, img, tag, parts]) => ({ ...structuredClone(WYVERN), id, name, img: WYVERN.img.replace('gc/wyvern.svg', img), tags: [tag], salvage: { ...structuredClone(WYVERN.salvage), resultGroups: [{ id: `${id}-parts`, name: 'Parts', results: parts.map((c) => ({ id: `${id}-${c}`, componentId: c, quantity: 1 })) }] } }));
  const components = [WYVERN, ...more, ...PARTS];
  content.systems.push({
    ...base,
    id: 'lab-hunt',
    name: 'Monster Harvesting',
    description: 'Take a monster apart while the good parts are still good.',
    img: PARTS[0].img,
    features: { ...base.features, salvage: true, gathering: false, effectTransfer: false, propertyMacros: false, essences: false },
    salvageResolutionMode: 'progressive',
    salvageCraftingCheck: {
      enabled: true,
      consumption: { consumeIngredientsOnFail: false, breakToolsOnFail: false },
      failureResultPolicy: 'perRecord',
      progressive: { rollFormula: '1d20', thresholds: { success: 5 }, awardMode: 'equal' },
      defaultModifierPolicy: 'playerPicks',
      maxModifierPicks: 2,
      defaultModifierIds: ['mh-int', 'mh-dex', 'mh-survival', 'mh-arcana', 'mh-medicine', 'mh-nature'],
    },
    components,
    componentCategories: ['Carcasses', 'Parts'],
    itemTags: ['dragon'],
    recipeItemDefinitions: [],
    tools: [],
    modifiers: [
      mod('mh-int', 'Intelligence', 'fa-solid fa-brain', '@abilities.int.mod'),
      mod('mh-dex', 'Dexterity', 'fa-solid fa-hand', '@abilities.dex.mod'),
      mod('mh-survival', 'Survival', 'fa-solid fa-campground', '@skills.sur.bonus'),
      mod('mh-arcana', 'Arcana', 'fa-solid fa-hat-wizard', '@skills.arc.bonus'),
      mod('mh-medicine', 'Medicine', 'fa-solid fa-kit-medical', '@skills.med.bonus'),
      mod('mh-nature', 'Nature', 'fa-solid fa-leaf', '@skills.nat.bonus'),
      mod('mh-help', 'Helping hand', 'fa-solid fa-handshake-angle', '@skills.sur.help'),
    ],
    gatheringRealmSettings: { enabled: false },
  });
  for (const other of content.systems) if (other.id !== 'lab-hunt') other.modifiers = [];
  content.components.push(...components);
  content.gatheringConfig.systems['lab-hunt'] = structuredClone(content.gatheringConfig.systems['lab-alchemy'] ?? {});
  content.labActorStacks = { ...content.labActorStacks, 'lab-actor-brenna': { ...content.labActorStacks?.['lab-actor-brenna'], 'mh-wyvern': 1 } };
}
const STATS = { brenna: [1, 3, 3], idrin: [4, 0, 3], vosk: [0, 2, 3], pell: [1, 1, 0] };
export function seedHunters(actors) {
  for (const a of actors) {
    const s = STATS[a.id.replace('lab-actor-', '')];
    if (!s) continue;
    a.system.abilities = { ...a.system.abilities, int: { mod: s[0] }, dex: { mod: s[1] } };
    a.system.skills = { ...a.system.skills, sur: { bonus: s[2] }, arc: { bonus: 0 }, med: { mod: 4, bonus: 0 }, nat: { mod: 2, bonus: 0 } };
  }
}
