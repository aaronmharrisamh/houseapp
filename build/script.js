import {editDraft} from './edit.js';
import {checkProgress} from './checkpoint.js';
import {mergeFurniture} from './sets.js';

// Resolve against the last accepted snapshot. The caller reviews the complete result
// with the normal draft checker before it commits the source or redraws the scene.
export function resolveScript(input,source) {
  if (input && Object.hasOwn(input,'furniture') && !input.format) return mergeFurniture(source,input);
  if (!input || !Object.hasOwn(input,'update')) return input;
  if (!source?.build || source.id!==input.update)
    throw Error('Open the full script for '+input.update+' before applying this update.');
  const {step,phase,estimates}=source.build;
  if (input.base!==step)
    throw Error('This update needs step '+input.base+'. You have step '+step+'. Paste the next update or a full script.');
  for (const key of Object.keys(input)) if (!['update','base','build','edits'].includes(key))
    throw Error('Unknown update field '+key+'. Use update, base, build and edits.');
  const build=input.build;
  if (!build) throw Error('Include build with the next step and phase.');
  checkProgress({id:source.id,build});
  if (build.step!==step+1 || build.phase<phase)
    throw Error('Use step '+(step+1)+' and phase '+phase+' or later.');
  if (!Array.isArray(input.edits) || input.edits.length>512)
    throw Error('Give an array of up to 512 edits.');
  const next=input.edits.length?editDraft(source,input.edits):structuredClone(source);
  if (next.id!==source.id) throw Error('Keep the house ID in an update.');
  next.build=structuredClone(build);
  if (estimates && !build.estimates) next.build.estimates=estimates.slice();
  return next;
}
