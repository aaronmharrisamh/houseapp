// The key addresses a library entry. Two imports of the same house ID can be edited independently.
import {withDetails} from './metadata.js';
import { MAX_FILE, readPackage, writePackage } from '../v001/package.js';

export const demoHome = { key: 'demo', name: 'Demo Home', detail: 'Two-story Colonial' };

// Carry only public visit options. Local library keys never enter a shared link.
export function visitMode(search) {
  const values = new URLSearchParams(search).getAll('vibe');
  return values.length === 1 && /^[01]$/.test(values[0]) ? values[0] === '1' : undefined;
}

export function visitScare(search) {
  const values = new URLSearchParams(search).getAll('scare');
  if (values.length === 1 && ['first','random'].includes(values[0])) return values[0];
}

export function visitURL(target, search = location.search) {
  const url = new URL(target, location.href);
  const mode = visitMode(search);
  if (mode !== undefined) url.searchParams.set('vibe', mode ? '1' : '0');
  const scare = visitScare(search);
  if (scare) url.searchParams.set('scare', scare);
  url.search = url.search.replace(/^\?(demo|studio)=&/, '?$1&');
  return url;
}

async function openDemo() {
  // Load the same V001 package as a file drop, only when the user starts the tour.
  const response = await fetch(new URL('../demo.house.gz', import.meta.url));
  if (!response.ok) throw Error('The demo could not load. Check your connection and try again.');
  return readPackage(await response.blob());
}

const prefix = 'HARRISXR-HOUSE:';
export function fromText(input) {
  const text = input.trim();
  if (!text.startsWith(prefix)) return null;
  const encoded = text.slice(prefix.length).replace(/\s/g, '');
  if (encoded.length > 4 * Math.ceil(MAX_FILE / 3)) throw new Error('The copied house is too large.');
  try {
    return new Blob([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))], {type:'application/gzip'});
  } catch { throw new Error('Copy the complete house text and try again.'); }
}

export async function toText(file) {
  const bytes = new Uint8Array(await file.arrayBuffer()), chunks = [];
  for (let i = 0; i < bytes.length; i += 24576) chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
  return prefix + chunks.join('');
}

export function snapshot(data, furnished, name) {
  const copy = { ...data, settings: { ...data.settings, furnished }, revision: data.revision + 1 };
  if (name !== undefined) {
    if (!name.trim() || name.trim().length > 120) throw new Error('Enter a name of 1 to 120 characters.');
    Object.assign(copy, { id: crypto.randomUUID(), name: name.trim(), revision: 1 });
    if(copy.blueprint?.title)copy.blueprint={...copy.blueprint,title:copy.name};
  }
  if(copy.studio?.version===1 && copy.studio.source){
    const source={...copy.studio.source,id:copy.id,name:copy.name,revision:copy.revision};
    copy.studio={...copy.studio,source};
    if(name!==undefined)copy.model={...copy.model,name:copy.name};
  }
  return copy;
}

const dbName = 'HouseApp.Homes.v1';
let pending;
function database() {
  return pending ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('files');
      request.result.createObjectStore('cards');
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close other house tabs and try again.'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); pending = null; };
      resolve(db);
    };
  }).catch(error => { pending = null; throw error; });
}
async function transaction(stores, mode, submit) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const req = submit(...stores.map(name => tx.objectStore(name)));
    tx.oncomplete = () => resolve(req?.result);
    tx.onabort = () => reject(tx.error ?? new Error('The library could not save the house.'));
  });
}

function card(data, key) {
  return { key, name: data.name, detail: data.model.name ?? data.schemaVersion,
    preview: data.preview ? 'data:image/jpeg;base64,' + data.assets[data.preview] : null };
}
export async function remember(file, data) {
  const key = crypto.randomUUID();
  try {
    await transaction(['files', 'cards'], 'readwrite', (files, cards) => {
      files.add(file, key);
      cards.add(card(data, key), key);
    });
  } catch {
    throw new Error('Cannot save the house. Allow browser storage and check the free space.');
  }
  try { localStorage.setItem('houseapp.hasImports', '1'); } catch { /* Browser preferences may be disabled. */ }
  return key;
}
// Keep the original import intact. Use a local overlay for the edited card.
export function keepDetails(key,data){
  if(key.startsWith('temporary-'))return false;
  try{
    const {address,author,label,modified}=data.blueprint??{};
    const fields={title:data.name,revision:data.revision,address,author,label,modified};
    localStorage.setItem('house.details.'+key,JSON.stringify(fields));
    return true;
  }catch{return false;}
}
function details(key,data){
  try{
    const saved=JSON.parse(localStorage.getItem('house.details.'+key));
    return saved ? withDetails(data,saved) : data;
  }catch{return data;}
}
export async function openEntry(key) {
  if (key === demoHome.key) return details(key,await openDemo());
  if (!/^[0-9a-f-]{36}$/.test(key)) throw new Error('This house is unavailable.');
  const file = await transaction(['files'], 'readonly', store => store.get(key));
  if (!file) throw new Error('This house is no longer in this browser.');
  return details(key,await readPackage(file));
}
function recents() {
  try {
    const list = JSON.parse(localStorage.getItem('houseapp.recents'));
    if (Array.isArray(list)) return list;
  } catch { /* Private sessions may block preferences. */ }
  return [];
}
export async function catalogue(active) {
  const recent = recents(), cards = [demoHome];
  // A previously imported house can predate the preference. Opening the
  // built-in library alone should never create an empty database.
  let imported = pending || recent.some(key => /^[0-9a-f-]{36}$/.test(key));
  try { imported ||= localStorage.getItem('houseapp.hasImports') === '1'; } catch { /* Preferences are optional. */ }
  // Browser preferences can be cleared independently of the house database.
  if (!imported) try {
    const databases = await globalThis.indexedDB?.databases?.();
    imported = databases?.some(db => db.name === dbName);
  } catch { /* Do not open or create a database if storage is blocked. */ }
  if (imported) {
    try { cards.push(...await transaction(['cards'], 'readonly', store => store.getAll())); }
    catch { /* The tours included with the page still work without IndexedDB. */ }
  }
  const rank = c => c.key === active ? -1 : recent.indexOf(c.key) < 0 ? Infinity : recent.indexOf(c.key);
  return cards.sort((a,b) => rank(a) - rank(b)).map(c => ({
    ...c, name:details(c.key,c).name, active: c.key === active
  }));
}

export async function initialHouse(options) {
  // Resolve a selected house. The home screen does not call this until selection.
  const key = options.get('house') || demoHome.key;
  let data, saved = null;
  try { data = await openEntry(key); }
  catch (e) { return { key: demoHome.key, data: null, furnished: true, warning: e.message }; }
  if (data) try { saved = localStorage.getItem('house.furniture.' + key); } catch { /* Use the file setting. */ }
  return { key, data, furnished: saved === null ? data?.settings?.furnished !== false : saved === 'true' };
}

export function recordVisit(key) {
  try {
    localStorage.setItem('houseapp.recents', JSON.stringify([key,...recents().filter(k => k !== key)].slice(0, 30)));
  } catch { /* Preferences are optional. */ }
}

export async function exportFile(data, furnished, name) {
  const copy = snapshot(data, furnished, name);
  const file = await writePackage(copy);
  return { copy, file };
}
