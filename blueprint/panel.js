import {makeShare} from './share.js';
import {renderCard} from './codec.js';
import {notice} from './engine.js';
import {withLabel} from './metadata.js';
import {labelLength} from '../layout/shell.js';
import {installPreview} from './preview.js';
import {demoHome,visitURL} from './catalogue.js';
import {furnitureControls} from './actions.js';
import {listen,paste,receive,holdsBlueprint} from './receive.js';

const shareIcon = path => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const sendIcon=shareIcon('M8 9H5v12h14V9h-3M12 15V2m-4 4 4-4 4 4');
const symbol='<svg viewBox="0 0 24 24" aria-hidden="true"><g stroke="currentColor" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 8-6 10 5v10l-8 4-10-5zm0 0 10 5 8-6M13 14v8M11 3l2 11m-6 5v-5l3 1.5v5"/></g></svg>';
function save(blob,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function copy(png){
  if(!globalThis.ClipboardItem||!navigator.clipboard?.write)throw Error('Use Download in this browser.');
  return navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
}
function shareable(result){
  if(!result.cards.length)throw Error('This house needs the .house.gz file.');
  if(result.cards.length>1)throw Error('Send the house and its furniture as two PNG files.');
  if(result.cards[0].native)throw Error('Send this large blueprint as the original PNG file.');
  return result.cards[0].blob;
}

export async function showShare(input,callbacks,controls=[],initial){
  const dialog=document.createElement('dialog');
  dialog.className='bp-panel';dialog.setAttribute('aria-label','Share a blueprint');
  dialog.innerHTML=`
    <header><span>${symbol} PuttyPNG</span><button aria-label="Close" data-close>×</button></header>
    <div class="bp-cards"></div>
    <label class="bp-label">Label <input name="label" maxlength="${labelLength}" placeholder="Optional, such as Ideal" autocomplete="off"></label>
    <div class="bp-summary" role="status">Drawing the blueprint…</div>
    <div class="bp-transfer">
      <button data-download disabled>${shareIcon('M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5')}Download</button>
      <button data-copy disabled aria-label="Copy to clipboard">${shareIcon('M9 8h11v13H9zM15 5V3H4v13h2')}Copy</button>
      <button data-paste aria-label="Paste from clipboard">${shareIcon('M9 5H5v16h14V5h-4M9 3h6v4H9zM9 12h6m-6 4h4')}Paste</button>
      <button data-send hidden>${sendIcon}Share</button>
    </div>
    <details data-options><summary>More options</summary>
      <div class="bp-row bp-files"><button data-raw></button><button data-link hidden>Copy link</button></div>
      <button data-first-link hidden>Copy First Time jump scare link</button>
      <p data-destination hidden></p>
    <div class="bp-address">
        <label class="bp-wide" data-address><input type="checkbox" name="address" checked> Show address on the card</label>
      <p data-privacy>The file contains the original house data, even if you hide the address on the card.</p>
    </div>

      <div class="bp-prefs">
        <label>Size<select name="side"><option value="">Auto</option><option>256</option><option>512</option></select></label>
        <label>Compression<select name="density"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></label>
        <label class="bp-wide">Author<input name="author" maxlength="55" placeholder="Optional"></label>
        <label class="bp-wide"><input type="checkbox" name="reserve"> Keep 20% spare space when possible</label>
      </div>
      <div class="bp-row"><button data-native>Lab 36 PNG</button></div>
      <p>Use the original 16-bit Lab 36 file for compatible readers. Copying this version can damage its data.</p>
      <button data-pack>Share furniture only</button>
      <button data-example>Try the Laurel furniture pack</button>
      <details><summary>Engine notices</summary><pre></pre></details>
    </details>
    <details data-actions><summary>Furniture controls</summary><div></div></details>`;
  const q=s=>dialog.querySelector(s), field=n=>q('[name="'+n+'"]');
  const info=q('.bp-summary'),cards=q('.bp-cards'),main=q('[data-copy]'),pack=input.house?.furnishings?.pack;
  const message=(s,error=false)=>{info.textContent=s;info.classList.toggle('bp-error',error);};
  field('author').value=input.house?.blueprint?.author??'';
  field('label').value=input.house?.blueprint?.label??'';
  q('pre').textContent=notice;
  q('[data-pack]').hidden=!pack;
  q('[data-actions]').hidden=!controls.length;
  q('[data-example]').hidden=!input.house;
  q('.bp-label').hidden=!input.house;
  q('[data-address]').hidden=q('[data-privacy]').hidden=!input.house;
  q('[data-raw]').textContent=input.house?'House file (.gz)':'Pack JSON';
  let result,urls=[],generation=0;
  const link=q('[data-link]'),send=q('[data-send]');
  const attachments=()=>result.cards.map(c=>new File([c.blob],c.house?'house.png':'furniture.png',{type:'image/png'}));
  if(input.house && callbacks.key) {
    const isDemo=callbacks.key===demoHome.key;
    link.hidden=q('[data-first-link]').hidden=q('[data-destination]').hidden=false;
    q('[data-destination]').textContent=isDemo?'The link opens Demo Home. Send the PNG to include edits.':
      'The link opens the viewer. Send your PNG with it.';
    link.textContent=isDemo?'Copy demo link':'Copy viewer link';
    const copyLink=async first=>{
      // Start with a clean location. Never send a local library ID or a file path.
      const url=visitURL(isDemo?'?demo':'?',first?'?vibe=1&scare=first':location.search);
      try {await navigator.clipboard.writeText(url.href);message(first?'Link copied. Jump scares start in First Time mode.':'Link copied!');}
      catch {message(url.href);}
    };
    link.onclick=()=>copyLink(false);
    q('[data-first-link]').onclick=()=>copyLink(true);
  }
  send.onclick=async()=>{
      const files=attachments();
      try{await navigator.share({files});}
      catch(e){if(e.name!=='AbortError')message('Download the PNG and send the file.',true);}
  };
  function clear(){
    for(const url of urls)URL.revokeObjectURL(url);
    urls=[];cards.replaceChildren();
  }
  for(const control of controls){
    const b=document.createElement('button');
    b.textContent=control.label;b.setAttribute('aria-pressed',String(control.active));
    b.onclick=()=>b.setAttribute('aria-pressed',String(control.toggle()));
    q('[data-actions] div').append(b);
  }
  async function refresh(){
    const current=++generation;
    clear();result=null;send.hidden=true;
    const download=q('[data-download]');
    download.hidden=false;download.disabled=true;
    main.disabled=q('[data-native]').disabled=q('[data-raw]').disabled=true;
    message('Drawing and checking the blueprint…');
    try{
      const made=current===1&&initial ? initial : await makeShare(input,{side:Number(field('side').value)||undefined,density:field('density').value,
        showAddress:field('address').checked,reserve:field('reserve').checked,author:field('author').value.trim()});
      if(generation!==current)return;
      result=made;initial=null;
      const [first]=result.cards;
      if(first && navigator.canShare && navigator.share) {
        const files=attachments();
        try{send.hidden=!navigator.canShare({files});}catch{ /* Keep local downloads available. */ }
      }
      for(const card of result.cards){
        const block=document.createElement('div'),image=new Image(),down=document.createElement('button');
        image.src=URL.createObjectURL(card.blob);urls.push(image.src);
        image.alt=card.meta.title+' · '+card.side+' × '+card.side;
        down.textContent=card.house?'House PNG':'Furniture PNG';
        down.onclick=()=>save(card.blob,card.house?'house.png':'furniture.png');
        block.append(image);
        if(result.cards.length>1)block.append(down);
        else download.onclick=down.onclick;
        cards.append(block);
      }
      download.hidden=result.cards.length!==1;
      download.disabled=!first;
      q('[data-raw]').disabled=false;
      q('[data-native]').disabled=!first||first.native||result.cards.length>1;
      try{
        shareable(result);main.disabled=false;
        message(first.side+' × '+first.side+'   ·   '+Math.ceil(first.blob.size/1024)+' KB   ·   Verified PNG');
      }catch(e){message(e.message);if(!first)q('[data-options]').open=true;}
    }catch(e){if(current===generation)message(e.message,true);}
  }
  q('[data-close]').onclick=()=>dialog.close();
  dialog.onclose=()=>{generation++;clear();dialog.remove();};
  dialog.onkeydown=e=>e.stopPropagation();
  // The label is a part of the house, so both downloads and the next preview keep it.
  field('label').onchange=()=>{
    input={...input,house:withLabel(input.house,field('label').value)};
    callbacks.label?.(input.house);
    refresh();
  };
  q('.bp-prefs').onchange=q('.bp-address').onchange=refresh;
  q('[data-raw]').onclick=()=>save(result.file,input.house?'home.house.gz':'furniture.pack.json');
  q('[data-native]').onclick=async()=>{
    try{const png=await renderCard(result.cards[0],true);save(png,'blueprint-lab36.png');}
    catch(e){message(e.message,true);}
  };
  q('[data-pack]').onclick=()=>showShare({pack},callbacks);
  q('[data-example]').onclick=async()=>{
    const {default:example}=await import('./example.pack.json',{with:{type:'json'}});
    showShare({pack:example},callbacks);
  };
  main.onclick=async()=>{
    try{await copy(shareable(result));message('PNG copied.');}
    catch{message('Clipboard unavailable. Use Download.',true);}
  };
  q('[data-paste]').onclick=()=>paste(callbacks).catch(e=>{
    message(e.message,true);
    if(!dialog.querySelector('[data-original]')){
      const original=document.createElement('input');
      original.type='file';original.accept='.png,.webp,.house.gz,.pack.json';original.multiple=true;
      original.dataset.original='';original.setAttribute('aria-label','Open original file');
      original.onchange=()=>receive([...original.files],callbacks).catch(err=>message(err.message,true));
      info.after(original);
    }
  });
  document.body.append(dialog);dialog.showModal();
  await refresh();
  return dialog;
}

export function installShare(tour,entry,open,decode){
  const corner=document.getElementById('corner'),group=document.createElement('div');
  group.className='bp-tools';
  group.innerHTML=`<button id="bp-share" class="glass" type="button" title="Share PuttyPNG" aria-label="Share PuttyPNG" aria-haspopup="dialog">
      ${sendIcon}
    </button>
    <div class="bp-note" role="status" hidden></div>`;
  corner.prepend(group);
  const share=group.querySelector('#bp-share'),note=group.querySelector('.bp-note');
  const preview=installPreview(tour,entry);
  let timer;
  const report=(text,error=false,stay=false)=>{
    clearTimeout(timer);note.hidden=!text;note.textContent=text;
    note.classList.toggle('bp-error',error);
    if(!stay)timer=setTimeout(()=>{note.hidden=true;},4000);
  };
  const redraw=()=>{tour.items.moves=(tour.items.moves??0)+1;tour.light.shadows();};
  tour.furnitureActions=new WeakMap();
  const register=piece=>{
    const controls=furnitureControls([piece],redraw);
    if(controls.length)tour.furnitureActions.set(piece.group,controls);
    return controls;
  };
  tour.items.registerActions=register;
  for(const piece of tour.packageFurniture)register(piece);
  for(const item of tour.items.list)register(item);
  const callbacks={decode,key:entry.key,current:entry.data,open,report,show:pack=>showShare({pack},callbacks),
    label(house){
      const {blueprint,studio}=house;
      Object.assign(entry.data,{blueprint},studio&&{studio});
      tour.rememberDetails?.();
      tour.blueprintChanged();
    }};
  share.onclick=async()=>{
    share.disabled=true;
    try{
      report('Checking your blueprint…',false,true);
      const {input,result}=await preview.prepare();
      report('');
      const controls=[...tour.packageFurniture,...tour.items.list]
        .filter(piece=>!piece.removed && !piece.preview)
        .flatMap(piece=>tour.furnitureActions.get(piece.group)??[]);
      await showShare(input,callbacks,controls,result);
    }catch(e){report(e.message,true);}
    finally{share.disabled=false;}
  };
  tour.pasteBlueprint = async () => {
    const done = tour.ui.toasts.pending('Reading blueprint…');
    try { await paste(callbacks); }
    catch (e) {
      tour.ui.message(e.name === 'NotAllowedError' || !navigator.clipboard?.read
        ? 'Clipboard unavailable. Open the PNG from Houses.' : e.message, true);
    } finally { done(); }
  };
  tour.pasteHouse = tour.pasteBlueprint;
  listen(window,callbacks,undefined,tour.canvas);
  if(entry.data?.furnishings&&!entry.data.furnishings.pack)report('Furniture pack missing. Drop its PNG here to replace the stand-ins.',false,true);
  return async file=>await holdsBlueprint(file)?receive([file],callbacks):open(file);
}
