// Both Studio entry points use the same editor, guide and viewer handoff.
import { openEntry, remember, visitURL } from '../blueprint/catalogue.js';
import { readPackage } from '../v001/package.js';
import { init } from './app.js';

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

export async function startEditor() {
  const key = new URL(location.href).searchParams.get('house');
  const [guide, initial] = await Promise.all([
    fetch(new URL('./guide.html', import.meta.url)), key ? openEntry(key) : null,
  ]);
  if (guide.ok) installGuide(await guide.text());
  const version = document.querySelector('meta[name="app-version"]')?.content ?? 'development';
  document.querySelector('.studio-version').textContent = 'Version ' + version;
  const viewer = document.getElementById('open-viewer');
  viewer.onclick = () => openViewer(viewer);
  await init(initial);
  viewer.disabled = false;
  return window.HouseBuilder;
}

if (!document.body.hasAttribute('data-integrated')) {
  startEditor().catch(error => {
    document.documentElement.dataset.ready = 'failed';
    document.getElementById('loading').textContent = 'Preview failed';
    document.getElementById('problem').textContent = error.message;
    document.getElementById('issue').showModal();
    console.error(error);
  });
}
