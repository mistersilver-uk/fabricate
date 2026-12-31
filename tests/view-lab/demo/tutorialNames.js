/** The ids and the on-camera wording that the tutorial world, its episodes and its tests share. */

export const TUTORIAL_SYSTEM_ID = 'tutorial-herbalism';
export const TUTORIAL_RECIPE_ID = 'tutorial-r-healing';
/** The world Items the GM drags in, which are also the components of the finished system. */
export const TUTORIAL_ITEMS = Object.freeze({
  HERB: 'tut-moonpetal',
  VIAL: 'tut-vial',
  POTION: 'tut-healing',
});
export const TUTORIAL_SMITHING = Object.freeze({
  SYSTEM: 'tutorial-smithing',
  SWORD: 'tut-longsword',
  STEEL: 'tut-steel',
  LEATHER: 'tut-leather',
  DAGGER: 'tut-dagger',
  SHIELD: 'tut-shield',
  SCRAP: 'tut-scrap',
  MASTERWORK: 'tut-masterwork',
  FORGE_RECIPE: 'tutorial-r-longsword',
});

/** Recipe descriptions the GM types on camera, and the player then reads. */
export const TUTORIAL_NOTES = Object.freeze({
  POTION: 'Steep two moonpetals until the water turns red, then bottle it.',
  SWORD: 'Heat, hammer, hope.',
});

/** What the GM calls the masterwork's coins, and why the player gets them. */
export const TUTORIAL_TIP = Object.freeze({
  label: 'Patron’s tip',
  reason: 'For work worth showing off.',
});

export const TUTORIAL_ALCHEMY = Object.freeze({
  SYSTEM: 'tutorial-hedge-witchery',
  ROOT: 'tut-ember-root',
  SPIRITS: 'tut-spirits',
  TOADSTOOL: 'tut-toadstool',
  FIRE: 'tut-fire-breath',
  SLEEP: 'tut-sleeping-draught',
  FIRE_RECIPE: 'tutorial-r-fire-breath',
  SLEEP_RECIPE: 'tutorial-r-sleeping-draught',
});

export const TUTORIAL_COOKERY = Object.freeze({
  SYSTEM: 'tutorial-camp-cookery',
  MEAT: 'tut-mystery-meat',
  MUSHROOM: 'tut-mushroom',
  PEPPER: 'tut-dragon-pepper',
  STEW: 'tut-stew',
  SKEWER: 'tut-skewer',
  SOUP: 'tut-soup',
  CHILLI: 'tut-chilli',
  STEW_RECIPE: 'tutorial-r-stew',
  SKEWER_RECIPE: 'tutorial-r-skewer',
  SOUP_RECIPE: 'tutorial-r-soup',
  CHILLI_RECIPE: 'tutorial-r-chilli',
  BOOK: 'tut-cookbook',
  SCROLL: 'tut-chilli-scroll',
});
