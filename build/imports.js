// The shell and tour can opt in to the Studio compiler without a dependency
// from the blueprint door back into the editor.
import {readBlueprint} from '../blueprint/codec.js';
import {openSource} from './share.js';
import {editable,withSource} from './house-card.js';
import {compile} from './check.js';
import {resolveScript} from './script.js';
import {resolvePack} from '../blueprint/pack.js';
import {attachStored,receive} from '../blueprint/receive.js';
import {showShare} from '../blueprint/panel.js';

export async function viewerInput(file,current){
  let input=await openSource(file,true,readBlueprint);
  if(input?.format==='HarrisXR.Furniture'){
    await resolvePack(input);
    return {pack:input};
  }
  if(input?.format)return {house:compile(input)};
  if(input?.update||input?.furniture){
    if(!current||editable(current)===current)throw Error('Open the matching editable house first. Then paste this set or update.');
    input=resolveScript(input,editable(current));
  }
  return {house:withSource(compile(input),input)};
}

export async function editorInput(file,current,open,report){
  const input=await openSource(file,true,readBlueprint);
  if(input?.format==='HarrisXR.Furniture'){
    const callbacks={current,report,open:(_,house)=>open(house),show:pack=>showShare({pack},callbacks),decode:viewerInput};
    await receive([new File([JSON.stringify(input)],'items.pack.json')],callbacks);
    return;
  }
  if(input?.format)return attachStored(input);
  return input;
}
