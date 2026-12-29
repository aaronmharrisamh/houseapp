// Read only during a user action. Prefer the original file over recoded pixels or text.
export function transferFile(transfer){
  if(!transfer)return;
  const files=Array.from(transfer.files??[]);
  const chosen=files.find(f=>/\.(?:png|webp|gz|gzip|json)$/i.test(f.name))??files[0];
  return chosen??Array.from(transfer.items??[]).find(i=>i.kind==='file')?.getAsFile();
}
export const pasteShortcut=/Mac|iPhone|iPad|iPod/.test(globalThis.navigator?.platform)?'⌘V':'Ctrl+V';
export async function clipboardFile(){
  let file;
  try{
    const items=await navigator.clipboard.read();
    for(const type of ['image/png','application/gzip','application/json','text/plain']){
      const item=items.find(i=>i.types.includes(type));
      if(item){ file=await item.getType(type); break; }
    }
  }catch{
    throw Error('Clipboard unavailable. Press '+pasteShortcut+' or drop the original PNG here.');
  }
  if(file && (file.type!=='text/plain' || /^\s*(?:HARRISXR-(?:HOUSE|SCRIPT):|\x60{3}|\{)/.test(await file.slice(0,1024).text())))return file;
  throw Error('Copy a PuttyPNG or a complete house script first.');
}

// Keep the browser menu for text selection, editing and links. The tour canvas
// adds this action to its existing furniture and room menu.
export function pasteMenu(run,report,signal,canvas){
  let menu;
  const close=()=>{menu?.remove();menu=null;};
  const options={signal};
  document.addEventListener('contextmenu',e=>{
    if(e.target===canvas||e.defaultPrevented||e.shiftKey||e.target.closest?.('textarea,input,select,a,[contenteditable],dialog')||getSelection()?.toString())return;
    e.preventDefault();close();
    menu=document.createElement('button');
    menu.type='button';menu.textContent='Paste house';menu.dataset.pasteHouse='';
    menu.style.cssText='position:fixed;z-index:2147483646;padding:12px 22px;background:white;color:#12375c;font:600 15px system-ui;border:1px solid #bed5ee;border-radius:12px;box-shadow:0 6px 24px #102b5340;cursor:pointer';
    document.body.append(menu);
    menu.style.left=Math.max(0,Math.min(e.clientX,innerWidth-menu.offsetWidth-6))+'px';
    menu.style.top=Math.max(0,Math.min(e.clientY,innerHeight-menu.offsetHeight-6))+'px';
    menu.onclick=()=>{close();clipboardFile().then(run).catch(err=>report(err.message,true));};
    menu.focus({preventScroll:true});
  },options);
  document.addEventListener('pointerdown',e=>{if(menu&&!menu.contains(e.target))close();},{...options,capture:true});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close();},options);
  signal?.addEventListener('abort',close,{once:true});
}
