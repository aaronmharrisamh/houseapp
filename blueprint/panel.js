import {makeShare} from './share.js';
import {renderCard} from './codec.js';
import {notice} from './engine.js';
import {withLabel} from './metadata.js';
import {labelLength} from '../layout/shell.js';
import {installPreview} from './preview.js';
import {demoHome,visitURL} from './catalogue.js';
import {furnitureControls} from './actions.js';
import {listen,paste,receive,isBlueprint} from './receive.js';

const instructions='Drop or paste this PNG on any house screen. It contains no reference photos. Anyone can read the house data. Keep the original file.';
const symbol='<svg viewBox="0 0 24 24" aria-hidden="true"><g stroke="currentColor" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 8-6 10 5v10l-8 4-10-5zm0 0 10 5 8-6M13 14v8M11 3l2 11m-6 5v-5l3 1.5v5"/></g></svg>';
function save(blob,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function copy(png){
  if(!globalThis.ClipboardItem||!navigator.clipboard?.write)throw Error('Use Download PNG in this browser.');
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
    <div class="bp-row"><button data-copy disabled>Copy this blueprint!</button><button data-paste>Paste</button></div>
    <p>${instructions}</p>
    <div class="bp-row" data-sharing hidden><button data-link>Copy link</button><button data-send hidden>Send PNG</button></div>
    <p data-destination hidden></p>
    <div class="bp-row bp-files"><button data-raw></button></div>
    <div class="bp-address">
        <label class="bp-wide" data-address><input type="checkbox" name="address" checked> Show address on the card</label>
      <p data-privacy>The file contains the original house data, even if you hide the address on the card.</p>
    </div>
    <details data-options><summary>Advanced</summary>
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
    q('[data-sharing]').hidden=q('[data-destination]').hidden=false;
    q('[data-destination]').textContent=isDemo?'The link opens Demo Home. Send the PNG to include edits.':
      'The link opens the viewer. Send your PNG with it.';
    link.textContent=isDemo?'Copy demo link':'Copy viewer link';
    link.onclick=async()=>{
      // Start with a clean location. Never send a local library ID or a file path.
      const url=visitURL(isDemo?'?demo':'?');
      try {await navigator.clipboard.writeText(url.href);message('Link copied!');}
      catch {message(url.href);}
    };
    send.onclick=async()=>{
      const files=attachments();
      try{await navigator.share({files});}
      catch(e){if(e.name!=='AbortError')message('Download the PNG and send the file.',true);}
    };
  }
  function clear(){
    for(const url of urls)URL.revokeObjectURL(url);
    urls=[];cards.replaceChildren();
  }
  for(const control of controls){
    const b=document.createElement('button');
    b.textContent=control.label;b.setAttribute('aria-pressed','false');
    b.onclick=()=>b.setAttribute('aria-pressed',String(control.toggle()));
    q('[data-actions] div').append(b);
  }
  async function refresh(){
    const current=++generation;
    clear();result=null;send.hidden=true;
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
        send.hidden=!navigator.canShare({files});
      }
      for(const card of result.cards){
        const block=document.createElement('div'),image=new Image(),down=document.createElement('button');
        image.src=URL.createObjectURL(card.blob);urls.push(image.src);
        image.alt=card.meta.title+' · '+card.side+' × '+card.side;
        down.textContent=result.cards.length===1?'Download PNG':card.house?'House PNG':'Furniture PNG';
        down.onclick=()=>save(card.blob,card.house?'house.png':'furniture.png');
        block.append(image,down);cards.append(block);
      }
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
    try{await copy(shareable(result));message('Copied! Send the original PNG to your friend.');}
    catch{message('Clipboard unavailable. Use Download PNG.',true);}
  };
  q('[data-paste]').onclick=()=>paste(callbacks).catch(e=>message(e.message,true));
  document.body.append(dialog);dialog.showModal();
  await refresh();
  return dialog;
}

export function installShare(tour,entry,open,decode){
  const corner=document.getElementById('corner'),group=document.createElement('div');
  group.className='bp-tools';
  group.innerHTML=`<button id="bp-preview" aria-label="Blueprint" type="button" aria-expanded="false" aria-controls="bp-roll">
      <svg class="bp-symbol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M3 18V5a2 2 0 0 1 4 0v13a2 2 0 1 0-4 0 2 2 0 0 0 2 2h16V5H7M11 9h6v7h-6v-3m3-4v3h3"/>
      </svg>
      <span class="bp-peek"><img alt=""></span><span class="bp-name">Blueprint</span>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"/></svg>
    </button>
    <section id="bp-roll" aria-label="Blueprint preview" inert>
      <img alt="Current house blueprint"><p role="status"></p>
      <button id="bp-quick" type="button">Copy this blueprint!</button>
      <button type="button" class="bp-more">Share or download</button>
    </section>
    <button id="bp-share" type="button" title="Share options" aria-label="Share options" aria-haspopup="dialog">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 9H5.5A1.5 1.5 0 0 0 4 10.5v10A1.5 1.5 0 0 0 5.5 22h13a1.5 1.5 0 0 0 1.5-1.5v-10A1.5 1.5 0 0 0 18.5 9H16M12 15V2m-4 4 4-4 4 4" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"/></svg>
    </button>
    <div class="bp-note" role="status" hidden></div>`;
  corner.prepend(group);
  const quick=group.querySelector('#bp-quick'),share=group.querySelector('#bp-share'),note=group.querySelector('.bp-note');
  const preview=installPreview(group,tour,entry);
  let timer;
  const report=(text,error=false,stay=false)=>{
    clearTimeout(timer);note.hidden=!text;note.textContent=text;
    note.classList.toggle('bp-error',error);
    if(!stay)timer=setTimeout(()=>{note.hidden=true;},4000);
  };
  const controls=furnitureControls(tour.packageFurniture);
  const callbacks={decode,key:entry.key,current:entry.data,open,report,show:pack=>showShare({pack},callbacks),
    label(house){
      const {blueprint,studio}=house;
      Object.assign(entry.data,{blueprint},studio&&{studio});
      tour.blueprintChanged();
    }};
  share.onclick=async()=>{
    preview.close();
    share.disabled=true;
    try{
      report('Checking your blueprint…',false,true);
      const {input,result}=await preview.prepare();
      report('');
      await showShare(input,callbacks,controls,result);
    }catch(e){report(e.message,true);}
    finally{share.disabled=false;}
  };
  group.querySelector('.bp-more').onclick=()=>share.click();
  quick.onclick=async()=>{
    quick.disabled=true;
    try{
      const picture=preview.prepare().then(({result})=>shareable(result));
      picture.catch(()=>{});
      await copy(picture);
      quick.textContent='Copied!';
      setTimeout(()=>{quick.textContent='Copy this blueprint!';},2000);
    }catch{await share.onclick();}
    finally{quick.disabled=false;}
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
  return file=>isBlueprint(file)?receive([file],callbacks):open(file);
}
