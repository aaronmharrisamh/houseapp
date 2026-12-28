import {readFeedback,encodeCard,batchLimit} from '../../blueprint/feedback.js';
import {feedbackPrompt,estimate} from '../../build/feedback.js';
import {element,button} from './paint.js';
import {readCopy,removeCopy} from './feedback-store.js';

export function cardButton(batch,notice,label='Save Feedback Card'){
  const save=button(label,'save',async()=>{
    save.disabled=true;
    try{
      notice.textContent='Preparing the Feedback Card…';
      const png=await encodeCard(batch);
      const a=element('a');
      a.download='Feedback-V001-'+batch.entries.length+'-views-'+Date.now()+'.png';
      a.href=URL.createObjectURL(new Blob([png],{type:'image/png'}));
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      notice.textContent='Keep the original PNG. Attach it with the card prompt.';
    }catch(e){notice.textContent=e.message;}
    finally{save.disabled=false;}
  },label);
  return save;
}

export async function reviewCopy(editor,key,copy){
  try{
    copy??=await readCopy(editor.house,key);
    if(!editor.journal||editor.replaying)return;
    const forget=async()=>{
      try{
        await removeCopy(key);
        editor.copies=editor.copies.filter(k=>k!==key);
        editor.badge();
        editor.sync();
      }catch{editor.message('Could not remove the saved copy.');}
    };
    if(!copy){
      await forget();
      return editor.message('This copy was already resolved in another tab.');
    }
    const {batch,index}=copy;
    const count=batch.entries.length;
    const notice=element('small','',count+(count===1?' view':' views')+' in your copy.'+
      (index===null?'':' Edited view '+(index+1)+' in '+batch.entries[index].view.room+'.'));
    const options=[element('span','','Another tab changed the saved views. Your copy is separate and stays in the feedback menu.'),notice];
    if(index!==null&&!editor.pending&&editor.journal.current===editor.original){
      options.push(editor.action('Add as new view','check',async()=>{
        if(await editor.store([...editor.batch.entries,batch.entries[index]],'recover')){
          editor.load(editor.batch.entries.length-1);
          await forget();
        }
      }));
    }
    options.push(cardButton(batch,notice,'Download my copy'),
      editor.action('Remove copy','trash',()=>editor.confirm('Remove your separate copy?','Remove',forget)));
    editor.sheet('Saved views changed',...options);
  }catch{editor.message('Could not open the separate copy.');}
}

export function shareOptions(editor){
  const {batch,bytes}=editor;
  const extra=element('textarea');
  extra.placeholder='Additional AI instructions (optional)';
  extra.setAttribute('aria-label','Additional AI instructions');
  extra.value=editor.extra??'';
  extra.oninput=()=>editor.extra=extra.value;
  const notice=element('small','',estimate(bytes.length,batchLimit));
  notice.setAttribute('role','status');
  async function copy(inline){
    const prompt=feedbackPrompt(batch,inline?bytes:null,extra.value);
    try{
      await navigator.clipboard.writeText(prompt);
      notice.textContent=inline?'Copied the prompt and saved views.':'Prompt copied. Attach the original Feedback Card.';
    }catch{
      const box=element('textarea');
      box.readOnly=true;
      box.value=prompt;
      editor.sheet('Select and copy this prompt',box);
      box.select();
    }
  }
  editor.sheet('Share saved feedback',notice,extra,button('Copy for AI','copy',()=>copy(true),'Copy for AI'),
    cardButton(batch,notice),
    button('Copy Prompt','share',()=>copy(false),'Copy Prompt for card'),
    element('small','','Only saved views are included. Send the matching house separately.'));
}

export function importOption(editor){
  const input=element('input');
  input.type='file';
  input.accept='.png';
  input.onchange=async()=>{
    try{
      const file=input.files[0];
      if(!file)return;
      const batch=await readFeedback(file);
      if(!batch.entries.length)throw Error('The Feedback Card has no views.');
      const mismatch=batch.house.fingerprint!==editor.house.fingerprint;
      const info=mismatch?'House fingerprint mismatch. Open the matching house to edit. Your current batch is unchanged.':
        'Replace this batch with '+batch.entries.length+' saved views? Save a copy first if you need the current batch.';
      if(mismatch)return editor.sheet('Different house',element('span','',info));
      editor.sheet('Import Feedback Card',element('span','',info),
        editor.action('Import','folder',async()=>{
          if(await editor.store(batch.entries,'import'))editor.load(0);
        }),editor.action('Cancel',null,()=>{}));
    }catch(e){editor.sheet('Cannot open card',element('span','',e.message+' Use the original PNG file.'));}
  };
  return button('Import Feedback Card','folder',()=>input.click(),'Import Feedback Card');
}
