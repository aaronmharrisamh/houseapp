import { houseTransfer, isBlueprint, listen, paste, receive as acceptBlueprint } from '../blueprint/receive.js';
import { pasteShortcut } from '../blueprint/clipboard.js';
import { showShare } from '../blueprint/panel.js';
import { catalogue, fromText, demoHome, remember } from '../blueprint/catalogue.js';
import { blueprint } from '../tour/controls/blueprint.js';
import { houseIcon } from '../tour/controls/house-icons.js';

function recentCard(card) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'recent-house';
  button.dataset.recent = card.key;
  const image = document.createElement('span');
  image.className = 'house-tile';
  image.setAttribute('aria-hidden', 'true');
  if (card.preview?.startsWith('data:image/jpeg;base64,')) {
    const photo = new Image();
    photo.src = card.preview;
    photo.alt = '';
    photo.loading = 'lazy';
    image.append(photo);
  } else image.innerHTML = houseIcon(card.key);
  const text = document.createElement('span'), name = document.createElement('strong'), detail = document.createElement('small');
  name.textContent = card.name;
  detail.textContent = card.detail || 'Imported house';
  text.append(name, detail);
  button.append(image, text);
  button.title = [card.name, card.detail].filter(Boolean).join(' · ');
  return button;
}

function pasteMenu(home, on, action) {
  const menu = home.querySelector('.home-menu'), item = menu.querySelector('button');
  item.querySelector('kbd').textContent = pasteShortcut;
  let previous;
  const hide = () => { menu.hidden = true; };
  function dismiss() {
    hide();
    previous?.focus({ preventScroll: true });
  }
  on(document, 'contextmenu', e => {
    if (e.defaultPrevented || (e.shiftKey && e.button === 2) || getSelection()?.toString()) return;
    if (e.target !== document.body && !home.contains(e.target)) return;
    if (e.target.closest('a, input, textarea, select, [contenteditable], dialog') || home.hasAttribute('aria-busy')) return;
    e.preventDefault();
    if (menu.contains(e.target)) return;
    previous = e.target.closest('button, [tabindex]') ?? document.activeElement;
    menu.hidden = false;
    menu.style.left = Math.max(8, Math.min(e.clientX, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(e.clientY, innerHeight - menu.offsetHeight - 8)) + 'px';
    item.focus({ preventScroll: true });
  });
  on(item, 'click', () => { dismiss(); action(); });
  on(menu, 'keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); dismiss(); }
  });
  on(menu, 'focusout', hide);
  on(window, 'pointerdown', e => { if (!menu.hidden && !menu.contains(e.target)) hide(); });
  on(window, 'blur', hide);
  on(window, 'resize', hide);
  on(home, 'scroll', hide, true);
  on(window, 'paste', hide, true);
  on(window, 'dragover', hide);
}

export async function welcome(home, open) {
  const find = selector => home.querySelector(selector);
  const file = find('#welcome-file'), drop = find('[data-home=file]'), message = find('#welcome-status');
  const listeners = new AbortController();
  const on = (target, event, handler, capture = false) => target.addEventListener(event, handler, { signal: listeners.signal, capture });
  let busy = false;
  find('.home-version').textContent = 'Version ' + globalThis.HOUSE_VERSION;
  find('.home-sky').innerHTML = blueprint();
  function choose(selection) {
    listeners.abort();
    return open(selection);
  }
  async function check(action) {
    if (busy || listeners.signal.aborted) return;
    busy = true;
    home.setAttribute('aria-busy', 'true');
    message.textContent = 'Checking house file…';
    try {
      await action();
    } catch (error) {
      message.textContent = error.message || 'Cannot open this house. Choose another file.';
    } finally {
      busy = false;
      home.removeAttribute('aria-busy');
    }
  }
  async function openHouse(input) {
    const source = typeof input === 'string' ? fromText(input) : input;
    if (!source) throw Error('Choose a .house.gz file.');
    const {data, file:portable} = await houseTransfer(source);
    const { preflight } = await import('../tour/controls/library.js');
    await preflight(data);
    let key;
    try { key = await remember(portable, data); }
    catch { key = 'temporary-' + crypto.randomUUID(); }
    await choose({ key, data, furnished: data.settings?.furnished !== false });
  }
  const receive = input => check(() => openHouse(input));
  const callbacks = {
    decode:async(...args)=>(await import('../build/imports.js')).viewerInput(...args),
    open:receive,
    show:pack=>showShare({pack},callbacks),
    report:text=>{ message.textContent=text; }
  };
  pasteMenu(home, on, () => check(() => paste({ ...callbacks, open: openHouse })));
  listen(window,callbacks,listeners.signal);
  on(home, 'click', e => {
    if (busy) { e.preventDefault(); return; }
    const button = e.target.closest('button');
    if (button === drop) file.click();
    if (button?.dataset.home === 'demo') choose(demoHome.key);
    if (button?.dataset.recent) choose(button.dataset.recent);
  });
  on(file, 'change', () => {
    const chosen = file.files[0];
    file.value = '';
    if (isBlueprint(chosen)) acceptBlueprint([chosen],callbacks).catch(e=>callbacks.report(e.message));
    else if (chosen) receive(chosen);
  });
  on(window, 'dragover', e => {
    e.preventDefault();
    home.classList.add('receiving');
    e.dataTransfer.dropEffect = 'copy';
  });
  on(window, 'dragleave', e => { if (!e.relatedTarget) home.classList.remove('receiving'); });
  function transfer(e) {
    home.classList.remove('receiving');
    const data = e.dataTransfer ?? e.clipboardData;
    const source = data?.files[0] || data?.getData('text/plain')?.trim();
    if (e.type === 'paste' && !data?.files.length && !source?.startsWith('HARRISXR-HOUSE:')) return;
    e.preventDefault();
    if (data?.files.length > 1) { message.textContent = 'Open one house at a time.'; return; }
    receive(source);
  }
  on(window, 'drop', transfer);
  on(window, 'paste', transfer);
  const recent = (await catalogue()).filter(card => card.key !== demoHome.key);
  const list = find('#recent-list');
  find('#recent-count').textContent = recent.length;
  if (recent.length) list.replaceChildren(...recent.map(recentCard));
  else list.textContent = 'Houses you open will appear here.';
}
