// Both Studio entry points use the same editor, guide and viewer handoff.
import { openEntry, remember, visitURL } from '../blueprint/catalogue.js';
import { readPackage } from '../v001/package.js';
import {pasteMenu,transferFile} from '../blueprint/clipboard.js';
import { setupChat,copyFrom } from './chat.js';

const homeURL = () => visitURL(new URL('../', import.meta.url));

function installGuide(html) {
  const guide = new DOMParser().parseFromString(html, 'text/html');
  guide.querySelector('nav')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'offlineGuide';
  dialog.setAttribute('aria-label', 'Build a house with AI');
  dialog.innerHTML = '<form method="dialog"><button>Close</button></form>';
  dialog.append(...guide.body.childNodes);
  const credits = document.createElement('p');
  credits.innerHTML = '<a href="./SOURCES.md">Scan and model credits</a>';
  dialog.append(credits);
  for (const link of dialog.querySelectorAll('a[href^="./"]')) {
    const name = link.getAttribute('href').slice(2);
    if (name === 'index.html') {
      link.onclick = event => { event.preventDefault(); dialog.close(); };
      continue;
    }
    link.download = name.split('/').pop();
  }
  document.body.append(dialog);
  document.getElementById('guide').onclick = event => { event.preventDefault(); dialog.showModal(); };
}

function notice(message, url) {
  const issue = document.getElementById('issue');
  issue.querySelector('h2').textContent = 'Open in Viewer';
  const text = document.getElementById('problem');
  text.textContent = message;
  if (url) {
    const link = document.createElement('a');
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Open in Viewer';
    link.onclick = () => issue.close();
    text.append(document.createElement('br'), link);
  }
  issue.onclose = () => { issue.querySelector('h2').textContent = 'Check the draft'; };
  issue.showModal();
}

async function openViewer(button) {
  const editor = window.HouseBuilder;
  const { revision, dirty, busy } = editor.info();
  if (dirty || busy) return notice('Apply the draft and wait for the preview before continuing.');
  // Reserve a tab during the click. Leave the source and any later edits in this tab.
  const tab = window.open('about:blank', '_blank');
  button.disabled = true;
  try {
    if (tab) {
      tab.opener = null;
      tab.document.title = "Aaron's House Viewer";
      tab.document.body.textContent = 'Preparing the house…';
    }
    const { file } = await editor.export(revision, false);
    const url = homeURL();
    url.searchParams.set('house', await remember(file, await readPackage(file)));
    if (!tab || tab.closed) return notice('Your house is ready. Open it in a new tab to keep editing here.', url);
    tab.location.replace(url.href);
  } catch (error) {
    tab?.close();
    notice(error.message);
  } finally {
    button.disabled = false;
  }
}

async function editor(source) {
  document.body.classList.remove('ai-start');
  document.documentElement.dataset.screen='studio';
  const {init}=await import('./app.js');
  const key = new URL(location.href).searchParams.get('house');
  const [guide, initial] = await Promise.all([
    fetch(new URL('./guide.html', import.meta.url)), key ? openEntry(key) : null,
  ]);
  if (guide.ok) installGuide(await guide.text());
  const version = document.querySelector('meta[name="app-version"]')?.content ?? 'development';
  document.querySelector('.studio-version').textContent = 'Version ' + version + ' Alpha';
  const viewer = document.getElementById('open-viewer');
  viewer.onclick = () => openViewer(viewer);
  await init(source??initial);
  viewer.disabled = false;
  return window.HouseBuilder;
}

export async function startEditor() {
  const params=new URLSearchParams(location.search);
  const $=id=>document.getElementById(id);
  if (['house','example','quality','editor'].some(key=>params.has(key))) return editor();
  document.documentElement.dataset.screen='ai';
  $('aiRelease').textContent='Version '+document.querySelector('meta[name="app-version"]').content+' Alpha';
  setupChat((blob,name)=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob); a.download=name; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
  $('aiPrompt').onclick=()=>$('startAI').click();
  const reveal=()=>{
    $('aiPaste').setAttribute('aria-expanded','true');
    $('aiInput').hidden=false;
    $('aiScript').focus();
  };
  $('aiPaste').onclick=reveal;
  $('startPaste').onclick=()=>{ $('chatBox').close(); reveal(); };
  const abort=new AbortController(), listen=(type,fn)=>document.addEventListener(type,fn,{signal:abort.signal});
  pasteMenu(file=>preview(file),text=>{$('aiStatus').textContent=text;},abort.signal);
  let busy=false;
  async function preview(file) {
    if(busy || !file)return;
    busy=true;
    $('aiCopyFix').hidden=true;
    $('aiCopyNotice').textContent='';
    $('aiStatus').textContent='Checking the house…';
    try {
      const [{editorInput},{review},{diagnosticReport}]=await Promise.all([import('./imports.js'),import('./check.js'),import('./diagnostics.js')]);
      const source=await editorInput(file,null,editor,text=>{$('aiStatus').textContent=text;});
      if(source===undefined)return;
      if(source?.update||source?.furniture)throw Error('Open the complete house first. Then paste this update in Script.');
      const checked=review(source);
      if(!checked.report.ok){
        const error=Error(checked.report.errors[0].message);
        error.diagnostic=diagnosticReport(source,checked).text;
        throw error;
      }
      abort.abort();
      await editor(source);
      document.querySelector('[data-tab="draft"]').click();
    } catch(error){
      if(abort.signal.aborted){ failed(error); return; }
      reveal();
      const {diagnosis}=await import('./diagnostics.js');
      const report=error.diagnostic??diagnosis({id:'script',message:error.message});
      $('aiStatus').textContent=report+'\n'+error.message;
      $('aiCopyFix').hidden=false;
      $('aiCopyFix').onclick=()=>{
        const field=document.createElement('textarea');
        field.value=report;
        field.setAttribute('aria-label','Report for AI');
        $('aiStatus').replaceChildren(field);
        return copyFrom(field,$('aiCopyNotice'));
      };
    } finally { busy=false; }
  }
  const script=()=>preview(new Blob([$('aiScript').value]));
  $('aiChoose').onclick=()=>$('aiFile').click();
  $('aiFile').onchange=e=>{preview(e.target.files[0]);e.target.value='';};
  $('aiPreview').onclick=script;
  listen('dragover',e=>e.preventDefault());
  listen('drop',e=>{e.preventDefault(); preview(transferFile(e.dataTransfer));});
  listen('paste',e=>{
    const file=transferFile(e.clipboardData),text=e.clipboardData?.getData('text/plain')?.trim();
    if(!file&&e.target===$('aiScript')&&e.target.value && e.target.selectionEnd-e.target.selectionStart!==e.target.value.length && !/^(?:\{|```|HARRISXR-)/.test(text))return;
    if(!file && (!text || e.target!==$('aiScript') && !/^(?:\{|```|HARRISXR-)/.test(text)))return;
    e.preventDefault();
    $('chatBox').close();
    if(file)return preview(file);
    reveal();
    $('aiScript').value=text;
    script();
  });
}
function failed(error) {
  document.documentElement.dataset.ready = 'failed';
  document.getElementById('loading').textContent = 'Preview failed';
  document.getElementById('problem').textContent = error.message;
  document.getElementById('issue').showModal();
  console.error(error);
}
if (!document.body.hasAttribute('data-integrated')) startEditor().catch(failed);
