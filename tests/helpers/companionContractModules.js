/**
 * What `src/systems/companionContract.js` loads, itself included, for a mounted suite that copies
 * modules by name. One list, so a module the contract gains is added once.
 */
export const COMPANION_CONTRACT_MODULES = Object.freeze([
  'src/config/flags.js',
  'src/systems/companionCheckEvaluation.js',
  'src/systems/companionConsumerEffects.js',
  'src/systems/companionContract.js',
  'src/systems/companionEffectSupport.js',
  'src/systems/companionOperationContract.js',
  'src/systems/companionOperationDispositions.js',
  'src/systems/companionOperationEvidence.js',
  'src/systems/companionOperationRecord.js',
  'src/systems/companionOperationView.js',
  'src/systems/companionPlanLimits.js',
  'src/systems/companionRunTimeContract.js',
  'src/utils/canonicalJson.js',
  'src/utils/objectPath.js',
  'src/utils/scalars.js',
]);
