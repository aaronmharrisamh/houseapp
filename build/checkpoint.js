import {validId} from '../layout/shell.js';

// A checkpoint travels with the editable JSON. It is independent of the browser session.
export const phases = ['Structure','Architecture','Finishing','Furnishing'];

export function checkProgress({id,build}) {
  if (build===undefined) return;
  if (!validId(id)) throw Error('Give the house a stable lower-case id for updates.');
  if (!build || !Number.isInteger(build.phase) || build.phase<1 || build.phase>4)
    throw Error('Use build.phase 1 to 4.');
  if (!Number.isSafeInteger(build.step) || build.step<1)
    throw Error('Give build.step a positive whole number.');
  if (build.complete!==undefined && (typeof build.complete!=='boolean' || (build.complete && build.phase!==4)))
    throw Error('Use complete: true only when phase 4 is finished.');
  const notes=build.estimates;
  if (notes!==undefined && (!Array.isArray(notes) || notes.length>100 ||
      notes.some(s=>typeof s!=='string' || !s.trim() || s.length>300)))
    throw Error('Use up to 100 short strings for build.estimates (300 characters each).');
  for (const key of Object.keys(build)) if (!['phase','step','complete','estimates'].includes(key))
    throw Error('Unknown build field '+key+'. Use phase, step, complete or estimates.');
}
