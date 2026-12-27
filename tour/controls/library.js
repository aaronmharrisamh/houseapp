import { currentHouse } from '../../blueprint/current.js';
import { installShare } from '../../blueprint/panel.js';
import { libraryView } from './library-view.js';
import { houseTransfer } from '../../blueprint/receive.js';
import { checkMaterials } from '../../v001/components.js';
import { catalogue, exportFile, fromText, openEntry, recordVisit, remember, toText } from '../../blueprint/catalogue.js';

function download(file, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-') + '.house.gz';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Resolve the next house against the renderer's material catalogue before leaving the current one.
export async function preflight(data, materials) {
  // The native renderer has a different palette. Only construct the V001
  // palette when the visitor actually opens a package.
  if (!materials) {
    const { makeMaterials } = await import('../../v001/materials.js');
    materials = makeMaterials({});
  }
  const available = { ...materials };
  for (const key of Object.keys(data.model.palette ?? {})) available[key] = { isMaterial: true };
  checkMaterials(data, available);
  for (const [key, image] of Object.entries(data.assets)) {
    const jpg = new Image();
    jpg.src = 'data:image/jpeg;base64,' + image;
    try { await jpg.decode(); } catch { throw new Error('Cannot read ' + key); }
    if (jpg.naturalWidth * jpg.naturalHeight > 24000000) throw new Error(key + ' exceeds the image size limit.');
    jpg.removeAttribute('src');
  }
}

export function installLibrary(tour, entry, materials) {
  const { key, data } = entry;
  const storageKey = 'house.furniture.' + key;
  const rememberFurniture = show => {
    tour.blueprintChanged?.();
    if (data) try { localStorage.setItem(storageKey, String(show)); } catch { /* Private session. */ }
  };
  const navigate = next => {
    const url = new URL(location.href);
    url.searchParams.set('house', next);
    location.assign(url);
  };
  const save = async name => {
    if (!data) throw new Error('Select an imported house to save a package.');
    const { copy, file } = await exportFile(await currentHouse(tour, entry), tour.furnished(), name);
    if (name !== undefined) {
      await remember(file, copy);
      await view.refresh();
    } else {
      data.revision = copy.revision;
      tour.blueprintChanged?.();
      rememberFurniture(tour.furnished());
    }
    download(file, copy.name);
    view.message('Download started for ' + copy.name + '.house.gz');
  };
  const actions = {
    imported: !!data,
    list: () => catalogue(key),
    async select(next) {
      if (next === key) return;
      const candidate = await openEntry(next);
      if (candidate) await preflight(candidate, materials);
      navigate(next);
    },
    openFile: installShare(tour, entry, async file => {
      const {data:candidate,file:portable} = await houseTransfer(file);
      await preflight(candidate, materials);
      const next = await remember(portable, candidate);
      navigate(next);
    }, async(...args)=>(await import('../../build/imports.js')).viewerInput(...args)),
    save: () => save(),
    saveAs: name => save(name),
    restore() {
      if (!data) return;
      tour.scare?.end();
      tour.ui.endTour();
      tour.ui.closePhoto();
      tour.ui.setMeasure(false);
      tour.ui.setFurniture(data.settings?.furnished !== false);
      try { localStorage.removeItem(storageKey); } catch { /* Private session. */ }
      tour.walker.place(...tour.house.start);
      tour.controls.yaw = tour.house.start[3];
      tour.controls.pitch = -4;
      tour.controls.stopWalk();
      tour.controls.settle();
      tour.controls.look();
      view.message('Original settings restored.');
    },
    async copy() {
      if (!data) throw new Error('Select an imported house to copy a package.');
      const { file } = await exportFile(await currentHouse(tour, entry), tour.furnished());
      const text = await toText(file);
      try { await navigator.clipboard.writeText(text); }
      catch { throw new Error('Clipboard unavailable. Use Save file, then open the downloaded file.'); }
      view.message('Copied. Press Ctrl+V in the tour to import this house.');
    }
  };
  const view = libraryView(actions, tour.ui.toasts);
  // Capture only house transfers. Furniture JSON, models and normal text
  // still reach their existing handlers and text fields.
  function receive(e) {
    if (e.target.closest?.('input, textarea, [contenteditable]')) return;
    const transfer = e.clipboardData ?? e.dataTransfer;
    if (!transfer) return;
    const file = [...transfer.files].find(f => /\.g(?:z|zip)$/i.test(f.name) || /^application\/(x-)?gzip$/i.test(f.type));
    const text = file ? '' : transfer.getData('text/plain');
    if (!file && !text.trimStart().startsWith('HARRISXR-HOUSE:')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    view.receive(() => file ?? fromText(text));
  }
  addEventListener('drop', receive, true);
  addEventListener('paste', receive, true);
  document.querySelector('[data-ui=houses]').onclick = view.open;
  if (!key.startsWith('temporary-')) recordVisit(key);
  if (entry.warning) view.message(entry.warning, true);
  return { ...actions, key, rememberFurniture, open: view.open, get shown() { return view.shown; } };
}
