// What the browser keeps for the next visit in its own database: the furniture that a person adds, and the photos.
// A browser with a private window can refuse this, so each caller must work without it.
const STORES = ['own', 'photos'];

const open = () => new Promise((done, stop) => {
  const ask = indexedDB.open('houseapp-house', 2);
  ask.onupgradeneeded = () => { for (const name of STORES) if (!ask.result.objectStoreNames.contains(name)) ask.result.createObjectStore(name); };
  ask.onsuccess = () => done(ask.result);
  ask.onerror = ask.onblocked = () => stop(ask.error ?? new Error('Another window uses an older version of the page.'));
});

// Does one piece of work with a store. mode is 'readonly' or 'readwrite'.
export async function keep(name, mode, work) {
  const base = await open();
  try {
    return await new Promise((done, stop) => { const t = base.transaction(name, mode), r = work(t.objectStore(name)); t.oncomplete = () => done(r?.result); t.onerror = t.onabort = () => stop(t.error); });
  } finally { base.close(); }
}
