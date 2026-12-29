// Reuse the checked export until the visitor changes the house.
import {currentHouse} from './current.js';
import {makeShare} from './share.js';

export function installPreview(tour,entry){
  let cached, timer;
  function prepare(){
    const key=JSON.stringify([entry.data.revision,tour.items.version,tour.furnished(),tour.rooms.chosen,entry.data.name,entry.data.blueprint]);
    if(cached?.key===key)return cached.task;
    const job=cached={key};
    job.task=(async()=>{
      const input={house:await currentHouse(tour,entry)};
      const result=await makeShare(input);
      return cached===job ? {input,result} : prepare();
    })().catch(error=>{
      if(cached===job)cached=null;
      throw error;
    });
    return job.task;
  }
  tour.blueprintChanged=()=>{
    clearTimeout(timer);
    if(!tour.quiet)timer=setTimeout(()=>prepare().catch(()=>{}),500);
  };
  return {prepare};
}
