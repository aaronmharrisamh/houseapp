// One verified export serves the curled edge, the full sheet and the share dialog.
// Keep expensive packing off the first frame and coalesce edits before redrawing.
import {currentHouse} from './current.js';
import {makeShare} from './share.js';

export function installPreview(group,tour,entry){
  const button=group.querySelector('#bp-preview'), roll=group.querySelector('#bp-roll');
  const quick=group.querySelector('#bp-quick'), caption=roll.querySelector('p');
  const images=group.querySelectorAll('img');
  let cached, url, timer, leave, pinned=false;
  function clear(){
    if(url) URL.revokeObjectURL(url);
    url=null;
    for(const image of images) image.removeAttribute('src');
  }
  function prepare(){
    const key=JSON.stringify([entry.data.revision,tour.items.version,tour.furnished(),tour.rooms.chosen,entry.data.blueprint?.label]);
    if(cached?.key===key)return cached.task;
    const job={key};
    cached=job;
    clear();
    caption.textContent='Drawing the blueprint…';
    quick.disabled=true;
    job.task=(async()=>{
      const input={house:await currentHouse(tour,entry)};
      const result=await makeShare(input);
      if(cached!==job)return prepare();
      const [card]=result.cards;
      if(card){
        url=URL.createObjectURL(card.blob);
        for(const image of images) image.src=url;
      }
      quick.disabled=result.cards.length!==1 || card.native;
      caption.textContent=!card?'Use the share button to save the house file.':
        result.cards.length>1?'Use the share button to send both files.':
        card.native?'Send the original PNG from the share options.':'';
      return {input,result};
    })().catch(error=>{
      if(cached===job){
        cached=null;
        caption.textContent='Open share options to try again.';
      }
      throw error;
    });
    return job.task;
  }
  function refresh(){
    if(!tour.quiet)prepare().catch(()=>{});
  }
  tour.blueprintChanged=()=>{
    clearTimeout(timer);
    timer=setTimeout(refresh,500);
  };
  function open(){
    clearTimeout(leave);
    roll.inert=false;
    button.setAttribute('aria-expanded','true');
    prepare().catch(()=>{});
  }
  function close(){
    clearTimeout(leave);
    pinned=false;
    button.setAttribute('aria-expanded','false');
    roll.inert=true;
  }
  button.onclick=()=>{
    if(pinned)return close();
    pinned=true;
    open();
  };
  button.onpointerenter=e=>{if(e.pointerType==='mouse')open();};
  group.onpointerenter=()=>clearTimeout(leave);
  group.onpointerleave=()=>{if(!pinned)leave=setTimeout(close,180);};
  group.onfocusout=e=>{if(!group.contains(e.relatedTarget))close();};
  document.addEventListener('pointerdown',e=>{if(!group.contains(e.target))close();},true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !roll.inert){
      e.stopPropagation();
      if(roll.contains(document.activeElement))button.focus();
      close();
    }
  },true);
  addEventListener('pagehide',e=>{
    if(!e.persisted){clearTimeout(timer);clear();}
  });
  return {prepare,close};
}
