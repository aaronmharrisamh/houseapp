// PuttyPNG Mark 2, Lab 38, 2.38.1. See puttypng-LICENSE and puttypng-guide.md.
// This is the same one-file contract as the existing viewer worker. The archive
// can carry a V001 tour or an F001 pack. Older Studio cards carry plain JSON.
import {PuttyPNG} from './puttypng-core.mjs';
export const coreVersion='2.38.1';
const names=['home.house.gz','furniture.pack.gz','house.json','furniture.json','update.json'];
function checkFile(file){
  if(!names.includes(file?.name) || !file.data?.length || file.data.length>16*1024*1024)
    throw Error('Use one named house, furniture or update file up to 16 MiB.');
  return file;
}
export async function makeNative(name,data,side=512){
  const input=checkFile({name,data});
  try{return await PuttyPNG.make([input],{type:'png',solid:true,side});}
  catch(error){throw Error('PuttyPNG cannot store this file. Save JSON or separate the furniture. '+error.message);}
}
export async function readNative(png){
  if(!png?.length || png.length>4194304 || png[0]!==137)throw Error('Use an original PuttyPNG up to 4 MiB.');
  const {files}=await PuttyPNG.read(png);
  if(files.length!==1)throw Error('Open a single house, furniture set or update.');
  return checkFile(files[0]);
}
