// The landing page must work without a graphics device. Start only the
// selected mode.
import { demoHome, initialHouse, visitURL } from '../blueprint/catalogue.js';

const options = new URLSearchParams(location.search);
const home = document.getElementById('welcome');
const loading = document.getElementById('loading');
const page = document.documentElement;

function failed(error) {
  globalThis.houseLoading?.stop();
  console.error(error);
  page.dataset.ready = 'failed';
  const status = document.getElementById('status') ?? document.body.appendChild(document.createElement('p'));
  status.textContent = error.message || 'This house could not open.';
  const reset = document.createElement('a');
  reset.href = visitURL('?').href;
  reset.textContent = 'Return home';
  status.append(document.createElement('br'), reset);
}

async function tour(selection) {
  // Give reload and browser Back the same behavior as the File menu.
  if (!home.hidden) {
    const key = typeof selection === 'string' ? selection : selection.key;
    if (!key.startsWith('temporary-')) {
      const url = new URL(location.href);
      url.searchParams.set('house', key);
      try {
        history.pushState(null, '', url);
        addEventListener('popstate', () => {
          if (location.search !== url.search) location.reload();
        });
      } catch { /* Some file viewers restrict history changes. */ }
    }
  }
  home.remove(); // Release the animated background before starting the GPU.
  loading.hidden = false;
  delete page.dataset.screen;
  await import('./loading.js');
  await globalThis.houseLoading.paint();
  const entry = typeof selection === 'string'
    ? await initialHouse(new URLSearchParams({house: selection})) : selection;
  if (entry.warning) throw Error(entry.warning);
  loading.querySelector('h1').textContent = entry.data?.name ?? demoHome.name;
  const { start } = await import('./main.js');
  await start(entry);
}

async function boot() {
  globalThis.HOUSE_VERSION = document.querySelector('meta[name="app-version"]').content;
  if (options.has('studio')) {
    home.remove();
    page.dataset.screen = 'studio';
    loading.querySelector('h1').textContent = 'Let AI Build the Home';
    const { openStudio } = await import('./studio.js');
    return openStudio();
  }
  const { exposeBlueprint } = await import('../blueprint/agent.js');
  exposeBlueprint();
  const key = options.get('house');
  if (key || options.has('tools') || options.has('demo')) return tour(key || demoHome.key);
  loading.hidden = true;
  page.dataset.screen = 'home';
  home.querySelector('.home-editor').href = visitURL('?studio').href;
  home.hidden = false;
  const { welcome } = await import('./welcome.js');
  await welcome(home, selection => tour(selection).catch(failed));
}
boot().catch(failed);
