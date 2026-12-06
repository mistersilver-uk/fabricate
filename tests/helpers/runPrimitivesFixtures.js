export const ESSENCE_SLOT = {
  id: 'essence',
  kind: 'essence',
  label: 'Essence pool',
  icon: 'fas fa-atom',
  poolsMet: 1,
  poolsRequired: 1,
  poolsStarted: 1,
};

export const OPEN_FACE_SLOTS = [
  {
    id: 'unchosen',
    kind: 'choice',
    label: 'Any binder',
    needed: 1,
    candidates: [{ id: 'resin', label: 'Pine Resin' }],
  },
  {
    id: 'iconic',
    kind: 'choice',
    label: 'Any herb',
    needed: 1,
    icon: 'fas fa-leaf',
    candidates: [],
  },
  { id: 'fixed', kind: 'fixed', componentId: 'charcoal', label: 'Charcoal', needed: 1 },
];
